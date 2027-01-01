/**
 * M697 held-out CPU_LIVE runner (4-workload matrix subset).
 * Refuses to draw a seed unless protocol, engine, training receipt, and runner are committed in a clean
 * freeze commit that differs from main; seed is drawn strictly after freeze commit time.
 */
import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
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
  auditM697ProxyVsFull,
  confirmM697PairedCoreMs,
  measureM697Aa,
  runM697BaselineArm,
  runM697ParityArm,
  runM697ShiyanArm,
  type M697TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m697-engine";
import { ensureM697Binaries, m697KernelSourceSha, m697MatrixLeverSpace, readM697HostProfile } from "../src/lib/optimization-intelligence-plane/m697-levers";
import {
  M697_ALL_ARMS,
  M697_BUDGETS,
  M697_DEV_SEEDS_EXCLUDED,
  M697_EXCLUDED_SEEDS,
  M697_MILESTONE,
  M697_PARITY_ARM,
  M697_PRIMARY,
  M697_PROTOCOL_REL_PATH,
  M697_PROTOCOL_SHA256,
  M697_RECEIPT_REL_PATH,
  M697_SHIYAN_ARMS,
  M697_SUBSET,
  M697_TRAINING_RECEIPT_REL_PATH,
  M697_TRAINING_SEEDS,
  type M697ArmId,
  type M697ShiyanArmId,
} from "../src/lib/optimization-intelligence-plane/m697-protocol";

const ZERO_SEARCH_FREE_ARMS = new Set<string>(["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"]);
type CostRule = "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" | "FULLY_CHARGED_LIVE" | "FULLY_CHARGED_INCLUDING_HISTORICAL";
const COST_RULES: readonly CostRule[] = ["AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS", "FULLY_CHARGED_LIVE", "FULLY_CHARGED_INCLUDING_HISTORICAL"];

interface ArmRecord {
  readonly arm: M697ArmId;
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

function sep(oneTime: number, exec: number, wall: number): SeparatedCost {
  return { searchCoreMs: oneTime, compileCoreMs: 0, lookupCoreMs: 0, simulatorCoreMs: 0, failedCoreMs: 0, discardedCoreMs: 0, verificationCoreMs: 0, executionCoreMs: exec, executionWallMs: wall };
}

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function verifyCleanCommittedFreeze(): { frozenCodeCommit: string; freezeCommitTimeUtc: string } {
  const status = git(["status", "--porcelain"]);
  if (status.length > 0) throw new Error(`Refusing to draw held-out seed on dirty tree:\n${status}`);
  const head = git(["rev-parse", "HEAD"]);
  let mainTip = "";
  try { mainTip = git(["rev-parse", "main"]); } catch { mainTip = ""; }
  if (mainTip && head === mainTip) throw new Error("Refusing to draw held-out seed on main without a freeze commit");
  const commitTime = git(["show", "-s", "--format=%cI", head]);
  return { frozenCodeCommit: head, freezeCommitTimeUtc: new Date(commitTime).toISOString() };
}

function drawFreshSeed(): number {
  const blocked = new Set<number>([...M697_EXCLUDED_SEEDS, ...M697_TRAINING_SEEDS, ...M697_DEV_SEEDS_EXCLUDED]);
  for (let i = 0; i < 100; i++) {
    const s = randomInt(100_000_000, 999_999_999);
    if (!blocked.has(s)) return s;
  }
  throw new Error("Could not draw fresh seed");
}

function fromBaseline(arm: M697ArmId, seed: number, r: M693ArmRunResult): ArmRecord {
  return { arm, seed, candidate: r.chosen.candidate, answerPassed: r.chosen.answerPassed, oneTimeSearchCoreMs: r.searchCostMs, executionCoreMs: r.chosen.costMs, executionWallMs: r.chosen.wallMs, fellBackToFlat: false, residualPct: null, notes: r.notes };
}

function fromShiyan(arm: M697ArmId, seed: number, r: M695ArmResult): ArmRecord {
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

async function main(): Promise<void> {
  const frozen = JSON.parse(readFileSync(path.join(process.cwd(), M697_PROTOCOL_REL_PATH), "utf8")) as { protocolSha256: string; frozenBeforeHeldOutSeed: boolean };
  if (frozen.protocolSha256 !== M697_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) throw new Error("M697 protocol not frozen or hash mismatch");
  const { frozenCodeCommit, freezeCommitTimeUtc } = verifyCleanCommittedFreeze();
  const heldOutSeed = drawFreshSeed();
  const seedDrawnAtUtc = new Date().toISOString();
  if (Date.parse(seedDrawnAtUtc) <= Date.parse(freezeCommitTimeUtc)) throw new Error("seed must be drawn strictly after freeze commit");

  const training = JSON.parse(readFileSync(path.join(process.cwd(), M697_TRAINING_RECEIPT_REL_PATH), "utf8")) as M697TrainingReceipt;
  const { receiptSha256: tSha, ...tBody } = training;
  if (sha256Canonical(tBody) !== tSha) throw new Error("M697 training receipt seal mismatch");
  const host = readM697HostProfile();
  if (training.host.avx512f !== host.isa.avx512f || training.host.kernelSourceSha256 !== m697KernelSourceSha()) {
    throw new Error("Host or kernel source changed since training receipt");
  }
  ensureM697Binaries();

  const workloads = deriveWorkloads(heldOutSeed, "heldout").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  console.error(`[M697] frozen=${frozenCodeCommit} commitTime=${freezeCommitTimeUtc} seed=${heldOutSeed} drawnAt=${seedDrawnAtUtc} workloads=${workloads.length}`);

  function experienceCharge(arm: M697ShiyanArmId, rule: CostRule): number {
    const usesStore = arm !== "M697_FLAT";
    const liveCompileAndProf = training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs;
    const liveTrain = usesStore ? training.costs.matrixTrainingCoreMs : 0;
    const liveTotal = liveCompileAndProf + liveTrain;
    if (rule === "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS") return liveTotal / workloads.length;
    return liveTotal; // No historical receipts admitted into M697 matrix store
  }

  const root = path.join("/tmp", `m697-heldout-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const reports: unknown[] = [];
  const labelTable: Record<string, WinLabel[]> = {};

  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const wdir = path.join(root, w.workloadId);
    console.error(`[M697] ${wi + 1}/${workloads.length} ${w.workloadId} (${w.kernelFamily} ${w.m}x${w.n}x${w.k} batch=${w.batchCount})`);
    const aa = await measureM697Aa(w, path.join(wdir, "aa"), heldOutSeed + wi);
    console.error(`  AA ok=${aa.ok} noise=${aa.noiseFloorPct.toFixed(2)}% clean=${aa.cleanPairs}/${aa.totalAttempts}`);
    const space = m697MatrixLeverSpace(w, host);
    const seeds = searchSeedsFor(heldOutSeed, wi, M697_BUDGETS.searchRepeatsPerWorkload);
    const records: ArmRecord[] = [];
    for (const seed of seeds) {
      for (const arm of shuffledOrder(M697_ALL_ARMS, heldOutSeed + seed)) {
        const armDir = path.join(wdir, `${arm}-${seed}`);
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          const res = await runM697BaselineArm({ arm: arm as BaselineArmId, workload: w, budget: M697_BUDGETS.maxMeasuredTrialsPerSearchArm, seed, workDir: armDir });
          records.push(fromBaseline(arm, seed, res));
        } else if (arm === M697_PARITY_ARM) {
          records.push(fromShiyan(arm, seed, await runM697ParityArm({ workload: w, space, seed, workDir: armDir })));
        } else {
          records.push(fromShiyan(arm, seed, await runM697ShiyanArm({ arm: arm as M697ShiyanArmId, workload: w, space, training, workDir: armDir })));
        }
      }
    }

    const proxyAudit = await auditM697ProxyVsFull(w, space, path.join(wdir, "proxy-audit"));
    const confCache = new Map<string, { result: M693ConfirmationResult | null; error: string | null }>();
    async function confirm(cand: CandidateSpec, base: CandidateSpec) {
      const k = `${cand.candidateId}::${base.candidateId}`;
      const hit = confCache.get(k);
      if (hit) return hit;
      let out: { result: M693ConfirmationResult | null; error: string | null };
      try {
        const r = await confirmM697PairedCoreMs({ workload: w, candidate: cand, baseline: base, workDir: path.join(wdir, `confirm-${k.replace(/[^a-zA-Z0-9_-]/g, "_")}`), seed: heldOutSeed + wi * 31, noiseFloorPct: aa.noiseFloorPct });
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
    for (const arm of M697_SHIYAN_ARMS) {
      const armRecs = records.filter((r) => r.arm === arm);
      const last = armRecs[armRecs.length - 1]!;
      for (const setName of ["PRIMARY_M693_FREE_SET", "STRICT_WITH_LEVER_PARITY"] as const) {
        const freeArms = setName === "PRIMARY_M693_FREE_SET" ? M697_PRIMARY.primaryFreeArms : M697_PRIMARY.strictFreeArms;
        const pre = freeSummary(freeArms);
        const bestPre = pickBestFreeAtHorizon(pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })), M697_PRIMARY.jobCount);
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
          const primary = horizons.find((h) => h.jobs === M697_PRIMARY.jobCount)!;
          const shiyanTotals = armRecs.map((r) => totalAtJobs(sep(r.oneTimeSearchCoreMs + verification + exp, freshShiyan, freshShiyanWall), M697_PRIMARY.jobCount));
          const bestRows = records.filter((r) => r.arm === primary.bestFreeArm && r.answerPassed);
          const freeTotals = bestRows.map((r) => totalAtJobs(sep(r.oneTimeSearchCoreMs, primary.bestFreeArm === comparedArm && freshFree > 0 ? freshFree : r.executionCoreMs, r.executionWallMs), M697_PRIMARY.jobCount));
          const shiyanCi = bootstrapMedianCi(shiyanTotals, heldOutSeed + wi);
          const freeCi = bootstrapMedianCi(freeTotals, heldOutSeed + wi + 9);
          const disjoint = shiyanCi.ciHigh < freeCi.ciLow;
          const lab = label({ aaOk: aa.ok, confirmation: conf.result, confirmationError: conf.error, shiyanFailed, choseZeroSearchFree, bestFreeArm: primary.bestFreeArm, savingPct: primary.savingPct, noiseFloorPct: aa.noiseFloorPct, disjoint });
          const key = `${arm}|${setName}|${rule}`;
          (labelTable[key] ??= []).push(lab);
          evaluations.push({
            arm, freeSet: setName, costRule: rule, label: lab, comparedFreeArm: comparedArm, comparedFreeCandidateId: comparedCand.candidateId,
            selectedCandidateId: last.candidate.candidateId, choseZeroSearchFree, primary, horizons, shiyanCi, freeCi, disjointIntervals: disjoint,
            confirmationVerdict: conf.result?.verdict ?? null, confirmationDeltaPctCi: conf.result?.coreMsDeltaPctCi ?? null, confirmationCleanPairs: conf.result?.cleanPairs ?? null,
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
  const primaryKey = `${M697_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M697_PRIMARY.primaryCostRule}`;
  const strictKey = `${M697_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M697_PRIMARY.primaryCostRule}`;
  const primaryVerdict = verdicts[primaryKey]!;
  const strictVerdict = verdicts[strictKey]!;

  const fp = hostFingerprint();
  const body = {
    milestone: M697_MILESTONE,
    protocolVersion: 1,
    evidenceLabel: "CPU_LIVE" as const,
    decisionGrade: true,
    subset: M697_SUBSET,
    protocolSha256: M697_PROTOCOL_SHA256,
    codeCommit: frozenCodeCommit,
    freezeCommitTimeUtc,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterFreezeCommit: true,
    excludedSeeds: M697_EXCLUDED_SEEDS,
    host: { ...fp, avx512f: host.isa.avx512f, kernelSourceSha256: m697KernelSourceSha() },
    experience: { trainingReceiptSha256: training.receiptSha256, trainingSeed: training.trainingSeed, costs: training.costs },
    primary: M697_PRIMARY,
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
    ecp5BoardReadiness: PLANE_BOUNDARY.ecp5BoardReadiness,
    physicalBoardStatus: "needs real board",
    gpuTpuStatus: PLANE_BOUNDARY.gpuTpuStatus,
    billingWritesEnabled: false,
    honestyFooter: PLANE_HONESTY_FOOTER,
    workloads: reports,
    reproduceCommand: "npx tsx --tsconfig ./tsconfig.json scripts/run-m697-heldout.ts",
  };
  const receiptSha256 = sha256Canonical(body);
  const outPath = path.join(process.cwd(), M697_RECEIPT_REL_PATH);
  writeFileSync(outPath, JSON.stringify({ ...body, receiptSha256 }, null, 2) + "\n", "utf8");
  console.log(`M697 held-out receipt sealed: ${M697_RECEIPT_REL_PATH} seed=${heldOutSeed} primary=${primaryVerdict.overall} (${primaryVerdict.wins}/${workloads.length}) strict=${strictVerdict.overall} (${strictVerdict.wins}/${workloads.length}) sha256=${receiptSha256}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
