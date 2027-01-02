/**
 * M721 Two-Pair Full-Build Dev Freeze Gate Comparison (CPU_LIVE):
 *  - Compares M706_AS_INTENDED, M720 (frozen), and M721 side-by-side on the IDENTICAL shared best-free
 *    baseline across two fresh dev pairs: 72100997/8 AND 72100993/4 (16 workloads total).
 *  - PRIMARY VERDICT = FULL-BUILD BILLING (each workload charged its full unamortized artifact build cost
 *    + load/verify + 100% of extra probe pairs). Amortized billing (build/100) reported alongside.
 *  - Uses evaluateM721FreezeGate (unit-tested pure row-direct evaluator).
 *  - ONE CODE PATH with scripts/run-m721-heldout.ts (both call runM721UnifiedDecision).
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
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { ensureM716SharedHarnessObj } from "../src/lib/optimization-intelligence-plane/m716-levers";
import { runM720UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m720-decision-core";
import { loadM720VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m720-experience-store";
import { runM721UnifiedDecision, verifyM721ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m721-decision-core";
import { loadM721VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m721-experience-store";
import { evaluateM721FreezeGate, type M721GateStrategyRow, type M721GateWorkloadRecord } from "../src/lib/optimization-intelligence-plane/m721-gate";
import {
  M721_BILLING,
  M721_DEV_RECEIPT_REL_PATH,
  M721_DEV_SEED_PAIRS,
  M721_HONESTY_LABELS,
  M721_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m721-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const STRATEGIES = ["M706_AS_INTENDED", "M720", "M721"] as const;

interface Row extends M721GateStrategyRow {
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly gateDecision: string;
  readonly keptFallback: boolean;
  readonly retryPairsRun?: number;
  readonly extraProbeCoreMs?: number;
  readonly fullUnamortizedBuildMs?: number;
  readonly billedAmortizedBuildMs?: number;
  readonly billedLoadVerifyMs?: number;
  readonly fullBuildOneTimeMs: number;
  readonly amortizedOneTimeMs: number;
  readonly freshShiyanMs: number;
  readonly fullBuildV21Ci100: readonly [number, number];
  readonly fullBuildV21Guard100Ms: number;
  readonly fullBuildV21Z1000Ms: number;
  readonly fullBuildV21Win1000: boolean;
  readonly amortizedV21Ci100: readonly [number, number];
}

interface WorkloadRecord extends M721GateWorkloadRecord {
  readonly seed: number;
  readonly workloadId: string;
  readonly regime: string;
  readonly isGemm: boolean;
  readonly aaNoiseFloorPct: number;
  readonly rows: readonly Row[];
}

function buildRow(input: {
  strategy: string;
  searchedCandidateId: string;
  deployedCandidateId: string;
  gateDecision: string;
  keptFallback: boolean;
  retryPairsRun?: number;
  extraProbeCoreMs?: number;
  bestFreeArm: BaselineArmId;
  sharedFreeMs: number;
  sharedFree100Ms: number;
  freshShiyanMs: number;
  fullBuildOneTimeMs: number;
  amortizedOneTimeMs: number;
  fullUnamortizedBuildMs?: number;
  billedAmortizedBuildMs?: number;
  billedLoadVerifyMs?: number;
  fullZ100: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  fullZ1000: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  amortZ100: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  answerPassed: boolean;
  inconclusive: boolean;
}): Row {
  const deltaPct = r2(((input.freshShiyanMs - input.sharedFreeMs) / Math.max(1e-6, input.sharedFreeMs)) * 100);
  return {
    strategy: input.strategy,
    searchedCandidateId: input.searchedCandidateId,
    deployedCandidateId: input.deployedCandidateId,
    gateDecision: input.gateDecision,
    keptFallback: input.keptFallback,
    ...(input.retryPairsRun !== undefined ? { retryPairsRun: input.retryPairsRun } : {}),
    ...(input.extraProbeCoreMs !== undefined ? { extraProbeCoreMs: r1(input.extraProbeCoreMs) } : {}),
    bestFreeArm: input.bestFreeArm,
    ...(input.fullUnamortizedBuildMs !== undefined ? { fullUnamortizedBuildMs: r1(input.fullUnamortizedBuildMs) } : {}),
    ...(input.billedAmortizedBuildMs !== undefined ? { billedAmortizedBuildMs: Math.round(input.billedAmortizedBuildMs * 1000) / 1000 } : {}),
    ...(input.billedLoadVerifyMs !== undefined ? { billedLoadVerifyMs: Math.round(input.billedLoadVerifyMs * 1000) / 1000 } : {}),
    fullBuildOneTimeMs: r1(input.fullBuildOneTimeMs),
    amortizedOneTimeMs: r1(input.amortizedOneTimeMs),
    freshShiyanMs: r2(input.freshShiyanMs),
    sharedFreeMs: r2(input.sharedFreeMs),
    perJobDeltaPct: deltaPct,
    free100Ms: r1(input.sharedFree100Ms),
    fullBuildV21Z100Ms: r1(input.fullZ100.median),
    fullBuildV21Ci100: [r1(input.fullZ100.ciLow), r1(input.fullZ100.ciHigh)],
    fullBuildV21Guard100Ms: r1(input.fullZ100.noiseFloorGuardMs),
    fullBuildV21Win100: input.fullZ100.v21Win && input.answerPassed && !input.inconclusive,
    fullBuildV21Inconclusive: input.inconclusive,
    fullBuildV21Z1000Ms: r1(input.fullZ1000.median),
    fullBuildV21Win1000: input.fullZ1000.v21Win && input.answerPassed && !input.inconclusive,
    amortizedV21Z100Ms: r1(input.amortZ100.median),
    amortizedV21Ci100: [r1(input.amortZ100.ciLow), r1(input.amortZ100.ciHigh)],
    amortizedV21Win100: input.amortZ100.v21Win && input.answerPassed && !input.inconclusive,
    answerPassed: input.answerPassed,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const attempt = Number(args.find((a) => a.startsWith("--attempt="))?.split("=")[1] ?? "1");
  const pair1Arg = args.find((a) => a.startsWith("--pair1="))?.split("=")[1];
  const pair2Arg = args.find((a) => a.startsWith("--pair2="))?.split("=")[1];
  const pairs: readonly (readonly [number, number])[] = [
    pair1Arg ? (pair1Arg.split(",").map(Number) as [number, number]) : M721_DEV_SEED_PAIRS[0],
    pair2Arg ? (pair2Arg.split(",").map(Number) as [number, number]) : M721_DEV_SEED_PAIRS[1],
  ];

  const cal = verifyM721ReusedCalibration();
  if (!cal.passed) throw new Error("M721_CALIBRATION_FAILED");
  const exp720Obj = loadM720VerifiedExperience();
  const exp721Obj = loadM721VerifiedExperience();

  ensureM706Binaries();
  ensureM711Binaries();
  ensureM716SharedHarnessObj();
  const host706 = readM706HostProfile();
  const host711 = readM711HostProfile();

  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;

  const runRoot = "/tmp/m721-dev-attempt-" + attempt;
  mkdirSync(runRoot, { recursive: true });

  const allWorkloads: WorkloadRecord[] = [];
  for (let pi = 0; pi < pairs.length; pi++) {
    const pairSeeds = pairs[pi]!;
    for (const seed of pairSeeds) {
      const ws = deriveWorkloads(seed, "dev" as "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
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
        const rows: Row[] = [];

        // 1. M706_AS_INTENDED
        {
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
          const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M721_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
          const z6_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          const z6_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          rows.push(
            buildRow({
              strategy: "M706_AS_INTENDED",
              searchedCandidateId: c6.candidateId,
              deployedCandidateId: dep6.candidateId,
              gateDecision: g6.triggered ? "PAYBACK_SKIP" : rg6 ? "CONFIRM_REJECT" : "DEPLOY",
              keptFallback: fb6,
              bestFreeArm: sharedFree.arm,
              sharedFreeMs: sharedFree.exec,
              sharedFree100Ms: sharedFree100,
              freshShiyanMs: f6,
              fullBuildOneTimeMs: s6 + exp706 + v6,
              amortizedOneTimeMs: s6 + exp706 + v6,
              fullZ100: z6_100,
              fullZ1000: z6_1000,
              amortZ100: z6_100,
              answerPassed: p6Pairs.allAnswerPassed,
              inconclusive: p6Pairs.inconclusive,
            }),
          );
        }

        // 2. M720 (frozen)
        {
          const dec20 = await runM720UnifiedDecision({
            workload: w,
            bestFreeArm: sharedFree.arm,
            measuredBestFreeCoreMs: sharedFree.exec,
            bestFreeCandidate: sharedFree.lastCand,
            prebuiltManifest: exp720Obj.prebuiltManifest,
            priors: exp720Obj.priors,
            preProbeRoutingCoreMs: exp720Obj.preProbeRoutingCoreMs,
            host: host711,
            noiseFloorPct: aa.noiseFloorPct,
            workDir: path.join(wdir, "M720"),
            searchSeeds: seeds,
            confirmSeed: seed + wi * 751,
            contextLabel: seed + ":" + w.workloadId + ":M720",
          });
          const f20 = dec20.keptFallback ? sharedFree.exec : (dec20.confirmation?.medianCandidateCoreMs ?? dec20.candidateOnlyMedianCoreMs ?? sharedFree.exec);
          const fixed20Full = dec20.fullUnamortizedBuildMs + dec20.billedLoadVerifyMs + dec20.verificationCoreMs;
          const fixed20Amort = dec20.billedAmortizedArtifactCoreMs + dec20.verificationCoreMs;
          const p20Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec20.deployedCandidate, pairs: M721_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 263 + 720, workDir: path.join(wdir, "v21-M720"), tag: "m720" });
          const fullZ100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p20Pairs.pairedDiffs, freeExecBlockMs: p20Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec20.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed20Full, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          const fullZ1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p20Pairs.pairedDiffs, freeExecBlockMs: p20Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec20.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed20Full, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          const amortZ100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p20Pairs.pairedDiffs, freeExecBlockMs: p20Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec20.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed20Amort, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          rows.push(
            buildRow({
              strategy: "M720",
              searchedCandidateId: dec20.searchedCandidateId,
              deployedCandidateId: dec20.deployedCandidateId,
              gateDecision: dec20.action,
              keptFallback: dec20.keptFallback,
              bestFreeArm: sharedFree.arm,
              sharedFreeMs: sharedFree.exec,
              sharedFree100Ms: sharedFree100,
              freshShiyanMs: f20,
              fullBuildOneTimeMs: dec20.totalFullBuildOneTimeCoreMs,
              amortizedOneTimeMs: dec20.totalAmortizedOneTimeCoreMs,
              fullUnamortizedBuildMs: dec20.fullUnamortizedBuildMs,
              billedAmortizedBuildMs: dec20.billedAmortizedBuildMs,
              billedLoadVerifyMs: dec20.billedLoadVerifyMs,
              fullZ100,
              fullZ1000,
              amortZ100,
              answerPassed: p20Pairs.allAnswerPassed,
              inconclusive: p20Pairs.inconclusive,
            }),
          );
        }

        // 3. M721 (candidate)
        {
          const dec21 = await runM721UnifiedDecision({
            workload: w,
            bestFreeArm: sharedFree.arm,
            measuredBestFreeCoreMs: sharedFree.exec,
            bestFreeCandidate: sharedFree.lastCand,
            prebuiltManifest: exp721Obj.prebuiltManifest,
            preProbePriors: exp721Obj.preProbePriors,
            preProbeRoutingCoreMs: exp721Obj.preProbeRoutingCoreMs,
            classPriors: exp721Obj.classPriors,
            config: exp721Obj.selectedConfig,
            host: host711,
            noiseFloorPct: aa.noiseFloorPct,
            workDir: path.join(wdir, "M721"),
            searchSeeds: seeds,
            confirmSeed: seed + wi * 751,
            contextLabel: seed + ":" + w.workloadId + ":M721",
          });
          const f21 = dec21.keptFallback ? sharedFree.exec : (dec21.candidateOnlyMedianCoreMs ?? sharedFree.exec);
          const fixed21Full = dec21.fullUnamortizedBuildMs + dec21.billedLoadVerifyMs + dec21.extraProbeCoreMs;
          const fixed21Amort = dec21.billedAmortizedArtifactCoreMs + dec21.extraProbeCoreMs;
          const p21Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec21.deployedCandidate, pairs: M721_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 263 + 721, workDir: path.join(wdir, "v21-M721"), tag: "m721" });
          const fullZ100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p21Pairs.pairedDiffs, freeExecBlockMs: p21Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec21.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed21Full, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          const fullZ1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p21Pairs.pairedDiffs, freeExecBlockMs: p21Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec21.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed21Full, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          const amortZ100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p21Pairs.pairedDiffs, freeExecBlockMs: p21Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec21.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed21Amort, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M721_PROTOCOL_V2_1.alphaOneSided });
          rows.push(
            buildRow({
              strategy: "M721",
              searchedCandidateId: dec21.searchedCandidateId,
              deployedCandidateId: dec21.deployedCandidateId,
              gateDecision: dec21.action,
              keptFallback: dec21.keptFallback,
              retryPairsRun: dec21.retryPairsRun,
              extraProbeCoreMs: dec21.extraProbeCoreMs,
              bestFreeArm: sharedFree.arm,
              sharedFreeMs: sharedFree.exec,
              sharedFree100Ms: sharedFree100,
              freshShiyanMs: f21,
              fullBuildOneTimeMs: dec21.totalFullBuildOneTimeCoreMs,
              amortizedOneTimeMs: dec21.totalAmortizedOneTimeCoreMs,
              fullUnamortizedBuildMs: dec21.fullUnamortizedBuildMs,
              billedAmortizedBuildMs: dec21.billedAmortizedBuildMs,
              billedLoadVerifyMs: dec21.billedLoadVerifyMs,
              fullZ100,
              fullZ1000,
              amortZ100,
              answerPassed: p21Pairs.allAnswerPassed,
              inconclusive: p21Pairs.inconclusive,
            }),
          );
        }

        const r20 = rows.find((r) => r.strategy === "M720")!;
        const r21 = rows.find((r) => r.strategy === "M721")!;
        console.log(
          "[DEV p" + (pi + 1) + "] " + w.workloadId + " (" + regime + "): " +
          "M720=" + r20.gateDecision + " fullZ=" + r20.fullBuildV21Z100Ms + "ms win=" + r20.fullBuildV21Win100 +
          " | M721=" + r21.gateDecision + " fullZ=" + r21.fullBuildV21Z100Ms + "ms win=" + r21.fullBuildV21Win100 +
          " (extraProbe=" + (r21.extraProbeCoreMs ?? 0) + "ms)",
        );

        allWorkloads.push({
          pairIndex: pi,
          seed,
          workloadId: w.workloadId,
          regime,
          isGemm,
          aaNoiseFloorPct: r2(aa.noiseFloorPct),
          sharedBestFreeArm: sharedFree.arm,
          sharedFreeMs: r2(sharedFree.exec),
          sharedFree100Ms: r1(sharedFree100),
          rows,
        });
      }
    }
  }

  const gate = evaluateM721FreezeGate({
    workloads: allWorkloads,
    expectedStrategies: STRATEGIES,
    calibrationPassed: cal.passed,
  });

  const gemmM721Wins = allWorkloads.filter((w) => w.isGemm && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100)).length;
  const fusedM721Wins = allWorkloads.filter((w) => !w.isGemm && w.rows.some((r) => r.strategy === "M721" && r.fullBuildV21Win100)).length;
  const gemmM720Wins = allWorkloads.filter((w) => w.isGemm && w.rows.some((r) => r.strategy === "M720" && r.fullBuildV21Win100)).length;
  const fusedM720Wins = allWorkloads.filter((w) => !w.isGemm && w.rows.some((r) => r.strategy === "M720" && r.fullBuildV21Win100)).length;

  const body = {
    milestone: "M721",
    kind: "m721_dev_freeze_gate_comparison",
    attempt,
    executedAtUtc: new Date().toISOString(),
    honestyLabels: M721_HONESTY_LABELS,
    billing: M721_BILLING,
    pairs,
    strategies: STRATEGIES,
    calibrationReuse: cal,
    experienceReceiptSha256: exp721Obj.receiptSha256,
    selectedConfig: exp721Obj.selectedConfig,
    gateChecks: gate.gateChecks,
    freezeGatePassed: gate.freezeGatePassed,
    computedFromRows: {
      ...gate.computedFromRows,
      gemmM721FullBuildWins: gemmM721Wins,
      fusedM721FullBuildWins: fusedM721Wins,
      gemmM720FullBuildWins: gemmM720Wins,
      fusedM720FullBuildWins: fusedM720Wins,
    },
    workloads: allWorkloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel =
    attempt === 1
      ? M721_DEV_RECEIPT_REL_PATH
      : "src/lib/optimization-intelligence-plane/receipts/m721-dev-comparison-attempt-" + attempt + ".json";
  writeFileSync(path.join(process.cwd(), outRel), JSON.stringify(receipt, null, 2) + "\n", "utf8");

  console.log("=== M721 DEV FREEZE GATE SUMMARY (attempt " + attempt + ") ===");
  console.log(JSON.stringify({ freezeGatePassed: gate.freezeGatePassed, gateChecks: gate.gateChecks, computedFromRows: body.computedFromRows }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
