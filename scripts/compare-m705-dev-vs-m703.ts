/**
 * M705 Pre-Freeze Dev Experiment: M705 vs M703 (A) under IDENTICAL live baseline conditions
 * on dev seeds 70500997 and 70500998 (8 workloads total, CPU_LIVE).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { pickBestFreeAtHorizon, savingPct, type SeparatedCost } from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  confirmM703SequentialPairedCoreMs,
  evaluateM703PaybackGate,
  honestTotalCostBootstrapCi as honestCi703,
  runM703ShiyanArm,
  type M703TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m703-engine";
import { ensureM703Binaries, m703MatrixLeverSpace, readM703HostProfile } from "../src/lib/optimization-intelligence-plane/m703-levers";
import { M703_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m703-protocol";
import {
  confirmM705SequentialPairedCoreMs,
  evaluateM705PaybackGate,
  honestTotalCostBootstrapCi as honestCi705,
  measureM705Aa,
  runM705BaselineArm,
  runM705ShiyanArm,
  type M705TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m705-engine";
import { ensureM705Binaries, m705MatrixLeverSpace, readM705HostProfile } from "../src/lib/optimization-intelligence-plane/m705-levers";
import { M705_BUDGETS, M705_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m705-protocol";

const DEV_SEEDS = [70500997, 70500998] as const;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function sep(oneTime: number, exec: number, wall: number): SeparatedCost {
  return { searchCoreMs: oneTime, compileCoreMs: 0, lookupCoreMs: 0, simulatorCoreMs: 0, failedCoreMs: 0, discardedCoreMs: 0, verificationCoreMs: 0, executionCoreMs: exec, executionWallMs: wall };
}

interface Row {
  readonly strategy: "A_M703" | "M705";
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly skippedConfirm: boolean;
  readonly confirmSpendSavedMs: number;
  readonly regGuardTriggered: boolean;
  readonly bestFreeArm: string;
  readonly searchOneTimeMs: number;
  readonly expAmortMs: number;
  readonly verifMs: number;
  readonly totalOneTimeMs: number;
  readonly freshShiyanMs: number;
  readonly freshFreeMs: number;
  readonly perJobDeltaPct: number;
  readonly total100Ms: number;
  readonly free100Ms: number;
  readonly delta100Pct: number;
  readonly econValue100Ms: number;
  readonly delta1000Pct: number;
  readonly disjoint100: boolean;
  readonly confVerdict: string;
  readonly win100: boolean;
}

async function main(): Promise<void> {
  ensureM703Binaries();
  ensureM705Binaries();
  const host703 = readM703HostProfile();
  const host705 = readM705HostProfile();
  const t703 = JSON.parse(readFileSync(path.join(process.cwd(), M703_TRAINING_RECEIPT_REL_PATH), "utf8")) as M703TrainingReceipt;
  const t705 = JSON.parse(readFileSync(path.join(process.cwd(), M705_TRAINING_RECEIPT_REL_PATH), "utf8")) as M705TrainingReceipt;
  const exp703 = (t703.costs.hostProfileCoreMs + t703.costs.kernelCompileCoreMs + t703.costs.matrixTrainingCoreMs) / 4;
  const exp705 = (t705.costs.hostProfileCoreMs + t705.costs.kernelCompileCoreMs + t705.costs.matrixTrainingCoreMs) / 4;

  const allResults: unknown[] = [];

  for (const seed of DEV_SEEDS) {
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    const root = path.join("/tmp", `m705-dev-cmp-${seed}`);
    mkdirSync(root, { recursive: true });
    console.error(`\n=== DEV SEED ${seed} (${workloads.length} workloads) ===`);

    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const wdir = path.join(root, w.workloadId);
      mkdirSync(wdir, { recursive: true });
      console.error(`  [${wi + 1}/4] ${w.workloadId} (${w.kernelFamily} ${w.m}x${w.n}x${w.k} b=${w.batchCount})`);

      const aa = await measureM705Aa(w, path.join(wdir, "aa"), seed + wi);
      console.error(`    AA ok=${aa.ok} noise=${aa.noiseFloorPct.toFixed(2)}% clean=${aa.cleanPairs}/${aa.totalAttempts}`);

      const seeds = searchSeedsFor(seed, wi, M705_BUDGETS.searchRepeatsPerWorkload);
      const baseRecs: { arm: BaselineArmId; cand: CandidateSpec; oneTime: number; exec: number; wall: number; passed: boolean }[] = [];
      for (const s of seeds) {
        for (const arm of FREE_ARMS) {
          const r = await runM705BaselineArm({ arm, workload: w, budget: 6, seed: s, workDir: path.join(wdir, `base-${arm}-${s}`) });
          baseRecs.push({ arm, cand: r.chosen.candidate, oneTime: r.searchCostMs, exec: r.chosen.costMs, wall: r.chosen.wallMs, passed: r.chosen.answerPassed });
        }
      }
      const pre = FREE_ARMS.map((arm) => {
        const rs = baseRecs.filter((r) => r.arm === arm && r.passed);
        return { arm, answerPassed: rs.length > 0, oneTime: median(rs.map((r) => r.oneTime)), exec: median(rs.map((r) => r.exec)), wall: median(rs.map((r) => r.wall)), lastCand: rs.at(-1)!.cand, rows: rs };
      });
      const bestPre = pickBestFreeAtHorizon(pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })), 100)!;
      const comparedFree = pre.find((f) => f.arm === bestPre.arm)!;
      const expertEntry = pre.find((f) => f.arm === "EXPERT_SETUP")!;
      const expertCand = expertCandidate(w);

      // Strategy A = M703
      const space703 = m703MatrixLeverSpace(w, host703);
      const aRecs = [];
      for (const s of seeds) aRecs.push(await runM703ShiyanArm({ arm: "M703_REUSE", workload: w, space: space703, training: t703, workDir: path.join(wdir, `A-${s}`) }));
      const aCand = aRecs.at(-1)!.chosen.candidate;
      const aSearchMs = median(aRecs.map((r) => r.searchCostMs));
      const aExecMs = median(aRecs.map((r) => r.chosen.costMs));
      const aProbes = aRecs.flatMap((r) => r.notes).map((n) => /billed fallback probe \([^)]+\)=([0-9.]+)ms/.exec(n)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
      const aGate = evaluateM703PaybackGate({ workload: w, measuredShiyanCoreMs: aExecMs, liveFallbackCoreMs: aProbes.length ? median(aProbes) : undefined, searchCostMs: aSearchMs, amortizedExperienceCoreMs: exp703, training: t703 });
      const aConf = aGate.triggered ? null : await confirmM703SequentialPairedCoreMs({ workload: w, candidate: aCand, baseline: comparedFree.lastCand, workDir: path.join(wdir, "conf-A"), seed: seed + wi * 101, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: aSearchMs + exp703 });
      const aFreshS = aGate.triggered ? expertEntry.exec : (aConf?.medianCandidateCoreMs ?? aExecMs);
      const aFreshF = aConf?.medianBaselineCoreMs ?? comparedFree.exec;
      const aVerif = aConf?.verificationCoreMs ?? 0;
      const aOneTime = aSearchMs + exp703 + aVerif;
      const aFree100 = comparedFree.oneTime + 100 * aFreshF;
      const aTot100 = aOneTime + 100 * aFreshS;
      const aCiS = honestCi703({ searchSamples: aRecs.map((r) => r.searchCostMs), execSamples: aGate.triggered ? expertEntry.rows.map((r) => r.exec) : (aConf?.cleanCandCoreMs ?? aRecs.map((r) => r.chosen.costMs)), fixedOneTimeCoreMs: aVerif + exp703, jobs: 100, seed: seed + wi });
      const aCiF = honestCi703({ searchSamples: comparedFree.rows.map((r) => r.oneTime), execSamples: aConf?.cleanBaseCoreMs ?? comparedFree.rows.map((r) => r.exec), fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi + 9 });
      const aDisj = aCiS.ciHigh < aCiF.ciLow;
      const aSav100 = savingPct(aTot100, aFree100);
      const rowA: Row = {
        strategy: "A_M703",
        searchedCandidateId: aCand.candidateId,
        deployedCandidateId: aGate.triggered ? expertCand.candidateId : aCand.candidateId,
        skippedConfirm: aGate.triggered,
        confirmSpendSavedMs: aGate.triggered ? aGate.estimatedMinConfirmCoreMs : 0,
        regGuardTriggered: false,
        bestFreeArm: comparedFree.arm,
        searchOneTimeMs: aSearchMs,
        expAmortMs: exp703,
        verifMs: aVerif,
        totalOneTimeMs: aOneTime,
        freshShiyanMs: aFreshS,
        freshFreeMs: aFreshF,
        perJobDeltaPct: ((aFreshS - aFreshF) / aFreshF) * 100,
        total100Ms: aTot100,
        free100Ms: aFree100,
        delta100Pct: -aSav100,
        econValue100Ms: aFree100 - aTot100,
        delta1000Pct: -savingPct(aOneTime + 1000 * aFreshS, comparedFree.oneTime + 1000 * aFreshF),
        disjoint100: aDisj,
        confVerdict: aGate.triggered ? "SKIPPED_GATE" : (aConf?.verdict ?? "ERR"),
        win100: !aGate.triggered && aDisj && aConf?.verdict === "BETTER" && aSav100 >= Math.max(3, aa.noiseFloorPct),
      };

      // Strategy M705
      const space705 = m705MatrixLeverSpace(w, host705);
      const bRecs = [];
      for (const s of seeds) bRecs.push(await runM705ShiyanArm({ arm: "M705_REUSE", workload: w, space: space705, training: t705, workDir: path.join(wdir, `M705-${s}`) }));
      const bCand = bRecs.at(-1)!.chosen.candidate;
      const bSearchMs = median(bRecs.map((r) => r.searchCostMs));
      const bExecMs = median(bRecs.map((r) => r.chosen.costMs));
      const bProbes = bRecs.flatMap((r) => r.notes).map((n) => /billed fallback probe \([^)]+\)=([0-9.]+)ms/.exec(n)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
      const bGate = evaluateM705PaybackGate({ workload: w, measuredShiyanCoreMs: bExecMs, liveFallbackCoreMs: bProbes.length ? median(bProbes) : undefined, searchCostMs: bSearchMs, amortizedExperienceCoreMs: exp705, training: t705 });
      const bConf = bGate.triggered ? null : await confirmM705SequentialPairedCoreMs({ workload: w, candidate: bCand, baseline: comparedFree.lastCand, workDir: path.join(wdir, "conf-M705"), seed: seed + wi * 202, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: bSearchMs + exp705 });
      const bRegGuard = !bGate.triggered && bConf !== null && (!bConf.answerCheckPassed || bConf.medianCandidateCoreMs >= bConf.medianBaselineCoreMs);
      const bKeptFallback = bGate.triggered || bRegGuard;
      const bFreshF = bConf?.medianBaselineCoreMs ?? comparedFree.exec;
      const bFreshS = bKeptFallback ? (comparedFree.arm === "EXPERT_SETUP" && bConf ? bConf.medianBaselineCoreMs : expertEntry.exec) : (bConf?.medianCandidateCoreMs ?? bExecMs);
      const bExecSamples = bKeptFallback ? (comparedFree.arm === "EXPERT_SETUP" && bConf ? bConf.cleanBaseCoreMs : expertEntry.rows.map((r) => r.exec)) : (bConf?.cleanCandCoreMs ?? bRecs.map((r) => r.chosen.costMs));
      const bVerif = bConf?.verificationCoreMs ?? 0;
      const bOneTime = bSearchMs + exp705 + bVerif;
      const bFree100 = comparedFree.oneTime + 100 * bFreshF;
      const bTot100 = bOneTime + 100 * bFreshS;
      const bCiS = honestCi705({ searchSamples: bRecs.map((r) => r.searchCostMs), execSamples: bExecSamples, fixedOneTimeCoreMs: bVerif + exp705, jobs: 100, seed: seed + wi });
      const bCiF = honestCi705({ searchSamples: comparedFree.rows.map((r) => r.oneTime), execSamples: bConf?.cleanBaseCoreMs ?? comparedFree.rows.map((r) => r.exec), fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi + 9 });
      const bDisj = bCiS.ciHigh < bCiF.ciLow;
      const bSav100 = savingPct(bTot100, bFree100);
      const rowB: Row = {
        strategy: "M705",
        searchedCandidateId: bCand.candidateId,
        deployedCandidateId: bKeptFallback ? expertCand.candidateId : bCand.candidateId,
        skippedConfirm: bGate.triggered,
        confirmSpendSavedMs: bGate.triggered ? bGate.estimatedMinConfirmCoreMs : 0,
        regGuardTriggered: bRegGuard,
        bestFreeArm: comparedFree.arm,
        searchOneTimeMs: bSearchMs,
        expAmortMs: exp705,
        verifMs: bVerif,
        totalOneTimeMs: bOneTime,
        freshShiyanMs: bFreshS,
        freshFreeMs: bFreshF,
        perJobDeltaPct: ((bFreshS - bFreshF) / bFreshF) * 100,
        total100Ms: bTot100,
        free100Ms: bFree100,
        delta100Pct: -bSav100,
        econValue100Ms: bFree100 - bTot100,
        delta1000Pct: -savingPct(bOneTime + 1000 * bFreshS, comparedFree.oneTime + 1000 * bFreshF),
        disjoint100: bDisj,
        confVerdict: bGate.triggered ? "SKIPPED_UPFRONT" : (bRegGuard ? `REGGUARD(${bConf?.verdict})` : (bConf?.verdict ?? "ERR")),
        win100: !bKeptFallback && bDisj && bConf?.verdict === "BETTER" && bSav100 >= Math.max(3, aa.noiseFloorPct),
      };

      const rows = [rowA, rowB];
      allResults.push({ seed, workloadId: w.workloadId, kernelFamily: w.kernelFamily, shape: `${w.m}x${w.n}x${w.k} b=${w.batchCount}`, aaNoiseFloorPct: aa.noiseFloorPct, rows });
      for (const r of rows) {
        console.error(
          `    ${r.strategy.padEnd(7)} srch=${r.searchedCandidateId.padEnd(19)} depl=${r.deployedCandidateId.padEnd(19)} perJob=${r.freshShiyanMs.toFixed(2)}/${r.freshFreeMs.toFixed(2)}(${r.perJobDeltaPct >= 0 ? "+" : ""}${r.perJobDeltaPct.toFixed(1)}%) 1x=${r.totalOneTimeMs.toFixed(0)} Δ100=${r.delta100Pct >= 0 ? "+" : ""}${r.delta100Pct.toFixed(2)}% EVal=${r.econValue100Ms >= 0 ? "+" : ""}${r.econValue100Ms.toFixed(0)}ms Δ1k=${r.delta1000Pct >= 0 ? "+" : ""}${r.delta1000Pct.toFixed(2)}% disj=${r.disjoint100} win=${r.win100} ${r.confVerdict}`,
        );
      }
    }
  }

  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m705-dev-comparison.json");
  writeFileSync(outPath, JSON.stringify({ generatedAtUtc: new Date().toISOString(), devSeeds: DEV_SEEDS, results: allResults }, null, 2) + "\n", "utf8");
  console.log(`Wrote M705 vs M703 dev comparison to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
