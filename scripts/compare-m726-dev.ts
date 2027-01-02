/**
 * M726 Medium-GEMM Dev Comparison & Pre-Registered Freeze Gate (CPU_LIVE):
 *  - Evaluates M722 (frozen control), M723, M724, and M726 on the SAME 8 fresh medium_gemm dev seeds
 *    with identical shared best-free baseline and m722-engine (24 counterbalanced blocks).
 *  - Attempt 1: 72600991..72600998; Attempt 2 (only after training-only fix): 72600981..72600988.
 *  - Fail-closed finite assertions (NaN/undefined -> throw) in all scoring paths.
 */
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM721UnifiedDecision, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import {
  exactWilcoxonHodgesLehmannCiV21,
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import { runM723UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m723-decision-core";
import { loadM723VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m723-experience-store";
import { runM724UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m724-decision-core";
import { loadM724VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m724-experience-store";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import { runM726UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m726-decision-core";
import { loadM726VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m726-experience-store";
import {
  assertM726Finite,
  evaluateM726FreezeGate,
  type M726GateStrategyRow,
  type M726GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m726-gate";
import {
  M726_BILLING,
  M726_DEV_RECEIPT_REL_PATH,
  M726_DEV_SEEDS_ATTEMPT_1,
  M726_DEV_SEEDS_ATTEMPT_2,
  M726_FREEZE_GATE,
  M726_HONESTY_LABELS,
  M726_PROTOCOL_V2_1,
  M726_TRAINING_STANDARD_SEEDS,
} from "../src/lib/optimization-intelligence-plane/m726-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRunTrain = args.includes("--dry-run-train");
  const attemptArg = args.find((a) => a.startsWith("--attempt="))?.split("=")[1];
  const attempt = attemptArg ? Number(attemptArg) : 1;
  assert.ok(attempt === 1 || attempt === 2, "Attempt must be 1 or 2");

  const devSeeds = dryRunTrain
    ? [M726_TRAINING_STANDARD_SEEDS[0]!]
    : attempt === 1
      ? M726_DEV_SEEDS_ATTEMPT_1
      : M726_DEV_SEEDS_ATTEMPT_2;

  const outRel = attempt === 1 ? M726_DEV_RECEIPT_REL_PATH : M726_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-2.json");

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true);
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);

  ensureM711Binaries();
  const host = readM711HostProfile();

  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();
  const m724Exp = loadM724VerifiedExperience();
  const m726Exp = loadM726VerifiedExperience();

  const workRoot = "/tmp/m726-dev-a" + attempt + "-" + Date.now();
  mkdirSync(workRoot, { recursive: true });

  const strategies = ["M722", "M723", "M724", "M726"] as const;
  const workloads: M726GateWorkloadRecord[] = [];

  for (const seed of devSeeds) {
    const ws = deriveWorkloads(seed, "train").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");
    const w = ws.find((x) => m712RegimeFor(x) === "medium_gemm")!;
    assert.ok(w, "Missing medium_gemm for seed " + seed);
    const wDir = path.join(workRoot, "s-" + seed);
    mkdirSync(wDir, { recursive: true });

    const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + 17);
    const sSeeds = searchSeedsFor(seed, 5);

    const freeByArm: {
      arm: BaselineArmId;
      search: number;
      searchSamples: number[];
      exec: number;
      total100: number;
      lastCand: CandidateSpec;
    }[] = [];

    for (const arm of FREE_ARMS) {
      const recs = [];
      for (const s of sSeeds) {
        recs.push(
          await runM711BaselineArm({
            arm,
            workload: w,
            budget: 1,
            seed: s,
            workDir: path.join(wDir, "free-" + arm + "-" + s),
          }),
        );
      }
      const searchSamples = recs.map((r) => r.searchCostMs);
      const execSamples = recs.map((r) => r.chosen.costMs);
      const search = median(searchSamples);
      const exec = median(execSamples);
      freeByArm.push({
        arm,
        search,
        searchSamples,
        exec,
        total100: search + 100 * exec,
        lastCand: recs[recs.length - 1]!.chosen.candidate,
      });
    }
    freeByArm.sort((a, b) => a.total100 - b.total100);
    const sharedFree = freeByArm[0]!;
    const sharedFreeMs = assertM726Finite(r2(sharedFree.exec), "sharedFreeMs");
    const sharedFree100Ms = assertM726Finite(r1(sharedFree.total100), "sharedFree100Ms");

    const runStrat = async (strat: (typeof strategies)[number]) => {
      const seeds = searchSeedsFor(seed, 3);
      let deployedCandidate: CandidateSpec;
      let deployedCandidateId: string;
      let keptFallback: boolean;
      let action: string;
      let fullUnamortizedBuildMs: number;
      let billedProbeCoreMs: number;
      let billedMonitorCoreMs = 0;
      let monitorPairGainsPct: readonly number[] = [];
      let probeSearchSamplesMs: readonly number[];
      let fixedFullBuild: number;
      let fixedAmort: number;
      let totalFullBuildOneTimeMs: number;

      if (strat === "M722") {
        const d = await runM721UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: m721Exp.prebuiltManifest,
          preProbePriors: m721Exp.preProbePriors,
          preProbeRoutingCoreMs: m721Exp.preProbeRoutingCoreMs,
          classPriors: m721Exp.classPriors,
          config: m721Exp.selectedConfig,
          host,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wDir, "M722"),
          searchSeeds: seeds,
          confirmSeed: seed + 751,
          contextLabel: seed + ":" + w.workloadId + ":M722",
        });
        deployedCandidate = d.deployedCandidate;
        deployedCandidateId = d.deployedCandidateId;
        keptFallback = d.keptFallback;
        action = d.action;
        fullUnamortizedBuildMs = d.fullUnamortizedBuildMs;
        billedProbeCoreMs = r1(d.probeSearchMedianMs + d.extraProbeCoreMs);
        probeSearchSamplesMs = d.probeSearchSamplesMs;
        fixedFullBuild = d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs;
        fixedAmort = d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs;
        totalFullBuildOneTimeMs = d.totalFullBuildOneTimeCoreMs;
      } else if (strat === "M723") {
        const d = await runM723UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: m723Exp.prebuiltManifest,
          preProbePriors: m723Exp.preProbePriors,
          preProbeRoutingCoreMs: m723Exp.preProbeRoutingCoreMs,
          classPriors: m723Exp.classPriors,
          config: m723Exp.selectedConfig,
          host,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wDir, "M723"),
          searchSeeds: seeds,
          confirmSeed: seed + 751,
          contextLabel: seed + ":" + w.workloadId + ":M723",
        });
        deployedCandidate = d.deployedCandidate;
        deployedCandidateId = d.deployedCandidateId;
        keptFallback = d.keptFallback;
        action = d.action;
        fullUnamortizedBuildMs = d.fullUnamortizedBuildMs;
        billedProbeCoreMs = r1(d.probeSearchMedianMs + d.extraProbeCoreMs);
        probeSearchSamplesMs = d.probeSearchSamplesMs;
        fixedFullBuild = d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs;
        fixedAmort = d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs;
        totalFullBuildOneTimeMs = d.totalFullBuildOneTimeCoreMs;
      } else if (strat === "M724") {
        const d = await runM724UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: m724Exp.prebuiltManifest,
          preProbePriors: m724Exp.preProbePriors,
          preProbeRoutingCoreMs: m724Exp.preProbeRoutingCoreMs,
          classPriors: m724Exp.classPriors,
          config: m724Exp.selectedProbeConfig,
          host,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wDir, "M724"),
          searchSeeds: seeds,
          confirmSeed: seed + 751,
          contextLabel: seed + ":" + w.workloadId + ":M724",
        });
        deployedCandidate = d.deployedCandidate;
        deployedCandidateId = d.deployedCandidateId;
        keptFallback = d.keptFallback;
        action = d.action;
        fullUnamortizedBuildMs = d.fullUnamortizedBuildMs;
        billedProbeCoreMs = d.totalProbeCoreMs;
        probeSearchSamplesMs = d.probeSearchSamplesMs;
        fixedFullBuild = d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs;
        fixedAmort = d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs;
        totalFullBuildOneTimeMs = d.totalFullBuildOneTimeCoreMs;
      } else {
        const d = await runM726UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: m726Exp.prebuiltManifest,
          posteriorModel: m726Exp.posteriorModel,
          monitorConfig: m726Exp.monitorConfig,
          fallbackProbeConfig: m726Exp.fallbackProbeConfig,
          m721ClassPriors: m721Exp.classPriors,
          m721PreProbePriors: m721Exp.preProbePriors,
          m721PreProbeRoutingCoreMs: m721Exp.preProbeRoutingCoreMs,
          m721ProbeConfig: m721Exp.selectedConfig,
          host,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wDir, "M726"),
          searchSeeds: seeds,
          confirmSeed: seed + 751,
          contextLabel: seed + ":" + w.workloadId + ":M726",
        });
        deployedCandidate = d.deployedCandidate;
        deployedCandidateId = d.deployedCandidateId;
        keptFallback = d.keptFallback;
        action = d.action;
        fullUnamortizedBuildMs = d.fullUnamortizedBuildMs;
        billedProbeCoreMs = d.billedProbeCoreMs;
        billedMonitorCoreMs = d.billedMonitorCoreMs;
        monitorPairGainsPct = d.monitor?.pairGainsPct ?? [];
        probeSearchSamplesMs = d.probeSearchSamplesMs;
        fixedFullBuild = d.fixedFullBuildOneTimeCoreMs;
        fixedAmort = d.fixedAmortizedOneTimeCoreMs;
        totalFullBuildOneTimeMs = d.totalFullBuildOneTimeCoreMs;
      }

      assertM726Finite(fixedFullBuild, strat + ".fixedFullBuild");
      assertM726Finite(fixedAmort, strat + ".fixedAmort");

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: deployedCandidate,
        blocks: dryRunTrain ? 8 : M726_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + 263 + (strat === "M722" ? 722 : strat === "M723" ? 723 : strat === "M724" ? 724 : 726),
        workDir: path.join(wDir, "v21-" + strat),
        tag: strat.toLowerCase(),
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedFullBuild,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M726_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedAmort,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M726_PROTOCOL_V2_1.alphaOneSided,
      });

      assertM726Finite(fullZ100.median, strat + ".fullZ100.median");
      assertM726Finite(fullZ100.ciLow, strat + ".fullZ100.ciLow");
      assertM726Finite(fullZ100.ciHigh, strat + ".fullZ100.ciHigh");
      assertM726Finite(fullZ100.noiseFloorGuardMs, strat + ".fullZ100.guard");
      assertM726Finite(amortZ100.median, strat + ".amortZ100.median");

      const fullWin100 = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin100 = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;

      const pairedDiffMedMs = assertM726Finite(median([...pairs.pairedDiffs]), strat + ".pairedDiffMedMs");
      const pairedFreeMedMs = assertM726Finite(median([...pairs.freeExecMs]), strat + ".pairedFreeMedMs");
      const pairedPerJobDeltaPct = assertM726Finite(
        keptFallback ? 0 : r2((-pairedDiffMedMs / Math.max(0.1, pairedFreeMedMs)) * 100),
        strat + ".pairedPerJobDeltaPct",
      );

      const row: M726GateStrategyRow & {
        readonly action: string;
        readonly deployedCandidateId: string;
        readonly fullUnamortizedBuildMs: number;
        readonly billedProbeCoreMs: number;
        readonly billedMonitorCoreMs: number;
        readonly fullBuildOneTimeMs: number;
        readonly fullBuildV21Ci100: readonly [number, number];
        readonly fullBuildV21Guard100Ms: number;
        readonly pairedPerJobDiffMs: number;
      } = {
        strategy: strat,
        engine: "m722-engine",
        bestFreeArm: sharedFree.arm,
        sharedFreeMs,
        free100Ms: sharedFree100Ms,
        keptFallback,
        gateDecision: action,
        action,
        deployedCandidateId,
        fullUnamortizedBuildMs: r1(fullUnamortizedBuildMs),
        billedProbeCoreMs: r1(billedProbeCoreMs),
        billedMonitorCoreMs: r1(billedMonitorCoreMs),
        fullBuildOneTimeMs: r1(totalFullBuildOneTimeMs),
        fullBuildV21Z100Ms: r1(fullZ100.median),
        fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
        fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
        fullBuildV21Win100: fullWin100,
        fullBuildV21Inconclusive: pairs.inconclusive,
        amortizedV21Z100Ms: r1(amortZ100.median),
        amortizedV21Win100: amortWin100,
        pairedPerJobDiffMs: r2(pairedDiffMedMs),
        pairedPerJobDeltaPct,
        answerPassed: pairs.allAnswerPassed,
      };
      return row;
    };

    const rowM722 = await runStrat("M722");
    const rowM723 = await runStrat("M723");
    const rowM724 = await runStrat("M724");
    const rowM726 = await runStrat("M726");

    workloads.push({
      seed,
      workloadId: w.workloadId,
      regime: "medium_gemm",
      dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      sharedBestFreeArm: sharedFree.arm,
      sharedFreeMs,
      sharedFree100Ms,
      rows: [rowM722, rowM723, rowM724, rowM726],
    });

    console.log(
      "[DEV a" + attempt + "] seed=" + seed + " bestFree=" + sharedFree.arm + "(" + sharedFreeMs + "ms) aa=" + r2(aa.noiseFloorPct) + "% | " +
        "M722:" + (rowM722.fullBuildV21Win100 ? "W" : "L") + "(Z=" + rowM722.fullBuildV21Z100Ms + ") | " +
        "M723:" + (rowM723.fullBuildV21Win100 ? "W" : "L") + "(Z=" + rowM723.fullBuildV21Z100Ms + ") | " +
        "M724:" + (rowM724.fullBuildV21Win100 ? "W" : "L") + "(Z=" + rowM724.fullBuildV21Z100Ms + ") | " +
        "M726:" + (rowM726.fullBuildV21Win100 ? "W" : "L") + "(" + rowM726.action + ",1x=" + rowM726.fullBuildOneTimeMs +
        "[b=" + rowM726.fullUnamortizedBuildMs + ",c=" + rowM726.billedMonitorCoreMs + ",p=" + rowM726.billedProbeCoreMs +
        "],Z=" + rowM726.fullBuildV21Z100Ms + ",ciLo=" + rowM726.fullBuildV21Ci100[0] + ",grd=" + rowM726.fullBuildV21Guard100Ms +
        ",d=" + rowM726.pairedPerJobDeltaPct + "%)",
    );
  }

  if (dryRunTrain) {
    rmSync(workRoot, { recursive: true, force: true });
    console.log("PASS [M726 DRY-RUN-TRAIN: zero NaN/undefined, all finite checks passed]");
    return;
  }

  const gate = evaluateM726FreezeGate({
    workloads,
    expectedStrategies: strategies,
    calibrationPassed: m722Cal.passed,
  });

  const body = {
    milestone: "M726",
    kind: "M726_DEV_COMPARISON",
    attempt,
    generatedAtUtc: new Date().toISOString(),
    honestyLabels: M726_HONESTY_LABELS,
    protocolV21: M726_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M726_BILLING,
    freezeGateSpec: M726_FREEZE_GATE,
    devSeeds,
    strategies,
    m711CalibrationReuse: m711Cal,
    m722CalibrationReuse: m722Cal,
    m721ExperienceReceiptSha256: m721Exp.receiptSha256,
    m723ExperienceReceiptSha256: m723Exp.receiptSha256,
    m724ExperienceReceiptSha256: m724Exp.receiptSha256,
    m726ExperienceReceiptSha256: m726Exp.receiptSha256,
    gateChecks: gate.gateChecks,
    freezeGatePassed: gate.freezeGatePassed,
    computedFromRows: gate.computedFromRows,
    workloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };

  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  rmSync(workRoot, { recursive: true, force: true });
  console.log(
    "WROTE",
    outRel,
    "freezeGatePassed=" + gate.freezeGatePassed,
    "wins=" + JSON.stringify(gate.computedFromRows.fullBuildWinsByStrategy),
    "econ=" + JSON.stringify(gate.computedFromRows.fullBuildPairedEcon100ByStrategy),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
