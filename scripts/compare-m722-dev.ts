/**
 * M722 Dev Comparison & Freeze Gate (CPU_LIVE):
 *  - Evaluates frozen M721 (under its OWN original m711-engine.ts) vs M722 (under m722-engine.ts)
 *    on the identical 16 workloads across two fresh dev seed pairs:
 *      Pair 1: [72200997, 72200998] (8 workloads)
 *      Pair 2: [72200993, 72200994] (8 workloads)
 *  - Shared free baseline computed ONCE per workload and asserted identical across strategies.
 *  - Both M721 and M722 call the exact same frozen runM721UnifiedDecision stack (one code path).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (amortized reported alongside).
 *  - Records every attempt (--attempt=N; attempt 1 -> m722-dev-comparison.json, attempt > 1 -> m722-dev-comparison-attempt-N.json).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  exactWilcoxonHodgesLehmannCiV21,
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM721UnifiedDecision, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { M721_PROTOCOL_V2_1 } from "../src/lib/optimization-intelligence-plane/m721-protocol";
import {
  M722_MEASUREMENT_CONFIG,
  measureM722Aa,
  measureM722InterleavedPairs,
} from "../src/lib/optimization-intelligence-plane/m722-engine";
import {
  evaluateM722FreezeGate,
  type M722GateStrategyRow,
  type M722GateWorkloadRecord,
} from "../src/lib/optimization-intelligence-plane/m722-gate";
import {
  M722_AA_CALIBRATION_RECEIPT_REL_PATH,
  M722_BILLING,
  M722_DEV_RECEIPT_REL_PATH,
  M722_DEV_SEED_PAIRS,
  M722_FREEZE_GATE,
  M722_HONESTY_LABELS,
  M722_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m722-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function fileSha256(relPath: string): string {
  return createHash("sha256").update(readFileSync(path.join(process.cwd(), relPath))).digest("hex");
}

function verifyM722AaCalibration(): {
  readonly passed: boolean;
  readonly receiptSha256: string;
  readonly m722EngineSha256: string;
  readonly falseWins: number;
  readonly totalChecks: number;
  readonly shiyanFalseWins: number;
} {
  const p = path.join(process.cwd(), M722_AA_CALIBRATION_RECEIPT_REL_PATH);
  assert.ok(existsSync(p), "M722 A/A calibration receipt missing — run calibrate-m722-v21-aa.ts first");
  const raw = JSON.parse(readFileSync(p, "utf8")) as {
    passed: boolean;
    m722EngineSha256: string;
    falseWins: number;
    totalChecks: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWins: number } };
    receiptSha256: string;
  };
  const { receiptSha256, ...body } = raw as unknown as Record<string, unknown>;
  assert.equal(sha256Canonical(body), receiptSha256, "M722 A/A calibration receipt SHA mismatch");
  const curSha = fileSha256("src/lib/optimization-intelligence-plane/m722-engine.ts");
  assert.equal(raw.m722EngineSha256, curSha, "m722-engine.ts modified after A/A calibration");
  return {
    passed: raw.passed,
    receiptSha256: String(receiptSha256),
    m722EngineSha256: curSha,
    falseWins: raw.falseWins,
    totalChecks: raw.totalChecks,
    shiyanFalseWins: raw.byArm.SHIYAN_VS_SHIYAN.falseWins,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const attemptArg = args.find((a) => a.startsWith("--attempt="))?.split("=")[1];
  const attempt = attemptArg ? Number(attemptArg) : 1;
  const pairsArg = args.find((a) => a.startsWith("--seed-pairs="))?.split("=")[1];
  const seedPairs: readonly (readonly [number, number])[] = pairsArg
    ? (pairsArg.split(";").map((pair) => pair.split(",").map(Number) as [number, number]))
    : M722_DEV_SEED_PAIRS;

  const m711Cal = verifyM721ReusedCalibration();
  assert.equal(m711Cal.passed, true, "m711-engine.ts calibration check failed");
  const m722Cal = verifyM722AaCalibration();
  assert.equal(m722Cal.passed, true, "M722 A/A calibration did NOT pass — cannot run dev freeze gate");

  const exp = loadM721VerifiedExperience();
  ensureM711Binaries();
  const host = readM711HostProfile();

  const runDir = "/tmp/m722-dev-attempt-" + attempt;
  mkdirSync(runDir, { recursive: true });

  const workloads: (M722GateWorkloadRecord & {
    readonly seed: number;
    readonly workloadId: string;
    readonly regime: string;
    readonly shape: string;
    readonly m711AaNoiseFloorPct: number;
    readonly m722AaNoiseFloorPct: number;
    readonly m711EvalWallMs: number;
    readonly m722EvalWallMs: number;
    readonly m722EvalTrialCoreMs: number;
  })[] = [];

  for (let pi = 0; pi < seedPairs.length; pi++) {
    const pair = seedPairs[pi]!;
    for (const seed of pair) {
      const ws = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
      for (let wi = 0; wi < ws.length; wi++) {
        const w = ws[wi]!;
        const regime = m712RegimeFor(w);
        const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount;
        const wDir = path.join(runDir, w.workloadId);
        mkdirSync(wDir, { recursive: true });

        // 1) Shared free baseline (measured ONCE per workload)
        const seeds = searchSeedsFor(seed, wi, 5);
        const freeByArm: {
          arm: BaselineArmId;
          search: number;
          searchSamples: number[];
          exec: number;
          execSamples: number[];
          total100: number;
          lastCand: CandidateSpec;
        }[] = [];
        for (const arm of FREE_ARMS) {
          const recs = [];
          for (const s of seeds) {
            recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wDir, "free-" + arm + "-" + s) }));
          }
          const searchSamples = recs.map((r) => r.searchCostMs);
          const execSamples = recs.map((r) => r.chosen.costMs);
          const search = median(searchSamples);
          const exec = median(execSamples);
          freeByArm.push({ arm, search, searchSamples, exec, execSamples, total100: search + 100 * exec, lastCand: recs[recs.length - 1]!.chosen.candidate });
        }
        freeByArm.sort((a, b) => a.total100 - b.total100);
        const sharedFree = freeByArm[0]!;
        const sharedFreeMs = r2(sharedFree.exec);
        const sharedFree100Ms = r1(sharedFree.total100);

        // 2) Frozen M721 under its OWN original m711-engine.ts
        const t711Start = performance.now();
        const aa711 = await measureM711Aa(w, path.join(wDir, "aa-m711"), seed + wi * 31);
        const dec721 = await runM721UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: exp.prebuiltManifest,
          preProbePriors: exp.preProbePriors,
          preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
          classPriors: exp.classPriors,
          config: exp.selectedConfig,
          host,
          noiseFloorPct: aa711.noiseFloorPct,
          workDir: path.join(wDir, "M721"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 751,
          contextLabel: seed + ":" + w.workloadId + ":M721",
        });
        const p721 = await measureM711InterleavedPairs({
          workload: w,
          freeCandidate: sharedFree.lastCand,
          shiyanCandidate: dec721.deployedCandidate,
          pairs: M721_PROTOCOL_V2_1.interleavedPairs,
          seed: seed + wi * 263 + 721,
          workDir: path.join(wDir, "v21-M721"),
          tag: "m721",
        });
        const m711EvalWallMs = r1(performance.now() - t711Start);

        const fixed721Full = dec721.fullUnamortizedBuildMs + dec721.billedLoadVerifyMs + dec721.extraProbeCoreMs;
        const fixed721Amort = dec721.billedAmortizedArtifactCoreMs + dec721.extraProbeCoreMs;
        const z721Full = exactWilcoxonHodgesLehmannCiV21({
          pairedBlockDiffs: p721.pairedDiffs,
          freeExecBlockMs: p721.freeExecMs,
          freeSearchSamples: sharedFree.searchSamples,
          shiyanSearchSamples: dec721.probeSearchSamplesMs,
          fixedShiyanOneTimeCoreMs: fixed721Full,
          jobs: 100,
          aaNoiseFloorPct: aa711.noiseFloorPct,
          alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
        });
        const z721Amort = exactWilcoxonHodgesLehmannCiV21({
          pairedBlockDiffs: p721.pairedDiffs,
          freeExecBlockMs: p721.freeExecMs,
          freeSearchSamples: sharedFree.searchSamples,
          shiyanSearchSamples: dec721.probeSearchSamplesMs,
          fixedShiyanOneTimeCoreMs: fixed721Amort,
          jobs: 100,
          aaNoiseFloorPct: aa711.noiseFloorPct,
          alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided,
        });
        const f721 = dec721.keptFallback ? sharedFree.exec : (dec721.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const row721: M722GateStrategyRow & {
          readonly action: string;
          readonly aaNoiseFloorPct: number;
          readonly ciLow100Ms: number;
          readonly ciHigh100Ms: number;
          readonly noiseFloorGuard100Ms: number;
          readonly extraProbeCoreMs: number;
          readonly fullBuildOneTimeMs: number;
        } = {
          strategy: "M721",
          engine: "m711-engine.ts",
          bestFreeArm: sharedFree.arm,
          sharedFreeMs,
          free100Ms: sharedFree100Ms,
          action: dec721.action,
          keptFallback: dec721.keptFallback,
          aaNoiseFloorPct: r2(aa711.noiseFloorPct),
          fullBuildV21Z100Ms: r1(z721Full.median),
          ciLow100Ms: r1(z721Full.ciLow),
          ciHigh100Ms: r1(z721Full.ciHigh),
          noiseFloorGuard100Ms: r1(z721Full.noiseFloorGuardMs),
          fullBuildV21Win100: z721Full.v21Win && p721.allAnswerPassed && !p721.inconclusive,
          fullBuildV21Inconclusive: p721.inconclusive,
          amortizedV21Z100Ms: r1(z721Amort.median),
          amortizedV21Win100: z721Amort.v21Win && p721.allAnswerPassed && !p721.inconclusive,
          perJobDeltaPct: r2(((f721 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
          answerPassed: p721.allAnswerPassed,
          extraProbeCoreMs: r1(dec721.extraProbeCoreMs),
          fullBuildOneTimeMs: r1(dec721.totalFullBuildOneTimeCoreMs),
        };

        // 3) M722: same M721 decision stack + low-noise m722-engine.ts
        const t722Start = performance.now();
        const aa722 = await measureM722Aa(w, path.join(wDir, "aa-m722"), seed + wi * 31);
        const dec722 = await runM721UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: exp.prebuiltManifest,
          preProbePriors: exp.preProbePriors,
          preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
          classPriors: exp.classPriors,
          config: exp.selectedConfig,
          host,
          noiseFloorPct: aa722.noiseFloorPct,
          workDir: path.join(wDir, "M722"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 751,
          contextLabel: seed + ":" + w.workloadId + ":M722",
        });
        const p722 = await measureM722InterleavedPairs({
          workload: w,
          freeCandidate: sharedFree.lastCand,
          shiyanCandidate: dec722.deployedCandidate,
          blocks: M722_PROTOCOL_V2_1.interleavedBlocks,
          seed: seed + wi * 263 + 722,
          workDir: path.join(wDir, "v21-M722"),
          tag: "m722",
        });
        const m722EvalWallMs = r1(performance.now() - t722Start);

        const fixed722Full = dec722.fullUnamortizedBuildMs + dec722.billedLoadVerifyMs + dec722.extraProbeCoreMs;
        const fixed722Amort = dec722.billedAmortizedArtifactCoreMs + dec722.extraProbeCoreMs;
        const z722Full = exactWilcoxonHodgesLehmannCiV21({
          pairedBlockDiffs: p722.pairedDiffs,
          freeExecBlockMs: p722.freeExecMs,
          freeSearchSamples: sharedFree.searchSamples,
          shiyanSearchSamples: dec722.probeSearchSamplesMs,
          fixedShiyanOneTimeCoreMs: fixed722Full,
          jobs: 100,
          aaNoiseFloorPct: aa722.noiseFloorPct,
          alphaOneSided: M722_PROTOCOL_V2_1.alphaOneSided,
        });
        const z722Amort = exactWilcoxonHodgesLehmannCiV21({
          pairedBlockDiffs: p722.pairedDiffs,
          freeExecBlockMs: p722.freeExecMs,
          freeSearchSamples: sharedFree.searchSamples,
          shiyanSearchSamples: dec722.probeSearchSamplesMs,
          fixedShiyanOneTimeCoreMs: fixed722Amort,
          jobs: 100,
          aaNoiseFloorPct: aa722.noiseFloorPct,
          alphaOneSided: M722_PROTOCOL_V2_1.alphaOneSided,
        });
        const f722 = dec722.keptFallback ? sharedFree.exec : (dec722.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const row722: M722GateStrategyRow & {
          readonly action: string;
          readonly aaNoiseFloorPct: number;
          readonly ciLow100Ms: number;
          readonly ciHigh100Ms: number;
          readonly noiseFloorGuard100Ms: number;
          readonly extraProbeCoreMs: number;
          readonly fullBuildOneTimeMs: number;
        } = {
          strategy: "M722",
          engine: "m722-engine.ts",
          bestFreeArm: sharedFree.arm,
          sharedFreeMs,
          free100Ms: sharedFree100Ms,
          action: dec722.action,
          keptFallback: dec722.keptFallback,
          aaNoiseFloorPct: r2(aa722.noiseFloorPct),
          fullBuildV21Z100Ms: r1(z722Full.median),
          ciLow100Ms: r1(z722Full.ciLow),
          ciHigh100Ms: r1(z722Full.ciHigh),
          noiseFloorGuard100Ms: r1(z722Full.noiseFloorGuardMs),
          fullBuildV21Win100: z722Full.v21Win && p722.allAnswerPassed && !p722.inconclusive,
          fullBuildV21Inconclusive: p722.inconclusive,
          amortizedV21Z100Ms: r1(z722Amort.median),
          amortizedV21Win100: z722Amort.v21Win && p722.allAnswerPassed && !p722.inconclusive,
          perJobDeltaPct: r2(((f722 - sharedFree.exec) / Math.max(1e-6, sharedFree.exec)) * 100),
          answerPassed: p722.allAnswerPassed,
          extraProbeCoreMs: r1(dec722.extraProbeCoreMs),
          fullBuildOneTimeMs: r1(dec722.totalFullBuildOneTimeCoreMs),
        };

        workloads.push({
          pairIndex: pi,
          seed,
          workloadId: w.workloadId,
          regime,
          shape,
          sharedBestFreeArm: sharedFree.arm,
          sharedFreeMs,
          sharedFree100Ms,
          m711AaNoiseFloorPct: r2(aa711.noiseFloorPct),
          m722AaNoiseFloorPct: r2(aa722.noiseFloorPct),
          m711EvalWallMs,
          m722EvalWallMs,
          m722EvalTrialCoreMs: r1(aa722.totalTrialCoreMs + p722.totalTrialCoreMs),
          rows: [row721, row722],
        });

        console.log(
          "[DEV p" + (pi + 1) + "] " + w.workloadId.padEnd(26) + " (" + regime.padEnd(12) + ")" +
            " M721: aa=" + row721.aaNoiseFloorPct.toFixed(2) + "% Z=" + row721.fullBuildV21Z100Ms + " [" + row721.ciLow100Ms + "," + row721.ciHigh100Ms + "] grd=" + row721.noiseFloorGuard100Ms + " win=" + row721.fullBuildV21Win100 +
            " | M722: aa=" + row722.aaNoiseFloorPct.toFixed(2) + "% Z=" + row722.fullBuildV21Z100Ms + " [" + row722.ciLow100Ms + "," + row722.ciHigh100Ms + "] grd=" + row722.noiseFloorGuard100Ms + " win=" + row722.fullBuildV21Win100,
        );
      }
    }
  }

  const strategies = ["M721", "M722"] as const;
  const gate = evaluateM722FreezeGate({
    workloads,
    expectedStrategies: strategies,
    calibrationPassed: m722Cal.passed,
  });

  const meanM711WallSec = r2(workloads.reduce((a, w) => a + w.m711EvalWallMs, 0) / workloads.length / 1000);
  const meanM722WallSec = r2(workloads.reduce((a, w) => a + w.m722EvalWallMs, 0) / workloads.length / 1000);
  const meanM722TrialCoreMs = r1(workloads.reduce((a, w) => a + w.m722EvalTrialCoreMs, 0) / workloads.length);

  const body = {
    milestone: "M722",
    kind: "m722_dev_comparison",
    attempt,
    generatedAtUtc: new Date().toISOString(),
    honestyLabels: M722_HONESTY_LABELS,
    protocolV21: M722_PROTOCOL_V2_1,
    measurementConfig: M722_MEASUREMENT_CONFIG,
    billing: M722_BILLING,
    freezeGateSpec: M722_FREEZE_GATE,
    seedPairs,
    strategies,
    m711CalibrationReuse: m711Cal,
    m722AaCalibration: m722Cal,
    m721ExperienceReceiptSha256: exp.receiptSha256,
    measurementTimeSummary: {
      meanM711EvalWallSec: meanM711WallSec,
      meanM722EvalWallSec: meanM722WallSec,
      extraEvalWallSecPerWorkload: r2(meanM722WallSec - meanM711WallSec),
      meanM722EvalTrialCoreMs: meanM722TrialCoreMs,
    },
    gateChecks: gate.gateChecks,
    freezeGatePassed: gate.freezeGatePassed,
    computedFromRows: gate.computedFromRows,
    workloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };

  const outRel =
    attempt === 1
      ? M722_DEV_RECEIPT_REL_PATH
      : M722_DEV_RECEIPT_REL_PATH.replace(".json", "-attempt-" + attempt + ".json");
  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log("\n=== M722 DEV GATE ATTEMPT " + attempt + " ===");
  console.log(JSON.stringify({ freezeGatePassed: gate.freezeGatePassed, gateChecks: gate.gateChecks, computedFromRows: gate.computedFromRows, measurementTimeSummary: body.measurementTimeSummary }, null, 2));
  console.log("SEALED " + outRel + " sha=" + receipt.receiptSha256.slice(0, 12));
  if (!gate.freezeGatePassed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
