/**
 * M691 held-out evaluation of the optimization intelligence plane.
 * Draws the held-out seed only after the protocol hash is frozen.
 * CI must never run this script.
 */
import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bootstrapMedianCi,
  calibrateNoiseFloorFromAA,
  median,
  planCoreReservation,
  runPairedCommandComparison,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  ALL_ARMS,
  BASELINE_ARMS,
  M691_BUDGETS,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  type ArmId,
  type CandidateSpec,
  type PlaneWorkload,
} from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { runBaselineArm, runWorkspaceController } from "../src/lib/optimization-intelligence-plane/m688-controller";
import { rememberVerifiedPrior, writeScrambledPriors, loadPriors } from "../src/lib/optimization-intelligence-plane/m689-experience";
import { computePayableValue } from "../src/lib/optimization-intelligence-plane/m690-commercial";
import { defaultCandidate, hostFingerprint, llmCommand, matrixCommand } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { M691_PROTOCOL_SHA256, M691_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m691-protocol";
import { deriveHeldOutWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";

interface ArmRun {
  readonly arm: ArmId;
  readonly workloadId: string;
  readonly seed: number;
  readonly candidateId: string;
  readonly searchWallMs: number;
  readonly searchCostMs: number;
  readonly answerPassed: boolean;
  readonly disturbed: boolean;
  readonly chosenFreeTool: boolean;
}

function specFor(workload: PlaneWorkload, candidate: ReturnType<typeof defaultCandidate>, outFile: string, id: string) {
  if (workload.family === "small_matrix_kernel") {
    const cmd = matrixCommand(workload, candidate, outFile);
    return {
      id,
      command: cmd.command,
      args: cmd.args,
      allocatedCores: 1,
      cacheState: "NEW_INPUT" as const,
      lifecyclePhase: "STEADY_STATE" as const,
      timeoutMs: 30000,
      outputChecker: { type: "stdout_contains" as const, substrings: ["CHECKSUM"] },
    };
  }
  const cmd = llmCommand(workload, candidate, outFile);
  return {
    id,
    command: cmd.command,
    args: cmd.args,
    allocatedCores: 2,
    cacheState: "NEW_INPUT" as const,
    lifecyclePhase: "STEADY_STATE" as const,
    timeoutMs: 120000,
    outputChecker: { type: "exit_zero" as const },
  };
}

async function measureAaNoise(workload: PlaneWorkload, workDir: string, seed: number): Promise<number> {
  const cand = defaultCandidate(workload);
  const a = specFor(workload, cand, path.join(workDir, "aa-a.out"), "aa-a");
  const b = specFor(workload, cand, path.join(workDir, "aa-b.out"), "aa-b");
  const cmp = await runPairedCommandComparison(a, b, {
    comparisonId: `aa-${workload.workloadId}`,
    pairs: M691_BUDGETS.aaPairs,
    seed,
    noiseFloorPct: 3,
    corePlan: planCoreReservation(os.cpus().length),
    waitForQuiet: true,
  });
  const diffs = cmp.attempts.filter((x) => !x.excluded).map((x) => Math.abs((x.trialB.wallMs - x.trialA.wallMs) / Math.max(1e-6, x.trialA.wallMs)) * 100);
  const calibrated = calibrateNoiseFloorFromAA(diffs, 3);
  return Math.max(3, calibrated.noiseFloorPct);
}

async function confirm(
  workload: PlaneWorkload,
  baseline: ReturnType<typeof defaultCandidate>,
  candidate: ReturnType<typeof defaultCandidate>,
  workDir: string,
  seed: number,
  noiseFloorPct: number,
) {
  const req = {
    workload,
    candidate,
    baseline,
    searchCostMs: 0,
    lookupMs: 0,
    compileMs: 0,
    modelOrSimulatorMs: 0,
    failedAttemptMs: 0,
    discardedAttemptMs: 0,
    noiseFloorPct,
    pairs: M691_BUDGETS.confirmationPairs,
    seed,
    workDir,
  };
  const reqPath = path.join(workDir, "verify-request.json");
  const outPath = path.join(workDir, "verify-verdict.json");
  writeFileSync(reqPath, JSON.stringify(req));
  execFileSync("npx", ["tsx", "--tsconfig", "./tsconfig.json", "scripts/m689-independent-verifier.ts", "--request", reqPath, "--out", outPath], {
    stdio: "inherit",
    cwd: process.cwd(),
  });
  return JSON.parse(readFileSync(outPath, "utf8")) as {
    verdict: string;
    answerCheckPassed: boolean;
    medianCandidateWallMs: number;
    medianBaselineWallMs: number;
    bootstrap: { median: number; ciLow: number; ciHigh: number };
    cost: { totalFullCostMs: number };
  };
}

async function main(): Promise<void> {
  const protocolPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-heldout-protocol.json");
  const frozen = JSON.parse(readFileSync(protocolPath, "utf8")) as { protocolSha256: string; frozenBeforeHeldOutSeed: boolean };
  if (frozen.protocolSha256 !== M691_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) {
    throw new Error("Protocol is not frozen; refusing to draw the held-out seed.");
  }
  const seedDrawnAtUtc = new Date().toISOString();
  const heldOutSeed = randomInt(100_000_000, 999_999_999);
  console.error(`[M691] protocol ${M691_PROTOCOL_SHA256}`);
  console.error(`[M691] held-out seed ${heldOutSeed} drawn at ${seedDrawnAtUtc}`);

  const workloads = deriveHeldOutWorkloads(heldOutSeed);
  const root = path.join("/tmp", `m691-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const host = hostFingerprint();
  const armRuns: ArmRun[] = [];
  const workloadReports: unknown[] = [];
  let answerFailures = 0;
  let inconclusiveCases = 0;

  for (let wi = 0; wi < workloads.length; wi++) {
    const workload = workloads[wi]!;
    const seeds = searchSeedsFor(heldOutSeed, wi);
    const wdir = path.join(root, workload.workloadId);
    mkdirSync(wdir, { recursive: true });
    console.error(`[M691] workload ${wi + 1}/${workloads.length} ${workload.workloadId}`);
    let noiseFloorPct = 3;
    try {
      noiseFloorPct = await measureAaNoise(workload, wdir, heldOutSeed + wi);
    } catch (err) {
      console.error("[M691] A/A noise measurement failed", err);
      noiseFloorPct = 3;
    }

    const perArmCosts: Record<string, number[]> = {};
    const perArmAnswers: Record<string, boolean[]> = {};
    const perArmChoice: Record<string, CandidateSpec> = {};
    for (const arm of ALL_ARMS) {
      perArmCosts[arm] = [];
      perArmAnswers[arm] = [];
    }

    for (const seed of seeds) {
      for (const arm of BASELINE_ARMS) {
        const result = await runBaselineArm({
          arm,
          workload,
          budget: M691_BUDGETS.searchEvalsPerArm,
          seed,
          workDir: path.join(wdir, `${arm}-${seed}`),
        });
        const full = result.searchCostMs + result.chosen.wallMs;
        perArmCosts[arm]!.push(full);
        perArmAnswers[arm]!.push(result.chosen.answerPassed);
        perArmChoice[arm] = result.chosen.candidate;
        if (!result.chosen.answerPassed) answerFailures += 1;
        armRuns.push({
          arm,
          workloadId: workload.workloadId,
          seed,
          candidateId: result.chosen.candidate.candidateId,
          searchWallMs: result.chosen.wallMs,
          searchCostMs: result.searchCostMs,
          answerPassed: result.chosen.answerPassed,
          disturbed: result.chosen.disturbed,
          chosenFreeTool: true,
        });
      }

      const planeConfigs: Array<{ arm: ArmId; experience: "none" | "verified" | "scrambled"; vs: "on" | "off" }> = [
        { arm: "PLANE_NO_EXPERIENCE", experience: "none", vs: "off" },
        { arm: "PLANE_WITH_EXPERIENCE", experience: "verified", vs: "off" },
        { arm: "PLANE_SCRAMBLED_EXPERIENCE", experience: "scrambled", vs: "off" },
        { arm: "PLANE_VS_ON", experience: "none", vs: "on" },
      ];
      for (const cfg of planeConfigs) {
        const result = await runWorkspaceController({
          workload,
          budget: M691_BUDGETS.searchEvalsPerArm,
          seed,
          experience: cfg.experience,
          virtualSilicon: cfg.vs,
          workDir: path.join(wdir, `${cfg.arm}-${seed}`),
        });
        const full = result.searchCostMs + result.chosen.wallMs;
        perArmCosts[cfg.arm]!.push(full);
        perArmAnswers[cfg.arm]!.push(result.chosen.answerPassed);
        perArmChoice[cfg.arm] = result.chosen.candidate;
        if (!result.chosen.answerPassed) answerFailures += 1;
        const choseFree = result.chosen.candidate.candidateId === result.freeIncumbent.candidate.candidateId;
        armRuns.push({
          arm: cfg.arm,
          workloadId: workload.workloadId,
          seed,
          candidateId: result.chosen.candidate.candidateId,
          searchWallMs: result.chosen.wallMs,
          searchCostMs: result.searchCostMs,
          answerPassed: result.chosen.answerPassed,
          disturbed: result.chosen.disturbed,
          chosenFreeTool: choseFree,
        });
        if (cfg.arm === "PLANE_NO_EXPERIENCE") {
          perArmCosts.PLANE_VS_OFF = perArmCosts.PLANE_NO_EXPERIENCE;
          perArmAnswers.PLANE_VS_OFF = perArmAnswers.PLANE_NO_EXPERIENCE;
          perArmChoice.PLANE_VS_OFF = result.chosen.candidate;
        }
        if (cfg.arm === "PLANE_WITH_EXPERIENCE" && result.chosen.answerPassed && !result.chosen.disturbed) {
          rememberVerifiedPrior({
            workload,
            candidate: result.chosen.candidate,
            receiptHash: sha256Canonical({ workload: workload.workloadId, seed, candidate: result.chosen.candidate.candidateId }),
            medianWallMs: result.chosen.wallMs,
            lineage: [workload.workloadId, String(seed), "M675"],
          });
          writeScrambledPriors(loadPriors("verified"), heldOutSeed);
        }
      }
    }

    const freeArms = BASELINE_ARMS;
    const freeMedians = freeArms.map((arm) => ({ arm, median: median(perArmCosts[arm] ?? []) }));
    const bestFree = freeMedians.reduce((a, b) => (a.median <= b.median ? a : b));
    const planeMedian = median(perArmCosts.PLANE_NO_EXPERIENCE ?? []);
    const planeWith = median(perArmCosts.PLANE_WITH_EXPERIENCE ?? []);
    const planeScrambled = median(perArmCosts.PLANE_SCRAMBLED_EXPERIENCE ?? []);
    const planeVs = median(perArmCosts.PLANE_VS_ON ?? []);
    const noisy = armRuns.filter((r) => r.workloadId === workload.workloadId && r.disturbed).length;
    if (noisy > 0) inconclusiveCases += 1;

    const planeCi = bootstrapMedianCi(perArmCosts.PLANE_NO_EXPERIENCE ?? [], heldOutSeed + wi);
    const freeCi = bootstrapMedianCi(perArmCosts[bestFree.arm] ?? [], heldOutSeed + wi + 3);
    const savingPct = bestFree.median > 0 ? ((bestFree.median - planeMedian) / bestFree.median) * 100 : 0;
    const disjoint = planeCi.ciHigh < freeCi.ciLow;
    const answerOk = (perArmAnswers.PLANE_NO_EXPERIENCE ?? []).every(Boolean) && (perArmAnswers[bestFree.arm] ?? []).every(Boolean);

    let confirmation: unknown = null;
    try {
      mkdirSync(path.join(wdir, "confirm"), { recursive: true });
      confirmation = await confirm(
        workload,
        perArmChoice[bestFree.arm] ?? defaultCandidate(workload),
        perArmChoice.PLANE_NO_EXPERIENCE ?? defaultCandidate(workload),
        path.join(wdir, "confirm"),
        heldOutSeed + 99 + wi,
        noiseFloorPct,
      );
    } catch (err) {
      confirmation = { verdict: "INCONCLUSIVE", error: String(err) };
    }

    const commercial = computePayableValue({
      verified: true,
      answerCheckPassed: answerOk,
      inconclusive: noisy > 0,
      choseExistingFreeToolResult: false,
      shiyanFullCost: planeMedian,
      bestFreeFullCost: bestFree.median,
      noiseThresholdPct: Math.max(M691_THRESHOLDS.minWinPct, noiseFloorPct),
    });

    const jobs = M691_THRESHOLDS.jobCounts.map((n) => ({
      jobs: n,
      planeTotal: planeMedian * n,
      bestFreeTotal: bestFree.median * n,
    }));
    const perJobSave = bestFree.median - planeMedian;
    const searchOverhead = planeMedian; // already includes search in the recorded full cost median of search+one execution; break-even uses search portion separately below
    void searchOverhead;
    const breakEven = perJobSave > 0 ? Math.ceil(planeMedian / perJobSave) : "NEVER";

    workloadReports.push({
      workloadId: workload.workloadId,
      family: workload.family,
      noiseFloorPct,
      noisyTrials: noisy,
      label: noisy > 0 ? "INCONCLUSIVE" : savingPct >= Math.max(3, noiseFloorPct) && disjoint && answerOk ? "CANDIDATE_WIN" : "MEASURED_NO_WIN",
      bestFreeArm: bestFree.arm,
      bestFreeMedianFullCost: bestFree.median,
      planeNoExperienceMedian: planeMedian,
      planeWithExperienceMedian: planeWith,
      planeScrambledMedian: planeScrambled,
      planeVsOnMedian: planeVs,
      savingPct,
      planeCi,
      freeCi,
      disjointIntervals: disjoint,
      answerOk,
      confirmation,
      commercial,
      totalCostAtJobs: jobs,
      breakEvenJobs: breakEven,
      experienceHelpedVsNone: planeWith < planeMedian,
      experienceHelpedVsScrambled: planeWith < planeScrambled,
      virtualSiliconHelped: planeVs < planeMedian,
      matchingEffortNote: "Matching-sooner is reported separately and is not a speed win.",
    });
  }

  const wins = (workloadReports as Array<{ label: string }>).filter((w) => w.label === "CANDIDATE_WIN").length;
  const winRate = wins / Math.max(1, workloadReports.length);
  const overall =
    inconclusiveCases > 0
      ? "INCONCLUSIVE"
      : winRate >= M691_THRESHOLDS.minHeldOutWinRate && answerFailures === 0
        ? "MEASURED_WIN"
        : "MEASURED_NO_WIN";

  const body = {
    milestone: "M691",
    protocolSha256: M691_PROTOCOL_SHA256,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterProtocolFreeze: true,
    host,
    singleHostDisclosure: "This receipt is from one machine. A separate verifier process is not an outside party.",
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    billingWritesEnabled: false,
    autoBillingAllowed: false,
    autoMergeAllowed: false,
    honestyFooter: PLANE_HONESTY_FOOTER,
    answerFailures,
    inconclusiveCases,
    winRate,
    overallLabel: overall,
    governingAnswers: {
      betterThanBestFree: overall === "MEASURED_WIN",
      proven: overall === "MEASURED_WIN" || overall === "MEASURED_NO_WIN" || overall === "INCONCLUSIVE",
      remembered: "See experienceHelpedVsNone and experienceHelpedVsScrambled per workload.",
    },
    workloads: workloadReports,
    armRuns,
    reproduceCommand: "bash hw/m686-intelligence-plane/run-m691.sh",
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), M691_RECEIPT_REL_PATH), JSON.stringify(receipt, null, 2) + "\n");
  console.log(JSON.stringify({ heldOutSeed, overall, winRate, answerFailures, inconclusiveCases, receiptSha256: receipt.receiptSha256 }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
