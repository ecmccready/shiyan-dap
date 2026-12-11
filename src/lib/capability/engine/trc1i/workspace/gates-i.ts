/**
 * TRC-1 + ACVR-2 Amendment I — Workspace evaluation. The ENTIRE carried verdict and every reported gate (A1-A10, G1-G9,
 * N1-N2, NC1-NC5, EW1-EW3, DP1, EP1, EP2, R3, R4, R6, R9, RNC2, EW4 and closure rows 1-18) are recomputed by #120's
 * evaluateH (which runs #119's evaluateG unchanged), imported unchanged, on the same phase layout. Amendment I adds
 * closure row 19 (#120's NC2) and a descriptive summary of I1's refinement records (no gate). #120's H1 summary is not
 * applicable (H1 is used only as one of I1's candidates).
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import type { EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { evaluateH } from "@/lib/capability/engine/trc1h/workspace/gates-h";
import { SHORTFALL_ROWS_I } from "../protocol-i";

type RefineRecordLikeI = { workload: string; process: string; chosen: "H" | "G" | null; c: number; tH: number; tG: number; factor: number };

export function evaluateI(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p6: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; pe4: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number; pooledN?: number; unseenPackets?: number }) {
  const h = evaluateH(p1, p2a, p2b, p4, p5, p6, p3, bootstrapSeed, x);
  const rowGates: Record<number, string[]> = { 19: ["NC2"] };
  const closureNew = SHORTFALL_ROWS_I.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((k) => h.gates[k] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  const recsOf = (p: PhaseRawB | null) => (p ? ((p as PhaseRawB & { refineRecords?: RefineRecordLikeI[] }).refineRecords ?? []) : []);
  const summarize = (rs: RefineRecordLikeI[]) => ({
    workloads: rs.length, fired: rs.filter((r) => r.chosen !== null).length, firedH: rs.filter((r) => r.chosen === "H").length, firedG: rs.filter((r) => r.chosen === "G").length,
    byProcess: [...new Set(rs.map((r) => r.process))].map((process) => {
      const xs = rs.filter((r) => r.process === process);
      return { process, workloads: xs.length, fired: xs.filter((r) => r.chosen !== null).length, firedH: xs.filter((r) => r.chosen === "H").length, firedG: xs.filter((r) => r.chosen === "G").length, meanLogFactor: xs.reduce((s, r) => s + Math.log(r.factor), 0) / Math.max(1, xs.length) };
    }),
  });
  const i1Summary = { primary: summarize([p2a, p2b, p4].flatMap(recsOf)), pooled: summarize([p2a, p2b, p4, p5, p6].flatMap(recsOf)) };
  return { ...h, verdict: h.verdict, carriedVerdictH: h.verdict, closure: [...h.closure, ...closureNew], closureH: h.closure, i1Summary, h1Summary: "not applicable (H1 is one of I1's two candidates; see i1Summary)" as const };
}
export type EvaluationI = ReturnType<typeof evaluateI>;
