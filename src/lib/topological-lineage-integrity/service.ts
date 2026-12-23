/**
 * M222 - Cross-Surface Topological Lineage Integrity Hardening Service
 * Contract: aethel.topological-lineage-integrity/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission and request validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior
 *      M222 lineage hydration across cold restarts; replay/stale epoch guard
 *      (409 LINEAGE_REPLAY_DETECTED)
 *   3. Live M218 portable Grok/Hy4 ANT run (composes the M214 multi-cycle
 *      CPU_LIVE recursive self() proof anchored to the M213 HF archive root)
 *   4. Live M219 Clinical Error Reduction orchestra run as an isolated vertical
 *      contract reference (never mixed into COMPUTE_SILICON)
 *   5. Bind the 4 anchors, re-derive canonical M213 / portable model digests,
 *      detect anchor drift (409 ANCHOR_DRIFT_DETECTED)
 *   6. Compute deterministic crossSurfaceLineageDigest over the anchor set and
 *      the M202 SQL ledger epoch & previous digest
 *   7. Seal HMAC-SHA256 TopologicalIntegrityCertificate and persist M222 lineage
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  FEEDBACK_LEDGER_GENESIS_DIGEST,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import { buildDeterministicArchiveSnapshot, type HfReadOnlyFetch } from "../hf-topological-anchor/service";
import { RecursiveSelfGlobalProofService } from "../recursive-self-global-proof";
import {
  PortableGrokHy4AntError,
  PortableGrokHy4AntService,
  recursiveSelfRootDigestOf,
  verifyPortableGrokHy4AntCertificate,
} from "../portable-grok-hy4-ant";
import {
  CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST,
  ClinicalOrchestraError,
  ClinicalOrchestraService,
  verifyClinicalOrchestraCertificate,
} from "../clinical-orchestra";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ANCHOR_DRIFT_DETECTED,
  BOUNDARY_STRIP,
  CLINICAL_ORCHESTRA_CONTRACT,
  CLINICAL_ORCHESTRA_VERTICAL,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  FRONT_PAGE_COMMERCIAL_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  LINEAGE_INTEGRITY_GENESIS_DIGEST,
  LINEAGE_REPLAY_DETECTED,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  ORCHESTRA_STAGE_ORDER,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  TOPOLOGICAL_ANCHOR_BINDING_SCHEMA,
  TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  anchorDigestOf,
  anchorSetDigestOf,
  buildPortableModelProfile,
  canonicalJson,
  crossSurfaceLineageDigestOf,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
  type AnchorExpectations,
  type CrossSurfaceConsistency,
  type M213AnchorBinding,
  type M214AnchorBinding,
  type M218AnchorBinding,
  type M219AnchorBinding,
  type TopologicalAnchorBindings,
  type TopologicalIntegrityCertificate,
  type TopologicalIntegrityCertificatePayload,
  type TopologicalIntegrityVerificationResult,
  type TopologicalLineage,
  type TopologicalVirtualSiliconAnnex,
} from "./contract";

export type TopologicalLineageIntegrityErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_CYCLE_COUNT"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED"
  | typeof ANCHOR_DRIFT_DETECTED
  | typeof LINEAGE_REPLAY_DETECTED;

export class TopologicalLineageIntegrityError extends Error {
  readonly code: TopologicalLineageIntegrityErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: TopologicalLineageIntegrityErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "TopologicalLineageIntegrityError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunTopologicalLineageIntegrityInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly cycles?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly expectedAnchors?: AnchorExpectations;
  readonly expectedPrevLineageDigest?: string;
  readonly expectedRunSeq?: number;
  readonly signingSecret: string;
}

export interface RunTopologicalLineageIntegrityOutput {
  readonly certificate: TopologicalIntegrityCertificate;
  readonly markdown: string;
}

export const TOPOLOGICAL_LINEAGE_MARKER = "M222_TOPOLOGICAL_LINEAGE_INTEGRITY:" as const;

interface PersistedLineageEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly crossSurfaceLineageDigest: string;
  readonly prevLineageDigest: string;
  readonly anchorSetDigest: string;
  readonly instanceId: string;
}

const CANONICAL_ARCHIVE = buildDeterministicArchiveSnapshot({
  requested: false,
  attempted: false,
  datasetApiOk: false,
  treeApiOk: false,
  latestZOk: false,
  observedDatasetSha: null,
  fallbackReason: null,
  readOnlyGetRequestsOnly: true,
  timeoutMs: 0,
});

/** Canonical M213 read-only archive root digest (shiyan-dap/founder-z). */
export const CANONICAL_ARCHIVE_ROOT_DIGEST: string = CANONICAL_ARCHIVE.archiveRootDigest;
/** Canonical portable Grok/Hy4 default model reference digest. */
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST: string = buildPortableModelProfile().portableModelRefDigest;

function parsePersistedRuns(decisionRecords: readonly DurableDecisionRecord[]): PersistedLineageEntry[] {
  const entries: PersistedLineageEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(TOPOLOGICAL_LINEAGE_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rationale.slice(TOPOLOGICAL_LINEAGE_MARKER.length));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.crossSurfaceLineageDigest === "string" &&
      typeof obj.prevLineageDigest === "string" &&
      typeof obj.anchorSetDigest === "string" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        crossSurfaceLineageDigest: obj.crossSurfaceLineageDigest,
        prevLineageDigest: obj.prevLineageDigest,
        anchorSetDigest: obj.anchorSetDigest,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

function mapUpstreamError(stage: "M218" | "M219", err: unknown): unknown {
  if (err instanceof PortableGrokHy4AntError || err instanceof ClinicalOrchestraError) {
    const code: TopologicalLineageIntegrityErrorCode =
      err.code === "SIGNING_SECRET_REQUIRED" ? "SIGNING_SECRET_REQUIRED" : "UPSTREAM_STAGE_FAILED";
    return new TopologicalLineageIntegrityError(code, stage + " anchor stage: " + err.message, err.httpStatus, {
      stage,
      upstreamCode: err.code,
      ...err.detail,
    });
  }
  return err;
}

function withAnchorDigest<T extends object>(fields: T): T & { readonly anchorDigest: string } {
  return { ...fields, anchorDigest: digestOf(fields) };
}

export function buildVirtualSiliconAnnex(): TopologicalVirtualSiliconAnnex {
  const seal = {
    substrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" as const,
    benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK" as const,
    hardwareReadiness: "NOT_ESTABLISHED" as const,
    mixedIntoCpuLiveMetrics: false as const,
    physicalBoardStatus: "needs real board" as const,
  };
  return { ...seal, annexDigest: digestOf(seal) };
}

function annexIsolated(a: TopologicalVirtualSiliconAnnex | null): boolean {
  if (a === null) return true;
  const { annexDigest, ...seal } = a;
  return (
    a.substrate === "SIMULATION_ONLY" &&
    a.evidenceOnly === true &&
    a.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
    a.mixedIntoCpuLiveMetrics === false &&
    a.physicalBoardStatus === "needs real board" &&
    timingSafeHexEqual(digestOf(seal), annexDigest)
  );
}

export class TopologicalLineageIntegrityService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m218Service: PortableGrokHy4AntService;
  readonly m219Service: ClinicalOrchestraService;
  readonly m214Service: RecursiveSelfGlobalProofService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m222-topological-lineage-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m218Service = new PortableGrokHy4AntService(durableStore, defaultInstanceId + ":m218", fetchImpl);
    this.m219Service = new ClinicalOrchestraService(durableStore, defaultInstanceId + ":m219");
    this.m214Service = new RecursiveSelfGlobalProofService(durableStore, defaultInstanceId + ":m214", fetchImpl);
  }

  async runTopologicalLineageIntegrity(
    input: RunTopologicalLineageIntegrityInput
  ): Promise<RunTopologicalLineageIntegrityOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new TopologicalLineageIntegrityError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new TopologicalLineageIntegrityError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M222 topological lineage integrity serves only COMPUTE_SILICON; received vertical '" + declaredVertical + "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    if (input.cycles !== undefined) {
      const c = input.cycles;
      if (!Number.isInteger(c) || c < MIN_RECURSIVE_CYCLES || c > MAX_RECURSIVE_CYCLES) {
        throw new TopologicalLineageIntegrityError(
          "INVALID_CYCLE_COUNT",
          "cycles must be an integer between " + String(MIN_RECURSIVE_CYCLES) + " and " + String(MAX_RECURSIVE_CYCLES) + ".",
          400,
          { receivedCycles: c }
        );
      }
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new TopologicalLineageIntegrityError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M222 topological lineage integrity certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;

    // Canonical anchor expectations are checked before any composed stage runs,
    // so a drifted expectation is rejected without ledger side effects.
    const preDrift: string[] = [];
    if (
      input.expectedAnchors?.archiveRootDigest !== undefined &&
      input.expectedAnchors.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST
    ) {
      preDrift.push("Expected M213 archive root digest does not match the canonical root.");
    }
    if (
      input.expectedAnchors?.portableModelRefDigest !== undefined &&
      input.expectedAnchors.portableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST
    ) {
      preDrift.push("Expected portable model reference digest does not match the canonical reference.");
    }
    if (preDrift.length > 0) {
      throw new TopologicalLineageIntegrityError(ANCHOR_DRIFT_DETECTED, "Anchor drift detected: " + preDrift.join(" "), 409, {
        drift: preDrift,
      });
    }

    // Stage 2: M202 integrity (409 on tamper) + prior M222 lineage.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : LINEAGE_INTEGRITY_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.crossSurfaceLineageDigest : LINEAGE_INTEGRITY_GENESIS_DIGEST;

    if (input.expectedRunSeq !== undefined && input.expectedRunSeq !== runSeq) {
      throw new TopologicalLineageIntegrityError(
        LINEAGE_REPLAY_DETECTED,
        "expectedRunSeq " + String(input.expectedRunSeq) + " does not match the next lineage sequence " + String(runSeq) + " (replay or stale epoch).",
        409,
        { expectedRunSeq: input.expectedRunSeq, nextRunSeq: runSeq }
      );
    }
    if (input.expectedPrevLineageDigest !== undefined && input.expectedPrevLineageDigest !== prevLineageDigest) {
      throw new TopologicalLineageIntegrityError(
        LINEAGE_REPLAY_DETECTED,
        "expectedPrevLineageDigest does not match the current lineage head (replay or stale epoch).",
        409,
        { expectedPrevLineageDigest: input.expectedPrevLineageDigest, currentPrevLineageDigest: prevLineageDigest }
      );
    }

    // Stage 3: live M218 (composes M214 CPU_LIVE recursive self() + M213 anchor).
    let m218Result;
    try {
      m218Result = await this.m218Service.runPortableGrokHy4Ant({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId: instanceId + ":m218",
        cycles: input.cycles,
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M218", err);
    }
    const m218 = m218Result.certificate;
    const m218Verification = verifyPortableGrokHy4AntCertificate(m218, signingSecret);
    const rs: typeof m218.payload.recursiveSelfAnchor = m218.payload.recursiveSelfAnchor;
    const m214 = rs.m214Certificate;
    const m214Verification = this.m214Service.verifyCertificate(m214, signingSecret);

    // Stage 4: live M219 isolated vertical contract reference.
    let m219Result;
    try {
      m219Result = await this.m219Service.runClinicalOrchestra({
        tenantId,
        vertical: CLINICAL_ORCHESTRA_VERTICAL,
        instanceId: instanceId + ":m219",
        includeVirtualSiliconAnnex: false,
        signingSecret,
      });
    } catch (err: unknown) {
      throw mapUpstreamError("M219", err);
    }
    const m219 = m219Result.certificate;
    const m219Verification = verifyClinicalOrchestraCertificate(m219, signingSecret);

    // Stage 5: bind anchors.
    const m214Archive = m214.payload.archiveRootDigest;
    const m218Archive = rs.archiveRootDigest;
    const showStage = m219.payload.stages[2];
    const m219Archive =
      showStage && showStage.output.kind === "SHOW"
        ? showStage.output.auditProvenance.archiveRootDigest
        : m219.payload.marketplaceEvidencePack.archiveRootDigest;

    const m213: M213AnchorBinding = withAnchorDigest({
      anchorId: "M213_HF_ARCHIVE_ROOT" as const,
      contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      datasetRepo: HF_DATASET_REPO,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      canonicalArchiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      archiveReadOnly: true as const,
      huggingFaceWritesExecuted: false as const,
      observedByM214: m214Archive,
      observedByM218: m218Archive,
      observedByM219: m219Archive,
    });

    const mp = m214.payload.modelPillar;
    const recomputedRecursiveSelfRoot = recursiveSelfRootDigestOf(m214);
    const m214Binding: M214AnchorBinding = withAnchorDigest({
      anchorId: "M214_RECURSIVE_SELF" as const,
      contract: RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
      m214CertificateDigest: m214.payloadDigest,
      m214CertificateValid: m214Verification.valid,
      m214RunSeq: m214.payload.runSeq,
      recursiveSelfRootDigest: recomputedRecursiveSelfRoot,
      finalRecursiveSelfDigest: m214.payload.chainSummary.finalRecursiveSelfDigest,
      triPillarDigest: m214.payload.triPillarBinding.triPillarDigest,
      chainContinuous: m214.payload.chainSummary.chainContinuous,
      cycleCount: m214.payload.cycles.length,
      substrate: "CPU_LIVE" as const,
      totalPairedTrials: mp.totalPairedTrials,
      totalTrialsPassingParity: mp.totalTrialsPassingParity,
      allBitExactParity: mp.allBitExactParity,
      allTrialsFullCostVerified: mp.allTrialsFullCostVerified,
      fullCostComponents: 6 as const,
      netRegretProtectedAcrossCycles: m214.payload.netRegretProtectedAcrossCycles,
      intSortFinalMedianNetImprovementRatio: mp.intSortFinalMedianNetImprovementRatio,
      verifiedValueFamilies: [...mp.verifiedValueFamilies],
      baselineRetainedFamilies: [...mp.baselineRetainedFamilies],
    });

    const graph = m218.payload.endogenousAntGraph;
    const m218Binding: M218AnchorBinding = withAnchorDigest({
      anchorId: "M218_PORTABLE_GROK_HY4_ANT" as const,
      contract: PORTABLE_GROK_HY4_ANT_CONTRACT,
      m218CertificateDigest: m218.payloadDigest,
      m218CertificateValid: m218Verification.valid,
      m218RunSeq: m218.payload.lineage.runSeq,
      portableModelRefDigest: m218.payload.portableModelProfile.portableModelRefDigest,
      canonicalPortableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      defaultNamer: "grok_bot" as const,
      selectedNamer: m218.payload.portableModelSelection.selectedNamer,
      antGraphDigest: graph.antGraphDigest,
      antActorCount: graph.networkEffect.actorCount,
      antVerifiedEdgeCount: graph.networkEffect.verifiedEdgeCount,
      gateNonOverrideInvariant: graph.networkEffect.gateNonOverrideInvariant,
      boundM214CertificateDigest: rs.m214CertificateDigest,
      boundRecursiveSelfRootDigest: rs.recursiveSelfRootDigest,
    });

    const doStage = m219.payload.stages[3];
    const m219Gate =
      doStage !== undefined && doStage.output.kind === "DO" ? doStage.output.gateNonOverrideInvariant : false;
    const m219Binding: M219AnchorBinding = withAnchorDigest({
      anchorId: "M219_CLINICAL_ORCHESTRA_REFERENCE" as const,
      contract: CLINICAL_ORCHESTRA_CONTRACT,
      referenceMode: "ISOLATED_VERTICAL_CONTRACT_REFERENCE" as const,
      m219CertificateDigest: m219.payloadDigest,
      m219CertificateValid: m219Verification.valid,
      m219RunSeq: m219.payload.lineage.runSeq,
      vertical: m219.payload.vertical,
      frontPageCommercialVertical: m219.payload.frontPageCommercialVertical,
      stageOrder: m219.payload.stages.map((s) => s.stageId),
      stageChainDigest: m219.payload.stageChainDigest,
      evidencePackDigest: m219.payload.marketplaceEvidencePack.packDigest,
      portableModelRefDigest: m219.payload.portableModelProfile.portableModelRefDigest,
      archiveRootDigest: m219Archive,
      gateNonOverrideInvariant: m219Gate,
      safetyBoundary: m219.payload.safetyBoundary,
    });

    const anchors: TopologicalAnchorBindings = {
      schema: TOPOLOGICAL_ANCHOR_BINDING_SCHEMA,
      m213,
      m214: m214Binding,
      m218: m218Binding,
      m219: m219Binding,
    };
    const consistency = evaluateConsistency(anchors, tenantId, m214.payload.tenantId, m218.payload.tenantId, m219.payload.tenantId);

    const drift: string[] = [];
    if (!consistency.archiveRootConsistent) drift.push("M213 archive root digest drift across M214/M218/M219.");
    if (!consistency.portableModelRefConsistent) drift.push("Portable Grok/Hy4 model reference digest drift between M218 and M219.");
    if (!consistency.recursiveSelfConsistent) drift.push("M214 recursive self() root drift inside the M218 anchor.");
    if (!consistency.allAnchorDigestsValid) drift.push("Upstream anchor certificate failed verification.");
    const exp = input.expectedAnchors;
    if (exp) {
      if (exp.recursiveSelfRootDigest !== undefined && exp.recursiveSelfRootDigest !== recomputedRecursiveSelfRoot) {
        drift.push("Expected M214 recursive self() root digest does not match the live root.");
      }
    }
    if (drift.length > 0) {
      throw new TopologicalLineageIntegrityError(ANCHOR_DRIFT_DETECTED, "Anchor drift detected: " + drift.join(" "), 409, {
        drift,
      });
    }

    const anchorSetDigest = anchorSetDigestOf(anchors);
    const hydratedComposed = await this.durableStore.loadTenantState(tenantId);
    const runEpoch = hydratedComposed.currentEpoch + 1;
    const issuedAt = new Date().toISOString();

    const crossSurfaceLineageDigest = crossSurfaceLineageDigestOf({
      runSeq,
      prevLineageDigest,
      prevRunCertificateDigest,
      anchorSetDigest,
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      recursiveSelfRootDigest: recomputedRecursiveSelfRoot,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
      m219CertificateDigest: m219.payloadDigest,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
    });

    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === LINEAGE_INTEGRITY_GENESIS_DIGEST &&
          prevLineageDigest === LINEAGE_INTEGRITY_GENESIS_DIGEST
        : priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest ===
                (i === 0 ? LINEAGE_INTEGRITY_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest === (i === 0 ? LINEAGE_INTEGRITY_GENESIS_DIGEST : priorRuns[i - 1].crossSurfaceLineageDigest)
          );

    const lineage: TopologicalLineage = {
      runSeq,
      prevRunCertificateDigest,
      prevLineageDigest,
      crossSurfaceLineageDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous,
      ledger: {
        ledgerContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
        m202EpochBefore: hydratedBefore.currentEpoch,
        m202EpochAfter: runEpoch,
        m202EpochAfterComposedAnchors: hydratedComposed.currentEpoch,
        m202FeedbackHeadDigestBefore: hydratedBefore.feedbackHeadDigest,
        m202DecisionHeadDigestBefore: hydratedBefore.decisionHeadDigest,
        m202FeedbackHeadDigestComposed: hydratedComposed.feedbackHeadDigest,
        m202DecisionHeadDigestComposed: hydratedComposed.decisionHeadDigest,
        m202StorageVerticalId: FRONT_DOOR_VERTICAL,
      },
    };

    const payload: TopologicalIntegrityCertificatePayload = {
      schema: TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA,
      contract: TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
      certificateId:
        "m222-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, crossSurfaceLineageDigest }).slice(0, 12),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      frontPageCommercialVertical: FRONT_PAGE_COMMERCIAL_VERTICAL,
      instanceId,
      issuedAt,
      anchors,
      anchorSetDigest,
      consistency,
      lineage,
      virtualSiliconAnnex: input.includeVirtualSiliconAnnex === true ? buildVirtualSiliconAnnex() : null,
      commercialSafety: {
        billingMutationExecuted: false,
        stripeWritesExecuted: false,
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
    const certificate: TopologicalIntegrityCertificate = deepFreeze({ payload, payloadDigest, signature });

    await this.persistLineage({
      tenantId,
      instanceId,
      hydratedComposed,
      runEpoch,
      issuedAt,
      payloadDigest,
      persisted: {
        runSeq,
        certificateDigest: payloadDigest,
        prevRunCertificateDigest,
        crossSurfaceLineageDigest,
        prevLineageDigest,
        anchorSetDigest,
        instanceId,
      },
    });

    return { certificate, markdown: renderTopologicalLineageMarkdown(certificate) };
  }

  private async persistLineage(args: {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly hydratedComposed: Awaited<ReturnType<DurableFeedbackDecisionStore["loadTenantState"]>>;
    readonly runEpoch: number;
    readonly issuedAt: string;
    readonly payloadDigest: string;
    readonly persisted: PersistedLineageEntry;
  }): Promise<void> {
    const { tenantId, instanceId, hydratedComposed: h, runEpoch, issuedAt } = args;
    const latestFeedback = h.feedbackEntries[h.feedbackEntries.length - 1];
    const latestDecision = h.decisionRecords[h.decisionRecords.length - 1];

    // Ledger anchor only: metrics carried forward unchanged from the prior head.
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: h.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest: h.feedbackEntries.length > 0 ? h.feedbackHeadDigest : FEEDBACK_LEDGER_GENESIS_DIGEST,
      sourceReceiptDigest: args.payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: latestFeedback ? latestFeedback.payload.allBitExactParity : true,
      totalVerifiedOutcomes: latestFeedback ? latestFeedback.payload.totalVerifiedOutcomes : 0,
      totalBaselineComputeMs: latestFeedback ? latestFeedback.payload.totalBaselineComputeMs : 0,
      totalOptimizedComputeMs: latestFeedback ? latestFeedback.payload.totalOptimizedComputeMs : 0,
      baselineOutcomesPerSec: latestFeedback ? latestFeedback.payload.baselineOutcomesPerSec : 0,
      optimizedOutcomesPerSec: latestFeedback ? latestFeedback.payload.optimizedOutcomesPerSec : 0,
      efficiencyRatio: latestFeedback ? latestFeedback.payload.efficiencyRatio : 0,
      familyMeasurements: latestFeedback ? latestFeedback.payload.familyMeasurements : [],
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: h.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: h.decisionHeadDigest,
      decisionKind: latestDecision ? latestDecision.payload.decisionKind : "BASELINE_SAFE_FALLBACK",
      chosenExecutionMode: latestDecision ? latestDecision.payload.chosenExecutionMode : "BASELINE_SAFE_FALLBACK",
      confidence: latestDecision ? latestDecision.payload.confidence : 0,
      minConfidenceThreshold: latestDecision ? latestDecision.payload.minConfidenceThreshold : 0,
      minEfficiencyRatioFloor: latestDecision ? latestDecision.payload.minEfficiencyRatioFloor : 0,
      observedEfficiencyRatio: latestDecision ? latestDecision.payload.observedEfficiencyRatio : 0,
      safetyTriggers: latestDecision ? latestDecision.payload.safetyTriggers : [],
      rationale: TOPOLOGICAL_LINEAGE_MARKER + canonicalJson(args.persisted),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision ? latestDecision.payload.priorTopFamily : null,
      nextTopFamily: latestDecision ? latestDecision.payload.nextTopFamily : "int-sort",
      informedByPriorInstances: latestDecision ? latestDecision.payload.informedByPriorInstances : [],
      rankedPriors: latestDecision ? latestDecision.payload.rankedPriors : [],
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
      expectedEpoch: h.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });
  }

  verifyCertificate(
    certificate: TopologicalIntegrityCertificate,
    signingSecret: string
  ): TopologicalIntegrityVerificationResult {
    return verifyTopologicalIntegrityCertificate(certificate, signingSecret);
  }
}

function evaluateConsistency(
  a: TopologicalAnchorBindings,
  tenantId: string,
  m214Tenant: string,
  m218Tenant: string,
  m219Tenant: string
): CrossSurfaceConsistency {
  const archiveRootConsistent =
    a.m213.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m213.canonicalArchiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m213.observedByM214 === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m213.observedByM218 === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m213.observedByM219 === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m219.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    CLINICAL_ORCHESTRA_ARCHIVE_ROOT_DIGEST === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    a.m213.datasetRepo === HF_DATASET_REPO &&
    a.m213.archiveReadOnly === true;
  const portableModelRefConsistent =
    a.m218.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
    a.m218.canonicalPortableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
    a.m219.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  const recursiveSelfConsistent =
    a.m218.boundM214CertificateDigest === a.m214.m214CertificateDigest &&
    a.m218.boundRecursiveSelfRootDigest === a.m214.recursiveSelfRootDigest &&
    a.m214.chainContinuous === true;
  const verticalSeparationConsistent =
    a.m219.vertical === CLINICAL_ORCHESTRA_VERTICAL &&
    a.m219.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    a.m219.referenceMode === "ISOLATED_VERTICAL_CONTRACT_REFERENCE" &&
    a.m219.stageOrder.length === ORCHESTRA_STAGE_ORDER.length &&
    a.m219.stageOrder.every((s, i) => s === ORCHESTRA_STAGE_ORDER[i]) &&
    m214Tenant === tenantId &&
    m218Tenant === tenantId &&
    m219Tenant === tenantId;
  const allAnchorDigestsValid =
    a.m214.m214CertificateValid &&
    a.m218.m218CertificateValid &&
    a.m219.m219CertificateValid &&
    anchorDigestOf(a.m213) === a.m213.anchorDigest &&
    anchorDigestOf(a.m214) === a.m214.anchorDigest &&
    anchorDigestOf(a.m218) === a.m218.anchorDigest &&
    anchorDigestOf(a.m219) === a.m219.anchorDigest;
  const cpuLiveParityVerified =
    a.m214.substrate === "CPU_LIVE" &&
    a.m214.allBitExactParity &&
    a.m214.allTrialsFullCostVerified &&
    a.m214.totalPairedTrials > 0 &&
    a.m214.totalTrialsPassingParity === a.m214.totalPairedTrials &&
    a.m214.netRegretProtectedAcrossCycles;
  const gateNonOverridePreserved = a.m218.gateNonOverrideInvariant === true && a.m219.gateNonOverrideInvariant === true;
  return {
    archiveRootConsistent,
    portableModelRefConsistent,
    recursiveSelfConsistent,
    verticalSeparationConsistent,
    allAnchorDigestsValid,
    cpuLiveParityVerified,
    gateNonOverridePreserved,
  };
}

export function verifyTopologicalIntegrityCertificate(
  certificate: TopologicalIntegrityCertificate,
  signingSecret: string
): TopologicalIntegrityVerificationResult {
  const errors: string[] = [];
  const failureCodes: string[] = [];
  const p = certificate.payload;
  const secret = signingSecret.trim();

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");
  const signatureMatch = timingSafeHexEqual(hmacSha256Hex(secret, certificate.payloadDigest), certificate.signature);
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const a = p.anchors;
  const anchorDigestsMatch =
    a.schema === TOPOLOGICAL_ANCHOR_BINDING_SCHEMA &&
    anchorDigestOf(a.m213) === a.m213.anchorDigest &&
    anchorDigestOf(a.m214) === a.m214.anchorDigest &&
    anchorDigestOf(a.m218) === a.m218.anchorDigest &&
    anchorDigestOf(a.m219) === a.m219.anchorDigest &&
    a.m213.anchorId === "M213_HF_ARCHIVE_ROOT" &&
    a.m214.anchorId === "M214_RECURSIVE_SELF" &&
    a.m218.anchorId === "M218_PORTABLE_GROK_HY4_ANT" &&
    a.m219.anchorId === "M219_CLINICAL_ORCHESTRA_REFERENCE";
  if (!anchorDigestsMatch) errors.push("Anchor digest mismatch (anchor binding tampered).");

  const anchorSetMatch = anchorSetDigestOf(a) === p.anchorSetDigest;
  if (!anchorSetMatch) errors.push("Anchor set digest mismatch.");

  const consistency = evaluateConsistency(a, p.tenantId, p.tenantId, p.tenantId, p.tenantId);
  const anchorDriftDetected =
    !consistency.archiveRootConsistent ||
    !consistency.portableModelRefConsistent ||
    !consistency.recursiveSelfConsistent ||
    a.m213.canonicalArchiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    a.m218.canonicalPortableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  if (anchorDriftDetected) {
    failureCodes.push(ANCHOR_DRIFT_DETECTED);
    errors.push("Anchor drift detected against canonical M213 / portable model reference roots.");
  }

  const lin = p.lineage;
  const expectedLineage = crossSurfaceLineageDigestOf({
    runSeq: lin.runSeq,
    prevLineageDigest: lin.prevLineageDigest,
    prevRunCertificateDigest: lin.prevRunCertificateDigest,
    anchorSetDigest: p.anchorSetDigest,
    archiveRootDigest: a.m213.archiveRootDigest,
    recursiveSelfRootDigest: a.m214.recursiveSelfRootDigest,
    portableModelRefDigest: a.m218.portableModelRefDigest,
    m219CertificateDigest: a.m219.m219CertificateDigest,
    m202EpochBefore: lin.ledger.m202EpochBefore,
    m202DecisionHeadDigestBefore: lin.ledger.m202DecisionHeadDigestBefore,
  });
  const crossSurfaceLineageMatch = timingSafeHexEqual(expectedLineage, lin.crossSurfaceLineageDigest);
  if (!crossSurfaceLineageMatch) errors.push("crossSurfaceLineageDigest mismatch (lineage tampered).");

  const genesisOk =
    lin.runSeq !== 1 ||
    (lin.prevLineageDigest === LINEAGE_INTEGRITY_GENESIS_DIGEST &&
      lin.prevRunCertificateDigest === LINEAGE_INTEGRITY_GENESIS_DIGEST);
  const lineageReplayDetected =
    !genesisOk ||
    lin.runSeq !== lin.priorRunCount + 1 ||
    lin.priorRunCertificateDigests.length !== lin.priorRunCount ||
    (lin.priorRunCount > 0 && lin.prevRunCertificateDigest !== lin.priorRunCertificateDigests[lin.priorRunCount - 1]) ||
    lin.lineageContinuous !== true ||
    lin.ledger.m202EpochAfter <= lin.ledger.m202EpochBefore ||
    lin.ledger.m202EpochAfterComposedAnchors < lin.ledger.m202EpochBefore;
  if (lineageReplayDetected) {
    failureCodes.push(LINEAGE_REPLAY_DETECTED);
    errors.push("Lineage replay or stale epoch detected.");
  }

  const consistencyValid =
    consistency.cpuLiveParityVerified &&
    consistency.gateNonOverridePreserved &&
    consistency.allAnchorDigestsValid &&
    p.consistency.archiveRootConsistent === consistency.archiveRootConsistent &&
    p.consistency.portableModelRefConsistent === consistency.portableModelRefConsistent &&
    p.consistency.recursiveSelfConsistent === consistency.recursiveSelfConsistent &&
    p.consistency.verticalSeparationConsistent === consistency.verticalSeparationConsistent &&
    p.consistency.cpuLiveParityVerified === consistency.cpuLiveParityVerified &&
    p.consistency.gateNonOverridePreserved === consistency.gateNonOverridePreserved &&
    p.consistency.allAnchorDigestsValid === consistency.allAnchorDigestsValid;
  if (!consistencyValid) errors.push("Cross-surface consistency invalid.");

  const verticalSeparationValid =
    p.verticalId === FRONT_DOOR_VERTICAL &&
    p.frontPageCommercialVertical === FRONT_PAGE_COMMERCIAL_VERTICAL &&
    consistency.verticalSeparationConsistent &&
    a.m219.safetyBoundary.nonMedicalAdvice === true &&
    a.m219.safetyBoundary.humanClinicianSignOffRequired === true;
  if (!verticalSeparationValid) errors.push("Vertical separation invalid.");

  const annexIsolationValid = annexIsolated(p.virtualSiliconAnnex);
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation invalid.");

  const truthBoundariesValid =
    p.schema === TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA &&
    p.contract === TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT &&
    p.commercialSafety.billingMutationExecuted === false &&
    p.commercialSafety.outboundExecuted === false &&
    p.commercialSafety.huggingFaceWritesExecuted === false &&
    JSON.stringify(p.honestBoundaries) === JSON.stringify(HONEST_BOUNDARIES) &&
    p.boundaryStrip === BOUNDARY_STRIP;
  if (!truthBoundariesValid) errors.push("Truth boundaries invalid.");

  const valid =
    payloadDigestMatch &&
    signatureMatch &&
    anchorDigestsMatch &&
    anchorSetMatch &&
    !anchorDriftDetected &&
    crossSurfaceLineageMatch &&
    !lineageReplayDetected &&
    consistencyValid &&
    verticalSeparationValid &&
    annexIsolationValid &&
    truthBoundariesValid;

  return {
    valid,
    payloadDigestMatch,
    signatureMatch,
    anchorDigestsMatch,
    anchorSetMatch,
    anchorDriftDetected,
    crossSurfaceLineageMatch,
    lineageReplayDetected,
    consistencyValid,
    verticalSeparationValid,
    annexIsolationValid,
    truthBoundariesValid,
    failureCodes,
    errors,
  };
}

export function renderTopologicalLineageMarkdown(certificate: TopologicalIntegrityCertificate): string {
  const p = certificate.payload;
  const a = p.anchors;
  const lines: string[] = [
    "# M222 Cross-Surface Topological Lineage Integrity",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.verticalId + "` | **Front-page commercial vertical:** `" + p.frontPageCommercialVertical + "`",
    "- **M213 archive root:** `" + a.m213.archiveRootDigest + "` (`" + a.m213.datasetRepo + "`, read-only)",
    "- **M214 recursive self() root:** `" + a.m214.recursiveSelfRootDigest + "` | parity " + String(a.m214.totalTrialsPassingParity) + "/" + String(a.m214.totalPairedTrials),
    "- **M218 portable model ref:** `" + a.m218.portableModelRefDigest + "` | gateNonOverrideInvariant=" + String(a.m218.gateNonOverrideInvariant),
    "- **M219 orchestra reference:** `" + a.m219.m219CertificateDigest + "` | isolated vertical `" + a.m219.vertical + "`",
    "- **Anchor set:** `" + p.anchorSetDigest + "`",
    "- **Lineage:** run " + String(p.lineage.runSeq) + " | `" + p.lineage.crossSurfaceLineageDigest + "` | M202 epoch " + String(p.lineage.ledger.m202EpochBefore) + " -> " + String(p.lineage.ledger.m202EpochAfter),
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push("Optional Virtual Silicon annex: `SIMULATION_ONLY`, `evidenceOnly: true`, `" + p.virtualSiliconAnnex.physicalBoardStatus + "`", "");
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
