/**
 * M202 - Durable Feedback & Decision-Making Ledger for Recursive self()
 * Contract: aethel.durable-feedback-decisions/1
 *
 * Persists hash-chained, optimistic-epoch-fenced verified CPU_LIVE feedback
 * and Workspace A decision records across cold restarts and multi-instance
 * handoffs for the Compute/Silicon first vertical, while keeping Virtual
 * Silicon strictly SIMULATION_ONLY (evidenceOnly: true) in Proof/Acceptance
 * and enforcing fail-closed human approval boundaries.
 */
import crypto from "node:crypto";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { ProofAcceptanceAnnex } from "../multiscale-virtual-chip/contract";

export const DURABLE_FEEDBACK_DECISIONS_CONTRACT = "aethel.durable-feedback-decisions/1" as const;
export const DURABLE_FEEDBACK_ENTRY_SCHEMA = "aethel.m202.feedback-entry/1" as const;
export const DURABLE_DECISION_RECORD_SCHEMA = "aethel.m202.decision-record/1" as const;
export const DURABLE_DECISION_BUNDLE_SCHEMA = "aethel.m202.decision-bundle/1" as const;

export const FRONT_DOOR_VERTICAL = "COMPUTE_SILICON" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const M202_SCHEMA_REL_PATH =
  "src/lib/durable-feedback-decisions/schema/001_m202_durable_feedback_decisions.sql" as const;
export const M202_TABLES = [
  "aethel_m202_feedback_ledger",
  "aethel_m202_decision_records",
] as const;

export const FEEDBACK_LEDGER_GENESIS_DIGEST =
  "0000000000000000000000000000000000000000000000000000000000000202" as const;
export const DECISION_LEDGER_GENESIS_DIGEST =
  "000000000000000000000000000000000000000000000000000000000000d202" as const;

export const DEFAULT_REPEATS = 2;
export const MIN_REPEATS = 1;
export const MAX_REPEATS = 5;
export const DEFAULT_MIN_CONFIDENCE_THRESHOLD = 0.55;
export const DEFAULT_MIN_EFFICIENCY_RATIO_FLOOR = 0.75;

export type VerticalId =
  | "COMPUTE_SILICON"
  | "PHYSICAL_AI_ROBOTICS"
  | "TELEMATICS_GOVERNANCE"
  | "MEDICARE_INTELLIGENCE"
  | "EXTENSIBLE_WORKBENCH_NETWORK";

export interface WorkbenchVerticalScopeEntry {
  readonly verticalId: VerticalId;
  readonly displayName: string;
  readonly portfolioRole: "FIRST_VERTICAL_TRIO" | "TRIO_SEPARATE_VERTICAL" | "INTELLIGENCE_VERTICAL" | "EXTENSIBLE_NETWORK";
  readonly liveExecutionAllowed: boolean;
  readonly executionSubstrate: "CPU_LIVE" | "SEPARATE_WORKBENCH_SCOPE";
  readonly workbenchScope: string;
  readonly networkEffectNote: string;
}

export const WORKBENCH_NETWORK_SCOPE_MANIFEST: readonly WorkbenchVerticalScopeEntry[] = [
  {
    verticalId: "COMPUTE_SILICON",
    displayName: "Silicon / Compute",
    portfolioRole: "FIRST_VERTICAL_TRIO",
    liveExecutionAllowed: true,
    executionSubstrate: "CPU_LIVE",
    workbenchScope: "Primary commercial front door: verified CPU_LIVE compute optimization, proof, acceptance, and recursive Workspace A loop.",
    networkEffectNote: "Anchors the durable feedback and decision ledger; verified patterns compound across Compute/Silicon tenants.",
  },
  {
    verticalId: "PHYSICAL_AI_ROBOTICS",
    displayName: "Physical AI / Robotics",
    portfolioRole: "TRIO_SEPARATE_VERTICAL",
    liveExecutionAllowed: false,
    executionSubstrate: "SEPARATE_WORKBENCH_SCOPE",
    workbenchScope: "Dedicated robotics workbench scope separated from Compute/Silicon commercial execution.",
    networkEffectNote: "Benefits from shared Workspace A verification rigor and durable ledger conventions without mixing vertical execution.",
  },
  {
    verticalId: "TELEMATICS_GOVERNANCE",
    displayName: "Telematics / Governance",
    portfolioRole: "TRIO_SEPARATE_VERTICAL",
    liveExecutionAllowed: false,
    executionSubstrate: "SEPARATE_WORKBENCH_SCOPE",
    workbenchScope: "Dedicated telematics and governance workbench scope separated from Compute/Silicon commercial execution.",
    networkEffectNote: "Shares tamper-evident audit and policy-gate structure across the Trio without collapsing vertical boundaries.",
  },
  {
    verticalId: "MEDICARE_INTELLIGENCE",
    displayName: "Medicare Intelligence",
    portfolioRole: "INTELLIGENCE_VERTICAL",
    liveExecutionAllowed: false,
    executionSubstrate: "SEPARATE_WORKBENCH_SCOPE",
    workbenchScope: "Dedicated Medicare Intelligence workbench scope preserved separately from Compute/Silicon execution.",
    networkEffectNote: "Participates in Workspace A evidence standards while maintaining strict vertical isolation.",
  },
  {
    verticalId: "EXTENSIBLE_WORKBENCH_NETWORK",
    displayName: "Extensible Partner Workbenches (M189)",
    portfolioRole: "EXTENSIBLE_NETWORK",
    liveExecutionAllowed: false,
    executionSubstrate: "SEPARATE_WORKBENCH_SCOPE",
    workbenchScope: "Scoped partner workbench onboarding registry extending beyond the initial vertical Trio.",
    networkEffectNote: "Compounds Workspace A verification network effects across future domain workbenches while preserving strict isolation.",
  },
] as const;

export const HONEST_BOUNDARIES = {
  executionSubstrate: "CPU_LIVE",
  executionSubstrateNote: "CPU is the sole live customer execution substrate",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconAllowedStages: ["PROOF", "ACCEPTANCE"] as const,
  multiscaleVirtualChipTrajectory:
    "CELL -> CLUSTER -> GLOBAL multiscale virtual chip remains SIMULATION_ONLY evidence on the trajectory toward physical hardware",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  acquisitionGate: {
    status: "LOCKED",
    metCount: 0,
    totalCount: 5,
    label: "LOCKED (0 of 5)",
  },
  schemaAutoApplied: false,
  schemaRelPath: M202_SCHEMA_REL_PATH,
  humanApprovalFailClosed: true,
  outboundExecutedDefault: false,
} as const;

export const VERIFIED_CPU_FAMILIES: readonly CpuFamilyId[] = [
  "int-matmul",
  "int-gram",
  "int-sort",
  "modp-convolution",
  "modp-poly-square",
] as const;

export interface DurableFamilyCatalogEntry {
  readonly familyId: CpuFamilyId;
  readonly label: string;
  readonly size: number;
}

export const DURABLE_FAMILY_CATALOG: readonly DurableFamilyCatalogEntry[] = [
  { familyId: "int-matmul", label: "Integer Matrix Multiply (24x24)", size: 24 },
  { familyId: "int-gram", label: "Integer Gram Matrix (24x24)", size: 24 },
  { familyId: "int-sort", label: "Deterministic Integer Sort (2048)", size: 2048 },
  { familyId: "modp-convolution", label: "Mod-p Polynomial Convolution (96)", size: 96 },
  { familyId: "modp-poly-square", label: "Mod-p Polynomial Squaring (96)", size: 96 },
] as const;

export interface FamilyFeedbackMeasurement {
  readonly familyId: CpuFamilyId;
  readonly baselineStrategyId: string;
  readonly optimizedStrategyId: string;
  readonly repeats: number;
  readonly baselineDurationMs: number;
  readonly optimizedDurationMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly optimizedOutcomesPerSec: number;
  readonly efficiencyRatio: number;
  readonly bitExactParity: boolean;
}

export interface DurableFeedbackEntryPayload {
  readonly schema: typeof DURABLE_FEEDBACK_ENTRY_SCHEMA;
  readonly contract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly seq: number;
  readonly epoch: number;
  readonly prevEntryDigest: string;
  readonly sourceReceiptDigest: string | null;
  readonly substrate: "CPU_LIVE";
  readonly metric: typeof CORE_VALUE_METRIC;
  readonly allBitExactParity: boolean;
  readonly totalVerifiedOutcomes: number;
  readonly totalBaselineComputeMs: number;
  readonly totalOptimizedComputeMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly optimizedOutcomesPerSec: number;
  readonly efficiencyRatio: number;
  readonly familyMeasurements: readonly FamilyFeedbackMeasurement[];
  readonly instanceId: string;
  readonly recordedAt: string;
}

export interface DurableFeedbackEntry {
  readonly payload: DurableFeedbackEntryPayload;
  readonly entryDigest: string;
}

export type WorkspaceADecisionKind =
  | "OPTIMIZED_CANDIDATE"
  | "BASELINE_SAFE_FALLBACK"
  | "PRIOR_RERANK"
  | "DRIFT_CONTAINMENT_HALT";

export type ChosenExecutionMode = "OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export interface WorkspaceAFamilyPriorRank {
  readonly rank: number;
  readonly familyId: CpuFamilyId;
  readonly observationCount: number;
  readonly meanEfficiencyRatio: number;
  readonly meanOptimizedOutcomesPerSec: number;
  readonly parityPassRate: number;
}

export interface DurableDecisionPayload {
  readonly schema: typeof DURABLE_DECISION_RECORD_SCHEMA;
  readonly contract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly seq: number;
  readonly epoch: number;
  readonly prevDecisionDigest: string;
  readonly decisionKind: WorkspaceADecisionKind;
  readonly chosenExecutionMode: ChosenExecutionMode;
  readonly confidence: number;
  readonly minConfidenceThreshold: number;
  readonly minEfficiencyRatioFloor: number;
  readonly observedEfficiencyRatio: number;
  readonly safetyTriggers: readonly string[];
  readonly rationale: string;
  readonly linkedFeedbackDigest: string;
  readonly citedFeedbackDigests: readonly string[];
  readonly priorTopFamily: CpuFamilyId | null;
  readonly nextTopFamily: CpuFamilyId;
  readonly rankedPriors: readonly WorkspaceAFamilyPriorRank[];
  readonly informedByPriorInstances: readonly string[];
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly instanceId: string;
  readonly recordedAt: string;
}

export interface DurableDecisionRecord {
  readonly payload: DurableDecisionPayload;
  readonly decisionDigest: string;
}

export interface DurableVirtualSiliconAnnex {
  readonly included: boolean;
  readonly status: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly allowedStages: readonly ["PROOF", "ACCEPTANCE"];
  readonly annex: ProofAcceptanceAnnex | null;
  readonly note: string;
}

export interface DurableDecisionBundlePayload {
  readonly schema: typeof DURABLE_DECISION_BUNDLE_SCHEMA;
  readonly contract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly instanceId: string;
  readonly epoch: number;
  readonly totalPersistedFeedbackCount: number;
  readonly totalPersistedDecisionCount: number;
  readonly feedbackHeadDigest: string;
  readonly decisionHeadDigest: string;
  readonly latestFeedback: DurableFeedbackEntry;
  readonly latestDecision: DurableDecisionRecord;
  readonly virtualSiliconAnnex: DurableVirtualSiliconAnnex;
  readonly workbenchNetworkScope: readonly WorkbenchVerticalScopeEntry[];
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly issuedAt: string;
}

export interface DurableDecisionBundle {
  readonly payload: DurableDecisionBundlePayload;
  readonly bundleSha256: string;
  readonly signatureHmacSha256: string;
}

export interface DurableBundleVerificationResult {
  readonly valid: boolean;
  readonly reason: string;
  readonly expectedSha256: string;
  readonly observedSha256: string;
}

export interface RunDurableCycleInput {
  readonly tenantId: string;
  readonly verticalId?: string;
  readonly families?: readonly string[];
  readonly repeats?: number;
  readonly minConfidenceThreshold?: number;
  readonly minEfficiencyRatioFloor?: number;
  readonly expectedEpoch?: number;
  readonly sourceReceiptDigest?: string | null;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly instanceId?: string;
  readonly recordedAt?: string;
  readonly signingSecret: string;
}

export type DurableFeedbackDecisionErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "UNSUPPORTED_FAMILY"
  | "OPTIMISTIC_EPOCH_CONFLICT"
  | "LEDGER_TAMPER_DETECTED"
  | "SIGNING_NOT_CONFIGURED"
  | "PERSISTENCE_UNAVAILABLE"
  | "EXECUTION_ERROR";

export class DurableFeedbackDecisionError extends Error {
  readonly code: DurableFeedbackDecisionErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: DurableFeedbackDecisionErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "DurableFeedbackDecisionError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export const DURABLE_DECISIONS_MANIFEST = {
  contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  schemaRelPath: M202_SCHEMA_REL_PATH,
  tables: M202_TABLES,
  frontDoorVertical: FRONT_DOOR_VERTICAL,
  coreValueMetric: CORE_VALUE_METRIC,
  verifiedCpuFamilies: VERIFIED_CPU_FAMILIES,
  workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
  honestBoundaries: HONEST_BOUNDARIES,
} as const;

export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(rec[k])).join(",") + "}";
}

export function canonicalSha256(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalize(value)).digest("hex");
}

export function hmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

export function outcomesPerComputeSecond(outcomes: number, durationMs: number): number {
  const safeMs = Math.max(durationMs, 0.001);
  return round3((outcomes / safeMs) * 1000);
}

export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  Object.freeze(value);
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item);
  } else {
    for (const val of Object.values(value as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return value;
}
