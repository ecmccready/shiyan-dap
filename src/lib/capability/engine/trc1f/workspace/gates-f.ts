/**
 * TRC-1 + ACVR-2 Amendment F — Workspace evaluation. Every carried gate (A1-A10, G1-G9, N1-N2, NC1-NC5, EW1-EW3, the
 * reported DP1, EP1 and EP2, closure rows 1-10) is computed by #117's evaluateE, imported unchanged, on the 88-workload
 * sequence S1 + S2 (DP1, EP1, EP2 over S1 + S2 + S3). Amendment F adds closure rows 11 (A3), 12 (A4), 13 (A6) and the
 * REPLICATION block (extra statistical power, reported, never part of the verdict): R3, R4, R6, R9 = A3's, A4's, A6's and
 * A9's identical computations by #113's evaluateACVR2 over the pooled 440-workload sequence S1 + S2 + S3 + R1-R3, and
 * RNC2 = NC2's identical metric and CI (#115's refinementAccuracyC, the same seed offset) over the 440 pooled predictions.
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import { evaluateACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import { refinementAccuracyC, type EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { mergedP4P5D } from "@/lib/capability/engine/trc1d/workspace/gates-d";
import { evaluateE } from "@/lib/capability/engine/trc1e/workspace/gates-e";
import { SHORTFALL_ROWS_F, THRESHOLDS_F } from "../protocol-f";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** The replication block over P4 + P5 + P6 merged (P5's and P6's unattributed restart loads attributed to their first primary workload, as DP1). */
export function replicationF(p1: P1RawACVR2, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB, p6: PhaseRawB, p3: P3RawACVR2, bootstrapSeed: number, pooledN: number) {
  const merged = mergedP4P5D(mergedP4P5D(p4, p5), p6);
  const e = evaluateACVR2(p1, p2a, p2b, merged, p3, bootstrapSeed);
  const accuracy = refinementAccuracyC([p2a, p2b, merged].flatMap((p) => p.predictions), bootstrapSeed + 7);
  const RNC2: Gate = accuracy.n === pooledN && accuracy.medianAbsLogErrorRefined < accuracy.medianAbsLogErrorFrozen && accuracy.ciAboveZero ? "MET" : "NOT MET";
  const gates: Record<string, Gate> = { R3: e.gates.A3 as Gate, R4: e.gates.A4 as Gate, R6: e.gates.A6 as Gate, R9: e.gates.A9 as Gate, RNC2 };
  const nOk = e.n.sequence === pooledN;
  const verdict: Gate = !nOk ? "INSUFFICIENT_EVIDENCE" : Object.values(gates).every((g) => g === "MET") ? "MET" : Object.values(gates).some((g) => g === "NOT MET") ? "NOT MET" : "INSUFFICIENT_EVIDENCE";
  return { verdict, gates, n: e.n, learning: e.learning, breakEven: e.breakEven, comparisons: e.comparisons, depth: e.depth, accuracy, noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass }, correctness: e.correctness, baseline: e.baseline };
}

export function evaluateF(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p6: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number; pooledN?: number }) {
  const e = evaluateE(p1, p2a, p2b, p4, p5, p3, bootstrapSeed, x);
  const hashOk = (p: PhaseRawB | null) => p !== null && (p as PhaseRawB & { preregistrationHash?: string }).preregistrationHash === x.sealedHash;
  const pooledN = x.pooledN ?? THRESHOLDS_F.replicationN;
  const replication = p5 && p6 && hashOk(p5) && hashOk(p6) ? replicationF(p1, p2a, p2b, p4, p5, p6, p3, bootstrapSeed, pooledN) : null;
  const replicationGates: Record<string, Gate> = replication ? replication.gates : { R3: "INSUFFICIENT_EVIDENCE", R4: "INSUFFICIENT_EVIDENCE", R6: "INSUFFICIENT_EVIDENCE", R9: "INSUFFICIENT_EVIDENCE", RNC2: "INSUFFICIENT_EVIDENCE" };
  const rowGates: Record<number, string[]> = { 11: ["A3"], 12: ["A4"], 13: ["A6"] };
  const closureNew = SHORTFALL_ROWS_F.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((g) => e.gates[g] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  const p6Summary = p6 ? { runs: p6.runs.length, workloads: new Set(p6.runs.map((r) => r.workload)).size, predictions: p6.predictions.length, allCorrect: p6.runs.every((r) => r.correct) } : null;
  return { ...e, verdict: e.verdict, carriedVerdictE: e.verdict, closure: [...e.closure, ...closureNew], closureE: e.closure, replication, replicationGates, replicationVerdict: replication ? replication.verdict : ("INSUFFICIENT_EVIDENCE" as Gate), p6Summary };
}
export type EvaluationF = ReturnType<typeof evaluateF>;
