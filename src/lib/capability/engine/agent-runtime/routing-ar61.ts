/**
 * AR-6.1: the multiscale routing option (Micro / Meso / Macro). A DECLARED MAPPING onto existing code plus one small new
 * input adapter. The scale is chosen by the existing tetrahedral depth chooser, src/lib/capability/engine/tetrahedral/
 * adaptive.ts (selectInitialDepth and adjustDepth, called unchanged, weights 0.45 / 0.35 / 0.20 and thresholds 0.40 / 0.70
 * as they are). Depths 1 / 2 / 3 are Micro / Meso / Macro and map onto the existing AR-5 CPU allocations inline / w4 / w8.
 * The tetrahedral hierarchy has 1, 4 and 16 cells at depths 1, 2 and 3; the machine has N = 8 logical cores, so Macro
 * (16 cells) -> w8 (8 worker threads) is NOT a one-to-one correspondence; Meso (4 cells) -> w4 is. The only new code is
 * the adapter below, which maps a job's parameters (through the arm's calibration constants) and the arm's remembered
 * verified costs (durable .self() + in-process recursion) to the chooser's four inputs. It is not a new routing policy:
 * it does not minimise any cost; the chooser thresholds its unchanged weighted score.
 * The divergence-free condition (div X = 0) is a DESIGN HYPOTHESIS for adaptive information routing. It is recorded, and
 * the inflow = outflow work-unit property is measured per round per scale; it is not a success criterion.
 */
import { adjustDepth, selectInitialDepth, type AdaptiveDepth, type DepthDecision, type IntermediateVerification, type ProblemDescription } from "../tetrahedral/adaptive";
import { ALLOCATIONS_AR5, type AllocationIdAR5 } from "./dispatch-ar5";
import { memoryDemandAR5, predictAR5, workAR5, type ConstantsAR5, type DecisionAR5 } from "./policy-ar5";
import type { JobParamsAR5 } from "./kernels-ar5";

export const CHOOSER_SOURCE_AR61 = "src/lib/capability/engine/tetrahedral/adaptive.ts";
export const SCALES_AR61 = ["Micro", "Meso", "Macro"] as const;
export type ScaleAR61 = (typeof SCALES_AR61)[number];
export const SCALE_OF_DEPTH_AR61: Record<AdaptiveDepth, ScaleAR61> = { 1: "Micro", 2: "Meso", 3: "Macro" };
export const ALLOCATION_OF_DEPTH_AR61: Record<AdaptiveDepth, AllocationIdAR5> = { 1: "inline", 2: "w4", 3: "w8" };
export const DEPTH_OF_ALLOCATION_AR61: Partial<Record<AllocationIdAR5, AdaptiveDepth>> = { inline: 1, w4: 2, w8: 3 };
/** Every scale's allocation must be one of the existing AR-5 allocations (checked). */
export const SCALE_ALLOCATIONS_AR61: readonly AllocationIdAR5[] = ["inline", "w4", "w8"];
/** All logical cores are available to the routing option (declared): availableResources = 1, so the chooser's resource cap is depth 3. */
export const AVAILABLE_RESOURCES_AR61 = 1;

export const MAPPING_RULE_AR61 =
  "Declared mapping (no new routing policy). Micro = tetrahedral depth 1 (one cell) -> AR-5 allocation inline (main thread, 1 core held). Meso = depth 2 (4-cell cluster) -> w4 (4 worker threads, 5 cores held). Macro = depth 3 (16-cell recursive cluster) -> w8 (8 worker threads, 9 cores held). Macro -> w8 is not one-to-one: 16 cells are run as 8 worker threads because the machine has N = 8 logical cores. Allocation w1 is not a scale and is never chosen by the routing option. The chooser is selectInitialDepth / adjustDepth from src/lib/capability/engine/tetrahedral/adaptive.ts, called unchanged (score = 0.45 complexity + 0.35 uncertainty + 0.20 expectedValue; depth 1 below 0.40, 2 below 0.70, else 3; resource cap from availableResources; adjust rule as written there).";

export type AdapterAnchorsAR61 = { readonly tLo: number; readonly tHi: number };

export const ADAPTER_RULE_AR61 =
  "Input adapter (the only new routing code; formulas declared before any run; constants derived from the sealed AR-6 data, never from AR-6.1 results). For job parameters p, the arm's calibration constants K (the P0 calibration loaded from durable .self()), and the arm's remembered verified costs M (per allocation, admitted by the unchanged AR-5a instance recall): (1) For each scale allocation a in {inline, w4, w8}: C_a = the median of M[a] if M[a] is non-empty, else max(alpha_c + beta_c W_a, floor_c) with K's cost fit (the AR-5 rule that a remembered verified cost replaces the calibrated prediction). (2) T = max(alpha_t + beta_t W_inline, floor_t) with K's inline wall-clock fit (predicted Micro wall-clock, seconds). complexity = clamp01(ln(T / T_lo) / ln(T_hi / T_lo)), where T_lo and T_hi are the smallest and largest predicted inline wall-clock over the 13 AR-6 test jobs under the AR-6 P0 constants (ar-6-calibration.json, sha256-pinned). (3) uncertainty = 1 / (1 + n), n = the number of remembered verified records for the job over all allocations. (4) expectedValue = clamp01(1 - min(C_w4, C_w8) / C_inline): the fraction of the Micro cost that the cheaper larger scale is expected to save (0 when scaling up is not expected to pay). (5) availableResources = 1. clamp01(x) = min(1, max(0, x)).";

export const COMBINE_RULE_AR61 =
  "How the complete arm combines the chooser with AR-6 recursion (declared). Per job and measured round: A1 observe = the unchanged AR-5a instance recall over the arm's own memory (durable records loaded at process start plus records retained earlier in this process). A1 plan = adapter -> selectInitialDepth -> initial depth d0. If the job has at least one remembered verified record (n >= 1), that evidence is the chooser's intermediate pass and adjustDepth(d0, inputs, verification) gives the final depth, with verification = { verified: true when the recall refused no held receipt of this job for integrity (A3 admission), probeRejected: true (A3's write gate refuses every unverified outcome: OutcomeMemoryAR5.write; exercised by probes R3 and D3), disagreement: the scale of the cheapest C_a differs from d0's scale, gateErrors: the number of held receipts of this job the recall refused for integrity (a V1.0 store witness rejection or a reference mismatch) }. Capacity misses are not errors: the V1.0 L1 store holds 32 records per job and evicts the least recently used, so an evicted record is simply not remembered (recall event 'store miss'). If n = 0 there is no intermediate evidence and the final depth is d0. The final depth maps to inline / w4 / w8; if its predicted peak memory does not fit the AR-5 memory budget, the next smaller admissible scale is used (inline if none). A2 delegate + dispatch = the AR-4 namespace gate and executeAR5 (bound: the AR-5 bound rule with K). A3 verify = the reference SHA-256 check. ROE compare (Level 4 roe.ts read-only, AR-6 adapter unchanged) with prior = C of the chosen allocation decides retain / reject; a retained outcome passes the AR-4 experience write gate and is written to the arm's .self() memory; the durable file is persisted after every measured round and is the ONLY thing P2 loads.";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const median = (values: readonly number[]) => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

/** Predicted inline (Micro) wall-clock of a job under constants K (seconds). */
export function predictedInlineWallAR61(p: JobParamsAR5, k: ConstantsAR5): number {
  return predictAR5(k.time[p.kind].inline, workAR5(p, 1));
}

/** The adapter: job parameters + constants + remembered costs -> the chooser's four inputs, plus the per-scale expected costs. */
export function adapterAR61(p: JobParamsAR5, k: ConstantsAR5, remembered: Partial<Record<AllocationIdAR5, readonly number[]>>, anchors: AdapterAnchorsAR61): { problem: ProblemDescription; expected: Record<"inline" | "w4" | "w8", number>; n: number; t: number } {
  const expected = {} as Record<"inline" | "w4" | "w8", number>;
  for (const a of SCALE_ALLOCATIONS_AR61 as readonly ("inline" | "w4" | "w8")[]) {
    const allocation = ALLOCATIONS_AR5.find((x) => x.id === a)!;
    const seen = remembered[a] ?? [];
    expected[a] = seen.length > 0 ? median(seen) : predictAR5(k.cost[p.kind][a], workAR5(p, Math.max(1, allocation.workers)));
  }
  const t = predictedInlineWallAR61(p, k);
  const n = ALLOCATIONS_AR5.reduce((s, a) => s + (remembered[a.id]?.length ?? 0), 0);
  const complexity = clamp01(Math.log(t / anchors.tLo) / Math.log(anchors.tHi / anchors.tLo));
  const uncertainty = 1 / (1 + n);
  const expectedValue = clamp01(1 - Math.min(expected.w4, expected.w8) / expected.inline);
  return { problem: { complexity, uncertainty, expectedValue, availableResources: AVAILABLE_RESOURCES_AR61 }, expected, n, t };
}

export type RouteAR61 = {
  readonly choice: AllocationIdAR5; readonly scale: ScaleAR61; readonly initialDepth: AdaptiveDepth; readonly finalDepth: AdaptiveDepth; readonly memoryFallback: boolean;
  readonly problem: ProblemDescription; readonly verification: IntermediateVerification | null; readonly adjust: Pick<DepthDecision, "action" | "score" | "reason"> | null;
  readonly expected: Record<"inline" | "w4" | "w8", number>; readonly n: number; readonly decision: DecisionAR5;
};

/** The routing option: adapter -> chooser (unchanged) -> scale -> allocation. `refused` = receipts of this job the recall refused. */
export function routeAR61(p: JobParamsAR5, k: ConstantsAR5, budget: number, remembered: Partial<Record<AllocationIdAR5, readonly number[]>>, refused: number, anchors: AdapterAnchorsAR61): RouteAR61 {
  const { problem, expected, n } = adapterAR61(p, k, remembered, anchors);
  const initialDepth = selectInitialDepth(problem);
  let finalDepth: AdaptiveDepth = initialDepth;
  let verification: IntermediateVerification | null = null;
  let adjust: RouteAR61["adjust"] = null;
  if (n >= 1) {
    const cheapest = (["inline", "w4", "w8"] as const).reduce((b, a) => (expected[a] < expected[b] ? a : b), "inline" as "inline" | "w4" | "w8");
    verification = { verified: refused === 0, probeRejected: true, disagreement: DEPTH_OF_ALLOCATION_AR61[cheapest] !== initialDepth, gateErrors: refused };
    const d = adjustDepth(initialDepth, problem, verification);
    finalDepth = d.finalL;
    adjust = { action: d.action, score: d.score, reason: d.reason };
  }
  let depth = finalDepth;
  let memoryFallback = false;
  const fits = (a: AllocationIdAR5) => memoryDemandAR5(p, ALLOCATIONS_AR5.find((x) => x.id === a)!, k) <= budget;
  while (depth > 1 && !fits(ALLOCATION_OF_DEPTH_AR61[depth])) { depth = (depth - 1) as AdaptiveDepth; memoryFallback = true; }
  const choice = ALLOCATION_OF_DEPTH_AR61[depth];
  // Decision record in the AR-5 shape (for the ROE prior and the trial record): predicted cost = C_a for the scales.
  const predicted = {} as DecisionAR5["predicted"];
  for (const allocation of ALLOCATIONS_AR5) {
    const work = workAR5(p, Math.max(1, allocation.workers));
    const memory = memoryDemandAR5(p, allocation, k);
    const seen = remembered[allocation.id] ?? [];
    const scaleCost = (expected as Partial<Record<AllocationIdAR5, number>>)[allocation.id];
    predicted[allocation.id] = { cost: scaleCost ?? predictAR5(k.cost[p.kind][allocation.id], work), wall: predictAR5(k.time[p.kind][allocation.id], work), memory, admissible: memory <= budget, source: seen.length > 0 ? "memory" : "calibration", remembered: seen.length };
  }
  return { choice, scale: SCALE_OF_DEPTH_AR61[depth], initialDepth, finalDepth, memoryFallback, problem, verification, adjust, expected, n, decision: { choice, predicted } };
}
