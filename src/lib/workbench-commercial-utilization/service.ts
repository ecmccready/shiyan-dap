/**
 * M215 - Generalized Workbench Runtime Wire & Compute/Silicon First-Vertical
 * Commercial Utilization Service
 * Contract: aethel.workbench-commercial-utilization/1
 *
 * Orchestrates one complete end-to-end Compute/Silicon commercial utilization
 * pass through the generalized Workspace A <-> Workbench B pipeline:
 *   Stage 1: COMPUTE_SILICON vertical admission (vertical separation), license
 *            and signing-secret validation
 *   Stage 2: M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and
 *            prior utilization lineage hydration across cold restarts
 *   Stage 3: M213 read-only HF archive root anchor (shiyan-dap/founder-z) with
 *            M210 CPU_LIVE predictive topology selection (M172 bit-exact oracle,
 *            6-component full cost, fail-closed net-regret protection)
 *   Stage 4: M211 anonymized verified experience pool binding
 *   Stage 5: M212 Design Network provenance binding
 *   Stage 6: M206 horizontal Telemetry/Governance envelope (day one)
 *   Stage 7: 7-stage Workspace A <-> Workbench B handoff, 7-point fail-closed
 *            Commercial Utilization Acceptance Gate, M202 persistence, and the
 *            signed hash-chained WorkbenchCommercialUtilizationCertificate
 */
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
  HfTopologicalAnchorError,
  HfTopologicalAnchorService,
  type HfReadOnlyFetch,
} from "../hf-topological-anchor";
import {
  VerifiedExperienceReuseError,
  VerifiedExperienceReuseService,
} from "../verified-experience-reuse";
import {
  ComputeFoundryDesignFlywheelError,
  ComputeFoundryDesignFlywheelService,
} from "../compute-foundry-design-flywheel";
import {
  HorizontalGovernanceError,
  HorizontalTelemetryGovernanceService,
} from "../horizontal-telemetry-governance";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  UTILIZATION_GENESIS_DIGEST,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  WORKBENCH_PIPELINE_STAGES,
  WORKBENCH_STAGE_SURFACES,
  WORKBENCH_VERTICAL_REGISTRY,
  WORKSPACE_WORKBENCH_HANDOFF_SCHEMA,
  buildWorkbenchAdapterProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  omitDigestKey,
  round6,
  stageSealFields,
  timingSafeHexEqual,
  type CommercialUtilizationAcceptanceGate,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type UtilizationCpuLiveFamilySummary,
  type UtilizationCpuLiveProof,
  type UtilizationDesignNetworkProvenance,
  type UtilizationDurableContinuity,
  type UtilizationExperiencePoolBinding,
  type UtilizationGateCheck,
  type UtilizationGovernanceEnvelopeBinding,
  type UtilizationHfRootAnchor,
  type UtilizationVerificationResult,
  type UtilizationVirtualSiliconAnnex,
  type WorkbenchCommercialUtilizationCertificate,
  type WorkbenchCommercialUtilizationCertificatePayload,
  type WorkbenchPipelineStageId,
  type WorkbenchStageRecord,
  type WorkbenchStageStatus,
  type WorkspaceWorkbenchHandoff,
} from "./contract";

export type WorkbenchCommercialUtilizationErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_LICENSE_ID"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_EVIDENCE_INVALID";

export class WorkbenchCommercialUtilizationError extends Error {
  readonly code: WorkbenchCommercialUtilizationErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: WorkbenchCommercialUtilizationErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "WorkbenchCommercialUtilizationError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunWorkbenchUtilizationInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly licenseId?: string;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface RunWorkbenchUtilizationOutput {
  readonly certificate: WorkbenchCommercialUtilizationCertificate;
  readonly markdown: string;
}

export const WORKBENCH_UTILIZATION_LINEAGE_MARKER = "M215_WORKBENCH_COMMERCIAL_UTILIZATION:" as const;

interface PersistedUtilizationEntry {
  readonly utilizationSeq: number;
  readonly certificateDigest: string;
  readonly prevCertificateDigest: string;
  readonly utilizationLineageDigest: string;
  readonly archiveRootDigest: string;
  readonly stageChainHeadDigest: string;
  readonly gateDigest: string;
  readonly instanceId: string;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function parsePersistedUtilizationEntries(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedUtilizationEntry[] {
  const entries: PersistedUtilizationEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(WORKBENCH_UTILIZATION_LINEAGE_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rationale.slice(WORKBENCH_UTILIZATION_LINEAGE_MARKER.length));
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.utilizationSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevCertificateDigest === "string" &&
      typeof obj.utilizationLineageDigest === "string" &&
      typeof obj.archiveRootDigest === "string" &&
      typeof obj.stageChainHeadDigest === "string" &&
      typeof obj.gateDigest === "string" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        utilizationSeq: obj.utilizationSeq,
        certificateDigest: obj.certificateDigest,
        prevCertificateDigest: obj.prevCertificateDigest,
        utilizationLineageDigest: obj.utilizationLineageDigest,
        archiveRootDigest: obj.archiveRootDigest,
        stageChainHeadDigest: obj.stageChainHeadDigest,
        gateDigest: obj.gateDigest,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.utilizationSeq - b.utilizationSeq);
}

function rethrowUpstream(err: unknown): never {
  if (
    err instanceof HfTopologicalAnchorError ||
    err instanceof VerifiedExperienceReuseError ||
    err instanceof ComputeFoundryDesignFlywheelError
  ) {
    throw new WorkbenchCommercialUtilizationError(
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : "INVALID_REQUEST",
      err.message,
      err.httpStatus,
      { ...err.detail }
    );
  }
  if (err instanceof HorizontalGovernanceError) {
    throw new WorkbenchCommercialUtilizationError(
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : "INVALID_REQUEST",
      err.message,
      err.httpStatus,
      { ...err.detail }
    );
  }
  throw err;
}

interface StageInput {
  readonly stageId: WorkbenchPipelineStageId;
  readonly status: WorkbenchStageStatus;
  readonly evidenceSources: readonly string[];
  readonly evidence: unknown;
}

function buildStageChain(inputs: readonly StageInput[]): WorkbenchStageRecord[] {
  const stages: WorkbenchStageRecord[] = [];
  let prev = UTILIZATION_GENESIS_DIGEST;
  inputs.forEach((s, i) => {
    const seal = {
      stageIndex: i + 1,
      stageId: s.stageId,
      surface: WORKBENCH_STAGE_SURFACES[s.stageId],
      status: s.status,
      verticalId: FRONT_DOOR_VERTICAL,
      evidenceSources: s.evidenceSources,
      evidenceDigest: digestOf(s.evidence),
      horizontalGovernanceAttached: true as const,
      prevStageDigest: prev,
    };
    const stageDigest = digestOf(seal);
    stages.push({ ...seal, stageDigest });
    prev = stageDigest;
  });
  return stages;
}

function verifyStageChain(stages: readonly WorkbenchStageRecord[]): boolean {
  if (stages.length !== WORKBENCH_PIPELINE_STAGES.length) return false;
  let prev = UTILIZATION_GENESIS_DIGEST;
  for (let i = 0; i < stages.length; i += 1) {
    const s = stages[i];
    if (
      s.stageIndex !== i + 1 ||
      s.stageId !== WORKBENCH_PIPELINE_STAGES[i] ||
      s.surface !== WORKBENCH_STAGE_SURFACES[s.stageId] ||
      s.verticalId !== FRONT_DOOR_VERTICAL ||
      s.horizontalGovernanceAttached !== true ||
      s.prevStageDigest !== prev ||
      !timingSafeHexEqual(digestOf(stageSealFields(s)), s.stageDigest)
    ) {
      return false;
    }
    prev = s.stageDigest;
  }
  return true;
}

/**
 * Continuous utilization lineage digest. It binds the prior lineage digest, the
 * previous certificate digest, the sequence, the HF archive root, the stage chain
 * head, and the acceptance gate digest, so it never depends on the current
 * certificate payload digest (no circular sealing) and is recomputable on verify.
 */
function computeLineageDigest(
  priorLineageDigest: string,
  prevCertificateDigest: string,
  utilizationSeq: number,
  archiveRootDigest: string,
  stageChainHeadDigest: string,
  gateDigest: string
): string {
  return digestOf({
    priorLineageDigest,
    prevCertificateDigest,
    utilizationSeq,
    archiveRootDigest,
    stageChainHeadDigest,
    gateDigest,
  });
}

export class WorkbenchCommercialUtilizationService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly m213Service: HfTopologicalAnchorService;
  readonly m211Service: VerifiedExperienceReuseService;
  readonly m212Service: ComputeFoundryDesignFlywheelService;
  readonly m206Service: HorizontalTelemetryGovernanceService;
  readonly defaultInstanceId: string;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m215-workbench-utilization-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m213Service = new HfTopologicalAnchorService(durableStore, defaultInstanceId, fetchImpl);
    this.m211Service = new VerifiedExperienceReuseService(durableStore, defaultInstanceId);
    this.m212Service = new ComputeFoundryDesignFlywheelService(durableStore, defaultInstanceId);
    this.m206Service = new HorizontalTelemetryGovernanceService(durableStore, defaultInstanceId);
  }

  async runUtilization(
    input: RunWorkbenchUtilizationInput
  ): Promise<RunWorkbenchUtilizationOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new WorkbenchCommercialUtilizationError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      const registryEntry = WORKBENCH_VERTICAL_REGISTRY.find((v) => v.verticalId === declaredVertical);
      throw new WorkbenchCommercialUtilizationError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M215 Workbench commercial utilization front door serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        {
          receivedVertical: declaredVertical,
          requiredVertical: FRONT_DOOR_VERTICAL,
          registryStatus: registryEntry ? registryEntry.status : "UNREGISTERED_VERTICAL",
        }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new WorkbenchCommercialUtilizationError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }
    const licenseId: FlywheelDesignLicenseId = rawLicense;

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new WorkbenchCommercialUtilizationError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M215 Workbench commercial utilization certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;
    const includeAnnex = input.includeVirtualSiliconAnnex === true;
    const workloadFamilies = input.workloadFamilies ?? DEFAULT_MULTI_FAMILY_PORTFOLIO;

    // Stage 2: hydrate M202 durable SQL state first so ledger tampering fails
    // closed (409 LEDGER_TAMPER_DETECTED) before any upstream evidence work.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);

    // Stage 3: M213 read-only HF archive root anchor + M210 CPU_LIVE selection.
    let m213Result;
    try {
      m213Result = await this.m213Service.runAnchor({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        licenseId,
        resolutionMode: "DETERMINISTIC_ARCHIVE_SNAPSHOT",
        includeVirtualSiliconAnnex: includeAnnex,
        signingSecret,
      });
    } catch (err: unknown) {
      rethrowUpstream(err);
    }
    const m213Cert = m213Result.certificate;
    const m213Verification = this.m213Service.verifyCertificate(m213Cert, signingSecret);
    if (!m213Verification.valid) {
      throw new WorkbenchCommercialUtilizationError(
        "UPSTREAM_EVIDENCE_INVALID",
        "M213 HF topological anchor certificate failed verification.",
        500,
        { errors: m213Verification.errors }
      );
    }
    const m213 = m213Cert.payload;

    // Stage 4: M211 anonymized verified experience pool.
    let m211Result;
    try {
      m211Result = await this.m211Service.executeExperienceReuse({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        families: workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        signingSecret,
      });
    } catch (err: unknown) {
      rethrowUpstream(err);
    }
    const m211Cert = m211Result.certificate;
    const m211Verification = this.m211Service.verifyCertificate(m211Cert, signingSecret);
    if (!m211Verification.valid) {
      throw new WorkbenchCommercialUtilizationError(
        "UPSTREAM_EVIDENCE_INVALID",
        "M211 verified experience reuse certificate failed verification.",
        500,
        { reasons: m211Verification.reasons }
      );
    }
    const m211 = m211Cert.payload;

    // Stage 5: M212 Design Network provenance.
    let m212Result;
    try {
      m212Result = await this.m212Service.runFlywheel({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        licenseId,
        signingSecret,
      });
    } catch (err: unknown) {
      rethrowUpstream(err);
    }
    const m212Record = m212Result.record;
    const m212Verification = this.m212Service.verifyFlywheelRecord(m212Record, signingSecret);
    if (!m212Verification.valid) {
      throw new WorkbenchCommercialUtilizationError(
        "UPSTREAM_EVIDENCE_INVALID",
        "M212 compute-foundry design flywheel record failed verification.",
        500
      );
    }
    const m212 = m212Record.payload;

    // Stage 6: M206 horizontal Telemetry/Governance envelope.
    let m206Result;
    try {
      m206Result = await this.m206Service.runHorizontalGovernance({
        tenantId,
        instanceId,
        vertical: "COMPUTE_SILICON",
        workloadFamilies,
        signingSecret,
      });
    } catch (err: unknown) {
      rethrowUpstream(err);
    }
    const m206Envelope = m206Result.envelope;
    const m206Verification = this.m206Service.verifyEnvelope(m206Envelope, signingSecret);
    if (!m206Verification.valid) {
      throw new WorkbenchCommercialUtilizationError(
        "UPSTREAM_EVIDENCE_INVALID",
        "M206 horizontal Telemetry/Governance envelope failed verification.",
        500
      );
    }

    // Stage 7: utilization lineage.
    const hydratedMid = await this.durableStore.loadTenantState(tenantId);
    const priorEntries = parsePersistedUtilizationEntries(hydratedMid.decisionRecords);
    const utilizationSeq = priorEntries.length + 1;
    const prevCertificateDigest =
      priorEntries.length > 0
        ? priorEntries[priorEntries.length - 1].certificateDigest
        : UTILIZATION_GENESIS_DIGEST;
    const priorLineageDigest =
      priorEntries.length > 0
        ? priorEntries[priorEntries.length - 1].utilizationLineageDigest
        : UTILIZATION_GENESIS_DIGEST;
    const lineageChainContinuous =
      priorEntries.length === 0
        ? true
        : prevCertificateDigest === priorEntries[priorEntries.length - 1].certificateDigest &&
          priorEntries.every(
            (e, i) =>
              e.utilizationSeq === i + 1 &&
              e.prevCertificateDigest ===
                (i === 0
                  ? UTILIZATION_GENESIS_DIGEST
                  : priorEntries[i - 1].certificateDigest) &&
              e.utilizationLineageDigest ===
                computeLineageDigest(
                  i === 0 ? UTILIZATION_GENESIS_DIGEST : priorEntries[i - 1].utilizationLineageDigest,
                  e.prevCertificateDigest,
                  e.utilizationSeq,
                  e.archiveRootDigest,
                  e.stageChainHeadDigest,
                  e.gateDigest
                )
          );
    const priorInstances = new Set(priorEntries.map((e) => e.instanceId));
    const issuedAt = new Date().toISOString();

    const adapterProfile = buildWorkbenchAdapterProfile();

    // CPU_LIVE utilization proof (from the M213-anchored M210 selection).
    const cpu = m213.cpuLiveProof;
    const familySummaries: UtilizationCpuLiveFamilySummary[] = cpu.familySummaries.map((f) => ({
      ...f,
      verifiedUsefulOutcomesPerTotalComputeCost:
        f.selectedMedianFullCostMs > 0
          ? round6((f.selectedMedianOutPerSec * 1000) / f.selectedMedianFullCostMs)
          : 0,
    }));
    const intSort = familySummaries.find((f) => f.familyId === "int-sort");
    // netRegretProtected is true exactly when the fail-closed guard retained the
    // baseline; a TOPOLOGY_VALUE_VERIFIED family must show a measured net ratio > 1,
    // and every non-verified family must have retained the baseline fail-closed.
    const netRegretProtectionEnforced =
      familySummaries.length > 0 &&
      familySummaries.every((f) =>
        f.verdict === "TOPOLOGY_VALUE_VERIFIED"
          ? f.medianNetImprovementRatio > 1
          : (f.verdict === "BASELINE_RETAINED_FAIL_CLOSED" ||
              f.verdict === "PARITY_BLOCKED_FAIL_CLOSED") &&
            f.netRegretProtected === true
      );
    const repeatableNetImprovementVerified =
      cpu.verifiedValueFamilies.length > 0 &&
      familySummaries.some(
        (f) => f.verdict === "TOPOLOGY_VALUE_VERIFIED" && f.medianNetImprovementRatio > 1
      );
    const aggregate =
      familySummaries.length > 0
        ? round6(
            familySummaries.reduce((acc, f) => acc + f.verifiedUsefulOutcomesPerTotalComputeCost, 0) /
              familySummaries.length
          )
        : 0;
    const cpuLiveUtilization: UtilizationCpuLiveProof = {
      substrate: "CPU_LIVE",
      sourceContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      selectorContract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      cpuLiveDossierDigest: cpu.cpuLiveDossierDigest,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilies: cpu.evaluatedFamilies,
      verifiedValueFamilies: cpu.verifiedValueFamilies,
      baselineRetainedFamilies: cpu.baselineRetainedFamilies,
      totalPairedTrials: cpu.totalPairedTrials,
      totalTrialsPassingParity: cpu.totalTrialsPassingParity,
      allBitExactParity: cpu.allBitExactParity && m211.compoundingSummary.allBitExactParity,
      allTrialsFullCostVerified:
        cpu.allTrialsFullCostVerified && m211.compoundingSummary.allTrialsFullCostVerified,
      netRegretProtectionEnforced,
      repeatableNetImprovementVerified,
      intSortMedianNetImprovementRatio: intSort ? intSort.medianNetImprovementRatio : null,
      bestVerifiedFamilyId: cpu.bestVerifiedFamilyId,
      bestVerifiedMedianNetRatio: cpu.bestVerifiedMedianNetRatio,
      aggregateVerifiedUsefulOutcomesPerTotalComputeCost: aggregate,
      familySummaries,
    };

    const ref = m213.archiveReference;
    const hfSeal = {
      sourceContract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      hubProfileUrl: HF_HUB_PROFILE_URL,
      datasetRepo: HF_DATASET_REPO,
      resolutionMode: ref.resolutionMode,
      datasetSha: ref.datasetSha,
      archiveRootDigest: m213.archiveRootDigest,
      readOnly: true as const,
      huggingFaceWritesExecuted: false as const,
      m213CertificateDigest: m213Cert.payloadDigest,
      m213AnchorSeq: m213.anchorSeq,
      m213CertificateVerified: m213Verification.valid,
      triAnchorDigest: m213.triAnchorBinding.triAnchorDigest,
      recursiveSelfRootDigest: m213.triAnchorBinding.recursiveSelfRootDigest,
    };
    const hfRootAnchor: UtilizationHfRootAnchor = { ...hfSeal, bindingDigest: digestOf(hfSeal) };

    const pool = m211.poolSnapshot;
    const expSeal = {
      sourceContract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      m211CertificateDigest: m211Cert.payloadDigest,
      m211CertificateVerified: m211Verification.valid,
      poolPartitionKey: pool.partitionKey,
      poolEpoch: pool.poolEpoch,
      poolHeadDigest: pool.poolHeadDigest,
      totalFingerprints: pool.totalFingerprints,
      totalVerifiedSamples: pool.totalVerifiedSamples,
      zeroTenantLeakagePassed: m211.zeroLeakageReport.passed,
      inspectedTokenCount: m211.zeroLeakageReport.inspectedTokenCount,
      coldStartMeanCalibError: m211.compoundingSummary.coldStartMeanCalibError,
      warmStartMeanCalibError: m211.compoundingSummary.warmStartMeanCalibError,
      calibrationErrorReduction: m211.compoundingSummary.calibrationErrorReduction,
    };
    const experiencePoolBinding: UtilizationExperiencePoolBinding = {
      ...expSeal,
      bindingDigest: digestOf(expSeal),
    };

    const asset = m212.pillar3DesignNetwork.asset;
    const designSeal = {
      sourceContract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      m212RecordDigest: m212Record.payloadDigest,
      m212RecordVerified: m212Verification.valid,
      flywheelSeq: m212.flywheelSeq,
      designDigest: m212.provenanceChain.designDigest,
      parentDesignDigest: m212.provenanceChain.parentDesignDigest,
      forkDepth: m212.pillar3DesignNetwork.forkDepth,
      lineageValid: m212.pillar3DesignNetwork.lineageValid,
      provenanceUnbroken: m212.provenanceChain.unbroken,
      licenseId: asset.payload.licenseId,
      commercialReuseAllowed: asset.payload.commercialReuseAllowed,
      foundryArenaSubstrate: "SIMULATION_ONLY" as const,
      foundryArenaEvidenceOnly: true as const,
      foundryArenaMixedIntoCpuLiveMetrics: false as const,
      billingMutationExecuted: false as const,
      stripeWritesExecuted: false as const,
    };
    const designNetworkProvenance: UtilizationDesignNetworkProvenance = {
      ...designSeal,
      bindingDigest: digestOf(designSeal),
    };

    const govSeal = {
      sourceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      envelopeId: m206Envelope.envelopeId,
      envelopeDigest: m206Envelope.payloadSha256,
      envelopeSignature: m206Envelope.signatureHmacSha256,
      envelopeVerified: m206Verification.valid,
      envelopeSequence: m206Envelope.envelopeSequence,
      horizontalFromDayOne: true as const,
      attachedToEveryStage: true as const,
      bitExactParity: m206Envelope.reproducibility.bitExactParity,
      observabilityCoreValueMetric: m206Envelope.observability.coreValueMetric,
    };
    const governanceEnvelope: UtilizationGovernanceEnvelopeBinding = {
      ...govSeal,
      bindingDigest: digestOf(govSeal),
    };

    const commercialSafety = {
      billingMutationExecuted: false as const,
      stripeWritesExecuted: false as const,
      outboundExecuted: false as const,
      humanApprovalExecuted: false as const,
      paidConversionExecuted: false as const,
      huggingFaceWritesExecuted: false as const,
      acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
    };

    const hfIntegrity =
      hfRootAnchor.m213CertificateVerified &&
      ref.readOnly === true &&
      ref.unauthenticatedWritesPermitted === false &&
      ref.datasetRepo === HF_DATASET_REPO &&
      m213.memoryAnchor.archiveRootDigest === m213.archiveRootDigest;
    const governanceAttached =
      governanceEnvelope.envelopeVerified &&
      m206Envelope.vertical === FRONT_DOOR_VERTICAL &&
      m206Envelope.contract === HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
    const zeroMutations =
      m213.commercialSafety.billingMutationExecuted === false &&
      m213.commercialSafety.outboundExecuted === false &&
      m213.commercialSafety.huggingFaceWritesExecuted === false &&
      m211.billingMutationExecuted === false &&
      m211.outboundExecuted === false &&
      m212.commercialSafety.billingMutationExecuted === false &&
      m212.commercialSafety.outboundExecuted === false;

    const checks: UtilizationGateCheck[] = [
      {
        checkId: "BIT_EXACT_PARITY",
        passed:
          cpuLiveUtilization.allBitExactParity &&
          cpuLiveUtilization.totalTrialsPassingParity === cpuLiveUtilization.totalPairedTrials,
        detail:
          "M172 independent oracle bit-exact parity on " +
          String(cpuLiveUtilization.totalTrialsPassingParity) +
          "/" +
          String(cpuLiveUtilization.totalPairedTrials) +
          " paired CPU_LIVE trials.",
      },
      {
        checkId: "FULL_COST_ACCOUNTING",
        passed: cpuLiveUtilization.allTrialsFullCostVerified,
        detail: "6-component full-cost accounting verified on every paired CPU_LIVE trial.",
      },
      {
        checkId: "NET_REGRET_PROTECTION",
        passed: cpuLiveUtilization.netRegretProtectionEnforced,
        detail:
          "Fail-closed net-regret protection: families without verified net improvement retain BASELINE_RETAINED_FAIL_CLOSED.",
      },
      {
        checkId: "REPEATABLE_CPU_LIVE_NET_IMPROVEMENT",
        passed: cpuLiveUtilization.repeatableNetImprovementVerified,
        detail:
          "Verified CPU_LIVE net improvement on " +
          String(cpuLiveUtilization.verifiedValueFamilies.length) +
          " workload families (best " +
          String(cpuLiveUtilization.bestVerifiedFamilyId) +
          " " +
          String(cpuLiveUtilization.bestVerifiedMedianNetRatio) +
          "x).",
      },
      {
        checkId: "HF_ROOT_ANCHOR_INTEGRITY",
        passed: hfIntegrity,
        detail:
          "Read-only HF " + HF_DATASET_REPO + " archiveRootDigest " + hfRootAnchor.archiveRootDigest.slice(0, 16) + " bound via verified M213 certificate.",
      },
      {
        checkId: "HORIZONTAL_TELEMETRY_GOVERNANCE_ENVELOPE_ATTACHED",
        passed: governanceAttached,
        detail:
          "M206 horizontal Telemetry/Governance envelope " +
          governanceEnvelope.envelopeId +
          " verified and attached to every Workbench stage.",
      },
      {
        checkId: "ZERO_BILLING_OUTBOUND_MUTATIONS",
        passed: zeroMutations,
        detail:
          "Zero billing, Stripe, outbound, paid-conversion, and Hugging Face write mutations across M213, M211, and M212 evidence.",
      },
    ];
    const passedCount = checks.filter((c) => c.passed).length;
    const gatePassed = passedCount === checks.length && checks.length === 7;
    const gateSeal = {
      gateId: "SEVEN_POINT_COMMERCIAL_UTILIZATION_ACCEPTANCE_GATE" as const,
      failClosed: true as const,
      checks,
      passedCount,
      totalChecks: 7 as const,
      passed: gatePassed,
      verdict: gatePassed
        ? ("COMMERCIAL_UTILIZATION_ACCEPTED" as const)
        : ("COMMERCIAL_UTILIZATION_HELD_FAIL_CLOSED" as const),
    };
    const acceptanceGate: CommercialUtilizationAcceptanceGate = {
      ...gateSeal,
      gateDigest: digestOf(gateSeal),
    };

    const completed: WorkbenchStageStatus = "COMPLETED";
    const held: WorkbenchStageStatus = "HELD_FAIL_CLOSED";
    const stages = buildStageChain([
      {
        stageId: "COMMERCIAL_ENTRY",
        status: completed,
        evidenceSources: ["vertical-registry", HF_TOPOLOGICAL_ANCHOR_CONTRACT],
        evidence: { tenantId, verticalId: FRONT_DOOR_VERTICAL, adapterProfileDigest: adapterProfile.profileDigest, archiveRootDigest: hfRootAnchor.archiveRootDigest },
      },
      {
        stageId: "WORKSPACE_A_ORCHESTRATION",
        status: completed,
        evidenceSources: [VERIFIED_EXPERIENCE_REUSE_CONTRACT, PREDICTIVE_TOPOLOGY_VALUE_CONTRACT],
        evidence: { experiencePoolBindingDigest: experiencePoolBinding.bindingDigest, modelAnchorDigest: m213.modelAnchor.modelAnchorDigest },
      },
      {
        stageId: "WORKBENCH_B_EXECUTION",
        status: cpuLiveUtilization.allBitExactParity ? completed : held,
        evidenceSources: [PREDICTIVE_TOPOLOGY_VALUE_CONTRACT, "CPU_LIVE"],
        evidence: { cpuLiveDossierDigest: cpuLiveUtilization.cpuLiveDossierDigest, familySummaries },
      },
      {
        stageId: "PROOF_VERIFICATION",
        status:
          cpuLiveUtilization.allBitExactParity && cpuLiveUtilization.allTrialsFullCostVerified
            ? completed
            : held,
        evidenceSources: ["M172_BIT_EXACT_ORACLE", HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT],
        evidence: { totalPairedTrials: cpuLiveUtilization.totalPairedTrials, totalTrialsPassingParity: cpuLiveUtilization.totalTrialsPassingParity, governanceBindingDigest: governanceEnvelope.bindingDigest },
      },
      {
        stageId: "COMMERCIAL_ACCEPTANCE",
        status: gatePassed ? completed : held,
        evidenceSources: ["SEVEN_POINT_COMMERCIAL_UTILIZATION_ACCEPTANCE_GATE"],
        evidence: { gateDigest: acceptanceGate.gateDigest, verdict: acceptanceGate.verdict },
      },
      {
        stageId: "PAID_CONVERSION_READY",
        status: gatePassed ? completed : held,
        evidenceSources: [COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT, "READINESS_ONLY_NO_BILLING"],
        evidence: { designBindingDigest: designNetworkProvenance.bindingDigest, licenseId, paidConversionExecuted: false, billingMutationExecuted: false },
      },
      {
        stageId: "WORKSPACE_A_RETURN",
        status: gatePassed ? completed : held,
        evidenceSources: [DURABLE_FEEDBACK_DECISIONS_CONTRACT, "WORKSPACE_A"],
        evidence: { prevCertificateDigest, utilizationSeq, priorLineageDigest, experiencePoolHeadDigest: experiencePoolBinding.poolHeadDigest },
      },
    ]);
    const allStagesCompleted = stages.every((s) => s.status === "COMPLETED");
    const stageChainHeadDigest = stages[stages.length - 1].stageDigest;
    const handoffSeal = {
      schema: WORKSPACE_WORKBENCH_HANDOFF_SCHEMA,
      handoffId:
        "m215-handoff-" + tenantId.replace(/[^a-zA-Z0-9_-]/g, "") + "-seq" + String(utilizationSeq),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      adapterProfileDigest: adapterProfile.profileDigest,
      stageCount: stages.length,
      stages,
      stageChainHeadDigest,
      allStagesCompleted,
      returnedToWorkspaceA: stages[stages.length - 1].stageId === "WORKSPACE_A_RETURN",
    };
    const handoff: WorkspaceWorkbenchHandoff = { ...handoffSeal, handoffDigest: digestOf(handoffSeal) };

    const utilizationEpoch = hydratedMid.currentEpoch + 1;
    const feedbackSeq = hydratedMid.feedbackEntries.length + 1;
    const decisionSeq = hydratedMid.decisionRecords.length + 1;
    const latestFeedback = hydratedMid.feedbackEntries[hydratedMid.feedbackEntries.length - 1];
    const latestDecision = hydratedMid.decisionRecords[hydratedMid.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new WorkbenchCommercialUtilizationError(
        "INVALID_REQUEST",
        "Upstream evidence did not persist M202 durable feedback and decision records.",
        500
      );
    }

    const durableContinuity: UtilizationDurableContinuity = {
      durableContract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      m202PriorEpoch: hydratedBefore.currentEpoch,
      m202PersistedEpoch: utilizationEpoch,
      m202FeedbackHeadDigestBeforeAppend: hydratedMid.feedbackHeadDigest,
      m202DecisionHeadDigestBeforeAppend: hydratedMid.decisionHeadDigest,
      priorUtilizationCount: priorEntries.length,
      priorCertificateDigests: priorEntries.map((e) => e.certificateDigest),
      priorUtilizationLineageDigest: priorLineageDigest,
      utilizationLineageDigest: UTILIZATION_GENESIS_DIGEST,
      coldRestartHydrated: priorEntries.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous: lineageChainContinuous,
    };

    let virtualSiliconAnnex: UtilizationVirtualSiliconAnnex | null = null;
    if (includeAnnex && m213.virtualSiliconAnnex !== null) {
      virtualSiliconAnnex = m213.virtualSiliconAnnex;
    }

    const certificateId =
      "m215-workbench-utilization-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-seq" +
      String(utilizationSeq) +
      "-" +
      hfRootAnchor.archiveRootDigest.slice(0, 10);

    const basePayload: WorkbenchCommercialUtilizationCertificatePayload = {
      schema: WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA,
      contract: WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
      certificateId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      instanceId,
      utilizationSeq,
      prevCertificateDigest,
      issuedAt,
      adapterProfile,
      verticalRegistry: WORKBENCH_VERTICAL_REGISTRY,
      handoff,
      cpuLiveUtilization,
      hfRootAnchor,
      experiencePoolBinding,
      designNetworkProvenance,
      governanceEnvelope,
      acceptanceGate,
      durableContinuity,
      virtualSiliconAnnex,
      commercialSafety,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };

    const utilizationLineageDigest = computeLineageDigest(
      priorLineageDigest,
      prevCertificateDigest,
      utilizationSeq,
      hfRootAnchor.archiveRootDigest,
      stageChainHeadDigest,
      acceptanceGate.gateDigest
    );
    const payload: WorkbenchCommercialUtilizationCertificatePayload = {
      ...basePayload,
      durableContinuity: { ...durableContinuity, utilizationLineageDigest },
    };
    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: WorkbenchCommercialUtilizationCertificate = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: feedbackSeq,
      epoch: utilizationEpoch,
      prevEntryDigest: hydratedMid.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: cpuLiveUtilization.allBitExactParity,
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

    const persistedEntry: PersistedUtilizationEntry = {
      utilizationSeq,
      certificateDigest: payloadDigest,
      prevCertificateDigest,
      utilizationLineageDigest,
      archiveRootDigest: hfRootAnchor.archiveRootDigest,
      stageChainHeadDigest,
      gateDigest: acceptanceGate.gateDigest,
      instanceId,
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: decisionSeq,
      epoch: utilizationEpoch,
      prevDecisionDigest: hydratedMid.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: WORKBENCH_UTILIZATION_LINEAGE_MARKER + canonicalJson(persistedEntry),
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
      expectedEpoch: hydratedMid.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderWorkbenchUtilizationMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: WorkbenchCommercialUtilizationCertificate,
    signingSecret: string
  ): UtilizationVerificationResult {
    const errors: string[] = [];
    const p = certificate.payload;

    const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
    if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

    const signatureMatch = timingSafeHexEqual(
      hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest),
      certificate.signature
    );
    if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

    const expectedProfile = buildWorkbenchAdapterProfile();
    const adapterProfileValid =
      timingSafeHexEqual(digestOf(omitDigestKey(p.adapterProfile, "profileDigest")), p.adapterProfile.profileDigest) &&
      p.adapterProfile.profileDigest === expectedProfile.profileDigest &&
      p.handoff.adapterProfileDigest === p.adapterProfile.profileDigest &&
      canonicalJson(p.verticalRegistry) === canonicalJson(WORKBENCH_VERTICAL_REGISTRY) &&
      p.adapterProfile.verticalAgnostic === true;
    if (!adapterProfileValid) errors.push("Workbench adapter profile or vertical registry mismatch.");

    const h = p.handoff;
    const stageChainValid =
      verifyStageChain(h.stages) &&
      h.stageCount === h.stages.length &&
      h.stages.length > 0 &&
      h.stageChainHeadDigest === h.stages[h.stages.length - 1].stageDigest &&
      h.tenantId === p.tenantId &&
      h.allStagesCompleted === h.stages.every((s) => s.status === "COMPLETED") &&
      timingSafeHexEqual(digestOf(omitDigestKey(h, "handoffDigest")), h.handoffDigest);
    if (!stageChainValid) errors.push("Workspace A <-> Workbench B stage chain mismatch.");

    const g = p.acceptanceGate;
    const gateDigestValid =
      timingSafeHexEqual(digestOf(omitDigestKey(g, "gateDigest")), g.gateDigest) &&
      g.checks.length === 7 &&
      g.totalChecks === 7 &&
      g.passedCount === g.checks.filter((c) => c.passed).length &&
      g.passed === (g.passedCount === 7) &&
      g.checks.every((c, i) => c.checkId === ["BIT_EXACT_PARITY", "FULL_COST_ACCOUNTING", "NET_REGRET_PROTECTION", "REPEATABLE_CPU_LIVE_NET_IMPROVEMENT", "HF_ROOT_ANCHOR_INTEGRITY", "HORIZONTAL_TELEMETRY_GOVERNANCE_ENVELOPE_ATTACHED", "ZERO_BILLING_OUTBOUND_MUTATIONS"][i]) &&
      h.stages[4].evidenceDigest ===
        digestOf({ gateDigest: g.gateDigest, verdict: g.verdict });
    if (!gateDigestValid) errors.push("7-point acceptance gate digest or stage binding mismatch.");

    const bindings = [p.hfRootAnchor, p.experiencePoolBinding, p.designNetworkProvenance, p.governanceEnvelope];
    const dc = p.durableContinuity;
    const lineageOk =
      dc.lineageContinuous === true &&
      (dc.priorUtilizationCount === 0
        ? dc.priorUtilizationLineageDigest === UTILIZATION_GENESIS_DIGEST &&
          p.prevCertificateDigest === UTILIZATION_GENESIS_DIGEST
        : dc.priorCertificateDigests.length === dc.priorUtilizationCount &&
          dc.priorCertificateDigests[dc.priorCertificateDigests.length - 1] === p.prevCertificateDigest) &&
      timingSafeHexEqual(
        computeLineageDigest(
          dc.priorUtilizationLineageDigest,
          p.prevCertificateDigest,
          p.utilizationSeq,
          p.hfRootAnchor.archiveRootDigest,
          p.handoff.stageChainHeadDigest,
          p.acceptanceGate.gateDigest
        ),
        dc.utilizationLineageDigest
      );
    const anchorBindingsValid =
      bindings.every((b) => timingSafeHexEqual(digestOf(omitDigestKey(b, "bindingDigest")), b.bindingDigest)) &&
      p.hfRootAnchor.readOnly === true &&
      p.hfRootAnchor.huggingFaceWritesExecuted === false &&
      p.hfRootAnchor.datasetRepo === HF_DATASET_REPO &&
      p.hfRootAnchor.m213CertificateVerified === true &&
      p.experiencePoolBinding.m211CertificateVerified === true &&
      p.experiencePoolBinding.zeroTenantLeakagePassed === true &&
      p.designNetworkProvenance.m212RecordVerified === true &&
      p.designNetworkProvenance.foundryArenaSubstrate === "SIMULATION_ONLY" &&
      p.designNetworkProvenance.foundryArenaMixedIntoCpuLiveMetrics === false &&
      p.governanceEnvelope.envelopeVerified === true &&
      p.governanceEnvelope.horizontalFromDayOne === true &&
      lineageOk;
    if (!anchorBindingsValid) errors.push("HF root / experience pool / Design Network / governance binding or utilization lineage mismatch.");

    const c = p.cpuLiveUtilization;
    const cpuLiveUtilizationValid =
      c.substrate === "CPU_LIVE" &&
      c.familySummaries.every((f) => f.allBitExactParity === true || c.allBitExactParity === false) &&
      c.coreValueMetric === CORE_VALUE_METRIC;
    if (!cpuLiveUtilizationValid) errors.push("CPU_LIVE utilization proof invalid.");

    let annexIsolationValid = true;
    if (p.virtualSiliconAnnex !== null) {
      const a = p.virtualSiliconAnnex;
      annexIsolationValid =
        a.substrate === "SIMULATION_ONLY" &&
        a.evidenceOnly === true &&
        a.mixedIntoCpuLiveMetrics === false &&
        a.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
        a.hardwareReadiness === "NOT_ESTABLISHED" &&
        a.physicalBoardStatus === "needs real board" &&
        a.sourceAnnex.substrate === "SIMULATION_ONLY" &&
        a.sourceAnnex.mixedIntoCpuLiveMetrics === false &&
        timingSafeHexEqual(digestOf(a.sourceAnnex), a.annexDigest);
    }
    if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

    const s = p.commercialSafety;
    const truthBoundariesValid =
      p.schema === WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA &&
      p.contract === WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT &&
      p.verticalId === FRONT_DOOR_VERTICAL &&
      s.billingMutationExecuted === false &&
      s.stripeWritesExecuted === false &&
      s.outboundExecuted === false &&
      s.humanApprovalExecuted === false &&
      s.paidConversionExecuted === false &&
      s.huggingFaceWritesExecuted === false &&
      s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
      p.designNetworkProvenance.billingMutationExecuted === false &&
      p.designNetworkProvenance.stripeWritesExecuted === false;
    if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

    return deepFreeze({
      valid: errors.length === 0,
      payloadDigestMatch,
      signatureMatch,
      adapterProfileValid,
      stageChainValid,
      gateDigestValid,
      anchorBindingsValid,
      cpuLiveUtilizationValid,
      annexIsolationValid,
      truthBoundariesValid,
      errors,
    });
  }
}

export function renderWorkbenchUtilizationMarkdown(
  certificate: WorkbenchCommercialUtilizationCertificate
): string {
  const p = certificate.payload;
  const lines: string[] = [
    "# M215 Generalized Workbench Runtime Wire & Compute/Silicon Commercial Utilization",
    "",
    "- **Contract:** `" + p.contract + "` | **Schema:** `" + p.schema + "`",
    "- **Certificate:** `" + p.certificateId + "` (seq " + String(p.utilizationSeq) + ")",
    "- **Prev Certificate Digest:** `" + p.prevCertificateDigest + "`",
    "- **Payload Digest:** `" + certificate.payloadDigest + "`",
    "",
    "## Workspace A <-> Workbench B Handoff",
    "",
    "| # | Stage | Surface | Status |",
    "|---|---|---|---|",
  ];
  for (const s of p.handoff.stages) {
    lines.push("| " + String(s.stageIndex) + " | `" + s.stageId + "` | `" + s.surface + "` | `" + s.status + "` |");
  }
  lines.push(
    "",
    "## CPU_LIVE Commercial Utilization (Compute/Silicon first vertical)",
    "",
    "| Family | Selected Topology | Verdict | Median Net Ratio | Verified useful outcomes / Total compute cost |",
    "|---|---|---|---|---|",
  );
  for (const f of p.cpuLiveUtilization.familySummaries) {
    lines.push(
      "| `" + f.familyId + "` | `" + f.selectedTopology + "` | `" + f.verdict + "` | " +
        String(f.medianNetImprovementRatio) + "x | " + String(f.verifiedUsefulOutcomesPerTotalComputeCost) + " |"
    );
  }
  lines.push(
    "",
    "## 7-Point Commercial Utilization Acceptance Gate",
    "",
    ...p.acceptanceGate.checks.map((c) => "- `" + c.checkId + "`: `" + String(c.passed) + "`"),
    "- **Verdict:** `" + p.acceptanceGate.verdict + "`",
    "",
    "## Anchors",
    "",
    "- **HF root (" + p.hfRootAnchor.datasetRepo + "):** `" + p.hfRootAnchor.archiveRootDigest + "` (" + p.hfRootAnchor.resolutionMode + ", readOnly=true)",
    "- **M211 experience pool:** epoch " + String(p.experiencePoolBinding.poolEpoch) + ", zero-leakage `" + String(p.experiencePoolBinding.zeroTenantLeakagePassed) + "`",
    "- **M212 Design Network:** design `" + p.designNetworkProvenance.designDigest + "`, forkDepth " + String(p.designNetworkProvenance.forkDepth),
    "- **M206 Governance envelope:** `" + p.governanceEnvelope.envelopeId + "`",
    "- **M202 epoch:** " + String(p.durableContinuity.m202PersistedEpoch) + " | **Utilization lineage:** `" + p.durableContinuity.utilizationLineageDigest + "`",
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
