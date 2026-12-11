/**
 * TRC-1 + ACVR-2 Amendment E — Workspace evaluation. Every carried gate (A1-A10 and original-style G1-G9 from #113's
 * evaluator, N1-N2 from #114's, NC1-NC5 and EW1-EW3 from #115's, DP1 and closure rows 1-7 from #116's evaluateD) is
 * computed by #116's evaluateD, imported unchanged, on the 88-workload sequence S1 + S2 (DP1 over S1 + S2 + S3).
 * Amendment E adds the extra, reported gates EP1 (A6's identical computation over S1 + S2 + S3) and EP2 (A9's identical
 * computation over S1 + S2 + S3), and closure rows 8 (NC2), 9 (A6) and 10 (A9).
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import { evaluateACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import type { EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { evaluateD, mergedP4P5D } from "@/lib/capability/engine/trc1d/workspace/gates-d";
import { SHORTFALL_ROWS_E } from "../protocol-e";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** EP1 and EP2: A6's and A9's identical computations (#113's evaluateACVR2, same bootstrap seed) over the 176-workload sequence. */
export function powerExtensionE(p1: P1RawACVR2, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB, p3: P3RawACVR2, bootstrapSeed: number) {
  const e = evaluateACVR2(p1, p2a, p2b, mergedP4P5D(p4, p5), p3, bootstrapSeed);
  return { n: e.n, EP1: e.gates.A6 as Gate, EP2: e.gates.A9 as Gate, unseen: e.comparisons.unseen, depth: e.depth, noise: { mean: e.noise.mean, max: e.noise.max, pass: e.noise.pass } };
}

export function evaluateE(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number }) {
  const d = evaluateD(p1, p2a, p2b, p4, p5, p3, bootstrapSeed, x);
  const pw = p5 ? powerExtensionE(p1, p2a, p2b, p4, p5, p3, bootstrapSeed) : null;
  const p5HashOk = p5 === null || (p5 as PhaseRawB & { preregistrationHash?: string }).preregistrationHash === x.sealedHash;
  const extraGatesE: Record<string, Gate> = { DP1: d.extraGatesD.DP1 as Gate, EP1: pw && p5HashOk ? pw.EP1 : "INSUFFICIENT_EVIDENCE", EP2: pw && p5HashOk ? pw.EP2 : "INSUFFICIENT_EVIDENCE" };
  const rowGates: Record<number, string[]> = { 8: ["NC2"], 9: ["A6"], 10: ["A9"] };
  const closureNew = SHORTFALL_ROWS_E.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((g) => d.gates[g] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  return { ...d, verdict: d.verdict, carriedVerdictD: d.verdict, closure: [...d.closure, ...closureNew], closureD: d.closure, extraGatesE, power: pw };
}
export type EvaluationE = ReturnType<typeof evaluateE>;
