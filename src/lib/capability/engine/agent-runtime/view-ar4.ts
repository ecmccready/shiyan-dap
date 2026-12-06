/**
 * AR-4 page data: a compact view of fixtures/capability/ar-4.json (and its sealed preregistration) for
 * /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar4-data.ts by
 * npm run agent-runtime:ar4:view; npm run check:agent-runtime-ar4 regenerates and compares it. Every number is read from
 * the fixtures; nothing is computed here except sums and differences of recorded numbers.
 */
import { AR4_RUN_COMMIT, AR4_SEAL_COMMIT, POST_RUN_NOTES_AR4 } from "./commits-ar4";

type Sum = { totalOps: number; memoryOps: number; numerator: number };
type Cut = { epoch: number; spentAtCut: number; lostTasks: number; lostNumerator: number; cutAgent: string; reassignedTo: string } | null;
type Change = {
  repeat: number; slot: string; causedByBeliefUpdate: boolean; observation: { repeat: number; distinct: number[] | null; planSha256: string | null } | null; beliefBefore: string; beliefAfter: string;
  learningChoice: string; controlChoice: string; learningComputation: { planSource: string; cold: { cost: number }; warm: { predicted: number; bound: number; source: string } | null };
  controlComputation: { planSource: string; prior: { expected: Record<string, number> } | null };
  executed: { learning: { action: string; warm: boolean; execution: number; bound: number; cut: Cut }[] };
  learningBlockCost: { own: number; learningShare: number; total: number }; controlBlockCost: number; difference: number; qualifies: boolean;
};
type Multi = { ledger: { total: Sum; tally: Sum; entries: number }; probes: Record<string, { refused: boolean; reason: string }>; f2: { injected: boolean; site: string | null; rejected: boolean }; f3: { injected: boolean; site: string | null; rejected: boolean }; blocks: { blockId: string; fault: { id: string; failedAgent: string; lostTasks: number; reassignedTo: string; redoIdentical: boolean } | null }[]; observationEvents: unknown[] };
export type FixtureAR4 = {
  verdict: string; question: string; preregistrationHash: string; fixture_sha256: string; repeats: number; fresh_seeds: number[]; bound: { D: number }; honest_statement: string;
  slots: { position: number; id: string; kind: string; streamed: boolean; profile: string; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; tasks_per_repeat: number; seed_policy: { kind: string; switchAt?: number }; regime: { from: number } | null; structural_reason: string; analytic_prediction: string }[];
  multi: Multi; control: Multi;
  dependencies: { ar2: { ok: boolean }; ar3: { ok: boolean }; ar3a: { ok: boolean }; templates: { ok: boolean } };
  evaluation: {
    criteria: Record<string, boolean>; primary: { learningTotal: number; baselines: { id: string; label: string; total: number }[]; best: { id: string; label: string; total: number }; margin: number; test: string };
    perRepeat: Record<string, number>[]; unscoped: Record<string, number>;
    perSlot: { slot: string; streamed: boolean; perRepeat: { repeat: number; learningChoice: string; controlChoice: string; learningBelief: string; learningCost: number; controlCost: number }[] }[];
    breakdown: { component: string; overhead: boolean; learning: number; control: number; B1: number; B2: number }[];
    learningChanges: Change[]; nonLearningDifferences: unknown[]; qualifying: number; learningCost: number;
    supervision: { learning: { repeat: number; slot: string; blockId: string; kind: string; detail: string }[]; control: { repeat: number; slot: string; blockId: string; kind: string; detail: string }[]; boundRefusals: { learning: number; control: number } };
  };
  repeatability: { identical: boolean; sha256: string }; caveat: string; strategic_constraints: string[];
};
export type PreregAR4 = {
  learning_rule: { description: string; prior: { derivation: string; decision: string; bound: string }; update: string; decision_with_belief: string; warm_pricing: string };
  bounds: string; supervision: string; control: string; baseline: string; learning_change: string; success: string; verdict: string; probes: string; faults: { rule: string };
  sequence: { why: string; repeats_rule: string }; runtime: { retired: string }; analytic_prediction: string; pre_seal_smoke_tests: string; seed_rule: string; honest_statement: string;
};

const short = (choice: string) => choice.replace("warm:", "held ").replace(/-reuse/g, "").replace(/-recompute/g, "");

export function ar4ViewData(f: FixtureAR4, p: PreregAR4) {
  const e = f.evaluation;
  return {
    verdict: f.verdict,
    question: f.question,
    preregistrationHash: f.preregistrationHash,
    fixtureSha256: f.fixture_sha256,
    commits: { seal: AR4_SEAL_COMMIT, run: AR4_RUN_COMMIT },
    seeds: { count: f.fresh_seeds.length, first: f.fresh_seeds[0]!, last: f.fresh_seeds.at(-1)!, rule: p.seed_rule },
    repeats: f.repeats,
    D: f.bound.D,
    criteria: e.criteria,
    primary: e.primary,
    perRepeat: e.perRepeat,
    unscoped: e.unscoped,
    changes: e.learningChanges.map((c) => ({
      repeat: c.repeat, slot: c.slot, observedAt: c.observation?.repeat ?? null, distinct: c.observation?.distinct?.join("/") ?? null, beliefBefore: c.beliefBefore, beliefAfter: c.beliefAfter,
      learning: short(c.learningChoice), control: short(c.controlChoice), learningCold: c.learningComputation.cold.cost, learningWarm: c.learningComputation.warm?.predicted ?? null, controlPriorL0: c.controlComputation.prior?.expected["L0-recompute"] ?? null,
      cut: c.executed.learning.find((b) => b.cut !== null)?.cut ?? null, own: c.learningBlockCost.own, share: c.learningBlockCost.learningShare, learningCost: c.learningBlockCost.total, controlCost: c.controlBlockCost, difference: c.difference, qualifies: c.qualifies,
    })),
    nonLearningDifferences: e.nonLearningDifferences.length,
    qualifying: e.qualifying,
    learningCost: e.learningCost,
    perSlot: e.perSlot.map((s) => ({ slot: s.slot, streamed: s.streamed, rows: s.perRepeat.map((r) => ({ repeat: r.repeat, learning: short(r.learningChoice), control: short(r.controlChoice), belief: r.learningBelief, difference: r.controlCost - r.learningCost })) })),
    breakdown: e.breakdown,
    supervision: e.supervision,
    slots: f.slots.map((s) => ({ id: s.id, kind: s.kind, streamed: s.streamed, shape: `${s.shape.runs} x ${s.shape.epochsPerRun} x ${s.shape.tasksPerEpoch}`, tasks: s.tasks_per_repeat, seedPolicy: s.seed_policy.kind === "same-then-new" ? `same, new from repeat ${s.seed_policy.switchAt}` : s.seed_policy.kind, regime: s.regime ? `structure changes at repeat ${s.regime.from}` : null, reason: s.structural_reason, prediction: s.analytic_prediction })),
    faults: {
      f1: [f.multi, f.control].map((m, i) => ({ arm: i === 0 ? "learning" : "control", blocks: m.blocks.filter((b) => b.fault !== null).map((b) => ({ block: b.blockId, ...b.fault! })) })),
      f2: f.multi.f2, f3: { learning: f.multi.f3, control: f.control.f3 },
    },
    probes: Object.entries(f.multi.probes).map(([id, probe]) => ({ id, refused: probe.refused, controlRefused: f.control.probes[id]?.refused ?? false, reason: probe.reason })),
    ledger: { learning: { total: f.multi.ledger.total, tally: f.multi.ledger.tally, entries: f.multi.ledger.entries }, control: { total: f.control.ledger.total, tally: f.control.ledger.tally, entries: f.control.ledger.entries } },
    repeatability: f.repeatability,
    dependencies: { ar2: f.dependencies.ar2.ok, ar3: f.dependencies.ar3.ok, ar3a: f.dependencies.ar3a.ok, templates: f.dependencies.templates.ok },
    rules: {
      learning: p.learning_rule.description, prior: p.learning_rule.prior, update: p.learning_rule.update, decisionWithBelief: p.learning_rule.decision_with_belief, warm: p.learning_rule.warm_pricing,
      bounds: p.bounds, supervision: p.supervision, control: p.control, baseline: p.baseline, change: p.learning_change, success: p.success, verdict: p.verdict, probes: p.probes, faults: p.faults.rule,
      why: p.sequence.why, repeats: p.sequence.repeats_rule, retired: p.runtime.retired, analytic: p.analytic_prediction, smoke: p.pre_seal_smoke_tests,
    },
    honest: f.honest_statement,
    caveat: f.caveat,
    postRunNotes: POST_RUN_NOTES_AR4,
    strategic: f.strategic_constraints,
  };
}

export const AR4_VIEW_PATH = "src/components/capability/agent-runtime-ar4-data.ts";

export function ar4ViewFile(fixtureText: string, preregText: string): string {
  const data = ar4ViewData(JSON.parse(fixtureText) as FixtureAR4, JSON.parse(preregText) as PreregAR4);
  return `/**\n * Generated by npm run agent-runtime:ar4:view from fixtures/capability/ar-4.json and fixtures/capability/ar-4-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar4 regenerates and compares it.\n * AR-4 — Autonomous Agent Deployment and Verified Learning. Software simulation only; proxy, not market price. Not a customer-facing agent product.\n */\nexport const AR4_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
