/**
 * M200 - Bounded Predictive Autonomy & Pre-Cycle Regime Selector
 * (aethel.predictive-autonomy-loop/1).
 *
 * Pure types, constants, canonical SHA-256 / HMAC-SHA256 sealing helpers,
 * hash-chain decision ledger primitives, and strict honest-boundary definitions
 * for Workspace A's live CPU_LIVE predictive autonomy loop.
 *
 * Core value metric: Verified useful outcomes / Total compute cost.
 * All live execution is CPU_LIVE; Virtual Silicon is strictly SIMULATION_ONLY
 * and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW
 * (never gating pre-cycle selection or execution).
 *
 * Zero imports from src/acv/** or reports/**; sealed ACV-2.7-SCP (NOT MET) and
 * ACV-2.8-Predictive (MET) remain completely untouched.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { VALID_CPU_FAMILIES, type CommercialVertical } from "../commercial-progression/contract";
import type { ProofAcceptanceAnnex } from "../multiscale-virtual-chip/contract";

export const PREDICTIVE_AUTONOMY_CONTRACT = "aethel.predictive-autonomy-loop/1" as const;
export const PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA = "aethel.predictive-autonomy-receipt/1" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const FRONT_DOOR_VERTICAL: CommercialVertical = "COMPUTE_SILICON";
export const ACQUISITION_GATE_NOTE = "Acquisition gate LOCKED (0 of 5)" as const;
export const GENESIS_DECISION_DIGEST =
  "0000000000000000000000000000000000000000000000000000000000000000" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const VIRTUAL_SILICON_ALLOWED_STAGES: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"] = Object.freeze([
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
]);

export const MAX_EMPIRICAL_CONFIDENCE = 0.985;

export interface HonestBoundaries {
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
  readonly physicalBoard: "needs real board";
}

export const HONEST_BOUNDARIES: HonestBoundaries = Object.freeze({
  boundaryStrip: BOUNDARY_STRIP,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: ACQUISITION_GATE_NOTE,
  physicalBoard: "needs real board",
});

export interface PredictiveAcquisitionGate {
  readonly gateState: "LOCKED";
  readonly verifiedExternalCustomerProofs: 0;
  readonly requiredExternalCustomerProofs: 5;
  readonly note: typeof ACQUISITION_GATE_NOTE;
}

export const PREDICTIVE_ACQUISITION_GATE: PredictiveAcquisitionGate = Object.freeze({
  gateState: "LOCKED",
  verifiedExternalCustomerProofs: 0,
  requiredExternalCustomerProofs: 5,
  note: ACQUISITION_GATE_NOTE,
});

export interface SealedAcvSeparationProof {
  readonly sealedAcvUntouched: true;
  readonly importsFromSrcAcv: 0;
  readonly importsFromReports: 0;
  readonly note: string;
}

export const SEALED_ACV_SEPARATION: SealedAcvSeparationProof = Object.freeze({
  sealedAcvUntouched: true,
  importsFromSrcAcv: 0,
  importsFromReports: 0,
  note: "Zero imports from src/acv/** or reports/**; sealed ACV-2.7-SCP (NOT MET) and ACV-2.8-Predictive (MET) remain completely untouched.",
});

export interface PredictiveFamilyCatalogEntry {
  readonly familyId: CpuFamilyId;
  readonly defaultSize: number;
  readonly substrate: "CPU_LIVE";
  readonly oracle: "M172_INDEPENDENT_REFERENCE_ORACLE";
}

export const PREDICTIVE_WORKLOAD_CATALOG: readonly PredictiveFamilyCatalogEntry[] = Object.freeze([
  Object.freeze({
    familyId: "int-matmul",
    defaultSize: 28,
    substrate: "CPU_LIVE",
    oracle: "M172_INDEPENDENT_REFERENCE_ORACLE",
  }),
  Object.freeze({
    familyId: "int-gram",
    defaultSize: 28,
    substrate: "CPU_LIVE",
    oracle: "M172_INDEPENDENT_REFERENCE_ORACLE",
  }),
  Object.freeze({
    familyId: "int-sort",
    defaultSize: 1024,
    substrate: "CPU_LIVE",
    oracle: "M172_INDEPENDENT_REFERENCE_ORACLE",
  }),
  Object.freeze({
    familyId: "modp-convolution",
    defaultSize: 128,
    substrate: "CPU_LIVE",
    oracle: "M172_INDEPENDENT_REFERENCE_ORACLE",
  }),
  Object.freeze({
    familyId: "modp-poly-square",
    defaultSize: 128,
    substrate: "CPU_LIVE",
    oracle: "M172_INDEPENDENT_REFERENCE_ORACLE",
  }),
]);

export const PREDICTIVE_VALID_FAMILIES: readonly CpuFamilyId[] = VALID_CPU_FAMILIES;

export const PREDICTIVE_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "All live execution runs strictly on host CPU_LIVE kernels with M172 bit-exact oracle verification.",
  "No GPU, TPU, FPGA, ASIC, or physical silicon execution is claimed or implied.",
  "Pre-cycle regime selection is bounded, empirical, and fail-closed to BASELINE_SAFE_FALLBACK on low confidence, parity breach, or regret budget overrun.",
  "Virtual Silicon annex is SIMULATION_ONLY and evidenceOnly: true, attached solely in PROOF_EVIDENCE and ACCEPTANCE_REVIEW, never gating pre-cycle selection.",
  "Zero external communications, billing writes, or autonomous commercial commitments are executed (outboundExecuted: false).",
  "Acquisition gate remains LOCKED (0 of 5) until five independent external customer proofs are verified.",
]);

export type ExecutionMode = "OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export type RegimeShiftIndicator =
  | "COLD_START_BOOTSTRAP"
  | "STABLE_OPTIMIZED_REGIME"
  | "VOLATILE_REGIME"
  | "REGRESSION_DETECTED"
  | "SAFETY_LOCKOUT";

export type FallbackReason =
  | "NONE"
  | "LOW_CONFIDENCE"
  | "PRIOR_PARITY_BREACH"
  | "REGRET_BUDGET_EXCEEDED"
  | "BASELINE_PREFERRED";

export interface PredictiveAutonomyInput {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical?: string;
  readonly cycles?: number;
  readonly families?: readonly string[];
  readonly repeatsPerCycle?: number;
  readonly seed?: number;
  readonly minConfidenceThreshold?: number;
  readonly maxRegretBudget?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret?: string | null;
}

export interface ValidatedPredictiveAutonomySpec {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly cycles: number;
  readonly families: readonly CpuFamilyId[];
  readonly repeatsPerCycle: number;
  readonly seed: number;
  readonly minConfidenceThreshold: number;
  readonly maxRegretBudget: number;
  readonly includeVirtualSiliconAnnex: boolean;
}

export interface PreCycleRegimeForecast {
  readonly cycleIndex: number;
  readonly predictedMode: ExecutionMode;
  readonly selectedMode: ExecutionMode;
  readonly confidence: number;
  readonly minConfidenceThreshold: number;
  readonly rollingEfficiencyRatio: number;
  readonly efficiencyStability: number;
  readonly priorCumulativeMeanRegret: number;
  readonly maxRegretBudget: number;
  readonly regimeShiftIndicator: RegimeShiftIndicator;
  readonly fallbackTriggered: boolean;
  readonly fallbackReason: FallbackReason;
  readonly forecastReason: string;
}

export interface CycleStrategyTelemetry {
  readonly strategyId: string;
  readonly repeats: number;
  readonly verifiedOutcomes: number;
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly totalWallMs: number;
  readonly verifierCpuMs: number;
  readonly totalComputeCostCpuMs: number;
  readonly outcomesPerSec: number;
  readonly outputSha256: string;
  readonly expectedSha256: string;
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
}

export interface CycleFamilyExecutionResult {
  readonly familyId: CpuFamilyId;
  readonly substrate: "CPU_LIVE";
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly executedMode: ExecutionMode;
  readonly baseline: CycleStrategyTelemetry;
  readonly optimized: CycleStrategyTelemetry;
  readonly executed: CycleStrategyTelemetry;
  readonly outputDigestEqual: boolean;
  readonly bothVerifiedBitExact: boolean;
  readonly measuredEfficiencyRatio: number;
}

export interface PredictiveCycleDecisionCore {
  readonly cycleIndex: number;
  readonly seed: number;
  readonly forecast: PreCycleRegimeForecast;
  readonly executedMode: ExecutionMode;
  readonly familyResults: readonly CycleFamilyExecutionResult[];
  readonly executedVerifiedOutcomes: number;
  readonly executedComputeCostCpuMs: number;
  readonly executedOutcomesPerSec: number;
  readonly baselineOutcomesPerSec: number;
  readonly optimizedOutcomesPerSec: number;
  readonly hindsightBestMode: ExecutionMode;
  readonly hindsightBestOutcomesPerSec: number;
  readonly realizedRegret: number;
  readonly allFamiliesBitExact: boolean;
  readonly parityBreachDetected: boolean;
  readonly cumulativeMeanRegret: number;
  readonly prevDecisionDigest: string;
}

export interface PredictiveCycleRecord extends PredictiveCycleDecisionCore {
  readonly decisionDigest: string;
}

export interface PredictiveVirtualSiliconAnnex {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesPreCycleSelection: false;
  readonly gatesCpuLiveExecution: false;
  readonly substitutesForCpuLiveProof: false;
  readonly annex: ProofAcceptanceAnnex | null;
}

export interface PredictiveAutonomySummary {
  readonly metricName: typeof CORE_VALUE_METRIC;
  readonly unit: "outcomes/s";
  readonly substrate: "CPU_LIVE";
  readonly totalCycles: number;
  readonly optimizedModeCycles: number;
  readonly baselineFallbackCycles: number;
  readonly lowConfidenceFallbackCycles: number;
  readonly regretBudgetFallbackCycles: number;
  readonly parityBreachFallbackCycles: number;
  readonly allCyclesBitExact: boolean;
  readonly totalExecutedVerifiedOutcomes: number;
  readonly totalExecutedComputeCostCpuMs: number;
  readonly cumulativeExecutedOutcomesPerSec: number;
  readonly cumulativeBaselineOutcomesPerSec: number;
  readonly cumulativeOptimizedOutcomesPerSec: number;
  readonly cumulativeEfficiencyRatioVsBaseline: number;
  readonly meanRealizedRegret: number;
  readonly maxCycleRealizedRegret: number;
  readonly regretWithinBudget: boolean;
  readonly decisionLedgerTipDigest: string;
}

export interface ExternalInteractionPolicy {
  readonly outboundExecuted: false;
  readonly externalCommsSent: 0;
  readonly billingWrites: 0;
  readonly invoicesIssued: 0;
}

export interface PredictiveAutonomyReceiptPayload {
  readonly contract: typeof PREDICTIVE_AUTONOMY_CONTRACT;
  readonly schema: typeof PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA;
  readonly receiptId: string;
  readonly generatedAt: string;
  readonly spec: ValidatedPredictiveAutonomySpec;
  readonly cycleLedger: readonly PredictiveCycleRecord[];
  readonly summary: PredictiveAutonomySummary;
  readonly virtualSiliconAnnex: PredictiveVirtualSiliconAnnex;
  readonly sealedAcvSeparation: SealedAcvSeparationProof;
  readonly acquisitionGate: PredictiveAcquisitionGate;
  readonly externalInteractionPolicy: ExternalInteractionPolicy;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface PredictiveAutonomyReceipt {
  readonly payload: PredictiveAutonomyReceiptPayload;
  readonly payloadSha256: string;
  readonly signatureHmacSha256: string;
}

export interface ReceiptVerificationResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly recomputedPayloadSha256: string;
  readonly signatureValid: boolean;
  readonly ledgerChainValid: boolean;
}

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function outcomesPerComputeSecond(verifiedOutcomes: number, computeCostCpuMs: number): number {
  if (!Number.isFinite(verifiedOutcomes) || verifiedOutcomes <= 0) return 0;
  if (!Number.isFinite(computeCostCpuMs) || computeCostCpuMs <= 0) return 0;
  return round3((verifiedOutcomes * 1000) / computeCostCpuMs);
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function digestOf(value: unknown): string {
  return isomorphicSha256Hex(canonicalJson(value));
}

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length === 0) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) {
      if (v && typeof v === "object" && !Object.isFrozen(v)) {
        deepFreeze(v);
      }
    }
  }
  return value;
}

export function computeCycleDecisionDigest(core: PredictiveCycleDecisionCore): string {
  return digestOf(core);
}

export function verifyCycleLedgerChain(ledger: readonly PredictiveCycleRecord[]): boolean {
  if (!Array.isArray(ledger) || ledger.length === 0) return false;
  let expectedPrev: string = GENESIS_DECISION_DIGEST;
  for (let i = 0; i < ledger.length; i += 1) {
    const row = ledger[i];
    if (row.cycleIndex !== i + 1) return false;
    if (!timingSafeHexEqual(row.prevDecisionDigest, expectedPrev)) return false;
    const core: PredictiveCycleDecisionCore = {
      cycleIndex: row.cycleIndex,
      seed: row.seed,
      forecast: row.forecast,
      executedMode: row.executedMode,
      familyResults: row.familyResults,
      executedVerifiedOutcomes: row.executedVerifiedOutcomes,
      executedComputeCostCpuMs: row.executedComputeCostCpuMs,
      executedOutcomesPerSec: row.executedOutcomesPerSec,
      baselineOutcomesPerSec: row.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: row.optimizedOutcomesPerSec,
      hindsightBestMode: row.hindsightBestMode,
      hindsightBestOutcomesPerSec: row.hindsightBestOutcomesPerSec,
      realizedRegret: row.realizedRegret,
      allFamiliesBitExact: row.allFamiliesBitExact,
      parityBreachDetected: row.parityBreachDetected,
      cumulativeMeanRegret: row.cumulativeMeanRegret,
      prevDecisionDigest: row.prevDecisionDigest,
    };
    const recomputed = computeCycleDecisionDigest(core);
    if (!timingSafeHexEqual(recomputed, row.decisionDigest)) return false;
    expectedPrev = row.decisionDigest;
  }
  return true;
}
