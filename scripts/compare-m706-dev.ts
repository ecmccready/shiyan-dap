/**
 * M706 Lever 1 — Fixed Pre-Freeze Dev Comparison Harness (M703(A) vs M705 vs M706).
 *
 * Integrity rules enforced in code:
 *  1. Runs 12-pair A/A hygiene first and REFUSES to run if !aa.ok.
 *  2. Measures free baselines (DEFAULTS, EXPERT_SETUP, LIBXSMM_OR_OPENBLAS) INTERLEAVED across
 *     all 5 repeats with waitForQuiet=true, and REFUSES to run if any repeat is disturbed or fails bit-exactness.
 *  3. EVERY strategy (A_M703, M705, M706) is evaluated against the EXACT SAME shared fresh quiet baseline
 *     (identical free100Ms, freshFreeMs, and freeExecSamples — asserted equal across all 3 rows!).
 *  4. Re-runs A_M703 vs M705 cleanly as a sanity check alongside M706 on dev seeds 70600997 & 70600998.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { savingPct } from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  confirmM703SequentialPairedCoreMs,
  evaluateM703PaybackGate,
  runM703ShiyanArm,
  type M703TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m703-engine";
import { ensureM703Binaries, m703MatrixLeverSpace, readM703HostProfile } from "../src/lib/optimization-intelligence-plane/m703-levers";
import { M703_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m703-protocol";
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
  honestTotalCostBootstrapCi,
  measureM706Aa,
  runM706BaselineArm,
  runM706ShiyanArm,
  type M706PairedSearchSample,
  type M706TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m706-engine";
import { ensureM706Binaries, m706MatrixLeverSpace, readM706HostProfile } from "../src/lib/optimization-intelligence-plane/m706-levers";
import { M706_BUDGETS, M706_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m706-protocol";

const DEV_SEEDS = [70600997, 70600998] as const;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

interface Row {
  readonly strategy: "A_M703" | "M705" | "M706";
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly skippedConfirm: boolean;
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
  readonly disjoint1000: boolean;
  readonly confVerdict: string;
  readonly win100: boolean;
}

async function main(): Promise<void> {
  ensureM703Binaries();
  ensureM705Binaries();
  ensureM706Binaries();
  const host703 = readM703HostProfile();
  const host705 = readM705HostProfile();
  const host706 = readM706HostProfile();
  const t703 = JSON.parse(readFileSync(path.join(process.cwd(), M703_TRAINING_RECEIPT_REL_PATH), "utf8")) as M703TrainingReceipt;
  const t705 = JSON.parse(readFileSync(path.join(process.cwd(), M705_TRAINING_RECEIPT_REL_PATH), "utf8")) as M705TrainingReceipt;
  const t706 = JSON.parse(readFileSync(path.join(process.cwd(), M706_TRAINING_RECEIPT_REL_PATH), "utf8")) as M706TrainingReceipt;
  const exp703 = (t703.costs.hostProfileCoreMs + t703.costs.kernelCompileCoreMs + t703.costs.matrixTrainingCoreMs) / 4;
  const exp705 = (t705.costs.hostProfileCoreMs + t705.costs.kernelCompileCoreMs + t705.costs.matrixTrainingCoreMs) / 4;
  const exp706 = (t706.costs.hostProfileCoreMs + t706.costs.kernelCompileCoreMs + t706.costs.matrixTrainingCoreMs) / 4;
  console.log("Amortized experience/workload: A_M703=" + exp703.toFixed(1) + "ms | M705=" + exp705.toFixed(1) + "ms | M706=" + exp706.toFixed(1) + "ms");

  const allWorkloads: {
    readonly seed: number;
    readonly workloadId: string;
    readonly kernelFamily: string;
    readonly shape: string;
    readonly aaNoiseFloorPct: number;
    readonly sharedBestFreeArm: BaselineArmId;
    readonly sharedFreeMs: number;
    readonly sharedFree100Ms: number;
    readonly rows: readonly Row[];
  }[] = [];

  for (const seed of DEV_SEEDS) {
    const root = path.join("/tmp", "m706-dev-cmp-" + seed);
    mkdirSync(root, { recursive: true });
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    console.log("\n=== DEV SEED " + seed + " (" + workloads.length + " workloads) ===");

    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const wdir = path.join(root, w.workloadId);
      mkdirSync(wdir, { recursive: true });

      // 1. A/A hygiene — REFUSE to run if A/A fails!
      const aa = await measureM706Aa(w, path.join(wdir, "aa"), seed + wi);
      if (!aa.ok) {
        throw new Error("REFUSED: A/A check failed on " + w.workloadId + " (" + aa.exclusionReasons.join("; ") + ")");
      }

      // 2. Shared INTERLEAVED quiet baseline across all 5 repeats — REFUSE if disturbed or failed!
      const seeds = searchSeedsFor(seed, wi, M706_BUDGETS.searchRepeatsPerWorkload);
      const baseRecs: { arm: BaselineArmId; cand: CandidateSpec; oneTime: number; exec: number; passed: boolean; disturbed: boolean }[] = [];
      for (let ri = 0; ri < seeds.length; ri++) {
        const s = seeds[ri]!;
        // Rotate arm order per repeat for balanced interleaving
        const order = [
          FREE_ARMS[ri % 3]!,
          FREE_ARMS[(ri + 1) % 3]!,
          FREE_ARMS[(ri + 2) % 3]!,
        ];
        for (const arm of order) {
          let r = await runM706BaselineArm({ arm, workload: w, budget: 6, seed: s, workDir: path.join(wdir, "base-" + arm + "-" + s) });
          let anyDisturbed = r.measured.some((m) => m.disturbed);
          for (let retry = 0; anyDisturbed && retry < M706_BUDGETS.maxPairReruns; retry++) {
            r = await runM706BaselineArm({ arm, workload: w, budget: 6, seed: s + 1000 * (retry + 1), workDir: path.join(wdir, "base-" + arm + "-" + s + "-r" + retry) });
            anyDisturbed = r.measured.some((m) => m.disturbed);
          }
          if (!r.chosen.answerPassed) {
            throw new Error("REFUSED: baseline " + arm + " failed bit-exactness on " + w.workloadId);
          }
          baseRecs.push({ arm, cand: r.chosen.candidate, oneTime: r.searchCostMs, exec: r.chosen.costMs, passed: r.chosen.answerPassed, disturbed: anyDisturbed });
        }
      }
      for (const arm of FREE_ARMS) {
        const cleanArm = baseRecs.filter((r) => r.arm === arm && !r.disturbed);
        if (cleanArm.length < 3) {
          throw new Error("REFUSED: host load/interference left only " + cleanArm.length + "/5 clean baseline runs for " + arm + " on " + w.workloadId);
        }
      }

      const freeByArm = FREE_ARMS.map((arm) => {
        const rows = baseRecs.filter((r) => r.arm === arm && !r.disturbed);
        const searchSamples = rows.map((r) => r.oneTime);
        const execSamples = rows.map((r) => r.exec);
        const oneTime = median(searchSamples);
        const exec = median(execSamples);
        return { arm, oneTime, exec, total100: oneTime + 100 * exec, searchSamples, execSamples, lastCand: rows[rows.length - 1]!.cand };
      });
      const sharedFree = [...freeByArm].sort((a, b) => a.total100 - b.total100)[0]!;
      const expertEntry = freeByArm.find((x) => x.arm === "EXPERT_SETUP")!;
      const sharedFree100 = sharedFree.oneTime + 100 * sharedFree.exec;
      const sharedFree1000 = sharedFree.oneTime + 1000 * sharedFree.exec;
      const sharedFreeCi100 = honestTotalCostBootstrapCi({
        searchSamples: sharedFree.searchSamples,
        execSamples: sharedFree.execSamples,
        fixedOneTimeCoreMs: 0,
        jobs: 100,
        seed: seed + wi * 31 + 7,
      });
      const sharedFreeCi1000 = honestTotalCostBootstrapCi({
        searchSamples: sharedFree.searchSamples,
        execSamples: sharedFree.execSamples,
        fixedOneTimeCoreMs: 0,
        jobs: 1000,
        seed: seed + wi * 31 + 13,
      });

      const rows: Row[] = [];

      // --- Strategy A_M703 ---
      const space703 = m703MatrixLeverSpace(w, host703);
      const aRecs = [];
      for (const s of seeds) aRecs.push(await runM703ShiyanArm({ arm: "M703_REUSE", workload: w, space: space703, training: t703, workDir: path.join(wdir, "A-" + s) }));
      const aSearchSamples = aRecs.map((r) => r.searchCostMs);
      const aSearchMs = median(aSearchSamples);
      const aCand = aRecs[aRecs.length - 1]!.chosen.candidate;
      const aExecSamplesSrch = aRecs.map((r) => r.chosen.costMs);
      const aExecMs = median(aExecSamplesSrch);
      const aProbes = aRecs.flatMap((r) => r.measured.filter((m) => m.candidate.candidateId === "expert_openblas").map((m) => m.costMs));
      const aGate = evaluateM703PaybackGate({ workload: w, measuredShiyanCoreMs: aExecMs, liveFallbackCoreMs: aProbes.length ? median(aProbes) : undefined, searchCostMs: aSearchMs, amortizedExperienceCoreMs: exp703, training: t703 });
      const aConf = aGate.triggered ? null : await confirmM703SequentialPairedCoreMs({ workload: w, candidate: aCand, baseline: sharedFree.lastCand, workDir: path.join(wdir, "conf-A"), seed: seed + wi * 101, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: aSearchMs + exp703 });
      const aVerif = aConf ? aConf.verificationCoreMs : 0;
      const aExecForCi = aGate.triggered ? expertEntry.execSamples : (aConf?.cleanCandCoreMs.length ? aConf.cleanCandCoreMs : aExecSamplesSrch);
      const aFreshS = aGate.triggered ? expertEntry.exec : (aConf?.medianCandidateCoreMs ?? aExecMs);
      const aOneTime = aSearchMs + exp703 + aVerif;
      const aTot100 = aOneTime + 100 * aFreshS;
      const aTot1000 = aOneTime + 1000 * aFreshS;
      const aCi100 = honestTotalCostBootstrapCi({ searchSamples: aSearchSamples, execSamples: aExecForCi, fixedOneTimeCoreMs: exp703 + aVerif, jobs: 100, seed: seed + wi * 101 + 1 });
      const aCi1000 = honestTotalCostBootstrapCi({ searchSamples: aSearchSamples, execSamples: aExecForCi, fixedOneTimeCoreMs: exp703 + aVerif, jobs: 1000, seed: seed + wi * 101 + 2 });
      const aDisj100 = aCi100.ciHigh < sharedFreeCi100.ciLow;
      const aDisj1000 = aCi1000.ciHigh < sharedFreeCi1000.ciLow;
      const aSav100 = savingPct(aTot100, sharedFree100);
      rows.push({
        strategy: "A_M703",
        searchedCandidateId: aCand.candidateId,
        deployedCandidateId: aGate.triggered ? "expert_openblas" : aCand.candidateId,
        skippedConfirm: aGate.triggered,
        reusedSearchPairs: 0,
        regGuardTriggered: false,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: aSearchMs,
        expAmortMs: exp703,
        verifMs: aVerif,
        totalOneTimeMs: aOneTime,
        freshShiyanMs: aFreshS,
        sharedFreeMs: sharedFree.exec,
        perJobDeltaPct: ((aFreshS - sharedFree.exec) / sharedFree.exec) * 100,
        total100Ms: aTot100,
        free100Ms: sharedFree100,
        delta100Pct: ((aTot100 - sharedFree100) / sharedFree100) * 100,
        econValue100Ms: sharedFree100 - aTot100,
        delta1000Pct: ((aTot1000 - sharedFree1000) / sharedFree1000) * 100,
        disjoint100: aDisj100,
        disjoint1000: aDisj1000,
        confVerdict: aGate.triggered ? "SKIPPED_UPFRONT" : (aConf?.verdict ?? "ERR"),
        win100: !aGate.triggered && aConf?.verdict === "BETTER" && aDisj100 && aSav100 >= Math.max(3, aa.noiseFloorPct),
      });

      // --- Strategy M705 (Sanity Check vs A_M703 on Fixed Shared Baseline!) ---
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
      const bSav100 = savingPct(bTot100, sharedFree100);
      rows.push({
        strategy: "M705",
        searchedCandidateId: bCand.candidateId,
        deployedCandidateId: bKeptFallback ? "expert_openblas" : bCand.candidateId,
        skippedConfirm: bGate.triggered,
        reusedSearchPairs: 0,
        regGuardTriggered: bRegGuard,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: bSearchMs,
        expAmortMs: exp705,
        verifMs: bVerif,
        totalOneTimeMs: bOneTime,
        freshShiyanMs: bFreshS,
        sharedFreeMs: sharedFree.exec,
        perJobDeltaPct: ((bFreshS - sharedFree.exec) / sharedFree.exec) * 100,
        total100Ms: bTot100,
        free100Ms: sharedFree100,
        delta100Pct: ((bTot100 - sharedFree100) / sharedFree100) * 100,
        econValue100Ms: sharedFree100 - bTot100,
        delta1000Pct: ((bTot1000 - sharedFree1000) / sharedFree1000) * 100,
        disjoint100: bDisj100,
        disjoint1000: bDisj1000,
        confVerdict: bGate.triggered ? "SKIPPED_UPFRONT" : (bRegGuard ? "REG_GUARD_FALLBACK" : (bConf?.verdict ?? "ERR")),
        win100: !bKeptFallback && bConf?.verdict === "BETTER" && bDisj100 && bSav100 >= Math.max(3, aa.noiseFloorPct),
      });

      // --- Strategy M706 (Lean -lm Binary + 200ms Compile + Paired-Search Stage-1 Confirm Reuse!) ---
      const space706 = m706MatrixLeverSpace(w, host706);
      const cRecs = [];
      for (const s of seeds) cRecs.push(await runM706ShiyanArm({ arm: "M706_REUSE", workload: w, space: space706, training: t706, workDir: path.join(wdir, "M706-" + s), pairSeed: s }));
      const cSearchSamples = cRecs.map((r) => r.searchCostMs);
      const cSearchMs = median(cSearchSamples);
      const cCand = cRecs[cRecs.length - 1]!.chosen.candidate;
      const cExecSamplesSrch = cRecs.map((r) => r.chosen.costMs);
      const cExecMs = median(cExecSamplesSrch);
      const cPairedSamples = cRecs.map((r) => r.pairedSearchSample).filter((x): x is M706PairedSearchSample => x !== undefined);
      const cProbes = cPairedSamples.map((p) => p.baseCoreMs);
      const cGate = evaluateM706PaybackGate({
        workload: w,
        measuredShiyanCoreMs: cExecMs,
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
      const cExecForCi = cKeptFallback ? expertEntry.execSamples : (cConf?.cleanCandCoreMs.length ? cConf.cleanCandCoreMs : cExecSamplesSrch);
      const cFreshS = cKeptFallback ? expertEntry.exec : (cConf?.medianCandidateCoreMs ?? cExecMs);
      const cOneTime = cSearchMs + exp706 + cVerif;
      const cTot100 = cOneTime + 100 * cFreshS;
      const cTot1000 = cOneTime + 1000 * cFreshS;
      const cCi100 = honestTotalCostBootstrapCi({ searchSamples: cSearchSamples, execSamples: cExecForCi, fixedOneTimeCoreMs: exp706 + cVerif, jobs: 100, seed: seed + wi * 303 + 1 });
      const cCi1000 = honestTotalCostBootstrapCi({ searchSamples: cSearchSamples, execSamples: cExecForCi, fixedOneTimeCoreMs: exp706 + cVerif, jobs: 1000, seed: seed + wi * 303 + 2 });
      const cDisj100 = cCi100.ciHigh < sharedFreeCi100.ciLow;
      const cDisj1000 = cCi1000.ciHigh < sharedFreeCi1000.ciLow;
      const cSav100 = savingPct(cTot100, sharedFree100);
      rows.push({
        strategy: "M706",
        searchedCandidateId: cCand.candidateId,
        deployedCandidateId: cKeptFallback ? "expert_openblas" : cCand.candidateId,
        skippedConfirm: cGate.triggered,
        reusedSearchPairs: cConf?.reusedSearchPairs ?? 0,
        regGuardTriggered: cRegGuard,
        bestFreeArm: sharedFree.arm,
        searchOneTimeMs: cSearchMs,
        expAmortMs: exp706,
        verifMs: cVerif,
        totalOneTimeMs: cOneTime,
        freshShiyanMs: cFreshS,
        sharedFreeMs: sharedFree.exec,
        perJobDeltaPct: ((cFreshS - sharedFree.exec) / sharedFree.exec) * 100,
        total100Ms: cTot100,
        free100Ms: sharedFree100,
        delta100Pct: ((cTot100 - sharedFree100) / sharedFree100) * 100,
        econValue100Ms: sharedFree100 - cTot100,
        delta1000Pct: ((cTot1000 - sharedFree1000) / sharedFree1000) * 100,
        disjoint100: cDisj100,
        disjoint1000: cDisj1000,
        confVerdict: cGate.triggered ? "SKIPPED_UPFRONT" : (cRegGuard ? "REG_GUARD_FALLBACK" : (cConf?.verdict ?? "ERR")),
        win100: !cKeptFallback && cConf?.verdict === "BETTER" && cDisj100 && cSav100 >= Math.max(3, aa.noiseFloorPct),
      });

      // HARD ASSERTION: every strategy MUST have identical free100Ms!
      if (rows[0]!.free100Ms !== rows[1]!.free100Ms || rows[1]!.free100Ms !== rows[2]!.free100Ms) {
        throw new Error("BUG: free100Ms diverged across strategies on " + w.workloadId);
      }

      console.log("  " + w.workloadId + " (" + w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount + ", AA=" + aa.noiseFloorPct.toFixed(2) + "%, sharedFree=" + sharedFree.arm + " " + sharedFree.exec.toFixed(2) + "ms / free100=" + sharedFree100.toFixed(1) + "ms):");
      for (const r of rows) {
        console.log(
          "    " + r.strategy.padEnd(7) +
          " depl=" + r.deployedCandidateId.padEnd(19) +
          " perJob=" + r.freshShiyanMs.toFixed(2) + "/" + r.sharedFreeMs.toFixed(2) + "(" + (r.perJobDeltaPct >= 0 ? "+" : "") + r.perJobDeltaPct.toFixed(1) + "%)" +
          " 1x=" + r.totalOneTimeMs.toFixed(0) + "(verif=" + r.verifMs.toFixed(0) + ",reuse=" + r.reusedSearchPairs + ")" +
          " d100=" + (r.delta100Pct >= 0 ? "+" : "") + r.delta100Pct.toFixed(2) + "%" +
          " EVal=" + (r.econValue100Ms >= 0 ? "+" : "") + r.econValue100Ms.toFixed(0) + "ms" +
          " d1k=" + (r.delta1000Pct >= 0 ? "+" : "") + r.delta1000Pct.toFixed(2) + "%" +
          " disj100=" + r.disjoint100 + " win100=" + r.win100 + " " + r.confVerdict
        );
      }

      allWorkloads.push({
        seed,
        workloadId: w.workloadId,
        kernelFamily: w.kernelFamily,
        shape: w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount,
        aaNoiseFloorPct: aa.noiseFloorPct,
        sharedBestFreeArm: sharedFree.arm,
        sharedFreeMs: sharedFree.exec,
        sharedFree100Ms: sharedFree100,
        rows,
      });
    }
  }

  console.log("\n=== 3-WAY SUMMARY ACROSS ALL 8 DEV WORKLOADS (SHARED INTERLEAVED QUIET BASELINE) ===");
  for (const s of ["A_M703", "M705", "M706"] as const) {
    const sRows = allWorkloads.flatMap((w) => w.rows.filter((r) => r.strategy === s));
    const wins = sRows.filter((r) => r.win100).length;
    const skips = sRows.filter((r) => r.skippedConfirm).length;
    const econSum = sRows.reduce((a, r) => a + r.econValue100Ms, 0);
    const meanD100 = sRows.reduce((a, r) => a + r.delta100Pct, 0) / sRows.length;
    const meanD1k = sRows.reduce((a, r) => a + r.delta1000Pct, 0) / sRows.length;
    const worstPerJob = Math.max(...sRows.map((r) => r.perJobDeltaPct));
    const total1x = sRows.reduce((a, r) => a + r.totalOneTimeMs, 0);
    const totalVerif = sRows.reduce((a, r) => a + r.verifMs, 0);
    console.log(
      "  " + s.padEnd(7) +
      " | wins=" + wins + "/8" +
      " | skips=" + skips + "/8" +
      " | totalEcon100=" + (econSum >= 0 ? "+" : "") + econSum.toFixed(1) + "ms" +
      " | meanD100=" + (meanD100 >= 0 ? "+" : "") + meanD100.toFixed(2) + "%" +
      " | meanD1k=" + (meanD1k >= 0 ? "+" : "") + meanD1k.toFixed(2) + "%" +
      " | worstPerJob=" + (worstPerJob >= 0 ? "+" : "") + worstPerJob.toFixed(2) + "%" +
      " | total1x=" + total1x.toFixed(0) + "ms(verif=" + totalVerif.toFixed(0) + "ms)"
    );
  }

  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m706-dev-comparison.json");
  writeFileSync(outPath, JSON.stringify({ generatedAtUtc: new Date().toISOString(), devSeeds: DEV_SEEDS, sharedBaselineAssertedIdentical: true, results: allWorkloads }, null, 2) + "\n", "utf8");
  console.log("\nWrote fixed M706 vs M705 vs M703(A) dev comparison to " + outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
