/**
 * M724 Medium-GEMM Quiet Probe Dev Comparison & Pre-Registered Freeze Gate (CPU_LIVE):
 *  - Evaluates frozen M722 vs M723 vs M724 on identical m722-engine.ts and identical shared free baseline
 *    across the 8 medium_gemm workloads from 8 fresh dev seeds (Attempt 1: 72400991..72400998).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (amortized reported alongside); ALL M724 probe core-ms billed.
 *  - ALL per-job speed deltas computed from PAIRED m722-engine block diffs.
 *  - Gate (row-direct): >= 6/8 full-build v2.1 N=100 wins, worst paired regression <= +5%,
 *    beats frozen M722 total medium_gemm full-build paired econ on the same 8 workloads.
 */
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { runM711BaselineArm } from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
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
import {
  evaluateM724FreezeGate,
  type M724GateStrategyRow,
  type M724GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m724-gate";
import { verifyM724ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m724-levers";
import {
  M724_BILLING,
  M724_DEV_RECEIPT_REL_PATH,
  M724_DEV_SEEDS,
  M724_FREEZE_GATE,
  M724_HONESTY_LABELS,
  M724_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m724-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
function assertFinite(v: number, label: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error("M724_DEV_FAIL_CLOSED_NON_FINITE: " + label + "=" + String(v));
  }
  return v;
}
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const attemptArg = args.find((a) => a.startsWith("--attempt="))?.split("=")[1];
  const attempt = attemptArg ? Number(attemptArg) : 1;
  assert.ok(Number.isInteger(attempt) && attempt >= 1, "Invalid --attempt");

  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1];
  const devSeeds: readonly number[] = seedsArg
    ? seedsArg.split(",").map((s) => {
        const n = Number(s);
        assert.ok(Number.isInteger(n) && n > 0, "Invalid seed in --seeds");
        return n;
      })
    : M724_DEV_SEEDS;
  const dryRunTrain = args.includes("--dry-run-train");
  if (!dryRunTrain) {
    assert.equal(devSeeds.length, 8, "Dev gate requires exactly 8 fresh dev seeds");
  }

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true);
  const m722Cal = verifyM724ReusedM722Calibration();
  assert.equal(m722Cal.passed, true);

  ensureM711Binaries();
  const host = readM711HostProfile();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();
  const m724Exp = loadM724VerifiedExperience();

  const workRoot = "/tmp/m724-dev-a" + attempt + "-" + Date.now();
  mkdirSync(workRoot, { recursive: true });

  const strategies = ["M722", "M723", "M724"] as const;
  const workloads: (M724GateWorkloadRecord & {
    readonly dims: { batch: number; m: number; n: number; k: number };
    readonly aaNoiseFloorPct: number;
  })[] = [];

  for (const seed of devSeeds) {
    const ws = deriveWorkloads(seed, "train").filter((x): x is MatrixWorkload => x.family === "small_matrix_kernel");
    const w = ws.find((x) => m712RegimeFor(x) === "medium_gemm")!;
    assert.ok(w, "Missing medium_gemm for seed " + seed);
    const wDir = path.join(workRoot, "s-" + seed);
    mkdirSync(wDir, { recursive: true });

    const aa = await measureM722Aa(w, path.join(wDir, "aa"), seed + 41);
    const seeds = searchSeedsFor(seed, 8);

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
      for (const s of seeds) {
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
    const sharedFreeMs = r2(sharedFree.exec);
    const sharedFree100Ms = r1(sharedFree.total100);

    const runStrat = async (strat: (typeof strategies)[number]) => {
      const dec =
        strat === "M722"
          ? await runM721UnifiedDecision({
              workload: w,
              bestFreeArm: sharedFree!.arm,
              measuredBestFreeCoreMs: sharedFree!.exec,
              bestFreeCandidate: sharedFree!.lastCand,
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
            })
          : strat === "M723"
            ? await runM723UnifiedDecision({
                workload: w,
                bestFreeArm: sharedFree!.arm,
                measuredBestFreeCoreMs: sharedFree!.exec,
                bestFreeCandidate: sharedFree!.lastCand,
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
              })
            : await runM724UnifiedDecision({
                workload: w,
                bestFreeArm: sharedFree!.arm,
                measuredBestFreeCoreMs: sharedFree!.exec,
                bestFreeCandidate: sharedFree!.lastCand,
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

      const fixedFullBuild = assertFinite(dec.fullUnamortizedBuildMs, "fullUnamortizedBuildMs") +
        assertFinite(dec.billedLoadVerifyMs, "billedLoadVerifyMs") +
        assertFinite(dec.extraProbeCoreMs, "extraProbeCoreMs");
      const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.extraProbeCoreMs;

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree!.lastCand,
        shiyanCandidate: dec.deployedCandidate,
        blocks: dryRunTrain ? 8 : M724_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + 263 + (strat === "M722" ? 722 : strat === "M723" ? 723 : 724),
        workDir: path.join(wDir, "v21-" + strat),
        tag: strat.toLowerCase(),
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree!.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedFullBuild,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M724_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree!.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedAmort,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M724_PROTOCOL_V2_1.alphaOneSided,
      });

      assertFinite(fullZ100.median, "fullZ100.median");
      assertFinite(fullZ100.ciLow, "fullZ100.ciLow");
      assertFinite(fullZ100.ciHigh, "fullZ100.ciHigh");
      assertFinite(fullZ100.noiseFloorGuardMs, "fullZ100.noiseFloorGuardMs");
      assertFinite(amortZ100.median, "amortZ100.median");
      const fullWin100 = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin100 = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;

      // TRUE PAIRED per-job delta from m722-engine interleaved pairs!
      const pairedDiffMedMs = median([...pairs.pairedDiffs]);
      const pairedFreeMedMs = median([...pairs.freeExecMs]);
      const pairedPerJobDeltaPct = assertFinite(dec.keptFallback
        ? 0
        : r2((-pairedDiffMedMs / Math.max(0.1, pairedFreeMedMs)) * 100), "pairedPerJobDeltaPct");

      const totalProbeCoreMs =
        "totalProbeCoreMs" in dec ? (dec as { totalProbeCoreMs: number }).totalProbeCoreMs : r1(dec.probeSearchMedianMs + dec.extraProbeCoreMs);

      const row: M724GateStrategyRow & {
        readonly action: string;
        readonly deployedCandidateId: string;
        readonly fullUnamortizedBuildMs: number;
        readonly billedProbeCoreMs: number;
        readonly fullBuildOneTimeMs: number;
        readonly fullBuildV21Ci100: readonly [number, number];
        readonly fullBuildV21Guard100Ms: number;
        readonly pairedPerJobDiffMs: number;
      } = {
        strategy: strat,
        engine: "m722-engine",
        bestFreeArm: sharedFree!.arm,
        sharedFreeMs,
        free100Ms: sharedFree100Ms,
        keptFallback: dec.keptFallback,
        gateDecision: dec.action,
        action: dec.action,
        deployedCandidateId: dec.deployedCandidateId,
        fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
        billedProbeCoreMs: r1(totalProbeCoreMs),
        fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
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

    workloads.push({
      seed,
      workloadId: w.workloadId,
      regime: "medium_gemm",
      dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      sharedBestFreeArm: sharedFree.arm,
      sharedFreeMs,
      sharedFree100Ms,
      rows: [rowM722, rowM723, rowM724],
    });

    console.log(
      "[DEV a" + attempt + "] seed=" + seed + " bestFree=" + sharedFree.arm + "(" + sharedFreeMs + "ms) aa=" + r2(aa.noiseFloorPct) + "% | " +
      "M722:" + (rowM722.fullBuildV21Win100 ? "WIN" : "LOSS") + "(" + rowM722.action + ",Z=" + rowM722.fullBuildV21Z100Ms + ") | " +
      "M723:" + (rowM723.fullBuildV21Win100 ? "WIN" : "LOSS") + "(" + rowM723.action + ",Z=" + rowM723.fullBuildV21Z100Ms + ") | " +
      "M724:" + (rowM724.fullBuildV21Win100 ? "WIN" : "LOSS") + "(" + rowM724.action + ",1x=" + rowM724.fullBuildOneTimeMs + ",Z=" + rowM724.fullBuildV21Z100Ms + ",ciLo=" + rowM724.fullBuildV21Ci100[0] + ",grd=" + rowM724.fullBuildV21Guard100Ms + ",paired=" + rowM724.pairedPerJobDeltaPct + "%)",
    );
  }

  if (dryRunTrain) {
    rmSync(workRoot, { recursive: true, force: true });
    console.log("PASS [M724 DRY-RUN-TRAIN: zero NaN/undefined, all finite checks passed]");
    return;
  }
  const gate = evaluateM724FreezeGate({
    workloads,
    expectedStrategies: [...strategies],
    calibrationPassed: m722Cal.passed,
  });

  const outRel =
    attempt === 1
      ? M724_DEV_RECEIPT_REL_PATH
      : M724_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-" + attempt + ".json");

  const body = {
    milestone: "M724",
    kind: "M724_DEV_COMPARISON",
    attempt,
    generatedAtUtc: new Date().toISOString(),
    honestyLabels: M724_HONESTY_LABELS,
    protocolV21: M724_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M724_BILLING,
    freezeGateSpec: M724_FREEZE_GATE,
    devSeeds,
    strategies: [...strategies],
    m711CalibrationReuse: m711Cal,
    m722CalibrationReuse: m722Cal,
    m721ExperienceReceiptSha256: m721Exp.receiptSha256,
    m723ExperienceReceiptSha256: m723Exp.receiptSha256,
    m724ExperienceReceiptSha256: m724Exp.receiptSha256,
    gateChecks: gate.gateChecks,
    freezeGatePassed: gate.freezeGatePassed,
    computedFromRows: gate.computedFromRows,
    workloads,
  };

  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  rmSync(workRoot, { recursive: true, force: true });

  console.log(
    "=== M724 DEV ATTEMPT " + attempt + " DONE: freezeGatePassed=" + gate.freezeGatePassed +
    " M724=" + gate.computedFromRows.mediumGemmM724FullBuildWins + "/8 (econ=" + gate.computedFromRows.fullBuildPairedEcon100ByStrategy["M724"] +
    ") M723=" + (workloads.filter((w) => w.rows.find((r) => r.strategy === "M723")?.fullBuildV21Win100).length) + "/8 (econ=" + gate.computedFromRows.fullBuildPairedEcon100ByStrategy["M723"] +
    ") M722=" + gate.computedFromRows.mediumGemmM722FullBuildWins + "/8 (econ=" + gate.computedFromRows.fullBuildPairedEcon100ByStrategy["M722"] +
    ") worstPaired=" + gate.computedFromRows.worstPairedPerJobDeltaPct + "% ===",
  );
  console.log("WROTE " + outRel + " sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
