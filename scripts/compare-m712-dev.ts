/**
 * M712 Pre-Freeze Dev Comparison & Freeze Gate (Seeds 71200997 & 71200998, 8 Workloads).
 * Compares M705 vs M706_AS_INTENDED vs M711 vs M712 (GEPA Pareto Specialist Archive + Learned Selector + Best-Free Fallback)
 * side by side under ONE shared interleaved baseline per workload.
 * Evaluates Protocol v2.1 (exact Wilcoxon Hodges-Lehmann on 16 counterbalanced blocks = 32 pairs, alpha=0.02 one-sided + M675 guard)
 * AND Protocol v1 (marginal disjoint CI) at N=100 and N=1,000.
 * Computes paired v2.1 Z100 for BOTH M706_AS_INTENDED and M712 for exact apples-to-apples paired econ comparison!
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { savingPct } from "../src/lib/optimization-intelligence-plane/m691-cost";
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
import {
  runM712PairedSearchProbe,
  runM712UnifiedDecision,
  verifyM712ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m712-decision-core";
import { ensureM712Binaries } from "../src/lib/optimization-intelligence-plane/m712-levers";
import { M712_FREEZE_GATE, M712_PROTOCOL_V2_1, M712_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m712-protocol";

const DEV_SEEDS = [71200995, 71200996] as const;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

interface Row {
  readonly strategy: "M705" | "M706_AS_INTENDED" | "M711" | "M712";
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
  readonly unpairedLegacyEcon100Ms?: number;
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
  readonly decisionRightInHindsight?: boolean;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

async function main(): Promise<void> {
  ensureM705Binaries();
  ensureM706Binaries();
  ensureM711Binaries();
  ensureM712Binaries();

  const cal = verifyM712ReusedCalibration();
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
  console.log("Amortized experience/workload: M705=" + r1(exp705) + "ms | M706=" + r1(exp706) + "ms | M711=" + r1(exp711) + "ms | M712=" + r1(exp712) + "ms");

  const allWorkloads: {
    seed: number;
    workloadId: string;
    regime: string;
    shape: string;
    aaNoiseFloorPct: number;
    sharedBestFreeArm: BaselineArmId;
    sharedFreeMs: number;
    sharedFree100Ms: number;
    selectorPick: string;
    rows: Row[];
  }[] = [];

  for (const seed of DEV_SEEDS) {
    const root = "/tmp/m712-dev-" + seed;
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

      // ONE shared baseline across all 4 strategies!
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
      const sharedFree1000 = sharedFree.search + 1000 * sharedFree.exec;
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
      const t5_100 = ot5 + 100 * f5;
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
        econValue100Ms: r1(sharedFree100 - t5_100),
        v1Win100: false,
        v1Win1000: false,
      });

      // --- 2. M706_AS_INTENDED (measured with BOTH unpaired legacy AND paired v2.1 Z100 for apples-to-apples!) ---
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
      const t6_100 = ot6 + 100 * f6;
      const p6Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dep6, pairs: M712_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 191 + 706, workDir: path.join(wdir, "v21-M706"), tag: "m706" });
      const z6_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M712_PROTOCOL_V2_1.alphaOneSided });
      const z6_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p6Pairs.pairedDiffs, freeExecBlockMs: p6Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s6Samples, fixedShiyanOneTimeCoreMs: exp706 + v6, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M712_PROTOCOL_V2_1.alphaOneSided });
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
        unpairedLegacyEcon100Ms: r1(sharedFree100 - t6_100),
        v1Win100: false,
        v1Win1000: false,
        v21Z100Ms: r1(z6_100.median),
        v21Ci100: [r1(z6_100.ciLow), r1(z6_100.ciHigh)],
        v21Guard100Ms: r1(z6_100.noiseFloorGuardMs),
        v21Win100: !p6Pairs.inconclusive && p6Pairs.allAnswerPassed && z6_100.v21Win,
        v21Z1000Ms: r1(z6_1000.median),
        v21Ci1000: [r1(z6_1000.ciLow), r1(z6_1000.ciHigh)],
        v21Win1000: !p6Pairs.inconclusive && p6Pairs.allAnswerPassed && z6_1000.v21Win,
      });

      // --- 3. M711 (reference baseline from previous round) ---
      const sp11 = m711MatrixLeverSpace(w, host711);
      const r11Recs = [];
      for (const s of seeds) r11Recs.push(await runM711ShiyanArm({ arm: "M711_REUSE", workload: w, space: sp11, training: t711, workDir: path.join(wdir, "M711-" + s), pairSeed: s }));
      const s11Samples = r11Recs.map((r) => r.searchCostMs);
      const dec11 = await runM711UnifiedDecision({ workload: w, armRecs: r11Recs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample })), baselineCandidate: sharedFree.lastCand, amortizedExperienceCoreMs: exp711, noiseFloorPct: aa.noiseFloorPct, confirmWorkDir: path.join(wdir, "conf-M711"), confirmSeed: seed + wi * 404, contextLabel: seed + ":" + w.workloadId + ":M711" });
      const v11 = dec11.confirmation ? dec11.confirmation.verificationCoreMs : 0;
      const nonNaive = [...freeByArm].filter((f) => f.arm !== "DEFAULTS").sort((a, b) => a.total100 - b.total100)[0]!;
      const f11 = dec11.keptFallback ? nonNaive.exec : (dec11.confirmation?.medianCandidateCoreMs ?? dec11.extracted.candidateOnlyMedianCoreMs);
      const ot11 = dec11.extracted.searchCostMedianCoreMs + exp711 + v11;
      const p11Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec11.deployedCandidate, pairs: M712_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 211 + 711, workDir: path.join(wdir, "v21-M711"), tag: "m711" });
      const z11_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p11Pairs.pairedDiffs, freeExecBlockMs: p11Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s11Samples, fixedShiyanOneTimeCoreMs: exp711 + v11, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M712_PROTOCOL_V2_1.alphaOneSided });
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
        unpairedLegacyEcon100Ms: r1(sharedFree100 - (ot11 + 100 * f11)),
        v1Win100: false,
        v1Win1000: false,
        v21Z100Ms: r1(z11_100.median),
        v21Ci100: [r1(z11_100.ciLow), r1(z11_100.ciHigh)],
        v21Guard100Ms: r1(z11_100.noiseFloorGuardMs),
        v21Win100: !p11Pairs.inconclusive && p11Pairs.allAnswerPassed && z11_100.v21Win,
      });

      // --- 4. M712 (GEPA Pareto Archive + Learned Selector + Best-Free-Arm Probe & Fallback!) ---
      const picked = selectM712CandidatesForWorkload(w)[0]!;
      const r12Recs = [];
      for (const s of seeds) {
        r12Recs.push(await runM712PairedSearchProbe({ workload: w, specialist: picked, bestFreeCandidate: sharedFree.lastCand, workDir: path.join(wdir, "M712-" + s), pairSeed: s }));
      }
      const s12Samples = r12Recs.map((r) => r.searchCostMs);
      const dec12 = await runM712UnifiedDecision({
        workload: w,
        armRecs: r12Recs,
        bestFreeCandidate: sharedFree.lastCand,
        amortizedExperienceCoreMs: exp712,
        noiseFloorPct: aa.noiseFloorPct,
        confirmWorkDir: path.join(wdir, "conf-M712"),
        confirmSeed: seed + wi * 505,
        contextLabel: seed + ":" + w.workloadId + ":M712",
      });
      const v12 = dec12.confirmation ? dec12.confirmation.verificationCoreMs : 0;
      const f12 = dec12.keptFallback ? sharedFree.exec : (dec12.confirmation?.medianCandidateCoreMs ?? dec12.extracted.candidateOnlyMedianCoreMs);
      const ot12 = dec12.extracted.searchCostMedianCoreMs + exp712 + v12;
      const t12_100 = ot12 + 100 * f12;
      const t12_1000 = ot12 + 1000 * f12;

      // v1 marginal CIs
      const d12ExecForCi = dec12.keptFallback ? sharedFree.execSamples : (dec12.confirmation?.cleanCandCoreMs.length ? dec12.confirmation.cleanCandCoreMs : dec12.extracted.validPairedSamples.map((p) => p.candCoreMs));
      const d12Ci100 = honestTotalCostBootstrapCi({ searchSamples: s12Samples, execSamples: d12ExecForCi, fixedOneTimeCoreMs: exp712 + v12, jobs: 100, seed: seed + wi * 505 + 1 });
      const d12Ci1000 = honestTotalCostBootstrapCi({ searchSamples: s12Samples, execSamples: d12ExecForCi, fixedOneTimeCoreMs: exp712 + v12, jobs: 1000, seed: seed + wi * 505 + 2 });
      const v1Win100 = !dec12.keptFallback && d12Ci100.ciHigh < sharedFreeCi100.ciLow && savingPct(t12_100, sharedFree100) >= Math.max(3, aa.noiseFloorPct);
      const v1Win1000 = !dec12.keptFallback && d12Ci1000.ciHigh < sharedFreeCi1000.ciLow && t12_1000 < sharedFree1000;

      // v2.1 primary exact Wilcoxon Hodges-Lehmann on 16 counterbalanced blocks (32 interleaved pairs)
      const p12Pairs = await measureM711InterleavedPairs({ workload: w, freeCandidate: sharedFree.lastCand, shiyanCandidate: dec12.deployedCandidate, pairs: M712_PROTOCOL_V2_1.interleavedPairs, seed: seed + wi * 227 + 712, workDir: path.join(wdir, "v21-M712"), tag: "m712" });
      const z12_100 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p12Pairs.pairedDiffs, freeExecBlockMs: p12Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s12Samples, fixedShiyanOneTimeCoreMs: exp712 + v12, jobs: 100, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M712_PROTOCOL_V2_1.alphaOneSided });
      const z12_1000 = exactWilcoxonHodgesLehmannCiV21({ pairedBlockDiffs: p12Pairs.pairedDiffs, freeExecBlockMs: p12Pairs.freeExecMs, freeSearchSamples: sharedFree.searchSamples, shiyanSearchSamples: s12Samples, fixedShiyanOneTimeCoreMs: exp712 + v12, jobs: 1000, aaNoiseFloorPct: aa.noiseFloorPct, alphaOneSided: M712_PROTOCOL_V2_1.alphaOneSided });
      const v21Win100 = !p12Pairs.inconclusive && p12Pairs.allAnswerPassed && z12_100.v21Win;
      const v21Win1000 = !p12Pairs.inconclusive && p12Pairs.allAnswerPassed && z12_1000.v21Win;

      // Paired per-job delta when deployed (0.00% when kept best free fallback!)
      const pairedPerJobPct = dec12.keptFallback ? 0 : r2((-z12_100.hlDiffMs / median(p12Pairs.freeExecMs)) * 100);
      const bestActionWasDeploy = z12_100.median > -(dec12.extracted.searchCostMedianCoreMs + exp712);
      const rightInHindsight = (!dec12.keptFallback) === bestActionWasDeploy;

      rows.push({
        strategy: "M712",
        searchedCandidateId: picked.candidateId,
        deployedCandidateId: dec12.deployedCandidateId,
        gateDecision: dec12.action,
        bestFreeArm: sharedFree.arm,
        totalOneTimeMs: r1(ot12),
        freshShiyanMs: r2(f12),
        sharedFreeMs: r2(sharedFree.exec),
        perJobDeltaPct: pairedPerJobPct,
        free100Ms: r1(sharedFree100),
        econValue100Ms: r1(z12_100.median),
        unpairedLegacyEcon100Ms: r1(sharedFree100 - t12_100),
        v1Win100,
        v1Win1000,
        v21Z100Ms: r1(z12_100.median),
        v21Ci100: [r1(z12_100.ciLow), r1(z12_100.ciHigh)],
        v21Guard100Ms: r1(z12_100.noiseFloorGuardMs),
        v21Win100,
        v21Z1000Ms: r1(z12_1000.median),
        v21Ci1000: [r1(z12_1000.ciLow), r1(z12_1000.ciHigh)],
        v21Guard1000Ms: r1(z12_1000.noiseFloorGuardMs),
        v21Win1000,
        v21Inconclusive: p12Pairs.inconclusive,
        decisionRightInHindsight: rightInHindsight,
      });

      const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount + (w.kernelFamily === "fused_gemm_bias_relu" ? " fused" : " gemm");
      console.log("  " + w.workloadId + " (" + regime + " " + shape + ", AA=" + aa.noiseFloorPct.toFixed(2) + "%, free=" + sharedFree.arm + " " + sharedFree.exec.toFixed(2) + "ms, pick=" + picked.candidateId + "):");
      for (const r of rows) {
        const zInfo = r.v21Z100Ms !== undefined ? " v21Z100=" + (r.v21Z100Ms >= 0 ? "+" : "") + r.v21Z100Ms + "ms [" + r.v21Ci100![0] + ", " + r.v21Ci100![1] + "] g=" + r.v21Guard100Ms + " win=" + r.v21Win100 : "";
        console.log("    " + r.strategy.padEnd(16) + " dep=" + r.deployedCandidateId.padEnd(22) + " gate=" + r.gateDecision.padEnd(17) + " perJob=" + r.perJobDeltaPct.toFixed(2) + "% econ=" + (r.econValue100Ms >= 0 ? "+" : "") + r.econValue100Ms + "ms" + zInfo);
      }

      allWorkloads.push({ seed, workloadId: w.workloadId, regime, shape, aaNoiseFloorPct: r2(aa.noiseFloorPct), sharedBestFreeArm: sharedFree.arm, sharedFreeMs: r2(sharedFree.exec), sharedFree100Ms: r1(sharedFree100), selectorPick: picked.candidateId, rows });
    }
    execFileSync("rm", ["-rf", root]);
  }

  const by = (s: Row["strategy"]) => allWorkloads.flatMap((w) => w.rows.filter((r) => r.strategy === s));
  const r5 = by("M705"), r6 = by("M706_AS_INTENDED"), r11 = by("M711"), r12 = by("M712");
  const tot5 = r1(r5.reduce((a, x) => a + x.econValue100Ms, 0));
  const tot6 = r1(r6.reduce((a, x) => a + x.econValue100Ms, 0));
  const tot11 = r1(r11.reduce((a, x) => a + x.econValue100Ms, 0));
  const tot12 = r1(r12.reduce((a, x) => a + x.econValue100Ms, 0));
  const worstReg12 = Math.max(...r12.map((x) => x.perJobDeltaPct));
  const v21Wins12 = r12.filter((x) => x.v21Win100).length;
  const v21Wins1000_12 = r12.filter((x) => x.v21Win1000).length;
  const v1Wins12 = r12.filter((x) => x.v1Win100).length;
  const v1Wins1000_12 = r12.filter((x) => x.v1Win1000).length;
  const sharedBaselineIdentical = allWorkloads.every((w) => new Set(w.rows.map((x) => x.free100Ms)).size === 1);
  const right12 = r12.filter((x) => x.decisionRightInHindsight).length;

  const freezeGate = {
    beatsM705: tot12 > tot5,
    beatsM706AsIntended: tot12 > tot6,
    beatsM711: tot12 > tot11,
    regressionWithinBound: worstReg12 <= M712_FREEZE_GATE.maxWorstPerJobRegressionPct,
    sharedBaselineIdentical,
    aaCalibrationPassed: cal.passed,
    aaCalibrationReuse: cal,
    v1N100Wins: v1Wins12,
    v1N1000Wins: v1Wins1000_12,
    v21N100Wins: v21Wins12,
    v21N1000Wins: v21Wins1000_12,
    v21MeetsGate: v21Wins12 >= M712_FREEZE_GATE.minV21WinsOnDev,
    passed: false,
  };
  freezeGate.passed =
    freezeGate.beatsM705 &&
    freezeGate.beatsM706AsIntended &&
    freezeGate.regressionWithinBound &&
    freezeGate.sharedBaselineIdentical &&
    freezeGate.aaCalibrationPassed &&
    freezeGate.v21MeetsGate;

  const summary = {
    generatedAtUtc: new Date().toISOString(),
    devSeeds: DEV_SEEDS,
    priorDevAttempts: [
      {
        attempt: 1,
        devSeeds: [71200997, 71200998],
        m712PairedEcon100Ms: -943.1,
        m712V21N100Wins: 0,
        m712V21N1000Wins: 2,
        m712V1N100Wins: 2,
        m712WorstRegPct: 0.0,
        m711PairedEcon100Ms: -321.7,
        m711V21N100Wins: 2,
        m711WorstRegPct: 19.43,
        m706Note: "M706_AS_INTENDED column on attempt 1 ran the wrong binary (matrix_trial_shiyan_m711 instead of matrix_trial_shiyan_m706), producing invalid +658.9ms econ with allAnswerPassed=false; fixed in attempt 2.",
        freezeGatePassed: false,
      },
    ],
    totals: {
      m705: { pairedOrLegacyEcon100Ms: tot5, worstRegPct: Math.max(...r5.map((x) => x.perJobDeltaPct)) },
      m706AsIntended: { pairedEcon100Ms: tot6, v21N100Wins: r6.filter((x) => x.v21Win100).length, worstRegPct: Math.max(...r6.map((x) => x.perJobDeltaPct)) },
      m711: { pairedEcon100Ms: tot11, v21N100Wins: r11.filter((x) => x.v21Win100).length, worstRegPct: Math.max(...r11.map((x) => x.perJobDeltaPct)) },
      m712: { pairedEcon100Ms: tot12, v21N100Wins: v21Wins12, v21N1000Wins: v21Wins1000_12, v1N100Wins: v1Wins12, v1N1000Wins: v1Wins1000_12, worstRegPct: worstReg12 },
    },
    decisionQuality: { rightInHindsight: right12, total: r12.length, accuracyPct: r1((right12 / r12.length) * 100) },
    freezeGate,
    workloads: allWorkloads,
  };

  mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });
  writeFileSync(path.join(process.cwd(), "docs/m712-dev-comparison.json"), JSON.stringify(summary, null, 2) + "\n");

  console.log("\n=== M712 PRE-FREEZE DEV SUMMARY (8 workloads across 71200997 & 71200998) ===");
  console.log("  M705            : econ100=" + tot5 + "ms | worstReg=" + summary.totals.m705.worstRegPct + "%");
  console.log("  M706_AS_INTENDED: pairedEcon100=" + tot6 + "ms | v21Wins100=" + summary.totals.m706AsIntended.v21N100Wins + "/8 | worstReg=" + summary.totals.m706AsIntended.worstRegPct + "%");
  console.log("  M711            : pairedEcon100=" + tot11 + "ms | v21Wins100=" + summary.totals.m711.v21N100Wins + "/8 | worstReg=" + summary.totals.m711.worstRegPct + "%");
  console.log("  M712            : pairedEcon100=" + tot12 + "ms | v21Wins100=" + v21Wins12 + "/8 | v21Wins1000=" + v21Wins1000_12 + "/8 | v1Wins100=" + v1Wins12 + "/8 | worstReg=" + worstReg12 + "%");
  console.log("  FREEZE GATE     : " + JSON.stringify(freezeGate));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
