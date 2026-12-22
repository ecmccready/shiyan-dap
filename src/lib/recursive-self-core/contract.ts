/**
 * M201 - Unified Recursive self() Commercial Core & Cross-Workbench Synthesis
 * (aethel.recursive-self-core/1).
 *
 * Pure contracts, canonical SHA-256 / HMAC-SHA256 sealing helpers, and strict
 * fail-closed boundary definitions representing Shiyan's first vertical
 * (COMPUTE_SILICON) as a bounded recursive self(state) -> nextState commercial
 * synthesis engine.
 *
 * Core value metric: Verified useful outcomes / Total compute cost.
 * All live customer execution is CPU_LIVE; Virtual Silicon is strictly
 * SIMULATION_ONLY and evidenceOnly: true, attached only in PROOF_EVIDENCE and
 * ACCEPTANCE_REVIEW.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { VALID_CPU_FAMILIES, type CommercialVertical } from "../commercial-progression/contract";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_ACQUISITION_GATE,
  PILOT_PIPELINE_STAGES,
  PILOT_WORKLOAD_CATALOG,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  type HonestBoundaries,
  type PilotAcquisitionGate,
  type PilotPipelineStage,
  type PipelineStageTraceRow,
} from "../customer-pilot-acceptance/contract";
import type { ProofAcceptanceAnnex } from "../multiscale-virtual-chip/contract";

export {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_ACQUISITION_GATE,
  PILOT_PIPELINE_STAGES,
  PILOT_WORKLOAD_CATALOG,
  VIRTUAL_SILICON_ALLOWED_STAGES,
};
export type { HonestBoundaries, PilotAcquisitionGate, PilotPipelineStage, PipelineStageTraceRow };

export const RECURSIVE_SELF_CORE_CONTRACT = "aethel.recursive-self-core/1" as const;
export const RECURSIVE_SELF_SNAPSHOT_SCHEMA = "aethel.recursive-self-snapshot/1" as const;
export const RECURSIVE_SELF_STATE_GENESIS = "0".repeat(64);
export const RECURSIVE_SELF_VALID_FAMILIES: readonly CpuFamilyId[] = VALID_CPU_FAMILIES;
export const RECURSIVE_SELF_MIN_GENERATIONS = 1 as const;
export const RECURSIVE_SELF_MAX_GENERATIONS = 3 as const;

export const RECURSIVE_SELF_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "All recursive self() generations execute real host CPU_LIVE kernels via M188 inter-workbench coordination and M198 pilot acceptance verified bit-exactly against the M172 reference oracle.",
  "Core value metric is strictly Verified useful outcomes / Total compute cost computed from real measured CPU durations; no performance or savings numbers are fabricated.",
  "Next-generation Workspace A discovery priors are ranked strictly from measured CPU_LIVE efficiency ratios and verified outcomes/s from the preceding generation.",
  "Optional M194 Multiscale Virtual Silicon annex is SIMULATION_ONLY and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW, never gating CPU_LIVE execution or acceptance.",
  "External commitments remain fail-closed: outboundExecuted is false, humanApprovalExecuted is false, zero external messages/invoices/billing writes are issued, and Acquisition gate remains LOCKED (0 of 5).",
  'GPU/TPU NOT_AVAILABLE · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Physical board remains "needs real board".',
]);

export interface WorkspaceAPriorEntry {
  readonly familyId: CpuFamilyId;
  readonly rank: number;
  readonly weight: number;
  readonly observedEfficiencyRatio: number;
  readonly observedOptimizedOutcomesPerSec: number;
  readonly verifiedBitExact: boolean;
  readonly source: "GENESIS_DEFAULT" | "MEASURED_CPU_LIVE_FEEDBACK";
}

export interface RecursiveSelfState {
  readonly generation: number;
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly prevSelfStateDigest: string;
  readonly selfStateDigest: string;
  readonly activeStage: "WORKSPACE_A_ACTIVE_LOOP";
  readonly cumulativeVerifiedOutcomes: number;
  readonly cumulativeComputeCostCpuMs: number;
  readonly cumulativeOutcomesPerSec: number;
  readonly nextGenerationPriors: readonly WorkspaceAPriorEntry[];
}

export interface RecursiveSelfGenerationInput {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical?: unknown;
  readonly workloadFamilies?: readonly unknown[];
  readonly generations?: number;
  readonly repeats?: number;
  readonly seed?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly includeDossierAnchor?: boolean;
  readonly signingSecret: string | null;
}

export interface ValidatedRecursiveSelfSpec {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly generations: number;
  readonly repeats: number;
  readonly seed: number;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly includeDossierAnchor: boolean;
}

export interface InterWorkbenchSynthesisEvidence {
  readonly milestone: "M188";
  readonly contract: "aethel.inter-workbench-coordination/1";
  readonly workbenchesVerified: number;
  readonly loopsExecuted: number;
  readonly loopsVerifiedBitExact: number;
  readonly orderedFamiliesExecuted: readonly CpuFamilyId[];
  readonly coordinationSha256: string;
}

export interface GenerationVirtualSiliconSynthesis {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesCpuLiveExecution: false;
  readonly gatesAcceptanceDecision: false;
  readonly substitutesForCpuLiveProof: false;
  readonly annex: ProofAcceptanceAnnex | null;
}

export interface GenerationFamilyTelemetry {
  readonly familyId: CpuFamilyId;
  readonly priorRankUsed: number;
  readonly priorWeightUsed: number;
  readonly substrate: "CPU_LIVE";
  readonly baselineOutcomesPerSec: number;
  readonly optimizedOutcomesPerSec: number;
  readonly measuredEfficiencyRatio: number;
  readonly baselineCpuMs: number;
  readonly optimizedCpuMs: number;
  readonly verifiedOutcomes: number;
  readonly bitExactVerified: boolean;
  readonly outputDigestEqual: boolean;
}

export interface RecursiveSelfGenerationRecord {
  readonly generation: number;
  readonly prevSelfStateDigest: string;
  readonly selfStateDigest: string;
  readonly priorOrderApplied: readonly CpuFamilyId[];
  readonly interWorkbench: InterWorkbenchSynthesisEvidence;
  readonly pilotCertificateSha256: string;
  readonly dossierAnchorSha256: string | null;
  readonly families: readonly GenerationFamilyTelemetry[];
  readonly generationVerifiedOutcomes: number;
  readonly generationBaselineOutcomesPerSec: number;
  readonly generationOptimizedOutcomesPerSec: number;
  readonly generationEfficiencyRatio: number;
  readonly generationComputeCostCpuMs: number;
  readonly allFamiliesBitExact: boolean;
  readonly acceptancePassed: boolean;
  readonly pipelineTrace: readonly PipelineStageTraceRow[];
  readonly returnedToWorkspaceALoop: boolean;
  readonly virtualSiliconAnnex: GenerationVirtualSiliconSynthesis;
  readonly updatedWorkspaceAPriors: readonly WorkspaceAPriorEntry[];
  readonly stateAfterGeneration: RecursiveSelfState;
}

export interface RecursiveSelfGovernanceInvariants {
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly externalCommsSent: 0;
  readonly invoicesIssued: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly acquisitionGate: PilotAcquisitionGate;
}


export type WorkbenchScopeVerticalId =
  | "COMPUTE_SILICON"
  | "PHYSICAL_AI_ROBOTICS"
  | "TELEMATICS_GOVERNANCE"
  | "MEDICARE_INTELLIGENCE";

export interface WorkbenchVerticalScopeEntry {
  readonly verticalId: WorkbenchScopeVerticalId;
  readonly group: "CORE_TRIO" | "SEPARATE_VERTICAL";
  readonly status: "ACTIVE_FIRST_VERTICAL" | "SEPARATE_VERTICAL_SCOPE";
  readonly executionAllowedInSelfLoop: boolean;
  readonly note: string;
}

export interface WorkbenchNetworkScopeManifest {
  readonly activeFirstVertical: "COMPUTE_SILICON";
  readonly coreTrio: readonly WorkbenchVerticalScopeEntry[];
  readonly additionalVerticals: readonly WorkbenchVerticalScopeEntry[];
  readonly partnerWorkbenchOnboarding: {
    readonly milestone: "M189";
    readonly contract: "aethel.workbench-onboarding/1";
    readonly isolationPolicy: "STRICT_TENANT_AND_VERTICAL_SEPARATION";
    readonly compoundingNetworkEffect: string;
  };
  readonly multiscaleHardwareTrajectory: {
    readonly milestone: "M194";
    readonly contract: "aethel.multiscale-virtual-chip/1";
    readonly scaleTiers: readonly ["CELL", "CLUSTER", "GLOBAL"];
    readonly substrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly physicalChip: "NOT_ESTABLISHED";
    readonly physicalBoard: "needs real board";
    readonly note: string;
  };
}

export const WORKBENCH_NETWORK_SCOPE_MANIFEST: WorkbenchNetworkScopeManifest = Object.freeze({
  activeFirstVertical: "COMPUTE_SILICON",
  coreTrio: Object.freeze([
    Object.freeze({
      verticalId: "COMPUTE_SILICON",
      group: "CORE_TRIO",
      status: "ACTIVE_FIRST_VERTICAL",
      executionAllowedInSelfLoop: true,
      note: "Active front-door commercial vertical; sole vertical admitted to recursive self() CPU_LIVE execution.",
    }),
    Object.freeze({
      verticalId: "PHYSICAL_AI_ROBOTICS",
      group: "CORE_TRIO",
      status: "SEPARATE_VERTICAL_SCOPE",
      executionAllowedInSelfLoop: false,
      note: "Separate vertical scope; preserved in its own area and rejected fail-closed by Compute/Silicon self-loop execution.",
    }),
    Object.freeze({
      verticalId: "TELEMATICS_GOVERNANCE",
      group: "CORE_TRIO",
      status: "SEPARATE_VERTICAL_SCOPE",
      executionAllowedInSelfLoop: false,
      note: "Separate vertical scope; preserved in its own area and rejected fail-closed by Compute/Silicon self-loop execution.",
    }),
  ]),
  additionalVerticals: Object.freeze([
    Object.freeze({
      verticalId: "MEDICARE_INTELLIGENCE",
      group: "SEPARATE_VERTICAL",
      status: "SEPARATE_VERTICAL_SCOPE",
      executionAllowedInSelfLoop: false,
      note: "Separate vertical scope; preserved in its own area and rejected fail-closed by Compute/Silicon self-loop execution.",
    }),
  ]),
  partnerWorkbenchOnboarding: Object.freeze({
    milestone: "M189",
    contract: "aethel.workbench-onboarding/1",
    isolationPolicy: "STRICT_TENANT_AND_VERTICAL_SEPARATION",
    compoundingNetworkEffect:
      "Partner Workbenches onboarded through M189 participate in cross-Workbench verification and recursive self() prior refinement within strict tenant and vertical boundaries, creating a compounding network effect without mixing vertical data or relaxing vertical separation.",
  }),
  multiscaleHardwareTrajectory: Object.freeze({
    milestone: "M194",
    contract: "aethel.multiscale-virtual-chip/1",
    scaleTiers: Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const),
    substrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    physicalChip: "NOT_ESTABLISHED",
    physicalBoard: "needs real board",
    note: 'SIMULATION_ONLY (evidenceOnly: true) CELL -> CLUSTER -> GLOBAL architectural trajectory evidence toward physical silicon; Physical chip NOT_ESTABLISHED and Physical board remains "needs real board".',
  }),
});

export const RECURSIVE_SELF_GOVERNANCE_INVARIANTS: RecursiveSelfGovernanceInvariants = Object.freeze({
  outboundExecuted: false,
  humanApprovalExecuted: false,
  externalCommsSent: 0,
  invoicesIssued: 0,
  billingWrites: 0,
  stripeCalls: 0,
  acquisitionGate: PILOT_ACQUISITION_GATE,
});

export interface RecursiveSelfDossierAnchor {
  readonly included: boolean;
  readonly milestone: "M195";
  readonly contract: "aethel.commercial-proof-dossier/1";
  readonly dossierId: string | null;
  readonly dossierSha256: string | null;
  readonly verifiedExternalCustomerProofs: 0;
  readonly acquisitionGate: typeof ACQUISITION_GATE_NOTE;
}

export interface RecursiveSelfSnapshotPayload {
  readonly schemaVersion: typeof RECURSIVE_SELF_CORE_CONTRACT;
  readonly schema: typeof RECURSIVE_SELF_SNAPSHOT_SCHEMA;
  readonly synthesisId: string;
  readonly generatedAt: string;
  readonly spec: ValidatedRecursiveSelfSpec;
  readonly genesisDigest: typeof RECURSIVE_SELF_STATE_GENESIS;
  readonly dossierAnchor: RecursiveSelfDossierAnchor;
  readonly generations: readonly RecursiveSelfGenerationRecord[];
  readonly finalState: RecursiveSelfState;
  readonly lineageVerified: boolean;
  readonly allGenerationsReturnedToWorkspaceA: boolean;
  readonly aggregate: {
    readonly metricName: typeof CORE_VALUE_METRIC;
    readonly unit: "outcomes/s";
    readonly substrate: "CPU_LIVE";
    readonly totalGenerations: number;
    readonly totalVerifiedOutcomes: number;
    readonly totalComputeCostCpuMs: number;
    readonly cumulativeOutcomesPerSec: number;
    readonly allGenerationsBitExact: boolean;
    readonly topPriorFamily: CpuFamilyId;
  };
  readonly workbenchNetworkScope: WorkbenchNetworkScopeManifest;
  readonly governance: RecursiveSelfGovernanceInvariants;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface RecursiveSelfSnapshot extends RecursiveSelfSnapshotPayload {
  readonly snapshotSha256: string;
  readonly signature: string;
}

export type SnapshotVerificationCode =
  | "VERIFIED"
  | "SNAPSHOT_TAMPER_DETECTED"
  | "INVALID_SNAPSHOT_SIGNATURE"
  | "LINEAGE_BROKEN"
  | "BOUNDARY_VIOLATION"
  | "SIGNING_NOT_CONFIGURED";

export interface SnapshotVerificationResult {
  readonly valid: boolean;
  readonly code: SnapshotVerificationCode;
  readonly recomputedSnapshotSha256: string;
  readonly detail: string;
}

export function isComputeSiliconVertical(value: unknown): value is "COMPUTE_SILICON" {
  return value === "COMPUTE_SILICON";
}

export function isKnownVertical(value: unknown): value is CommercialVertical {
  return (
    value === "COMPUTE_SILICON" ||
    value === "PHYSICAL_AI_ROBOTICS" ||
    value === "TELEMATICS_GOVERNANCE" ||
    value === "MEDICARE"
  );
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(message: string): string {
  return isomorphicSha256Hex(message);
}

export function digestOf(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length === 0) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

export function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

export function round6(x: number): number {
  return Math.round(x * 1_000_000) / 1_000_000;
}

export function outcomesPerComputeSecond(outcomes: number, cpuMs: number): number {
  if (!Number.isFinite(outcomes) || !Number.isFinite(cpuMs) || cpuMs <= 0) return 0;
  return round6((outcomes / cpuMs) * 1000);
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) {
      deepFreeze(v);
    }
  }
  return value;
}
