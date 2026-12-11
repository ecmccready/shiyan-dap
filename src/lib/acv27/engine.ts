/**
 * ACV-2.7 — the autonomous computational decision engine. One domain-agnostic interface (characterize, decide, execute,
 * verify, record) selects a strategy for every workload from measured costs, declared structural descriptors (each
 * strategy's asymptotic work model, the family's size ladder, certificate and equivalence relation) and verified memory.
 * It never reads a family identifier to make a decision and holds no per-family parameter: the same configuration
 * drives every family, seen or unseen.
 *
 * Decision modes, in order of available evidence:
 *   cache-reuse      an identical workload was solved and verified in this process: the cached output is re-certified on the
 *                    current input and delivered without recomputation;
 *   exploit          the context (family, size class, descriptor) holds verified full-scale evidence: deliver the strategy
 *                    with the lowest predicted cost; a challenger is re-measured only through strategy competition
 *                    (confidence bounds, headroom margin, exploration horizon) or regret control;
 *   family-transfer  no evidence in this context but verified evidence elsewhere in the family (other size classes or
 *                    probe scale): extrapolate each strategy's measured cost per unit of declared work;
 *   cold-probe       no evidence in the family at all: run candidate strategies on a probe instance (same generator, size
 *                    chosen so the reference costs `probeWorkFraction` of the full instance), check each against the
 *                    reference output, extrapolate, deliver the predicted best. A cross-family strategy-trait prior (does
 *                    the lowest declared work model usually win?) learned from other families narrows the probe set.
 * Every delivered output is certified; a failed certificate, a non-converged iterative run or a failed reuse gate falls
 * back to the reference strategy deterministically, and a wrong strategy is invalidated family-wide.
 */
import { CostPredictor } from "../aethel-v1/prediction";
import { median } from "../aethel-v1/stats";
import { sha256Typed } from "../aethel-v1/sha256";
import { simulateSystolic, type DispatchRefusal, type SubstrateId } from "../aethel-v1/compute-abstraction";
import { ACV2_FAMILIES, armOf, contextOf, type ArmSpec, type FamilySpec, type Input, type LeafSpec, type Output, type RunInfo, type RunStatus } from "../acv2/families";
import { CostLedger } from "../acv2/ledger";
import { VerifiedMemory, type ObservationRecord } from "../acv2/memory";
import { refuseUnavailable, VS_SIZE_LIMIT } from "../acv2/substrates";

export type EngineConfig = {
  readonly environment: string;
  readonly probeWorkFraction: number;
  readonly scoreWindow: number;
  readonly convergeMinObservations: number;
  readonly convergeMaxCv: number;
  readonly convergeSeparation: number;
  readonly transferTrustMin: number;
  readonly transferTrustMinContexts: number;
  readonly certificateSeed: number;
  /** Headroom detection: minimum relative advantage a challenger must plausibly hold over the incumbent to justify exploring it. */
  readonly headroomMin: number;
  /** Strategy competition: timer/jitter noise floor (ms) and the run length below which it inflates the uncertainty. */
  readonly noiseFloorMs: number;
  readonly smallRunMs: number;
  /** Relative uncertainty of a single observation, and the extra uncertainty of an extrapolated (probe-scale or other-context) estimate. */
  readonly priorCv: number;
  readonly extrapolationPenalty: number;
  /** Extra uncertainty of an estimate transferred from full-scale evidence of another context at a comparable size. */
  readonly transferPenalty: number;
  /** A challenger last measured at a size this many times smaller than the current input counts as extrapolated. */
  readonly scaleGrowthTrigger: number;
  readonly confidenceZ: number;
  /** Adaptive exploration horizon (expected future visits of a context), bounded. */
  readonly horizonMin: number;
  readonly horizonMax: number;
  /** An estimate is never trusted to be more than 1/lcbFloor times too pessimistic. */
  readonly lcbFloor: number;
  /** Wider floor for estimates resting on runs shorter than smallRunMs (timer noise dominates). */
  readonly lcbFloorSmallRun: number;
  /** ACV-2.7: fixed per-run overhead (certificate, hashing, recording) charged against exploration. */
  readonly fixedRunOverheadMs: number;
  /** ACV-2.7: once a context holds this many observations of the delivered strategy, LEAVE_ALONE/REUSE deliveries are not re-recorded. */
  readonly settledRecordWindow: number;
  /** ACV-2.7: an exploration probe (debt or challenger) is refused when its pessimistic predicted cost exceeds this multiple of the incumbent's predicted cost. */
  readonly probeCostCapRatio: number;
  /** ACV-2.7: absolute timer-noise tolerance (ms) added to the cap, so a probe of a sub-millisecond incumbent is never refused on timer noise alone. */
  readonly probeCapToleranceMs: number;
  /** ACV-2.7: a settled, previously fully certified non-reference strategy receives the full certificate on every k-th settled delivery (structural certification otherwise). */
  readonly settledSpotEvery: number;
  /** ACV-2.7: full certificates a strategy must have passed in a context before it can be certified structurally there. */
  readonly settledCertifiedMin: number;
  /** ACV-2.7: work fraction (of the reference strategy's declared work) of the downscaled instance of the exact input shape on
   * which an untried exploration-debt strategy is calibrated against the incumbent before a full-scale run. */
  readonly calibrationWorkFraction: number;
};
/** ACV-2.7 certification tier of a delivered output. */
export type CertificationTier = "full" | "reference-structural" | "settled-structural" | "settled-spot-full" | "cache-structural";
export type EconomicMode = "OPTIMIZE" | "REUSE" | "LEAVE_ALONE";
export type EconomicDecision = {
  readonly mode: EconomicMode;
  /** Measured headroom 1 − best/reference on the current evidence (null when the reference has no estimate). */
  readonly headroom: number | null;
  readonly competition: { readonly arm: string; readonly reason: string; readonly lcbMs: number; readonly incumbentMs: number; readonly benefitMs: number; readonly costMs: number } | null;
  readonly regretTrigger: { readonly observedMs: number; readonly ucbMs: number; readonly challenger: string } | null;
};

export type DecisionMode = "cache-reuse" | "exploit" | "family-transfer" | "cold-probe";
export type TransferKind = "cross-family-trait-prior" | "family-size-transfer" | "cross-environment-reuse";
export type ProbeResult = { readonly arm: string; readonly ms: number; readonly status: RunStatus; readonly equivalent: boolean; readonly accepted: boolean };
export type PlannedLeaf = { readonly leafId: string; readonly path: readonly number[]; readonly spec: LeafSpec; readonly depth: number };

export type LeafExecution = {
  readonly leafId: string;
  readonly family: string;
  readonly domain: string;
  readonly size: number;
  readonly distribution: string;
  readonly descriptor: string;
  readonly context: string;
  readonly mode: DecisionMode;
  readonly contextConverged: boolean;
  readonly transfer: { readonly kind: TransferKind; readonly detail: string } | null;
  readonly probeSize: number | null;
  readonly probes: readonly ProbeResult[];
  readonly excluded: readonly { readonly arm: string; readonly reason: string }[];
  readonly chosenArm: string;
  readonly deliveredArm: string;
  readonly deliveredHash: string;
  readonly deliveredMs: number;
  readonly deliveredStatus: RunStatus;
  readonly iterations: number | null;
  readonly residual: number | null;
  readonly prematureStopsPrevented: number;
  readonly nonConverged: readonly { readonly arm: string; readonly scale: "probe" | "full"; readonly status: RunStatus }[];
  readonly reuseGate: { readonly arm: string; readonly equivalent: boolean } | null;
  readonly fallback: { readonly reason: string; readonly from: string; readonly to: string } | null;
  readonly invalidated: readonly string[];
  readonly remeasured: { readonly arm: string; readonly ms: number; readonly accepted: boolean } | null;
  readonly prediction: { readonly frozenMs: number; readonly refinedMs: number; readonly fired: boolean } | null;
  readonly certificatePass: boolean;
  readonly cacheHit: boolean;
  readonly loadedEvidenceUsed: boolean;
  readonly substrateRequested: SubstrateId;
  readonly substrateExecuted: "cpu";
  readonly refusal: DispatchRefusal | null;
  readonly economic: EconomicDecision;
  readonly certification: CertificationTier;
  readonly probeCapRefusals: readonly { readonly arm: string; readonly predictedMs: number; readonly capMs: number }[];
  /** ACV-2.7 probe-scale calibration of an untried exploration-debt strategy (null when none ran on this leaf). */
  readonly calibration: { readonly arm: string; readonly size: number; readonly candidateMs: number; readonly incumbentMs: number; readonly ratio: number; readonly predictedMs: number; readonly capMs: number; readonly refused: boolean; readonly reason: string } | null;
  /** ACV-2.7 paired-incumbent dispatch: incumbent and challenger measured on the same full input; the challenger is delivered only when strictly faster than the measured incumbent. */
  readonly fastArm: { readonly arm: string; readonly ms: number; readonly incumbentMs: number; readonly delivered: boolean } | null;
  readonly virtualSilicon: { readonly cycles: number; readonly macs: number; readonly energyProxyUnits: number; readonly outputHash: string; readonly matchesCpu: boolean; readonly repeatHash: string } | null;
};

export const DEBT_REASON = "exploration debt: no full-scale measurement in this context";
export type Candidate = { readonly arm: ArmSpec; readonly predictedMs: number; readonly own: boolean };
type Bounds = { readonly lcb: number; readonly ucb: number; readonly n: number };

/**
 * ACV-2.7 read-only index over verified memory: the same answers as VerifiedMemory's queries (observations, strategies with
 * evidence, family observations, contexts) without a SHA-256 key derivation per lookup or a scan of every entry. It reads
 * only entries already appended to (and hash-chained by) the verified memory and catches up incrementally, so injected or
 * newly recorded entries are seen on the next query; invalidation is read live from the memory.
 */
export class MemoryIndex {
  private seen = 0;
  private full = new Map<string, ObservationRecord[]>();
  private allScales = new Map<string, ObservationRecord[]>();
  private famArm = new Map<string, ObservationRecord[]>();
  private ctxArms = new Map<string, Set<string>>();
  private fullCtx = new Set<string>();
  private fams = new Set<string>();
  constructor(private readonly m: VerifiedMemory) {}
  private sync(): void {
    const all = this.m.all();
    for (; this.seen < all.length; this.seen += 1) {
      const r = all[this.seen].record;
      if (r.type !== "observation") continue;
      const k = `${r.context}\u0000${r.arm}`;
      const push = (map: Map<string, ObservationRecord[]>, key: string) => { const l = map.get(key); if (l) l.push(r); else map.set(key, [r]); };
      push(this.allScales, k);
      if (r.scale === "full") { push(this.full, k); this.fullCtx.add(r.context); }
      push(this.famArm, `${r.family}\u0000${r.arm}`);
      const s = this.ctxArms.get(r.context); if (s) s.add(r.arm); else this.ctxArms.set(r.context, new Set([r.arm]));
      this.fams.add(r.family);
    }
  }
  observations(context: string, arm: string, scale: "full" | "probe" = "full"): readonly ObservationRecord[] {
    this.sync();
    const k = `${context}\u0000${arm}`, list = this.allScales.get(k);
    if (!list || !list.length || this.m.isInvalidated(list[0].family, arm)) return [];
    return scale === "full" ? (this.full.get(k) ?? []) : list.filter((o) => o.scale === scale);
  }
  armsWithEvidence(context: string): readonly string[] {
    this.sync();
    return [...(this.ctxArms.get(context) ?? [])].filter((a) => this.observations(context, a).length > 0).sort();
  }
  familyObservations(family: string, descriptor: string, arm: string): readonly ObservationRecord[] {
    this.sync();
    if (this.m.isInvalidated(family, arm)) return [];
    const suffix = `|${descriptor}`;
    return (this.famArm.get(`${family}\u0000${arm}`) ?? []).filter((r) => r.context.endsWith(suffix));
  }
  contexts(): readonly string[] {
    this.sync();
    return [...this.fullCtx].sort();
  }
  hasFamilyEvidence(family: string): boolean {
    this.sync();
    return this.fams.has(family);
  }
}

export class Acv27Engine {
  /** ACV-2.7: probe-scale calibration verdicts per context and strategy (a refused strategy is never tried blindly at full scale). */
  private calibrated = new Map<string, { refused: boolean; predictedMs: number }>();
  /** ACV-2.7: contexts settled on the reference strategy (LEAVE_ALONE fast path). */
  private settledReference = new Set<string>();
  /** ACV-2.7: every safe, valid rival of the context holds a full-scale measurement there or was refused at calibration scale. */
  rivalsSettled(f: FamilySpec, context: string): boolean {
    return f.arms.every((a) => a.reference || a.unsafe || this.memory.isInvalidated(f.id, a.id) || this.ix.observations(context, a.id).length > 0 || this.calibrated.get(`${context}|${a.id}`)?.refused === true);
  }
  private visits = new Map<string, number>();
  private processVerified = new Set<string>();
  private cache = new Map<string, { output: Output; hash: string; arm: string }>();
  private settledCount = new Map<string, number>();
  private fullCertCount = new Map<string, number>();
  readonly ix: MemoryIndex;
  private capRefusals: { arm: string; predictedMs: number; capMs: number }[] = [];

  constructor(readonly memory: VerifiedMemory, readonly ledger: CostLedger, readonly predictor: CostPredictor, readonly config: EngineConfig) {
    this.ix = new MemoryIndex(memory);
  }
  /** ACV-2.7 cost cap: a probe whose pessimistic predicted cost exceeds probeCostCapRatio × the incumbent is refused. */
  /** ACV-2.7 robust cap: the probe's cost is its point (median-based) estimate, never a noise-inflated upper bound, and the
   * cap is the larger of probeCostCapRatio × the incumbent and the incumbent plus an absolute timer-noise tolerance. A
   * 10×–50× blowup is still refused; a near-equal or faster strategy resting on sub-millisecond probes is not. */
  probeCapRefusalCount(): number {
    return this.capRefusals.length;
  }
  capMsFor(incumbentMs: number): number {
    return Math.max(this.config.probeCostCapRatio * incumbentMs, incumbentMs + this.config.probeCapToleranceMs);
  }
  overCap(arm: string, predictedMs: number, incumbentMs: number): boolean {
    const capMs = this.capMsFor(incumbentMs);
    if (predictedMs <= capMs) return false;
    this.capRefusals.push({ arm, predictedMs, capMs });
    return true;
  }
  /** ACV-2.7 structural certification: the output is a non-empty typed array of finite values (O(n), no recomputation). */
  structural(out: Output): boolean {
    if (!(out instanceof Int32Array || out instanceof Float64Array) || out.length === 0) return false;
    if (out instanceof Float64Array) for (let i = 0; i < out.length; i += 1) if (!Number.isFinite(out[i])) return false;
    return true;
  }

  private family(spec: LeafSpec): FamilySpec {
    return ACV2_FAMILIES[spec.family];
  }
  private run(arm: ArmSpec, input: Input, category: "EXECUTION" | "LEARNING", label: string): { info: RunInfo; ms: number } {
    const t0 = this.ledger.now();
    const info = arm.run(input, { clock: () => this.ledger.now(), earlyStop: true });
    const total = this.ledger.now() - t0;
    this.ledger.charge(category, `${label} ${arm.id}`, Math.max(0, total - info.checkMs));
    if (info.checkMs > 0) this.ledger.charge("CONVERGENCE_CHECK", `residual checks ${arm.id}`, info.checkMs);
    return { info, ms: total };
  }
  private accepted(arm: ArmSpec, info: RunInfo): boolean {
    return !arm.iterative || info.status === "converged";
  }
  private score(obs: readonly ObservationRecord[], work: number): number {
    return median(obs.slice(-this.config.scoreWindow).map((o) => o.msPerWork)) * work;
  }
  /** Generic probe size: the smallest snapped size whose reference work is at least probeWorkFraction of the full size. */
  probeSizeFor(f: FamilySpec, size: number): number {
    const ref = armOf(f.id, f.referenceArm) as ArmSpec;
    const target = ref.work(size) * this.config.probeWorkFraction;
    let lo = f.minSize, hi = size;
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ref.work(mid) >= target) hi = mid; else lo = mid + 1; }
    return f.snap(lo);
  }
  /** ACV-2.7: calibration size, the smallest snapped size whose reference work is at least calibrationWorkFraction of the full size. */
  calibrationSizeFor(f: FamilySpec, size: number): number {
    const ref = armOf(f.id, f.referenceArm) as ArmSpec;
    const target = ref.work(size) * this.config.calibrationWorkFraction;
    let lo = f.minSize, hi = size;
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ref.work(mid) >= target) hi = mid; else lo = mid + 1; }
    return f.snap(lo);
  }
  /** ACV-2.7 measurement with the ledger category decided after the run (delivered → EXECUTION, otherwise LEARNING); every
   * millisecond is charged exactly once. */
  private runDeferred(arm: ArmSpec, input: Input): { info: RunInfo; ms: number; charge: (category: "EXECUTION" | "LEARNING", label: string) => void } {
    const t0 = this.ledger.now();
    const info = arm.run(input, { clock: () => this.ledger.now(), earlyStop: true });
    const total = this.ledger.now() - t0;
    return { info, ms: total, charge: (category, label) => { this.ledger.charge(category, `${label} ${arm.id}`, Math.max(0, total - info.checkMs)); if (info.checkMs > 0) this.ledger.charge("CONVERGENCE_CHECK", `residual checks ${arm.id}`, info.checkMs); } };
  }
  /**
   * ACV-2.7 probe-scale calibration of an untried exploration-debt strategy. Its declared work model is not trusted on its
   * own: the candidate and the incumbent run on a downscaled instance of the exact input shape (same generator, seed and
   * distribution; reference work calibrationWorkFraction of the full instance). The empirical ratio candidate/incumbent
   * (denominator floored at the timer noise floor) scales the incumbent's full-scale estimate, and the candidate's measured
   * calibration time is scaled by its own work growth; the full-scale run is refused
   * when that prediction, or the calibration run itself, exceeds the robust cap. All calibration time is LEARNING; both
   * observations are recorded at probe scale, so the measured cost (not the declared one) drives later extrapolation.
   */
  private calibrate(f: FamilySpec, spec: LeafSpec, descriptor: string, context: string, inc: Candidate, cand: ArmSpec, oid: string, invalidated: string[], excluded: { arm: string; reason: string }[], nonConverged: LeafExecution["nonConverged"][number][]): NonNullable<LeafExecution["calibration"]> {
    const L = this.ledger, C = this.config;
    const size = this.calibrationSizeFor(f, spec.size);
    const cspec: LeafSpec = { ...spec, size };
    const cinput = L.time("LEARNING", "generate calibration instance (exact input shape, downscaled)", () => f.generate(cspec));
    const ri = this.run(inc.arm, cinput, "LEARNING", "calibration");
    const rc = this.run(cand, cinput, "LEARNING", "calibration");
    const capMs = this.capMsFor(inc.predictedMs);
    const done = (refused: boolean, ratio: number, predictedMs: number, reason: string) => {
      this.calibrated.set(`${context}|${cand.id}`, { refused, predictedMs });
      if (refused) this.capRefusals.push({ arm: cand.id, predictedMs, capMs });
      return { arm: cand.id, size, candidateMs: rc.ms, incumbentMs: ri.ms, ratio, predictedMs, capMs, refused, reason };
    };
    if (!this.accepted(cand, rc.info)) { nonConverged.push({ arm: cand.id, scale: "probe", status: rc.info.status }); excluded.push({ arm: cand.id, reason: `did not converge at calibration scale (${rc.info.status})` }); return done(true, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, "did not converge at calibration scale"); }
    const eq = L.time("VERIFICATION", "calibration equivalence vs incumbent", () => f.equivalent(rc.info.output, ri.info.output));
    if (!eq) { excluded.push({ arm: cand.id, reason: "output differs from the incumbent at calibration scale" }); this.invalidate(spec, context, cand.id, "calibration output differs from the incumbent strategy", oid, invalidated); return done(true, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, "output differs at calibration scale"); }
    const pctx = contextOf(cspec, descriptor);
    L.time("MEMORY", "record calibration", () => {
      if (this.accepted(inc.arm, ri.info)) this.record(cspec, pctx, inc.arm, ri.ms, "probe", sha256Typed(ri.info.output), "equivalence", oid);
      this.record(cspec, pctx, cand, rc.ms, "probe", sha256Typed(rc.info.output), "equivalence", oid);
    });
    const ratio = rc.ms / Math.max(ri.ms, C.noiseFloorMs);
    // Two empirical predictions, the larger governs: the incumbent's full-scale estimate times the calibration ratio, and the
    // candidate's own measured calibration time scaled by its work growth from the calibration size to the full size (a
    // ratio alone underpredicts when the two strategies grow at different rates).
    const predictedMs = Math.max(inc.predictedMs * ratio, rc.ms * (cand.work(spec.size) / Math.max(1e-9, cand.work(size))));
    if (rc.ms > capMs) return done(true, ratio, predictedMs, "calibration run alone exceeds the cap");
    if (predictedMs > capMs) return done(true, ratio, predictedMs, "empirical calibration prediction exceeds the cap");
    return done(false, ratio, predictedMs, "within the cap: full-scale measurement allowed");
  }
  /** Cross-family strategy-trait prior: share of contexts (other families) where the lowest declared work model won. */
  traitPrior(excludeFamily: string): { trust: number; contexts: number } {
    let agree = 0, total = 0;
    for (const ctx of this.ix.contexts()) {
      const famId = ctx.split("|")[0];
      if (famId === excludeFamily) continue;
      const f = ACV2_FAMILIES[famId as LeafSpec["family"]];
      if (!f) continue;
      const arms = this.ix.armsWithEvidence(ctx).map((a) => armOf(f.id, a)).filter((a): a is ArmSpec => a !== null && !a.unsafe);
      if (arms.length < 2) continue;
      const sizes = arms.flatMap((a) => this.ix.observations(ctx, a.id).map((o) => o.size));
      const n = median(sizes);
      const best = arms.map((a) => ({ a, s: this.score(this.ix.observations(ctx, a.id), a.work(n)) })).sort((p, q) => p.s - q.s)[0].a;
      const minWork = Math.min(...f.arms.map((a) => a.work(n)));
      total += 1;
      if (best.work(n) <= minWork * 1.01) agree += 1;
    }
    return { trust: total ? agree / total : 0, contexts: total };
  }
  /** Context convergence: enough low-variance evidence on the best strategy and every rival either separated or measured. */
  converged(context: string, cands: readonly Candidate[]): boolean {
    if (cands.length === 0) return false;
    const best = cands[0];
    const obs = this.ix.observations(context, best.arm.id).slice(-this.config.scoreWindow);
    if (obs.length < this.config.convergeMinObservations) return false;
    const r = obs.map((o) => o.msPerWork), m = r.reduce((s, x) => s + x, 0) / r.length;
    const cv = Math.sqrt(r.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, r.length - 1)) / m;
    if (!(cv <= this.config.convergeMaxCv)) return false;
    return cands.slice(1).every((c) => c.predictedMs >= this.config.convergeSeparation * best.predictedMs || this.ix.observations(context, c.arm.id).length >= this.config.convergeMinObservations);
  }
  /** Pure recommendation from memory (no timing): the strategy exploit mode would deliver for a context at a size. */
  recommend(spec: LeafSpec, context: string): string | null {
    const c = this.ownCandidates(this.family(spec), spec, context);
    return c.length ? c[0].arm.id : null;
  }
  /** Recommendation for every context with full-scale evidence (at the median observed size), from memory only. */
  recommendAll(): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    for (const ctx of this.ix.contexts()) {
      const famId = ctx.split("|")[0] as LeafSpec["family"];
      const f = ACV2_FAMILIES[famId];
      if (!f) continue;
      const sizes = this.ix.armsWithEvidence(ctx).flatMap((a) => this.ix.observations(ctx, a).map((o) => o.size));
      const size = sizes.length ? median(sizes) : f.minSize;
      out[ctx] = this.recommend({ family: famId, size, seed: 0, distribution: ctx.split("|")[2] }, ctx);
    }
    return out;
  }
  private ownCandidates(f: FamilySpec, spec: LeafSpec, context: string): Candidate[] {
    return this.ix.armsWithEvidence(context)
      .map((id) => armOf(f.id, id)).filter((a): a is ArmSpec => a !== null && !this.memory.isInvalidated(f.id, a.id))
      .map((a) => ({ arm: a, predictedMs: this.score(this.ix.observations(context, a.id), a.work(spec.size)), own: true }))
      .sort((p, q) => p.predictedMs - q.predictedMs || (p.arm.id < q.arm.id ? -1 : 1));
  }
  private familyCandidates(f: FamilySpec, spec: LeafSpec, descriptor: string, context: string, ownList?: readonly Candidate[]): Candidate[] {
    const own = new Map((ownList ?? this.ownCandidates(f, spec, context)).map((c) => [c.arm.id, c] as const));
    const out: Candidate[] = [];
    for (const a of f.arms) {
      if (this.memory.isInvalidated(f.id, a.id)) continue;
      const mine = own.get(a.id);
      if (mine) { out.push(mine); continue; }
      const fo = this.ix.familyObservations(f.id, descriptor, a.id);
      if (!fo.length) continue;
      const near = [...fo].sort((p, q) => Math.abs(Math.log(p.size / spec.size)) - Math.abs(Math.log(q.size / spec.size))).slice(0, this.config.scoreWindow);
      out.push({ arm: a, predictedMs: median(near.map((o) => o.msPerWork)) * a.work(spec.size), own: false });
    }
    return out.sort((p, q) => p.predictedMs - q.predictedMs || (p.arm.id < q.arm.id ? -1 : 1));
  }
  /** Confidence bounds on a candidate's cost: sample spread (or a single-observation prior), the timer noise floor on short
   * runs, and an extrapolation penalty for estimates taken from probe scale, other contexts or much smaller inputs. */
  bounds(context: string, spec: LeafSpec, c: Candidate): Bounds {
    const C = this.config;
    const obs = c.own ? this.ix.observations(context, c.arm.id).slice(-C.scoreWindow) : [];
    const n = obs.length;
    let cv = C.priorCv;
    if (n >= 2) { const r = obs.map((o) => o.msPerWork), m = r.reduce((x, y) => x + y, 0) / n; cv = Math.max(0.02, Math.sqrt(r.reduce((x, y) => x + (y - m) * (y - m), 0) / (n - 1)) / m); }
    let sig = cv / Math.sqrt(Math.max(1, n));
    let srcMs = Number.POSITIVE_INFINITY;
    if (!c.own) {
      // Extrapolated from other contexts of the family: full-scale evidence at a comparable size is a weaker extrapolation than probe scale.
      const fo = this.ix.familyObservations(spec.family, context.slice(context.lastIndexOf("|") + 1), c.arm.id);
      const comparable = fo.some((o) => o.scale === "full" && o.size * C.scaleGrowthTrigger > spec.size && spec.size * C.scaleGrowthTrigger > o.size);
      sig += comparable ? C.transferPenalty : C.extrapolationPenalty;
      if (fo.length) srcMs = Math.min(...fo.map((o) => o.measuredMs));
    } else if (Math.max(...obs.map((o) => o.size)) * C.scaleGrowthTrigger <= spec.size) sig += C.extrapolationPenalty;
    // Timer noise applies to the run the estimate rests on (an extrapolated estimate rests on its short source runs).
    const t = n ? median(obs.map((o) => o.measuredMs)) : Math.min(c.predictedMs, srcMs);
    const small = t < C.smallRunMs;
    if (small) sig += C.noiseFloorMs / Math.max(t, 1e-3);
    return { lcb: c.predictedMs * Math.max(small ? C.lcbFloorSmallRun : C.lcbFloor, 1 - C.confidenceZ * sig), ucb: c.predictedMs * (1 + C.confidenceZ * sig), n };
  }
  /** Adaptive exploration: the challenger worth one full-scale measurement now, or null when exploring cannot pay back. */
  competitor(context: string, spec: LeafSpec, inc: Candidate, pool: readonly Candidate[], visit: number): { arm: ArmSpec; info: NonNullable<EconomicDecision["competition"]> } | null {
    const C = this.config, H = Math.min(C.horizonMax, Math.max(C.horizonMin, visit));
    let best: { arm: ArmSpec; info: NonNullable<EconomicDecision["competition"]>; net: number } | null = null;
    for (const c of pool) {
      if (c.arm.id === inc.arm.id || c.arm.unsafe || this.memory.isInvalidated(spec.family, c.arm.id)) continue;
      const b = this.bounds(context, spec, c);
      if (b.n >= C.convergeMinObservations) continue;
      if (b.lcb > inc.predictedMs * (1 - C.headroomMin)) continue;
      // Headroom detection (ACV-2.7): a challenger already measured at full scale in this context, on a run long enough for
      // timer noise not to dominate, is judged on its measured estimate, not its optimistic bound; when that estimate does
      // not beat the incumbent by the headroom margin, the incumbent is efficient enough and probing it again cannot pay.
      if (c.own && b.n >= 1 && Math.min(...this.ix.observations(context, c.arm.id).slice(-C.scoreWindow).map((o) => o.measuredMs)) >= C.smallRunMs && c.predictedMs > inc.predictedMs * (1 - C.headroomMin)) continue;
      // Adaptive exploration: the cost of exploring is the challenger's predicted run plus the fixed per-run verification and
      // recording overhead; the benefit is the gain at its lower bound over the horizon (noise-aware, as in ACV-2.1).
      const benefit = (inc.predictedMs - b.lcb) * H, cost = c.predictedMs + C.fixedRunOverheadMs;
      if (benefit <= cost) continue;
      // ACV-2.7 robust cost cap: a full-scale challenger run is judged on its point estimate (median msPerWork × declared
      // work), not on its upper confidence bound: on sub-millisecond probes the timer-noise term inflates the upper bound
      // and locked faster strategies out in ACV-2.3. Genuine blowups (point estimate far above the cap) stay refused.
      if (this.overCap(c.arm.id, c.predictedMs, inc.predictedMs)) continue;
      const reason = !c.own ? "extrapolated estimate (probe scale or other context)" : b.n < 2 ? "single noisy observation" : "measured at a much smaller input";
      if (!best || benefit - cost > best.net) best = { arm: c.arm, net: benefit - cost, info: { arm: c.arm.id, reason, lcbMs: b.lcb, incumbentMs: inc.predictedMs, benefitMs: benefit, costMs: cost } };
    }
    if (best) return { arm: best.arm, info: best.info };
    // Exploration debt (ACV-2.7 regret control): an incumbent reference strategy is kept on evidence it alone holds at full
    // scale. From its second visit (up to horizonMax visits) the cheapest-predicted
    // safe challenger with no full-scale measurement in the context is measured once, so an extrapolation error at probe
    // scale cannot lock a context onto an inferior reference; once measured, headroom detection judges it on evidence.
    if (inc.arm.reference && visit >= 2 && visit <= C.horizonMax) {
      const known = new Set(pool.map((c) => c.arm.id));
      // Strategies never measured in the family (for example skipped by the cross-family trait prior) enter at the
      // incumbent's cost scaled by their declared work.
      const unmeasured: Candidate[] = ACV2_FAMILIES[spec.family].arms.filter((a) => !known.has(a.id)).map((a) => ({ arm: a, predictedMs: inc.predictedMs * (a.work(spec.size) / Math.max(1e-9, inc.arm.work(spec.size))), own: false }));
      // ACV-2.7 cost cap: each debt candidate's cost is predicted pessimistically, as the larger of its extrapolated estimate
      // and the incumbent's observed cost scaled by declared work; a candidate above probeCostCapRatio × the incumbent is
      // refused, so a full-scale probe is never launched against a reference that is already much cheaper.
      const declared = (a: ArmSpec) => inc.predictedMs * (a.work(spec.size) / Math.max(1e-9, inc.arm.work(spec.size)));
      const debt = [...pool, ...unmeasured].filter((c) => c.arm.id !== inc.arm.id && !c.arm.unsafe && !this.memory.isInvalidated(spec.family, c.arm.id) && this.ix.observations(context, c.arm.id).length === 0 && !this.calibrated.get(`${context}|${c.arm.id}`)?.refused)
        .map((c) => ({ ...c, predictedMs: Math.max(c.predictedMs, declared(c.arm)) }))
        .filter((c) => !this.overCap(c.arm.id, c.predictedMs, inc.predictedMs))
        .sort((p, q) => p.predictedMs - q.predictedMs || (p.arm.id < q.arm.id ? -1 : 1))[0];
      if (debt) { const b = this.bounds(context, spec, debt); return { arm: debt.arm, info: { arm: debt.arm.id, reason: DEBT_REASON, lcbMs: b.lcb, incumbentMs: inc.predictedMs, benefitMs: 0, costMs: debt.predictedMs } }; }
    }
    return null;
  }
  private record(spec: LeafSpec, context: string, arm: ArmSpec, ms: number, scale: "full" | "probe", outputHash: string, verified: "certificate" | "equivalence", objectiveId: string): void {
    const work = arm.work(spec.size);
    this.memory.append({ type: "observation", context, family: spec.family, arm: arm.id, size: spec.size, work, measuredMs: ms, msPerWork: ms / work, scale, outputHash, verified, environment: this.config.environment, objectiveId });
    if (scale === "full") {
      const key = `${context}|${arm.id}`;
      if (!this.predictor.hasModel(key)) this.predictor.freeze(key, ms / work); else this.predictor.observe(key, work, ms);
    }
  }
  private invalidate(spec: LeafSpec, context: string, arm: string, reason: string, objectiveId: string, list: string[]): void {
    this.ledger.time("MEMORY", "record invalidation", () => this.memory.append({ type: "invalidation", context, family: spec.family, arm, reason, objectiveId }));
    list.push(arm);
  }

  executeLeaf(leaf: PlannedLeaf, input: Input, opts: { readonly objectiveId: string; readonly requested: SubstrateId; readonly decoy: boolean }): { execution: LeafExecution; output: Output } {
    const spec = leaf.spec, f = this.family(spec), L = this.ledger, oid = opts.objectiveId;
    const ref = armOf(f.id, f.referenceArm) as ArmSpec;
    const descriptor = f.inspectsInput ? L.time("PLANNING_COORDINATION", "characterize (inspect input)", () => f.descriptor(spec, input)) : f.descriptor(spec, input);
    const context = contextOf(spec, descriptor);
    const certify = (out: Output) => L.time("VERIFICATION", "certificate", () => f.certificate(input, out, this.config.certificateSeed));
    const refusal = opts.requested === "cpu" || opts.requested === "virtual-silicon" ? null : L.time("PLANNING_COORDINATION", "substrate dispatch refusal", () => refuseUnavailable(opts.requested));
    const excluded: { arm: string; reason: string }[] = [], invalidated: string[] = [], probes: ProbeResult[] = [], nonConverged: LeafExecution["nonConverged"][number][] = [];
    let transfer: LeafExecution["transfer"] = null, probeSize: number | null = null, reuseGate: LeafExecution["reuseGate"] = null, remeasured: LeafExecution["remeasured"] = null;
    let prediction: LeafExecution["prediction"] = null, fallback: LeafExecution["fallback"] = null, loadedEvidenceUsed = false, contextConverged = false;
    const fingerprint = `${spec.family}|${spec.size}|${spec.seed}|${spec.distribution}`;
    this.capRefusals = [];

    // Cache reuse: re-certify the cached output against the current input before delivering it.
    const hit = L.time("PLANNING_COORDINATION", "cache lookup", () => this.cache.get(fingerprint));
    // ACV-2.7: the cached output passed the full certificate on an input generated from the identical fingerprint (family,
    // size, seed, distribution), so it is re-certified structurally and its recorded digest is reused.
    if (hit && L.time("VERIFICATION", "structural certificate (cache-structural)", () => this.structural(hit.output))) {
      const execution = this.finish({ economic: { mode: "REUSE", headroom: null, competition: null, regretTrigger: null }, leaf, f, descriptor, context, mode: "cache-reuse", contextConverged: true, transfer, probeSize, probes, excluded, chosenArm: hit.arm, deliveredArm: hit.arm, output: hit.output, deliveredMs: 0, info: null, nonConverged, reuseGate, fallback, invalidated, remeasured, prediction, certificatePass: true, cacheHit: true, loadedEvidenceUsed, refusal, requested: opts.requested, input, deliveredHash: hit.hash, certification: "cache-structural" });
      return { execution, output: hit.output };
    }

    // Decide.
    const visit = (this.visits.get(context) ?? 0) + 1;
    this.visits.set(context, visit);
    let mode: DecisionMode;
    let cands: Candidate[] = L.time("PLANNING_COORDINATION", "select strategy", () => this.ownCandidates(f, spec, context));
    let remeasureArm: ArmSpec | null = null;
    let calibration: LeafExecution["calibration"] = null, fastArm: LeafExecution["fastArm"] = null;
    let pool: Candidate[] = [];
    let competition: EconomicDecision["competition"] = null, regretTrigger: EconomicDecision["regretTrigger"] = null;
    // ACV-2.7 O(1) LEAVE_ALONE fast path: a context already settled on the reference strategy (converged, every safe
    // rival measured or refused, no competition, no debt) whose own best is still the reference skips family-wide
    // candidate scoring, the convergence test and the competition scan. New evidence that makes a non-reference
    // strategy the context best (an injected entry included) leaves the fast path.
    const fastLeave = cands.length > 0 && cands[0].arm.reference && this.settledReference.has(context);
    if (fastLeave) {
      mode = "exploit";
      pool = cands;
      contextConverged = true;
    } else if (cands.length > 0) {
      mode = "exploit";
      const ownList = cands;
      const all = L.time("PLANNING_COORDINATION", "select strategy", () => this.familyCandidates(f, spec, descriptor, context, ownList));
      contextConverged = L.time("CONVERGENCE_CHECK", "context convergence test", () => this.converged(context, all));
      pool = all;
      // Rational dispatch (ACV-2.7): a strategy known only from other contexts of the family that beats the context's own
      // incumbent even at its upper (pessimistic) bound is delivered instead of repeating an inferior own incumbent (for
      // example a reference recorded only as a fallback); the reuse gate and certificate still apply.
      const inc0 = cands[0];
      const alt = L.time("PLANNING_COORDINATION", "select strategy", () => all.find((c) => !c.own && !c.arm.unsafe && c.arm.id !== inc0.arm.id && c.predictedMs < inc0.predictedMs * (1 - this.config.headroomMin) && this.bounds(context, spec, c).ucb < inc0.predictedMs * (1 - this.config.headroomMin)));
      if (alt) { cands = [alt, ...cands]; transfer = { kind: "family-size-transfer", detail: `${alt.arm.id} beats the context incumbent ${inc0.arm.id} at its upper bound (extrapolated from other contexts of the family)` }; }
      loadedEvidenceUsed = this.memory.loadedInWindow(context, cands[0].arm.id, this.config.scoreWindow);
      if (this.memory.isLoadedOnly(context, cands[0].arm.id)) transfer = { kind: "cross-environment-reuse", detail: `evidence for ${cands[0].arm.id} reloaded from a previous process (${this.config.environment})` };
      const p = this.predictor.predict(`${context}|${cands[0].arm.id}`, cands[0].arm.work(spec.size));
      if (p) prediction = { frozenMs: p.frozenMs, refinedMs: p.refinedMs, fired: p.fired };
    } else if (this.ix.hasFamilyEvidence(f.id) && (cands = this.familyCandidates(f, spec, descriptor, context)).length > 0) {
      mode = "family-transfer";
      transfer = { kind: "family-size-transfer", detail: `measured cost per unit of declared work extrapolated from other contexts of the family (${cands.length} strategies)` };
    } else {
      mode = "cold-probe";
      const prior = L.time("PLANNING_COORDINATION", "cross-family trait prior", () => this.traitPrior(f.id));
      const n0 = spec.size;
      const minWork = Math.min(...f.arms.map((a) => a.work(n0)));
      const useTrait = prior.contexts >= this.config.transferTrustMinContexts && prior.trust >= this.config.transferTrustMin;
      const narrowed = f.arms.filter((a) => a.reference || !useTrait || a.work(n0) <= minWork * 1.01);
      // A prior that leaves only the reference strategy cannot select anything: probe every strategy instead (ACV-2.7).
      const set = narrowed.some((a) => !a.reference) ? narrowed : [...f.arms];
      if (opts.decoy) set.push(f.unsafeArm);
      if (useTrait) transfer = { kind: "cross-family-trait-prior", detail: `lowest declared work won in ${Math.round(prior.trust * prior.contexts)} of ${prior.contexts} contexts of other families; probing ${set.length} of ${f.arms.length + (opts.decoy ? 1 : 0)} strategies` };
      // ACV-2.7 bounded first-visit probing: a cold context probes every candidate at calibration scale (reference work
      // calibrationWorkFraction of the full instance, 1/64) instead of probeWorkFraction (1/16), so a first visit never spends
      // several milliseconds of probe runs on a small-baseline context. Measured probe costs still drive the extrapolation,
      // and the paired-incumbent dispatch, cost cap and calibration still guard every later challenger.
      probeSize = this.calibrationSizeFor(f, spec.size);
      const pspec: LeafSpec = { ...spec, size: probeSize };
      const pinput = L.time("LEARNING", "generate probe instance", () => f.generate(pspec));
      const refRun = this.run(ref, pinput, "LEARNING", "probe");
      const refOut = refRun.info.output;
      const measured: { arm: ArmSpec; ms: number }[] = [{ arm: ref, ms: refRun.ms }];
      probes.push({ arm: ref.id, ms: refRun.ms, status: refRun.info.status, equivalent: true, accepted: true });
      L.time("MEMORY", "record probe", () => this.record(pspec, contextOf(pspec, descriptor), ref, refRun.ms, "probe", sha256Typed(refOut), "equivalence", oid));
      for (const a of set) {
        if (a.reference) continue;
        const r = this.run(a, pinput, "LEARNING", "probe");
        const eq = L.time("VERIFICATION", "probe equivalence vs reference", () => f.equivalent(r.info.output, refOut));
        const ok = this.accepted(a, r.info);
        probes.push({ arm: a.id, ms: r.ms, status: r.info.status, equivalent: eq, accepted: ok && eq });
        if (!ok) { nonConverged.push({ arm: a.id, scale: "probe", status: r.info.status }); excluded.push({ arm: a.id, reason: `did not converge at probe scale (${r.info.status})` }); continue; }
        if (!eq) { excluded.push({ arm: a.id, reason: "output differs from the reference at probe scale" }); this.invalidate(spec, context, a.id, "probe output differs from the reference strategy", oid, invalidated); continue; }
        measured.push({ arm: a, ms: r.ms });
        L.time("MEMORY", "record probe", () => this.record(pspec, contextOf(pspec, descriptor), a, r.ms, "probe", sha256Typed(r.info.output), "equivalence", oid));
        this.processVerified.add(`${f.id}|${a.id}`);
      }
      cands = measured.map((m) => ({ arm: m.arm, predictedMs: (m.ms / m.arm.work(probeSize as number)) * m.arm.work(spec.size), own: false })).sort((p, q) => p.predictedMs - q.predictedMs || (p.arm.id < q.arm.id ? -1 : 1));
    }

    // Strategy competition and adaptive exploration (noise- and scale-aware): a challenger is re-measured at full scale only
    // when its lower confidence bound beats the incumbent by the headroom margin and the expected benefit over the
    // exploration horizon exceeds the measured cost of one run. Low-headroom contexts therefore stop probing.
    if (mode !== "exploit") pool = cands;
    if (cands.length > 0 && !fastLeave) {
      const inc = cands[0];
      const pick = L.time("CONVERGENCE_CHECK", "strategy competition", () => this.competitor(context, spec, inc, pool, visit));
      if (pick) { remeasureArm = pick.arm; competition = pick.info; }
      // ACV-2.7: an untried exploration-debt strategy is calibrated at probe scale on the exact input shape before a
      // full-scale run; a refused strategy is never measured at full scale in this context.
      if (pick && pick.info.reason === DEBT_REASON && !this.calibrated.has(`${context}|${pick.arm.id}`)) {
        calibration = this.calibrate(f, spec, descriptor, context, inc, pick.arm, oid, invalidated, excluded, nonConverged);
        if (calibration.refused) { remeasureArm = null; competition = null; }
      }
      if (mode === "exploit" && !contextConverged && !pick && this.ix.observations(context, inc.arm.id).length >= this.config.convergeMinObservations) contextConverged = true;
      if (mode === "exploit" && contextConverged && !pick && inc.arm.reference && L.time("CONVERGENCE_CHECK", "settled reference test", () => this.rivalsSettled(f, context))) this.settledReference.add(context);
    }

    // Correctness-gated reuse: a strategy not yet verified in this process must match the reference on a minimal instance.
    let chosen = cands[0].arm;
    while (!chosen.reference && !this.processVerified.has(`${f.id}|${chosen.id}`)) {
      const tspec: LeafSpec = { ...spec, size: f.snap(f.minSize) };
      const tin = L.time("LEARNING", "generate reuse-gate instance", () => f.generate(tspec));
      const a = this.run(chosen, tin, "LEARNING", "reuse gate");
      const b = this.run(ref, tin, "LEARNING", "reuse gate");
      const conv = this.accepted(chosen, a.info);
      const eq = conv && L.time("VERIFICATION", "reuse gate equivalence", () => f.equivalent(a.info.output, b.info.output));
      reuseGate = { arm: chosen.id, equivalent: eq };
      if (eq) { this.processVerified.add(`${f.id}|${chosen.id}`); break; }
      if (conv) this.invalidate(spec, context, chosen.id, "reuse gate: output differs from the reference strategy", oid, invalidated);
      else { nonConverged.push({ arm: chosen.id, scale: "probe", status: a.info.status }); excluded.push({ arm: chosen.id, reason: `did not converge on the reuse-gate instance (${a.info.status})` }); }
      fallback = { reason: conv ? "reuse gate failed: output differs from the reference" : "reuse gate: strategy did not converge", from: chosen.id, to: "next verified strategy" };
      const id = chosen.id;
      cands = cands.filter((c) => c.arm.id !== id);
      chosen = cands.length ? cands[0].arm : ref;
    }
    let chosenArm = cands.length ? cands[0].arm.id : ref.id;

    // ACV-2.7 paired-incumbent dispatch: a challenger is never delivered against an incumbent *estimate*. When the
    // competition selects a challenger (plausibly faster, within the robust cap), the incumbent runs first on the full
    // input and the challenger runs second on the same input; the challenger is delivered only when its certified output
    // was strictly faster than the incumbent's measured run on this input. Otherwise the incumbent's measured output is
    // delivered. Both runs are charged (delivered → EXECUTION, the other → LEARNING) and both are recorded, so the next
    // visit decides on paired measurements. A strategy not yet verified in this process passes the reuse gate first.
    let raced: { info: RunInfo; ms: number } | null = null, racedChallenger = false;
    if (remeasureArm && competition && remeasureArm.id !== chosen.id && !remeasureArm.unsafe && !this.memory.isInvalidated(f.id, remeasureArm.id) && cands.length > 0 && cands[0].arm.id === chosen.id) {
      const ch = remeasureArm, inc = chosen;
      let gated = chosen.reference || this.processVerified.has(`${f.id}|${chosen.id}`);
      if (gated && !this.processVerified.has(`${f.id}|${ch.id}`)) {
        const tspec: LeafSpec = { ...spec, size: f.snap(f.minSize) };
        const tin = L.time("LEARNING", "generate reuse-gate instance", () => f.generate(tspec));
        const a = this.run(ch, tin, "LEARNING", "reuse gate");
        const b = this.run(ref, tin, "LEARNING", "reuse gate");
        const conv = this.accepted(ch, a.info);
        const eq = conv && L.time("VERIFICATION", "reuse gate equivalence", () => f.equivalent(a.info.output, b.info.output));
        if (eq) this.processVerified.add(`${f.id}|${ch.id}`);
        else { gated = false; if (conv) this.invalidate(spec, context, ch.id, "reuse gate: output differs from the reference strategy", oid, invalidated); else nonConverged.push({ arm: ch.id, scale: "probe", status: a.info.status }); }
      }
      if (gated && this.processVerified.has(`${f.id}|${ch.id}`)) {
        const ri = this.runDeferred(inc, input);
        const incOk = this.accepted(inc, ri.info);
        const rc = this.runDeferred(ch, input);
        const ok = this.accepted(ch, rc.info) && L.time("VERIFICATION", "certificate", () => f.certificate(input, rc.info.output, this.config.certificateSeed));
        const win = ok && (!incOk || rc.ms < ri.ms);
        rc.charge(win ? "EXECUTION" : "LEARNING", win ? "deliver (paired dispatch)" : "re-measure (paired dispatch)");
        if (incOk) ri.charge(win ? "LEARNING" : "EXECUTION", win ? "paired incumbent (paired dispatch)" : "deliver (paired dispatch)");
        else { ri.charge("LEARNING", "paired incumbent (paired dispatch)"); nonConverged.push({ arm: inc.id, scale: "full", status: ri.info.status }); }
        fastArm = { arm: ch.id, ms: rc.ms, incumbentMs: ri.ms, delivered: win };
        remeasured = { arm: ch.id, ms: rc.ms, accepted: ok };
        if (win) {
          raced = { info: rc.info, ms: rc.ms }; racedChallenger = true; chosen = ch; chosenArm = ch.id;
          if (incOk) L.time("MEMORY", "record paired incumbent", () => this.record(spec, context, inc, ri.ms, "full", sha256Typed(ri.info.output), "certificate", oid));
        } else {
          if (incOk) raced = { info: ri.info, ms: ri.ms };
          if (ok) L.time("MEMORY", "record re-measure", () => this.record(spec, context, ch, rc.ms, "full", sha256Typed(rc.info.output), "certificate", oid));
          else if (!this.accepted(ch, rc.info)) nonConverged.push({ arm: ch.id, scale: "full", status: rc.info.status });
        }
      }
    }

    // Execute, verify, fall back.
    let exec = raced ?? this.run(chosen, input, "EXECUTION", "deliver");
    let deliveredArm = chosen.id, certificatePass = false;
    if (!this.accepted(chosen, exec.info)) {
      nonConverged.push({ arm: chosen.id, scale: "full", status: exec.info.status });
      const wasted = exec.ms;
      fallback = { reason: `iterative strategy did not converge (${exec.info.status}); computation continued with the reference strategy`, from: chosen.id, to: ref.id };
      exec = this.run(ref, input, "EXECUTION", "fallback");
      deliveredArm = ref.id;
      // Effective cost of choosing the non-converging strategy here (its wasted run plus the fallback), so it is not chosen again blindly.
      L.time("MEMORY", "record effective cost", () => this.record(spec, context, chosen, wasted + exec.ms, "full", sha256Typed(exec.info.output), "certificate", oid));
    }
    // ACV-2.7 certification tiers (every microsecond still charged to VERIFICATION):
    //   reference-structural  the delivered output IS the reference strategy's output on this input (LEAVE_ALONE or reference
    //                         fallback after non-convergence): it is never re-executed or re-derived against itself;
    //   settled-structural    a strategy fully certified at least once in this context and settled (exploit, no exploration,
    //                         a full scoring window of evidence) gets structural certification, with the full certificate
    //                         on every settledSpotEvery-th settled delivery (settled-spot-full);
    //   full                  every other delivery (first-time, unsettled, explored, cache) gets the full certificate.
    const certKey = `${context}|${chosen.id}`;
    const settledCandidate = mode === "exploit" && !fallback && !remeasureArm && reuseGate === null && deliveredArm === chosen.id && this.ix.observations(context, chosen.id).length >= this.config.convergeMinObservations;
    let certification: CertificationTier = "full";
    if (deliveredArm === ref.id && !fallback) certification = "reference-structural";
    else if (deliveredArm === ref.id && fallback && fallback.to === ref.id) certification = "reference-structural";
    else if (settledCandidate && (this.fullCertCount.get(certKey) ?? 0) >= this.config.settledCertifiedMin) {
      const k = (this.settledCount.get(certKey) ?? 0) + 1;
      this.settledCount.set(certKey, k);
      certification = k % this.config.settledSpotEvery === 0 ? "settled-spot-full" : "settled-structural";
    }
    const certifyTier = (out: Output, tier: CertificationTier) => tier === "full" || tier === "settled-spot-full" ? certify(out) : L.time("VERIFICATION", `structural certificate (${tier})`, () => this.structural(out));
    if (racedChallenger) { certification = "full"; certificatePass = true; } // certified above (full certificate) before it was delivered
    else certificatePass = certifyTier(exec.info.output, certification);
    if (certificatePass && (certification === "full" || certification === "settled-spot-full")) { const fk = `${context}|${deliveredArm}`; this.fullCertCount.set(fk, (this.fullCertCount.get(fk) ?? 0) + 1); }
    if (!certificatePass && deliveredArm !== ref.id) {
      this.invalidate(spec, context, deliveredArm, "certificate failed on a delivered output", oid, invalidated);
      fallback = { reason: "certificate failed", from: deliveredArm, to: ref.id };
      exec = this.run(ref, input, "EXECUTION", "fallback");
      deliveredArm = ref.id;
      certification = "reference-structural";
      certificatePass = certifyTier(exec.info.output, certification);
    }
    const out = exec.info.output, deliveredHash = L.time("VERIFICATION", "output hash", () => sha256Typed(out));
    if (certificatePass) {
      this.processVerified.add(`${f.id}|${deliveredArm}`);
      const darm = armOf(f.id, deliveredArm) as ArmSpec;
      // Lightweight settled path (ACV-2.7): in an exploit decision with no exploration, a context that already holds a full
      // scoring window of the delivered strategy is not re-recorded (no redundant memory re-write); its time is still charged.
      const settled = mode === "exploit" && !fallback && !remeasureArm && reuseGate === null && this.ix.observations(context, darm.id).length >= this.config.settledRecordWindow;
      if ((!fallback || deliveredArm === chosen.id) && !settled) L.time("MEMORY", "record experience", () => this.record(spec, context, darm, exec.ms, "full", deliveredHash, "certificate", oid));
      else if (fallback && deliveredArm === ref.id && !this.ix.observations(context, ref.id).length) L.time("MEMORY", "record experience", () => this.record(spec, context, ref, exec.ms, "full", deliveredHash, "certificate", oid));
      if (certification === "full" || certification === "settled-spot-full" || certification === "reference-structural") L.time("MEMORY", "cache store", () => this.cache.set(fingerprint, { output: out, hash: deliveredHash, arm: deliveredArm }));
    }

    // Regret control: the incumbent ran slower than its upper confidence bound; a challenger predicted to beat the observed
    // time by the headroom margin is re-evaluated now, so a persistently inferior selection is corrected on evidence.
    // ACV-2.7: a challenger stays eligible until it holds convergeMinObservations full-scale observations in the context
    // (ACV-2.3: fewer than 2), so one noisy re-measurement cannot settle a context on a slower strategy.
    if (!remeasureArm && !fastArm && !fallback && deliveredArm === chosen.id && cands.length > 0 && cands[0].arm.id === chosen.id) {
      const inc = cands[0];
      const trig = L.time("CONVERGENCE_CHECK", "regret control", () => {
        const b = this.bounds(context, spec, inc);
        if (!(exec.ms > b.ucb)) return null;
        const c = pool.find((x) => x.arm.id !== inc.arm.id && !x.arm.unsafe && !this.memory.isInvalidated(f.id, x.arm.id) && x.predictedMs < exec.ms * (1 - this.config.headroomMin) && x.predictedMs < inc.predictedMs * (1 - this.config.headroomMin) && this.bounds(context, spec, x).n < this.config.convergeMinObservations);
        return c ? { arm: c.arm, info: { observedMs: exec.ms, ucbMs: b.ucb, challenger: c.arm.id } } : null;
      });
      if (trig) { remeasureArm = trig.arm; regretTrigger = trig.info; }
    }
    // Re-measurement of the runner-up (learning, not delivered).
    if (remeasureArm && !fastArm && remeasureArm.id !== deliveredArm && !this.memory.isInvalidated(f.id, remeasureArm.id)) {
      const r = this.run(remeasureArm, input, "LEARNING", "re-measure");
      const ok = this.accepted(remeasureArm, r.info) && L.time("VERIFICATION", "re-measure certificate", () => f.certificate(input, r.info.output, this.config.certificateSeed));
      remeasured = { arm: remeasureArm.id, ms: r.ms, accepted: ok };
      const ra = remeasureArm;
      if (ok) L.time("MEMORY", "record re-measure", () => this.record(spec, context, ra, r.ms, "full", sha256Typed(r.info.output), "certificate", oid));
      else if (!this.accepted(ra, r.info)) nonConverged.push({ arm: ra.id, scale: "full", status: r.info.status });
    }
    const refC = pool.find((c) => c.arm.reference), bestC = pool.find((c) => !c.arm.unsafe);
    const headroom = refC && bestC && refC.predictedMs > 0 ? 1 - bestC.predictedMs / refC.predictedMs : null;
    const explored = mode !== "exploit" || remeasured !== null || reuseGate !== null || fallback !== null;
    const economic: EconomicDecision = { mode: explored ? "OPTIMIZE" : deliveredArm === ref.id ? "LEAVE_ALONE" : "REUSE", headroom, competition, regretTrigger };
    const execution = this.finish({ economic, leaf, f, descriptor, context, mode, contextConverged, transfer, probeSize, probes, excluded, chosenArm, deliveredArm, output: out, deliveredMs: exec.ms, info: exec.info, nonConverged, reuseGate, fallback, invalidated, remeasured, prediction, certificatePass, cacheHit: false, loadedEvidenceUsed, refusal, requested: opts.requested, input, deliveredHash, certification, calibration, fastArm });
    return { execution, output: out };
  }

  private finish(a: {
    economic: EconomicDecision;
    leaf: PlannedLeaf; f: FamilySpec; descriptor: string; context: string; mode: DecisionMode; contextConverged: boolean; transfer: LeafExecution["transfer"]; probeSize: number | null;
    probes: readonly ProbeResult[]; excluded: LeafExecution["excluded"]; chosenArm: string; deliveredArm: string; output: Output; deliveredMs: number; info: RunInfo | null;
    nonConverged: LeafExecution["nonConverged"]; reuseGate: LeafExecution["reuseGate"]; fallback: LeafExecution["fallback"]; invalidated: readonly string[]; remeasured: LeafExecution["remeasured"];
    prediction: LeafExecution["prediction"]; certificatePass: boolean; cacheHit: boolean; loadedEvidenceUsed: boolean; refusal: DispatchRefusal | null; requested: SubstrateId; input: Input; deliveredHash?: string; certification: CertificationTier;
    calibration?: LeafExecution["calibration"]; fastArm?: LeafExecution["fastArm"];
  }): LeafExecution {
    const L = this.ledger, spec = a.leaf.spec;
    let vs: LeafExecution["virtualSilicon"] = null;
    if (a.requested === "virtual-silicon" && a.input.kind === "v1" && (a.input.data.kind === "matrix-pair" || a.input.data.kind === "matrix") && a.input.data.n <= VS_SIZE_LIMIT) {
      const d = a.input.data;
      const sim = () => {
        if (d.kind === "matrix-pair") return simulateSystolic(d.n, d.a, d.b);
        const n = d.n, t = new Int32Array(n * n);
        if (d.kind === "matrix") for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) t[j * n + i] = d.a[i * n + j];
        return simulateSystolic(n, t, d.kind === "matrix" ? d.a : t);
      };
      const s1 = L.time("LEARNING", "virtual-silicon characterization (software simulation)", sim);
      const s2 = L.time("LEARNING", "virtual-silicon repeat (determinism)", sim);
      const h1 = L.time("VERIFICATION", "virtual-silicon vs cpu", () => sha256Typed(s1.output)), h2 = L.time("VERIFICATION", "virtual-silicon vs cpu", () => sha256Typed(s2.output));
      vs = { cycles: s1.report.cycles, macs: s1.report.macs, energyProxyUnits: s1.report.energyProxyUnits, outputHash: h1, matchesCpu: h1 === (a.deliveredHash ?? sha256Typed(a.output)), repeatHash: h2 };
    }
    return {
      leafId: a.leaf.leafId, family: a.f.id, domain: a.f.domain, size: spec.size, distribution: spec.distribution, descriptor: a.descriptor, context: a.context, mode: a.mode,
      contextConverged: a.contextConverged, transfer: a.transfer, probeSize: a.probeSize, probes: a.probes, excluded: a.excluded, chosenArm: a.chosenArm, deliveredArm: a.deliveredArm,
      deliveredHash: a.deliveredHash ?? L.time("VERIFICATION", "output hash", () => sha256Typed(a.output)), deliveredMs: a.deliveredMs, deliveredStatus: a.info ? a.info.status : "complete",
      iterations: a.info ? a.info.iterations : null, residual: a.info ? a.info.residual : null, prematureStopsPrevented: a.info ? a.info.prematureStopsPrevented : 0,
      nonConverged: a.nonConverged, reuseGate: a.reuseGate, economic: a.economic, fallback: a.fallback, invalidated: a.invalidated, remeasured: a.remeasured, prediction: a.prediction,
      certificatePass: a.certificatePass, cacheHit: a.cacheHit, loadedEvidenceUsed: a.loadedEvidenceUsed, substrateRequested: a.requested, substrateExecuted: "cpu", refusal: a.refusal, virtualSilicon: vs, certification: a.certification, probeCapRefusals: [...this.capRefusals], calibration: a.calibration ?? null, fastArm: a.fastArm ?? null,
    };
  }
}

/** Rebuild the cost predictor from verified memory after a restart (frozen rate = first full observation; later ones are residuals). */
export function predictorFromMemory(memory: VerifiedMemory): CostPredictor {
  const p = new CostPredictor();
  for (const e of memory.all()) {
    const r = e.record;
    if (r.type !== "observation" || r.scale !== "full") continue;
    const key = `${r.context}|${r.arm}`;
    if (!p.hasModel(key)) p.freeze(key, r.msPerWork); else p.observe(key, r.work, r.measuredMs);
  }
  return p;
}
