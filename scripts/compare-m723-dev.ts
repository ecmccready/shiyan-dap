/**
 * M723 Medium-GEMM Specialist Dev Comparison & Pre-Registered Freeze Gate (CPU_LIVE):
 *  - Evaluates frozen M722 vs M723 on identical m722-engine.ts and identical shared free baseline
 *    across the 8 medium_gemm workloads from 8 fresh dev seeds: 72300991..72300998.
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (amortized reported alongside).
 *  - Gate (row-direct): >= 6/8 full-build v2.1 N=100 wins, worst <= +5%, beats frozen M722
 *    total medium_gemm full-build paired econ on the same 8 workloads.
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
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
import {
  evaluateM723FreezeGate,
  type M723GateStrategyRow,
  type M723GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m723-gate";
import { verifyM723ReusedM722Calibration } from "../src/lib/optimization-intelligence-plane/m723-levers";
import {
  M723_BILLING,
  M723_DEV_RECEIPT_REL_PATH,
  M723_DEV_SEEDS,
  M723_FREEZE_GATE,
  M723_HONESTY_LABELS,
  M723_PROTOCOL_V2_1,
  M723_REDIRECT_RECORD,
} from "../src/lib/optimization-intelligence-plane/m723-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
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
    : M723_DEV_SEEDS;
  assert.equal(devSeeds.length, 8, "Dev gate requires exactly 8 fresh dev seeds");

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true, "m711-engine.ts must remain untouched");
  const m722Cal = verifyM723ReusedM722Calibration();
  assert.equal(m722Cal.passed, true, "m722-engine.ts calibration reuse check failed");

  const host = readM711HostProfile();
  ensureM711Binaries();
  const m721Exp = loadM721VerifiedExperience();
  const m723Exp = loadM723VerifiedExperience();

  const outRelPath =
    attempt === 1
      ? M723_DEV_RECEIPT_REL_PATH
      : M723_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-" + attempt + ".json");
  const workRoot = "/tmp/m723-mg-dev-attempt-" + attempt;
  mkdirSync(workRoot, { recursive: true });

  const workloads: (M723GateWorkloadRecord & {
    readonly dims: { batch: number; m: number; n: number; k: number };
    readonly aaNoiseFloorPct: number;
  })[] = [];

  for (let si = 0; si < devSeeds.length; si++) {
    const seed = devSeeds[si]!;
    const ws = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    const w = ws.find((x) => m712RegimeFor(x) === "medium_gemm")!;
    assert.ok(w, "Missing medium_gemm for seed " + seed);
    const wDir = path.join(workRoot, seed + "_" + w.workloadId);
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

    const runStrat = async (strat: "M722" | "M723") => {
      const dec =
        strat === "M722"
          ? await runM721UnifiedDecision({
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
            })
          : await runM723UnifiedDecision({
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

      const fCand = dec.keptFallback ? sharedFree.exec : (dec.candidateOnlyMedianCoreMs ?? sharedFree.exec);
      const fixedFullBuild = dec.fullUnamortizedBuildMs + dec.billedLoadVerifyMs + dec.extraProbeCoreMs;
      const fixedAmort = dec.billedAmortizedArtifactCoreMs + dec.extraProbeCoreMs;

      const pairs = await measureM722InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: dec.deployedCandidate,
        blocks: M723_PROTOCOL_V2_1.interleavedBlocks,
        seed: seed + 263 + (strat === "M722" ? 722 : 723),
        workDir: path.join(wDir, "v21-" + strat),
        tag: strat.toLowerCase(),
      });

      const fullZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedFullBuild,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M723_PROTOCOL_V2_1.alphaOneSided,
      });
      const amortZ100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: pairs.pairedDiffs,
        freeExecBlockMs: pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dec.probeSearchSamplesMs,
        fixedShiyanOneTimeCoreMs: fixedAmort,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M723_PROTOCOL_V2_1.alphaOneSided,
      });

      const fullWin100 = fullZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const amortWin100 = amortZ100.v21Win && pairs.allAnswerPassed && !pairs.inconclusive;
      const perJobDeltaPct = r2(((fCand - sharedFree.exec) / Math.max(0.1, sharedFree.exec)) * 100);

      const row: M723GateStrategyRow & {
        readonly action: string;
        readonly deployedCandidateId: string;
        readonly fullUnamortizedBuildMs: number;
        readonly fullBuildOneTimeMs: number;
        readonly fullBuildV21Ci100: readonly [number, number];
        readonly fullBuildV21Guard100Ms: number;
      } = {
        strategy: strat,
        engine: "m722-engine",
        bestFreeArm: sharedFree.arm,
        sharedFreeMs,
        free100Ms: sharedFree100Ms,
        keptFallback: dec.keptFallback,
        gateDecision: dec.action,
        action: dec.action,
        deployedCandidateId: dec.deployedCandidateId,
        fullUnamortizedBuildMs: r1(dec.fullUnamortizedBuildMs),
        fullBuildOneTimeMs: r1(dec.totalFullBuildOneTimeCoreMs),
        fullBuildV21Z100Ms: r1(fullZ100.median),
        fullBuildV21Ci100: [r1(fullZ100.ciLow), r1(fullZ100.ciHigh)],
        fullBuildV21Guard100Ms: r1(fullZ100.noiseFloorGuardMs),
        fullBuildV21Win100: fullWin100,
        fullBuildV21Inconclusive: pairs.inconclusive,
        amortizedV21Z100Ms: r1(amortZ100.median),
        amortizedV21Win100: amortWin100,
        perJobDeltaPct,
        answerPassed: pairs.allAnswerPassed,
      };
      return row;
    };

    const rowM722 = await runStrat("M722");
    const rowM723 = await runStrat("M723");

    workloads.push({
      seed,
      workloadId: w.workloadId,
      regime: "medium_gemm",
      dims: { batch: w.batchCount, m: w.m, n: w.n, k: w.k },
      aaNoiseFloorPct: r2(aa.noiseFloorPct),
      sharedBestFreeArm: sharedFree.arm,
      sharedFreeMs,
      sharedFree100Ms,
      rows: [rowM722, rowM723],
    });

    console.log(
      "[M723-dev] (" + (si + 1) + "/8) " + w.workloadId +
      " " + w.m + "x" + w.n + "x" + w.k + " aa=" + aa.noiseFloorPct.toFixed(1) + "%" +
      " | M722: win=" + rowM722.fullBuildV21Win100 + " Z=" + rowM722.fullBuildV21Z100Ms + " (" + rowM722.action + ", b=" + rowM722.fullUnamortizedBuildMs + ", d=" + rowM722.perJobDeltaPct + "%)" +
      " | M723: win=" + rowM723.fullBuildV21Win100 + " Z=" + rowM723.fullBuildV21Z100Ms + " (" + rowM723.action + ", b=" + rowM723.fullUnamortizedBuildMs + ", d=" + rowM723.perJobDeltaPct + "%)",
    );
  }

  const gate = evaluateM723FreezeGate({
    workloads,
    expectedStrategies: ["M722", "M723"],
    calibrationPassed: m722Cal.passed,
  });

  const body = {
    milestone: "M723",
    kind: "m723_medium_gemm_dev_comparison",
    attempt,
    generatedAtUtc: new Date().toISOString(),
    redirectRecord: M723_REDIRECT_RECORD,
    honestyLabels: M723_HONESTY_LABELS,
    protocolV21: M723_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M723_BILLING,
    freezeGateSpec: M723_FREEZE_GATE,
    devSeeds,
    strategies: ["M722", "M723"],
    m711CalibrationReuse: m711Cal,
    m722CalibrationReuse: m722Cal,
    m721ExperienceReceiptSha256: m721Exp.receiptSha256,
    m723ExperienceReceiptSha256: m723Exp.receiptSha256,
    gateChecks: gate.gateChecks,
    freezeGatePassed: gate.freezeGatePassed,
    computedFromRows: gate.computedFromRows,
    workloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), outRelPath), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log("[M723-dev] Wrote " + outRelPath + " freezeGatePassed=" + gate.freezeGatePassed);
  console.log("[M723-dev] computedFromRows=" + JSON.stringify(gate.computedFromRows));
  console.log("[M723-dev] gateChecks=" + JSON.stringify(gate.gateChecks));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
