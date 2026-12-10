/**
 * AIR-2A shortfall analysis of AIR-2's measured margin shortfall. A pure function of AIR-2's COMMITTED fixtures (read-only,
 * pinned byte-identical): fixtures/capability/air-2.json (P2-B / P2-A / P3 / evaluation) and air-2-p1.json (P1). It
 * reads AIR-2's held-out results on purpose: the amendment is informed by them, which is why AIR-2A uses fresh
 * workloads and fresh seeds. Every number here is recomputed from those files; the preregistration stores the result
 * and the check recomputes it.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKEND_B_AIR2 } from "./backend-air2";
import { importSourceAIR2, decideTransferAIR2, type EnvKeyAIR2, type RunningAdapterAIR2 } from "./transfer-air2";
import { DEV_SPECS_AIR2, HELDOUT_SPECS_AIR2 } from "./protocol-air2";
import { decideTransferAIR2A } from "./transfer-air2a";

type Trial = { segment: string; stage: string; job: string; instance: string; arm: string; strategy: string; workers: number; cost: number; costs: { execution: number; planning: number; verification: number; memory: number }; decision: { action: string; cellKey: string | null } | null };
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);
const FIXED = ["inline", "w1", "w4", "w8"] as const;

export function shortfallAnalysisAIR2A(root: string) {
  const fx = JSON.parse(readFileSync(join(root, "fixtures/capability/air-2.json"), "utf8")) as { preregistrationHash: string; evaluation: Record<string, any>; p2b: { trials: Trial[]; envKey: EnvKeyAIR2; running: RunningAdapterAIR2 } };
  const p1 = JSON.parse(readFileSync(join(root, "fixtures/capability/air-2-p1.json"), "utf8")) as { trials: Trial[]; freeze: { defaultStrategy: string; transferRows: { job: string; action: string; strategy: string }[] } };
  const e = fx.evaluation;
  const B = e.envB;
  const base: string = e.baseline;
  const arms = B.arms as Record<string, { execution: number; planning: number; verification: number; memory: number; transfer: number; total: number; nVerified: number; J: number }>;
  const T = arms.transfer!; const F = arms[base]!;
  const n = T.nVerified;
  const requiredDelta = 0.05 * B.jBaseline;
  const shortfallJ = requiredDelta - B.deltaJ;
  const headline = {
    preregistrationHash: fx.preregistrationHash, verdict: e.verdict, reason: e.reason, gates: e.gates, baseline: base, strongestHeldOut: e.disclosure.strongestHeldOut,
    jTransfer: r6(B.jTransfer), jBaseline: r6(B.jBaseline), deltaJ: r6(B.deltaJ), relativePct: Math.round(B.relative * 10000) / 100, ci: (B.ci as number[]).map(r6), ciEntirelyPositive: B.ciEntirelyPositive,
    marginPct: 5, requiredDeltaJ: r6(requiredDelta), shortfallJ: r6(shortfallJ), shortfallTotal: r6(shortfallJ * n), shortfallPctPoints: Math.round((0.05 - B.relative) * 10000) / 100, instances: n,
  };
  // Where the transferred arm's money went, against the dev-selected baseline (totals over the 540 held-out instances).
  const overhead = T.planning + T.memory + T.transfer;
  const components = {
    executionSaved: r6(F.execution - T.execution), verificationDiff: r6(F.verification - T.verification), planning: r6(T.planning), memory: r6(T.memory), transfer: r6(T.transfer),
    adaptiveOverhead: r6(overhead), netSaved: r6(F.total - T.total),
    note: "totals over the held-out instances in Environment B price units; adaptiveOverhead = planning + memory + transfer, charged only to the adaptive arm; verification costs are near-identical across arms (same oracle checks)",
  };
  // Per workload: ΔJ contribution = sum over instances of (baseline cost − transferred cost) (per-trial; shared costs excluded).
  const held = fx.p2b.trials.filter((t) => t.stage === "measured" && t.segment === "held-out");
  const perJob = HELDOUT_SPECS_AIR2.map((s) => {
    const tr = held.filter((t) => t.job === s.id && t.arm === "transfer");
    const means: Record<string, number> = {};
    for (const a of FIXED) { const ts = held.filter((t) => t.job === s.id && t.arm === a); means[a] = sum(ts.map((t) => t.cost)) / ts.length; }
    const baseTs = held.filter((t) => t.job === s.id && t.arm === base);
    let best: string = FIXED[0]; for (const a of FIXED) if (means[a]! < means[best]!) best = a;
    const tMean = sum(tr.map((t) => t.cost)) / tr.length;
    return { job: s.id, action: tr[0]?.decision?.action ?? "?", strategy: tr[0]?.strategy ?? "?", workersB: tr[0]?.workers ?? -1, cellKey: tr[0]?.decision?.cellKey ?? null, contribution: r6(sum(baseTs.map((t) => t.cost)) - sum(tr.map((t) => t.cost))), bestFixedHeldOut: best, missedVsBestFixed: r6((tMean - means[best]!) * tr.length), meanTransfer: r6(tMean), meanBest: r6(means[best]!) };
  });
  const group = (f: (j: (typeof perJob)[number]) => boolean) => { const js = perJob.filter(f); return { workloads: js.map((j) => j.job), contribution: r6(sum(js.map((j) => j.contribution))), missedVsBestFixed: r6(sum(js.map((j) => j.missedVsBestFixed))) }; };
  const groups = {
    parallelLabelTransfers: group((j) => j.action === "TRANSFER" && j.strategy !== "inline"),
    inlineTransfers: group((j) => j.action === "TRANSFER" && j.strategy === "inline"),
    refusals: group((j) => j.action === "REFUSE"),
    note: "contribution > 0 = the transferred arm was cheaper than the baseline on that workload; missedVsBestFixed > 0 = the ex-post cheapest fixed arm on that workload was cheaper than what the transferred arm ran (held-out, ex post; analysis only)",
  };
  const lostMoney = perJob.filter((j) => j.contribution < 0).map((j) => ({ job: j.job, action: j.action, strategy: j.strategy, contribution: j.contribution, sameStrategyAsBaseline: j.strategy === base }));
  // Fixed-arm choice: development J vs held-out J of every fixed arm.
  const fixedChoice = { devSelected: base, devJ: Object.fromEntries(FIXED.map((a) => [a, r6(e.development.arms[a].J)])), heldOutJ: Object.fromEntries(FIXED.map((a) => [a, r6(arms[a]!.J)])), strongestHeldOut: e.disclosure.strongestHeldOut, devSelectedWasStrongestHeldOut: e.disclosure.strongestHeldOut === base };
  // The label mapping vs Environment B's own development evidence (AIR-2's P1 development data, one workload per cell).
  const devTrials = p1.trials.filter((t) => t.stage === "measured");
  const imp = importSourceAIR2(root);
  const target = { backend: BACKEND_B_AIR2, env: fx.p2b.envKey };
  const devCells = DEV_SPECS_AIR2.map((s) => {
    const means: Record<string, number> = {};
    for (const a of FIXED) { const ts = devTrials.filter((t) => t.job === s.id && t.arm === a); means[a] = sum(ts.map((t) => t.cost)) / ts.length; }
    let best: string = FIXED[0]; for (const a of FIXED) if (means[a]! < means[best]!) best = a;
    const label = decideTransferAIR2(s.params, imp, fx.p2b.running, target, p1.freeze.defaultStrategy, new Set());
    const k = decideTransferAIR2A(s.params, imp, fx.p2b.running, target, p1.freeze.defaultStrategy, new Set());
    return { job: s.id, cellKey: label.cellKey, bestFixedDevB: best, labelRule: label.strategy, labelMatches: label.strategy === best, calibrated: k.strategy, calibratedMatches: k.strategy === best };
  });
  const devEvidence = { cells: devCells, labelMatches: devCells.filter((c) => c.labelMatches).length, calibratedMatches: devCells.filter((c) => c.calibratedMatches).length, total: devCells.length, note: "AIR-2's Environment B DEVELOPMENT data (P1): the cheapest fixed allocation per development workload (one per Environment A cell) vs the strategy each transfer rule picks for that cell" };
  const heldK = HELDOUT_SPECS_AIR2.map((s) => { const k = decideTransferAIR2A(s.params, imp, fx.p2b.running, target, p1.freeze.defaultStrategy, new Set()); const pj = perJob.find((j) => j.job === s.id)!; return { job: s.id, air2: `${pj.action} ${pj.strategy}`, calibrated: `${k.action} ${k.strategy}`, bestFixedHeldOut: pj.bestFixedHeldOut }; });
  const transferTable = { transfer: p1.freeze.transferRows.filter((r) => r.action === "TRANSFER").length, refuse: p1.freeze.transferRows.filter((r) => r.action === "REFUSE").length };
  const causes = [
    `Label mapping on parallel cells: AIR-2 ran Environment A's label (w4 = N/2) in Environment B, i.e. 2 workers where Environment A's evidence was for 4. The ${groups.parallelLabelTransfers.workloads.length} parallel-label transfers contributed ${groups.parallelLabelTransfers.contribution} against the baseline but left ${groups.parallelLabelTransfers.missedVsBestFixed} on the table against the ex-post cheapest fixed arm of each workload; on AIR-2's own Environment B development data the label rule matched the cheapest fixed allocation in ${devEvidence.labelMatches} of ${devEvidence.total} cells, the calibrated rule in ${devEvidence.calibratedMatches} of ${devEvidence.total}.`,
    `Fixed adaptive overhead: planning ${components.planning} + memory ${components.memory} + transfer ${components.transfer} = ${components.adaptiveOverhead} total, against a shortfall of ${headline.shortfallTotal} total (${headline.shortfallPctPoints} percentage points). Transfer and verification are NOT the cause: the transfer import + table cost ${components.transfer} and verification differs from the baseline by ${components.verificationDiff}. AIR-2A keeps every overhead fully charged (no accounting change).`,
    `Same-strategy noise: on workloads where the transferred arm ran the same strategy as the baseline (${lostMoney.filter((l) => l.sameStrategyAsBaseline).length} of the ${lostMoney.length} money-losing workloads), the difference is measurement variation plus the per-trial planning/memory cost; it cannot be engineered away and is not targeted.`,
    `Refusals: the ${transferTable.refuse} REFUSE decisions (unseen keys) ran the default (${base}); net contribution ${groups.refusals.contribution}; they are kept unchanged (refusing unseen keys is a correctness boundary, not a cost to cut).`,
    `Fixed-arm choice: the dev-selected baseline (${base}) was also the strongest held-out fixed arm (${fixedChoice.devSelectedWasStrongestHeldOut}); the selection rule is not the cause and is kept unchanged.`,
  ];
  return { source: { fixture: "fixtures/capability/air-2.json", p1: "fixtures/capability/air-2-p1.json" }, headline, components, perJob, groups, lostMoney, fixedChoice, transferTable, devEvidence, heldOutCounterfactual: { rows: heldK, note: "what the calibrated rule WOULD pick on AIR-2's held-out workloads (descriptive; AIR-2's instances are never re-scored; AIR-2A measures fresh workloads)" }, causes,
    informedBy: "This shortfall analysis reads AIR-2's held-out results. AIR-2A is therefore informed by them, and every AIR-2A workload size and seed is fresh." };
}
export type ShortfallAnalysisAIR2A = ReturnType<typeof shortfallAnalysisAIR2A>;
