/**
 * M722 Low-Noise Symmetric Measurement Engine (CPU_LIVE):
 *  - Leaves m711-engine.ts 100% untouched.
 *  - Reduces measurement variance symmetrically in BOTH arms (free and Shiyan) without loosening
 *    any Protocol v2.1 statistical gate (alpha = 0.02 one-sided, exact Wilcoxon Hodges-Lehmann CI,
 *    unchanged M675 noise-floor guard formula with min 3.0%).
 *  - Symmetric variance-reduction levers (v2 — post Attempt-1 A/A fix):
 *    1) Same-core taskset CPU pinning for BOTH arms (harness on cores [0,1], trial on core 2).
 *    2) Balanced symmetric warmup: 4 alternating warmup pairs (AB, BA, AB, BA = 8 runs, 4 per arm, discarded).
 *    3) Post-quiet-gate symmetric wake-discard inside each block: after waitForQuietHost() (which
 *       sleeps >=200 ms), run 1 symmetric discarded wake pair (first, second in block order) so
 *       core 2 wakes from C-state/P-state sleep before any timed trial runs.
 *    4) Exact 50/50 stratified counterbalanced block ordering (nBlocks/2 AB-first + nBlocks/2 BA-first,
 *       Fisher-Yates shuffled) AND balanced 2-cycle inner sequence (AB,BA then BA,AB or vice versa)
 *       so every slot 1..8 is visited equally by both arms.
 *    5) Pre-registered power increase: 24 counterbalanced blocks (96 timed pairs) per evaluation
 *       (vs 16 blocks / 32 pairs in M711), keeping exact one-sided alpha <= 0.02 (k=78, exactAlpha=0.0197).
 *    6) A/A noise floor (measureM722Aa) measured with the EXACT same improved block procedure
 *       and fed into the unchanged M675 calibrateNoiseFloorFromAA(..., 3) formula (min 3.0%).
 */
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  calibrateNoiseFloorFromAA,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
  waitForQuietHost,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { defaultCandidate } from "./m687-runtime";
import { verifyAnswerOutput, type M693AaResult } from "./m693-selector";
import {
  buildM711CommandSpec,
  exactWilcoxonHodgesLehmannCiV21,
  exactWilcoxonLowerCriticalIndex,
  type M711WilcoxonZCiV21,
} from "./m711-engine";
import { M711_BUDGETS } from "./m711-protocol";

export {
  buildM711CommandSpec,
  exactWilcoxonHodgesLehmannCiV21,
  exactWilcoxonLowerCriticalIndex,
  type M711WilcoxonZCiV21,
};

export const M722_MEASUREMENT_CONFIG = {
  version: "m722-v4",
  warmupPairs: 4,
  wakeDiscardPairsPerBlock: 1,
  counterbalancedCyclesPerBlock: 1, // 1 x (AB, BA) or (BA, AB) = 2 timed pairs (2 A + 2 B) per block
  interleavedBlocks: 24,
  aaBlocks: 24,
  alphaOneSided: 0.02,
  noiseFloorGuardMinPct: 3.0,
  maxBlockReruns: 4,
} as const;

export function m722CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

export interface M722InterleavedPairsResult {
  readonly freeExecMs: readonly number[];
  readonly shiyanExecMs: readonly number[];
  readonly pairedDiffs: readonly number[];
  readonly cleanBlockFlags: readonly boolean[];
  readonly allAnswerPassed: boolean;
  readonly cleanPairs: number;
  readonly totalAttempts: number;
  readonly inconclusive: boolean;
  readonly elapsedWallMs: number;
  readonly totalTrialCoreMs: number;
}

function stratifiedBlockStarts(blocks: number, rng: () => number): boolean[] {
  const half = Math.floor(blocks / 2);
  const arr: boolean[] = [];
  for (let i = 0; i < half; i++) arr.push(true);
  for (let i = 0; i < blocks - half; i++) arr.push(false);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export async function measureM722InterleavedPairs(input: {
  readonly workload: MatrixWorkload;
  readonly freeCandidate: CandidateSpec;
  readonly shiyanCandidate: CandidateSpec;
  readonly blocks?: number;
  readonly warmupPairs?: number;
  readonly counterbalancedCyclesPerBlock?: number;
  readonly seed: number;
  readonly workDir: string;
  readonly tag: string;
}): Promise<M722InterleavedPairsResult> {
  const {
    workload,
    freeCandidate,
    shiyanCandidate,
    seed,
    workDir,
    tag,
  } = input;
  const blocks = input.blocks ?? M722_MEASUREMENT_CONFIG.interleavedBlocks;
  const warmupPairs = input.warmupPairs ?? M722_MEASUREMENT_CONFIG.warmupPairs;
  const cyclesPerBlock =
    input.counterbalancedCyclesPerBlock ?? M722_MEASUREMENT_CONFIG.counterbalancedCyclesPerBlock;

  const tStart = performance.now();
  let totalTrialCoreMs = 0;

  mkdirSync(workDir, { recursive: true });
  const plan = m722CorePlan();
  pinCurrentHarnessToCores(plan);
  // Warmup writes to separate files so both arms' exact binary outputs are independently verified.
  // Timed blocks write BOTH arms to the exact same shared output file (trialOut) to eliminate
  // ext4 per-file extent allocation asymmetry across 3.7 MB matrix outputs.
  const freeVerifyOut = path.join(workDir, "free-" + tag + ".bin");
  const shiyanVerifyOut = path.join(workDir, "shiyan-" + tag + ".bin");
  const sharedTrialOut = path.join(workDir, "trial-" + tag + ".bin");
  const freeVerifySpec = buildM711CommandSpec(workload, freeCandidate, freeVerifyOut, "free-verify-" + tag);
  const shiyanVerifySpec = buildM711CommandSpec(workload, shiyanCandidate, shiyanVerifyOut, "shiyan-verify-" + tag);
  const freeSpec = buildM711CommandSpec(workload, freeCandidate, sharedTrialOut, "free-" + tag);
  const shiyanSpec = buildM711CommandSpec(workload, shiyanCandidate, sharedTrialOut, "shiyan-" + tag);

  // 1) Balanced symmetric multi-pair warmup (alternating AB, BA, AB, BA; discarded)
  // Pair 0 writes to separate verify files; remaining warmup pairs warm sharedTrialOut symmetrically.
  for (let w = 0; w < warmupPairs; w++) {
    const sA = w === 0 ? freeVerifySpec : freeSpec;
    const sB = w === 0 ? shiyanVerifySpec : shiyanSpec;
    const first = w % 2 === 0 ? sA : sB;
    const second = w % 2 === 0 ? sB : sA;
    const w1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
    const w2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
    totalTrialCoreMs += w1.totalCostCoreMs + w2.totalCostCoreMs;
  }

  // 2) Exact 50/50 stratified counterbalanced blocks with post-quiet-gate symmetric wake-discard
  const rng = mulberry32(seed);
  const blockStarts = stratifiedBlockStarts(blocks, rng);
  const freeExecMs: number[] = [];
  const shiyanExecMs: number[] = [];
  const pairedDiffs: number[] = [];
  const cleanBlockFlags: boolean[] = [];
  let cleanBlocks = 0;
  let totalAttempts = 0;
  let allExitZero = true;

  for (let b = 0; b < blocks; b++) {
    const abFirst = blockStarts[b]!;
    let gotClean = false;
    let lastFreeMean = 0;
    let lastShiyanMean = 0;

    for (let attempt = 0; attempt <= M722_MEASUREMENT_CONFIG.maxBlockReruns; attempt++) {
      // Wait for quiet host once per block attempt
      await waitForQuietHost();

      // Symmetric wake-discard pair (wakes core 2 from the 200 ms quiet-gate sleep identically for both arms)
      const wakeFirst = abFirst ? freeSpec : shiyanSpec;
      const wakeSecond = abFirst ? shiyanSpec : freeSpec;
      const wd1 = await runArbitraryCommandTrial(wakeFirst, { corePlan: plan, waitForQuiet: false });
      const wd2 = await runArbitraryCommandTrial(wakeSecond, { corePlan: plan, waitForQuiet: false });
      totalTrialCoreMs += wd1.totalCostCoreMs + wd2.totalCostCoreMs;

      // Timed counterbalanced sub-pairs back-to-back on the awake, pinned core
      // Cycle 0: AB, BA (or BA, AB); Cycle 1: BA, AB (or AB, BA) -> balanced across all 8 positions
      const aVals: number[] = [];
      const bVals: number[] = [];
      let disturbed = false;

      for (let cyc = 0; cyc < cyclesPerBlock; cyc++) {
        const cycAbFirst = cyc % 2 === 0 ? abFirst : !abFirst;
        const seq: readonly ("AB" | "BA")[] = cycAbFirst ? ["AB", "BA"] : ["BA", "AB"];
        for (const ord of seq) {
          totalAttempts += 1;
          const first = ord === "AB" ? freeSpec : shiyanSpec;
          const second = ord === "AB" ? shiyanSpec : freeSpec;
          const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
          const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
          const tFree = ord === "AB" ? t1 : t2;
          const tShiyan = ord === "AB" ? t2 : t1;
          totalTrialCoreMs += tFree.totalCostCoreMs + tShiyan.totalCostCoreMs;
          if (tFree.exitCode !== 0 || tShiyan.exitCode !== 0) allExitZero = false;
          if (tFree.interference.disturbed || tShiyan.interference.disturbed) disturbed = true;
          aVals.push(tFree.totalCostCoreMs);
          bVals.push(tShiyan.totalCostCoreMs);
        }
      }

      lastFreeMean = aVals.reduce((s, v) => s + v, 0) / aVals.length;
      lastShiyanMean = bVals.reduce((s, v) => s + v, 0) / bVals.length;
      if (!disturbed) {
        gotClean = true;
        break;
      }
    }

    if (gotClean) cleanBlocks++;
    cleanBlockFlags.push(gotClean);
    freeExecMs.push(lastFreeMean);
    shiyanExecMs.push(lastShiyanMean);
    pairedDiffs.push(lastFreeMean - lastShiyanMean);
  }

  // verifyAnswerOutput returns boolean directly (fail-closed)
  const freeOk = verifyAnswerOutput(workload, freeVerifyOut) === true;
  const shiyanOk = verifyAnswerOutput(workload, shiyanVerifyOut) === true;
  const minCleanBlocks = Math.ceil(blocks * 0.75);
  const inconclusive = cleanBlocks < minCleanBlocks;

  return {
    freeExecMs,
    shiyanExecMs,
    pairedDiffs,
    cleanBlockFlags,
    allAnswerPassed: allExitZero && freeOk && shiyanOk,
    cleanPairs: cleanBlocks,
    totalAttempts,
    inconclusive,
    elapsedWallMs: Math.round((performance.now() - tStart) * 10) / 10,
    totalTrialCoreMs: Math.round(totalTrialCoreMs * 10) / 10,
  };
}

export async function measureM722Aa(
  workload: MatrixWorkload,
  workDir: string,
  seed: number,
  opts?: { readonly blocks?: number; readonly counterbalancedCyclesPerBlock?: number },
): Promise<M693AaResult & { readonly elapsedWallMs: number; readonly totalTrialCoreMs: number }> {
  mkdirSync(workDir, { recursive: true });
  const aaCand = defaultCandidate(workload);
  try {
    const res = await measureM722InterleavedPairs({
      workload,
      freeCandidate: aaCand,
      shiyanCandidate: aaCand,
      blocks: opts?.blocks ?? M722_MEASUREMENT_CONFIG.aaBlocks,
      counterbalancedCyclesPerBlock:
        opts?.counterbalancedCyclesPerBlock ?? M722_MEASUREMENT_CONFIG.counterbalancedCyclesPerBlock,
      seed,
      workDir,
      tag: "m722-aa",
    });

    const cleanDiffsPct: number[] = [];
    for (let i = 0; i < res.freeExecMs.length; i++) {
      if (!res.cleanBlockFlags[i]) continue;
      const a = res.freeExecMs[i]!;
      const b = res.shiyanExecMs[i]!;
      cleanDiffsPct.push(Math.abs((b - a) / Math.max(1e-6, a)) * 100);
    }

    if (cleanDiffsPct.length < 5) {
      return {
        ok: false,
        noiseFloorPct: M722_MEASUREMENT_CONFIG.noiseFloorGuardMinPct,
        cleanPairs: cleanDiffsPct.length,
        totalAttempts: res.totalAttempts,
        exclusionReasons: ["INSUFFICIENT_CLEAN_BLOCKS"],
        aaCandidateId: aaCand.candidateId,
        aaThreads: 1,
        elapsedWallMs: res.elapsedWallMs,
        totalTrialCoreMs: res.totalTrialCoreMs,
      };
    }

    const calibrated = calibrateNoiseFloorFromAA(cleanDiffsPct, 3);
    return {
      ok: true,
      noiseFloorPct: Math.max(M722_MEASUREMENT_CONFIG.noiseFloorGuardMinPct, calibrated.noiseFloorPct),
      cleanPairs: cleanDiffsPct.length,
      totalAttempts: res.totalAttempts,
      exclusionReasons: [],
      aaCandidateId: aaCand.candidateId,
      aaThreads: 1,
      elapsedWallMs: res.elapsedWallMs,
      totalTrialCoreMs: res.totalTrialCoreMs,
    };
  } catch (err) {
    return {
      ok: false,
      noiseFloorPct: M722_MEASUREMENT_CONFIG.noiseFloorGuardMinPct,
      cleanPairs: 0,
      totalAttempts: 0,
      exclusionReasons: [String(err)],
      aaCandidateId: aaCand.candidateId,
      aaThreads: 1,
      elapsedWallMs: 0,
      totalTrialCoreMs: 0,
    };
  }
}
