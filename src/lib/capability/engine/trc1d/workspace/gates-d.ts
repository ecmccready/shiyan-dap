/**
 * TRC-1 + ACVR-2 Amendment D — Workspace evaluation. Every carried gate (A1-A10 and original-style G1-G9 from #113's
 * evaluator, N1-N2 from #114's, NC1-NC5 and EW1-EW3 from #115's evaluateC) is computed by #115's evaluateC, imported
 * unchanged, on the 88-workload sequence S1 + S2. Amendment D adds the extra, reported gate DP1 (A4's identical
 * computation by #113's evaluateACVR2 over S1 + S2 + S3, N = 176) and the closure table with rows 6 (A4) and 7 (NC2).
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import { evaluateACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import { evaluateC, type EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { SHORTFALL_TABLE_D } from "../protocol-d";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** P4 and P5 as one Environment-B phase record for DP1 only: runs, rounds, predictions and ledger concatenated; P5's unattributed restart loads are attributed to P5's first primary workload. */
export function mergedP4P5D(p4: PhaseRawB, p5: PhaseRawB): PhaseRawB {
  const first = p5.runs.find((r) => r.arm === "E")?.workload ?? null;
  return { ...p4, runs: [...p4.runs, ...p5.runs], rounds: [...p4.rounds, ...p5.rounds], predictions: [...p4.predictions, ...p5.predictions], ledger: [...p4.ledger, ...p5.ledger.map((e) => (e.workload ? e : { ...e, workload: first }))] } as PhaseRawB;
}

/** DP1: A4's identical computation (#113's evaluateACVR2, same bootstrap seed) over the 176-workload sequence. */
export function powerExtensionD(p1: P1RawACVR2, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB, p3: P3RawACVR2, bootstrapSeed: number) {
  const e = evaluateACVR2(p1, p2a, p2b, mergedP4P5D(p4, p5), p3, bootstrapSeed);
  const gate = e.gates.A4 as Gate;
  return { n: e.n, gate, vsDev: e.comparisons.vsDev, vsStrongest: e.comparisons.vsStrongest, afterLearning: e.comparisons.afterLearning, breakEven: e.breakEven, noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, correctness: e.correctness, baseline: e.baseline };
}

export function evaluateD(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number }) {
  const c = evaluateC(p1, p2a, p2b, p4, p3, bootstrapSeed, x);
  const dp1 = p5 ? powerExtensionD(p1, p2a, p2b, p4, p5, p3, bootstrapSeed) : null;
  const p5HashOk = p5 === null || (p5 as PhaseRawB & { preregistrationHash?: string }).preregistrationHash === x.sealedHash;
  const extraGatesD: Record<string, Gate> = { DP1: dp1 && p5HashOk ? dp1.gate : "INSUFFICIENT_EVIDENCE" };
  const rowGates: Record<number, string[]> = { 1: ["A4", "A5", "NC1", "NC4"], 2: ["A3"], 3: ["A9", "A7"], 4: ["NC2"], 5: ["A6", "A7"], 6: ["A4"], 7: ["NC2"] };
  const closure = SHORTFALL_TABLE_D.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((g) => c.gates[g] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  const p5Pred = p5 ? p5.predictions : [];
  return { ...c, verdict: c.verdict, carriedVerdictC: c.verdict, closure, closureC: c.closure, extraGatesD, dp1, p5Summary: p5 ? { runs: p5.runs.length, workloads: new Set(p5.runs.map((r) => r.workload)).size, predictions: p5Pred.length, allCorrect: p5.runs.every((r) => r.correct) } : null };
}
export type EvaluationD = ReturnType<typeof evaluateD>;
