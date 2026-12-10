/**
 * AIR-1A page data: a compact view of fixtures/capability/air-1a.json, air-1a-p1.json and air-1a-prereg.json for the
 * Workspace control plane (/workbench/workspace, a section after AIR-1's). Generated into
 * src/components/capability/improvement-runtime-v1a-data.ts by npm run improvement-runtime:v1a:view;
 * npm run check:improvement-runtime-v1a regenerates and compares it. Every number is read from the committed fixtures
 * (rounded for display only); nothing is measured here. Not part of the sealed code.
 */
import type { EvaluationAIR1A } from "./evaluate-air1a";
import { AIR1A_P1_COMMIT, AIR1A_P2_COMMIT, AIR1A_SEAL_COMMIT, POST_RUN_NOTES_AIR1A } from "./commits-air1a";

export const AIR1A_VIEW_PATH = "src/components/capability/improvement-runtime-v1a-data.ts";
const r = (x: number | null, d = 4) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

type P2 = { preregistrationHash: string; drive_id: string; evaluation: EvaluationAIR1A; inventory: { cpu_model: string; logical_cores: number; node: string }; load: { accepted: boolean; records: number }; p3: { identicalLoads: boolean }; probes: { id: string; claim: string; pass: boolean }[]; startedAt: string; endedAt: string };
type P1 = { exploration: { steps: { step: number; cell: string; candidate: string; verified: boolean; cellAfter: string }[]; conditionalBefore: string[]; conditionalAfter: string[]; stopped: string }; freeze: { defaultStrategy: string; cells: number; retained: number; modelSha256: string; knowledgeSha256: string }; startedAt: string };
type Prereg = { name: string; question: string; rules: Record<string, string>; scope: readonly string[]; held_out: { specs: { id: string; regime: string }[] }; development: { specs: { id: string; regime: string }[] } };

export function viewAIR1A(p2Text: string, p1Text: string, preregText: string) {
  const p2 = JSON.parse(p2Text) as P2;
  const p1 = JSON.parse(p1Text) as P1;
  const pre = JSON.parse(preregText) as Prereg;
  const e = p2.evaluation;
  return {
    name: pre.name, question: pre.question, preregistrationHash: p2.preregistrationHash,
    commits: { seal: AIR1A_SEAL_COMMIT, p1: AIR1A_P1_COMMIT, p2: AIR1A_P2_COMMIT },
    verdict: e.verdict, reason: e.reason, baseline: e.baseline,
    j: { adaptive: r(e.jAdaptive, 6), baseline: r(e.jBaseline, 6), deltaJ: r(e.deltaJ, 6), relativePct: r(e.relative * 100, 2), ci: [r(e.ci[0], 6), r(e.ci[1], 6)], ciEntirelyPositive: e.ciEntirelyPositive, instances: e.instances.held },
    arms: Object.entries(e.arms).map(([arm, t]) => ({ arm, J: r(t.J, 6), execution: r(t.execution), planning: r(t.planning), learning: r(t.learning), exploration: r(t.exploration), verification: r(t.verification), memory: r(t.memory), total: r(t.total), nVerified: t.nVerified, nOutcomes: t.nOutcomes })),
    disclosure: { strongestHeldOut: e.disclosure.strongestHeldOut, deltaJ: r(e.disclosure.deltaJ, 6), relativePct: r(e.disclosure.relative * 100, 2), ci: [r(e.disclosure.ci[0], 6), r(e.disclosure.ci[1], 6)], fixedArmsBeatingAdaptive: e.disclosure.fixedArmsBeatingAdaptive },
    gates: e.gates,
    evidence: {
      correctness: e.correctness, reliability: e.restartOk, generalization: e.generalization.verdict, efficiency: e.deltaJ > 0, confidence: e.ciEntirelyPositive, practicalValue: e.relative >= 0.05,
    },
    generalization: { verdict: e.generalization.verdict, deltaJ: r(e.generalization.deltaJ, 6), ci: [r(e.generalization.ci[0], 6), r(e.generalization.ci[1], 6)], jAdaptive: r(e.generalization.jAdaptive, 6), jFallback: r(e.generalization.jFallback, 6), byKind: Object.fromEntries(Object.entries(e.generalizationByKind).map(([k, g]) => [k, { verdict: g.verdict, deltaJ: r(g.deltaJ, 6), ci: [r(g.ci[0], 6), r(g.ci[1], 6)] }])) },
    decisions: e.decisions,
    perJob: Object.entries(e.perJob).sort((a, b) => a[0].localeCompare(b[0])).map(([job, x]) => ({ job, kind: x.kind, action: x.action, chosen: Object.keys(x.allocations).join("/"), bestFixed: x.bestFixed, regime: pre.held_out.specs.find((s) => s.id === job)?.regime ?? "" })),
    conditional: { before: { cells: e.conditional.beforeExploration.cells, retained: e.conditional.beforeExploration.retained, conditional: e.conditional.beforeExploration.conditional, rejected: e.conditional.beforeExploration.rejected }, atFreeze: { cells: e.conditional.atFreeze.cells, retained: e.conditional.atFreeze.retained, conditional: e.conditional.atFreeze.conditional, rejected: e.conditional.atFreeze.rejected, resolvable: e.conditional.atFreeze.after.resolved } },
    exploration: { executions: e.exploration.executions, verified: e.exploration.verified, cost: r(e.exploration.total), conditionalBefore: p1.exploration.conditionalBefore.length, conditionalAfter: p1.exploration.conditionalAfter.length, stopped: p1.exploration.stopped },
    learning: r(e.development.learningOverhead), defaultStrategy: p1.freeze.defaultStrategy,
    restart: { loadAccepted: p2.load.accepted, modelOk: e.modelOk, reproduced: e.reproduced, identicalLoads: p2.p3.identicalLoads, journal: e.journal, replay: e.replay.equalsFrozen },
    noise: { meanForeign: r(e.noise.meanForeign, 3), maxForeign: r(e.noise.maxForeign, 3), pass: e.noise.pass },
    probes: p2.probes.map((p) => ({ id: p.id, pass: p.pass })),
    machine: { cpu: p2.inventory.cpu_model, cores: p2.inventory.logical_cores, node: p2.inventory.node },
    scope: pre.scope, notes: POST_RUN_NOTES_AIR1A,
  };
}

export function air1aViewFile(p2Text: string, p1Text: string, preregText: string): string {
  return `/**\n * Generated by npm run improvement-runtime:v1a:view from fixtures/capability/air-1a.json, air-1a-p1.json and air-1a-prereg.json.\n * Do not edit by hand; npm run check:improvement-runtime-v1a regenerates and compares it.\n * AIR-1A — AIR-1 Amendment A. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AIR1A_VIEW = ${JSON.stringify(viewAIR1A(p2Text, p1Text, preregText), null, 2)} as const;\n`;
}
