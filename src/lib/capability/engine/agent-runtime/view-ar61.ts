/**
 * AR-6.1 page data: a compact view of fixtures/capability/ar-6.1.json, ar-6.1-p1.json, ar-6.1-calibration.json and the
 * sealed ar-6.1-prereg.json for /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar61-data.ts
 * by npm run agent-runtime:ar6.1:view; npm run check:agent-runtime-ar6.1 regenerates and compares it. Every number is read
 * from the fixtures (rounded for display only); nothing is measured here.
 */
import { AR61_CALIBRATION_COMMIT, AR61_P1_COMMIT, AR61_RUN_COMMIT, AR61_SEAL_COMMIT, POST_RUN_NOTES_AR61 } from "./commits-ar61";
import type { EvaluationAR61 } from "./demo-ar61";

const SYSTEMS = ["complete", "memory-only", "adaptation-only", "inline", "w1", "w4", "w8"] as const;
const RIVALS = ["memory-only", "adaptation-only"] as const;
type Arm = "complete" | "memory-only";
type Launch = { phase: string; envKeys: string[]; exitCode: number | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Probe = { refused: boolean; detail: string };
type Load = { fileAccepted: boolean; calibrationAccepted: boolean; admittedIds: string[]; rejected: unknown[]; bytes: number; generation: number | null; ns: number; cost: number; fileSha256: string | null };
type Raw = {
  started_at: string; ended_at: string; timer_cost_ns: number; memory_budget_bytes: number;
  inventory: { cpu_model: string; logical_cores: number; physical_cores: number; hypervisor: string; ram_total_bytes: number; node: string; gpu: { usable: boolean; statement: string } };
  load: Record<Arm, Load>;
  adaptive_calibration: { learningCost: number; learningWall: number };
  trials: { stage: string; system: string; attempts: unknown[] }[];
  last_persist: Record<Arm, { fileSha256: string; bytes: number; records: number } | null>;
  probes: { durable: Record<string, Probe>; ar5a: Record<string, Probe>; routing: Record<string, Probe> } | null;
};
export type FixtureAR61 = { verdict: string; preregistrationHash: string; fixture_sha256: string; calibration_sha256: string; p1_fixture_sha256: string; durable_snapshot_sha256: Record<Arm, string>; launches: Record<"p0" | "p1" | "p2", Launch>; p2: Raw; evaluation: EvaluationAR61 };
export type P1FileAR61 = Raw & { fixture_sha256: string; durable_after_p1: Record<Arm, { sha256: string; bytes: number; snapshot: string }> };
export type CalibrationFileAR61 = { calibration_sha256: string; started_at: string; ended_at: string; calibration: { trials: unknown[]; learning_cost: number; learning_wall_seconds: number; all_verified: boolean } };
export type PreregAR61 = {
  name: string; question: string; hypothesis: string; conditions: unknown; main_risk: string; likely_outcome: string;
  routing_option: { mapping: string; adapter: string; combine: string; chooser_source: string };
  unseen: { rule: string; verification_at_seal: { allUnseen: boolean; distinct: boolean } & Record<string, unknown> };
  derivation: { roundsPerProcess: number } & Record<string, unknown>; rounds_per_process: number; warmup_rounds_per_process: number; bootstrap_resamples: number;
  seeds: { test: number[]; calibration: number[]; smoke: number[] } & Record<string, unknown>;
  level4_guard: { rule: string; tree_at_seal: { files: number; sha256: string } };
  cost_rule: string; measurement_rule: string; noise_rule: string; restart_rule: string; statistics_rule: string; success: string; verdict_rule: string; probes: string;
  pre_seal_smoke_tests: string; caveats: string[]; strategic_constraints: string;
};

const r4 = (value: number) => Math.round(value * 10000) / 10000;
const ci = (x: readonly number[]) => [r4(x[0]!), r4(x[1]!)] as [number, number];
const roundAll = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r4(v)]));

export function ar61ViewData(f: FixtureAR61, p: PreregAR61, c: CalibrationFileAR61, p1: P1FileAR61) {
  const ev = f.evaluation;
  const p2 = f.p2;
  const inv = p2.inventory;
  const killed = (raw: Raw) => raw.trials.filter((t) => t.stage === "measured" && t.attempts.length > 1).length;
  const probeRows = (g: Record<string, Probe> | undefined, prefix: string) => Object.entries(g ?? {}).map(([id, x]) => ({ id: `${prefix}${id}`, refused: x.refused, detail: x.detail }));
  return {
    verdict: f.verdict, reason: ev.reason, name: p.name, question: p.question, hypothesis: p.hypothesis, likely: p.likely_outcome, mainRisk: p.main_risk,
    preregistrationHash: f.preregistrationHash, calibrationSha256: f.calibration_sha256, p1FixtureSha256: f.p1_fixture_sha256, fixtureSha256: f.fixture_sha256, durableSnapshotSha256: f.durable_snapshot_sha256,
    commits: { seal: AR61_SEAL_COMMIT, calibration: AR61_CALIBRATION_COMMIT, p1: AR61_P1_COMMIT, run: AR61_RUN_COMMIT },
    times: { p0: [c.started_at, c.ended_at], p1: [p1.started_at, p1.ended_at], p2: [p2.started_at, p2.ended_at] },
    inventory: { cpu: inv.cpu_model, logical: inv.logical_cores, physical: inv.physical_cores, hypervisor: inv.hypervisor, ramGiB: Math.round((inv.ram_total_bytes / 2 ** 30) * 10) / 10, node: inv.node, gpuUsable: inv.gpu.usable, gpuStatement: inv.gpu.statement },
    routing: { mapping: p.routing_option.mapping, adapter: p.routing_option.adapter, combine: p.routing_option.combine, chooser: p.routing_option.chooser_source, scales: ev.routing.scales, actions: ev.routing.actions, memoryFallbacks: ev.routing.memoryFallbacks },
    conditions: p.conditions,
    unseen: { rule: p.unseen.rule, allUnseen: p.unseen.verification_at_seal.allUnseen, distinct: p.unseen.verification_at_seal.distinct },
    rounds: { perProcess: p.rounds_per_process, warmups: p.warmup_rounds_per_process, resamples: p.bootstrap_resamples },
    seeds: { test: p.seeds.test.length, calibration: p.seeds.calibration.length, smoke: p.seeds.smoke.length, firstTest: p.seeds.test[0]! },
    systems: SYSTEMS.map((s) => ({ system: s, p1: r4(ev.processTotals[s][0]!), p2: r4(ev.processTotals[s][1]!), total: r4(ev.totals[s]), roundsP1: r4(ev.roundsOnly[s][0]!), roundsP2: r4(ev.roundsOnly[s][1]!) })),
    fixed: { p1: roundAll(ev.fixed.p1 as unknown as Record<string, number>), p2: roundAll(ev.fixed.p2 as unknown as Record<string, number>) },
    against: RIVALS.map((s) => { const a = ev.against[s]; return { system: s, gapP1: r4(a.gapP1), gapP2: r4(a.gapP2), ciP2: ci(a.ciP2), gapTotal: r4(a.gapTotal), ciTotal: ci(a.ciTotal), inRoundP1: r4(a.inRound.p1), inRoundP2: r4(a.inRound.p2), fixedP1: r4(a.fixed.p1), fixedP2: r4(a.fixed.p2) }; }),
    baseline: { best: ev.baseline.best, bestP2: ev.baseline.bestP2, gapTotal: r4(ev.baseline.gapTotal), ciTotal: ci(ev.baseline.ciTotal), gapP2: r4(ev.baseline.gapP2Best) },
    restart: {
      survival: ev.restart.restartSurvival, derivedFromLoaded: ev.restart.derivedFromLoaded, memoryOnlyLoaded: ev.restart.memoryOnlyLoaded, jobsUsingLoaded: ev.restart.jobsUsingLoadedInFirstP2Round, mirrorAll: ev.restart.mirrorAll,
      arms: (["complete", "memory-only"] as const).map((a) => ({ arm: a, fileAccepted: ev.restart[a].fileAccepted, calibrationAccepted: ev.restart[a].calibrationAccepted, loadedSha256: ev.restart[a].loadedSha256, p1LastPersistSha256: ev.restart[a].p1LastPersistSha256, admitted: p2.load[a].admittedIds.length, rejected: p2.load[a].rejected.length, loadMs: r4(p2.load[a].ns / 1e6), bytes: p2.load[a].bytes, recordsAfterP1: p1.last_persist[a]?.records ?? 0, recordsAfterP2: p2.last_persist[a]?.records ?? 0 })),
    },
    launches: (["p0", "p1", "p2"] as const).map((k) => ({ phase: k, pid: f.launches[k].childPid, exit: f.launches[k].exitCode, alive: f.launches[k].childAliveAfterExit, tmpRemoved: f.launches[k].tmpRemoved, env: f.launches[k].envKeys.join(", "), spawnedAt: f.launches[k].spawnedAt, exitedAt: f.launches[k].exitedAt })),
    divergence: { cells: ev.divergence.cells, maxAbs: ev.divergence.maxAbs, nonZero: ev.divergence.nonZero, inflowTotal: ev.divergence.inflowTotal, byScale: ev.divergence.completeByScale },
    roe: ev.roe, subSeconds: { complete: roundAll(ev.subSeconds.complete), "memory-only": roundAll(ev.subSeconds["memory-only"]) }, choices: ev.choices,
    calibration: { p0Cost: r4(c.calibration.learning_cost), p0Wall: r4(c.calibration.learning_wall_seconds), p0Trials: c.calibration.trials.length, p0Verified: c.calibration.all_verified, p1AdaptiveCost: r4(p1.adaptive_calibration.learningCost), p2AdaptiveCost: r4(p2.adaptive_calibration.learningCost) },
    complete: ev.complete, allVerified: ev.allVerified, probesRefused: ev.probesRefused, noise: { mean: Math.round(ev.noise.meanForeign * 1000) / 1000, max: Math.round(ev.noise.maxForeign * 1000) / 1000, pass: ev.noise.pass },
    killedAttempts: { p1: killed(p1), p2: killed(p2) },
    perJob: ev.perJob.map((row) => ({ job: row.job, p1: roundAll(row.p1), p2: roundAll(row.p2), scales: row.completeScales })),
    probes: [...probeRows(p2.probes?.durable, ""), ...probeRows(p2.probes?.ar5a, "AR-5a "), ...probeRows(p2.probes?.routing, "")],
    level4: { files: p.level4_guard.tree_at_seal.files, sha256: p.level4_guard.tree_at_seal.sha256, rule: p.level4_guard.rule },
    rules: { cost: p.cost_rule, measurement: p.measurement_rule, noise: p.noise_rule, restart: p.restart_rule, statistics: p.statistics_rule, success: p.success, verdict: p.verdict_rule, probes: p.probes, smoke: p.pre_seal_smoke_tests },
    caveats: p.caveats, strategic: p.strategic_constraints,
    postRunNotes: POST_RUN_NOTES_AR61,
  };
}

export const AR61_VIEW_PATH = "src/components/capability/agent-runtime-ar61-data.ts";

export function ar61ViewFile(fixtureText: string, preregText: string, calibrationText: string, p1Text: string): string {
  const data = ar61ViewData(JSON.parse(fixtureText) as FixtureAR61, JSON.parse(preregText) as PreregAR61, JSON.parse(calibrationText) as CalibrationFileAR61, JSON.parse(p1Text) as P1FileAR61);
  return `/**\n * Generated by npm run agent-runtime:ar6.1:view from fixtures/capability/ar-6.1.json, ar-6.1-p1.json, ar-6.1-calibration.json and ar-6.1-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar6.1 regenerates and compares it.\n * AR-6.1 Autonomous Reasoning and Decision Evaluation. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AR61_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
