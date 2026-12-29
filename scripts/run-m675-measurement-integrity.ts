#!/usr/bin/env npx tsx
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  M675_BOUNDARY,
  M675_MILESTONE,
  M675_PROTOCOL_SHA256,
  M675_RETEST_THRESHOLDS,
  M675_VALIDATION_THRESHOLDS,
  type M675RetestVerdict,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import {
  calibrateNoiseFloorFromAA,
  flagUnexplainedSlowOutliers,
  mean,
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  quantile,
  reanalyzeM670AndM676Offline,
  runArbitraryCommandTrial,
  runPairedCommandComparison,
  startContinuousSampler,
  waitForQuietHost,
  type ArbitraryCommandSpec,
  type M675Part1ValidationReceipt,
  type M675Part2RetestReceipt,
  type M675Receipt,
  type M675RetestTrialRecord,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  evaluateBaselinesAndModel,
  loadM676Receipt,
  type M676ConfigAggregate,
} from "../src/lib/autonomous-heterogeneous-compute/m676-waste-model";

const ROOT = process.cwd();

interface ProtocolJson {
  readonly part1Validation: {
    readonly calibrationPairs: number;
    readonly aaTestComparisons: number;
    readonly aaPairsPerComparison: number;
    readonly aaBaseSeed: number;
    readonly injectedSlowdownComparisons: number;
    readonly injectedSlowdownPairsPerComparison: number;
    readonly injectedSlowdownPct: number;
    readonly injectedSlowdownBaseSeed: number;
    readonly injectedSpeedupComparisonSeed: number;
    readonly injectedLoadTrials: number;
    readonly cleanControlTrials: number;
  };
  readonly part2M676Retest: {
    readonly warmupRequestsPerServer: number;
    readonly measuredRepeatsPerConfig: number;
    readonly maxRerunsPerDisturbedRepeat: number;
    readonly hostCoresForModelFormula: number;
    readonly heldOutConfigs: ReadonlyArray<{
      readonly configId: string;
      readonly modelId: string;
      readonly task: "short_qa" | "medium_extract" | "long_context_short_ans";
      readonly threads: number;
      readonly batch: number;
      readonly ubatch: number;
      readonly workers: number;
    }>;
  };
}

const TASKS: Record<
  "short_qa" | "medium_extract" | "long_context_short_ans",
  { readonly prompt: string; readonly maxTokens: number; readonly requiredSubstrings: ReadonlyArray<string> }
> = {
  short_qa: {
    prompt:
      "Record: Flight Meridian 418 departs Gate C14 at 09:20 for Denver.\n" +
      "Question: Which gate does Flight Meridian 418 depart from? Answer in one short sentence.",
    maxTokens: 32,
    requiredSubstrings: ["c14"],
  },
  medium_extract: {
    prompt:
      "Read the deployment report and answer the question in one or two short sentences.\n\n" +
      "Report: On Tuesday morning, Service Atlas deployed build 7412 to region us-west-2 " +
      "across 16 worker nodes. Steady-state memory remained at 640 MiB and p99 request " +
      "latency dropped from 84 ms to 52 ms after the cache warm-up completed. The on-call " +
      "engineer overseeing the rollout was Priya Nair.\n\n" +
      "Question: What build number was deployed and who was the on-call engineer?",
    maxTokens: 48,
    requiredSubstrings: ["7412", "priya nair"],
  },
  long_context_short_ans: {
    prompt:
      "Read the three operations sections and answer the final question in one sentence.\n\n" +
      "Section 1 - Cooling & Power: Facility West-3 maintained supply air temperature at 21.4 C " +
      "across aisles A through F during the Tuesday maintenance window. Chilled water valves were " +
      "rebalanced on row four to eliminate hot spots near top-of-rack exhaust fans. Backup generator " +
      "transfer switches completed quarterly self-checks with zero voltage sags across feeds A and B.\n\n" +
      "Section 2 - Observability: Trace sampling was adjusted from 5 percent to 10 percent for " +
      "checkout endpoints while keeping log retention at 30 days. Alert noise fell by 38 percent " +
      "after duplicate threshold rules were consolidated across the telemetry pipeline. Synthetic " +
      "probes confirmed sub-25 ms median response times across all regional gateways.\n\n" +
      "Section 3 - Compliance Filing: Compliance officer Mei-Ling Zhou submitted annual certificate " +
      "CERT-2915 to the regional registry ahead of the October deadline. All encrypted backup drills " +
      "restored cleanly within the 45-minute target window and passed checksum audits.\n\n" +
      "Question: What certificate number was submitted in Section 3? Answer in one sentence.",
    maxTokens: 36,
    requiredSubstrings: ["cert-2915"],
  },
};

function r2(v: number): number {
  return Math.round(v * 100) / 100;
}

function r4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function getHeadCommit(): string {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
}

function makeCpuWorkloadSpec(
  id: string,
  iterations: number
): ArbitraryCommandSpec {
  // Deterministic ~180-220ms CPU workload printing a verifiable checksum
  const script = `let s=0;for(let i=1;i<=${iterations};i++){s=(s+((i*2654435761)>>>0))>>>0;}console.log("SHIYAN_OK:"+s);`;
  return {
    id,
    command: process.execPath,
    args: ["-e", script],
    allocatedCores: 1,
    cacheState: "NEW_INPUT",
    lifecyclePhase: "STEADY_STATE",
    outputChecker: { type: "stdout_contains", substrings: ["SHIYAN_OK:"] },
  };
}

function spawnExternalLoadBurners(count: number, coresSpec: string): ChildProcess[] {
  const procs: ChildProcess[] = [];
  const burnScript = "let x=1;while(true){x=(x*1664525+1013904223)>>>0;}";
  for (let i = 0; i < count; i++) {
    const p = spawn("taskset", ["-c", coresSpec, process.execPath, "-e", burnScript], {
      stdio: "ignore",
    });
    procs.push(p);
  }
  return procs;
}

function stopProcs(procs: ReadonlyArray<ChildProcess>): void {
  for (const p of procs) {
    try {
      p.kill("SIGKILL");
    } catch {
      // ignore
    }
  }
}

async function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => {
        if (addr && typeof addr === "object") resolve(addr.port);
        else reject(new Error("failed to allocate free port"));
      });
    });
    srv.on("error", reject);
  });
}

async function httpGetStatus(port: number, urlPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: urlPath, timeout: 500 }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
  });
}

interface CompletionResponse {
  readonly content: string;
  readonly promptMs: number;
  readonly predictedMs: number;
  readonly promptTokens: number;
  readonly predictedTokens: number;
  readonly cacheTokens: number;
  readonly wallMs: number;
}

async function postCompletion(
  port: number,
  prompt: string,
  maxTokens: number
): Promise<CompletionResponse> {
  const payload = JSON.stringify({
    prompt,
    n_predict: maxTokens,
    temperature: 0.0,
    seed: 42,
    cache_prompt: false,
  });
  const t0 = performance.now();
  const body = await new Promise<string>((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: "/completion",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
        timeout: 120_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("completion timeout"));
    });
    req.write(payload);
    req.end();
  });
  const wallMs = performance.now() - t0;
  const parsed = JSON.parse(body) as {
    content?: string;
    timings?: {
      prompt_ms?: number;
      predicted_ms?: number;
      prompt_n?: number;
      predicted_n?: number;
      cache_n?: number;
    };
  };
  const tm = parsed.timings ?? {};
  return {
    content: parsed.content ?? "",
    promptMs: Number(tm.prompt_ms ?? 0),
    predictedMs: Number(tm.predicted_ms ?? 0),
    promptTokens: Number(tm.prompt_n ?? 0),
    predictedTokens: Number(tm.predicted_n ?? 0),
    cacheTokens: Number(tm.cache_n ?? 0),
    wallMs,
  };
}

interface ServerInstance {
  readonly proc: ChildProcess;
  readonly port: number;
  readonly pid: number;
  readonly loadMs: number;
}

async function startLlamaServer(
  binPath: string,
  libDir: string,
  modelPath: string,
  threads: number,
  batch: number,
  ubatch: number,
  coresSpec: string
): Promise<ServerInstance> {
  const port = await getFreePort();
  const baseArgs = [
    "-m",
    modelPath,
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "-ngl",
    "0",
    "-c",
    "2048",
    "--log-disable",
    "-t",
    String(threads),
    "-tb",
    String(threads),
    "-b",
    String(batch),
    "-ub",
    String(ubatch),
    "-fa",
    "auto",
    "-np",
    "1",
    "--load-mode",
    "mmap",
    "--no-cache-prompt",
  ];
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    LD_LIBRARY_PATH: libDir + (process.env.LD_LIBRARY_PATH ? ":" + process.env.LD_LIBRARY_PATH : ""),
  };
  const t0 = performance.now();
  const proc = spawn("taskset", ["-c", coresSpec, binPath, ...baseArgs], {
    env,
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errBuf = "";
  proc.stderr?.on("data", (d: Buffer) => {
    errBuf += d.toString("utf8");
  });
  while (true) {
    if (proc.exitCode !== null) {
      throw new Error(`llama-server exited rc=${proc.exitCode}: ${errBuf.slice(-300)}`);
    }
    try {
      const st = await httpGetStatus(port, "/health");
      if (st === 200) {
        return {
          proc,
          port,
          pid: proc.pid!,
          loadMs: performance.now() - t0,
        };
      }
    } catch {
      // keep waiting
    }
    if (performance.now() - t0 > 60_000) {
      proc.kill("SIGKILL");
      throw new Error("llama-server health timeout");
    }
    await sleepMs(20);
  }
}

async function stopLlamaServer(srv: ServerInstance): Promise<void> {
  try {
    srv.proc.kill("SIGTERM");
    await sleepMs(100);
    if (srv.proc.exitCode === null) srv.proc.kill("SIGKILL");
  } catch {
    // ignore
  }
}

async function main(): Promise<void> {
  const tAll0 = performance.now();
  const protocolPath = path.join(
    ROOT,
    "src/lib/autonomous-heterogeneous-compute/receipts/m675-measurement-integrity-protocol.json"
  );
  const protocol = JSON.parse(readFileSync(protocolPath, "utf8")) as ProtocolJson;
  const computedProtoHash = sha256Canonical(protocol);
  if (computedProtoHash !== M675_PROTOCOL_SHA256) {
    throw new Error(`Protocol SHA mismatch: ${computedProtoHash} !== ${M675_PROTOCOL_SHA256}`);
  }

  const protocolFreezeCommit = getHeadCommit();
  const corePlan = planCoreReservation(os.cpus().length);
  const harnessPinned = pinCurrentHarnessToCores(corePlan);
  console.log("M675 start:", { protocolFreezeCommit, corePlan, harnessPinned });

  // =========================================================================
  // PART 1: Validation of Measurement Integrity Core
  // =========================================================================
  const baseIters = 110_000_000; // ~180-220ms on Xeon
  const slowIters = Math.round(baseIters * (1 + protocol.part1Validation.injectedSlowdownPct / 100));
  const specBaseA = makeCpuWorkloadSpec("cpu_base_a", baseIters);
  const specBaseB = makeCpuWorkloadSpec("cpu_base_b", baseIters);
  const specSlowB = makeCpuWorkloadSpec("cpu_slow_b_plus15pct", slowIters);

  const allSamplerOverheads: number[] = [];
  const collectOverheads = (attempts: ReadonlyArray<{ trialA: { interference: { samplerOverheadPct: number } }; trialB: { interference: { samplerOverheadPct: number } } }>) => {
    for (const a of attempts) {
      allSamplerOverheads.push(a.trialA.interference.samplerOverheadPct);
      allSamplerOverheads.push(a.trialB.interference.samplerOverheadPct);
    }
  };

  console.log("Part 1.1: A/A noise floor calibration...");
  const calRun = await runPairedCommandComparison(specBaseA, specBaseB, {
    comparisonId: "m675_aa_calibration",
    pairs: protocol.part1Validation.calibrationPairs,
    seed: protocol.part1Validation.aaBaseSeed - 1,
    noiseFloorPct: M675_VALIDATION_THRESHOLDS.minNoiseFloorPct,
    corePlan,
    waitForQuiet: true,
  });
  collectOverheads(calRun.attempts);
  const calDiffs = calRun.attempts
    .filter((a) => !a.excluded)
    .map((a) => ((a.trialB.wallMs - a.trialA.wallMs) / Math.max(1e-6, a.trialA.wallMs)) * 100);
  const { noiseFloorPct, ciHalfWidthPct } = calibrateNoiseFloorFromAA(calDiffs, 675001);
  console.log("Calibrated noiseFloorPct:", noiseFloorPct, "ciHalfWidthPct:", ciHalfWidthPct);

  console.log("Part 1.2: 10 A/A false-win tests...");
  const aaRows: Array<{
    comparisonId: string;
    seed: number;
    cleanPairs: number;
    excludedAttempts: number;
    rerunAttempts: number;
    medianDiffPct: number;
    ciLowPct: number;
    ciHighPct: number;
    verdict: "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";
  }> = [];
  for (let i = 0; i < protocol.part1Validation.aaTestComparisons; i++) {
    const seed = protocol.part1Validation.aaBaseSeed + i;
    const res = await runPairedCommandComparison(specBaseA, specBaseB, {
      comparisonId: `m675_aa_${i + 1}`,
      pairs: protocol.part1Validation.aaPairsPerComparison,
      seed,
      noiseFloorPct,
      corePlan,
      waitForQuiet: true,
    });
    collectOverheads(res.attempts);
    aaRows.push({
      comparisonId: res.comparisonId,
      seed,
      cleanPairs: res.cleanPairs,
      excludedAttempts: res.excludedAttempts,
      rerunAttempts: res.rerunAttempts,
      medianDiffPct: res.latencyBootstrap.median,
      ciLowPct: res.latencyBootstrap.ciLow,
      ciHighPct: res.latencyBootstrap.ciHigh,
      verdict: res.verdict,
    });
  }
  const aaFalseWins = aaRows.filter((r) => r.verdict === "BETTER" || r.verdict === "WORSE").length;
  const aaFalseWinRate = r4(aaFalseWins / aaRows.length);
  const aaCleanSurvivalRate = r4(
    aaRows.filter((r) => r.verdict !== "INCONCLUSIVE").length / aaRows.length
  );
  const aaPassed =
    aaFalseWinRate <= M675_VALIDATION_THRESHOLDS.maxAaFalseWinRate &&
    aaCleanSurvivalRate >= M675_VALIDATION_THRESHOLDS.minAaCleanSurvivalRate;

  console.log("Part 1.3: 5 injected +15% slowdown & 1 -15% speedup tests...");
  const slowdownRows: Array<{
    comparisonId: string;
    seed: number;
    cleanPairs: number;
    excludedAttempts: number;
    rerunAttempts: number;
    medianDiffPct: number;
    ciLowPct: number;
    ciHighPct: number;
    allOutputChecksPassed: boolean;
    verdict: "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";
  }> = [];
  for (let i = 0; i < protocol.part1Validation.injectedSlowdownComparisons; i++) {
    const seed = protocol.part1Validation.injectedSlowdownBaseSeed + i;
    const res = await runPairedCommandComparison(specBaseA, specSlowB, {
      comparisonId: `m675_slowdown_${i + 1}`,
      pairs: protocol.part1Validation.injectedSlowdownPairsPerComparison,
      seed,
      noiseFloorPct,
      corePlan,
      waitForQuiet: true,
    });
    collectOverheads(res.attempts);
    slowdownRows.push({
      comparisonId: res.comparisonId,
      seed,
      cleanPairs: res.cleanPairs,
      excludedAttempts: res.excludedAttempts,
      rerunAttempts: res.rerunAttempts,
      medianDiffPct: res.latencyBootstrap.median,
      ciLowPct: res.latencyBootstrap.ciLow,
      ciHighPct: res.latencyBootstrap.ciHigh,
      allOutputChecksPassed: res.allOutputChecksPassed,
      verdict: res.verdict,
    });
  }
  const speedupRes = await runPairedCommandComparison(specSlowB, specBaseA, {
    comparisonId: "m675_speedup_minus15pct",
    pairs: protocol.part1Validation.injectedSlowdownPairsPerComparison,
    seed: protocol.part1Validation.injectedSpeedupComparisonSeed,
    noiseFloorPct,
    corePlan,
    waitForQuiet: true,
  });
  collectOverheads(speedupRes.attempts);

  const injectedSlowdownDetected = slowdownRows.filter((r) => r.verdict === "WORSE").length;
  const injectedSlowdownDetectionRate = r4(injectedSlowdownDetected / slowdownRows.length);
  const injectedSlowdownPassed =
    injectedSlowdownDetectionRate >= M675_VALIDATION_THRESHOLDS.minSlowdownDetectionRate &&
    speedupRes.verdict === "BETTER";

  console.log("Part 1.4: Injected background load flagging vs clean control...");
  let injectedLoadFlagged = 0;
  const burners = spawnExternalLoadBurners(3, corePlan.trialCoresSpec);
  try {
    await sleepMs(250);
    for (let i = 0; i < protocol.part1Validation.injectedLoadTrials; i++) {
      const t = await runArbitraryCommandTrial(specBaseA, { corePlan, waitForQuiet: false });
      allSamplerOverheads.push(t.interference.samplerOverheadPct);
      if (t.interference.disturbed) injectedLoadFlagged += 1;
    }
  } finally {
    stopProcs(burners);
  }
  await sleepMs(400);
  await waitForQuietHost();

  let cleanControlFalseFlagged = 0;
  for (let i = 0; i < protocol.part1Validation.cleanControlTrials; i++) {
    const t = await runArbitraryCommandTrial(specBaseA, { corePlan, waitForQuiet: true });
    allSamplerOverheads.push(t.interference.samplerOverheadPct);
    if (t.interference.disturbed) cleanControlFalseFlagged += 1;
  }

  const injectedLoadFlagRate = r4(injectedLoadFlagged / protocol.part1Validation.injectedLoadTrials);
  const cleanControlFalseFlagRate = r4(
    cleanControlFalseFlagged / protocol.part1Validation.cleanControlTrials
  );
  const injectedLoadPassed =
    injectedLoadFlagRate >= M675_VALIDATION_THRESHOLDS.minInjectedLoadFlagRate &&
    cleanControlFalseFlagRate <= M675_VALIDATION_THRESHOLDS.maxCleanControlFalseFlagRate;

  const medianSamplerOverheadPct = r4(median(allSamplerOverheads));
  const p95SamplerOverheadPct = r4(quantile(allSamplerOverheads, 0.95));
  const samplerOverheadPassed =
    medianSamplerOverheadPct <= M675_VALIDATION_THRESHOLDS.maxMedianSamplerOverheadPct;

  const part1Validation: M675Part1ValidationReceipt = {
    calibrationNoiseFloorPct: noiseFloorPct,
    calibrationCiHalfWidthPct: ciHalfWidthPct,
    aaComparisonsRun: aaRows.length,
    aaFalseWins,
    aaFalseWinRate,
    aaCleanSurvivalRate,
    aaPassed,
    injectedSlowdownComparisonsRun: slowdownRows.length,
    injectedSlowdownDetected,
    injectedSlowdownDetectionRate,
    injectedSpeedupVerdict: speedupRes.verdict,
    injectedSlowdownPassed,
    injectedLoadTrialsRun: protocol.part1Validation.injectedLoadTrials,
    injectedLoadFlagged,
    injectedLoadFlagRate,
    cleanControlTrialsRun: protocol.part1Validation.cleanControlTrials,
    cleanControlFalseFlagged,
    cleanControlFalseFlagRate,
    injectedLoadPassed,
    medianSamplerOverheadPct,
    p95SamplerOverheadPct,
    samplerOverheadPassed,
    overallValidationPassed:
      aaPassed && injectedSlowdownPassed && injectedLoadPassed && samplerOverheadPassed,
    aaSummaryRows: aaRows,
    slowdownSummaryRows: slowdownRows,
  };
  console.log("Part 1 summary:", {
    noiseFloorPct,
    aaFalseWinRate,
    injectedSlowdownDetectionRate,
    injectedSpeedupVerdict: speedupRes.verdict,
    injectedLoadFlagRate,
    cleanControlFalseFlagRate,
    medianSamplerOverheadPct,
    overallValidationPassed: part1Validation.overallValidationPassed,
  });

  // =========================================================================
  // PART 2: Single Retest of M676 Multiscale Waste Model (Unchanged Code/Params)
  // =========================================================================
  console.log("Part 2: Retesting M676 multiscale waste model on 8 new held-out configs...");
  const m676Receipt = loadM676Receipt(ROOT);
  const runnerDir = path.join(ROOT, "hw/llama-cpu-inference-runner");
  const cacheDir = path.join(runnerDir, ".cache");
  const llamaBin = path.join(cacheDir, "bin/llama-server");
  const llamaLibDir = path.join(cacheDir, "llama.cpp-b13735/build/bin");
  const pins = JSON.parse(readFileSync(path.join(runnerDir, "PINS.json"), "utf8")) as {
    models: ReadonlyArray<{ id: string; file: string }>;
  };
  const modelMap = new Map<string, string>();
  const modelBytesMap = new Map<string, number>();
  for (const m of pins.models) {
    const p = path.join(cacheDir, "models", m.file);
    if (existsSync(p)) {
      modelMap.set(m.id, p);
      modelBytesMap.set(m.id, statSync(p).size);
    }
  }

  const rawTrials: M675RetestTrialRecord[] = [];
  const excludedAttemptDetails: Array<{
    configId: string;
    repeatIndex: number;
    attemptIndex: number;
    reasons: ReadonlyArray<string>;
  }> = [];
  const heldOutAggregates: M676ConfigAggregate[] = [];

  for (const cfg of protocol.part2M676Retest.heldOutConfigs) {
    const modelPath = modelMap.get(cfg.modelId);
    const modelBytes = modelBytesMap.get(cfg.modelId) ?? 0;
    if (!modelPath) throw new Error(`Missing model file for ${cfg.modelId}`);
    const taskSpec = TASKS[cfg.task];
    console.log(`  Config ${cfg.configId} (${cfg.modelId}, ${cfg.task}, t=${cfg.threads}, b=${cfg.batch}, w=${cfg.workers})...`);

    const servers: ServerInstance[] = [];
    try {
      for (let w = 0; w < cfg.workers; w++) {
        const srv = await startLlamaServer(
          llamaBin,
          llamaLibDir,
          modelPath,
          cfg.threads,
          cfg.batch,
          cfg.ubatch,
          corePlan.trialCoresSpec
        );
        servers.push(srv);
      }

      // Unmeasured warmup (FIRST_RUN separated from STEADY_STATE)
      for (let wu = 0; wu < protocol.part2M676Retest.warmupRequestsPerServer; wu++) {
        await Promise.all(
          servers.map((s) => postCompletion(s.port, taskSpec.prompt, taskSpec.maxTokens))
        );
      }

      const configCleanTrials: M675RetestTrialRecord[] = [];
      for (let rep = 0; rep < protocol.part2M676Retest.measuredRepeatsPerConfig; rep++) {
        for (
          let attempt = 0;
          attempt <= protocol.part2M676Retest.maxRerunsPerDisturbedRepeat;
          attempt++
        ) {
          await waitForQuietHost(servers.map((s) => s.pid));
          const sampler = startContinuousSampler(
            servers.map((s) => s.pid)
          );
          const t0 = performance.now();
          const responses = await Promise.all(
            servers.map((s) => postCompletion(s.port, taskSpec.prompt, taskSpec.maxTokens))
          );
          const wallMs = r4(performance.now() - t0);
          const sampled = sampler.stopAndSummarize(wallMs);

          const maxWorkerWallMs = Math.max(...responses.map((r) => r.wallMs));
          const promptMs = r4(mean(responses.map((r) => r.promptMs)));
          const generationMs = r4(mean(responses.map((r) => r.predictedMs)));
          const coordinationSyncMs = r4(Math.max(0, wallMs - (promptMs + generationMs)));
          const promptTokens = Math.round(mean(responses.map((r) => r.promptTokens)));
          const genTokens = Math.round(mean(responses.map((r) => r.predictedTokens)));
          const cacheTokens = Math.round(mean(responses.map((r) => r.cacheTokens)));
          const qualityPassAllWorkers = responses.every((r) =>
            taskSpec.requiredSubstrings.every((sub) =>
              r.content.toLowerCase().includes(sub.toLowerCase())
            )
          );
          const totalCpuMs = r4(sampled.trialCpuUserMs + sampled.trialCpuSysMs);
          const excluded = sampled.interference.disturbed;
          const exclusionReasons = sampled.interference.disturbanceReasons;

          const rec: M675RetestTrialRecord = {
            configId: cfg.configId,
            modelId: cfg.modelId,
            task: cfg.task,
            threads: cfg.threads,
            batch: cfg.batch,
            workers: cfg.workers,
            repeatIndex: rep,
            attemptIndex: attempt,
            cacheState: "NEW_INPUT",
            lifecyclePhase: "STEADY_STATE",
            wallMs,
            promptMs,
            generationMs,
            coordinationSyncMs,
            promptTokens,
            genTokens,
            cacheTokens,
            totalCpuMs,
            peakRssKbTotal: sampled.trialPeakRssKb,
            qualityPassAllWorkers,
            excluded,
            exclusionReasons,
            unexplainedSlowOutlier: false,
            interference: sampled.interference,
          };
          rawTrials.push(rec);

          if (excluded) {
            excludedAttemptDetails.push({
              configId: cfg.configId,
              repeatIndex: rep,
              attemptIndex: attempt,
              reasons: exclusionReasons,
            });
          } else {
            configCleanTrials.push(rec);
            break;
          }
          void maxWorkerWallMs;
        }
      }

      if (configCleanTrials.length > 0) {
        const flags = flagUnexplainedSlowOutliers(configCleanTrials.map((t) => t.wallMs));
        configCleanTrials.forEach((t, idx) => {
          if (flags[idx]) {
            const rawIdx = rawTrials.indexOf(t);
            if (rawIdx >= 0) {
              rawTrials[rawIdx] = { ...t, unexplainedSlowOutlier: true };
            }
          }
        });
        const wallMed = median(configCleanTrials.map((t) => t.wallMs));
        const promptMed = median(configCleanTrials.map((t) => t.promptMs));
        const genMed = median(configCleanTrials.map((t) => t.generationMs));
        const coordMed = median(configCleanTrials.map((t) => t.coordinationSyncMs));
        const cpuMed = median(configCleanTrials.map((t) => t.totalCpuMs));
        const allocCoreMs = wallMed * cfg.threads * cfg.workers;
        const idleCoreMs = Math.max(0, allocCoreMs - cpuMed);
        const dominantPhase =
          promptMed >= genMed && promptMed >= coordMed
            ? "PROMPT"
            : genMed >= promptMed && genMed >= coordMed
              ? "GENERATION"
              : "COORDINATION";

        heldOutAggregates.push({
          split: "held_out",
          configId: cfg.configId,
          modelId: cfg.modelId,
          modelMB: r4(modelBytes / (1024 * 1024)),
          task: cfg.task,
          threads: cfg.threads,
          batch: cfg.batch,
          workers: cfg.workers,
          cleanTrials: configCleanTrials.length,
          totalTrials: rawTrials.filter((t) => t.configId === cfg.configId).length,
          promptTokens: Math.round(median(configCleanTrials.map((t) => t.promptTokens))),
          genTokens: Math.round(median(configCleanTrials.map((t) => t.genTokens))),
          startupLoadMs: r4(mean(servers.map((s) => s.loadMs))),
          wallMs: r4(wallMed),
          promptMs: r4(promptMed),
          generationMs: r4(genMed),
          coordinationSyncMs: r4(coordMed),
          totalCpuMs: r4(cpuMed),
          allocatedCoreMs: r4(allocCoreMs),
          idleStarvedCoreMs: r4(idleCoreMs),
          idleCoreShare: r4(allocCoreMs > 0 ? idleCoreMs / allocCoreMs : 0),
          peakRssKbTotal: Math.round(median(configCleanTrials.map((t) => t.peakRssKbTotal))),
          dominantPhase,
          qualityPassAllClean: configCleanTrials.every((t) => t.qualityPassAllWorkers),
        });
      }
    } finally {
      await Promise.all(servers.map((s) => stopLlamaServer(s)));
    }
  }

  // Evaluate with M676's EXACT unchanged fitAggregates and fittedParameters (NO REFIT!)
  const evaluation = evaluateBaselinesAndModel(
    m676Receipt.cpuLiveScaleBreakdown.fitAggregates,
    heldOutAggregates,
    m676Receipt.fittedParameters,
    protocol.part2M676Retest.hostCoresForModelFormula
  );

  const configsRequested = protocol.part2M676Retest.heldOutConfigs.length;
  const cleanConfigs = heldOutAggregates.length;
  const cleanConfigSurvivalRate = r4(cleanConfigs / configsRequested);
  const improvementOverPlainRooflinePctPts = r4(
    evaluation.plainRooflineBaseline.wallMapePct - evaluation.multiscale.wallMapePct
  );
  const improvementOverConstantSharePctPts = r4(
    evaluation.constantShareBaseline.wallMapePct - evaluation.multiscale.wallMapePct
  );

  const cleanSurvivalPassed =
    cleanConfigSurvivalRate >= M675_RETEST_THRESHOLDS.minCleanConfigSurvivalRate;
  const heldOutWallMapePassed =
    evaluation.multiscale.wallMapePct <= M675_RETEST_THRESHOLDS.maxHeldOutWallMapePct;
  const beatsPlainRooflineBy5PtsPassed =
    improvementOverPlainRooflinePctPts >=
    M675_RETEST_THRESHOLDS.minImprovementOverPlainRooflinePctPts;
  const beatsConstantShareBy5PtsPassed =
    improvementOverConstantSharePctPts >=
    M675_RETEST_THRESHOLDS.minImprovementOverConstantSharePctPts;
  const heldOutPhaseMeanMapePassed =
    evaluation.multiscale.phaseMeanMapePct <= M675_RETEST_THRESHOLDS.maxHeldOutPhaseMeanMapePct;
  const dominantPhaseAccuracyPassed =
    evaluation.multiscale.dominantPhaseAccuracy >= M675_RETEST_THRESHOLDS.minDominantPhaseAccuracy;

  let overallRetestVerdict: M675RetestVerdict;
  if (!cleanSurvivalPassed) {
    overallRetestVerdict = "INCONCLUSIVE";
  } else if (
    heldOutWallMapePassed &&
    beatsPlainRooflineBy5PtsPassed &&
    beatsConstantShareBy5PtsPassed &&
    heldOutPhaseMeanMapePassed &&
    dominantPhaseAccuracyPassed
  ) {
    overallRetestVerdict = "VALIDATED_THIS_CPU_ONLY";
  } else {
    overallRetestVerdict = "NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE";
  }

  const m677DefaultModel =
    overallRetestVerdict === "VALIDATED_THIS_CPU_ONLY"
      ? "M676_MULTISCALE_WASTE_MODEL"
      : "PLAIN_ROOFLINE";

  const part2M676Retest: M675Part2RetestReceipt = {
    modelCodeUnchangedFromM676: true,
    parametersUnchangedFromM676: m676Receipt.fittedParameters,
    cacheState: "NEW_INPUT",
    lifecyclePhase: "STEADY_STATE",
    configsRequested,
    cleanConfigs,
    cleanConfigSurvivalRate,
    totalAttempts: rawTrials.length,
    excludedAttempts: excludedAttemptDetails.length,
    rerunAttempts: rawTrials.filter((t) => t.attemptIndex > 0).length,
    excludedAttemptDetails,
    heldOutAggregates,
    rawTrials,
    evaluation,
    thresholdVerdicts: {
      cleanSurvivalPassed,
      heldOutWallMapePassed,
      beatsPlainRooflineBy5PtsPassed,
      beatsConstantShareBy5PtsPassed,
      heldOutPhaseMeanMapePassed,
      dominantPhaseAccuracyPassed,
      improvementOverPlainRooflinePctPts,
      improvementOverConstantSharePctPts,
      overallRetestVerdict,
      m677DefaultModel,
    },
  };

  // =========================================================================
  // Offline Re-analysis of M670 and M676
  // =========================================================================
  const m670Receipt = JSON.parse(
    readFileSync(
      path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"),
      "utf8"
    )
  ) as { contaminatedBlocks?: ReadonlyArray<unknown>; heldOutCases?: ReadonlyArray<{ modelId: string; status?: string; verdict?: string; contaminated?: boolean }> };
  const offlineReanalysis = reanalyzeM670AndM676Offline(m670Receipt, m676Receipt);

  const elapsedMeasurementSec = r2((performance.now() - tAll0) / 1000);
  const receiptBody: Omit<M675Receipt, "receiptSha256"> = {
    receiptKind: "SHIYAN_M675_MEASUREMENT_INTEGRITY_RECEIPT_V1",
    milestone: M675_MILESTONE,
    protocolFreezeCommit,
    protocolSha256: M675_PROTOCOL_SHA256,
    substrate: M675_BOUNDARY.substrate,
    gpuTpuStatus: M675_BOUNDARY.gpuTpuStatus,
    virtualSiliconStatus: M675_BOUNDARY.virtualSiliconStatus,
    customerSavingsStatus: M675_BOUNDARY.customerSavingsStatus,
    physicalBoardStatus: M675_BOUNDARY.physicalBoardStatus,
    honestyFooter: M675_BOUNDARY.honestyFooter,
    host: {
      hostname: os.hostname(),
      platform: process.platform,
      release: os.release(),
      arch: process.arch,
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      cpuCount: os.cpus().length,
      coreReservation: corePlan,
      harnessPinned,
      psiCpuAvailable: existsSync("/proc/pressure/cpu"),
      procStatStealAvailable: existsSync("/proc/stat"),
      dateIso: new Date().toISOString(),
    },
    elapsedMeasurementSec,
    part1Validation,
    part2M676Retest,
    offlineReanalysis,
  };

  const receiptSha256 = sha256Canonical(receiptBody);
  const receipt: M675Receipt = { ...receiptBody, receiptSha256 };

  const outPath = path.join(
    ROOT,
    "src/lib/autonomous-heterogeneous-compute/receipts/m675-measurement-integrity-receipt.json"
  );
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("=== M675 COMPLETE ===");
  console.log(
    JSON.stringify(
      {
        elapsedMeasurementSec,
        part1: {
          noiseFloorPct: part1Validation.calibrationNoiseFloorPct,
          aaFalseWinRate: part1Validation.aaFalseWinRate,
          slowdownDetectionRate: part1Validation.injectedSlowdownDetectionRate,
          speedupVerdict: part1Validation.injectedSpeedupVerdict,
          injectedLoadFlagRate: part1Validation.injectedLoadFlagRate,
          cleanControlFalseFlagRate: part1Validation.cleanControlFalseFlagRate,
          medianSamplerOverheadPct: part1Validation.medianSamplerOverheadPct,
          overallValidationPassed: part1Validation.overallValidationPassed,
        },
        part2: {
          cleanConfigs,
          excludedAttempts: part2M676Retest.excludedAttempts,
          multiscaleWallMapePct: evaluation.multiscale.wallMapePct,
          plainRooflineWallMapePct: evaluation.plainRooflineBaseline.wallMapePct,
          constantShareWallMapePct: evaluation.constantShareBaseline.wallMapePct,
          improvementOverPlainRooflinePctPts,
          multiscalePhaseMeanMapePct: evaluation.multiscale.phaseMeanMapePct,
          dominantPhaseAccuracy: evaluation.multiscale.dominantPhaseAccuracy,
          overallRetestVerdict,
          m677DefaultModel,
        },
        receiptSha256,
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
