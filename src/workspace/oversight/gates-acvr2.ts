/**
 * TRC-1 + ACVR-2 — W4 validation (Workspace evaluates outcomes). Computes, from the raw phase outputs only:
 *  - the amendment gates A1-A10 (protocol-acvr2.ts, declared before the seal) over the measured sequence S1 + S2;
 *  - the original-style re-evaluation of TRC-1's G1-G9 on S1 by TRC-1's evaluateTRC1, unchanged (learning charged to S1).
 */
import { evaluateTRC1, deterministicOfTRC1, BOOTSTRAP_RESAMPLES_TRC1, DEPTH_REGRET_MAX_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1, type DeterministicTRC1, type LoadEvidenceTRC1, type P1RawTRC1, type RoundTRC1, type RunRecordTRC1 } from "@/engine/trc1";
import { LearningLedgerACVR2, type LedgerEntryACVR2 } from "@/workspace/economics/ledger";
import { AuditTrailACVR2 } from "@/workspace/audit/audit-trail";
import { amortizedComparisonACVR2, breakEvenACVR2, breakEvenBootstrapACVR2, cumulativeCurveACVR2, type SequenceItemACVR2 } from "@/workspace/economics/amortization";
import type { PhaseRawACVR2 } from "@/workbench/results/records";
import type { DecisionTallyACVR2 } from "@/engine/acvr2/engine-acvr2";
import { AMENDMENT_BOOTSTRAP_OFFSET_ACVR2 } from "@/engine/acvr2/protocol-acvr2";

type Gate = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
export type P1RawACVR2 = P1RawTRC1 & { readonly ledger: LedgerEntryACVR2[]; readonly policyId: string; readonly audit: AuditTrailACVR2["entries"] };
export type P3RawACVR2 = { readonly runs: (DeterministicTRC1 & { decisions: Record<string, number> | null })[]; readonly journalHeadAfterS1: string; readonly journalHeadEnd: string; readonly policyHeadEnd: string; readonly load: LoadEvidenceTRC1; readonly policyLoadOk: boolean };

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);
export const decisionCountsACVR2 = (r: RunRecordTRC1): Record<string, number> | null => {
  const d = (r.ledger as RunRecordTRC1["ledger"] & { decisions?: DecisionTallyACVR2 }).decisions;
  return d ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.count])) : null;
};
const detKey = (d: DeterministicTRC1 & { decisions: Record<string, number> | null }) => JSON.stringify([d.workload, d.arm, d.valueSha256, d.depth, d.actions, d.ops, d.merkleRoot, d.ratios.map((x) => x.toFixed(12)), d.selfChecks, d.decisions]);

export function evaluateACVR2(p1: P1RawACVR2, p2a: PhaseRawACVR2, p2b: PhaseRawACVR2, p4: PhaseRawACVR2, p3: P3RawACVR2, bootstrapSeed: number) {
  // ---- original-style re-evaluation of G1-G9 on S1 (TRC-1's evaluateTRC1, unchanged) ----
  const s1Ids = new Set([...p2a.runs, ...p2b.runs].map((r) => r.workload));
  const p3s1 = { runs: p3.runs.filter((d) => s1Ids.has(d.workload)).map((d): DeterministicTRC1 => ({ workload: d.workload, arm: d.arm, valueSha256: d.valueSha256, depth: d.depth, actions: d.actions, ops: d.ops, merkleRoot: d.merkleRoot, ratios: d.ratios, selfChecks: d.selfChecks })), journalHeadEnd: p3.journalHeadAfterS1, load: p3.load };
  const original = evaluateTRC1(p1, p2a, p2b, p3s1, bootstrapSeed);

  // ---- the measured sequence S1 then S2, in served order ----
  const phases = [p2a, p2b, p4];
  const all = phases.flatMap((p) => p.runs);
  const order: string[] = [];
  for (const p of phases) for (const r of p.runs) if (r.arm === "E" && !order.includes(r.workload)) order.push(r.workload);
  const byW = new Map<string, Map<string, RunRecordTRC1>>();
  for (const r of all) { if (!byW.has(r.workload)) byW.set(r.workload, new Map()); byW.get(r.workload)!.set(r.arm, r); }
  const run = (w: string, a: string) => byW.get(w)!.get(a)!;
  const baseArm = p1.baseline.arm;
  const ledgerAll = [...p1.ledger, ...p2a.ledger, ...p2b.ledger, ...p4.ledger];
  const create = sum(p1.ledger.filter((e) => e.kind === "CREATE").map((e) => e.priced));
  const firstOf = (p: PhaseRawACVR2) => p.runs.find((r) => r.arm === "E")?.workload ?? null;
  const oneOffAt = new Map<string, number>();
  for (const p of phases) {
    const f = firstOf(p);
    for (const e of p.ledger) {
      if (e.kind === "COORDINATION") continue; // already inside the primary's measured cost
      const w = e.workload ?? f;
      if (w) oneOffAt.set(w, (oneOffAt.get(w) ?? 0) + e.priced);
    }
  }
  const loads = sum(phases.flatMap((p) => p.ledger.filter((e) => e.kind === "LOAD").map((e) => e.priced)));
  const seqOf = (b: string, ws = order, withOneOff = true): SequenceItemACVR2[] => ws.map((w) => ({ workload: w, primary: run(w, "E").priced, baseline: run(w, b).priced, primaryCorrect: run(w, "E").correct, baselineCorrect: run(w, b).correct, oneOff: withOneOff ? oneOffAt.get(w) ?? 0 : 0 }));
  const seq = seqOf(baseArm);
  const curve = cumulativeCurveACVR2(seq, create);
  const be = breakEvenACVR2(curve);
  const R = BOOTSTRAP_RESAMPLES_TRC1;
  const b0 = bootstrapSeed + AMENDMENT_BOOTSTRAP_OFFSET_ACVR2;
  const beCI = breakEvenBootstrapACVR2(seq, create, b0, R);
  const Cof = (a: string) => sum(order.map((w) => run(w, a).priced)) / Math.max(1, order.filter((w) => run(w, a).correct).length);
  const strongest = ["A", "B"].reduce((b, a) => (Cof(a) < Cof(b) ? a : b), "A");
  const vsDev = amortizedComparisonACVR2(seq, create, b0 + 1, R, MIN_RELATIVE_MARGIN_TRC1);
  const vsStrongest = amortizedComparisonACVR2(seqOf(strongest), create, b0 + 2, R, MIN_RELATIVE_MARGIN_TRC1);
  const afterLearning = amortizedComparisonACVR2(seq, 0, b0 + 3, R, MIN_RELATIVE_MARGIN_TRC1);
  const unseenW = order.filter((w) => run(w, "A").unseen);
  const unseen = amortizedComparisonACVR2(seqOf(baseArm, unseenW, false), (create + loads) * (unseenW.length / order.length), b0 + 4, R, MIN_RELATIVE_MARGIN_TRC1);
  const s1N = order.filter((w) => s1Ids.has(w)).length;
  const pick = (n: number) => curve[Math.min(curve.length, n) - 1]!;
  const curveSummary = [1, 2, 4, 8, 11, 22, 33, s1N, 55, 66, 77, curve.length].filter((n, i, a) => n <= curve.length && a.indexOf(n) === i).sort((a, b) => a - b).map((n) => ({ ...pick(n), s: n <= s1N ? "S1" : "S2" }));

  // depth over the 88 sweeps
  const sweepOf = (w: string) => Array.from({ length: run(w, "A").L + 1 }, (_, d) => run(w, `E@${d}`).priced);
  const bestDepth = (w: string) => { const s = sweepOf(w); let b = 0; for (let d = 1; d < s.length; d += 1) if (s[d]! < s[b]!) b = d; return b; };
  const ch = order.map((w) => ({ w, L: run(w, "A").L, chosen: run(w, "E").ledger.depth, chosenD: run(w, "D").ledger.depth, best: bestDepth(w), sweep: sweepOf(w) }));
  const learnedSweep = sum(ch.map((c) => c.sweep[c.chosen]!)), maxSweep = sum(ch.map((c) => c.sweep[c.L]!)), bestSweep = sum(ch.map((c) => c.sweep[c.best]!));
  const depth = { tau: p1.tau.tau, belowMax: ch.filter((c) => c.chosen < c.L).length, aboveZero: ch.filter((c) => c.chosen > 0).length, exactMatches: ch.filter((c) => c.chosen === c.best).length, learnedSweep, maxSweep, bestSweep, regret: learnedSweep / bestSweep - 1, dAndEAgree: ch.every((c) => c.chosen === c.chosenD) };

  // noise (TRC-1's rule over P1, P2a, P2b and P4 rounds)
  const rounds: RoundTRC1[] = [...p1.rounds, ...p2a.rounds, ...p2b.rounds, ...p4.rounds];
  const groups = [...new Set(rounds.map((r) => r.group))].map((g) => { const rs = rounds.filter((r) => r.group === g); const wall = sum(rs.map((r) => r.wallSeconds)); return { group: g, workloads: rs.length, foreignCores: Math.max(0, sum(rs.map((r) => r.machineBusySeconds)) - sum(rs.map((r) => r.processCpuSeconds))) / wall }; });
  const fc = groups.map((g) => g.foreignCores);
  const noise = { mean: sum(fc) / fc.length, max: Math.max(...fc), groups, pass: sum(fc) / fc.length <= NOISE_MEAN_MAX_TRC1 && Math.max(...fc) <= NOISE_MAX_MAX_TRC1 };

  // reproduction (S1 + S2)
  const det = all.map((r) => ({ ...deterministicOfTRC1(r), decisions: decisionCountsACVR2(r) }));
  const p3map = new Map(p3.runs.map((d) => [`${d.workload}|${d.arm}`, detKey(d)]));
  const mismatches = det.filter((d) => p3map.get(`${d.workload}|${d.arm}`) !== detKey(d)).map((d) => `${d.workload}|${d.arm}`);
  const reproduction = { compared: det.length, p3Runs: p3.runs.length, mismatches: mismatches.slice(0, 20), mismatchCount: mismatches.length, unitHeadP4: p4.journalHeadEnd, unitHeadP3: p3.journalHeadEnd, policyHeadP4: p4.policyHeadEnd, policyHeadP3: p3.policyHeadEnd };
  const reproduced = mismatches.length === 0 && p3.runs.length === det.length && p4.journalHeadEnd === p3.journalHeadEnd && p4.policyHeadEnd === p3.policyHeadEnd && p3.load.ok && p3.policyLoadOk;

  // correctness
  const armsMain = ["A", "B", "C", "D", "E"];
  const allCorrect = all.every((r) => r.correct) && [...p1.runs, ...p1.eRuns].every((r) => r.correct);
  const correctCounts = Object.fromEntries(armsMain.map((a) => [a, order.filter((w) => run(w, a).correct).length]));
  const equalCorrect = armsMain.every((a) => correctCounts[a] === order.length);
  const eRuns = order.map((w) => run(w, "E"));
  const selfFailed = sum(eRuns.map((r) => r.ledger.selfChecks.failed)) + sum(p1.eRuns.map((r) => r.ledger.selfChecks.failed));
  const abstainSuccess = eRuns.filter((r) => r.ledger.actions.ABSTAIN > 0 && r.correct).length;

  // decisions and predicted vs actual
  const tally = eRuns.reduce((acc, r) => { const d = (r.ledger as RunRecordTRC1["ledger"] & { decisions?: DecisionTallyACVR2 }).decisions; if (d) for (const [k, v] of Object.entries(d)) { acc[k] = acc[k] ?? { count: 0, predictedNs: 0 }; acc[k]!.count += v.count; acc[k]!.predictedNs += v.predictedNs; } return acc; }, {} as Record<string, { count: number; predictedNs: number }>);
  const preds = phases.flatMap((p) => p.predictions);
  const err = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : Number.NaN; };
  const accuracy = {
    workloads: preds.length,
    refined: { medianAbsError: err(preds.map((p) => Math.abs(p.ratioRefined - 1))), within2x: preds.filter((p) => p.ratioRefined <= 2 && p.ratioRefined >= 0.5).length / Math.max(1, preds.length), medianRatio: err(preds.map((p) => p.ratioRefined)) },
    frozen: { medianAbsError: err(preds.map((p) => Math.abs(p.ratioFrozen - 1))), within2x: preds.filter((p) => p.ratioFrozen <= 2 && p.ratioFrozen >= 0.5).length / Math.max(1, preds.length), medianRatio: err(preds.map((p) => p.ratioFrozen)) },
    totals: { predictedRefinedNs: sum(preds.map((p) => p.refinedNs)), actualNs: sum(preds.map((p) => p.actualNs)) },
  };

  // policy memory
  const policyIds = new Set(eRuns.map((r) => (r.ledger as RunRecordTRC1["ledger"] & { policyId?: string }).policyId ?? "none"));
  const relearns = sum(phases.map((p) => p.relearns));
  const relearnAvoided = sum(phases.map((p) => p.relearnAvoided));
  const invalidations = ledgerAll.filter((e) => e.kind === "INVALIDATE").length;
  const probes = phases.flatMap((p) => p.policyProbes);
  const servesEnd = p4.policyKindsEnd;
  const ledgerOk = LearningLedgerACVR2.verify(p1.ledger).ok && phases.every((p) => LearningLedgerACVR2.verify(p.ledger).ok);
  const auditOk = AuditTrailACVR2.verify(p1.audit) && phases.every((p) => AuditTrailACVR2.verify(p.audit));

  const A: Record<string, Gate> = {};
  A.A1 = ledgerOk && Math.abs(create - p1.learning.total) < 1e-12 && p1.ledger.filter((e) => e.kind === "CREATE").length >= 4 ? "MET" : "NOT MET";
  A.A2 = policyIds.size === 1 && !policyIds.has("none") && (servesEnd?.SERVE ?? 0) === order.length && order.length === 88 && [p2a, p2b, p4].every((p) => p.policyLoad.ok) && (relearns === 0 || invalidations > 0) && probes.length > 0 && probes.every((p) => p.pass) ? "MET" : "NOT MET";
  A.A3 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : be.n !== null && be.sustained ? "MET" : "NOT MET";
  A.A4 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : [vsDev, vsStrongest].every((c) => c.dC > 0 && c.ciAboveZero && c.marginMet) && equalCorrect ? "MET" : "NOT MET";
  A.A5 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : afterLearning.dC > 0 && afterLearning.ciAboveZero ? "MET" : "NOT MET";
  A.A6 = !noise.pass ? "INSUFFICIENT_EVIDENCE" : unseen.dC > 0 && unseen.ciAboveZero ? "MET" : "NOT MET";
  A.A7 = allCorrect && equalCorrect && selfFailed === 0 && abstainSuccess === 0 ? "MET" : "NOT MET";
  A.A8 = reproduced ? "MET" : "NOT MET";
  A.A9 = depth.dAndEAgree && depth.belowMax >= 1 && depth.aboveZero >= 1 && learnedSweep < maxSweep && depth.regret <= DEPTH_REGRET_MAX_TRC1 ? "MET" : "NOT MET";
  A.A10 = eRuns.every((r) => decisionCountsACVR2(r) !== null) && preds.length === order.length && Number.isFinite(accuracy.refined.medianAbsError) ? "MET" : "NOT MET";
  const verdict = Object.values(A).every((g) => g === "MET") ? "MET" : Object.values(A).some((g) => g === "NOT MET") ? "NOT MET" : "INSUFFICIENT_EVIDENCE";
  return {
    verdict, gates: A, n: { sequence: order.length, s1: s1N, s2: order.length - s1N, unseen: unseenW.length }, baseline: { devSelected: baseArm, strongest88: strongest },
    learning: { create, loads, byKind: new LearningLedgerACVR2(ledgerAll).byKind(), createItems: p1.ledger.filter((e) => e.kind === "CREATE").length },
    breakEven: { measured: be.n, sustained: be.sustained, ci: beCI, statement: be.n === null ? `not reached within ${order.length}` : `${be.n} workloads${be.sustained ? " (and below thereafter)" : " (not sustained)"}` },
    curveSummary, comparisons: { vsDev, vsStrongest, afterLearning, unseen }, depth, noise, reproduction, correctness: { allCorrect, equalCorrect, correctCounts, selfFailed, abstainSuccess },
    decisions: tally, accuracy, policy: { ids: [...policyIds], relearns, relearnAvoided, invalidations, servesEnd, probes, driftFlags: sum(phases.map((p) => p.driftFlags)), decisionOrderFlips: sum(phases.map((p) => p.decisionOrderFlips)) },
    ledgerOk, auditOk,
    originalStyle: { verdict: original.verdict, gates: original.gates, primary: original.primary, unseen: original.unseen, learning: original.learning.total, perArmC: Object.fromEntries(Object.entries(original.perArm).map(([k, v]) => [k, v.C])), depth: { ...original.depth, perWorkload: undefined }, reproduction: { ...original.reproduction, mismatches: original.reproduction.mismatches.slice(0, 5) }, noise: { mean: original.noise.mean, max: original.noise.max, pass: original.noise.pass } },
  };
}
export type EvaluationACVR2 = ReturnType<typeof evaluateACVR2>;
