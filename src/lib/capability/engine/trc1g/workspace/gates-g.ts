/**
 * TRC-1 + ACVR-2 Amendment G — Workspace evaluation. Every carried gate (A1-A10, G1-G9, N1-N2, NC1-NC5, EW1-EW3, the
 * reported DP1, EP1, EP2, the REPLICATION gates R3, R4, R6, R9, RNC2 and closure rows 1-13) is computed by #118's
 * evaluateF, imported unchanged, on the 88-workload sequence S1 + S2 (DP1, EP1, EP2 over S1 + S2 + S3; replication over
 * the pooled 440). Amendment G adds closure rows 14 (A4), 15 (A5), 16 (NC2), 17 (EW2), the reported EW4 (EW2's formula
 * by #115's enterpriseSummaryC on the 48 previously unseen enterprise packets, plus identical outputs and every tamper
 * probe refused) and descriptive summaries of G1 (residual closes), G3 (value-of-information tests) and G4 (refinement
 * acceptance).
 */
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import { enterpriseSummaryC, type EnterpriseRawC } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { evaluateF } from "@/lib/capability/engine/trc1f/workspace/gates-f";
import { SHORTFALL_ROWS_G, THRESHOLDS_G } from "../protocol-g";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
type ResidualCloseLike = { m: number; unique: number; products: number; flatProducts: number } | null | undefined;

/** EW4 over the unseen enterprise packets (EW2's formula, outputs identical, every tamper probe refused, at least the declared packet count). */
export function enterpriseUnseenG(pe4: EnterpriseRawC | null, seed: number, minPackets: number) {
  if (!pe4) return { gate: "INSUFFICIENT_EVIDENCE" as Gate, summary: null, perJournal: [] as { journal: string; packets: number; plain: number; reuse: number; relative: number }[] };
  const summary = enterpriseSummaryC(pe4, null, seed);
  const journals = [...new Set(pe4.runs.map((r) => r.journal))];
  const perJournal = journals.map((j) => {
    const rs = pe4.runs.filter((r) => r.journal === j);
    const plain = rs.filter((r) => r.arm === "PLAIN").reduce((s, r) => s + r.priced, 0), reuse = rs.filter((r) => r.arm === "REUSE").reduce((s, r) => s + r.priced, 0);
    return { journal: j, packets: rs.length / 2, plain, reuse, relative: (plain - reuse) / plain };
  });
  const tamperOk = pe4.tamper.length >= 3 && pe4.tamper.every((t) => t.pass);
  const gate: Gate = summary.packets >= minPackets && summary.gates.EW2 === "MET" && summary.identical && tamperOk ? "MET" : "NOT MET";
  return { gate, summary, perJournal, tamperOk };
}

export function evaluateG(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p5: PhaseRawB | null, p6: PhaseRawB | null, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; pe4: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number; pooledN?: number; unseenPackets?: number }) {
  const f = evaluateF(p1, p2a, p2b, p4, p5, p6, p3, bootstrapSeed, x);
  const rowGates: Record<number, string[]> = { 14: ["A4"], 15: ["A5"], 16: ["NC2"], 17: ["EW2"] };
  const closureNew = SHORTFALL_ROWS_G.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((g) => f.gates[g] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  const pe4HashOk = x.pe4 !== null && (x.pe4 as EnterpriseRawC & { preregistrationHash?: string }).preregistrationHash === x.sealedHash;
  const ew4 = enterpriseUnseenG(pe4HashOk ? x.pe4 : null, bootstrapSeed + 11, x.unseenPackets ?? THRESHOLDS_G.enterpriseUnseenN);
  const eRuns = [p2a, p2b, p4].flatMap((p) => p.runs.filter((r) => r.arm === "E"));
  const closes = eRuns.map((r) => (r.ledger as { residualClose?: ResidualCloseLike }).residualClose).filter((c): c is NonNullable<ResidualCloseLike> => !!c);
  const g1Summary = { primaryRuns: eRuns.length, memoizedCloses: closes.length, products: closes.reduce((s, c) => s + c.products, 0), flatProducts: closes.reduce((s, c) => s + c.flatProducts, 0) };
  const p1x = p1 as P1RawACVR2 & { voiTests?: { changes: boolean }[]; remeasured?: unknown[] };
  const g3Summary = { candidates: p1x.voiTests?.length ?? 0, remeasured: p1x.remeasured?.length ?? 0, flipping: (p1x.voiTests ?? []).filter((t) => t.changes).length };
  const acc = [p2a, p2b, p4].flatMap((p) => ((p as PhaseRawB & { refineAcceptance?: { accepted: boolean }[] }).refineAcceptance ?? []));
  const g4Summary = { workloads: acc.length, accepted: acc.filter((a) => a.accepted).length, keptFrozen: acc.filter((a) => !a.accepted).length };
  return { ...f, verdict: f.verdict, carriedVerdictF: f.verdict, closure: [...f.closure, ...closureNew], closureF: f.closure, ew4: ew4.gate, enterpriseUnseen: ew4, g1Summary, g3Summary, g4Summary };
}
export type EvaluationG = ReturnType<typeof evaluateG>;
