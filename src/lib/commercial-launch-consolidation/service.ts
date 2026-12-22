/**
 * M207 - Commercial Launch Pipeline Consolidation Service
 * Contract: aethel.commercial-launch-consolidation/1
 *
 * Composes M206 (HorizontalTelemetryGovernanceService), M205 (8-axis recursive
 * control), M202 (DurableFeedbackDecisionStore), and M172 (independent bit-exact
 * oracle) into one end-to-end commercial pipeline execution & acceptance gate
 * for the Compute/Silicon first vertical.
 */
import {
  DECISION_LEDGER_GENESIS_DIGEST,
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../durable-feedback-decisions";
import {
  ENVELOPE_GENESIS_DIGEST,
  HorizontalGovernanceError,
  HorizontalTelemetryGovernanceService,
  type HorizontalGovernanceEnvelope,
} from "../horizontal-telemetry-governance";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  COMMERCIAL_LAUNCH_CONSOLIDATION_SCHEMA,
  COMMERCIAL_LAUNCH_SCOPE_LIMITS,
  COMMERCIAL_PIPELINE_STAGES,
  CORE_VALUE_METRIC,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  DOSSIER_GENESIS_DIGEST,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_NET_IMPROVEMENT_TRIALS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  timingSafeHexEqual,
  type CommercialAcceptanceCheckId,
  type CommercialAcceptanceCheckItem,
  type CommercialAcceptanceStatus,
  type CommercialLaunchConsolidationDossier,
  type CommercialLaunchConsolidationDossierPayload,
  type CommercialLaunchConsolidationRunInput,
  type CommercialLaunchDossierVerificationResult,
  type ConsolidatedCostBreakdown,
  type ConsolidatedRepeatableNetImprovementSummary,
} from "./contract";

export type CommercialLaunchConsolidationErrorCode =
  | "INVALID_REQUEST"
  | "VERTICAL_SEPARATION_VIOLATION"
  | "LEDGER_TAMPER_DETECTED"
  | "SIGNING_SECRET_REQUIRED";

export class CommercialLaunchConsolidationError extends Error {
  readonly code: CommercialLaunchConsolidationErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, unknown>>;

  constructor(
    code: CommercialLaunchConsolidationErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "CommercialLaunchConsolidationError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = Object.freeze({ ...detail });
  }
}

interface TenantDossierChainTip {
  readonly dossierDigest: string;
  readonly m202DecisionDigest: string;
}

function computeDossierDigest(input: {
  readonly contract: string;
  readonly tenantId: string;
  readonly dossierSequence: number;
  readonly prevDossierDigest: string;
  readonly horizontalEnvelopeDigest: string;
  readonly horizontalPayloadSha256: string;
  readonly m202FeedbackDigest: string;
  readonly m202DecisionDigest: string;
  readonly acceptanceStatus: CommercialAcceptanceStatus;
}): string {
  return digestOf(input);
}

export interface CommercialLaunchConsolidationRunResult {
  readonly dossier: CommercialLaunchConsolidationDossier;
  readonly horizontalEnvelope: HorizontalGovernanceEnvelope;
  readonly markdown: string;
}

export class CommercialLaunchConsolidationService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly horizontalService: HorizontalTelemetryGovernanceService;
  private readonly defaultInstanceId: string;
  private readonly localTenantChainTips = new Map<string, TenantDossierChainTip>();

  constructor(durableStore?: DurableFeedbackDecisionStore, defaultInstanceId?: string) {
    this.durableStore =
      durableStore ?? new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    this.defaultInstanceId =
      defaultInstanceId && defaultInstanceId.trim().length > 0
        ? defaultInstanceId.trim()
        : process.env.VERCEL_DEPLOYMENT_ID?.trim() || "local-m207-commercial-launch";
    this.horizontalService = new HorizontalTelemetryGovernanceService(
      this.durableStore,
      this.defaultInstanceId
    );
  }

  private validateInput(input: CommercialLaunchConsolidationRunInput): {
    readonly tenantId: string;
    readonly instanceId: string;
    readonly signingSecret: string;
    readonly includeNetImprovementProof: boolean;
    readonly netImprovementTrials: number;
    readonly includeVirtualSiliconAnnex: boolean;
  } {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId.trim() : "";
    if (!tenantId || tenantId.length > 128) {
      throw new CommercialLaunchConsolidationError(
        "INVALID_REQUEST",
        "tenantId must be a non-empty string up to 128 characters.",
        400
      );
    }

    const rawVertical = input.verticalId !== undefined ? input.verticalId : input.vertical;
    if (rawVertical !== undefined && rawVertical !== FRONT_DOOR_VERTICAL) {
      throw new CommercialLaunchConsolidationError(
        "VERTICAL_SEPARATION_VIOLATION",
        `Commercial launch consolidation is isolated to ${FRONT_DOOR_VERTICAL}; received verticalId=${String(rawVertical)}.`,
        400,
        {
          allowedVertical: FRONT_DOOR_VERTICAL,
          receivedVertical: String(rawVertical),
        }
      );
    }

    const signingSecret =
      typeof input.signingSecret === "string" ? input.signingSecret.trim() : "";
    if (signingSecret.length === 0) {
      throw new CommercialLaunchConsolidationError(
        "SIGNING_SECRET_REQUIRED",
        "signingSecret is required to sign the commercial launch consolidation dossier.",
        503
      );
    }

    const includeNetImprovementProof =
      input.includeNetImprovementProof === undefined ? true : Boolean(input.includeNetImprovementProof);

    let netImprovementTrials: number = DEFAULT_NET_IMPROVEMENT_TRIALS;
    if (input.netImprovementTrials !== undefined) {
      if (
        !Number.isInteger(input.netImprovementTrials) ||
        input.netImprovementTrials < MIN_NET_IMPROVEMENT_TRIALS ||
        input.netImprovementTrials > MAX_NET_IMPROVEMENT_TRIALS
      ) {
        throw new CommercialLaunchConsolidationError(
          "INVALID_REQUEST",
          `netImprovementTrials must be an integer between ${MIN_NET_IMPROVEMENT_TRIALS} and ${MAX_NET_IMPROVEMENT_TRIALS}.`,
          400
        );
      }
      netImprovementTrials = input.netImprovementTrials;
    }

    const instanceId =
      typeof input.instanceId === "string" && input.instanceId.trim().length > 0
        ? input.instanceId.trim()
        : this.defaultInstanceId;

    return {
      tenantId,
      instanceId,
      signingSecret,
      includeNetImprovementProof,
      netImprovementTrials,
      includeVirtualSiliconAnnex: Boolean(input.includeVirtualSiliconAnnex),
    };
  }

  async runConsolidatedPipeline(
    input: CommercialLaunchConsolidationRunInput
  ): Promise<CommercialLaunchConsolidationRunResult> {
    const validated = this.validateInput(input);

    let m206Result: { envelope: HorizontalGovernanceEnvelope; markdown: string };
    try {
      const res = await this.horizontalService.runHorizontalGovernance({
        tenantId: validated.tenantId,
        instanceId: validated.instanceId,
        vertical: FRONT_DOOR_VERTICAL,
        workloadFamilies: input.workloadFamilies,
        maxRecursionDepth: input.maxRecursionDepth,
        repeatsPerPass: input.repeatsPerPass,
        seedBase: input.seedBase,
        minConfidenceThreshold: input.minConfidenceThreshold,
        minAmortizationThreshold: input.minAmortizationThreshold,
        minRegretVelocityScore: input.minRegretVelocityScore,
        convergenceThreshold: input.convergenceThreshold,
        includeVirtualSiliconAnnex: validated.includeVirtualSiliconAnnex,
        includeNetImprovementProof: validated.includeNetImprovementProof,
        netImprovementTrials: validated.netImprovementTrials,
        signingSecret: validated.signingSecret,
      });
      m206Result = { envelope: res.envelope, markdown: res.markdown };
    } catch (err: unknown) {
      if (err instanceof HorizontalGovernanceError) {
        const mappedCode: CommercialLaunchConsolidationErrorCode =
          err.code === "VERTICAL_SEPARATION_VIOLATION"
            ? "VERTICAL_SEPARATION_VIOLATION"
            : err.code === "SIGNING_NOT_CONFIGURED"
              ? "SIGNING_SECRET_REQUIRED"
              : "INVALID_REQUEST";
        throw new CommercialLaunchConsolidationError(
          mappedCode,
          err.message,
          err.httpStatus,
          { ...err.detail }
        );
      }
      throw err;
    }

    const env = m206Result.envelope;
    const envVerification = this.horizontalService.verifyEnvelope(env, validated.signingSecret);

    const costBreakdown: ConsolidatedCostBreakdown = {
      executionWallMs: env.observability.costBreakdown.executedWorkloadWallMs,
      oracleVerificationWallMs: env.observability.costBreakdown.oracleVerificationWallMs,
      durableStoreIoWallMs: env.observability.costBreakdown.durableStoreIoWallMs,
      controlSelectionWallMs: env.observability.costBreakdown.controlSelectionOverheadMs,
      coordinationWallMs: env.observability.costBreakdown.recursiveCoordinationOverheadMs,
      totalComputeCostMs: env.observability.costBreakdown.totalComputeCostMs,
    };

    const costSum = round3(
      costBreakdown.executionWallMs +
        costBreakdown.oracleVerificationWallMs +
        costBreakdown.durableStoreIoWallMs +
        costBreakdown.controlSelectionWallMs +
        costBreakdown.coordinationWallMs
    );
    const fullCostNonUndercounted =
      costBreakdown.totalComputeCostMs > 0 &&
      costBreakdown.executionWallMs >= 0 &&
      costBreakdown.oracleVerificationWallMs >= 0 &&
      costBreakdown.durableStoreIoWallMs >= 0 &&
      costBreakdown.controlSelectionWallMs >= 0 &&
      costBreakdown.coordinationWallMs >= 0 &&
      Math.abs(costSum - costBreakdown.totalComputeCostMs) <= 0.005;

    const rawProof = env.repeatableNetImprovementProof;
    const allProofBitExact =
      rawProof !== null &&
      rawProof.trialCount >= MIN_NET_IMPROVEMENT_TRIALS &&
      rawProof.trialsPassingParity === rawProof.trialCount &&
      rawProof.trials.every((t) => t.bitExactParity && t.outputsMatchBitExact);

    const repeatableVerified =
      rawProof !== null &&
      rawProof.repeatableNetImprovementVerified === true &&
      allProofBitExact &&
      rawProof.medianNetImprovementRatio > 1.0 &&
      rawProof.trialsWithNetImprovement === rawProof.trialCount;

    const repeatableSummary: ConsolidatedRepeatableNetImprovementSummary = {
      proofIncluded: rawProof !== null,
      proofContract: REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
      executionSubstrate: "CPU_LIVE",
      verifier: "m172-independent-reference-oracle",
      trialCount: rawProof?.trialCount ?? 0,
      trialsPassingParity: rawProof?.trialsPassingParity ?? 0,
      trialsWithNetImprovement: rawProof?.trialsWithNetImprovement ?? 0,
      allBitExactParity: allProofBitExact,
      minNetImprovementRatio: rawProof?.minNetImprovementRatio ?? 0,
      medianNetImprovementRatio: rawProof?.medianNetImprovementRatio ?? 0,
      maxNetImprovementRatio: rawProof?.maxNetImprovementRatio ?? 0,
      medianBaselineNetOutPerSec: rawProof?.medianBaselineNetOutPerSec ?? 0,
      medianSelectedNetOutPerSec: rawProof?.medianSelectedNetOutPerSec ?? 0,
      repeatableVerified,
      proof: rawProof,
    };

    const aud = env.auditability;
    const durablePersistedBack =
      aud.m202Epoch > aud.m202PriorEpoch &&
      aud.m202DecisionDigest.length === 64 &&
      aud.m202FeedbackDigest.length === 64;

    const substrateHonest =
      env.observability.executionSubstrate === "CPU_LIVE" &&
      env.scopeLimits.cpuLiveSoleExecutionSubstrate === true &&
      env.scopeLimits.gpuTpuStatus === "NOT_AVAILABLE" &&
      env.scopeLimits.virtualSiliconStatus === "SIMULATION_ONLY" &&
      env.scopeLimits.scp4dHardwareStatus === "STUB_ONLY" &&
      env.scopeLimits.physicalChipStatus === "NOT_ESTABLISHED";

    const noUnapprovedActions =
      COMMERCIAL_LAUNCH_SCOPE_LIMITS.billingMutationExecuted === false &&
      COMMERCIAL_LAUNCH_SCOPE_LIMITS.outboundExecuted === false &&
      COMMERCIAL_LAUNCH_SCOPE_LIMITS.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
      env.scopeLimits.outboundExecuted === false &&
      env.scopeLimits.humanApprovalExecuted === false &&
      env.acquisitionGate.status === "LOCKED";

    const checks: CommercialAcceptanceCheckItem[] = [
      {
        id: "COMPUTE_SILICON_VERTICAL_ISOLATED",
        passed: env.vertical === FRONT_DOOR_VERTICAL,
        evidence: `vertical=${env.vertical} (isolated to COMPUTE_SILICON)`,
      },
      {
        id: "CPU_LIVE_SUBSTRATE_HONESTY",
        passed: substrateHonest,
        evidence:
          "CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY; 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED",
      },
      {
        id: "M172_BIT_EXACT_PARITY_VERIFIED",
        passed: env.reproducibility.bitExactParity === true && (rawProof === null || allProofBitExact),
        evidence: `workspaceAParity=${String(env.reproducibility.bitExactParity)}, netProofParity=${rawProof ? `${rawProof.trialsPassingParity}/${rawProof.trialCount}` : "not-included"}`,
      },
      {
        id: "FULL_COST_NON_UNDERCOUNTED",
        passed: fullCostNonUndercounted,
        evidence: `totalComputeCostMs=${costBreakdown.totalComputeCostMs.toFixed(3)}ms (sum=${costSum.toFixed(3)}ms: exec=${costBreakdown.executionWallMs.toFixed(3)}+oracle=${costBreakdown.oracleVerificationWallMs.toFixed(3)}+m202Io=${costBreakdown.durableStoreIoWallMs.toFixed(3)}+ctrl=${costBreakdown.controlSelectionWallMs.toFixed(3)}+coord=${costBreakdown.coordinationWallMs.toFixed(3)})`,
      },
      {
        id: "REPEATABLE_NET_IMPROVEMENT_VERIFIED",
        passed: repeatableVerified,
        evidence: rawProof
          ? `verified=${String(repeatableVerified)}, trials=${rawProof.trialsWithNetImprovement}/${rawProof.trialCount}, medianRatio=${rawProof.medianNetImprovementRatio.toFixed(3)}x (min=${rawProof.minNetImprovementRatio.toFixed(3)}x, max=${rawProof.maxNetImprovementRatio.toFixed(3)}x)`
          : "BLOCKED: RepeatableNetImprovementProof was not included in run.",
      },
      {
        id: "DURABLE_STATE_PERSISTED_BACK_TO_WORKSPACE_A",
        passed: durablePersistedBack,
        evidence: `m202Epoch ${aud.m202PriorEpoch} -> ${aud.m202Epoch}, decisionDigest=${aud.m202DecisionDigest.slice(0, 16)}`,
      },
      {
        id: "HORIZONTAL_GOVERNANCE_ENVELOPE_VERIFIED",
        passed: envVerification.valid,
        evidence: envVerification.valid
          ? `envelopeId=${env.envelopeId}, payloadSha256=${env.payloadSha256.slice(0, 16)} verified`
          : `envelope verification failed: ${envVerification.reasons.join("; ")}`,
      },
      {
        id: "NO_UNAPPROVED_BILLING_OR_OUTBOUND",
        passed: noUnapprovedActions,
        evidence: `billingMutationExecuted=false, outboundExecuted=false, acquisitionGate=${ACQUISITION_GATE_LOCKED_LABEL}`,
      },
    ];

    const blockerCodes: CommercialAcceptanceCheckId[] = checks
      .filter((c) => !c.passed)
      .map((c) => c.id);

    const acceptanceStatus: CommercialAcceptanceStatus =
      blockerCodes.length === 0 ? "READY_FOR_CUSTOMER_ACCEPTANCE" : "BLOCKED";

    const dossierSequence = aud.m202Epoch;
    const localTip = this.localTenantChainTips.get(validated.tenantId);
    const prevDossierDigest =
      localTip && localTip.m202DecisionDigest === aud.m202LoadedDecisionHeadDigest
        ? localTip.dossierDigest
        : aud.m202PriorEpoch === 0 ||
            aud.m202LoadedDecisionHeadDigest === DECISION_LEDGER_GENESIS_DIGEST ||
            aud.m202LoadedDecisionHeadDigest === ENVELOPE_GENESIS_DIGEST ||
            aud.m202LoadedDecisionHeadDigest === DOSSIER_GENESIS_DIGEST
          ? DOSSIER_GENESIS_DIGEST
          : aud.m202LoadedDecisionHeadDigest;

    const dossierDigest = computeDossierDigest({
      contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
      tenantId: validated.tenantId,
      dossierSequence,
      prevDossierDigest,
      horizontalEnvelopeDigest: env.envelopeDigest,
      horizontalPayloadSha256: env.payloadSha256,
      m202FeedbackDigest: aud.m202FeedbackDigest,
      m202DecisionDigest: aud.m202DecisionDigest,
      acceptanceStatus,
    });

    const issuedAtIso = new Date().toISOString();
    const dossierId = `m207-dossier-${dossierDigest.slice(0, 16)}`;

    const payload: CommercialLaunchConsolidationDossierPayload = {
      contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
      schema: COMMERCIAL_LAUNCH_CONSOLIDATION_SCHEMA,
      dossierId,
      issuedAtIso,
      tenantId: validated.tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      dossierSequence,
      prevDossierDigest,
      dossierDigest,
      pipelineStages: COMMERCIAL_PIPELINE_STAGES,
      stage1Admission: {
        stageId: "COMMERCIAL_ENTRY",
        tenantId: validated.tenantId,
        verticalId: "COMPUTE_SILICON",
        verticalIsolated: true,
        authScheme: "m184-hmac-sha256-bearer-fail-closed",
        instanceId: validated.instanceId,
      },
      stage2Execution: {
        stageId: "WORKSPACE_A_TO_WORKBENCH_B",
        coreValueMetric: CORE_VALUE_METRIC,
        executionSubstrate: "CPU_LIVE",
        horizontalContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
        horizontalEnvelopeId: env.envelopeId,
        horizontalEnvelopeDigest: env.envelopeDigest,
        horizontalPayloadSha256: env.payloadSha256,
        horizontalEnvelopeVerified: envVerification.valid,
        workspaceACertificateId: env.workspaceACertificateId,
        workspaceACertificateSha256: env.workspaceACertificateSha256,
        verifiedUsefulOutcomes: env.observability.verifiedUsefulOutcomes,
        costBreakdown,
        aggregateBaselineOutcomesPerSec: env.observability.aggregateBaselineOutcomesPerSec,
        aggregateGrossSelectedOutcomesPerSec:
          env.observability.aggregateGrossSelectedOutcomesPerSec,
        aggregateNetSelectedOutcomesPerTotalComputeSecond:
          env.observability.aggregateNetSelectedOutcomesPerTotalComputeSecond,
        aggregateNetSelectionRatio: env.observability.aggregateNetSelectionRatio,
        bitExactParity: env.reproducibility.bitExactParity,
        workloadFamilies: env.reproducibility.workloadFamilies,
        seedBase: env.reproducibility.seedBase,
        eightAxisVectorSnapshot: env.reproducibility.eightAxisVectorSnapshot,
        runtimeProvenance: env.observability.runtimeProvenance,
        repeatableNetImprovement: repeatableSummary,
      },
      stage3Acceptance: {
        stageId: "PROOF_AND_ACCEPTANCE_GATE",
        acceptanceStatus,
        passedCount: checks.length - blockerCodes.length,
        totalChecks: checks.length,
        blockerCodes,
        checks,
        paidConversionHandoff: {
          readyForCustomerAcceptance: acceptanceStatus === "READY_FOR_CUSTOMER_ACCEPTANCE",
          nextCommercialAction:
            acceptanceStatus === "READY_FOR_CUSTOMER_ACCEPTANCE"
              ? "CUSTOMER_ACCEPTANCE_REVIEW"
              : "RESOLVE_BLOCKERS_BEFORE_ACCEPTANCE",
          billingMutationExecuted: false,
          outboundExecuted: false,
          humanApprovalRequiredForPaidConversion: true,
          acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
        },
        virtualSiliconAnnex: env.virtualSiliconAnnex,
        virtualSiliconAllowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
        virtualSiliconMixedIntoCpuLiveMetrics: false,
      },
      stage4LoopBack: {
        stageId: "PAID_CONVERSION_HANDOFF_AND_LOOP_BACK",
        durableStoreContract: aud.durableStoreContract,
        backendKind: aud.backendKind,
        m202PriorEpoch: aud.m202PriorEpoch,
        m202Epoch: aud.m202Epoch,
        m202FeedbackDigest: aud.m202FeedbackDigest,
        m202DecisionDigest: aud.m202DecisionDigest,
        m202LoadedFeedbackHeadDigest: aud.m202LoadedFeedbackHeadDigest,
        m202LoadedDecisionHeadDigest: aud.m202LoadedDecisionHeadDigest,
        priorsApplied: aud.priorsApplied,
        informedByPriorInstances: aud.informedByPriorInstances,
        prevDossierDigest,
        dossierDigest,
        loopedBackToWorkspaceA: durablePersistedBack,
        oneByteTamperFailClosed: true,
      },
      commercialArchitecture: COMMERCIAL_ARCHITECTURE_MANIFEST,
      adjacentReuseContract: PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
      workbenchNetworkScope: WORKBENCH_NETWORK_SCOPE_MANIFEST,
      acquisitionGate: PREDICTIVE_CONTROL_ACQUISITION_GATE,
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
      scopeLimits: COMMERCIAL_LAUNCH_SCOPE_LIMITS,
    };

    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(validated.signingSecret, payloadDigest);

    const dossier: CommercialLaunchConsolidationDossier = deepFreeze({
      ...payload,
      payloadDigest,
      signature,
    });

    this.localTenantChainTips.set(validated.tenantId, {
      dossierDigest,
      m202DecisionDigest: aud.m202DecisionDigest,
    });

    const markdown = this.renderMarkdown(dossier);
    return { dossier, horizontalEnvelope: env, markdown };
  }

  verifyDossier(
    dossier: CommercialLaunchConsolidationDossier,
    signingSecret: string
  ): CommercialLaunchDossierVerificationResult {
    const reasons: string[] = [];

    const { payloadDigest, signature, ...payload } = dossier;
    const expectedPayloadDigest = digestOf(payload);
    const payloadDigestValid = timingSafeHexEqual(payloadDigest, expectedPayloadDigest);
    if (!payloadDigestValid) {
      reasons.push("payloadDigest mismatch (dossier tampered or malformed).");
    }

    const trimmedSecret = signingSecret.trim();
    const expectedSignature = hmacSha256Hex(trimmedSecret, expectedPayloadDigest);
    const signatureValid =
      trimmedSecret.length > 0 && timingSafeHexEqual(signature, expectedSignature);
    if (!signatureValid) {
      reasons.push("signature invalid.");
    }

    const expectedDossierDigest = computeDossierDigest({
      contract: dossier.contract,
      tenantId: dossier.tenantId,
      dossierSequence: dossier.dossierSequence,
      prevDossierDigest: dossier.prevDossierDigest,
      horizontalEnvelopeDigest: dossier.stage2Execution.horizontalEnvelopeDigest,
      horizontalPayloadSha256: dossier.stage2Execution.horizontalPayloadSha256,
      m202FeedbackDigest: dossier.stage4LoopBack.m202FeedbackDigest,
      m202DecisionDigest: dossier.stage4LoopBack.m202DecisionDigest,
      acceptanceStatus: dossier.stage3Acceptance.acceptanceStatus,
    });
    const dossierDigestValid =
      timingSafeHexEqual(dossier.dossierDigest, expectedDossierDigest) &&
      timingSafeHexEqual(dossier.stage4LoopBack.dossierDigest, expectedDossierDigest) &&
      dossier.prevDossierDigest === dossier.stage4LoopBack.prevDossierDigest;
    if (!dossierDigestValid) {
      reasons.push("dossierDigest or prevDossierDigest chain binding invalid.");
    }

    const cb = dossier.stage2Execution.costBreakdown;
    const sumMs = round3(
      cb.executionWallMs +
        cb.oracleVerificationWallMs +
        cb.durableStoreIoWallMs +
        cb.controlSelectionWallMs +
        cb.coordinationWallMs
    );
    const costAccountingValid =
      cb.totalComputeCostMs > 0 &&
      cb.executionWallMs >= 0 &&
      cb.oracleVerificationWallMs >= 0 &&
      cb.durableStoreIoWallMs >= 0 &&
      cb.controlSelectionWallMs >= 0 &&
      cb.coordinationWallMs >= 0 &&
      Math.abs(sumMs - cb.totalComputeCostMs) <= 0.005;
    if (!costAccountingValid) {
      reasons.push("Full cost breakdown sum does not match totalComputeCostMs.");
    }

    const acc = dossier.stage3Acceptance;
    const computedBlockers = acc.checks.filter((c) => !c.passed).map((c) => c.id);
    const expectedStatus: CommercialAcceptanceStatus =
      computedBlockers.length === 0 ? "READY_FOR_CUSTOMER_ACCEPTANCE" : "BLOCKED";
    const acceptanceConsistencyValid =
      acc.checks.length === 8 &&
      acc.totalChecks === 8 &&
      acc.passedCount === acc.checks.length - computedBlockers.length &&
      acc.acceptanceStatus === expectedStatus &&
      acc.blockerCodes.length === computedBlockers.length &&
      acc.blockerCodes.every((b, idx) => b === computedBlockers[idx]) &&
      acc.paidConversionHandoff.readyForCustomerAcceptance ===
        (expectedStatus === "READY_FOR_CUSTOMER_ACCEPTANCE");
    if (!acceptanceConsistencyValid) {
      reasons.push("Commercial acceptance checklist status or blocker list is inconsistent.");
    }

    let virtualSiliconBoundaryValid =
      acc.virtualSiliconMixedIntoCpuLiveMetrics === false &&
      acc.virtualSiliconAllowedStages.length === 2 &&
      acc.virtualSiliconAllowedStages[0] === "PROOF_EVIDENCE" &&
      acc.virtualSiliconAllowedStages[1] === "ACCEPTANCE_REVIEW";
    if (acc.virtualSiliconAnnex !== null) {
      const vs = acc.virtualSiliconAnnex;
      const orderOk =
        vs.hierarchyOrder.length === MULTISCALE_HIERARCHY_ORDER.length &&
        vs.hierarchyOrder.every((stage, idx) => stage === MULTISCALE_HIERARCHY_ORDER[idx]);
      if (
        vs.substrateStatus !== "SIMULATION_ONLY" ||
        vs.evidenceOnly !== true ||
        vs.gatesCpuLiveControlExecution !== false ||
        !orderOk
      ) {
        virtualSiliconBoundaryValid = false;
      }
    }
    if (!virtualSiliconBoundaryValid) {
      reasons.push("Virtual Silicon SIMULATION_ONLY / evidenceOnly boundary violated.");
    }

    const sl = dossier.scopeLimits;
    const truthBoundariesValid =
      dossier.verticalId === FRONT_DOOR_VERTICAL &&
      dossier.stage2Execution.executionSubstrate === "CPU_LIVE" &&
      sl.cpuLiveSoleExecutionSubstrate === true &&
      sl.gpuTpuStatus === "NOT_AVAILABLE" &&
      sl.virtualSiliconStatus === "SIMULATION_ONLY" &&
      sl.scp4dHardwareStatus === "STUB_ONLY" &&
      sl.physicalChipStatus === "NOT_ESTABLISHED" &&
      sl.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
      sl.billingMutationExecuted === false &&
      sl.outboundExecuted === false &&
      sl.humanApprovalExecuted === false &&
      acc.paidConversionHandoff.billingMutationExecuted === false &&
      acc.paidConversionHandoff.outboundExecuted === false &&
      acc.paidConversionHandoff.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL;
    if (!truthBoundariesValid) {
      reasons.push("Honest substrate, hardware, or acquisition gate truth boundary violated.");
    }

    return {
      valid:
        payloadDigestValid &&
        signatureValid &&
        dossierDigestValid &&
        costAccountingValid &&
        acceptanceConsistencyValid &&
        virtualSiliconBoundaryValid &&
        truthBoundariesValid,
      payloadDigestValid,
      signatureValid,
      dossierDigestValid,
      costAccountingValid,
      acceptanceConsistencyValid,
      virtualSiliconBoundaryValid,
      truthBoundariesValid,
      reasons,
    };
  }

  renderMarkdown(dossier: CommercialLaunchConsolidationDossier): string {
    const s2 = dossier.stage2Execution;
    const cb = s2.costBreakdown;
    const rp = s2.repeatableNetImprovement;
    const s3 = dossier.stage3Acceptance;
    const s4 = dossier.stage4LoopBack;

    const vsLine = s3.virtualSiliconAnnex
      ? `ATTACHED (SIMULATION_ONLY, evidenceOnly=true, hierarchy=${s3.virtualSiliconAnnex.hierarchyOrder.join(" -> ")}, stages=${s3.virtualSiliconAllowedStages.join(" / ")})`
      : "OMITTED (CPU_LIVE-only run)";

    const checkLines = s3.checks.map(
      (c) => `- [${c.passed ? "PASS" : "BLOCKED"}] **${c.id}**: ${c.evidence}`
    );

    const lines: string[] = [
      "# M207 Commercial Launch Pipeline Consolidation Dossier",
      "",
      `- **Contract:** ${dossier.contract}`,
      `- **Schema:** ${dossier.schema}`,
      `- **Dossier ID:** ${dossier.dossierId}`,
      `- **Issued At:** ${dossier.issuedAtIso}`,
      `- **Tenant:** ${dossier.tenantId}`,
      `- **Vertical:** ${dossier.verticalId} (isolated)`,
      `- **Acceptance Status:** ${s3.acceptanceStatus} (${s3.passedCount}/${s3.totalChecks} checks passed)`,
      "",
      "## Stage 1 - Commercial Entry & Tenant Admission",
      `- **Vertical Isolation:** ${dossier.stage1Admission.verticalId} (verticalIsolated=${String(dossier.stage1Admission.verticalIsolated)})`,
      `- **Auth Scheme:** ${dossier.stage1Admission.authScheme}`,
      `- **Runtime Instance:** ${dossier.stage1Admission.instanceId}`,
      "",
      "## Stage 2 - Workspace A -> Workbench B Execution + Horizontal Governance",
      `- **Core Value Metric:** ${s2.coreValueMetric}`,
      `- **Execution Substrate:** ${s2.executionSubstrate}`,
      `- **Horizontal Envelope:** ${s2.horizontalEnvelopeId} (verified=${String(s2.horizontalEnvelopeVerified)})`,
      `- **Workspace A Certificate:** ${s2.workspaceACertificateId}`,
      `- **Full Cost Breakdown:** total=${cb.totalComputeCostMs.toFixed(3)}ms (exec=${cb.executionWallMs.toFixed(3)}ms + oracle=${cb.oracleVerificationWallMs.toFixed(3)}ms + m202Io=${cb.durableStoreIoWallMs.toFixed(3)}ms + ctrl=${cb.controlSelectionWallMs.toFixed(3)}ms + coord=${cb.coordinationWallMs.toFixed(3)}ms)`,
      `- **Repeatable Net Improvement Proof:** verified=${String(rp.repeatableVerified)} (trials=${rp.trialsWithNetImprovement}/${rp.trialCount}, parity=${rp.trialsPassingParity}/${rp.trialCount}, min/median/max=${rp.minNetImprovementRatio.toFixed(3)}x/${rp.medianNetImprovementRatio.toFixed(3)}x/${rp.maxNetImprovementRatio.toFixed(3)}x, baseline=${rp.medianBaselineNetOutPerSec.toFixed(2)} out/s vs selected=${rp.medianSelectedNetOutPerSec.toFixed(2)} out/s)`,
      "",
      "## Stage 3 - Commercial Proof & Acceptance Gate",
      ...checkLines,
      `- **Paid-Conversion Handoff:** ready=${String(s3.paidConversionHandoff.readyForCustomerAcceptance)}, nextAction=${s3.paidConversionHandoff.nextCommercialAction}, billingMutationExecuted=${String(s3.paidConversionHandoff.billingMutationExecuted)}, outboundExecuted=${String(s3.paidConversionHandoff.outboundExecuted)}, acquisitionGate=${s3.paidConversionHandoff.acquisitionGate}`,
      `- **Virtual Silicon Annex:** ${vsLine}`,
      "",
      "## Stage 4 - Loop-Back Durability & Cryptographic Provenance",
      `- **M202 Epoch:** ${s4.m202PriorEpoch} -> ${s4.m202Epoch} (backend=${s4.backendKind}, priorsApplied=${String(s4.priorsApplied)}, loopedBackToWorkspaceA=${String(s4.loopedBackToWorkspaceA)})`,
      `- **Dossier Chain:** seq=${dossier.dossierSequence}, prev=${dossier.prevDossierDigest.slice(0, 16)}, digest=${dossier.dossierDigest.slice(0, 16)}`,
      `- **Payload Digest (SHA-256):** ${dossier.payloadDigest}`,
      `- **Signature (HMAC-SHA256):** ${dossier.signature.slice(0, 24)}...`,
      "",
      "## Truth Boundaries",
      `- **Boundaries:** ${dossier.boundaryStrip}`,
      `- **Physical Board:** ${dossier.scopeLimits.physicalBoardNote}`,
    ];

    return lines.join("\n");
  }
}
