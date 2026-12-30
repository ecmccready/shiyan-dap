/**
 * M683 Customer Proof Kit (Commercial Proof Pipeline), Compute/Silicon.
 *
 * A customer runs THEIR OWN program, with THEIR OWN answer check, on THEIR OWN CPU machine.
 * The kit calls the M675 measurement integrity core directly (runPairedCommandComparison,
 * runArbitraryCommandTrial, planCoreReservation, pinCurrentHarnessToCores, waitForQuietHost)
 * and does not re-implement its measurement, exclusion, or verdict logic.
 *
 * Flow: host check -> search (choose a candidate) -> fresh confirmation (judge it) -> sealed proof.
 * Commands are argument arrays passed to M675, which spawns them without a shell.
 * Nothing is uploaded. No network calls.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  isTasksetAvailable,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
  runPairedCommandComparison,
  waitForQuietHost,
  type ArbitraryCommandSpec,
  type CoreReservationPlan,
  type OutputCheckerSpec,
  type PairedComparisonResult,
  type TrialMetrics,
} from "./m675-measurement-integrity";
import {
  M675_PAIRED_CONFIG,
  M675_VALIDATION_THRESHOLDS,
} from "./m675-measurement-integrity-protocol";
import {
  M683_PROOF_SCHEMA,
  m683CanonicalJson,
  m683ProofBody,
} from "./m683-customer-proof-seal";

export const M683_MILESTONE = "M683" as const;
export const M683_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M683_SEAL_NOTE =
  "The SHA-256 seal detects later edits to this file. It does not prove who ran it, on which machine, or that the recorded commands were the ones described.";

export const M683_M675_SAMPLE_NOTE =
  "M675 validated its measurement core on small samples: identical-setup (A/A) comparisons gave 0 false wins out of 10, and clean runs with no added load were wrongly flagged as disturbed in 1 of 6 cases. Treat any single proof as evidence from a small sample, not a guarantee.";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/** M692: optional, declared by whoever writes the config. Never inferred. */
export type M683CandidateSource = "free_tool" | "shiyan" | "customer";
export const M683_CANDIDATE_SOURCES: ReadonlyArray<M683CandidateSource> = ["free_tool", "shiyan", "customer"];

export interface M683CommandInput {
  readonly id?: string;
  readonly label?: string;
  /** M692: where this candidate came from. Optional. */
  readonly source?: M683CandidateSource;
  /** M692: optional name of the free tool, for example "Optuna". */
  readonly sourceTool?: string;
  /** Argument array: argv[0] is the executable. Never a shell string. */
  readonly argv: ReadonlyArray<string>;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
}

export type M683AnswerCheckInput =
  | { readonly type: "exit_zero" }
  | { readonly type: "stdout_contains"; readonly substrings: ReadonlyArray<string> }
  | {
      /** Customer checker: receives the program's stdout on stdin; exit 0 means the answer is right. */
      readonly type: "command";
      readonly argv: ReadonlyArray<string>;
      readonly cwd?: string;
    };

export interface M683ConfigInput {
  readonly title?: string;
  readonly current: M683CommandInput;
  readonly candidates: ReadonlyArray<M683CommandInput>;
  readonly answerCheck: M683AnswerCheckInput;
  readonly repeats?: { readonly searchPairs?: number; readonly confirmationPairs?: number };
  readonly timeBudgetMinutes?: number;
  readonly seed?: number;
  readonly noiseFloorPct?: number;
  readonly cacheState?: "NEW_INPUT" | "REPEATED_INPUT";
  readonly lifecyclePhase?: "STARTUP" | "FIRST_RUN" | "STEADY_STATE";
  readonly perRunTimeoutSeconds?: number;
  readonly demonstration?: boolean;
  readonly privacy?: {
    readonly includeCommandArguments?: boolean;
    readonly includeLocalPaths?: boolean;
  };
}

export interface M683NormalizedCommand {
  readonly id: string;
  readonly label: string;
  readonly source?: M683CandidateSource;
  readonly sourceTool?: string;
  readonly argv: ReadonlyArray<string>;
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string>>;
}

export interface M683NormalizedConfig {
  readonly title: string;
  readonly current: M683NormalizedCommand;
  readonly candidates: ReadonlyArray<M683NormalizedCommand>;
  readonly answerCheck: M683AnswerCheckInput;
  readonly searchPairs: number;
  readonly confirmationPairs: number;
  readonly timeBudgetMinutes: number;
  readonly seed: number;
  readonly noiseFloorPct: number;
  readonly cacheState: "NEW_INPUT" | "REPEATED_INPUT";
  readonly lifecyclePhase: "STARTUP" | "FIRST_RUN" | "STEADY_STATE";
  readonly perRunTimeoutSeconds: number;
  readonly demonstration: boolean;
  readonly includeCommandArguments: boolean;
  readonly includeLocalPaths: boolean;
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
}

function normalizeCommand(
  raw: unknown,
  fallbackId: string,
  baseDir: string,
  problems: string[]
): M683NormalizedCommand {
  const c = (raw ?? {}) as Record<string, unknown>;
  if (!isStringArray(c.argv)) {
    problems.push(fallbackId + ': "argv" must be a non-empty array of strings, for example ["python3", "run.py"].');
  }
  const argv = isStringArray(c.argv) ? c.argv : ["invalid"];
  const cwd = typeof c.cwd === "string" ? path.resolve(baseDir, c.cwd) : baseDir;
  let env: Record<string, string> | undefined;
  if (c.env !== undefined) {
    if (c.env === null || typeof c.env !== "object" || Array.isArray(c.env)) {
      problems.push(fallbackId + ': "env" must be an object of string values.');
    } else {
      env = {};
      for (const [k, v] of Object.entries(c.env as Record<string, unknown>)) {
        if (typeof v !== "string") problems.push(fallbackId + ": env value for " + k + " must be a string.");
        else env[k] = v;
      }
    }
  }
  const out: { id: string; label: string; argv: string[]; cwd: string; env?: Record<string, string>; source?: M683CandidateSource; sourceTool?: string } = {
    id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : fallbackId,
    label: typeof c.label === "string" && c.label.trim() ? c.label.trim() : fallbackId,
    argv,
    cwd,
    env,
  };
  // M692: optional source label. It is never inferred.
  if (c.source !== undefined) {
    if (typeof c.source === "string" && (M683_CANDIDATE_SOURCES as ReadonlyArray<string>).includes(c.source)) {
      out.source = c.source as M683CandidateSource;
    } else {
      problems.push(fallbackId + ': "source" must be "free_tool", "shiyan", or "customer" when given.');
    }
  }
  if (c.sourceTool !== undefined) {
    if (typeof c.sourceTool === "string" && c.sourceTool.trim() && c.sourceTool.trim().length <= 80) {
      out.sourceTool = c.sourceTool.trim();
    } else {
      problems.push(fallbackId + ': "sourceTool" must be a short non-empty name when given.');
    }
  }
  return out;
}

export function parseM683Config(
  raw: unknown,
  baseDir: string
): { config: M683NormalizedConfig | null; problems: string[] } {
  const problems: string[] = [];
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { config: null, problems: ["The config must be a JSON object."] };
  }
  const c = raw as Record<string, unknown>;
  const current = normalizeCommand(c.current, "current", baseDir, problems);
  if (!Array.isArray(c.candidates) || c.candidates.length === 0) {
    problems.push('"candidates" must list at least one candidate command.');
  }
  const candidates = Array.isArray(c.candidates)
    ? c.candidates.map((x, i) => normalizeCommand(x, "candidate-" + (i + 1), baseDir, problems))
    : [];
  const ids = new Set<string>([current.id]);
  for (const cand of candidates) {
    if (ids.has(cand.id)) problems.push('Duplicate command id "' + cand.id + '".');
    ids.add(cand.id);
  }

  const ac = (c.answerCheck ?? {}) as Record<string, unknown>;
  let answerCheck: M683AnswerCheckInput = { type: "exit_zero" };
  if (ac.type === "exit_zero") {
    answerCheck = { type: "exit_zero" };
  } else if (ac.type === "stdout_contains") {
    if (!isStringArray(ac.substrings)) problems.push('answerCheck.substrings must be a non-empty array of strings.');
    answerCheck = { type: "stdout_contains", substrings: isStringArray(ac.substrings) ? ac.substrings : [] };
  } else if (ac.type === "command") {
    if (!isStringArray(ac.argv)) problems.push('answerCheck.argv must be a non-empty array of strings.');
    answerCheck = {
      type: "command",
      argv: isStringArray(ac.argv) ? ac.argv : ["invalid"],
      cwd: typeof ac.cwd === "string" ? path.resolve(baseDir, ac.cwd) : baseDir,
    };
  } else {
    problems.push('answerCheck.type must be "exit_zero", "stdout_contains", or "command".');
  }

  const repeats = (c.repeats ?? {}) as Record<string, unknown>;
  const searchPairs = repeats.searchPairs === undefined ? 3 : Number(repeats.searchPairs);
  const confirmationPairs = repeats.confirmationPairs === undefined ? 8 : Number(repeats.confirmationPairs);
  if (!Number.isInteger(searchPairs) || searchPairs < 1 || searchPairs > 50) problems.push("repeats.searchPairs must be a whole number from 1 to 50.");
  if (!Number.isInteger(confirmationPairs) || confirmationPairs < M675_PAIRED_CONFIG.minCleanPairsForVerdict || confirmationPairs > 100) {
    problems.push("repeats.confirmationPairs must be a whole number from " + M675_PAIRED_CONFIG.minCleanPairsForVerdict + " to 100.");
  }
  const timeBudgetMinutes = c.timeBudgetMinutes === undefined ? 30 : Number(c.timeBudgetMinutes);
  if (!(timeBudgetMinutes > 0) || timeBudgetMinutes > 24 * 60) problems.push("timeBudgetMinutes must be between 0 and 1440.");
  const seed = c.seed === undefined ? 683 : Number(c.seed);
  if (!Number.isInteger(seed)) problems.push("seed must be a whole number.");
  const noiseFloorPct = c.noiseFloorPct === undefined ? M675_VALIDATION_THRESHOLDS.minNoiseFloorPct : Number(c.noiseFloorPct);
  if (!(noiseFloorPct >= M675_VALIDATION_THRESHOLDS.minNoiseFloorPct)) {
    problems.push("noiseFloorPct cannot be below M675's minimum of " + M675_VALIDATION_THRESHOLDS.minNoiseFloorPct + "%.");
  }
  const cacheState = c.cacheState === undefined ? "NEW_INPUT" : c.cacheState;
  if (cacheState !== "NEW_INPUT" && cacheState !== "REPEATED_INPUT") problems.push('cacheState must be "NEW_INPUT" or "REPEATED_INPUT".');
  const lifecyclePhase = c.lifecyclePhase === undefined ? "STEADY_STATE" : c.lifecyclePhase;
  if (lifecyclePhase !== "STARTUP" && lifecyclePhase !== "FIRST_RUN" && lifecyclePhase !== "STEADY_STATE") {
    problems.push('lifecyclePhase must be "STARTUP", "FIRST_RUN", or "STEADY_STATE".');
  }
  const perRunTimeoutSeconds = c.perRunTimeoutSeconds === undefined ? 600 : Number(c.perRunTimeoutSeconds);
  if (!(perRunTimeoutSeconds > 0)) problems.push("perRunTimeoutSeconds must be positive.");
  const privacy = (c.privacy ?? {}) as Record<string, unknown>;

  if (problems.length > 0) return { config: null, problems };
  return {
    config: {
      title: typeof c.title === "string" && c.title.trim() ? c.title.trim() : "Customer proof run",
      current,
      candidates,
      answerCheck,
      searchPairs,
      confirmationPairs,
      timeBudgetMinutes,
      seed,
      noiseFloorPct,
      cacheState: cacheState as "NEW_INPUT" | "REPEATED_INPUT",
      lifecyclePhase: lifecyclePhase as "STARTUP" | "FIRST_RUN" | "STEADY_STATE",
      perRunTimeoutSeconds,
      demonstration: c.demonstration === true,
      includeCommandArguments: privacy.includeCommandArguments === true,
      includeLocalPaths: privacy.includeLocalPaths === true,
    },
    problems,
  };
}

// ---------------------------------------------------------------------------
// Host support
// ---------------------------------------------------------------------------

export interface M683HostSupport {
  readonly supported: boolean;
  readonly platform: string;
  readonly isWsl: boolean;
  readonly procAvailable: boolean;
  readonly tasksetAvailable: boolean;
  readonly logicalCpus: number;
  readonly reasons: ReadonlyArray<string>;
  readonly note: string;
}

export function detectM683HostSupport(): M683HostSupport {
  const platform = process.platform;
  const procAvailable =
    existsSync("/proc/stat") && existsSync("/proc/self/stat") && existsSync("/proc/self/status");
  let isWsl = false;
  try {
    isWsl = /microsoft/i.test(readFileSync("/proc/version", "utf8")) || Boolean(process.env.WSL_DISTRO_NAME);
  } catch {
    isWsl = Boolean(process.env.WSL_DISTRO_NAME);
  }
  const tasksetAvailable = platform === "linux" && isTasksetAvailable();
  const reasons: string[] = [];
  if (platform !== "linux") {
    reasons.push("This kit needs Linux (native Linux or WSL Ubuntu). Detected platform: " + platform + ".");
  }
  if (!procAvailable) reasons.push("Linux /proc is not readable here, and M675 measures CPU time and interference from /proc.");
  if (!tasksetAvailable) reasons.push("The taskset tool is missing, so trials cannot be pinned to reserved cores. On Ubuntu or WSL Ubuntu install it with: sudo apt-get install util-linux");
  if (process.env.M683_TEST_UNSUPPORTED_HOST === "1") {
    reasons.push("Unsupported host simulated by the test setting M683_TEST_UNSUPPORTED_HOST=1.");
  }
  const supported = reasons.length === 0;
  return {
    supported,
    platform,
    isWsl,
    procAvailable,
    tasksetAvailable,
    logicalCpus: os.cpus().length,
    reasons,
    note: supported
      ? isWsl
        ? "Supported Linux host (WSL). WSL Ubuntu is expected to work but was not tested by Shiyan."
        : "Supported Linux host."
      : "Unsupported host: no measurement was taken. " + reasons.join(" "),
  };
}

// ---------------------------------------------------------------------------
// Redaction helpers
// ---------------------------------------------------------------------------

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export interface M683CommandRecord {
  readonly id: string;
  readonly label: string;
  readonly executableName: string;
  readonly argumentCount: number;
  readonly argvSha256: string;
  readonly argv?: ReadonlyArray<string>;
  readonly cwd?: string;
  readonly envNames: ReadonlyArray<string>;
  /** M692: present only when the config declared it. */
  readonly source?: M683CandidateSource;
  readonly sourceTool?: string;
}

function redactPathArg(arg: string): string {
  return path.isAbsolute(arg) ? "<path>/" + path.basename(arg) : arg;
}

function commandRecord(cmd: M683NormalizedCommand, cfg: M683NormalizedConfig): M683CommandRecord {
  const base: M683CommandRecord = {
    id: cmd.id,
    label: cmd.label,
    executableName: path.basename(cmd.argv[0] ?? ""),
    argumentCount: Math.max(0, cmd.argv.length - 1),
    argvSha256: sha256Hex(m683CanonicalJson(cmd.argv)),
    envNames: cmd.env ? Object.keys(cmd.env).sort() : [],
  };
  const extra: { argv?: string[]; cwd?: string } = {};
  if (cfg.includeCommandArguments) {
    extra.argv = cfg.includeLocalPaths ? [...cmd.argv] : cmd.argv.map(redactPathArg);
  }
  if (cfg.includeLocalPaths) extra.cwd = cmd.cwd;
  const labels: { source?: M683CandidateSource; sourceTool?: string } = {};
  if (cmd.source !== undefined) labels.source = cmd.source;
  if (cmd.sourceTool !== undefined) labels.sourceTool = cmd.sourceTool;
  return { ...base, ...extra, ...labels };
}

// ---------------------------------------------------------------------------
// Proof types
// ---------------------------------------------------------------------------

export type M683Verdict = "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";

export interface M683AttemptRecord {
  readonly phase: "answer_precheck" | "search" | "confirmation" | "free_tool_confirmation" | "free_tool_head_to_head";
  readonly candidateId: string | null;
  readonly pairIndex: number;
  readonly attemptIndex: number;
  readonly order: "AB" | "BA" | "SINGLE";
  readonly excluded: boolean;
  readonly exclusionReasons: ReadonlyArray<string>;
  readonly current: M683TrialRecord | null;
  readonly candidate: M683TrialRecord | null;
}

export interface M683TrialRecord {
  readonly wallMs: number;
  readonly totalCpuMs: number;
  readonly peakRssKb: number;
  readonly costCoreMs: number;
  readonly exitCode: number | null;
  readonly answerCheckPassed: boolean;
  readonly unexplainedSlowOutlier: boolean;
}

export interface M683Channel {
  readonly currentMedian: number;
  readonly candidateMedian: number;
  readonly medianPairedDiffPct: number;
}

export interface M683CandidateSearchRecord {
  readonly candidateId: string;
  readonly label: string;
  readonly m675Verdict: string;
  readonly cleanPairs: number;
  readonly excludedAttempts: number;
  readonly rerunAttempts: number;
  readonly candidateAnswerFailures: number;
  readonly currentAnswerFailures: number;
  readonly medianPairedWallDiffPct: number;
  readonly ciLowPct: number;
  readonly ciHighPct: number;
  readonly eligible: boolean;
  readonly ineligibleReasons: ReadonlyArray<string>;
  readonly costCoreMs: number;
}

export interface M683Proof {
  readonly schema: typeof M683_PROOF_SCHEMA;
  readonly milestone: typeof M683_MILESTONE;
  readonly title: string;
  readonly demonstration: boolean;
  readonly demonstrationNote: string | null;
  readonly createdAtIso: string;
  readonly substrate: "CPU_LIVE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly host: {
    readonly supported: boolean;
    readonly platform: string;
    readonly isWsl: boolean;
    readonly procAvailable: boolean;
    readonly tasksetAvailable: boolean;
    readonly logicalCpus: number;
    readonly cpuModel: string;
    readonly trialCores: string;
    readonly harnessCores: string;
    readonly note: string;
  };
  readonly measurementCore: {
    readonly module: "src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity.ts";
    readonly functionsCalled: ReadonlyArray<string>;
    readonly noiseFloorPct: number;
    readonly minCleanPairs: number;
    readonly sampleSizeNote: string;
  };
  readonly config: {
    readonly configSha256: string;
    readonly searchPairs: number;
    readonly confirmationPairs: number;
    readonly timeBudgetMinutes: number;
    readonly seed: number;
    readonly cacheState: string;
    readonly lifecyclePhase: string;
  };
  readonly commands: {
    readonly current: M683CommandRecord;
    readonly candidates: ReadonlyArray<M683CommandRecord>;
    readonly argumentsIncluded: boolean;
  };
  readonly answerCheck: {
    readonly type: string;
    readonly strength: "weak" | "customer_defined";
    readonly label: string;
    readonly checkerArgvSha256: string | null;
  };
  readonly answerPrecheck: {
    readonly currentPassed: boolean | null;
    readonly currentWallMs: number | null;
  };
  readonly search: {
    readonly candidates: ReadonlyArray<M683CandidateSearchRecord>;
    readonly selectedCandidateId: string | null;
    readonly selectionRule: string;
  };
  readonly confirmation: {
    readonly candidateId: string;
    readonly m675Verdict: string;
    readonly m675VerdictReasons: ReadonlyArray<string>;
    readonly cleanPairs: number;
    readonly excludedAttempts: number;
    readonly rerunAttempts: number;
    readonly ciLowPct: number;
    readonly ciHighPct: number;
    readonly speed: M683Channel;
    readonly cpuTime: M683Channel;
    readonly peakMemoryKb: M683Channel;
    readonly candidateAnswerFailures: number;
    readonly currentAnswerFailures: number;
  } | null;
  readonly fullCost: {
    readonly unit: "core-milliseconds (wall time x reserved trial cores)";
    readonly answerPrecheckCoreMs: number;
    readonly searchCoreMs: number;
    readonly searchFailedAnswerCoreMs: number;
    readonly confirmationCoreMs: number;
    readonly disturbedAndRerunCoreMs: number;
    readonly totalFullCostCoreMs: number;
    readonly currentMedianCostPerRunCoreMs: number | null;
    readonly candidateMedianCostPerRunCoreMs: number | null;
    readonly breakEvenFutureRuns: number | null;
    readonly breakEvenNote: string;
    readonly note: string;
  };
  readonly budget: {
    readonly timeBudgetMinutes: number;
    readonly elapsedSeconds: number;
    readonly exceeded: boolean;
  };
  readonly attempts: ReadonlyArray<M683AttemptRecord>;
  readonly verdict: M683Verdict;
  readonly recommendation: "KEEP_CURRENT" | "CONSIDER_CANDIDATE";
  readonly headline: string;
  readonly plainLanguage: string;
  readonly verdictReasons: ReadonlyArray<string>;
  readonly notProven: ReadonlyArray<string>;
  readonly privacy: {
    readonly programOutputIncluded: false;
    readonly envValuesIncluded: false;
    readonly uploaded: false;
    readonly note: string;
  };
  readonly sealNote: string;
  readonly honestyFooter: string;
  readonly proofSha256: string;
  /** M692: present only when at least one candidate declared a source. */
  readonly freeToolComparison?: M692FreeToolComparison;
}

/** M692: one confirmed comparison, judged by M675 on fresh runs. */
export interface M692ComparisonRecord {
  readonly m675Verdict: string;
  readonly m675VerdictReasons: ReadonlyArray<string>;
  readonly cleanPairs: number;
  readonly excludedAttempts: number;
  readonly rerunAttempts: number;
  readonly ciLowPct: number;
  readonly ciHighPct: number;
  readonly speed: M683Channel;
  readonly cpuTime: M683Channel;
  readonly peakMemoryKb: M683Channel;
  readonly sideAAnswerFailures: number;
  readonly sideBAnswerFailures: number;
}

export interface M692FreeToolComparison {
  readonly version: "m692-free-tool-comparison.v1";
  readonly declaredSources: ReadonlyArray<{
    readonly candidateId: string;
    readonly source: M683CandidateSource | null;
    readonly sourceTool: string | null;
  }>;
  readonly freeToolCandidateIds: ReadonlyArray<string>;
  readonly bestFreeToolCandidateId: string | null;
  readonly bestFreeToolLabel: string | null;
  readonly bestFreeToolName: string | null;
  readonly selectionRule: string;
  /** True when the best free-tool candidate is the candidate the proof judged. */
  readonly bestFreeToolIsProvenAlternative: boolean;
  readonly provenAlternativeCandidateId: string | null;
  readonly provenAlternativeSource: M683CandidateSource | null;
  /** Fresh confirmation of the best free-tool candidate against the current setup. Null when not run. */
  readonly freeToolVsCurrent: (M692ComparisonRecord & { readonly candidateId: string; readonly verdict: M683Verdict }) | null;
  /** Fresh head-to-head: side A is the best free-tool candidate, side B is the proven alternative. */
  readonly provenAlternativeVsFreeTool: (M692ComparisonRecord & { readonly verdict: M683Verdict }) | null;
  readonly status:
    | "NO_FREE_TOOL_LABELLED"
    | "NOT_RUN"
    | "FREE_TOOL_CONFIRMED"
    | "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE";
  readonly notRunReason: string | null;
  readonly costCoreMs: number;
  readonly note: string;
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function trialRecord(t: TrialMetrics): M683TrialRecord {
  return {
    wallMs: t.wallMs,
    totalCpuMs: t.totalCpuMs,
    peakRssKb: t.peakRssKb,
    costCoreMs: t.totalCostCoreMs,
    exitCode: t.exitCode,
    answerCheckPassed: t.outputCheckPassed,
    unexplainedSlowOutlier: t.unexplainedSlowOutlier,
  };
}

function toChecker(cfg: M683NormalizedConfig): OutputCheckerSpec {
  const ac = cfg.answerCheck;
  if (ac.type === "stdout_contains") return { type: "stdout_contains", substrings: ac.substrings };
  if (ac.type === "command") return { type: "command", command: ac.argv[0]!, args: ac.argv.slice(1), cwd: ac.cwd };
  return { type: "exit_zero" };
}

function toSpec(
  cmd: M683NormalizedCommand,
  cfg: M683NormalizedConfig,
  plan: CoreReservationPlan,
  checker: OutputCheckerSpec
): ArbitraryCommandSpec {
  return {
    id: cmd.id,
    command: cmd.argv[0]!,
    args: cmd.argv.slice(1),
    cwd: cmd.cwd,
    env: cmd.env,
    timeoutMs: Math.round(cfg.perRunTimeoutSeconds * 1000),
    allocatedCores: Math.max(1, plan.trialCores.length),
    cacheState: cfg.cacheState,
    lifecyclePhase: cfg.lifecyclePhase,
    outputChecker: checker,
  };
}

function r4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function attemptsCost(res: PairedComparisonResult): number {
  return res.attempts.reduce((s, a) => s + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
}

function failedAnswerCost(res: PairedComparisonResult): number {
  // Attempts in which at least one side failed its answer check, charged in full (both sides).
  return res.attempts
    .filter((a) => !a.trialA.outputCheckPassed || !a.trialB.outputCheckPassed)
    .reduce((s, a) => s + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
}

function recordAttempts(
  res: PairedComparisonResult,
  phase: "search" | "confirmation",
  candidateId: string,
  out: M683AttemptRecord[]
): void {
  for (const a of res.attempts) {
    out.push({
      phase,
      candidateId,
      pairIndex: a.pairIndex,
      attemptIndex: a.attemptIndex,
      order: a.order,
      excluded: a.excluded,
      exclusionReasons: a.exclusionReasons,
      current: trialRecord(a.trialA),
      candidate: trialRecord(a.trialB),
    });
  }
}

export function sealM683Proof(body: Omit<M683Proof, "proofSha256">): M683Proof {
  const proofSha256 = sha256Hex(m683CanonicalJson(body));
  return { ...body, proofSha256 };
}

export function verifyM683ProofSeal(proof: Record<string, unknown>): boolean {
  if (typeof proof.proofSha256 !== "string") return false;
  return sha256Hex(m683CanonicalJson(m683ProofBody(proof))) === proof.proofSha256;
}

export interface M683RunOptions {
  readonly log?: (line: string) => void;
}

async function runM683CustomerProofCore(
  cfg: M683NormalizedConfig,
  configSha256: string,
  options: M683RunOptions = {}
): Promise<M683Proof> {
  const log = options.log ?? (() => undefined);
  const t0 = performance.now();
  const budgetMs = cfg.timeBudgetMinutes * 60_000;
  const elapsed = () => performance.now() - t0;
  const host = detectM683HostSupport();
  const attempts: M683AttemptRecord[] = [];

  const answerCheckInfo = {
    type: cfg.answerCheck.type,
    strength: cfg.answerCheck.type === "exit_zero" ? ("weak" as const) : ("customer_defined" as const),
    label:
      cfg.answerCheck.type === "exit_zero"
        ? "Weak answer checking: only that the program exited without an error. It does not check that the answer is right."
        : cfg.answerCheck.type === "stdout_contains"
          ? "Customer answer check: the program must exit without error and print the expected text."
          : "Customer answer check: your own checker program reads the output and decides whether the answer is right.",
    checkerArgvSha256: cfg.answerCheck.type === "command" ? sha256Hex(m683CanonicalJson(cfg.answerCheck.argv)) : null,
  };

  const notProvenBase = [
    M683_SEAL_NOTE,
    "This proof covers only this program, these inputs, and this machine. It does not predict results on other machines or inputs.",
    "Customer cost savings are not measured by this proof (customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN).",
    M683_M675_SAMPLE_NOTE,
    "The time your own answer checker takes is not included in the measured cost, because M675 checks answers after each timed run.",
  ];

  const baseBody = (plan: CoreReservationPlan | null) => ({
    schema: M683_PROOF_SCHEMA,
    milestone: M683_MILESTONE,
    title: cfg.title,
    demonstration: cfg.demonstration,
    demonstrationNote: cfg.demonstration
      ? "Demonstration run by Shiyan on its own test machine. This is not a customer result."
      : null,
    createdAtIso: new Date().toISOString(),
    substrate: "CPU_LIVE" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    host: {
      supported: host.supported,
      platform: host.platform,
      isWsl: host.isWsl,
      procAvailable: host.procAvailable,
      tasksetAvailable: host.tasksetAvailable,
      logicalCpus: host.logicalCpus,
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      trialCores: plan ? plan.trialCoresSpec : "",
      harnessCores: plan ? plan.harnessCoresSpec : "",
      note: host.note,
    },
    measurementCore: {
      module: "src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity.ts" as const,
      functionsCalled: [
        "planCoreReservation",
        "pinCurrentHarnessToCores",
        "waitForQuietHost",
        "runArbitraryCommandTrial",
        "runPairedCommandComparison",
      ],
      noiseFloorPct: cfg.noiseFloorPct,
      minCleanPairs: M675_PAIRED_CONFIG.minCleanPairsForVerdict,
      sampleSizeNote: M683_M675_SAMPLE_NOTE,
    },
    config: {
      configSha256,
      searchPairs: cfg.searchPairs,
      confirmationPairs: cfg.confirmationPairs,
      timeBudgetMinutes: cfg.timeBudgetMinutes,
      seed: cfg.seed,
      cacheState: cfg.cacheState,
      lifecyclePhase: cfg.lifecyclePhase,
    },
    commands: {
      current: commandRecord(cfg.current, cfg),
      candidates: cfg.candidates.map((c) => commandRecord(c, cfg)),
      argumentsIncluded: cfg.includeCommandArguments,
    },
    answerCheck: answerCheckInfo,
    privacy: {
      programOutputIncluded: false as const,
      envValuesIncluded: false as const,
      uploaded: false as const,
      note: "By default this proof holds no program output, no environment values, and no full command arguments. Commands are recorded as the executable name, the argument count, and a SHA-256 of the argument list. Nothing was uploaded.",
    },
    sealNote: M683_SEAL_NOTE,
    honestyFooter: M683_HONESTY_FOOTER,
  });

  const emptyCost = {
    unit: "core-milliseconds (wall time x reserved trial cores)" as const,
    answerPrecheckCoreMs: 0,
    searchCoreMs: 0,
    searchFailedAnswerCoreMs: 0,
    confirmationCoreMs: 0,
    disturbedAndRerunCoreMs: 0,
    totalFullCostCoreMs: 0,
    currentMedianCostPerRunCoreMs: null,
    candidateMedianCostPerRunCoreMs: null,
    breakEvenFutureRuns: null,
    breakEvenNote: "Not computed.",
    note: "Full cost counts every search, failed, disturbed, and rerun attempt.",
  };

  if (!host.supported) {
    log(host.note);
    return sealM683Proof({
      ...baseBody(null),
      answerPrecheck: { currentPassed: null, currentWallMs: null },
      search: { candidates: [], selectedCandidateId: null, selectionRule: "Not run: unsupported host." },
      confirmation: null,
      fullCost: emptyCost,
      budget: { timeBudgetMinutes: cfg.timeBudgetMinutes, elapsedSeconds: r4(elapsed() / 1000), exceeded: false },
      attempts,
      verdict: "INCONCLUSIVE",
      recommendation: "KEEP_CURRENT",
      headline: "This machine is not supported, so nothing was measured.",
      plainLanguage: host.note + " Keep your current version.",
      verdictReasons: ["UNSUPPORTED_HOST", ...host.reasons],
      notProven: notProvenBase,
    });
  }

  const plan = planCoreReservation(os.cpus().length);
  pinCurrentHarnessToCores(plan);
  const checker = toChecker(cfg);
  const currentSpec = toSpec(cfg.current, cfg, plan, checker);

  // 1. Answer precheck of the current version (charged to full cost).
  await waitForQuietHost();
  const pre = await runArbitraryCommandTrial(currentSpec, { corePlan: plan, waitForQuiet: false });
  attempts.push({
    phase: "answer_precheck",
    candidateId: null,
    pairIndex: 0,
    attemptIndex: 0,
    order: "SINGLE",
    excluded: pre.interference.disturbed,
    exclusionReasons: pre.interference.disturbanceReasons,
    current: trialRecord(pre),
    candidate: null,
  });
  const precheckCost = pre.totalCostCoreMs;
  log("Answer precheck of current version: " + (pre.outputCheckPassed ? "passed" : "FAILED"));

  const finishEarly = (
    verdict: M683Verdict,
    headline: string,
    plain: string,
    reasons: string[],
    searchRecords: M683CandidateSearchRecord[],
    searchCost: number,
    searchFailed: number,
    disturbed: number
  ): M683Proof =>
    sealM683Proof({
      ...baseBody(plan),
      answerPrecheck: { currentPassed: pre.outputCheckPassed, currentWallMs: pre.wallMs },
      search: {
        candidates: searchRecords,
        selectedCandidateId: null,
        selectionRule:
          "A candidate is eligible only if neither side failed an answer check and search looked better: M675 search verdict BETTER, or, when search has fewer clean pairs than M675's minimum for a verdict, the whole search interval is below minus the noise floor. The eligible candidate with the largest median speed gain is chosen. Search results never decide the verdict.",
      },
      confirmation: null,
      fullCost: {
        ...emptyCost,
        answerPrecheckCoreMs: r4(precheckCost),
        searchCoreMs: r4(searchCost),
        searchFailedAnswerCoreMs: r4(searchFailed),
        disturbedAndRerunCoreMs: r4(disturbed),
        totalFullCostCoreMs: r4(precheckCost + searchCost),
        breakEvenNote: "No candidate was confirmed, so there is no break-even.",
      },
      budget: {
        timeBudgetMinutes: cfg.timeBudgetMinutes,
        elapsedSeconds: r4(elapsed() / 1000),
        exceeded: elapsed() > budgetMs,
      },
      attempts,
      verdict,
      recommendation: "KEEP_CURRENT",
      headline,
      plainLanguage: plain,
      verdictReasons: reasons,
      notProven: notProvenBase,
    });

  if (!pre.outputCheckPassed) {
    return finishEarly(
      "INCONCLUSIVE",
      "Your current version did not pass the answer check.",
      "Your current command did not pass your answer check (or did not finish), so there is nothing trustworthy to compare against. Fix the current command or the answer check, then run the proof again. Keep your current version for now.",
      ["CURRENT_VERSION_FAILED_ANSWER_CHECK"],
      [],
      0,
      0,
      0
    );
  }

  // 2. Search: compare each candidate with the current version. Used only to choose.
  const searchRecords: M683CandidateSearchRecord[] = [];
  let searchCost = 0;
  let searchFailed = 0;
  let disturbedCost = 0;
  let budgetExceeded = false;
  for (let i = 0; i < cfg.candidates.length; i++) {
    if (elapsed() > budgetMs) {
      budgetExceeded = true;
      break;
    }
    const cand = cfg.candidates[i]!;
    log("Search: current vs " + cand.id);
    const res = await runPairedCommandComparison(currentSpec, toSpec(cand, cfg, plan, checker), {
      comparisonId: "m683-search-" + cand.id,
      pairs: cfg.searchPairs,
      seed: cfg.seed + 101 * (i + 1),
      noiseFloorPct: cfg.noiseFloorPct,
      corePlan: plan,
      waitForQuiet: true,
    });
    recordAttempts(res, "search", cand.id, attempts);
    const cost = attemptsCost(res);
    searchCost += cost;
    searchFailed += failedAnswerCost(res);
    disturbedCost += res.fullCost.excludedRerunCoreMs;
    const candFails = res.attempts.filter((a) => !a.trialB.outputCheckPassed).length;
    const curFails = res.attempts.filter((a) => !a.trialA.outputCheckPassed).length;
    const reasons: string[] = [];
    if (candFails > 0) reasons.push("CANDIDATE_FAILED_ANSWER_CHECK (" + candFails + " runs)");
    if (curFails > 0) reasons.push("CURRENT_FAILED_ANSWER_CHECK (" + curFails + " runs)");
    // Search only nominates; confirmation judges. M675 marks fewer than
    // minCleanPairsForVerdict clean pairs INCONCLUSIVE, and search deliberately uses fewer
    // pairs than confirmation, so a short search is nominated on its interval instead.
    const shortSearchLooksBetter =
      res.verdict === "INCONCLUSIVE" &&
      res.cleanPairs > 0 &&
      res.cleanPairs < M675_PAIRED_CONFIG.minCleanPairsForVerdict &&
      res.latencyBootstrap.ciHigh < -cfg.noiseFloorPct;
    if (res.verdict !== "BETTER" && !shortSearchLooksBetter) reasons.push("SEARCH_VERDICT_" + res.verdict);
    searchRecords.push({
      candidateId: cand.id,
      label: cand.label,
      m675Verdict: res.verdict,
      cleanPairs: res.cleanPairs,
      excludedAttempts: res.excludedAttempts,
      rerunAttempts: res.rerunAttempts,
      candidateAnswerFailures: candFails,
      currentAnswerFailures: curFails,
      medianPairedWallDiffPct: res.latency.medianPairedDiffPct,
      ciLowPct: res.latencyBootstrap.ciLow,
      ciHighPct: res.latencyBootstrap.ciHigh,
      eligible: reasons.length === 0,
      ineligibleReasons: reasons,
      costCoreMs: r4(cost),
    });
  }

  if (budgetExceeded) {
    return finishEarly(
      "INCONCLUSIVE",
      "The time budget ran out during the search.",
      "The search did not finish within the time budget, so no candidate was confirmed. Keep your current version, or run again with a larger time budget.",
      ["TIME_BUDGET_EXCEEDED_DURING_SEARCH"],
      searchRecords,
      searchCost,
      searchFailed,
      disturbedCost
    );
  }

  const eligible = searchRecords
    .filter((s) => s.eligible)
    .sort((a, b) => a.medianPairedWallDiffPct - b.medianPairedWallDiffPct);
  const selected = eligible[0] ?? null;

  if (!selected) {
    const anyCandFail = searchRecords.some((s) => s.candidateAnswerFailures > 0);
    const allWorse = searchRecords.length > 0 && searchRecords.every((s) => s.m675Verdict === "WORSE");
    const anyInconc = searchRecords.some((s) => s.m675Verdict === "INCONCLUSIVE");
    const verdict: M683Verdict = allWorse ? "WORSE" : anyInconc ? "INCONCLUSIVE" : "NO_CLEAR_DIFFERENCE";
    const headline =
      verdict === "WORSE"
        ? "Keep your current version. The candidates were slower in the search."
        : verdict === "INCONCLUSIVE"
          ? "Keep your current version. The search could not reach a clear result."
          : "Keep your current version. No candidate showed a clear improvement.";
    return finishEarly(
      verdict,
      headline,
      headline +
        (anyCandFail ? " At least one candidate failed the answer check, and a candidate that fails is never recommended." : "") +
        " This is a normal result: the search cost is recorded in full below.",
      ["NO_CANDIDATE_SELECTED_IN_SEARCH", ...(anyCandFail ? ["CANDIDATE_FAILED_ANSWER_CHECK_NEVER_RECOMMENDED"] : [])],
      searchRecords,
      searchCost,
      searchFailed,
      disturbedCost
    );
  }

  // 3. Fresh confirmation of the chosen candidate. Only this decides the verdict.
  if (elapsed() > budgetMs) {
    return finishEarly(
      "INCONCLUSIVE",
      "The time budget ran out before the confirmation runs.",
      "A candidate was chosen in the search, but the time budget ran out before fresh confirmation runs. Keep your current version.",
      ["TIME_BUDGET_EXCEEDED_BEFORE_CONFIRMATION"],
      searchRecords,
      searchCost,
      searchFailed,
      disturbedCost
    );
  }
  const chosen = cfg.candidates.find((c) => c.id === selected.candidateId)!;
  log("Confirmation: current vs " + chosen.id);
  const conf = await runPairedCommandComparison(currentSpec, toSpec(chosen, cfg, plan, checker), {
    comparisonId: "m683-confirmation-" + chosen.id,
    pairs: cfg.confirmationPairs,
    seed: cfg.seed + 7919,
    noiseFloorPct: cfg.noiseFloorPct,
    corePlan: plan,
    waitForQuiet: true,
    searchOverheadCoreMs: searchCost + precheckCost,
  });
  recordAttempts(conf, "confirmation", chosen.id, attempts);
  const confCost = attemptsCost(conf);
  disturbedCost += conf.fullCost.excludedRerunCoreMs;
  const confCandFails = conf.attempts.filter((a) => !a.trialB.outputCheckPassed).length;
  const confCurFails = conf.attempts.filter((a) => !a.trialA.outputCheckPassed).length;
  const overBudget = elapsed() > budgetMs;

  const reasons: string[] = [...conf.verdictReasons];
  let verdict: M683Verdict = conf.verdict;
  if (confCandFails > 0 || confCurFails > 0) {
    verdict = "INCONCLUSIVE";
    if (confCandFails > 0) reasons.push("CANDIDATE_FAILED_ANSWER_CHECK_NEVER_RECOMMENDED (" + confCandFails + " runs)");
    if (confCurFails > 0) reasons.push("CURRENT_FAILED_ANSWER_CHECK (" + confCurFails + " runs)");
  }
  if (overBudget) {
    verdict = "INCONCLUSIVE";
    reasons.push("TIME_BUDGET_EXCEEDED");
  }
  const recommend = verdict === "BETTER" && confCandFails === 0 && confCurFails === 0;

  const curPerRun = conf.latency.medianA * Math.max(1, plan.trialCores.length);
  const candPerRun = conf.latency.medianB * Math.max(1, plan.trialCores.length);
  const totalCost = precheckCost + searchCost + confCost;
  const perRunGain = curPerRun - candPerRun;
  const breakEven = recommend && perRunGain > 0 ? Math.ceil(totalCost / perRunGain) : null;
  const breakEvenNote =
    breakEven !== null
      ? "About " + breakEven + " future runs of the candidate are needed before the time spent searching and confirming is paid back, counting the full cost."
      : recommend
        ? "The candidate was faster but did not use less full cost per run, so the search cost is not paid back by running it."
        : "No candidate is recommended, so there is no break-even. The search cost is still counted.";

  const pct = Math.abs(conf.latency.medianPairedDiffPct).toFixed(1);
  let headline: string;
  let plain: string;
  if (recommend) {
    headline = "The candidate looks better: about " + pct + "% faster, and every answer check passed.";
    plain =
      "On fresh confirmation runs, \"" + chosen.label + "\" was faster than your current version beyond the measurement noise, and every answer check passed. You can consider switching, after checking the full cost and break-even below.";
  } else if (verdict === "WORSE") {
    headline = "Keep your current version. The candidate was slower.";
    plain = "On fresh confirmation runs, the candidate chosen in the search was slower than your current version. Keep your current version.";
  } else if (verdict === "NO_CLEAR_DIFFERENCE") {
    headline = "Keep your current version. No clear difference.";
    plain = "On fresh confirmation runs, the difference between the candidate and your current version was within measurement noise. Keeping your current version is a normal, sound choice.";
  } else {
    headline = "Keep your current version. The result is inconclusive.";
    plain =
      "The confirmation runs could not support a clear verdict" +
      (confCandFails > 0 ? ", and the candidate failed the answer check, so it is never recommended" : "") +
      ". Keep your current version.";
  }

  return sealM683Proof({
    ...baseBody(plan),
    answerPrecheck: { currentPassed: pre.outputCheckPassed, currentWallMs: pre.wallMs },
    search: {
      candidates: searchRecords,
      selectedCandidateId: selected.candidateId,
      selectionRule:
        "A candidate is eligible only if neither side failed an answer check and search looked better: M675 search verdict BETTER, or, when search has fewer clean pairs than M675's minimum for a verdict, the whole search interval is below minus the noise floor. The eligible candidate with the largest median speed gain is chosen. Search results never decide the verdict.",
    },
    confirmation: {
      candidateId: chosen.id,
      m675Verdict: conf.verdict,
      m675VerdictReasons: conf.verdictReasons,
      cleanPairs: conf.cleanPairs,
      excludedAttempts: conf.excludedAttempts,
      rerunAttempts: conf.rerunAttempts,
      ciLowPct: conf.latencyBootstrap.ciLow,
      ciHighPct: conf.latencyBootstrap.ciHigh,
      speed: {
        currentMedian: conf.latency.medianA,
        candidateMedian: conf.latency.medianB,
        medianPairedDiffPct: conf.latency.medianPairedDiffPct,
      },
      cpuTime: {
        currentMedian: conf.cpuTime.medianA,
        candidateMedian: conf.cpuTime.medianB,
        medianPairedDiffPct: conf.cpuTime.medianPairedDiffPct,
      },
      peakMemoryKb: {
        currentMedian: conf.peakMemoryKb.medianA,
        candidateMedian: conf.peakMemoryKb.medianB,
        medianPairedDiffPct: conf.peakMemoryKb.medianPairedDiffPct,
      },
      candidateAnswerFailures: confCandFails,
      currentAnswerFailures: confCurFails,
    },
    fullCost: {
      ...emptyCost,
      answerPrecheckCoreMs: r4(precheckCost),
      searchCoreMs: r4(searchCost),
      searchFailedAnswerCoreMs: r4(searchFailed),
      confirmationCoreMs: r4(confCost),
      disturbedAndRerunCoreMs: r4(disturbedCost),
      totalFullCostCoreMs: r4(totalCost),
      currentMedianCostPerRunCoreMs: r4(curPerRun),
      candidateMedianCostPerRunCoreMs: r4(candPerRun),
      breakEvenFutureRuns: breakEven,
      breakEvenNote,
    },
    budget: {
      timeBudgetMinutes: cfg.timeBudgetMinutes,
      elapsedSeconds: r4(elapsed() / 1000),
      exceeded: overBudget,
    },
    attempts,
    verdict,
    recommendation: recommend ? "CONSIDER_CANDIDATE" : "KEEP_CURRENT",
    headline,
    plainLanguage: plain,
    verdictReasons: reasons,
    notProven: notProvenBase,
  });
}

// ---------------------------------------------------------------------------
// M692: free-tool comparison
// ---------------------------------------------------------------------------

const M692_FREE_TOOL_SELECTION_RULE =
  "Among candidates the config labelled \"free_tool\", the one with the largest median speed gain in the search is chosen as the best free option. The search only chooses it; it is then judged on its own fresh confirmation runs against the current setup. If the proven alternative is a different candidate, the two are also compared head to head on fresh runs.";

const M692_FREE_TOOL_NOTE =
  "A result against your current setup is not a result against free tools. Only the comparisons recorded here, each on fresh runs, say anything about the best free option tested. Search results alone are not evidence.";

function m692Record(res: PairedComparisonResult): M692ComparisonRecord {
  return {
    m675Verdict: res.verdict,
    m675VerdictReasons: res.verdictReasons,
    cleanPairs: res.cleanPairs,
    excludedAttempts: res.excludedAttempts,
    rerunAttempts: res.rerunAttempts,
    ciLowPct: res.latencyBootstrap.ciLow,
    ciHighPct: res.latencyBootstrap.ciHigh,
    speed: {
      currentMedian: res.latency.medianA,
      candidateMedian: res.latency.medianB,
      medianPairedDiffPct: res.latency.medianPairedDiffPct,
    },
    cpuTime: {
      currentMedian: res.cpuTime.medianA,
      candidateMedian: res.cpuTime.medianB,
      medianPairedDiffPct: res.cpuTime.medianPairedDiffPct,
    },
    peakMemoryKb: {
      currentMedian: res.peakMemoryKb.medianA,
      candidateMedian: res.peakMemoryKb.medianB,
      medianPairedDiffPct: res.peakMemoryKb.medianPairedDiffPct,
    },
    sideAAnswerFailures: res.attempts.filter((a) => !a.trialA.outputCheckPassed).length,
    sideBAnswerFailures: res.attempts.filter((a) => !a.trialB.outputCheckPassed).length,
  };
}

function m692JudgedVerdict(rec: M692ComparisonRecord, overBudget: boolean): M683Verdict {
  if (rec.sideAAnswerFailures > 0 || rec.sideBAnswerFailures > 0 || overBudget) return "INCONCLUSIVE";
  const v = rec.m675Verdict;
  if (v === "BETTER" || v === "WORSE" || v === "NO_CLEAR_DIFFERENCE") return v;
  return "INCONCLUSIVE";
}

function m692RecordAttempts(
  res: PairedComparisonResult,
  phase: "free_tool_confirmation" | "free_tool_head_to_head",
  candidateId: string,
  out: M683AttemptRecord[]
): void {
  for (const a of res.attempts) {
    out.push({
      phase,
      candidateId,
      pairIndex: a.pairIndex,
      attemptIndex: a.attemptIndex,
      order: a.order,
      excluded: a.excluded,
      exclusionReasons: a.exclusionReasons,
      current: trialRecord(a.trialA),
      candidate: trialRecord(a.trialB),
    });
  }
}

/**
 * Runs the M683 kit unchanged, then, only when the config declared where candidates came from,
 * adds the sealed free-tool comparison. Configs without source labels produce exactly the
 * proof the kit produced before M692.
 */
export async function runM683CustomerProof(
  cfg: M683NormalizedConfig,
  configSha256: string,
  options: M683RunOptions = {}
): Promise<M683Proof> {
  const log = options.log ?? (() => undefined);
  const t0 = performance.now();
  const base = await runM683CustomerProofCore(cfg, configSha256, options);
  const declared = cfg.candidates.some((c) => c.source !== undefined || c.sourceTool !== undefined);
  if (!declared) return base;

  const declaredSources = cfg.candidates.map((c) => ({
    candidateId: c.id,
    source: c.source ?? null,
    sourceTool: c.sourceTool ?? null,
  }));
  const freeIds = cfg.candidates.filter((c) => c.source === "free_tool").map((c) => c.id);
  const provenId = base.confirmation ? base.confirmation.candidateId : null;
  const provenSource = provenId ? cfg.candidates.find((c) => c.id === provenId)?.source ?? null : null;

  const searched = base.search.candidates.filter((r) => freeIds.includes(r.candidateId));
  const clean = searched.filter((r) => r.candidateAnswerFailures === 0 && r.currentAnswerFailures === 0);
  const pool = clean.length > 0 ? clean : searched;
  const best = [...pool].sort((a, b) => a.medianPairedWallDiffPct - b.medianPairedWallDiffPct)[0] ?? null;
  const bestCmd = best ? cfg.candidates.find((c) => c.id === best.candidateId) ?? null : null;

  const common = {
    version: "m692-free-tool-comparison.v1" as const,
    declaredSources,
    freeToolCandidateIds: freeIds,
    bestFreeToolCandidateId: bestCmd ? bestCmd.id : null,
    bestFreeToolLabel: bestCmd ? bestCmd.label : null,
    bestFreeToolName: bestCmd ? bestCmd.sourceTool ?? null : null,
    selectionRule: M692_FREE_TOOL_SELECTION_RULE,
    provenAlternativeCandidateId: provenId,
    provenAlternativeSource: provenSource,
    note: M692_FREE_TOOL_NOTE,
  };

  const finish = (
    extra: Omit<M692FreeToolComparison, keyof typeof common | "costCoreMs">,
    attempts: ReadonlyArray<M683AttemptRecord>,
    addedCost: number,
    addedDisturbed: number
  ): M683Proof => {
    const body: Record<string, unknown> = { ...(base as unknown as Record<string, unknown>) };
    delete body.proofSha256;
    const total = base.fullCost.totalFullCostCoreMs + addedCost;
    let breakEven = base.fullCost.breakEvenFutureRuns;
    if (breakEven !== null && addedCost > 0) {
      const gain =
        (base.fullCost.currentMedianCostPerRunCoreMs ?? 0) - (base.fullCost.candidateMedianCostPerRunCoreMs ?? 0);
      breakEven = gain > 0 ? Math.ceil(total / gain) : null;
    }
    const breakEvenNote =
      breakEven !== base.fullCost.breakEvenFutureRuns && breakEven !== null
        ? "About " + breakEven + " future runs of the candidate are needed before the time spent searching, confirming, and checking the free option is paid back, counting the full cost."
        : base.fullCost.breakEvenNote;
    const out = {
      ...body,
      attempts,
      fullCost: {
        ...base.fullCost,
        freeToolComparisonCoreMs: r4(addedCost),
        disturbedAndRerunCoreMs: r4(base.fullCost.disturbedAndRerunCoreMs + addedDisturbed),
        totalFullCostCoreMs: r4(total),
        breakEvenFutureRuns: breakEven,
        breakEvenNote,
      },
      freeToolComparison: { ...common, ...extra, costCoreMs: r4(addedCost) },
    };
    return sealM683Proof(out as unknown as Omit<M683Proof, "proofSha256">);
  };

  if (freeIds.length === 0) {
    return finish(
      {
        bestFreeToolIsProvenAlternative: false,
        freeToolVsCurrent: null,
        provenAlternativeVsFreeTool: null,
        status: "NO_FREE_TOOL_LABELLED",
        notRunReason: "No candidate was labelled as coming from a free tool.",
      },
      base.attempts,
      0,
      0
    );
  }

  const budgetMs = cfg.timeBudgetMinutes * 60_000;
  const elapsed = () => performance.now() - t0;
  let notRun: string | null = null;
  if (!base.host.supported) notRun = "This machine is not supported, so nothing was measured.";
  else if (base.answerPrecheck.currentPassed !== true) notRun = "Your current version did not pass the answer check.";
  else if (!bestCmd) notRun = "The free-tool candidate was not reached in the search.";
  else if (base.budget.exceeded || elapsed() > budgetMs) notRun = "The time budget ran out before the free option could be confirmed.";

  if (notRun !== null || !bestCmd) {
    return finish(
      {
        bestFreeToolIsProvenAlternative: false,
        freeToolVsCurrent: null,
        provenAlternativeVsFreeTool: null,
        status: "NOT_RUN",
        notRunReason: notRun ?? "The free option was not confirmed.",
      },
      base.attempts,
      0,
      0
    );
  }

  const plan = planCoreReservation(os.cpus().length);
  pinCurrentHarnessToCores(plan);
  const checker = toChecker(cfg);
  const currentSpec = toSpec(cfg.current, cfg, plan, checker);
  const attempts: M683AttemptRecord[] = [...base.attempts];
  let addedCost = 0;
  let addedDisturbed = 0;
  const isProven = provenId === bestCmd.id;

  let freeVsCurrent: M692FreeToolComparison["freeToolVsCurrent"] = null;
  if (isProven && base.confirmation) {
    const c = base.confirmation;
    freeVsCurrent = {
      candidateId: bestCmd.id,
      verdict:
        c.candidateAnswerFailures > 0 || c.currentAnswerFailures > 0 || base.budget.exceeded
          ? "INCONCLUSIVE"
          : c.m675Verdict === "BETTER" || c.m675Verdict === "WORSE" || c.m675Verdict === "NO_CLEAR_DIFFERENCE"
            ? c.m675Verdict
            : "INCONCLUSIVE",
      m675Verdict: c.m675Verdict,
      m675VerdictReasons: c.m675VerdictReasons,
      cleanPairs: c.cleanPairs,
      excludedAttempts: c.excludedAttempts,
      rerunAttempts: c.rerunAttempts,
      ciLowPct: c.ciLowPct,
      ciHighPct: c.ciHighPct,
      speed: c.speed,
      cpuTime: c.cpuTime,
      peakMemoryKb: c.peakMemoryKb,
      sideAAnswerFailures: c.currentAnswerFailures,
      sideBAnswerFailures: c.candidateAnswerFailures,
    };
  } else {
    log("Free-tool confirmation: current vs " + bestCmd.id);
    const res = await runPairedCommandComparison(currentSpec, toSpec(bestCmd, cfg, plan, checker), {
      comparisonId: "m692-free-tool-confirmation-" + bestCmd.id,
      pairs: cfg.confirmationPairs,
      seed: cfg.seed + 15823,
      noiseFloorPct: cfg.noiseFloorPct,
      corePlan: plan,
      waitForQuiet: true,
    });
    m692RecordAttempts(res, "free_tool_confirmation", bestCmd.id, attempts);
    addedCost += attemptsCost(res);
    addedDisturbed += res.fullCost.excludedRerunCoreMs;
    const rec = m692Record(res);
    freeVsCurrent = { candidateId: bestCmd.id, verdict: m692JudgedVerdict(rec, elapsed() > budgetMs), ...rec };
  }

  let head: M692FreeToolComparison["provenAlternativeVsFreeTool"] = null;
  let headNote: string | null = null;
  if (!isProven && provenId && base.confirmation) {
    const provenCmd = cfg.candidates.find((c) => c.id === provenId);
    if (provenCmd && elapsed() > budgetMs) {
      headNote = "The time budget ran out before the head-to-head runs.";
    } else if (provenCmd) {
      log("Head to head: free option " + bestCmd.id + " vs proven alternative " + provenCmd.id);
      const res = await runPairedCommandComparison(toSpec(bestCmd, cfg, plan, checker), toSpec(provenCmd, cfg, plan, checker), {
        comparisonId: "m692-head-to-head-" + provenCmd.id + "-vs-" + bestCmd.id,
        pairs: cfg.confirmationPairs,
        seed: cfg.seed + 32491,
        noiseFloorPct: cfg.noiseFloorPct,
        corePlan: plan,
        waitForQuiet: true,
      });
      m692RecordAttempts(res, "free_tool_head_to_head", provenCmd.id, attempts);
      addedCost += attemptsCost(res);
      addedDisturbed += res.fullCost.excludedRerunCoreMs;
      const rec = m692Record(res);
      head = { verdict: m692JudgedVerdict(rec, elapsed() > budgetMs), ...rec };
    }
  }

  return finish(
    {
      bestFreeToolIsProvenAlternative: isProven,
      freeToolVsCurrent: freeVsCurrent,
      provenAlternativeVsFreeTool: head,
      status: isProven ? "FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE" : "FREE_TOOL_CONFIRMED",
      notRunReason: headNote,
    },
    attempts,
    addedCost,
    addedDisturbed
  );
}
