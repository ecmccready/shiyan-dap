/**
 * M259 — Multi-Tenant Execution Isolation & Quota Guardrail.
 *
 * Tenant-scoped execution envelopes around the M253 production execution and recursive cost-reduction
 * harness (CPU_LIVE), with deterministic iteration, memory and cost-budget caps, and fail-closed
 * cross-tenant artifact isolation.
 *
 * - Tenant ids are strictly validated slugs; malformed ids fail closed before any CPU kernel runs.
 * - Iteration and memory caps are enforced BEFORE the CPU kernel runs; the cost-budget cap is enforced
 *   after the M253 run and a rejected artifact is never stored.
 * - Artifacts are stored under (ownerTenantId, visibility, stateSignatureSha256) with a deterministic
 *   tenantScopeSealSha256 binding ownerTenantId + visibility + stateSignatureSha256 + artifactDigestSha256.
 * - Cross-tenant reads of PRIVATE_TENANT artifacts fail closed with artifact: null (zero leakage).
 *   PUBLIC_VERIFIED_CATALOG artifacts are readable by another tenant only when that tenant opted in.
 * - No wall-clock timings enter any hashed payload (M253 liveCpuRunSummary is excluded).
 *
 * CPU_LIVE is the sole live substrate. Virtual Silicon is SIMULATION_ONLY added evidence only.
 */
import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  CANONICAL_WORKLOAD_SEEDS,
  DEFAULT_RECURSIVE_ITERATIONS,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  runRecursiveCostReduction,
  validateWorkloadState11D,
  workloadStateSignatureSha256,
  type CommercialPosture,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
  type WorkloadState11D,
} from "./recursive-cost-harness";

export const M259_CONTRACT = "aethel.production-execution.multi-tenant-isolation/1" as const;
export const M259_MILESTONE = "M259" as const;
export const M259_RECORD_SCHEMA = "m259-tenant-scoped-artifact-record-v1" as const;
export const M259_MANIFEST_SCHEMA = "m259-multi-tenant-isolation-manifest-v1" as const;
export const M259_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M259_HONESTY_FOOTER = M253_HONESTY_FOOTER;

/** Alias for the M253 workload class identifier used by tenant execution requests. */
export type WorkloadClassId = WorkloadClass;

/** Canonical 11D workload states (the M253 canonical seeds) for the 4 workload classes. */
export const CANONICAL_WORKLOAD_STATES_11D: Readonly<Record<WorkloadClassId, WorkloadState11D>> = CANONICAL_WORKLOAD_SEEDS;

export const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,47}$/;

export const M259_TENANT_ALPHA = "tenant-alpha-compute" as const;
export const M259_TENANT_BETA = "tenant-beta-silicon" as const;

export type ArtifactVisibility = "PRIVATE_TENANT" | "PUBLIC_VERIFIED_CATALOG";

export const M259_COMMERCIAL_POSTURE: CommercialPosture = Object.freeze({
  coreMetric: "Verified useful outcomes / Total compute cost",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  substrate: "CPU_LIVE",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface VirtualSiliconEvidencePosture {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export const M259_VIRTUAL_SILICON_EVIDENCE: VirtualSiliconEvidencePosture = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

export const M259_CANONICAL_ANCHORS = Object.freeze({
  archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
  portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
});

// ---------------------------------------------------------------------------
// Tenant quota envelope
// ---------------------------------------------------------------------------

export interface TenantQuotaEnvelope {
  readonly tenantId: string;
  readonly maxIterationsPerRun: number;
  readonly maxCostBudgetUnits: number;
  readonly maxMemoryFootprintBytes: number;
  readonly allowSharedPublicCatalog: boolean;
  readonly isolatedArtifactNamespace: string;
}

export interface TenantQuotaEnvelopeInput {
  readonly tenantId: string;
  readonly maxIterationsPerRun?: number;
  readonly maxCostBudgetUnits?: number;
  readonly maxMemoryFootprintBytes?: number;
  readonly allowSharedPublicCatalog?: boolean;
}

/** Strict tenant id validation: lowercase slug, 2-48 chars, no wildcard, traversal, slash or uppercase. */
export function isValidTenantId(tenantId: unknown): tenantId is string {
  if (typeof tenantId !== "string") return false;
  if (tenantId.includes("*") || tenantId.includes("..") || tenantId.includes("/") || tenantId.includes("\\")) return false;
  return TENANT_ID_PATTERN.test(tenantId);
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export function tenantNamespace(tenantId: string): string {
  return "tenant:" + tenantId;
}

/** Builds a frozen tenant quota envelope. Throws fail-closed on an invalid tenant id or quota. */
export function createTenantQuotaEnvelope(input: TenantQuotaEnvelopeInput): TenantQuotaEnvelope {
  if (!isValidTenantId(input.tenantId)) {
    throw new RangeError("invalid tenant id");
  }
  const maxIterationsPerRun = input.maxIterationsPerRun ?? 8;
  const maxCostBudgetUnits = input.maxCostBudgetUnits ?? 1_000_000;
  const maxMemoryFootprintBytes = input.maxMemoryFootprintBytes ?? 1_073_741_824;
  if (!Number.isInteger(maxIterationsPerRun) || maxIterationsPerRun < 1 || maxIterationsPerRun > 32) {
    throw new RangeError("maxIterationsPerRun must be an integer in [1, 32]");
  }
  if (!isPositiveFinite(maxCostBudgetUnits) || !isPositiveFinite(maxMemoryFootprintBytes)) {
    throw new RangeError("quota caps must be positive finite numbers");
  }
  return Object.freeze({
    tenantId: input.tenantId,
    maxIterationsPerRun,
    maxCostBudgetUnits,
    maxMemoryFootprintBytes,
    allowSharedPublicCatalog: input.allowSharedPublicCatalog === true,
    isolatedArtifactNamespace: tenantNamespace(input.tenantId),
  });
}

/** Validates an envelope handed in by a caller (shape, tenant id, namespace binding, quota values). */
export function isValidTenantEnvelope(envelope: TenantQuotaEnvelope | null | undefined): boolean {
  if (!envelope || typeof envelope !== "object") return false;
  if (!isValidTenantId(envelope.tenantId)) return false;
  if (envelope.isolatedArtifactNamespace !== tenantNamespace(envelope.tenantId)) return false;
  if (!Number.isInteger(envelope.maxIterationsPerRun) || envelope.maxIterationsPerRun < 1 || envelope.maxIterationsPerRun > 32) {
    return false;
  }
  if (!isPositiveFinite(envelope.maxCostBudgetUnits) || !isPositiveFinite(envelope.maxMemoryFootprintBytes)) return false;
  return typeof envelope.allowSharedPublicCatalog === "boolean";
}

// ---------------------------------------------------------------------------
// Tenant-scoped artifact store
// ---------------------------------------------------------------------------

export interface TenantScopedArtifactRecord {
  readonly schemaVersion: "m259-tenant-scoped-artifact-record-v1";
  readonly ownerTenantId: string;
  readonly ownerNamespace: string;
  readonly visibility: ArtifactVisibility;
  readonly workloadClass: WorkloadClassId;
  readonly stateSignatureSha256: string;
  readonly artifactDigestSha256: string;
  readonly finalJ: number;
  readonly exactnessVerified: boolean;
  readonly artifact: VerifiedOptimizationArtifact;
  readonly tenantScopeSealSha256: string;
}

export interface TenantArtifactStore {
  readonly schemaVersion: "m259-tenant-artifact-store-v1";
  readonly records: Map<string, TenantScopedArtifactRecord>;
}

export function createTenantArtifactStore(): TenantArtifactStore {
  return { schemaVersion: "m259-tenant-artifact-store-v1", records: new Map<string, TenantScopedArtifactRecord>() };
}

export function tenantArtifactStoreSize(store: TenantArtifactStore): number {
  return store.records.size;
}

function storeKey(ownerTenantId: string, visibility: ArtifactVisibility, stateSignatureSha256: string): string {
  return ownerTenantId + "|" + visibility + "|" + stateSignatureSha256;
}

function isHex64(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function isVisibility(v: unknown): v is ArtifactVisibility {
  return v === "PRIVATE_TENANT" || v === "PUBLIC_VERIFIED_CATALOG";
}

/** Recomputes the M253 artifact content seal (liveCpuRunSummary is excluded, as in M253). */
export function recomputeM253ArtifactSeal(artifact: VerifiedOptimizationArtifact): string | null {
  try {
    const copy = JSON.parse(JSON.stringify(artifact)) as Record<string, unknown>;
    delete copy.artifactDigestSha256;
    delete copy.liveCpuRunSummary;
    return hashOf(copy);
  } catch {
    return null;
  }
}

export function computeTenantScopeSeal(
  ownerTenantId: string,
  visibility: ArtifactVisibility,
  stateSignatureSha256: string,
  artifactDigestSha256: string,
): string {
  return hashOf({
    schema: M259_RECORD_SCHEMA,
    ownerTenantId,
    visibility,
    stateSignatureSha256,
    artifactDigestSha256,
  });
}

/** Verifies record integrity: scope seal, M253 content seal, signature binding and owner namespace. */
export function verifyTenantScopedRecord(record: TenantScopedArtifactRecord): boolean {
  if (!record || typeof record !== "object") return false;
  if (!isValidTenantId(record.ownerTenantId) || !isVisibility(record.visibility)) return false;
  if (record.ownerNamespace !== tenantNamespace(record.ownerTenantId)) return false;
  if (!isHex64(record.stateSignatureSha256) || !isHex64(record.artifactDigestSha256)) return false;
  const artifact = record.artifact;
  if (!artifact || typeof artifact !== "object") return false;
  if (artifact.artifactDigestSha256 !== record.artifactDigestSha256) return false;
  if (artifact.stateSignatureSha256 !== record.stateSignatureSha256) return false;
  if (recomputeM253ArtifactSeal(artifact) !== artifact.artifactDigestSha256) return false;
  const expected = computeTenantScopeSeal(
    record.ownerTenantId,
    record.visibility,
    record.stateSignatureSha256,
    record.artifactDigestSha256,
  );
  return record.tenantScopeSealSha256 === expected;
}

export type StoreAdmissionDecision = "STORED_TENANT_SCOPED" | "REJECTED_INVALID_OWNER" | "REJECTED_UNVERIFIED_ARTIFACT" | "REJECTED_INVALID_VISIBILITY";

export interface StoreAdmissionResult {
  readonly decision: StoreAdmissionDecision;
  readonly stored: boolean;
  readonly record: TenantScopedArtifactRecord | null;
}

/** Stores a verified M253 artifact under the owner tenant scope. Fails closed without mutating the store. */
export function storeTenantArtifact(
  store: TenantArtifactStore,
  ownerTenantId: string,
  artifact: VerifiedOptimizationArtifact,
  visibility: ArtifactVisibility = "PRIVATE_TENANT",
): StoreAdmissionResult {
  if (!isValidTenantId(ownerTenantId)) {
    return { decision: "REJECTED_INVALID_OWNER", stored: false, record: null };
  }
  if (!isVisibility(visibility)) {
    return { decision: "REJECTED_INVALID_VISIBILITY", stored: false, record: null };
  }
  if (
    !artifact ||
    artifact.schemaVersion !== "m253-verified-optimization-artifact-v1" ||
    artifact.exactnessVerified !== true ||
    artifact.monotoneInvariantHeld !== true ||
    !(artifact.finalJ <= artifact.baselineJ) ||
    !isHex64(artifact.stateSignatureSha256) ||
    recomputeM253ArtifactSeal(artifact) !== artifact.artifactDigestSha256
  ) {
    return { decision: "REJECTED_UNVERIFIED_ARTIFACT", stored: false, record: null };
  }
  const record: TenantScopedArtifactRecord = Object.freeze({
    schemaVersion: M259_RECORD_SCHEMA,
    ownerTenantId,
    ownerNamespace: tenantNamespace(ownerTenantId),
    visibility,
    workloadClass: artifact.workloadClass,
    stateSignatureSha256: artifact.stateSignatureSha256,
    artifactDigestSha256: artifact.artifactDigestSha256,
    finalJ: artifact.finalJ,
    exactnessVerified: artifact.exactnessVerified,
    artifact,
    tenantScopeSealSha256: computeTenantScopeSeal(
      ownerTenantId,
      visibility,
      artifact.stateSignatureSha256,
      artifact.artifactDigestSha256,
    ),
  });
  store.records.set(storeKey(ownerTenantId, visibility, artifact.stateSignatureSha256), record);
  return { decision: "STORED_TENANT_SCOPED", stored: true, record };
}

export type TenantLookupDecision =
  | "ALLOWED_OWNER_TENANT"
  | "ALLOWED_OPT_IN_PUBLIC_CATALOG"
  | "DENIED_CROSS_TENANT_ISOLATION"
  | "DENIED_PUBLIC_CATALOG_OPT_OUT"
  | "DENIED_SCOPE_SEAL_MISMATCH"
  | "DENIED_INVALID_REQUESTER"
  | "NOT_FOUND";

export interface TenantLookupResult {
  readonly decision: TenantLookupDecision;
  readonly allowed: boolean;
  readonly requesterTenantId: string;
  readonly ownerTenantId: string;
  readonly stateSignatureSha256: string;
  readonly visibility: ArtifactVisibility | null;
  readonly artifact: VerifiedOptimizationArtifact | null;
  readonly artifactDigestSha256: string | null;
  readonly tenantScopeSealSha256: string | null;
}

function denied(
  decision: TenantLookupDecision,
  requesterTenantId: string,
  ownerTenantId: string,
  stateSignatureSha256: string,
  visibility: ArtifactVisibility | null = null,
): TenantLookupResult {
  return {
    decision,
    allowed: false,
    requesterTenantId,
    ownerTenantId,
    stateSignatureSha256,
    visibility,
    artifact: null,
    artifactDigestSha256: null,
    tenantScopeSealSha256: null,
  };
}

function allowed(
  decision: "ALLOWED_OWNER_TENANT" | "ALLOWED_OPT_IN_PUBLIC_CATALOG",
  requesterTenantId: string,
  record: TenantScopedArtifactRecord,
): TenantLookupResult {
  return {
    decision,
    allowed: true,
    requesterTenantId,
    ownerTenantId: record.ownerTenantId,
    stateSignatureSha256: record.stateSignatureSha256,
    visibility: record.visibility,
    artifact: record.artifact,
    artifactDigestSha256: record.artifactDigestSha256,
    tenantScopeSealSha256: record.tenantScopeSealSha256,
  };
}

/**
 * Tenant-scoped lookup.
 * - Owner tenant: returns its PRIVATE_TENANT record (or its own PUBLIC_VERIFIED_CATALOG record if no private one),
 *   after verifying the tenant scope seal.
 * - Other tenant: a PRIVATE_TENANT record is never exposed (DENIED_CROSS_TENANT_ISOLATION). A
 *   PUBLIC_VERIFIED_CATALOG record is exposed only if the requester opted in to the shared public catalog.
 */
export function lookupTenantScopedArtifact(
  store: TenantArtifactStore,
  requesterEnvelope: TenantQuotaEnvelope,
  ownerTenantId: string,
  stateSignatureSha256: string,
): TenantLookupResult {
  const requesterId = requesterEnvelope && typeof requesterEnvelope.tenantId === "string" ? requesterEnvelope.tenantId : "";
  if (!isValidTenantEnvelope(requesterEnvelope) || !isValidTenantId(ownerTenantId)) {
    return denied("DENIED_INVALID_REQUESTER", requesterId, ownerTenantId, stateSignatureSha256);
  }
  const priv = store.records.get(storeKey(ownerTenantId, "PRIVATE_TENANT", stateSignatureSha256)) ?? null;
  const pub = store.records.get(storeKey(ownerTenantId, "PUBLIC_VERIFIED_CATALOG", stateSignatureSha256)) ?? null;

  if (requesterId === ownerTenantId) {
    const own = priv ?? pub;
    if (!own) return denied("NOT_FOUND", requesterId, ownerTenantId, stateSignatureSha256);
    if (!verifyTenantScopedRecord(own)) return denied("DENIED_SCOPE_SEAL_MISMATCH", requesterId, ownerTenantId, stateSignatureSha256);
    return allowed("ALLOWED_OWNER_TENANT", requesterId, own);
  }

  if (pub) {
    if (requesterEnvelope.allowSharedPublicCatalog !== true) {
      return denied("DENIED_PUBLIC_CATALOG_OPT_OUT", requesterId, ownerTenantId, stateSignatureSha256);
    }
    if (!verifyTenantScopedRecord(pub)) return denied("DENIED_SCOPE_SEAL_MISMATCH", requesterId, ownerTenantId, stateSignatureSha256);
    return allowed("ALLOWED_OPT_IN_PUBLIC_CATALOG", requesterId, pub);
  }

  if (priv) {
    return denied("DENIED_CROSS_TENANT_ISOLATION", requesterId, ownerTenantId, stateSignatureSha256, "PRIVATE_TENANT");
  }
  return denied("NOT_FOUND", requesterId, ownerTenantId, stateSignatureSha256);
}

// ---------------------------------------------------------------------------
// Fail-closed quota-guarded execution
// ---------------------------------------------------------------------------

export type TenantExecutionDecision =
  | "EXECUTED_WITHIN_QUOTA"
  | "REJECTED_INVALID_TENANT"
  | "REJECTED_ITERATION_QUOTA"
  | "REJECTED_MEMORY_QUOTA"
  | "REJECTED_COST_BUDGET_EXCEEDED"
  | "REJECTED_INVALID_REQUEST";

export interface TenantExecutionOptions {
  readonly iterations?: number;
  readonly visibility?: ArtifactVisibility;
  readonly state?: WorkloadState11D;
}

export interface TenantExecutionResult {
  readonly decision: TenantExecutionDecision;
  readonly executed: boolean;
  readonly stored: boolean;
  readonly tenantId: string;
  readonly isolatedArtifactNamespace: string | null;
  readonly workloadClass: WorkloadClassId;
  readonly visibility: ArtifactVisibility | null;
  readonly requestedIterations: number | null;
  readonly stateSignatureSha256: string | null;
  readonly memoryFootprintBytes: number | null;
  readonly finalJ: number | null;
  readonly exactnessVerified: boolean | null;
  readonly artifactDigestSha256: string | null;
  readonly tenantScopeSealSha256: string | null;
  readonly tenantExecutionDigestSha256: string | null;
  readonly artifact: VerifiedOptimizationArtifact | null;
  readonly cpuKernelRan: boolean;
  readonly liveCpuMs: number;
}

function rejectedExecution(
  decision: TenantExecutionDecision,
  envelope: TenantQuotaEnvelope | null | undefined,
  classId: WorkloadClassId,
  extra: Partial<TenantExecutionResult> = {},
): TenantExecutionResult {
  return {
    decision,
    executed: false,
    stored: false,
    tenantId: envelope && typeof envelope.tenantId === "string" ? envelope.tenantId : "",
    isolatedArtifactNamespace: envelope && typeof envelope.isolatedArtifactNamespace === "string" ? envelope.isolatedArtifactNamespace : null,
    workloadClass: classId,
    visibility: null,
    requestedIterations: null,
    stateSignatureSha256: null,
    memoryFootprintBytes: null,
    finalJ: null,
    exactnessVerified: null,
    artifactDigestSha256: null,
    tenantScopeSealSha256: null,
    tenantExecutionDigestSha256: null,
    artifact: null,
    cpuKernelRan: false,
    liveCpuMs: 0,
    ...extra,
  };
}

export function executeInTenantEnvelope(
  store: TenantArtifactStore,
  envelope: TenantQuotaEnvelope,
  classId: WorkloadClassId,
  options: TenantExecutionOptions = {},
): TenantExecutionResult {
  const t0 = performance.now();
  if (!isValidTenantEnvelope(envelope)) {
    return rejectedExecution("REJECTED_INVALID_TENANT", envelope, classId);
  }
  const iterations = options.iterations ?? DEFAULT_RECURSIVE_ITERATIONS;
  const visibility: ArtifactVisibility = options.visibility ?? "PRIVATE_TENANT";
  if (!(WORKLOAD_CLASSES as readonly string[]).includes(classId) || !isVisibility(visibility)) {
    return rejectedExecution("REJECTED_INVALID_REQUEST", envelope, classId, { requestedIterations: iterations });
  }
  let state: WorkloadState11D;
  try {
    state = validateWorkloadState11D(options.state ?? CANONICAL_WORKLOAD_STATES_11D[classId]);
  } catch {
    return rejectedExecution("REJECTED_INVALID_REQUEST", envelope, classId, { requestedIterations: iterations });
  }
  if (state.workloadClass !== classId) {
    return rejectedExecution("REJECTED_INVALID_REQUEST", envelope, classId, { requestedIterations: iterations });
  }
  const signature = workloadStateSignatureSha256(state);
  const base = {
    requestedIterations: iterations,
    stateSignatureSha256: signature,
    memoryFootprintBytes: state.memoryFootprintBytes,
  };
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 32 || iterations > envelope.maxIterationsPerRun) {
    return rejectedExecution("REJECTED_ITERATION_QUOTA", envelope, classId, base);
  }
  if (state.memoryFootprintBytes > envelope.maxMemoryFootprintBytes) {
    return rejectedExecution("REJECTED_MEMORY_QUOTA", envelope, classId, base);
  }

  const artifact = runRecursiveCostReduction(state, { iterations });
  const liveCpuMs = performance.now() - t0;
  if (artifact.finalJ > envelope.maxCostBudgetUnits) {
    return rejectedExecution("REJECTED_COST_BUDGET_EXCEEDED", envelope, classId, {
      ...base,
      finalJ: artifact.finalJ,
      exactnessVerified: artifact.exactnessVerified,
      cpuKernelRan: true,
      liveCpuMs,
    });
  }
  const admission = storeTenantArtifact(store, envelope.tenantId, artifact, visibility);
  if (!admission.stored || !admission.record) {
    return rejectedExecution("REJECTED_INVALID_REQUEST", envelope, classId, {
      ...base,
      finalJ: artifact.finalJ,
      exactnessVerified: artifact.exactnessVerified,
      cpuKernelRan: true,
      liveCpuMs,
    });
  }
  const record = admission.record;
  const tenantExecutionDigestSha256 = hashOf({
    schema: "m259-tenant-execution-v1",
    tenantId: envelope.tenantId,
    isolatedArtifactNamespace: envelope.isolatedArtifactNamespace,
    workloadClass: classId,
    stateSignatureSha256: signature,
    requestedIterations: iterations,
    visibility,
    artifactDigestSha256: artifact.artifactDigestSha256,
    finalJ: artifact.finalJ,
    tenantScopeSealSha256: record.tenantScopeSealSha256,
    decision: "EXECUTED_WITHIN_QUOTA",
  });
  return {
    decision: "EXECUTED_WITHIN_QUOTA",
    executed: true,
    stored: true,
    tenantId: envelope.tenantId,
    isolatedArtifactNamespace: envelope.isolatedArtifactNamespace,
    workloadClass: classId,
    visibility,
    requestedIterations: iterations,
    stateSignatureSha256: signature,
    memoryFootprintBytes: state.memoryFootprintBytes,
    finalJ: artifact.finalJ,
    exactnessVerified: artifact.exactnessVerified,
    artifactDigestSha256: artifact.artifactDigestSha256,
    tenantScopeSealSha256: record.tenantScopeSealSha256,
    tenantExecutionDigestSha256,
    artifact,
    cpuKernelRan: true,
    liveCpuMs,
  };
}

// ---------------------------------------------------------------------------
// Canonical multi-tenant evaluation
// ---------------------------------------------------------------------------

export interface TenantExecutionSummary {
  readonly tenantId: string;
  readonly workloadClass: WorkloadClassId;
  readonly visibility: ArtifactVisibility | null;
  readonly decision: TenantExecutionDecision;
  readonly stored: boolean;
  readonly requestedIterations: number | null;
  readonly stateSignatureSha256: string | null;
  readonly artifactDigestSha256: string | null;
  readonly tenantScopeSealSha256: string | null;
  readonly tenantExecutionDigestSha256: string | null;
  readonly finalJ: number | null;
  readonly exactnessVerified: boolean | null;
}

export interface TenantLookupSummary {
  readonly probe: string;
  readonly requesterTenantId: string;
  readonly ownerTenantId: string;
  readonly workloadClass: WorkloadClassId;
  readonly stateSignatureSha256: string;
  readonly requesterOptedInPublicCatalog: boolean;
  readonly decision: TenantLookupDecision;
  readonly artifactReturned: boolean;
  readonly tenantScopeSealSha256: string | null;
}

export interface GuardrailProbeSummary {
  readonly probe: string;
  readonly tenantId: string;
  readonly workloadClass: WorkloadClassId;
  readonly decision: TenantExecutionDecision;
  readonly stored: boolean;
  readonly cpuKernelRan: boolean;
}

export interface MultiTenantIsolationManifest {
  readonly schemaVersion: "m259-multi-tenant-isolation-manifest-v1";
  readonly contract: typeof M259_CONTRACT;
  readonly milestone: "M259";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: "SCHEDULER_TENANCY_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly upstream: { readonly m253HarnessManifestSha256: string };
  readonly tenants: readonly TenantQuotaEnvelope[];
  readonly executions: readonly TenantExecutionSummary[];
  readonly lookups: readonly TenantLookupSummary[];
  readonly guardrailProbes: readonly GuardrailProbeSummary[];
  readonly isolationPolicy: {
    readonly crossTenantPrivateReadsFailClosed: true;
    readonly publicCatalogRequiresRequesterOptIn: true;
    readonly scopeSealVerifiedOnEveryAllowedRead: true;
    readonly quotaChecksBeforeKernel: readonly ["REJECTED_INVALID_TENANT", "REJECTED_ITERATION_QUOTA", "REJECTED_MEMORY_QUOTA"];
    readonly rejectedArtifactsStored: false;
  };
  readonly summary: {
    readonly executionsWithinQuota: number;
    readonly ownerReadsAllowed: number;
    readonly crossTenantPrivateDenied: number;
    readonly publicCatalogOptInAllowed: number;
    readonly publicCatalogOptOutDenied: number;
    readonly guardrailRejections: number;
    readonly storedRecords: number;
    readonly leakedCrossTenantArtifacts: number;
  };
  readonly virtualSiliconEvidence: VirtualSiliconEvidencePosture;
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: typeof M259_CANONICAL_ANCHORS;
  readonly honestyFooter: string;
  readonly isolationManifestSha256: string;
  readonly liveCpuSummaryMs: {
    readonly substrate: "CPU_LIVE";
    readonly cpuRuns: number;
    readonly totalMs: number;
    readonly note: string;
  };
}

export interface MultiTenantIsolationEvaluation {
  readonly manifest: MultiTenantIsolationManifest;
  readonly store: TenantArtifactStore;
}

function summarizeExecution(r: TenantExecutionResult): TenantExecutionSummary {
  return {
    tenantId: r.tenantId,
    workloadClass: r.workloadClass,
    visibility: r.visibility,
    decision: r.decision,
    stored: r.stored,
    requestedIterations: r.requestedIterations,
    stateSignatureSha256: r.stateSignatureSha256,
    artifactDigestSha256: r.artifactDigestSha256,
    tenantScopeSealSha256: r.tenantScopeSealSha256,
    tenantExecutionDigestSha256: r.tenantExecutionDigestSha256,
    finalJ: r.finalJ,
    exactnessVerified: r.exactnessVerified,
  };
}

export function canonicalTenantEnvelopes(): { readonly alpha: TenantQuotaEnvelope; readonly beta: TenantQuotaEnvelope } {
  return {
    alpha: createTenantQuotaEnvelope({
      tenantId: M259_TENANT_ALPHA,
      maxIterationsPerRun: 8,
      maxCostBudgetUnits: 1_000_000,
      maxMemoryFootprintBytes: 1_073_741_824,
      allowSharedPublicCatalog: true,
    }),
    beta: createTenantQuotaEnvelope({
      tenantId: M259_TENANT_BETA,
      maxIterationsPerRun: 6,
      maxCostBudgetUnits: 500_000,
      maxMemoryFootprintBytes: 1_073_741_824,
      allowSharedPublicCatalog: false,
    }),
  };
}

export function runMultiTenantIsolationEvaluation(): MultiTenantIsolationEvaluation {
  const t0 = performance.now();
  const harness = runProductionExecutionHarness();
  const store = createTenantArtifactStore();
  const { alpha, beta } = canonicalTenantEnvelopes();
  const betaOptIn = createTenantQuotaEnvelope({ ...beta, tenantId: beta.tenantId, allowSharedPublicCatalog: true });
  const alphaOptOut = createTenantQuotaEnvelope({ ...alpha, tenantId: alpha.tenantId, allowSharedPublicCatalog: false });

  let cpuRuns = harness.artifacts.length;
  const executions: TenantExecutionSummary[] = [];
  const signatures = new Map<WorkloadClassId, string>();

  for (const cls of WORKLOAD_CLASSES) {
    const r = executeInTenantEnvelope(store, alpha, cls, { visibility: "PRIVATE_TENANT" });
    if (r.cpuKernelRan) cpuRuns += 1;
    if (r.stateSignatureSha256) signatures.set(cls, r.stateSignatureSha256);
    executions.push(summarizeExecution(r));
  }
  for (const cls of WORKLOAD_CLASSES) {
    const r = executeInTenantEnvelope(store, beta, cls, { visibility: "PRIVATE_TENANT" });
    if (r.cpuKernelRan) cpuRuns += 1;
    executions.push(summarizeExecution(r));
  }
  // Alpha opts in to publish its matrix-mult artifact to the shared verified public catalog.
  {
    const r = executeInTenantEnvelope(store, alpha, "matrix-mult", { visibility: "PUBLIC_VERIFIED_CATALOG" });
    if (r.cpuKernelRan) cpuRuns += 1;
    executions.push(summarizeExecution(r));
  }

  const lookups: TenantLookupSummary[] = [];
  const probe = (
    name: string,
    requester: TenantQuotaEnvelope,
    owner: string,
    cls: WorkloadClassId,
  ): void => {
    const sig = signatures.get(cls) ?? workloadStateSignatureSha256(CANONICAL_WORKLOAD_STATES_11D[cls]);
    const res = lookupTenantScopedArtifact(store, requester, owner, sig);
    lookups.push({
      probe: name,
      requesterTenantId: requester.tenantId,
      ownerTenantId: owner,
      workloadClass: cls,
      stateSignatureSha256: sig,
      requesterOptedInPublicCatalog: requester.allowSharedPublicCatalog,
      decision: res.decision,
      artifactReturned: res.artifact !== null,
      tenantScopeSealSha256: res.tenantScopeSealSha256,
    });
  };

  for (const cls of WORKLOAD_CLASSES) probe("OWNER_ALPHA", alpha, alpha.tenantId, cls);
  for (const cls of WORKLOAD_CLASSES) probe("OWNER_BETA", beta, beta.tenantId, cls);
  // Cross-tenant private reads (memory-hierarchy, interconnect, llm are private-only for both tenants).
  for (const cls of ["memory-hierarchy", "interconnect-network", "llm-inference-runtime"] as const) {
    probe("BETA_READS_ALPHA_PRIVATE", betaOptIn, alpha.tenantId, cls);
    probe("ALPHA_READS_BETA_PRIVATE", alpha, beta.tenantId, cls);
  }
  // matrix-mult: alpha also published PUBLIC_VERIFIED_CATALOG; beta private matrix-mult stays private.
  probe("BETA_READS_ALPHA_PUBLIC_OPT_IN", betaOptIn, alpha.tenantId, "matrix-mult");
  probe("BETA_READS_ALPHA_PUBLIC_OPT_OUT", beta, alpha.tenantId, "matrix-mult");
  probe("ALPHA_READS_BETA_PRIVATE_MATRIX", alpha, beta.tenantId, "matrix-mult");
  probe("ALPHA_OPTOUT_READS_OWN", alphaOptOut, alpha.tenantId, "matrix-mult");

  const guardrailProbes: GuardrailProbeSummary[] = [];
  const guard = (name: string, envelope: TenantQuotaEnvelope, cls: WorkloadClassId, options: TenantExecutionOptions): void => {
    const before = tenantArtifactStoreSize(store);
    const r = executeInTenantEnvelope(store, envelope, cls, options);
    if (r.cpuKernelRan) cpuRuns += 1;
    const after = tenantArtifactStoreSize(store);
    guardrailProbes.push({
      probe: name,
      tenantId: r.tenantId,
      workloadClass: cls,
      decision: r.decision,
      stored: r.stored || after !== before,
      cpuKernelRan: r.cpuKernelRan,
    });
  };
  guard("ITERATION_CAP", alpha, "matrix-mult", { iterations: 9 });
  guard(
    "MEMORY_CAP",
    createTenantQuotaEnvelope({ tenantId: M259_TENANT_BETA, maxMemoryFootprintBytes: 100_000_000 }),
    "memory-hierarchy",
    {},
  );
  guard(
    "COST_BUDGET_CAP",
    createTenantQuotaEnvelope({ tenantId: M259_TENANT_ALPHA, maxCostBudgetUnits: 1000 }),
    "interconnect-network",
    {},
  );
  for (const bad of ["", "*", "../root", "UPPER"]) {
    const malformed = {
      tenantId: bad,
      maxIterationsPerRun: 8,
      maxCostBudgetUnits: 1_000_000,
      maxMemoryFootprintBytes: 1_073_741_824,
      allowSharedPublicCatalog: true,
      isolatedArtifactNamespace: tenantNamespace(bad),
    } as TenantQuotaEnvelope;
    guard("MALFORMED_TENANT_ID", malformed, "llm-inference-runtime", {});
  }

  const summary = {
    executionsWithinQuota: executions.filter((e) => e.decision === "EXECUTED_WITHIN_QUOTA").length,
    ownerReadsAllowed: lookups.filter((l) => l.decision === "ALLOWED_OWNER_TENANT" && l.artifactReturned).length,
    crossTenantPrivateDenied: lookups.filter((l) => l.decision === "DENIED_CROSS_TENANT_ISOLATION" && !l.artifactReturned).length,
    publicCatalogOptInAllowed: lookups.filter((l) => l.decision === "ALLOWED_OPT_IN_PUBLIC_CATALOG" && l.artifactReturned).length,
    publicCatalogOptOutDenied: lookups.filter((l) => l.decision === "DENIED_PUBLIC_CATALOG_OPT_OUT" && !l.artifactReturned).length,
    guardrailRejections: guardrailProbes.filter((g) => g.decision !== "EXECUTED_WITHIN_QUOTA" && !g.stored).length,
    storedRecords: tenantArtifactStoreSize(store),
    leakedCrossTenantArtifacts: lookups.filter(
      (l) => l.requesterTenantId !== l.ownerTenantId && l.artifactReturned && l.decision !== "ALLOWED_OPT_IN_PUBLIC_CATALOG",
    ).length,
  };

  const hashedPayload = {
    schemaVersion: M259_MANIFEST_SCHEMA,
    contract: M259_CONTRACT,
    milestone: M259_MILESTONE,
    firstVertical: M259_FIRST_VERTICAL,
    plane: "SCHEDULER_TENANCY_PLANE" as const,
    substrate: "CPU_LIVE" as const,
    upstream: { m253HarnessManifestSha256: harness.harnessManifestSha256 },
    tenants: [alpha, beta],
    executions,
    lookups,
    guardrailProbes,
    isolationPolicy: {
      crossTenantPrivateReadsFailClosed: true as const,
      publicCatalogRequiresRequesterOptIn: true as const,
      scopeSealVerifiedOnEveryAllowedRead: true as const,
      quotaChecksBeforeKernel: ["REJECTED_INVALID_TENANT", "REJECTED_ITERATION_QUOTA", "REJECTED_MEMORY_QUOTA"] as const,
      rejectedArtifactsStored: false as const,
    },
    summary,
    virtualSiliconEvidence: M259_VIRTUAL_SILICON_EVIDENCE,
    commercialPosture: M259_COMMERCIAL_POSTURE,
    canonicalAnchors: M259_CANONICAL_ANCHORS,
    honestyFooter: M259_HONESTY_FOOTER,
  };

  const manifest: MultiTenantIsolationManifest = {
    ...hashedPayload,
    isolationManifestSha256: hashOf(hashedPayload),
    liveCpuSummaryMs: {
      substrate: "CPU_LIVE",
      cpuRuns,
      totalMs: performance.now() - t0,
      note: "Live host CPU wall-clock telemetry; excluded from isolationManifestSha256.",
    },
  };
  return { manifest, store };
}
