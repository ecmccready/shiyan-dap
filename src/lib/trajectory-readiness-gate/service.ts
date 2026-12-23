/**
 * M217 - Comprehensive Trajectory Audit, Polish & Production Readiness Gate Service
 * Contract: aethel.trajectory-readiness-gate/1
 *
 * Orchestrates a consolidated trajectory audit on one shared M202 durable SQL store:
 *   Stage 1: COMPUTE_SILICON vertical admission, license & resolution validation
 *   Stage 2: M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED)
 *   Stage 3: M213 HF archive root anchor (which runs M210 CPU_LIVE selection)
 *   Stage 4: M211 verified experience reuse (zero-leakage anonymized prior pool)
 *   Stage 5: M212 compute-to-foundry-to-design-network flywheel provenance
 *   Stage 6: M206 horizontal Telemetry/Governance envelope + repeatable proof
 *   Stage 7: 10-point fail-closed Trajectory Readiness Gate, boolean-only operator
 *            preflight, signed hash-chained TrajectoryReadinessCertificate, and
 *            M202 lineage persistence for cold-restart continuity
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
  HF_ARCHIVE_RESOLUTION_REQUESTS,
  HfTopologicalAnchorError,
  HfTopologicalAnchorService,
  archiveReferenceSealFields,
  type HfReadOnlyFetch,
  type HfTopologicalAnchorCertificate,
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
  DURABLE_FEEDBACK_DECISIONS_CONTRACT as DURABLE_CONTRACT_FROM_READINESS,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  TRAJECTORY_GATE_DESCRIPTIONS,
  TRAJECTORY_GATE_IDS,
  TRAJECTORY_GENESIS_DIGEST,
  TRAJECTORY_READINESS_CERTIFICATE_SCHEMA,
  TRAJECTORY_READINESS_GATE_CONTRACT,
  TRAJECTORY_READINESS_GATE_REPORT_SCHEMA,
  TRAJECTORY_STACK_INVENTORY,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  computeGateDigest,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  timingSafeHexEqual,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type HfArchiveResolutionRequest,
  type OperatorPreflightSummary,
  type TrajectoryCpuLiveComponent,
  type TrajectoryCpuLiveFamilySummary,
  type TrajectoryDurableContinuity,
  type TrajectoryExperienceReuseComponent,
  type TrajectoryFlywheelComponent,
  type TrajectoryGateCheck,
  type TrajectoryGateId,
  type TrajectoryGovernanceComponent,
  type TrajectoryHfAnchorComponent,
  type TrajectoryReadinessCertificate,
  type TrajectoryReadinessCertificatePayload,
  type TrajectoryReadinessGateReport,
  type TrajectoryReadinessVerificationResult,
  type TrajectoryVirtualSiliconAnnex,
} from "./contract";

export type TrajectoryReadinessErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_LICENSE_ID"
  | "INVALID_RESOLUTION_MODE"
  | "SIGNING_SECRET_REQUIRED";

export class TrajectoryReadinessError extends Error {
  readonly code: TrajectoryReadinessErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: TrajectoryReadinessErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "TrajectoryReadinessError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunTrajectoryReadinessInput {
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
  readonly operatorPreflight: OperatorPreflightSummary;
}

export interface RunTrajectoryReadinessOutput {
  readonly certificate: TrajectoryReadinessCertificate;
  readonly markdown: string;
}

export const TRAJECTORY_AUDIT_LINEAGE_MARKER = "M217_TRAJECTORY_READINESS_AUDIT:" as const;

interface PersistedAuditEntry {
  readonly auditSeq: number;
  readonly certificateDigest: string;
  readonly prevCertificateDigest: string;
  readonly gateDigest: string;
  readonly archiveRootDigest: string;
  readonly m202EpochAfterAudit: number;
  readonly instanceId: string;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function isResolutionRequest(value: string): value is HfArchiveResolutionRequest {
  return (HF_ARCHIVE_RESOLUTION_REQUESTS as readonly string[]).includes(value);
}

function mapComponentError(err: unknown, label: string): never {
  if (
    err instanceof HfTopologicalAnchorError ||
    err instanceof VerifiedExperienceReuseError ||
    err instanceof ComputeFoundryDesignFlywheelError ||
    err instanceof HorizontalGovernanceError
  ) {
    throw new TrajectoryReadinessError(
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : "INVALID_REQUEST",
      label + ": " + err.message,
      err.httpStatus,
      { ...err.detail, componentCode: err.code }
    );
  }
  throw err;
}

function parsePersistedAuditEntries(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedAuditEntry[] {
  const entries: PersistedAuditEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(TRAJECTORY_AUDIT_LINEAGE_MARKER)) continue;
    const parsed: unknown = JSON.parse(rationale.slice(TRAJECTORY_AUDIT_LINEAGE_MARKER.length));
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.auditSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevCertificateDigest === "string" &&
      typeof obj.gateDigest === "string" &&
      typeof obj.archiveRootDigest === "string" &&
      typeof obj.m202EpochAfterAudit === "number" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        auditSeq: obj.auditSeq,
        certificateDigest: obj.certificateDigest,
        prevCertificateDigest: obj.prevCertificateDigest,
        gateDigest: obj.gateDigest,
        archiveRootDigest: obj.archiveRootDigest,
        m202EpochAfterAudit: obj.m202EpochAfterAudit,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.auditSeq - b.auditSeq);
}

function check(gateId: TrajectoryGateId, passed: boolean, evidence: string): TrajectoryGateCheck {
  return { gateId, description: TRAJECTORY_GATE_DESCRIPTIONS[gateId], passed, evidence };
}

function isBooleanOnlyPreflight(p: OperatorPreflightSummary): boolean {
  const keys = Object.keys(p).sort();
  const expected = [
    "authSecretConfigured",
    "failClosedWhenUnconfigured",
    "note",
    "operatorRuntimeReadiness",
    "postgresConfigured",
    "secretValuesExposed",
  ];
  return (
    keys.length === expected.length &&
    keys.every((k, i) => k === expected[i]) &&
    typeof p.authSecretConfigured === "boolean" &&
    typeof p.postgresConfigured === "boolean" &&
    p.failClosedWhenUnconfigured === true &&
    p.secretValuesExposed === false &&
    (p.operatorRuntimeReadiness === "OPERATOR_RUNTIME_READY" ||
      p.operatorRuntimeReadiness === "CODE_READY_PENDING_OPERATOR_AUTH_SECRET") &&
    (p.operatorRuntimeReadiness === "OPERATOR_RUNTIME_READY") === p.authSecretConfigured
  );
}

export class TrajectoryReadinessGateService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly m213Service: HfTopologicalAnchorService;
  readonly m211Service: VerifiedExperienceReuseService;
  readonly m212Service: ComputeFoundryDesignFlywheelService;
  readonly m206Service: HorizontalTelemetryGovernanceService;
  readonly defaultInstanceId: string;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m217-trajectory-readiness-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m213Service = new HfTopologicalAnchorService(durableStore, defaultInstanceId, fetchImpl);
    this.m211Service = new VerifiedExperienceReuseService(durableStore, defaultInstanceId);
    this.m212Service = new ComputeFoundryDesignFlywheelService(durableStore, defaultInstanceId);
    this.m206Service = new HorizontalTelemetryGovernanceService(durableStore, defaultInstanceId);
  }

  async runReadinessAudit(
    input: RunTrajectoryReadinessInput
  ): Promise<RunTrajectoryReadinessOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new TrajectoryReadinessError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new TrajectoryReadinessError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M217 trajectory readiness gate serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new TrajectoryReadinessError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }
    const licenseId: FlywheelDesignLicenseId = rawLicense;

    const rawResolution = input.resolutionMode ?? "DETERMINISTIC_ARCHIVE_SNAPSHOT";
    if (!isResolutionRequest(rawResolution)) {
      throw new TrajectoryReadinessError(
        "INVALID_RESOLUTION_MODE",
        "resolutionMode must be one of " + HF_ARCHIVE_RESOLUTION_REQUESTS.join(", ") + ".",
        400,
        { receivedResolutionMode: rawResolution }
      );
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new TrajectoryReadinessError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M217 trajectory readiness certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;
    const includeAnnex = input.includeVirtualSiliconAnnex === true;
    const families = input.workloadFamilies ?? DEFAULT_MULTI_FAMILY_PORTFOLIO;

    // Stage 2: M202 ledger integrity (fails closed 409 LEDGER_TAMPER_DETECTED).
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const epochBefore = hydratedBefore.currentEpoch;

    // Stage 3: M213 HF archive root anchor (runs M210 CPU_LIVE predictive topology).
    let anchorCert: HfTopologicalAnchorCertificate;
    let anchorValid = false;
    try {
      const r = await this.m213Service.runAnchor({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: families,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        licenseId,
        resolutionMode: rawResolution,
        includeVirtualSiliconAnnex: includeAnnex,
        signingSecret,
      });
      anchorCert = r.certificate;
      anchorValid = this.m213Service.verifyCertificate(anchorCert, signingSecret).valid;
    } catch (err: unknown) {
      mapComponentError(err, "M213 HF topological anchor");
    }

    // Stage 4: M211 verified experience reuse.
    let reuseCert;
    let reuseValid = false;
    try {
      const r = await this.m211Service.executeExperienceReuse({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        mode: "CONTRIBUTE_AND_EXTRACT",
        families,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        signingSecret,
      });
      reuseCert = r.certificate;
      reuseValid = this.m211Service.verifyCertificate(reuseCert, signingSecret).valid;
    } catch (err: unknown) {
      mapComponentError(err, "M211 verified experience reuse");
    }

    // Stage 5: M212 flywheel provenance.
    let flyRecord;
    let flyValid = false;
    try {
      const r = await this.m212Service.runFlywheel({
        tenantId,
        verticalId: "COMPUTE_SILICON",
        instanceId,
        workloadFamilies: families,
        trialsPerFamily: input.trialsPerFamily,
        repeatsOverride: input.repeatsOverride,
        seedBase: input.seedBase,
        licenseId,
        signingSecret,
      });
      flyRecord = r.record;
      flyValid = this.m212Service.verifyFlywheelRecord(flyRecord, signingSecret).valid;
    } catch (err: unknown) {
      mapComponentError(err, "M212 design flywheel");
    }

    // Stage 6: M206 horizontal governance.
    let govEnvelope;
    let govValid = false;
    try {
      const r = await this.m206Service.runHorizontalGovernance({
        tenantId,
        instanceId,
        vertical: "COMPUTE_SILICON",
        includeNetImprovementProof: true,
        signingSecret,
      });
      govEnvelope = r.envelope;
      govValid = this.m206Service.verifyEnvelope(govEnvelope, signingSecret).valid;
    } catch (err: unknown) {
      mapComponentError(err, "M206 horizontal governance");
    }

    const hydratedAfterComponents = await this.durableStore.loadTenantState(tenantId);
    const priorAudits = parsePersistedAuditEntries(hydratedAfterComponents.decisionRecords);
    const auditSeq = priorAudits.length + 1;
    const prevCertificateDigest =
      priorAudits.length > 0
        ? priorAudits[priorAudits.length - 1].certificateDigest
        : TRAJECTORY_GENESIS_DIGEST;
    const issuedAt = new Date().toISOString();

    // Component summaries.
    const ap = anchorCert.payload;
    const ref = ap.archiveReference;
    const recomputedRoot = digestOf(archiveReferenceSealFields(ref));
    const hfAnchor: TrajectoryHfAnchorComponent = {
      milestone: "M213",
      contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
      certificateDigest: anchorCert.payloadDigest,
      certificateSignatureValid: anchorValid,
      datasetRepo: HF_DATASET_REPO,
      datasetSha: ref.datasetSha,
      archiveRootDigest: ap.archiveRootDigest,
      resolutionMode: ref.resolutionMode,
      matchesVerifiedSnapshot: ref.matchesVerifiedSnapshot,
      readOnly: true,
      unauthenticatedWritesPermitted: false,
      anchorSeq: ap.anchorSeq,
      triAnchorDigest: ap.triAnchorBinding.triAnchorDigest,
      recursiveSelfRootDigest: ap.triAnchorBinding.recursiveSelfRootDigest,
      huggingFaceWritesExecuted: false,
    };

    const cpu = ap.cpuLiveProof;
    const familySummaries: TrajectoryCpuLiveFamilySummary[] = cpu.familySummaries.map((f) => ({
      familyId: f.familyId,
      selectedTopology: f.selectedTopology,
      verdict: f.verdict,
      medianNetImprovementRatio: f.medianNetImprovementRatio,
      allBitExactParity: f.allBitExactParity,
      allTrialsFullCostVerified: f.allTrialsFullCostVerified,
      netRegretProtected: f.netRegretProtected,
    }));
    const intSort = familySummaries.find((f) => f.familyId === "int-sort");
    const cpuLive: TrajectoryCpuLiveComponent = {
      milestone: "M210",
      contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
      substrate: "CPU_LIVE",
      cpuLiveDossierDigest: cpu.cpuLiveDossierDigest,
      coreValueMetric: CORE_VALUE_METRIC,
      evaluatedFamilies: cpu.evaluatedFamilies,
      verifiedValueFamilies: cpu.verifiedValueFamilies,
      baselineRetainedFamilies: cpu.baselineRetainedFamilies,
      totalPairedTrials: cpu.totalPairedTrials,
      totalTrialsPassingParity: cpu.totalTrialsPassingParity,
      allBitExactParity: cpu.allBitExactParity,
      allTrialsFullCostVerified: cpu.allTrialsFullCostVerified,
      customerValueGatePassed: cpu.customerValueGatePassed,
      intSortMedianNetImprovementRatio: intSort ? intSort.medianNetImprovementRatio : null,
      intSortVerdict: intSort ? intSort.verdict : null,
      // M210 marks netRegretProtected=true when a family fell back fail-closed and
      // false when the candidate verifiably reduced full cost; a family is
      // protected when it is either verified or retained the baseline fail-closed.
      allFamiliesNetRegretProtected:
        familySummaries.length > 0 &&
        familySummaries.every(
          (f) =>
            f.verdict === "TOPOLOGY_VALUE_VERIFIED" ||
            (f.netRegretProtected &&
              f.selectedTopology === "LINEAR_BASELINE_TOPOLOGY" &&
              (f.verdict === "BASELINE_RETAINED_FAIL_CLOSED" ||
                f.verdict === "PARITY_BLOCKED_FAIL_CLOSED"))
        ),
      familySummaries,
    };

    const rp = reuseCert.payload;
    const experienceReuse: TrajectoryExperienceReuseComponent = {
      milestone: "M211",
      contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
      certificateDigest: reuseCert.payloadDigest,
      certificateSignatureValid: reuseValid,
      mode: rp.mode,
      zeroLeakagePassed: rp.zeroLeakageReport.passed,
      inspectedTokenCount: rp.zeroLeakageReport.inspectedTokenCount,
      leakedTokenCount: rp.zeroLeakageReport.leakedTokensFound.length,
      poolEntryCount: rp.poolSnapshot.totalFingerprints,
      allBitExactParity: rp.compoundingSummary.allBitExactParity,
      allTrialsFullCostVerified: rp.compoundingSummary.allTrialsFullCostVerified,
      netRegretProtected: rp.compoundingSummary.netRegretProtected,
      repeatableNetImprovementVerified: rp.compoundingSummary.repeatableNetImprovementVerified,
      warmStartBenefitVerified: rp.compoundingSummary.warmStartBenefitVerified,
      calibrationErrorReduction: rp.compoundingSummary.calibrationErrorReduction,
      billingMutationExecuted: false,
      outboundExecuted: false,
    };

    const fp = flyRecord.payload;
    const flywheel: TrajectoryFlywheelComponent = {
      milestone: "M212",
      contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
      recordDigest: flyRecord.payloadDigest,
      recordSignatureValid: flyValid,
      licenseId: fp.pillar3DesignNetwork.asset.payload.licenseId,
      flywheelSeq: fp.flywheelSeq,
      pillar1AllBitExactParity: fp.pillar1CpuLive.allBitExactParity,
      pillar1AllTrialsFullCostVerified: fp.pillar1CpuLive.allTrialsFullCostVerified,
      pillar2Substrate: "SIMULATION_ONLY",
      pillar2MixedIntoCpuLiveMetrics: false,
      pillar3LineageValid: fp.pillar3DesignNetwork.lineageValid,
      pillar3ForkDepth: fp.pillar3DesignNetwork.forkDepth,
      provenanceUnbroken: fp.provenanceChain.unbroken,
      designDigest: fp.provenanceChain.designDigest,
      billingMutationExecuted: false,
      outboundExecuted: false,
    };

    const proof = govEnvelope.repeatableNetImprovementProof;
    const governance: TrajectoryGovernanceComponent = {
      milestone: "M206",
      contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      envelopeDigest: govEnvelope.envelopeDigest,
      envelopeSignatureValid: govValid,
      envelopeSequence: govEnvelope.envelopeSequence,
      repeatableProofAttached: proof !== null,
      repeatableNetImprovementVerified: proof !== null && proof.repeatableNetImprovementVerified,
      repeatableProofMedianNetImprovementRatio:
        proof !== null ? proof.medianNetImprovementRatio : null,
      repeatableProofTrialCount: proof !== null ? proof.trialCount : 0,
    };

    // Durable continuity: the audit itself appends at the next epoch.
    const epochAfter = hydratedAfterComponents.currentEpoch + 1;
    const priorInstances = new Set(priorAudits.map((a) => a.instanceId));
    const lineageContinuous =
      priorAudits.length === 0
        ? prevCertificateDigest === TRAJECTORY_GENESIS_DIGEST
        : prevCertificateDigest === priorAudits[priorAudits.length - 1].certificateDigest &&
          priorAudits.every(
            (a, i) =>
              a.auditSeq === i + 1 &&
              a.prevCertificateDigest ===
                (i === 0 ? TRAJECTORY_GENESIS_DIGEST : priorAudits[i - 1].certificateDigest)
          );
    const trajectoryAuditLineageDigest = digestOf({
      tenantId,
      auditSeq,
      prevCertificateDigest,
      priorAuditCertificateDigests: priorAudits.map((a) => a.certificateDigest),
      archiveRootDigest: hfAnchor.archiveRootDigest,
      componentDigests: [
        hfAnchor.certificateDigest,
        experienceReuse.certificateDigest,
        flywheel.recordDigest,
        governance.envelopeDigest,
      ],
      m202EpochBeforeAudit: epochBefore,
      m202EpochAfterAudit: epochAfter,
    });
    const durableContinuity: TrajectoryDurableContinuity = {
      milestone: "M202",
      contract: DURABLE_CONTRACT_FROM_READINESS,
      m202EpochBeforeAudit: epochBefore,
      m202EpochAfterAudit: epochAfter,
      epochIncremented: epochAfter > epochBefore,
      feedbackHeadDigest: hydratedAfterComponents.feedbackHeadDigest,
      decisionHeadDigest: hydratedAfterComponents.decisionHeadDigest,
      priorAuditCount: priorAudits.length,
      priorAuditCertificateDigests: priorAudits.map((a) => a.certificateDigest),
      coldRestartHydrated: priorAudits.length > 0 && !priorInstances.has(instanceId),
      auditLineageContinuous: lineageContinuous,
      trajectoryAuditLineageDigest,
    };

    const operatorPreflight = input.operatorPreflight;

    // 10-point fail-closed gate.
    const g1 =
      anchorValid &&
      ref.readOnly === true &&
      ref.unauthenticatedWritesPermitted === false &&
      ref.datasetRepo === HF_DATASET_REPO &&
      timingSafeHexEqual(recomputedRoot, ref.archiveRootDigest) &&
      timingSafeHexEqual(ap.archiveRootDigest, ref.archiveRootDigest) &&
      /^[0-9a-f]{64}$/.test(ap.archiveRootDigest);
    const g2 =
      cpuLive.allBitExactParity &&
      cpuLive.totalPairedTrials > 0 &&
      cpuLive.totalTrialsPassingParity === cpuLive.totalPairedTrials &&
      experienceReuse.allBitExactParity &&
      flywheel.pillar1AllBitExactParity;
    const g3 =
      cpuLive.allTrialsFullCostVerified &&
      experienceReuse.allTrialsFullCostVerified &&
      flywheel.pillar1AllTrialsFullCostVerified;
    const intSortRatio = cpuLive.intSortMedianNetImprovementRatio;
    const g4 =
      intSortRatio !== null &&
      intSortRatio > 1.0 &&
      cpuLive.intSortVerdict === "TOPOLOGY_VALUE_VERIFIED" &&
      governance.repeatableProofAttached;
    const g5 =
      cpuLive.allFamiliesNetRegretProtected &&
      experienceReuse.netRegretProtected &&
      familySummaries.every(
        (f) =>
          f.verdict === "TOPOLOGY_VALUE_VERIFIED" ||
          f.verdict === "BASELINE_RETAINED_FAIL_CLOSED" ||
          f.verdict === "PARITY_BLOCKED_FAIL_CLOSED"
      );
    const g6 =
      reuseValid &&
      experienceReuse.zeroLeakagePassed &&
      experienceReuse.leakedTokenCount === 0 &&
      experienceReuse.inspectedTokenCount > 0;
    const g7 =
      flyValid &&
      flywheel.provenanceUnbroken &&
      flywheel.pillar3LineageValid &&
      fp.pillar2FoundryArena.substrate === "SIMULATION_ONLY" &&
      fp.pillar2FoundryArena.mixedIntoCpuLiveMetrics === false;
    const g8 = govValid && governance.repeatableProofAttached;
    const g9 =
      ap.verticalId === FRONT_DOOR_VERTICAL &&
      rp.verticalId === FRONT_DOOR_VERTICAL &&
      fp.verticalId === FRONT_DOOR_VERTICAL &&
      govEnvelope.vertical === FRONT_DOOR_VERTICAL;
    const safetyOk =
      ap.commercialSafety.billingMutationExecuted === false &&
      ap.commercialSafety.outboundExecuted === false &&
      ap.commercialSafety.huggingFaceWritesExecuted === false &&
      rp.billingMutationExecuted === false &&
      rp.outboundExecuted === false &&
      fp.commercialSafety.billingMutationExecuted === false &&
      fp.commercialSafety.outboundExecuted === false;
    const g10 =
      safetyOk &&
      durableContinuity.epochIncremented &&
      durableContinuity.auditLineageContinuous &&
      isBooleanOnlyPreflight(operatorPreflight) &&
      HONEST_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      HONEST_BOUNDARIES.virtualSilicon === "SIMULATION_ONLY" &&
      HONEST_BOUNDARIES.physicalBoard === "needs real board";

    const checks: TrajectoryGateCheck[] = [
      check(
        "G1_HF_ARCHIVE_ROOT_VERIFIED",
        g1,
        "archiveRootDigest=" +
          hfAnchor.archiveRootDigest.slice(0, 16) +
          " mode=" +
          hfAnchor.resolutionMode +
          " matchesVerifiedSnapshot=" +
          String(hfAnchor.matchesVerifiedSnapshot) +
          " readOnly=true unauthenticatedWritesPermitted=false m213Verified=" +
          String(anchorValid)
      ),
      check(
        "G2_M172_BIT_EXACT_PARITY_100",
        g2,
        "m210 parity " +
          String(cpuLive.totalTrialsPassingParity) +
          "/" +
          String(cpuLive.totalPairedTrials) +
          " m211=" +
          String(experienceReuse.allBitExactParity) +
          " m212=" +
          String(flywheel.pillar1AllBitExactParity)
      ),
      check(
        "G3_FULL_COST_ACCOUNTING_VERIFIED",
        g3,
        "6-component full cost m210=" +
          String(cpuLive.allTrialsFullCostVerified) +
          " m211=" +
          String(experienceReuse.allTrialsFullCostVerified) +
          " m212=" +
          String(flywheel.pillar1AllTrialsFullCostVerified)
      ),
      check(
        "G4_REPEATABLE_CPU_LIVE_NET_IMPROVEMENT",
        g4,
        "int-sort medianNetImprovementRatio=" +
          String(intSortRatio) +
          "x verdict=" +
          String(cpuLive.intSortVerdict) +
          " m206RepeatableProofAttached=" +
          String(governance.repeatableProofAttached) +
          " m206RepeatableVerified=" +
          String(governance.repeatableNetImprovementVerified)
      ),
      check(
        "G5_NET_REGRET_FAIL_CLOSED_PROTECTED",
        g5,
        "allFamiliesNetRegretProtected=" +
          String(cpuLive.allFamiliesNetRegretProtected) +
          " m211NetRegretProtected=" +
          String(experienceReuse.netRegretProtected) +
          " baselineRetained=[" +
          cpuLive.baselineRetainedFamilies.join(",") +
          "]"
      ),
      check(
        "G6_ZERO_LEAKAGE_EXPERIENCE_REUSE",
        g6,
        "zeroLeakagePassed=" +
          String(experienceReuse.zeroLeakagePassed) +
          " inspectedTokens=" +
          String(experienceReuse.inspectedTokenCount) +
          " leakedTokens=" +
          String(experienceReuse.leakedTokenCount) +
          " poolFingerprints=" +
          String(experienceReuse.poolEntryCount)
      ),
      check(
        "G7_DESIGN_NETWORK_PROVENANCE_SEALED",
        g7,
        "provenanceUnbroken=" +
          String(flywheel.provenanceUnbroken) +
          " lineageValid=" +
          String(flywheel.pillar3LineageValid) +
          " forkDepth=" +
          String(flywheel.pillar3ForkDepth) +
          " license=" +
          flywheel.licenseId +
          " m212Verified=" +
          String(flyValid)
      ),
      check(
        "G8_HORIZONTAL_TELEMETRY_GOVERNANCE_ATTACHED",
        g8,
        "envelopeSeq=" +
          String(governance.envelopeSequence) +
          " m206Verified=" +
          String(govValid) +
          " repeatableProofAttached=" +
          String(governance.repeatableProofAttached) +
          " repeatableProofTrials=" +
          String(governance.repeatableProofTrialCount)
      ),
      check(
        "G9_VERTICAL_SEPARATION_COMPUTE_SILICON_ONLY",
        g9,
        "m213=" +
          ap.verticalId +
          " m211=" +
          rp.verticalId +
          " m212=" +
          fp.verticalId +
          " m206=" +
          String(govEnvelope.vertical)
      ),
      check(
        "G10_HONESTY_BOUNDARIES_AND_ZERO_MUTATIONS",
        g10,
        "zeroMutations=" +
          String(safetyOk) +
          " epoch " +
          String(epochBefore) +
          "->" +
          String(epochAfter) +
          " lineageContinuous=" +
          String(durableContinuity.auditLineageContinuous) +
          " operatorPreflightBooleanOnly=" +
          String(isBooleanOnlyPreflight(operatorPreflight))
      ),
    ];
    const passedChecks = checks.filter((c) => c.passed).length;
    const allPassed = passedChecks === TRAJECTORY_GATE_IDS.length;
    const readinessGate: TrajectoryReadinessGateReport = {
      schema: TRAJECTORY_READINESS_GATE_REPORT_SCHEMA,
      checks,
      totalChecks: 10,
      passedChecks,
      allPassed,
      verdict: allPassed
        ? "TRAJECTORY_READINESS_GATE_PASSED"
        : "TRAJECTORY_READINESS_GATE_FAILED_CLOSED",
      failClosed: true,
      gateDigest: computeGateDigest(checks, passedChecks, allPassed),
    };

    let virtualSiliconAnnex: TrajectoryVirtualSiliconAnnex | null = null;
    if (includeAnnex && ap.virtualSiliconAnnex !== null) {
      const src = ap.virtualSiliconAnnex.sourceAnnex;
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

    const certificateId =
      "m217-trajectory-readiness-" +
      tenantId.replace(/[^a-zA-Z0-9_-]/g, "") +
      "-seq" +
      String(auditSeq) +
      "-" +
      readinessGate.gateDigest.slice(0, 10);

    const payload: TrajectoryReadinessCertificatePayload = {
      schema: TRAJECTORY_READINESS_CERTIFICATE_SCHEMA,
      contract: TRAJECTORY_READINESS_GATE_CONTRACT,
      certificateId,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      instanceId,
      auditSeq,
      prevCertificateDigest,
      issuedAt,
      stackInventory: TRAJECTORY_STACK_INVENTORY,
      hfAnchor,
      cpuLive,
      experienceReuse,
      flywheel,
      governance,
      durableContinuity,
      readinessGate,
      operatorPreflight,
      virtualSiliconAnnex,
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
    const certificate: TrajectoryReadinessCertificate = deepFreeze({
      payload,
      payloadDigest,
      signature,
    });

    // Stage 7: persist audit lineage into M202 SQL.
    const latestFeedback =
      hydratedAfterComponents.feedbackEntries[hydratedAfterComponents.feedbackEntries.length - 1];
    const latestDecision =
      hydratedAfterComponents.decisionRecords[hydratedAfterComponents.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new TrajectoryReadinessError(
        "INVALID_REQUEST",
        "Composed components did not persist M202 durable feedback and decision records.",
        500
      );
    }

    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedAfterComponents.feedbackEntries.length + 1,
      epoch: epochAfter,
      prevEntryDigest: hydratedAfterComponents.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: CORE_VALUE_METRIC,
      allBitExactParity: cpuLive.allBitExactParity,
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

    const persistedEntry: PersistedAuditEntry = {
      auditSeq,
      certificateDigest: payloadDigest,
      prevCertificateDigest,
      gateDigest: readinessGate.gateDigest,
      archiveRootDigest: hfAnchor.archiveRootDigest,
      m202EpochAfterAudit: epochAfter,
      instanceId,
    };

    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedAfterComponents.decisionRecords.length + 1,
      epoch: epochAfter,
      prevDecisionDigest: hydratedAfterComponents.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: TRAJECTORY_AUDIT_LINEAGE_MARKER + canonicalJson(persistedEntry),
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
      expectedEpoch: hydratedAfterComponents.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderTrajectoryReadinessMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: TrajectoryReadinessCertificate,
    signingSecret: string
  ): TrajectoryReadinessVerificationResult {
    return verifyTrajectoryReadinessCertificate(certificate, signingSecret);
  }
}

export function verifyTrajectoryReadinessCertificate(
  certificate: TrajectoryReadinessCertificate,
  signingSecret: string
): TrajectoryReadinessVerificationResult {
  const errors: string[] = [];
  const p = certificate.payload;

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

  const signatureMatch = timingSafeHexEqual(
    hmacSha256Hex(signingSecret, certificate.payloadDigest),
    certificate.signature
  );
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const g = p.readinessGate;
  const recomputedGate = computeGateDigest(g.checks, g.passedChecks, g.allPassed);
  const gateDigestMatch = timingSafeHexEqual(recomputedGate, g.gateDigest);
  if (!gateDigestMatch) errors.push("gateDigest mismatch (readiness gate tampered).");

  const passedCount = g.checks.filter((c) => c.passed).length;
  const gateConsistent =
    g.checks.length === 10 &&
    g.totalChecks === 10 &&
    g.checks.every((c, i) => c.gateId === TRAJECTORY_GATE_IDS[i]) &&
    passedCount === g.passedChecks &&
    g.allPassed === (passedCount === 10) &&
    g.failClosed === true &&
    g.verdict ===
      (g.allPassed ? "TRAJECTORY_READINESS_GATE_PASSED" : "TRAJECTORY_READINESS_GATE_FAILED_CLOSED");
  if (!gateConsistent) errors.push("Readiness gate report inconsistent.");

  const h = p.hfAnchor;
  const componentBindingsValid =
    h.datasetRepo === HF_DATASET_REPO &&
    h.readOnly === true &&
    h.unauthenticatedWritesPermitted === false &&
    /^[0-9a-f]{64}$/.test(h.archiveRootDigest) &&
    p.cpuLive.substrate === "CPU_LIVE" &&
    p.experienceReuse.leakedTokenCount >= 0 &&
    p.flywheel.pillar2Substrate === "SIMULATION_ONLY" &&
    p.flywheel.pillar2MixedIntoCpuLiveMetrics === false;
  if (!componentBindingsValid) errors.push("Component bindings invalid.");

  const d = p.durableContinuity;
  const durableContinuityValid =
    d.epochIncremented === (d.m202EpochAfterAudit > d.m202EpochBeforeAudit) &&
    d.priorAuditCount === d.priorAuditCertificateDigests.length &&
    (d.priorAuditCount === 0
      ? p.prevCertificateDigest === TRAJECTORY_GENESIS_DIGEST && p.auditSeq === 1
      : p.prevCertificateDigest ===
          d.priorAuditCertificateDigests[d.priorAuditCertificateDigests.length - 1] &&
        p.auditSeq === d.priorAuditCount + 1);
  if (!durableContinuityValid) errors.push("Durable continuity or audit lineage invalid.");

  const operatorPreflightBooleanOnly = isBooleanOnlyPreflight(p.operatorPreflight);
  if (!operatorPreflightBooleanOnly) errors.push("Operator preflight is not boolean-only.");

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
    p.schema === TRAJECTORY_READINESS_CERTIFICATE_SCHEMA &&
    p.contract === TRAJECTORY_READINESS_GATE_CONTRACT &&
    p.verticalId === FRONT_DOOR_VERTICAL &&
    s.billingMutationExecuted === false &&
    s.stripeWritesExecuted === false &&
    s.outboundExecuted === false &&
    s.humanApprovalExecuted === false &&
    s.huggingFaceWritesExecuted === false &&
    s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
    p.honestBoundaries.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
    p.honestBoundaries.physicalBoard === "needs real board";
  if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

  return deepFreeze({
    valid: errors.length === 0,
    payloadDigestMatch,
    signatureMatch,
    gateDigestMatch,
    gateConsistent,
    componentBindingsValid,
    durableContinuityValid,
    operatorPreflightBooleanOnly,
    annexIsolationValid,
    truthBoundariesValid,
    errors,
  });
}

export function renderTrajectoryReadinessMarkdown(
  certificate: TrajectoryReadinessCertificate
): string {
  const p = certificate.payload;
  const lines: string[] = [
    "# M217 Trajectory Readiness Certificate",
    "",
    "- **Contract:** `" + p.contract + "` | **Schema:** `" + p.schema + "`",
    "- **Certificate:** `" + p.certificateId + "` (auditSeq " + String(p.auditSeq) + ")",
    "- **Gate verdict:** `" + p.readinessGate.verdict + "` (" + String(p.readinessGate.passedChecks) + "/10)",
    "- **Operator runtime readiness:** `" + p.operatorPreflight.operatorRuntimeReadiness + "` (boolean-only preflight)",
    "",
    "| Gate | Passed | Evidence |",
    "|---|---|---|",
  ];
  for (const c of p.readinessGate.checks) {
    lines.push("| `" + c.gateId + "` | `" + String(c.passed) + "` | " + c.evidence + " |");
  }
  lines.push(
    "",
    "- **HF archiveRootDigest:** `" + p.hfAnchor.archiveRootDigest + "`",
    "- **int-sort CPU_LIVE median net improvement:** `" + String(p.cpuLive.intSortMedianNetImprovementRatio) + "x`",
    "- **M202 epoch:** `" + String(p.durableContinuity.m202EpochBeforeAudit) + " -> " + String(p.durableContinuity.m202EpochAfterAudit) + "`",
    ""
  );
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "## Optional Virtual Silicon Annex (`SIMULATION_ONLY`, `evidenceOnly: true`)",
      "",
      "- **Physical Board:** `" + p.virtualSiliconAnnex.physicalBoardStatus + "` | **Mixed Into CPU_LIVE Metrics:** `" + String(p.virtualSiliconAnnex.mixedIntoCpuLiveMetrics) + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
