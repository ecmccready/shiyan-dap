/**
 * M711 Pre-Freeze Dev Comparison & Freeze Gate (Pillar 2 + Pillar 4 Hindsight Decision Quality).
 * Compares M705 vs M706_AS_INTENDED (live paired probe!) vs M711 (ONE CODE PATH: runM711UnifiedDecision)
 * on two dev seeds (71100997, 71100998) under ONE shared interleaved quiet baseline per workload.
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
import { ensureM706Binaries, m706MatrixLeverSpace, readM706HostProfile } from "../src/lib/optimization-intelligence-plane/m706-levers";
import { M706_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m706-protocol";
import { resolveM711KernelBinary } from "../src/lib/optimization-intelligence-plane/m711-cache";
import { getM711VerifiedExperienceStore, runM711UnifiedDecision } from "../src/lib/optimization-intelligence-plane/m711-decision-core";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  measureM711Aa,
  runM711BaselineArm,
  runM711ShiyanArm,
  type M711TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M711_BUDGETS, M711_FREEZE_GATE, M711_PROTOCOL_V2_1, M711_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m711-protocol";

const DEV_SEEDS = [71100997, 71100998] as const;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

interface Row {
  readonly strategy: "M705" | "M706_AS_INTENDED" | "M711";
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly gateDecision: "DIRECT_DEPLOY" | "CONFIRM" | "SKIP";
  readonly reusedSearchPairs: number;
  readonly regGuardTriggered: boolean;
  readonly bestFreeArm: BaselineArmId;
  readonly searchOneTimeMs: number;
  readonly expAmortMs: number;
  readonly verifMs: number;
  readonly totalOneTimeMs: number;
  readonly freshShiyanMs: number;
  readonly sharedFreeMs: number;
  readonly perJobDeltaPct: number;
  readonly total100Ms: number;
  readonly free100Ms: number;
  readonly delta100Pct: number;
  readonly econValue100Ms: number;
  readonly delta1000Pct: number;
  readonly disjoint100: boolean;
  readonly shiyanCi100WidthMs?: number;
  readonly freeCi100WidthMs?: number;
  readonly shiyanCi100?: readonly [number, number];
  readonly freeCi100?: readonly [number, number];
  readonly disjoint1000: boolean;
  readonly confVerdict: string;
  readonly win100: boolean;
  readonly win1000?: boolean;
  readonly unpairedLegacyEcon100Ms?: number;
  readonly v21Z100Ms?: number;
  readonly v21Ci100?: readonly [number, number];
  readonly v21Guard100Ms?: number;
  readonly v21Win100?: boolean;
  readonly v21Z1000Ms?: number;
  readonly v21Ci1000?: readonly [number, number];
  readonly v21Guard1000Ms?: number;
  readonly v21Win1000?: boolean;
  readonly v21Inconclusive?: boolean;
  readonly hindsightCandidateMs?: number;
  readonly hindsightConfirmValueMs?: number;
  readonly hindsightSkipValueMs?: number;
  readonly decisionRightInHindsight?: boolean;
  readonly predictedWinProb?: number;
  readonly expectedNetSaving100Ms?: number;
  readonly realizedBeatFree?: boolean;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

async function main(): Promise<void> {
  ensureM705Binaries();
  ensureM706Binaries();
  ensureM711Binaries();

  const warmCacheCheck = resolveM711KernelBinary({ forceColdMiss: false });
  const host705 = readM705HostProfile();
  const host706 = readM706HostProfile();
  const host707 = readM711HostProfile();

  const t705 = JSON.parse(readFileSync(path.join(process.cwd(), M705_TRAINING_RECEIPT_REL_PATH), "utf8")) as M705TrainingReceipt;
  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const t707 = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;

  const exp705 = (t705.costs.hostProfileCoreMs + t705.costs.kernelCompileCoreMs + t705.costs.matrixTrainingCoreMs) / 4;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;
  const exp707 = (t707.costs.hostProfileCoreMs + t707.costs.kernelCompileCoreMs + t707.costs.matrixTrainingCoreMs) / 4;
  console.log("Amortized experience/workload: M705=" + exp705.toFixed(1) + "ms | M706=" + exp706.toFixed(1) + "ms | M711=" + exp707.toFixed(1) + "ms");

  const allWorkloads: {
    readonly seed: number;
    readonly workloadId: string;
    readonly shape: string;
    readonly aaNoiseFloorPct: number;
    readonly sharedBestFreeArm: BaselineArmId;
    readonly sharedFreeMs: number;
    readonly sharedFree100Ms: number;
    readonly rows: readonly Row[];
  }[] = [];

  for (const seed of DEV_SEEDS) {
    const root = path.join("/tmp", "m711-dev-cmp-" + seed);
    mkdirSync(root, { recursive: true });
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    console.log("\n=== DEV SEED " + seed + " (" + workloads.length + " workloads) ===");

    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const wdir = path.join(root, w.workloadId);
      mkdirSync(wdir, { recursive: true });

      const aa = await measureM711Aa(w, path.join(wdir, "aa"), seed + wi);
      if (!aa.ok) {
        throw new Error("REFUSED: A/A check failed on " + w.workloadId + " (" + aa.exclusionReasons.join("; ") + ")");
      }

      const seeds = searchSeedsFor(seed, wi, M711_BUDGETS.searchRepeatsPerWorkload);
      const baseRecs: { arm: BaselineArmId; cand: CandidateSpec; oneTime: number; exec: number; passed: boolean; disturbed: boolean }[] = [];
      for (let ri = 0; ri < seeds.length; ri++) {
        const s = seeds[ri]!;
        const order = [FREE_ARMS[ri % 3]!, FREE_ARMS[(ri + 1) % 3]!, FREE_ARMS[(ri + 2) % 3]!];
        for (const arm of order) {
          let r = await runM711BaselineArm({ arm, workload: w, budget: 6, seed: s, workDir: path.join(wdir, "base-" + arm + "-" + s) });
          let anyDisturbed = r.measured.some((m) => m.disturbed);
          for (let retry = 0; anyDisturbed && retry < M711_BUDGETS.maxPairReruns; retry++) {
            r = await runM711BaselineArm({ arm, workload: w, budget: 6, seed: s + 1000 * (retry + 1), workDir: path.join(wdir, "base-" + arm + "-" + s + "-r" + retry) });
            anyDisturbed = r.measured.some((m) => m.disturbed);
          }
          if (!r.chosen.answerPassed) {
            throw new Error("REFUSED: baseline " + arm + " failed bit-exactness on " + w.workloadId);
          }
          baseRecs.push({ arm, cand: r.chosen.candidate, oneTime: r.searchCostMs, exec: r.chosen.costMs, passed: r.chosen.answerPassed, disturbed: anyDisturbed });
        }
      }
      for (const arm of FREE_ARMS) {
        if (baseRecs.filter((r) => r.arm === arm && !r.disturbed).length < 3) {
          throw new Error("REFUSED: <3 clean baseline repeats for " + arm + " on " + w.workloadId);
        }
      }

      const freeByArm = FREE_ARMS.map((arm) => {
        const rs = baseRecs.filter((r) => r.arm === arm && !r.disturbed);
        const searchSamples = rs.map((r) => r.oneTime);
        const execSamples = rs.map((r) => r.exec);
        const oneTime = median(searchSamples);
        const exec = median(execSamples);
        return { arm, oneTime, exec, total100: oneTime + 100 * exec, searchSamples, execSamples, lastCand: rs[rs.length - 1]!.cand };
      });
      const sharedFree = [...freeByArm].sort((a, b) => a.total100 - b.total100)[0]!;
      const expertEntry = freeByArm.find((x) => x.arm === "EXPERT_SETUP")!;
      const sharedFree100 = sharedFree.oneTime + 100 * sharedFree.exec;
      const sharedFree1000 = sharedFree.oneTime + 1000 * sharedFree.exec;
      const sharedFreeCi100 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi * 31 + 7 });
      const sharedFreeCi1000 = honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: sharedFree.execSamples, fixedOneTimeCoreMs: 0, jobs: 1000, seed: seed + wi * 31 + 13 });

      const rows: Row[] = [];

      // --- 1. M705 ---
      const space705 = m705MatrixLeverSpace(w, host705);
      const bRecs = [];
      for (const s of seeds) bRecs.push(await runM705ShiyanArm({ arm: "M705_REUSE", workload: w, space: space705, training: t705, workDir: path.join(wdir, "M705-" + s) }));
      const bSearchSamples = bRecs.map((r) => r.searchCostMs);
      const bSearchMs = median(bSearchSamples);
      const bCand = bRecs[bRecs.length - 1]!.chosen.candidate;
      const bExecSamplesSrch = bRecs.map((r) => r.chosen.costMs);
      const bExecMs = median(bExecSamplesSrch);
      const bProbes = bRecs.flatMap((r) => r.measured.filter((m) => m.candidate.candidateId === "expert_openblas").map((m) => m.costMs));
      const bGate = evaluateM705PaybackGate({ workload: w, measuredShiyanCoreMs: bExecMs, liveFallbackCoreMs: bProbes.length ? median(bProbes) : undefined, searchCostMs: bSearchMs, amortizedExperienceCoreMs: exp705, training: t705 });
      const bConf = bGate.triggered ? null : await confirmM705SequentialPairedCoreMs({ workload: w, candidate: bCand, baseline: sharedFree.lastCand, workDir: path.join(wdir, "conf-M705"), seed: seed + wi * 202, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: bSearchMs + exp705 });
      const bRegGuard = !bGate.triggered && bConf !== null && (!bConf.answerCheckPassed || bConf.medianCandidateCoreMs >= bConf.medianBaselineCoreMs);
      const bKeptFallback = bGate.triggered || bRegGuard;
      const bVerif = bConf ? bConf.verificationCoreMs : 0;
      const bExecForCi = bKeptFallback ? expertEntry.execSamples : (bConf?.cleanCandCoreMs.length ? bConf.cleanCandCoreMs : bExecSamplesSrch);
      const bFreshS = bKeptFallback ? expertEntry.exec : (bConf?.medianCandidateCoreMs ?? bExecMs);
      const bOneTime = bSearchMs + exp705 + bVerif;
      const bTot100 = bOneTime + 100 * bFreshS;
      const bTot1000 = bOneTime + 1000 * bFreshS;
      const bCi100 = honestTotalCostBootstrapCi({ searchSamples: bSearchSamples, execSamples: bExecForCi, fixedOneTimeCoreMs: exp705 + bVerif, jobs: 100, seed: seed + wi * 202 + 1 });
      const bCi1000 = honestTotalCostBootstrapCi({ searchSamples: bSearchSamples, execSamples: bExecForCi, fixedOneTimeCoreMs: exp705 + bVerif, jobs: 1000, seed: seed + wi * 202 + 2 });
      const bDisj100 = bCi100.ciHigh < sharedFreeCi100.ciLow;
      const bDisj1000 = bCi1000.ciHigh < sharedFreeCi1000.ciLow;
      rows.push({
        strategy: "M705",
        searchedCandidateId: bCand.candidateId,
        deployedCandidateId: bKeptFallback ? "expert_openblas" : bCand.candidateId,
        gateDecision: bGate.triggered ? "SKIP" : "CONFIRM",
        reusedSearchPairs: 0,
        regGuardTriggered: bRegGuard,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: round1(bSearchMs),
        expAmortMs: round1(exp705),
        verifMs: round1(bVerif),
        totalOneTimeMs: round1(bOneTime),
        freshShiyanMs: round2(bFreshS),
        sharedFreeMs: round2(sharedFree.exec),
        perJobDeltaPct: round2(((bFreshS - sharedFree.exec) / sharedFree.exec) * 100),
        total100Ms: round1(bTot100),
        free100Ms: round1(sharedFree100),
        delta100Pct: round2(((bTot100 - sharedFree100) / sharedFree100) * 100),
        econValue100Ms: round1(sharedFree100 - bTot100),
        delta1000Pct: round2(((bTot1000 - sharedFree1000) / sharedFree1000) * 100),
        disjoint100: bDisj100,
        disjoint1000: bDisj1000,
        confVerdict: bGate.triggered ? "SKIPPED_UPFRONT" : (bRegGuard ? "REG_GUARD_FALLBACK" : (bConf?.verdict ?? "ERR")),
        win100: !bKeptFallback && bConf?.verdict === "BETTER" && bDisj100 && savingPct(bTot100, sharedFree100) >= Math.max(3, aa.noiseFloorPct),
      });

      // --- 2. M706_AS_INTENDED (live paired expert probe passed!) ---
      const space706 = m706MatrixLeverSpace(w, host706);
      const cRecs = [];
      for (const s of seeds) cRecs.push(await runM706ShiyanArm({ arm: "M706_REUSE", workload: w, space: space706, training: t706, workDir: path.join(wdir, "M706-" + s), pairSeed: s }));
      const cSearchSamples = cRecs.map((r) => r.searchCostMs);
      const cSearchMs = median(cSearchSamples);
      const cPairedSamples = cRecs.map((r) => r.pairedSearchSample).filter((x): x is M706PairedSearchSample => x !== undefined);
      const cCandId = cPairedSamples[cPairedSamples.length - 1]?.candidateId ?? cRecs[cRecs.length - 1]!.chosen.candidate.candidateId;
      const cCand = space706.candidates.find((c) => c.candidateId === cCandId) ?? cRecs[cRecs.length - 1]!.chosen.candidate;
      const cCandMs = cPairedSamples.length > 0 ? median(cPairedSamples.map((p) => p.candCoreMs)) : median(cRecs.map((r) => r.chosen.costMs));
      const cProbes = cPairedSamples.map((p) => p.baseCoreMs);
      const cGate = evaluateM706PaybackGate({
        workload: w,
        measuredShiyanCoreMs: cCandMs,
        liveFallbackCoreMs: cProbes.length ? median(cProbes) : undefined,
        searchCostMs: cSearchMs,
        amortizedExperienceCoreMs: exp706,
        training: t706,
        canReusePairedSearchForStage1: true,
      });
      const cConf = cGate.triggered
        ? null
        : await confirmM706PairedWithSearchReuse({
            workload: w,
            candidate: cCand,
            baseline: sharedFree.lastCand,
            workDir: path.join(wdir, "conf-M706"),
            seed: seed + wi * 303,
            noiseFloorPct: aa.noiseFloorPct,
            nonConfirmOneTimeCoreMs: cSearchMs + exp706,
            pairedSearchSamples: cPairedSamples,
          });
      const cRegGuard = !cGate.triggered && cConf !== null && (!cConf.answerCheckPassed || cConf.medianCandidateCoreMs >= cConf.medianBaselineCoreMs);
      const cKeptFallback = cGate.triggered || cRegGuard;
      const cVerif = cConf ? cConf.verificationCoreMs : 0;
      const cExecForCi = cKeptFallback ? expertEntry.execSamples : (cConf?.cleanCandCoreMs.length ? cConf.cleanCandCoreMs : cPairedSamples.map((p) => p.candCoreMs));
      const cFreshS = cKeptFallback ? expertEntry.exec : (cConf?.medianCandidateCoreMs ?? cCandMs);
      const cOneTime = cSearchMs + exp706 + cVerif;
      const cTot100 = cOneTime + 100 * cFreshS;
      const cTot1000 = cOneTime + 1000 * cFreshS;
      const cCi100 = honestTotalCostBootstrapCi({ searchSamples: cSearchSamples, execSamples: cExecForCi, fixedOneTimeCoreMs: exp706 + cVerif, jobs: 100, seed: seed + wi * 303 + 1 });
      const cCi1000 = honestTotalCostBootstrapCi({ searchSamples: cSearchSamples, execSamples: cExecForCi, fixedOneTimeCoreMs: exp706 + cVerif, jobs: 1000, seed: seed + wi * 303 + 2 });
      const cDisj100 = cCi100.ciHigh < sharedFreeCi100.ciLow;
      const cDisj1000 = cCi1000.ciHigh < sharedFreeCi1000.ciLow;
      rows.push({
        strategy: "M706_AS_INTENDED",
        searchedCandidateId: cCand.candidateId,
        deployedCandidateId: cKeptFallback ? "expert_openblas" : cCand.candidateId,
        gateDecision: cGate.triggered ? "SKIP" : "CONFIRM",
        reusedSearchPairs: cConf?.reusedSearchPairs ?? 0,
        regGuardTriggered: cRegGuard,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: round1(cSearchMs),
        expAmortMs: round1(exp706),
        verifMs: round1(cVerif),
        totalOneTimeMs: round1(cOneTime),
        freshShiyanMs: round2(cFreshS),
        sharedFreeMs: round2(sharedFree.exec),
        perJobDeltaPct: round2(((cFreshS - sharedFree.exec) / sharedFree.exec) * 100),
        total100Ms: round1(cTot100),
        free100Ms: round1(sharedFree100),
        delta100Pct: round2(((cTot100 - sharedFree100) / sharedFree100) * 100),
        econValue100Ms: round1(sharedFree100 - cTot100),
        delta1000Pct: round2(((cTot1000 - sharedFree1000) / sharedFree1000) * 100),
        disjoint100: cDisj100,
        disjoint1000: cDisj1000,
        confVerdict: cGate.triggered ? "SKIPPED_UPFRONT" : (cRegGuard ? "REG_GUARD_FALLBACK" : (cConf?.verdict ?? "ERR")),
        win100: !cKeptFallback && cConf?.verdict === "BETTER" && cDisj100 && savingPct(cTot100, sharedFree100) >= Math.max(3, aa.noiseFloorPct),
      });

      // --- 3. M711 (ONE CODE PATH: runM711UnifiedDecision!) ---
      const space707 = m711MatrixLeverSpace(w, host707);
      const dRecs = [];
      for (const s of seeds) dRecs.push(await runM711ShiyanArm({ arm: "M711_REUSE", workload: w, space: space707, training: t707, workDir: path.join(wdir, "M711-" + s), pairSeed: s }));
      const dSearchSamples = dRecs.map((r) => r.searchCostMs);
      const dec7 = await runM711UnifiedDecision({
        workload: w,
        armRecs: dRecs.map((r) => ({ searchCostMs: r.searchCostMs, candidate: r.chosen.candidate, pairedSearchSample: r.pairedSearchSample })),
        baselineCandidate: sharedFree.lastCand,
        amortizedExperienceCoreMs: exp707,
        noiseFloorPct: aa.noiseFloorPct,
        confirmWorkDir: path.join(wdir, "conf-M711"),
        confirmSeed: seed + wi * 404,
        contextLabel: seed + ":" + w.workloadId + ":M711_REUSE",
      });
      const dSearchMs = dec7.extracted.searchCostMedianCoreMs;
      const dVerif = dec7.confirmation ? dec7.confirmation.verificationCoreMs : 0;
      const nonNaiveFree = [...freeByArm].filter((f) => f.arm !== "DEFAULTS").sort((a, b) => a.total100 - b.total100)[0]!;
      const dExecForCi = dec7.keptFallback ? nonNaiveFree.execSamples : (dec7.confirmation?.cleanCandCoreMs.length ? dec7.confirmation.cleanCandCoreMs : dec7.extracted.validPairedSamples.map((p) => p.candCoreMs));
      const dFreshS = dec7.keptFallback ? nonNaiveFree.exec : (dec7.confirmation?.medianCandidateCoreMs ?? dec7.extracted.candidateOnlyMedianCoreMs);
      const pairedBaseSamples =
        !dec7.keptFallback && dec7.confirmation && dec7.confirmation.cleanBaseCoreMs.length >= 4 && dec7.confirmation.baselineId === sharedFree.lastCand.candidateId
          ? dec7.confirmation.cleanBaseCoreMs
          : !dec7.keptFallback && dec7.action === "DIRECT_DEPLOY" && dec7.extracted.validPairedSamples.length >= 4 && sharedFree.arm !== "DEFAULTS"
            ? dec7.extracted.validPairedSamples.map((p) => p.baseCoreMs)
            : null;
      const pairedFreeForCi = pairedBaseSamples
        ? honestTotalCostBootstrapCi({ searchSamples: sharedFree.searchSamples, execSamples: pairedBaseSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi * 31 + 7 })
        : sharedFreeCi100;
      const dOneTime = dSearchMs + exp707 + dVerif;
      const dTot100 = dOneTime + 100 * dFreshS;
      const dTot1000 = dOneTime + 1000 * dFreshS;
      const dCi100 = honestTotalCostBootstrapCi({ searchSamples: dSearchSamples, execSamples: dExecForCi, fixedOneTimeCoreMs: exp707 + dVerif, jobs: 100, seed: seed + wi * 404 + 1 });
      const dCi1000 = honestTotalCostBootstrapCi({ searchSamples: dSearchSamples, execSamples: dExecForCi, fixedOneTimeCoreMs: exp707 + dVerif, jobs: 1000, seed: seed + wi * 404 + 2 });
      const dDisj100 = dCi100.ciHigh < pairedFreeForCi.ciLow;
      const dDisj1000 = dCi1000.ciHigh < sharedFreeCi1000.ciLow;
      // Protocol v2.1 (primary): exact Wilcoxon signed-rank Hodges-Lehmann CI on 16 counterbalanced blocks (32 pairs) + M675 noise-floor guard
      const v21Pairs = await measureM711InterleavedPairs({
        workload: w,
        freeCandidate: sharedFree.lastCand,
        shiyanCandidate: dec7.deployedCandidate,
        pairs: M711_PROTOCOL_V2_1.interleavedPairs,
        seed: seed + wi * 211 + 711,
        workDir: path.join(root, w.workloadId + "-v21-pairs"),
        tag: "dev-v21",
      });
      const v21Z100 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: v21Pairs.pairedDiffs,
        freeExecBlockMs: v21Pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dSearchSamples,
        fixedShiyanOneTimeCoreMs: exp707 + dVerif,
        jobs: 100,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M711_PROTOCOL_V2_1.alphaOneSided,
      });
      const v21Z1000 = exactWilcoxonHodgesLehmannCiV21({
        pairedBlockDiffs: v21Pairs.pairedDiffs,
        freeExecBlockMs: v21Pairs.freeExecMs,
        freeSearchSamples: sharedFree.searchSamples,
        shiyanSearchSamples: dSearchSamples,
        fixedShiyanOneTimeCoreMs: exp707 + dVerif,
        jobs: 1000,
        aaNoiseFloorPct: aa.noiseFloorPct,
        alphaOneSided: M711_PROTOCOL_V2_1.alphaOneSided,
      });
      const v21Win100 = !v21Pairs.inconclusive && v21Pairs.allAnswerPassed && v21Z100.v21Win;
      const v21Win1000 = !v21Pairs.inconclusive && v21Pairs.allAnswerPassed && v21Z1000.v21Win;

      // Hindsight decision quality: evaluate true candidate cost vs skipping
      const candHindsightMs = dec7.confirmation?.medianCandidateCoreMs ?? dec7.extracted.candidateOnlyMedianCoreMs;
      const confirmCostForHindsight = dec7.action === "DIRECT_DEPLOY" ? 0 : (dec7.confirmation ? dec7.confirmation.verificationCoreMs : dec7.paybackGate.estimatedMinConfirmCoreMs);
      const hindsightConfirmVal = sharedFree100 - (dSearchMs + exp707 + confirmCostForHindsight + 100 * candHindsightMs);
      const hindsightSkipVal = sharedFree100 - (dSearchMs + exp707 + 100 * sharedFree.exec);
      const bestActionWasConfirm = hindsightConfirmVal > hindsightSkipVal;
      const decisionRightInHindsight = (!dec7.paybackGate.triggered) === bestActionWasConfirm;

      rows.push({
        strategy: "M711",
        searchedCandidateId: dec7.extracted.candidate.candidateId,
        deployedCandidateId: dec7.deployedCandidateId,
        gateDecision: dec7.action === "DIRECT_DEPLOY" ? "DIRECT_DEPLOY" : dec7.action === "SKIP_TO_FALLBACK" ? "SKIP" : "CONFIRM",
        reusedSearchPairs: dec7.confirmation?.reusedSearchPairs ?? 0,
        regGuardTriggered: dec7.regressionGuardTriggered,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: round1(dSearchMs),
        expAmortMs: round1(exp707),
        verifMs: round1(dVerif),
        totalOneTimeMs: round1(dOneTime),
        freshShiyanMs: round2(dFreshS),
        sharedFreeMs: round2(sharedFree.exec),
        perJobDeltaPct: round2(((dFreshS - sharedFree.exec) / sharedFree.exec) * 100),
        total100Ms: round1(dTot100),
        free100Ms: round1(sharedFree100),
        delta100Pct: round2(((dTot100 - sharedFree100) / sharedFree100) * 100),
        econValue100Ms: round1(v21Z100.median),
        unpairedLegacyEcon100Ms: round1(sharedFree100 - dTot100),
        delta1000Pct: round2(((dTot1000 - sharedFree1000) / sharedFree1000) * 100),
        disjoint100: dDisj100,
        shiyanCi100WidthMs: round1(dCi100.ciHigh - dCi100.ciLow),
        freeCi100WidthMs: round1(pairedFreeForCi.ciHigh - pairedFreeForCi.ciLow),
        shiyanCi100: [round1(dCi100.ciLow), round1(dCi100.ciHigh)],
        freeCi100: [round1(pairedFreeForCi.ciLow), round1(pairedFreeForCi.ciHigh)],
        disjoint1000: dDisj1000,
        confVerdict: dec7.paybackGate.triggered ? "SKIPPED_UPFRONT" : (dec7.regressionGuardTriggered ? "REG_GUARD_FALLBACK" : (dec7.confirmation?.verdict ?? "ERR")),
        win100: !dec7.keptFallback && dDisj100 && savingPct(dTot100, sharedFree100) >= Math.max(3, aa.noiseFloorPct),
        win1000: !dec7.keptFallback && dDisj1000 && dTot1000 < sharedFree1000,
        v21Z100Ms: round1(v21Z100.median),
        v21Ci100: [round1(v21Z100.ciLow), round1(v21Z100.ciHigh)] as const,
        v21Guard100Ms: round1(v21Z100.noiseFloorGuardMs),
        v21Win100,
        v21Z1000Ms: round1(v21Z1000.median),
        v21Ci1000: [round1(v21Z1000.ciLow), round1(v21Z1000.ciHigh)] as const,
        v21Guard1000Ms: round1(v21Z1000.noiseFloorGuardMs),
        v21Win1000,
        v21Inconclusive: v21Pairs.inconclusive,
        hindsightCandidateMs: round2(candHindsightMs),
        hindsightConfirmValueMs: round1(hindsightConfirmVal),
        hindsightSkipValueMs: round1(hindsightSkipVal),
        decisionRightInHindsight,
        predictedWinProb: dec7.paybackGate.predictedWinProb,
        expectedNetSaving100Ms: dec7.paybackGate.expectedNetSaving100Ms,
        realizedBeatFree: candHindsightMs < sharedFree.exec,
      });

      if (rows[0]!.free100Ms !== rows[1]!.free100Ms || rows[1]!.free100Ms !== rows[2]!.free100Ms) {
        throw new Error("BUG: free100Ms diverged across strategies on " + w.workloadId);
      }

      const shape = w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount + (w.workloadId.includes("fused") ? " fused" : " gemm");
      console.log("  " + w.workloadId + " (" + shape + ", AA=" + aa.noiseFloorPct.toFixed(2) + "%, sharedFree=" + sharedFree.arm + " " + sharedFree.exec.toFixed(2) + "ms / free100=" + sharedFree100.toFixed(1) + "ms):");
      for (const r of rows) {
        const hs = r.strategy === "M711" ? " rightInHindsight=" + r.decisionRightInHindsight : "";
        console.log(
          "    " + r.strategy.padEnd(16) +
            " cand=" + r.searchedCandidateId.padEnd(24) +
            " dep=" + r.deployedCandidateId.padEnd(24) +
            " gate=" + r.gateDecision.padEnd(7) +
            " perJob=" + r.perJobDeltaPct.toFixed(2) + "%" +
            " econ100=" + (r.econValue100Ms >= 0 ? "+" : "") + r.econValue100Ms.toFixed(1) + "ms" +
            " v1Win100=" + r.win100 + (r.strategy === "M711" ? " v21Z100=" + (r.v21Z100Ms! >= 0 ? "+" : "") + r.v21Z100Ms + "ms [" + r.v21Ci100![0] + ", " + r.v21Ci100![1] + "] guard=" + r.v21Guard100Ms + "ms v21Win100=" + r.v21Win100 + " v21Win1000=" + r.v21Win1000 : "") + hs,
        );
      }

      allWorkloads.push({
        seed,
        workloadId: w.workloadId,
        shape,
        aaNoiseFloorPct: round2(aa.noiseFloorPct),
        sharedBestFreeArm: sharedFree.arm,
        sharedFreeMs: round2(sharedFree.exec),
        sharedFree100Ms: round1(sharedFree100),
        rows,
      });
    }
    execFileSync("rm", ["-rf", root]);
  }

  const byStrat = (s: Row["strategy"]) => allWorkloads.flatMap((w) => w.rows.filter((r) => r.strategy === s));
  const r5 = byStrat("M705");
  const r6 = byStrat("M706_AS_INTENDED");
  const r7 = byStrat("M711");

  const tot5 = round1(r5.reduce((a, r) => a + r.econValue100Ms, 0));
  const tot6 = round1(r6.reduce((a, r) => a + r.econValue100Ms, 0));
  const tot7 = round1(r7.reduce((a, r) => a + r.econValue100Ms, 0));
  const wins5 = r5.filter((r) => r.win100).length;
  const wins6 = r6.filter((r) => r.win100).length;
  const wins7 = r7.filter((r) => r.win100).length;
  const worstReg7 = Math.max(...r7.map((r) => r.perJobDeltaPct));
  const sharedBaselineIdentical = allWorkloads.every((w) => w.rows[0]!.free100Ms === w.rows[1]!.free100Ms && w.rows[1]!.free100Ms === w.rows[2]!.free100Ms);
  const rightCount = r7.filter((r) => r.decisionRightInHindsight).length;

  const beatsM705 = tot7 > tot5;
  const beatsM706AsIntended = tot7 > tot6;
  const regressionWithinBound = worstReg7 <= M711_FREEZE_GATE.maxWorstPerJobRegressionPct;
  const aaCalPath = path.join(process.cwd(), M711_PROTOCOL_V2_1.aaCalibrationReceiptRelPath);
  const aaCal = JSON.parse(readFileSync(aaCalPath, "utf8")) as { passed: boolean; falseWins: number; totalChecks: number; falseWinRatePct: number; clopperPearsonUpper95Pct: number; byArm: { SHIYAN_VS_SHIYAN: { falseWinRatePct: number } }; receiptSha256: string };
  const aaCalibrationPassed = aaCal.passed === true && aaCal.falseWinRatePct <= M711_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct && aaCal.byArm.SHIYAN_VS_SHIYAN.falseWinRatePct <= M711_PROTOCOL_V2_1.aaCalibrationMaxShiyanArmFalseWinRatePct;
  const disjointN100Wins7 = r7.filter((r) => r.disjoint100 && r.econValue100Ms > 0).length;
  const v21N100Wins7 = r7.filter((r) => r.v21Win100 === true).length;
  const v21N1000Wins7 = r7.filter((r) => r.v21Win1000 === true).length;
  const v1N1000Wins7 = r7.filter((r) => r.win1000 === true).length;
  const v21MeetsGate = v21N100Wins7 >= M711_FREEZE_GATE.minV21WinsOnDev;
  const freezeGatePassed = beatsM705 && beatsM706AsIntended && regressionWithinBound && sharedBaselineIdentical && v21MeetsGate && aaCalibrationPassed;

  const summary = {
    generatedAtUtc: new Date().toISOString(),
    devSeeds: DEV_SEEDS,
    cacheMetrics: {
      cacheKey: warmCacheCheck.cacheKey,
      coldMissCompileCoreMs: t707.costs.kernelCompileCoreMs,
      warmHitCompileCoreMs: warmCacheCheck.warmHitCompileCoreMs,
      warmHitStatus: warmCacheCheck.status,
    },
    totals: {
      m705: { totalEcon100Ms: tot5, wins100: wins5, worstPerJobRegPct: Math.max(...r5.map((r) => r.perJobDeltaPct)) },
      m706AsIntended: { totalEcon100Ms: tot6, wins100: wins6, worstPerJobRegPct: Math.max(...r6.map((r) => r.perJobDeltaPct)) },
      m711: { totalEcon100Ms: tot7, wins100: wins7, worstPerJobRegPct: worstReg7 },
    },
    verifiedExperiencePrior: getM711VerifiedExperienceStore(),
    calibration: {
      meanPredictedWinProb: round2(r7.reduce((a, r) => a + (r.predictedWinProb ?? 0), 0) / r7.length),
      realizedBeatFreeRate: round2(r7.filter((r) => r.realizedBeatFree).length / r7.length),
      brierScore: round2(r7.reduce((a, r) => a + Math.pow((r.predictedWinProb ?? 0) - (r.realizedBeatFree ? 1 : 0), 2), 0) / r7.length),
      perWorkload: r7.map((r) => ({ deployedId: r.deployedCandidateId, predictedP: r.predictedWinProb, realized: r.realizedBeatFree, gate: r.gateDecision, econ100Ms: r.econValue100Ms })),
    },
    decisionQuality: {
      rightInHindsight: rightCount,
      totalDecisions: r7.length,
      accuracyPct: round1((rightCount / r7.length) * 100),
      confirmCount: r7.filter((r) => r.gateDecision === "CONFIRM").length,
      skipCount: r7.filter((r) => r.gateDecision === "SKIP").length,
    },
    freezeGate: {
      beatsM705,
      beatsM706AsIntended,
      regressionWithinBound,
      sharedBaselineIdentical,
      aaCalibrationPassed,
      aaCalibrationSummary: { falseWins: aaCal.falseWins, totalChecks: aaCal.totalChecks, falseWinRatePct: aaCal.falseWinRatePct, clopperPearsonUpper95Pct: aaCal.clopperPearsonUpper95Pct, receiptSha256: aaCal.receiptSha256 },
      v1DisjointN100Wins: disjointN100Wins7,
      v1N1000Wins: v1N1000Wins7,
      v21N100Wins: v21N100Wins7,
      v21N1000Wins: v21N1000Wins7,
      v21MeetsGate,
      passed: freezeGatePassed,
    },
    workloads: allWorkloads,
  };

  mkdirSync(path.join(process.cwd(), "docs"), { recursive: true });
  writeFileSync(path.join(process.cwd(), "docs/m711-dev-comparison.json"), JSON.stringify(summary, null, 2) + "\n");

  console.log("\n=== M711 PRE-FREEZE DEV SUMMARY (8 workloads across 71100997 & 71100998) ===");
  console.log("  M705            : totalEcon100=" + (tot5 >= 0 ? "+" : "") + tot5 + "ms | wins100=" + wins5 + "/8 | worstReg=" + summary.totals.m705.worstPerJobRegPct + "%");
  console.log("  M706_AS_INTENDED: totalEcon100=" + (tot6 >= 0 ? "+" : "") + tot6 + "ms | wins100=" + wins6 + "/8 | worstReg=" + summary.totals.m706AsIntended.worstPerJobRegPct + "%");
  console.log("  M711            : totalEcon100=" + (tot7 >= 0 ? "+" : "") + tot7 + "ms | wins100=" + wins7 + "/8 | worstReg=" + worstReg7 + "%");
  console.log("  Decision quality: " + rightCount + "/" + r7.length + " right in hindsight (" + summary.decisionQuality.accuracyPct + "%)");
  console.log("  Cache           : coldMiss=" + t707.costs.kernelCompileCoreMs + "ms | warmHit=" + warmCacheCheck.warmHitCompileCoreMs + "ms (" + warmCacheCheck.status + ")");
  console.log("  FREEZE GATE     : " + JSON.stringify(summary.freezeGate));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
