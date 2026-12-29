/**
 * Run the measured CPU protocol and write sealed receipts.
 * Not imported by request handlers. Timings vary; each run is its own receipt.
 *
 *   npx tsx scripts/run-m655-measured-cpu.ts
 */
import { spawnSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  BASELINE_CANDIDATES,
  BASELINE_DESCRIPTIONS,
  COST_TERM_DEFINITIONS,
  MEASURED_TRIALS,
  SEARCH_BUDGET_K,
  STRATEGY_CATALOG,
  WARMUP_TRIALS,
  breakEvenNStar,
  compositeCost,
  decideVerdict,
  reconcileRepeatability,
  fiveTermFromTrial,
  median,
  round6,
  sha256Canonical,
  sha256Hex,
  summarizeSamples,
  type TrialMeasurement,
  type WorkloadFamily,
  type WorkloadSpec,
} from "../src/lib/autonomous-heterogeneous-compute/m655-measured-protocol";
import {
  M583_M595_LINK_DECISION,
  chargeMemoryLookup,
  rankCatalog,
  sealMeasuredMemory,
  selectExploreSet,
  type MeasuredPrior,
} from "../src/lib/autonomous-heterogeneous-compute/m656-measured-memory";

const ROOT = process.cwd();
const RUNNER_DIR = path.join(ROOT, "hw/cpu-measured-runner");
const BIN = path.join(RUNNER_DIR, "cpu_trial");
const ORACLE = path.join(RUNNER_DIR, "independent_oracle.py");
const RECEIPT_DIR = path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/receipts");
const TMP = path.join(os.tmpdir(), "shiyan-m655-cpu");

const TUNING: readonly WorkloadSpec[] = [
  { workloadId: "tune-gemm-n320-seed11", family: "gemm", n: 320, seed: 11, repeats: 1, split: "TUNING" },
  { workloadId: "tune-repeat-gemm-n128-r6-seed11", family: "repeat-gemm", n: 128, seed: 11, repeats: 6, split: "TUNING" },
  { workloadId: "tune-loopback-n1500000-seed11", family: "loopback-reduce", n: 1_500_000, seed: 11, repeats: 1, split: "TUNING" },
  { workloadId: "tune-scan-n3000000-seed11", family: "stream-scan", n: 3_000_000, seed: 11, repeats: 1, split: "TUNING" },
];

function heldOutFromSeed(seed: number): readonly WorkloadSpec[] {
  const gemmN = 352 + (seed % 41);
  const repeatN = 136 + (seed % 17);
  const repeatR = 5 + (seed % 4);
  const loopN = 1_600_000 + (seed % 200_000);
  const scanN = 3_200_000 + (seed % 400_000);
  return [
    { workloadId: `heldout-gemm-n${gemmN}-seed${seed}`, family: "gemm", n: gemmN, seed, repeats: 1, split: "HELD_OUT" },
    { workloadId: `heldout-repeat-gemm-n${repeatN}-r${repeatR}-seed${seed}`, family: "repeat-gemm", n: repeatN, seed, repeats: repeatR, split: "HELD_OUT" },
    { workloadId: `heldout-loopback-n${loopN}-seed${seed}`, family: "loopback-reduce", n: loopN, seed, repeats: 1, split: "HELD_OUT" },
    { workloadId: `heldout-scan-n${scanN}-seed${seed}`, family: "stream-scan", n: scanN, seed, repeats: 1, split: "HELD_OUT" },
  ];
}

function compile(): void {
  const built = spawnSync("bash", [path.join(RUNNER_DIR, "build.sh"), BIN], { encoding: "utf8" });
  if (built.status !== 0) {
    throw new Error("CPU runner build failed: " + built.stderr + built.stdout);
  }
}

function parseOracle(stdout: string): { oracleSha256: string; outputSha256: string; maxAbsErr: number; matched: boolean } {
  const oracleSha256 = /oracleSha256=([0-9a-f]+)/.exec(stdout)?.[1] ?? "";
  const outputSha256 = /outputSha256=([0-9a-f]+)/.exec(stdout)?.[1] ?? "";
  const maxAbsErr = Number(/maxAbsErr=([0-9.eE+-]+)/.exec(stdout)?.[1] ?? "NaN");
  const matched = /matched=1/.test(stdout);
  return { oracleSha256, outputSha256, maxAbsErr, matched };
}

function runTrial(spec: WorkloadSpec, strategyId: string, trialIndex: number): TrialMeasurement {
  const outPath = path.join(TMP, `${spec.workloadId}-${strategyId}-${trialIndex}-${process.pid}.bin`);
  const t0 = process.hrtime.bigint();
  const child = spawnSync(
    BIN,
    [
      "--workload",
      spec.family,
      "--strategy",
      strategyId,
      "--n",
      String(spec.n),
      "--seed",
      String(spec.seed),
      "--repeats",
      String(spec.repeats),
      "--output",
      outPath,
    ],
    { encoding: "utf8" }
  );
  const parentWallMs = Number(process.hrtime.bigint() - t0) / 1e6;
  if (child.status !== 0) {
    throw new Error(`trial failed ${spec.workloadId} ${strategyId}: ${child.stderr}`);
  }
  const parsed = JSON.parse(child.stdout.trim()) as {
    computeCpuMs: number;
    memoryPeakRssKb: number;
    networkLoopbackBytes: number;
    networkLoopbackTransferMs: number;
    coordinationWaitMs: number;
    overheadMs: number;
    wallMs: number;
  };
  const oracle = spawnSync(
    "python3",
    [
      ORACLE,
      "--workload",
      spec.family,
      "--n",
      String(spec.n),
      "--seed",
      String(spec.seed),
      "--repeats",
      String(spec.repeats),
      "--output",
      outPath,
    ],
    { encoding: "utf8" }
  );
  const ov = parseOracle(oracle.stdout);
  if (oracle.status !== 0 || !ov.matched) {
    throw new Error(`oracle mismatch ${spec.workloadId} ${strategyId}: ${oracle.stdout} ${oracle.stderr}`);
  }
  return {
    workload: spec.family,
    strategyId,
    n: spec.n,
    seed: spec.seed,
    repeats: spec.repeats,
    pid: child.pid ?? 0,
    computeCpuMs: parsed.computeCpuMs,
    memoryPeakRssKb: parsed.memoryPeakRssKb,
    networkLoopbackBytes: parsed.networkLoopbackBytes,
    networkLoopbackTransferMs: parsed.networkLoopbackTransferMs,
    coordinationWaitMs: parsed.coordinationWaitMs,
    overheadMs: parsed.overheadMs,
    wallMs: parsed.wallMs,
    parentSpawnOverheadMs: Math.max(0, parentWallMs - parsed.wallMs),
    outputSha256: ov.outputSha256,
    oracleSha256: ov.oracleSha256,
    oracleMatched: ov.matched,
    maxAbsErr: ov.maxAbsErr,
  };
}

function measureStrategy(spec: WorkloadSpec, strategyId: string, seed: number): {
  trials: TrialMeasurement[];
  composites: number[];
} {
  for (let w = 0; w < WARMUP_TRIALS; w += 1) {
    runTrial(spec, strategyId, -1 - w);
  }
  const trials: TrialMeasurement[] = [];
  for (let i = 0; i < MEASURED_TRIALS; i += 1) {
    trials.push(runTrial(spec, strategyId, i + seed));
  }
  return { trials, composites: trials.map(compositeCost) };
}

function openBlasConfig(): string {
  const probe = spawnSync(
    "python3",
    [
      "-c",
      "import ctypes; lib=ctypes.CDLL('/usr/lib/x86_64-linux-gnu/libopenblas.so.0'); lib.openblas_get_config.restype=ctypes.c_char_p; print(lib.openblas_get_config().decode())",
    ],
    { encoding: "utf8" }
  );
  return probe.status === 0 ? probe.stdout.trim() : "UNAVAILABLE";
}

function hostDetails() {
  const cpus = os.cpus();
  return {
    hostname: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model ?? "unknown",
    cpuCount: cpus.length,
    totalMemBytes: os.totalmem(),
    node: process.version,
    openblas: openBlasConfig(),
    openblasThreads: 1,
    gemmPrecision: "float64",
    dateIso: new Date().toISOString(),
  };
}

function interleavedCompare(spec: WorkloadSpec, baselineId: string, candidateId: string, salt: number) {
  for (let w = 0; w < WARMUP_TRIALS; w += 1) {
    runTrial(spec, baselineId, -100 - w - salt);
    runTrial(spec, candidateId, -200 - w - salt);
  }
  const baselineTrials: TrialMeasurement[] = [];
  const candidateTrials: TrialMeasurement[] = [];
  for (let i = 0; i < MEASURED_TRIALS; i += 1) {
    if (i % 2 === 0) {
      baselineTrials.push(runTrial(spec, baselineId, 1000 + i + salt));
      candidateTrials.push(runTrial(spec, candidateId, 2000 + i + salt));
    } else {
      candidateTrials.push(runTrial(spec, candidateId, 2000 + i + salt));
      baselineTrials.push(runTrial(spec, baselineId, 1000 + i + salt));
    }
  }
  const baselineStats = summarizeSamples(baselineTrials.map(compositeCost), spec.seed + salt);
  const candidateStats = summarizeSamples(candidateTrials.map(compositeCost), spec.seed + salt + 17);
  const verdict = decideVerdict({
    baseline: baselineStats,
    candidate: candidateStats,
    oracleMatched: baselineTrials.every((t) => t.oracleMatched) && candidateTrials.every((t) => t.oracleMatched),
  });
  return { baselineStats, candidateStats, verdict, baselineSample: baselineTrials[0], candidateSample: candidateTrials[0] };
}

function usefulComputation(spec: WorkloadSpec): number {
  if (spec.family === "gemm") return 2 * spec.n * spec.n * spec.n;
  if (spec.family === "repeat-gemm") return spec.repeats * 2 * spec.n * spec.n * spec.n;
  return spec.n;
}

async function main(): Promise<void> {
  mkdirSync(TMP, { recursive: true });
  mkdirSync(RECEIPT_DIR, { recursive: true });
  compile();

  const policy = {
    policyId: "M655_MEASURED_SELECTION_POLICY",
    searchBudgetK: SEARCH_BUDGET_K,
    catalog: STRATEGY_CATALOG,
    baselineCandidates: BASELINE_CANDIDATES,
    warmupTrials: WARMUP_TRIALS,
    measuredTrials: MEASURED_TRIALS,
    noiseFloorRelative: 0.03,
    heldOutSeedKnownToPolicy: false,
    ranking: "median composite cost after independent oracle match",
  };
  const policySha256 = sha256Canonical(policy);

  const tuningStarted = Date.now();
  const tuningRows: Array<{
    spec: WorkloadSpec;
    strategyId: string;
    stats: ReturnType<typeof summarizeSamples>;
    oracleMatched: boolean;
    sample: TrialMeasurement;
  }> = [];

  for (const spec of TUNING) {
    const strategies = [...new Set([...BASELINE_CANDIDATES[spec.family], ...STRATEGY_CATALOG[spec.family]])];
    for (const strategyId of strategies) {
      const measured = measureStrategy(spec, strategyId, spec.seed);
      tuningRows.push({
        spec,
        strategyId,
        stats: summarizeSamples(measured.composites, spec.seed + strategyId.length),
        oracleMatched: measured.trials.every((t) => t.oracleMatched),
        sample: measured.trials[0],
      });
    }
  }

  const frozenBaselines: Record<string, string> = {};
  for (const spec of TUNING) {
    const rows = tuningRows.filter((r) => r.spec.workloadId === spec.workloadId);
    const baselineRows = rows.filter((r) => BASELINE_CANDIDATES[spec.family].includes(r.strategyId));
    baselineRows.sort((a, b) => a.stats.median - b.stats.median);
    frozenBaselines[spec.family] = baselineRows[0].strategyId;
  }

  const priors: MeasuredPrior[] = [];
  for (const family of Object.keys(STRATEGY_CATALOG) as WorkloadFamily[]) {
    const familyRows = tuningRows.filter((r) => r.spec.family === family);
    const baselineId = frozenBaselines[family];
    const baselineMedian = median(
      familyRows.filter((r) => r.strategyId === baselineId).map((r) => r.stats.median)
    );
    for (const strategyId of STRATEGY_CATALOG[family]) {
      const row = familyRows.find((r) => r.strategyId === strategyId);
      if (!row) continue;
      const win = row.stats.median < baselineMedian ? 1 : 0;
      priors.push({
        family,
        strategyId,
        wins: win,
        losses: win ? 0 : 1,
        medianCompositeCost: row.stats.median,
      });
    }
  }

  const memoryBuildMs = Date.now() - tuningStarted;
  const memory = sealMeasuredMemory({
    memoryId: "MZ_MEASURED_CPU_TUNING_MEMORY",
    source: "MEASURED_CPU_TUNING_RUNS",
    deviceClass: "CPU",
    populatedFromHeldOut: false,
    m583M595Linked: false,
    searchBudgetK: SEARCH_BUDGET_K,
    catalogOrder: STRATEGY_CATALOG,
    priors,
    tuningWorkloadIds: TUNING.map((t) => t.workloadId),
    tuningInputSha256: TUNING.map((t) => sha256Hex(`${t.family}:${t.n}:${t.seed}:${t.repeats}`)),
    buildCostMs: memoryBuildMs,
    storeBytes: Buffer.byteLength(JSON.stringify(priors), "utf8"),
  });

  const frozenBundle = {
    policySha256,
    memorySha256: memory.memorySha256,
    frozenBaselines,
    frozenAtIso: new Date().toISOString(),
  };
  const frozenBundleSha256 = sha256Canonical(frozenBundle);
  const freezeOrder: Array<{ step: number; event: string; atIso: string; detail: string }> = [
    { step: 1, event: "POLICY_HASHED", atIso: new Date().toISOString(), detail: policySha256 },
    { step: 2, event: "MEMORY_HASHED", atIso: new Date().toISOString(), detail: memory.memorySha256 },
    { step: 3, event: "FREEZE_BUNDLE_HASHED", atIso: new Date().toISOString(), detail: frozenBundleSha256 },
  ];

  // Draw the held-out seed only after policy and memory are frozen and hashed.
  const heldOutSeed = randomInt(1, 1_000_000_000);
  freezeOrder.push({
    step: 4,
    event: "HELD_OUT_SEED_DRAWN",
    atIso: new Date().toISOString(),
    detail: String(heldOutSeed),
  });
  const heldOut = heldOutFromSeed(heldOutSeed);
  freezeOrder.push({
    step: 5,
    event: "HELD_OUT_WORKLOADS_GENERATED",
    atIso: new Date().toISOString(),
    detail: heldOut.map((h) => h.workloadId).join(","),
  });
  const tuningIds = new Set(TUNING.map((t) => t.workloadId));
  const tuningInputs = new Set(TUNING.map((t) => `${t.family}:${t.n}:${t.seed}:${t.repeats}`));
  for (const h of heldOut) {
    if (tuningIds.has(h.workloadId) || tuningInputs.has(`${h.family}:${h.n}:${h.seed}:${h.repeats}`)) {
      throw new Error("held-out workload is not disjoint from tuning");
    }
  }

  const heldOutResults = [];
  for (const spec of heldOut) {
    const baselineId = frozenBaselines[spec.family];
    const catalog = STRATEGY_CATALOG[spec.family];
    const coldRanked = rankCatalog(spec.family, catalog, null);
    const memRanked = rankCatalog(spec.family, catalog, memory);
    const coldExplore = selectExploreSet(coldRanked, SEARCH_BUDGET_K);
    const memExplore = selectExploreSet(memRanked, SEARCH_BUDGET_K);

    const baselineMeas = measureStrategy(spec, baselineId, spec.seed);
    const baselineStats = summarizeSamples(baselineMeas.composites, spec.seed);

    function runArm(explore: readonly string[], useMemory: boolean) {
      const lookup = useMemory ? chargeMemoryLookup(memory) : { verified: true, lookupMs: 0, recordsRead: 0 };
      if (useMemory && !lookup.verified) throw new Error("memory seal failed");
      const explored = [];
      let searchCost = lookup.lookupMs;
      for (const strategyId of explore) {
        const measured = measureStrategy(spec, strategyId, spec.seed + 3);
        const stats = summarizeSamples(measured.composites, spec.seed + strategyId.length);
        searchCost += stats.median;
        explored.push({
          strategyId,
          stats,
          oracleMatched: measured.trials.every((t) => t.oracleMatched),
          fiveTerm: fiveTermFromTrial(measured.trials[Math.floor(measured.trials.length / 2)]),
          sampleTrial: measured.trials[0],
        });
      }
      const verified = explored.filter((e) => e.oracleMatched);
      verified.sort((a, b) => a.stats.median - b.stats.median);
      const bestExplored = verified[0];
      const selected =
        bestExplored && bestExplored.stats.median < baselineStats.median ? bestExplored.strategyId : baselineId;
      const selectedStats = selected === baselineId ? baselineStats : bestExplored.stats;
      const selectedSample =
        selected === baselineId
          ? baselineMeas.trials[0]
          : explored.find((e) => e.strategyId === selected)?.sampleTrial ?? baselineMeas.trials[0];
      const primary = decideVerdict({
        baseline: baselineStats,
        candidate: selectedStats,
        oracleMatched: selectedSample.oracleMatched,
      });
      const confirmation = interleavedCompare(spec, baselineId, selected, useMemory ? 31 : 19);
      const repeated = reconcileRepeatability(primary.verdict, confirmation.verdict.verdict);
      const constructionCost = searchCost + (useMemory ? memory.buildCostMs / heldOut.length : 0);
      const perRunSaving = confirmation.baselineStats.median - confirmation.candidateStats.median;
      return {
        explore,
        searchBudgetK: SEARCH_BUDGET_K,
        lookupMs: lookup.lookupMs,
        lookupRecordsRead: lookup.recordsRead,
        memoryBuildShareMs: useMemory ? memory.buildCostMs / heldOut.length : 0,
        constructionCostMs: round6(constructionCost),
        selectedStrategyId: selected,
        selectedStats: confirmation.candidateStats,
        executionCostMs: confirmation.candidateStats.median,
        totalN1Ms: round6(constructionCost + confirmation.candidateStats.median),
        totalN10Ms: round6(constructionCost + 10 * confirmation.candidateStats.median),
        breakEvenNStar: breakEvenNStar(constructionCost, perRunSaving),
        primaryVerdict: primary.verdict,
        confirmationVerdict: confirmation.verdict.verdict,
        confirmationBaselineStats: confirmation.baselineStats,
        confirmationCandidateStats: confirmation.candidateStats,
        verdict: repeated.verdict,
        verdictReason: repeated.reason,
        relativeImprovement: confirmation.verdict.relativeImprovement,
        explored,
        fiveTerm: fiveTermFromTrial(confirmation.candidateSample),
      };
    }

    const cold = runArm(coldExplore, false);
    const mem = runArm(memExplore, true);
    const baselineArm = {
      strategyId: baselineId,
      description: BASELINE_DESCRIPTIONS[baselineId] ?? baselineId,
      stats: baselineStats,
      executionCostMs: baselineStats.median,
      fiveTerm: fiveTermFromTrial(baselineMeas.trials[0]),
      oracleMatched: baselineMeas.trials.every((t) => t.oracleMatched),
    };

    heldOutResults.push({
      workloadId: spec.workloadId,
      family: spec.family,
      n: spec.n,
      seed: spec.seed,
      repeats: spec.repeats,
      inputSha256: sha256Hex(`${spec.family}:${spec.n}:${spec.seed}:${spec.repeats}`),
      disjointFromTuning: true,
      usefulComputation: usefulComputation(spec),
      arms: {
        BASELINE: baselineArm,
        SHIYAN_COLD_START: cold,
        SHIYAN_MATERIAL_Z_MEMORY: mem,
      },
      memoryVsColdExecution:
        mem.executionCostMs < cold.executionCostMs
          ? "MEMORY_LOWER_EXECUTION_COST"
          : mem.executionCostMs > cold.executionCostMs
            ? "MEMORY_HIGHER_EXECUTION_COST"
            : "MEMORY_EQUAL_EXECUTION_COST",
      memoryVsColdTotalN1:
        mem.totalN1Ms < cold.totalN1Ms ? "MEMORY_LOWER_TOTAL_N1" : mem.totalN1Ms > cold.totalN1Ms ? "MEMORY_HIGHER_TOTAL_N1" : "MEMORY_EQUAL_TOTAL_N1",
    });
  }

  const memoryHelpedCount = heldOutResults.filter((r) => r.memoryVsColdTotalN1 === "MEMORY_LOWER_TOTAL_N1").length;
  const memoryHurtCount = heldOutResults.filter((r) => r.memoryVsColdTotalN1 === "MEMORY_HIGHER_TOTAL_N1").length;
  let memoryConclusion: "HELPED" | "DID_NOT_HELP" | "INCONCLUSIVE" = "INCONCLUSIVE";
  if (memoryHelpedCount > 0 && memoryHurtCount === 0 && memoryHelpedCount === heldOutResults.length) {
    memoryConclusion = "HELPED";
  } else if (memoryHelpedCount === 0) {
    memoryConclusion = "DID_NOT_HELP";
  }

  const host = hostDetails();
  const cpuBody = {
    receiptKind: "MEASURED_CPU_HARDWARE",
    evidenceClass: "OWNER_OR_AGENT_HOST_MEASUREMENT",
    independentValidation: false,
    hashingShowsIntegrityOnly: true,
    milestone: "M655",
    substrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    billingWritesEnabled: false,
    autoBillingAllowed: false,
    autoMergeAllowed: false,
    networkLabel: "LOOPBACK_IPC_NOT_CLUSTER_NETWORK",
    costTermDefinitions: COST_TERM_DEFINITIONS,
    host,
    policy,
    policySha256,
    frozenBaselines,
    frozenBundleSha256,
    freezeOrder,
    heldOutSeedAfterFreeze: heldOutSeed,
    heldOutSeedSource: "crypto.randomInt after policy and memory freeze",
    tuning: tuningRows.map((r) => ({
      workloadId: r.spec.workloadId,
      family: r.spec.family,
      strategyId: r.strategyId,
      stats: r.stats,
      oracleMatched: r.oracleMatched,
    })),
    heldOut: heldOutResults,
    m583M595Link: M583_M595_LINK_DECISION,
    memory,
    memoryConclusion,
    honestyFooter:
      'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
  };
  const cpuReceipt = { ...cpuBody, receiptSha256: sha256Canonical(cpuBody) };
  const cpuPath = path.join(RECEIPT_DIR, "m655-cpu-measured-receipt.json");
  writeFileSync(cpuPath, JSON.stringify(cpuReceipt, null, 2) + "\n");

  const gpuBody = {
    receiptKind: "GPU_NOT_AVAILABLE",
    evidenceClass: "NO_GPU_IN_ENVIRONMENT",
    independentValidation: false,
    hashingShowsIntegrityOnly: true,
    status: "NOT_AVAILABLE",
    arms: {
      BASELINE: "NOT_AVAILABLE",
      SHIYAN_COLD_START: "NOT_AVAILABLE",
      SHIYAN_MATERIAL_Z_MEMORY: "NOT_AVAILABLE",
    },
    cpuLearnedMemoryOnGpu: "NOT_RUN_CROSS_DEVICE_TRANSFER_WOULD_BE_LABELLED_SEPARATELY",
    gpuLearnedMemory: "NOT_AVAILABLE",
    host,
    note: "No NVIDIA GPU was present. No GPU timing is reported.",
  };
  const gpuReceipt = { ...gpuBody, receiptSha256: sha256Canonical(gpuBody) };
  writeFileSync(path.join(RECEIPT_DIR, "m657-gpu-not-available-receipt.json"), JSON.stringify(gpuReceipt, null, 2) + "\n");

  console.log(
    JSON.stringify(
      {
        cpuReceiptSha256: cpuReceipt.receiptSha256,
        memorySha256: memory.memorySha256,
        policySha256,
        frozenBaselines,
        memoryConclusion,
        heldOut: heldOutResults.map((r) => ({
          workloadId: r.workloadId,
          baseline: r.arms.BASELINE.strategyId,
          cold: r.arms.SHIYAN_COLD_START.selectedStrategyId,
          memory: r.arms.SHIYAN_MATERIAL_Z_MEMORY.selectedStrategyId,
          coldVerdict: r.arms.SHIYAN_COLD_START.verdict,
          memoryVerdict: r.arms.SHIYAN_MATERIAL_Z_MEMORY.verdict,
          memoryVsColdTotalN1: r.memoryVsColdTotalN1,
        })),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
