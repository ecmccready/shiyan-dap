/**
 * M718 Two-Pair Dev Freeze Gate Comparison (CPU_LIVE):
 *  - Compares M706_AS_INTENDED, M716, M717, and M718 side-by-side on the IDENTICAL shared best-free baseline
 *    across two fresh dev pairs: 71800997/8 AND 71800993/4 (16 workloads total).
 *  - Uses evaluateM718FreezeGate (unit-tested pure row-direct evaluator) so no comparator can ever alias M718.
 *  - Reports BOTH pre-registered billing AND full-build sensitivity for M718 (and M717).
 *  - ONE CODE PATH with scripts/run-m718-heldout.ts (both call runM718UnifiedDecision).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  confirmM706PairedWithSearchReuse,
  evaluateM706PaybackGate,
  runM706ShiyanArm,
  type M706PairedSearchSample,
  type M706TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m706-engine";
import { ensureM706Binaries, m706BinaryForBackend, m706MatrixLeverSpace, readM706HostProfile } from "../src/lib/optimization-intelligence-plane/m706-levers";
import { M706_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m706-protocol";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM716UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import { ensureM716SharedHarnessObj, M716WithinRunCompileCache } from "../src/lib/optimization-intelligence-plane/m716-levers";
import { runM717UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import { runM718UnifiedDecision, verifyM718ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import { evaluateM718FreezeGate } from "../src/lib/optimization-intelligence-plane/m718-gate";
import {
  M718_DEV_RECEIPT_REL_PATH,
  M718_DEV_SEED_PAIRS,
  M718_FREEZE_GATE,
  M718_HONESTY_LABELS,
  M718_PREBUILT_BILLING,
  M718_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m718-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

type StrategyId = "M706_AS_INTENDED" | "M716" | "M717" | "M718";
const STRATEGIES: readonly StrategyId[] = ["M706_AS_INTENDED", "M716", "M717", "M718"];
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

interface Row {
  readonly strategy: StrategyId;
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly gateDecision: string;
  readonly bestFreeArm: BaselineArmId;
  readonly billedArtifactCoreMs?: number;
  readonly billedLoadVerifyMs?: number;
  readonly fullUnamortizedBuildMs?: number;
  readonly fullBuildV21Z100Ms?: number;
  readonly fullBuildV21Win100?: boolean;
  readonly totalOneTimeMs: number;
  readonly freshShiyanMs: number;
  readonly sharedFreeMs: number;
  readonly perJobDeltaPct: number;
  readonly free100Ms: number;
  readonly econValue100Ms: number;
  readonly v1Win100: boolean;
  readonly v1Win1000: boolean;
  readonly v21Z100Ms: number;
  readonly v21Ci100: readonly [number, number];
  readonly v21Guard100Ms: number;
  readonly v21Win100: boolean;
  readonly v21Z1000Ms: number;
  readonly v21Ci1000: readonly [number, number];
  readonly v21Guard1000Ms: number;
  readonly v21Win1000: boolean;
  readonly v21Inconclusive: boolean;
  readonly answerPassed: boolean;
}

interface WorkloadRecord {
  readonly pairIndex: number;
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: string;
  readonly isGemm: boolean;
  readonly shape: string;
  readonly aaNoiseFloorPct: number;
  readonly sharedBestFreeArm: BaselineArmId;
  readonly sharedFreeMs: number;
  readonly sharedFree100Ms: number;
  readonly rows: readonly Row[];
}

function summarize(ws: readonly WorkloadRecord[], strategy: StrategyId, filter?: (w: WorkloadRecord) => boolean) {
  const sel = filter ? ws.filter(filter) : ws;
  const rs = sel.map((w) => w.rows.find((r) => r.strategy === strategy)!);
  const fullBuildWins = rs.filter((r) => r.fullBuildV21Win100 === true).length;
  const hasFullBuild = rs.some((r) => r.fullBuildV21Z100Ms !== undefined);
  return {
    workloads: rs.length,
    v21N100Wins: rs.filter((r) => r.v21Win100).length,
    v21N1000Wins: rs.filter((r) => r.v21Win1000).length,
    v1N100Wins: rs.filter((r) => r.v1Win100).length,
    v1N1000Wins: rs.filter((r) => r.v1Win1000).length,
    totalPairedEcon100Ms: r1(rs.reduce((a, r) => a + r.v21Z100Ms, 0)),
    totalPairedEcon1000Ms: r1(rs.reduce((a, r) => a + r.v21Z1000Ms, 0)),
    worstPerJobDeltaPct: rs.length ? r2(Math.max(...rs.map((r) => r.perJobDeltaPct))) : 0,
    meanOneTimeMs: rs.length ? r1(rs.reduce((a, r) => a + r.totalOneTimeMs, 0) / rs.length) : 0,
    inconclusive: rs.filter((r) => r.v21Inconclusive).length,
    answerPasses: rs.filter((r) => r.answerPassed).length,
    ...(hasFullBuild
      ? {
          fullBuildV21N100Wins: fullBuildWins,
          fullBuildTotalPairedEcon100Ms: r1(rs.reduce((a, r) => a + (r.fullBuildV21Z100Ms ?? 0), 0)),
        }
      : {}),
  };
}

function buildRow(input: {
  strategy: StrategyId;
  searchedCandidateId: string;
  deployedCandidateId: string;
  gateDecision: string;
  bestFreeArm: BaselineArmId;
  billedArtifactCoreMs?: number;
  billedLoadVerifyMs?: number;
  fullUnamortizedBuildMs?: number;
  fullBuildZ100?: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  totalOneTimeMs: number;
  freshShiyanMs: number;
  sharedFreeMs: number;
  sharedFree100Ms: number;
  sharedFreeCi100: { ciLow: number; ciHigh: number };
  sharedFreeCi1000: { ciLow: number; ciHigh: number };
  v1Ci100: { ciLow: number; ciHigh: number };
  v1Ci1000: { ciLow: number; ciHigh: number };
  z100: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  z1000: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  inconclusive: boolean;
  answerPassed: boolean;
}): Row {
  const deltaPct = r2(((input.freshShiyanMs - input.sharedFreeMs) / Math.max(1e-6, input.sharedFreeMs)) * 100);
  return {
    strategy: input.strategy,
    searchedCandidateId: input.searchedCandidateId,
    deployedCandidateId: input.deployedCandidateId,
    gateDecision: input.gateDecision,
    bestFreeArm: input.bestFreeArm,
    ...(input.billedArtifactCoreMs !== undefined ? { billedArtifactCoreMs: Math.round(input.billedArtifactCoreMs * 1000) / 1000 } : {}),
    ...(input.billedLoadVerifyMs !== undefined ? { billedLoadVerifyMs: Math.round(input.billedLoadVerifyMs * 1000) / 1000 } : {}),
    ...(input.fullUnamortizedBuildMs !== undefined ? { fullUnamortizedBuildMs: r1(input.fullUnamortizedBuildMs) } : {}),
    ...(input.fullBuildZ100 !== undefined
      ? {
          fullBuildV21Z100Ms: r1(input.fullBuildZ100.median),
          fullBuildV21Win100: input.fullBuildZ100.v21Win && input.answerPassed && !input.inconclusive,
        }
      : {}),
    totalOneTimeMs: r1(input.totalOneTimeMs),
    freshShiyanMs: r2(input.freshShiyanMs),
    sharedFreeMs: r2(input.sharedFreeMs),
    perJobDeltaPct: deltaPct,
    free100Ms: r1(input.sharedFree100Ms),
    econValue100Ms: r1(input.z100.median),
    v1Win100: input.v1Ci100.ciHigh < input.sharedFreeCi100.ciLow && input.answerPassed && !input.inconclusive,
    v1Win1000: input.v1Ci1000.ciHigh < input.sharedFreeCi1000.ciLow && input.answerPassed && !input.inconclusive,
    v21Z100Ms: r1(input.z100.median),
    v21Ci100: [r1(input.z100.ciLow), r1(input.z100.ciHigh)],
    v21Guard100Ms: r1(input.z100.noiseFloorGuardMs),
    v21Win100: input.z100.v21Win && input.answerPassed && !input.inconclusive,
    v21Z1000Ms: r1(input.z1000.median),
    v21Ci1000: [r1(input.z1000.ciLow), r1(input.z1000.ciHigh)],
    v21Guard1000Ms: r1(input.z1000.noiseFloorGuardMs),
    v21Win1000: input.z1000.v21Win && input.answerPassed && !input.inconclusive,
    v21Inconclusive: input.inconclusive,
    answerPassed: input.answerPassed,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const attempt = Number(args.find((a) => a.startsWith("--attempt="))?.split("=")[1] ?? "1");
  const pair1Arg = args.find((a) => a.startsWith("--pair1="))?.split("=")[1];
  const pair2Arg = args.find((a) => a.startsWith("--pair2="))?.split("=")[1];
  const pairs: readonly (readonly [number, number])[] = [
    pair1Arg ? (pair1Arg.split(",").map(Number) as [number, number]) : M718_DEV_SEED_PAIRS[0],
    pair2Arg ? (pair2Arg.split(",").map(Number) as [number, number]) : M718_DEV_SEED_PAIRS[1],
  ];

  const cal = verifyM718ReusedCalibration();
  if (!cal.passed) throw new Error("M718_CALIBRATION_FAILED");
  const exp716Obj = loadM716VerifiedExperience();
  const exp717Obj = loadM717VerifiedExperience();
  const exp718Obj = loadM718VerifiedExperience();

  ensureM706Binaries();
  ensureM711Binaries();
  ensureM716SharedHarnessObj();
  const host706 = readM706HostProfile();
  const host711 = readM711HostProfile();

  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;

  const runRoot = "/tmp/m718-dev-attempt-" + attempt;
  mkdirSync(runRoot, { recursive: true });

  const allWorkloads: WorkloadRecord[] = [];
  for (let pi = 0; pi < pairs.length; pi++) {
    const pairSeeds = pairs[pi]!;
    const m716Cache = new M716WithinRunCompileCache(path.join(runRoot, "m716-cache-pair-" + pi));
    console.log("\n=== M718 DEV PAIR " + (pi + 1) + " seeds=" + pairSeeds.join(",") + " ===");

    for (const seed of pairSeeds) {
      const ws = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
      for (let wi = 0; wi < ws.length; wi++) {
        const w = ws[wi]!;
        const wdir = path.join(runRoot, "pair" + pi, String(seed), w.workloadId);
        mkdirSync(wdir, { recursive: true });
        const regime = m712RegimeFor(w);
        const isGemm = w.kernelFamily === "batched_gemm";

        const aa = await measureM711Aa(w, path.join(wdir, "aa"), seed + wi * 31);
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
            recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
          }
          const searchSamples = recs.map((r) => r.searchCostMs);
          const execSamples = recs.map((r) => r.chosen.costMs);
          const search = median(searchSamples);
          const exec = median(execSamples);
          freeByArm.push({ arm, search, searchSamples, exec, execSamples, total100: search + 100 * exec, lastCand: recs[recs.length - 1]!.chosen.candidate });
        }
        freeByArm.sort((a, b) => a.total100 - b.total100);
        const sharedFree = freeByArm[0]!;
        const expertEntry = freeByArm.find((f) => f.arm === "EXPERT_SETUP")!;
        const sharedFree100 = sharedFree.total100;
        const sharedFreeCi100 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi * 31 + 1 });
        const sharedFreeCi1000 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 1000, seed: seed + wi * 31 + 2 });

        const rows: Row[] = [];

        // 1. M706_AS_INTENDED
        const sp6 = m706MatrixLeverSpace(w, host706);
        const r6Recs = [];
        for (const s of seeds) r6Recs.push(await runM706ShiyanArm({ arm: "M706_REUSE", workload: w, space: sp6, training: t706, workDir: path.join(wdir, "M706-" + s), pairSeed: s }));
        const s6Samples = r6Recs.map((r) => r.searchCostMs);
        const s6 = median(s6Samples);
        const c6 = r6Recs[r6Recs.length - 1]!.chosen.candidate;
        const ps6: M706PairedSearchSample[] = r6Recs.map((r) => r.pairedSearchSample).filter((p): p is M706PairedSearchSample => p !== undefined && p.answerPassed && !p.excluded);
        const cm6 = ps6.length ? median(ps6.map((p) => p.candCoreMs)) : median(r6Recs.map((r) => r.chosen.costMs));
        const pr6 = ps6.map((p) => p.baseCoreMs);
        const g6 = evaluateM706PaybackGate({ workload: w, measuredShiyanCoreMs: cm6, liveFallbackCoreMs: pr6.length ? median(pr6) : undefined, searchCostMs: s6, amortizedExperienceCoreMs: exp706, training: t706, canReusePairedSearchForStage1: true });
        const cf6 = g6.triggered ? null : await confirmM706PairedWithSearchReuse({ workload: w, candidate: c6, baseline: sharedFree.lastCand, workDir: path.join(wdir, "conf-M706"), seed: seed + wi * 303, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: s6 + exp706, pairedSearchSamples: ps6 });
        const rg6 = !g6.triggered && cf6 !== null && (!cf6.answerCheckPassed || cf6.medianCandidateCoreMs >= cf6.medianBaselineCoreMs);
        const fb6 = g6.triggered || rg6;
        const dep6Raw = fb6 ? expertEntry.lastCand : c6;
        const dep6: CandidateSpec = fb6 ? dep6Raw : { ...dep6Raw, payload: { ...dep6Raw.payload, binaryPath: m706BinaryForBackend(String(dep6Raw.payload.backend ?? "naive")) } };
        const v6 = cf6 ? cf6.verificationCoreMs : 0;
        const f6 = fb6 ? expertEntry.exec : (cf6?.medianCandidateCoreMs ?? cm6);
        const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M718_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
        rows.push(buildRow({
          strategy: "M706_AS_INTENDED",
          searchedCandidateId: c6.candidateId,
          deployedCandidateId: dep6.candidateId,
          gateDecision: g6.triggered ? "PAYBACK_SKIP" : rg6 ? "CONFIRM_REJECT" : "DEPLOY",
          bestFreeArm: sharedFree.arm,
          totalOneTimeMs: s6 + exp706 + v6,
          freshShiyanMs: f6,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: s6Samples, execSamples: p6Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp706 + v6, jobs: 100, seed: seed + wi * 191 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: s6Samples, execSamples: p6Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp706 + v6, jobs: 1000, seed: seed + wi * 191 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p6Pairs.inconclusive,
          answerPassed: p6Pairs.allAnswerPassed,
        }));

        // 2. M716
        const dec16 = await runM716UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          admittedSpecialists: exp716Obj.admittedSpecialists,
          priors: exp716Obj.bestFreeSkipPriors,
          preProbeRoutingCoreMs: exp716Obj.preProbeRoutingCoreMs,
          compileCache: m716Cache,
          host: host711,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wdir, "M716"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 733,
          contextLabel: seed + ":" + w.workloadId + ":M716",
        });
        const f16 = dec16.keptFallback ? sharedFree.exec : (dec16.confirmation?.medianCandidateCoreMs ?? dec16.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const fixed16 = dec16.billedCompileCoreMs + dec16.verificationCoreMs;
        const p16Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec16.deployedCandidate, pairs: M718_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 251 + 716, workDir: path.join(wdir, "v21-M716"), tag: "m716" });
        rows.push(buildRow({
          strategy: "M716",
          searchedCandidateId: dec16.searchedCandidateId,
          deployedCandidateId: dec16.deployedCandidateId,
          gateDecision: dec16.action,
          bestFreeArm: sharedFree.arm,
          totalOneTimeMs: dec16.totalOneTimeCoreMs,
          freshShiyanMs: f16,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 100, seed: seed + wi * 251 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 1000, seed: seed + wi * 251 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p16Pairs.inconclusive,
          answerPassed: p16Pairs.allAnswerPassed,
        }));

        // 3. M717
        const dec17 = await runM717UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: exp717Obj.prebuiltManifest,
          priors: exp717Obj.bestFreeSkipPriors,
          preProbeRoutingCoreMs: exp717Obj.preProbeRoutingCoreMs,
          host: host711,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wdir, "M717"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 743,
          contextLabel: seed + ":" + w.workloadId + ":M717",
        });
        const f17 = dec17.keptFallback ? sharedFree.exec : (dec17.confirmation?.medianCandidateCoreMs ?? dec17.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const fixed17 = dec17.billedArtifactCoreMs + dec17.verificationCoreMs;
        const fixed17Full = dec17.fullUnamortizedBuildMs + dec17.billedLoadVerifyMs + dec17.verificationCoreMs;
        const p17Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec17.deployedCandidate, pairs: M718_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 257 + 717, workDir: path.join(wdir, "v21-M717"), tag: "m717" });
        rows.push(buildRow({
          strategy: "M717",
          searchedCandidateId: dec17.searchedCandidateId,
          deployedCandidateId: dec17.deployedCandidateId,
          gateDecision: dec17.action,
          bestFreeArm: sharedFree.arm,
          billedArtifactCoreMs: dec17.billedArtifactCoreMs,
          billedLoadVerifyMs: dec17.billedLoadVerifyMs,
          fullUnamortizedBuildMs: dec17.fullUnamortizedBuildMs,
          fullBuildZ100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17Full, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          totalOneTimeMs: dec17.totalOneTimeCoreMs,
          freshShiyanMs: f17,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 100, seed: seed + wi * 257 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 1000, seed: seed + wi * 257 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p17Pairs.inconclusive,
          answerPassed: p17Pairs.allAnswerPassed,
        }));

        // 4. M718
        const dec18 = await runM718UnifiedDecision({
          workload: w,
          bestFreeArm: sharedFree.arm,
          measuredBestFreeCoreMs: sharedFree.exec,
          bestFreeCandidate: sharedFree.lastCand,
          prebuiltManifest: exp718Obj.prebuiltManifest,
          priors: exp718Obj.bestFreeSkipPriors,
          preProbeRoutingCoreMs: exp718Obj.preProbeRoutingCoreMs,
          host: host711,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wdir, "M718"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 751,
          contextLabel: seed + ":" + w.workloadId + ":M718",
        });
        const f18 = dec18.keptFallback ? sharedFree.exec : (dec18.confirmation?.medianCandidateCoreMs ?? dec18.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const fixed18 = dec18.billedArtifactCoreMs + dec18.verificationCoreMs;
        const fixed18Full = dec18.fullUnamortizedBuildMs + dec18.billedLoadVerifyMs + dec18.verificationCoreMs;
        const p18Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec18.deployedCandidate, pairs: M718_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 263 + 718, workDir: path.join(wdir, "v21-M718"), tag: "m718" });
        rows.push(buildRow({
          strategy: "M718",
          searchedCandidateId: dec18.searchedCandidateId,
          deployedCandidateId: dec18.deployedCandidateId,
          gateDecision: dec18.action,
          bestFreeArm: sharedFree.arm,
          billedArtifactCoreMs: dec18.billedArtifactCoreMs,
          billedLoadVerifyMs: dec18.billedLoadVerifyMs,
          fullUnamortizedBuildMs: dec18.fullUnamortizedBuildMs,
          fullBuildZ100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18Full, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          totalOneTimeMs: dec18.totalOneTimeCoreMs,
          freshShiyanMs: f18,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 100, seed: seed + wi * 263 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec18.probeSearchSamplesMs, execSamples: p18Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed18, jobs: 1000, seed: seed + wi * 263 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p18Pairs.pairedDiffs, freeExecBlockMs: p18Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec18.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed18, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M718_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p18Pairs.inconclusive,
          answerPassed: p18Pairs.allAnswerPassed,
        }));

        allWorkloads.push({
          pairIndex: pi,
          seed,
          workloadId: w.workloadId,
          regime,
          isGemm,
          shape: w.m + "x" + w.n + "x" + w.k,
          aaNoiseFloorPct: r2(aa.noiseFloorPct),
          sharedBestFreeArm: sharedFree.arm,
          sharedFreeMs: r2(sharedFree.exec),
          sharedFree100Ms: r1(sharedFree100),
          rows,
        });

        const r18 = rows.find((r) => r.strategy === "M718")!;
        const r17 = rows.find((r) => r.strategy === "M717")!;
        console.log(
          "  " + w.workloadId + " (" + regime + " " + w.m + "x" + w.n + "x" + w.k + ") free=" + sharedFree.arm + "@" + r2(sharedFree.exec) + "ms | " +
            "M718=" + r18.gateDecision + " Δ=" + r18.perJobDeltaPct + "% Z100=" + r18.v21Z100Ms + " win=" + r18.v21Win100 + " (FB=" + r18.fullBuildV21Z100Ms + "/" + r18.fullBuildV21Win100 + ")" +
            " | M717=" + r17.gateDecision + " Z100=" + r17.v21Z100Ms + " win=" + r17.v21Win100,
        );
      }
    }
  }

  // Row-direct freeze gate evaluation (unit-tested against M717 comparator bug)
  const gateEval = evaluateM718FreezeGate({
    workloads: allWorkloads,
    expectedStrategies: STRATEGIES,
    calibrationPassed: cal.passed,
  });

  const byPair = pairs.map((p, pi) => {
    const pws = allWorkloads.filter((w) => w.pairIndex === pi);
    return {
      pairIndex: pi,
      seeds: p,
      byStrategy: Object.fromEntries(STRATEGIES.map((s) => [s, summarize(pws, s)])),
      gemmOnlyByStrategy: Object.fromEntries(STRATEGIES.map((s) => [s, summarize(pws, s, (w) => w.isGemm)])),
      fusedOnlyByStrategy: Object.fromEntries(STRATEGIES.map((s) => [s, summarize(pws, s, (w) => !w.isGemm)])),
    };
  });
  const overall = Object.fromEntries(STRATEGIES.map((s) => [s, summarize(allWorkloads, s)]));
  const gemmOnlyOverall = Object.fromEntries(STRATEGIES.map((s) => [s, summarize(allWorkloads, s, (w) => w.isGemm)]));
  const fusedOnlyOverall = Object.fromEntries(STRATEGIES.map((s) => [s, summarize(allWorkloads, s, (w) => !w.isGemm)]));

  const body = {
    milestone: "M718" as const,
    kind: "M718_DEV_COMPARISON" as const,
    attempt,
    executedAtUtc: new Date().toISOString(),
    honestyLabels: M718_HONESTY_LABELS,
    devSeedPairs: pairs,
    strategies: STRATEGIES,
    prebuiltBilling: M718_PREBUILT_BILLING,
    freezeGateSpec: M718_FREEZE_GATE,
    admittedSpecialists: exp718Obj.admittedSpecialists,
    prebuiltManifest: exp718Obj.prebuiltManifest,
    calibrationReuse: cal,
    byPair,
    overall,
    gemmOnlyOverall,
    fusedOnlyOverall,
    computedFromRows: gateEval.computedFromRows,
    gateChecks: gateEval.gateChecks,
    freezeGatePassed: gateEval.freezeGatePassed,
    workloads: allWorkloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = attempt === 1 ? M718_DEV_RECEIPT_REL_PATH : "src/lib/optimization-intelligence-plane/receipts/m718-dev-comparison-attempt-" + attempt + ".json";
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("\n=== M718 DEV SUMMARY (attempt " + attempt + ") ===");
  for (const s of STRATEGIES) {
    const o = overall[s]!;
    const g = gemmOnlyOverall[s]!;
    const f = fusedOnlyOverall[s]!;
    console.log(
      "  " + s.padEnd(17) +
        " | v2.1@100=" + o.v21N100Wins + "/16 (gemm=" + g.v21N100Wins + "/8, fused=" + f.v21N100Wins + "/8)" +
        " | econ100=" + o.totalPairedEcon100Ms + "ms | worst=" + o.worstPerJobDeltaPct + "% | mean1x=" + o.meanOneTimeMs + "ms" +
        ("fullBuildV21N100Wins" in o ? " | fullBuild=" + o.fullBuildV21N100Wins + "/16 (" + o.fullBuildTotalPairedEcon100Ms + "ms)" : ""),
    );
  }
  console.log("  Pair1 M718=" + gateEval.computedFromRows.pair1M718Wins + "/8 | Pair2 M718=" + gateEval.computedFromRows.pair2M718Wins + "/8");
  console.log("  GateChecks:", JSON.stringify(gateEval.gateChecks));
  console.log("  FREEZE_GATE_PASSED=" + gateEval.freezeGatePassed + " | receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
