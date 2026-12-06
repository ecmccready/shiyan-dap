/**
 * AR-3a page data: a compact view of fixtures/capability/ar-3a.json (and its sealed preregistration) for
 * /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar3a-data.ts by
 * npm run agent-runtime:ar3a:view; npm run check:agent-runtime-ar3a regenerates and compares it. Every number is read
 * from the fixtures; nothing is computed here except sums and differences of recorded numbers.
 */
import { AR3A_RUN_COMMIT, AR3A_SEAL_COMMIT, POST_RUN_NOTES_AR3A } from "./commits-ar3a";

type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Entry = Sum & { component: string; actor: string; label: string; tag: string };
type Comp = { component: string; overhead: boolean; multi: number; baseline: number; difference: number };
type Pricing = { repeat: number; position: number; slot: string; scale: string; belief: string; source: string; predicted: number; corrected: number; cost: number; coldCost: number; chosen: string; chainRepeats: number; fullChain: { cost: number; predicted: number; corrected: number; chosen: string } };
type Block = { blockId: string; repeat: number; position: number; slot: string; action: string; warm: boolean; predicted: number; execution: number; executedBy: string; transition: string | null; fault: { id: string; failedAgent: string; lostTasks: number; lostNumerator: number; reassignedTo: string; redoIdentical: boolean } | null };
export type FixtureAR3A = {
  verdict: string; question: string; preregistrationHash: string; fixture_sha256: string; repeats: number; fresh_seeds: number[]; bound: { K: number; D: number };
  slots: { position: number; id: string; kind: string; profile: string; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; tasks_per_repeat: number; seed_policy: { kind: string; switchAt?: number }; seed_set_per_repeat: number[]; structural_reason: string; analytic_prediction: string }[];
  multi: { decisions: { repeat: number; position: number; slot: string; planSource: string; cold: { blocks: { action: string }[]; cost: number }; warm: { belief: string; source: string; corrected: number } | null; chosen: string }[]; blocks: Block[]; revisions: unknown[]; pricing: Pricing[]; summaryWrites: { repeat: number; slot: string; kind: string; scale: string | null; cls: string | null; measured: number | null }[]; learning: { observations: { repeat: number; slot: number; transition: string }[] }; probes: Record<string, { refused: boolean; reason: string }>; f2: Record<string, unknown>; f3: { injected: boolean; site: string | null; rejected: boolean }; ledger: { total: Sum; tally: Sum; entries: number } };
  single: { agent: string; allowedActions: string[]; decisions: { slot: string; blocks: { action: string }[] }[]; blocks: Block[]; ledger: { total: Sum } }[];
  ledgerEntries: Entry[];
  dependencies: { ar2: { ok: boolean }; ar3: { ok: boolean; bound: { derived: { D: number; K: number }; pairs: { slot: string; from: number; to: number; transition: string; delta: number }[]; oneRepeatExact: { slot: string; predicted: number; execution: number; exact: boolean }[] } } };
  evaluation: {
    criteria: Record<string, boolean>; primary: { multiTotal: number; singleTotals: Record<string, number>; baseline: { agent: string; total: number }; difference: number; holdsLessOrEqual: boolean; holdsStrict: boolean };
    perRepeat: { repeat: number; multi: number; single: Record<string, number>; difference: number; cumulative: { multi: number; baseline: number } }[];
    repayment: { baseline: string; breakEvenRepeat: number | string; extraOverhead: number; savings: number; net: number; repaidFraction: number | null; unscoped: { multi: number; baseline: number }; breakdown: Comp[]; warmContinuation: { blocks: number; saved: number } };
    secondary: { fixedTotals: Record<string, number>; oracleAggregate: number; probes: number };
    pricing: { after: { candidates: number; summaryWrites: number; total: number }; before: { fullChainCounterfactual: number; ar3Measured: number }; saved: number; perRepeat: { repeat: number; after: number; before: number }[]; sources: { summary: number; window: number }; mispricing: { choiceDiffers: unknown[]; maxAbsError: number; predictionError: { repeat: number; slot: string; source: string; predicted: number; measured: number; error: number; fullChainPredicted: number }[] } };
  };
  repeatability: { identical: boolean; sha256: string }; caveat: string; strategic_constraints: string[];
};
export type PreregAR3A = { change: { pricing_rule: string; bound: { derivation: string }; cost: Record<string, unknown> }; sequence: { why_new: string; repeats_rule: string }; success: string; verdict: string; probes: string; faults: { rule: string }; analytic_prediction: string; pre_seal_smoke_tests: string; pricing_report: string; ar3_result_cited: string; seed_rule: string };

export function ar3aViewData(f: FixtureAR3A, p: PreregAR3A) {
  const e = f.evaluation;
  const r = e.repayment;
  return {
    verdict: f.verdict,
    question: f.question,
    preregistrationHash: f.preregistrationHash,
    fixtureSha256: f.fixture_sha256,
    commits: { seal: AR3A_SEAL_COMMIT, run: AR3A_RUN_COMMIT },
    seeds: { count: f.fresh_seeds.length, first: f.fresh_seeds[0]!, last: f.fresh_seeds.at(-1)!, rule: p.seed_rule },
    repeats: f.repeats,
    criteria: e.criteria,
    primary: e.primary,
    single: f.single.map((run) => ({ agent: run.agent, allowed: run.allowedActions, total: run.ledger.total.numerator })),
    perRepeat: e.perRepeat.map((row) => ({ repeat: row.repeat, multi: row.multi, b1: row.single["agent-1"]!, b2: row.single["agent-2"]!, difference: row.difference, cumulativeMulti: row.cumulative.multi, cumulativeBaseline: row.cumulative.baseline, cumulativeGap: row.cumulative.baseline - row.cumulative.multi })),
    repayment: { baseline: r.baseline, breakEvenRepeat: r.breakEvenRepeat, extraOverhead: r.extraOverhead, savings: r.savings, net: r.net, repaidPercent: r.repaidFraction === null ? null : Math.floor(r.repaidFraction * 1000) / 10, unscoped: r.unscoped, breakdown: r.breakdown, warm: r.warmContinuation },
    pricing: { ...e.pricing, mispricing: { choiceDiffers: e.pricing.mispricing.choiceDiffers.length, maxAbsError: e.pricing.mispricing.maxAbsError, predictionError: e.pricing.mispricing.predictionError } },
    candidates: f.multi.pricing.map((x) => ({ repeat: x.repeat, slot: x.slot, scale: x.scale, belief: x.belief, source: x.source, predicted: x.predicted, cost: x.cost, fullCost: x.fullChain.cost, chosen: x.chosen, fullChosen: x.fullChain.chosen, chainRepeats: x.chainRepeats })),
    summaryWrites: f.multi.summaryWrites,
    bound: { K: f.bound.K, D: f.bound.D, derived: f.dependencies.ar3.bound.derived, pairs: f.dependencies.ar3.bound.pairs, oneRepeatExact: f.dependencies.ar3.bound.oneRepeatExact, derivation: p.change.bound.derivation, cost: p.change.cost, rule: p.change.pricing_rule },
    slots: f.slots.map((s) => ({
      id: s.id, kind: s.kind, profile: s.profile, shape: `${s.shape.runs} x ${s.shape.epochsPerRun} x ${s.shape.tasksPerEpoch}`, tasks: s.tasks_per_repeat,
      seedPolicy: s.seed_policy.kind === "same-then-new" ? `same, new from repeat ${s.seed_policy.switchAt}` : s.seed_policy.kind, seedSets: s.seed_set_per_repeat.join(""), reason: s.structural_reason, prediction: s.analytic_prediction,
      choices: f.multi.decisions.filter((d) => d.position === s.position).map((d) => `${d.chosen === "warm" ? `held ${d.cold.blocks.length === 1 ? d.cold.blocks[0]!.action.replace("-reuse", "").replace("-recompute", "") : ""}`.trim() : d.cold.blocks.map((b) => b.action.replace("-reuse", "").replace("-recompute", "")).join("+")}`).join(" · "),
    })),
    learning: { revisions: f.multi.revisions, observations: f.multi.learning.observations },
    faults: { f1: f.multi.blocks.filter((b) => b.fault !== null).map((b) => ({ block: b.blockId, ...b.fault! })), f1Single: f.single.map((run) => ({ agent: run.agent, blocks: run.blocks.filter((b) => b.fault !== null).map((b) => b.blockId) })), f2: f.multi.f2, f3: f.multi.f3 },
    probes: Object.entries(f.multi.probes).map(([id, probe]) => ({ id, refused: probe.refused, reason: probe.reason })),
    ledger: { total: f.multi.ledger.total, tally: f.multi.ledger.tally, entries: f.multi.ledger.entries },
    secondary: e.secondary,
    repeatability: f.repeatability,
    dependencies: { ar2: f.dependencies.ar2.ok, ar3: f.dependencies.ar3.ok },
    rules: { success: p.success, verdict: p.verdict, probes: p.probes, faults: p.faults.rule, analytic: p.analytic_prediction, smoke: p.pre_seal_smoke_tests, pricingReport: p.pricing_report, whyNew: p.sequence.why_new, ar3Cited: p.ar3_result_cited },
    caveat: f.caveat,
    postRunNotes: POST_RUN_NOTES_AR3A,
    strategic: f.strategic_constraints,
  };
}

export const AR3A_VIEW_PATH = "src/components/capability/agent-runtime-ar3a-data.ts";

export function ar3aViewFile(fixtureText: string, preregText: string): string {
  const data = ar3aViewData(JSON.parse(fixtureText) as FixtureAR3A, JSON.parse(preregText) as PreregAR3A);
  return `/**\n * Generated by npm run agent-runtime:ar3a:view from fixtures/capability/ar-3a.json and fixtures/capability/ar-3a-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar3a regenerates and compares it.\n * AR-3a — AR-3 Amendment A: bounded warm-memory pricing. Software simulation only; proxy, not market price. Not a customer-facing agent product.\n */\nexport const AR3A_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
