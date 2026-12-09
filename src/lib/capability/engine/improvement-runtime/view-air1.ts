/**
 * AIR-1 page data: a compact view of fixtures/capability/air-1.json, air-1-p1.json and air-1-prereg.json for the
 * Workspace control plane (/workbench/workspace). Generated into src/components/capability/improvement-runtime-v1-data.ts
 * by npm run improvement-runtime:v1:view; npm run check:improvement-runtime-v1 regenerates and compares it. Every number
 * is read from the committed fixtures (rounded for display only); nothing is measured here. Not part of the sealed code.
 */
import { sha256Text } from "../hash";
import type { EvaluationAIR1 } from "./evaluate-air1";
import type { ProbeAIR1 } from "./probes-air1";
import type { RoundAIR1, TrialAIR1 } from "./runtime-air1";
import { AIR1_P1_COMMIT, AIR1_P2_COMMIT, AIR1_SEAL_COMMIT, POST_RUN_NOTES_AIR1 } from "./commits-air1";

export const AIR1_VIEW_PATH = "src/components/capability/improvement-runtime-v1-data.ts";

type Raw = { preregistrationHash: string; drive_id: string; startedAt: string; endedAt: string; trials: TrialAIR1[]; rounds: RoundAIR1[]; inventory: { cpu_model: string; logical_cores: number; node: string; gpu: { usable: boolean } }; fingerprint: { sha256: string } };
type P1 = Raw & { freeze: { knowledgeSha256: string; fileSha256: string; defaultStrategy: string; cells: number; retained: number; cost: number }; durable_snapshot: { sha256: string } };
type P2 = Raw & { load: { accepted: boolean; rejections: { reason: string }[]; knowledgeSha256: string | null; records: number; cost: number; ns: number }; probes: ProbeAIR1[]; probeTrial: TrialAIR1 | null; decisionMismatches: string[]; evaluation: EvaluationAIR1; durable_final: { sha256: string }; launch: { childPid: number; envKeys: string[] } };
type Prereg = { name: string; question: string; rules: Record<string, string>; scope: readonly string[]; development: { specs: { id: string; regime: string }[]; rounds: number }; held_out: { specs: { id: string; regime: string }[]; rounds: number } };

const r = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
const short = (s: string | null) => (s ? s.slice(0, 16) : null);

function instanceView(t: TrialAIR1, fixed: readonly TrialAIR1[]) {
  const tr = t.trace!;
  return {
    instance: t.instance, job: t.job, segment: t.segment, round: t.round,
    contract: { sha256: tr.profiler.contractSha256, conditionKey: tr.profiler.conditionKey, features: Object.fromEntries(Object.entries(tr.profiler.features).map(([k, v]) => [k, r(v, 2)])), baseline: { strategy: tr.profiler.baseline.strategy, cost: tr.profiler.baseline.cost === null ? null : r(tr.profiler.baseline.cost, 5), source: tr.profiler.baseline.source }, oracle: short(tr.verifier.reference) },
    strategist: { action: tr.strategist.transfer.action, verdict: tr.strategist.transfer.verdict, reason: tr.strategist.transfer.reason, mode: tr.strategist.mode, choice: tr.strategist.choice, why: tr.strategist.why, estimates: tr.strategist.estimates.map((e) => ({ id: e.id, predictedCost: e.predictedCost === null ? null : r(e.predictedCost, 5), n: e.n, state: e.state })) },
    executor: { allocation: t.allocation, attempts: tr.executor.attempts, ok: tr.executor.ok },
    verifier: { verified: tr.verifier.verified, output: short(tr.verifier.outputSha256) },
    memory: { status: tr.memory.status, reason: tr.memory.reason, recordId: tr.memory.recordId },
    costs: { execution: r(t.costs.execution, 5), planning: r(t.costs.planning, 6), verification: r(t.costs.verification, 6), memory: r(t.costs.memory, 6), total: r(t.cost, 5) },
    fixed: fixed.filter((f) => f.instance === t.instance && f.arm !== "adaptive").map((f) => ({ arm: f.arm, cost: r(f.cost, 5), verified: f.verified })),
  };
}

export function viewAIR1(p2Text: string, p1Text: string, preregText: string) {
  const p2 = JSON.parse(p2Text) as P2;
  const p1 = JSON.parse(p1Text) as P1;
  const pre = JSON.parse(preregText) as Prereg;
  const e = p2.evaluation;
  const held = p2.trials.filter((t) => t.segment === "held-out" && t.stage === "measured");
  const dev = p1.trials.filter((t) => t.segment === "development" && t.stage === "measured");
  // Replay set: every held-out workload at measured round 1, and every development workload at its first and last measured round.
  const pick = (ts: readonly TrialAIR1[], round: number) => ts.filter((t) => t.arm === "adaptive" && t.round === round);
  const replay = [...pick(held, 1).map((t) => instanceView(t, held)), ...pick(dev, 1).map((t) => instanceView(t, dev)), ...pick(dev, p1.trials.reduce((m, t) => Math.max(m, t.round), 0)).map((t) => instanceView(t, dev))];
  const strongest = e.heldOut.strongest;
  const report = Object.entries(e.heldOut.perJob).map(([job, j]) => {
    const n = held.filter((t) => t.job === job && t.arm === "adaptive").length;
    const adaptiveMean = j.adaptiveCost / n;
    const strongestMean = (j.costs[strongest] ?? 0) / n;
    const spec = pre.held_out.specs.find((s) => s.id === job)!;
    const dominant = Object.entries(j.allocations).sort((a, b) => b[1] - a[1])[0]![0];
    const improved = adaptiveMean < strongestMean;
    const why = j.reuse > 0
      ? `reused promoted knowledge (${dominant}) from its development cell in ${j.reuse} of ${n} instances`
      : j.recompute > 0 ? `conditions matched no development cell, so the runtime recomputed with the default strategy (${dominant}) in ${j.recompute} of ${n}`
      : `the matching cell was not promoted (evidence insufficient), so the runtime abstained and ran the default (${dominant}) in ${j.abstain} of ${n}`;
    return { job, regime: spec.regime, n, adaptiveMean: r(adaptiveMean, 5), strongestMean: r(strongestMean, 5), improved, gap: r(strongestMean - adaptiveMean, 5), decisions: { reuse: j.reuse, recompute: j.recompute, abstain: j.abstain }, allocations: j.allocations, why };
  });
  const view = {
    name: pre.name, question: pre.question, preregistrationHash: p2.preregistrationHash,
    gates: e.gates, g5Reason: e.g5Reason,
    commits: { seal: AIR1_SEAL_COMMIT, p1: AIR1_P1_COMMIT, p2: AIR1_P2_COMMIT },
    fixtures: { prereg: sha256Text(preregText), p1: sha256Text(p1Text), p2: sha256Text(p2Text), durableP1: p1.durable_snapshot.sha256, durableFinal: p2.durable_final.sha256 },
    run: { p1: { startedAt: p1.startedAt, endedAt: p1.endedAt }, p2: { startedAt: p2.startedAt, endedAt: p2.endedAt, pid: p2.launch.childPid, envKeys: p2.launch.envKeys }, driveId: p2.drive_id, machine: { cpu: p2.inventory.cpu_model, cores: p2.inventory.logical_cores, node: p2.inventory.node, gpu: p2.inventory.gpu.usable } },
    j: {
      strongest, deltaJ: r(e.heldOut.deltaJ, 6), ci: [r(e.heldOut.ci[0], 6), r(e.heldOut.ci[1], 6)] as [number, number], instances: e.heldOut.instances, strongestCounts: e.heldOut.strongestCounts,
      arms: Object.values(e.heldOut.arms).map((a) => ({ arm: a.arm, J: a.J === null ? null : r(a.J, 6), total: r(a.total), execution: r(a.execution), planning: r(a.planning, 5), learning: r(a.learning), verification: r(a.verification, 5), memory: r(a.memory, 5), nVerified: a.nVerified, nOutcomes: a.nOutcomes })),
    },
    development: { defaultStrategy: e.development.defaultStrategy, learningOverhead: r(e.development.learningOverhead), arms: Object.values(e.development.arms).map((a) => ({ arm: a.arm, J: a.J === null ? null : r(a.J, 6), total: r(a.total), nVerified: a.nVerified })) },
    knowledge: { sha256: p1.freeze.knowledgeSha256, cells: e.replay.cells, defaultStrategy: p1.freeze.defaultStrategy, retained: p1.freeze.retained, total: p1.freeze.cells, replayEqualsFrozen: e.replay.equalsFrozen },
    restart: { accepted: p2.load.accepted, rejections: p2.load.rejections.map((x) => x.reason), knowledgeSha256: p2.load.knowledgeSha256, records: p2.load.records, loadMs: r(p2.load.ns / 1e6, 2), mismatches: p2.decisionMismatches.length },
    decisions: e.decisions, reuseInBoundary: e.reuseInBoundary,
    probes: p2.probes, noise: { meanForeign: r(e.noise.meanForeign, 3), maxForeign: r(e.noise.maxForeign, 3), rounds: e.noise.rounds, pass: e.noise.pass },
    verified: e.verifiedCounts,
    report, replay,
    notes: POST_RUN_NOTES_AIR1, scope: pre.scope,
    rules: { j: pre.rules.j, baseline: pre.rules.baseline, reuse: pre.rules.reuse, success: pre.rules.success },
  };
  return view;
}

export function air1ViewFile(p2Text: string, p1Text: string, preregText: string): string {
  const view = viewAIR1(p2Text, p1Text, preregText);
  return `/**
 * Generated by npm run improvement-runtime:v1:view from fixtures/capability/air-1.json, air-1-p1.json and air-1-prereg.json.
 * Do not edit by hand; npm run check:improvement-runtime-v1 regenerates and compares it.
 * AIR-1 — Aethel Node Autonomous Improvement Runtime v1. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.
 */
export const AIR1_VIEW = ${JSON.stringify(view, null, 2)} as const;
`;
}
