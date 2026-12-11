/**
 * TRC-1 + ACVR-2 Amendment B — Workspace evaluation. The carried gates A1-A10 and the original-style G1-G9 come from
 * #113's own evaluator (evaluateACVR2, imported unchanged: identical definitions, thresholds and bootstrap). Amendment B
 * adds only the extra gates N1-N2 (protocol-b.ts) and the verdict rule over A1-A10 + N1-N2. Per-family and unseen
 * breakdowns are descriptive.
 */
import { evaluateACVR2, type P1RawACVR2, type P3RawACVR2 } from "@/workspace/oversight/gates-acvr2";
import type { PhaseRawACVR2 } from "@/workbench/results/records";
import { NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1, type RunRecordTRC1 } from "@/engine/trc1";
import { LOAD_PER_RECORD_113 } from "../protocol-b";
import type { M1ProbeB } from "../probes-b";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
export type PhaseRawB = PhaseRawACVR2 & { readonly m1Probes?: M1ProbeB[] };

const deferredOf = (rs: readonly RunRecordTRC1[]) => rs.filter((r) => r.arm === "E").reduce((s, r) => s + ((r.ledger as RunRecordTRC1["ledger"] & { deferredChecks?: number }).deferredChecks ?? 0), 0);
const unitLoad = (p: PhaseRawACVR2) => { const e = p.ledger.find((x) => x.kind === "LOAD" && x.item.startsWith("unit journal")); return e ? { priced: e.priced, records: p.load.records, perRecord: e.priced / Math.max(1, p.load.records) } : null; };

export function evaluateB(p1: P1RawACVR2, p2a: PhaseRawB, p2b: PhaseRawB, p4: PhaseRawB, p3: P3RawACVR2, bootstrapSeed: number) {
  const carried = evaluateACVR2(p1, p2a, p2b, p4, p3, bootstrapSeed);
  const m1 = p2b.m1Probes ?? [];
  const deferred = { p2a: deferredOf(p2a.runs), p2b: deferredOf(p2b.runs), p4: deferredOf(p4.runs) };
  const loads = { p2a: unitLoad(p2a), p2b: unitLoad(p2b), p4: unitLoad(p4) };
  const N: Record<string, Gate> = {};
  N.N1 = m1.length >= 5 && m1.every((p) => p.pass) && deferred.p2b > 0 && deferred.p4 > 0 ? "MET" : "NOT MET";
  N.N2 = loads.p2b !== null && loads.p4 !== null && loads.p2b.perRecord < LOAD_PER_RECORD_113.p2b && loads.p4.perRecord < LOAD_PER_RECORD_113.p4 ? "MET" : "NOT MET";
  const gates = { ...carried.gates, ...N };
  const verdict: Gate = Object.values(gates).every((g) => g === "MET") ? "MET" : Object.values(gates).some((g) => g === "NOT MET") ? "NOT MET" : "INSUFFICIENT_EVIDENCE";

  // descriptive: per-family B - E (served order), unseen vs seen
  const runs = [p2a, p2b, p4].flatMap((p) => p.runs);
  const by = new Map<string, Map<string, RunRecordTRC1>>();
  for (const r of runs) { if (!by.has(r.workload)) by.set(r.workload, new Map()); by.get(r.workload)!.set(r.arm, r); }
  const fam = new Map<string, number[]>();
  for (const [w, m] of by) { const e = m.get("E"), b = m.get(p1.baseline.arm); if (!e || !b) continue; const f = e.stream.replace(/-s2$/, ""); if (!fam.has(f)) fam.set(f, []); fam.get(f)!.push(b.priced - e.priced); void w; }
  const perFamily = [...fam].map(([family, d]) => { const m = d.reduce((s, x) => s + x, 0) / d.length; return { family, n: d.length, meanBaselineMinusPrimary: m, sd: Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, d.length - 1)) }; });
  const noiseRule = { meanMax: NOISE_MEAN_MAX_TRC1, maxMax: NOISE_MAX_MAX_TRC1 };
  return { ...carried, verdict, gates, carriedVerdict: carried.verdict, newGates: N, m1Probes: m1, deferredChecks: deferred, unitLoads: loads, loadPerRecord113: LOAD_PER_RECORD_113, perFamily, noiseRule };
}
export type EvaluationB = ReturnType<typeof evaluateB>;
