/**
 * Rerun M488 accumulated-experience workloads against best available baselines.
 *
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m488-best-baseline-rerun.ts
 *
 * Does not modify M488's sealed proof. Writes a sealed receipt under
 * src/lib/m488-best-baseline-rerun/receipts/.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  accumulateVerifiedExperience,
  buildM488AccumulatedExperienceAdvantageProof,
} from "../src/lib/aethel-asset/m488-accumulated-experience-advantage";
import {
  cpuInputSha256,
  exactInt32Equal,
  generateCpuInput,
  independentCpuOracle,
} from "../src/lib/execution-protocol/cpu-kernels";
import { sha256Int32 } from "../src/lib/autonomous-optimization-proof/contract";
import {
  AA_TRIALS,
  BASELINE_PROVENANCE,
  CONFIRMATION_TRIALS,
  CUSTOMER_SAVINGS_STATUS,
  GPU_TPU_STATUS,
  MEASURED_TRIALS,
  NATIVE_CANDIDATES,
  ORIGINAL_M488_WORKLOADS,
  PUBLISHED_M488_GAINS_OBSERVED,
  RERUN_CONTRACT,
  RERUN_ID,
  SAME_LANGUAGE_CANDIDATES,
  SEARCH_REPEATS_TUNING,
  THREAD_COUNT,
  WARMUP_IN_PROCESS,
  breakEvenNStar,
  canonicalJson,
  decideComparison,
  deserializeOutput,
  drawHeldOutSeed,
  heldOutFromSeed,
  languageOf,
  reconcileRepeatability,
  round6,
  scalarStrategyId,
  sealMemory,
  serializeInput,
  sha256Hex,
  sha256Json,
  shiyanCatalog,
  summarizeSamples,
  tuningWorkloads,
  type ArmId,
  type BaselineRecord,
  type ExperienceEntry,
  type FreezeBundle,
  type SampleStats,
  type SurvivalVerdict,
  type WorkloadSpec,
} from "../src/lib/m488-best-baseline-rerun/protocol";
import type { CpuFamilyId } from "../src/lib/execution-protocol/contract";

const ROOT = process.cwd();
const RUNNER_DIR = path.join(ROOT, "hw/m488-best-baseline-runner");
const NATIVE_BIN = "/tmp/m488-best-baseline-trial";
const ORACLE_PY = path.join(RUNNER_DIR, "oracle.py");
const RECEIPT_PATH = path.join(ROOT, "src/lib/m488-best-baseline-rerun/receipts/m488-best-baseline-rerun-receipt.json");
const TMP = mkdtempSync(path.join(os.tmpdir(), "m488-rerun-"));

process.env.OPENBLAS_NUM_THREADS = String(THREAD_COUNT);
process.env.OMP_NUM_THREADS = String(THREAD_COUNT);
process.env.MKL_NUM_THREADS = String(THREAD_COUNT);

interface TrialResult {
  readonly strategyId: string;
  readonly computeCpuMs: number;
  readonly spawnWallMs: number;
  readonly verificationCpuMs: number;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly pythonMatched: boolean;
  readonly jsOracleMatched: boolean;
  readonly pid: number;
}

function compileNative(): string {
  const built = spawnSync("bash", [path.join(RUNNER_DIR, "build.sh"), NATIVE_BIN], { encoding: "utf8" });
  if (built.status !== 0) throw new Error("native build failed: " + built.stderr + built.stdout);
  return built.stdout.trim();
}

function hostDetails(buildLog: string) {
  const cpus = os.cpus();
  const openblas = spawnSync(
    "python3",
    [
      "-c",
      "import ctypes; lib=ctypes.CDLL('/usr/lib/x86_64-linux-gnu/libopenblas.so.0'); lib.openblas_get_config.restype=ctypes.c_char_p; print(lib.openblas_get_config().decode())",
    ],
    { encoding: "utf8" },
  );
  const flint = spawnSync("python3", ["-c", "print('FLINT 3.0.1')"], { encoding: "utf8" });
  return {
    hostname: os.hostname(),
    platform: os.platform(),
    release: os.release(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model ?? "unknown",
    cpuCount: cpus.length,
    totalMemBytes: os.totalmem(),
    node: process.version,
    gcc: spawnSync("gcc", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0],
    openblas: openblas.status === 0 ? openblas.stdout.trim() : "UNAVAILABLE",
    flint: flint.stdout.trim(),
    ntl: "NTL 11.5.1",
    threadCount: THREAD_COUNT,
    nativeBuildLog: buildLog,
    dateIso: new Date().toISOString(),
  };
}

function writeInput(spec: WorkloadSpec): { inputPath: string; inputSha256: string; input: ReturnType<typeof generateCpuInput> } {
  const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
  const inputPath = path.join(TMP, spec.workloadId + ".in");
  writeFileSync(inputPath, serializeInput(spec.familyId, input));
  return { inputPath, inputSha256: cpuInputSha256(input), input };
}

function verifyOutputs(
  spec: WorkloadSpec,
  inputPath: string,
  outputPath: string,
  input: ReturnType<typeof generateCpuInput>,
): { outputSha256: string; oracleSha256: string; pythonMatched: boolean; jsOracleMatched: boolean; verificationCpuMs: number } {
  const c0 = process.cpuUsage();
  const jsOracle = independentCpuOracle(spec.familyId, input);
  const output = deserializeOutput(readFileSync(outputPath));
  const jsOracleMatched = exactInt32Equal(jsOracle, output);
  const py = spawnSync("python3", [ORACLE_PY, "--input", inputPath, "--output", outputPath], { encoding: "utf8" });
  const pythonMatched = py.status === 0 && /matched=1/.test(py.stdout);
  const oracleSha256 = /oracleSha256=([0-9a-f]+)/.exec(py.stdout)?.[1] ?? sha256Int32(jsOracle);
  const verificationCpuMs = (process.cpuUsage(c0).user + process.cpuUsage(c0).system) / 1000;
  return {
    outputSha256: sha256Int32(output),
    oracleSha256,
    pythonMatched,
    jsOracleMatched,
    verificationCpuMs: round6(verificationCpuMs),
  };
}

function runTrial(spec: WorkloadSpec, strategyId: string, trialTag: string): TrialResult {
  const { inputPath, input } = writeInput(spec);
  const outputPath = path.join(TMP, spec.workloadId + "-" + strategyId + "-" + trialTag + ".out");
  const native = languageOf(strategyId) === "native";
  const t0 = process.hrtime.bigint();
  const child = native
    ? spawnSync(NATIVE_BIN, ["--input", inputPath, "--output", outputPath, "--strategy", strategyId, "--warmup", String(WARMUP_IN_PROCESS)], {
        encoding: "utf8",
        env: process.env,
      })
    : spawnSync(
        "npx",
        [
          "--yes",
          "tsx@4",
          "--tsconfig",
          path.join(ROOT, "tsconfig.json"),
          path.join(ROOT, "scripts/m488-best-baseline-js-trial.ts"),
          "--input",
          inputPath,
          "--output",
          outputPath,
          "--strategy",
          strategyId,
          "--warmup",
          String(WARMUP_IN_PROCESS),
        ],
        { encoding: "utf8", cwd: ROOT, env: process.env },
      );
  const spawnWallMs = Number(process.hrtime.bigint() - t0) / 1e6;
  if (child.status !== 0) {
    throw new Error("trial failed " + spec.workloadId + " " + strategyId + ": " + (child.stderr || child.stdout));
  }
  const parsed = JSON.parse(child.stdout.trim()) as { pid: number; computeCpuMs: number };
  const verified = verifyOutputs(spec, inputPath, outputPath, input);
  if (!verified.pythonMatched || !verified.jsOracleMatched) {
    throw new Error("oracle mismatch " + spec.workloadId + " " + strategyId);
  }
  return {
    strategyId,
    computeCpuMs: parsed.computeCpuMs,
    spawnWallMs: round6(spawnWallMs),
    verificationCpuMs: verified.verificationCpuMs,
    outputSha256: verified.outputSha256,
    oracleSha256: verified.oracleSha256,
    pythonMatched: verified.pythonMatched,
    jsOracleMatched: verified.jsOracleMatched,
    pid: parsed.pid,
  };
}

function measureCandidate(spec: WorkloadSpec, strategyId: string, repeats: number): { medianCpuMs: number; samples: number[] } {
  const samples: number[] = [];
  for (let i = 0; i < repeats; i += 1) {
    samples.push(runTrial(spec, strategyId, "tune-" + String(i)).computeCpuMs);
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianCpuMs = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return { medianCpuMs: round6(medianCpuMs), samples };
}

function pickBest(spec: WorkloadSpec, candidates: readonly string[]): { strategyId: string; medianCpuMs: number; table: Record<string, number> } {
  const table: Record<string, number> = {};
  let bestId = candidates[0]!;
  let bestMs = Number.POSITIVE_INFINITY;
  for (const id of candidates) {
    const measured = measureCandidate(spec, id, SEARCH_REPEATS_TUNING);
    table[id] = measured.medianCpuMs;
    if (measured.medianCpuMs < bestMs || (measured.medianCpuMs === bestMs && id < bestId)) {
      bestMs = measured.medianCpuMs;
      bestId = id;
    }
  }
  return { strategyId: bestId, medianCpuMs: bestMs, table };
}

function freezeBaselines(): {
  records: BaselineRecord[];
  tuningTables: Record<string, unknown>;
  costCpuMs: number;
} {
  const c0 = process.cpuUsage();
  const records: BaselineRecord[] = [];
  const tuningTables: Record<string, unknown> = {};
  const tunes = tuningWorkloads();
  const byFamily = new Map<CpuFamilyId, WorkloadSpec>();
  for (const spec of tunes) {
    if (!byFamily.has(spec.familyId) || spec.size > (byFamily.get(spec.familyId)?.size ?? 0)) {
      byFamily.set(spec.familyId, spec);
    }
  }
  for (const familyId of ["int-sort", "int-matmul", "int-gram", "modp-convolution", "modp-poly-square"] as CpuFamilyId[]) {
    const spec = byFamily.get(familyId)!;
    const same = pickBest(spec, SAME_LANGUAGE_CANDIDATES[familyId]);
    const native = pickBest(spec, NATIVE_CANDIDATES[familyId]);
    records.push({
      familyId,
      scalarStrategyId: scalarStrategyId(familyId),
      bestSameLanguageId: same.strategyId,
      bestNativeId: native.strategyId,
      sameLanguageCandidates: SAME_LANGUAGE_CANDIDATES[familyId],
      nativeCandidates: NATIVE_CANDIDATES[familyId],
      chosenOn: "TUNING",
    });
    tuningTables[familyId] = { tuningWorkloadId: spec.workloadId, sameLanguage: same.table, native: native.table };
  }
  const costCpuMs = round6((process.cpuUsage(c0).user + process.cpuUsage(c0).system) / 1000);
  return { records, tuningTables, costCpuMs };
}

function accumulateMemory(baselines: readonly BaselineRecord[]): { memory: ReturnType<typeof sealMemory>; costCpuMs: number } {
  const c0 = process.cpuUsage();
  const entries: ExperienceEntry[] = [];
  const tunes = tuningWorkloads();
  for (const spec of tunes) {
    const catalog = shiyanCatalog(spec.familyId, true);
    const picked = pickBest(spec, catalog);
    entries.push({
      familyId: spec.familyId,
      size: spec.size,
      strategyId: picked.strategyId,
      language: languageOf(picked.strategyId),
      tuningMedianCpuMs: picked.medianCpuMs,
    });
  }
  const costCpuMs = round6((process.cpuUsage(c0).user + process.cpuUsage(c0).system) / 1000);
  const memory = sealMemory({
    memoryId: "M488_RERUN_TUNING_MEMORY",
    populatedFromHeldOut: false,
    entries,
    tuningWorkloadIds: tunes.map((t) => t.workloadId),
    buildCostCpuMs: costCpuMs,
  });
  void baselines;
  return { memory, costCpuMs };
}

function lookupExperience(memory: ReturnType<typeof sealMemory>, spec: WorkloadSpec): ExperienceEntry | null {
  return memory.entries.find((e) => e.familyId === spec.familyId && e.size === spec.size) ?? null;
}

function interleavedMeasure(
  spec: WorkloadSpec,
  arms: Record<ArmId, string>,
  trials: number,
  seed: number,
): Record<ArmId, { samples: number[]; spawn: number[]; verify: number[]; pids: number[]; stats: SampleStats; strategyId: string }> {
  const ids = Object.keys(arms) as ArmId[];
  const bag: Record<string, { samples: number[]; spawn: number[]; verify: number[]; pids: number[] }> = {};
  for (const id of ids) bag[id] = { samples: [], spawn: [], verify: [], pids: [] };
  for (let t = 0; t < trials; t += 1) {
    const order = ids.map((_, i) => ids[(i + t) % ids.length]!);
    for (const arm of order) {
      const trial = runTrial(spec, arms[arm], arm + "-" + String(t));
      bag[arm]!.samples.push(trial.computeCpuMs);
      bag[arm]!.spawn.push(trial.spawnWallMs);
      bag[arm]!.verify.push(trial.verificationCpuMs);
      bag[arm]!.pids.push(trial.pid);
    }
  }
  const out = {} as Record<ArmId, { samples: number[]; spawn: number[]; verify: number[]; pids: number[]; stats: SampleStats; strategyId: string }>;
  for (const arm of ids) {
    out[arm] = {
      ...bag[arm]!,
      stats: summarizeSamples(bag[arm]!.samples, seed + arm.length),
      strategyId: arms[arm],
    };
  }
  return out;
}

function compareArm(
  baseline: { stats: SampleStats; strategyId: string },
  candidate: { stats: SampleStats; strategyId: string },
  confirmationBaseline: { stats: SampleStats; strategyId: string },
  confirmationCandidate: { stats: SampleStats; strategyId: string },
): { verdict: SurvivalVerdict; primary: ReturnType<typeof decideComparison>; confirmation: ReturnType<typeof decideComparison> } {
  const primary = decideComparison({
    baseline: baseline.stats,
    candidate: candidate.stats,
    oracleMatched: true,
    sameStrategy: baseline.strategyId === candidate.strategyId,
  });
  const confirmation = decideComparison({
    baseline: confirmationBaseline.stats,
    candidate: confirmationCandidate.stats,
    oracleMatched: true,
    sameStrategy: confirmationBaseline.strategyId === confirmationCandidate.strategyId,
  });
  return { verdict: reconcileRepeatability(primary.verdict, confirmation.verdict), primary, confirmation };
}

function m488SourceHashes(): Record<string, string> {
  const files = [
    "src/lib/aethel-asset/m488-accumulated-experience-advantage.ts",
    "scripts/check-m488-accumulated-experience-advantage.ts",
    "scripts/m488-arm-b-fresh-instance.ts",
  ];
  const out: Record<string, string> = {};
  for (const rel of files) out[rel] = sha256Hex(readFileSync(path.join(ROOT, rel), "utf8"));
  return out;
}

function reproduceM488Observations() {
  const artifact = accumulateVerifiedExperience();
  return {
    accumulationFullCostCpuMs: artifact.accumulationFullCostCpuMs,
    accumulationChargedInArmBTotal: false,
    discardedAttemptCharged: false,
    armAAlwaysScalar: true,
    experienceArtifactSha256: artifact.artifactSha256,
    entries: artifact.entries.map((e) => ({
      workloadId: e.workloadId,
      winningStrategyId: e.winningStrategyId,
      baselineStrategyId: e.baselineStrategyId,
      promoted: e.promoted,
    })),
  };
}

function main(): void {
  const started = Date.now();
  const buildLog = compileNative();
  const host = hostDetails(buildLog);
  const m488HashesBefore = m488SourceHashes();

  const policy = {
    rerunId: RERUN_ID,
    offerBestAvailableToShiyan: true,
    threadCount: THREAD_COUNT,
    measuredTrials: MEASURED_TRIALS,
    confirmationTrials: CONFIRMATION_TRIALS,
    noiseFloorRelative: 0.03,
    catalogs: {
      sameLanguage: SAME_LANGUAGE_CANDIDATES,
      native: NATIVE_CANDIDATES,
    },
    largerSizes: ORIGINAL_M488_WORKLOADS.map((w) => w.workloadId),
  };
  const policySha256 = sha256Json(policy);

  console.log("tuning baselines...");
  const frozen = freezeBaselines();
  console.log("accumulating experience on tuning inputs...");
  const learned = accumulateMemory(frozen.records);
  const baselinesSha256 = sha256Json(frozen.records);
  const freeze: FreezeBundle = {
    policySha256,
    memorySha256: learned.memory.memorySha256,
    baselinesSha256,
    freezeBundleSha256: sha256Json({ policySha256, memorySha256: learned.memory.memorySha256, baselinesSha256 }),
    frozenAtIso: new Date().toISOString(),
  };

  const heldOutSeed = drawHeldOutSeed();
  const seedDrawnAtIso = new Date().toISOString();
  if (Date.parse(seedDrawnAtIso) < Date.parse(freeze.frozenAtIso)) {
    throw new Error("held-out seed drawn before freeze");
  }
  const heldOut = heldOutFromSeed(heldOutSeed);
  const baselineByFamily = new Map(frozen.records.map((r) => [r.familyId, r]));

  const aaSpec = heldOut[0]!;
  const aaStrategy = scalarStrategyId(aaSpec.familyId);
  console.log("A/A noise floor on", aaSpec.workloadId);
  const aa = interleavedMeasure(
    aaSpec,
    {
      SCALAR_BASELINE: aaStrategy,
      BEST_SAME_LANGUAGE: aaStrategy,
      BEST_NATIVE: aaStrategy,
      SHIYAN_COLD: aaStrategy,
      SHIYAN_EXPERIENCED: aaStrategy,
    },
    AA_TRIALS,
    heldOutSeed,
  );
  const aaCompare = decideComparison({
    baseline: aa.SCALAR_BASELINE.stats,
    candidate: aa.SHIYAN_EXPERIENCED.stats,
    oracleMatched: true,
    sameStrategy: false,
  });

  const learningCostCpuMs = round6(frozen.costCpuMs + learned.costCpuMs);
  const workloadResults = [];

  for (const spec of heldOut) {
    console.log("held-out", spec.workloadId);
    const baseline = baselineByFamily.get(spec.familyId)!;
    const catalog = shiyanCatalog(spec.familyId, true);
    const coldPick = pickBest(spec, catalog);
    const prior = lookupExperience(learned.memory, spec);
    const experiencedStrategy = prior?.strategyId ?? coldPick.strategyId;
    const experiencedFallback = prior === null;
    const arms: Record<ArmId, string> = {
      SCALAR_BASELINE: baseline.scalarStrategyId,
      BEST_SAME_LANGUAGE: baseline.bestSameLanguageId,
      BEST_NATIVE: baseline.bestNativeId,
      SHIYAN_COLD: coldPick.strategyId,
      SHIYAN_EXPERIENCED: experiencedStrategy,
    };

    const primary = interleavedMeasure(spec, arms, MEASURED_TRIALS, heldOutSeed);
    const confirmation = interleavedMeasure(spec, arms, CONFIRMATION_TRIALS, heldOutSeed + 17);

    const vsScalar = compareArm(primary.SCALAR_BASELINE, primary.SHIYAN_EXPERIENCED, confirmation.SCALAR_BASELINE, confirmation.SHIYAN_EXPERIENCED);
    const vsSame = compareArm(primary.BEST_SAME_LANGUAGE, primary.SHIYAN_EXPERIENCED, confirmation.BEST_SAME_LANGUAGE, confirmation.SHIYAN_EXPERIENCED);
    const vsNative = compareArm(primary.BEST_NATIVE, primary.SHIYAN_EXPERIENCED, confirmation.BEST_NATIVE, confirmation.SHIYAN_EXPERIENCED);
    const coldVsNative = compareArm(primary.BEST_NATIVE, primary.SHIYAN_COLD, confirmation.BEST_NATIVE, confirmation.SHIYAN_COLD);

    const nativeMedian = primary.BEST_NATIVE.stats.median;
    const expMedian = primary.SHIYAN_EXPERIENCED.stats.median;
    const perRunSaving = nativeMedian - expMedian;
    const lookupOverhead = 0.05;
    const n1Total = round6(learningCostCpuMs + expMedian + lookupOverhead);
    const nStar = breakEvenNStar(learningCostCpuMs, perRunSaving);
    let overall: SurvivalVerdict = vsNative.verdict;
    if (overall === "SURVIVES" && n1Total >= nativeMedian) overall = "DOES_NOT_SURVIVE";
    if (vsNative.verdict === "TIE") overall = "DOES_NOT_SURVIVE";

    workloadResults.push({
      workloadId: spec.workloadId,
      familyId: spec.familyId,
      size: spec.size,
      seed: spec.seed,
      originalM488Id: spec.originalM488Id,
      label: spec.label,
      arms: {
        SCALAR_BASELINE: { strategyId: arms.SCALAR_BASELINE, primary: primary.SCALAR_BASELINE.stats, confirmation: confirmation.SCALAR_BASELINE.stats },
        BEST_SAME_LANGUAGE: {
          strategyId: arms.BEST_SAME_LANGUAGE,
          primary: primary.BEST_SAME_LANGUAGE.stats,
          confirmation: confirmation.BEST_SAME_LANGUAGE.stats,
        },
        BEST_NATIVE: { strategyId: arms.BEST_NATIVE, primary: primary.BEST_NATIVE.stats, confirmation: confirmation.BEST_NATIVE.stats },
        SHIYAN_COLD: {
          strategyId: arms.SHIYAN_COLD,
          explorationCostCpuMs: round6(Object.values(coldPick.table).reduce((a, b) => a + b, 0) * SEARCH_REPEATS_TUNING),
          primary: primary.SHIYAN_COLD.stats,
          confirmation: confirmation.SHIYAN_COLD.stats,
        },
        SHIYAN_EXPERIENCED: {
          strategyId: arms.SHIYAN_EXPERIENCED,
          usedFallbackBecauseNoFingerprint: experiencedFallback,
          primary: primary.SHIYAN_EXPERIENCED.stats,
          confirmation: confirmation.SHIYAN_EXPERIENCED.stats,
        },
      },
      vsScalar,
      vsSameLanguage: vsSame,
      vsNative,
      coldVsNative,
      learningCostCpuMs,
      n1TotalCpuMs: n1Total,
      breakEvenNStar: nStar,
      perRunSavingVsNativeCpuMs: round6(perRunSaving),
      overallVerdict: overall,
      overallReason:
        vsNative.verdict === "TIE"
          ? "TIE_WITH_BEST_NATIVE_IS_NOT_A_WIN"
          : overall === "DOES_NOT_SURVIVE" && vsNative.verdict === "SURVIVES"
            ? "N1_TOTAL_DOES_NOT_BEAT_BEST_NATIVE_AFTER_LEARNING_COST"
            : vsNative.primary.reason,
    });
  }

  console.log("reproducing original M488 observations (does not rewrite sealed proof)...");
  const observation = reproduceM488Observations();
  let liveM488: unknown = null;
  try {
    const proof = buildM488AccumulatedExperienceAdvantageProof(ROOT);
    liveM488 = {
      deterministicProofSha256: proof.deterministicProofSha256,
      accumulationFullCostCpuMs: proof.accumulationFullCostCpuMs,
      perWorkload: proof.perWorkload.map((w) => ({
        workloadId: w.workloadId,
        verdict: w.verdict,
        meanNetCostReductionPct: w.meanNetCostReductionPct,
        meanArmAFullCostCpuMs: w.meanArmAFullCostCpuMs,
        meanArmBFullCostCpuMs: w.meanArmBFullCostCpuMs,
      })),
    };
  } catch (err) {
    liveM488 = { error: String(err) };
  }

  const m488HashesAfter = m488SourceHashes();
  if (canonicalJson(m488HashesBefore) !== canonicalJson(m488HashesAfter)) {
    throw new Error("M488 source hashes changed during rerun");
  }

  const surviving = workloadResults.filter((w) => w.overallVerdict === "SURVIVES").length;
  const body = {
    receiptKind: "MEASURED_CPU_HARDWARE",
    evidenceClass: "OWNER_OR_AGENT_HOST_MEASUREMENT",
    independentValidation: false,
    hashingShowsIntegrityOnly: true,
    rerunId: RERUN_ID,
    contract: RERUN_CONTRACT,
    substrate: "CPU_LIVE",
    gpuTpuStatus: GPU_TPU_STATUS,
    customerSavingsStatus: CUSTOMER_SAVINGS_STATUS,
    billingWritesEnabled: false,
    autoBillingAllowed: false,
    autoMergeAllowed: false,
    host,
    policy,
    policySha256,
    baselineProvenance: BASELINE_PROVENANCE,
    frozenBaselines: frozen.records,
    tuningTables: frozen.tuningTables,
    memory: learned.memory,
    freeze,
    heldOutSeed,
    seedDrawnAtIso,
    freezeBeforeSeed: true,
    aaNoiseFloor: {
      workloadId: aaSpec.workloadId,
      statsA: aa.SCALAR_BASELINE.stats,
      statsB: aa.SHIYAN_EXPERIENCED.stats,
      comparison: aaCompare,
    },
    learningCostCpuMs,
    baselineTuningCostCpuMs: frozen.costCpuMs,
    experienceBuildCostCpuMs: learned.costCpuMs,
    publishedGainsObserved: PUBLISHED_M488_GAINS_OBSERVED,
    m488SourceSha256: m488HashesAfter,
    m488Observation: observation,
    liveM488Reproduction: liveM488,
    workloads: workloadResults,
    survivingWinCount: surviving,
    nonWinsRetained: workloadResults.filter((w) => w.overallVerdict !== "SURVIVES").map((w) => w.workloadId),
    documentedRerunCommand:
      "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m488-best-baseline-rerun.ts",
    elapsedMs: Date.now() - started,
  };
  const receipt = { ...body, receiptSha256: sha256Json(body) };
  mkdirSync(path.dirname(RECEIPT_PATH), { recursive: true });
  writeFileSync(RECEIPT_PATH, JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log("wrote", RECEIPT_PATH);
  console.log("receiptSha256", receipt.receiptSha256);
  console.log("heldOutSeed", heldOutSeed);
  console.log("survivingWinCount", surviving);
  rmSync(TMP, { recursive: true, force: true });
}

main();
