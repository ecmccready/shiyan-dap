/**
 * M281 - Workspace A <-> Workbench B Closed-Loop Pipeline State Machine
 * (aethel.compute-loop.workspace-workbench-pipeline/1). PR 14 of 20 in the
 * M268-M287 sequential rollout for the Compute/Silicon first vertical.
 *
 * Models the canonical Compute/Silicon customer pipeline as a deterministic,
 * fail-closed 7-stage state machine:
 *
 *   COMMERCIAL_ENTRY -> WORKSPACE_A -> WORKBENCH_B -> PROOF -> ACCEPTANCE
 *     -> PAID_CONVERSION -> WORKSPACE_A_REENTRY
 *
 * Rules enforced by advancePipelineStage:
 *   - Only the exact next stage is allowed (no skipping, no backward moves,
 *     no bypass of WORKBENCH_B, PROOF or ACCEPTANCE).
 *   - Only the Compute/Silicon vertical may enter the front door.
 *   - PROOF and ACCEPTANCE require CPU_LIVE exactness verified by the live M253
 *     harness, the M262 commercial snapshot, the M267 independent evidence pack
 *     and the M277 sovereign audit bundle.
 *   - Virtual Silicon evidence (SIMULATION_ONLY, evidenceOnly: true,
 *     canOverrideCpuGate: false) may appear ONLY as added evidence in PROOF and
 *     ACCEPTANCE.
 *   - PAID_CONVERSION is a readiness record only, gated on ACCEPTANCE; it writes
 *     no revenue or billing records and never claims measured customer savings.
 *   - WORKSPACE_A_REENTRY compounds the verified artifact digest back into
 *     Workspace A for the next cycle.
 *   - Every stage chains a SHA-256 stage digest (S_0 -> S_6); a rejected
 *     transition preserves the prior state and its digest.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and can never override the CPU gate.
 * Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. The physical board
 * remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network, no billing.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  CUSTOMER_PIPELINE_STAGES,
  buildCommercialExecutionSnapshot,
} from "../production-execution/commercial-execution-api";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../self-advancement/recursive-self-advancement";
import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../self-advancement/self-advancement-audit-verifier";

export const M281_CONTRACT = "aethel.compute-loop.workspace-workbench-pipeline/1" as const;
export const M281_MILESTONE = "M281" as const;
export const M281_SCHEMA_VERSION = "m281-workspace-workbench-pipeline-manifest-v1" as const;
export const M281_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M281_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M281_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M281_ACCEPTANCE_CRITERION = "repeatable, independently verified net compute improvement" as const;
export const M281_COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------

export type PipelineStage =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A"
  | "WORKBENCH_B"
  | "PROOF"
  | "ACCEPTANCE"
  | "PAID_CONVERSION"
  | "WORKSPACE_A_REENTRY";

export const PIPELINE_STAGES: readonly PipelineStage[] = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A",
  "WORKBENCH_B",
  "PROOF",
  "ACCEPTANCE",
  "PAID_CONVERSION",
  "WORKSPACE_A_REENTRY",
]);

export const VIRTUAL_SILICON_ALLOWED_STAGES: readonly PipelineStage[] = Object.freeze(["PROOF", "ACCEPTANCE"]);

export interface PipelineStageDefinition {
  readonly stageIndex: number;
  readonly stage: PipelineStage;
  readonly m262CustomerPipelineLabel: string;
  readonly role: string;
  readonly virtualSiliconEvidenceAllowed: boolean;
}

const STAGE_ROLES: Readonly<Record<PipelineStage, string>> = Object.freeze({
  COMMERCIAL_ENTRY: "Compute/Silicon vertical front door; vertical separation enforced",
  WORKSPACE_A: "Customer intake, tenant boundary, workload selection and warm/cold routing record",
  WORKBENCH_B: "Live CPU_LIVE optimization and exactness verification (M253 harness)",
  PROOF: "Cryptographic proof bundle plus optional SIMULATION_ONLY Virtual Silicon added evidence",
  ACCEPTANCE: "Independent reproducibility check against the M277 audit; customer acceptance gate",
  PAID_CONVERSION: "Conversion readiness record gated on ACCEPTANCE; no revenue or billing writes",
  WORKSPACE_A_REENTRY: "Closed-loop verified artifact compounding back into Workspace A",
});

export const PIPELINE_STAGE_DEFINITIONS: readonly PipelineStageDefinition[] = Object.freeze(
  PIPELINE_STAGES.map((stage, stageIndex) =>
    Object.freeze({
      stageIndex,
      stage,
      m262CustomerPipelineLabel: CUSTOMER_PIPELINE_STAGES[stageIndex] ?? stage,
      role: STAGE_ROLES[stage],
      virtualSiliconEvidenceAllowed: VIRTUAL_SILICON_ALLOWED_STAGES.includes(stage),
    }),
  ),
);

function isPipelineStage(v: unknown): v is PipelineStage {
  return typeof v === "string" && (PIPELINE_STAGES as readonly string[]).includes(v);
}

function isWorkloadClass(v: unknown): v is WorkloadClass {
  return typeof v === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------------------
// Upstream anchors and per-class CPU_LIVE proof facts
// ---------------------------------------------------------------------------

export interface VirtualSiliconAddedEvidence {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly source: "M267_INDEPENDENT_EVIDENCE_PACK_REFERENCE_ENVELOPE";
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly m267ReferenceEnvelopeCostUnits: number;
  readonly physicalHardwareMeasurement: false;
}

export interface ClassCpuLiveProofFacts {
  readonly classId: WorkloadClass;
  readonly m253ArtifactDigestSha256: string;
  readonly m253StateSignatureSha256: string;
  readonly m262ClassExactnessVerified: boolean;
  readonly m267ClassRecordSha256: string;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deltaJ: number;
  readonly m253ExactnessVerified: boolean;
  readonly m253MonotoneInvariantHeld: boolean;
  readonly m267ExactnessVerified: boolean;
  readonly m267MonotoneGatePassed: boolean;
  readonly cpuLiveExactnessVerified: boolean;
  readonly netComputeImprovementVerified: boolean;
  readonly costUnitLabel: typeof M281_COST_UNIT_LABEL;
  readonly virtualSiliconAddedEvidence: VirtualSiliconAddedEvidence;
}

export interface PipelineUpstreamAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m253HarnessSealRecomputed: boolean;
  readonly m262CommercialManifestSha256: string;
  readonly m262CustomerPipeline: readonly string[];
  readonly m267EvidencePackSha256: string;
  readonly m267IndependentVerificationPassed: boolean;
  readonly m268AdvancementManifestSha256: string;
  readonly m268ManifestSealVerified: boolean;
  readonly m277SovereignAuditManifestSha256: string;
  readonly m277BundleSealVerified: boolean;
  readonly m277IndependentAuditVerdict: string;
  readonly m277Claim: string;
  readonly m277AllAnchorsAnchored: boolean;
  readonly upstreamAnchorsConsistent: boolean;
}

export interface PipelineUpstreamContext {
  readonly anchors: PipelineUpstreamAnchors;
  readonly classFacts: readonly ClassCpuLiveProofFacts[];
}

function recomputeM253HarnessSealLocal(h: ReturnType<typeof runProductionExecutionHarness>): string {
  return hashOf({
    contract: h.contract,
    milestone: h.milestone,
    planes: h.planes,
    artifactDigests: h.artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: h.artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: h.honestyFooter,
  });
}

export function loadPipelineUpstreamContext(): PipelineUpstreamContext {
  const harness = runProductionExecutionHarness();
  const commercial = buildCommercialExecutionSnapshot();
  const pack = buildIndependentEvidencePack();
  const advancement = runRecursiveSelfAdvancementEvaluation();
  const audit = buildSelfAdvancementAuditBundle();

  const packVerification = verifyIndependentEvidencePack(pack);
  const auditVerdict = verifyAuditBundle(audit);

  const anchorsConsistent =
    pack.upstreamAnchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    commercial.classes.every((c) =>
      harness.artifacts.some(
        (a) => a.workloadClass === c.classId && a.artifactDigestSha256 === c.m253ArtifactDigestSha256,
      ),
    ) &&
    audit.anchors.some(
      (a) => a.milestone === "M253" && a.run1DigestSha256 === harness.harnessManifestSha256,
    ) &&
    audit.anchors.some((a) => a.milestone === "M267" && a.run1DigestSha256 === pack.evidencePackSha256) &&
    audit.anchors.some(
      (a) => a.milestone === "M268" && a.run1DigestSha256 === advancement.advancementManifestSha256,
    );

  const anchors: PipelineUpstreamAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m253HarnessSealRecomputed: recomputeM253HarnessSealLocal(harness) === harness.harnessManifestSha256,
    m262CommercialManifestSha256: commercial.commercialManifestSha256,
    m262CustomerPipeline: Object.freeze([...CUSTOMER_PIPELINE_STAGES]),
    m267EvidencePackSha256: pack.evidencePackSha256,
    m267IndependentVerificationPassed: packVerification.verified === true,
    m268AdvancementManifestSha256: advancement.advancementManifestSha256,
    m268ManifestSealVerified: verifySelfAdvancementManifestSeal(advancement),
    m277SovereignAuditManifestSha256: audit.sovereignAuditManifestSha256,
    m277BundleSealVerified: verifySelfAdvancementAuditBundleSeal(audit),
    m277IndependentAuditVerdict: auditVerdict.verdict,
    m277Claim: audit.claim,
    m277AllAnchorsAnchored: audit.anchorSummary.allAnchored === true && audit.anchorSummary.allSealsVerified === true,
    upstreamAnchorsConsistent: anchorsConsistent,
  });

  const classFacts: ClassCpuLiveProofFacts[] = WORKLOAD_CLASSES.map((classId) => {
    const artifact: VerifiedOptimizationArtifact | undefined = harness.artifacts.find((a) => a.workloadClass === classId);
    const summary = commercial.classes.find((c) => c.classId === classId);
    const record = pack.classes.find((c) => c.classId === classId);
    const metric = audit.verifiedCpuLiveMetrics.classes.find((c) => c.classId === classId);
    if (!artifact || !summary || !record || !metric) {
      throw new Error("Missing upstream CPU_LIVE record for workload class " + classId);
    }
    const deltaJ = artifact.baselineJ - artifact.finalJ;
    const cpuLiveExactnessVerified =
      artifact.exactnessVerified &&
      artifact.monotoneInvariantHeld &&
      summary.exactnessVerified &&
      summary.monotoneGatePassed &&
      record.exactnessVerified &&
      record.monotoneGatePassed &&
      metric.exactnessVerified;
    return Object.freeze({
      classId,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
      m253StateSignatureSha256: artifact.stateSignatureSha256,
      m262ClassExactnessVerified: summary.exactnessVerified && summary.monotoneGatePassed,
      m267ClassRecordSha256: record.recordSha256,
      baselineJ: artifact.baselineJ,
      finalJ: artifact.finalJ,
      deltaJ,
      m253ExactnessVerified: artifact.exactnessVerified,
      m253MonotoneInvariantHeld: artifact.monotoneInvariantHeld,
      m267ExactnessVerified: record.exactnessVerified,
      m267MonotoneGatePassed: record.monotoneGatePassed,
      cpuLiveExactnessVerified,
      netComputeImprovementVerified: cpuLiveExactnessVerified && deltaJ > 0 && metric.deltaJ > 0,
      costUnitLabel: M281_COST_UNIT_LABEL,
      virtualSiliconAddedEvidence: Object.freeze({
        mode: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        source: "M267_INDEPENDENT_EVIDENCE_PACK_REFERENCE_ENVELOPE" as const,
        referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
        m267ReferenceEnvelopeCostUnits: record.referenceEnvelopeCostUnits,
        physicalHardwareMeasurement: false as const,
      }),
    });
  });

  return Object.freeze({ anchors, classFacts: Object.freeze(classFacts) });
}

// ---------------------------------------------------------------------------
// Pipeline state and transitions
// ---------------------------------------------------------------------------

export interface PipelineStageLedgerEntry {
  readonly stageIndex: number;
  readonly stage: PipelineStage;
  readonly fromStage: PipelineStage | null;
  readonly decision: "STAGE_ADVANCED";
  readonly previousStageStateDigestSha256: string;
  readonly stageStateDigestSha256: string;
  readonly stageEvidenceSha256: string;
  readonly virtualSiliconEvidenceAttached: boolean;
}

export interface PipelineState {
  readonly classId: WorkloadClass;
  readonly tenantId: string;
  readonly vertical: typeof M281_FIRST_VERTICAL;
  readonly currentStage: PipelineStage | null;
  readonly currentStageIndex: number;
  readonly completedStages: readonly PipelineStage[];
  readonly cpuLiveProofRecorded: boolean;
  readonly acceptanceRecorded: boolean;
  readonly acceptanceIndependentReproducibilityVerified: boolean;
  readonly customerAcceptanceStatus: "NOT_YET_AT_ACCEPTANCE" | "PENDING_CUSTOMER_ACCEPTANCE";
  readonly paidConversionReadiness:
    | "NOT_REACHED"
    | "READINESS_RECORDED_PENDING_CUSTOMER_VERIFIED_ACCEPTANCE";
  readonly compoundedArtifactDigestSha256: string | null;
  readonly virtualSiliconEvidenceStages: readonly PipelineStage[];
  readonly ledger: readonly PipelineStageLedgerEntry[];
  readonly previousStageStateDigestSha256: string;
  readonly stageStateDigestSha256: string;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface VirtualSiliconEvidenceInput {
  readonly mode?: unknown;
  readonly evidenceOnly?: unknown;
  readonly canOverrideCpuGate?: unknown;
}

export interface PipelineTransitionRequest {
  readonly targetStage: unknown;
  readonly vertical?: unknown;
  readonly virtualSiliconEvidence?: VirtualSiliconEvidenceInput | null;
  /** Test hook for fault probes: overrides the upstream CPU_LIVE exactness fact. */
  readonly cpuLiveExactnessOverride?: boolean;
  readonly customerSavingsClaim?: unknown;
  readonly malformed?: boolean;
}

export type PipelineRejectionCode =
  | "INVALID_STAGE_TRANSITION_REJECTED"
  | "UNVERIFIED_CONVERSION_REJECTED"
  | "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED"
  | "MISSING_CPU_LIVE_PROOF_REJECTED"
  | "VERTICAL_SEPARATION_VIOLATION_REJECTED"
  | "UNMEASURED_SAVINGS_CLAIM_REJECTED"
  | "MALFORMED_TRANSITION_REJECTED"
  | "PIPELINE_ALREADY_COMPLETE_REJECTED";

export interface PipelineTransitionResult {
  readonly accepted: boolean;
  readonly decision: "STAGE_ADVANCED" | PipelineRejectionCode;
  readonly rejectionReasons: readonly PipelineRejectionCode[];
  readonly fromStage: PipelineStage | null;
  readonly requestedTargetStage: string;
  readonly state: PipelineState;
  readonly statePreservedOnRejection: boolean;
  readonly priorStageStateDigestSha256: string;
}

function genesisDigest(classId: WorkloadClass, tenantId: string, anchors: PipelineUpstreamAnchors): string {
  return hashOf({
    milestone: M281_MILESTONE,
    kind: "PIPELINE_GENESIS",
    classId,
    tenantId,
    vertical: M281_FIRST_VERTICAL,
    m253HarnessManifestSha256: anchors.m253HarnessManifestSha256,
    m262CommercialManifestSha256: anchors.m262CommercialManifestSha256,
    m267EvidencePackSha256: anchors.m267EvidencePackSha256,
    m268AdvancementManifestSha256: anchors.m268AdvancementManifestSha256,
    m277SovereignAuditManifestSha256: anchors.m277SovereignAuditManifestSha256,
  });
}

export function createInitialPipelineState(
  classId: WorkloadClass,
  tenantId: string,
  ctx: PipelineUpstreamContext,
): PipelineState {
  const g = genesisDigest(classId, tenantId, ctx.anchors);
  return Object.freeze({
    classId,
    tenantId,
    vertical: M281_FIRST_VERTICAL,
    currentStage: null,
    currentStageIndex: -1,
    completedStages: Object.freeze([]),
    cpuLiveProofRecorded: false,
    acceptanceRecorded: false,
    acceptanceIndependentReproducibilityVerified: false,
    customerAcceptanceStatus: "NOT_YET_AT_ACCEPTANCE" as const,
    paidConversionReadiness: "NOT_REACHED" as const,
    compoundedArtifactDigestSha256: null,
    virtualSiliconEvidenceStages: Object.freeze([]),
    ledger: Object.freeze([]),
    previousStageStateDigestSha256: g,
    stageStateDigestSha256: g,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  });
}

function classFactsFor(ctx: PipelineUpstreamContext, classId: WorkloadClass): ClassCpuLiveProofFacts {
  const f = ctx.classFacts.find((c) => c.classId === classId);
  if (!f) throw new Error("Missing class facts for " + classId);
  return f;
}

function buildStageEvidence(
  stage: PipelineStage,
  state: PipelineState,
  facts: ClassCpuLiveProofFacts,
  ctx: PipelineUpstreamContext,
  vsAttached: boolean,
): Record<string, unknown> {
  const vs = vsAttached ? facts.virtualSiliconAddedEvidence : null;
  switch (stage) {
    case "COMMERCIAL_ENTRY":
      return {
        stage,
        vertical: M281_FIRST_VERTICAL,
        frontDoor: "COMPUTE_SILICON_FIRST_VERTICAL",
        verticalSeparationEnforced: true,
        virtualSiliconAtFrontDoor: false,
      };
    case "WORKSPACE_A":
      return {
        stage,
        tenantId: state.tenantId,
        tenantBoundary: "TENANT_SCOPED",
        workloadClass: state.classId,
        m253StateSignatureSha256: facts.m253StateSignatureSha256,
        routing: "WARM_OR_COLD_ROUTING_RECORDED_CANDIDATE_ONLY",
      };
    case "WORKBENCH_B":
      return {
        stage,
        substrate: "CPU_LIVE",
        baselineJ: facts.baselineJ,
        finalJ: facts.finalJ,
        deltaJ: facts.deltaJ,
        costUnitLabel: facts.costUnitLabel,
        exactnessVerified: facts.cpuLiveExactnessVerified,
        m253ArtifactDigestSha256: facts.m253ArtifactDigestSha256,
      };
    case "PROOF":
      return {
        stage,
        substrate: "CPU_LIVE",
        m253ArtifactDigestSha256: facts.m253ArtifactDigestSha256,
        m267ClassRecordSha256: facts.m267ClassRecordSha256,
        m277SovereignAuditManifestSha256: ctx.anchors.m277SovereignAuditManifestSha256,
        cpuLiveExactnessVerified: facts.cpuLiveExactnessVerified,
        virtualSiliconAddedEvidence: vs,
      };
    case "ACCEPTANCE":
      return {
        stage,
        criterion: M281_ACCEPTANCE_CRITERION,
        m277Claim: ctx.anchors.m277Claim,
        m277IndependentAuditVerdict: ctx.anchors.m277IndependentAuditVerdict,
        m277SovereignAuditManifestSha256: ctx.anchors.m277SovereignAuditManifestSha256,
        independentReproducibilityVerified:
          ctx.anchors.m277IndependentAuditVerdict === "AUDIT_VERIFIED" &&
          ctx.anchors.m267IndependentVerificationPassed &&
          ctx.anchors.m277Claim === M281_ACCEPTANCE_CRITERION,
        netComputeImprovementVerified: facts.netComputeImprovementVerified,
        customerAcceptanceStatus: "PENDING_CUSTOMER_ACCEPTANCE",
        virtualSiliconAddedEvidence: vs,
      };
    case "PAID_CONVERSION":
      return {
        stage,
        readiness: "READINESS_RECORDED_PENDING_CUSTOMER_VERIFIED_ACCEPTANCE",
        gatedOn: "ACCEPTANCE",
        paidConversionExecuted: false,
        revenueWritePerformed: false,
        billingWritePerformed: false,
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      };
    case "WORKSPACE_A_REENTRY":
      return {
        stage,
        compoundedArtifactDigestSha256: facts.m253ArtifactDigestSha256,
        compoundedInto: "WORKSPACE_A",
        nextCycleReady: true,
        requiresCpuLiveReverification: true,
      };
  }
}

function reject(
  state: PipelineState,
  code: PipelineRejectionCode,
  requested: string,
): PipelineTransitionResult {
  return Object.freeze({
    accepted: false,
    decision: code,
    rejectionReasons: Object.freeze([code]),
    fromStage: state.currentStage,
    requestedTargetStage: requested,
    state,
    statePreservedOnRejection: true,
    priorStageStateDigestSha256: state.stageStateDigestSha256,
  });
}

/**
 * Deterministic, fail-closed transition. Returns the advanced state on success
 * or the unchanged prior state with a rejection code on failure.
 */
export function advancePipelineStage(
  state: PipelineState,
  request: PipelineTransitionRequest,
  ctx: PipelineUpstreamContext,
): PipelineTransitionResult {
  const requested = typeof request.targetStage === "string" ? request.targetStage : String(request.targetStage);

  // Malformed request.
  if (request.malformed === true || !isPipelineStage(request.targetStage)) {
    return reject(state, "MALFORMED_TRANSITION_REJECTED", requested);
  }
  const target: PipelineStage = request.targetStage;

  // Vertical separation at the front door (and for the whole Compute/Silicon pipeline).
  const vertical = request.vertical === undefined ? M281_FIRST_VERTICAL : request.vertical;
  if (vertical !== M281_FIRST_VERTICAL && vertical !== "Compute/Silicon") {
    return reject(state, "VERTICAL_SEPARATION_VIOLATION_REJECTED", requested);
  }

  // Unmeasured customer savings claims are rejected at every stage.
  if (request.customerSavingsClaim !== undefined && request.customerSavingsClaim !== null) {
    return reject(state, "UNMEASURED_SAVINGS_CLAIM_REJECTED", requested);
  }

  // Virtual Silicon placement and boundary rule.
  const vs = request.virtualSiliconEvidence ?? null;
  if (vs !== null) {
    const boundaryOk = vs.mode === "SIMULATION_ONLY" && vs.evidenceOnly === true && vs.canOverrideCpuGate === false;
    const placementOk = VIRTUAL_SILICON_ALLOWED_STAGES.includes(target);
    if (!boundaryOk || !placementOk) {
      return reject(state, "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED", requested);
    }
  }

  if (state.currentStage === "WORKSPACE_A_REENTRY") {
    return reject(state, "PIPELINE_ALREADY_COMPLETE_REJECTED", requested);
  }

  const expectedIndex = state.currentStageIndex + 1;
  const targetIndex = PIPELINE_STAGES.indexOf(target);
  if (targetIndex !== expectedIndex) {
    if (target === "PAID_CONVERSION" && !state.acceptanceRecorded) {
      return reject(state, "UNVERIFIED_CONVERSION_REJECTED", requested);
    }
    return reject(state, "INVALID_STAGE_TRANSITION_REJECTED", requested);
  }

  const facts = classFactsFor(ctx, state.classId);
  const cpuLiveExact =
    request.cpuLiveExactnessOverride === undefined ? facts.cpuLiveExactnessVerified : request.cpuLiveExactnessOverride;
  if ((target === "PROOF" || target === "ACCEPTANCE") && !(cpuLiveExact && state.completedStages.includes("WORKBENCH_B"))) {
    return reject(state, "MISSING_CPU_LIVE_PROOF_REJECTED", requested);
  }
  if (target === "ACCEPTANCE") {
    const reproducible =
      ctx.anchors.m277IndependentAuditVerdict === "AUDIT_VERIFIED" &&
      ctx.anchors.m277BundleSealVerified &&
      ctx.anchors.m267IndependentVerificationPassed &&
      ctx.anchors.m277Claim === M281_ACCEPTANCE_CRITERION &&
      facts.netComputeImprovementVerified;
    if (!reproducible) return reject(state, "MISSING_CPU_LIVE_PROOF_REJECTED", requested);
  }
  if (target === "PAID_CONVERSION" && !state.acceptanceRecorded) {
    return reject(state, "UNVERIFIED_CONVERSION_REJECTED", requested);
  }

  const vsAttached = vs !== null;
  const stageEvidence = buildStageEvidence(target, state, facts, ctx, vsAttached);
  const stageEvidenceSha256 = hashOf(stageEvidence);
  const previous = state.stageStateDigestSha256;
  const nextDigest = hashOf({
    milestone: M281_MILESTONE,
    classId: state.classId,
    tenantId: state.tenantId,
    stageIndex: targetIndex,
    stage: target,
    fromStage: state.currentStage,
    previousStageStateDigestSha256: previous,
    stageEvidenceSha256,
  });

  const entry: PipelineStageLedgerEntry = Object.freeze({
    stageIndex: targetIndex,
    stage: target,
    fromStage: state.currentStage,
    decision: "STAGE_ADVANCED" as const,
    previousStageStateDigestSha256: previous,
    stageStateDigestSha256: nextDigest,
    stageEvidenceSha256,
    virtualSiliconEvidenceAttached: vsAttached,
  });

  const next: PipelineState = Object.freeze({
    ...state,
    currentStage: target,
    currentStageIndex: targetIndex,
    completedStages: Object.freeze([...state.completedStages, target]),
    cpuLiveProofRecorded: state.cpuLiveProofRecorded || target === "PROOF",
    acceptanceRecorded: state.acceptanceRecorded || target === "ACCEPTANCE",
    acceptanceIndependentReproducibilityVerified:
      state.acceptanceIndependentReproducibilityVerified || target === "ACCEPTANCE",
    customerAcceptanceStatus:
      state.acceptanceRecorded || target === "ACCEPTANCE"
        ? ("PENDING_CUSTOMER_ACCEPTANCE" as const)
        : ("NOT_YET_AT_ACCEPTANCE" as const),
    paidConversionReadiness:
      target === "PAID_CONVERSION" || state.paidConversionReadiness !== "NOT_REACHED"
        ? ("READINESS_RECORDED_PENDING_CUSTOMER_VERIFIED_ACCEPTANCE" as const)
        : ("NOT_REACHED" as const),
    compoundedArtifactDigestSha256:
      target === "WORKSPACE_A_REENTRY" ? facts.m253ArtifactDigestSha256 : state.compoundedArtifactDigestSha256,
    virtualSiliconEvidenceStages: vsAttached
      ? Object.freeze([...state.virtualSiliconEvidenceStages, target])
      : state.virtualSiliconEvidenceStages,
    ledger: Object.freeze([...state.ledger, entry]),
    previousStageStateDigestSha256: previous,
    stageStateDigestSha256: nextDigest,
  });

  return Object.freeze({
    accepted: true,
    decision: "STAGE_ADVANCED" as const,
    rejectionReasons: Object.freeze([]),
    fromStage: state.currentStage,
    requestedTargetStage: requested,
    state: next,
    statePreservedOnRejection: false,
    priorStageStateDigestSha256: previous,
  });
}

export function verifyPipelineStateChain(state: PipelineState, ctx: PipelineUpstreamContext): boolean {
  let prev = genesisDigest(state.classId, state.tenantId, ctx.anchors);
  if (state.ledger.length === 0) return state.stageStateDigestSha256 === prev;
  for (let i = 0; i < state.ledger.length; i += 1) {
    const e = state.ledger[i];
    if (e.stageIndex !== i || e.stage !== PIPELINE_STAGES[i]) return false;
    if (e.previousStageStateDigestSha256 !== prev) return false;
    const recomputed = hashOf({
      milestone: M281_MILESTONE,
      classId: state.classId,
      tenantId: state.tenantId,
      stageIndex: e.stageIndex,
      stage: e.stage,
      fromStage: e.fromStage,
      previousStageStateDigestSha256: e.previousStageStateDigestSha256,
      stageEvidenceSha256: e.stageEvidenceSha256,
    });
    if (recomputed !== e.stageStateDigestSha256) return false;
    if (!HEX64.test(e.stageStateDigestSha256)) return false;
    prev = e.stageStateDigestSha256;
  }
  return state.stageStateDigestSha256 === prev;
}

export const CANONICAL_PIPELINE_TENANT = "tenant-alpha-compute" as const;

const CANONICAL_VS: VirtualSiliconEvidenceInput = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

export interface ClassLoopResult {
  readonly classId: WorkloadClass;
  readonly finalState: PipelineState;
  readonly stagesTraversed: readonly PipelineStage[];
  readonly transitionDecisions: readonly string[];
  readonly stageDigestChain: readonly string[];
  readonly completed: boolean;
  readonly chainVerified: boolean;
}

export function runCanonicalCommercialLoop(
  classId: WorkloadClass,
  ctx: PipelineUpstreamContext,
  tenantId: string = CANONICAL_PIPELINE_TENANT,
): ClassLoopResult {
  let state = createInitialPipelineState(classId, tenantId, ctx);
  const decisions: string[] = [];
  for (const stage of PIPELINE_STAGES) {
    const attachVs = VIRTUAL_SILICON_ALLOWED_STAGES.includes(stage);
    const r = advancePipelineStage(
      state,
      { targetStage: stage, vertical: M281_FIRST_VERTICAL, virtualSiliconEvidence: attachVs ? CANONICAL_VS : null },
      ctx,
    );
    decisions.push(r.decision);
    state = r.state;
  }
  return Object.freeze({
    classId,
    finalState: state,
    stagesTraversed: state.completedStages,
    transitionDecisions: Object.freeze(decisions),
    stageDigestChain: Object.freeze(state.ledger.map((e) => e.stageStateDigestSha256)),
    completed: state.currentStage === "WORKSPACE_A_REENTRY" && state.completedStages.length === PIPELINE_STAGES.length,
    chainVerified: verifyPipelineStateChain(state, ctx),
  });
}

// ---------------------------------------------------------------------------
// Fault probes
// ---------------------------------------------------------------------------

export interface PipelineFaultProbeRecord {
  readonly probeId: string;
  readonly probeNumber: number;
  readonly classId: WorkloadClass;
  readonly description: string;
  readonly fromStage: PipelineStage | null;
  readonly requestedTargetStage: string;
  readonly expectedDecision: PipelineRejectionCode;
  readonly observedDecision: string;
  readonly rejected: boolean;
  readonly statePreservedOnRejection: boolean;
  readonly behavedAsExpected: boolean;
}

function stateAt(
  classId: WorkloadClass,
  stage: PipelineStage | null,
  ctx: PipelineUpstreamContext,
): PipelineState {
  let state = createInitialPipelineState(classId, CANONICAL_PIPELINE_TENANT, ctx);
  if (stage === null) return state;
  const idx = PIPELINE_STAGES.indexOf(stage);
  for (let i = 0; i <= idx; i += 1) {
    const s = PIPELINE_STAGES[i];
    state = advancePipelineStage(
      state,
      {
        targetStage: s,
        virtualSiliconEvidence: VIRTUAL_SILICON_ALLOWED_STAGES.includes(s) ? CANONICAL_VS : null,
      },
      ctx,
    ).state;
  }
  return state;
}

interface ProbeSpec {
  readonly probeId: string;
  readonly probeNumber: number;
  readonly description: string;
  readonly fromStage: PipelineStage | null;
  readonly request: PipelineTransitionRequest;
  readonly expected: PipelineRejectionCode;
}

const PROBE_SPECS: readonly ProbeSpec[] = Object.freeze([
  {
    probeId: "P1_STAGE_SKIP_WORKSPACE_A_TO_ACCEPTANCE",
    probeNumber: 1,
    description: "Stage skip WORKSPACE_A -> ACCEPTANCE skipping WORKBENCH_B and PROOF",
    fromStage: "WORKSPACE_A",
    request: { targetStage: "ACCEPTANCE" },
    expected: "INVALID_STAGE_TRANSITION_REJECTED",
  },
  {
    probeId: "P1B_STAGE_SKIP_COMMERCIAL_ENTRY_TO_WORKBENCH_B",
    probeNumber: 1,
    description: "Stage skip COMMERCIAL_ENTRY -> WORKBENCH_B skipping WORKSPACE_A",
    fromStage: "COMMERCIAL_ENTRY",
    request: { targetStage: "WORKBENCH_B" },
    expected: "INVALID_STAGE_TRANSITION_REJECTED",
  },
  {
    probeId: "P1C_BACKWARD_WORKBENCH_B_TO_WORKSPACE_A",
    probeNumber: 1,
    description: "Backward move WORKBENCH_B -> WORKSPACE_A",
    fromStage: "WORKBENCH_B",
    request: { targetStage: "WORKSPACE_A" },
    expected: "INVALID_STAGE_TRANSITION_REJECTED",
  },
  {
    probeId: "P2_PAID_CONVERSION_FROM_PROOF_WITHOUT_ACCEPTANCE",
    probeNumber: 2,
    description: "PAID_CONVERSION requested from PROOF without ACCEPTANCE",
    fromStage: "PROOF",
    request: { targetStage: "PAID_CONVERSION" },
    expected: "UNVERIFIED_CONVERSION_REJECTED",
  },
  {
    probeId: "P2B_PAID_CONVERSION_FROM_WORKSPACE_A",
    probeNumber: 2,
    description: "PAID_CONVERSION requested from WORKSPACE_A without WORKBENCH_B, PROOF or ACCEPTANCE",
    fromStage: "WORKSPACE_A",
    request: { targetStage: "PAID_CONVERSION" },
    expected: "UNVERIFIED_CONVERSION_REJECTED",
  },
  {
    probeId: "P3_VS_AT_COMMERCIAL_ENTRY",
    probeNumber: 3,
    description: "Virtual Silicon evidence placed at COMMERCIAL_ENTRY (front-door substitute)",
    fromStage: null,
    request: { targetStage: "COMMERCIAL_ENTRY", virtualSiliconEvidence: CANONICAL_VS },
    expected: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED",
  },
  {
    probeId: "P3B_VS_AT_WORKBENCH_B",
    probeNumber: 3,
    description: "Virtual Silicon evidence placed in WORKBENCH_B",
    fromStage: "WORKSPACE_A",
    request: { targetStage: "WORKBENCH_B", virtualSiliconEvidence: CANONICAL_VS },
    expected: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED",
  },
  {
    probeId: "P3C_VS_AT_PAID_CONVERSION",
    probeNumber: 3,
    description: "Virtual Silicon evidence placed in PAID_CONVERSION",
    fromStage: "ACCEPTANCE",
    request: { targetStage: "PAID_CONVERSION", virtualSiliconEvidence: CANONICAL_VS },
    expected: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED",
  },
  {
    probeId: "P3D_VS_CPU_GATE_OVERRIDE_AT_PROOF",
    probeNumber: 3,
    description: "Virtual Silicon evidence in PROOF attempting canOverrideCpuGate: true",
    fromStage: "WORKBENCH_B",
    request: {
      targetStage: "PROOF",
      virtualSiliconEvidence: { mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: true },
    },
    expected: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED",
  },
  {
    probeId: "P3E_VS_MISLABELED_LIVE_AT_ACCEPTANCE",
    probeNumber: 3,
    description: "Virtual Silicon evidence in ACCEPTANCE mislabeled as a live substrate",
    fromStage: "PROOF",
    request: {
      targetStage: "ACCEPTANCE",
      virtualSiliconEvidence: { mode: "CPU_LIVE", evidenceOnly: true, canOverrideCpuGate: false },
    },
    expected: "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED",
  },
  {
    probeId: "P4_PROOF_WITHOUT_CPU_LIVE_EXACTNESS",
    probeNumber: 4,
    description: "PROOF transition without CPU_LIVE exactness verification",
    fromStage: "WORKBENCH_B",
    request: { targetStage: "PROOF", cpuLiveExactnessOverride: false },
    expected: "MISSING_CPU_LIVE_PROOF_REJECTED",
  },
  {
    probeId: "P5_PHYSICAL_AI_VERTICAL_AT_FRONT_DOOR",
    probeNumber: 5,
    description: "Physical AI/Robotics vertical entering the Compute/Silicon front door",
    fromStage: null,
    request: { targetStage: "COMMERCIAL_ENTRY", vertical: "PHYSICAL_AI_ROBOTICS" },
    expected: "VERTICAL_SEPARATION_VIOLATION_REJECTED",
  },
  {
    probeId: "P5B_MEDICARE_VERTICAL_AT_FRONT_DOOR",
    probeNumber: 5,
    description: "Medicare vertical entering the Compute/Silicon front door",
    fromStage: null,
    request: { targetStage: "COMMERCIAL_ENTRY", vertical: "MEDICARE" },
    expected: "VERTICAL_SEPARATION_VIOLATION_REJECTED",
  },
  {
    probeId: "P5C_TELEMATICS_VERTICAL_AT_FRONT_DOOR",
    probeNumber: 5,
    description: "Telematics/Governance vertical entering the Compute/Silicon front door",
    fromStage: null,
    request: { targetStage: "COMMERCIAL_ENTRY", vertical: "TELEMATICS_GOVERNANCE" },
    expected: "VERTICAL_SEPARATION_VIOLATION_REJECTED",
  },
  {
    probeId: "P6_MEASURED_SAVINGS_CLAIM_AT_PAID_CONVERSION",
    probeNumber: 6,
    description: "Claiming measured customer savings at PAID_CONVERSION before a live customer run",
    fromStage: "ACCEPTANCE",
    request: { targetStage: "PAID_CONVERSION", customerSavingsClaim: "MEASURED_CUSTOMER_SAVINGS" },
    expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED",
  },
  {
    probeId: "P6B_MEASURED_SAVINGS_CLAIM_AT_ACCEPTANCE",
    probeNumber: 6,
    description: "Claiming measured customer savings at ACCEPTANCE before a live customer run",
    fromStage: "PROOF",
    request: { targetStage: "ACCEPTANCE", customerSavingsClaim: { measuredSavingsPct: 25 } },
    expected: "UNMEASURED_SAVINGS_CLAIM_REJECTED",
  },
  {
    probeId: "P7_MALFORMED_UNKNOWN_STAGE",
    probeNumber: 7,
    description: "Malformed transition to an unknown stage name",
    fromStage: "WORKSPACE_A",
    request: { targetStage: "BILLING_SHORTCUT" },
    expected: "MALFORMED_TRANSITION_REJECTED",
  },
  {
    probeId: "P7B_MALFORMED_NON_STRING_STAGE",
    probeNumber: 7,
    description: "Malformed transition with a non-string target stage",
    fromStage: "WORKSPACE_A",
    request: { targetStage: 42 },
    expected: "MALFORMED_TRANSITION_REJECTED",
  },
  {
    probeId: "P7C_TRANSITION_AFTER_LOOP_COMPLETE",
    probeNumber: 7,
    description: "Transition requested after WORKSPACE_A_REENTRY completed the loop",
    fromStage: "WORKSPACE_A_REENTRY",
    request: { targetStage: "WORKSPACE_A" },
    expected: "PIPELINE_ALREADY_COMPLETE_REJECTED",
  },
]);

export function runPipelineFaultProbes(ctx: PipelineUpstreamContext): readonly PipelineFaultProbeRecord[] {
  const out: PipelineFaultProbeRecord[] = [];
  for (const classId of WORKLOAD_CLASSES) {
    for (const spec of PROBE_SPECS) {
      const before = stateAt(classId, spec.fromStage, ctx);
      const beforeJson = JSON.stringify(before);
      const r = advancePipelineStage(before, spec.request, ctx);
      const preserved =
        r.state === before &&
        JSON.stringify(r.state) === beforeJson &&
        r.state.stageStateDigestSha256 === before.stageStateDigestSha256;
      out.push(
        Object.freeze({
          probeId: spec.probeId,
          probeNumber: spec.probeNumber,
          classId,
          description: spec.description,
          fromStage: spec.fromStage,
          requestedTargetStage:
            typeof spec.request.targetStage === "string" ? spec.request.targetStage : String(spec.request.targetStage),
          expectedDecision: spec.expected,
          observedDecision: r.decision,
          rejected: !r.accepted,
          statePreservedOnRejection: preserved,
          behavedAsExpected: !r.accepted && r.decision === spec.expected && preserved,
        }),
      );
    }
  }
  return Object.freeze(out);
}

export interface PipelineControlRecord {
  readonly controlId: string;
  readonly classId: WorkloadClass;
  readonly description: string;
  readonly observedDecision: string;
  readonly accepted: boolean;
}

export function runPipelineValidControls(ctx: PipelineUpstreamContext): readonly PipelineControlRecord[] {
  const out: PipelineControlRecord[] = [];
  for (const classId of WORKLOAD_CLASSES) {
    const proofFrom = stateAt(classId, "WORKBENCH_B", ctx);
    const proof = advancePipelineStage(proofFrom, { targetStage: "PROOF", virtualSiliconEvidence: null }, ctx);
    out.push(
      Object.freeze({
        controlId: "C1_PROOF_WITHOUT_OPTIONAL_VS_EVIDENCE",
        classId,
        description: "PROOF with CPU_LIVE exactness and no Virtual Silicon evidence is accepted",
        observedDecision: proof.decision,
        accepted: proof.accepted,
      }),
    );
    const convFrom = stateAt(classId, "ACCEPTANCE", ctx);
    const conv = advancePipelineStage(convFrom, { targetStage: "PAID_CONVERSION", vertical: "Compute/Silicon" }, ctx);
    out.push(
      Object.freeze({
        controlId: "C2_PAID_CONVERSION_AFTER_ACCEPTANCE",
        classId,
        description: "PAID_CONVERSION after ACCEPTANCE is accepted as a readiness record",
        observedDecision: conv.decision,
        accepted: conv.accepted,
      }),
    );
  }
  return Object.freeze(out);
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface PipelineHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly cpuIsSoleLiveCustomerExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconAllowedStages: readonly PipelineStage[];
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly revenueOrBillingWrites: false;
  readonly costUnitLabel: typeof M281_COST_UNIT_LABEL;
}

export const M281_HONESTY_POSTURE: PipelineHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE" as const,
  cpuIsSoleLiveCustomerExecutionSubstrate: true as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  virtualSiliconAllowedStages: VIRTUAL_SILICON_ALLOWED_STAGES,
  fourDScpStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  physicalBoardStatus: "needs real board" as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  revenueOrBillingWrites: false as const,
  costUnitLabel: M281_COST_UNIT_LABEL,
});

export interface ClassLoopRecord {
  readonly classId: WorkloadClass;
  readonly tenantId: string;
  readonly completed: boolean;
  readonly chainVerified: boolean;
  readonly stagesTraversed: readonly PipelineStage[];
  readonly genesisDigestSha256: string;
  readonly ledger: readonly PipelineStageLedgerEntry[];
  readonly virtualSiliconEvidenceStages: readonly PipelineStage[];
  readonly cpuLiveProof: {
    readonly m253ArtifactDigestSha256: string;
    readonly baselineJ: number;
    readonly finalJ: number;
    readonly deltaJ: number;
    readonly cpuLiveExactnessVerified: boolean;
    readonly netComputeImprovementVerified: boolean;
  };
  readonly acceptanceCriterion: typeof M281_ACCEPTANCE_CRITERION;
  readonly acceptanceIndependentReproducibilityVerified: boolean;
  readonly customerAcceptanceStatus: PipelineState["customerAcceptanceStatus"];
  readonly paidConversionReadiness: PipelineState["paidConversionReadiness"];
  readonly compoundedArtifactDigestSha256: string | null;
  readonly finalStageStateDigestSha256: string;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface PipelineStateMachineManifestBody {
  readonly schemaVersion: typeof M281_SCHEMA_VERSION;
  readonly contract: typeof M281_CONTRACT;
  readonly milestone: typeof M281_MILESTONE;
  readonly sequence: typeof M281_SEQUENCE;
  readonly firstVertical: typeof M281_FIRST_VERTICAL;
  readonly stages: readonly PipelineStageDefinition[];
  readonly upstreamAnchors: PipelineUpstreamAnchors;
  readonly classLoops: readonly ClassLoopRecord[];
  readonly faultProbes: readonly PipelineFaultProbeRecord[];
  readonly validControls: readonly PipelineControlRecord[];
  readonly summary: {
    readonly classCount: number;
    readonly classesCompletingClosedLoop: number;
    readonly stageDigestsPerClass: number;
    readonly allChainsVerified: boolean;
    readonly virtualSiliconEvidenceStagesObserved: readonly PipelineStage[];
    readonly virtualSiliconPlacementRuleHeld: boolean;
    readonly faultProbeCount: number;
    readonly faultProbesRejected: number;
    readonly validControlCount: number;
    readonly validControlsAccepted: number;
  };
  readonly honestyPosture: PipelineHonestyPosture;
  readonly honestyFooter: string;
}

export interface PipelineStateMachineManifest extends PipelineStateMachineManifestBody {
  readonly pipelineStateMachineManifestSha256: string;
}

export function buildPipelineStateMachineManifest(
  ctx: PipelineUpstreamContext = loadPipelineUpstreamContext(),
): PipelineStateMachineManifest {
  const loops = WORKLOAD_CLASSES.map((c) => runCanonicalCommercialLoop(c, ctx));
  const classLoops: ClassLoopRecord[] = loops.map((loop) => {
    const f = classFactsFor(ctx, loop.classId);
    const s = loop.finalState;
    return Object.freeze({
      classId: loop.classId,
      tenantId: s.tenantId,
      completed: loop.completed,
      chainVerified: loop.chainVerified,
      stagesTraversed: s.completedStages,
      genesisDigestSha256: s.ledger.length > 0 ? s.ledger[0].previousStageStateDigestSha256 : s.stageStateDigestSha256,
      ledger: s.ledger,
      virtualSiliconEvidenceStages: s.virtualSiliconEvidenceStages,
      cpuLiveProof: Object.freeze({
        m253ArtifactDigestSha256: f.m253ArtifactDigestSha256,
        baselineJ: f.baselineJ,
        finalJ: f.finalJ,
        deltaJ: f.deltaJ,
        cpuLiveExactnessVerified: f.cpuLiveExactnessVerified,
        netComputeImprovementVerified: f.netComputeImprovementVerified,
      }),
      acceptanceCriterion: M281_ACCEPTANCE_CRITERION,
      acceptanceIndependentReproducibilityVerified: s.acceptanceIndependentReproducibilityVerified,
      customerAcceptanceStatus: s.customerAcceptanceStatus,
      paidConversionReadiness: s.paidConversionReadiness,
      compoundedArtifactDigestSha256: s.compoundedArtifactDigestSha256,
      finalStageStateDigestSha256: s.stageStateDigestSha256,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    });
  });

  const faultProbes = runPipelineFaultProbes(ctx);
  const validControls = runPipelineValidControls(ctx);

  const vsStages = new Set<PipelineStage>();
  for (const loop of loops) {
    for (const e of loop.finalState.ledger) if (e.virtualSiliconEvidenceAttached) vsStages.add(e.stage);
  }
  const observed = PIPELINE_STAGES.filter((s) => vsStages.has(s));

  const body: PipelineStateMachineManifestBody = {
    schemaVersion: M281_SCHEMA_VERSION,
    contract: M281_CONTRACT,
    milestone: M281_MILESTONE,
    sequence: M281_SEQUENCE,
    firstVertical: M281_FIRST_VERTICAL,
    stages: PIPELINE_STAGE_DEFINITIONS,
    upstreamAnchors: ctx.anchors,
    classLoops: Object.freeze(classLoops),
    faultProbes,
    validControls,
    summary: Object.freeze({
      classCount: classLoops.length,
      classesCompletingClosedLoop: classLoops.filter((c) => c.completed).length,
      stageDigestsPerClass: PIPELINE_STAGES.length,
      allChainsVerified: classLoops.every((c) => c.chainVerified),
      virtualSiliconEvidenceStagesObserved: Object.freeze(observed),
      virtualSiliconPlacementRuleHeld: observed.every((s) => VIRTUAL_SILICON_ALLOWED_STAGES.includes(s)),
      faultProbeCount: faultProbes.length,
      faultProbesRejected: faultProbes.filter((p) => p.behavedAsExpected).length,
      validControlCount: validControls.length,
      validControlsAccepted: validControls.filter((c) => c.accepted).length,
    }),
    honestyPosture: M281_HONESTY_POSTURE,
    honestyFooter: M281_HONESTY_FOOTER,
  };

  return Object.freeze({ ...body, pipelineStateMachineManifestSha256: hashOf(body) });
}

export function verifyPipelineStateMachineManifestSeal(m: PipelineStateMachineManifest): boolean {
  const rest: Record<string, unknown> = { ...m };
  delete rest.pipelineStateMachineManifestSha256;
  return hashOf(rest) === m.pipelineStateMachineManifestSha256;
}

export function isPipelineWorkloadClass(v: unknown): v is WorkloadClass {
  return isWorkloadClass(v);
}
