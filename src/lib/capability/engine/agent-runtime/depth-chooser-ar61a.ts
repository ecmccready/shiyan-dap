/**
 * AR-6.1 Amendment A: the ADAPTIVE depth chooser (new, separate module). It picks Micro / Meso / Macro (inline / w4 / w8,
 * the AR-6.1 declared mapping) per CELL from measured, verified first-attempt costs of earlier development tasks, revises
 * its choice after measured failed selections, outputs a confidence per pick, and is FROZEN (a hashed policy) before any
 * evaluation task is seen. The existing chooser (tetrahedral/adaptive.ts) and the AR-6.1 adapter (routing-ar61.ts) are
 * NOT edited: they are imported and called unchanged, only for a cell the policy has never seen (fallback).
 * The module also owns the chooser's durable .self() file (schema ar61a-adaptive-self v1): calibration record, evidence,
 * frozen policy and its sha256, and an evaluation log that never feeds the policy.
 */
import { closeSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from "node:fs";
import { sha256Text, sortKeys } from "../hash";
import { ALLOCATIONS_AR5 } from "./dispatch-ar5";
import type { JobParamsAR5 } from "./kernels-ar5";
import { deriveConstantsAR5, memoryDemandAR5, workAR5, type ConstantsAR5 } from "./policy-ar5";
import { assertInsideDurableDirAR6, machineFingerprintAR6, type DurableCalibrationAR6 } from "./durable-ar6";
import { routeAR61, type AdapterAnchorsAR61 } from "./routing-ar61";

export const DEPTHS_AR61A = ["inline", "w4", "w8"] as const;
export type DepthAR61A = (typeof DEPTHS_AR61A)[number];
export const SCALE_OF_DEPTH_AR61A: Record<DepthAR61A, "Micro" | "Meso" | "Macro"> = { inline: "Micro", w4: "Meso", w8: "Macro" };

/** Declared constants (a priori; none fitted to evaluation data). */
export const N_EXPLORE_AR61A = 4;
export const SD_FLOOR_FRACTION_AR61A = 0.05;
export const UNSEEN_CELL_CONFIDENCE_AR61A = 1 / 3;

export const CELL_RULE_AR61A =
  "Cell (declared): key = family | w = floor(log2 work(p, 1)) | s = floor(log2 (work(p, 1) / work(p, 8))), from the public AR-5 work model (workAR5) of the task parameters only (no input data, no timing). Tasks of one cell share one policy entry.";
export const CHOOSER_RULE_AR61A =
  "Adaptive chooser (declared). Admissible depths: inline / w4 / w8 whose AR-5 memory demand (P0 constants) fits the memory budget (inline always). DEVELOPMENT (learning on): (1) if a revision is pending for the cell, pick the pending depth (mode revise); (2) else if an admissible depth has fewer than N_EXPLORE = 4 admitted samples, pick the one with the fewest (ties: shallower) (mode explore); (3) else pick the admissible depth with the lowest mean admitted cost (ties: shallower) (mode exploit). LEARNING: an outcome is admitted as a sample only if verified bit-exact on the first attempt within its bound; an unadmitted outcome counts as a failed selection of that depth. A FAILED SELECTION is an exploit pick whose admitted measured cost exceeds the current mean of another admissible depth with >= 1 sample, or any unadmitted outcome; after a failed selection the next visit of that cell is a revision probe of the other admissible depth with the lowest mean (or the fewest samples if none has a mean), so the policy is revised from measured failures. FREEZE (end of development, before any evaluation task): per cell, pick = argmin mean admitted cost over admissible depths with >= 1 sample (ties shallower); confidence as below; the policy is hashed (sha256 of its canonical JSON) and never changes afterwards (learn() refuses while frozen). WARMUP rounds (excluded from every total) neither learn nor change the evidence. EVALUATION: pick = the frozen entry of the task's cell; a cell absent from the policy falls back to the unchanged AR-6.1 routing option (routeAR61 with empty memory) with confidence 1/3.";
export const CONFIDENCE_RULE_AR61A =
  "Confidence (declared): for pick p in its cell, conf = PRODUCT over other admissible depths o with >= 1 sample of Phi((mu_o - mu_p) / sqrt(s_o^2 + s_p^2)), mu = mean admitted cost, s = max(sample standard deviation (n - 1), 0.05 x mu) (0.05 x mu when n = 1); Phi = standard normal CDF (Abramowitz-Stegun 7.1.26 erf). It estimates P(the pick is the cheapest depth on a new task of the cell). A cell with no other sampled depth has conf 1; an unseen cell 1/3.";

export const cellKeyAR61A = (p: JobParamsAR5): string => {
  const w1 = workAR5(p, 1), w8 = workAR5(p, 8);
  return `${p.kind}|w${Math.floor(Math.log2(Math.max(1, w1)))}|s${Math.floor(Math.log2(Math.max(1, w1 / Math.max(1e-12, w8))))}`;
};

function phi(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sdOf = (xs: readonly number[]) => { const m = mean(xs); const s = xs.length > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)) : 0; return Math.max(s, SD_FLOOR_FRACTION_AR61A * m); };

export type CellEvidenceAR61A = { samples: Record<DepthAR61A, number[]>; failures: Record<DepthAR61A, number>; visits: number; revisions: number; pendingRevision: DepthAR61A | null; admissible: DepthAR61A[] };
export type PolicyEntryAR61A = { readonly pick: DepthAR61A; readonly confidence: number; readonly admissible: readonly DepthAR61A[]; readonly n: Record<DepthAR61A, number>; readonly mean: Record<DepthAR61A, number | null>; readonly sd: Record<DepthAR61A, number | null>; readonly failures: Record<DepthAR61A, number>; readonly revisions: number };
export type PolicyAR61A = { readonly cells: Record<string, PolicyEntryAR61A> };
export type PickAR61A = { readonly choice: DepthAR61A; readonly scale: "Micro" | "Meso" | "Macro"; readonly confidence: number; readonly mode: "revise" | "explore" | "exploit" | "frozen" | "fallback"; readonly cell: string; readonly admissible: readonly DepthAR61A[] };

const canon = (v: unknown) => JSON.stringify(sortKeys(v));
const checksum = (v: unknown) => sha256Text(canon(v));
export const policySha256AR61A = (p: PolicyAR61A) => checksum(p);

function confidenceOf(ev: CellEvidenceAR61A, pick: DepthAR61A): number {
  const sp = ev.samples[pick];
  if (sp.length === 0) return 1 / Math.max(1, ev.admissible.length);
  let c = 1;
  for (const o of ev.admissible) {
    if (o === pick || ev.samples[o].length === 0) continue;
    const so = ev.samples[o];
    c *= phi((mean(so) - mean(sp)) / Math.sqrt(sdOf(so) ** 2 + sdOf(sp) ** 2));
  }
  return c;
}
const argminMean = (ev: CellEvidenceAR61A, among: readonly DepthAR61A[]): DepthAR61A | null => {
  let best: DepthAR61A | null = null, bm = Infinity;
  for (const d of DEPTHS_AR61A) if (among.includes(d) && ev.samples[d].length > 0) { const m = mean(ev.samples[d]); if (m < bm) { bm = m; best = d; } }
  return best;
};

/** The frozen policy is a pure function of the evidence (re-derived on load: policy / evidence mismatch is refused). */
export function policyFromEvidenceAR61A(evidence: Record<string, CellEvidenceAR61A>): PolicyAR61A {
  const cells: Record<string, PolicyEntryAR61A> = {};
  for (const key of Object.keys(evidence).sort()) {
    const ev = evidence[key]!;
    const pick = argminMean(ev, ev.admissible) ?? "inline";
    const rec = <T,>(f: (d: DepthAR61A) => T) => Object.fromEntries(DEPTHS_AR61A.map((d) => [d, f(d)])) as Record<DepthAR61A, T>;
    cells[key] = { pick, confidence: confidenceOf(ev, pick), admissible: [...ev.admissible], n: rec((d) => ev.samples[d].length), mean: rec((d) => (ev.samples[d].length ? mean(ev.samples[d]) : null)), sd: rec((d) => (ev.samples[d].length ? sdOf(ev.samples[d]) : null)), failures: rec((d) => ev.failures[d]), revisions: ev.revisions };
  }
  return { cells };
}

export class DepthChooserAR61A {
  evidence: Record<string, CellEvidenceAR61A> = {};
  policy: PolicyAR61A | null = null;
  policySha256: string | null = null;
  readonly events: { kind: "admit" | "unadmitted" | "failed-selection" | "revision" | "learn-refused-frozen"; cell: string; depth: DepthAR61A; detail: string }[] = [];
  evalObservations = 0;

  get frozen(): boolean { return this.policy !== null; }

  static admissibleAR61A(p: JobParamsAR5, k: ConstantsAR5, budget: number): DepthAR61A[] {
    return DEPTHS_AR61A.filter((d) => d === "inline" || memoryDemandAR5(p, ALLOCATIONS_AR5.find((a) => a.id === d)!, k) <= budget);
  }

  /** `learning` = false (warmup) leaves the evidence untouched (no visit, no revision consumed). */
  pick(p: JobParamsAR5, k: ConstantsAR5, budget: number, anchors: AdapterAnchorsAR61, learning = true): PickAR61A {
    const cell = cellKeyAR61A(p);
    if (this.policy) {
      const entry = this.policy.cells[cell];
      if (entry) return { choice: entry.pick, scale: SCALE_OF_DEPTH_AR61A[entry.pick], confidence: entry.confidence, mode: "frozen", cell, admissible: entry.admissible };
      const r = routeAR61(p, k, budget, {}, 0, anchors);
      const choice = (DEPTHS_AR61A as readonly string[]).includes(r.choice) ? (r.choice as DepthAR61A) : "inline";
      return { choice, scale: SCALE_OF_DEPTH_AR61A[choice], confidence: UNSEEN_CELL_CONFIDENCE_AR61A, mode: "fallback", cell, admissible: DepthChooserAR61A.admissibleAR61A(p, k, budget) };
    }
    const admissible = DepthChooserAR61A.admissibleAR61A(p, k, budget);
    if (!learning) {
      const e0 = this.evidence[cell];
      const choice = e0 ? (admissible.find((d) => e0.samples[d].length < N_EXPLORE_AR61A) ?? argminMean(e0, admissible) ?? "inline") : "inline";
      return { choice, scale: SCALE_OF_DEPTH_AR61A[choice], confidence: e0 ? confidenceOf(e0, choice) : 1 / admissible.length, mode: "explore", cell, admissible };
    }
    const ev = (this.evidence[cell] ??= { samples: { inline: [], w4: [], w8: [] }, failures: { inline: 0, w4: 0, w8: 0 }, visits: 0, revisions: 0, pendingRevision: null, admissible });
    ev.admissible = admissible;
    ev.visits += 1;
    let choice: DepthAR61A, mode: PickAR61A["mode"];
    if (ev.pendingRevision !== null && admissible.includes(ev.pendingRevision)) { choice = ev.pendingRevision; mode = "revise"; ev.pendingRevision = null; }
    else {
      ev.pendingRevision = null;
      const under = admissible.filter((d) => ev.samples[d].length < N_EXPLORE_AR61A);
      if (under.length > 0) { choice = under.reduce((b, d) => (ev.samples[d].length < ev.samples[b].length ? d : b)); mode = "explore"; }
      else { choice = argminMean(ev, admissible) ?? "inline"; mode = "exploit"; }
    }
    return { choice, scale: SCALE_OF_DEPTH_AR61A[choice], confidence: confidenceOf(ev, choice), mode, cell, admissible };
  }

  /** Development learning. Refused (no change) while frozen. Returns whether the outcome was admitted as a sample. */
  learn(pick: PickAR61A, outcome: { cost: number; verified: boolean; firstAttemptWithinBound: boolean }): { admitted: boolean; failed: boolean; refused: boolean } {
    if (this.frozen) { this.events.push({ kind: "learn-refused-frozen", cell: pick.cell, depth: pick.choice, detail: "policy frozen" }); return { admitted: false, failed: false, refused: true }; }
    const ev = this.evidence[pick.cell];
    if (!ev) throw new Error(`learn() for an unvisited cell ${pick.cell}`);
    const others = ev.admissible.filter((d) => d !== pick.choice);
    const runnerUp = () => argminMean(ev, others) ?? (others.length ? others.reduce((b, d) => (ev.samples[d].length < ev.samples[b].length ? d : b)) : null);
    if (!(outcome.verified && outcome.firstAttemptWithinBound && Number.isFinite(outcome.cost))) {
      ev.failures[pick.choice] += 1;
      ev.pendingRevision = runnerUp();
      this.events.push({ kind: "unadmitted", cell: pick.cell, depth: pick.choice, detail: "not verified on the first attempt within the bound" });
      if (ev.pendingRevision) { ev.revisions += 1; this.events.push({ kind: "revision", cell: pick.cell, depth: ev.pendingRevision, detail: "after an unadmitted outcome" }); }
      return { admitted: false, failed: true, refused: false };
    }
    let failed = false;
    if (pick.mode === "exploit") {
      const cheaperOther = others.some((d) => ev.samples[d].length > 0 && mean(ev.samples[d]) < outcome.cost);
      if (cheaperOther) {
        failed = true;
        ev.failures[pick.choice] += 1;
        ev.pendingRevision = runnerUp();
        ev.revisions += 1;
        this.events.push({ kind: "failed-selection", cell: pick.cell, depth: pick.choice, detail: `measured ${outcome.cost.toFixed(6)} above another depth's mean` });
        if (ev.pendingRevision) this.events.push({ kind: "revision", cell: pick.cell, depth: ev.pendingRevision, detail: "probe the runner-up next visit" });
      }
    }
    ev.samples[pick.choice].push(outcome.cost);
    this.events.push({ kind: "admit", cell: pick.cell, depth: pick.choice, detail: pick.mode });
    return { admitted: true, failed, refused: false };
  }

  freeze(): { policy: PolicyAR61A; sha256: string } {
    if (this.policy) throw new Error("already frozen");
    this.policy = policyFromEvidenceAR61A(this.evidence);
    this.policySha256 = policySha256AR61A(this.policy);
    return { policy: this.policy, sha256: this.policySha256 };
  }

  /** Evaluation outcomes are logged (counted) only; they never reach the evidence or the policy. */
  observeEval(): void { this.evalObservations += 1; }
}

// ---------------------------------------------------------------------------
// Durable .self() of the adaptive chooser

export const ADAPTIVE_SCHEMA_AR61A = "ar61a-adaptive-self";
export const ADAPTIVE_SCHEMA_VERSION_AR61A = 1;
export const ADAPTIVE_DURABLE_RULE_AR61A =
  "Adaptive durable .self() (declared): one JSON file (schema ar61a-adaptive-self v1) holding the preregistration hash, the machine fingerprint, a generation counter, the writer, the P0 calibration record (AR-6 format, checksummed), the development evidence (per-cell admitted samples, failures, revisions), the frozen flag, the policy and its sha256, and an evaluation-observation counter (never read by the policy); a file checksum (sha256 of the canonical body). Written atomically (tmp + fsync + rename) inside the run-data directory only. Load refuses: unparsable file, other schema / version, checksum mismatch, other preregistration, other machine fingerprint, tampered or unverified calibration or constants that do not re-derive from the medians, a policy sha256 that does not match the policy, or a frozen policy that does not re-derive from the stored evidence (policy / evidence mismatch).";

export type AdaptiveFileAR61A = {
  schema: string; schemaVersion: number; preregistrationHash: string; machineFingerprint: string; generation: number; writer: { phase: string; pid: number; round: number };
  calibration: DurableCalibrationAR6; evidence: Record<string, CellEvidenceAR61A>; frozen: boolean; policy: PolicyAR61A | null; policySha256: string | null; evalObservations: number; fileChecksum: string;
};

export function adaptiveFileTextAR61A(chooser: DepthChooserAR61A, input: { calibration: DurableCalibrationAR6; preregistrationHash: string; generation: number; writer: { phase: string; pid: number; round: number } }): string {
  const body = {
    schema: ADAPTIVE_SCHEMA_AR61A, schemaVersion: ADAPTIVE_SCHEMA_VERSION_AR61A, preregistrationHash: input.preregistrationHash, machineFingerprint: machineFingerprintAR6().sha256,
    generation: input.generation, writer: input.writer, calibration: input.calibration, evidence: chooser.evidence, frozen: chooser.frozen, policy: chooser.policy, policySha256: chooser.policySha256, evalObservations: chooser.evalObservations,
  };
  return `${canon({ ...body, fileChecksum: checksum(body) })}\n`;
}

export type AdaptivePersistAR61A = { readonly ok: boolean; readonly reason: string | null; readonly bytes: number; readonly fileSha256: string | null; readonly generation: number; readonly policySha256: string | null; readonly frozen: boolean };
export function persistAdaptiveAR61A(path: string, dir: string, chooser: DepthChooserAR61A, input: Parameters<typeof adaptiveFileTextAR61A>[1]): AdaptivePersistAR61A {
  const guard = assertInsideDurableDirAR6(path, dir);
  if (guard !== null) return { ok: false, reason: guard, bytes: 0, fileSha256: null, generation: input.generation, policySha256: chooser.policySha256, frozen: chooser.frozen };
  const text = adaptiveFileTextAR61A(chooser, input);
  const tmp = `${path}.tmp-${process.pid}`;
  const fd = openSync(tmp, "w");
  writeSync(fd, text);
  fsyncSync(fd);
  closeSync(fd);
  renameSync(tmp, path);
  return { ok: true, reason: null, bytes: Buffer.byteLength(text), fileSha256: sha256Text(text), generation: input.generation, policySha256: chooser.policySha256, frozen: chooser.frozen };
}

export type AdaptiveLoadAR61A = { readonly accepted: boolean; readonly reason: string | null; readonly fileSha256: string | null; readonly bytes: number; readonly generation: number | null; readonly chooser: DepthChooserAR61A; readonly calibration: DurableCalibrationAR6 | null; readonly constants: ConstantsAR5 | null; readonly policySha256: string | null };
export function loadAdaptiveAR61A(path: string, expected: { preregistrationHash: string }): AdaptiveLoadAR61A {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { return { accepted: false, reason: "file missing", fileSha256: null, bytes: 0, generation: null, chooser: new DepthChooserAR61A(), calibration: null, constants: null, policySha256: null }; }
  const sha = sha256Text(text);
  const refuse = (reason: string): AdaptiveLoadAR61A => ({ accepted: false, reason, fileSha256: sha, bytes: Buffer.byteLength(text), generation: null, chooser: new DepthChooserAR61A(), calibration: null, constants: null, policySha256: null });
  let file: AdaptiveFileAR61A;
  try { file = JSON.parse(text) as AdaptiveFileAR61A; } catch { return refuse("unparsable file"); }
  if (file.schema !== ADAPTIVE_SCHEMA_AR61A || file.schemaVersion !== ADAPTIVE_SCHEMA_VERSION_AR61A) return refuse("other schema or version");
  const { fileChecksum, ...body } = file;
  if (checksum(body) !== fileChecksum) return refuse("file checksum mismatch (tampered)");
  if (file.preregistrationHash !== expected.preregistrationHash) return refuse("stale: another preregistration");
  if (file.machineFingerprint !== machineFingerprintAR6().sha256) return refuse("stale: another machine fingerprint");
  const cal = file.calibration;
  if (!cal || checksum(cal.body) !== cal.checksum) return refuse("tampered calibration record");
  if (!cal.body.verified) return refuse("unverified calibration record");
  if (canon(deriveConstantsAR5(cal.body.medians)) !== canon(cal.body.constants)) return refuse("constants do not re-derive from the medians");
  if (file.frozen) {
    if (!file.policy || file.policySha256 !== policySha256AR61A(file.policy)) return refuse("policy sha256 mismatch");
    if (canon(policyFromEvidenceAR61A(file.evidence)) !== canon(file.policy)) return refuse("policy / evidence mismatch");
  } else if (file.policy !== null || file.policySha256 !== null) return refuse("unfrozen file carries a policy");
  const chooser = new DepthChooserAR61A();
  chooser.evidence = file.evidence;
  chooser.policy = file.policy;
  chooser.policySha256 = file.policySha256;
  chooser.evalObservations = file.evalObservations;
  return { accepted: true, reason: null, fileSha256: sha, bytes: Buffer.byteLength(text), generation: file.generation, chooser, calibration: cal, constants: cal.body.constants, policySha256: file.policySha256 };
}
