/**
 * AR-2 page data: a compact view of fixtures/capability/ar-2.json (and the sealed preregistration) for
 * /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar2-data.ts by
 * npm run agent-runtime:ar2; npm run check:agent-runtime-ar2 regenerates and compares it. Every number is read from the
 * fixture; nothing is computed here except sums and differences of recorded numbers.
 */
type Sum = { component?: string; tag?: string; actor?: string; totalOps: number; memoryOps: number; numerator: number };
type FixedArm = { action: string; arm: string; label: string; ledger: { byComponent: Sum[]; total: Sum }; families: { workload: string; total: number; execution: number; verification: number; faultRecovery: number; dispatch: number; lostTasks: number; bitExact: boolean }[]; bitExact: boolean };
type Block = { blockId: string; workload: string; fromRun: number; toRun: number; tasks: number; action: string; predicted: number; execution: number; assignedTo: string; executedBy: string; bitExact: boolean; verifiedOutcomes: number; childHits: number; compositeHits: number; learningAdmitted: boolean; fault: { id: string; failedAgent: string; lostTasks: number; lostNumerator: number; reassignedTo: string; redoIdentical: boolean } | null; transitRejected: { rejections: number } | null; peerRecall: { hits: number; served: number; rejections: number; bitExact: number } | null; retention: { records: number } | null; exchange: { viewsMatch: boolean; decodedMatches: boolean; privateReadRefused: boolean; ops: number } | null };
export type FixtureAR2 = {
  verdict: string; fixture_sha256: string; preregistrationHash: string; question: string; fresh_seeds: number[];
  workloads: { id: string; kind: string; profile: string; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; tasks: number; structural_expectation: string }[];
  decisions: { workload: string; candidates: number; replays: number }[];
  blocks: Block[];
  learning: { final: { measured: Record<string, number>; predicted: Record<string, number> }; updates: unknown[] };
  loads: Record<string, number>;
  probes: Record<string, { refused: boolean; reason: string | null }>;
  ledger: { adaptive: { byComponent: Sum[]; byTag: Sum[]; total: Sum; tally: Sum; entries: number }; fixed: FixedArm[] };
  evaluation: { criteria: Record<string, boolean>; primary: { adaptiveTotal: number; fixedTotals: Record<string, number>; bestFixed: { action: string; arm: string; total: number }; difference: number; test: string }; secondary: { perWorkload: { workload: string; adaptive: number; fixed: Record<string, number>; oracle: number; oracleScale: string }[]; oracleAggregate: number; executionOnly: { adaptive: number; fixed: Record<string, number> }; amortizedLearning: number; withoutProbes: number } };
  repeatability: { identical: boolean; sha256: string };
  evidence: { ok: boolean; margin: number; v14: { recorded: string; matches: boolean }; ar1: { recorded: string; matches: boolean } };
  caveat: string; strategic_constraints: string[];
};
export type PreregAR2 = { preregistrationHash: string; policy: { description: string; code_sha256: Record<string, string> }; verification: string; faults: { rule: string }; probes: string; success: string; secondary: string; verdict: string; pre_seal_smoke_tests: string; analytic_prediction: string; workloads: { id: string; structural_reason: string }[] };

import { AMENDMENTS_AR2, AR2_RUN_COMMIT, AR2_SEAL_COMMIT } from "./amendment-ar2";

export function ar2ViewData(f: FixtureAR2, p: PreregAR2) {
  const scales = f.ledger.fixed.map((arm) => arm.action);
  const blocksOf = (id: string) => f.blocks.filter((block) => block.workload === id);
  const f1 = f.blocks.find((block) => block.fault !== null) ?? null;
  const f2 = f.blocks.find((block) => block.transitRejected !== null) ?? null;
  return {
    verdict: f.verdict,
    question: f.question,
    preregistrationHash: f.preregistrationHash,
    fixtureSha256: f.fixture_sha256,
    seeds: { count: f.fresh_seeds.length, first: f.fresh_seeds[0]!, last: f.fresh_seeds.at(-1)! },
    criteria: f.evaluation.criteria,
    primary: f.evaluation.primary,
    scales,
    fixedLabels: Object.fromEntries(f.ledger.fixed.map((arm) => [arm.action, arm.label])),
    workloads: f.workloads.map((w) => {
      const row = f.evaluation.secondary.perWorkload.find((item) => item.workload === w.id)!;
      const decision = f.decisions.find((item) => item.workload === w.id)!;
      return {
        id: w.id, kind: w.kind, profile: w.profile, shape: `${w.shape.runs} x ${w.shape.epochsPerRun} x ${w.shape.tasksPerEpoch}`, tasks: w.tasks, expectation: w.structural_expectation,
        reason: p.workloads.find((item) => item.id === w.id)!.structural_reason,
        chosen: blocksOf(w.id).map((block) => ({ runs: `${block.fromRun}-${block.toRun - 1}`, action: block.action, executedBy: block.executedBy, predicted: block.predicted, measured: block.execution })),
        candidates: decision.candidates, replays: decision.replays,
        adaptive: row.adaptive, fixed: row.fixed, oracle: row.oracle, oracleScale: row.oracleScale,
      };
    }),
    aggregate: { adaptive: f.evaluation.primary.adaptiveTotal, fixed: f.evaluation.primary.fixedTotals, oracle: f.evaluation.secondary.oracleAggregate },
    ledger: {
      components: f.ledger.adaptive.byComponent.map((item) => ({ component: item.component!, totalOps: item.totalOps, memoryOps: item.memoryOps, numerator: item.numerator })),
      total: f.ledger.adaptive.total,
      tally: f.ledger.adaptive.tally,
      entries: f.ledger.adaptive.entries,
      byTag: f.ledger.adaptive.byTag.map((item) => ({ tag: item.tag!, numerator: item.numerator })),
      fixed: f.ledger.fixed.map((arm) => ({ action: arm.action, label: arm.label, total: arm.ledger.total.numerator, components: arm.ledger.byComponent.filter((item) => item.numerator > 0).map((item) => ({ component: item.component!, numerator: item.numerator })) })),
    },
    blocks: f.blocks.map((block) => ({ id: block.blockId, action: block.action, tasks: block.tasks, assignedTo: block.assignedTo, executedBy: block.executedBy, predicted: block.predicted, measured: block.execution, bitExact: block.bitExact, verified: `${block.verifiedOutcomes}/${block.tasks}`, childHits: block.childHits, compositeHits: block.compositeHits, retained: block.retention?.records ?? 0, peerRecall: block.peerRecall ? `${block.peerRecall.hits}/${block.peerRecall.served}` : "none", learningAdmitted: block.learningAdmitted })),
    faults: {
      f1: f1 ? { block: f1.blockId, ...f1.fault! } : null,
      f1Fixed: f.ledger.fixed.map((arm) => ({ action: arm.action, lostTasks: arm.families.reduce((sum, item) => sum + item.lostTasks, 0), recovery: arm.families.reduce((sum, item) => sum + item.faultRecovery, 0) })),
      f2: f2 ? { block: f2.blockId, transitRejections: f2.transitRejected!.rejections, cleanRecall: f2.peerRecall ? `${f2.peerRecall.hits}/${f2.peerRecall.served} hits, ${f2.peerRecall.rejections} rejections` : "none", admitted: f2.learningAdmitted } : null,
      adaptiveRecovery: f.ledger.adaptive.byComponent.find((item) => item.component === "fault-recovery")!.numerator,
    },
    probes: Object.entries(f.probes).map(([id, probe]) => ({ id, refused: probe.refused, reason: probe.reason ?? "" })),
    learning: { measured: f.learning.final.measured, predicted: f.learning.final.predicted, updates: f.learning.updates.length, corrected: Object.keys(f.learning.final.measured).some((key) => f.learning.final.measured[key] !== f.learning.final.predicted[key]) },
    loads: f.loads,
    secondary: f.evaluation.secondary,
    repeatability: f.repeatability,
    evidence: { ok: f.evidence.ok, margin: f.evidence.margin, v14: f.evidence.v14.recorded, ar1: f.evidence.ar1.recorded },
    policy: p.policy.description,
    policyCode: p.policy.code_sha256,
    rules: { verification: p.verification, faults: p.faults.rule, probes: p.probes, success: p.success, secondary: p.secondary, verdict: p.verdict, smoke: p.pre_seal_smoke_tests, analytic: p.analytic_prediction },
    caveat: f.caveat,
    strategic: f.strategic_constraints,
    commits: { seal: AR2_SEAL_COMMIT, run: AR2_RUN_COMMIT },
    amendments: AMENDMENTS_AR2.map((item) => ({ id: item.id, file: item.file, found: item.found, reason: item.reason })),
  };
}

export const AR2_VIEW_PATH = "src/components/capability/agent-runtime-ar2-data.ts";

export function ar2ViewFile(fixtureText: string, preregText: string): string {
  const data = ar2ViewData(JSON.parse(fixtureText) as FixtureAR2, JSON.parse(preregText) as PreregAR2);
  return `/**\n * Generated by npm run agent-runtime:ar2 from fixtures/capability/ar-2.json and fixtures/capability/ar-2-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar2 regenerates and compares it.\n * AR-2 — Autonomous Agent Intelligence, building on AR-1. Software simulation only; proxy, not market price. Not a customer-facing agent product.\n */\nexport const AR2_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
