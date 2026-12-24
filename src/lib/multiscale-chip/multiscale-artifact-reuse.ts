/**
 * M294 - Multiscale Structural Artifact Reuse & Tesseract Coordinate Indexing
 * (aethel.multiscale-chip.multiscale-artifact-reuse/1). PR 7 of 20 in the
 * M288-M307 convergent multiscale virtual chip rollout.
 *
 * Indexes every tenant-safe structural exchange artifact from the landed M280
 * proprietary artifact catalog onto the landed M288 4D tesseract:
 *
 *   - tesseractVertexId (0..15) and 4-bit tesseractCode (V0000..V1111), derived
 *     deterministically from the artifact's workload class (which tesseract axes
 *     carry a verified CPU_LIVE reduction in the landed M290 latent opportunity
 *     field) plus the class's M290 dominant opportunity axis (always engaged).
 *   - scaleTier CELL | CLUSTER | GLOBAL, derived from the artifact's M270 11D
 *     structural fingerprint: a transform with high cache reuse locality acts
 *     locally inside a cell; one with high pipeline-depth or tail-latency
 *     sensitivity acts across the 4D global plane; otherwise it acts across a
 *     3D cluster cut.
 *   - tenantSafeProof and a mandatory reverificationContract: a reused
 *     structural artifact never bypasses the consuming tenant's own CPU_LIVE
 *     verification gate.
 *
 * Retrieval ranks indexed artifacts by exact 4D Hamming distance (M288
 * hammingDistance4D) with deterministic tie-breaks. A tenant-leakage redaction
 * guard rejects any candidate carrying tenant identifiers, emails, keys, raw
 * prompts or customer-specific payloads.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Tesseract
 * coordinate indexing is SIMULATION_ONLY evidence (evidenceOnly: true,
 * canOverrideCpuGate: false). Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN. The physical board remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network.
 */

import {
  M280_CATALOG_TENANTS,
  buildArtifactCatalogExchange,
  runArtifactCatalogExchangeEvaluation,
  scrubForTenantLeakage,
  verifyArtifactCatalogManifestSeal,
  verifyExchangeEntrySeal,
  type StructuralExchangeEntry,
} from "../compute-loop/artifact-catalog-exchange";
import {
  TESSERACT_AXES,
  assertVertexId,
  buildTesseractTopologySnapshot,
  canonicalSha256,
  coordsOf,
  hammingDistance4D,
  verifyTesseractTopologySeal,
  type TesseractAxis,
} from "./tesseract-topology";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "./latent-opportunity-field";
import type { WorkloadClass } from "../production-execution/recursive-cost-harness";
import type { StructuralVector11D } from "../self-advancement/workload-fingerprinting-kernel";

export const M294_CONTRACT = "aethel.multiscale-chip.multiscale-artifact-reuse/1" as const;
export const M294_MILESTONE = "M294" as const;
export const M294_PR_POSITION = "PR 7 of 20" as const;
export const M294_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M294_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M280_EXPECTED_CATALOG_SHA256 =
  "370436a161757c6f67ec526a96186daadc1bcda81af655c322c6511c16e4de2a" as const;
export const M288_EXPECTED_TOPOLOGY_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M290_EXPECTED_OPPORTUNITY_FIELD_SHA256 =
  "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" as const;

export type ScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export const SCALE_TIERS: readonly ScaleTier[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);

export const CELL_LOCALITY_THRESHOLD = 0.6 as const;
export const GLOBAL_PIPELINE_DEPTH_THRESHOLD = 0.4 as const;
export const GLOBAL_TAIL_LATENCY_THRESHOLD = 0.35 as const;

export type TransferConfidenceBand =
  | "EXACT_COORDINATE"
  | "ADJACENT_HAMMING_1"
  | "CLUSTER_NEIGHBOR"
  | "DISTANT_EXPLORATORY";

export function transferConfidenceBandOf(distance: number): TransferConfidenceBand {
  if (distance === 0) return "EXACT_COORDINATE";
  if (distance === 1) return "ADJACENT_HAMMING_1";
  if (distance === 2) return "CLUSTER_NEIGHBOR";
  return "DISTANT_EXPLORATORY";
}

export interface TenantSafeProof {
  readonly containsRawCustomerPayload: false;
  readonly containsPiiOrSecrets: false;
  readonly structuralMetadataOnly: true;
  readonly sourceScope: "ANONYMIZED_STRUCTURAL_EXCHANGE";
  readonly m280ExchangeEntrySealVerified: boolean;
  readonly leakageGuardClean: boolean;
}

export interface ReverificationContract {
  readonly requiresConsumerCpuLiveReverification: true;
  readonly canOverrideCpuGate: false;
  readonly reverificationStatus: "REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN";
  readonly candidateOnly: true;
  readonly claimedTransferLift: null;
}

export interface CoordinateDerivation {
  readonly rule: "VERIFIED_CPU_LIVE_AXIS_REDUCTION_BITS_UNION_DOMINANT_OPPORTUNITY_AXIS_BIT";
  readonly axisBitOrder: typeof TESSERACT_AXES;
  readonly verifiedReductionAxes: readonly TesseractAxis[];
  readonly dominantOpportunityAxis: TesseractAxis;
  readonly engagedAxes: readonly TesseractAxis[];
  readonly bits: readonly [0 | 1, 0 | 1, 0 | 1, 0 | 1];
}

export interface ScaleTierDerivation {
  readonly rule: "STRUCTURAL_11D_LOCALITY_THEN_PIPELINE_OR_TAIL_SENSITIVITY";
  readonly cacheReuseLocality: number;
  readonly pipelineDepthSensitivity: number;
  readonly tailLatencySensitivity: number;
  readonly cellLocalityThreshold: typeof CELL_LOCALITY_THRESHOLD;
  readonly globalPipelineDepthThreshold: typeof GLOBAL_PIPELINE_DEPTH_THRESHOLD;
  readonly globalTailLatencyThreshold: typeof GLOBAL_TAIL_LATENCY_THRESHOLD;
  readonly rationale: string;
}

export interface IndexedMultiscaleArtifact {
  readonly artifactId: string;
  readonly m280ExchangeEntryId: string;
  readonly m280ExchangeEntrySealSha256: string;
  readonly workloadClass: WorkloadClass;
  readonly axis: TesseractAxis;
  readonly tesseractVertexId: number;
  readonly tesseractCode: string;
  readonly tesseractCoords: readonly [0 | 1, 0 | 1, 0 | 1, 0 | 1];
  readonly coordinateDerivation: CoordinateDerivation;
  readonly scaleTier: ScaleTier;
  readonly scaleTierDerivation: ScaleTierDerivation;
  readonly structuralVector11D: StructuralVector11D;
  readonly provenanceAnchorSha256: string;
  readonly m270FingerprintSha256: string;
  readonly tenantSafeProof: TenantSafeProof;
  readonly reverificationContract: ReverificationContract;
  readonly indexingSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly artifactIndexSha256: string;
}

export const REVERIFICATION_CONTRACT: ReverificationContract = Object.freeze({
  requiresConsumerCpuLiveReverification: true as const,
  canOverrideCpuGate: false as const,
  reverificationStatus: "REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN" as const,
  candidateOnly: true as const,
  claimedTransferLift: null,
});

// ---------------------------------------------------------------------------
// Tenant-leakage redaction guard
// ---------------------------------------------------------------------------

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const KEY_VALUE_PATTERNS: readonly RegExp[] = Object.freeze([
  /\bsk-[a-z0-9_-]{8,}/i,
  /\bAKIA[0-9A-Z]{12,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bbearer\s+[a-z0-9._-]{8,}/i,
  /\b(api[_-]?key|secret|password|passwd|token)\s*[:=]\s*\S+/i,
]);

/**
 * Sensitive field names. The M294 contract field names tenantSafeProof,
 * containsRawCustomerPayload and customerSavingsStatus are structural honesty
 * metadata, not tenant data, so matching is on normalized exact names.
 */
const SENSITIVE_FIELD_NAMES: ReadonlySet<string> = new Set([
  "email",
  "emailaddress",
  "contactemail",
  "phone",
  "ssn",
  "apikey",
  "secret",
  "password",
  "credential",
  "credentials",
  "token",
  "accesstoken",
  "prompt",
  "rawprompt",
  "payload",
  "rawpayload",
  "privatepayload",
  "customerpayload",
  "rawinput",
  "tenantid",
  "ownertenantid",
  "requestertenantid",
  "userid",
  "accountid",
]);

function normalizeFieldName(k: string): string {
  return k.toLowerCase().replace(/[_-]/g, "");
}

export interface TenantSafetyFinding {
  readonly path: string;
  readonly kind:
    | "M280_SCRUBBER_FINDING"
    | "EMAIL_ADDRESS"
    | "KEY_OR_SECRET_VALUE"
    | "SENSITIVE_FIELD_NAME"
    | "TENANT_SAFE_PROOF_VIOLATION";
  readonly detail: string;
}

export interface TenantSafetyResult {
  readonly safe: boolean;
  readonly decision: "ACCEPTED_TENANT_SAFE_STRUCTURAL" | "REJECTED_TENANT_ISOLATION_VIOLATION";
  readonly findings: readonly TenantSafetyFinding[];
}

interface GuardContext {
  readonly tenantIds: readonly string[];
  readonly privateSealValues: readonly string[];
}

let guardContext: GuardContext | null = null;

function getGuardContext(): GuardContext {
  if (guardContext === null) {
    const build = buildArtifactCatalogExchange();
    const privateSealValues: string[] = [];
    for (const p of build.privateEntries) {
      privateSealValues.push(p.tenantScopeSealSha256, p.privateEntrySealSha256);
    }
    guardContext = { tenantIds: [...M280_CATALOG_TENANTS], privateSealValues };
  }
  return guardContext;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Explicitly verifies that a candidate carries zero tenant IDs, emails, keys,
 * raw prompts or customer-specific payloads. Combines the landed M280
 * structural scrubber with email, key/secret and sensitive-field detectors.
 */
export function assertTenantSafeArtifact(candidate: unknown): TenantSafetyResult {
  const ctx = getGuardContext();
  const findings: TenantSafetyFinding[] = [];
  const scrub = scrubForTenantLeakage(candidate, {
    tenantIds: ctx.tenantIds,
    privateSealValues: ctx.privateSealValues,
    enforceAllowList: false,
  });
  for (const f of scrub.findings) {
    findings.push({ path: f.path, kind: "M280_SCRUBBER_FINDING", detail: f.kind });
  }
  const walk = (v: unknown, p: string): void => {
    if (typeof v === "string") {
      if (EMAIL_PATTERN.test(v)) findings.push({ path: p, kind: "EMAIL_ADDRESS", detail: "email-shaped string" });
      if (KEY_VALUE_PATTERNS.some((re) => re.test(v))) {
        findings.push({ path: p, kind: "KEY_OR_SECRET_VALUE", detail: "key-or-secret-shaped string" });
      }
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, p + "[" + i + "]"));
      return;
    }
    if (isRecord(v)) {
      for (const k of Object.keys(v)) {
        const kp = p === "" ? k : p + "." + k;
        if (SENSITIVE_FIELD_NAMES.has(normalizeFieldName(k))) {
          findings.push({ path: kp, kind: "SENSITIVE_FIELD_NAME", detail: "sensitive field name" });
        }
        if (k === "tenantSafeProof" && isRecord(v[k])) {
          const proof = v[k];
          if (
            proof.containsRawCustomerPayload !== false ||
            proof.containsPiiOrSecrets !== false ||
            proof.structuralMetadataOnly !== true
          ) {
            findings.push({ path: kp, kind: "TENANT_SAFE_PROOF_VIOLATION", detail: "tenantSafeProof flags not safe" });
          }
        }
        walk(v[k], kp);
      }
    }
  };
  walk(candidate, "");
  const safe = findings.length === 0;
  return Object.freeze({
    safe,
    decision: safe ? ("ACCEPTED_TENANT_SAFE_STRUCTURAL" as const) : ("REJECTED_TENANT_ISOLATION_VIOLATION" as const),
    findings: Object.freeze(findings),
  });
}

// ---------------------------------------------------------------------------
// Indexing
// ---------------------------------------------------------------------------

function axisIndex(axis: TesseractAxis): number {
  return TESSERACT_AXES.indexOf(axis);
}

export function deriveTesseractCoordinate(
  workloadClass: WorkloadClass,
): { vertexId: number; code: string; derivation: CoordinateDerivation } {
  const field = buildLatentOpportunityFieldSnapshot();
  const wf = field.workloadFields.find((w) => w.classId === workloadClass);
  if (!wf) throw new Error("M294: no M290 opportunity field for workload class " + workloadClass);
  const verifiedReductionAxes = wf.axes.filter((a) => a.phiVerified > 0).map((a) => a.axis);
  const dominant = wf.dominantTargetAxis;
  const engaged = TESSERACT_AXES.filter((a) => verifiedReductionAxes.includes(a) || a === dominant);
  const bits = TESSERACT_AXES.map((a) => (engaged.includes(a) ? 1 : 0)) as [0 | 1, 0 | 1, 0 | 1, 0 | 1];
  const vertexId = bits.reduce<number>((acc, b, i) => acc | (b << (3 - i)), 0);
  return {
    vertexId,
    code: "V" + bits.join(""),
    derivation: {
      rule: "VERIFIED_CPU_LIVE_AXIS_REDUCTION_BITS_UNION_DOMINANT_OPPORTUNITY_AXIS_BIT",
      axisBitOrder: TESSERACT_AXES,
      verifiedReductionAxes,
      dominantOpportunityAxis: dominant,
      engagedAxes: engaged,
      bits,
    },
  };
}

export function deriveScaleTier(v: StructuralVector11D): { scaleTier: ScaleTier; derivation: ScaleTierDerivation } {
  let scaleTier: ScaleTier;
  let rationale: string;
  if (v.cacheReuseLocality >= CELL_LOCALITY_THRESHOLD) {
    scaleTier = "CELL";
    rationale = "cacheReuseLocality >= " + CELL_LOCALITY_THRESHOLD + ": structural transform acts locally inside a cell";
  } else if (
    v.pipelineDepthSensitivity >= GLOBAL_PIPELINE_DEPTH_THRESHOLD ||
    v.tailLatencySensitivity >= GLOBAL_TAIL_LATENCY_THRESHOLD
  ) {
    scaleTier = "GLOBAL";
    rationale =
      "pipelineDepthSensitivity >= " + GLOBAL_PIPELINE_DEPTH_THRESHOLD + " or tailLatencySensitivity >= " +
      GLOBAL_TAIL_LATENCY_THRESHOLD + ": structural transform acts across the 4D global plane";
  } else {
    scaleTier = "CLUSTER";
    rationale = "neither cell-local nor global-plane sensitivity: structural transform acts across a 3D cluster cut";
  }
  return {
    scaleTier,
    derivation: {
      rule: "STRUCTURAL_11D_LOCALITY_THEN_PIPELINE_OR_TAIL_SENSITIVITY",
      cacheReuseLocality: v.cacheReuseLocality,
      pipelineDepthSensitivity: v.pipelineDepthSensitivity,
      tailLatencySensitivity: v.tailLatencySensitivity,
      cellLocalityThreshold: CELL_LOCALITY_THRESHOLD,
      globalPipelineDepthThreshold: GLOBAL_PIPELINE_DEPTH_THRESHOLD,
      globalTailLatencyThreshold: GLOBAL_TAIL_LATENCY_THRESHOLD,
      rationale,
    },
  };
}

function indexExchangeEntry(entry: StructuralExchangeEntry): IndexedMultiscaleArtifact {
  const coord = deriveTesseractCoordinate(entry.workloadClass);
  const tier = deriveScaleTier(entry.structuralVector11D);
  const coords = coordsOf(coord.vertexId);
  const guard = assertTenantSafeArtifact(entry);
  const body = {
    artifactId: "m294-indexed:" + entry.workloadClass,
    m280ExchangeEntryId: entry.exchangeEntryId,
    m280ExchangeEntrySealSha256: entry.exchangeEntrySealSha256,
    workloadClass: entry.workloadClass,
    axis: coord.derivation.dominantOpportunityAxis,
    tesseractVertexId: coord.vertexId,
    tesseractCode: coord.code,
    tesseractCoords: [coords[0], coords[1], coords[2], coords[3]] as [0 | 1, 0 | 1, 0 | 1, 0 | 1],
    coordinateDerivation: coord.derivation,
    scaleTier: tier.scaleTier,
    scaleTierDerivation: tier.derivation,
    structuralVector11D: entry.structuralVector11D,
    provenanceAnchorSha256: entry.provenance.provenanceAnchorSha256,
    m270FingerprintSha256: entry.provenance.m270FingerprintSha256,
    tenantSafeProof: {
      containsRawCustomerPayload: false as const,
      containsPiiOrSecrets: false as const,
      structuralMetadataOnly: true as const,
      sourceScope: "ANONYMIZED_STRUCTURAL_EXCHANGE" as const,
      m280ExchangeEntrySealVerified: verifyExchangeEntrySeal(entry),
      leakageGuardClean: guard.safe,
    },
    reverificationContract: REVERIFICATION_CONTRACT,
    indexingSubstrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  };
  return { ...body, artifactIndexSha256: canonicalSha256({ schema: "m294-indexed-multiscale-artifact-v1", ...body }) };
}

export function verifyArtifactIndexSeal(a: IndexedMultiscaleArtifact): boolean {
  const { artifactIndexSha256, ...body } = a;
  return canonicalSha256({ schema: "m294-indexed-multiscale-artifact-v1", ...body }) === artifactIndexSha256;
}

// ---------------------------------------------------------------------------
// Nearest-Hamming retrieval
// ---------------------------------------------------------------------------

export interface MultiscaleArtifactQuery {
  readonly queryId?: string;
  readonly targetVertexId: number;
  readonly preferredAxis?: TesseractAxis;
  readonly preferredScaleTier?: ScaleTier;
}

export interface MultiscaleArtifactMatch {
  readonly rank: number;
  readonly artifactId: string;
  readonly workloadClass: WorkloadClass;
  readonly tesseractVertexId: number;
  readonly tesseractCode: string;
  readonly axis: TesseractAxis;
  readonly scaleTier: ScaleTier;
  readonly hammingDistance: number;
  readonly transferConfidenceBand: TransferConfidenceBand;
  readonly axisMatch: boolean;
  readonly scaleTierMatch: boolean;
  readonly artifactIndexSha256: string;
  readonly requiresConsumerCpuLiveReverification: true;
  readonly canOverrideCpuGate: false;
  readonly reverificationStatus: "REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN";
}

export interface MultiscaleArtifactQueryResult {
  readonly queryId: string;
  readonly targetVertexId: number;
  readonly targetTesseractCode: string;
  readonly preferredAxis: TesseractAxis | null;
  readonly preferredScaleTier: ScaleTier | null;
  readonly ranking: "HAMMING_ASC_THEN_AXIS_MATCH_THEN_SCALE_TIER_MATCH_THEN_ARTIFACT_ID_LEX";
  readonly retrievalSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly matches: readonly MultiscaleArtifactMatch[];
  readonly nearestHammingDistance: number;
  readonly exactCoordinateMatchCount: number;
  readonly nonDecreasingHammingDistances: boolean;
  readonly requiresConsumerCpuLiveReverification: true;
}

export function rankIndexedArtifacts(
  indexed: readonly IndexedMultiscaleArtifact[],
  query: MultiscaleArtifactQuery,
): MultiscaleArtifactQueryResult {
  assertVertexId(query.targetVertexId, "targetVertexId");
  if (query.preferredAxis !== undefined && axisIndex(query.preferredAxis) < 0) {
    throw new RangeError("M294: unknown preferredAxis " + String(query.preferredAxis));
  }
  if (query.preferredScaleTier !== undefined && !SCALE_TIERS.includes(query.preferredScaleTier)) {
    throw new RangeError("M294: unknown preferredScaleTier " + String(query.preferredScaleTier));
  }
  const scored = indexed.map((a) => ({
    a,
    d: hammingDistance4D(query.targetVertexId, a.tesseractVertexId),
    axisMatch: query.preferredAxis !== undefined && a.axis === query.preferredAxis,
    tierMatch: query.preferredScaleTier !== undefined && a.scaleTier === query.preferredScaleTier,
  }));
  scored.sort((x, y) => {
    if (x.d !== y.d) return x.d - y.d;
    if (x.axisMatch !== y.axisMatch) return x.axisMatch ? -1 : 1;
    if (x.tierMatch !== y.tierMatch) return x.tierMatch ? -1 : 1;
    return x.a.artifactId < y.a.artifactId ? -1 : x.a.artifactId > y.a.artifactId ? 1 : 0;
  });
  const matches: MultiscaleArtifactMatch[] = scored.map((s, i) => ({
    rank: i + 1,
    artifactId: s.a.artifactId,
    workloadClass: s.a.workloadClass,
    tesseractVertexId: s.a.tesseractVertexId,
    tesseractCode: s.a.tesseractCode,
    axis: s.a.axis,
    scaleTier: s.a.scaleTier,
    hammingDistance: s.d,
    transferConfidenceBand: transferConfidenceBandOf(s.d),
    axisMatch: s.axisMatch,
    scaleTierMatch: s.tierMatch,
    artifactIndexSha256: s.a.artifactIndexSha256,
    requiresConsumerCpuLiveReverification: true as const,
    canOverrideCpuGate: false as const,
    reverificationStatus: "REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN" as const,
  }));
  let nonDecreasing = true;
  for (let i = 1; i < matches.length; i++) {
    if (matches[i].hammingDistance < matches[i - 1].hammingDistance) nonDecreasing = false;
  }
  return {
    queryId: query.queryId ?? "query-v" + query.targetVertexId,
    targetVertexId: query.targetVertexId,
    targetTesseractCode: "V" + coordsOf(query.targetVertexId).join(""),
    preferredAxis: query.preferredAxis ?? null,
    preferredScaleTier: query.preferredScaleTier ?? null,
    ranking: "HAMMING_ASC_THEN_AXIS_MATCH_THEN_SCALE_TIER_MATCH_THEN_ARTIFACT_ID_LEX",
    retrievalSubstrate: "SIMULATION_ONLY",
    evidenceOnly: true,
    matches,
    nearestHammingDistance: matches.length > 0 ? matches[0].hammingDistance : -1,
    exactCoordinateMatchCount: matches.filter((m) => m.hammingDistance === 0).length,
    nonDecreasingHammingDistances: nonDecreasing,
    requiresConsumerCpuLiveReverification: true,
  };
}

/** Deterministic nearest-Hamming retrieval over the memoized M294 index. */
export function queryMultiscaleArtifactIndex(query: MultiscaleArtifactQuery): MultiscaleArtifactQueryResult {
  return rankIndexedArtifacts(buildMultiscaleArtifactReuseSnapshot().indexedArtifacts, query);
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface TenantLeakageRejectionProbe {
  readonly probeId: "M294_ADVERSARIAL_TENANT_LEAKAGE_PROBE";
  readonly injectedCandidateDescription: string;
  readonly injectedFieldNames: readonly string[];
  readonly decision: "ACCEPTED_TENANT_SAFE_STRUCTURAL" | "REJECTED_TENANT_ISOLATION_VIOLATION";
  readonly rejected: boolean;
  readonly findingCount: number;
  readonly findingKinds: readonly string[];
  readonly findingPaths: readonly string[];
  readonly cleanControlDecision: "ACCEPTED_TENANT_SAFE_STRUCTURAL" | "REJECTED_TENANT_ISOLATION_VIOLATION";
  readonly injectedValuesRetainedInSnapshot: false;
}

export interface CoverageSummary {
  readonly sourceExchangeArtifactCount: number;
  readonly indexedArtifactCount: number;
  readonly allSourceArtifactsIndexed: boolean;
  readonly artifactsPerAxis: Readonly<Record<TesseractAxis, number>>;
  readonly artifactsPerScaleTier: Readonly<Record<ScaleTier, number>>;
  readonly artifactsPerVertex: Readonly<Record<string, number>>;
  readonly distinctVertexCount: number;
  readonly scaleTiersCovered: readonly ScaleTier[];
  readonly allScaleTiersCovered: boolean;
  readonly tenantPrivateEntriesExcluded: number;
  readonly tenantPrivateExclusionReason: "TENANT_PRIVATE_SCOPE_NOT_TENANT_SAFE_FOR_STRUCTURAL_REUSE";
}

export interface MultiscaleArtifactReuseSnapshot {
  readonly contract: typeof M294_CONTRACT;
  readonly milestone: "M294";
  readonly prPosition: typeof M294_PR_POSITION;
  readonly sequence: typeof M294_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m280CatalogDigest: string;
  readonly m280CatalogSealValid: boolean;
  readonly m280CatalogDigestMatchesExpected: boolean;
  readonly m288TopologyDigest: string;
  readonly m288TopologySealValid: boolean;
  readonly m288TopologyDigestMatchesExpected: boolean;
  readonly m290OpportunityFieldDigest: string;
  readonly m290OpportunityFieldSealValid: boolean;
  readonly m290OpportunityFieldDigestMatchesExpected: boolean;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly indexedArtifacts: readonly IndexedMultiscaleArtifact[];
  readonly sampleQueries: readonly MultiscaleArtifactQueryResult[];
  readonly tenantLeakageRejectionProbe: TenantLeakageRejectionProbe;
  readonly coverageSummary: CoverageSummary;
  readonly honestyFooter: typeof M294_HONESTY_FOOTER;
  readonly multiscaleArtifactReuseManifestSha256: string;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function buildLeakageProbe(cleanControl: IndexedMultiscaleArtifact): TenantLeakageRejectionProbe {
  // Adversarial candidate: a structural entry with injected tenant id, email,
  // key, raw prompt and raw customer payload. Values are synthetic fixtures.
  const injected = {
    ...cleanControl,
    tenantSafeProof: { ...cleanControl.tenantSafeProof },
    ownerTenantId: M280_CATALOG_TENANTS[0],
    contactEmail: "fixture-user@example.invalid",
    apiKey: "sk-fixture0000000000",
    rawPrompt: "fixture raw prompt text",
    rawPayload: { customerPayload: "fixture customer specific payload" },
  };
  const result = assertTenantSafeArtifact(injected);
  const control = assertTenantSafeArtifact(cleanControl);
  return {
    probeId: "M294_ADVERSARIAL_TENANT_LEAKAGE_PROBE",
    injectedCandidateDescription:
      "Clean indexed structural artifact copy with injected tenant identifier, email address, API key, raw prompt and raw customer payload (synthetic fixture values, not retained).",
    injectedFieldNames: ["ownerTenantId", "contactEmail", "apiKey", "rawPrompt", "rawPayload"],
    decision: result.decision,
    rejected: !result.safe && result.decision === "REJECTED_TENANT_ISOLATION_VIOLATION",
    findingCount: result.findings.length,
    findingKinds: [...new Set(result.findings.map((f) => f.kind))].sort(),
    findingPaths: [...new Set(result.findings.map((f) => f.path))].sort(),
    cleanControlDecision: control.decision,
    injectedValuesRetainedInSnapshot: false,
  };
}

function buildSnapshotUncached(): MultiscaleArtifactReuseSnapshot {
  const catalog = runArtifactCatalogExchangeEvaluation();
  const topo = buildTesseractTopologySnapshot();
  const field = buildLatentOpportunityFieldSnapshot();

  const source = catalog.manifest.structuralExchangeCatalog;
  const indexedArtifacts = source
    .map(indexExchangeEntry)
    .sort((a, b) => (a.artifactId < b.artifactId ? -1 : a.artifactId > b.artifactId ? 1 : 0));

  const sampleQueries: MultiscaleArtifactQueryResult[] = indexedArtifacts.map((a) =>
    rankIndexedArtifacts(indexedArtifacts, {
      queryId: "workload-class:" + a.workloadClass,
      targetVertexId: a.tesseractVertexId,
      preferredAxis: a.axis,
      preferredScaleTier: a.scaleTier,
    }),
  );
  const antipodalTarget = indexedArtifacts.length > 0 ? indexedArtifacts[0].tesseractVertexId ^ 0b1111 : 15;
  sampleQueries.push(
    rankIndexedArtifacts(indexedArtifacts, { queryId: "antipodal:" + antipodalTarget, targetVertexId: antipodalTarget }),
  );

  const artifactsPerAxis = { compute: 0, memory: 0, communication: 0, synchronization: 0 } as Record<TesseractAxis, number>;
  const artifactsPerScaleTier = { CELL: 0, CLUSTER: 0, GLOBAL: 0 } as Record<ScaleTier, number>;
  const artifactsPerVertex: Record<string, number> = {};
  for (const a of indexedArtifacts) {
    artifactsPerAxis[a.axis] += 1;
    artifactsPerScaleTier[a.scaleTier] += 1;
    artifactsPerVertex[a.tesseractCode] = (artifactsPerVertex[a.tesseractCode] ?? 0) + 1;
  }
  const indexedSources = new Set(indexedArtifacts.map((a) => a.m280ExchangeEntryId));
  const scaleTiersCovered = SCALE_TIERS.filter((t) => artifactsPerScaleTier[t] > 0);

  const body = {
    contract: M294_CONTRACT,
    milestone: "M294" as const,
    prPosition: M294_PR_POSITION,
    sequence: M294_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m280CatalogDigest: catalog.manifest.artifactCatalogManifestSha256,
    m280CatalogSealValid: verifyArtifactCatalogManifestSeal(catalog.manifest),
    m280CatalogDigestMatchesExpected: catalog.manifest.artifactCatalogManifestSha256 === M280_EXPECTED_CATALOG_SHA256,
    m288TopologyDigest: topo.tesseractTopologyManifestSha256,
    m288TopologySealValid: verifyTesseractTopologySeal(topo).valid,
    m288TopologyDigestMatchesExpected: topo.tesseractTopologyManifestSha256 === M288_EXPECTED_TOPOLOGY_SHA256,
    m290OpportunityFieldDigest: field.opportunityFieldManifestSha256,
    m290OpportunityFieldSealValid: verifyOpportunityFieldSeal(field).valid,
    m290OpportunityFieldDigestMatchesExpected:
      field.opportunityFieldManifestSha256 === M290_EXPECTED_OPPORTUNITY_FIELD_SHA256,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    indexedArtifacts,
    sampleQueries,
    tenantLeakageRejectionProbe: buildLeakageProbe(indexedArtifacts[0]),
    coverageSummary: {
      sourceExchangeArtifactCount: source.length,
      indexedArtifactCount: indexedArtifacts.length,
      allSourceArtifactsIndexed: source.every((s) => indexedSources.has(s.exchangeEntryId)),
      artifactsPerAxis,
      artifactsPerScaleTier,
      artifactsPerVertex,
      distinctVertexCount: Object.keys(artifactsPerVertex).length,
      scaleTiersCovered,
      allScaleTiersCovered: scaleTiersCovered.length === SCALE_TIERS.length,
      tenantPrivateEntriesExcluded: catalog.manifest.tenantPrivateCatalog.length,
      tenantPrivateExclusionReason: "TENANT_PRIVATE_SCOPE_NOT_TENANT_SAFE_FOR_STRUCTURAL_REUSE" as const,
    },
    honestyFooter: M294_HONESTY_FOOTER as typeof M294_HONESTY_FOOTER,
  };
  return { ...body, multiscaleArtifactReuseManifestSha256: canonicalSha256(body) };
}

let memoizedSnapshot: MultiscaleArtifactReuseSnapshot | null = null;

/** Memoized, deeply frozen M294 multiscale artifact reuse snapshot. */
export function buildMultiscaleArtifactReuseSnapshot(): MultiscaleArtifactReuseSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyMultiscaleArtifactReuseSeal(snapshot: MultiscaleArtifactReuseSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
  artifactIndexSealsValid: boolean;
} {
  const { multiscaleArtifactReuseManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  const artifactIndexSealsValid = snapshot.indexedArtifacts.every((a) => verifyArtifactIndexSeal(a));
  return {
    valid: expectedSha256 === multiscaleArtifactReuseManifestSha256 && artifactIndexSealsValid,
    expectedSha256,
    actualSha256: multiscaleArtifactReuseManifestSha256,
    artifactIndexSealsValid,
  };
}
