/**
 * AR-3 page data: a compact view of fixtures/capability/ar-3.json (and the sealed preregistration) for
 * /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar3-data.ts by
 * npm run agent-runtime:ar3:view; npm run check:agent-runtime-ar3 regenerates and compares it. Every number is read from
 * the fixture; nothing is computed here except sums and differences of recorded numbers.
 */
import { AR3_RUN_COMMIT, AR3_SEAL_COMMIT, POST_RUN_NOTES_AR3 } from "./commits-ar3";

type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Entry = Sum & { component: string; actor: string; label: string; tag: string };
type Fault = { id: string; failedAgent: string; lostTasks: number; lostNumerator: number; reassignedTo: string; redoIdentical: boolean };
type Block = { blockId: string; repeat: number; position: number; slot: string; action: string; warm: boolean; tasks: number; predicted: number; execution: number; overrun: number; executedBy: string; assignedTo: string; bitExact: boolean; verifiedOutcomes: number; transition: string | null; shared: boolean; fault: Fault | null; transitRejected: { rejections: number } | null; probe: { hits: number; served: number; rejections: number; bitExact: number } | null };
type Decision = { repeat: number; position: number; slot: string; planSource: string; replays: number; cold: { blocks: { fromRun: number; toRun: number; action: string }[]; cost: number }; warm: { holder: string; scale: string; belief: string; predicted: number; corrected: number } | null; chosen: string };
type Ledger = { byComponent: (Sum & { component: string })[]; total: Sum; tally: Sum; entries: number; unscoped: Sum };
export type FixtureAR3 = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; question: string; fresh_seeds: number[]; repeats: number;
  slots: { position: number; id: string; kind: string; profile: string; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; tasks_per_repeat: number; seed_policy: { kind: string; switchAt?: number }; seed_set_per_repeat: number[]; structural_reason: string; analytic_prediction: string }[];
  evidence: { ok: boolean };
  dependencies: { ok: boolean; preregistrationHash: string };
  multi: { decisions: Decision[]; blocks: Block[]; revisions: { repeat: number; slot: number; belief: string; chosen: string; priorChoice: string; reason: string }[]; allocations: { repeat: number; envelope: number; allocation: Record<string, number>; remaining: Record<string, number>; transfers: number; refusedToL0: number; overruns: number }[];
    learning: { final: { beliefs: Record<string, { belief: string; measuredAt: number }>; warmMeasured: Record<string, number>; warmPredicted: Record<string, number> }; observations: { repeat: number; slot: number; transition: string; hits: number; served: number }[]; warmUpdates: { repeat: number; slot: number; scale: string; predicted: number; measured: number }[] };
    loads: Record<string, number>; probes: Record<string, { refused: boolean; reason: string }>; f2: { injected: boolean; site: string | null; rejected: boolean; notReached: boolean }; ledger: Ledger };
  single: { agent: string; allowedActions: string[]; decisions: { repeat: number; slot: string; blocks: { action: string }[] }[]; blocks: { blockId: string; fault: { lostTasks: number; redoIdentical: boolean } | null }[]; ledger: Ledger }[];
  fixed: { action: string; label: string; ledger: { total: Sum }; families: { workload: string; lostTasks: number }[]; bitExact: boolean }[];
  ledgerEntries: Entry[];
  evaluation: {
    criteria: Record<string, boolean>; complete: boolean; repeatIdentical: boolean;
    primary: { multiTotal: number; singleTotals: Record<string, number>; baseline: { agent: string; allowedActions: string[]; total: number }; difference: number; test: string };
    perRepeat: { repeat: number; multi: number; single: Record<string, number>; fixed: Record<string, number>; oracle: number; cumulative: { multi: number; baseline: number }; difference: number }[];
    repayment: { baseline: string; breakEvenRepeat: number | string; unscoped: { multi: number; baseline: number }; extraOverhead: number; savings: number; net: number; repaid: boolean; repaidFraction: number | null; breakdown: { component: string; overhead: boolean; multi: number; baseline: number; difference: number }[]; warmContinuation: { blocks: number; saved: number; items: { repeat: number; slot: string; scale: string; coldPredicted: number; warmPredicted: number; warmMeasured: number; saved: number; transition: string | null }[] } };
    secondary: { fixedTotals: Record<string, number>; oracleAggregate: number; executionOnly: { multi: number; single: Record<string, number> }; withoutProbes: number; probes: number };
  };
  repeatability: { identical: boolean; sha256: string };
  caveat: string; strategic_constraints: string[]; verification_symmetry: string;
  namespace_rules: { pattern: string; writers: string[]; readers: string[] }[];
};
export type PreregAR3 = {
  preregistrationHash: string; baseline: string; verification: string; probes: string; success: string; repayment: string; secondary: string; verdict: string; pre_seal_smoke_tests: string; analytic_prediction: string;
  faults: { rule: string }; sequence: { repeats_rule: string };
  multi_agent_policy: { description: string; budget_rule: string; delegation_rule: string; learning_rule: { probe: string; prior: string; warmCorrection: string; learnable: string }; code_sha256: Record<string, string> };
};

const decisionCategory = (e: Entry): string => {
  if (e.tag === "one-time evidence") return "one-time evidence verification";
  if (/replay the (chain|held memory)|subtract the two chain|compare the warm candidate/.test(e.label)) return "warm-candidate pricing (chain replays)";
  if (/compare the descriptor with the record/.test(e.label)) return "decision-record descriptor compare";
  if (/^q1\//.test(e.tag)) return "AR-2 policy plans (repeat 1)";
  return "re-select on the record (corrections and compare)";
};
const overheadCategory = (e: Entry): string => {
  if (/^P\d/.test(e.label)) return "declared probes";
  if (/receipt|receive from/.test(e.label)) return "receipt exchange (sealed Level 1 units)";
  if (/^shared\/experience\/|units serving from memory|reads shared\/experience|withheld|authentic image/.test(e.label)) return "recurrence probe reads of shared experience";
  if (/into shared\/experience|admission gate for shared|writes shared\/experience/.test(e.label)) return "shared-experience admission and copy";
  if (/decision record|shared\/plans/.test(e.label)) return "decision records (read, write, gates)";
  if (/retention gate|child inputs driven|\.self\(\) store ops/.test(e.label)) return "AR-1 .self() retention (the baseline pays the same)";
  if (/held memory|holder|holds its memory/.test(e.label)) return "held-memory bookkeeping";
  if (e.component === "allocation") return "budget allocation";
  if (e.component === "learning") return "learning state reads and updates";
  if (e.component === "delegation") return "delegation and load bookkeeping";
  return "other";
};

export function ar3ViewData(f: FixtureAR3, p: PreregAR3) {
  const e = f.evaluation;
  const sumBy = (entries: Entry[], key: (x: Entry) => string) => {
    const out = new Map<string, number>();
    for (const item of entries) out.set(key(item), (out.get(key(item)) ?? 0) + item.numerator);
    return [...out].map(([label, numerator]) => ({ label, numerator }));
  };
  const decisionEntries = f.ledgerEntries.filter((x) => x.component === "decision");
  const overheadComponents = new Set(["learning", "delegation", "allocation", "coordination", "memory-write", "memory-read"]);
  const warmPricingByRepeat = Array.from({ length: f.repeats }, (_, k) => decisionEntries.filter((x) => x.tag.startsWith(`q${k + 1}/`) && decisionCategory(x) === "warm-candidate pricing (chain replays)").reduce((s, x) => s + x.numerator, 0));
  const baselineRun = f.single.find((run) => run.agent === e.repayment.baseline)!;
  return {
    verdict: f.verdict,
    question: f.question,
    preregistrationHash: f.preregistrationHash,
    fixtureSha256: f.fixture_sha256,
    commits: { seal: AR3_SEAL_COMMIT, run: AR3_RUN_COMMIT },
    seeds: { count: f.fresh_seeds.length, first: f.fresh_seeds[0]!, last: f.fresh_seeds.at(-1)! },
    repeats: f.repeats,
    repeatsRule: p.sequence.repeats_rule,
    criteria: e.criteria,
    primary: e.primary,
    single: f.single.map((run) => ({ agent: run.agent, allowed: run.allowedActions, total: run.ledger.total.numerator })),
    perRepeat: e.perRepeat.map((row) => ({ repeat: row.repeat, multi: row.multi, single: row.single, difference: row.difference, cumulativeMulti: row.cumulative.multi, cumulativeBaseline: row.cumulative.baseline, cumulativeGap: row.cumulative.baseline - row.cumulative.multi, fixed: row.fixed, oracle: row.oracle })),
    aggregate: { multi: e.primary.multiTotal, single: e.primary.singleTotals, fixed: e.secondary.fixedTotals, oracle: e.secondary.oracleAggregate },
    repayment: {
      baseline: e.repayment.baseline, breakEvenRepeat: e.repayment.breakEvenRepeat, extraOverhead: e.repayment.extraOverhead, savings: e.repayment.savings, net: e.repayment.net, repaid: e.repayment.repaid,
      repaidPercent: e.repayment.repaidFraction === null ? null : Math.floor(e.repayment.repaidFraction * 1000) / 10,
      unscoped: e.repayment.unscoped,
      breakdown: e.repayment.breakdown,
      warm: { blocks: e.repayment.warmContinuation.blocks, saved: e.repayment.warmContinuation.saved },
    },
    decisionSplit: sumBy(decisionEntries, decisionCategory),
    baselineDecision: baselineRun.ledger.byComponent.find((x) => x.component === "decision")!.numerator,
    warmPricingByRepeat,
    overheadSplit: sumBy(f.ledgerEntries.filter((x) => overheadComponents.has(x.component)), overheadCategory),
    slots: f.slots.map((s) => ({
      position: s.position, id: s.id, kind: s.kind, profile: s.profile, shape: `${s.shape.runs} x ${s.shape.epochsPerRun} x ${s.shape.tasksPerEpoch}`, tasks: s.tasks_per_repeat,
      seedPolicy: s.seed_policy.kind === "same-then-new" ? `same, new from repeat ${s.seed_policy.switchAt}` : s.seed_policy.kind, seedSets: s.seed_set_per_repeat.join(""),
      reason: s.structural_reason, prediction: s.analytic_prediction,
      perRepeat: f.multi.decisions.filter((d) => d.position === s.position).map((d) => {
        const blocks = f.multi.blocks.filter((b) => b.repeat === d.repeat && b.position === s.position);
        return { repeat: d.repeat, source: d.planSource, chosen: d.chosen, actions: blocks.map((b) => `${b.action}${b.warm ? " (held memory)" : ""}`).join(" + "), executedBy: [...new Set(blocks.map((b) => b.executedBy))].join(", "),
          predicted: blocks.reduce((sum, b) => sum + b.predicted, 0), measured: blocks.reduce((sum, b) => sum + b.execution, 0), coldCost: d.cold.cost, belief: d.warm?.belief ?? null, transition: blocks.find((b) => b.transition !== null)?.transition ?? null };
      }),
      baselineActions: f.single.map((run) => ({ agent: run.agent, actions: [...new Set(run.decisions.filter((d) => d.slot === s.id).map((d) => d.blocks.map((b) => b.action).join(" + ")))].join(" / ") })),
    })),
    learning: {
      revisions: f.multi.revisions,
      observations: f.multi.learning.observations,
      beliefs: f.multi.learning.final.beliefs,
      warmUpdates: f.multi.learning.warmUpdates,
      warmCorrection: { measured: f.multi.learning.final.warmMeasured, predicted: f.multi.learning.final.warmPredicted },
      mispredictions: f.multi.blocks.filter((b) => b.warm && b.predicted !== b.execution).map((b) => ({ block: b.blockId, predicted: b.predicted, measured: b.execution, transition: b.transition })),
      rule: p.multi_agent_policy.learning_rule,
    },
    allocations: f.multi.allocations,
    loads: f.multi.loads,
    faults: {
      f1Multi: f.multi.blocks.filter((b) => b.fault !== null).map((b) => ({ block: b.blockId, ...b.fault! })),
      f1Single: f.single.map((run) => ({ agent: run.agent, blocks: run.blocks.filter((b) => b.fault !== null).map((b) => ({ block: b.blockId, lostTasks: b.fault!.lostTasks, redoIdentical: b.fault!.redoIdentical })) })),
      f1Fixed: f.fixed.map((arm) => ({ action: arm.action, lostTasks: arm.families.reduce((sum, item) => sum + item.lostTasks, 0) })),
      f2: f.multi.f2,
      f2Probe: (() => { const b = f.multi.blocks.find((x) => x.transitRejected !== null); return b ? { block: b.blockId, transitRejections: b.transitRejected!.rejections, reread: b.probe ? `${b.probe.hits}/${b.probe.served} hits, ${b.probe.rejections} rejections, ${b.probe.bitExact} bit-exact` : "none" } : null; })(),
      recovery: { multi: e.repayment.breakdown.find((x) => x.component === "fault-recovery")!.multi, baseline: e.repayment.breakdown.find((x) => x.component === "fault-recovery")!.baseline },
    },
    probes: Object.entries(f.multi.probes).map(([id, probe]) => ({ id, refused: probe.refused, reason: probe.reason })),
    ledger: { total: f.multi.ledger.total, tally: f.multi.ledger.tally, entries: f.multi.ledger.entries, unscoped: f.multi.ledger.unscoped },
    secondary: e.secondary,
    repeatability: f.repeatability,
    evidence: { ok: f.evidence.ok, ar2Dependencies: f.dependencies.ok, ar2Prereg: f.dependencies.preregistrationHash },
    namespaces: f.namespace_rules.map((rule) => ({ pattern: rule.pattern, writers: rule.writers.join(", "), readers: rule.readers.join(", ") })),
    policy: p.multi_agent_policy.description,
    budgetRule: p.multi_agent_policy.budget_rule,
    delegationRule: p.multi_agent_policy.delegation_rule,
    policyCode: p.multi_agent_policy.code_sha256,
    rules: { baseline: p.baseline, verification: p.verification, symmetry: f.verification_symmetry, faults: p.faults.rule, probes: p.probes, success: p.success, repayment: p.repayment, secondary: p.secondary, verdict: p.verdict, smoke: p.pre_seal_smoke_tests, analytic: p.analytic_prediction },
    caveat: f.caveat,
    postRunNotes: POST_RUN_NOTES_AR3,
    strategic: f.strategic_constraints,
  };
}

export const AR3_VIEW_PATH = "src/components/capability/agent-runtime-ar3-data.ts";

export function ar3ViewFile(fixtureText: string, preregText: string): string {
  const data = ar3ViewData(JSON.parse(fixtureText) as FixtureAR3, JSON.parse(preregText) as PreregAR3);
  return `/**\n * Generated by npm run agent-runtime:ar3:view from fixtures/capability/ar-3.json and fixtures/capability/ar-3-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar3 regenerates and compares it.\n * AR-3 — Multi-Agent Autonomous Optimization, building on AR-2. Software simulation only; proxy, not market price. Not a customer-facing agent product.\n */\nexport const AR3_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
