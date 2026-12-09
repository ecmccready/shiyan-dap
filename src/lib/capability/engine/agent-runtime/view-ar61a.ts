/**
 * AR-6.1 Amendment A page data: a compact view of fixtures/capability/ar-6.1a.json, the Addendum 1 redo artifacts
 * (ar-6.1a-r1-p1.json, ar-6.1a-r1-calibration.json, ar-6.1a-addendum-1.json) and the sealed ar-6.1a-prereg.json for /workbench/agent-runtime (shown inside the AR-6.1
 * section). Generated into src/components/capability/agent-runtime-ar61a-data.ts by npm run agent-runtime:ar6.1a:view;
 * npm run check:agent-runtime-ar6.1a regenerates and compares it. Every number is read from the fixtures (rounded for
 * display only); nothing is measured here.
 */
import { AR61A_ADDENDUM_COMMIT, AR61A_CALIBRATION_COMMIT, AR61A_P1_COMMIT, AR61A_R1_CALIBRATION_COMMIT, AR61A_R1_P1_COMMIT, AR61A_RUN_COMMIT, AR61A_SEAL_COMMIT, POST_RUN_NOTES_AR61A } from "./commits-ar61a";
import type { EvaluationAR61A } from "./demo-ar61a";

type Arm = "memory-only" | "current" | "adaptive";
const ARMS: readonly Arm[] = ["memory-only", "current", "adaptive"];
type Launch = { envKeys: string[]; exitCode: number | null; spawnedAt: string; exitedAt: string; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Probe = { refused: boolean; detail: string };
type Raw = {
  started_at: string; ended_at: string;
  inventory: { cpu_model: string; logical_cores: number; physical_cores: number; node: string; gpu: { usable: boolean } };
  load: Record<Arm, { fileAccepted: boolean; calibrationAccepted: boolean; bytes: number; ns: number; policySha256?: string | null }>;
  freeze: { policySha256: string; cost: number } | null;
  policy: { cells: Record<string, { pick: string; confidence: number; n: Record<string, number>; mean: Record<string, number | null>; failures: Record<string, number>; revisions: number }> } | null;
  probes: { durable: Record<string, Probe>; ar5a: Record<string, Probe>; routing: Record<string, Probe>; adaptive: Record<string, Probe> } | null;
};
export type AddendumAR61A = { addendumHash: string; reason: string; unchanged: string; retry_rule: string; pre_seal_smoke: string; superseded: { rule: string }; attempts: readonly { id: string; started: string; outcome: string; seen: string }[]; machine: { first_run_fingerprint: { sha256: string; fields: Record<string, unknown> }; current_fingerprint: { sha256: string; fields: Record<string, unknown> } }; seeds: { prefix: number; eval: number[]; dev: number[]; calibration: number[] } };
export type FixtureAR61A = { verdict: string; preregistrationHash: string; original_preregistration_hash: string; fixture_sha256: string; calibration_sha256: string; p1_fixture_sha256: string; durable_snapshot_sha256: Record<Arm, string>; launches: Record<"p0" | "p1" | "p2", Launch>; p2: Raw; evaluation: EvaluationAR61A };
export type P1FileAR61A = Raw & { fixture_sha256: string };
export type CalibrationFileAR61A = { calibration_sha256: string; started_at: string; ended_at: string; calibration: { learning_cost: number; all_verified: boolean } };
export type PreregAR61A = {
  name: string; question: string; investigation: { microBias: Record<string, unknown> & { finding: string }; predictionConfidence: Record<string, unknown>; deeperPaidOff: { ar61: { oracle: Record<string, number>; perJob: Record<string, { oracle: Record<string, number>; deeperGainVsInline: number }>; sumInline: number; sumOracle: number; sumBestFixedPerJob: number }; ar6: { oracle: Record<string, number>; deeperGainVsInlinePerJob: Record<string, number> }; ar5a: { oracle: Record<string, number>; deeperGainVsInlinePerJob: Record<string, number> } } };
  conditions: readonly { id: string; definition: string }[];
  adaptive_chooser: { cell_rule: string; chooser_rule: string; confidence_rule: string; constants: Record<string, number> };
  thresholds: Record<string, number>; dev_rounds: number; eval_rounds_per_segment: number;
  seeds: { eval: number[]; dev: number[]; calibration: number[]; smoke: number[] };
  frozen_evaluation_rule: string; oracle_rule: string; cost_rule: string; calibration_criterion: string; shallow_deep_rule: string; statistics_rule: string; success: string; verdict_rule: string; probes: string; divergence_rule: string; dont_engineer_a_win: string;
  pre_seal_smoke_tests: string; caveats: string[];
};

const r4 = (x: number) => Math.round(x * 10000) / 10000;
const ci = (x: readonly number[]) => [r4(x[0]!), r4(x[1]!)] as [number, number];
const pct = (x: number) => Math.round(x * 1000) / 10;

export function ar61aViewData(f: FixtureAR61A, p: PreregAR61A, c: CalibrationFileAR61A, p1: P1FileAR61A, a: AddendumAR61A) {
  const ev = f.evaluation;
  const p2 = f.p2;
  const probeRows = (g: Record<string, Probe> | undefined, prefix: string) => Object.entries(g ?? {}).map(([id, x]) => ({ id: `${prefix}${id}`, refused: x.refused, detail: x.detail }));
  const acc = (s: Arm) => ({ arm: s, E1: pct(ev.accuracy[s]!.E1.accuracy), E2: pct(ev.accuracy[s]!.E2.accuracy), all: pct(ev.accuracy[s]!.all.accuracy), stayShallow: pct(ev.accuracy[s]!.all.stayShallowRecall), goDeeper: pct(ev.accuracy[s]!.all.goDeeperRecall), n: ev.accuracy[s]!.all.n, picks: ev.accuracy[s]!.all.picks });
  return {
    verdict: f.verdict, reason: ev.reason, name: p.name, question: p.question,
    preregistrationHash: f.original_preregistration_hash, addendumHash: f.preregistrationHash, calibrationSha256: f.calibration_sha256, p1FixtureSha256: f.p1_fixture_sha256, fixtureSha256: f.fixture_sha256, durableSnapshotSha256: f.durable_snapshot_sha256,
    commits: { seal: AR61A_SEAL_COMMIT, supersededCalibration: AR61A_CALIBRATION_COMMIT, supersededP1: AR61A_P1_COMMIT, addendum: AR61A_ADDENDUM_COMMIT, calibration: AR61A_R1_CALIBRATION_COMMIT, p1: AR61A_R1_P1_COMMIT, run: AR61A_RUN_COMMIT },
    addendum: { reason: a.reason, unchanged: a.unchanged, retryRule: a.retry_rule, smoke: a.pre_seal_smoke, superseded: a.superseded.rule, attempts: a.attempts.map((x) => ({ id: x.id, started: x.started, outcome: x.outcome, seen: x.seen })), firstFingerprint: { sha256: a.machine.first_run_fingerprint.sha256, node: a.machine.first_run_fingerprint.fields.node, os: a.machine.first_run_fingerprint.fields.os }, redoFingerprint: { sha256: a.machine.current_fingerprint.sha256, node: a.machine.current_fingerprint.fields.node, os: a.machine.current_fingerprint.fields.os } },
    times: { p0: [c.started_at, c.ended_at], p1: [p1.started_at, p1.ended_at], p2: [p2.started_at, p2.ended_at] },
    investigation: {
      finding: p.investigation.microBias.finding, microBias: p.investigation.microBias, prediction: p.investigation.predictionConfidence,
      ar61Oracle: p.investigation.deeperPaidOff.ar61.oracle, ar61Gains: Object.fromEntries(Object.entries(p.investigation.deeperPaidOff.ar61.perJob).filter(([, x]) => x.deeperGainVsInline > 0).map(([j, x]) => [j, x.deeperGainVsInline])),
      ar61Sums: { inline: p.investigation.deeperPaidOff.ar61.sumInline, oracle: p.investigation.deeperPaidOff.ar61.sumOracle, bestFixedPerJob: p.investigation.deeperPaidOff.ar61.sumBestFixedPerJob },
      ar6Oracle: p.investigation.deeperPaidOff.ar6.oracle, ar5aOracle: p.investigation.deeperPaidOff.ar5a.oracle,
    },
    conditions: p.conditions.map((x) => ({ id: x.id, definition: x.definition })),
    adaptive: { cellRule: p.adaptive_chooser.cell_rule, chooserRule: p.adaptive_chooser.chooser_rule, confidenceRule: p.adaptive_chooser.confidence_rule, constants: p.adaptive_chooser.constants, policySha256: p1.freeze?.policySha256 ?? null, cells: Object.entries(p1.policy?.cells ?? {}).map(([cell, e]) => ({ cell, pick: e.pick, confidence: r4(e.confidence), n: e.n, mean: Object.fromEntries(Object.entries(e.mean).map(([d, m]) => [d, m === null ? null : r4(m)])), failures: e.failures, revisions: e.revisions })) },
    rounds: { dev: p.dev_rounds, eval: p.eval_rounds_per_segment }, seeds: { prefix: a.seeds.prefix, eval: a.seeds.eval.length, dev: a.seeds.dev.length, calibration: a.seeds.calibration.length, firstEval: a.seeds.eval[0]!, firstDev: a.seeds.dev[0]! },
    arms: ARMS.map((a) => ({ arm: a, fixedP1: r4(ev.fixed.p1[a]), dev: r4(ev.segments[a].dev), E1: r4(ev.segments[a].E1), fixedP2: r4(ev.fixed.p2[a]), E2: r4(ev.segments[a].E2), overall: r4(ev.overall[a]), e2Window: r4(ev.e2Window[a]) })),
    forced: (["inline", "w4", "w8"] as const).map((d) => ({ depth: d, E1: r4(ev.forcedTotals[d]!.E1), E2: r4(ev.forcedTotals[d]!.E2) })), oracleTotal: { E1: r4(ev.oracleTotal.E1), E2: r4(ev.oracleTotal.E2) },
    gaps: (["memory-only", "current"] as const).map((x) => ({ rival: x, overall: r4(ev.against[x].overall.gap), overallCi: ci(ev.against[x].overall.ci), e2: r4(ev.against[x].e2.gap), e2Ci: ci(ev.against[x].e2.ci), bySegment: Object.fromEntries(Object.entries(ev.against[x].bySegment).map(([k, v]) => [k, r4(v)])) })),
    accuracy: ARMS.map(acc),
    shallowDeep: { stayShallow: pct(ev.shallowDeep.stayShallowRecall), goDeeper: pct(ev.shallowDeep.goDeeperRecall), balance: pct(ev.shallowDeep.balance), deeperBias: pct(ev.shallowDeep.deeperBias), met: ev.shallowDeep.met },
    calibration: { n: ev.calibration.n, brier: r4(ev.calibration.brier), ece: r4(ev.calibration.ece), highConfidenceWrong: ev.calibration.highConfidenceWrong, highConfidenceWrongRate: pct(ev.calibration.highConfidenceWrongRate), meanConfidence: pct(ev.calibration.meanConfidence), accuracy: pct(ev.calibration.accuracy), met: ev.calibration.met, bins: ev.calibration.reliability.filter((b) => b.n > 0).map((b) => ({ bin: `${b.lo.toFixed(1)}–${b.hi.toFixed(1)}`, n: b.n, conf: b.meanConfidence === null ? null : pct(b.meanConfidence), acc: b.accuracy === null ? null : pct(b.accuracy) })) },
    thresholds: p.thresholds,
    routing: ev.routing, modes: ev.adaptiveModes, devLearning: ev.devLearning,
    forcedPerJob: ev.forcedPerJob.map((r) => ({ job: r.job, subset: r.diagnosticSubset, inline: r4(r.forcedTotals.inline), w4: r4(r.forcedTotals.w4), w8: r4(r.forcedTotals.w8), meso: r4(r.mesoGainVsMicro), macro: r4(r.macroGainVsMicro), oracle: r.oracle, adaptive: r4(r.armTotals.adaptive), current: r4(r.armTotals.current), memoryOnly: r4(r.armTotals["memory-only"]), adaptivePicks: r.adaptivePicks })),
    frozen: ev.frozen,
    restart: { survival: ev.restart.restartSurvival, derived: ev.restart.restartDerived, e2FromLoaded: ev.restart.e2FromLoaded, policy: ev.restart.adaptivePolicy, arms: ARMS.map((a) => ({ arm: a, fileAccepted: ev.restart[a].fileAccepted, calibrationAccepted: ev.restart[a].calibrationAccepted, sameAsP1: ev.restart[a].loadedSha256 !== null && ev.restart[a].loadedSha256 === ev.restart[a].p1LastPersistSha256, bytes: p2.load[a].bytes, loadMs: r4(p2.load[a].ns / 1e6) })) },
    launches: (["p0", "p1", "p2"] as const).map((k) => ({ phase: k, pid: f.launches[k].childPid, exit: f.launches[k].exitCode, alive: f.launches[k].childAliveAfterExit, tmpRemoved: f.launches[k].tmpRemoved, env: f.launches[k].envKeys.join(", "), spawnedAt: f.launches[k].spawnedAt, exitedAt: f.launches[k].exitedAt })),
    divergence: ev.divergence, complete: ev.complete, allVerified: ev.allVerified, probesRefused: ev.probesRefused, noise: { mean: Math.round(ev.noise.meanForeign * 1000) / 1000, max: Math.round(ev.noise.maxForeign * 1000) / 1000, pass: ev.noise.pass },
    p0: { cost: r4(c.calibration.learning_cost), verified: c.calibration.all_verified },
    inventory: { cpu: p2.inventory.cpu_model, logical: p2.inventory.logical_cores, physical: p2.inventory.physical_cores, node: p2.inventory.node, gpuUsable: p2.inventory.gpu.usable },
    probes: [...probeRows(p2.probes?.durable, ""), ...probeRows(p2.probes?.ar5a, "AR-5a "), ...probeRows(p2.probes?.routing, ""), ...probeRows(p2.probes?.adaptive, "adaptive ")],
    rules: { frozenEvaluation: p.frozen_evaluation_rule, oracle: p.oracle_rule, cost: p.cost_rule, calibration: p.calibration_criterion, shallowDeep: p.shallow_deep_rule, statistics: p.statistics_rule, success: p.success, verdict: p.verdict_rule, probes: p.probes, divergence: p.divergence_rule, dontEngineerAWin: p.dont_engineer_a_win, smoke: p.pre_seal_smoke_tests },
    caveats: p.caveats, postRunNotes: POST_RUN_NOTES_AR61A,
  };
}

export const AR61A_VIEW_PATH = "src/components/capability/agent-runtime-ar61a-data.ts";

export function ar61aViewFile(fixtureText: string, preregText: string, calibrationText: string, p1Text: string, addendumText: string): string {
  const data = ar61aViewData(JSON.parse(fixtureText) as FixtureAR61A, JSON.parse(preregText) as PreregAR61A, JSON.parse(calibrationText) as CalibrationFileAR61A, JSON.parse(p1Text) as P1FileAR61A, JSON.parse(addendumText) as AddendumAR61A);
  return `/**\n * Generated by npm run agent-runtime:ar6.1a:view from fixtures/capability/ar-6.1a.json, ar-6.1a-r1-p1.json, ar-6.1a-r1-calibration.json, ar-6.1a-addendum-1.json and ar-6.1a-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar6.1a regenerates and compares it.\n * AR-6.1 Amendment A (controlled depth-selection experiment). Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AR61A_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
