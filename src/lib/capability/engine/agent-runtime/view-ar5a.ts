/**
 * AR-5a page data: a compact view of fixtures/capability/ar-5a.json, its sealed preregistration, and its fresh calibration
 * artifact for /workbench/agent-runtime. Generated into src/components/capability/agent-runtime-ar5a-data.ts by
 * npm run agent-runtime:ar5a:view; npm run check:agent-runtime-ar5a regenerates and compares it. Every number is read from
 * the fixtures (rounded for display only); nothing is measured here.
 */
import { AR5A_CALIBRATION_COMMIT, AR5A_RUN_COMMIT, AR5A_SEAL_COMMIT, POST_RUN_NOTES_AR5A } from "./commits-ar5a";

type Arm = "adaptive" | "inline" | "w1" | "w4" | "w8";
type Inventory = { cpu_model: string; logical_cores: number; physical_cores: number; threads_per_core: number | null; hypervisor: string; ram_total_bytes: number; mem_available_bytes: number; os: string; os_release: string; node: string; gpu: { usable: boolean; statement: string; gpu_loader_libraries: string[]; vulkan_icd_dir_entries: Record<string, string[] | null> } };
type Evaluation = {
  totals: Record<Arm, number>; wallTotals: Record<Arm, number>; coreSecondTotals: Record<Arm, number>; adaptiveTotal: number; adaptiveWallTotal: number; adaptiveCoreSecondTotal: number; calibrationCost: number; amortizedSharePerRound: number;
  best: string; bestTotal: number; margin: number; timedSaving: number; calibrationRepaid: boolean; meanRoundSaving: number; ci: [number, number]; rounds: number; perRoundGap: number[];
  cumulative: ({ round: number } & Record<Arm, number>)[]; breakEvenRound: number | null; breakEvenHolds: boolean;
  complete: boolean; allVerified: boolean; noise: { meanForeign: number; maxForeign: number; pass: boolean }; probesRefused: boolean; verdict: string; reason: string;
  overhead: Record<Arm, Record<string, number>>;
  perJob: { job: string; totals: Record<Arm, number>; adaptiveChoices: string[]; adaptiveChoiceCounts: Record<string, number> }[];
};
export type FixtureAR5A = {
  verdict: string; preregistrationHash: string; fixture_sha256: string; calibration_sha256: string; started_at: string; ended_at: string; machine_inventory_at_run: Inventory; timer_cost_ns: number; memory_budget_bytes: number;
  rounds: number; preparation_seconds: number[]; trials: { stage: string; arm: string; ok: boolean; verified: boolean }[]; noise: { round: number; stage: string; wallSeconds: number; foreignCores: number }[];
  memory: { events_summary: { writes: number; writeRefused: number; recalls: number; recallRefused: number }; recall_refused_details: string[] };
  probes: Record<string, { refused: boolean; detail: string }>; evaluation: Evaluation;
};
type Derivation = { per_round_saving: number[]; s: number; sd: number; s_lo: number; s_hi: number; C: number; break_even_rounds_at_s: number; break_even_rounds_at_s_lo: number; f: number; R_uncapped: number; predicted_round_wall_seconds: number; wall_budget_seconds: number; cap: number; cap_binds: boolean; R: number; predicted: { gap_at_s: number; gap_at_s_lo: number; approx_ci_half_width: number; statement: string } };
export type PreregAR5A = {
  honest_statement: string; gpu_declaration: string; derivation_rule: string; factor_justification: string; derivation: Derivation; rounds: number; warmup_rounds: number; amortization_rule: string; suite_rule: string;
  allocations: { id: string; label: string }[]; price_rule: string; bound_rule: string; measurement_rule: string; noise_rule: string; policy_rule: string; instance_recall_rule: string; calibration_rule: string; verdict_rule: string; success: string; break_even_rule: string; probes: string;
  pre_seal_smoke_tests: string; caveats: string[]; hardware_note: string; strategic_constraints: string;
  test_suite: { id: string; params: Record<string, number | string>; regime: string }[]; calibration_suite: { id: string }[];
  seeds: { test: number[]; calibration: number[]; smoke: number[]; order_seed: number; bootstrap_seed: number; derivation_seed: number; rule: string }; bootstrap_resamples: number;
  amends: { ar5: { verdict: string; preregistrationHash: string; fixture_sha256: string } };
};
export type CalibrationAR5AFile = { calibration_sha256: string; started_at: string; ended_at: string; trials: unknown[]; learning_cost: number; learning_wall_seconds: number; learning_core_seconds: number; all_verified: boolean };

const r4 = (value: number) => Math.round(value * 10000) / 10000;
const ARMS: Arm[] = ["adaptive", "inline", "w1", "w4", "w8"];
const sizeOf = (params: Record<string, number | string>) => Object.entries(params).filter(([key]) => key !== "kind").map(([key, value]) => `${key} ${typeof value === "number" ? value.toLocaleString("en-US") : value}`).join(", ");

export function ar5aViewData(f: FixtureAR5A, p: PreregAR5A, c: CalibrationAR5AFile) {
  const ev = f.evaluation;
  const inv = f.machine_inventory_at_run;
  const d = p.derivation;
  return {
    verdict: f.verdict, reason: ev.reason,
    preregistrationHash: f.preregistrationHash, calibrationSha256: f.calibration_sha256, fixtureSha256: f.fixture_sha256,
    commits: { seal: AR5A_SEAL_COMMIT, calibration: AR5A_CALIBRATION_COMMIT, run: AR5A_RUN_COMMIT },
    times: { calibration: [c.started_at, c.ended_at], run: [f.started_at, f.ended_at] },
    amends: p.amends.ar5,
    inventory: {
      cpu: inv.cpu_model, logical: inv.logical_cores, physical: inv.physical_cores, hypervisor: inv.hypervisor, ramGiB: Math.round((inv.ram_total_bytes / 2 ** 30) * 10) / 10, node: inv.node,
      gpuUsable: inv.gpu.usable, gpuStatement: inv.gpu.statement, gpuLoaders: inv.gpu.gpu_loader_libraries, vulkanIcdEntries: inv.gpu.vulkan_icd_dir_entries,
    },
    gpuDeclaration: p.gpu_declaration,
    derivation: {
      perRoundSaving: d.per_round_saving.map(r4), s: r4(d.s), sd: r4(d.sd), sLo: r4(d.s_lo), sHi: r4(d.s_hi), C: r4(d.C), breakEvenAtS: r4(d.break_even_rounds_at_s), breakEvenAtSLo: r4(d.break_even_rounds_at_s_lo),
      f: d.f, uncapped: d.R_uncapped, cap: d.cap, capBinds: d.cap_binds, R: d.R, predictedRoundWall: r4(d.predicted_round_wall_seconds), budget: d.wall_budget_seconds,
      predictedGapAtS: r4(d.predicted.gap_at_s), predictedGapAtSLo: r4(d.predicted.gap_at_s_lo), predictedHalfWidth: r4(d.predicted.approx_ci_half_width), statement: d.predicted.statement,
      rule: p.derivation_rule, justification: p.factor_justification,
    },
    rounds: f.rounds, warmups: p.warmup_rounds, resamples: p.bootstrap_resamples,
    suite: p.test_suite.map((job) => ({ id: job.id, kind: String(job.params.kind), size: sizeOf(job.params), regime: job.regime })),
    seeds: { test: p.seeds.test.length, calibration: p.seeds.calibration.length, smoke: p.seeds.smoke.length, firstTest: p.seeds.test[0]!, order: p.seeds.order_seed, bootstrap: p.seeds.bootstrap_seed, derivation: p.seeds.derivation_seed, rule: p.seeds.rule },
    totals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.totals[arm])])) as Record<Arm, number>,
    wallTotals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.wallTotals[arm])])) as Record<Arm, number>,
    coreSecondTotals: Object.fromEntries(ARMS.map((arm) => [arm, r4(ev.coreSecondTotals[arm])])) as Record<Arm, number>,
    adaptiveTotal: r4(ev.adaptiveTotal), adaptiveWallTotal: r4(ev.adaptiveWallTotal), adaptiveCoreSecondTotal: r4(ev.adaptiveCoreSecondTotal),
    calibration: { cost: r4(c.learning_cost), wall: r4(c.learning_wall_seconds), coreSeconds: r4(c.learning_core_seconds), trials: c.trials.length, verified: c.all_verified, share: r4(ev.amortizedSharePerRound) },
    best: ev.best, bestTotal: r4(ev.bestTotal), margin: r4(ev.margin), timedSaving: r4(ev.timedSaving), meanRoundSaving: r4(ev.meanRoundSaving), repaid: ev.calibrationRepaid,
    ci: [r4(ev.ci[0]), r4(ev.ci[1])], breakEvenRound: ev.breakEvenRound, breakEvenHolds: ev.breakEvenHolds,
    cumulative: ev.cumulative.map((row) => ({ round: row.round, ...Object.fromEntries(ARMS.map((arm) => [arm, r4(row[arm])])) })) as ({ round: number } & Record<Arm, number>)[],
    perRoundGap: ev.perRoundGap.map(r4),
    complete: ev.complete, allVerified: ev.allVerified, noise: { mean: Math.round(ev.noise.meanForeign * 1000) / 1000, max: Math.round(ev.noise.maxForeign * 1000) / 1000, pass: ev.noise.pass },
    perJob: ev.perJob.map((row) => ({ job: row.job, totals: Object.fromEntries(ARMS.map((arm) => [arm, r4(row.totals[arm])])) as Record<Arm, number>, counts: row.adaptiveChoiceCounts, first: row.adaptiveChoices.slice(0, 3) })),
    overhead: ARMS.map((arm) => ({ arm, ...Object.fromEntries(Object.entries(ev.overhead[arm]).map(([key, value]) => [key, r4(value)])) })),
    verification: { trials: f.trials.length, measured: f.trials.filter((t) => t.stage === "measured").length, okVerified: f.trials.filter((t) => t.ok && t.verified).length },
    preparationSeconds: r4(f.preparation_seconds.reduce((s, x) => s + x, 0)),
    memory: f.memory.events_summary, recallRefusedDetails: f.memory.recall_refused_details,
    probes: Object.entries(f.probes).map(([id, probe]) => ({ id, refused: probe.refused, detail: probe.detail })),
    timerNs: Math.round(f.timer_cost_ns * 10) / 10, memoryBudgetGiB: Math.round((f.memory_budget_bytes / 2 ** 30) * 100) / 100,
    rules: { amortization: p.amortization_rule, suite: p.suite_rule, price: p.price_rule, bound: p.bound_rule, measurement: p.measurement_rule, noise: p.noise_rule, policy: p.policy_rule, recall: p.instance_recall_rule, calibration: p.calibration_rule, verdict: p.verdict_rule, success: p.success, breakEven: p.break_even_rule, probes: p.probes, smoke: p.pre_seal_smoke_tests },
    honest: p.honest_statement, caveats: p.caveats, hardware: p.hardware_note, strategic: p.strategic_constraints,
    postRunNotes: POST_RUN_NOTES_AR5A,
  };
}

export const AR5A_VIEW_PATH = "src/components/capability/agent-runtime-ar5a-data.ts";

export function ar5aViewFile(fixtureText: string, preregText: string, calibrationText: string): string {
  const data = ar5aViewData(JSON.parse(fixtureText) as FixtureAR5A, JSON.parse(preregText) as PreregAR5A, JSON.parse(calibrationText) as CalibrationAR5AFile);
  return `/**\n * Generated by npm run agent-runtime:ar5a:view from fixtures/capability/ar-5a.json, ar-5a-prereg.json, and ar-5a-calibration.json. Do not edit by hand; npm run check:agent-runtime-ar5a regenerates and compares it.\n * AR-5 Amendment A. Real execution on the bot's machine (CPU only; no GPU present); price is a declared proxy, not a market price.\n */\nexport const AR5A_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}
