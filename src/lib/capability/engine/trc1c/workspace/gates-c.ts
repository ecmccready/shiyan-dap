/**
 * TRC-1 + ACVR-2 Amendment C — Workspace evaluation. A1-A10 (and G1-G9 original-style) come from #113's evaluator through
 * #114's evaluateB, both imported unchanged; N1-N2 are Amendment B's, carried. Amendment C adds NC1-NC5 and the
 * enterprise gates EW1-EW3 (protocol-c.ts NEW_GATES_C) and the shortfall-closure table status. The verdict needs every
 * gate (enterprise gates included, decided before the seal).
 */
import { prngTRC1, type RunRecordTRC1 } from "@/engine/trc1";
import type { P1RawACVR2, P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import { evaluateB, type PhaseRawB } from "@/lib/capability/engine/trc1b/workspace/gates-b";
import { CREATE_114, SHORTFALL_TABLE_C } from "../protocol-c";
import type { EnterpriseRunC, TamperProbeC } from "../enterprise-c";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
export const RESAMPLES_C = 10000;
export const ENTERPRISE_MARGIN_C = 0.05;
export type EnterpriseRawC = { readonly phase: "pe" | "pe3"; readonly preregistrationHash: string; readonly runs: EnterpriseRunC[]; readonly tamper: TamperProbeC[]; readonly reuseHits: number; readonly fallbacks: number; readonly cold: number; readonly startedAt: string };

const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const median = (xs: readonly number[]) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length === 0 ? Number.NaN : s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2; };
/** Paired bootstrap 95% CI of the mean of `d` (seeded, RESAMPLES_C resamples). */
export function pairedCIC(d: readonly number[], seed: number, resamples = RESAMPLES_C): [number, number] {
  const r = prngTRC1(seed);
  const ms = new Float64Array(resamples);
  for (let b = 0; b < resamples; b += 1) { let s = 0; for (let i = 0; i < d.length; i += 1) s += d[r() % d.length]!; ms[b] = s / d.length; }
  ms.sort();
  return [ms[Math.floor(0.025 * resamples)]!, ms[Math.floor(0.975 * resamples)]!];
}

export function refinementAccuracyC(preds: readonly { frozenNs: number; refinedNs: number; actualNs: number }[], seed: number) {
  const ok = preds.filter((p) => p.frozenNs > 0 && p.refinedNs > 0 && p.actualNs > 0);
  const lf = ok.map((p) => Math.abs(Math.log(p.actualNs / p.frozenNs)));
  const lr = ok.map((p) => Math.abs(Math.log(p.actualNs / p.refinedNs)));
  const d = lf.map((x, i) => x - lr[i]!);
  const ci = pairedCIC(d, seed);
  return {
    n: ok.length, medianAbsLogErrorFrozen: median(lf), medianAbsLogErrorRefined: median(lr), meanDifference: mean(d), ci, ciAboveZero: ci[0] > 0,
    medianAbsRatioErrorFrozen: median(ok.map((p) => Math.abs(p.actualNs / p.frozenNs - 1))), medianAbsRatioErrorRefined: median(ok.map((p) => Math.abs(p.actualNs / p.refinedNs - 1))),
  };
}

export function enterpriseSummaryC(pe: EnterpriseRawC, pe3: EnterpriseRawC | null, seed: number) {
  const packets = [...new Set(pe.runs.map((r) => r.packet))];
  const of = (p: string, arm: string, raw: EnterpriseRawC) => raw.runs.find((r) => r.packet === p && r.arm === arm);
  const plain = packets.map((p) => of(p, "PLAIN", pe)!.priced), reuse = packets.map((p) => of(p, "REUSE", pe)!.priced);
  const d = plain.map((x, i) => x - reuse[i]!);
  const ci = pairedCIC(d, seed);
  const C = { PLAIN: mean(plain), REUSE: mean(reuse) };
  const relative = (C.PLAIN - C.REUSE) / C.PLAIN;
  const identical = packets.every((p) => of(p, "PLAIN", pe)!.output === of(p, "REUSE", pe)!.output && of(p, "PLAIN", pe)!.output.startsWith("ok"));
  const reproduced = pe3 !== null && pe3.runs.length === pe.runs.length && pe.runs.every((r) => of(r.packet, r.arm, pe3)?.output === r.output);
  const EW: Record<string, Gate> = {};
  EW.EW1 = identical && pe.tamper.length >= 3 && pe.tamper.every((t) => t.pass) ? "MET" : "NOT MET";
  EW.EW2 = d.length >= 10 && mean(d) > 0 && ci[0] > 0 && relative >= ENTERPRISE_MARGIN_C ? "MET" : "NOT MET";
  EW.EW3 = reproduced ? "MET" : "NOT MET";
  return { packets: packets.length, C, dC: mean(d), relative, ci, ciAboveZero: ci[0] > 0, marginMet: relative >= ENTERPRISE_MARGIN_C, identical, reproduced, tamper: pe.tamper, reuseHits: pe.reuseHits, fallbacks: pe.fallbacks, cold: pe.cold, gates: EW };
}

export function evaluateC(p1: P1RawACVR2 & { start?: { startedAt: string }; preregistrationHash?: string }, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p3: P3RawACVR2, bootstrapSeed: number, x: { pe: EnterpriseRawC; pe3: EnterpriseRawC | null; sealedHash: string; sealCommitEpochMs: number }) {
  const carried = evaluateB(p1, p2a, p2b, p4, p3, bootstrapSeed);
  const A = carried.gates as Record<string, Gate>;
  const phases = [p2a, p2b, p4];
  const accuracy = refinementAccuracyC(phases.flatMap((p) => p.predictions), bootstrapSeed + 7);
  const enterprise = enterpriseSummaryC(x.pe, x.pe3, bootstrapSeed + 11);
  const create = carried.learning.create;
  const allRuns: RunRecordTRC1[] = [...p1.runs, ...phases.flatMap((p) => p.runs)];
  const ledgerAll = [...p1.ledger, ...phases.flatMap((p) => p.ledger)];
  const hasLoad = (p: PhaseRawB) => p.ledger.some((e) => e.kind === "LOAD" && e.item.startsWith("unit journal"));
  const partsOk = phases.flatMap((p) => p.runs).filter((r) => r.arm === "E").every((r) => { const n = r.ledger.ns; const parts = n.leaf + n.keys + n.compose + n.provenance + n.verify + n.reconstruct + n.memory + n.fold; return n.total > 0 && n.total >= parts * 0.999; });
  const hashes = [(p1 as { preregistrationHash?: string }).preregistrationHash, ...phases.map((p) => (p as PhaseRawB & { preregistrationHash?: string }).preregistrationHash), x.pe.preregistrationHash, x.pe3?.preregistrationHash];
  const p1Start = Date.parse(p1.start?.startedAt ?? "");
  const NC: Record<string, Gate> = {};
  NC.NC1 = create < CREATE_114 ? "MET" : "NOT MET";
  NC.NC2 = accuracy.n === 88 && accuracy.medianAbsLogErrorRefined < accuracy.medianAbsLogErrorFrozen && accuracy.ciAboveZero ? "MET" : "NOT MET";
  NC.NC3 = allRuns.every((r) => r.correct) && A.A7 === "MET" && A.A8 === "MET" && enterprise.gates.EW1 === "MET" ? "MET" : "NOT MET";
  NC.NC4 = carried.ledgerOk && carried.auditOk && carried.learning.createItems >= 4 && hasLoad(p2b) && hasLoad(p4) && ledgerAll.some((e) => e.kind === "COORDINATION") && partsOk && x.pe.runs.filter((r) => r.arm === "REUSE").every((r) => r.ns > 0) ? "MET" : "NOT MET";
  NC.NC5 = Number.isFinite(p1Start) && x.sealCommitEpochMs < p1Start && hashes.every((h) => h === x.sealedHash) ? "MET" : "NOT MET";
  const gates: Record<string, Gate> = { ...A, ...NC, ...enterprise.gates };
  const verdict: Gate = Object.values(gates).every((g) => g === "MET") ? "MET" : Object.values(gates).some((g) => g === "NOT MET") ? "NOT MET" : "INSUFFICIENT_EVIDENCE";
  const rowGates: Record<number, string[]> = { 1: ["A4", "A5", "NC1", "NC4"], 2: ["A3"], 3: ["A9", "A7"], 4: ["NC2"], 5: ["A6", "A7"] };
  const closure = SHORTFALL_TABLE_C.map((r) => ({ ...r, gates: rowGates[r.row]!, status: rowGates[r.row]!.every((g) => gates[g] === "MET") ? "CLOSED" : "NOT CLOSED" }));
  return { ...carried, verdict, gates, carriedVerdictB: carried.verdict, newGatesC: NC, accuracyC: accuracy, enterprise, closure, sealCheck: { p1Start: p1.start?.startedAt ?? null, sealCommitEpochMs: x.sealCommitEpochMs, hashes } };
}
export type EvaluationC = ReturnType<typeof evaluateC>;
