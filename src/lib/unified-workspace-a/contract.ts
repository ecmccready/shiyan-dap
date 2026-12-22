/**
 * P0 Unified Workspace A operational contract (aethel.unified-workspace-a/1).
 *
 * Canonical identity, shared transactional event/evidence records, and the
 * M185 Neon persistence boundary for M188 coordination, M189 onboarding, and
 * M190 acquisition intelligence.
 */
import {
  BOUNDARY_STRIP as M180_BOUNDARY_STRIP,
  TRUTH_BOUNDARIES as M180_TRUTH_BOUNDARIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  type CpuFamilyId,
} from "../autonomous-optimization-proof/contract";

export { canonicalJson, deepFreeze, hashOf };
export type { CpuFamilyId };

export const BOUNDARY_STRIP = M180_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M180_TRUTH_BOUNDARIES;

export const UNIFIED_WORKSPACE_A_CONTRACT = "aethel.unified-workspace-a/1" as const;
export const UNIFIED_WORKSPACE_A_EVENT_SCHEMA = "aethel.unified-workspace-a-event/1" as const;
export const UNIFIED_WORKSPACE_A_IDENTITY_SCHEMA = "aethel.unified-workspace-a-identity/1" as const;
export const CANONICAL_WORKSPACE_ID = "workspace-a" as const;
export const UNIFIED_EVENT_GENESIS = "0".repeat(64);

export const UNIFIED_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU_LIVE is the sole live customer execution substrate; GPU/TPU remain NOT_AVAILABLE.",
  "Workspace A coordination, onboarding, and acquisition persist through the M185 Neon Postgres adapter; offline CI uses the same SqlQueryExecutor contract when DATABASE_URL is absent.",
  "External communication and external commitment remain disabled unless an explicit human approval record is bound to the exact scope.",
  "The acquisition gate remains LOCKED (0 of 5); controlled internal workloads never unlock it.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the physical board remains \"needs real board\".",
  "No achieved, projected, or guaranteed customer savings are claimed.",
]);

export type CanonicalIdentityKind =
  | "TENANT"
  | "WORKSPACE"
  | "WORKBENCH"
  | "OPPORTUNITY"
  | "EXECUTION_RUN";

export type CanonicalSourceModule = "M184" | "M186" | "M188" | "M189" | "M190" | "P0";

export type WorkspaceAModuleKind = "COORDINATION" | "ONBOARDING" | "ACQUISITION";

export type UnifiedEventKind =
  | "IDENTITY_REGISTERED"
  | "OPPORTUNITY_DISCOVERED"
  | "WORKBENCH_REGISTERED"
  | "WORKBENCH_SANDBOX_VALIDATED"
  | "WORKBENCH_ADMITTED"
  | "WORKBENCH_ADMISSION_REJECTED"
  | "COORDINATION_LOOP_COMMITTED"
  | "CPU_LIVE_EXECUTED"
  | "INDEPENDENT_VERIFICATION"
  | "ECONOMIC_MEASUREMENT"
  | "ACQUISITION_FEEDBACK"
  | "RECOVERY_HYDRATED"
  | "TAMPER_REJECTED"
  | "AUTH_REJECTED";

export interface CanonicalIdentityRecord {
  readonly schema: typeof UNIFIED_WORKSPACE_A_IDENTITY_SCHEMA;
  readonly tenantId: string;
  readonly workspaceId: typeof CANONICAL_WORKSPACE_ID;
  readonly identityKind: CanonicalIdentityKind;
  readonly identityId: string;
  readonly sourceModule: CanonicalSourceModule;
  readonly canonicalKey: string;
  readonly recordSha256: string;
}

export interface UnifiedEventPayload {
  readonly schema: typeof UNIFIED_WORKSPACE_A_EVENT_SCHEMA;
  readonly seq: number;
  readonly tenantId: string;
  readonly workspaceId: typeof CANONICAL_WORKSPACE_ID;
  readonly eventKind: UnifiedEventKind;
  readonly sourceModule: CanonicalSourceModule;
  readonly workbenchId: string | null;
  readonly opportunityId: string | null;
  readonly executionRunId: string | null;
  readonly subjectSha256: string | null;
  readonly detail: string;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface UnifiedEventRecord extends UnifiedEventPayload {
  readonly entrySha256: string;
}

export interface WorkspaceAModuleStoreRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly module_kind: string;
  readonly committed_epoch: number;
  readonly store_sha256: string;
  readonly store_json: unknown;
  readonly updated_at: string;
}

export interface WorkspaceAIdentityRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly identity_kind: string;
  readonly identity_id: string;
  readonly source_module: string;
  readonly canonical_key: string;
  readonly record_sha256: string;
  readonly record_json: unknown;
  readonly updated_at: string;
}

export interface WorkspaceAEventLedgerRow extends Record<string, unknown> {
  readonly tenant_id: string;
  readonly workspace_id: string;
  readonly seq: number;
  readonly prev_sha256: string;
  readonly entry_sha256: string;
  readonly entry_json: unknown;
}

export function canonicalIdentityKey(input: {
  readonly tenantId: string;
  readonly workspaceId: string;
  readonly identityKind: CanonicalIdentityKind;
  readonly identityId: string;
}): string {
  return [input.tenantId, input.workspaceId, input.identityKind, input.identityId].join(":");
}

export function sealCanonicalIdentity(
  payload: Omit<CanonicalIdentityRecord, "schema" | "workspaceId" | "canonicalKey" | "recordSha256">
): CanonicalIdentityRecord {
  const unsigned = {
    schema: UNIFIED_WORKSPACE_A_IDENTITY_SCHEMA,
    tenantId: payload.tenantId,
    workspaceId: CANONICAL_WORKSPACE_ID,
    identityKind: payload.identityKind,
    identityId: payload.identityId,
    sourceModule: payload.sourceModule,
    canonicalKey: canonicalIdentityKey({
      tenantId: payload.tenantId,
      workspaceId: CANONICAL_WORKSPACE_ID,
      identityKind: payload.identityKind,
      identityId: payload.identityId,
    }),
  };
  return deepFreeze({
    ...unsigned,
    recordSha256: hashOf(unsigned),
  });
}

export function verifyCanonicalIdentity(record: CanonicalIdentityRecord): boolean {
  const { recordSha256, ...unsigned } = record;
  return hashOf(unsigned) === recordSha256 && record.workspaceId === CANONICAL_WORKSPACE_ID;
}

export function sealUnifiedEvent(payload: UnifiedEventPayload): UnifiedEventRecord {
  return deepFreeze({
    ...payload,
    entrySha256: hashOf(payload),
  });
}

export function verifyUnifiedEventChain(entries: readonly UnifiedEventRecord[]): {
  readonly ok: boolean;
  readonly reason: string;
  readonly headSha256: string;
} {
  let prev = UNIFIED_EVENT_GENESIS;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.schema !== UNIFIED_WORKSPACE_A_EVENT_SCHEMA) {
      return { ok: false, reason: "EVENT_SCHEMA_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    if (entry.seq !== i + 1) {
      return { ok: false, reason: "EVENT_SEQUENCE_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    if (entry.prevSha256 !== prev) {
      return { ok: false, reason: "EVENT_CHAIN_BROKEN_AT_" + String(i), headSha256: prev };
    }
    const { entrySha256, ...unsigned } = entry;
    if (hashOf(unsigned) !== entrySha256) {
      return { ok: false, reason: "PERSISTENCE_COMMITTED_TAMPER:EVENT_HASH_MISMATCH_AT_" + String(i), headSha256: prev };
    }
    prev = entrySha256;
  }
  return { ok: true, reason: "OK", headSha256: prev };
}

export class UnifiedWorkspaceAError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: string,
    message: string,
    httpStatus = 503,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "UnifiedWorkspaceAError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}
