/**
 * TRC-1 + ACVR-2 Amendment I — Workspace oversight with I1, the evidence-gated prediction refinement (protocol-i.ts
 * I1_RULE). #117's OversightE (history, drift flags, decision-order counts) and its length slope (logFactorE(...).b,
 * ridge 20) and #120's H1 (logFactorH) are imported read-only and unchanged. Two causal candidate corrections are
 * computed from earlier workloads only: c_H = H1's g + p + b and c_G = g + b (global median shrunk by n / (n + 64) plus
 * the length slope). A candidate is applied only when its measured prequential gain over the frozen prediction has a
 * t-statistic above 1 (at least 5 recorded gains); otherwise the refined prediction is the frozen prediction exactly.
 * The frozen model is never changed. Prediction only.
 */
import { OversightE, logFactorE, type RefineEntryE } from "@/lib/capability/engine/trc1e/workspace/oversight-e";
import { logFactorH } from "@/lib/capability/engine/trc1h/workspace/oversight-h";
import { scaledModelC } from "@/lib/capability/engine/trc1c/workspace/oversight-c";
import type { CostModelACVR2 } from "@/engine/memory/policy-memory";
import type { PredictionACVR2 } from "@/engine/acvr2/engine-acvr2";

/** I1's gate: apply a candidate only if t = mean(gain) / (sd(gain) / sqrt(n)) exceeds this. */
export const I1_GAIN_T = 1;
/** I1's minimum number of recorded gains before a candidate can be applied. */
export const I1_MIN_GAINS = 5;
/** Shrinkage of the global median in c_G (n / (n + 64), as H1's g). */
export const I1_GLOBAL_SHRINKAGE = 64;
export type I1Candidate = "H" | "G";
export type RefineEntryI = RefineEntryE & { readonly process?: string; readonly gainH?: number; readonly gainG?: number };

const median = (x: readonly number[]) => { const s = [...x].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
/** t-statistic of the mean (sample standard deviation); 0 when fewer than 3 values or no spread. */
export function tStatI(xs: readonly number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const m = xs.reduce((s, v) => s + v, 0) / n;
  const v = xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1);
  return v > 0 ? m / Math.sqrt(v / n) : 0;
}
/** The two candidate log corrections for a workload of length L in process `process`, from the earlier history only. */
export function candidatesI(history: readonly RefineEntryI[], L: number, process: string): { H: number; G: number } {
  const n = history.length;
  if (n === 0) return { H: 0, G: 0 };
  const h = logFactorH(history, L, process);
  const g = (median(history.map((x) => x.logRatio)) * n) / (n + I1_GLOBAL_SHRINKAGE);
  return { H: h.g + h.p + h.b, G: g + logFactorE(history, L).b };
}
/** I1's decision: the candidate applied (or null = the frozen prediction exactly) and the evidence behind it. */
export function decideI(history: readonly RefineEntryI[], L: number, process: string): { chosen: I1Candidate | null; c: number; cH: number; cG: number; tH: number; tG: number; n: number } {
  const cand = candidatesI(history, L, process);
  const gH = history.map((x) => x.gainH ?? 0), gG = history.map((x) => x.gainG ?? 0);
  const n = history.length;
  const tH = tStatI(gH), tG = tStatI(gG);
  let chosen: I1Candidate | null = null, best = I1_GAIN_T;
  if (n >= I1_MIN_GAINS) { if (tH > best) { chosen = "H"; best = tH; } if (tG > best) { chosen = "G"; best = tG; } }
  return { chosen, c: chosen === "H" ? cand.H : chosen === "G" ? cand.G : 0, cH: cand.H, cG: cand.G, tH, tG, n };
}

/** OversightE with I1's refined model (history entries carry their process and both candidates' prequential gains). */
export class OversightGatedI extends OversightE {
  declare history: RefineEntryI[];
  /** The fresh-process phase this oversight instance runs in (P2a, P2b, P4, P5, P6 or P3). */
  process = "none";
  records: { workload: string; process: string; chosen: I1Candidate | null; c: number; cH: number; cG: number; tH: number; tG: number; n: number; factor: number }[] = [];
  private pending: ReturnType<typeof decideI> = { chosen: null, c: 0, cH: 0, cG: 0, tH: 0, tG: 0, n: 0 };
  refinedForWorkload(frozen: CostModelACVR2, L: number): CostModelACVR2 {
    this.pending = decideI(this.history, L, this.process);
    this.lastFactor = this.pending.chosen === null ? 1 : Math.exp(this.pending.c);
    return this.pending.chosen === null ? { ...frozen } : scaledModelC(frozen, this.lastFactor);
  }
  noteRefinement(workload: string): void {
    this.records.push({ workload, process: this.process, ...this.pending, factor: this.lastFactor });
  }
  observeE(workload: string, L: number, frozen: CostModelACVR2, p: PredictionACVR2): void {
    const before = this.history.length;
    // When I1 keeps the frozen prediction, the declared refined prediction IS the frozen prediction exactly; the engine's
    // separately summed refinedNs can differ from frozenNs by floating-point summation order (about 1e-16 relative), so
    // the frozen value is recorded to keep "factor 1" exact in the prediction records NC2 / RNC2 read.
    super.observeE(workload, L, frozen, this.pending.chosen === null ? { ...p, refinedNs: p.frozenNs } : p);
    if (this.history.length > before) {
      const e = this.history[this.history.length - 1]!;
      const lf = e.logRatio;
      this.history[this.history.length - 1] = { ...e, process: this.process, gainH: Math.abs(lf) - Math.abs(lf - this.pending.cH), gainG: Math.abs(lf) - Math.abs(lf - this.pending.cG) };
    }
    const next = decideI(this.history, L, this.process);
    this.refined = next.chosen === null ? { ...frozen } : scaledModelC(frozen, Math.exp(next.c));
  }
}
