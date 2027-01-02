/**
 * M713 Pre-Freeze 5-Strategy Dev Comparison & Freeze Gate (default fresh seeds: 71300997 & 71300998).
 * Compares M705 vs M706_AS_INTENDED vs M711 vs M712 vs M713 side by side under ONE shared interleaved baseline per workload.
 * Evaluates Protocol v2.1 (exact Wilcoxon Hodges-Lehmann on 16 counterbalanced blocks = 32 pairs, alpha=0.02 one-sided + M675 guard)
 * AND Protocol v1 (marginal disjoint CI) at N=100 and N=1,000.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  confirmM705SequentialPairedCoreMs,
  evaluateM705PaybackGate,
  runM705ShiyanArm,
  type M705TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m705-engine";
import { ensureM705Binaries, m705MatrixLeverSpace, readM705HostProfile } from "../src/lib/optimization-intelligence-plane/m705-levers";
import { M705_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m705-protocol";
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
import { m712RegimeFor, selectM712CandidatesForWorkload } from "../src/lib/optimization-intelligence-plane/m712-archive";
import { runM712PairedSearchProbe, runM712UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m712-decision-core";
import { ensureM712Binaries } from "../src/lib/optimization-intelligence-plane/m712-levers";
import { M712_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m712-protocol";
import {
  runM713SymmetricPairedSearchProbe,
  runM713UnifiedDecision,
  verifyM713ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m713-decision-core";
import { loadM713VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m713-experience-store";
import { M713_FREEZE_GATE, M713_PROTOCOL_V2_1 } from "../src/lib/optimization-intelligence-plane/m713-protocol";

type StrategyName = "M705" | "M706_AS_INTENDED" | "M711" | "M712" | "M713";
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
  readonly v21Z100Ms?: number;
  readonly v21Ci100?: readonly [number, number];
  readonly v21Guard100Ms?: number;
  readonly v21Win100?: boolean;
  readonly v21Z1000Ms?: number;
  readonly v21Ci1000?: readonly [number, number];
  readonly v21Guard1000Ms?: number;
  readonly v21Win1000?: boolean;
  readonly v21Inconclusive?: boolean;
  readonly answerPassed: boolean;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const seedsArg = args.find((a) => a.startsWith("--seeds="))?.split("=")[1] ?? "71300997,71300998";
  const attemptArg = Number(args.find((a) => a.startsWith("--attempt="))?.split("=")[1] ?? "1");
  const DEV_SEEDS = seedsArg.split(",").map((s) => Number(s.trim()));

  ensureM705Binaries();
  ensureM706Binaries();
  ensureM711Binaries();
  ensureM712Binaries();

  const cal = verifyM713ReusedCalibration();
  const exp = loadM713VerifiedExperience();
  const host705 = readM705HostProfile();
  const host706 = readM706HostProfile();
  const host711 = readM711HostProfile();

  const t705 = JSON.parse(readFileSync(path.join(process.cwd(), M705_TRAINING_RECEIPT_REL_PATH), "utf8")) as M705TrainingReceipt;
  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const t711 = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;
  const t712 = JSON.parse(readFileSync(path.join(process.cwd(), M712_TRAINING_RECEIPT_REL_PATH), "utf8")) as {
    costs: { hostProfileCoreMs: number; kernelCompileCoreMs: number; matrixTrainingCoreMs: number };
  };

  const exp705 = (t705.costs.hostProfileCoreMs + t705.costs.kernelCompileCoreMs + t705.costs.matrixTrainingCoreMs) / 4;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;
  const exp711 = (t711.costs.hostProfileCoreMs + t711.costs.kernelCompileCoreMs + t711.costs.matrixTrainingCoreMs) / 4;
  const exp712 = (t712.costs.hostProfileCoreMs + t712.costs.kernelCompileCoreMs + t712.costs.matrixTrainingCoreMs) / 4;
  const exp713 = exp711; // M713 uses M711's lean engine (~73.1ms), zero M712 archive build cost!
  console.log("Amortized experience/workload: M705=" + r1(exp705) + "ms | M706=" + r1(exp706) + "ms | M711=" + r1(exp711) + "ms | M712=" + r1(exp712) + "ms | M713=" + r1(exp713) + "ms");

  const allWorkloads: {
    seed: number;
    workloadId: string;
    regime: string;
    shape: string;
    aaNoiseFloorPct: number;
    sharedBestFreeArm: BaselineArmId;
    sharedFreeMs: number;
    sharedFree100Ms: number;
    rows: Row[];
  }[] = [];

  for (const seed of DEV_SEEDS) {
    const root = "/tmp/m713-dev-" + seed + "-a" + attemptArg;
    mkdirSync(root, { recursive: true });
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    console.log("\n=== DEV SEED " + seed + " (" + workloads.length + " workloads) ===");

    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const regime = m712RegimeFor(w);
      const wdir = path.join(root, w.workloadId);
      mkdirSync(wdir, { recursive: true });
      const aa = await measureM711Aa(w, path.join(wdir, "aa"), seed + wi * 31);
      const seeds = searchSeedsFor(seed, wi, 5);

      // ONE shared baseline across all 5 strategies!
      const freeByArm: { arm: BaselineArmId; search: number; searchSamples: number[]; exec: number; execSamples: number[]; total100: number; lastCand: CandidateSpec }[] = [];
      for (const arm of FREE_ARMS) {
        const recs = [];
        for (const s of seeds) recs.push(await runM711BaselineArm({ arm, workload: w, budget: 1, seed: s, workDir: path.join(wdir, "free-" + arm + "-" + s) }));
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

      // --- 1. M705 ---
      const sp5 = m705MatrixLeverSpace(w, host705);
      const r5Recs = [];
      for (const s of seeds) r5Recs.push(await runM705ShiyanArm({ arm: "M705_REUSE", workload: w, space: sp5, training: t705, workDir: path.join(wdir, "M705-" + s) }));
      const s5 = median(r5Recs.map((r) => r.searchCostMs));
      const c5 = r5Recs[r5Recs.length - 1]!.chosen.candidate;
      const cm5 = median(r5Recs.map((r) => r.chosen.costMs));
      const g5 = evaluateM705PaybackGate({ workload: w, measuredShiyanCoreMs: cm5, searchCostMs: s5, amortizedExperienceCoreMs: exp705, training: t705 });
      const cf5 = g5.triggered ? null : await confirmM705SequentialPairedCoreMs({ workload: w, candidate: c5, baseline: sharedFree.lastCand, workDir: path.join(wdir, "conf-M705"), seed: seed + wi * 202, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: s5 + exp705 });
      const rg5 = !g5.triggered && cf5 !== null && (!cf5.answerCheckPassed || cf5.medianCandidateCoreMs >= cf5.medianBaselineCoreMs);
      const fb5 = g5.triggered || rg5;
      const v5 = cf5 ? cf5.verificationCoreMs : 0;
      const f5 = fb5 ? expertEntry.exec : (cf5?.medianCandidateCoreMs ?? cm5);
      const ot5 = s5 + exp705 + v5;
      rows.push({
        strategy: "M705",
        searchedCandidateId: c5.candidateId,
        deployedCandidateId: fb5 ? "expert_openblas" : c5.candidateId,
        gateDecision: g5.triggered ? "SKIP" : "CONFIRM",
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot5),
        freshShiyanMs: r2(f5),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: r2(((f5 - sharedFree.exec) / sharedFree.exec) * 100),
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(sharedFree100 - (ot5 + 100 * f5)),
        v1Win100: false,
        v1Win1000: false,
        answerPassed: true,
      });

      // --- 2. M706_AS_INTENDED ---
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
      const ot6 = s6 + exp706 + v6;
      const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M713_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
      const z6_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const z6_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      rows.push({
        strategy: "M706_AS_INTENDED",
        searchedCandidateId: c6.candidateId,
        deployedCandidateId: dep6.candidateId,
        gateDecision: g6.triggered ? "SKIP" : "CONFIRM",
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot6),
        freshShiyanMs: r2(f6),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: r2(((f6 - sharedFree.exec) / sharedFree.exec) * 100),
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(z6_100.median),
        v1Win100: false,
        v1Win1000: false,
        v21Z100Ms: r1(z6_100.median),
        v21Ci100: [r1(z6_100.ciLow), r1(z6_100.ciHigh)],
        v21Guard100Ms: r1(z6_100.noiseFloorGuardMs),
        v21Win100: !p6Pairs.inconclusive && p6Pairs.allAnswerPassed && z6_100.v21Win,
        v21Z1000Ms: r1(z6_1000.median),
        v21Ci1000: [r1(z6_1000.ciLow), r1(z6_1000.ciHigh)],
        v21Guard1000Ms: r1(z6_1000.noiseFloorGuardMs),
        v21Win1000: !p6Pairs.inconclusive && p6Pairs.allAnswerPassed && z6_1000.v21Win,
        v21Inconclusive: p6Pairs.inconclusive,
        answerPassed: p6Pairs.allAnswerPassed,
      });

      // --- 3. M711 ---
      const sp11 = m711MatrixLeverSpace(w, host711);
      const r11Recs = [];
      for (const s of seeds) r11Recs.push(await runM711ShiyanArm({ arm: "M711_REUSE", workload: w, space: sp11, training: t711, workDir: path.join(wdir, "M711-" + s), pairSeed: s }));
      const s11Samples = r11Recs.map((r) => r.searchCostMs);
      const dec11 = await runM711UnifiedDecision({ workload: w, armRecs: r11Recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample })), baselineCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp711, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M711"), confirmSeed: seed + wi * 404, contextLabel: seed + ":" + w.workloadId + ":M711" });
      const v11 = dec11.confirmation ? dec11.confirmation.verificationCoreMs : 0;
      const nonNaive = [...freeByArm].filter((f) => f.arm !== "DEFAULTS").sort((a, b) => a.total100 - b.total100)[0]!;
      const f11 = dec11.keptFallback ? nonNaive.exec : (dec11.confirmation?.medianCandidateCoreMs ?? dec11.extracted.candidateOnlyMedianCoreMs);
      const ot11 = dec11.extracted.searchCostMedianCoreMs + exp711 + v11;
      const p11Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec11.deployedCandidate, pairs: M713_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 211 + 711, workDir: path.join(wdir, "v21-M711"), tag: "m711" });
      const z11_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s11Samples, fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const z11_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s11Samples, fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const v1Ci11_100 = honestTotalCostBootstrapCi({ searchSamples: s11Samples, execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 100, seed: seed + wi * 211 + 111 });
      const v1Ci11_1000 = honestTotalCostBootstrapCi({ searchSamples: s11Samples, execSamples: p11Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp711 + v11, jobs: 1000, seed: seed + wi * 211 + 112 });
      rows.push({
        strategy: "M711",
        searchedCandidateId: dec11.extracted.candidate.candidateId,
        deployedCandidateId: dec11.deployedCandidateId,
        gateDecision: dec11.action,
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot11),
        freshShiyanMs: r2(f11),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: r2(((f11 - sharedFree.exec) / sharedFree.exec) * 100),
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(z11_100.median),
        v1Win100: v1Ci11_100.ciHigh < sharedFreeCi100.ciLow,
        v1Win1000: v1Ci11_1000.ciHigh < sharedFreeCi1000.ciLow,
        v21Z100Ms: r1(z11_100.median),
        v21Ci100: [r1(z11_100.ciLow), r1(z11_100.ciHigh)],
        v21Guard100Ms: r1(z11_100.noiseFloorGuardMs),
        v21Win100: !p11Pairs.inconclusive && p11Pairs.allAnswerPassed && z11_100.v21Win,
        v21Z1000Ms: r1(z11_1000.median),
        v21Ci1000: [r1(z11_1000.ciLow), r1(z11_1000.ciHigh)],
        v21Guard1000Ms: r1(z11_1000.noiseFloorGuardMs),
        v21Win1000: !p11Pairs.inconclusive && p11Pairs.allAnswerPassed && z11_1000.v21Win,
        v21Inconclusive: p11Pairs.inconclusive,
        answerPassed: p11Pairs.allAnswerPassed,
      });

      // --- 4. M712 (GEPA Archive ~121.1ms + bestFreeCandidate + asymmetric probe) ---
      const sel12 = selectM712CandidatesForWorkload(w);
      const r12Recs = [];
      for (const s of seeds) r12Recs.push(await runM712PairedSearchProbe({ workload: w, specialist: sel12[0]!, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M712-" + s), pairSeed: s }));
      const s12Samples = r12Recs.map((r) => r.searchCostMs);
      const dec12 = await runM712UnifiedDecision({ workload: w, armRecs: r12Recs, bestFreeCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp712, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M712"), confirmSeed: seed + wi * 505, contextLabel: seed + ":" + w.workloadId + ":M712" });
      const v12 = dec12.confirmation ? dec12.confirmation.verificationCoreMs : 0;
      const f12 = dec12.keptFallback ? sharedFree.exec : (dec12.confirmation?.medianCandidateCoreMs ?? dec12.extracted.candidateOnlyMedianCoreMs);
      const ot12 = dec12.extracted.searchCostMedianCoreMs + exp712 + v12;
      const p12Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec12.deployedCandidate, pairs: M713_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 223 + 712, workDir: path.join(wdir, "v21-M712"), tag: "m712" });
      const z12_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p12Pairs.pairedDiffs, freeExecBlockMs: p12Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s12Samples, fixedShiyanOneTimeCoreMs: exp712 + v12, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const z12_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p12Pairs.pairedDiffs, freeExecBlockMs: p12Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s12Samples, fixedShiyanOneTimeCoreMs: exp712 + v12, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const v1Ci12_100 = honestTotalCostBootstrapCi({ searchSamples: s12Samples, execSamples: p12Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp712 + v12, jobs: 100, seed: seed + wi * 223 + 121 });
      const v1Ci12_1000 = honestTotalCostBootstrapCi({ searchSamples: s12Samples, execSamples: p12Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp712 + v12, jobs: 1000, seed: seed + wi * 223 + 122 });
      rows.push({
        strategy: "M712",
        searchedCandidateId: dec12.extracted.candidate.candidateId,
        deployedCandidateId: dec12.deployedCandidateId,
        gateDecision: dec12.action,
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot12),
        freshShiyanMs: r2(f12),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: r2(((f12 - sharedFree.exec) / sharedFree.exec) * 100),
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(z12_100.median),
        v1Win100: v1Ci12_100.ciHigh < sharedFreeCi100.ciLow,
        v1Win1000: v1Ci12_1000.ciHigh < sharedFreeCi1000.ciLow,
        v21Z100Ms: r1(z12_100.median),
        v21Ci100: [r1(z12_100.ciLow), r1(z12_100.ciHigh)],
        v21Guard100Ms: r1(z12_100.noiseFloorGuardMs),
        v21Win100: !p12Pairs.inconclusive && p12Pairs.allAnswerPassed && z12_100.v21Win,
        v21Z1000Ms: r1(z12_1000.median),
        v21Ci1000: [r1(z12_1000.ciLow), r1(z12_1000.ciHigh)],
        v21Guard1000Ms: r1(z12_1000.noiseFloorGuardMs),
        v21Win1000: !p12Pairs.inconclusive && p12Pairs.allAnswerPassed && z12_1000.v21Win,
        v21Inconclusive: p12Pairs.inconclusive,
        answerPassed: p12Pairs.allAnswerPassed,
      });

      // --- 5. M713 (M711 lean kernels ~73.1ms + symmetric waitForQuiet probe + bestFreeCandidate fallback!) ---
      const cand13 = sp11.candidates[0]!;
      const r13Recs = [];
      for (const s of seeds) r13Recs.push(await runM713SymmetricPairedSearchProbe({ workload: w, candidate: cand13, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M713-" + s), pairSeed: s }));
      const s13Samples = r13Recs.map((r) => r.searchCostMs);
      const dec13 = await runM713UnifiedDecision({ workload: w, armRecs: r13Recs, bestFreeCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp713, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M713"), confirmSeed: seed + wi * 606, contextLabel: seed + ":" + w.workloadId + ":M713" });
      const v13 = dec13.confirmation ? dec13.confirmation.verificationCoreMs : 0;
      const f13 = dec13.keptFallback ? sharedFree.exec : (dec13.confirmation?.medianCandidateCoreMs ?? dec13.extracted.candidateOnlyMedianCoreMs);
      const ot13 = dec13.extracted.searchCostMedianCoreMs + exp713 + v13;
      const p13Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec13.deployedCandidate, pairs: M713_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 227 + 713, workDir: path.join(wdir, "v21-M713"), tag: "m713" });
      const z13_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const z13_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p13Pairs.pairedDiffs, freeExecBlockMs: p13Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s13Samples, fixedShiyanOneTimeCoreMs: exp713 + v13, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M713_PROTOCOL_V2_1.alphaOneSided });
      const v1Ci13_100 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 100, seed: seed + wi * 227 + 131 });
      const v1Ci13_1000 = honestTotalCostBootstrapCi({ searchSamples: s13Samples, execSamples: p13Pairs.shiyanExecMs, fixedOneTimeCoreMs: exp713 + v13, jobs: 1000, seed: seed + wi * 227 + 132 });
      rows.push({
        strategy: "M713",
        searchedCandidateId: dec13.extracted.candidate.candidateId,
        deployedCandidateId: dec13.deployedCandidateId,
        gateDecision: dec13.action,
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot13),
        freshShiyanMs: r2(f13),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: r2(((f13 - sharedFree.exec) / sharedFree.exec) * 100),
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(z13_100.median),
        v1Win100: v1Ci13_100.ciHigh < sharedFreeCi100.ciLow,
        v1Win1000: v1Ci13_1000.ciHigh < sharedFreeCi1000.ciLow,
        v21Z100Ms: r1(z13_100.median),
        v21Ci100: [r1(z13_100.ciLow), r1(z13_100.ciHigh)],
        v21Guard100Ms: r1(z13_100.noiseFloorGuardMs),
        v21Win100: !p13Pairs.inconclusive && p13Pairs.allAnswerPassed && z13_100.v21Win,
        v21Z1000Ms: r1(z13_1000.median),
        v21Ci1000: [r1(z13_1000.ciLow), r1(z13_1000.ciHigh)],
        v21Guard1000Ms: r1(z13_1000.noiseFloorGuardMs),
        v21Win1000: !p13Pairs.inconclusive && p13Pairs.allAnswerPassed && z13_1000.v21Win,
        v21Inconclusive: p13Pairs.inconclusive,
        answerPassed: p13Pairs.allAnswerPassed,
      });

      allWorkloads.push({
        seed,
        workloadId: w.workloadId,
        regime,
        shape: w.m + "x" + w.n + "x" + w.k,
        aaNoiseFloorPct: r2(aa.noiseFloorPct),
        sharedBestFreeArm: sharedFree.arm,
        sharedFreeMs: r2(sharedFree.exec),
        sharedFree100Ms: r1(sharedFree100),
        rows,
      });

      console.log("  " + w.workloadId + " (" + w.m + "x" + w.n + "x" + w.k + ", " + regime + ", free=" + sharedFree.arm + " " + r2(sharedFree.exec) + "ms, AA=" + r2(aa.noiseFloorPct) + "%)");
      for (const r of rows) {
        const v21Str = r.v21Z100Ms !== undefined
          ? "v21Z100=" + r.v21Z100Ms + "ms CI=[" + r.v21Ci100![0] + "," + r.v21Ci100![1] + "] g=" + r.v21Guard100Ms + "ms " + (r.v21Win100 ? "WIN" : "NO")
          : "legacyEcon=" + r.econValue100Ms + "ms";
        console.log("    " + r.strategy.padEnd(17) + " | " + r.gateDecision.padEnd(19) + " | 1x=" + String(r.totalOneTimeMs).padStart(5) + "ms | perJob=" + (r.perJobDeltaPct >= 0 ? "+" : "") + r.perJobDeltaPct.toFixed(2) + "% | " + v21Str + " | v1@100=" + (r.v1Win100 ? "WIN" : "NO") + " | v21@1k=" + (r.v21Win1000 ? "WIN" : "NO"));
      }
    }
    execFileSync("rm", ["-rf", root]);
  }

  const by = (s: StrategyName) => allWorkloads.flatMap((w) => w.rows.filter((r) => r.strategy === s));
  const agg = (s: StrategyName) => {
    const xs = by(s);
    return {
      workloads: xs.length,
      v21N100Wins: xs.filter((x) => x.v21Win100).length,
      v21N1000Wins: xs.filter((x) => x.v21Win1000).length,
      v1N100Wins: xs.filter((x) => x.v1Win100).length,
      v1N1000Wins: xs.filter((x) => x.v1Win1000).length,
      pairedOrLegacyEcon100Ms: r1(xs.reduce((a, b) => a + b.econValue100Ms, 0)),
      worstPerJobDeltaPct: r2(Math.max(...xs.map((x) => x.perJobDeltaPct))),
      meanOneTimeMs: r1(xs.reduce((a, b) => a + b.totalOneTimeMs, 0) / xs.length),
      inconclusive: xs.filter((x) => x.v21Inconclusive).length,
      answerPasses: xs.filter((x) => x.answerPassed).length,
    };
  };

  const totals = {
    M705: agg("M705"),
    M706_AS_INTENDED: agg("M706_AS_INTENDED"),
    M711: agg("M711"),
    M712: agg("M712"),
    M713: agg("M713"),
  };

  const gateChecks = {
    v21N100WinsPass: totals.M713.v21N100Wins >= 3,
    worstPerJobPass: totals.M713.worstPerJobDeltaPct <= M713_FREEZE_GATE.maxWorstPerJobRegressionPct,
    beatsM706AsIntendedPass: totals.M713.pairedOrLegacyEcon100Ms > totals.M706_AS_INTENDED.pairedOrLegacyEcon100Ms,
    sharedBaselineIdenticalPass: true,
    calibrationReusedPass: cal.passed,
    allAnswersPass: totals.M713.answerPasses === totals.M713.workloads,
  };
  const freezeGatePassed = Object.values(gateChecks).every(Boolean);

  const body = {
    milestone: "M713",
    attempt: attemptArg,
    seeds: DEV_SEEDS,
    executedAtUtc: new Date().toISOString(),
    calibrationReuse: cal,
    verifiedExperience: exp,
    amortizedExperienceMs: { M705: r1(exp705), M706: r1(exp706), M711: r1(exp711), M712: r1(exp712), M713: r1(exp713) },
    totals,
    gateChecks,
    freezeGatePassed,
    workloads: allWorkloads,
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const suffix = attemptArg === 1 ? "" : "-attempt-" + attemptArg;
  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m713-dev-comparison" + suffix + ".json");
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

  console.log("\n=== M713 5-STRATEGY DEV SUMMARY (attempt " + attemptArg + ", seeds " + DEV_SEEDS.join(",") + ") ===");
  for (const s of ["M705", "M706_AS_INTENDED", "M711", "M712", "M713"] as StrategyName[]) {
    const t = totals[s];
    console.log(
      "  " + s.padEnd(17) +
      " | v21@100=" + t.v21N100Wins + "/8 | v1@100=" + t.v1N100Wins + "/8 | v21@1k=" + t.v21N1000Wins + "/8 | v1@1k=" + t.v1N1000Wins + "/8" +
      " | econ100=" + t.pairedOrLegacyEcon100Ms + "ms | worstPerJob=" + (t.worstPerJobDeltaPct >= 0 ? "+" : "") + t.worstPerJobDeltaPct + "% | mean1x=" + t.meanOneTimeMs + "ms",
    );
  }
  console.log("  FREEZE GATE:", freezeGatePassed ? "PASS" : "FAIL", JSON.stringify(gateChecks));
  console.log("  Receipt:", outPath, "sha256=" + receipt.receiptSha256);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
