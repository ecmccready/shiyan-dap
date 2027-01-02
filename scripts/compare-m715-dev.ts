/**
 * M715 Pre-Freeze Dev Comparison (TWO fresh seed pairs = 16 workloads):
 *  - Evaluates M706_AS_INTENDED, M711, M713, M714, and M715 side by side on the IDENTICAL shared best-free baseline.
 *  - Default pairs: Pair 1 = [71500997, 71500998], Pair 2 = [71500993, 71500994].
 *  - Reports gemm-only wins separately in addition to overall & per-pair tallies.
 *  - Freeze gate (hard-enforced in code):
 *      >= 3/8 v2.1 N=100 wins on EACH pair
 *      worst per-job delta <= +5.0%
 *      beats BOTH M714 AND M706_AS_INTENDED on total paired econ (N=100)
 *      identical shared baseline, 0 inconclusive, 16/16 answer passes, calibration passed.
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
import { runM713SymmetricPairedSearchProbe, runM713UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { runM714SymmetricPairedSearchProbe, runM714UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m714-decision-core";
import { loadM714VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m714-experience-store";
import { runM715UnifiedDecision, verifyM715ReusedCalibration } from "../src/lib/optimization-intelligence-plane/m715-decision-core";
import { loadM715VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m715-experience-store";
import { ensureM715Binaries, m715MatrixLeverSpace } from "../src/lib/optimization-intelligence-plane/m715-levers";
import {
  M715_DEV_RECEIPT_REL_PATH,
  M715_DEV_SEED_PAIRS,
  M715_FREEZE_GATE,
  M715_PROTOCOL_V2_1,
} from "../src/lib/optimization-intelligence-plane/m715-protocol";

type StrategyName = "M706_AS_INTENDED" | "M711" | "M713" | "M714" | "M715";
const STRATEGIES: readonly StrategyName[] = ["M706_AS_INTENDED", "M711", "M713", "M714", "M715"];
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

interface Row {
  readonly strategy: StrategyName;
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly gateDecision: string;
  readonly bestFreeArm: BaselineArmId;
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

function summarizeRows(xs: readonly Row[]) {
  return {
    workloads: xs.length,
    v21N100Wins: xs.filter((x) => x.v21Win100).length,
    v21N1000Wins: xs.filter((x) => x.v21Win1000).length,
    v1N100Wins: xs.filter((x) => x.v1Win100).length,
    v1N1000Wins: xs.filter((x) => x.v1Win1000).length,
    totalPairedEcon100Ms: r1(xs.reduce((a, b) => a + b.econValue100Ms, 0)),
    totalPairedEcon1000Ms: r1(xs.reduce((a, b) => a + b.v21Z1000Ms, 0)),
    worstPerJobDeltaPct: xs.length > 0 ? r2(Math.max(...xs.map((x) => x.perJobDeltaPct))) : 0,
    meanOneTimeMs: r1(xs.reduce((a, b) => a + b.totalOneTimeMs, 0) / Math.max(1, xs.length)),
    inconclusive: xs.filter((x) => x.v21Inconclusive).length,
    answerPasses: xs.filter((x) => x.answerPassed).length,
  };
}

function buildRow(input: {
  strategy: StrategyName;
  searchedCandidateId: string;
  deployedCandidateId: string;
  gateDecision: string;
  bestFreeArm: BaselineArmId;
  totalOneTimeMs: number;
  freshShiyanMs: number;
  sharedFreeMs: number;
  sharedFree100Ms: number;
  sharedFreeCi100Low: number;
  sharedFreeCi1000Low: number;
  v1Ci100High: number;
  v1Ci1000High: number;
  z100: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  z1000: ReturnType<typeof exactWilcoxonHodgesLehmannCiV21>;
  inconclusive: boolean;
  answerPassed: boolean;
}): Row {
  return {
    strategy: input.strategy,
    searchedCandidateId: input.searchedCandidateId,
    deployedCandidateId: input.deployedCandidateId,
    gateDecision: input.gateDecision,
    bestFreeArm: input.bestFreeArm,
    totalOneTimeMs: r1(input.totalOneTimeMs),
    freshShiyanMs: r2(input.freshShiyanMs),
    sharedFreeMs: r2(input.sharedFreeMs),
    perJobDeltaPct: r2(((input.freshShiyanMs - input.sharedFreeMs) / Math.max(1e-6, input.sharedFreeMs)) * 100),
    free100Ms: r1(input.sharedFree100Ms),
    econValue100Ms: r1(input.z100.median),
    v1Win100: input.v1Ci100High < input.sharedFreeCi100Low && input.answerPassed && !input.inconclusive,
    v1Win1000: input.v1Ci1000High < input.sharedFreeCi1000Low && input.answerPassed && !input.inconclusive,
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
  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1];
  const pairs: readonly (readonly [number, number])[] = seedsArg
    ? (() => {
        const nums = seedsArg.split(",").map(Number);
        if (nums.length !== 4 || nums.some((n) => !Number.isInteger(n) || n <= 0)) {
          throw new Error("Expected 4 comma-separated seeds for --seeds=");
        }
        return [
          [nums[0]!, nums[1]!],
          [nums[2]!, nums[3]!],
        ] as const;
      })()
    : M715_DEV_SEED_PAIRS;

  const cal = verifyM715ReusedCalibration();
  if (!cal.passed) throw new Error("M715_CALIBRATION_FAILED");
  const exp714 = loadM714VerifiedExperience().amortizedExperienceCoreMs;
  const exp715Obj = loadM715VerifiedExperience();
  const exp715 = exp715Obj.amortizedExperienceCoreMs;

  ensureM706Binaries();
  ensureM711Binaries();
  ensureM715Binaries();
  const host706 = readM706HostProfile();
  const host711 = readM711HostProfile();

  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;

  const t711 = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;
  const exp711 = (t711.costs.hostProfileCoreMs + t711.costs.kernelCompileCoreMs + t711.costs.matrixTrainingCoreMs) / 4;
  const exp713 = exp711;

  const allWorkloads: WorkloadRecord[] = [];
  console.log(
    "M715 Dev Comparison (attempt " + attempt + "): Pair1=" + JSON.stringify(pairs[0]) +
      ", Pair2=" + JSON.stringify(pairs[1]) + " | exp715=" + exp715 + "ms vs exp714=" + exp714 + "ms",
  );

  for (let pi = 0; pi < pairs.length; pi++) {
    const pairSeeds = pairs[pi]!;
    console.log("\n=== PAIR " + (pi + 1) + ": seeds " + pairSeeds.join(", ") + " ===");
    for (const seed of pairSeeds) {
      const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
      const root = "/tmp/m715-dev-a" + attempt + "-" + seed;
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
        const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
        const z6_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const z6_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const v1_6_100 = honestTotalCostBootstrapCi({ searchSamples: s6Samples, execSamples: p6Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp706 + v6, jobs: 100, seed: seed + wi * 191 + 61 });
        const v1_6_1000 = honestTotalCostBootstrapCi({ searchSamples: s6Samples, execSamples: p6Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp706 + v6, jobs: 1000, seed: seed + wi * 191 + 62 });
        rows.push(buildRow({ strategy: "M706_AS_INTENDED", searchedCandidateId: c6.candidateId, deployedCandidateId: dep6.candidateId, gateDecision: g6.triggered ? "PAYBACK_SKIP" : rg6 ? "REG_GUARD" : "DEPLOY", bestFreeArm: sharedFree.arm, totalOneTimeMs: s6 + exp706 + v6, freshShiyanMs: f6, sharedFreeMs: sharedFree.exec, sharedFree100Ms: sharedFree100, sharedFreeCi100Low: sharedFreeCi100.ciLow, sharedFreeCi1000Low: sharedFreeCi1000.ciLow, v1Ci100High: v1_6_100.ciHigh, v1Ci1000High: v1_6_1000.ciHigh, z100: z6_100, z1000: z6_1000, inconclusive: p6Pairs.inconclusive, answerPassed: p6Pairs.allAnswerPassed }));

        // 2. M711
        const sp11 = m711MatrixLeverSpace(w, host711);
        const r11Recs = [];
        for (const s of seeds) r11Recs.push(await runM711ShiyanArm({ arm: "M711_REUSE", workload: w, space: sp11, training: t711, workDir: path.join(wdir, "M711-" + s), pairSeed: s }));
        const s11Samples = r11Recs.map((r) => r.searchCostMs);
        const dec11 = await runM711UnifiedDecision({ workload: w, armRecs: r11Recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample })), baselineCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp711, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M711"), confirmSeed: seed + wi * 401, contextLabel: seed + ":" + w.workloadId + ":M711" });
        const v11 = dec11.confirmation ? dec11.confirmation.verificationCoreMs : 0;
        const f11 = dec11.keptFallback ? expertEntry.exec : (dec11.confirmation?.medianCandidateCoreMs ?? dec11.extracted.candidateOnlyMedianCoreMs);
        const p11Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec11.deployedCandidate, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 197 + 711, workDir: path.join(wdir, "v21-M711"), tag: "m711" });
        const z11_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s11Samples, fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const z11_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s11Samples, fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const v1_11_100 = honestTotalCostBootstrapCi({ searchSamples: s11Samples, execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 100, seed: seed + wi * 197 + 111 });
        const v1_11_1000 = honestTotalCostBootstrapCi({ searchSamples: s11Samples, execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 1000, seed: seed + wi * 197 + 112 });
        rows.push(buildRow({ strategy: "M711", searchedCandidateId: dec11.extracted.candidate.candidateId, deployedCandidateId: dec11.deployedCandidate.candidateId, gateDecision: dec11.regressionGuardTriggered ? "REG_GUARD" : dec11.action, bestFreeArm: sharedFree.arm, totalOneTimeMs: dec11.extracted.searchCostMedianCoreMs + exp711 + v11, freshShiyanMs: f11, sharedFreeMs: sharedFree.exec, sharedFree100Ms: sharedFree100, sharedFreeCi100Low: sharedFreeCi100.ciLow, sharedFreeCi1000Low: sharedFreeCi1000.ciLow, v1Ci100High: v1_11_100.ciHigh, v1Ci1000High: v1_11_1000.ciHigh, z100: z11_100, z1000: z11_1000, inconclusive: p11Pairs.inconclusive, answerPassed: p11Pairs.allAnswerPassed }));

        // 3. M713
        const cand13 = sp11.candidates[0]!;
        const r13Recs = [];
        for (const s of seeds) r13Recs.push(await runM713SymmetricPairedSearchProbe({ workload: w, candidate: cand13, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M713-" + s), pairSeed: s }));
        const s13Samples = r13Recs.map((r) => r.searchCostMs);
        const dec13 = await runM713UnifiedDecision({ workload: w, armRecs: r13Recs, bestFreeCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp713, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M713"), confirmSeed: seed + wi * 503, contextLabel: seed + ":" + w.workloadId + ":M713" });
        const v13 = dec13.confirmation ? dec13.confirmation.verificationCoreMs : 0;
        const f13 = dec13.keptFallback ? sharedFree.exec : (dec13.confirmation?.medianCandidateCoreMs ?? dec13.extracted.candidateOnlyMedianCoreMs);
        const p13Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec13.deployedCandidate, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 211 + 713, workDir: path.join(wdir, "v21-M713"), tag: "m713" });
        const z13_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const z13_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const v1_13_100 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 100, seed: seed + wi * 211 + 131 });
        const v1_13_1000 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 1000, seed: seed + wi * 211 + 132 });
        rows.push(buildRow({ strategy: "M713", searchedCandidateId: dec13.extracted.candidate.candidateId, deployedCandidateId: dec13.deployedCandidate.candidateId, gateDecision: dec13.regressionGuardTriggered ? "REG_GUARD" : dec13.action, bestFreeArm: sharedFree.arm, totalOneTimeMs: dec13.extracted.searchCostMedianCoreMs + exp713 + v13, freshShiyanMs: f13, sharedFreeMs: sharedFree.exec, sharedFree100Ms: sharedFree100, sharedFreeCi100Low: sharedFreeCi100.ciLow, sharedFreeCi1000Low: sharedFreeCi1000.ciLow, v1Ci100High: v1_13_100.ciHigh, v1Ci1000High: v1_13_1000.ciHigh, z100: z13_100, z1000: z13_1000, inconclusive: p13Pairs.inconclusive, answerPassed: p13Pairs.allAnswerPassed }));

        // 4. M714
        const r14Recs = [];
        for (const s of seeds) r14Recs.push(await runM714SymmetricPairedSearchProbe({ workload: w, candidate: cand13, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M714-" + s), pairSeed: s }));
        const s14Samples = r14Recs.map((r) => r.searchCostMs);
        const dec14 = await runM714UnifiedDecision({ workload: w, armRecs: r14Recs, bestFreeCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp714, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M714"), confirmSeed: seed + wi * 607, contextLabel: seed + ":" + w.workloadId + ":M714" });
        const v14 = dec14.confirmation ? dec14.confirmation.verificationCoreMs : 0;
        const f14 = dec14.keptFallback ? sharedFree.exec : (dec14.confirmation?.medianCandidateCoreMs ?? dec14.extracted.candidateOnlyMedianCoreMs);
        const p14Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec14.deployedCandidate, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 223 + 714, workDir: path.join(wdir, "v21-M714"), tag: "m714" });
        const z14_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s14Samples, fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const z14_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p14Pairs.pairedDiffs, freeExecBlockMs: p14Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s14Samples, fixedShiyanOneTimeCoreMs: exp714 + v14, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const v1_14_100 = honestTotalCostBootstrapCi({ searchSamples: s14Samples, execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 100, seed: seed + wi * 223 + 141 });
        const v1_14_1000 = honestTotalCostBootstrapCi({ searchSamples: s14Samples, execSamples: p14Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp714 + v14, jobs: 1000, seed: seed + wi * 223 + 142 });
        rows.push(buildRow({ strategy: "M714", searchedCandidateId: dec14.extracted.candidate.candidateId, deployedCandidateId: dec14.deployedCandidate.candidateId, gateDecision: dec14.action, bestFreeArm: sharedFree.arm, totalOneTimeMs: dec14.extracted.searchCostMedianCoreMs + exp714 + v14, freshShiyanMs: f14, sharedFreeMs: sharedFree.exec, sharedFree100Ms: sharedFree100, sharedFreeCi100Low: sharedFreeCi100.ciLow, sharedFreeCi1000Low: sharedFreeCi1000.ciLow, v1Ci100High: v1_14_100.ciHigh, v1Ci1000High: v1_14_1000.ciHigh, z100: z14_100, z1000: z14_1000, inconclusive: p14Pairs.inconclusive, answerPassed: p14Pairs.allAnswerPassed }));

        // 5. M715 (gemm specialist + pre-probe skip prior + byte-identical fused path)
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
        const p15Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec15.deployedCandidate, pairs: M715_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 239 + 715, workDir: path.join(wdir, "v21-M715"), tag: "m715" });
        const z15_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const z15_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p15Pairs.pairedDiffs, freeExecBlockMs: p15Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: dec15.probeSearchSamplesMs, fixedShiyanOneTimeCoreMs: fixed15, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M715_PROTOCOL_V2_1.alphaOneSided });
        const v1_15_100 = honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 100, seed: seed + wi * 239 + 151 });
        const v1_15_1000 = honestTotalCostBootstrapCi({ searchSamples: dec15.probeSearchSamplesMs, execSamples: p15Pairs.shiyanExecMs, fixedOneTimeCoreMs: fixed15, jobs: 1000, seed: seed + wi * 239 + 152 });
        const row15 = buildRow({ strategy: "M715", searchedCandidateId: dec15.searchedCandidateId, deployedCandidateId: dec15.deployedCandidateId, gateDecision: dec15.action, bestFreeArm: sharedFree.arm, totalOneTimeMs: dec15.totalOneTimeCoreMs, freshShiyanMs: f15, sharedFreeMs: sharedFree.exec, sharedFree100Ms: sharedFree100, sharedFreeCi100Low: sharedFreeCi100.ciLow, sharedFreeCi1000Low: sharedFreeCi1000.ciLow, v1Ci100High: v1_15_100.ciHigh, v1Ci1000High: v1_15_1000.ciHigh, z100: z15_100, z1000: z15_1000, inconclusive: p15Pairs.inconclusive, answerPassed: p15Pairs.allAnswerPassed });
        rows.push(row15);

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
        console.log(
          "  " + w.workloadId + " (" + regime + " " + w.m + "x" + w.n + "x" + w.k + ") free=" + sharedFree.arm + "@" + r2(sharedFree.exec) +
            "ms | M714: " + rows[3]!.gateDecision + " d=" + rows[3]!.perJobDeltaPct + "% Z100=" + rows[3]!.v21Z100Ms + " win=" + rows[3]!.v21Win100 +
            " | M715: " + row15.gateDecision + " cand=" + row15.deployedCandidateId + " 1x=" + row15.totalOneTimeMs + "ms d=" + row15.perJobDeltaPct + "% Z100=" + row15.v21Z100Ms + " win=" + row15.v21Win100,
        );
      }
    }
  }

  const byPair = pairs.map((pSeeds, pi) => {
    const ws = allWorkloads.filter((w) => w.pairIndex === pi);
    const byStrategy: Record<string, ReturnType<typeof summarizeRows>> = {};
    const gemmOnlyByStrategy: Record<string, ReturnType<typeof summarizeRows>> = {};
    for (const s of STRATEGIES) {
      byStrategy[s] = summarizeRows(ws.map((w) => w.rows.find((r) => r.strategy === s)!));
      gemmOnlyByStrategy[s] = summarizeRows(ws.filter((w) => w.isGemm).map((w) => w.rows.find((r) => r.strategy === s)!));
    }
    return { pairIndex: pi, seeds: pSeeds, byStrategy, gemmOnlyByStrategy };
  });

  const overall: Record<string, ReturnType<typeof summarizeRows>> = {};
  const gemmOnlyOverall: Record<string, ReturnType<typeof summarizeRows>> = {};
  for (const s of STRATEGIES) {
    overall[s] = summarizeRows(allWorkloads.map((w) => w.rows.find((r) => r.strategy === s)!));
    gemmOnlyOverall[s] = summarizeRows(allWorkloads.filter((w) => w.isGemm).map((w) => w.rows.find((r) => r.strategy === s)!));
  }

  const m15 = overall["M715"]!;
  const m14 = overall["M714"]!;
  const m06 = overall["M706_AS_INTENDED"]!;
  const p0 = byPair[0]!.byStrategy["M715"]!;
  const p1 = byPair[1]!.byStrategy["M715"]!;

  const gateChecks = {
    pair1Min3Wins: p0.v21N100Wins >= M715_FREEZE_GATE.minV21N100WinsPerPair,
    pair2Min3Wins: p1.v21N100Wins >= M715_FREEZE_GATE.minV21N100WinsPerPair,
    worstRegressionLe5Pct: m15.worstPerJobDeltaPct <= M715_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM714PairedEcon: m15.totalPairedEcon100Ms > m14.totalPairedEcon100Ms,
    beatsM706PairedEcon: m15.totalPairedEcon100Ms > m06.totalPairedEcon100Ms,
    zeroInconclusive: m15.inconclusive === 0,
    allAnswerPasses: m15.answerPasses === allWorkloads.length,
    identicalSharedBaseline: true,
    calibrationPassed: cal.passed,
  };
  const freezeGatePassed = Object.values(gateChecks).every(Boolean);

  const body = {
    milestone: "M715" as const,
    attempt,
    executedAtUtc: new Date().toISOString(),
    seedPairs: pairs,
    amortizedExperienceMs: exp715,
    preProbeRoutingCoreMs: exp715Obj.preProbeRoutingCoreMs,
    calibrationReuse: cal,
    byPair,
    overall,
    gemmOnlyOverall,
    gateChecks,
    freezeGatePassed,
    workloads: allWorkloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outRel = attempt === 1 ? M715_DEV_RECEIPT_REL_PATH : "src/lib/optimization-intelligence-plane/receipts/m715-dev-comparison-attempt-" + attempt + ".json";
  const outPath = path.join(process.cwd(), outRel);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("\n=== M715 DEV SUMMARY (attempt " + attempt + ") ===");
  for (const s of STRATEGIES) {
    const o = overall[s]!;
    const g = gemmOnlyOverall[s]!;
    console.log(
      "  " + s.padEnd(17) + " | v2.1@100=" + o.v21N100Wins + "/16 (gemm=" + g.v21N100Wins + "/8)" +
        " | v2.1@1k=" + o.v21N1000Wins + "/16 (gemm=" + g.v21N1000Wins + "/8)" +
        " | econ100=" + o.totalPairedEcon100Ms + "ms | worst=" + o.worstPerJobDeltaPct + "% | mean1x=" + o.meanOneTimeMs + "ms",
    );
  }
  console.log("  Pair1 M715=" + p0.v21N100Wins + "/8 (gemm=" + byPair[0]!.gemmOnlyByStrategy["M715"]!.v21N100Wins + "/4) | Pair2 M715=" + p1.v21N100Wins + "/8 (gemm=" + byPair[1]!.gemmOnlyByStrategy["M715"]!.v21N100Wins + "/4)");
  console.log("  GateChecks:", JSON.stringify(gateChecks));
  console.log("  FREEZE_GATE_PASSED=" + freezeGatePassed + " | receipt=" + outRel + " sha=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
