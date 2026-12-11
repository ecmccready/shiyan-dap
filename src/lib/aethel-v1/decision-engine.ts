/**
 * Aethel Node v1.0 — the unified computational decision engine. One interface (plan, decide, execute, verify,
 * recordExperience, assessEconomics) brings the seven capabilities together:
 *   1. adaptive compute — explore every candidate arm of a new context once, exploit the best verified arm, and
 *      re-measure the runner-up every `remeasureEvery` visits;
 *   2. persistent verified memory — every verified observation goes into the hash-chained VerifiedMemory;
 *   3. recursive composition — composite objectives are planned recursively into leaves and composed back;
 *   4. cross-environment transfer — an unseen family borrows the verified best arm (by role) of its source family and
 *      explores only that arm and its own baseline (conservative fallback to the baseline);
 *   5. cost-aware execution — every millisecond is charged to the full-cost ledger;
 *   6. prediction refinement — evidence-gated residual correction (frozen prediction kept exactly otherwise);
 *   7. correctness-gated reuse — a reused arm must pass the output certificate and a bit-exact probe against the
 *      baseline; a failure falls back to the baseline deterministically and invalidates the reuse entry.
 */
import { CostLedger } from "./ledger";
import { VerifiedMemory } from "./memory";
import { CostPredictor } from "./prediction";
import { bootstrapMean, bootstrapRelative, breakEven, median, type BootstrapResult } from "./stats";
import { hashOf, sha256Typed } from "./sha256";
import { dispatchWithFallback, type ComputeRegistry, type DispatchRefusal, type SubstrateId } from "./compute-abstraction";
import { armOf, contextOf, FAMILIES, isFamilyId, transferArm, type FamilyId, type LeafSpec, type WorkloadInput } from "./workloads";
import { CAPABILITIES, type ArmRun, type CapabilityId, type Characterization, type CustomerObjective, type Decision, type ExecutionPlan, type LeafExecution, type PlannedLeaf, type WorkloadRequest } from "./types";

export type EngineConfig = {
  readonly environment: string;
  readonly remeasureEvery: number;
  readonly probeSeed: number;
  readonly certificateSeed: number;
  readonly sizeLimits: Readonly<Record<FamilyId, readonly [number, number]>>;
};

export const SIZE_LIMITS: Readonly<Record<FamilyId, readonly [number, number]>> = {
  "int-matmul": [8, 320],
  "int-gram": [8, 320],
  "int-sort": [16, 400000],
  "modp-convolution": [8, 4096],
  "modp-poly-square": [8, 4096],
};

/** Cost-aware exploration: skip the full-size baseline run when the best explored arm costs at most half its prediction. */
export const BASELINE_SKIP_RATIO = 0.5;
/** Cost-aware re-measurement: only re-measure a runner-up predicted within 50% of the chosen arm. */
export const REMEASURE_GAP = 1.5;

export type PendingRun = { readonly arm: string; readonly ms: number; readonly output: Int32Array; readonly outputHash: string };
export type PendingExecution = { readonly leaf: PlannedLeaf; readonly decision: Decision; readonly runs: readonly PendingRun[]; readonly refusals: readonly DispatchRefusal[]; readonly requested: SubstrateId };

export type EconomicAssessment = {
  readonly objectives: number;
  readonly baselineTotalMs: number;
  readonly engineTotalMs: number;
  readonly deltaMs: number;
  readonly relativeGain: number;
  readonly meanDeltaCi: BootstrapResult;
  readonly relativeCi: BootstrapResult;
  readonly breakEvenIndex: number | null;
};

export class PlanError extends Error {}

export class AethelDecisionEngine {
  readonly capabilities: readonly CapabilityId[] = CAPABILITIES;
  private visits = new Map<string, number>();
  private probed = new Map<string, boolean>();

  constructor(
    readonly memory: VerifiedMemory,
    readonly ledger: CostLedger,
    readonly registry: ComputeRegistry,
    readonly predictor: CostPredictor,
    readonly config: EngineConfig,
  ) {}

  /** Recursive composition: a request tree becomes an ordered list of leaves with their paths. */
  plan(objective: CustomerObjective): ExecutionPlan {
    const leaves: PlannedLeaf[] = [];
    let maxDepth = 0;
    const walk = (req: WorkloadRequest, path: number[], depth: number) => {
      maxDepth = Math.max(maxDepth, depth);
      if (req.kind === "composite") {
        if (req.children.length === 0) throw new PlanError(`composite ${req.label} has no children`);
        req.children.forEach((c, i) => walk(c, [...path, i], depth + 1));
        return;
      }
      if (!isFamilyId(req.family)) throw new PlanError(`unknown workload family ${req.family}`);
      const [lo, hi] = this.config.sizeLimits[req.family];
      if (!Number.isInteger(req.size) || req.size < lo || req.size > hi) throw new PlanError(`size ${req.size} outside ${lo}..${hi} for ${req.family}`);
      const spec: LeafSpec = { family: req.family, size: req.size, seed: req.seed, ...(req.distribution ? { distribution: req.distribution } : {}) };
      leaves.push({ leafId: `${objective.objectiveId}/${path.length ? path.join(".") : "0"}`, path, spec, depth });
    };
    walk(objective.workload, [], 0);
    const capabilities: CapabilityId[] = ["adaptive-compute", "persistent-verified-memory", "cost-aware-execution", "prediction-refinement", "correctness-gated-reuse"];
    if (objective.workload.kind === "composite") capabilities.push("recursive-composition");
    if (leaves.some((l) => FAMILIES[l.spec.family].transferSource !== null)) capabilities.push("cross-environment-transfer");
    const body = { objectiveId: objective.objectiveId, leaves, maxDepth, composite: objective.workload.kind === "composite", capabilities };
    return { ...body, planHash: hashOf(body) };
  }

  characterize(leaf: PlannedLeaf): Characterization {
    const fam = FAMILIES[leaf.spec.family];
    const sizeClass = fam.sizeClass(leaf.spec.size);
    const context = contextOf(fam.id, sizeClass, leaf.spec.distribution);
    const ops = fam.ops(leaf.spec.size), bytes = fam.bytes(leaf.spec.size);
    const own = this.memory.armsWithEvidence(context).length > 0;
    const applicableCapability: CapabilityId = own ? "correctness-gated-reuse" : fam.transferSource ? "cross-environment-transfer" : "adaptive-compute";
    return { leafId: leaf.leafId, family: fam.id, kernelClass: fam.kernelClass, sizeClass, context, opsEstimate: ops, bytesEstimate: bytes, arithmeticIntensity: ops / bytes, applicableCapability, transferSource: fam.transferSource };
  }

  private scoreArm(context: string, arm: string, ops: number): number {
    const obs = this.memory.observations(context, arm).slice(-5);
    return median(obs.map((o) => o.msPerOp)) * ops;
  }

  /** Adaptive compute, transfer and reuse selection, with the cost prediction for exploit decisions. */
  decide(leaf: PlannedLeaf, ch: Characterization): Decision {
    const fam = FAMILIES[ch.family];
    const visit = this.visits.get(ch.context) ?? 0;
    this.visits.set(ch.context, visit + 1);
    const candidates = fam.arms.map((a) => a.id);
    const withEvidence = this.memory.armsWithEvidence(ch.context);
    const explored = candidates.filter((a) => a !== fam.baselineArm).every((a) => withEvidence.includes(a)) || (fam.transferSource !== null && withEvidence.length > 0);
    const base = { leafId: leaf.leafId, context: ch.context, conditionalBaselineMs: null };
    if (withEvidence.length > 0 && explored) {
      const ranked = withEvidence.map((a) => ({ a, s: this.scoreArm(ch.context, a, ch.opsEstimate) })).sort((x, y) => x.s - y.s || (x.a < y.a ? -1 : 1));
      const chosen = ranked[0].a;
      const runnerUp = ranked.length > 1 && ranked[1].s <= ranked[0].s * REMEASURE_GAP ? ranked[1].a : null;
      const remeasure = runnerUp !== null && visit % this.config.remeasureEvery === this.config.remeasureEvery - 1;
      const p = this.predictor.predict(`${ch.context}|${chosen}`, ch.opsEstimate);
      return { ...base, mode: remeasure ? "exploit-remeasure" : "exploit", runArms: remeasure && runnerUp ? [chosen, runnerUp] : [chosen], chosenArm: chosen, reuse: true, transferFrom: null, frozenPredictionMs: p ? p.frozenMs : null, refinedPredictionMs: p ? p.refinedMs : null, refinementFired: p ? p.fired : false };
    }
    if (fam.transferSource) {
      const srcContext = contextOf(fam.transferSource, ch.sizeClass);
      const srcEvidence = this.memory.armsWithEvidence(srcContext);
      const srcFam = FAMILIES[fam.transferSource];
      if (srcFam.arms.every((a) => srcEvidence.includes(a.id))) {
        const srcBest = srcEvidence.map((a) => ({ a, s: this.scoreArm(srcContext, a, ch.opsEstimate) })).sort((x, y) => x.s - y.s || (x.a < y.a ? -1 : 1))[0].a;
        const mapped = transferArm(fam.id, srcBest) ?? fam.baselineArm;
        const predictedBaseline = this.predictedBaselineMs(fam.id, ch.opsEstimate) ?? this.predictedBaselineMs(fam.transferSource, ch.opsEstimate);
        const conditional = mapped !== fam.baselineArm && predictedBaseline !== null;
        const runArms = mapped === fam.baselineArm ? [fam.baselineArm] : conditional ? [mapped] : [fam.baselineArm, mapped];
        return { ...base, mode: "transfer-explore", runArms, chosenArm: mapped, reuse: false, transferFrom: `${srcContext}|${srcBest}`, frozenPredictionMs: null, refinedPredictionMs: null, refinementFired: false, conditionalBaselineMs: conditional ? predictedBaseline : null };
      }
    }
    const predictedBaseline = this.predictedBaselineMs(fam.id, ch.opsEstimate);
    const runArms = predictedBaseline === null ? candidates : candidates.filter((a) => a !== fam.baselineArm);
    return { ...base, mode: "explore", runArms, chosenArm: fam.baselineArm, reuse: false, transferFrom: null, frozenPredictionMs: null, refinedPredictionMs: null, refinementFired: false, conditionalBaselineMs: predictedBaseline };
  }

  /** Predicted cost of a family's baseline arm from its verified observations in other contexts (median rate × ops). */
  private predictedBaselineMs(family: FamilyId, ops: number): number | null {
    const obs = this.memory.familyArmObservations(family, FAMILIES[family].baselineArm);
    return obs.length === 0 ? null : median(obs.map((o) => o.msPerOp)) * ops;
  }

  /** Dispatch every arm of the decision through the compute abstraction (CPU executes; other substrates refuse and fall back). */
  execute(leaf: PlannedLeaf, input: WorkloadInput, decision: Decision, requested: SubstrateId, crash = false): PendingExecution {
    if (crash) throw new Error("injected executor crash (pre-registered fault)");
    const runs: PendingRun[] = [];
    const refusals: DispatchRefusal[] = [];
    for (const arm of decision.runArms) {
      const d = dispatchWithFallback(this.registry, requested, { leaf: leaf.spec, input, arm });
      if (d.refusal && refusals.length === 0) refusals.push(d.refusal);
      if (!d.result.ok) throw new Error(`CPU refused ${arm}: ${d.result.message}`);
      runs.push({ arm, ms: d.result.timingMs, output: d.result.output, outputHash: d.result.outputHash });
    }
    const fam = FAMILIES[leaf.spec.family];
    if (decision.conditionalBaselineMs !== null && !decision.runArms.includes(fam.baselineArm)) {
      const best = Math.min(...runs.map((r) => r.ms));
      if (!(best <= BASELINE_SKIP_RATIO * decision.conditionalBaselineMs)) {
        const d = dispatchWithFallback(this.registry, "cpu", { leaf: leaf.spec, input, arm: fam.baselineArm });
        if (!d.result.ok) throw new Error(`CPU refused ${fam.baselineArm}`);
        runs.push({ arm: fam.baselineArm, ms: d.result.timingMs, output: d.result.output, outputHash: d.result.outputHash });
      }
    }
    return { leaf, decision, runs, refusals, requested };
  }

  private probe(family: FamilyId, arm: string): { equivalent: boolean; ms: number } {
    const key = `${family}|${arm}`;
    const fam = FAMILIES[family];
    const t0 = this.ledger.now();
    let equivalent = this.probed.get(key);
    if (equivalent === undefined) {
      if (arm === fam.baselineArm) equivalent = true;
      else {
        const spec = fam.probe(this.config.probeSeed);
        const input = fam.generate(spec);
        const a = armOf(family, arm), b = armOf(family, fam.baselineArm);
        equivalent = !!a && !!b && sha256Typed(a.run(input)) === sha256Typed(b.run(input));
      }
      this.probed.set(key, equivalent);
    }
    const ms = this.ledger.now() - t0;
    this.ledger.charge("VERIFICATION", `probe ${key}`, ms);
    return { equivalent, ms };
  }

  /** Certificates on every output, probe equivalence before an arm's output is accepted, delivery and fallback. */
  verify(pending: PendingExecution, input: WorkloadInput): { execution: LeafExecution; delivered: Int32Array } {
    const { leaf, decision } = pending;
    const fam = FAMILIES[leaf.spec.family];
    const runs: ArmRun[] = [];
    const probes: { arm: string; equivalent: boolean; ms: number }[] = [];
    const ok = new Map<string, boolean>();
    for (const r of pending.runs) {
      const t0 = this.ledger.now();
      const certificatePass = fam.certificate(input, r.output, this.config.certificateSeed);
      const certificateMs = this.ledger.now() - t0;
      this.ledger.charge("VERIFICATION", `certificate ${r.arm}`, certificateMs);
      runs.push({ arm: r.arm, ms: r.ms, outputHash: r.outputHash, certificatePass, certificateMs });
      let pass = certificatePass;
      if (pass) { const p = this.probe(fam.id, r.arm); probes.push({ arm: r.arm, ...p }); pass = p.equivalent; }
      ok.set(r.arm, pass);
    }
    let delivered: PendingRun | null = null;
    let fallback: LeafExecution["fallback"] = null;
    const invalidated: string[] = [];
    if (decision.mode === "exploit" || decision.mode === "exploit-remeasure") {
      const chosen = pending.runs.find((r) => r.arm === decision.chosenArm) ?? null;
      if (chosen && ok.get(chosen.arm)) delivered = chosen;
      else {
        invalidated.push(decision.chosenArm);
        this.ledger.time("MEMORY", "invalidate rejected reuse", () => this.memory.append({ type: "invalidation", context: decision.context, arm: decision.chosenArm, reason: "correctness gate failed on reuse", objectiveId: leaf.leafId.split("/")[0] }));
        fallback = { reason: "reused arm failed the correctness gate", from: decision.chosenArm, to: fam.baselineArm };
      }
    } else {
      const verified = pending.runs.filter((r) => ok.get(r.arm));
      delivered = verified.sort((x, y) => x.ms - y.ms)[0] ?? null;
      if (!delivered) fallback = { reason: "no explored arm passed the correctness gate", from: decision.chosenArm, to: fam.baselineArm };
    }
    let extraRun: PendingRun | null = null;
    if (!delivered) {
      const existing = pending.runs.find((r) => r.arm === fam.baselineArm && ok.get(r.arm));
      if (existing) delivered = existing;
      else {
        const d = dispatchWithFallback(this.registry, "cpu", { leaf: leaf.spec, input, arm: fam.baselineArm });
        if (!d.result.ok) throw new Error("baseline fallback refused");
        extraRun = { arm: fam.baselineArm, ms: d.result.timingMs, output: d.result.output, outputHash: d.result.outputHash };
        const t0 = this.ledger.now();
        const certificatePass = fam.certificate(input, extraRun.output, this.config.certificateSeed);
        const certificateMs = this.ledger.now() - t0;
        this.ledger.charge("VERIFICATION", "certificate fallback baseline", certificateMs);
        runs.push({ arm: extraRun.arm, ms: extraRun.ms, outputHash: extraRun.outputHash, certificatePass, certificateMs });
        ok.set(fam.baselineArm, certificatePass);
        delivered = extraRun;
      }
    }
    for (const r of pending.runs) this.ledger.charge(r === delivered ? "EXECUTION" : (decision.mode === "exploit" || decision.mode === "exploit-remeasure") && r.arm === decision.chosenArm ? "EXECUTION" : "LEARNING", `${r === delivered ? "delivered" : "not delivered"} ${r.arm}`, r.ms);
    if (extraRun) this.ledger.charge("EXECUTION", `fallback ${extraRun.arm}`, extraRun.ms);
    const sizeClass = fam.sizeClass(leaf.spec.size);
    const execution: LeafExecution = {
      leafId: leaf.leafId, family: fam.id, size: leaf.spec.size, sizeClass, decision, runs,
      deliveredArm: delivered.arm, deliveredHash: delivered.outputHash, deliveredMs: delivered.ms,
      verified: ok.get(delivered.arm) === true, probeChecks: probes, fallback, invalidated,
      substrateRequested: pending.requested, substrateExecuted: "cpu",
    };
    return { execution, delivered: delivered.output };
  }

  /** Persist every verified run as experience and update the predictor. */
  recordExperience(execution: LeafExecution, objectiveId: string): void {
    const fam = FAMILIES[execution.family];
    const ops = fam.ops(execution.size);
    this.ledger.time("MEMORY", "record experience", () => {
      for (const r of execution.runs) {
        const passedProbe = r.arm === fam.baselineArm || execution.probeChecks.some((p) => p.arm === r.arm && p.equivalent);
        if (!r.certificatePass || !passedProbe || execution.invalidated.includes(r.arm)) continue;
        const key = `${execution.decision.context}|${r.arm}`;
        const fresh = !this.predictor.hasModel(key);
        this.predictor.freeze(key, r.ms / ops);
        if (!fresh) this.predictor.observe(key, ops, r.ms);
        this.memory.append({ type: "observation", context: execution.decision.context, family: fam.id, sizeClass: execution.sizeClass, arm: r.arm, size: execution.size, ops, measuredMs: r.ms, msPerOp: r.ms / ops, outputHash: r.outputHash, certificate: "pass", environment: this.config.environment, objectiveId });
      }
    });
  }

  /** Paired economics over objectives: measured baseline cost vs full engine cost (learning and coordination included). */
  assessEconomics(baselineMs: readonly number[], engineMs: readonly number[], seed: number): EconomicAssessment {
    return assessEconomics(baselineMs, engineMs, seed);
  }
}

export function assessEconomics(baselineMs: readonly number[], engineMs: readonly number[], seed: number): EconomicAssessment {
  const diffs = baselineMs.map((b, i) => b - engineMs[i]);
  const bt = baselineMs.reduce((s, x) => s + x, 0), et = engineMs.reduce((s, x) => s + x, 0);
  return {
    objectives: baselineMs.length, baselineTotalMs: bt, engineTotalMs: et, deltaMs: bt - et, relativeGain: (bt - et) / bt,
    meanDeltaCi: bootstrapMean(diffs, seed), relativeCi: bootstrapRelative(baselineMs, engineMs, seed + 1), breakEvenIndex: breakEven(baselineMs, engineMs),
  };
}

/** Rebuild the cost predictor from verified memory after a restart (frozen rate = first observation; later ones are residuals). */
export function predictorFromMemory(memory: VerifiedMemory): CostPredictor {
  const p = new CostPredictor();
  for (const e of memory.all()) {
    const r = e.record;
    if (r.type !== "observation" || memory.observations(r.context, r.arm).length === 0) continue;
    const key = `${r.context}|${r.arm}`;
    if (!p.hasModel(key)) p.freeze(key, r.msPerOp);
    else p.observe(key, r.ops, r.measuredMs);
  }
  return p;
}
