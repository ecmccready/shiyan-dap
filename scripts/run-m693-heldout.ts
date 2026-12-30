/**
 * M693 held-out CPU_LIVE runner.
 * Draws a fresh cryptographic seed ONLY AFTER m693-protocol.json is frozen and committed.
 * CI must never run this script.
 */
import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bootstrapMedianCi,
  median,
  planCoreReservation,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  BASELINE_ARMS,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  type BaselineArmId,
  type CandidateSpec,
} from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { computePayableValue } from "../src/lib/optimization-intelligence-plane/m690-commercial";
import {
  breakEvenJobs,
  pickBestFreeAtHorizon,
  savingPct,
  totalAtJobs,
  type SeparatedCost,
  type WinLabel,
} from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor, shuffledOrder } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import {
  M693_ALL_ARMS,
  M693_BUDGETS,
  M693_EXCLUDED_SEEDS,
  M693_MILESTONE,
  M693_PRIMARY,
  M693_PROTOCOL_REL_PATH,
  M693_PROTOCOL_SHA256,
  M693_RECEIPT_REL_PATH,
  M693_RUNNER_RECEIPT_REL_PATH,
  type M693ArmId,
} from "../src/lib/optimization-intelligence-plane/m693-protocol";
import {
  confirmM693PairedCoreMs,
  measureM693Aa,
  runM693BaselineArm,
  runM693Selector,
  type M693ArmRunResult,
  type M693ConfirmationResult,
} from "../src/lib/optimization-intelligence-plane/m693-selector";

interface M693ArmRecord {
  readonly arm: M693ArmId;
  readonly seed: number;
  readonly candidate: CandidateSpec;
  readonly allocatedCores: number;
  readonly searchAnswerPassed: boolean;
  readonly cost: SeparatedCost;
  readonly notes: readonly string[];
  readonly rawTrials: readonly {
    candidateId: string;
    wallMs: number;
    allocatedCores: number;
    coreMs: number;
    answerPassed: boolean;
    disturbed: boolean;
    isCheapProbe: boolean;
  }[];
}

const ZERO_SEARCH_FREE_ARMS = new Set<string>(["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"]);

function separated(
  searchCoreMs: number,
  compileCoreMs: number,
  lookupCoreMs: number,
  simulatorCoreMs: number,
  failedCoreMs: number,
  discardedCoreMs: number,
  verificationCoreMs: number,
  executionCoreMs: number,
  executionWallMs: number,
): SeparatedCost {
  return {
    searchCoreMs,
    compileCoreMs,
    lookupCoreMs,
    simulatorCoreMs,
    failedCoreMs,
    discardedCoreMs,
    verificationCoreMs,
    executionCoreMs,
    executionWallMs,
  };
}

function splitArmCosts(result: M693ArmRunResult): SeparatedCost {
  const failed = result.measured
    .filter((m) => !m.answerPassed && !m.isCheapProbe)
    .reduce((s, m) => s + m.costMs, 0);
  const discarded = result.measured
    .filter((m) => m.isCheapProbe || (m.answerPassed && m.candidate.candidateId !== result.chosen.candidate.candidateId))
    .reduce((s, m) => s + m.costMs, 0);
  const remainingSearch = Math.max(0, result.searchCostMs - failed - discarded);
  return separated(
    remainingSearch,
    0,
    0,
    0,
    failed,
    discarded,
    0,
    result.chosen.costMs,
    result.chosen.wallMs,
  );
}

function labelM693Workload(input: {
  readonly aaFailed: boolean;
  readonly confirmation: M693ConfirmationResult | null;
  readonly confirmationError: string | null;
  readonly shiyanAnswerFailed: boolean;
  readonly choseZeroSearchFree: boolean;
  readonly bestFreeArm: string | null;
  readonly savingPct: number;
  readonly noiseFloorPct: number;
  readonly disjointIntervals: boolean;
  readonly minWinPct: number;
}): WinLabel {
  if (input.shiyanAnswerFailed) return "FAILED_ANSWER_CHECK";
  if (
    input.aaFailed ||
    !input.confirmation ||
    input.confirmationError !== null ||
    !input.confirmation.answerCheckPassed ||
    input.confirmation.verdict === "INCONCLUSIVE"
  ) {
    return "INCONCLUSIVE";
  }
  if (input.choseZeroSearchFree) {
    return input.savingPct < -Math.max(input.minWinPct, input.noiseFloorPct) ? "MEASURED_NO_WIN" : "TIE";
  }
  const bar = Math.max(input.minWinPct, input.noiseFloorPct);
  const isSearchBaseline = input.bestFreeArm !== null && !ZERO_SEARCH_FREE_ARMS.has(input.bestFreeArm);
  const confirmOk =
    input.confirmation.verdict === "BETTER" ||
    (isSearchBaseline && input.confirmation.verdict === "NO_CLEAR_DIFFERENCE");

  if (confirmOk && input.savingPct >= bar && input.disjointIntervals) {
    return "MEASURED_WIN";
  }
  return "MEASURED_NO_WIN";
}

function drawFreshSeed(): number {
  const excluded = new Set<number>(M693_EXCLUDED_SEEDS);
  for (let i = 0; i < 100; i++) {
    const s = randomInt(100_000_000, 999_999_999);
    if (!excluded.has(s)) return s;
  }
  throw new Error("failed to draw non-excluded random seed");
}

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function resolveMainSha(): string {
  for (const ref of ["main", "origin/main"]) {
    try {
      return git(["rev-parse", "--verify", ref]);
    } catch {
      // try next ref
    }
  }
  throw new Error("Cannot resolve main or origin/main to verify freeze commit differs from main");
}

async function verifyCleanCommittedFreeze(): Promise<{
  frozenCodeCommit: string;
  freezeCommitTimeUtc: string;
}> {
  const status = git(["status", "--porcelain"]);
  if (status.length > 0) {
    throw new Error(
      `Refusing to draw M693 held-out seed: working tree is not clean. Commit the freeze first.\n${status}`,
    );
  }

  const frozenCodeCommit = git(["rev-parse", "HEAD"]);
  if (!/^[0-9a-f]{40}$/.test(frozenCodeCommit)) {
    throw new Error(`Refusing to draw M693 held-out seed: invalid HEAD commit '${frozenCodeCommit}'`);
  }

  const mainSha = resolveMainSha();
  if (frozenCodeCommit === mainSha) {
    throw new Error(
      `Refusing to draw M693 held-out seed: HEAD (${frozenCodeCommit}) equals main; commit the M693 freeze first.`,
    );
  }

  const requiredFiles = [
    M693_PROTOCOL_REL_PATH,
    "src/lib/optimization-intelligence-plane/m693-selector.ts",
    "scripts/run-m693-heldout.ts",
  ];
  for (const rel of requiredFiles) {
    try {
      execFileSync("git", ["cat-file", "-e", `${frozenCodeCommit}:${rel}`], { stdio: "ignore" });
    } catch {
      throw new Error(
        `Refusing to draw M693 held-out seed: HEAD (${frozenCodeCommit}) is missing committed ${rel}.`,
      );
    }
  }

  const committedProto = JSON.parse(git(["show", `${frozenCodeCommit}:${M693_PROTOCOL_REL_PATH}`])) as {
    protocolSha256?: string;
    frozenBeforeHeldOutSeed?: boolean;
  };
  if (
    committedProto.protocolSha256 !== M693_PROTOCOL_SHA256 ||
    committedProto.frozenBeforeHeldOutSeed !== true
  ) {
    throw new Error(
      "Refusing to draw M693 held-out seed: committed m693-protocol.json does not match current frozen protocol hash.",
    );
  }

  const commitTimeRaw = git(["show", "-s", "--format=%cI", frozenCodeCommit]);
  const commitTimeMs = Date.parse(commitTimeRaw);
  if (!Number.isFinite(commitTimeMs)) {
    throw new Error(`Invalid freeze commit timestamp '${commitTimeRaw}'`);
  }
  const freezeCommitTimeUtc = new Date(commitTimeMs).toISOString();

  // Ensure seedDrawnAtUtc is strictly after freezeCommitTimeUtc even at 1-second git granularity.
  while (Date.now() <= commitTimeMs) {
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  return { frozenCodeCommit, freezeCommitTimeUtc };
}

async function main(): Promise<void> {
  const protocolPath = path.join(process.cwd(), M693_PROTOCOL_REL_PATH);
  const frozen = JSON.parse(readFileSync(protocolPath, "utf8")) as {
    protocolSha256: string;
    frozenBeforeHeldOutSeed: boolean;
    frozenAtUtc: string;
  };
  if (frozen.protocolSha256 !== M693_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) {
    throw new Error("M693 protocol is not frozen or hash mismatch");
  }

  const { frozenCodeCommit, freezeCommitTimeUtc } = await verifyCleanCommittedFreeze();
  const heldOutSeed = drawFreshSeed();
  const seedDrawnAtUtc = new Date().toISOString();
  if (Date.parse(seedDrawnAtUtc) <= Date.parse(freezeCommitTimeUtc)) {
    throw new Error("seedDrawnAtUtc must be strictly after freezeCommitTimeUtc");
  }
  const startLoadAvg = os.loadavg();
  const corePlan = planCoreReservation(os.cpus().length);
  console.error(`[M693] frozenCode=${frozenCodeCommit} seed=${heldOutSeed} drawnAt=${seedDrawnAtUtc} loadavg=${startLoadAvg.map((x) => x.toFixed(2)).join(",")}`);

  const workloads = deriveWorkloads(heldOutSeed, "heldout");
  const root = path.join("/tmp", `m693-heldout-${heldOutSeed}`);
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
    console.error(`[M693] ${wi + 1}/${workloads.length} ${workload.workloadId}`);

    const aa = await measureM693Aa(workload, path.join(wdir, "aa"), heldOutSeed + wi);
    console.error(`  AA: ok=${aa.ok} noiseFloorPct=${aa.noiseFloorPct} cleanPairs=${aa.cleanPairs}/${aa.totalAttempts}`);

    const seeds = searchSeedsFor(heldOutSeed, wi, M693_BUDGETS.searchRepeatsPerWorkload);
    const records: M693ArmRecord[] = [];

    for (const seed of seeds) {
      const order = shuffledOrder(M693_ALL_ARMS, heldOutSeed + seed);
      for (const arm of order) {
        const armDir = path.join(wdir, `${arm}-${seed}`);
        let res: M693ArmRunResult;
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          res = await runM693BaselineArm({
            arm: arm as BaselineArmId,
            workload,
            budget: M693_BUDGETS.maxMeasuredTrialsPerSearchArm,
            seed,
            workDir: armDir,
          });
        } else {
          res = await runM693Selector({
            workload,
            mode: arm === "M693_SELECTOR" ? "cheap_probe" : "no_probe",
            workDir: armDir,
          });
        }
        records.push({
          arm,
          seed,
          candidate: res.chosen.candidate,
          allocatedCores: res.chosen.allocatedCores,
          searchAnswerPassed: res.chosen.answerPassed,
          cost: splitArmCosts(res),
          notes: res.notes,
          rawTrials: res.measured.map((m) => ({
            candidateId: m.candidate.candidateId,
            wallMs: m.wallMs,
            allocatedCores: m.allocatedCores,
            coreMs: m.costMs,
            answerPassed: m.answerPassed,
            disturbed: m.disturbed,
            isCheapProbe: m.isCheapProbe,
          })),
        });
      }
    }

    const primaryRecords = records.filter((r) => r.arm === M693_PRIMARY.shiyanArm);
    const lastPrimary = primaryRecords[primaryRecords.length - 1]!;

    // Pick the actual best free arm at N=100 (pre-confirmation) to confirm against
    const preFreeArms = BASELINE_ARMS.map((arm) => {
      const rows = records.filter((r) => r.arm === arm && r.searchAnswerPassed);
      const execCore = median(rows.map((r) => r.cost.executionCoreMs));
      const one = median(rows.map((r) => r.cost.searchCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs));
      return {
        arm,
        answerPassed: rows.length > 0,
        cost: separated(one, 0, 0, 0, 0, 0, 0, execCore, median(rows.map((r) => r.cost.executionWallMs))),
        lastCand: rows.at(-1)?.candidate ?? records.filter((r) => r.arm === arm).at(-1)!.candidate,
      };
    });
    const bestPreFree = pickBestFreeAtHorizon(preFreeArms, M693_PRIMARY.jobCount);
    const comparedFreeArm = bestPreFree?.arm ?? "EXPERT_SETUP";
    const comparedFreeCand = preFreeArms.find((f) => f.arm === comparedFreeArm)!.lastCand;

    let confirmation: M693ConfirmationResult | null = null;
    let confirmationError: string | null = null;
    try {
      confirmation = await confirmM693PairedCoreMs({
        workload,
        candidate: lastPrimary.candidate,
        baseline: comparedFreeCand,
        noiseFloorPct: aa.noiseFloorPct,
        pairs: M693_BUDGETS.confirmationPairs,
        seed: heldOutSeed + 500 + wi,
        workDir: path.join(wdir, "confirm-primary"),
      });
    } catch (err) {
      confirmationError = String(err);
    }

    const verificationCoreMs = confirmation?.verificationCoreMs ?? 0;
    const freshShiyanCoreMs = confirmation?.medianCandidateCoreMs ?? lastPrimary.cost.executionCoreMs;
    const freshShiyanWallMs = confirmation?.medianCandidateWallMs ?? lastPrimary.cost.executionWallMs;
    const freshFreeCoreMs = confirmation?.medianBaselineCoreMs ?? 0;
    const freshFreeWallMs = confirmation?.medianBaselineWallMs ?? 0;

    const horizonRows = M691_THRESHOLDS.jobCounts.map((jobs) => {
      const freeArms = BASELINE_ARMS.map((arm) => {
        const rows = records.filter((r) => r.arm === arm && r.searchAnswerPassed);
        const execCore = arm === comparedFreeArm && freshFreeCoreMs > 0
          ? freshFreeCoreMs
          : median(rows.map((r) => r.cost.executionCoreMs));
        const execWall = arm === comparedFreeArm && freshFreeWallMs > 0
          ? freshFreeWallMs
          : median(rows.map((r) => r.cost.executionWallMs));
        const one = median(rows.map((r) => r.cost.searchCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs));
        return {
          arm,
          answerPassed: rows.length > 0,
          cost: separated(one, 0, 0, 0, 0, 0, 0, execCore, execWall),
        };
      });
      const best = pickBestFreeAtHorizon(freeArms, jobs);
      const shiyanOne =
        median(primaryRecords.map((r) => r.cost.searchCoreMs + r.cost.lookupCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs)) +
        verificationCoreMs +
        M693_BUDGETS.experienceBuildCostCoreMs;
      const shiyanCost = separated(shiyanOne, 0, 0, 0, 0, 0, 0, freshShiyanCoreMs, freshShiyanWallMs);
      const shiyanTotal = totalAtJobs(shiyanCost, jobs);
      const freeTotal = best?.total ?? Number.POSITIVE_INFINITY;
      return {
        jobs,
        bestFreeArm: best?.arm ?? null,
        bestFreeTotal: freeTotal,
        shiyanTotal,
        savingPct: savingPct(shiyanTotal, freeTotal),
      };
    });

    const primary = horizonRows.find((h) => h.jobs === M693_PRIMARY.jobCount)!;
    const shiyanTotals = primaryRecords.map((r) =>
      totalAtJobs(
        separated(
          r.cost.searchCoreMs,
          0,
          r.cost.lookupCoreMs,
          0,
          r.cost.failedCoreMs,
          r.cost.discardedCoreMs,
          verificationCoreMs,
          freshShiyanCoreMs,
          freshShiyanWallMs,
        ),
        M693_PRIMARY.jobCount,
      ),
    );
    const bestFreeRecords = records.filter((r) => r.arm === primary.bestFreeArm && r.searchAnswerPassed);
    const freeTotals = bestFreeRecords.map((r) =>
      totalAtJobs(
        separated(
          r.cost.searchCoreMs,
          0,
          0,
          0,
          r.cost.failedCoreMs,
          r.cost.discardedCoreMs,
          0,
          primary.bestFreeArm === comparedFreeArm && freshFreeCoreMs > 0 ? freshFreeCoreMs : r.cost.executionCoreMs,
          primary.bestFreeArm === comparedFreeArm && freshFreeWallMs > 0 ? freshFreeWallMs : r.cost.executionWallMs,
        ),
        M693_PRIMARY.jobCount,
      ),
    );
    const shiyanCi = bootstrapMedianCi(shiyanTotals, heldOutSeed + wi);
    const freeCi = bootstrapMedianCi(freeTotals, heldOutSeed + wi + 9);
    const disjoint = shiyanCi.ciHigh < freeCi.ciLow;

    const shiyanFailed = primaryRecords.some((r) => !r.searchAnswerPassed) || confirmation?.answerCheckPassed === false;
    if (shiyanFailed) shiyanAnswerFailures += 1;

    const choseZeroSearchFree = Array.from(ZERO_SEARCH_FREE_ARMS).some(
      (arm) => records.filter((r) => r.arm === arm).at(-1)?.candidate.candidateId === lastPrimary.candidate.candidateId,
    );

    const label = labelM693Workload({
      aaFailed: !aa.ok,
      confirmation,
      confirmationError,
      shiyanAnswerFailed: shiyanFailed,
      choseZeroSearchFree,
      bestFreeArm: primary.bestFreeArm,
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
      choseExistingFreeToolResult: choseZeroSearchFree,
      shiyanFullCost: primary.shiyanTotal,
      bestFreeFullCost: primary.bestFreeTotal,
      noiseThresholdPct: Math.max(3, aa.noiseFloorPct),
    });

    const noProbeRecords = records.filter((r) => r.arm === "M693_SELECTOR_NO_PROBE");
    console.error(
      `  Verdict: ${label} | bestFree=${primary.bestFreeArm} (${primary.bestFreeTotal.toFixed(1)}) vs M693_SELECTOR (${primary.shiyanTotal.toFixed(1)}) | saving=${primary.savingPct.toFixed(2)}% | confirm=${confirmation?.verdict} | disjoint=${disjoint}`,
    );

    reports.push({
      workloadId: workload.workloadId,
      family: workload.family,
      aa,
      aaOk: aa.ok,
      noiseFloorPct: aa.noiseFloorPct,
      label,
      primary,
      horizons: horizonRows,
      comparedFreeArm,
      selectedCandidateId: lastPrimary.candidate.candidateId,
      comparedFreeCandidateId: comparedFreeCand.candidateId,
      breakEvenJobs: breakEvenJobs(
        separated(primary.shiyanTotal - M693_PRIMARY.jobCount * freshShiyanCoreMs, 0, 0, 0, 0, 0, 0, freshShiyanCoreMs, freshShiyanWallMs),
        separated(primary.bestFreeTotal - M693_PRIMARY.jobCount * (freshFreeCoreMs || 0), 0, 0, 0, 0, 0, 0, freshFreeCoreMs || 0, freshFreeWallMs || 0),
      ),
      shiyanCi,
      freeCi,
      disjointIntervals: disjoint,
      confirmation,
      confirmationError,
      commercial,
      choseZeroSearchFree,
      shiyanAnswerFailed: shiyanFailed,
      baselineAnswerFailures: records.filter((r) => (BASELINE_ARMS as readonly string[]).includes(r.arm) && !r.searchAnswerPassed).length,
      selectorMedianSearchCoreMs: median(primaryRecords.map((r) => r.cost.searchCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs)),
      noProbeMedianSearchCoreMs: median(noProbeRecords.map((r) => r.cost.searchCoreMs + r.cost.failedCoreMs + r.cost.discardedCoreMs)),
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

  const endLoadAvg = os.loadavg();
  const body = {
    milestone: M693_MILESTONE,
    protocolVersion: 1,
    decisionGrade: inconclusive === 0,
    evidenceLabel: PLANE_BOUNDARY.substrate,
    protocolSha256: M693_PROTOCOL_SHA256,
    codeCommit: frozenCodeCommit,
    frozenCode: frozenCodeCommit,
    freezeCommitTimeUtc,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterProtocolFreeze: true,
    excludedSeeds: M693_EXCLUDED_SEEDS,
    host: {
      ...hostFingerprint(),
      trialCores: corePlan.trialCores.length,
      harnessCores: corePlan.harnessCores.length,
      loadAvgStart: startLoadAvg.map((x) => Number(x.toFixed(2))),
      loadAvgEnd: endLoadAvg.map((x) => Number(x.toFixed(2))),
      sharedVmDisclosure:
        "Executed on a shared Linux KVM VM box, not an idle bare-metal host; M675 interference rules remained unmodified.",
    },
    costUnit: M693_BUDGETS.costUnit,
    primary: M693_PRIMARY,
    experienceBuildCostCoreMs: M693_BUDGETS.experienceBuildCostCoreMs,
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    billingWritesEnabled: false,
    honestyFooter: PLANE_HONESTY_FOOTER,
    shiyanAnswerFailures,
    inconclusiveCases: inconclusive,
    primaryWins,
    totalWorkloads: workloads.length,
    winRate,
    overallLabel: overall,
    governingAnswers: {
      betterThanBestFree: overall === "MEASURED_WIN",
      frontierWinQualified: overall === "MEASURED_WIN" && shiyanAnswerFailures === 0 && inconclusive === 0,
      proven: overall === "MEASURED_WIN" || overall === "MEASURED_NO_WIN",
    },
    workloads: reports,
    reproduceCommand: "bash hw/m686-intelligence-plane/run-m693.sh",
  };

  const runnerReceipt = { ...body, receiptSha256: sha256Canonical(body) };
  writeFileSync(
    path.join(process.cwd(), M693_RUNNER_RECEIPT_REL_PATH),
    JSON.stringify(runnerReceipt, null, 2) + "\n",
    "utf8",
  );
  writeFileSync(
    path.join(process.cwd(), M693_RECEIPT_REL_PATH),
    JSON.stringify(runnerReceipt, null, 2) + "\n",
    "utf8",
  );
  console.log(
    JSON.stringify(
      {
        heldOutSeed,
        codeCommit: frozenCodeCommit,
        overall,
        primaryWins,
        inconclusive,
        winRate,
        receiptSha256: runnerReceipt.receiptSha256,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
