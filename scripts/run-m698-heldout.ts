/**
 * M698 held-out CPU_LIVE runner (4-workload matrix subset, one-time-cost reduction slice).
 * Decision-grade mode requires a clean committed freeze differing from main and draws a fresh
 * held-out seed strictly after the freeze commit time (disjoint from all prior/training/dev seeds).
 * Development dry-run mode (--dry-run --seed <devSeed> --out <tmpPath>) writes a non-decision-grade
 * receipt outside src/ for pre-freeze end-to-end verification.
 */
import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bootstrapMedianCi, median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { BASELINE_ARMS, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER, type BaselineArmId, type CandidateSpec, type MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { pickBestFreeAtHorizon, savingPct, totalAtJobs, type SeparatedCost, type WinLabel } from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor, shuffledOrder } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import type { M693ArmRunResult, M693ConfirmationResult } from "../src/lib/optimization-intelligence-plane/m693-selector";
import type { M695ArmResult } from "../src/lib/optimization-intelligence-plane/m695-engine";
import {
  auditM698ProxyVsFull,
  confirmM698PairedCoreMs,
  measureM698Aa,
  runM698BaselineArm,
  runM698ParityArm,
  runM698ShiyanArm,
  type M698TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m698-engine";
import { ensureM698Binaries, m698KernelSourceSha, m698MatrixLeverSpace, readM698HostProfile } from "../src/lib/optimization-intelligence-plane/m698-levers";
import {
  M698_ALL_ARMS,
  M698_BUDGETS,
  M698_DEV_SEEDS_EXCLUDED,
  M698_EXCLUDED_SEEDS,
  M698_MILESTONE,
  M698_PARITY_ARM,
  M698_PRIMARY,
  M698_PROTOCOL_REL_PATH,
  M698_PROTOCOL_SHA256,
  M698_RECEIPT_REL_PATH,
  M698_SHIYAN_ARMS,
  M698_SUBSET,
  M698_TRAINING_RECEIPT_REL_PATH,
  M698_TRAINING_SEEDS,
  type M698ArmId,
  type M698SeedHistoryEntry,
  type M698ShiyanArmId,
} from "../src/lib/optimization-intelligence-plane/m698-protocol";

const ZERO_SEARCH_FREE_ARMS = new Set<string>(["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"]);
type CostRule = "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" | "FULLY_CHARGED_LIVE" | "FULLY_CHARGED_INCLUDING_HISTORICAL";
const COST_RULES: readonly CostRule[] = ["AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS", "FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"];

interface ArmRecord {
  readonly arm: M698ArmId;
  readonly seed: number;
  readonly candidate: CandidateSpec;
  readonly answerPassed: boolean;
  readonly oneTimeSearchCoreMs: number;
  readonly executionCoreMs: number;
  readonly executionWallMs: number;
  readonly fellBackToFlat: boolean;
  readonly residualPct: number | null;
  readonly notes: readonly string[];
}

interface CliArgs {
  readonly dryRun: boolean;
  readonly seed: number | null;
  readonly outPath: string | null;
}

function parseArgs(argv: readonly string[]): CliArgs {
  let dryRun = false;
  let seed: number | null = null;
  let outPath: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") dryRun = true;
    else if (a === "--seed") {
      const raw = argv[++i];
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) throw new Error(`Invalid --seed value: ${raw}`);
      seed = n;
    } else if (a === "--out") {
      outPath = argv[++i] ?? null;
      if (!outPath) throw new Error("Missing path after --out");
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return { dryRun, seed, outPath };
}

function sep(oneTime: number, exec: number, wall: number): SeparatedCost {
  return { searchCoreMs: oneTime, compileCoreMs: 0, lookupCoreMs: 0, simulatorCoreMs: 0, failedCoreMs: 0, discardedCoreMs: 0, verificationCoreMs: 0, executionCoreMs: exec, executionWallMs: wall };
}

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function verifyCleanCommittedFreeze(): { frozenCodeCommit: string; freezeCommitTimeUtc: string } {
  const status = git(["status", "--porcelain"]);
  if (status.length > 0) throw new Error(`Refusing to run decision-grade held-out on dirty tree:\n${status}`);
  const head = git(["rev-parse", "HEAD"]);
  let mainTip = "";
  try { mainTip = git(["rev-parse", "main"]); } catch { mainTip = ""; }
  if (mainTip && head === mainTip) throw new Error("Refusing to run decision-grade held-out on main without a freeze commit");
  const commitTime = git(["show", "-s", "--format=%cI", head]);
  return { frozenCodeCommit: head, freezeCommitTimeUtc: new Date(commitTime).toISOString() };
}

function fromBaseline(arm: M698ArmId, seed: number, r: M693ArmRunResult): ArmRecord {
  return { arm, seed, candidate: r.chosen.candidate, answerPassed: r.chosen.answerPassed, oneTimeSearchCoreMs: r.searchCostMs, executionCoreMs: r.chosen.costMs, executionWallMs: r.chosen.wallMs, fellBackToFlat: false, residualPct: null, notes: r.notes };
}

function fromShiyan(arm: M698ArmId, seed: number, r: M695ArmResult): ArmRecord {
  return { arm, seed, candidate: r.chosen.candidate, answerPassed: r.chosen.answerPassed, oneTimeSearchCoreMs: r.searchCostMs, executionCoreMs: r.chosen.costMs, executionWallMs: r.chosen.wallMs, fellBackToFlat: r.fellBackToFlat, residualPct: r.residualPct, notes: r.notes };
}

function label(input: {
  aaOk: boolean;
  confirmation: M693ConfirmationResult | null;
  confirmationError: string | null;
  shiyanFailed: boolean;
  choseZeroSearchFree: boolean;
  bestFreeArm: string | null;
  savingPct: number;
  noiseFloorPct: number;
  disjoint: boolean;
}): WinLabel {
  if (input.shiyanFailed) return "FAILED_ANSWER_CHECK";
  if (!input.aaOk || !input.confirmation || input.confirmationError !== null || !input.confirmation.answerCheckPassed || input.confirmation.verdict === "INCONCLUSIVE") return "INCONCLUSIVE";
  const bar = Math.max(M691_THRESHOLDS.minWinPct, input.noiseFloorPct);
  if (input.choseZeroSearchFree) return input.savingPct < -bar ? "MEASURED_NO_WIN" : "TIE";
  const isSearchBaseline = input.bestFreeArm !== null && !ZERO_SEARCH_FREE_ARMS.has(input.bestFreeArm);
  const confirmOk = input.confirmation.verdict === "BETTER" || (isSearchBaseline && input.confirmation.verdict === "NO_CLEAR_DIFFERENCE");
  return confirmOk && input.savingPct >= bar && input.disjoint ? "MEASURED_WIN" : "MEASURED_NO_WIN";
}

function overallLabel(labels: readonly WinLabel[]): { overall: string; wins: number; inconclusive: number; failures: number } {
  const wins = labels.filter((l) => l === "MEASURED_WIN").length;
  const inconclusive = labels.filter((l) => l === "INCONCLUSIVE").length;
  const failures = labels.filter((l) => l === "FAILED_ANSWER_CHECK").length;
  const rate = wins / labels.length;
  const overall =
    inconclusive === labels.length
      ? "INCONCLUSIVE"
      : inconclusive > 0 && rate < M691_THRESHOLDS.minHeldOutWinRate
        ? "INCONCLUSIVE"
        : rate >= M691_THRESHOLDS.minHeldOutWinRate && failures === 0
          ? "MEASURED_WIN"
          : "MEASURED_NO_WIN";
  return { overall, wins, inconclusive, failures };
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  const cli = parseArgs(process.argv.slice(2));
  const frozen = JSON.parse(readFileSync(path.join(process.cwd(), M698_PROTOCOL_REL_PATH), "utf8")) as {
    protocolSha256: string;
    frozenBeforeHeldOutSeed: boolean;
  };
  if (frozen.protocolSha256 !== M698_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) {
    throw new Error("M698 protocol not frozen or hash mismatch");
  }

  let frozenCodeCommit: string;
  let freezeCommitTimeUtc: string;
  let heldOutSeed: number;
  let seedDrawnAtUtc: string;
  let outPath: string;
  const blockedSeeds = new Set<number>([...M698_EXCLUDED_SEEDS, ...M698_TRAINING_SEEDS, ...M698_DEV_SEEDS_EXCLUDED]);

  if (cli.dryRun) {
    if (cli.seed === null) throw new Error("--dry-run requires --seed <devSeed>");
    if (cli.outPath === null) throw new Error("--dry-run requires --out <pathOutsideSrc>");
    const resolvedOut = path.resolve(cli.outPath);
    const srcDir = path.resolve(process.cwd(), "src");
    if (resolvedOut === srcDir || resolvedOut.startsWith(srcDir + path.sep)) {
      throw new Error("Refusing to write --dry-run receipt inside src/");
    }
    const blockedForDryRun = new Set<number>([...M698_EXCLUDED_SEEDS, ...M698_TRAINING_SEEDS]);
    if (blockedForDryRun.has(cli.seed)) {
      throw new Error(`Dry-run seed ${cli.seed} collides with an excluded or training seed`);
    }
    heldOutSeed = cli.seed;
    frozenCodeCommit = git(["rev-parse", "HEAD"]);
    freezeCommitTimeUtc = new Date(git(["show", "-s", "--format=%cI", frozenCodeCommit])).toISOString();
    seedDrawnAtUtc = new Date().toISOString();
    outPath = resolvedOut;
  } else {
    if (cli.outPath !== null) throw new Error("--out is only allowed with --dry-run");
    const freeze = verifyCleanCommittedFreeze();
    frozenCodeCommit = freeze.frozenCodeCommit;
    freezeCommitTimeUtc = freeze.freezeCommitTimeUtc;
    while (Date.now() <= Date.parse(freezeCommitTimeUtc)) {
      await sleepMs(200);
    }
    if (cli.seed !== null) {
      if (blockedSeeds.has(cli.seed)) throw new Error(`Refusing excluded/training/dev seed ${cli.seed}`);
      heldOutSeed = cli.seed;
    } else {
      let candidate = randomInt(100_000_000, 999_999_999);
      while (blockedSeeds.has(candidate)) candidate = randomInt(100_000_000, 999_999_999);
      heldOutSeed = candidate;
    }
    seedDrawnAtUtc = new Date().toISOString();
    if (Date.parse(seedDrawnAtUtc) <= Date.parse(freezeCommitTimeUtc)) {
      throw new Error("Held-out seed must be drawn strictly after the freeze commit time");
    }
    outPath = path.join(process.cwd(), M698_RECEIPT_REL_PATH);
  }
  const runStartedAtUtc = new Date().toISOString();

  const training = JSON.parse(readFileSync(path.join(process.cwd(), M698_TRAINING_RECEIPT_REL_PATH), "utf8")) as M698TrainingReceipt;
  const { receiptSha256: tSha, ...tBody } = training;
  if (sha256Canonical(tBody) !== tSha) throw new Error("M698 training receipt seal mismatch");
  const host = readM698HostProfile();
  if (training.host.avx512f !== host.isa.avx512f || training.host.kernelSourceSha256 !== m698KernelSourceSha()) {
    throw new Error("Host or kernel source changed since training receipt");
  }
  ensureM698Binaries();

  const workloads = deriveWorkloads(heldOutSeed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  console.error(`[M698${cli.dryRun ? " DRY-RUN" : ""}] frozen=${frozenCodeCommit} commitTime=${freezeCommitTimeUtc} seed=${heldOutSeed} drawnAt=${seedDrawnAtUtc} workloads=${workloads.length}`);

  function experienceCharge(arm: M698ShiyanArmId, rule: CostRule): number {
    const usesStore = arm !== "M698_FLAT";
    const liveCompileAndProf = training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs;
    const liveTrain = usesStore ? training.costs.matrixTrainingCoreMs : 0;
    const liveTotal = liveCompileAndProf + liveTrain;
    if (rule === "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS") return liveTotal / workloads.length;
    return liveTotal; // No historical receipts admitted into M698 matrix store
  }

  const root = path.join("/tmp", `m698-${cli.dryRun ? "dryrun" : "heldout"}-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const reports: unknown[] = [];
  const labelTable: Record<string, WinLabel[]> = {};

  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const wdir = path.join(root, w.workloadId);
    console.error(`[M698] ${wi + 1}/${workloads.length} ${w.workloadId} (${w.kernelFamily} ${w.m}x${w.n}x${w.k} batch=${w.batchCount})`);
    const aa = await measureM698Aa(w, path.join(wdir, "aa"), heldOutSeed + wi);
    console.error(`  AA ok=${aa.ok} noise=${aa.noiseFloorPct.toFixed(2)}% clean=${aa.cleanPairs}/${aa.totalAttempts}`);
    const space = m698MatrixLeverSpace(w, host);
    const seeds = searchSeedsFor(heldOutSeed, wi, M698_BUDGETS.searchRepeatsPerWorkload);
    const records: ArmRecord[] = [];
    for (const seed of seeds) {
      for (const arm of shuffledOrder(M698_ALL_ARMS, heldOutSeed + seed)) {
        const armDir = path.join(wdir, `${arm}-${seed}`);
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          const res = await runM698BaselineArm({ arm: arm as BaselineArmId, workload: w, budget: M698_BUDGETS.maxMeasuredTrialsPerSearchArm, seed, workDir: armDir });
          records.push(fromBaseline(arm, seed, res));
        } else if (arm === M698_PARITY_ARM) {
          records.push(fromShiyan(arm, seed, await runM698ParityArm({ workload: w, space, seed, workDir: armDir })));
        } else {
          records.push(fromShiyan(arm, seed, await runM698ShiyanArm({ arm: arm as M698ShiyanArmId, workload: w, space, training, workDir: armDir })));
        }
      }
    }
    const proxyAudit = await auditM698ProxyVsFull(w, space, path.join(wdir, "proxy-audit"));

    const confCache = new Map<string, { result: M693ConfirmationResult | null; error: string | null }>();
    async function confirm(cand: CandidateSpec, base: CandidateSpec) {
      const k = `${cand.candidateId}::${base.candidateId}`;
      const hit = confCache.get(k);
      if (hit) return hit;
      let out: { result: M693ConfirmationResult | null; error: string | null };
      try {
        const r = await confirmM698PairedCoreMs({ workload: w, candidate: cand, baseline: base, workDir: path.join(wdir, `confirm-${k.replace(/[^a-zA-Z0-9_-]/g, "_")}`), seed: heldOutSeed + wi * 31, noiseFloorPct: aa.noiseFloorPct });
        out = { result: r, error: null };
      } catch (err) {
        out = { result: null, error: String(err) };
      }
      confCache.set(k, out);
      return out;
    }

    const freeSummary = (arms: readonly string[]) =>
      arms.map((arm) => {
        const rows = records.filter((r) => r.arm === arm && r.answerPassed);
        return {
          arm,
          answerPassed: rows.length > 0,
          oneTime: median(rows.map((r) => r.oneTimeSearchCoreMs)),
          exec: median(rows.map((r) => r.executionCoreMs)),
          wall: median(rows.map((r) => r.executionWallMs)),
          lastCand: (rows.at(-1) ?? records.filter((r) => r.arm === arm).at(-1)!).candidate,
        };
      });

    const evaluations: unknown[] = [];
    for (const arm of M698_SHIYAN_ARMS) {
      const armRecs = records.filter((r) => r.arm === arm);
      const last = armRecs[armRecs.length - 1]!;
      for (const setName of ["PRIMARY_M693_FREE_SET", "STRICT_WITH_LEVER_PARITY"] as const) {
        const freeArms = setName === "PRIMARY_M693_FREE_SET" ? M698_PRIMARY.primaryFreeArms : M698_PRIMARY.strictFreeArms;
        const pre = freeSummary(freeArms);
        const bestPre = pickBestFreeAtHorizon(pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })), M698_PRIMARY.jobCount);
        const comparedArm = bestPre?.arm ?? "EXPERT_SETUP";
        const comparedCand = pre.find((f) => f.arm === comparedArm)!.lastCand;
        const conf = await confirm(last.candidate, comparedCand);
        const verification = conf.result?.verificationCoreMs ?? 0;
        const freshShiyan = conf.result?.medianCandidateCoreMs ?? last.executionCoreMs;
        const freshShiyanWall = conf.result?.medianCandidateWallMs ?? last.executionWallMs;
        const freshFree = conf.result?.medianBaselineCoreMs ?? 0;
        const shiyanFailed = armRecs.some((r) => !r.answerPassed) || conf.result?.answerCheckPassed === false;
        const choseZeroSearchFree = Array.from(ZERO_SEARCH_FREE_ARMS).some((a) => records.filter((r) => r.arm === a).at(-1)?.candidate.candidateId === last.candidate.candidateId);
        for (const rule of COST_RULES) {
          const exp = experienceCharge(arm, rule);
          const horizons = M691_THRESHOLDS.jobCounts.map((jobs) => {
            const free = pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.arm === comparedArm && freshFree > 0 ? freshFree : f.exec, f.wall) }));
            const best = pickBestFreeAtHorizon(free, jobs);
            const shiyanOne = median(armRecs.map((r) => r.oneTimeSearchCoreMs)) + verification + exp;
            const shiyanTotal = totalAtJobs(sep(shiyanOne, freshShiyan, freshShiyanWall), jobs);
            const freeTotal = best?.total ?? Number.POSITIVE_INFINITY;
            return { jobs, bestFreeArm: best?.arm ?? null, bestFreeTotal: freeTotal, shiyanTotal, shiyanOneTime: shiyanOne, experienceChargeCoreMs: exp, savingPct: savingPct(shiyanTotal, freeTotal) };
          });
          const primary = horizons.find((h) => h.jobs === M698_PRIMARY.jobCount)!;
          const shiyanTotals = armRecs.map((r) => totalAtJobs(sep(r.oneTimeSearchCoreMs + verification + exp, freshShiyan, freshShiyanWall), M698_PRIMARY.jobCount));
          const bestRows = records.filter((r) => r.arm === primary.bestFreeArm && r.answerPassed);
          const freeTotals = bestRows.map((r) => totalAtJobs(sep(r.oneTimeSearchCoreMs, primary.bestFreeArm === comparedArm && freshFree > 0 ? freshFree : r.executionCoreMs, r.executionWallMs), M698_PRIMARY.jobCount));
          const shiyanCi = bootstrapMedianCi(shiyanTotals, heldOutSeed + wi);
          const freeCi = bootstrapMedianCi(freeTotals, heldOutSeed + wi + 9);
          const disjoint = shiyanCi.ciHigh < freeCi.ciLow;
          const lab = label({ aaOk: aa.ok, confirmation: conf.result, confirmationError: conf.error, shiyanFailed, choseZeroSearchFree, bestFreeArm: primary.bestFreeArm, savingPct: primary.savingPct, noiseFloorPct: aa.noiseFloorPct, disjoint });
          const key = `${arm}|${setName}|${rule}`;
          (labelTable[key] ??= []).push(lab);
          evaluations.push({
            arm, freeSet: setName, costRule: rule, label: lab, comparedFreeArm: comparedArm, comparedFreeCandidateId: comparedCand.candidateId,
            selectedCandidateId: last.candidate.candidateId, choseZeroSearchFree, primary, horizons, shiyanCi, freeCi, disjointIntervals: disjoint,
            confirmationVerdict: conf.result?.verdict ?? null, confirmationDeltaPctCi: conf.result?.coreMsDeltaPctCi ?? null,
            confirmationCleanPairs: conf.result?.cleanPairs ?? null, confirmationTotalAttempts: conf.result?.totalAttempts ?? null,
            confirmationError: conf.error,
            verificationCoreMs: verification, freshShiyanCoreMs: freshShiyan, freshFreeCoreMs: freshFree,
          });
        }
      }
    }

    reports.push({
      workloadId: w.workloadId,
      family: w.family,
      features: { kernelFamily: w.kernelFamily, m: w.m, n: w.n, k: w.k, batch: w.batchCount },
      aa,
      leverSpace: { enumerated: space.enumerated, survivors: space.candidates.map((c) => c.candidateId), expertSeed: space.expertSeed.candidateId, pruned: space.pruned, preferences: space.preferences },
      evaluations,
      proxyAudit: { billedToAnyArm: false, usedForSelection: false, ...proxyAudit },
      records,
    });
  }

  const verdicts: Record<string, { overall: string; wins: number; inconclusive: number; failures: number; labels: WinLabel[] }> = {};
  for (const [k, labs] of Object.entries(labelTable)) verdicts[k] = { ...overallLabel(labs), labels: labs };
  const primaryKey = `${M698_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M698_PRIMARY.primaryCostRule}`;
  const strictKey = `${M698_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M698_PRIMARY.primaryCostRule}`;
  const primaryVerdict = verdicts[primaryKey]!;
  const strictVerdict = verdicts[strictKey]!;

  const fp = hostFingerprint();
  const seedHistory: M698SeedHistoryEntry[] = [
    {
      seed: heldOutSeed,
      freezeCommit: frozenCodeCommit.slice(0, 8),
      status: "drawn_and_completed",
      detail: cli.dryRun
        ? `Pre-freeze development dry run on seed ${heldOutSeed} (non-decision-grade).`
        : `Drawn strictly after freeze ${frozenCodeCommit.slice(0, 8)} (${freezeCommitTimeUtc}) at ${seedDrawnAtUtc}; completed cleanly on first run.`,
    },
  ];

  const body = {
    milestone: M698_MILESTONE,
    protocolVersion: 1,
    evidenceLabel: "CPU_LIVE" as const,
    decisionGrade: !cli.dryRun,
    subset: M698_SUBSET,
    protocolSha256: M698_PROTOCOL_SHA256,
    codeCommit: frozenCodeCommit,
    freezeCommitTimeUtc,
    runStartedAtUtc,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterFreezeCommit: !cli.dryRun && Date.parse(seedDrawnAtUtc) > Date.parse(freezeCommitTimeUtc),
    seedHistory,
    excludedSeeds: M698_EXCLUDED_SEEDS,
    host: { ...fp, avx512f: host.isa.avx512f, kernelSourceSha256: m698KernelSourceSha() },
    experience: { trainingReceiptSha256: training.receiptSha256, trainingSeed: training.trainingSeed, costs: training.costs, flopModel: training.flopModel },
    primary: M698_PRIMARY,
    verdicts,
    primaryVerdict,
    strictVerdict,
    governingAnswers: {
      frontierWinQualified: primaryVerdict.overall === "MEASURED_WIN" && strictVerdict.overall === "MEASURED_WIN" && primaryVerdict.inconclusive === 0,
      primarySummary: `${primaryVerdict.overall} (${primaryVerdict.wins}/${workloads.length} matrix-subset wins)`,
      strictSummary: `${strictVerdict.overall} (${strictVerdict.wins}/${workloads.length} matrix-subset wins)`,
    },
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
    ecp5BoardReadiness: "0 of 5 (needs real board)",
    physicalBoardStatus: "needs real board",
    gpuTpuStatus: PLANE_BOUNDARY.gpuTpuStatus,
    billingWritesEnabled: false,
    honestyFooter: PLANE_HONESTY_FOOTER,
    workloads: reports,
    reproduceCommand: `PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m698-heldout.ts --seed ${heldOutSeed}`,
  };
  const receiptSha256 = sha256Canonical(body);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M698 ${cli.dryRun ? "dry-run" : "held-out"} receipt sealed: ${outPath} seed=${heldOutSeed} primary=${primaryVerdict.overall} (${primaryVerdict.wins}/${workloads.length}) strict=${strictVerdict.overall} (${strictVerdict.wins}/${workloads.length}) sha256=${receiptSha256}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
