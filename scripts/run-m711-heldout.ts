/**
 * M711 held-out CPU_LIVE runner (4-workload matrix subset: honest joint search+execution intervals,
 * single confirmation, compact single-function MR=8 kernel, 12-pair A/A hygiene, conservative payback gate).
 */
import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { median } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { BASELINE_ARMS, M691_THRESHOLDS, PLANE_BOUNDARY, PLANE_HONESTY_FOOTER, type BaselineArmId, type CandidateSpec, type MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { expertCandidate, hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { pickBestFreeAtHorizon, savingPct, totalAtJobs, type SeparatedCost, type WinLabel } from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor, shuffledOrder } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import type { M693ArmRunResult } from "../src/lib/optimization-intelligence-plane/m693-selector";
import type { M695ArmResult } from "../src/lib/optimization-intelligence-plane/m695-engine";
import {
  evaluateM711PaybackController,
  extractM711GateInputs,
  getM711VerifiedExperienceStore,
  resolveNonNaiveFallback,
} from "../src/lib/optimization-intelligence-plane/m711-decision-core";
import {
  auditM711ProxyVsFull,
  confirmM711PairedWithSearchReuse,
  honestTotalCostBootstrapCi,
  measureM711Aa,
  runM711BaselineArm,
  runM711ParityArm,
  runM711ShiyanArm,
  type M711PairedSearchSample,
  type M711SequentialConfirmationResult,
  type M711TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m711-engine";
import { ensureM711Binaries, m711ExecutionKey, m711KernelSourceSha, m711MatrixLeverSpace, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  M711_ALL_ARMS,
  M711_BUDGETS,
  M711_PROTOCOL_V2_1,
  M711_DEV_SEEDS_EXCLUDED,
  M711_EXCLUDED_SEEDS,
  M711_MILESTONE,
  M711_PARITY_ARM,
  M711_PRIMARY,
  M711_PROTOCOL_REL_PATH,
  M711_PROTOCOL_SHA256,
  M711_RECEIPT_REL_PATH,
  M711_REPORTING_HORIZONS,
  M711_SHIYAN_ARMS,
  M711_SUBSET,
  M711_TRAINING_RECEIPT_REL_PATH,
  M711_TRAINING_SEEDS,
  type M711ArmId,
  type M711SeedHistoryEntry,
  type M711ShiyanArmId,
} from "../src/lib/optimization-intelligence-plane/m711-protocol";

const ZERO_SEARCH_FREE_ARMS = new Set<string>(["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"]);
type CostRule = "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" | "FULLY_CHARGED_LIVE" | "FULLY_CHARGED_INCLUDING_HISTORICAL";
const COST_RULES: readonly CostRule[] = ["AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS", "FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"];

interface ArmRecord {
  readonly arm: M711ArmId;
  readonly seed: number;
  readonly candidate: CandidateSpec;
  readonly answerPassed: boolean;
  readonly oneTimeSearchCoreMs: number;
  readonly executionCoreMs: number;
  readonly executionWallMs: number;
  readonly fellBackToFlat: boolean;
  readonly residualPct: number | null;
  readonly notes: readonly string[];
  readonly pairedSearchSample?: M711PairedSearchSample;
}

interface CliArgs {
  readonly dryRun: boolean;
  readonly seed: number | null;
  readonly outPath: string | null;
  readonly maxWorkloads: number | null;
}

function parseArgs(argv: readonly string[]): CliArgs {
  let dryRun = false;
  let seed: number | null = null;
  let outPath: string | null = null;
  let maxWorkloads: number | null = null;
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
    } else if (a === "--max-workloads") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n <= 0) throw new Error("Invalid --max-workloads");
      maxWorkloads = n;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return { dryRun, seed, outPath, maxWorkloads };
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

function fromBaseline(arm: M711ArmId, seed: number, r: M693ArmRunResult): ArmRecord {
  return { arm, seed, candidate: r.chosen.candidate, answerPassed: r.chosen.answerPassed, oneTimeSearchCoreMs: r.searchCostMs, executionCoreMs: r.chosen.costMs, executionWallMs: r.chosen.wallMs, fellBackToFlat: false, residualPct: null, notes: r.notes };
}

function fromShiyan(arm: M711ArmId, seed: number, r: M695ArmResult & { readonly pairedSearchSample?: M711PairedSearchSample }): ArmRecord {
  return { arm, seed, candidate: r.chosen.candidate, answerPassed: r.chosen.answerPassed, oneTimeSearchCoreMs: r.searchCostMs, executionCoreMs: r.chosen.costMs, executionWallMs: r.chosen.wallMs, fellBackToFlat: r.fellBackToFlat, residualPct: r.residualPct, notes: r.notes, pairedSearchSample: r.pairedSearchSample };
}

function label(input: {
  aaOk: boolean;
  confirmation: M711SequentialConfirmationResult | null;
  confirmationError: string | null;
  confirmationSkippedByPaybackGate: boolean;
  shiyanFailed: boolean;
  choseZeroSearchFree: boolean;
  savingPct: number;
  noiseFloorPct: number;
  disjoint: boolean;
}): WinLabel {
  if (input.shiyanFailed) return "FAILED_ANSWER_CHECK";
  if (input.confirmationSkippedByPaybackGate) return "MEASURED_NO_WIN";
  if (!input.aaOk || !input.confirmation || input.confirmationError !== null || !input.confirmation.answerCheckPassed || input.confirmation.verdict === "INCONCLUSIVE") return "INCONCLUSIVE";
  const bar = Math.max(M691_THRESHOLDS.minWinPct, input.noiseFloorPct);
  if (input.choseZeroSearchFree) return input.savingPct < -bar ? "MEASURED_NO_WIN" : "TIE";
  // M711 strict rule: honest intervals must be disjoint AND confirmation must be BETTER.
  return input.confirmation.verdict === "BETTER" && input.savingPct >= bar && input.disjoint ? "MEASURED_WIN" : "MEASURED_NO_WIN";
}

function overallLabel(labs: readonly WinLabel[]): { overall: WinLabel; wins: number; inconclusive: number; failures: number } {
  const failures = labs.filter((l) => l === "FAILED_ANSWER_CHECK").length;
  const inconclusive = labs.filter((l) => l === "INCONCLUSIVE").length;
  const wins = labs.filter((l) => l === "MEASURED_WIN").length;
  if (failures > 0) return { overall: "FAILED_ANSWER_CHECK", wins, inconclusive, failures };
  if (inconclusive > 0) return { overall: "INCONCLUSIVE", wins, inconclusive, failures };
  return { overall: wins / labs.length >= M691_THRESHOLDS.minHeldOutWinRate ? "MEASURED_WIN" : "MEASURED_NO_WIN", wins, inconclusive, failures };
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  // Hard pre-freeze gate in code: refuse to run any held-out seed unless Protocol v2 A/A calibration passed <= 5%.
  const aaCalPath = path.join(process.cwd(), M711_PROTOCOL_V2_1.aaCalibrationReceiptRelPath);
  const aaCal = JSON.parse(readFileSync(aaCalPath, "utf8")) as {
    passed: boolean;
    falseWins: number;
    totalChecks: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
  };
  if (!aaCal.passed || aaCal.falseWinRatePct > M711_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct) {
    throw new Error(
      "M711_AA_CALIBRATION_GATE_FAILED: refusing to run held-out benchmark (" +
        aaCal.falseWins + "/" + aaCal.totalChecks + " = " + aaCal.falseWinRatePct +
        "%, CP95 upper=" + aaCal.clopperPearsonUpper95Pct + "%, bound <= " +
        M711_PROTOCOL_V2_1.aaCalibrationMaxFalseWinRatePct + "%)"
    );
  }
  const devCompPath = path.join(process.cwd(), "docs/m711-dev-comparison.json");
  const devComp = JSON.parse(readFileSync(devCompPath, "utf8")) as { freezeGate: { passed: boolean; beatsM706AsIntended: boolean; regressionWithinBound: boolean; v21MeetsGate: boolean } };
  if (!devComp.freezeGate.passed) {
    throw new Error(
      "M711_FREEZE_GATE_FAILED: refusing to run held-out benchmark (" + JSON.stringify(devComp.freezeGate) + ")"
    );
  }
  const cli = parseArgs(process.argv.slice(2));
  const proto = JSON.parse(readFileSync(path.join(process.cwd(), M711_PROTOCOL_REL_PATH), "utf8")) as { protocolSha256: string };
  if (proto.protocolSha256 !== M711_PROTOCOL_SHA256) throw new Error("M711 protocol sha mismatch");

  const blockedSeeds = new Set<number>([...M711_EXCLUDED_SEEDS, ...M711_TRAINING_SEEDS, ...M711_DEV_SEEDS_EXCLUDED]);

  let frozenCodeCommit: string;
  let freezeCommitTimeUtc: string;
  let heldOutSeed: number;
  let seedDrawnAtUtc: string;
  let outPath: string;

  if (cli.dryRun) {
    if (cli.seed === null) throw new Error("--dry-run requires an explicit dev --seed");
    if (cli.outPath === null) throw new Error("--dry-run requires an explicit --out path outside src/");
    const resolvedOut = path.resolve(cli.outPath);
    const srcDir = path.resolve(process.cwd(), "src");
    if (resolvedOut === srcDir || resolvedOut.startsWith(srcDir + path.sep)) {
      throw new Error("Refusing to write --dry-run receipt inside src/");
    }
    const blockedForDryRun = new Set<number>([...M711_EXCLUDED_SEEDS, ...M711_TRAINING_SEEDS]);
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
    outPath = path.join(process.cwd(), M711_RECEIPT_REL_PATH);
  }
  const runStartedAtUtc = new Date().toISOString();

  const training = JSON.parse(readFileSync(path.join(process.cwd(), M711_TRAINING_RECEIPT_REL_PATH), "utf8")) as M711TrainingReceipt;
  const { receiptSha256: tSha, ...tBody } = training;
  if (sha256Canonical(tBody) !== tSha) throw new Error("M711 training receipt seal mismatch");
  const host = readM711HostProfile();
  if (training.host.avx512f !== host.isa.avx512f || training.host.kernelSourceSha256 !== m711KernelSourceSha()) {
    throw new Error("Host or kernel source changed since training receipt");
  }
  ensureM711Binaries();

  const allW = deriveWorkloads(heldOutSeed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const workloads = cli.maxWorkloads ? allW.slice(0, cli.maxWorkloads) : allW;
  console.error(`[M711${cli.dryRun ? " DRY-RUN" : ""}] frozen=${frozenCodeCommit} commitTime=${freezeCommitTimeUtc} seed=${heldOutSeed} drawnAt=${seedDrawnAtUtc} workloads=${workloads.length}`);

  function experienceCharge(arm: M711ShiyanArmId, rule: CostRule): number {
    const usesStore = arm !== "M711_FLAT";
    const liveCompileAndProf = training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs;
    const liveTrain = usesStore ? training.costs.matrixTrainingCoreMs : 0;
    const liveTotal = liveCompileAndProf + liveTrain;
    if (rule === "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS") return liveTotal / workloads.length;
    return liveTotal;
  }

  const root = path.join("/tmp", `m711-${cli.dryRun ? "dryrun" : "heldout"}-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const reports: unknown[] = [];
  const labelTable: Record<string, WinLabel[]> = {};
  const secondary1000LabelTable: Record<string, WinLabel[]> = {};

  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const wdir = path.join(root, w.workloadId);
    console.error(`[M711] ${wi + 1}/${workloads.length} ${w.workloadId} (${w.kernelFamily} ${w.m}x${w.n}x${w.k} batch=${w.batchCount})`);
    const aa = await measureM711Aa(w, path.join(wdir, "aa"), heldOutSeed + wi);
    console.error(`  AA ok=${aa.ok} noise=${aa.noiseFloorPct.toFixed(2)}% clean=${aa.cleanPairs}/${aa.totalAttempts}`);
    const space = m711MatrixLeverSpace(w, host);
    const seeds = searchSeedsFor(heldOutSeed, wi, M711_BUDGETS.searchRepeatsPerWorkload);
    const records: ArmRecord[] = [];
    for (const seed of seeds) {
      for (const arm of shuffledOrder(M711_ALL_ARMS, heldOutSeed + seed)) {
        const armDir = path.join(wdir, `${arm}-${seed}`);
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          const res = await runM711BaselineArm({ arm: arm as BaselineArmId, workload: w, budget: M711_BUDGETS.maxMeasuredTrialsPerSearchArm, seed, workDir: armDir });
          records.push(fromBaseline(arm, seed, res));
        } else if (arm === M711_PARITY_ARM) {
          records.push(fromShiyan(arm, seed, await runM711ParityArm({ workload: w, space, seed, workDir: armDir })));
        } else {
          records.push(fromShiyan(arm, seed, await runM711ShiyanArm({ arm: arm as M711ShiyanArmId, workload: w, space, training, workDir: armDir, pairSeed: seed })));
        }
      }
    }
    const proxyAudit = await auditM711ProxyVsFull(w, space, path.join(wdir, "proxy-audit"));

    // Cache confirmations by exact execution key pair (binary::backend) so identical backends share paired measurements.
    const confCache = new Map<string, { result: M711SequentialConfirmationResult | null; error: string | null }>();
    async function confirm(cand: CandidateSpec, base: CandidateSpec, nonConfirmOneTimeCoreMs: number, pairedSearchSamples?: readonly M711PairedSearchSample[]) {
      const k = `${m711ExecutionKey(cand)}::${m711ExecutionKey(base)}`;
      const hit = confCache.get(k);
      if (hit) return hit;
      let out: { result: M711SequentialConfirmationResult | null; error: string | null };
      try {
        const r = await confirmM711PairedWithSearchReuse({
          workload: w,
          candidate: cand,
          baseline: base,
          workDir: path.join(wdir, `confirm-${cand.candidateId}-${base.candidateId}`.replace(/[^a-zA-Z0-9_-]/g, "_")),
          seed: heldOutSeed + wi * 31,
          noiseFloorPct: aa.noiseFloorPct,
          nonConfirmOneTimeCoreMs,
          pairedSearchSamples,
        });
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
        const lastCand = (rows.at(-1) ?? records.filter((r) => r.arm === arm).at(-1)!).candidate;
        return {
          arm,
          answerPassed: rows.length > 0,
          oneTime: median(rows.map((r) => r.oneTimeSearchCoreMs)),
          exec: median(rows.map((r) => r.executionCoreMs)),
          wall: median(rows.map((r) => r.executionWallMs)),
          lastCand,
          execKey: m711ExecutionKey(lastCand),
        };
      });



    const evaluations: unknown[] = [];
    for (const arm of M711_SHIYAN_ARMS) {
      const armRecs = records.filter((r) => r.arm === arm);
      const last = armRecs[armRecs.length - 1]!;
      const medianSearchMs = median(armRecs.map((r) => r.oneTimeSearchCoreMs));
      const amortizedExpMs = experienceCharge(arm, "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS");
      const extracted = extractM711GateInputs(
        armRecs.map((r) => ({
          searchCostMs: r.oneTimeSearchCoreMs,
          candidate: r.candidate,
          pairedSearchSample: r.pairedSearchSample,
        })),
        w.workloadId + ":" + arm,
      );
      const paybackGate = evaluateM711PaybackController({
        extracted,
        amortizedExperienceCoreMs: amortizedExpMs,
        canReusePairedSearchForStage1: true,
        noiseFloorPct: aa.noiseFloorPct,
        workload: w,
        bestFreeCandidate: expertCandidate(w),
      });

      for (const setName of ["PRIMARY_M693_FREE_SET", "STRICT_WITH_LEVER_PARITY"] as const) {
        const freeArms = setName === "PRIMARY_M693_FREE_SET" ? M711_PRIMARY.primaryFreeArms : M711_PRIMARY.strictFreeArms;
        const pre = freeSummary(freeArms);
        const bestPre = pickBestFreeAtHorizon(pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })), M711_PRIMARY.jobCount);
        const comparedArm = bestPre?.arm ?? "EXPERT_SETUP";
        const rawComparedCand = pre.find((f) => f.arm === comparedArm)!.lastCand;
        const safeFallbackCand = resolveNonNaiveFallback(w, rawComparedCand);
        const safeFallbackArm = safeFallbackCand.candidateId === rawComparedCand.candidateId ? comparedArm : "EXPERT_SETUP";
        const comparedKey = m711ExecutionKey(safeFallbackCand);
        const expertKey = m711ExecutionKey(expertCandidate(w));
        const canReuseSearch = comparedKey === expertKey;

        const directDeployed = paybackGate.action === "DIRECT_DEPLOY";
        const confirmationSkippedByPaybackGate = paybackGate.triggered;
        const conf = (confirmationSkippedByPaybackGate || directDeployed)
          ? { result: null, error: null }
          : await confirm(extracted.candidate, safeFallbackCand, medianSearchMs + amortizedExpMs, canReuseSearch ? extracted.validPairedSamples : undefined);
        const verification = conf.result?.verificationCoreMs ?? 0;

        // Same-backend paired equivalence for the single confirmed baseline only.
        const pairedFreeByKey = new Map<string, { readonly median: number; readonly samples: readonly number[] }>();
        if (conf.result && conf.result.medianBaselineCoreMs > 0 && Number.isFinite(conf.result.medianBaselineCoreMs) && conf.result.cleanBaseCoreMs.length > 0) {
          pairedFreeByKey.set(comparedKey, { median: conf.result.medianBaselineCoreMs, samples: conf.result.cleanBaseCoreMs });
        } else if (directDeployed && canReuseSearch && extracted.validPairedSamples.length >= 4) {
          const baseSamples = extracted.validPairedSamples.map((p) => p.baseCoreMs);
          pairedFreeByKey.set(comparedKey, { median: median(baseSamples), samples: baseSamples });
        }

        const perJobRegressedInConfirm =
          !confirmationSkippedByPaybackGate &&
          !directDeployed &&
          conf.result !== null &&
          !(conf.result.answerCheckPassed && conf.result.medianCandidateCoreMs < conf.result.medianBaselineCoreMs);
        const keptFallback = confirmationSkippedByPaybackGate || perJobRegressedInConfirm;
        const selectedCand = keptFallback ? safeFallbackCand : extracted.candidate;
        const fallbackRows = records.filter((r) => r.arm === safeFallbackArm && r.answerPassed);
        const fallbackEntry = pre.find((f) => f.arm === safeFallbackArm)!;
        const fallbackPaired = pairedFreeByKey.get(comparedKey);
        const freshShiyan = keptFallback
          ? (fallbackPaired?.median ?? fallbackEntry.exec)
          : (conf.result?.medianCandidateCoreMs ?? extracted.candidateOnlyMedianCoreMs);
        const freshShiyanWall = keptFallback
          ? fallbackEntry.wall
          : (conf.result?.medianCandidateWallMs ?? last.executionWallMs);
        const freshShiyanSamples = keptFallback
          ? (fallbackPaired ? fallbackPaired.samples : fallbackRows.map((r) => r.executionCoreMs))
          : (conf.result && conf.result.cleanCandCoreMs.length > 0 ? conf.result.cleanCandCoreMs : extracted.validPairedSamples.map((p) => p.candCoreMs));
        const freshFree = conf.result?.medianBaselineCoreMs ?? 0;
        const shiyanFailed = armRecs.some((r) => !r.answerPassed) || conf.result?.answerCheckPassed === false;
        const choseZeroSearchFree = Array.from(ZERO_SEARCH_FREE_ARMS).some(
          (a) => records.filter((r) => r.arm === a).at(-1)?.candidate.candidateId === selectedCand.candidateId,
        );

        for (const rule of COST_RULES) {
          const exp = experienceCharge(arm, rule);
          const horizons = M711_REPORTING_HORIZONS.map((jobs) => {
            const free = pre.map((f) => ({
              arm: f.arm,
              answerPassed: f.answerPassed,
              cost: sep(f.oneTime, pairedFreeByKey.get(f.execKey)?.median ?? f.exec, f.wall),
            }));
            const best = pickBestFreeAtHorizon(free, jobs);
            const shiyanOne = medianSearchMs + verification + exp;
            const shiyanTotal = totalAtJobs(sep(shiyanOne, freshShiyan, freshShiyanWall), jobs);
            const freeTotal = best?.total ?? Number.POSITIVE_INFINITY;
            return { jobs, bestFreeArm: best?.arm ?? null, bestFreeTotal: freeTotal, shiyanTotal, shiyanOneTime: shiyanOne, experienceChargeCoreMs: exp, savingPct: savingPct(shiyanTotal, freeTotal) };
          });
          const primary = horizons.find((h) => h.jobs === M711_PRIMARY.jobCount)!;
          const secondary1000 = horizons.find((h) => h.jobs === M711_PRIMARY.secondaryCustomerHorizonJobCount)!;

          // Required Integrity Fix: Honest total-cost bootstrap CIs resampling BOTH search AND execution samples identically.
          const shiyanSearchSamples = armRecs.map((r) => r.oneTimeSearchCoreMs);
          const shiyanCi = honestTotalCostBootstrapCi({
            searchSamples: shiyanSearchSamples,
            execSamples: freshShiyanSamples,
            fixedOneTimeCoreMs: verification + exp,
            jobs: M711_PRIMARY.jobCount,
            seed: heldOutSeed + wi,
          });
          const bestRows = records.filter((r) => r.arm === primary.bestFreeArm && r.answerPassed);
          const bestFreeEntry = pre.find((f) => f.arm === primary.bestFreeArm);
          const bestFreePaired = bestFreeEntry ? pairedFreeByKey.get(bestFreeEntry.execKey) : undefined;
          const freeCi = honestTotalCostBootstrapCi({
            searchSamples: bestRows.map((r) => r.oneTimeSearchCoreMs),
            execSamples: bestFreePaired ? bestFreePaired.samples : bestRows.map((r) => r.executionCoreMs),
            fixedOneTimeCoreMs: 0,
            jobs: M711_PRIMARY.jobCount,
            seed: heldOutSeed + wi + 9,
          });
          const disjoint = shiyanCi.ciHigh < freeCi.ciLow;

          const lab = label({
            aaOk: aa.ok,
            confirmation: conf.result,
            confirmationError: conf.error,
            confirmationSkippedByPaybackGate,
            shiyanFailed,
            choseZeroSearchFree,
            savingPct: primary.savingPct,
            noiseFloorPct: aa.noiseFloorPct,
            disjoint,
          });
          const key = `${arm}|${setName}|${rule}`;
          (labelTable[key] ??= []).push(lab);

          // Secondary 1000-job horizon honest CIs & label (pre-declared secondary only)
          const shiyanCi1000 = honestTotalCostBootstrapCi({
            searchSamples: shiyanSearchSamples,
            execSamples: freshShiyanSamples,
            fixedOneTimeCoreMs: verification + exp,
            jobs: 1000,
            seed: heldOutSeed + wi,
          });
          const bestRows1000 = records.filter((r) => r.arm === secondary1000.bestFreeArm && r.answerPassed);
          const bestFree1000Entry = pre.find((f) => f.arm === secondary1000.bestFreeArm);
          const bestFree1000Paired = bestFree1000Entry ? pairedFreeByKey.get(bestFree1000Entry.execKey) : undefined;
          const freeCi1000 = honestTotalCostBootstrapCi({
            searchSamples: bestRows1000.map((r) => r.oneTimeSearchCoreMs),
            execSamples: bestFree1000Paired ? bestFree1000Paired.samples : bestRows1000.map((r) => r.executionCoreMs),
            fixedOneTimeCoreMs: 0,
            jobs: 1000,
            seed: heldOutSeed + wi + 9,
          });
          const disjoint1000 = shiyanCi1000.ciHigh < freeCi1000.ciLow;
          const lab1000 = label({
            aaOk: aa.ok,
            confirmation: conf.result,
            confirmationError: conf.error,
            confirmationSkippedByPaybackGate,
            shiyanFailed,
            choseZeroSearchFree,
            savingPct: secondary1000.savingPct,
            noiseFloorPct: aa.noiseFloorPct,
            disjoint: disjoint1000,
          });
          (secondary1000LabelTable[key] ??= []).push(lab1000);

          evaluations.push({
            arm,
            freeSet: setName,
            costRule: rule,
            label: lab,
            secondary1000Label: lab1000,
            comparedFreeArm: comparedArm,
            comparedFreeCandidateId: safeFallbackCand.candidateId,
            searchedCandidateId: last.candidate.candidateId,
            selectedCandidateId: selectedCand.candidateId,
            choseZeroSearchFree,
            paybackGate,
            confirmationSkippedByPaybackGate,
            primary,
            secondary1000,
            horizons,
            shiyanCi,
            freeCi,
            disjointIntervals: disjoint,
            shiyanCi1000,
            freeCi1000,
            disjointIntervals1000: disjoint1000,
            confirmationVerdict: confirmationSkippedByPaybackGate ? "SKIPPED_BY_PAYBACK_GATE" : (conf.result?.verdict ?? null),
            confirmationDeltaPctCi: conf.result?.coreMsDeltaPctCi ?? null,
            confirmationCleanPairs: conf.result?.cleanPairs ?? 0,
            confirmationTotalAttempts: conf.result?.totalAttempts ?? 0,
            confirmationWarmupCoreMs: conf.result?.warmupCoreMs ?? 0,
            confirmationStagesRun: conf.result?.stagesRun ?? 0,
            confirmationAlphaUsed: conf.result?.alphaUsed ?? null,
            confirmationStoppedEarly: conf.result?.stoppedEarly ?? false,
            confirmationEarlyStopReason: conf.result?.earlyStopReason ?? null,
            confirmationError: conf.error,
            verificationCoreMs: verification,
            freshShiyanCoreMs: freshShiyan,
            freshFreeCoreMs: freshFree,
            cleanCandCoreMs: conf.result?.cleanCandCoreMs ?? [],
            cleanBaseCoreMs: conf.result?.cleanBaseCoreMs ?? [],
          });
        }
      }
    }

    reports.push({
      workloadId: w.workloadId,
      family: w.family,
      features: { kernelFamily: w.kernelFamily, m: w.m, n: w.n, k: w.k, batch: w.batchCount },
      aa,
      leverSpace: { enumerated: space.enumerated, surviving: space.candidates.length, pruned: space.pruned, preferences: space.preferences },
      evaluations,
      proxyAudit,
      records,
    });
  }

  const verdicts: Record<string, ReturnType<typeof overallLabel> & { labels: WinLabel[] }> = {};
  for (const [k, labs] of Object.entries(labelTable)) verdicts[k] = { ...overallLabel(labs), labels: labs };
  const secondary1000Verdicts: Record<string, ReturnType<typeof overallLabel> & { labels: WinLabel[] }> = {};
  for (const [k, labs] of Object.entries(secondary1000LabelTable)) secondary1000Verdicts[k] = { ...overallLabel(labs), labels: labs };

  const primaryKey = `${M711_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M711_PRIMARY.primaryCostRule}`;
  const strictKey = `${M711_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M711_PRIMARY.primaryCostRule}`;
  const primaryVerdict = verdicts[primaryKey]!;
  const strictVerdict = verdicts[strictKey]!;

  const seedHistory: readonly M711SeedHistoryEntry[] = [
    {
      seed: heldOutSeed,
      freezeCommit: frozenCodeCommit.slice(0, 8),
      status: cli.dryRun ? "dry_run_dev" : "drawn_and_completed",
      detail: cli.dryRun
        ? `Non-decision-grade dev dry run on seed ${heldOutSeed} before freeze.`
        : `Drawn strictly after freeze ${frozenCodeCommit.slice(0, 8)} (${freezeCommitTimeUtc}) at ${seedDrawnAtUtc}; completed cleanly on first run.`,
    },
  ];

  const body = {
    milestone: M711_MILESTONE,
    protocolVersion: 1,
    evidenceLabel: "CPU_LIVE" as const,
    decisionGrade: !cli.dryRun,
    subset: M711_SUBSET,
    protocolSha256: M711_PROTOCOL_SHA256,
    codeCommit: frozenCodeCommit,
    freezeCommitTimeUtc,
    runStartedAtUtc,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterFreezeCommit: Date.parse(seedDrawnAtUtc) > Date.parse(freezeCommitTimeUtc),
    seedHistory,
    excludedSeeds: M711_EXCLUDED_SEEDS,
    host: { ...hostFingerprint(), avx512f: host.isa.avx512f, kernelSourceSha256: m711KernelSourceSha() },
    verifiedExperiencePrior: getM711VerifiedExperienceStore(),
    experience: {
      trainingReceiptSha256: training.receiptSha256,
      trainingSeed: training.trainingSeed,
      costs: training.costs,
      flopModel: training.flopModel,
      baselineFlopModel: training.baselineFlopModel,
    },
    primary: M711_PRIMARY,
    verdicts,
    secondary1000Verdicts,
    primaryVerdict,
    strictVerdict,
    governingAnswers: {
      frontierWinQualified: primaryVerdict.overall === "MEASURED_WIN" && strictVerdict.overall === "MEASURED_WIN" && primaryVerdict.inconclusive === 0,
      primaryMatrixWinCount: `${primaryVerdict.wins}/${workloads.length}`,
      strictMatrixWinCount: `${strictVerdict.wins}/${workloads.length}`,
      secondary1000PrimaryWinCount: `${secondary1000Verdicts[primaryKey]!.wins}/${workloads.length}`,
      secondary1000StrictWinCount: `${secondary1000Verdicts[strictKey]!.wins}/${workloads.length}`,
      notACustomerResult: true,
    },
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
    ecp5BoardReadiness: PLANE_BOUNDARY.acquisitionGate,
    physicalBoardStatus: PLANE_BOUNDARY.physicalBoardStatus,
    gpuTpuStatus: PLANE_BOUNDARY.gpuTpuStatus,
    billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
    honestyFooter: PLANE_HONESTY_FOOTER,
    workloads: reports,
    reproduceCommand: `git checkout ${frozenCodeCommit} && PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m711-heldout.ts --seed ${heldOutSeed}`,
  };
  const receiptSha256 = sha256Canonical(body);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M711${cli.dryRun ? " DRY-RUN" : ""} receipt sealed at ${outPath} sha256=${receiptSha256}`);
  console.log(`  PRIMARY (N=100, AMORTIZED): ${primaryVerdict.overall} (${primaryVerdict.wins}/${workloads.length})`);
  console.log(`  STRICT  (N=100, AMORTIZED): ${strictVerdict.overall} (${strictVerdict.wins}/${workloads.length})`);
  console.log(`  SECONDARY (N=1000, AMORTIZED): primary=${secondary1000Verdicts[primaryKey]!.overall} (${secondary1000Verdicts[primaryKey]!.wins}/${workloads.length}), strict=${secondary1000Verdicts[strictKey]!.overall} (${secondary1000Verdicts[strictKey]!.wins}/${workloads.length})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
