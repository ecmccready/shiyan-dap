/**
 * M200 - PredictiveAutonomyLoopService (aethel.predictive-autonomy-loop/1).
 *
 * Brings bounded, fail-closed pre-cycle regime forecasting into Workspace A's
 * live CPU_LIVE execution loop:
 *   1. Forecasts upcoming cycle execution mode (OPTIMIZED_CANDIDATE vs
 *      BASELINE_SAFE_FALLBACK) before committing compute using prior-cycle
 *      observed CPU_LIVE telemetry.
 *   2. Enforces deterministic fail-closed fallback to BASELINE_SAFE_FALLBACK
 *      whenever confidence < minConfidenceThreshold, prior parity breached,
 *      or realized regret exceeded maxRegretBudget.
 *   3. Executes real host CPU_LIVE kernels via M180 + M172 bit-exact oracle
 *      verification and records honest Verified useful outcomes / Total compute
 *      cost plus realized regret vs best-in-hindsight mode in a hash-chained
 *      predictive decision ledger.
 *   4. Keeps Virtual Silicon strictly SIMULATION_ONLY and evidenceOnly: true
 *      in Proof/Acceptance only (never gating pre-cycle selection), preserves
 *      Acquisition gate LOCKED (0 of 5) and outboundExecuted: false, and has
 *      zero imports from src/acv/** or reports/**.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  baselineStrategyId,
  candidateStrategyIds,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
} from "../autonomous-optimization-proof/cpu-live-runner";
import { MultiscaleVirtualChipWorkbench } from "../multiscale-virtual-chip/evaluator";
import {
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  GENESIS_DECISION_DIGEST,
  HONEST_BOUNDARIES,
  MAX_EMPIRICAL_CONFIDENCE,
  PREDICTIVE_ACQUISITION_GATE,
  PREDICTIVE_AUTONOMY_CONTRACT,
  PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA,
  PREDICTIVE_HONEST_SCOPE_LIMITS,
  PREDICTIVE_VALID_FAMILIES,
  PREDICTIVE_WORKLOAD_CATALOG,
  SEALED_ACV_SEPARATION,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  computeCycleDecisionDigest,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  verifyCycleLedgerChain,
  type CycleFamilyExecutionResult,
  type CycleStrategyTelemetry,
  type ExecutionMode,
  type FallbackReason,
  type PreCycleRegimeForecast,
  type PredictiveAutonomyInput,
  type PredictiveAutonomyReceipt,
  type PredictiveAutonomyReceiptPayload,
  type PredictiveAutonomySummary,
  type PredictiveCycleDecisionCore,
  type PredictiveCycleRecord,
  type PredictiveFamilyCatalogEntry,
  type PredictiveVirtualSiliconAnnex,
  type ReceiptVerificationResult,
  type RegimeShiftIndicator,
  type ValidatedPredictiveAutonomySpec,
} from "./contract";

export type PredictiveAutonomyErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "UNSUPPORTED_FAMILY"
  | "SIGNING_NOT_CONFIGURED";

export class PredictiveAutonomyError extends Error {
  readonly code: PredictiveAutonomyErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: PredictiveAutonomyErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "PredictiveAutonomyError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunPredictiveAutonomyResult {
  readonly receipt: PredictiveAutonomyReceipt;
  readonly markdown: string;
}

const TENANT_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{1,63}$/;
const ORG_RE = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const DEFAULT_CYCLES = 4;
const DEFAULT_REPEATS_PER_CYCLE = 2;
const DEFAULT_SEED = 20001;
const DEFAULT_MIN_CONFIDENCE = 0.7;
const DEFAULT_MAX_REGRET_BUDGET = 0.1;
const BT = String.fromCharCode(96);

function codeSpan(text: string): string {
  return BT + text + BT;
}

function catalogEntryFor(familyId: CpuFamilyId): PredictiveFamilyCatalogEntry {
  const found = PREDICTIVE_WORKLOAD_CATALOG.find((e) => e.familyId === familyId);
  if (!found) {
    throw new PredictiveAutonomyError(
      "UNSUPPORTED_FAMILY",
      "Workload family is not in the verified CPU_LIVE catalog: " + familyId,
      400,
      { familyId }
    );
  }
  return found;
}

function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (PREDICTIVE_VALID_FAMILIES as readonly string[]).includes(value);
}

function buildStrategyTelemetry(
  strategyId: string,
  repeats: number,
  medianCpuMs: number,
  totalCpuMs: number,
  totalWallMs: number,
  verifierCpuMs: number,
  outputSha256: string,
  expectedSha256: string,
  bitExact: boolean,
  digestMatch: boolean,
  verified: boolean
): CycleStrategyTelemetry {
  const totalComputeCostCpuMs = round3(Math.max(0.001, totalCpuMs + verifierCpuMs));
  const verifiedOutcomes = verified ? repeats : 0;
  return {
    strategyId,
    repeats,
    verifiedOutcomes,
    medianCpuMs: round3(medianCpuMs),
    totalCpuMs: round3(totalCpuMs),
    totalWallMs: round3(totalWallMs),
    verifierCpuMs: round3(verifierCpuMs),
    totalComputeCostCpuMs,
    outcomesPerSec: outcomesPerComputeSecond(verifiedOutcomes, totalComputeCostCpuMs),
    outputSha256,
    expectedSha256,
    bitExact,
    digestMatch,
    verified,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computePriorStats(priorCycles: readonly PredictiveCycleRecord[]): {
  readonly rollingEfficiencyRatio: number;
  readonly efficiencyStability: number;
  readonly priorCumulativeMeanRegret: number;
  readonly priorParityBreach: boolean;
} {
  if (priorCycles.length === 0) {
    return {
      rollingEfficiencyRatio: 1.0,
      efficiencyStability: 0.72,
      priorCumulativeMeanRegret: 0,
      priorParityBreach: false,
    };
  }

  const ratios = priorCycles.map((c) =>
    c.baselineOutcomesPerSec > 0 ? c.optimizedOutcomesPerSec / c.baselineOutcomesPerSec : 0
  );
  const meanRatio = ratios.reduce((acc, r) => acc + r, 0) / ratios.length;
  const variance = ratios.reduce((acc, r) => acc + (r - meanRatio) * (r - meanRatio), 0) / ratios.length;
  const stdDev = Math.sqrt(Math.max(0, variance));
  const cv = meanRatio > 0 ? stdDev / meanRatio : 1;
  const efficiencyStability = round6(clamp(1 / (1 + cv), 0.1, 1.0));
  const priorCumulativeMeanRegret = priorCycles[priorCycles.length - 1].cumulativeMeanRegret;
  const priorParityBreach = priorCycles.some((c) => c.parityBreachDetected);

  return {
    rollingEfficiencyRatio: round6(meanRatio),
    efficiencyStability,
    priorCumulativeMeanRegret: round6(priorCumulativeMeanRegret),
    priorParityBreach,
  };
}

export function forecastNextCycle(
  cycleIndex: number,
  priorCycles: readonly PredictiveCycleRecord[],
  minConfidenceThreshold: number,
  maxRegretBudget: number
): PreCycleRegimeForecast {
  const stats = computePriorStats(priorCycles);

  if (stats.priorParityBreach) {
    return {
      cycleIndex,
      predictedMode: "BASELINE_SAFE_FALLBACK",
      selectedMode: "BASELINE_SAFE_FALLBACK",
      confidence: 0,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
      maxRegretBudget,
      regimeShiftIndicator: "SAFETY_LOCKOUT",
      fallbackTriggered: true,
      fallbackReason: "PRIOR_PARITY_BREACH",
      forecastReason:
        "Prior cycle recorded a bit-exact parity breach; locked fail-closed to BASELINE_SAFE_FALLBACK.",
    };
  }

  // Note: regret budget lockout is evaluated after computing empirical confidence
  // so an explicit low-confidence threshold (e.g. 0.999) reports LOW_CONFIDENCE consistently.

  if (priorCycles.length === 0) {
    const bootstrapConfidence = round6(clamp(0.75, 0, MAX_EMPIRICAL_CONFIDENCE));
    const lowConfidence = bootstrapConfidence < minConfidenceThreshold;
    const selectedMode: ExecutionMode = lowConfidence ? "BASELINE_SAFE_FALLBACK" : "OPTIMIZED_CANDIDATE";
    const fallbackReason: FallbackReason = lowConfidence ? "LOW_CONFIDENCE" : "NONE";

    return {
      cycleIndex,
      predictedMode: "OPTIMIZED_CANDIDATE",
      selectedMode,
      confidence: bootstrapConfidence,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: 0,
      maxRegretBudget,
      regimeShiftIndicator: "COLD_START_BOOTSTRAP",
      fallbackTriggered: lowConfidence,
      fallbackReason,
      forecastReason: lowConfidence
        ? "Cold-start bootstrap confidence (" +
          bootstrapConfidence.toFixed(4) +
          ") is below minConfidenceThreshold (" +
          minConfidenceThreshold.toFixed(4) +
          "); falling back fail-closed to BASELINE_SAFE_FALLBACK."
        : "Cold-start bootstrap confidence (" +
          bootstrapConfidence.toFixed(4) +
          ") meets minConfidenceThreshold (" +
          minConfidenceThreshold.toFixed(4) +
          "); probing OPTIMIZED_CANDIDATE under live oracle verification.",
    };
  }

  const ratioMargin = stats.rollingEfficiencyRatio - 1.0;
  const sampleBoost = clamp(priorCycles.length * 0.04, 0, 0.16);
  const rawConfidence =
    ratioMargin >= 0
      ? 0.55 + stats.efficiencyStability * 0.25 + clamp(ratioMargin * 0.2, 0, 0.12) + sampleBoost
      : 0.45 + stats.efficiencyStability * 0.2;
  const confidence = round6(clamp(rawConfidence, 0.05, MAX_EMPIRICAL_CONFIDENCE));

  if (confidence < minConfidenceThreshold) {
    return {
      cycleIndex,
      predictedMode: stats.rollingEfficiencyRatio >= 1.0 ? "OPTIMIZED_CANDIDATE" : "BASELINE_SAFE_FALLBACK",
      selectedMode: "BASELINE_SAFE_FALLBACK",
      confidence,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
      maxRegretBudget,
      regimeShiftIndicator:
        stats.efficiencyStability >= 0.75 ? "STABLE_OPTIMIZED_REGIME" : "VOLATILE_REGIME",
      fallbackTriggered: true,
      fallbackReason: "LOW_CONFIDENCE",
      forecastReason:
        "Empirical confidence (" +
        confidence.toFixed(4) +
        ") is below minConfidenceThreshold (" +
        minConfidenceThreshold.toFixed(4) +
        "); falling back fail-closed to BASELINE_SAFE_FALLBACK.",
    };
  }

  if (stats.priorCumulativeMeanRegret > maxRegretBudget) {
    return {
      cycleIndex,
      predictedMode: "BASELINE_SAFE_FALLBACK",
      selectedMode: "BASELINE_SAFE_FALLBACK",
      confidence,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
      maxRegretBudget,
      regimeShiftIndicator: "SAFETY_LOCKOUT",
      fallbackTriggered: true,
      fallbackReason: "REGRET_BUDGET_EXCEEDED",
      forecastReason:
        "Cumulative mean realized regret (" +
        stats.priorCumulativeMeanRegret.toFixed(4) +
        ") exceeded maxRegretBudget (" +
        maxRegretBudget.toFixed(4) +
        "); locked fail-closed to BASELINE_SAFE_FALLBACK.",
    };
  }

  if (stats.rollingEfficiencyRatio < 1.0) {
    return {
      cycleIndex,
      predictedMode: "BASELINE_SAFE_FALLBACK",
      selectedMode: "BASELINE_SAFE_FALLBACK",
      confidence,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
      maxRegretBudget,
      regimeShiftIndicator: "REGRESSION_DETECTED",
      fallbackTriggered: true,
      fallbackReason: "BASELINE_PREFERRED",
      forecastReason:
        "Observed rolling efficiency ratio (" +
        stats.rollingEfficiencyRatio.toFixed(4) +
        "x) is below 1.0000x; selecting BASELINE_SAFE_FALLBACK.",
    };
  }

  const regimeShiftIndicator: RegimeShiftIndicator =
    stats.efficiencyStability >= 0.75 ? "STABLE_OPTIMIZED_REGIME" : "VOLATILE_REGIME";

  if (confidence < minConfidenceThreshold) {
    return {
      cycleIndex,
      predictedMode: "OPTIMIZED_CANDIDATE",
      selectedMode: "BASELINE_SAFE_FALLBACK",
      confidence,
      minConfidenceThreshold,
      rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
      efficiencyStability: stats.efficiencyStability,
      priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
      maxRegretBudget,
      regimeShiftIndicator,
      fallbackTriggered: true,
      fallbackReason: "LOW_CONFIDENCE",
      forecastReason:
        "Empirical confidence (" +
        confidence.toFixed(4) +
        ") is below minConfidenceThreshold (" +
        minConfidenceThreshold.toFixed(4) +
        "); falling back fail-closed to BASELINE_SAFE_FALLBACK.",
    };
  }

  return {
    cycleIndex,
    predictedMode: "OPTIMIZED_CANDIDATE",
    selectedMode: "OPTIMIZED_CANDIDATE",
    confidence,
    minConfidenceThreshold,
    rollingEfficiencyRatio: stats.rollingEfficiencyRatio,
    efficiencyStability: stats.efficiencyStability,
    priorCumulativeMeanRegret: stats.priorCumulativeMeanRegret,
    maxRegretBudget,
    regimeShiftIndicator,
    fallbackTriggered: false,
    fallbackReason: "NONE",
    forecastReason:
      "Prior CPU_LIVE rolling efficiency (" +
      stats.rollingEfficiencyRatio.toFixed(4) +
      "x, stability " +
      stats.efficiencyStability.toFixed(4) +
      ") supports OPTIMIZED_CANDIDATE at confidence " +
      confidence.toFixed(4) +
      ".",
  };
}

export function renderAutonomyReceiptMarkdown(receipt: PredictiveAutonomyReceipt): string {
  const p = receipt.payload;
  const s = p.summary;
  const lines: string[] = [
    "# Shiyan Predictive Autonomy Loop Receipt (M200)",
    "",
    "- **Contract:** " + codeSpan(p.contract),
    "- **Schema:** " + codeSpan(p.schema),
    "- **Receipt ID:** " + codeSpan(p.receiptId),
    "- **Generated At:** " + codeSpan(p.generatedAt),
    "- **Tenant / Organization:** " + codeSpan(p.spec.tenantId) + " / " + codeSpan(p.spec.organizationHandle),
    "- **Vertical:** " + codeSpan(p.spec.vertical),
    "- **Core Value Metric:** " + s.metricName + " (" + s.unit + ")",
    "- **Execution Substrate:** " + codeSpan(s.substrate),
    "- **Sealed ACV Untouched:** " + codeSpan(String(p.sealedAcvSeparation.sealedAcvUntouched)),
    "- **Outbound Executed:** " + codeSpan(String(p.externalInteractionPolicy.outboundExecuted)),
    "- **Acquisition Gate:** " + p.acquisitionGate.note,
    "",
    "## Cumulative Summary",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    "| Cycles Executed | " + String(s.totalCycles) + " |",
    "| Optimized Mode Cycles | " + String(s.optimizedModeCycles) + " |",
    "| Baseline Fallback Cycles | " + String(s.baselineFallbackCycles) + " |",
    "| Low-Confidence Fallbacks | " + String(s.lowConfidenceFallbackCycles) + " |",
    "| All Cycles Bit-Exact | " + String(s.allCyclesBitExact) + " |",
    "| Cumulative Executed Outcomes / s | " + s.cumulativeExecutedOutcomesPerSec.toFixed(3) + " |",
    "| Cumulative Baseline Outcomes / s | " + s.cumulativeBaselineOutcomesPerSec.toFixed(3) + " |",
    "| Cumulative Optimized Outcomes / s | " + s.cumulativeOptimizedOutcomesPerSec.toFixed(3) + " |",
    "| Efficiency Ratio vs Baseline | " + s.cumulativeEfficiencyRatioVsBaseline.toFixed(4) + "x |",
    "| Mean Realized Regret | " + s.meanRealizedRegret.toFixed(6) + " |",
    "| Max Cycle Realized Regret | " + s.maxCycleRealizedRegret.toFixed(6) + " |",
    "| Regret Within Budget | " + String(s.regretWithinBudget) + " |",
    "| Decision Ledger Tip Digest | " + codeSpan(s.decisionLedgerTipDigest) + " |",
    "",
    "## Cycle-by-Cycle Predictive Decision Ledger",
    "",
    "| Cycle | Predicted | Selected | Confidence | Fallback | Executed (out/s) | Baseline (out/s) | Optimized (out/s) | Regret | Bit-Exact |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const row of p.cycleLedger) {
    lines.push(
      "| " +
        String(row.cycleIndex) +
        " | " +
        row.forecast.predictedMode +
        " | " +
        row.executedMode +
        " | " +
        row.forecast.confidence.toFixed(4) +
        " | " +
        row.forecast.fallbackReason +
        " | " +
        row.executedOutcomesPerSec.toFixed(3) +
        " | " +
        row.baselineOutcomesPerSec.toFixed(3) +
        " | " +
        row.optimizedOutcomesPerSec.toFixed(3) +
        " | " +
        row.realizedRegret.toFixed(6) +
        " | " +
        String(row.allFamiliesBitExact) +
        " |"
    );
  }

  lines.push(
    "",
    "## Virtual Silicon Annex (Evidence-Only)",
    "",
    "- **Included:** " + String(p.virtualSiliconAnnex.included),
    "- **Substrate:** " + codeSpan(p.virtualSiliconAnnex.substrate),
    "- **Evidence Only:** " + String(p.virtualSiliconAnnex.evidenceOnly),
    "- **Gates Pre-Cycle Selection:** " + String(p.virtualSiliconAnnex.gatesPreCycleSelection),
    "- **Attached Only In:** " + p.virtualSiliconAnnex.attachedOnlyIn.join(", "),
    "",
    "## Cryptographic Seal",
    "",
    "- **Payload SHA-256:** " + codeSpan(receipt.payloadSha256),
    "- **HMAC-SHA256 Signature:** " + codeSpan(receipt.signatureHmacSha256),
    "",
    "## Honest Boundaries",
    "",
    p.honestBoundaries.boundaryStrip
  );

  return lines.join("\n") + "\n";
}

export class PredictiveAutonomyLoopService {
  private readonly virtualChipWorkbench = new MultiscaleVirtualChipWorkbench();

  validateSpec(input: PredictiveAutonomyInput): ValidatedPredictiveAutonomySpec {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!TENANT_RE.test(tenantId)) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "tenantId must match ^[a-zA-Z0-9][a-zA-Z0-9_.:-]{1,63}$.",
        400,
        { field: "tenantId" }
      );
    }

    const organizationHandle =
      typeof input.organizationHandle === "string" ? input.organizationHandle.trim() : "";
    if (!ORG_RE.test(organizationHandle)) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "organizationHandle must match ^[a-z0-9][a-z0-9_-]{1,62}$.",
        400,
        { field: "organizationHandle" }
      );
    }

    const rawVertical = input.vertical === undefined ? FRONT_DOOR_VERTICAL : String(input.vertical).trim();
    if (rawVertical !== FRONT_DOOR_VERTICAL) {
      throw new PredictiveAutonomyError(
        "VERTICAL_SEPARATION_VIOLATION",
        "Predictive autonomy loop is scoped strictly to COMPUTE_SILICON; vertical " +
          rawVertical +
          " must remain separate.",
        400,
        { vertical: rawVertical, allowedVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const cycles = input.cycles === undefined ? DEFAULT_CYCLES : input.cycles;
    if (typeof cycles !== "number" || !Number.isInteger(cycles) || cycles < 2 || cycles > 6) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "cycles must be an integer between 2 and 6.",
        400,
        { field: "cycles", cycles }
      );
    }

    let families: CpuFamilyId[];
    if (input.families === undefined) {
      families = [...PREDICTIVE_VALID_FAMILIES];
    } else if (!Array.isArray(input.families) || input.families.length === 0 || input.families.length > 5) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "families must be a non-empty array of 1 to 5 verified CPU_LIVE family IDs.",
        400,
        { field: "families" }
      );
    } else {
      const deduped: CpuFamilyId[] = [];
      for (const rawFamily of input.families) {
        if (!isCpuFamilyId(rawFamily)) {
          throw new PredictiveAutonomyError(
            "UNSUPPORTED_FAMILY",
            "Unsupported workload family: " + String(rawFamily),
            400,
            { familyId: rawFamily, validFamilies: PREDICTIVE_VALID_FAMILIES }
          );
        }
        if (!deduped.includes(rawFamily)) deduped.push(rawFamily);
      }
      families = deduped;
    }

    const repeatsPerCycle =
      input.repeatsPerCycle === undefined ? DEFAULT_REPEATS_PER_CYCLE : input.repeatsPerCycle;
    if (
      typeof repeatsPerCycle !== "number" ||
      !Number.isInteger(repeatsPerCycle) ||
      repeatsPerCycle < 1 ||
      repeatsPerCycle > 5
    ) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "repeatsPerCycle must be an integer between 1 and 5.",
        400,
        { field: "repeatsPerCycle", repeatsPerCycle }
      );
    }

    const seed = input.seed === undefined ? DEFAULT_SEED : input.seed;
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1 || seed > 2_000_000_000) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "seed must be a positive integer <= 2000000000.",
        400,
        { field: "seed" }
      );
    }

    const minConfidenceThreshold =
      input.minConfidenceThreshold === undefined ? DEFAULT_MIN_CONFIDENCE : input.minConfidenceThreshold;
    if (
      typeof minConfidenceThreshold !== "number" ||
      !Number.isFinite(minConfidenceThreshold) ||
      minConfidenceThreshold < 0.5 ||
      minConfidenceThreshold >= 1.0
    ) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "minConfidenceThreshold must be a finite number in [0.50, 1.0).",
        400,
        { field: "minConfidenceThreshold", minConfidenceThreshold }
      );
    }

    const maxRegretBudget =
      input.maxRegretBudget === undefined ? DEFAULT_MAX_REGRET_BUDGET : input.maxRegretBudget;
    if (
      typeof maxRegretBudget !== "number" ||
      !Number.isFinite(maxRegretBudget) ||
      maxRegretBudget < 0.01 ||
      maxRegretBudget > 0.5
    ) {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "maxRegretBudget must be a finite number in [0.01, 0.50].",
        400,
        { field: "maxRegretBudget", maxRegretBudget }
      );
    }

    const includeVirtualSiliconAnnex =
      input.includeVirtualSiliconAnnex === undefined ? true : input.includeVirtualSiliconAnnex;
    if (typeof includeVirtualSiliconAnnex !== "boolean") {
      throw new PredictiveAutonomyError(
        "INVALID_REQUEST",
        "includeVirtualSiliconAnnex must be a boolean.",
        400,
        { field: "includeVirtualSiliconAnnex" }
      );
    }

    return deepFreeze({
      tenantId,
      organizationHandle,
      vertical: "COMPUTE_SILICON" as const,
      cycles,
      families,
      repeatsPerCycle,
      seed,
      minConfidenceThreshold: round6(minConfidenceThreshold),
      maxRegretBudget: round6(maxRegretBudget),
      includeVirtualSiliconAnnex,
    });
  }

  async runPredictiveAutonomyLoop(input: PredictiveAutonomyInput): Promise<RunPredictiveAutonomyResult> {
    const signingSecret =
      input.signingSecret && input.signingSecret.trim().length >= 16 ? input.signingSecret : null;
    if (!signingSecret) {
      throw new PredictiveAutonomyError(
        "SIGNING_NOT_CONFIGURED",
        "A signing secret (>= 16 chars) is required to seal a predictive autonomy receipt.",
        503
      );
    }

    const spec = this.validateSpec(input);
    const generatedAt = new Date().toISOString();

    warmJit(spec.families);

    const cycleLedger: PredictiveCycleRecord[] = [];
    let prevDecisionDigest: string = GENESIS_DECISION_DIGEST;
    let cumulativeRegretSum = 0;

    for (let cycleIndex = 1; cycleIndex <= spec.cycles; cycleIndex += 1) {
      const forecast = forecastNextCycle(
        cycleIndex,
        cycleLedger,
        spec.minConfidenceThreshold,
        spec.maxRegretBudget
      );
      const executedMode: ExecutionMode = forecast.selectedMode;
      const cycleSeed = spec.seed + cycleIndex * 101;

      const familyResults: CycleFamilyExecutionResult[] = [];
      for (let fIdx = 0; fIdx < spec.families.length; fIdx += 1) {
        const familyId = spec.families[fIdx];
        const entry = catalogEntryFor(familyId);
        const familySeed = cycleSeed + fIdx * 17;
        const workload = makeWorkload(familyId, entry.defaultSize, familySeed, "m200-c" + String(cycleIndex));

        const baseId = baselineStrategyId(familyId);
        const baseExec = executeMeasured(workload, baseId, spec.repeatsPerCycle);
        const baseVer = verifyIndependently(workload, baseExec.output);
        const baselineTel = buildStrategyTelemetry(
          baseId,
          spec.repeatsPerCycle,
          baseExec.medianCpuMs,
          baseExec.totalCpuMs,
          baseExec.totalWallMs,
          baseVer.verifierCpuMs,
          baseExec.outputSha256,
          baseVer.expectedSha256,
          baseVer.bitExact,
          baseVer.digestMatch,
          baseVer.verified
        );

        const candidates = candidateStrategyIds(familyId);
        let bestOptimizedTel: CycleStrategyTelemetry = baselineTel;
        for (const candidateId of candidates) {
          if (candidateId === baseId) continue;
          const exec = executeMeasured(workload, candidateId, spec.repeatsPerCycle);
          const ver = verifyIndependently(workload, exec.output);
          const tel = buildStrategyTelemetry(
            candidateId,
            spec.repeatsPerCycle,
            exec.medianCpuMs,
            exec.totalCpuMs,
            exec.totalWallMs,
            ver.verifierCpuMs,
            exec.outputSha256,
            ver.expectedSha256,
            ver.bitExact,
            ver.digestMatch,
            ver.verified
          );
          if (tel.verified && (!bestOptimizedTel.verified || tel.medianCpuMs < bestOptimizedTel.medianCpuMs)) {
            bestOptimizedTel = tel;
          }
        }

        const executedTel = executedMode === "OPTIMIZED_CANDIDATE" ? bestOptimizedTel : baselineTel;
        const outputDigestEqual = baselineTel.outputSha256 === bestOptimizedTel.outputSha256;
        const bothVerifiedBitExact = baselineTel.verified && bestOptimizedTel.verified;
        const measuredEfficiencyRatio =
          baselineTel.outcomesPerSec > 0
            ? round6(bestOptimizedTel.outcomesPerSec / baselineTel.outcomesPerSec)
            : 0;

        familyResults.push({
          familyId,
          substrate: "CPU_LIVE",
          size: entry.defaultSize,
          seed: familySeed,
          inputSha256: workload.inputSha256,
          executedMode,
          baseline: baselineTel,
          optimized: bestOptimizedTel,
          executed: executedTel,
          outputDigestEqual,
          bothVerifiedBitExact,
          measuredEfficiencyRatio,
        });
      }

      const baselineVerified = familyResults.reduce((s, r) => s + r.baseline.verifiedOutcomes, 0);
      const baselineCpuMs = round3(familyResults.reduce((s, r) => s + r.baseline.totalComputeCostCpuMs, 0));
      const baselineOutcomesPerSec = outcomesPerComputeSecond(baselineVerified, baselineCpuMs);

      const optimizedVerified = familyResults.reduce((s, r) => s + r.optimized.verifiedOutcomes, 0);
      const optimizedCpuMs = round3(familyResults.reduce((s, r) => s + r.optimized.totalComputeCostCpuMs, 0));
      const optimizedOutcomesPerSec = outcomesPerComputeSecond(optimizedVerified, optimizedCpuMs);

      const executedVerifiedOutcomes = familyResults.reduce((s, r) => s + r.executed.verifiedOutcomes, 0);
      const executedComputeCostCpuMs = round3(
        familyResults.reduce((s, r) => s + r.executed.totalComputeCostCpuMs, 0)
      );
      const executedOutcomesPerSec = outcomesPerComputeSecond(
        executedVerifiedOutcomes,
        executedComputeCostCpuMs
      );

      const hindsightBestMode: ExecutionMode =
        optimizedOutcomesPerSec >= baselineOutcomesPerSec
          ? "OPTIMIZED_CANDIDATE"
          : "BASELINE_SAFE_FALLBACK";
      const hindsightBestOutcomesPerSec = Math.max(optimizedOutcomesPerSec, baselineOutcomesPerSec);

      const realizedRegret =
        hindsightBestOutcomesPerSec > 0
          ? round6(
              Math.max(0, (hindsightBestOutcomesPerSec - executedOutcomesPerSec) / hindsightBestOutcomesPerSec)
            )
          : 0;

      const allFamiliesBitExact = familyResults.every((r) => r.bothVerifiedBitExact && r.outputDigestEqual);
      const parityBreachDetected = !allFamiliesBitExact;

      cumulativeRegretSum += realizedRegret;
      const cumulativeMeanRegret = round6(cumulativeRegretSum / cycleIndex);

      const decisionCore: PredictiveCycleDecisionCore = {
        cycleIndex,
        seed: cycleSeed,
        forecast,
        executedMode,
        familyResults,
        executedVerifiedOutcomes,
        executedComputeCostCpuMs,
        executedOutcomesPerSec,
        baselineOutcomesPerSec,
        optimizedOutcomesPerSec,
        hindsightBestMode,
        hindsightBestOutcomesPerSec,
        realizedRegret,
        allFamiliesBitExact,
        parityBreachDetected,
        cumulativeMeanRegret,
        prevDecisionDigest,
      };
      const decisionDigest = computeCycleDecisionDigest(decisionCore);

      cycleLedger.push({
        ...decisionCore,
        decisionDigest,
      });
      prevDecisionDigest = decisionDigest;
    }

    const totalExecutedVerifiedOutcomes = cycleLedger.reduce((s, c) => s + c.executedVerifiedOutcomes, 0);
    const totalExecutedComputeCostCpuMs = round3(
      cycleLedger.reduce((s, c) => s + c.executedComputeCostCpuMs, 0)
    );
    const cumulativeExecutedOutcomesPerSec = outcomesPerComputeSecond(
      totalExecutedVerifiedOutcomes,
      totalExecutedComputeCostCpuMs
    );

    const totalBaselineVerified = cycleLedger.reduce(
      (s, c) => s + c.familyResults.reduce((fs, r) => fs + r.baseline.verifiedOutcomes, 0),
      0
    );
    const totalBaselineCpuMs = round3(
      cycleLedger.reduce(
        (s, c) => s + c.familyResults.reduce((fs, r) => fs + r.baseline.totalComputeCostCpuMs, 0),
        0
      )
    );
    const cumulativeBaselineOutcomesPerSec = outcomesPerComputeSecond(
      totalBaselineVerified,
      totalBaselineCpuMs
    );

    const totalOptimizedVerified = cycleLedger.reduce(
      (s, c) => s + c.familyResults.reduce((fs, r) => fs + r.optimized.verifiedOutcomes, 0),
      0
    );
    const totalOptimizedCpuMs = round3(
      cycleLedger.reduce(
        (s, c) => s + c.familyResults.reduce((fs, r) => fs + r.optimized.totalComputeCostCpuMs, 0),
        0
      )
    );
    const cumulativeOptimizedOutcomesPerSec = outcomesPerComputeSecond(
      totalOptimizedVerified,
      totalOptimizedCpuMs
    );

    const cumulativeEfficiencyRatioVsBaseline =
      cumulativeBaselineOutcomesPerSec > 0
        ? round6(cumulativeExecutedOutcomesPerSec / cumulativeBaselineOutcomesPerSec)
        : 0;

    const meanRealizedRegret = cycleLedger[cycleLedger.length - 1].cumulativeMeanRegret;
    const maxCycleRealizedRegret = round6(
      cycleLedger.reduce((m, c) => Math.max(m, c.realizedRegret), 0)
    );
    const allCyclesBitExact = cycleLedger.every((c) => c.allFamiliesBitExact);
    const decisionLedgerTipDigest = cycleLedger[cycleLedger.length - 1].decisionDigest;

    const summary: PredictiveAutonomySummary = {
      metricName: CORE_VALUE_METRIC,
      unit: "outcomes/s",
      substrate: "CPU_LIVE",
      totalCycles: cycleLedger.length,
      optimizedModeCycles: cycleLedger.filter((c) => c.executedMode === "OPTIMIZED_CANDIDATE").length,
      baselineFallbackCycles: cycleLedger.filter((c) => c.executedMode === "BASELINE_SAFE_FALLBACK").length,
      lowConfidenceFallbackCycles: cycleLedger.filter(
        (c) => c.forecast.fallbackReason === "LOW_CONFIDENCE"
      ).length,
      regretBudgetFallbackCycles: cycleLedger.filter(
        (c) => c.forecast.fallbackReason === "REGRET_BUDGET_EXCEEDED"
      ).length,
      parityBreachFallbackCycles: cycleLedger.filter(
        (c) => c.forecast.fallbackReason === "PRIOR_PARITY_BREACH"
      ).length,
      allCyclesBitExact,
      totalExecutedVerifiedOutcomes,
      totalExecutedComputeCostCpuMs,
      cumulativeExecutedOutcomesPerSec,
      cumulativeBaselineOutcomesPerSec,
      cumulativeOptimizedOutcomesPerSec,
      cumulativeEfficiencyRatioVsBaseline,
      meanRealizedRegret,
      maxCycleRealizedRegret,
      regretWithinBudget: meanRealizedRegret <= spec.maxRegretBudget,
      decisionLedgerTipDigest,
    };

    let virtualSiliconAnnex: PredictiveVirtualSiliconAnnex;
    if (spec.includeVirtualSiliconAnnex) {
      const report = this.virtualChipWorkbench.evaluatePortfolio(spec.tenantId);
      const annex = this.virtualChipWorkbench.toProofAcceptanceAnnex(report, {
        cpuLiveProofSha256: decisionLedgerTipDigest,
        cpuLiveProofSubstrate: "CPU_LIVE",
        cpuLiveProofVerified: allCyclesBitExact,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
      });
      virtualSiliconAnnex = {
        included: true,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesPreCycleSelection: false,
        gatesCpuLiveExecution: false,
        substitutesForCpuLiveProof: false,
        annex,
      };
    } else {
      virtualSiliconAnnex = {
        included: false,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        attachedOnlyIn: VIRTUAL_SILICON_ALLOWED_STAGES,
        gatesPreCycleSelection: false,
        gatesCpuLiveExecution: false,
        substitutesForCpuLiveProof: false,
        annex: null,
      };
    }

    const receiptId =
      "m200-" +
      digestOf({
        tenantId: spec.tenantId,
        organizationHandle: spec.organizationHandle,
        generatedAt,
        decisionLedgerTipDigest,
      }).slice(0, 16);

    const payload: PredictiveAutonomyReceiptPayload = deepFreeze({
      contract: PREDICTIVE_AUTONOMY_CONTRACT,
      schema: PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA,
      receiptId,
      generatedAt,
      spec,
      cycleLedger,
      summary,
      virtualSiliconAnnex,
      sealedAcvSeparation: SEALED_ACV_SEPARATION,
      acquisitionGate: PREDICTIVE_ACQUISITION_GATE,
      externalInteractionPolicy: {
        outboundExecuted: false,
        externalCommsSent: 0,
        billingWrites: 0,
        invoicesIssued: 0,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      honestScopeLimits: PREDICTIVE_HONEST_SCOPE_LIMITS,
    });

    const payloadSha256 = digestOf(payload);
    const signatureHmacSha256 = hmacSha256Hex(signingSecret, payloadSha256);

    const receipt: PredictiveAutonomyReceipt = deepFreeze({
      payload,
      payloadSha256,
      signatureHmacSha256,
    });

    const markdown = renderAutonomyReceiptMarkdown(receipt);
    return { receipt, markdown };
  }

  verifyAutonomyReceipt(
    receipt: PredictiveAutonomyReceipt,
    signingSecret: string
  ): ReceiptVerificationResult {
    const recomputedPayloadSha256 = digestOf(receipt.payload);
    const digestOk = timingSafeHexEqual(recomputedPayloadSha256, receipt.payloadSha256);
    const expectedSig = hmacSha256Hex(signingSecret, recomputedPayloadSha256);
    const signatureValid = digestOk && timingSafeHexEqual(expectedSig, receipt.signatureHmacSha256);
    const ledgerChainValid = verifyCycleLedgerChain(receipt.payload.cycleLedger);

    if (!digestOk) {
      return {
        ok: false,
        reason: "Payload SHA-256 mismatch (receipt payload modified after sealing).",
        recomputedPayloadSha256,
        signatureValid: false,
        ledgerChainValid,
      };
    }

    if (!signatureValid) {
      return {
        ok: false,
        reason: "HMAC-SHA256 signature mismatch.",
        recomputedPayloadSha256,
        signatureValid: false,
        ledgerChainValid,
      };
    }

    if (!ledgerChainValid) {
      return {
        ok: false,
        reason: "Predictive decision ledger hash chain failed verification.",
        recomputedPayloadSha256,
        signatureValid: true,
        ledgerChainValid: false,
      };
    }

    if (
      receipt.payload.sealedAcvSeparation.sealedAcvUntouched !== true ||
      receipt.payload.externalInteractionPolicy.outboundExecuted !== false ||
      receipt.payload.acquisitionGate.gateState !== "LOCKED"
    ) {
      return {
        ok: false,
        reason: "Honest boundary or fail-closed safety invariant violated.",
        recomputedPayloadSha256,
        signatureValid: true,
        ledgerChainValid: true,
      };
    }

    return {
      ok: true,
      reason: "Receipt SHA-256, HMAC-SHA256 signature, cycle ledger hash chain, and boundaries verified.",
      recomputedPayloadSha256,
      signatureValid: true,
      ledgerChainValid: true,
    };
  }
}
