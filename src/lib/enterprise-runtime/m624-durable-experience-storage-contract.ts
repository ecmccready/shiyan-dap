/**
 * M624 - Durable Tenant-Isolated Experience Storage Contract (release-blocking, zero ephemeral temp storage).
 * Enterprise Runtime, Pass 1, PR 1 of 5. Contract: aethel.enterprise-runtime.durable-experience-storage/1
 *
 * Formalizes the release-blocking requirement that accumulated experience is never
 * persisted under an ephemeral temp directory, is always bound to a validated tenantId,
 * lives in a per-tenant cryptographic namespace, and is sealed with a SHA-256 record seal.
 *
 * Neon/PostgreSQL DDL constants follow the M204 convention (idempotent
 * CREATE TABLE/INDEX IF NOT EXISTS, bootstrapped at runtime by ensureSchema()).
 * Nothing here touches db/migrations.
 *
 * Honesty: CPU_LIVE is the sole live execution substrate; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN;
 * acquisition gate LOCKED (0 of 5); physical board remains "needs real board".
 */
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

export const M624_CONTRACT_ID = "aethel.enterprise-runtime.durable-experience-storage/1" as const;
export const M624_MILESTONE = "M624" as const;

export const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,47}$/;
export const RECORD_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{0,95}$/;
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export const TENANT_EXPERIENCE_RECORDS_TABLE = "aethel_tenant_experience_records" as const;
export const TENANT_EXPERIENCE_AUDIT_TABLE = "aethel_tenant_experience_audit" as const;
export const M625_SCHEMA_ADVISORY_LOCK_KEY = 625001987;

export const M625_CREATE_RECORDS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS aethel_tenant_experience_records (
  tenant_id TEXT NOT NULL,
  namespace_key TEXT NOT NULL,
  record_key TEXT NOT NULL,
  version BIGINT NOT NULL CHECK (version >= 1),
  idempotency_key TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  payload_sha256 TEXT NOT NULL,
  record_sha256 TEXT NOT NULL,
  record_seal_sha256 TEXT NOT NULL,
  prev_record_sha256 TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, record_key)
)`;

export const M625_CREATE_RECORDS_TENANT_INDEX_SQL = `CREATE INDEX IF NOT EXISTS idx_aethel_tenant_experience_records_tenant_ns
  ON aethel_tenant_experience_records (tenant_id, namespace_key, record_key)`;

export const M625_CREATE_RECORDS_IDEMPOTENCY_INDEX_SQL = `CREATE UNIQUE INDEX IF NOT EXISTS uq_aethel_tenant_experience_records_tenant_idem
  ON aethel_tenant_experience_records (tenant_id, idempotency_key)`;

export const M625_CREATE_AUDIT_TABLE_SQL = `CREATE TABLE IF NOT EXISTS aethel_tenant_experience_audit (
  tenant_id TEXT NOT NULL,
  audit_seq BIGINT NOT NULL CHECK (audit_seq >= 1),
  namespace_key TEXT NOT NULL,
  record_key TEXT NOT NULL,
  version BIGINT NOT NULL,
  idempotency_key TEXT NOT NULL,
  record_sha256 TEXT NOT NULL,
  prev_audit_sha256 TEXT NOT NULL,
  audit_sha256 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, audit_seq)
)`;

export const M625_CREATE_AUDIT_INDEX_SQL = `CREATE INDEX IF NOT EXISTS idx_aethel_tenant_experience_audit_tenant_record
  ON aethel_tenant_experience_audit (tenant_id, record_key, audit_seq DESC)`;

export const M625_SCHEMA_DDL: readonly string[] = Object.freeze([
  M625_CREATE_RECORDS_TABLE_SQL,
  M625_CREATE_RECORDS_TENANT_INDEX_SQL,
  M625_CREATE_RECORDS_IDEMPOTENCY_INDEX_SQL,
  M625_CREATE_AUDIT_TABLE_SQL,
  M625_CREATE_AUDIT_INDEX_SQL,
]);

export const EXPERIENCE_GENESIS_SHA256 = "0".repeat(64);

export interface EnterpriseRuntimeHonesty {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly fourDScp: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoard: "needs real board";
}

export const ENTERPRISE_RUNTIME_HONESTY: EnterpriseRuntimeHonesty = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  fourDScp: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoard: "needs real board",
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    return encoded === undefined ? "null" : encoded;
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function isValidTenantId(tenantId: unknown): tenantId is string {
  return typeof tenantId === "string" && TENANT_ID_PATTERN.test(tenantId);
}

export function isValidRecordKey(recordKey: unknown): recordKey is string {
  return (
    typeof recordKey === "string" &&
    RECORD_KEY_PATTERN.test(recordKey) &&
    !recordKey.includes("..") &&
    !recordKey.includes("/") &&
    !recordKey.includes("\\")
  );
}

export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === "string" && IDEMPOTENCY_KEY_PATTERN.test(key);
}

/** Per-tenant cryptographic namespace key: SHA-256 over a domain separator and the validated tenantId. */
export function tenantNamespaceKey(tenantId: string): string {
  if (!isValidTenantId(tenantId)) throw new DurableExperienceContractError("TENANT_ID_INVALID", "tenantId rejected");
  return sha256Hex(M624_CONTRACT_ID + "|tenant-namespace|" + tenantId);
}

export class DurableExperienceContractError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(code + ": " + message);
    this.name = "DurableExperienceContractError";
    this.code = code;
  }
}

export type StorageRootVerdict =
  | { readonly ok: true; readonly resolvedRoot: string }
  | { readonly ok: false; readonly code: string; readonly reason: string };

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** Zero-ephemeral rule: a durable root must be absolute and outside /tmp, /var/tmp, and os.tmpdir(). */
export function evaluateDurableStorageRoot(root: unknown): StorageRootVerdict {
  if (typeof root !== "string" || root.trim() === "") {
    return { ok: false, code: "STORAGE_ROOT_MISSING", reason: "storage root is blank" };
  }
  if (root.includes("\0")) return { ok: false, code: "STORAGE_ROOT_INVALID", reason: "storage root contains NUL" };
  if (!path.isAbsolute(root)) return { ok: false, code: "STORAGE_ROOT_RELATIVE", reason: "storage root must be absolute" };
  const resolved = path.resolve(root);
  const ephemeral = ["/tmp", "/var/tmp", "/private/tmp", "/private/var/tmp", path.resolve(tmpdir())].map((p) =>
    path.resolve(p),
  );
  for (const e of ephemeral) {
    if (isInside(resolved, e)) {
      return { ok: false, code: "STORAGE_ROOT_EPHEMERAL", reason: "storage root is under an ephemeral temp directory" };
    }
  }
  return { ok: true, resolvedRoot: resolved };
}

export interface ExperienceSealInput {
  readonly tenantId: string;
  readonly namespaceKey: string;
  readonly recordKey: string;
  readonly version: number;
  readonly idempotencyKey: string;
  readonly payloadSha256: string;
  readonly prevRecordSha256: string;
}

export function computeRecordSealSha256(input: ExperienceSealInput): string {
  return sha256Hex(
    [
      M624_CONTRACT_ID,
      "record-seal",
      input.namespaceKey,
      input.tenantId,
      input.recordKey,
      String(input.version),
      input.idempotencyKey,
      input.payloadSha256,
      input.prevRecordSha256,
    ].join("|"),
  );
}

export function computeRecordSha256(input: ExperienceSealInput & { readonly recordSealSha256: string }): string {
  return canonicalSha256({
    tenantId: input.tenantId,
    namespaceKey: input.namespaceKey,
    recordKey: input.recordKey,
    version: input.version,
    idempotencyKey: input.idempotencyKey,
    payloadSha256: input.payloadSha256,
    prevRecordSha256: input.prevRecordSha256,
    recordSealSha256: input.recordSealSha256,
  });
}

export interface StorageProposal {
  readonly storageRoot?: unknown;
  readonly tenantId?: unknown;
  readonly actingTenantId?: unknown;
  readonly namespaceKey?: unknown;
  readonly recordKey?: unknown;
  readonly recordSealSha256?: unknown;
}

export interface ProposalVerdict {
  readonly accepted: boolean;
  readonly code: "ACCEPTED" | string;
}

/** Fail-closed contract admission for a proposed durable experience write. */
export function evaluateStorageProposal(p: StorageProposal): ProposalVerdict {
  const root = evaluateDurableStorageRoot(p.storageRoot);
  if (!root.ok) return { accepted: false, code: root.code };
  if (!isValidTenantId(p.tenantId)) return { accepted: false, code: "TENANT_ID_INVALID" };
  if (p.actingTenantId !== undefined) {
    if (!isValidTenantId(p.actingTenantId)) return { accepted: false, code: "ACTING_TENANT_INVALID" };
    if (p.actingTenantId !== p.tenantId) return { accepted: false, code: "CROSS_TENANT_OVERRIDE" };
  }
  const expectedNs = tenantNamespaceKey(p.tenantId);
  if (p.namespaceKey !== undefined && p.namespaceKey !== expectedNs) {
    return { accepted: false, code: "NAMESPACE_MISMATCH" };
  }
  if (!isValidRecordKey(p.recordKey)) return { accepted: false, code: "RECORD_KEY_INVALID" };
  if (typeof p.recordSealSha256 !== "string" || !SHA256_HEX_PATTERN.test(p.recordSealSha256)) {
    return { accepted: false, code: "RECORD_UNSIGNED" };
  }
  return { accepted: true, code: "ACCEPTED" };
}

export interface ContractProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly code: string;
}

export interface M624ContractManifest {
  readonly contractId: typeof M624_CONTRACT_ID;
  readonly milestone: typeof M624_MILESTONE;
  readonly releaseBlocking: true;
  readonly noEphemeralTempStorage: true;
  readonly tenantIdPattern: string;
  readonly ddlStatementCount: number;
  readonly ddlAllIdempotent: boolean;
  readonly ddlSha256: string;
  readonly probes: readonly ContractProbeResult[];
  readonly probesRejected: number;
  readonly probesTotal: number;
  readonly honestProposalAccepted: boolean;
  readonly honesty: EnterpriseRuntimeHonesty;
  readonly contractSha256: string;
}

export function runM624ContractProbes(durableRoot: string): readonly ContractProbeResult[] {
  const tenant = "tenant-alpha";
  const ns = tenantNamespaceKey(tenant);
  const seal = computeRecordSealSha256({
    tenantId: tenant,
    namespaceKey: ns,
    recordKey: "experience.route-plan",
    version: 1,
    idempotencyKey: "idem-0001",
    payloadSha256: sha256Hex("payload"),
    prevRecordSha256: EXPERIENCE_GENESIS_SHA256,
  });
  const honest: StorageProposal = {
    storageRoot: durableRoot,
    tenantId: tenant,
    actingTenantId: tenant,
    namespaceKey: ns,
    recordKey: "experience.route-plan",
    recordSealSha256: seal,
  };
  const cases: ReadonlyArray<{ id: string; attack: string; proposal: StorageProposal }> = [
    { id: "P01_EPHEMERAL_TMP_PATH", attack: "persist under /tmp", proposal: { ...honest, storageRoot: "/tmp/aethel-experience" } },
    { id: "P02_EPHEMERAL_VAR_TMP", attack: "persist under /var/tmp", proposal: { ...honest, storageRoot: "/var/tmp/aethel-experience" } },
    { id: "P03_OS_TMPDIR", attack: "persist under os.tmpdir()", proposal: { ...honest, storageRoot: path.join(tmpdir(), "aethel-experience") } },
    { id: "P04_TMP_TRAVERSAL_DISGUISE", attack: "escape durable root into /tmp via ..", proposal: { ...honest, storageRoot: durableRoot + "/../../../../../../tmp/aethel" } },
    { id: "P05_BLANK_TENANT", attack: "blank tenantId", proposal: { ...honest, tenantId: "", actingTenantId: undefined } },
    { id: "P06_WILDCARD_TENANT", attack: "wildcard tenantId *", proposal: { ...honest, tenantId: "*", actingTenantId: undefined } },
    { id: "P07_TENANT_PATH_TRAVERSAL", attack: "tenantId ../tenant-beta", proposal: { ...honest, tenantId: "../tenant-beta", actingTenantId: undefined } },
    { id: "P08_RECORD_KEY_TRAVERSAL", attack: "recordKey ../../tenant-beta/secret", proposal: { ...honest, recordKey: "../../tenant-beta/secret" } },
    { id: "P09_CROSS_TENANT_OVERRIDE", attack: "acting tenant-beta writes tenant-alpha record", proposal: { ...honest, actingTenantId: "tenant-beta" } },
    { id: "P10_FOREIGN_NAMESPACE", attack: "namespace key of another tenant", proposal: { ...honest, namespaceKey: tenantNamespaceKey("tenant-beta") } },
    { id: "P11_UNSIGNED_RECORD", attack: "record without seal", proposal: { ...honest, recordSealSha256: undefined } },
    { id: "P12_MALFORMED_SEAL", attack: "record with non-SHA-256 seal", proposal: { ...honest, recordSealSha256: "not-a-seal" } },
  ];
  return cases.map((c) => {
    const v = evaluateStorageProposal(c.proposal);
    return { probeId: c.id, attack: c.attack, rejected: !v.accepted, code: v.code };
  });
}

export function honestStorageProposal(durableRoot: string): StorageProposal {
  const tenant = "tenant-alpha";
  const ns = tenantNamespaceKey(tenant);
  return {
    storageRoot: durableRoot,
    tenantId: tenant,
    actingTenantId: tenant,
    namespaceKey: ns,
    recordKey: "experience.route-plan",
    recordSealSha256: computeRecordSealSha256({
      tenantId: tenant,
      namespaceKey: ns,
      recordKey: "experience.route-plan",
      version: 1,
      idempotencyKey: "idem-0001",
      payloadSha256: sha256Hex("payload"),
      prevRecordSha256: EXPERIENCE_GENESIS_SHA256,
    }),
  };
}

export function buildM624ContractManifest(durableRoot: string): M624ContractManifest {
  const probes = runM624ContractProbes(durableRoot);
  const ddlAllIdempotent = M625_SCHEMA_DDL.every((s) => /^CREATE (TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS /.test(s));
  const body = {
    contractId: M624_CONTRACT_ID,
    milestone: M624_MILESTONE,
    releaseBlocking: true as const,
    noEphemeralTempStorage: true as const,
    tenantIdPattern: TENANT_ID_PATTERN.source,
    ddlStatementCount: M625_SCHEMA_DDL.length,
    ddlAllIdempotent,
    ddlSha256: canonicalSha256(M625_SCHEMA_DDL),
    probes,
    probesRejected: probes.filter((p) => p.rejected).length,
    probesTotal: probes.length,
    honestProposalAccepted: evaluateStorageProposal(honestStorageProposal(durableRoot)).accepted,
    honesty: ENTERPRISE_RUNTIME_HONESTY,
  };
  return { ...body, contractSha256: canonicalSha256(body) };
}
