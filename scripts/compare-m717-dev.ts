/**
 * M716 Two-Pair Dev Comparison & Strict In-Code Freeze Gate (CPU_LIVE).
 *  - Compares M706_AS_INTENDED, M711, M714, M715, M716 side-by-side on identical shared baselines.
 *  - Default pairs: 71600997/8 AND 71600993/4 (16 fresh dev workloads).
 *  - Uses ONE fresh M716WithinRunCompileCache per dev pair (billed cold misses, 0ms cache hits, 0ms on skip).
 *  - Reports gemm-only AND fused-only tallies separately.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { confirmM706PairedWithSearchReuse, evaluateM706PaybackGate, runM706ShiyanArm, type M706PairedSearchSample, type M706TrainingReceipt } from "../src/lib/optimization-intelligence-plane/m706-engine";
import { ensureM706Binaries, m706BinaryForBackend, m706MatrixLeverSpace, readM706HostProfile } from "../src/lib/optimization-intelligence-plane/m706-levers";
import { M706_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m706-protocol";
import { runM711UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m711-decision-core";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711Aa,
  measureM711InterleavedPairs,
  runM711BaselineArm,
  runM711ShiyanArm,
  type M711TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M711_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m711-protocol";
import { m712RegimeFor } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM714SymmetricPairedSearchProbe, runM714UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";
import { runM715UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import { ensureM715Binaries, m715MatrixLeverSpace } from "../src/lib/optimization-intelligence-plane/m715-levers";
import { runM716UnifiedDecision, verifyM716ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import { ensureM716SharedHarnessObj, M716WithinRunCompileCache } from "../src/lib/optimization-intelligence-plane/m716-levers";
import { runM717UnifiedDecision, verifyM717ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m717-decision-core";
import { loadM717VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m717-experience-store";
import {
  M717_DEV_RECEIPT_REL_PATH,
  M717_DEV_SEED_PAIRS,
  M717_FREEZE_GATE,
  M717_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m717-protocol";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

type StrategyId = "M706_AS_INTENDED" | "M711" | "M714" | "M715" | "M716" | "M717";
const STRATEGIES: readonly StrategyId[] = ["M706_AS_INTENDED", "M711", "M714", "M715", "M716", "M717"];
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

interface Row {
  readonly strategy: StrategyId;
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly gateDecision: string;
  readonly bestFreeArm: BaselineArmId;
  readonly compileCacheHit?: boolean;
  readonly billedCompileMs?: number;
  readonly billedArtifactCoreMs?: number;
  readonly billedLoadVerifyMs?: number;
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

interface StrategySummary {
  readonly workloads: number;
  readonly v21N100Wins: number;
  readonly v21N1000Wins: number;
  readonly v1N100Wins: number;
  readonly v1N1000Wins: number;
  readonly totalPairedEcon100Ms: number;
  readonly totalPairedEcon1000Ms: number;
  readonly worstPerJobDeltaPct: number;
  readonly meanOneTimeMs: number;
  readonly inconclusive: number;
  readonly answerPasses: number;
}

function summarize(ws: readonly WorkloadRecord[], strategy: StrategyId): StrategySummary {
  const rs = ws.map((w) => w.rows.find((r) => r.strategy === strategy)!);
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
  };
}

function buildRow(input: {
  strategy: StrategyId;
  searchedCandidateId: string;
  deployedCandidateId: string;
  gateDecision: string;
  bestFreeArm: BaselineArmId;
  compileCacheHit?: boolean;
  billedCompileMs?: number;
  billedArtifactCoreMs?: number;
  billedLoadVerifyMs?: number;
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
    ...(input.compileCacheHit !== undefined ? { compileCacheHit: input.compileCacheHit } : {}),
    ...(input.billedCompileMs !== undefined ? { billedCompileMs: r1(input.billedCompileMs) } : {}),
    ...(input.billedArtifactCoreMs !== undefined ? { billedArtifactCoreMs: Math.round(input.billedArtifactCoreMs * 1000) / 1000 } : {}),
    ...(input.billedLoadVerifyMs !== undefined ? { billedLoadVerifyMs: Math.round(input.billedLoadVerifyMs * 1000) / 1000 } : {}),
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
    pair1Arg ? (pair1Arg.split(",").map(Number) as [number, number]) : M717_DEV_SEED_PAIRS[0],
    pair2Arg ? (pair2Arg.split(",").map(Number) as [number, number]) : M717_DEV_SEED_PAIRS[1],
  ];

  const cal = verifyM717ReusedCalibration();
  if (!cal.passed) throw new Error("M717_CALIBRATION_FAILED");
  const exp714Obj = loadM714VerifiedExperience();
  const exp714 = exp714Obj.amortizedExperienceCoreMs;
  const exp715Obj = loadM715VerifiedExperience();
  const exp715 = exp715Obj.amortizedExperienceCoreMs;
  const exp716Obj = loadM716VerifiedExperience();
  const exp717Obj = loadM717VerifiedExperience();

  ensureM706Binaries();
  ensureM711Binaries();
  ensureM715Binaries();
  ensureM716SharedHarnessObj();
  const host706 = readM706HostProfile();
  const host711 = readM711HostProfile();

  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;

  const t711 = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;
  const exp711 = (t711.costs.hostProfileCoreMs + t711.costs.kernelCompileCoreMs + t711.costs.matrixTrainingCoreMs) / 4;

  const allWorkloads: WorkloadRecord[] = [];
  const pairCacheStats: { pairIndex: number; coldMisses: number; cacheHits: number; totalCompileMs: number }[] = [];

  console.log(
    "M716 Dev Comparison (attempt " + attempt + "): Pair1=" + JSON.stringify(pairs[0]) +
      ", Pair2=" + JSON.stringify(pairs[1]) +
      " | admitted small=" + exp716Obj.admittedSpecialists.small_gemm.variantId +
      " med=" + exp716Obj.admittedSpecialists.medium_gemm.variantId,
  );

  for (let pi = 0; pi < pairs.length; pi++) {
    const pairSeeds = pairs[pi]!;
    const pairRoot = "/tmp/m717-dev-a" + attempt + "-p" + (pi + 1);
    mkdirSync(pairRoot, { recursive: true });
    // Fresh within-run compile cache per dev pair (ZERO cross-run cache!)
    const m716Cache = new M716WithinRunCompileCache(pairRoot);

    console.log("\n=== PAIR " + (pi + 1) + ": seeds " + pairSeeds.join(", ") + " ===");
    for (const seed of pairSeeds) {
      const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
      const root = path.join(pairRoot, "seed-" + seed);
      mkdirSync(root, { recursive: true });

      for (let wi = 0; wi < workloads.length; wi++) {
        const w = workloads[wi]!;
        const regime = m712RegimeFor(w);
        const isGemm = w.kernelFamily === "batched_gemm";
        const wdir = path.join(root, w.workloadId);
        mkdirSync(wdir, { recursive: true });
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
        const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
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
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p6Pairs.inconclusive,
          answerPassed: p6Pairs.allAnswerPassed,
        }));

        // 2. M711
        const sp11 = m711MatrixLeverSpace(w, host711);
        const r11Recs = [];
        for (const s of seeds) r11Recs.push(await runM711ShiyanArm({ arm: "M711_REUSE", workload: w, space: sp11, training: t711, workDir: path.join(wdir, "M711-" + s), pairSeed: s }));
        const dec11 = await runM711UnifiedDecision({
          workload: w,
          armRecs: r11Recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample })),
          baselineCandidate: sharedFree.lastCand,
          amortizedExperienceCoreMs: exp711,
          noiseFloorPct: aa.noiseFloorPct,
          confirmWorkDir: path.join(wdir, "conf-M711"),
          confirmSeed: seed + wi * 307,
          contextLabel: seed + ":" + w.workloadId + ":M711",
        });
        const v11 = dec11.confirmation ? dec11.confirmation.verificationCoreMs : 0;
        const f11 = dec11.keptFallback ? expertEntry.exec : (dec11.confirmation?.medianCandidateCoreMs ?? dec11.extracted.candidateOnlyMedianCoreMs);
        const dep11 = dec11.keptFallback ? sharedFree.lastCand : dec11.extracted.candidate;
        const p11Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep11, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 197 + 711, workDir: path.join(wdir, "v21-M711"), tag: "m711" });
        rows.push(buildRow({
          strategy: "M711",
          searchedCandidateId: dec11.extracted.candidate.candidateId,
          deployedCandidateId: dep11.candidateId,
          gateDecision: dec11.keptFallback ? "SKIP_TO_FALLBACK" : "DEPLOY",
          bestFreeArm: sharedFree.arm,
          totalOneTimeMs: dec11.extracted.searchCostMedianCoreMs + exp711 + v11,
          freshShiyanMs: f11,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: r11Recs.map((r) => r.searchCostMs), execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 100, seed: seed + wi * 197 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: r11Recs.map((r) => r.searchCostMs), execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 1000, seed: seed + wi * 197 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: r11Recs.map((r) => r.searchCostMs), fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: r11Recs.map((r) => r.searchCostMs), fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p11Pairs.inconclusive,
          answerPassed: p11Pairs.allAnswerPassed,
        }));

        // 3. M714
        const cand14 = sp11.candidates[0]!;
        const r14Recs = [];
        for (let i = 0; i < seeds.length; i++) {
          r14Recs.push(await runM714SymmetricPairedSearchProbe({ workload: w, candidate: cand14, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M714-p" + i), pairSeed: seeds[i]! }));
        }
        const dec14 = await runM714UnifiedDecision({
          workload: w,
          armRecs: r14Recs,
          bestFreeCandidate: sharedFree.lastCand,
          amortizedExperienceCoreMs: exp714,
          noiseFloorPct: aa.noiseFloorPct,
          confirmWorkDir: path.join(wdir, "conf-M714"),
          confirmSeed: seed + wi * 613,
          contextLabel: seed + ":" + w.workloadId + ":M714",
        });
        const v14 = dec14.confirmation ? dec14.confirmation.verificationCoreMs : 0;
        const f14 = dec14.keptFallback ? sharedFree.exec : (dec14.confirmation?.medianCandidateCoreMs ?? dec14.extracted.candidateOnlyMedianCoreMs);
        const p14Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec14.deployedCandidate, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 229 + 714, workDir: path.join(wdir, "v21-M714"), tag: "m714" });
        rows.push(buildRow({
          strategy: "M714",
          searchedCandidateId: cand14.candidateId,
          deployedCandidateId: dec14.deployedCandidateId,
          gateDecision: dec14.action,
          bestFreeArm: sharedFree.arm,
          totalOneTimeMs: dec14.extracted.searchCostMedianCoreMs + exp714 + v14,
          freshShiyanMs: f14,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: r14Recs.map((r) => r.searchCostMs), execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 100, seed: seed + wi * 229 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: r14Recs.map((r) => r.searchCostMs), execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 1000, seed: seed + wi * 229 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: r14Recs.map((r) => r.searchCostMs), fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: r14Recs.map((r) => r.searchCostMs), fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p14Pairs.inconclusive,
          answerPassed: p14Pairs.allAnswerPassed,
        }));

        // 4. M715
        const cand15 = m715MatrixLeverSpace(w, host711).candidates[0]!;
        const dec15 = await runM715UnifiedDecision({
          workload: w,
          candidate: cand15,
          bestFreeCandidate: sharedFree.lastCand,
          priors: exp715Obj.preProbeSkipPriors,
          amortizedExperienceCoreMs: exp715,
          preProbeRoutingCoreMs: exp715Obj.preProbeRoutingCoreMs,
          noiseFloorPct: aa.noiseFloorPct,
          workDir: path.join(wdir, "M715"),
          searchSeeds: seeds,
          confirmSeed: seed + wi * 709,
          contextLabel: seed + ":" + w.workloadId + ":M715",
        });
        const f15 = dec15.keptFallback ? sharedFree.exec : (dec15.confirmation?.medianCandidateCoreMs ?? dec15.candidateOnlyMedianCoreMs ?? sharedFree.exec);
        const fixed15 = dec15.amortizedExperienceBilledMs + dec15.verificationCoreMs;
        const p15Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec15.deployedCandidate, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 239 + 715, workDir: path.join(wdir, "v21-M715"), tag: "m715" });
        rows.push(buildRow({
          strategy: "M715",
          searchedCandidateId: dec15.searchedCandidateId,
          deployedCandidateId: dec15.deployedCandidateId,
          gateDecision: dec15.action,
          bestFreeArm: sharedFree.arm,
          totalOneTimeMs: dec15.totalOneTimeCoreMs,
          freshShiyanMs: f15,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 100, seed: seed + wi * 239 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 1000, seed: seed + wi * 239 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p15Pairs.inconclusive,
          answerPassed: p15Pairs.allAnswerPassed,
        }));

        // 5. M716 (lazy per-class compile + best-free-aware skip prior + within-run cache with billed cold misses)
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
        const p16Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec16.deployedCandidate, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 251 + 716, workDir: path.join(wdir, "v21-M716"), tag: "m716" });
        rows.push(buildRow({
          strategy: "M716",
          searchedCandidateId: dec16.searchedCandidateId,
          deployedCandidateId: dec16.deployedCandidateId,
          gateDecision: dec16.action,
          bestFreeArm: sharedFree.arm,
          compileCacheHit: dec16.compileCacheHit,
          billedCompileMs: dec16.billedCompileCoreMs,
          totalOneTimeMs: dec16.totalOneTimeCoreMs,
          freshShiyanMs: f16,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 100, seed: seed + wi * 251 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec16.probeSearchSamplesMs, execSamples: p16Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed16, jobs: 1000, seed: seed + wi * 251 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p16Pairs.pairedDiffs, freeExecBlockMs: p16Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec16.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed16, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p16Pairs.inconclusive,
          answerPassed: p16Pairs.allAnswerPassed,
        }));

        // 6. M717 (billed prebuilt specialist artifacts + decide-before-compile gemm probe gate)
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
        const p17Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec17.deployedCandidate, pairs: M717_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 257 + 717, workDir: path.join(wdir, "v21-M717"), tag: "m717" });
        rows.push(buildRow({
          strategy: "M717",
          searchedCandidateId: dec17.searchedCandidateId,
          deployedCandidateId: dec17.deployedCandidateId,
          gateDecision: dec17.action,
          bestFreeArm: sharedFree.arm,
          billedArtifactCoreMs: dec17.billedArtifactCoreMs,
          billedLoadVerifyMs: dec17.billedLoadVerifyMs,
          totalOneTimeMs: dec17.totalOneTimeCoreMs,
          freshShiyanMs: f17,
          sharedFreeMs: sharedFree.exec,
          sharedFree100Ms: sharedFree100,
          sharedFreeCi100,
          sharedFreeCi1000,
          v1Ci100: honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 100, seed: seed + wi * 257 + 1 }),
          v1Ci1000: honestTotalCostBootstrapCi({ searchSamples: dec17.probeSearchSamplesMs, execSamples: p17Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed17, jobs: 1000, seed: seed + wi * 257 + 2 }),
          z100: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          z1000: exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p17Pairs.pairedDiffs, freeExecBlockMs: p17Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec17.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed17, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M717_PROTOCOL_V2_1.alphaOneSided }),
          inconclusive: p17Pairs.inconclusive,
          answerPassed: p17Pairs.allAnswerPassed,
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

        const r17 = rows.find((r) => r.strategy === "M717")!;
        const r16 = rows.find((r) => r.strategy === "M716")!;
        console.log(
          "  " + w.workloadId + " (" + regime + " " + w.m + "x" + w.n + "x" + w.k + ") free=" + sharedFree.arm + "@" + r2(sharedFree.exec) + "ms | " +
            "M717=" + r17.gateDecision + " art=" + r17.billedArtifactCoreMs + "ms 1x=" + r17.totalOneTimeMs + "ms Δ=" + r17.perJobDeltaPct + "% Z100=" + r17.v21Z100Ms + " win=" + r17.v21Win100 +
            " | M716=" + r16.gateDecision + " 1x=" + r16.totalOneTimeMs + "ms Z100=" + r16.v21Z100Ms + " win=" + r16.v21Win100,
        );
      }
    }
    const cs = m716Cache.stats();
    pairCacheStats.push({ pairIndex: pi, ...cs });
    console.log("  Pair " + (pi + 1) + " M716 within-run cache stats:", JSON.stringify(cs));
  }

  const byPair = pairs.map((pairSeeds, pi) => {
    const pws = allWorkloads.filter((w) => w.pairIndex === pi);
    const byStrategy = {} as Record<StrategyId, StrategySummary>;
    const gemmOnlyByStrategy = {} as Record<StrategyId, StrategySummary>;
    const fusedOnlyByStrategy = {} as Record<StrategyId, StrategySummary>;
    for (const s of STRATEGIES) {
      byStrategy[s] = summarize(pws, s);
      gemmOnlyByStrategy[s] = summarize(pws.filter((w) => w.isGemm), s);
      fusedOnlyByStrategy[s] = summarize(pws.filter((w) => !w.isGemm), s);
    }
    return { pairIndex: pi, seeds: pairSeeds, cacheStats: pairCacheStats[pi]!, byStrategy, gemmOnlyByStrategy, fusedOnlyByStrategy };
  });

  const overall = {} as Record<StrategyId, StrategySummary>;
  const gemmOnlyOverall = {} as Record<StrategyId, StrategySummary>;
  const fusedOnlyOverall = {} as Record<StrategyId, StrategySummary>;
  for (const s of STRATEGIES) {
    overall[s] = summarize(allWorkloads, s);
    gemmOnlyOverall[s] = summarize(allWorkloads.filter((w) => w.isGemm), s);
    fusedOnlyOverall[s] = summarize(allWorkloads.filter((w) => !w.isGemm), s);
  }

  // REAL identical-shared-baseline check computed directly from every strategy row on every workload
  let baselineMismatchCount = 0;
  for (const w of allWorkloads) {
    if (w.rows.length !== STRATEGIES.length) baselineMismatchCount++;
    for (const r of w.rows) {
      if (
        r.bestFreeArm !== w.sharedBestFreeArm ||
        r.sharedFreeMs !== w.sharedFreeMs ||
        r.free100Ms !== w.sharedFree100Ms
      ) {
        baselineMismatchCount++;
      }
    }
  }
  const identicalSharedBaseline =
    allWorkloads.length === M717_FREEZE_GATE.totalDevWorkloads && baselineMismatchCount === 0;

  const p0 = byPair[0]!.byStrategy["M717"]!;
  const p1 = byPair[1]!.byStrategy["M717"]!;
  const m17 = overall["M717"]!;
  const m16 = overall["M716"]!;
  const m14 = overall["M714"]!;
  const m06 = overall["M706_AS_INTENDED"]!;

  const gateChecks = {
    pair1Min3Wins: p0.v21N100Wins >= M717_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3Wins: p1.v21N100Wins >= M717_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: m17.worstPerJobDeltaPct <= M717_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM716PairedEcon: m17.totalPairedEcon100Ms > m16.totalPairedEcon100Ms,
    beatsM714PairedEcon: m17.totalPairedEcon100Ms > m14.totalPairedEcon100Ms,
    beatsM706PairedEcon: m17.totalPairedEcon100Ms > m06.totalPairedEcon100Ms,
    zeroInconclusive: m17.inconclusive === 0,
    allAnswerPasses: m17.answerPasses === allWorkloads.length,
    identicalSharedBaseline,
    baselineMismatchCount,
    calibrationPassed: cal.passed,
  };
  const freezeGatePassed =
    gateChecks.pair1Min3Wins &&
    gateChecks.pair2Min3Wins &&
    gateChecks.worstRegressionLe5Pct &&
    gateChecks.beatsM716PairedEcon &&
    gateChecks.beatsM714PairedEcon &&
    gateChecks.beatsM706PairedEcon &&
    gateChecks.zeroInconclusive &&
    gateChecks.allAnswerPasses &&
    gateChecks.identicalSharedBaseline &&
    gateChecks.calibrationPassed;

  const body = {
    milestone: "M717" as const,
    attempt,
    executedAtUtc: new Date().toISOString(),
    seedPairs: pairs,
    admittedSpecialists: exp717Obj.admittedSpecialists,
    prebuiltManifest: exp717Obj.prebuiltManifest,
    preProbeRoutingCoreMs: exp717Obj.preProbeRoutingCoreMs,
    calibrationReuse: cal,
    byPair,
    overall,
    gemmOnlyOverall,
    fusedOnlyOverall,
    gateChecks,
    freezeGatePassed,
    workloads: allWorkloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = attempt === 1 ? M717_DEV_RECEIPT_REL_PATH : "src/lib/optimization-intelligence-plane/receipts/m717-dev-comparison-attempt-" + attempt + ".json";
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("\n=== M717 DEV SUMMARY (attempt " + attempt + ") ===");
  for (const s of STRATEGIES) {
    const o = overall[s]!;
    const g = gemmOnlyOverall[s]!;
    const f = fusedOnlyOverall[s]!;
    console.log(
      "  " + s.padEnd(17) +
        " | v2.1@100=" + o.v21N100Wins + "/16 (gemm=" + g.v21N100Wins + "/8, fused=" + f.v21N100Wins + "/8)" +
        " | v2.1@1k=" + o.v21N1000Wins + "/16 (gemm=" + g.v21N1000Wins + "/8, fused=" + f.v21N1000Wins + "/8)" +
        " | econ100=" + o.totalPairedEcon100Ms + "ms | worst=" + o.worstPerJobDeltaPct + "% | mean1x=" + o.meanOneTimeMs + "ms",
    );
  }
  console.log(
    "  Pair1 M717=" + p0.v21N100Wins + "/8 (gemm=" + byPair[0]!.gemmOnlyByStrategy["M717"]!.v21N100Wins + "/4, fused=" + byPair[0]!.fusedOnlyByStrategy["M717"]!.v21N100Wins + "/4)" +
      " | Pair2 M717=" + p1.v21N100Wins + "/8 (gemm=" + byPair[1]!.gemmOnlyByStrategy["M717"]!.v21N100Wins + "/4, fused=" + byPair[1]!.fusedOnlyByStrategy["M717"]!.v21N100Wins + "/4)",
  );
  console.log("  GateChecks:", JSON.stringify(gateChecks));
  console.log("  FREEZE_GATE_PASSED=" + freezeGatePassed + " | receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
