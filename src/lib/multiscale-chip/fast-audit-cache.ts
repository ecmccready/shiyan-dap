/**
 * M292 - First-Vertical Suture & Fast-Path Audit Cache (Multiscale Virtual Chip).
 *
 * Deterministic, read-only, in-process memoization of the landed first-vertical
 * Compute/Silicon builders:
 * - M277 sovereign audit bundle (buildSelfAdvancementAuditBundle)
 * - M278 workload intake, M279 dry-run estimator, M280 artifact catalog,
 *   M283 telemetry governance, M288 4D tesseract topology
 *
 * Suture problem: the M277 sovereign audit re-runs the full origin/main stack
 * several times and is expensive on a cold path. M281 (workspace/workbench
 * pipeline) and M282 (proof-acceptance certificate) each call M277 internally,
 * so stacking them turns one cold audit into several repeated audits. This
 * wrapper builds M277 once per process, deeply freezes it, and serves every
 * later read from the cache. M281 and M282 are carried as published reference
 * digests instead of being re-executed.
 *
 * The cache is transparent: cached payloads are the unmodified builder outputs,
 * and their upstream seals verify exactly as the raw outputs do.
 *
 * Honesty boundaries:
 * - CPU_LIVE is the sole live customer execution substrate.
 * - The multiscale virtual chip is SIMULATION_ONLY, evidenceOnly: true,
 *   canOverrideCpuGate: false.
 * - customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 * - Wall-clock latency telemetry is returned separately and never enters the
 *   hashed fastAuditCacheManifestSha256 payload.
 *
 * Pure in-memory cache: no writes, no persistence, no network.
 */

import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
  type SelfAdvancementAuditBundle,
} from "../self-advancement/self-advancement-audit-verifier";
import {
  runCanonicalWorkloadIntakeSuite,
  verifyWorkloadIntakeManifestSeal,
  type WorkloadIntakeManifest,
} from "../compute-loop/workload-intake-profiler";
import {
  runCanonicalDryRunEstimatorSuite,
  verifyDryRunEstimatorManifestSeal,
  type DryRunEstimatorManifest,
} from "../compute-loop/dry-run-vc-estimator";
import {
  runArtifactCatalogExchangeEvaluation,
  verifyArtifactCatalogManifestSeal,
  type ArtifactCatalogManifest,
} from "../compute-loop/artifact-catalog-exchange";
import {
  buildTelemetryGovernanceSnapshot,
  verifyTelemetryGovernanceSnapshotSeal,
  type TelemetryGovernanceSnapshot,
} from "../compute-loop/telemetry-governance-hook";
import {
  buildTesseractTopologySnapshot,
  canonicalSha256,
  verifyTesseractTopologySeal,
  type TesseractTopologySnapshot,
} from "./tesseract-topology";

export const M292_CONTRACT = "aethel.multiscale-chip.fast-audit-cache/1" as const;
export const M292_MILESTONE = "M292" as const;
export const M292_SCHEMA_VERSION = "m292-fast-audit-cache-manifest-v1" as const;
export const M292_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip Rollout" as const;

export const M292_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256 =
  "0a53c29b7a20865afba9c359b5a7ff76fdbcd6a65bacab3a7cb14ed0a010cb09" as const;
export const EXPECTED_M278_WORKLOAD_INTAKE_MANIFEST_SHA256 =
  "c3d5105f3bc00ea39f141ec5fde3cc1500aa0c664b43c43d3d0b81adc78f3a2f" as const;
export const EXPECTED_M279_DRY_RUN_ESTIMATOR_MANIFEST_SHA256 =
  "2aefdbfc362be56141b83fbf24f92fcce3a611d9025af8a1662e8cb138a18826" as const;
export const EXPECTED_M280_ARTIFACT_CATALOG_MANIFEST_SHA256 =
  "370436a161757c6f67ec526a96186daadc1bcda81af655c322c6511c16e4de2a" as const;
export const EXPECTED_M283_TELEMETRY_GOVERNANCE_MANIFEST_SHA256 =
  "2ffde15eb93803ec32e468e3cfc34351a451ba9173f12123b03044ffd9af115a" as const;
export const EXPECTED_M288_TESSERACT_TOPOLOGY_MANIFEST_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const REFERENCE_M281_PIPELINE_STATE_MACHINE_MANIFEST_SHA256 =
  "b056177e9283120ff7b67cffc58a6ef4bf1225cfbcb7bdb864029174f3d1daeb" as const;
export const REFERENCE_M282_ACCEPTANCE_CERTIFICATE_PACK_SHA256 =
  "41e39d84615f0df082fbe5f80f23a1bc093e4d3ce9631d0946e841805a5f8a06" as const;

export type CacheStatus = "COLD_BUILD" | "WARM_HIT";

export interface FastAuditCacheEntry<T> {
  readonly cacheKey: string;
  readonly payload: T;
  readonly payloadSha256: string;
  readonly cacheStatus: CacheStatus;
  readonly hitCount: number;
  readonly deeplyFrozen: boolean;
}

export interface FirstVerticalPackDigests {
  readonly m277SovereignAuditManifestSha256: string;
  readonly m278WorkloadIntakeManifestSha256: string;
  readonly m279DryRunEstimatorManifestSha256: string;
  readonly m280ArtifactCatalogManifestSha256: string;
  readonly m283TelemetryGovernanceManifestSha256: string;
  readonly m288TesseractTopologyManifestSha256: string;
}

export interface FirstVerticalPack {
  readonly packId: "M292_FIRST_VERTICAL_PACK";
  readonly readOnly: true;
  readonly sovereignAudit: SelfAdvancementAuditBundle;
  readonly workloadIntake: WorkloadIntakeManifest;
  readonly dryRunEstimator: DryRunEstimatorManifest;
  readonly artifactCatalog: ArtifactCatalogManifest;
  readonly telemetryGovernance: TelemetryGovernanceSnapshot;
  readonly tesseractTopology: TesseractTopologySnapshot;
  readonly digests: FirstVerticalPackDigests;
  readonly packSha256: string;
}

export interface FastAuditCacheCounters {
  readonly sovereignAuditBuilds: number;
  readonly sovereignAuditWarmHits: number;
  readonly firstVerticalPackBuilds: number;
  readonly firstVerticalPackWarmHits: number;
  readonly builderExecutions: Readonly<Record<LiveBuilderMilestone, number>>;
}

export type LiveBuilderMilestone = "M277" | "M278" | "M279" | "M280" | "M283" | "M288";

export interface AnchoredReferenceDigest {
  readonly milestone: "M281" | "M282";
  readonly modulePath: string;
  readonly digestField: string;
  readonly digestSha256: string;
  readonly digestSource: "PUBLISHED_ORIGIN_MAIN_REFERENCE";
  readonly rebuiltInColdPath: false;
  readonly reason: string;
}

export interface LiveDigestRecord {
  readonly milestone: LiveBuilderMilestone;
  readonly modulePath: string;
  readonly digestField: string;
  readonly digestSha256: string;
  readonly expectedSha256: string;
  readonly matchesExpected: boolean;
  readonly digestSource: "LIVE_BUILDER_VIA_FAST_PATH_CACHE";
  readonly sealVerified: boolean;
}

export interface FastAuditCacheSnapshotBody {
  readonly contract: typeof M292_CONTRACT;
  readonly schemaVersion: typeof M292_SCHEMA_VERSION;
  readonly milestone: typeof M292_MILESTONE;
  readonly sequence: typeof M292_SEQUENCE;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly cacheDesign: {
    readonly kind: "DETERMINISTIC_READ_ONLY_IN_PROCESS_MEMOIZATION";
    readonly scope: "PER_PROCESS";
    readonly payloadMutation: "DEEP_FROZEN";
    readonly semanticAlteration: "NONE_TRANSPARENT_PASSTHROUGH";
    readonly persistence: "NONE";
    readonly runtimeMetadataExcludedFromManifest: readonly string[];
  };
  readonly sutureProblemStatement: string;
  readonly sovereignAuditManifestSha256: string;
  readonly sovereignAuditVerdict: string;
  readonly liveDigests: readonly LiveDigestRecord[];
  readonly anchoredReferenceDigests: readonly AnchoredReferenceDigest[];
  readonly firstVerticalPackSha256: string;
  readonly allLiveDigestsMatchExpected: boolean;
  readonly allLiveSealsVerified: boolean;
  readonly honestyFooter: typeof M292_HONESTY_FOOTER;
}

export interface FastAuditCacheSnapshot extends FastAuditCacheSnapshotBody {
  readonly fastAuditCacheManifestSha256: string;
}

export interface FastAuditCacheLatencyTelemetry {
  readonly coldBuildMs: number;
  readonly warmHitMs: number;
  readonly speedupFactor: number;
  readonly packColdBuildMs: number;
  readonly packWarmHitMs: number;
  readonly packSpeedupFactor: number;
  readonly excludedFromManifestSha256: true;
  readonly note: string;
}

interface Slot<T> {
  payload: T | null;
  payloadSha256: string;
  hits: number;
}

const sovereignSlot: Slot<SelfAdvancementAuditBundle> = { payload: null, payloadSha256: "", hits: 0 };
const packSlot: Slot<FirstVerticalPack> = { payload: null, payloadSha256: "", hits: 0 };
const builderExecutions: Record<LiveBuilderMilestone, number> = {
  M277: 0,
  M278: 0,
  M279: 0,
  M280: 0,
  M283: 0,
  M288: 0,
};
let sovereignBuilds = 0;
let packBuilds = 0;

function deepFreeze<T>(value: T, seen: Set<object> = new Set<object>()): T {
  if (value === null || typeof value !== "object") return value;
  const obj = value as object;
  if (seen.has(obj)) return value;
  seen.add(obj);
  if (!Object.isFrozen(obj)) Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze((obj as Record<string, unknown>)[key], seen);
  }
  return value;
}

export function isDeeplyFrozen(value: unknown): boolean {
  if (value === null || typeof value !== "object") return true;
  if (!Object.isFrozen(value)) return false;
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (!isDeeplyFrozen((value as Record<string, unknown>)[key])) return false;
  }
  return true;
}

function buildSovereignAudit(): SelfAdvancementAuditBundle {
  if (sovereignSlot.payload === null) {
    builderExecutions.M277 += 1;
    sovereignBuilds += 1;
    const built = deepFreeze(buildSelfAdvancementAuditBundle());
    sovereignSlot.payload = built;
    sovereignSlot.payloadSha256 = built.sovereignAuditManifestSha256;
    sovereignSlot.hits = 0;
  }
  return sovereignSlot.payload;
}

/** Memoized M277 sovereign audit bundle, deeply frozen. */
export function getCachedSovereignAudit(): FastAuditCacheEntry<SelfAdvancementAuditBundle> {
  const wasCold = sovereignSlot.payload === null;
  const payload = buildSovereignAudit();
  if (!wasCold) sovereignSlot.hits += 1;
  return Object.freeze({
    cacheKey: "M277_SOVEREIGN_AUDIT",
    payload,
    payloadSha256: sovereignSlot.payloadSha256,
    cacheStatus: wasCold ? ("COLD_BUILD" as const) : ("WARM_HIT" as const),
    hitCount: sovereignSlot.hits,
    deeplyFrozen: isDeeplyFrozen(payload),
  });
}

function buildPack(): FirstVerticalPack {
  if (packSlot.payload === null) {
    packBuilds += 1;
    const sovereignAudit = buildSovereignAudit();
    builderExecutions.M278 += 1;
    const workloadIntake = runCanonicalWorkloadIntakeSuite();
    builderExecutions.M279 += 1;
    const dryRunEstimator = runCanonicalDryRunEstimatorSuite().manifest;
    builderExecutions.M280 += 1;
    const artifactCatalog = runArtifactCatalogExchangeEvaluation().manifest;
    builderExecutions.M283 += 1;
    const telemetryGovernance = buildTelemetryGovernanceSnapshot();
    builderExecutions.M288 += 1;
    const tesseractTopology = buildTesseractTopologySnapshot();
    const digests: FirstVerticalPackDigests = {
      m277SovereignAuditManifestSha256: sovereignAudit.sovereignAuditManifestSha256,
      m278WorkloadIntakeManifestSha256: workloadIntake.workloadIntakeManifestSha256,
      m279DryRunEstimatorManifestSha256: dryRunEstimator.dryRunEstimatorManifestSha256,
      m280ArtifactCatalogManifestSha256: artifactCatalog.artifactCatalogManifestSha256,
      m283TelemetryGovernanceManifestSha256: telemetryGovernance.telemetryGovernanceManifestSha256,
      m288TesseractTopologyManifestSha256: tesseractTopology.tesseractTopologyManifestSha256,
    };
    const pack: FirstVerticalPack = {
      packId: "M292_FIRST_VERTICAL_PACK",
      readOnly: true,
      sovereignAudit,
      workloadIntake,
      dryRunEstimator,
      artifactCatalog,
      telemetryGovernance,
      tesseractTopology,
      digests,
      packSha256: canonicalSha256(digests),
    };
    packSlot.payload = deepFreeze(pack);
    packSlot.payloadSha256 = pack.packSha256;
    packSlot.hits = 0;
  }
  return packSlot.payload;
}

/** Memoized combined first-vertical pack (M277 + M278 + M279 + M280 + M283 + M288), deeply frozen. */
export function getCachedFirstVerticalPack(): FastAuditCacheEntry<FirstVerticalPack> {
  const wasCold = packSlot.payload === null;
  const payload = buildPack();
  if (!wasCold) packSlot.hits += 1;
  return Object.freeze({
    cacheKey: "M292_FIRST_VERTICAL_PACK",
    payload,
    payloadSha256: packSlot.payloadSha256,
    cacheStatus: wasCold ? ("COLD_BUILD" as const) : ("WARM_HIT" as const),
    hitCount: packSlot.hits,
    deeplyFrozen: isDeeplyFrozen(payload),
  });
}

/** Explicit cache clear for controlled verification only. */
export function resetFastAuditCacheForTest(): void {
  sovereignSlot.payload = null;
  sovereignSlot.payloadSha256 = "";
  sovereignSlot.hits = 0;
  packSlot.payload = null;
  packSlot.payloadSha256 = "";
  packSlot.hits = 0;
  sovereignBuilds = 0;
  packBuilds = 0;
  for (const k of Object.keys(builderExecutions) as LiveBuilderMilestone[]) builderExecutions[k] = 0;
}

export function getFastAuditCacheCounters(): FastAuditCacheCounters {
  return Object.freeze({
    sovereignAuditBuilds: sovereignBuilds,
    sovereignAuditWarmHits: sovereignSlot.hits,
    firstVerticalPackBuilds: packBuilds,
    firstVerticalPackWarmHits: packSlot.hits,
    builderExecutions: Object.freeze({ ...builderExecutions }),
  });
}

function nowMs(): number {
  return performance.now();
}

/**
 * Runtime latency telemetry. Resets the cache, measures one cold sovereign
 * audit build and one warm hit, then one cold pack build and one warm pack hit.
 * Never hashed into fastAuditCacheManifestSha256. Leaves the cache warm.
 */
export function measureFastAuditCacheLatency(): FastAuditCacheLatencyTelemetry {
  resetFastAuditCacheForTest();
  let t0 = nowMs();
  getCachedSovereignAudit();
  const coldBuildMs = nowMs() - t0;
  t0 = nowMs();
  getCachedSovereignAudit();
  const warmHitMs = nowMs() - t0;
  t0 = nowMs();
  getCachedFirstVerticalPack();
  const packColdBuildMs = nowMs() - t0;
  t0 = nowMs();
  getCachedFirstVerticalPack();
  const packWarmHitMs = nowMs() - t0;
  const round = (x: number): number => Math.round(x * 1e6) / 1e6;
  return Object.freeze({
    coldBuildMs: round(coldBuildMs),
    warmHitMs: round(warmHitMs),
    speedupFactor: round(coldBuildMs / Math.max(warmHitMs, 1e-6)),
    packColdBuildMs: round(packColdBuildMs),
    packWarmHitMs: round(packWarmHitMs),
    packSpeedupFactor: round(packColdBuildMs / Math.max(packWarmHitMs, 1e-6)),
    excludedFromManifestSha256: true as const,
    note: "Host wall-clock telemetry; excluded from fastAuditCacheManifestSha256 so the manifest is identical across runs.",
  });
}

export const M292_SUTURE_PROBLEM_STATEMENT =
  "The landed M277 sovereign audit re-runs the full origin/main stack and costs roughly 44 seconds on a cold build. " +
  "M281 (workspace/workbench pipeline) and M282 (proof-acceptance certificate) each call M277 internally, so a downstream " +
  "consumer that stacks M277, M281 and M282 repeats the same audit several times and can stretch one cold path toward " +
  "roughly 300 seconds. The M292 fast-path cache builds M277 once per process, deeply freezes it, and serves every later " +
  "read (including the combined first-vertical pack for downstream studio APIs) from memory without re-execution. " +
  "M281 and M282 are anchored as published origin/main reference digests rather than re-executed in the cold path.";

function liveRecord(
  milestone: LiveBuilderMilestone,
  modulePath: string,
  digestField: string,
  digestSha256: string,
  expectedSha256: string,
  sealVerified: boolean,
): LiveDigestRecord {
  return Object.freeze({
    milestone,
    modulePath,
    digestField,
    digestSha256,
    expectedSha256,
    matchesExpected: digestSha256 === expectedSha256,
    digestSource: "LIVE_BUILDER_VIA_FAST_PATH_CACHE" as const,
    sealVerified,
  });
}

/** Canonical, deterministic, deeply frozen M292 suture manifest. */
export function buildFastAuditCacheSnapshot(): FastAuditCacheSnapshot {
  const pack = getCachedFirstVerticalPack().payload;
  const verdict = verifyAuditBundle(pack.sovereignAudit).verdict;
  const liveDigests: readonly LiveDigestRecord[] = Object.freeze([
    liveRecord(
      "M277",
      "src/lib/self-advancement/self-advancement-audit-verifier.ts",
      "sovereignAuditManifestSha256",
      pack.digests.m277SovereignAuditManifestSha256,
      EXPECTED_M277_SOVEREIGN_AUDIT_MANIFEST_SHA256,
      verifySelfAdvancementAuditBundleSeal(pack.sovereignAudit) && verdict === "AUDIT_VERIFIED",
    ),
    liveRecord(
      "M278",
      "src/lib/compute-loop/workload-intake-profiler.ts",
      "workloadIntakeManifestSha256",
      pack.digests.m278WorkloadIntakeManifestSha256,
      EXPECTED_M278_WORKLOAD_INTAKE_MANIFEST_SHA256,
      verifyWorkloadIntakeManifestSeal(pack.workloadIntake),
    ),
    liveRecord(
      "M279",
      "src/lib/compute-loop/dry-run-vc-estimator.ts",
      "dryRunEstimatorManifestSha256",
      pack.digests.m279DryRunEstimatorManifestSha256,
      EXPECTED_M279_DRY_RUN_ESTIMATOR_MANIFEST_SHA256,
      verifyDryRunEstimatorManifestSeal(pack.dryRunEstimator),
    ),
    liveRecord(
      "M280",
      "src/lib/compute-loop/artifact-catalog-exchange.ts",
      "artifactCatalogManifestSha256",
      pack.digests.m280ArtifactCatalogManifestSha256,
      EXPECTED_M280_ARTIFACT_CATALOG_MANIFEST_SHA256,
      verifyArtifactCatalogManifestSeal(pack.artifactCatalog),
    ),
    liveRecord(
      "M283",
      "src/lib/compute-loop/telemetry-governance-hook.ts",
      "telemetryGovernanceManifestSha256",
      pack.digests.m283TelemetryGovernanceManifestSha256,
      EXPECTED_M283_TELEMETRY_GOVERNANCE_MANIFEST_SHA256,
      verifyTelemetryGovernanceSnapshotSeal(pack.telemetryGovernance),
    ),
    liveRecord(
      "M288",
      "src/lib/multiscale-chip/tesseract-topology.ts",
      "tesseractTopologyManifestSha256",
      pack.digests.m288TesseractTopologyManifestSha256,
      EXPECTED_M288_TESSERACT_TOPOLOGY_MANIFEST_SHA256,
      verifyTesseractTopologySeal(pack.tesseractTopology).valid,
    ),
  ]);
  const anchoredReferenceDigests: readonly AnchoredReferenceDigest[] = Object.freeze([
    Object.freeze({
      milestone: "M281" as const,
      modulePath: "src/lib/compute-loop/workspace-workbench-pipeline.ts",
      digestField: "pipelineStateMachineManifestSha256",
      digestSha256: REFERENCE_M281_PIPELINE_STATE_MACHINE_MANIFEST_SHA256,
      digestSource: "PUBLISHED_ORIGIN_MAIN_REFERENCE" as const,
      rebuiltInColdPath: false as const,
      reason: "M281 calls buildSelfAdvancementAuditBundle internally; anchored instead of re-executed.",
    }),
    Object.freeze({
      milestone: "M282" as const,
      modulePath: "src/lib/compute-loop/proof-acceptance-certificate.ts",
      digestField: "acceptanceCertificatePackSha256",
      digestSha256: REFERENCE_M282_ACCEPTANCE_CERTIFICATE_PACK_SHA256,
      digestSource: "PUBLISHED_ORIGIN_MAIN_REFERENCE" as const,
      rebuiltInColdPath: false as const,
      reason: "M282 calls buildSelfAdvancementAuditBundle internally; anchored instead of re-executed.",
    }),
  ]);
  const body: FastAuditCacheSnapshotBody = {
    contract: M292_CONTRACT,
    schemaVersion: M292_SCHEMA_VERSION,
    milestone: M292_MILESTONE,
    sequence: M292_SEQUENCE,
    executionSubstrate: "SIMULATION_ONLY",
    liveCustomerSubstrate: "CPU_LIVE",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalChipStatus: "NOT_ESTABLISHED",
    scp4dStatus: "STUB_ONLY",
    gpuTpuStatus: "NOT_AVAILABLE",
    cacheDesign: Object.freeze({
      kind: "DETERMINISTIC_READ_ONLY_IN_PROCESS_MEMOIZATION" as const,
      scope: "PER_PROCESS" as const,
      payloadMutation: "DEEP_FROZEN" as const,
      semanticAlteration: "NONE_TRANSPARENT_PASSTHROUGH" as const,
      persistence: "NONE" as const,
      runtimeMetadataExcludedFromManifest: Object.freeze([
        "cacheStatus",
        "hitCount",
        "builderExecutions",
        "coldBuildMs",
        "warmHitMs",
        "speedupFactor",
      ]),
    }),
    sutureProblemStatement: M292_SUTURE_PROBLEM_STATEMENT,
    sovereignAuditManifestSha256: pack.digests.m277SovereignAuditManifestSha256,
    sovereignAuditVerdict: verdict,
    liveDigests,
    anchoredReferenceDigests,
    firstVerticalPackSha256: pack.packSha256,
    allLiveDigestsMatchExpected: liveDigests.every((d) => d.matchesExpected),
    allLiveSealsVerified: liveDigests.every((d) => d.sealVerified),
    honestyFooter: M292_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, fastAuditCacheManifestSha256: canonicalSha256(body) });
}

export function verifyFastAuditCacheSeal(snapshot: unknown): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  if (snapshot === null || typeof snapshot !== "object") {
    return { valid: false, expectedSha256: "", actualSha256: "" };
  }
  const rec = snapshot as Record<string, unknown>;
  const actual = rec.fastAuditCacheManifestSha256;
  const body: Record<string, unknown> = {};
  for (const key of Object.keys(rec)) {
    if (key !== "fastAuditCacheManifestSha256") body[key] = rec[key];
  }
  const expectedSha256 = canonicalSha256(body);
  const actualSha256 = typeof actual === "string" ? actual : "";
  return {
    valid: actualSha256.length === 64 && expectedSha256 === actualSha256,
    expectedSha256,
    actualSha256,
  };
}
