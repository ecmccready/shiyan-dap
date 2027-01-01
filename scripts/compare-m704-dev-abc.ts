/**
 * M704 Pre-Freeze Dev Experiment: A vs B vs C under IDENTICAL baseline conditions
 * on dev seeds 70400997 and 70400998 (4 workloads each = 8 workloads total, CPU_LIVE).
 *
 *   A = M703's existing selection (m703 binary, 85.6ms amortized exp, 0.90/0.40 gate)
 *   B = M704's shape-based win-chance selection (m704 binary, 126.6ms amortized exp, P(win)>=0.05 gate)
 *   C = M704's measured-champion selection with explicit "when NOT to optimize" up-front skip
 *       + Stage-2 paired confirmation + Stage-3 V_safe(k) = 100*L_90%(S_b - S_k) - 0 > 0 gate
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
  confirmM704SequentialPairedCoreMs,
  evaluateM704PaybackGate,
  evaluateM704Stage3Deployment,
  evaluateM704UpFrontSkip,
  honestTotalCostBootstrapCi as honestCi704,
  measureM704,
  measureM704Aa,
  runM704BaselineArm,
  runM704ShiyanArm,
  type M704TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m704-engine";
import { ensureM704Binaries, m704ExecutionKey, m704MatrixLeverSpace, m704ShapeKey, readM704HostProfile } from "../src/lib/optimization-intelligence-plane/m704-levers";
import { M704_BUDGETS, M704_TRAINING_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m704-protocol";

const DEV_SEEDS = [70400997, 70400998] as const;
const FREE_ARMS: readonly BaselineArmId[] = ["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"];

function sep(oneTime: number, exec: number, wall: number): SeparatedCost {
  return { searchCoreMs: oneTime, compileCoreMs: 0, lookupCoreMs: 0, simulatorCoreMs: 0, failedCoreMs: 0, discardedCoreMs: 0, verificationCoreMs: 0, executionCoreMs: exec, executionWallMs: wall };
}

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

interface StrategyRow {
  readonly strategy: "A_M703" | "B_M704_PWIN" | "C_M704_VSAFE";
  readonly upFrontSkipped: boolean;
  readonly upFrontOptSpendSavedMs: number;
  readonly searchedCandidateId: string;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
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
  readonly total1000Ms: number;
  readonly free1000Ms: number;
  readonly delta1000Pct: number;
  readonly disjoint100: boolean;
  readonly confVerdict: string;
  readonly vSafeMs: number | null;
  readonly win100: boolean;
}

async function main(): Promise<void> {
  ensureM703Binaries();
  ensureM704Binaries();
  const host703 = readM703HostProfile();
  const host704 = readM704HostProfile();
  const t703 = JSON.parse(readFileSync(path.join(process.cwd(), M703_TRAINING_RECEIPT_REL_PATH), "utf8")) as M703TrainingReceipt;
  const t704 = JSON.parse(readFileSync(path.join(process.cwd(), M704_TRAINING_RECEIPT_REL_PATH), "utf8")) as M704TrainingReceipt;
  const expAmort703 = (t703.costs.hostProfileCoreMs + t703.costs.kernelCompileCoreMs + t703.costs.matrixTrainingCoreMs) / 4;
  const expAmort704 = (t704.costs.hostProfileCoreMs + t704.costs.kernelCompileCoreMs + t704.costs.matrixTrainingCoreMs) / 4;

  const allResults: unknown[] = [];

  for (const seed of DEV_SEEDS) {
    const workloads = deriveWorkloads(seed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
    const root = path.join("/tmp", `m704-dev-abc-${seed}`);
    mkdirSync(root, { recursive: true });
    console.error(`\n=== DEV SEED ${seed} (${workloads.length} workloads) ===`);

    for (let wi = 0; wi < workloads.length; wi++) {
      const w = workloads[wi]!;
      const wdir = path.join(root, w.workloadId);
      mkdirSync(wdir, { recursive: true });
      console.error(`  [${wi + 1}/4] ${w.workloadId} (${w.kernelFamily} ${w.m}x${w.n}x${w.k} b=${w.batchCount})`);

      // 1. Shared A/A calibration
      const aa = await measureM704Aa(w, path.join(wdir, "aa"), seed + wi);
      console.error(`    AA ok=${aa.ok} noise=${aa.noiseFloorPct.toFixed(2)}% clean=${aa.cleanPairs}/${aa.totalAttempts}`);

      // 2. Shared identical baseline conditions (5 repeats each)
      const seeds = searchSeedsFor(seed, wi, M704_BUDGETS.searchRepeatsPerWorkload);
      const baseRecs: { arm: BaselineArmId; cand: CandidateSpec; oneTime: number; exec: number; wall: number; passed: boolean }[] = [];
      for (const s of seeds) {
        for (const arm of FREE_ARMS) {
          const r = await runM704BaselineArm({ arm, workload: w, budget: 6, seed: s, workDir: path.join(wdir, `base-${arm}-${s}`) });
          baseRecs.push({ arm, cand: r.chosen.candidate, oneTime: r.searchCostMs, exec: r.chosen.costMs, wall: r.chosen.wallMs, passed: r.chosen.answerPassed });
        }
      }
      const pre = FREE_ARMS.map((arm) => {
        const rs = baseRecs.filter((r) => r.arm === arm && r.passed);
        const lastCand = rs.at(-1)!.cand;
        return { arm, answerPassed: rs.length > 0, oneTime: median(rs.map((r) => r.oneTime)), exec: median(rs.map((r) => r.exec)), wall: median(rs.map((r) => r.wall)), lastCand, execKey: m704ExecutionKey(lastCand), rows: rs };
      });
      const bestPre = pickBestFreeAtHorizon(pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })), 100)!;
      const comparedFree = pre.find((f) => f.arm === bestPre.arm)!;
      const expertEntry = pre.find((f) => f.arm === "EXPERT_SETUP")!;
      const expertCand = expertCandidate(w);

      // 3A. Strategy A = M703 existing selection
      const space703 = m703MatrixLeverSpace(w, host703);
      const aRecs = [];
      for (const s of seeds) {
        aRecs.push(await runM703ShiyanArm({ arm: "M703_REUSE", workload: w, space: space703, training: t703, workDir: path.join(wdir, `A-${s}`) }));
      }
      const aCand = aRecs.at(-1)!.chosen.candidate;
      const aSearchMs = median(aRecs.map((r) => r.searchCostMs));
      const aExecMs = median(aRecs.map((r) => r.chosen.costMs));
      const aProbeVals = aRecs.flatMap((r) => r.notes).map((n) => /billed fallback probe \([^)]+\)=([0-9.]+)ms/.exec(n)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
      const aGate = evaluateM703PaybackGate({ workload: w, measuredShiyanCoreMs: aExecMs, liveFallbackCoreMs: aProbeVals.length ? median(aProbeVals) : undefined, searchCostMs: aSearchMs, amortizedExperienceCoreMs: expAmort703, training: t703 });
      const aConf = aGate.triggered
        ? null
        : await confirmM703SequentialPairedCoreMs({ workload: w, candidate: aCand, baseline: comparedFree.lastCand, workDir: path.join(wdir, "conf-A"), seed: seed + wi * 101, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: aSearchMs + expAmort703 });
      const aFallback = aGate.triggered;
      const aFreshS = aFallback ? expertEntry.exec : (aConf?.medianCandidateCoreMs ?? aExecMs);
      const aFreshF = aConf?.medianBaselineCoreMs ?? comparedFree.exec;
      const aVerif = aConf?.verificationCoreMs ?? 0;
      const aOneTime = aSearchMs + expAmort703 + aVerif;
      const aFree100 = comparedFree.oneTime + 100 * aFreshF;
      const aFree1000 = comparedFree.oneTime + 1000 * aFreshF;
      const aTot100 = aOneTime + 100 * aFreshS;
      const aTot1000 = aOneTime + 1000 * aFreshS;
      const aCiS = honestCi703({ searchSamples: aRecs.map((r) => r.searchCostMs), execSamples: aFallback ? expertEntry.rows.map((r) => r.exec) : (aConf?.cleanCandCoreMs ?? aRecs.map((r) => r.chosen.costMs)), fixedOneTimeCoreMs: aVerif + expAmort703, jobs: 100, seed: seed + wi });
      const aCiF = honestCi703({ searchSamples: comparedFree.rows.map((r) => r.oneTime), execSamples: aConf?.cleanBaseCoreMs ?? comparedFree.rows.map((r) => r.exec), fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi + 9 });
      const aDisj = aCiS.ciHigh < aCiF.ciLow;
      const aSav100 = savingPct(aTot100, aFree100);
      const rowA: StrategyRow = {
        strategy: "A_M703",
        upFrontSkipped: false,
        upFrontOptSpendSavedMs: 0,
        searchedCandidateId: aCand.candidateId,
        deployedCandidateId: aFallback ? expertCand.candidateId : aCand.candidateId,
        keptFallback: aFallback,
        bestFreeArm: comparedFree.arm,
        searchOneTimeMs: aSearchMs,
        expAmortMs: expAmort703,
        verifMs: aVerif,
        totalOneTimeMs: aOneTime,
        freshShiyanMs: aFreshS,
        freshFreeMs: aFreshF,
        perJobDeltaPct: ((aFreshS - aFreshF) / aFreshF) * 100,
        total100Ms: aTot100,
        free100Ms: aFree100,
        delta100Pct: -aSav100,
        econValue100Ms: aFree100 - aTot100,
        total1000Ms: aTot1000,
        free1000Ms: aFree1000,
        delta1000Pct: -savingPct(aTot1000, aFree1000),
        disjoint100: aDisj,
        confVerdict: aFallback ? "SKIPPED_GATE" : (aConf?.verdict ?? "ERR"),
        vSafeMs: null,
        win100: !aFallback && aDisj && aConf?.verdict === "BETTER" && aSav100 >= Math.max(3, aa.noiseFloorPct),
      };

      // 3B. Strategy B = M704 shape-based win-chance selection (top-1 shape pick + P(win)>=0.05)
      const space704 = m704MatrixLeverSpace(w, host704);
      const bShapeKey = m704ShapeKey(w);
      const bBucket = t704.shapeModel[bShapeKey];
      const bPrefMr = bBucket?.preferredMr ?? "mr4";
      const bTarget = space704.candidates.find((c) => c.candidateId.includes(`_${bPrefMr}_`)) ?? space704.candidates[0]!;
      const bSrchCosts: number[] = [];
      const bExecs: number[] = [];
      const bProbes: number[] = [];
      for (const s of seeds) {
        const m1 = await measureM704(w, bTarget, path.join(wdir, `B-${s}`), { tag: "b-cand" });
        const mF = await measureM704(w, space704.expertSeed, path.join(wdir, `B-${s}`), { tag: "b-fb" });
        bSrchCosts.push(m1.costMs + mF.costMs);
        bExecs.push(m1.costMs);
        bProbes.push(mF.costMs);
      }
      const bSearchMs = median(bSrchCosts);
      const bExecMs = median(bExecs);
      const bProbeMs = median(bProbes);
      const bEstConf = 4 * (bProbeMs + bExecMs);
      const bEz = 100 * (bProbeMs - bExecMs) - (bSearchMs + bEstConf + expAmort704);
      const bRelDisp = Math.max(0.08, t704.historicalRelDispersionByFamily[w.kernelFamily] ?? 0.08);
      const bPwin = 1 - normalCdf((100 * bProbeMs * 0.03 - bEz) / (100 * bProbeMs * bRelDisp));
      const bSkipped = bPwin < 0.05;
      const bConf = bSkipped
        ? null
        : await confirmM704SequentialPairedCoreMs({ workload: w, candidate: bTarget, baseline: comparedFree.lastCand, workDir: path.join(wdir, "conf-B"), seed: seed + wi * 202, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: bSearchMs + expAmort704 });
      const bFreshS = bSkipped ? expertEntry.exec : (bConf?.medianCandidateCoreMs ?? bExecMs);
      const bFreshF = bConf?.medianBaselineCoreMs ?? comparedFree.exec;
      const bVerif = bConf?.verificationCoreMs ?? 0;
      const bOneTime = bSearchMs + expAmort704 + bVerif;
      const bFree100 = comparedFree.oneTime + 100 * bFreshF;
      const bFree1000 = comparedFree.oneTime + 1000 * bFreshF;
      const bTot100 = bOneTime + 100 * bFreshS;
      const bTot1000 = bOneTime + 1000 * bFreshS;
      const bCiS = honestCi704({ searchSamples: bSrchCosts, execSamples: bSkipped ? expertEntry.rows.map((r) => r.exec) : (bConf?.cleanCandCoreMs ?? bExecs), fixedOneTimeCoreMs: bVerif + expAmort704, jobs: 100, seed: seed + wi });
      const bCiF = honestCi704({ searchSamples: comparedFree.rows.map((r) => r.oneTime), execSamples: bConf?.cleanBaseCoreMs ?? comparedFree.rows.map((r) => r.exec), fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi + 9 });
      const bDisj = bCiS.ciHigh < bCiF.ciLow;
      const bSav100 = savingPct(bTot100, bFree100);
      const rowB: StrategyRow = {
        strategy: "B_M704_PWIN",
        upFrontSkipped: false,
        upFrontOptSpendSavedMs: 0,
        searchedCandidateId: bTarget.candidateId,
        deployedCandidateId: bSkipped ? expertCand.candidateId : bTarget.candidateId,
        keptFallback: bSkipped,
        bestFreeArm: comparedFree.arm,
        searchOneTimeMs: bSearchMs,
        expAmortMs: expAmort704,
        verifMs: bVerif,
        totalOneTimeMs: bOneTime,
        freshShiyanMs: bFreshS,
        freshFreeMs: bFreshF,
        perJobDeltaPct: ((bFreshS - bFreshF) / bFreshF) * 100,
        total100Ms: bTot100,
        free100Ms: bFree100,
        delta100Pct: -bSav100,
        econValue100Ms: bFree100 - bTot100,
        total1000Ms: bTot1000,
        free1000Ms: bFree1000,
        delta1000Pct: -savingPct(bTot1000, bFree1000),
        disjoint100: bDisj,
        confVerdict: bSkipped ? `SKIPPED_PWIN(${(bPwin * 100).toFixed(1)}%)` : (bConf?.verdict ?? "ERR"),
        vSafeMs: null,
        win100: !bSkipped && bDisj && bConf?.verdict === "BETTER" && bSav100 >= Math.max(3, aa.noiseFloorPct),
      };

      // 3C. Strategy C = M704 explicit "when NOT to optimize" up-front skip + measured-champion + Stage-3 V_safe
      const upFront = evaluateM704UpFrontSkip({ workload: w, aaNoiseFloorPct: aa.noiseFloorPct, amortizedExperienceCoreMs: expAmort704, training: t704 });
      let cSearchMs = 0;
      let cSearchSamples: number[] = [0, 0, 0, 0, 0];
      let cCand = expertCand;
      let cVerif = 0;
      let cFreshS = expertEntry.exec;
      let cFreshF = comparedFree.exec;
      let cExecSamples = expertEntry.rows.map((r) => r.exec);
      let cFreeSamples = comparedFree.rows.map((r) => r.exec);
      let cKeptFallback = true;
      let cConfVerdict = "SKIPPED_UPFRONT";
      let cVSafe: number | null = null;
      let cConfBetter = false;

      if (!upFront.skipUpFront) {
        const cRecs = [];
        for (const s of seeds) {
          cRecs.push(await runM704ShiyanArm({ arm: "M704_REUSE", workload: w, space: space704, training: t704, workDir: path.join(wdir, `C-${s}`) }));
        }
        cCand = cRecs.at(-1)!.chosen.candidate;
        cSearchSamples = cRecs.map((r) => r.searchCostMs);
        cSearchMs = median(cSearchSamples);
        const cExecMs = median(cRecs.map((r) => r.chosen.costMs));
        const cProbes = cRecs.flatMap((r) => r.notes).map((n) => /billed fallback probe \([^)]+\)=([0-9.]+)ms/.exec(n)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
        const cGate = evaluateM704PaybackGate({ workload: w, measuredShiyanCoreMs: cExecMs, liveFallbackCoreMs: cProbes.length ? median(cProbes) : undefined, searchCostMs: cSearchMs, amortizedExperienceCoreMs: expAmort704, training: t704 });
        if (cGate.triggered) {
          cConfVerdict = "SKIPPED_STAGE2";
        } else {
          // Reuse B's confirmation if exact same candidate & baseline, else run fresh Stage 2 paired confirmation
          const cConf =
            !bSkipped && bConf && cCand.candidateId === bTarget.candidateId
              ? bConf
              : await confirmM704SequentialPairedCoreMs({ workload: w, candidate: cCand, baseline: comparedFree.lastCand, workDir: path.join(wdir, "conf-C"), seed: seed + wi * 303, noiseFloorPct: aa.noiseFloorPct, nonConfirmOneTimeCoreMs: cSearchMs + expAmort704 });
          cVerif = cConf.verificationCoreMs;
          cFreshF = cConf.medianBaselineCoreMs;
          cFreeSamples = [...cConf.cleanBaseCoreMs];
          const stage3 = evaluateM704Stage3Deployment({
            candidateId: cCand.candidateId,
            fallbackCandidateId: expertCand.candidateId,
            cleanCandCoreMs: cConf.cleanCandCoreMs,
            cleanBaseCoreMs: cConf.cleanBaseCoreMs,
            answerCheckPassed: cConf.answerCheckPassed,
            seed: seed + wi * 37,
          });
          cVSafe = stage3.vSafeCoreMs;
          cConfVerdict = `${cConf.verdict}|V_safe=${stage3.vSafeCoreMs.toFixed(1)}`;
          if (stage3.deployCandidate) {
            cKeptFallback = false;
            cFreshS = cConf.medianCandidateCoreMs;
            cExecSamples = [...cConf.cleanCandCoreMs];
            cConfBetter = cConf.verdict === "BETTER";
          } else {
            cKeptFallback = true;
            cFreshS = comparedFree.arm === "EXPERT_SETUP" ? cConf.medianBaselineCoreMs : expertEntry.exec;
            cExecSamples = comparedFree.arm === "EXPERT_SETUP" ? [...cConf.cleanBaseCoreMs] : expertEntry.rows.map((r) => r.exec);
          }
        }
      }

      const cOneTime = cSearchMs + expAmort704 + cVerif;
      const cFree100 = comparedFree.oneTime + 100 * cFreshF;
      const cFree1000 = comparedFree.oneTime + 1000 * cFreshF;
      const cTot100 = cOneTime + 100 * cFreshS;
      const cTot1000 = cOneTime + 1000 * cFreshS;
      const cCiS = honestCi704({ searchSamples: cSearchSamples, execSamples: cExecSamples, fixedOneTimeCoreMs: cVerif + expAmort704, jobs: 100, seed: seed + wi });
      const cCiF = honestCi704({ searchSamples: comparedFree.rows.map((r) => r.oneTime), execSamples: cFreeSamples, fixedOneTimeCoreMs: 0, jobs: 100, seed: seed + wi + 9 });
      const cDisj = cCiS.ciHigh < cCiF.ciLow;
      const cSav100 = savingPct(cTot100, cFree100);
      const rowC: StrategyRow = {
        strategy: "C_M704_VSAFE",
        upFrontSkipped: upFront.skipUpFront,
        upFrontOptSpendSavedMs: upFront.estimatedOptSpendSavedCoreMs,
        searchedCandidateId: cCand.candidateId,
        deployedCandidateId: cKeptFallback ? expertCand.candidateId : cCand.candidateId,
        keptFallback: cKeptFallback,
        bestFreeArm: comparedFree.arm,
        searchOneTimeMs: cSearchMs,
        expAmortMs: expAmort704,
        verifMs: cVerif,
        totalOneTimeMs: cOneTime,
        freshShiyanMs: cFreshS,
        freshFreeMs: cFreshF,
        perJobDeltaPct: ((cFreshS - cFreshF) / cFreshF) * 100,
        total100Ms: cTot100,
        free100Ms: cFree100,
        delta100Pct: -cSav100,
        econValue100Ms: cFree100 - cTot100,
        total1000Ms: cTot1000,
        free1000Ms: cFree1000,
        delta1000Pct: -savingPct(cTot1000, cFree1000),
        disjoint100: cDisj,
        confVerdict: cConfVerdict,
        vSafeMs: cVSafe,
        win100: !cKeptFallback && cDisj && cConfBetter && cSav100 >= Math.max(3, aa.noiseFloorPct),
      };

      const rows = [rowA, rowB, rowC];
      allResults.push({
        seed,
        workloadId: w.workloadId,
        kernelFamily: w.kernelFamily,
        shape: `${w.m}x${w.n}x${w.k} b=${w.batchCount}`,
        aaNoiseFloorPct: aa.noiseFloorPct,
        upFrontDecision: upFront,
        strategies: rows,
      });
      for (const r of rows) {
        console.error(
          `    ${r.strategy.padEnd(13)} skip=${String(r.upFrontSkipped).padEnd(5)} srch=${r.searchedCandidateId.padEnd(18)} depl=${r.deployedCandidateId.padEnd(18)} perJob=${r.freshShiyanMs.toFixed(2)}/${r.freshFreeMs.toFixed(2)}(${r.perJobDeltaPct.toFixed(1)}%) 1x=${r.totalOneTimeMs.toFixed(0)} Δ100=${r.delta100Pct.toFixed(2)}% EVal100=${r.econValue100Ms.toFixed(0)}ms Δ1k=${r.delta1000Pct.toFixed(2)}% win=${r.win100} ${r.confVerdict}`,
        );
      }
    }
  }

  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m704-dev-abc-comparison.json");
  writeFileSync(outPath, JSON.stringify({ generatedAtUtc: new Date().toISOString(), devSeeds: DEV_SEEDS, results: allResults }, null, 2) + "\n", "utf8");
  console.log(`Wrote dev A/B/C comparison to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
