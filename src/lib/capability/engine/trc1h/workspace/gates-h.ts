/**
 * TRC-1 + ACVR-2 Amendment H — Workspace evaluation. The ENTIRE carried verdict and every reported gate (A1-A10, G1-G9,
 * N1-N2, NC1-NC5, EW1-EW3, DP1, EP1, EP2, R3, R4, R6, R9, RNC2, EW4 and closure rows 1-17) are recomputed by #119's
 * evaluateG, imported unchanged, on the same phase layout. Amendment H adds closure row 18 (#119's NC2) and a
 * descriptive summary of H1's refinement records (no gate). #119's G4 summary is not applicable (G4 is not applied).
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import type { EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { evaluateG } from "@/lib/capability/engine/trc1g/workspace/gates-g";
import { SHORTFALL_ROWS_H } from "../protocol-h";

type RefineRecordLike = { workload: string; process: string; g: number; p: number; b: number; m: number; factor: number };

export function evaluateH(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p6: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; pe4: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number; pooledN?: number; unseenPackets?: number }) {
  const g = evaluateG(p1, p2a, p2b, p4, p5, p6, p3, bootstrapSeed, x);
  const rowGates: Record<number, string[]> = { 18: ["NC2"] };
  const closureNew = SHORTFALL_ROWS_H.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((k) => g.gates[k] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  const recsOf = (p: PhaseRawB | null) => (p ? ((p as PhaseRawB & { refineRecords?: RefineRecordLike[] }).refineRecords ?? []) : []);
  const primary = [p2a, p2b, p4].flatMap(recsOf);
  const byProcess = (rs: RefineRecordLike[]) => [...new Set(rs.map((r) => r.process))].map((process) => {
    const xs = rs.filter((r) => r.process === process);
    const logs = xs.map((r) => Math.log(r.factor));
    return { process, workloads: xs.length, meanLogFactor: logs.reduce((s, v) => s + v, 0) / Math.max(1, logs.length), lastProcessTerm: xs.length ? xs[xs.length - 1]!.p : 0 };
  });
  const h1Summary = { primaryWorkloads: primary.length, pooledWorkloads: [p2a, p2b, p4, p5, p6].flatMap(recsOf).length, primaryByProcess: byProcess(primary), pooledByProcess: byProcess([p2a, p2b, p4, p5, p6].flatMap(recsOf)) };
  return { ...g, verdict: g.verdict, carriedVerdictG: g.verdict, closure: [...g.closure, ...closureNew], closureG: g.closure, h1Summary, g4Summary: "not applicable (G4 not applied in Amendment H; H1 replaces it)" as const };
}
export type EvaluationH = ReturnType<typeof evaluateH>;
