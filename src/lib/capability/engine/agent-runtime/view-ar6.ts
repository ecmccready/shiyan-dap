/**
 * AR-6 page data: a compact view of fixtures/capability/ar-6.json, ar-6-p1.json, ar-6-calibration.json and the sealed
 * ar-6-prereg.json for /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar6-data.ts by
 * npm run agent-runtime:ar6:view; npm run check:agent-runtime-ar6 regenerates and compares it. Every number is read from the
 * fixtures (rounded for display only); nothing is measured here.
 */
import { AR6_CALIBRATION_COMMIT, AR6_P1_COMMIT, AR6_RUN_COMMIT, AR6_SEAL_COMMIT, POST_RUN_NOTES_AR6 } from "./commits-ar6";
import type { EvaluationAR6 } from "./demo-ar6";

type System = "integrated" | "adaptive-nm" | "inline" | "w1" | "w4" | "w8";
const SYSTEMS: System[] = ["integrated", "adaptive-nm", "inline", "w1", "w4", "w8"];
const NON_RECURSIVE = ["inline", "w1", "w4", "w8", "adaptive-nm"] as const;
type Launch = { phase: string; envKeys: string[]; exitCode: number | null; spawnedAt: string; exitedAt: string; launcherPid: number; childPid: number; childAliveAfterExit: boolean; tmpRemoved: boolean };
type Probe = { refused: boolean; detail: string };
type Raw = {
  started_at: string; ended_at: string; timer_cost_ns: number; memory_budget_bytes: number;
  inventory: { cpu_model: string; logical_cores: number; physical_cores: number; hypervisor: string; ram_total_bytes: number; node: string; gpu: { usable: boolean; statement: string } };
  load: { fileAccepted: boolean; calibrationAccepted: boolean; admittedIds: string[]; rejected: { reason: string }[]; bytes: number; generation: number | null; ns: number; cost: number; fileSha256: string | null };
  adaptive_calibration: { learningCost: number; learningWall: number; trials: unknown[] };
  rounds: { stage: string; preparationSeconds: number; persist: { bytes: number; records: number; ns: number; cost: number } | null }[];
  trials: { stage: string; system: string; attempts: unknown[] }[];
  last_persist: { fileSha256: string; bytes: number; records: number; generation: number } | null;
  probes: { durable: Record<string, Probe>; ar5a: Record<string, Probe> } | null;
  namespace_gate_charges: number;
};
export type FixtureAR6 = { verdict: string; preregistrationHash: string; fixture_sha256: string; calibration_sha256: string; p1_fixture_sha256: string; durable_snapshot_sha256: string; launches: Record<"p0" | "p1" | "p2", Launch>; p2: Raw; evaluation: EvaluationAR6; gpu: string };
export type P1FileAR6 = Raw & { fixture_sha256: string; durable_after_p1: { path: string; sha256: string; bytes: number; snapshot: string } };
export type CalibrationFileAR6 = { calibration_sha256: string; started_at: string; ended_at: string; calibration: { trials: unknown[]; learning_cost: number; learning_wall_seconds: number; all_verified: boolean }; durable_initial: { bytes: number; cost: number } };
type MappingRow = { agent: string; role: string; roleText: string; step: string; fn: string; path: string; origin: string };
export type PreregAR6 = {
  name: string; question: string; honest_statement: string; structural_advantage_disclosure: string; gpu_declaration: string; integration_protocol: string; baselines: string; restart_procedure: string;
  durable_memory: { directory: string; location: string; rule: string; schema: string; schema_version: number; snapshot_committed_as: string };
  roe: { adapter: string; disclosure: string; imported_read_only: string[]; retain_rule: string; source: string };
  a1_a2_a3: { disclosure: string; executor_agent: string; experience_namespace: string; mapping: MappingRow[]; plan_namespace: string; role_source: string };
  level4_guard: { rule: string; tree_at_seal: { files: number; sha256: string } };
  derivation: { C: number; R_total: number; R_total_uncapped: number; cap_total: number; cap_binds: boolean; f: number; s?: number; s_lo?: number; predicted: { gap_vs_best_fixed_total_at_s: number; gap_vs_best_fixed_total_at_s_lo: number; gap_vs_best_fixed_p2_at_s: number; statement: string } } & Record<string, unknown>;
  derivation_rule: string; rounds_per_process: number; warmup_rounds_per_process: number; processes: number; bootstrap_resamples: number;
  seeds: { test: number[]; calibration: number[]; smoke: number[]; order_seed: number; bootstrap_seed_total: number; bootstrap_seed_p2: number; derivation_seed: number; rule: string; taken_numbers_avoided: number[] };
  price_rule: string; measurement_rule: string; noise_rule: string; statistics_rule: string; success: string; verdict_rule: string; probes: string; policy_rule: string; calibration_rule: string; suite_rule: string;
  pre_seal_smoke_tests: string; caveats: string[]; hardware_note: string; strategic_constraints: string;
};

const r4 = (value: number) => Math.round(value * 10000) / 10000;
const ci = (x: [number, number]) => [r4(x[0]), r4(x[1])] as [number, number];

export function ar6ViewData(f: FixtureAR6, p: PreregAR6, c: CalibrationFileAR6, p1: P1FileAR6) {
  const ev = f.evaluation;
  const p2 = f.p2;
  const inv = p2.inventory;
  const d = p.derivation;
  const killed = (raw: Raw) => raw.trials.filter((t) => t.stage === "measured" && t.attempts.length > 1).length;
  return {
    verdict: f.verdict, reason: ev.reason, name: p.name, question: p.question,
    preregistrationHash: f.preregistrationHash, calibrationSha256: f.calibration_sha256, p1FixtureSha256: f.p1_fixture_sha256, fixtureSha256: f.fixture_sha256, durableSnapshotSha256: f.durable_snapshot_sha256,
    commits: { seal: AR6_SEAL_COMMIT, calibration: AR6_CALIBRATION_COMMIT, p1: AR6_P1_COMMIT, run: AR6_RUN_COMMIT },
    times: { p0: [c.started_at, c.ended_at], p1: [p1.started_at, p1.ended_at], p2: [p2.started_at, p2.ended_at] },
    inventory: { cpu: inv.cpu_model, logical: inv.logical_cores, physical: inv.physical_cores, hypervisor: inv.hypervisor, ramGiB: Math.round((inv.ram_total_bytes / 2 ** 30) * 10) / 10, node: inv.node, gpuUsable: inv.gpu.usable, gpuStatement: inv.gpu.statement },
    gpuDeclaration: p.gpu_declaration,
    derivation: { C: r4(d.C), uncapped: d.R_total_uncapped, cap: d.cap_total, capBinds: d.cap_binds, R: d.R_total, perProcess: p.rounds_per_process, warmups: p.warmup_rounds_per_process, predictedGapTotal: r4(d.predicted.gap_vs_best_fixed_total_at_s), predictedGapTotalLo: r4(d.predicted.gap_vs_best_fixed_total_at_s_lo), predictedGapP2: r4(d.predicted.gap_vs_best_fixed_p2_at_s), statement: d.predicted.statement, rule: p.derivation_rule },
    seeds: { test: p.seeds.test.length, calibration: p.seeds.calibration.length, smoke: p.seeds.smoke.length, firstTest: p.seeds.test[0]!, order: p.seeds.order_seed, bootstrapTotal: p.seeds.bootstrap_seed_total, bootstrapP2: p.seeds.bootstrap_seed_p2, derivation: p.seeds.derivation_seed, taken: p.seeds.taken_numbers_avoided.length, rule: p.seeds.rule },
    resamples: p.bootstrap_resamples,
    systems: SYSTEMS.map((s) => ({ system: s, p1: r4(ev.processTotals[s][0]!), p2: r4(ev.processTotals[s][1]!), total: r4(ev.totals[s]), wall: r4(ev.wallTotals[s]), coreSeconds: r4(ev.coreSecondTotals[s]) })),
    fixed: { p1: { integrated: r4(ev.fixed.p1.integrated), adaptiveNm: r4(ev.fixed.p1.adaptiveNm) }, p2: { integrated: r4(ev.fixed.p2.integrated), adaptiveNm: r4(ev.fixed.p2.adaptiveNm) } },
    against: NON_RECURSIVE.map((s) => ({ system: s, gapP1: r4(ev.against[s].gapP1), gapP2: r4(ev.against[s].gapP2), ciP2: ci(ev.against[s].ciP2), gapTotal: r4(ev.against[s].gapTotal), ciTotal: ci(ev.against[s].ciTotal) })),
    best: ev.best, bestTotal: r4(ev.bestTotal), gapTotal: r4(ev.gapTotal), ciTotal: ci(ev.ciTotal), best2: ev.best2, bestP2Total: r4(ev.bestP2Total), gapP2: r4(ev.gapP2), ciP2: ci(ev.ciP2),
    restart: {
      survival: ev.restart.restartSurvival, derivedFromLoaded: ev.restart.derivedFromLoaded, fileAccepted: ev.restart.p2FileAccepted, calibrationAccepted: ev.restart.p2CalibrationAccepted,
      loadedSha256: ev.restart.loadedSha256, p1LastPersistSha256: ev.restart.p1LastPersistSha256, jobsUsingLoaded: ev.restart.jobsUsingLoadedInFirstP2Round.length, mirrorAll: ev.restart.mirrorAll,
      loadedIdsUsedInP2: ev.restart.loadedIdsUsedP2, loadedIds: p2.load.admittedIds, rejected: p2.load.rejected.length, loadMs: r4(p2.load.ns / 1e6), loadCost: r4(p2.load.cost),
    },
    durable: { location: p.durable_memory.location, schema: `${p.durable_memory.schema} v${p.durable_memory.schema_version}`, snapshot: p.durable_memory.snapshot_committed_as, bytesAfterP1: p1.durable_after_p1.bytes, recordsAfterP1: p1.last_persist?.records ?? 0, bytesAfterP2: p2.last_persist?.bytes ?? 0, recordsAfterP2: p2.last_persist?.records ?? 0, generationLoaded: p2.load.generation, initialBytes: c.durable_initial.bytes, rule: p.durable_memory.rule },
    launches: (["p0", "p1", "p2"] as const).map((k) => ({ phase: k, pid: f.launches[k].childPid, launcherPid: f.launches[k].launcherPid, exit: f.launches[k].exitCode, alive: f.launches[k].childAliveAfterExit, tmpRemoved: f.launches[k].tmpRemoved, env: f.launches[k].envKeys.join(", "), spawnedAt: f.launches[k].spawnedAt, exitedAt: f.launches[k].exitedAt })),
    roe: { ...ev.roe, meanDeltaE: r4(ev.roe.meanDeltaE), disclosure: p.roe.disclosure, adapter: p.roe.adapter, retainRule: p.roe.retain_rule, imported: p.roe.imported_read_only },
    mapping: p.a1_a2_a3.mapping, mappingDisclosure: p.a1_a2_a3.disclosure, roleSource: p.a1_a2_a3.role_source,
    level4: { files: p.level4_guard.tree_at_seal.files, sha256: p.level4_guard.tree_at_seal.sha256, rule: p.level4_guard.rule },
    overhead: SYSTEMS.map((s) => ({ system: s, ...Object.fromEntries(Object.entries(ev.overhead[s]!).map(([k, v]) => [k, r4(v)])) })),
    integratedSub: Object.fromEntries(Object.entries(ev.integratedSubSeconds).map(([k, v]) => [k, r4(v)])), persistSeconds: ev.persistSeconds.map(r4),
    calibration: { p0Cost: r4(c.calibration.learning_cost), p0Wall: r4(c.calibration.learning_wall_seconds), p0Trials: c.calibration.trials.length, p0Verified: c.calibration.all_verified, p1AdaptiveCost: r4(p1.adaptive_calibration.learningCost), p2AdaptiveCost: r4(p2.adaptive_calibration.learningCost) },
    complete: ev.complete, allVerified: ev.allVerified, noise: { mean: Math.round(ev.noise.meanForeign * 1000) / 1000, max: Math.round(ev.noise.maxForeign * 1000) / 1000, pass: ev.noise.pass },
    killedAttempts: { p1: killed(p1), p2: killed(p2) },
    perJob: ev.perJob.map((row) => ({ job: row.job, p1: Object.fromEntries(SYSTEMS.map((s) => [s, r4(row.p1[s]!)])), p2: Object.fromEntries(SYSTEMS.map((s) => [s, r4(row.p2[s]!)])), integrated: row.choicesIntegrated, adaptiveNm: row.choicesAdaptiveNm })),
    probes: [...Object.entries(p2.probes?.durable ?? {}), ...Object.entries(p2.probes?.ar5a ?? {}).map(([id, x]) => [`AR-5a ${id}`, x] as const)].map(([id, x]) => ({ id, refused: x.refused, detail: x.detail })),
    timerNs: Math.round(p2.timer_cost_ns * 10) / 10, memoryBudgetGiB: Math.round((p2.memory_budget_bytes / 2 ** 30) * 100) / 100,
    rules: { integration: p.integration_protocol, baselines: p.baselines, restart: p.restart_procedure, price: p.price_rule, measurement: p.measurement_rule, noise: p.noise_rule, statistics: p.statistics_rule, success: p.success, verdict: p.verdict_rule, probes: p.probes, policy: p.policy_rule, calibration: p.calibration_rule, suite: p.suite_rule, smoke: p.pre_seal_smoke_tests },
    honest: p.honest_statement, structural: p.structural_advantage_disclosure, caveats: p.caveats, hardware: p.hardware_note, strategic: p.strategic_constraints,
    postRunNotes: POST_RUN_NOTES_AR6,
  };
}

export const AR6_VIEW_PATH = "src/components/capability/agent-runtime-ar6-data.ts";

export function ar6ViewFile(fixtureText: string, preregText: string, calibrationText: string, p1Text: string): string {
  const data = ar6ViewData(JSON.parse(fixtureText) as FixtureAR6, JSON.parse(preregText) as PreregAR6, JSON.parse(calibrationText) as CalibrationFileAR6, JSON.parse(p1Text) as P1FileAR6);
  return `/**\n * Generated by npm run agent-runtime:ar6:view from fixtures/capability/ar-6.json, ar-6-p1.json, ar-6-calibration.json and ar-6-prereg.json. Do not edit by hand; npm run check:agent-runtime-ar6 regenerates and compares it.\n * AR-6 Recursive Autonomous Platform. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AR6_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
