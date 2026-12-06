/**
 * AR-5 page data: a compact view of fixtures/capability/ar-5.json, its sealed preregistration, and its calibration artifact
 * for /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar5-data.ts by
 * npm run agent-runtime:ar5:view; npm run check:agent-runtime-ar5 regenerates and compares it. Every number is read from
 * the fixtures (rounded for display only); nothing is measured or computed here except sums of recorded numbers.
 */
import { AR5_CALIBRATION_COMMIT, AR5_RUN_COMMIT, AR5_SEAL_COMMIT, POST_RUN_NOTES_AR5 } from "./commits-ar5";

type Arm = "adaptive" | "inline" | "w1" | "w4" | "w8";
type Inventory = { cpu_model: string; logical_cores: number; physical_cores: number; threads_per_core: number | null; hypervisor: string; ram_total_bytes: number; mem_available_bytes: number; os: string; os_release: string; node: string; gpu: { usable: boolean; statement: string; pci_display_devices: string[]; dev_nvidia: string[]; dev_dri: boolean; nvidia_smi: string | null; gpu_loader_libraries: string[]; webgpu_in_node: boolean } };
type Evaluation = {
  totals: Record<Arm, number>; wallTotals: Record<Arm, number>; coreSecondTotals: Record<Arm, number>; adaptiveTotal: number; adaptiveWallTotal: number; adaptiveCoreSecondTotal: number; calibrationCost: number;
  best: string; bestTotal: number; margin: number; ci: [number, number]; cells: number; complete: boolean; allVerified: boolean; noise: { meanForeign: number; maxForeign: number; pass: boolean }; probesRefused: boolean; verdict: string; reason: string;
  overhead: Record<Arm, Record<string, number>>;
  perJob: { job: string; totals: Record<Arm, number>; medianCost: Record<Arm, number>; medianWall: Record<Arm, number>; adaptiveChoices: string[] }[];
};
export type FixtureAR5 = {
  verdict: string; preregistrationHash: string; fixture_sha256: string; calibration_sha256: string; started_at: string; ended_at: string; machine_inventory_at_run: Inventory; timer_cost_ns: number; memory_budget_bytes: number;
  trials: { stage: string; arm: string; ok: boolean; verified: boolean }[]; noise: { round: number; stage: string; wallSeconds: number; foreignCores: number }[];
  memory: { summary: { writes: number; writeRefused: number; recalls: number; recallRefused: number } };
  probes: Record<string, { refused: boolean; detail: string }>; evaluation: Evaluation;
};
export type PreregAR5 = {
  honest_statement: string; gpu_declaration: string; allocations: { id: string; workers: number; held: number; label: string }[]; price_rule: string; bound_rule: string; measurement_rule: string; noise_rule: string; policy_rule: string; work_rule: string;
  memory_budget_rule: string; outcome_memory: string; calibration_rule: string; verdict_rule: string; success: string; probes: string; pre_seal_smoke_tests: string; caveats: string[]; hardware_note: string; strategic_constraints: string;
  test_suite: { id: string; params: Record<string, number | string>; regime: string; seeds: number[] }[]; calibration_suite: { id: string }[];
  seeds: { test: number[]; calibration: number[]; smoke: number[]; order_seed: number; bootstrap_seed: number; rule: string }; rounds: number; warmup_rounds: number; bootstrap_resamples: number;
};
export type CalibrationAR5File = { calibration_sha256: string; started_at: string; ended_at: string; trials: unknown[]; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; all_verified: boolean; constants: { workerOverheadBytes: number } };

const r4 = (value: number) => Math.round(value * 10000) / 10000;
const ARMS: Arm[] = ["adaptive", "inline", "w1", "w4", "w8"];

function sizeOf(params: Record<string, number | string>): string {
  return Object.entries(params).filter(([key]) => key !== "kind").map(([key, value]) => `${key} ${typeof value === "number" ? value.toLocaleString("en-US") : value}`).join(", ");
}

export function ar5ViewData(f: FixtureAR5, p: PreregAR5, c: CalibrationAR5File) {
  const ev = f.evaluation;
  const inv = f.machine_inventory_at_run;
  return {
    verdict: f.verdict,
    reason: ev.reason,
    preregistrationHash: f.preregistrationHash,
    calibrationSha256: f.calibration_sha256,
    fixtureSha256: f.fixture_sha256,
    commits: { seal: AR5_SEAL_COMMIT, calibration: AR5_CALIBRATION_COMMIT, run: AR5_RUN_COMMIT },
    times: { calibration: [c.started_at, c.ended_at], run: [f.started_at, f.ended_at] },
    inventory: {
      cpu: inv.cpu_model, logical: inv.logical_cores, physical: inv.physical_cores, threadsPerCore: inv.threads_per_core, hypervisor: inv.hypervisor,
      ramGiB: Math.round((inv.ram_total_bytes / 2 ** 30) * 10) / 10, availableGiB: Math.round((inv.mem_available_bytes / 2 ** 30) * 10) / 10, os: `${inv.os_release}; ${inv.os}`, node: inv.node,
      gpuUsable: inv.gpu.usable, gpuStatement: inv.gpu.statement, gpuLoaders: inv.gpu.gpu_loader_libraries,
    },
    gpuDeclaration: p.gpu_declaration,
    allocations: p.allocations,
    suite: p.test_suite.map((job) => ({ id: job.id, kind: String(job.params.kind), size: sizeOf(job.params), regime: job.regime, seeds: job.seeds })),
    seeds: { test: p.seeds.test.length, calibration: p.seeds.calibration.length, smoke: p.seeds.smoke.length, firstTest: p.seeds.test[0]!, order: p.seeds.order_seed, bootstrap: p.seeds.bootstrap_seed, rule: p.seeds.rule },
    rounds: p.rounds, warmups: p.warmup_rounds, resamples: p.bootstrap_resamples, calibrationJobs: p.calibration_suite.length,
    totals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.totals[arm])])) as Record<Arm, number>,
    wallTotals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.wallTotals[arm])])) as Record<Arm, number>,
    coreSecondTotals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.coreSecondTotals[arm])])) as Record<Arm, number>,
    adaptiveTotal: r4(ev.adaptiveTotal), adaptiveWallTotal: r4(ev.adaptiveWallTotal), adaptiveCoreSecondTotal: r4(ev.adaptiveCoreSecondTotal),
    calibration: { cost: r4(c.learning_cost), wall: r4(c.learning_wall_seconds), coreSeconds: r4(c.learning_core_seconds), trials: c.trials.length, verified: c.all_verified, workerOverheadMiB: Math.round((c.constants.workerOverheadBytes / 2 ** 20) * 100) / 100 },
    best: ev.best, bestTotal: r4(ev.bestTotal), margin: r4(ev.margin), marginBeforeCalibration: r4(ev.bestTotal - ev.totals.adaptive), ci: [r4(ev.ci[0]), r4(ev.ci[1])], cells: ev.cells,
    complete: ev.complete, allVerified: ev.allVerified, noise: { mean: Math.round(ev.noise.meanForeign * 1000) / 1000, max: Math.round(ev.noise.maxForeign * 1000) / 1000, pass: ev.noise.pass },
    perJob: ev.perJob.map((row) => ({ job: row.job, totals: Object.fromEntries(ARMS.map((arm) => [arm, r4(row.totals[arm])])) as Record<Arm, number>, choices: row.adaptiveChoices })),
    overhead: ARMS.map((arm) => ({ arm, ...Object.fromEntries(Object.entries(ev.overhead[arm]).map(([key, value]) => [key, r4(value)])) })),
    verification: { trials: f.trials.length, measured: f.trials.filter((t) => t.stage === "measured").length, okVerified: f.trials.filter((t) => t.ok && t.verified).length },
    memory: f.memory.summary,
    probes: Object.entries(f.probes).map(([id, probe]) => ({ id, refused: probe.refused, detail: probe.detail })),
    timerNs: Math.round(f.timer_cost_ns * 10) / 10, memoryBudgetGiB: Math.round((f.memory_budget_bytes / 2 ** 30) * 100) / 100,
    rules: { price: p.price_rule, bound: p.bound_rule, measurement: p.measurement_rule, noise: p.noise_rule, policy: p.policy_rule, work: p.work_rule, budget: p.memory_budget_rule, memory: p.outcome_memory, calibration: p.calibration_rule, verdict: p.verdict_rule, success: p.success, probes: p.probes, smoke: p.pre_seal_smoke_tests },
    honest: p.honest_statement,
    caveats: p.caveats,
    hardware: p.hardware_note,
    strategic: p.strategic_constraints,
    postRunNotes: POST_RUN_NOTES_AR5,
  };
}

export const AR5_VIEW_PATH = "src/components/capability/agent-runtime-ar5-data.ts";

export function ar5ViewFile(fixtureText: string, preregText: string, calibrationText: string): string {
  const data = ar5ViewData(JSON.parse(fixtureText) as FixtureAR5, JSON.parse(preregText) as PreregAR5, JSON.parse(calibrationText) as CalibrationAR5File);
  return `/**\n * Generated by npm run agent-runtime:ar5:view from fixtures/capability/ar-5.json, ar-5-prereg.json, and ar-5-calibration.json. Do not edit by hand; npm run check:agent-runtime-ar5 regenerates and compares it.\n * AR-5 — Real Resource Dispatch. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AR5_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
