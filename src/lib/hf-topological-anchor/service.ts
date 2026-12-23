/**
 * M213 - Hugging Face Archive Reference & Root Topological Anchor Service
 * Contract: aethel.hf-topological-anchor/1
 *
 * Orchestrates:
 *   Stage 1: COMPUTE_SILICON vertical admission, license & resolution validation
 *   Stage 2: Read-only HF archive resolution (deterministic snapshot by default,
 *            optional live read-only Hub probe with fail-closed snapshot fallback)
 *   Stage 3: M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and
 *            prior anchor lineage hydration across cold restarts
 *   Stage 4: M210 CPU_LIVE predictive topology selection (M172 bit-exact oracle,
 *            6-component full cost)
 *   Stage 5: Memory / Model / Marketplace tri-anchor binding, M202 persistence,
 *            and signed hash-chained HfTopologicalAnchorCertificate
 */
import crypto from "node:crypto";
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import {
  PredictiveTopologyValueError,
  PredictiveTopologyValueService,
} from "../predictive-topology-value";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANCHOR_GENESIS_DIGEST,
  BOUNDARY_STRIP,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  FRONT_DOOR_VERTICAL,
  HF_ARCHIVE_REFERENCE_SCHEMA,
  HF_ARCHIVE_RESOLUTION_REQUESTS,
  HF_DATASET_API_URL,
  HF_DATASET_REPO,
  HF_DATASET_TREE_API_URL,
  HF_HUB_NAMESPACE,
  HF_HUB_PROFILE_URL,
  HF_LATEST_Z_URL,
  HF_LIVE_PROBE_TIMEOUT_MS,
  HF_SNAPSHOT_DATASET_SHA,
  HF_SNAPSHOT_FILE_INVENTORY,
  HF_SNAPSHOT_LATEST_Z_SHA256,
  HF_SNAPSHOT_LATEST_Z_TEXT,
  HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  archiveReferenceSealFields,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  summarizeInventory,
  timingSafeHexEqual,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type HfAnchorCpuLiveFamilySummary,
  type HfAnchorCpuLiveProof,
  type HfAnchorVerificationResult,
  type HfArchiveFileEntry,
  type HfArchiveReference,
  type HfArchiveResolutionMode,
  type HfArchiveResolutionRequest,
  type HfLiveProbeReport,
  type HfMarketplaceAnchor,
  type HfMemoryAnchor,
  type HfModelAnchor,
  type HfTopologicalAnchorCertificate,
  type HfTopologicalAnchorCertificatePayload,
  type HfTriAnchorBinding,
  type HfVirtualSiliconAnnex,
} from "./contract";

export type HfTopologicalAnchorErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_LICENSE_ID"
  | "INVALID_RESOLUTION_MODE"
  | "SIGNING_SECRET_REQUIRED";

export class HfTopologicalAnchorError extends Error {
  readonly code: HfTopologicalAnchorErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: HfTopologicalAnchorErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "HfTopologicalAnchorError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunHfTopologicalAnchorInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly licenseId?: string;
  readonly resolutionMode?: string;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunHfTopologicalAnchorOutput {
  readonly certificate: HfTopologicalAnchorCertificate;
  readonly markdown: string;
}

export const HF_ANCHOR_LINEAGE_MARKER = "M213_HF_TOPOLOGICAL_ANCHOR:" as const;

interface PersistedAnchorEntry {
  readonly anchorSeq: number;
  readonly certificateDigest: string;
  readonly prevCertificateDigest: string;
  readonly archiveRootDigest: string;
  readonly cpuLiveDossierDigest: string;
  readonly triAnchorDigest: string;
  readonly instanceId: string;
}

/** Injectable read-only GET fetch (used by verification to exercise fallback paths). */
export type HfReadOnlyFetch = (
  url: string,
  init: { readonly method: "GET"; readonly signal: AbortSignal; readonly redirect: "follow" }
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}>;

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function isResolutionRequest(value: string): value is HfArchiveResolutionRequest {
  return (HF_ARCHIVE_RESOLUTION_REQUESTS as readonly string[]).includes(value);
}

function sha256HexOfText(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function parsePersistedAnchorEntries(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedAnchorEntry[] {
  const entries: PersistedAnchorEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(HF_ANCHOR_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(HF_ANCHOR_LINEAGE_MARKER.length));
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.anchorSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevCertificateDigest === "string" &&
      typeof obj.archiveRootDigest === "string" &&
      typeof obj.cpuLiveDossierDigest === "string" &&
      typeof obj.triAnchorDigest === "string" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        anchorSeq: obj.anchorSeq,
        certificateDigest: obj.certificateDigest,
        prevCertificateDigest: obj.prevCertificateDigest,
        archiveRootDigest: obj.archiveRootDigest,
        cpuLiveDossierDigest: obj.cpuLiveDossierDigest,
        triAnchorDigest: obj.triAnchorDigest,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.anchorSeq - b.anchorSeq);
}

function buildArchiveReference(
  resolutionMode: HfArchiveResolutionMode,
  datasetSha: string,
  latestZDigest: string,
  files: readonly HfArchiveFileEntry[],
  liveProbe: HfLiveProbeReport
): HfArchiveReference {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const seal = archiveReferenceSealFields({
    hubNamespace: HF_HUB_NAMESPACE,
    datasetRepo: HF_DATASET_REPO,
    datasetSha,
    latestZDigest,
    artifactInventorySummary: summarizeInventory(sorted),
    readOnly: true,
    unauthenticatedWritesPermitted: false,
  });
  const archiveRootDigest = digestOf(seal);
  const snapshotRoot = digestOf(
    archiveReferenceSealFields({
      hubNamespace: HF_HUB_NAMESPACE,
      datasetRepo: HF_DATASET_REPO,
      datasetSha: HF_SNAPSHOT_DATASET_SHA,
      latestZDigest: HF_SNAPSHOT_LATEST_Z_SHA256,
      artifactInventorySummary: summarizeInventory(HF_SNAPSHOT_FILE_INVENTORY),
      readOnly: true,
      unauthenticatedWritesPermitted: false,
    })
  );
  return deepFreeze({
    schema: HF_ARCHIVE_REFERENCE_SCHEMA,
    hubProfileUrl: HF_HUB_PROFILE_URL,
    datasetApiUrl: HF_DATASET_API_URL,
    latestZUrl: HF_LATEST_Z_URL,
    ...seal,
    resolutionMode,
    matchesVerifiedSnapshot: archiveRootDigest === snapshotRoot,
    fileInventory: sorted,
    liveProbe,
    archiveRootDigest,
  });
}

export function buildDeterministicArchiveSnapshot(
  liveProbe: HfLiveProbeReport
): HfArchiveReference {
  if (sha256HexOfText(HF_SNAPSHOT_LATEST_Z_TEXT) !== HF_SNAPSHOT_LATEST_Z_SHA256) {
    throw new HfTopologicalAnchorError(
      "INVALID_REQUEST",
      "Embedded HF archive snapshot latest-z.json bytes do not match the verified digest.",
      500
    );
  }
  return buildArchiveReference(
    "DETERMINISTIC_ARCHIVE_SNAPSHOT",
    HF_SNAPSHOT_DATASET_SHA,
    HF_SNAPSHOT_LATEST_Z_SHA256,
    HF_SNAPSHOT_FILE_INVENTORY,
    liveProbe
  );
}

function parseTreeFiles(raw: unknown): HfArchiveFileEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const files: HfArchiveFileEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return null;
    const obj = item as Record<string, unknown>;
    if (obj.type !== "file") continue;
    if (
      typeof obj.path !== "string" ||
      typeof obj.oid !== "string" ||
      typeof obj.size !== "number"
    ) {
      return null;
    }
    files.push({ path: obj.path, oid: obj.oid, size: obj.size });
  }
  return files.length > 0 ? files : null;
}

/**
 * Resolves the HF archive reference. Default: deterministic snapshot (offline-safe,
 * CI-deterministic). When LIVE_HUB_PROBE is requested, performs read-only GET
 * probes only; any failure, timeout, or malformed response falls back to the
 * snapshot labelled DETERMINISTIC_ARCHIVE_SNAPSHOT with the fallback reason.
 */
export async function resolveHfArchiveReference(
  requested: HfArchiveResolutionRequest,
  fetchImpl?: HfReadOnlyFetch,
  timeoutMs: number = HF_LIVE_PROBE_TIMEOUT_MS
): Promise<HfArchiveReference> {
  if (requested !== "LIVE_HUB_PROBE") {
    return buildDeterministicArchiveSnapshot({
      requested: false,
      attempted: false,
      datasetApiOk: false,
      treeApiOk: false,
      latestZOk: false,
      observedDatasetSha: null,
      fallbackReason: null,
      readOnlyGetRequestsOnly: true,
      timeoutMs,
    });
  }

  const doFetch: HfReadOnlyFetch =
    fetchImpl ??
    ((url, init) =>
      fetch(url, { method: init.method, signal: init.signal, redirect: init.redirect }));

  let datasetApiOk = false;
  let treeApiOk = false;
  let latestZOk = false;
  let observedDatasetSha: string | null = null;
  let fallbackReason: string | null = null;
  let treeFiles: HfArchiveFileEntry[] | null = null;
  let latestZDigest: string | null = null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const init = { method: "GET" as const, signal: controller.signal, redirect: "follow" as const };
    const [apiRes, treeRes, latestRes] = await Promise.all([
      doFetch(HF_DATASET_API_URL, init),
      doFetch(HF_DATASET_TREE_API_URL, init),
      doFetch(HF_LATEST_Z_URL, init),
    ]);
    if (apiRes.ok) {
      const info: unknown = await apiRes.json();
      if (typeof info === "object" && info !== null) {
        const sha = (info as Record<string, unknown>).sha;
        if (typeof sha === "string" && /^[0-9a-f]{40}$/.test(sha)) {
          observedDatasetSha = sha;
          datasetApiOk = true;
        }
      }
    }
    if (treeRes.ok) {
      treeFiles = parseTreeFiles(await treeRes.json());
      treeApiOk = treeFiles !== null;
    }
    if (latestRes.ok) {
      const text = await latestRes.text();
      if (text.length > 0) {
        latestZDigest = sha256HexOfText(text);
        latestZOk = true;
      }
    }
    if (!datasetApiOk || !treeApiOk || !latestZOk) {
      fallbackReason =
        "LIVE_HUB_PROBE_INCOMPLETE(datasetApi=" +
        String(apiRes.status) +
        ",treeApi=" +
        String(treeRes.status) +
        ",latestZ=" +
        String(latestRes.status) +
        ")";
    }
  } catch (err: unknown) {
    fallbackReason =
      "LIVE_HUB_UNREACHABLE(" + (err instanceof Error ? err.name : "unknown") + ")";
  } finally {
    clearTimeout(timer);
  }

  const probeBase = {
    requested: true,
    attempted: true,
    datasetApiOk,
    treeApiOk,
    latestZOk,
    observedDatasetSha,
    readOnlyGetRequestsOnly: true as const,
    timeoutMs,
  };

  if (
    datasetApiOk &&
    treeApiOk &&
    latestZOk &&
    observedDatasetSha !== null &&
    treeFiles !== null &&
    latestZDigest !== null
  ) {
    return buildArchiveReference("LIVE_HUB_VERIFIED", observedDatasetSha, latestZDigest, treeFiles, {
      ...probeBase,
      fallbackReason: null,
    });
  }

  return buildDeterministicArchiveSnapshot({
    ...probeBase,
    fallbackReason: fallbackReason ?? "LIVE_HUB_PROBE_INCOMPLETE",
  });
}

function omitDigest<T extends Record<string, unknown>>(obj: T, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj)) {
    if (k !== key) out[k] = obj[k];
  }
  return out;
}

export class HfTopologicalAnchorService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly m210Service: PredictiveTopologyValueService;
  readonly defaultInstanceId: string;
  private readonly fetchImpl?: HfReadOnlyFetch;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m213-hf-anchor-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.fetchImpl = fetchImpl;
    this.m210Service = new PredictiveTopologyValueService(durableStore, defaultInstanceId);
  }

  async runAnchor(input: RunHfTopologicalAnchorInput): Promise<RunHfTopologicalAnchorOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new HfTopologicalAnchorError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new HfTopologicalAnchorError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M213 HF topological anchor serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new HfTopologicalAnchorError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }
    const licenseId: FlywheelDesignLicenseId = rawLicense;

    const rawResolution = input.resolutionMode ?? "DETERMINISTIC_ARCHIVE_SNAPSHOT";
    if (!isResolutionRequest(rawResolution)) {
      throw new HfTopologicalAnchorError(
        "INVALID_RESOLUTION_MODE",
        "resolutionMode must be one of " + HF_ARCHIVE_RESOLUTION_REQUESTS.join(", ") + ".",
        400,
        { receivedResolutionMode: rawResolution }
      );
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new HfTopologicalAnchorError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M213 HF topological anchor certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;
    const includeAnnex = input.includeVirtualSiliconAnnex === true;

    // Stage 3: hydrate M202 durable SQL state first so ledger tampering fails closed
    // (409 LEDGER_TAMPER_DETECTED) before any archive or CPU_LIVE work.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);

    // Stage 2: read-only HF archive resolution.
    const archiveReference = await resolveHfArchiveReference(rawResolution, this.fetchImpl);
    const archiveRootDigest = archiveReference.archiveRootDigest;

    // Stage 4: M210 CPU_LIVE predictive topology selection.
    let m210Result;
    try {
      m210Result = await this.m210Service.runPredictiveTopologyValue({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: input.workloadFamilies ?? DEFAULT_MULTI_FAMILY_PORTFOLIO,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        includeTheoreticalTopologyAnnex: includeAnnex,
        signingSecret,
      });
    } catch (err: unknown) {
      if (err instanceof PredictiveTopologyValueError) {
        throw new HfTopologicalAnchorError(
          err.code === "VERTICAL_SEPARATION_VIOLATION"
            ? "VERTICAL_SEPARATION_VIOLATION"
            : "INVALID_REQUEST",
          err.message,
          err.httpStatus,
          err.detail
        );
      }
      throw err;
    }

    const m210Dossier = m210Result.dossier;
    const m210Payload = m210Dossier.payload;
    const summary = m210Payload.customerValueSummary;
    const cpuLiveDossierDigest = m210Dossier.payloadDigest;

    const familySummaries: HfAnchorCpuLiveFamilySummary[] = m210Payload.familyResults.map((fr) => ({
      familyId: fr.familyId,
      selectedTopology: fr.selectedTopology,
      verdict: fr.verdict,
      baselineMedianOutPerSec: fr.baselineMedianOutPerSec,
      selectedMedianOutPerSec: fr.selectedMedianOutPerSec,
      medianNetImprovementRatio: fr.medianNetImprovementRatio,
      selectedMedianFullCostMs: fr.selectedMedianFullCostMs,
      allBitExactParity: fr.allBitExactParity,
      allTrialsFullCostVerified: fr.allTrialsFullCostVerified,
      netRegretProtected: fr.netRegretProtected,
    }));
    const intSort = familySummaries.find((f) => f.familyId === "int-sort");

    const cpuLiveProof: HfAnchorCpuLiveProof = {
      substrate: "CPU_LIVE",
      sourceContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      cpuLiveDossierDigest,
      dossierSignature: m210Dossier.signature,
      m210DossierSequence: m210Payload.dossierSequence,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilies: m210Payload.familyResults.map((fr) => fr.familyId),
      verifiedValueFamilies: summary.verifiedValueFamilies,
      baselineRetainedFamilies: summary.baselineRetainedFamilies,
      totalPairedTrials: summary.totalPairedTrials,
      totalTrialsPassingParity: summary.totalTrialsPassingParity,
      allBitExactParity: summary.allBitExactParity,
      allTrialsFullCostVerified: summary.allTrialsFullCostVerified,
      customerValueGatePassed: summary.customerValueGatePassed,
      bestVerifiedFamilyId: summary.bestVerifiedFamilyId,
      bestVerifiedMedianNetRatio: summary.bestVerifiedMedianNetRatio,
      intSortMedianNetImprovementRatio: intSort ? intSort.medianNetImprovementRatio : null,
      meanPredictionCalibrationError: summary.meanPredictionCalibrationError,
      familySummaries,
    };

    // Stage 5: lineage, persistence, tri-anchor binding.
    const hydratedAfterM210 = await this.durableStore.loadTenantState(tenantId);
    const priorAnchors = parsePersistedAnchorEntries(hydratedAfterM210.decisionRecords);
    const anchorSeq = priorAnchors.length + 1;
    const prevCertificateDigest =
      priorAnchors.length > 0
        ? priorAnchors[priorAnchors.length - 1].certificateDigest
        : ANCHOR_GENESIS_DIGEST;
    const issuedAt = new Date().toISOString();

    const certificateId =
      "m213-hf-anchor-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-seq" +
      String(anchorSeq) +
      "-" +
      archiveRootDigest.slice(0, 10);

    const endogenousMirrorSelfCalibrationDigest = digestOf({
      cpuLiveDossierDigest,
      meanPredictionCalibrationError: summary.meanPredictionCalibrationError,
      predictions: m210Payload.familyResults.map((fr) => ({
        familyId: fr.familyId,
        preRunPrediction: fr.preRunPrediction,
        predictedNetImprovementRatio: fr.predictedNetImprovementRatio,
        predictionCalibrationError: fr.predictionCalibrationError,
        predictionSource: fr.predictionSource,
      })),
    });

    const modelSeal = {
      anchorKind: "MODEL" as const,
      substrate: "CPU_LIVE" as const,
      selectorContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      cpuLiveDossierDigest,
      endogenousMirrorSelfCalibrationDigest,
      meanPredictionCalibrationError: summary.meanPredictionCalibrationError,
      selectedTopologies: m210Payload.familyResults.map((fr) => ({
        familyId: fr.familyId,
        selectedTopology: fr.selectedTopology,
        predictedTopology: fr.preRunPrediction.predictedTopology,
      })),
      allBitExactParity: summary.allBitExactParity,
    };
    const modelAnchor: HfModelAnchor = { ...modelSeal, modelAnchorDigest: digestOf(modelSeal) };

    const provenancePointerDigest = digestOf({
      compatibleContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      archiveRootDigest,
      cpuLiveDossierDigest,
      licenseId,
      tenantId,
    });
    const marketplaceSeal = {
      anchorKind: "MARKETPLACE" as const,
      compatibleContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      licenseId,
      licensePolicy: VALID_DESIGN_LICENSES,
      commercialReuseAllowed: licenseId === "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      provenancePointerDigest,
      billingMutationExecuted: false as const,
      stripeWritesExecuted: false as const,
      outboundExecuted: false as const,
    };
    const marketplaceAnchor: HfMarketplaceAnchor = {
      ...marketplaceSeal,
      marketplaceAnchorDigest: digestOf(marketplaceSeal),
    };

    // Persist anchor lineage into M202 SQL at the next epoch. The certificate is
    // sealed first (memory anchor binds the pre-append M202 head digests), then the
    // sealed certificate digest is recorded in the M202 decision rationale so the
    // next instance can verify exact anchor lineage continuity after a cold restart.
    const anchorEpoch = hydratedAfterM210.currentEpoch + 1;
    const anchorFeedbackSeq = hydratedAfterM210.feedbackEntries.length + 1;
    const anchorDecisionSeq = hydratedAfterM210.decisionRecords.length + 1;
    const latestFeedback =
      hydratedAfterM210.feedbackEntries[hydratedAfterM210.feedbackEntries.length - 1];
    const latestDecision =
      hydratedAfterM210.decisionRecords[hydratedAfterM210.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new HfTopologicalAnchorError(
        "INVALID_REQUEST",
        "M210 did not persist M202 durable feedback and decision records.",
        500
      );
    }

    const priorInstances = new Set(priorAnchors.map((a) => a.instanceId));
    const memorySeal = {
      anchorKind: "MEMORY" as const,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      datasetRepo: HF_DATASET_REPO,
      datasetSha: archiveReference.datasetSha,
      archiveRootDigest,
      resolutionMode: archiveReference.resolutionMode,
      durableContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      experienceReuseContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      m202PriorEpoch: hydratedBefore.currentEpoch,
      m202PersistedEpoch: anchorEpoch,
      m202FeedbackHeadDigest: hydratedAfterM210.feedbackHeadDigest,
      m202DecisionHeadDigest: hydratedAfterM210.decisionHeadDigest,
      priorAnchorCount: priorAnchors.length,
      priorAnchorCertificateDigests: priorAnchors.map((a) => a.certificateDigest),
      coldRestartHydrated: priorAnchors.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous:
        priorAnchors.length === 0
          ? prevCertificateDigest === ANCHOR_GENESIS_DIGEST
          : prevCertificateDigest === priorAnchors[priorAnchors.length - 1].certificateDigest &&
            priorAnchors.every(
              (a, i) =>
                a.anchorSeq === i + 1 &&
                a.prevCertificateDigest ===
                  (i === 0 ? ANCHOR_GENESIS_DIGEST : priorAnchors[i - 1].certificateDigest)
            ),
    };
    const memoryAnchor: HfMemoryAnchor = {
      ...memorySeal,
      memoryAnchorDigest: digestOf(memorySeal),
    };

    const triAnchorDigest = digestOf({
      memoryAnchorDigest: memoryAnchor.memoryAnchorDigest,
      modelAnchorDigest: modelAnchor.modelAnchorDigest,
      marketplaceAnchorDigest: marketplaceAnchor.marketplaceAnchorDigest,
    });
    const triAnchorBinding: HfTriAnchorBinding = {
      memoryAnchorDigest: memoryAnchor.memoryAnchorDigest,
      modelAnchorDigest: modelAnchor.modelAnchorDigest,
      marketplaceAnchorDigest: marketplaceAnchor.marketplaceAnchorDigest,
      triAnchorDigest,
      recursiveSelfRootDigest: digestOf({
        triAnchorDigest,
        archiveRootDigest,
        prevCertificateDigest,
        anchorSeq,
      }),
    };

    let virtualSiliconAnnex: HfVirtualSiliconAnnex | null = null;
    if (includeAnnex && m210Payload.theoreticalTopologyAnnex !== null) {
      const src = m210Payload.theoreticalTopologyAnnex;
      virtualSiliconAnnex = {
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
        hardwareReadiness: "NOT_ESTABLISHED",
        mixedIntoCpuLiveMetrics: false,
        hierarchyOrder: ["CELL", "CLUSTER", "GLOBAL"],
        physicalBoardStatus: "needs real board",
        sourceAnnex: src,
        annexDigest: digestOf(src),
      };
    }

    const payload: HfTopologicalAnchorCertificatePayload = {
      schema: HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA,
      contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      certificateId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      instanceId,
      anchorSeq,
      prevCertificateDigest,
      issuedAt,
      archiveReference,
      archiveRootDigest,
      cpuLiveProof,
      memoryAnchor,
      modelAnchor,
      marketplaceAnchor,
      triAnchorBinding,
      virtualSiliconAnnex,
      commercialSafety: {
        billingMutationExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: HfTopologicalAnchorCertificate = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: anchorFeedbackSeq,
      epoch: anchorEpoch,
      prevEntryDigest: hydratedAfterM210.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: cpuLiveProof.allBitExactParity,
      totalVerifiedOutcomes: latestFeedback.payload.totalVerifiedOutcomes,
      totalBaselineComputeMs: latestFeedback.payload.totalBaselineComputeMs,
      totalOptimizedComputeMs: latestFeedback.payload.totalOptimizedComputeMs,
      baselineOutcomesPerSec: latestFeedback.payload.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: latestFeedback.payload.optimizedOutcomesPerSec,
      efficiencyRatio: latestFeedback.payload.efficiencyRatio,
      familyMeasurements: latestFeedback.payload.familyMeasurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const persistedEntry: PersistedAnchorEntry = {
      anchorSeq,
      certificateDigest: payloadDigest,
      prevCertificateDigest,
      archiveRootDigest,
      cpuLiveDossierDigest,
      triAnchorDigest,
      instanceId,
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: anchorDecisionSeq,
      epoch: anchorEpoch,
      prevDecisionDigest: hydratedAfterM210.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: HF_ANCHOR_LINEAGE_MARKER + canonicalJson(persistedEntry),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision.payload.priorTopFamily,
      nextTopFamily: latestDecision.payload.nextTopFamily,
      informedByPriorInstances: latestDecision.payload.informedByPriorInstances,
      rankedPriors: latestDecision.payload.rankedPriors,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };

    await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: hydratedAfterM210.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderHfAnchorMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: HfTopologicalAnchorCertificate,
    signingSecret: string
  ): HfAnchorVerificationResult {
    const errors: string[] = [];
    const p = certificate.payload;

    const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
    if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

    const signatureMatch = timingSafeHexEqual(
      hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest),
      certificate.signature
    );
    if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

    const ref = p.archiveReference;
    const recomputedRoot = digestOf(archiveReferenceSealFields(ref));
    const archiveRootDigestMatch =
      timingSafeHexEqual(recomputedRoot, ref.archiveRootDigest) &&
      timingSafeHexEqual(recomputedRoot, p.archiveRootDigest) &&
      timingSafeHexEqual(recomputedRoot, p.memoryAnchor.archiveRootDigest) &&
      ref.readOnly === true &&
      ref.unauthenticatedWritesPermitted === false &&
      ref.datasetRepo === HF_DATASET_REPO &&
      ref.hubNamespace === HF_HUB_NAMESPACE &&
      timingSafeHexEqual(summarizeInventory(ref.fileInventory).inventoryDigest, ref.artifactInventorySummary.inventoryDigest);
    if (!archiveRootDigestMatch) errors.push("archiveRootDigest mismatch (HF archive reference tampered).");

    const memOk = timingSafeHexEqual(
      digestOf(omitDigest({ ...p.memoryAnchor }, "memoryAnchorDigest")),
      p.memoryAnchor.memoryAnchorDigest
    );
    const modelOk = timingSafeHexEqual(
      digestOf(omitDigest({ ...p.modelAnchor }, "modelAnchorDigest")),
      p.modelAnchor.modelAnchorDigest
    );
    const marketOk = timingSafeHexEqual(
      digestOf(omitDigest({ ...p.marketplaceAnchor }, "marketplaceAnchorDigest")),
      p.marketplaceAnchor.marketplaceAnchorDigest
    );
    const tri = p.triAnchorBinding;
    const triAnchorMatch =
      memOk &&
      modelOk &&
      marketOk &&
      tri.memoryAnchorDigest === p.memoryAnchor.memoryAnchorDigest &&
      tri.modelAnchorDigest === p.modelAnchor.modelAnchorDigest &&
      tri.marketplaceAnchorDigest === p.marketplaceAnchor.marketplaceAnchorDigest &&
      timingSafeHexEqual(
        digestOf({
          memoryAnchorDigest: tri.memoryAnchorDigest,
          modelAnchorDigest: tri.modelAnchorDigest,
          marketplaceAnchorDigest: tri.marketplaceAnchorDigest,
        }),
        tri.triAnchorDigest
      ) &&
      timingSafeHexEqual(
        digestOf({
          triAnchorDigest: tri.triAnchorDigest,
          archiveRootDigest: p.archiveRootDigest,
          prevCertificateDigest: p.prevCertificateDigest,
          anchorSeq: p.anchorSeq,
        }),
        tri.recursiveSelfRootDigest
      );
    if (!triAnchorMatch) errors.push("Memory/Model/Marketplace tri-anchor binding mismatch.");

    const cpuLiveBindingValid =
      p.cpuLiveProof.substrate === "CPU_LIVE" &&
      p.cpuLiveProof.allBitExactParity === true &&
      p.cpuLiveProof.allTrialsFullCostVerified === true &&
      p.modelAnchor.cpuLiveDossierDigest === p.cpuLiveProof.cpuLiveDossierDigest;
    if (!cpuLiveBindingValid) errors.push("CPU_LIVE proof binding invalid.");

    let annexIsolationValid = true;
    if (p.virtualSiliconAnnex !== null) {
      const a = p.virtualSiliconAnnex;
      annexIsolationValid =
        a.substrate === "SIMULATION_ONLY" &&
        a.evidenceOnly === true &&
        a.mixedIntoCpuLiveMetrics === false &&
        a.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
        a.physicalBoardStatus === "needs real board" &&
        a.sourceAnnex.substrate === "SIMULATION_ONLY" &&
        a.sourceAnnex.mixedIntoCpuLiveMetrics === false &&
        timingSafeHexEqual(digestOf(a.sourceAnnex), a.annexDigest);
    }
    if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

    const s = p.commercialSafety;
    const truthBoundariesValid =
      p.schema === HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA &&
      p.contract === HF_TOPOLOGICAL_ANCHOR_CONTRACT &&
      p.verticalId === FRONT_DOOR_VERTICAL &&
      s.billingMutationExecuted === false &&
      s.outboundExecuted === false &&
      s.humanApprovalExecuted === false &&
      s.huggingFaceWritesExecuted === false &&
      s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
      p.marketplaceAnchor.billingMutationExecuted === false &&
      p.marketplaceAnchor.stripeWritesExecuted === false &&
      p.memoryAnchor.lineageContinuous === true;
    if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

    return deepFreeze({
      valid: errors.length === 0,
      payloadDigestMatch,
      signatureMatch,
      archiveRootDigestMatch,
      triAnchorMatch,
      cpuLiveBindingValid,
      annexIsolationValid,
      truthBoundariesValid,
      errors,
    });
  }
}

export function renderHfAnchorMarkdown(certificate: HfTopologicalAnchorCertificate): string {
  const p = certificate.payload;
  const ref = p.archiveReference;
  const lines: string[] = [
    "# M213 Hugging Face Archive Reference & Root Topological Anchor",
    "",
    "- **Contract:** `" + p.contract + "` | **Schema:** `" + p.schema + "`",
    "- **Certificate:** `" + p.certificateId + "` (seq " + String(p.anchorSeq) + ")",
    "- **Prev Certificate Digest:** `" + p.prevCertificateDigest + "`",
    "- **Payload Digest:** `" + certificate.payloadDigest + "`",
    "",
    "## Hugging Face Archive Reference (read-only)",
    "",
    "- **Hub:** " + ref.hubProfileUrl + " | **Dataset:** `" + ref.datasetRepo + "`",
    "- **Resolution Mode:** `" + ref.resolutionMode + "`",
    "- **Dataset SHA:** `" + ref.datasetSha + "`",
    "- **latest-z.json SHA-256:** `" + ref.latestZDigest + "`",
    "- **Files:** " + String(ref.artifactInventorySummary.totalFiles) + " (outcomes " + String(ref.artifactInventorySummary.outcomeFiles) + ", events " + String(ref.artifactInventorySummary.eventFiles) + ", mints " + String(ref.artifactInventorySummary.mintFiles) + ")",
    "- **archiveRootDigest:** `" + p.archiveRootDigest + "`",
    "- **readOnly:** `" + String(ref.readOnly) + "` | **unauthenticatedWritesPermitted:** `" + String(ref.unauthenticatedWritesPermitted) + "`",
    "",
    "## CPU_LIVE Predictive Topology Proof (M210)",
    "",
    "| Family | Selected Topology | Verdict | Median Net Ratio |",
    "|---|---|---|---|",
  ];
  for (const f of p.cpuLiveProof.familySummaries) {
    lines.push(
      "| `" + f.familyId + "` | `" + f.selectedTopology + "` | `" + f.verdict + "` | " + String(f.medianNetImprovementRatio) + "x |"
    );
  }
  lines.push(
    "",
    "- **All Bit-Exact Parity (M172):** `" + String(p.cpuLiveProof.allBitExactParity) + "`",
    "- **All Trials Full-Cost Verified:** `" + String(p.cpuLiveProof.allTrialsFullCostVerified) + "`",
    "",
    "## Recursive self() Tri-Anchor (Memory / Model / Marketplace)",
    "",
    "- **Memory Anchor:** `" + p.triAnchorBinding.memoryAnchorDigest + "` (M202 epoch " + String(p.memoryAnchor.m202PersistedEpoch) + ")",
    "- **Model Anchor:** `" + p.triAnchorBinding.modelAnchorDigest + "`",
    "- **Marketplace Anchor:** `" + p.triAnchorBinding.marketplaceAnchorDigest + "` (license `" + p.marketplaceAnchor.licenseId + "`)",
    "- **Tri-Anchor Digest:** `" + p.triAnchorBinding.triAnchorDigest + "`",
    "- **Recursive self() Root Digest:** `" + p.triAnchorBinding.recursiveSelfRootDigest + "`",
    ""
  );
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "## Optional Virtual Silicon Annex (`SIMULATION_ONLY`, `evidenceOnly: true`)",
      "",
      "- **Benchmark Class:** `" + p.virtualSiliconAnnex.benchmarkClass + "` | **Physical Board:** `" + p.virtualSiliconAnnex.physicalBoardStatus + "`",
      "- **Mixed Into CPU_LIVE Metrics:** `" + String(p.virtualSiliconAnnex.mixedIntoCpuLiveMetrics) + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
