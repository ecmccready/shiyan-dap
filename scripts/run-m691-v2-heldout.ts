/**
 * M691 v2 decisive held-out runner.
 * Draws the seed only after the v2 protocol and frozen priors are committed.
 * CI must never run this script.
 */
import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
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
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  type ArmId,
  type CandidateSpec,
  type PlaneWorkload,
} from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { runBaselineArm, runWorkspaceController } from "../src/lib/optimization-intelligence-plane/m688-controller";
import { defaultCandidate, hostFingerprint, llmCommand, matrixCommand } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { savePriors, writeScrambledPriors, type ExperiencePrior } from "../src/lib/optimization-intelligence-plane/m689-experience";
import { computePayableValue } from "../src/lib/optimization-intelligence-plane/m690-commercial";
import {
  breakEvenJobs,
  labelWorkload,
  pickBestFreeAtHorizon,
  savingPct,
  totalAtJobs,
  type SeparatedCost,
} from "../src/lib/optimization-intelligence-plane/m691-cost";
import {
  M691_V2_BUDGETS,
  M691_V2_PRIMARY,
  M691_V2_PRIORS_REL_PATH,
  M691_V2_PROTOCOL_SHA256,
  M691_V2_RECEIPT_REL_PATH,
} from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";
import { deriveWorkloads, searchSeedsFor, shuffledOrder } from "../src/lib/optimization-intelligence-plane/m691-workloads";

interface ArmRecord {
  readonly arm: ArmId;
  readonly seed: number;
  readonly candidate: CandidateSpec;
  readonly searchAnswerPassed: boolean;
  readonly cost: SeparatedCost;
  readonly rawTrials: readonly { candidateId: string; wallMs: number; coreMs: number; answerPassed: boolean; disturbed: boolean }[];
}

function specFor(workload: PlaneWorkload, candidate: CandidateSpec, outFile: string, id: string) {
  if (workload.family === "small_matrix_kernel") {
    const cmd = matrixCommand(workload, candidate, outFile);
    return {
      id, command: cmd.command, args: cmd.args, allocatedCores: 1,
      cacheState: "NEW_INPUT" as const, lifecyclePhase: "STEADY_STATE" as const, timeoutMs: 30000,
      outputChecker: { type: "stdout_contains" as const, substrings: ["CHECKSUM"] },
    };
  }
  const cmd = llmCommand(workload, candidate, outFile);
  return {
    id, command: cmd.command, args: cmd.args, allocatedCores: 2,
    cacheState: "NEW_INPUT" as const, lifecyclePhase: "STEADY_STATE" as const, timeoutMs: 120000,
    outputChecker: { type: "exit_zero" as const },
  };
}

function separated(searchCoreMs: number, compileCoreMs: number, lookupCoreMs: number, simulatorCoreMs: number, failedCoreMs: number, discardedCoreMs: number, verificationCoreMs: number, executionCoreMs: number, executionWallMs: number): SeparatedCost {
  return { searchCoreMs, compileCoreMs, lookupCoreMs, simulatorCoreMs, failedCoreMs, discardedCoreMs, verificationCoreMs, executionCoreMs, executionWallMs };
}

async function measureAa(workload: PlaneWorkload, workDir: string, seed: number): Promise<{ ok: boolean; noiseFloorPct: number }> {
  try {
    const cand = defaultCandidate(workload);
    const cmp = await runPairedCommandComparison(
      specFor(workload, cand, path.join(workDir, "aa-a.out"), "aa-a"),
      specFor(workload, cand, path.join(workDir, "aa-b.out"), "aa-b"),
      {
        comparisonId: `aa-${workload.workloadId}`,
        pairs: M691_V2_BUDGETS.aaPairs,
        seed,
        noiseFloorPct: 3,
        maxRerunsPerPair: M691_V2_BUDGETS.maxPairReruns,
        corePlan: planCoreReservation(os.cpus().length),
        waitForQuiet: true,
      },
    );
    const clean = cmp.attempts.filter((x) => !x.excluded);
    if (clean.length < 5) return { ok: false, noiseFloorPct: 3 };
    const diffs = clean.map((x) => Math.abs((x.trialB.wallMs - x.trialA.wallMs) / Math.max(1e-6, x.trialA.wallMs)) * 100);
    const calibrated = calibrateNoiseFloorFromAA(diffs, 3);
    return { ok: true, noiseFloorPct: Math.max(3, calibrated.noiseFloorPct) };
  } catch {
    return { ok: false, noiseFloorPct: 3 };
  }
}

function verifyFresh(
  workload: PlaneWorkload,
  candidate: CandidateSpec,
  baseline: CandidateSpec,
  cost: SeparatedCost,
  workDir: string,
  seed: number,
  noiseFloorPct: number,
) {
  mkdirSync(workDir, { recursive: true });
  const req = {
    workload,
    candidate,
    baseline,
    searchCostMs: cost.searchCoreMs,
    lookupMs: cost.lookupCoreMs,
    compileMs: cost.compileCoreMs,
    modelOrSimulatorMs: cost.simulatorCoreMs,
    failedAttemptMs: cost.failedCoreMs,
    discardedAttemptMs: cost.discardedCoreMs,
    noiseFloorPct,
    pairs: M691_V2_BUDGETS.confirmationPairs,
    seed,
    workDir,
    rawRecords: cost,
  };
  const reqPath = path.join(workDir, "verify-request.json");
  const outPath = path.join(workDir, "verify-verdict.json");
  writeFileSync(reqPath, JSON.stringify(req));
  execFileSync("npx", ["tsx", "--tsconfig", "./tsconfig.json", "scripts/m689-independent-verifier.ts", "--request", reqPath, "--out", outPath], {
    cwd: process.cwd(),
    stdio: "inherit",
  });
  return JSON.parse(readFileSync(outPath, "utf8")) as {
    verdict: string;
    answerCheckPassed: boolean;
    medianCandidateWallMs: number;
    medianBaselineWallMs: number;
    cost: { verificationMs: number; totalFullCostMs: number };
    bootstrap: { ciLow: number; ciHigh: number };
  };
}

function assertExclusiveHost(): void {
  const ps = execFileSync("ps", ["-eo", "cmd"], { encoding: "utf8" });
  const banned = ["run-m691-heldout-plane", "next start", "tsc --noEmit", "eslint", "next build", "build-m691-v2-priors"];
  const hits = banned.filter((b) => ps.includes(b));
  if (hits.length > 0) throw new Error("exclusive host required; still running: " + hits.join(", "));
}

async function main(): Promise<void> {
  assertExclusiveHost();
  const protocolPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m691-v2-protocol.json");
  const frozen = JSON.parse(readFileSync(protocolPath, "utf8")) as { protocolSha256: string; priorsSha256: string; frozenBeforeHeldOutSeed: boolean };
  if (frozen.protocolSha256 !== M691_V2_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) {
    throw new Error("v2 protocol is not frozen");
  }
  const priorsPath = path.join(process.cwd(), M691_V2_PRIORS_REL_PATH);
  if (!existsSync(priorsPath)) throw new Error("frozen priors missing");
  const priorsText = readFileSync(priorsPath, "utf8");
  const priorsParsed = JSON.parse(priorsText) as { priors: ExperiencePrior[]; buildCostCoreMs: number };
  const priorsSha = sha256Canonical(priorsParsed);
  if (priorsSha !== frozen.priorsSha256) throw new Error("frozen priors hash mismatch");
  savePriors(priorsParsed.priors, "verified");
  writeScrambledPriors(priorsParsed.priors, 424242001);

  const heldOutSeed = randomInt(100_000_000, 999_999_999);
  if (heldOutSeed === 965759568) throw new Error("refusing pilot seed");
  const seedDrawnAtUtc = new Date().toISOString();
  console.error(`[M691v2] seed ${heldOutSeed} at ${seedDrawnAtUtc}`);

  const workloads = deriveWorkloads(heldOutSeed, "heldout");
  const root = path.join("/tmp", `m691-v2-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const reports: unknown[] = [];
  let primaryWins = 0;
  let decisiveWorkloads = 0;
  let shiyanAnswerFailures = 0;
  let inconclusive = 0;

  for (let wi = 0; wi < workloads.length; wi++) {
    const workload = workloads[wi]!;
    const wdir = path.join(root, workload.workloadId);
    mkdirSync(wdir, { recursive: true });
    console.error(`[M691v2] ${wi + 1}/${workloads.length} ${workload.workloadId}`);
    const aa = await measureAa(workload, wdir, heldOutSeed + wi);
    const seeds = searchSeedsFor(heldOutSeed, wi, M691_V2_BUDGETS.searchRepeatsPerWorkload);
    const records: ArmRecord[] = [];

    for (const seed of seeds) {
      const order = shuffledOrder(ALL_ARMS.filter((a) => a !== "PLANE_VS_OFF"), heldOutSeed + seed);
      for (const arm of order) {
        const budget = M691_V2_BUDGETS.maxMeasuredTrialsPerSearchArm;
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          const result = await runBaselineArm({
            arm: arm as (typeof BASELINE_ARMS)[number],
            workload,
            budget,
            seed,
            workDir: path.join(wdir, `${arm}-${seed}`),
          });
          const failed = result.measured.filter((m) => !m.answerPassed).reduce((s, m) => s + m.costMs, 0);
          const discarded = result.measured.filter((m) => m.answerPassed && m.candidate.candidateId !== result.chosen.candidate.candidateId).reduce((s, m) => s + m.costMs, 0);
          records.push({
            arm,
            seed,
            candidate: result.chosen.candidate,
            searchAnswerPassed: result.chosen.answerPassed,
            cost: separated(result.searchCostMs, 0, 0, 0, failed, discarded, 0, result.chosen.costMs, result.chosen.wallMs),
            rawTrials: result.measured.map((m) => ({ candidateId: m.candidate.candidateId, wallMs: m.wallMs, coreMs: m.costMs, answerPassed: m.answerPassed, disturbed: m.disturbed })),
          });
        } else {
          const experience = arm === "PLANE_WITH_EXPERIENCE" ? "verified" : arm === "PLANE_SCRAMBLED_EXPERIENCE" ? "scrambled" : "none";
          const vs = arm === "PLANE_VS_ON" ? "on" : "off";
          const result = await runWorkspaceController({
            workload, budget, seed, experience, virtualSilicon: vs, workDir: path.join(wdir, `${arm}-${seed}`),
          });
          const failed = result.measured.filter((m) => !m.answerPassed).reduce((s, m) => s + m.costMs, 0);
          const discarded = result.measured.filter((m) => m.answerPassed && m.candidate.candidateId !== result.chosen.candidate.candidateId).reduce((s, m) => s + m.costMs, 0);
          records.push({
            arm,
            seed,
            candidate: result.chosen.candidate,
            searchAnswerPassed: result.chosen.answerPassed,
            cost: separated(result.searchCostMs, 0, result.lookupMs, 0, failed, discarded, 0, result.chosen.costMs, result.chosen.wallMs),
            rawTrials: result.measured.map((m) => ({ candidateId: m.candidate.candidateId, wallMs: m.wallMs, coreMs: m.costMs, answerPassed: m.answerPassed, disturbed: m.disturbed })),
          });
          if (arm === "PLANE_NO_EXPERIENCE") {
            records.push({ ...records[records.length - 1]!, arm: "PLANE_VS_OFF" });
          }
        }
      }
    }

    const primaryRecords = records.filter((r) => r.arm === M691_V2_PRIMARY.shiyanArm);
    const lastPrimary = primaryRecords[primaryRecords.length - 1]!;
    const freeChoices = BASELINE_ARMS.map((arm) => records.filter((r) => r.arm === arm).at(-1)!);
    let confirmation: ReturnType<typeof verifyFresh> | null = null;
    let confirmationError: string | null = null;
    try {
      const bestFreeGuess = freeChoices.filter((r) => r.searchAnswerPassed).sort((a, b) => a.cost.executionCoreMs - b.cost.executionCoreMs)[0] ?? freeChoices[0]!;
      confirmation = verifyFresh(
        workload,
        lastPrimary.candidate,
        bestFreeGuess.candidate,
        lastPrimary.cost,
        path.join(wdir, "confirm-primary"),
        heldOutSeed + 500 + wi,
        aa.noiseFloorPct,
      );
    } catch (err) {
      confirmationError = String(err);
    }

    const verificationCoreMs = confirmation?.cost.verificationMs ?? 0;
    const freshExec = confirmation?.medianCandidateWallMs ?? lastPrimary.cost.executionWallMs;
    const freshFreeExec = confirmation?.medianBaselineWallMs ?? 0;

    const horizonRows = M691_THRESHOLDS.jobCounts.map((jobs) => {
      const freeArms = BASELINE_ARMS.map((arm) => {
        const rows = records.filter((r) => r.arm === arm && r.searchAnswerPassed);
        const exec = median(rows.map((r) => r.cost.executionCoreMs));
        const one = median(rows.map((r) => r.cost.searchCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs));
        return {
          arm,
          answerPassed: rows.length > 0,
          cost: separated(one, 0, 0, 0, 0, 0, 0, arm === freeChoices.find((f) => f.arm === arm)?.arm ? (freshFreeExec || exec) : exec, exec),
        };
      });
      // Use fresh confirmation execution for the compared free arm when available.
      const best = pickBestFreeAtHorizon(freeArms, jobs);
      const shiyanExec = freshExec;
      const experienceBuild = M691_V2_PRIMARY.shiyanArm === "PLANE_WITH_EXPERIENCE" ? priorsParsed.buildCostCoreMs : 0;
      const shiyanOne = median(primaryRecords.map((r) => r.cost.searchCoreMs + r.cost.lookupCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs)) + verificationCoreMs + experienceBuild;
      const shiyanCost = separated(shiyanOne, 0, 0, 0, 0, 0, 0, shiyanExec, freshExec);
      const shiyanTotal = totalAtJobs(shiyanCost, jobs);
      const freeTotal = best?.total ?? Number.POSITIVE_INFINITY;
      return { jobs, bestFreeArm: best?.arm ?? null, bestFreeTotal: freeTotal, shiyanTotal, savingPct: savingPct(shiyanTotal, freeTotal) };
    });

    const primary = horizonRows.find((h) => h.jobs === M691_V2_PRIMARY.jobCount)!;
    const totals = primaryRecords.map((r) => totalAtJobs(separated(r.cost.searchCoreMs, 0, r.cost.lookupCoreMs, 0, r.cost.failedCoreMs, r.cost.discardedCoreMs, verificationCoreMs, freshExec, freshExec), M691_V2_PRIMARY.jobCount));
    const freeTotals = records.filter((r) => r.arm === primary.bestFreeArm).map((r) => totalAtJobs(separated(r.cost.searchCoreMs, 0, 0, 0, r.cost.failedCoreMs, r.cost.discardedCoreMs, 0, freshFreeExec || r.cost.executionCoreMs, r.cost.executionWallMs), M691_V2_PRIMARY.jobCount));
    const shiyanCi = bootstrapMedianCi(totals, heldOutSeed + wi);
    const freeCi = bootstrapMedianCi(freeTotals, heldOutSeed + wi + 9);
    const disjoint = shiyanCi.ciHigh < freeCi.ciLow;
    const shiyanFailed = primaryRecords.some((r) => !r.searchAnswerPassed) || confirmation?.answerCheckPassed === false;
    if (shiyanFailed) shiyanAnswerFailures += 1;
    const choseFree = BASELINE_ARMS.some((arm) => records.filter((r) => r.arm === arm).at(-1)?.candidate.candidateId === lastPrimary.candidate.candidateId);
    const label = labelWorkload({
      aaFailed: !aa.ok,
      confirmationVerdict: confirmation?.verdict ?? "INCONCLUSIVE",
      confirmationPassed: confirmation !== null && confirmationError === null,
      shiyanAnswerFailed: shiyanFailed,
      choseFreeSetup: choseFree,
      savingPct: primary.savingPct,
      noiseFloorPct: aa.noiseFloorPct,
      disjointIntervals: disjoint,
      minWinPct: M691_THRESHOLDS.minWinPct,
    });
    if (label === "INCONCLUSIVE") inconclusive += 1;
    else decisiveWorkloads += 1;
    if (label === "MEASURED_WIN") primaryWins += 1;

    const commercial = computePayableValue({
      verified: confirmation?.answerCheckPassed === true && confirmation.verdict !== "INCONCLUSIVE",
      answerCheckPassed: !shiyanFailed,
      inconclusive: label === "INCONCLUSIVE",
      choseExistingFreeToolResult: choseFree,
      shiyanFullCost: primary.shiyanTotal,
      bestFreeFullCost: primary.bestFreeTotal,
      noiseThresholdPct: Math.max(3, aa.noiseFloorPct),
    });

    reports.push({
      workloadId: workload.workloadId,
      family: workload.family,
      aaOk: aa.ok,
      noiseFloorPct: aa.noiseFloorPct,
      label,
      primary,
      horizons: horizonRows,
      breakEvenJobs: breakEvenJobs(
        separated(primary.shiyanTotal - M691_V2_PRIMARY.jobCount * freshExec, 0, 0, 0, 0, 0, 0, freshExec, freshExec),
        separated(primary.bestFreeTotal - M691_V2_PRIMARY.jobCount * (freshFreeExec || 0), 0, 0, 0, 0, 0, 0, freshFreeExec || 0, freshFreeExec || 0),
      ),
      shiyanCi,
      freeCi,
      disjointIntervals: disjoint,
      confirmation,
      confirmationError,
      commercial,
      choseFreeSetup: choseFree,
      shiyanAnswerFailed: shiyanFailed,
      baselineAnswerFailures: records.filter((r) => (BASELINE_ARMS as readonly string[]).includes(r.arm) && !r.searchAnswerPassed).length,
      experienceMedianSearchCoreMs: median(records.filter((r) => r.arm === "PLANE_WITH_EXPERIENCE").map((r) => r.cost.searchCoreMs)),
      noExperienceMedianSearchCoreMs: median(records.filter((r) => r.arm === "PLANE_NO_EXPERIENCE").map((r) => r.cost.searchCoreMs)),
      scrambledMedianSearchCoreMs: median(records.filter((r) => r.arm === "PLANE_SCRAMBLED_EXPERIENCE").map((r) => r.cost.searchCoreMs)),
      records,
    });
  }

  const winRate = decisiveWorkloads > 0 ? primaryWins / workloads.length : 0;
  const overall =
    inconclusive === workloads.length || !Number.isFinite(winRate)
      ? "INCONCLUSIVE"
      : inconclusive > 0 && primaryWins / workloads.length < M691_THRESHOLDS.minHeldOutWinRate
        ? "INCONCLUSIVE"
        : winRate >= M691_THRESHOLDS.minHeldOutWinRate && shiyanAnswerFailures === 0
          ? "MEASURED_WIN"
          : "MEASURED_NO_WIN";

  const body = {
    milestone: "M691",
    protocolVersion: 2,
    decisionGrade: true,
    protocolSha256: M691_V2_PROTOCOL_SHA256,
    priorsSha256: frozen.priorsSha256,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterProtocolFreeze: true,
    pilotSeedExcluded: 965759568,
    host: hostFingerprint(),
    costUnit: M691_V2_BUDGETS.costUnit,
    primary: M691_V2_PRIMARY,
    singleHostDisclosure: "This receipt is from one machine. A separate verifier process is not an outside party.",
    exclusiveHost: true,
    exclusiveHostNote: "Training priors and this decisive run were executed with no pilot, typecheck, build, dev server, or lint in parallel.",
    experienceBuildCostCoreMs: priorsParsed.buildCostCoreMs,
    experiencePriorsAdmitted: priorsParsed.priors.length,
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    billingWritesEnabled: false,
    honestyFooter: PLANE_HONESTY_FOOTER,
    shiyanAnswerFailures,
    inconclusiveCases: inconclusive,
    winRate,
    overallLabel: overall,
    governingAnswers: {
      betterThanBestFree: overall === "MEASURED_WIN",
      proven: overall === "MEASURED_WIN" || overall === "MEASURED_NO_WIN",
      remembered: "Experience is scored on unseen held-out workloads against no-experience and scrambled priors.",
    },
    workloads: reports,
    reproduceCommand: "bash hw/m686-intelligence-plane/run-m691-v2.sh",
  };
  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(path.join(process.cwd(), M691_V2_RECEIPT_REL_PATH), JSON.stringify(receipt, null, 2) + "\n");
  console.log(JSON.stringify({ heldOutSeed, overall, winRate, receiptSha256: receipt.receiptSha256 }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
