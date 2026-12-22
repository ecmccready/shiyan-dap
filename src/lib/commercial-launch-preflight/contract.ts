/**
 * M197 - Commercial Launch Preflight, Controlled Customer-Pilot Replay &
 * Persistent Neon Dossier Archival
 * Contract: aethel.commercial-launch-preflight/1
 *
 * Pure types, constants, canonical SHA-256 / HMAC-SHA256 helpers, and honest
 * truth boundaries for Compute / Silicon production launch readiness and
 * durable customer-pilot dossier archival.
 *
 * Strictly additive: zero edits to M172-M196, db/migrations/, or sealed paths.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex } from "../aethel-v1/sha256";
import {
  CUSTOMER_PIPELINE_STAGES,
  type CommercialStage,
} from "../commercial-progression";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  HONEST_BOUNDARIES,
  type CommercialProofDossier,
  type DossierWorkloadKind,
  type HonestBoundaries,
} from "../commercial-proof-dossier";

export const COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT = "aethel.commercial-launch-preflight/1" as const;
export const PREFLIGHT_REPORT_SCHEMA = "aethel.commercial-launch-preflight-report/1" as const;
export const PILOT_DOSSIER_ARCHIVE_SCHEMA = "aethel.commercial-pilot-dossier-archive/1" as const;
export const PILOT_ARCHIVE_AUDIT_SCHEMA = "aethel.commercial-pilot-archive-audit/1" as const;

export const M197_ARCHIVE_SCHEMA_REL_PATH =
  "src/lib/commercial-launch-preflight/schema/001_m197_pilot_dossier_archive.sql" as const;

export { ACQUISITION_GATE_NOTE, BOUNDARY_STRIP, CORE_VALUE_METRIC, HONEST_BOUNDARIES };
export type { HonestBoundaries };

/** Exact 12 core Neon tables required for M185, M186/Workspace A, and M193. */
export const CORE_NEON_TABLES = Object.freeze([
  // M185 (5)
  "aethel_m185_tenant_metadata",
  "aethel_m185_ledger_entries",
  "aethel_m185_workbench_snapshots",
  "aethel_m185_revoked_tokens",
  "aethel_m185_api_audit_entries",
  // M186 / Workspace A (5)
  "aethel_m186_lifecycle_snapshots",
  "aethel_m186_lifecycle_audit",
  "aethel_m185_workspace_a_module_stores",
  "aethel_m185_workspace_a_identities",
  "aethel_m185_workspace_a_event_ledger",
  // M193 (2)
  "aethel_m193_sealed_states",
  "aethel_m193_audit_entries",
] as const);

/** Additive optional M197 tables for durable customer-pilot dossier archival. */
export const M197_ARCHIVE_TABLES = Object.freeze([
  "aethel_m197_pilot_dossiers",
  "aethel_m197_pilot_audit_entries",
] as const);

/** Required runtime env var names (names only; values are never exposed). */
export const REQUIRED_PRODUCTION_ENV_VARS = Object.freeze([
  "DATABASE_URL",
  "AETHEL_AGENT_TOKEN_SECRET",
] as const);

export type RequiredProductionEnvVar = (typeof REQUIRED_PRODUCTION_ENV_VARS)[number];

/** Only PROOF_EVIDENCE and ACCEPTANCE_REVIEW may carry Virtual Silicon simulation evidence. */
export const VIRTUAL_SILICON_ALLOWED_STAGES: readonly CommercialStage[] = Object.freeze([
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
]);

export const PILOT_PIPELINE_STAGES: readonly CommercialStage[] = CUSTOMER_PIPELINE_STAGES;

export const PILOT_AUDIT_GENESIS_SHA256 = "0".repeat(64);

export const LAUNCH_PREFLIGHT_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU/TPU remain NOT_AVAILABLE.",
  "Virtual Silicon outputs are strictly SIMULATION_ONLY with evidenceOnly: true and appear only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW.",
  "4D-SCP remains STUB_ONLY; physical chip remains NOT_ESTABLISHED; physical board remains needs real board.",
  "Acquisition gate remains LOCKED (0 of 5) until five independent verified external customer proofs are committed.",
  "Zero outbound emails, zero Slack/chat messages, zero billing/Stripe writes, and zero automatic DDL execution.",
  "Environment readiness reports booleans and variable names only; secrets, URLs, hosts, users, and passwords are never emitted.",
]);

export type LaunchPreflightErrorCode =
  | "INVALID_REQUEST"
  | "UNSUPPORTED_EXTERNAL_CUSTOMER_PROOF"
  | "EXPECTED_EPOCH_MISMATCH"
  | "ARCHIVE_NOT_FOUND"
  | "ARCHIVE_SCHEMA_NOT_APPLIED"
  | "ARCHIVE_TAMPER_DETECTED"
  | "ARCHIVE_SIGNATURE_INVALID"
  | "ARCHIVE_AUDIT_CHAIN_BROKEN"
  | "CROSS_TENANT_ACCESS_DENIED"
  | "DOSSIER_SELF_VERIFICATION_FAILED";

export class LaunchPreflightError extends Error {
  readonly code: LaunchPreflightErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: LaunchPreflightErrorCode,
    message: string,
    httpStatus = 400,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "LaunchPreflightError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}

export interface EnvReadinessFlags {
  readonly DATABASE_URL: boolean;
  readonly AETHEL_AGENT_TOKEN_SECRET: boolean;
}

export interface TablePresenceRow {
  readonly tableName: string;
  readonly group: "CORE_NEON" | "M197_ARCHIVE";
  readonly present: boolean;
}

export interface SchemaReadinessSummary {
  readonly inspected: boolean;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql" | null;
  readonly status: "READY" | "PARTIAL_CORE" | "ARCHIVE_PENDING" | "NOT_CONFIGURED" | "UNREACHABLE";
  readonly corePresentCount: number;
  readonly coreRequiredCount: number;
  readonly archivePresentCount: number;
  readonly archiveRequiredCount: number;
  readonly schemaAutoApplied: false;
  readonly archiveSchemaRelPath: typeof M197_ARCHIVE_SCHEMA_REL_PATH;
  readonly tables: readonly TablePresenceRow[];
}

export interface PipelinePreflightCheck {
  readonly stagesVerified: readonly CommercialStage[];
  readonly stageCount: number;
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly virtualSiliconAllowedStages: readonly CommercialStage[];
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconSubstrate: "SIMULATION_ONLY";
  readonly pipelineIntact: boolean;
}

export type LaunchReadinessStatus =
  | "READY_FOR_CONTROLLED_PILOT"
  | "READY_CORE_ONLY_ARCHIVE_OPTIONAL"
  | "ACTION_REQUIRED";

export interface ProductionPreflightPayload {
  readonly schema: typeof PREFLIGHT_REPORT_SCHEMA;
  readonly contract: typeof COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT;
  readonly tenantId: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedAt: string;
  readonly readinessStatus: LaunchReadinessStatus;
  readonly envFlags: EnvReadinessFlags;
  readonly schemaReadiness: SchemaReadinessSummary;
  readonly pipelineCheck: PipelinePreflightCheck;
  readonly operatorNextSteps: readonly string[];
  readonly externalInteractionPolicy: {
    readonly outboundMessagesSent: 0;
    readonly billingWrites: 0;
    readonly stripeCalls: 0;
    readonly ddlAutoApplied: false;
  };
  readonly honestBoundaries: HonestBoundaries;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly honestScopeLimits: readonly string[];
}

export interface ProductionPreflightReport extends ProductionPreflightPayload {
  readonly reportSha256: string;
  readonly signature: string | null;
}

export interface CustomerPilotSpec {
  readonly pilotId: string;
  readonly tenantId: string;
  readonly customerLabel: string;
  readonly workloadKind?: DossierWorkloadKind;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly notes?: string;
}

export interface PilotPipelineStageReceipt {
  readonly index: number;
  readonly stage: CommercialStage;
  readonly owner: "Commercial Entry" | "Workspace A" | "Workbench B" | "Proof & Acceptance";
  readonly executionSubstrate: "CPU_LIVE" | "CONTROL_PLANE";
  readonly virtualSiliconAttached: boolean;
  readonly virtualSiliconSubstrate: "SIMULATION_ONLY" | null;
  readonly virtualSiliconEvidenceOnly: true | null;
  readonly status: "VERIFIED_COMPLETE" | "GATED_HUMAN_APPROVAL";
  readonly summary: string;
  readonly stageSha256: string;
}

export interface PilotDossierArchivePayload {
  readonly schema: typeof PILOT_DOSSIER_ARCHIVE_SCHEMA;
  readonly contract: typeof COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT;
  readonly tenantId: string;
  readonly pilotId: string;
  readonly customerLabel: string;
  readonly workloadKind: "CONTROLLED_INTERNAL";
  readonly vertical: "COMPUTE_SILICON";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly notes: string;
  readonly epoch: number;
  readonly archivedByInstance: string;
  readonly archivedAt: string;
  readonly pipelineStages: readonly PilotPipelineStageReceipt[];
  readonly dossierSha256: string;
  readonly dossierSignature: string;
  readonly dossier: CommercialProofDossier;
  readonly honestBoundaries: HonestBoundaries;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface SealedPilotDossierArchiveRecord extends PilotDossierArchivePayload {
  readonly recordSha256: string;
  readonly archiveSignature: string;
}

export type PilotArchiveAuditAction =
  | "PILOT_REPLAY_EXECUTED"
  | "DOSSIER_ARCHIVED"
  | "DOSSIER_REPLAY_VERIFIED";

export interface PilotArchiveAuditPayload {
  readonly schema: typeof PILOT_ARCHIVE_AUDIT_SCHEMA;
  readonly contract: typeof COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT;
  readonly tenantId: string;
  readonly pilotId: string;
  readonly seq: number;
  readonly epoch: number;
  readonly instanceId: string;
  readonly action: PilotArchiveAuditAction;
  readonly recordSha256: string;
  readonly dossierSha256: string;
  readonly detail: string;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface PilotArchiveAuditEntry extends PilotArchiveAuditPayload {
  readonly entrySha256: string;
}

export interface ArchivedPilotSummary {
  readonly tenantId: string;
  readonly pilotId: string;
  readonly customerLabel: string;
  readonly epoch: number;
  readonly recordSha256: string;
  readonly dossierSha256: string;
  readonly auditEntryCount: number;
  readonly updatedByInstance: string;
  readonly updatedAt: string;
}

export interface PilotReplayVerificationResult {
  readonly valid: boolean;
  readonly tenantId: string;
  readonly pilotId: string;
  readonly epoch: number;
  readonly recordSha256: string;
  readonly dossierSha256: string;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly archiveDigestValid: boolean;
  readonly archiveSignatureValid: boolean;
  readonly auditChainValid: boolean;
  readonly innerDossierValid: boolean;
  readonly pipelineBoundaryValid: boolean;
  readonly record: SealedPilotDossierArchiveRecord;
  readonly auditEntries: readonly PilotArchiveAuditEntry[];
}

// ---------------------------------------------------------------------------
// Canonical JSON, SHA-256, and HMAC-SHA256 helpers
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const pairs: string[] = [];
  for (const key of keys) {
    const v = obj[key];
    if (v === undefined) continue;
    pairs.push(JSON.stringify(key) + ":" + canonicalJson(v));
  }
  return "{" + pairs.join(",") + "}";
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function signDigestHmac(digestHex: string, secret: string): string {
  return createHmac("sha256", secret).update(digestHex, "utf8").digest("hex");
}

export function verifyDigestHmac(digestHex: string, signatureHex: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signatureHex)) return false;
  const expected = signDigestHmac(digestHex, secret);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureHex, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
