/**
 * M699 held-out CPU_LIVE runner: CPU LLM inference structural search (persistent llama-server + continuous batching)
 * comparing M699_REUSE / M699_FLAT / M699_TRANSFER against PRIMARY_M693_FREE_SET and STRICT_WITH_LEVER_PARITY.
 *
 * Refuses to draw a held-out seed unless the protocol, engine, training receipt, harness, and this runner are
 * committed in a clean freeze commit that differs from main; the seed is drawn strictly after the freeze commit time.
 * Supports --dry-run-seed <seed> for pre-freeze development verification (writes to /tmp only).
 * CI must never run this script.
 */
import { randomInt } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { bootstrapMedianCi, median, planCoreReservation } from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  BASELINE_ARMS,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  type BaselineArmId,
  type CandidateSpec,
  type LlmWorkload,
} from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { hostFingerprint } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { pickBestFreeAtHorizon, savingPct, totalAtJobs, type SeparatedCost, type WinLabel } from "../src/lib/optimization-intelligence-plane/m691-cost";
import { deriveWorkloads, searchSeedsFor, shuffledOrder } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { measureM693Aa } from "../src/lib/optimization-intelligence-plane/m693-selector";
import {
  auditM699ProxyVsFull,
  confirmM699PairedCoreMs,
  runM699BaselineArm,
  runM699ParityArm,
  runM699ShiyanArm,
  type M699ArmResult,
  type M699ConfirmationResult,
  type M699TrainingReceipt,
} from "../src/lib/optimization-intelligence-plane/m699-engine";
import { liveM699Fingerprint, m699LlmLeverSpace } from "../src/lib/optimization-intelligence-plane/m699-levers";
import {
  M699_ALL_ARMS,
  M699_BUDGETS,
  M699_EXCLUDED_SEEDS,
  M699_MILESTONE,
  M699_PARITY_ARM,
  M699_PRIMARY,
  M699_PROTOCOL_REL_PATH,
  M699_PROTOCOL_SHA256,
  M699_RECEIPT_REL_PATH,
  M699_SHIYAN_ARMS,
  M699_TRAINING_RECEIPT_REL_PATH,
  M699_WORKLOAD_SCOPE,
  type M699ArmId,
  type M699ShiyanArmId,
} from "../src/lib/optimization-intelligence-plane/m699-protocol";

const ZERO_SEARCH_FREE_ARMS = new Set<string>(["DEFAULTS", "EXPERT_SETUP", "LIBXSMM_OR_OPENBLAS"]);
type CostRule = "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS" | "FULLY_CHARGED_LIVE" | "FULLY_CHARGED_INCLUDING_HISTORICAL";
const COST_RULES: readonly CostRule[] = [
  "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS",
  "FULLY_CHARGED_LIVE",
  "FULLY_CHARGED_INCLUDING_HISTORICAL",
];

interface ArmRecord {
  readonly arm: M699ArmId;
  readonly seed: number;
  readonly candidate: CandidateSpec;
  readonly answerPassed: boolean;
  readonly oneTimeSearchCoreMs: number;
  readonly startupCoreMs: number;
  readonly breakdown: {
    readonly fullRunsCoreMs: number;
    readonly proxyCoreMs: number;
    readonly lookupCoreMs: number;
    readonly killedOrFailedCoreMs: number;
    readonly otherCoreMs: number;
  };
  readonly executionCoreMs: number;
  readonly executionWallMs: number;
  readonly fellBackToFlat: boolean;
  readonly residualPct: number | null;
  readonly notes: readonly string[];
  readonly trials: readonly { id: string; phase: string; coreMs: number; trialTotalCoreMs: number; pass: boolean; killed: boolean; disturbed: boolean }[];
}

function sep(oneTime: number, exec: number, wall: number): SeparatedCost {
  return {
    searchCoreMs: oneTime,
    compileCoreMs: 0,
    lookupCoreMs: 0,
    simulatorCoreMs: 0,
    failedCoreMs: 0,
    discardedCoreMs: 0,
    verificationCoreMs: 0,
    executionCoreMs: exec,
    executionWallMs: wall,
  };
}

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

async function verifyCleanCommittedFreeze(): Promise<{ frozenCodeCommit: string; freezeCommitTimeUtc: string }> {
  const status = git(["status", "--porcelain"]);
  if (status.length > 0) throw new Error(`Refusing to draw M699 seed: working tree not clean.\n${status}`);
  const head = git(["rev-parse", "HEAD"]);
  if (!/^[0-9a-f]{40}$/.test(head)) throw new Error(`invalid HEAD ${head}`);
  for (const ref of ["main", "origin/main"]) {
    try {
      if (git(["rev-parse", "--verify", ref]) === head) throw new Error(`Refusing: HEAD equals ${ref}; commit the M699 freeze first.`);
    } catch (e) {
      if (String(e).includes("Refusing")) throw e;
    }
  }
  const required = [
    M699_PROTOCOL_REL_PATH,
    M699_TRAINING_RECEIPT_REL_PATH,
    "src/lib/optimization-intelligence-plane/m699-protocol.ts",
    "src/lib/optimization-intelligence-plane/m699-levers.ts",
    "src/lib/optimization-intelligence-plane/m699-engine.ts",
    "scripts/run-m699-heldout.ts",
    "hw/m686-intelligence-plane/llm_server_trial.py",
  ];
  for (const rel of required) {
    try {
      execFileSync("git", ["cat-file", "-e", `${head}:${rel}`], { stdio: "ignore" });
    } catch {
      throw new Error(`Refusing: freeze commit ${head} is missing committed ${rel}`);
    }
  }
  const committed = JSON.parse(git(["show", `${head}:${M699_PROTOCOL_REL_PATH}`])) as { protocolSha256?: string; frozenBeforeHeldOutSeed?: boolean };
  if (committed.protocolSha256 !== M699_PROTOCOL_SHA256 || committed.frozenBeforeHeldOutSeed !== true) {
    throw new Error("Refusing: committed m699-protocol.json does not match the code's protocol hash");
  }
  const commitTimeMs = Date.parse(git(["show", "-s", "--format=%cI", head]));
  if (!Number.isFinite(commitTimeMs)) throw new Error("invalid freeze commit time");
  while (Date.now() <= commitTimeMs + 1000) await new Promise((r) => setTimeout(r, 250));
  return { frozenCodeCommit: head, freezeCommitTimeUtc: new Date(commitTimeMs).toISOString() };
}

function drawFreshSeed(): number {
  const excluded = new Set<number>(M699_EXCLUDED_SEEDS);
  for (let i = 0; i < 100; i++) {
    const s = randomInt(100_000_000, 999_999_999);
    if (!excluded.has(s)) return s;
  }
  throw new Error("failed to draw a non-excluded seed");
}

function fromM699(arm: M699ArmId, seed: number, res: M699ArmResult): ArmRecord {
  const full = res.measured.filter((m) => m.phase === "FULL");
  const fullCost = full.reduce((s, m) => s + m.trialTotalCostCoreMs, 0);
  const oneTime = fullCost + res.probeCostMs + res.lookupCostMs;
  return {
    arm,
    seed,
    candidate: res.chosen.candidate,
    answerPassed: res.chosen.answerPassed,
    oneTimeSearchCoreMs: oneTime,
    startupCoreMs: res.chosen.startupCoreMs,
    breakdown: {
      fullRunsCoreMs: fullCost,
      proxyCoreMs: res.probeCostMs,
      lookupCoreMs: res.lookupCostMs,
      killedOrFailedCoreMs: full.filter((m) => m.killed || !m.answerPassed).reduce((s, m) => s + m.trialTotalCostCoreMs, 0),
      otherCoreMs: 0,
    },
    executionCoreMs: res.chosen.costMs,
    executionWallMs: res.chosen.wallMs,
    fellBackToFlat: res.fellBackToFlat,
    residualPct: res.residualPct,
    notes: res.notes,
    trials: res.measured.map((m) => ({
      id: m.candidate.candidateId,
      phase: m.phase,
      coreMs: Number(m.costMs.toFixed(3)),
      trialTotalCoreMs: Number(m.trialTotalCostCoreMs.toFixed(3)),
      pass: m.answerPassed,
      killed: m.killed,
      disturbed: m.disturbed,
    })),
  };
}

function label(input: {
  aaOk: boolean;
  confirmation: M699ConfirmationResult | null;
  confirmationError: string | null;
  shiyanFailed: boolean;
  choseZeroSearchFree: boolean;
  bestFreeArm: string | null;
  savingPct: number;
  noiseFloorPct: number;
  disjoint: boolean;
}): WinLabel {
  if (input.shiyanFailed) return "FAILED_ANSWER_CHECK";
  if (!input.aaOk || !input.confirmation || input.confirmationError !== null || !input.confirmation.answerCheckPassed || input.confirmation.verdict === "INCONCLUSIVE") {
    return "INCONCLUSIVE";
  }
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

function parseArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1]!;
}

async function main(): Promise<void> {
  const dryRunSeedRaw = parseArg("--dry-run-seed");
  const isDryRun = dryRunSeedRaw !== null;
  const rerunSameSeedRaw = parseArg("--rerun-same-seed");

  let frozenCodeCommit = "DRY_RUN_UNFROZEN";
  let freezeCommitTimeUtc = new Date().toISOString();
  let heldOutSeed: number;
  let seedDrawnAtUtc: string;

  if (isDryRun) {
    heldOutSeed = Number(dryRunSeedRaw);
    if (!Number.isInteger(heldOutSeed)) throw new Error(`invalid --dry-run-seed: ${dryRunSeedRaw}`);
    seedDrawnAtUtc = new Date().toISOString();
    console.error(`[M699-DRYRUN] seed=${heldOutSeed} (non-decision development run; writes to /tmp only)`);
  } else {
    const frozen = JSON.parse(readFileSync(path.join(process.cwd(), M699_PROTOCOL_REL_PATH), "utf8")) as {
      protocolSha256: string;
      frozenBeforeHeldOutSeed: boolean;
      frozenAtUtc: string;
    };
    if (frozen.protocolSha256 !== M699_PROTOCOL_SHA256 || frozen.frozenBeforeHeldOutSeed !== true) {
      throw new Error("M699 protocol not frozen or hash mismatch");
    }
    const clean = await verifyCleanCommittedFreeze();
    frozenCodeCommit = clean.frozenCodeCommit;
    freezeCommitTimeUtc = clean.freezeCommitTimeUtc;
    heldOutSeed = rerunSameSeedRaw !== null ? Number(rerunSameSeedRaw) : drawFreshSeed();
    seedDrawnAtUtc = new Date().toISOString();
    if (Date.parse(seedDrawnAtUtc) <= Date.parse(freezeCommitTimeUtc)) {
      throw new Error("seed must be drawn strictly after the freeze commit");
    }
  }

  const loadStart = os.loadavg();
  const corePlan = planCoreReservation(os.cpus().length);
  console.error(`[M699] frozen=${frozenCodeCommit} commitTime=${freezeCommitTimeUtc} seed=${heldOutSeed} drawnAt=${seedDrawnAtUtc} loadavg=${loadStart.map((x) => x.toFixed(2)).join(",")}`);

  const training = JSON.parse(readFileSync(path.join(process.cwd(), M699_TRAINING_RECEIPT_REL_PATH), "utf8")) as M699TrainingReceipt;
  const live = liveM699Fingerprint();
  const host = training.hostProfile;
  if (host.isa.avx512f !== live.avx512f || host.logicalCpus !== live.cpuCount) {
    throw new Error("host changed since training: experience invalid, refusing");
  }
  if (training.liveFingerprint.llamaServerVersion !== live.llamaServerVersion || training.liveFingerprint.llamaPinsSha256 !== live.llamaPinsSha256) {
    throw new Error("llama-server or PINS changed since training: experience invalid, refusing");
  }

  const allowedModels = new Set<string>(M699_WORKLOAD_SCOPE.models);
  const workloads = deriveWorkloads(heldOutSeed, "heldout").filter((w): w is LlmWorkload => w.family === "cpu_llm_inference" && allowedModels.has(w.modelId));
  const nLlm = workloads.length;

  function experienceCharge(arm: M699ShiyanArmId, rule: CostRule): number {
    const usesStore = arm !== "M699_FLAT";
    const shared = training.costs.hostProfileCoreMs;
    const famSpecific = usesStore ? training.costs.llmLeverTrainingCoreMs : 0;
    if (rule === "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS") {
      return shared / nLlm + famSpecific / nLlm;
    }
    const allLive = shared + famSpecific;
    if (rule === "FULLY_CHARGED_LIVE") return allLive;
    return allLive + (usesStore ? training.costs.historicalAdmittedMeasurementCoreMs : 0);
  }

  const root = path.join("/tmp", `m699-${isDryRun ? "dryrun" : "heldout"}-${heldOutSeed}`);
  mkdirSync(root, { recursive: true });
  const reports: unknown[] = [];
  const labelTable: Record<string, WinLabel[]> = {};

  for (let wi = 0; wi < workloads.length; wi++) {
    const w = workloads[wi]!;
    const wdir = path.join(root, w.workloadId);
    console.error(`[M699] ${wi + 1}/${workloads.length} ${w.workloadId} (pattern=${w.trafficPattern}, maxTokens=${w.maxTokens})`);
    const aa = await measureM693Aa(w, path.join(wdir, "aa"), heldOutSeed + wi);
    console.error(`  AA ok=${aa.ok} noise=${aa.noiseFloorPct} clean=${aa.cleanPairs}/${aa.totalAttempts}`);
    const space = m699LlmLeverSpace(w, host);
    const seeds = searchSeedsFor(heldOutSeed, wi, M699_BUDGETS.searchRepeatsPerWorkload);
    const records: ArmRecord[] = [];
    for (const seed of seeds) {
      for (const arm of shuffledOrder(M699_ALL_ARMS, heldOutSeed + seed)) {
        const armDir = path.join(wdir, `${arm}-${seed}`);
        if ((BASELINE_ARMS as readonly string[]).includes(arm)) {
          const res = await runM699BaselineArm({
            arm: arm as BaselineArmId,
            workload: w,
            host,
            budget: M699_BUDGETS.maxMeasuredTrialsPerSearchArm,
            seed,
            workDir: armDir,
          });
          records.push(fromM699(arm, seed, res));
        } else if (arm === M699_PARITY_ARM) {
          records.push(fromM699(arm, seed, await runM699ParityArm({ workload: w, space, seed, workDir: armDir })));
        } else {
          records.push(
            fromM699(
              arm,
              seed,
              await runM699ShiyanArm({ arm: arm as M699ShiyanArmId, workload: w, space, training, workDir: armDir }),
            ),
          );
        }
      }
    }

    const confirmations = new Map<string, { result: M699ConfirmationResult | null; error: string | null }>();
    async function confirm(cand: CandidateSpec, baseline: CandidateSpec): Promise<{ result: M699ConfirmationResult | null; error: string | null }> {
      const key = `${JSON.stringify(cand.payload)}|${JSON.stringify(baseline.payload)}`;
      const hit = confirmations.get(key);
      if (hit) return hit;
      let out: { result: M699ConfirmationResult | null; error: string | null };
      try {
        out = {
          result: await confirmM699PairedCoreMs({
            workload: w,
            candidate: cand,
            baseline,
            noiseFloorPct: aa.noiseFloorPct,
            pairs: M699_BUDGETS.confirmationPairs,
            seed: heldOutSeed + 500 + wi + confirmations.size * 7,
            workDir: path.join(wdir, `confirm-${confirmations.size}`),
          }),
          error: null,
        };
      } catch (err) {
        out = { result: null, error: String(err) };
      }
      confirmations.set(key, out);
      return out;
    }

    const freeSummary = (arms: readonly string[]) =>
      arms.map((arm) => {
        const rows = records.filter((r) => r.arm === arm && r.answerPassed);
        return {
          arm,
          answerPassed: rows.length > 0,
          oneTime: rows.length > 0 ? median(rows.map((r) => r.oneTimeSearchCoreMs + r.startupCoreMs)) : Number.POSITIVE_INFINITY,
          exec: rows.length > 0 ? median(rows.map((r) => r.executionCoreMs)) : Number.POSITIVE_INFINITY,
          wall: rows.length > 0 ? median(rows.map((r) => r.executionWallMs)) : Number.POSITIVE_INFINITY,
          lastCand: (rows.at(-1) ?? records.filter((r) => r.arm === arm).at(-1)!).candidate,
        };
      });

    const evaluations: unknown[] = [];
    for (const arm of M699_SHIYAN_ARMS) {
      const armRecs = records.filter((r) => r.arm === arm);
      const last = armRecs[armRecs.length - 1]!;
      for (const setName of ["PRIMARY_M693_FREE_SET", "STRICT_WITH_LEVER_PARITY"] as const) {
        const freeArms = setName === "PRIMARY_M693_FREE_SET" ? M699_PRIMARY.primaryFreeArms : M699_PRIMARY.strictFreeArms;
        const pre = freeSummary(freeArms);
        const bestPre = pickBestFreeAtHorizon(
          pre.map((f) => ({ arm: f.arm, answerPassed: f.answerPassed, cost: sep(f.oneTime, f.exec, f.wall) })),
          M699_PRIMARY.jobCount,
        );
        const comparedArm = bestPre?.arm ?? "EXPERT_SETUP";
        const comparedCand = pre.find((f) => f.arm === comparedArm)!.lastCand;
        const conf = await confirm(last.candidate, comparedCand);
        const verification = conf.result?.verificationCoreMs ?? 0;
        const freshShiyan = conf.result?.medianCandidateCoreMs ?? last.executionCoreMs;
        const freshShiyanWall = conf.result?.medianCandidateWallMs ?? last.executionWallMs;
        const freshShiyanStartup = conf.result?.medianCandidateStartupCoreMs ?? last.startupCoreMs;
        const freshFree = conf.result?.medianBaselineCoreMs ?? 0;
        const freshFreeStartup = conf.result?.medianBaselineStartupCoreMs ?? 0;
        const shiyanFailed = armRecs.some((r) => !r.answerPassed) || conf.result?.answerCheckPassed === false;
        const choseZeroSearchFree = Array.from(ZERO_SEARCH_FREE_ARMS).some(
          (a) => records.filter((r) => r.arm === a).at(-1)?.candidate.candidateId === last.candidate.candidateId,
        );
        for (const rule of COST_RULES) {
          const exp = experienceCharge(arm, rule);
          const horizons = M691_THRESHOLDS.jobCounts.map((jobs) => {
            const free = pre.map((f) => ({
              arm: f.arm,
              answerPassed: f.answerPassed,
              cost: sep(
                f.arm === comparedArm && freshFree > 0 ? f.oneTime - (records.filter((r) => r.arm === f.arm && r.answerPassed).length > 0 ? median(records.filter((r) => r.arm === f.arm && r.answerPassed).map((r) => r.startupCoreMs)) : 0) + freshFreeStartup : f.oneTime,
                f.arm === comparedArm && freshFree > 0 ? freshFree : f.exec,
                f.wall,
              ),
            }));
            const best = pickBestFreeAtHorizon(free, jobs);
            const shiyanOne = median(armRecs.map((r) => r.oneTimeSearchCoreMs)) + freshShiyanStartup + verification + exp;
            const shiyanTotal = totalAtJobs(sep(shiyanOne, freshShiyan, freshShiyanWall), jobs);
            const freeTotal = best?.total ?? Number.POSITIVE_INFINITY;
            return {
              jobs,
              bestFreeArm: best?.arm ?? null,
              bestFreeTotal: freeTotal,
              shiyanTotal,
              shiyanOneTime: shiyanOne,
              experienceChargeCoreMs: exp,
              savingPct: savingPct(shiyanTotal, freeTotal),
            };
          });
          const primary = horizons.find((h) => h.jobs === M699_PRIMARY.jobCount)!;
          const shiyanTotals = armRecs.map((r) =>
            totalAtJobs(sep(r.oneTimeSearchCoreMs + freshShiyanStartup + verification + exp, freshShiyan, freshShiyanWall), M699_PRIMARY.jobCount),
          );
          const bestRows = records.filter((r) => r.arm === primary.bestFreeArm && r.answerPassed);
          const freeTotals = bestRows.map((r) =>
            totalAtJobs(
              sep(
                r.oneTimeSearchCoreMs + (primary.bestFreeArm === comparedArm && freshFree > 0 ? freshFreeStartup : r.startupCoreMs),
                primary.bestFreeArm === comparedArm && freshFree > 0 ? freshFree : r.executionCoreMs,
                r.executionWallMs,
              ),
              M699_PRIMARY.jobCount,
            ),
          );
          const shiyanCi = bootstrapMedianCi(shiyanTotals, heldOutSeed + wi);
          const freeCi = freeTotals.length > 0 ? bootstrapMedianCi(freeTotals, heldOutSeed + wi + 9) : { median: Number.POSITIVE_INFINITY, ciLow: Number.POSITIVE_INFINITY, ciHigh: Number.POSITIVE_INFINITY, resamples: 0, alpha: 0.05 };
          const disjoint = shiyanCi.ciHigh < freeCi.ciLow;
          const lab = label({
            aaOk: aa.ok,
            confirmation: conf.result,
            confirmationError: conf.error,
            shiyanFailed,
            choseZeroSearchFree,
            bestFreeArm: primary.bestFreeArm,
            savingPct: primary.savingPct,
            noiseFloorPct: aa.noiseFloorPct,
            disjoint,
          });
          const key = `${arm}|${setName}|${rule}`;
          (labelTable[key] ??= []).push(lab);
          evaluations.push({
            arm,
            freeSet: setName,
            costRule: rule,
            label: lab,
            comparedFreeArm: comparedArm,
            comparedFreeCandidateId: comparedCand.candidateId,
            selectedCandidateId: last.candidate.candidateId,
            choseZeroSearchFree,
            primary,
            horizons,
            shiyanCi,
            freeCi,
            disjointIntervals: disjoint,
            confirmationVerdict: conf.result?.verdict ?? null,
            confirmationDeltaPctCi: conf.result?.coreMsDeltaPctCi ?? null,
            confirmationCleanPairs: conf.result?.cleanPairs ?? null,
            verificationCoreMs: verification,
            startupCoreMs: freshShiyanStartup,
            freshShiyanCoreMs: freshShiyan,
            freshFreeCoreMs: freshFree,
          });
          if (arm === M699_PRIMARY.shiyanArm && rule === M699_PRIMARY.primaryCostRule) {
            console.error(
              `  ${setName}: ${lab} best=${primary.bestFreeArm} ${primary.bestFreeTotal.toFixed(1)} vs REUSE ${primary.shiyanTotal.toFixed(1)} (saving=${primary.savingPct.toFixed(2)}%) confirm=${conf.result?.verdict} disjoint=${disjoint}`,
            );
          }
        }
      }
    }

    const audit = await auditM699ProxyVsFull(w, space, path.join(wdir, "audit"));
    console.error(`  audit spearman(proxy,full)=${audit.spearman}`);
    reports.push({
      workloadId: w.workloadId,
      family: w.family,
      experienceFamily: `llm:${w.modelId}`,
      features: {
        modelId: w.modelId,
        trafficPattern: w.trafficPattern,
        maxTokens: w.maxTokens,
        promptBytes: new TextEncoder().encode(w.prompt).length,
      },
      aa,
      leverSpace: {
        enumerated: space.enumerated,
        survivors: space.candidates.map((c) => c.candidateId),
        expertSeed: space.expertSeed.candidateId,
        pruned: space.pruned,
        preferences: space.preferences,
      },
      evaluations,
      proxyAudit: {
        billedToAnyArm: false,
        usedForSelection: false,
        spearman: audit.spearman,
        rows: audit.rows,
        auditCostCoreMs: audit.auditCostCoreMs,
      },
      records,
    });
  }

  const verdicts: Record<string, { overall: string; wins: number; inconclusive: number; failures: number; labels: WinLabel[] }> = {};
  for (const [k, labs] of Object.entries(labelTable)) verdicts[k] = { ...overallLabel(labs), labels: labs };
  const primaryKey = `${M699_PRIMARY.shiyanArm}|PRIMARY_M693_FREE_SET|${M699_PRIMARY.primaryCostRule}`;
  const strictKey = `${M699_PRIMARY.shiyanArm}|STRICT_WITH_LEVER_PARITY|${M699_PRIMARY.primaryCostRule}`;
  const pv = verdicts[primaryKey]!;
  const sv = verdicts[strictKey]!;

  const body = {
    milestone: M699_MILESTONE,
    protocolVersion: 1,
    isDryRun,
    evidenceLabel: PLANE_BOUNDARY.substrate,
    decisionGrade: !isDryRun && pv.inconclusive === 0,
    protocolSha256: M699_PROTOCOL_SHA256,
    codeCommit: frozenCodeCommit,
    freezeCommitTimeUtc,
    heldOutSeed,
    seedDrawnAtUtc,
    seedDrawnAfterFreezeCommit: isDryRun ? false : Date.parse(seedDrawnAtUtc) > Date.parse(freezeCommitTimeUtc),
    excludedSeeds: M699_EXCLUDED_SEEDS,
    seedHistory: [
      {
        seed: heldOutSeed,
        freezeCommit: frozenCodeCommit,
        drawnAtUtc: seedDrawnAtUtc,
        status: isDryRun ? "dev_dry_run" : "sealed_heldout_decision",
      },
    ],
    host: {
      ...hostFingerprint(),
      liveFingerprint: live,
      hostProfile: host,
      trialCores: corePlan.trialCores.length,
      harnessCores: corePlan.harnessCores.length,
      loadAvgStart: loadStart.map((x) => Number(x.toFixed(2))),
      loadAvgEnd: os.loadavg().map((x) => Number(x.toFixed(2))),
      sharedVmDisclosure: "Executed on a shared Linux KVM VM box, not an idle bare-metal host; M675 interference rules unmodified.",
    },
    experience: {
      trainingReceiptSha256: training.receiptSha256,
      admittedEntries: training.entries.length,
      costs: training.costs,
      amortizationRule: "AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS (predeclared primary)",
    },
    primary: M699_PRIMARY,
    verdicts,
    primaryVerdict: pv,
    strictVerdict: sv,
    governingAnswers: {
      betterThanBestFreeM693Set: pv.overall === "MEASURED_WIN",
      betterThanBestFreeWithLeverParity: sv.overall === "MEASURED_WIN",
      frontierWinQualified: pv.overall === "MEASURED_WIN" && sv.overall === "MEASURED_WIN" && pv.inconclusive === 0,
    },
    customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
    virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
    ecp5BoardReadiness: PLANE_BOUNDARY.acquisitionGate,
    physicalBoardStatus: PLANE_BOUNDARY.physicalBoardStatus,
    honestyFooter: PLANE_HONESTY_FOOTER,
    sealedAtUtc: new Date().toISOString(),
    workloads: reports,
  };

  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = isDryRun
    ? path.join("/tmp", `m699-dryrun-${heldOutSeed}-receipt.json`)
    : path.join(process.cwd(), M699_RECEIPT_REL_PATH);
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log(`Wrote ${outPath} primary=${pv.overall} (${pv.wins}/${pv.labels.length}) strict=${sv.overall} (${sv.wins}/${sv.labels.length}) sha=${receipt.receiptSha256}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
