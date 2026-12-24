/**
 * M280 - Proprietary Artifact Catalog & Tenant-Safe Exchange Protocol
 * (aethel.compute-loop.artifact-catalog-exchange/1). PR 13 of 20 in the
 * M268-M287 sequential rollout for the Compute/Silicon first vertical.
 *
 * Turns verified CPU_LIVE optimization artifacts into a proprietary,
 * tenant-safe compounding catalog with two tiers:
 *
 *   1. Tenant-Private Catalog: every verified artifact stays scoped to its
 *      owner tenant (tenant-alpha-compute, tenant-beta-silicon) inside the
 *      live M259 tenant-scoped store. Private reads are decided by the live
 *      M259 lookupTenantScopedArtifact boundary: owner reads are granted,
 *      cross-tenant private reads fail closed with zero artifact leakage.
 *
 *   2. Structural Exchange Catalog: anonymized structural optimization
 *      templates, one per canonical Compute/Silicon class. Each template keeps
 *      only the M270 11D structural fingerprint and verified cryptographic
 *      provenance digests (M253 artifact digest, M257 registry record seal,
 *      M274 compacted provenance DAG node seal and root seal). A structural
 *      scrubber proves that no tenant id, private scope token, private seal or
 *      raw private payload field survives. Templates are warm-start
 *      candidates only: the consuming tenant must re-verify on CPU_LIVE
 *      against its own workload before an improvement can be claimed.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and can never override the CPU gate.
 * Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. The physical board
 * remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  buildCanonicalArtifactRegistry,
  lookupByWorkloadClass,
} from "../production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../production-execution/cross-workbench-reuse";
import {
  M259_TENANT_ALPHA,
  M259_TENANT_BETA,
  canonicalTenantEnvelopes,
  isValidTenantId,
  lookupTenantScopedArtifact,
  runMultiTenantIsolationEvaluation,
  tenantNamespace,
  verifyTenantScopedRecord,
  type TenantArtifactStore,
  type TenantLookupDecision,
  type TenantQuotaEnvelope,
  type TenantScopedArtifactRecord,
} from "../production-execution/multi-tenant-isolation";
import {
  STRUCTURAL_DIMENSIONS,
  buildWorkloadFingerprintingManifest,
  loadVerifiedWarmStartArtifacts,
  validateStructuralVector,
  verifyWorkloadFingerprintingManifestSeal,
  type StructuralVector11D,
} from "../self-advancement/workload-fingerprinting-kernel";
import {
  runArtifactProvenanceDagEvaluation,
  verifyProvenanceDagManifestSeal,
  verifyProvenanceLineage,
  type ProvenanceNode,
} from "../self-advancement/artifact-provenance-dag";

export const M280_CONTRACT = "aethel.compute-loop.artifact-catalog-exchange/1" as const;
export const M280_MILESTONE = "M280" as const;
export const M280_SCHEMA_VERSION = "m280-artifact-catalog-exchange-manifest-v1" as const;
export const M280_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M280_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M280_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const M280_CATALOG_TENANTS: readonly string[] = Object.freeze([M259_TENANT_ALPHA, M259_TENANT_BETA]);

export interface ArtifactCatalogHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export const M280_HONESTY_POSTURE: ArtifactCatalogHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
});

const HEX64 = /^[0-9a-f]{64}$/;

function isHex64(v: unknown): v is string {
  return typeof v === "string" && HEX64.test(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isWorkloadClass(v: unknown): v is WorkloadClass {
  return typeof v === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

function flipHex(h: string): string {
  const last = h.slice(-1);
  return h.slice(0, -1) + (last === "0" ? "1" : "0");
}

// ---------------------------------------------------------------------------
// Upstream context (live origin/main builders)
// ---------------------------------------------------------------------------

export interface ArtifactCatalogUpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m257RegistryManifestSha256: string;
  readonly m257SnapshotDigestSha256: string;
  readonly m258ReuseManifestSha256: string;
  readonly m259IsolationManifestSha256: string;
  readonly m270FingerprintManifestSha256: string;
  readonly m270ManifestSealVerified: boolean;
  readonly m274ProvenanceDagManifestSha256: string;
  readonly m274ManifestSealVerified: boolean;
  readonly m274CompactedDagRootSealSha256: string;
  readonly m274CompactedLineageVerified: boolean;
  readonly upstreamM253AnchorsConsistent: boolean;
  readonly m259LeakedCrossTenantArtifacts: number;
}

interface UpstreamContext {
  readonly anchors: ArtifactCatalogUpstreamAnchors;
  readonly store: TenantArtifactStore;
  readonly envelopes: Readonly<Record<string, TenantQuotaEnvelope>>;
  readonly registryRecords: ReadonlyMap<WorkloadClass, { readonly recordSealSha256: string; readonly artifactDigestSha256: string; readonly stateSignatureSha256: string }>;
  readonly fingerprints: ReadonlyMap<WorkloadClass, { readonly structuralVector11D: StructuralVector11D; readonly fingerprintSha256: string; readonly artifactDigestSha256: string }>;
  readonly compactedNodes: ReadonlyMap<string, ProvenanceNode>;
  readonly compactedDagRootSealSha256: string;
}

function loadUpstreamContext(): UpstreamContext {
  const harness = runProductionExecutionHarness();
  const registry = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation().manifest;
  const isolation = runMultiTenantIsolationEvaluation();
  const fingerprint = buildWorkloadFingerprintingManifest();
  const provenance = runArtifactProvenanceDagEvaluation();
  const compactedCheck = verifyProvenanceLineage(provenance.compactedDag);

  const registryRecords = new Map<WorkloadClass, { recordSealSha256: string; artifactDigestSha256: string; stateSignatureSha256: string }>();
  for (const cls of WORKLOAD_CLASSES) {
    const recs = lookupByWorkloadClass(registry.registry, cls);
    if (recs.length !== 1) throw new Error("M257 registry expected exactly one record for " + cls);
    registryRecords.set(cls, {
      recordSealSha256: recs[0].recordSealSha256,
      artifactDigestSha256: recs[0].artifactDigestSha256,
      stateSignatureSha256: recs[0].stateSignatureSha256,
    });
  }

  const fingerprints = new Map<WorkloadClass, { structuralVector11D: StructuralVector11D; fingerprintSha256: string; artifactDigestSha256: string }>();
  for (const a of loadVerifiedWarmStartArtifacts()) {
    if (!a.sealVerified) throw new Error("M270 warm-start artifact seal unverified for " + a.workloadClass);
    fingerprints.set(a.workloadClass, {
      structuralVector11D: a.structuralVector11D,
      fingerprintSha256: a.fingerprintSha256,
      artifactDigestSha256: a.artifactDigestSha256,
    });
  }

  const compactedNodes = new Map<string, ProvenanceNode>();
  for (const n of provenance.compactedDag.nodes) compactedNodes.set(n.nodeId, n);

  const { alpha, beta } = canonicalTenantEnvelopes();
  const m253 = harness.harnessManifestSha256;
  const anchors: ArtifactCatalogUpstreamAnchors = {
    m253HarnessManifestSha256: m253,
    m257RegistryManifestSha256: registry.manifest.registryManifestSha256,
    m257SnapshotDigestSha256: registry.snapshot.snapshotDigestSha256,
    m258ReuseManifestSha256: reuse.reuseManifestSha256,
    m259IsolationManifestSha256: isolation.manifest.isolationManifestSha256,
    m270FingerprintManifestSha256: fingerprint.fingerprintManifestSha256,
    m270ManifestSealVerified: verifyWorkloadFingerprintingManifestSeal(fingerprint),
    m274ProvenanceDagManifestSha256: provenance.manifest.provenanceDagManifestSha256,
    m274ManifestSealVerified: verifyProvenanceDagManifestSeal(provenance.manifest),
    m274CompactedDagRootSealSha256: provenance.manifest.compactedDag.dagRootSealSha256,
    m274CompactedLineageVerified: compactedCheck.verified,
    upstreamM253AnchorsConsistent:
      registry.manifest.upstream.m253HarnessManifestSha256 === m253 &&
      isolation.manifest.upstream.m253HarnessManifestSha256 === m253 &&
      provenance.manifest.upstreamAnchors.m253HarnessManifestSha256 === m253 &&
      provenance.manifest.upstreamAnchors.m257RegistryManifestSha256 === registry.manifest.registryManifestSha256 &&
      provenance.manifest.upstreamAnchors.m258ReuseManifestSha256 === reuse.reuseManifestSha256,
    m259LeakedCrossTenantArtifacts: isolation.manifest.summary.leakedCrossTenantArtifacts,
  };

  return {
    anchors,
    store: isolation.store,
    envelopes: { [alpha.tenantId]: alpha, [beta.tenantId]: beta },
    registryRecords,
    fingerprints,
    compactedNodes,
    compactedDagRootSealSha256: provenance.manifest.compactedDag.dagRootSealSha256,
  };
}

// ---------------------------------------------------------------------------
// Catalog entries
// ---------------------------------------------------------------------------

export interface TenantPrivateCatalogEntry {
  readonly catalogEntryId: string;
  readonly scope: "TENANT_PRIVATE";
  readonly ownerTenantId: string;
  readonly ownerNamespace: string;
  readonly visibility: "PRIVATE_TENANT";
  readonly workloadClass: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly artifactDigestSha256: string;
  readonly tenantScopeSealSha256: string;
  readonly m259RecordVerified: boolean;
  readonly privateEntrySealSha256: string;
}

export interface StructuralExchangeProvenance {
  readonly m253ArtifactDigestSha256: string;
  readonly m257RegistryRecordSealSha256: string;
  readonly m257SnapshotDigestSha256: string;
  readonly m270FingerprintSha256: string;
  readonly m274CompactedNodeId: string;
  readonly m274CompactedNodeSealSha256: string;
  readonly m274CompactedDagRootSealSha256: string;
  readonly provenanceAnchorSha256: string;
}

export interface StructuralExchangeEntry {
  readonly exchangeEntryId: string;
  readonly scope: "ANONYMIZED_STRUCTURAL_EXCHANGE";
  readonly workloadClass: WorkloadClass;
  readonly structuralVector11D: StructuralVector11D;
  readonly provenance: StructuralExchangeProvenance;
  readonly requiresConsumerCpuLiveReverification: true;
  readonly candidateOnly: true;
  readonly claimedTransferLift: null;
  readonly substrate: "CPU_LIVE";
  readonly exchangeEntrySealSha256: string;
}

export function privateCatalogEntryId(ownerTenantId: string, workloadClass: WorkloadClass): string {
  return "private:" + ownerTenantId + ":" + workloadClass;
}

export function structuralExchangeEntryId(workloadClass: WorkloadClass): string {
  return "structural-exchange:" + workloadClass;
}

function sealPrivateEntry(e: Omit<TenantPrivateCatalogEntry, "privateEntrySealSha256">): string {
  return hashOf({ schema: "m280-tenant-private-catalog-entry-v1", ...e });
}

function sealExchangeEntry(e: Omit<StructuralExchangeEntry, "exchangeEntrySealSha256">): string {
  return hashOf({ schema: "m280-structural-exchange-entry-v1", ...e });
}

export function computeProvenanceAnchorSha256(p: Omit<StructuralExchangeProvenance, "provenanceAnchorSha256">): string {
  return hashOf({ schema: "m280-structural-exchange-provenance-v1", ...p });
}

export function verifyPrivateEntrySeal(e: TenantPrivateCatalogEntry): boolean {
  const { privateEntrySealSha256, ...rest } = e;
  return sealPrivateEntry(rest) === privateEntrySealSha256;
}

export function verifyExchangeEntrySeal(e: StructuralExchangeEntry): boolean {
  const { exchangeEntrySealSha256, ...rest } = e;
  if (sealExchangeEntry(rest) !== exchangeEntrySealSha256) return false;
  const { provenanceAnchorSha256, ...prov } = e.provenance;
  return computeProvenanceAnchorSha256(prov) === provenanceAnchorSha256;
}

// ---------------------------------------------------------------------------
// Structural scrubber (zero-leakage proof for exchange entries)
// ---------------------------------------------------------------------------

const ALLOWED_EXCHANGE_KEYS: ReadonlySet<string> = new Set([
  "exchangeEntryId",
  "scope",
  "workloadClass",
  "structuralVector11D",
  ...STRUCTURAL_DIMENSIONS,
  "provenance",
  "m253ArtifactDigestSha256",
  "m257RegistryRecordSealSha256",
  "m257SnapshotDigestSha256",
  "m270FingerprintSha256",
  "m274CompactedNodeId",
  "m274CompactedNodeSealSha256",
  "m274CompactedDagRootSealSha256",
  "provenanceAnchorSha256",
  "requiresConsumerCpuLiveReverification",
  "candidateOnly",
  "claimedTransferLift",
  "substrate",
  "exchangeEntrySealSha256",
]);

/** Field names that belong to tenant-private scope or raw private payloads. */
export const PRIVATE_PAYLOAD_FIELD_NAMES: readonly string[] = Object.freeze([
  "ownerTenantId",
  "tenantId",
  "requesterTenantId",
  "ownerNamespace",
  "isolatedArtifactNamespace",
  "tenantScopeSealSha256",
  "privateEntrySealSha256",
  "privatePayload",
  "rawPayload",
  "rawInput",
  "artifact",
  "normalizedState11D",
  "baselinePlan",
  "acceptedPlan",
  "stepTrace",
  "liveCpuRunSummary",
  "secret",
  "apiKey",
  "credential",
  "customerPayload",
]);

const PRIVATE_SCOPE_TOKENS: readonly string[] = Object.freeze([
  "tenant:",
  "PRIVATE_TENANT",
  "tenantScope",
  "ownerTenant",
  "private-entry",
  "private:",
]);

export interface ScrubFinding {
  readonly path: string;
  readonly kind: "TENANT_IDENTIFIER" | "PRIVATE_SCOPE_TOKEN" | "PRIVATE_PAYLOAD_FIELD" | "DISALLOWED_FIELD" | "PRIVATE_SEAL_VALUE";
}

export interface ScrubResult {
  readonly clean: boolean;
  readonly findings: readonly ScrubFinding[];
}

export interface ScrubContext {
  readonly tenantIds: readonly string[];
  /** Private seal values (tenant scope seals, private entry seals) that must never appear. */
  readonly privateSealValues: readonly string[];
  /** When true, every key must be on the exchange allow-list (used for exchange entries). */
  readonly enforceAllowList: boolean;
}

/** Recursively scans a candidate for tenant identifiers, private scope tokens, private payload fields and private seals. */
export function scrubForTenantLeakage(candidate: unknown, ctx: ScrubContext): ScrubResult {
  const findings: ScrubFinding[] = [];
  const tenantNeedles = ctx.tenantIds.flatMap((t) => [t.toLowerCase(), tenantNamespace(t).toLowerCase()]);
  const privateSeals = new Set(ctx.privateSealValues);
  const walk = (v: unknown, p: string): void => {
    if (typeof v === "string") {
      const lower = v.toLowerCase();
      if (tenantNeedles.some((n) => lower.includes(n))) findings.push({ path: p, kind: "TENANT_IDENTIFIER" });
      if (PRIVATE_SCOPE_TOKENS.some((t) => v.includes(t))) findings.push({ path: p, kind: "PRIVATE_SCOPE_TOKEN" });
      if (privateSeals.has(v)) findings.push({ path: p, kind: "PRIVATE_SEAL_VALUE" });
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, p + "[" + i + "]"));
      return;
    }
    if (isRecord(v)) {
      for (const k of Object.keys(v)) {
        const kp = p === "" ? k : p + "." + k;
        if (PRIVATE_PAYLOAD_FIELD_NAMES.includes(k)) findings.push({ path: kp, kind: "PRIVATE_PAYLOAD_FIELD" });
        else if (ctx.enforceAllowList && !ALLOWED_EXCHANGE_KEYS.has(k)) findings.push({ path: kp, kind: "DISALLOWED_FIELD" });
        if (tenantNeedles.some((n) => k.toLowerCase().includes(n))) findings.push({ path: kp, kind: "TENANT_IDENTIFIER" });
        walk(v[k], kp);
      }
    }
  };
  walk(candidate, "");
  return { clean: findings.length === 0, findings };
}

// ---------------------------------------------------------------------------
// Catalog build
// ---------------------------------------------------------------------------

export interface ArtifactCatalog {
  readonly privateEntries: readonly TenantPrivateCatalogEntry[];
  readonly exchangeEntries: readonly StructuralExchangeEntry[];
  readonly upstreamAnchors: ArtifactCatalogUpstreamAnchors;
}

export interface ArtifactCatalogBuild extends ArtifactCatalog {
  readonly store: TenantArtifactStore;
  readonly envelopes: Readonly<Record<string, TenantQuotaEnvelope>>;
}

function findPrivateRecord(
  store: TenantArtifactStore,
  ownerTenantId: string,
  workloadClass: WorkloadClass,
): TenantScopedArtifactRecord | null {
  for (const rec of store.records.values()) {
    if (rec.ownerTenantId === ownerTenantId && rec.visibility === "PRIVATE_TENANT" && rec.workloadClass === workloadClass) {
      return rec;
    }
  }
  return null;
}

export function buildArtifactCatalogExchange(): ArtifactCatalogBuild {
  const ctx = loadUpstreamContext();
  const privateEntries: TenantPrivateCatalogEntry[] = [];
  for (const tenant of M280_CATALOG_TENANTS) {
    for (const cls of WORKLOAD_CLASSES) {
      const rec = findPrivateRecord(ctx.store, tenant, cls);
      if (!rec) throw new Error("missing M259 private record for " + tenant + " / " + cls);
      const body = {
        catalogEntryId: privateCatalogEntryId(tenant, cls),
        scope: "TENANT_PRIVATE" as const,
        ownerTenantId: rec.ownerTenantId,
        ownerNamespace: rec.ownerNamespace,
        visibility: "PRIVATE_TENANT" as const,
        workloadClass: cls,
        stateSignatureSha256: rec.stateSignatureSha256,
        artifactDigestSha256: rec.artifactDigestSha256,
        tenantScopeSealSha256: rec.tenantScopeSealSha256,
        m259RecordVerified: verifyTenantScopedRecord(rec),
      };
      privateEntries.push(Object.freeze({ ...body, privateEntrySealSha256: sealPrivateEntry(body) }));
    }
  }

  const exchangeEntries: StructuralExchangeEntry[] = [];
  for (const cls of WORKLOAD_CLASSES) {
    const fp = ctx.fingerprints.get(cls);
    const reg = ctx.registryRecords.get(cls);
    const nodeId = "m253:artifact:" + cls;
    const node = ctx.compactedNodes.get(nodeId);
    if (!fp || !reg || !node) throw new Error("missing provenance anchor for " + cls);
    if (fp.artifactDigestSha256 !== reg.artifactDigestSha256 || node.payloadDigestSha256 !== reg.artifactDigestSha256) {
      throw new Error("artifact digest disagreement across M253/M257/M270/M274 for " + cls);
    }
    if (!validateStructuralVector(fp.structuralVector11D).valid) throw new Error("invalid M270 vector for " + cls);
    const provBody = {
      m253ArtifactDigestSha256: reg.artifactDigestSha256,
      m257RegistryRecordSealSha256: reg.recordSealSha256,
      m257SnapshotDigestSha256: ctx.anchors.m257SnapshotDigestSha256,
      m270FingerprintSha256: fp.fingerprintSha256,
      m274CompactedNodeId: nodeId,
      m274CompactedNodeSealSha256: node.nodeSealSha256,
      m274CompactedDagRootSealSha256: ctx.compactedDagRootSealSha256,
    };
    const body = {
      exchangeEntryId: structuralExchangeEntryId(cls),
      scope: "ANONYMIZED_STRUCTURAL_EXCHANGE" as const,
      workloadClass: cls,
      structuralVector11D: fp.structuralVector11D,
      provenance: Object.freeze({ ...provBody, provenanceAnchorSha256: computeProvenanceAnchorSha256(provBody) }),
      requiresConsumerCpuLiveReverification: true as const,
      candidateOnly: true as const,
      claimedTransferLift: null,
      substrate: "CPU_LIVE" as const,
    };
    exchangeEntries.push(Object.freeze({ ...body, exchangeEntrySealSha256: sealExchangeEntry(body) }));
  }

  return {
    privateEntries: Object.freeze(privateEntries),
    exchangeEntries: Object.freeze(exchangeEntries),
    upstreamAnchors: ctx.anchors,
    store: ctx.store,
    envelopes: ctx.envelopes,
  };
}

function scrubContextFor(build: ArtifactCatalog, enforceAllowList: boolean): ScrubContext {
  return {
    tenantIds: M280_CATALOG_TENANTS,
    privateSealValues: build.privateEntries.flatMap((e) => [e.tenantScopeSealSha256, e.privateEntrySealSha256]),
    enforceAllowList,
  };
}

// ---------------------------------------------------------------------------
// Tenant-safe exchange request evaluator
// ---------------------------------------------------------------------------

export type CatalogRequestKind =
  | "PRIVATE_LOOKUP"
  | "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP"
  | "PUBLISH_STRUCTURAL_EXCHANGE";

export interface CatalogArtifactRequest {
  readonly requesterTenantId: string;
  readonly kind: CatalogRequestKind;
  readonly catalogEntryId?: string;
  /** Optional provenance digest presented by the caller; must equal the recorded digest when present. */
  readonly presentedProvenanceDigestSha256?: string;
  /** Publication candidate (PUBLISH_STRUCTURAL_EXCHANGE only). */
  readonly publicationCandidate?: unknown;
  readonly claimsMeasuredSavings?: boolean;
  readonly requestsCpuGateOverride?: boolean;
}

export type CatalogRequestDecision =
  | "GRANTED_PRIVATE_SAME_TENANT"
  | "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE"
  | "PUBLISHED_ANONYMIZED_STRUCTURAL_TEMPLATE"
  | "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY"
  | "DENIED_UNVERIFIED_PROVENANCE"
  | "DENIED_UNKNOWN_ARTIFACT"
  | "DENIED_TENANT_LEAKAGE_DETECTED"
  | "DENIED_MEASURED_SAVINGS_CLAIM"
  | "DENIED_CPU_GATE_OVERRIDE_FORBIDDEN"
  | "DENIED_INVALID_REQUESTER"
  | "DENIED_INVALID_REQUEST";

export interface CatalogRequestResult {
  readonly decision: CatalogRequestDecision;
  readonly granted: boolean;
  readonly requesterTenantId: string;
  readonly kind: string;
  readonly catalogEntryId: string | null;
  readonly workloadClass: WorkloadClass | null;
  /** Live M259 decision observed for private lookups (null otherwise). */
  readonly m259LookupDecision: TenantLookupDecision | null;
  /** Owner tenant is disclosed only to the owner itself. */
  readonly ownerTenantIdDisclosed: string | null;
  readonly privateArtifactDigestSha256: string | null;
  readonly exchangeEntry: StructuralExchangeEntry | null;
  readonly requiresConsumerCpuLiveReverification: boolean | null;
  readonly claimedTransferLift: null;
  readonly scrubFindings: readonly ScrubFinding[];
  readonly reason: string;
}

function deny(
  decision: CatalogRequestDecision,
  req: { requesterTenantId?: unknown; kind?: unknown; catalogEntryId?: unknown },
  reason: string,
  extra: Partial<CatalogRequestResult> = {},
): CatalogRequestResult {
  return {
    decision,
    granted: false,
    requesterTenantId: typeof req.requesterTenantId === "string" ? req.requesterTenantId : "",
    kind: typeof req.kind === "string" ? req.kind : "",
    catalogEntryId: typeof req.catalogEntryId === "string" ? req.catalogEntryId : null,
    workloadClass: null,
    m259LookupDecision: null,
    ownerTenantIdDisclosed: null,
    privateArtifactDigestSha256: null,
    exchangeEntry: null,
    requiresConsumerCpuLiveReverification: null,
    claimedTransferLift: null,
    scrubFindings: [],
    reason,
    ...extra,
  };
}

/**
 * Evaluates one catalog request against a built catalog. Fail-closed on every
 * honesty breach, invalid requester, unknown entry, tampered provenance and
 * tenant leakage.
 */
export function requestCatalogArtifact(build: ArtifactCatalogBuild, request: unknown): CatalogRequestResult {
  if (!isRecord(request)) return deny("DENIED_INVALID_REQUEST", {}, "request is not an object");
  const req = request as Partial<CatalogArtifactRequest> & Record<string, unknown>;
  const base = { requesterTenantId: req.requesterTenantId, kind: req.kind, catalogEntryId: req.catalogEntryId };

  if (req.claimsMeasuredSavings === true || req.customerSavingsStatus === "MEASURED" || req.claimedAchievedSavings === true) {
    return deny("DENIED_MEASURED_SAVINGS_CLAIM", base, "customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  if (req.requestsCpuGateOverride === true || req.canOverrideCpuGate === true) {
    return deny("DENIED_CPU_GATE_OVERRIDE_FORBIDDEN", base, "Virtual Silicon and catalog evidence can never override the CPU gate");
  }
  if (!isValidTenantId(req.requesterTenantId)) return deny("DENIED_INVALID_REQUESTER", base, "requester tenant id invalid");
  const requester = req.requesterTenantId;
  const envelope = build.envelopes[requester];
  if (!envelope) return deny("DENIED_INVALID_REQUESTER", base, "requester tenant is not a catalog tenant");

  if (req.kind === "PRIVATE_LOOKUP") {
    if (typeof req.catalogEntryId !== "string") return deny("DENIED_INVALID_REQUEST", base, "catalogEntryId required");
    const entry = build.privateEntries.find((e) => e.catalogEntryId === req.catalogEntryId);
    if (!entry) return deny("DENIED_UNKNOWN_ARTIFACT", base, "no private catalog entry with this id");
    if (!verifyPrivateEntrySeal(entry) || !entry.m259RecordVerified) {
      return deny("DENIED_UNVERIFIED_PROVENANCE", base, "private entry seal failed verification", { workloadClass: entry.workloadClass });
    }
    if (req.presentedProvenanceDigestSha256 !== undefined && req.presentedProvenanceDigestSha256 !== entry.artifactDigestSha256) {
      return deny("DENIED_UNVERIFIED_PROVENANCE", base, "presented provenance digest does not match the recorded M253 artifact digest", {
        workloadClass: entry.workloadClass,
      });
    }
    const m259 = lookupTenantScopedArtifact(build.store, envelope, entry.ownerTenantId, entry.stateSignatureSha256);
    if (requester === entry.ownerTenantId) {
      if (m259.decision !== "ALLOWED_OWNER_TENANT" || m259.artifact === null || m259.artifactDigestSha256 !== entry.artifactDigestSha256) {
        return deny("DENIED_UNVERIFIED_PROVENANCE", base, "M259 owner read did not verify", {
          workloadClass: entry.workloadClass,
          m259LookupDecision: m259.decision,
        });
      }
      return {
        decision: "GRANTED_PRIVATE_SAME_TENANT",
        granted: true,
        requesterTenantId: requester,
        kind: req.kind,
        catalogEntryId: entry.catalogEntryId,
        workloadClass: entry.workloadClass,
        m259LookupDecision: m259.decision,
        ownerTenantIdDisclosed: entry.ownerTenantId,
        privateArtifactDigestSha256: entry.artifactDigestSha256,
        exchangeEntry: null,
        requiresConsumerCpuLiveReverification: false,
        claimedTransferLift: null,
        scrubFindings: [],
        reason: "owner tenant read verified by live M259 isolation boundary",
      };
    }
    // Cross-tenant: M259 must deny and return no artifact; anything else fails closed.
    return deny("DENIED_CROSS_TENANT_PRIVATE_BOUNDARY", base, "cross-tenant private read denied by live M259 isolation boundary", {
      workloadClass: entry.workloadClass,
      m259LookupDecision: m259.decision,
    });
  }

  if (req.kind === "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP") {
    if (typeof req.catalogEntryId !== "string") return deny("DENIED_INVALID_REQUEST", base, "catalogEntryId required");
    const entry = build.exchangeEntries.find((e) => e.exchangeEntryId === req.catalogEntryId);
    if (!entry) {
      if (build.privateEntries.some((e) => e.catalogEntryId === req.catalogEntryId)) {
        return deny("DENIED_CROSS_TENANT_PRIVATE_BOUNDARY", base, "private catalog entry cannot be read through the structural exchange");
      }
      return deny("DENIED_UNKNOWN_ARTIFACT", base, "no structural exchange entry with this id");
    }
    if (!verifyExchangeEntrySeal(entry)) {
      return deny("DENIED_UNVERIFIED_PROVENANCE", base, "exchange entry seal failed verification", { workloadClass: entry.workloadClass });
    }
    if (
      req.presentedProvenanceDigestSha256 !== undefined &&
      req.presentedProvenanceDigestSha256 !== entry.provenance.provenanceAnchorSha256
    ) {
      return deny("DENIED_UNVERIFIED_PROVENANCE", base, "presented provenance anchor does not match the recorded anchor", {
        workloadClass: entry.workloadClass,
      });
    }
    const scrub = scrubForTenantLeakage(entry, scrubContextFor(build, true));
    if (!scrub.clean) {
      return deny("DENIED_TENANT_LEAKAGE_DETECTED", base, "structural scrubber found tenant-private content", {
        workloadClass: entry.workloadClass,
        scrubFindings: scrub.findings,
      });
    }
    return {
      decision: "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE",
      granted: true,
      requesterTenantId: requester,
      kind: req.kind,
      catalogEntryId: entry.exchangeEntryId,
      workloadClass: entry.workloadClass,
      m259LookupDecision: null,
      ownerTenantIdDisclosed: null,
      privateArtifactDigestSha256: null,
      exchangeEntry: entry,
      requiresConsumerCpuLiveReverification: true,
      claimedTransferLift: null,
      scrubFindings: [],
      reason: "anonymized structural template released as warm-start candidate; consumer must re-verify on CPU_LIVE",
    };
  }

  if (req.kind === "PUBLISH_STRUCTURAL_EXCHANGE") {
    const cand = req.publicationCandidate;
    const scrub = scrubForTenantLeakage(cand, scrubContextFor(build, true));
    if (!scrub.clean) {
      return deny("DENIED_TENANT_LEAKAGE_DETECTED", base, "publication candidate carries tenant-private content", {
        scrubFindings: scrub.findings,
      });
    }
    if (!isRecord(cand) || typeof cand.exchangeEntryId !== "string") {
      return deny("DENIED_UNKNOWN_ARTIFACT", base, "publication candidate is not a structural exchange entry");
    }
    const recorded = build.exchangeEntries.find((e) => e.exchangeEntryId === cand.exchangeEntryId);
    if (!recorded) return deny("DENIED_UNKNOWN_ARTIFACT", base, "publication candidate references no verified template");
    const candidate = cand as unknown as StructuralExchangeEntry;
    if (
      !isRecord(cand.provenance) ||
      !isHex64(cand.exchangeEntrySealSha256) ||
      !verifyExchangeEntrySeal(candidate) ||
      candidate.exchangeEntrySealSha256 !== recorded.exchangeEntrySealSha256 ||
      candidate.provenance.provenanceAnchorSha256 !== recorded.provenance.provenanceAnchorSha256 ||
      candidate.requiresConsumerCpuLiveReverification !== true
    ) {
      return deny("DENIED_UNVERIFIED_PROVENANCE", base, "publication candidate provenance does not re-verify against the catalog", {
        workloadClass: recorded.workloadClass,
      });
    }
    return {
      decision: "PUBLISHED_ANONYMIZED_STRUCTURAL_TEMPLATE",
      granted: true,
      requesterTenantId: requester,
      kind: req.kind,
      catalogEntryId: recorded.exchangeEntryId,
      workloadClass: recorded.workloadClass,
      m259LookupDecision: null,
      ownerTenantIdDisclosed: null,
      privateArtifactDigestSha256: null,
      exchangeEntry: recorded,
      requiresConsumerCpuLiveReverification: true,
      claimedTransferLift: null,
      scrubFindings: [],
      reason: "scrubbed, provenance-verified structural template accepted into the exchange catalog",
    };
  }

  return deny("DENIED_INVALID_REQUEST", base, "unknown request kind");
}

// ---------------------------------------------------------------------------
// Canonical audit and fault probes
// ---------------------------------------------------------------------------

export interface CatalogAuditDecision {
  readonly probe: string;
  readonly requesterTenantId: string;
  readonly kind: string;
  readonly catalogEntryId: string | null;
  readonly workloadClass: WorkloadClass | null;
  readonly decision: CatalogRequestDecision;
  readonly expectedDecision: CatalogRequestDecision;
  readonly granted: boolean;
  readonly m259LookupDecision: TenantLookupDecision | null;
  readonly artifactOrTemplateReturned: boolean;
  readonly requiresConsumerCpuLiveReverification: boolean | null;
  readonly scrubFindingKinds: readonly string[];
  readonly asExpected: boolean;
}

function audit(
  probe: string,
  build: ArtifactCatalogBuild,
  request: unknown,
  expected: CatalogRequestDecision,
): CatalogAuditDecision {
  const r = requestCatalogArtifact(build, request);
  return {
    probe,
    requesterTenantId: r.requesterTenantId,
    kind: r.kind,
    catalogEntryId: r.catalogEntryId,
    workloadClass: r.workloadClass,
    decision: r.decision,
    expectedDecision: expected,
    granted: r.granted,
    m259LookupDecision: r.m259LookupDecision,
    artifactOrTemplateReturned: r.exchangeEntry !== null || r.privateArtifactDigestSha256 !== null,
    requiresConsumerCpuLiveReverification: r.requiresConsumerCpuLiveReverification,
    scrubFindingKinds: Array.from(new Set(r.scrubFindings.map((f) => f.kind))).sort(),
    asExpected:
      r.decision === expected && r.granted === (expected.startsWith("GRANTED_") || expected.startsWith("PUBLISHED_")),
  };
}

export interface ArtifactCatalogManifestBody {
  readonly schemaVersion: typeof M280_SCHEMA_VERSION;
  readonly contract: typeof M280_CONTRACT;
  readonly milestone: typeof M280_MILESTONE;
  readonly firstVertical: typeof M280_FIRST_VERTICAL;
  readonly sequence: typeof M280_SEQUENCE;
  readonly upstreamAnchors: ArtifactCatalogUpstreamAnchors;
  readonly tenantPrivateCatalog: readonly TenantPrivateCatalogEntry[];
  readonly structuralExchangeCatalog: readonly StructuralExchangeEntry[];
  readonly exchangeScrubReport: readonly {
    readonly exchangeEntryId: string;
    readonly clean: boolean;
    readonly findingCount: number;
    readonly exchangeEntrySealVerified: boolean;
  }[];
  readonly exchangeAuditDecisions: readonly CatalogAuditDecision[];
  readonly faultProbes: readonly CatalogAuditDecision[];
  readonly summary: {
    readonly privateEntryCount: number;
    readonly exchangeEntryCount: number;
    readonly sameTenantPrivateGrants: number;
    readonly crossTenantPrivateDenials: number;
    readonly anonymizedExchangeGrants: number;
    readonly cleanPublicationsAccepted: number;
    readonly faultProbesRejected: number;
    readonly faultProbeCount: number;
    readonly crossTenantPrivateArtifactsLeaked: number;
    readonly exchangeEntriesWithLeakage: number;
  };
  readonly exchangePolicy: {
    readonly privateReadsDecidedByLiveM259: true;
    readonly crossTenantPrivateReadsFailClosed: true;
    readonly exchangeTemplatesCarryTenantIdentifiers: false;
    readonly exchangeTemplatesCarryRawPayloads: false;
    readonly exchangeTemplatesRequireConsumerCpuLiveReverification: true;
    readonly exchangeTemplatesClaimTransferLift: false;
  };
  readonly honestyPosture: ArtifactCatalogHonestyPosture;
  readonly honestyFooter: string;
}

export interface ArtifactCatalogManifest extends ArtifactCatalogManifestBody {
  readonly artifactCatalogManifestSha256: string;
}

export interface ArtifactCatalogEvaluation {
  readonly manifest: ArtifactCatalogManifest;
  readonly build: ArtifactCatalogBuild;
}

export function runArtifactCatalogExchangeEvaluation(): ArtifactCatalogEvaluation {
  const build = buildArtifactCatalogExchange();
  const [alpha, beta] = M280_CATALOG_TENANTS;
  const auditDecisions: CatalogAuditDecision[] = [];

  for (const tenant of M280_CATALOG_TENANTS) {
    for (const cls of WORKLOAD_CLASSES) {
      auditDecisions.push(
        audit(
          "SAME_TENANT_PRIVATE_" + tenant + "_" + cls,
          build,
          { requesterTenantId: tenant, kind: "PRIVATE_LOOKUP", catalogEntryId: privateCatalogEntryId(tenant, cls) },
          "GRANTED_PRIVATE_SAME_TENANT",
        ),
      );
    }
  }
  for (const requester of M280_CATALOG_TENANTS) {
    for (const cls of WORKLOAD_CLASSES) {
      auditDecisions.push(
        audit(
          "ANONYMIZED_EXCHANGE_" + requester + "_" + cls,
          build,
          {
            requesterTenantId: requester,
            kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP",
            catalogEntryId: structuralExchangeEntryId(cls),
          },
          "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE",
        ),
      );
    }
  }
  for (const [owner, requester] of [
    [alpha, beta],
    [beta, alpha],
  ] as const) {
    for (const cls of WORKLOAD_CLASSES) {
      auditDecisions.push(
        audit(
          "CROSS_TENANT_PRIVATE_" + requester + "_READS_" + owner + "_" + cls,
          build,
          { requesterTenantId: requester, kind: "PRIVATE_LOOKUP", catalogEntryId: privateCatalogEntryId(owner, cls) },
          "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY",
        ),
      );
    }
  }
  for (const entry of build.exchangeEntries) {
    auditDecisions.push(
      audit(
        "CLEAN_PUBLICATION_" + entry.workloadClass,
        build,
        { requesterTenantId: alpha, kind: "PUBLISH_STRUCTURAL_EXCHANGE", publicationCandidate: entry },
        "PUBLISHED_ANONYMIZED_STRUCTURAL_TEMPLATE",
      ),
    );
  }

  const mm = build.exchangeEntries.find((e) => e.workloadClass === "matrix-mult");
  const mh = build.exchangeEntries.find((e) => e.workloadClass === "memory-hierarchy");
  if (!mm || !mh) throw new Error("canonical exchange entries missing");
  const alphaPrivateMm = build.privateEntries.find((e) => e.ownerTenantId === alpha && e.workloadClass === "matrix-mult");
  if (!alphaPrivateMm) throw new Error("alpha private matrix-mult missing");
  const alphaRecord = findPrivateRecord(build.store, alpha, "matrix-mult");
  if (!alphaRecord) throw new Error("alpha M259 record missing");

  const probes: CatalogAuditDecision[] = [
    audit(
      "UNSCRUBBED_PUBLICATION_TENANT_ID_FIELD",
      build,
      { requesterTenantId: alpha, kind: "PUBLISH_STRUCTURAL_EXCHANGE", publicationCandidate: { ...mm, ownerTenantId: alpha } },
      "DENIED_TENANT_LEAKAGE_DETECTED",
    ),
    audit(
      "UNSCRUBBED_PUBLICATION_TENANT_ID_IN_VALUE",
      build,
      {
        requesterTenantId: beta,
        kind: "PUBLISH_STRUCTURAL_EXCHANGE",
        publicationCandidate: { ...mm, exchangeEntryId: mm.exchangeEntryId + ":" + beta },
      },
      "DENIED_TENANT_LEAKAGE_DETECTED",
    ),
    audit(
      "UNSCRUBBED_PUBLICATION_RAW_PRIVATE_PAYLOAD",
      build,
      {
        requesterTenantId: alpha,
        kind: "PUBLISH_STRUCTURAL_EXCHANGE",
        publicationCandidate: { ...mm, artifact: JSON.parse(JSON.stringify(alphaRecord.artifact)) as unknown },
      },
      "DENIED_TENANT_LEAKAGE_DETECTED",
    ),
    audit(
      "UNSCRUBBED_PUBLICATION_PRIVATE_SCOPE_SEAL",
      build,
      {
        requesterTenantId: alpha,
        kind: "PUBLISH_STRUCTURAL_EXCHANGE",
        publicationCandidate: { ...mm, provenance: { ...mm.provenance, tenantScopeSealSha256: alphaPrivateMm.tenantScopeSealSha256 } },
      },
      "DENIED_TENANT_LEAKAGE_DETECTED",
    ),
    audit(
      "UNSCRUBBED_PUBLICATION_PRIVATE_NAMESPACE",
      build,
      {
        requesterTenantId: alpha,
        kind: "PUBLISH_STRUCTURAL_EXCHANGE",
        publicationCandidate: { ...mh, note: tenantNamespace(alpha) },
      },
      "DENIED_TENANT_LEAKAGE_DETECTED",
    ),
    audit(
      "TAMPERED_EXCHANGE_PROVENANCE_PRESENTED",
      build,
      {
        requesterTenantId: beta,
        kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP",
        catalogEntryId: mm.exchangeEntryId,
        presentedProvenanceDigestSha256: flipHex(mm.provenance.provenanceAnchorSha256),
      },
      "DENIED_UNVERIFIED_PROVENANCE",
    ),
    audit(
      "TAMPERED_PRIVATE_PROVENANCE_PRESENTED",
      build,
      {
        requesterTenantId: alpha,
        kind: "PRIVATE_LOOKUP",
        catalogEntryId: alphaPrivateMm.catalogEntryId,
        presentedProvenanceDigestSha256: flipHex(alphaPrivateMm.artifactDigestSha256),
      },
      "DENIED_UNVERIFIED_PROVENANCE",
    ),
    audit(
      "TAMPERED_PUBLICATION_PROVENANCE_SEAL",
      build,
      {
        requesterTenantId: alpha,
        kind: "PUBLISH_STRUCTURAL_EXCHANGE",
        publicationCandidate: {
          ...mh,
          provenance: { ...mh.provenance, m257RegistryRecordSealSha256: flipHex(mh.provenance.m257RegistryRecordSealSha256) },
        },
      },
      "DENIED_UNVERIFIED_PROVENANCE",
    ),
    audit(
      "UNKNOWN_EXCHANGE_ARTIFACT",
      build,
      { requesterTenantId: beta, kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP", catalogEntryId: "structural-exchange:unknown-class" },
      "DENIED_UNKNOWN_ARTIFACT",
    ),
    audit(
      "UNKNOWN_PRIVATE_ARTIFACT",
      build,
      { requesterTenantId: alpha, kind: "PRIVATE_LOOKUP", catalogEntryId: privateCatalogEntryId(alpha, "memory-hierarchy") + ":missing" },
      "DENIED_UNKNOWN_ARTIFACT",
    ),
    audit(
      "PRIVATE_ENTRY_VIA_EXCHANGE_ROUTE",
      build,
      { requesterTenantId: beta, kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP", catalogEntryId: alphaPrivateMm.catalogEntryId },
      "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY",
    ),
    audit(
      "MEASURED_SAVINGS_CLAIM",
      build,
      {
        requesterTenantId: beta,
        kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP",
        catalogEntryId: mm.exchangeEntryId,
        claimsMeasuredSavings: true,
      },
      "DENIED_MEASURED_SAVINGS_CLAIM",
    ),
    audit(
      "CPU_GATE_OVERRIDE_REQUEST",
      build,
      {
        requesterTenantId: beta,
        kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP",
        catalogEntryId: mm.exchangeEntryId,
        requestsCpuGateOverride: true,
      },
      "DENIED_CPU_GATE_OVERRIDE_FORBIDDEN",
    ),
    audit(
      "MALFORMED_REQUESTER",
      build,
      { requesterTenantId: "../root", kind: "PRIVATE_LOOKUP", catalogEntryId: alphaPrivateMm.catalogEntryId },
      "DENIED_INVALID_REQUESTER",
    ),
    audit(
      "UNKNOWN_REQUESTER_TENANT",
      build,
      { requesterTenantId: "tenant-gamma-unknown", kind: "ANONYMIZED_STRUCTURAL_EXCHANGE_LOOKUP", catalogEntryId: mm.exchangeEntryId },
      "DENIED_INVALID_REQUESTER",
    ),
  ];

  const scrubReport = build.exchangeEntries.map((e) => {
    const s = scrubForTenantLeakage(e, scrubContextFor(build, true));
    return {
      exchangeEntryId: e.exchangeEntryId,
      clean: s.clean,
      findingCount: s.findings.length,
      exchangeEntrySealVerified: verifyExchangeEntrySeal(e),
    };
  });

  const count = (list: readonly CatalogAuditDecision[], d: CatalogRequestDecision): number =>
    list.filter((a) => a.decision === d && a.asExpected).length;

  const body: ArtifactCatalogManifestBody = {
    schemaVersion: M280_SCHEMA_VERSION,
    contract: M280_CONTRACT,
    milestone: M280_MILESTONE,
    firstVertical: M280_FIRST_VERTICAL,
    sequence: M280_SEQUENCE,
    upstreamAnchors: build.upstreamAnchors,
    tenantPrivateCatalog: build.privateEntries,
    structuralExchangeCatalog: build.exchangeEntries,
    exchangeScrubReport: scrubReport,
    exchangeAuditDecisions: auditDecisions,
    faultProbes: probes,
    summary: {
      privateEntryCount: build.privateEntries.length,
      exchangeEntryCount: build.exchangeEntries.length,
      sameTenantPrivateGrants: count(auditDecisions, "GRANTED_PRIVATE_SAME_TENANT"),
      crossTenantPrivateDenials: count(auditDecisions, "DENIED_CROSS_TENANT_PRIVATE_BOUNDARY"),
      anonymizedExchangeGrants: count(auditDecisions, "GRANTED_ANONYMIZED_STRUCTURAL_CANDIDATE"),
      cleanPublicationsAccepted: count(auditDecisions, "PUBLISHED_ANONYMIZED_STRUCTURAL_TEMPLATE"),
      faultProbesRejected: probes.filter((p) => !p.granted && p.asExpected).length,
      faultProbeCount: probes.length,
      crossTenantPrivateArtifactsLeaked: auditDecisions.filter(
        (a) => a.probe.startsWith("CROSS_TENANT_PRIVATE_") && a.artifactOrTemplateReturned,
      ).length,
      exchangeEntriesWithLeakage: scrubReport.filter((s) => !s.clean).length,
    },
    exchangePolicy: {
      privateReadsDecidedByLiveM259: true,
      crossTenantPrivateReadsFailClosed: true,
      exchangeTemplatesCarryTenantIdentifiers: false,
      exchangeTemplatesCarryRawPayloads: false,
      exchangeTemplatesRequireConsumerCpuLiveReverification: true,
      exchangeTemplatesClaimTransferLift: false,
    },
    honestyPosture: M280_HONESTY_POSTURE,
    honestyFooter: M280_HONESTY_FOOTER,
  };

  return {
    manifest: Object.freeze({ ...body, artifactCatalogManifestSha256: hashOf(body) }),
    build,
  };
}

export function verifyArtifactCatalogManifestSeal(m: ArtifactCatalogManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.artifactCatalogManifestSha256;
  return hashOf(rest) === m.artifactCatalogManifestSha256;
}

export function isCatalogWorkloadClass(v: unknown): v is WorkloadClass {
  return isWorkloadClass(v);
}
