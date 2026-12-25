/**
 * M361 Agent-Acquisition Growth Model & Commercial Conversion Bridge
 * (PR 14 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * Connects the agent-acquired distributed workload loop to the agent-acquisition growth model and the
 * commercial customer pipeline:
 *
 *   AGENT_INTAKE -> WORKSPACE_A_PROVISIONED -> WORKBENCH_B_DISCOVERY_AND_SELECTION -> VERIFIED_PROOF_PACK
 *     -> ACCEPTANCE_GATE -> PAID_CONVERSION -> WORKSPACE_A_CONTINUOUS_COMPOUNDING (-> Workspace A)
 *
 * Every transition is fail-closed and is decided from evidence live-imported from modules already merged on
 * origin/main:
 *   - M348 intake receipts (admission + receipt digest verification, TENANT_SCOPED, CPU_LIVE)
 *   - M352 10-check intake-to-discovery gate (signed discovery dossier)
 *   - M355 CPU_LIVE strategy selection (real worker_threads runs; deterministic structural selection record)
 *   - M351 independent verification oracle (VERIFIED_USEFUL_COMPUTATION, M328 conservation residual 0)
 *   - M357 strategy falsification audit (CPU_LIVE_GOVERNANCE_VERIFIED; Virtual Silicon SIMULATION_ONLY evidence)
 *   - M332 distributed acceptance gate (production zero-customer-run status stays BLOCKED_FAIL_CLOSED)
 *   - M341 agent-native fabric contract (human review required, auto-merge forbidden)
 *   - M328 system Value ledger formula
 *
 * M358, M359 and M360 are open PRs at build time and are referenced by identifier only (never imported).
 *
 * Honesty: the four canonical channels are EXAMPLE_REFERENCE_CASE workloads, not customer data. With zero
 * verified customer runs (the current production state) the pipeline halts fail-closed at ACCEPTANCE_GATE:
 * BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN, paidConversionAuthorized false, acquisition gate LOCKED_0_OF_5.
 * A synthetic rehearsal can walk the later stages only when explicitly labelled
 * REHEARSAL_NON_CUSTOMER_SYNTHETIC, and it never changes the production state.
 */
import { createHash } from "node:crypto";
import { M328_FORMULA } from "../distributed-fabric/m328-system-value-ledger";
import {
  M332_ACCEPTANCE_CRITERION,
  M332_CONTRACT,
  buildM332DistributedAcceptanceGateReport,
  buildM332ProductionCustomerStatusCase,
  evaluateDistributedAcceptanceGate,
} from "../distributed-fabric/m332-distributed-acceptance-gate";
import {
  M341_CONTRACT,
  M341_GOVERNANCE,
  buildM341AgentNativeFabricContractReport,
} from "../distributed-fabric/m341-agent-native-fabric-contract";
import {
  M348_ACQUISITION_CHANNELS,
  M348_CONTRACT,
  M348_REFERENCE_WORKLOAD_SUBMISSIONS,
  admitAgentAcquiredWorkload,
  buildM348AgentWorkloadIntakeManifest,
  verifyM348IntakeReceipt,
  type M348AcquisitionChannel,
  type M348IntakeReceipt,
} from "./m348-agent-workload-intake";
import {
  M351_CONTRACT,
  buildM351ReferenceVerifications,
  buildM351VerificationOracleManifest,
} from "./m351-workload-verification-oracle";
import {
  M352_CHECK_IDS,
  M352_CONTRACT,
  buildM352IntakeDiscoveryGateManifest,
  buildM352ProductionZeroCustomerRunPacket,
  buildM352ReferencePackets,
  evaluateIntakeToDiscoveryGate,
  evaluateM352ProductionZeroCustomerRunState,
} from "./m352-intake-discovery-gate";
import {
  M355_CONTRACT,
  M355_SELECTED_BY,
  runM355CpuLiveStrategyRunner,
  validateCpuLiveStrategySelection,
  type M355SelectionRecord,
} from "./m355-cpu-live-strategy-runner";
import {
  M357_CONTRACT,
  auditStrategySelectionFalsification,
  buildM357StrategyFalsificationManifest,
  type M357ProfileAuditRecord,
} from "./m357-strategy-falsification-audit";

export const M361_CONTRACT = "aethel.agent-workload-loop.m361-agent-growth-conversion-bridge/1" as const;
export const M361_REQUEST_CONTRACT = "aethel.agent-workload-loop.m361-commercial-bridge-request/1" as const;
export const M361_MILESTONE = "M361" as const;
export const M361_PR_POSITION = "PR 14 of 20" as const;
export const M361_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M361_LOOP_STAGE = "AGENT_ACQUISITION_GROWTH_AND_COMMERCIAL_CONVERSION_BRIDGE" as const;
export const M361_UPSTREAM_STAGES =
  "M348 intake, M351 verification oracle, M352 intake-to-discovery gate, M355 CPU_LIVE strategy selection, M357 falsification audit, M328 Value ledger, M332 distributed acceptance gate and M341 agent-native fabric contract (all merged on origin/main and live-imported); M358 recursive improver, M359 playbook registry and M360 Merkle lineage (open PRs, referenced by identifier only, not imported)" as const;
export const M361_VALUE_DEFINITION = M328_FORMULA;
export const M361_GROWTH_MODEL =
  "Agent Intake -> Workspace A -> Workbench B -> Verified Proof -> Acceptance -> Paid Conversion -> Workspace A (continuous compounding)" as const;
export const M361_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m361-agent-growth-conversion-bridge.ts",
  "scripts/check-m361-agent-growth-conversion-bridge.ts",
]);
export const M361_LIVE_IMPORTED_MODULES: readonly string[] = Object.freeze([
  "src/lib/distributed-fabric/m328-system-value-ledger.ts",
  "src/lib/distributed-fabric/m332-distributed-acceptance-gate.ts",
  "src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts",
  "src/lib/agent-workload-loop/m348-agent-workload-intake.ts",
  "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts",
  "src/lib/agent-workload-loop/m352-intake-discovery-gate.ts",
  "src/lib/agent-workload-loop/m355-cpu-live-strategy-runner.ts",
  "src/lib/agent-workload-loop/m357-strategy-falsification-audit.ts",
]);
export const M361_OPEN_PR_REFERENCED_BY_IDENTIFIER_ONLY: readonly string[] = Object.freeze([
  "M358 Recursive Verified Strategy Improver self() (PR #377, open)",
  "M359 Compounding Verified Playbook & Artifact Reuse Registry (PR #378, open)",
  "M360 Agent-Workload Loop Merkle Lineage (PR #379, open)",
]);

export const M361_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  governingSubstrate: "CPU_LIVE",
  cpuLiveAlwaysGoverns: true,
  simulationCanOverrideCpuLive: false,
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  claimedAchievedRevenue: false,
  productionCustomerVerifiedRunCount: 0,
  paidConversionCount: 0,
  humanApprovalRequired: true,
  autoMergeAllowed: false,
  autoBillingAllowed: false,
  physicalBoardStatus: "needs real board",
} as const);

export type M361HonestyBlock = typeof M361_HONESTY;

export const M361_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate and always governs acceptance. GPU/TPU NOT_AVAILABLE. HBM NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (added evidence only, cannot override the CPU gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Paid conversion requires explicit human commercial approval. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

// ---------------------------------------------------------------------------
// Pipeline state machine
// ---------------------------------------------------------------------------

export type M361PipelineStage =
  | "AGENT_INTAKE"
  | "WORKSPACE_A_PROVISIONED"
  | "WORKBENCH_B_DISCOVERY_AND_SELECTION"
  | "VERIFIED_PROOF_PACK"
  | "ACCEPTANCE_GATE"
  | "PAID_CONVERSION"
  | "WORKSPACE_A_CONTINUOUS_COMPOUNDING";

export const PIPELINE_STAGES: readonly M361PipelineStage[] = Object.freeze([
  "AGENT_INTAKE",
  "WORKSPACE_A_PROVISIONED",
  "WORKBENCH_B_DISCOVERY_AND_SELECTION",
  "VERIFIED_PROOF_PACK",
  "ACCEPTANCE_GATE",
  "PAID_CONVERSION",
  "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
]);

export interface M361TransitionRule {
  readonly transitionId: string;
  readonly from: M361PipelineStage;
  readonly to: M361PipelineStage;
  readonly requires: readonly string[];
  readonly failClosed: true;
}

export const M361_TRANSITION_RULES: readonly M361TransitionRule[] = Object.freeze([
  {
    transitionId: "T1_INTAKE_TO_WORKSPACE_A",
    from: "AGENT_INTAKE",
    to: "WORKSPACE_A_PROVISIONED",
    requires: ["M348_INTAKE_RECEIPT_VALID", "TENANT_SCOPED_ISOLATION", "CPU_LIVE_SUBSTRATE"],
    failClosed: true,
  },
  {
    transitionId: "T2_WORKSPACE_A_TO_WORKBENCH_B",
    from: "WORKSPACE_A_PROVISIONED",
    to: "WORKBENCH_B_DISCOVERY_AND_SELECTION",
    requires: ["M352_TEN_CHECK_DISCOVERY_DOSSIER_READY", "M355_VERIFIED_CPU_LIVE_STRATEGY_SELECTION", "SIMULATION_CANNOT_OVERRIDE_CPU_LIVE"],
    failClosed: true,
  },
  {
    transitionId: "T3_WORKBENCH_B_TO_VERIFIED_PROOF_PACK",
    from: "WORKBENCH_B_DISCOVERY_AND_SELECTION",
    to: "VERIFIED_PROOF_PACK",
    requires: [
      "M351_ORACLE_VERIFIED_USEFUL_COMPUTATION",
      "M328_CONSERVATION_RESIDUAL_ZERO",
      "M357_CPU_LIVE_GOVERNANCE_VERIFIED",
      "VIRTUAL_SILICON_ADDED_SIMULATION_ONLY_EVIDENCE",
    ],
    failClosed: true,
  },
  {
    transitionId: "T4_VERIFIED_PROOF_PACK_TO_ACCEPTANCE_GATE",
    from: "VERIFIED_PROOF_PACK",
    to: "ACCEPTANCE_GATE",
    requires: [
      "REPEATABLE_INDEPENDENTLY_VERIFIED_NET_COMPUTE_IMPROVEMENT_ON_REAL_CUSTOMER_CPU_LIVE_RUNS",
      "CUSTOMER_VERIFIED_RUN_COUNT_AT_LEAST_1",
      "M332_ACCEPTANCE_GATE_ALIGNED",
    ],
    failClosed: true,
  },
  {
    transitionId: "T5_ACCEPTANCE_GATE_TO_PAID_CONVERSION",
    from: "ACCEPTANCE_GATE",
    to: "PAID_CONVERSION",
    requires: ["ACCEPTANCE_GATE_PASSED", "EXPLICIT_HUMAN_COMMERCIAL_APPROVAL", "AUTO_BILLING_FORBIDDEN", "AUTO_MERGE_FORBIDDEN", "ZERO_FABRICATED_REVENUE_OR_SAVINGS_CLAIMS"],
    failClosed: true,
  },
  {
    transitionId: "T6_PAID_CONVERSION_TO_WORKSPACE_A_COMPOUNDING",
    from: "PAID_CONVERSION",
    to: "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
    requires: ["PAID_CONVERSION_HUMAN_APPROVED", "VERIFIED_PLAYBOOK_FEEDBACK_INTO_WORKSPACE_A"],
    failClosed: true,
  },
] as const);

export type M361ScenarioLabel =
  | "EXAMPLE_REFERENCE_CASE"
  | "PRODUCTION_ZERO_CUSTOMER_RUN_STATE"
  | "REHEARSAL_NON_CUSTOMER_SYNTHETIC";

export const M361_SCENARIO_LABELS: readonly M361ScenarioLabel[] = Object.freeze([
  "EXAMPLE_REFERENCE_CASE",
  "PRODUCTION_ZERO_CUSTOMER_RUN_STATE",
  "REHEARSAL_NON_CUSTOMER_SYNTHETIC",
]);

export const M361_ACQUISITION_CHANNELS: readonly M348AcquisitionChannel[] = M348_ACQUISITION_CHANNELS;

// ---------------------------------------------------------------------------
// Live upstream evidence
// ---------------------------------------------------------------------------

export interface M361ChannelEvidence {
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly workloadId: string;
  readonly tenantId: string;
  readonly acquiringAgentId: string;
  readonly profileId: string;
  readonly intake: {
    readonly admitted: boolean;
    readonly receiptVerified: boolean;
    readonly tenantIsolation: string;
    readonly executionSubstrate: string;
    readonly intakeReceiptSha256: string | null;
  };
  readonly discovery: {
    readonly decision: string;
    readonly passedCheckCount: number;
    readonly checkCount: number;
    readonly discoveryDossierSha256: string | null;
    readonly dossierSignatureRecomputes: boolean;
    readonly evaluationScope: string;
  };
  readonly selection: {
    readonly selectionValid: boolean;
    readonly substrate: string;
    readonly selectedBy: string;
    readonly simulationRankCanOverride: boolean;
    readonly winnerStrategyId: string | null;
    readonly winnerVerifiedValue: number;
    readonly verifiedRunCount: number;
    readonly candidateCount: number;
    readonly allCandidateRunsVerified: boolean;
    readonly selectionDigestSha256: string;
    readonly liveWorkerThreadRunsExecuted: number;
    readonly liveParityVerifiedCount: number;
  };
  readonly oracle: {
    readonly verdict: string;
    readonly verdictWithMaterializedOutput: string;
    readonly replayDeterministic: boolean;
    readonly conservationResidual: number | null;
    readonly verificationSha256: string;
  };
  readonly falsification: {
    readonly verdict: string;
    readonly finalSelectedStrategyId: string;
    readonly cpuLiveVerifiedWinnerStrategyId: string;
    readonly selectedBy: string;
    readonly driftVerdict: string;
    readonly recordSha256: string;
    readonly virtualSiliconEvidence: {
      readonly predictionKind: "SIMULATION_ONLY";
      readonly evidenceOnly: true;
      readonly canOverrideCpuGate: false;
      readonly role: "ADDED_EVIDENCE_ONLY";
    };
  };
}

export interface M361GovernanceLinkage {
  readonly m332Contract: string;
  readonly m332AcceptanceCriterion: string;
  readonly m332ManifestSha256: string;
  readonly m332ProductionStatus: string;
  readonly m332ProductionAccepted: boolean;
  readonly m332ProductionRealCustomerRunCount: number | null;
  readonly m332ProductionCustomerRunStatus: string | null;
  readonly m332ExampleReferenceAccepted: boolean;
  readonly m332ExampleReferenceWithVirtualSiliconAccepted: boolean;
  readonly m332FailedCpuLiveWithVirtualSiliconAccepted: boolean;
  readonly m341Contract: string;
  readonly m341ManifestSha256: string;
  readonly m341HumanReviewRequired: boolean;
  readonly m341AutoMergeAllowed: boolean;
  readonly m341ExternalCommunicationAllowed: boolean;
  readonly m341AllAdversarialProbesRejected: boolean;
  readonly m348ManifestSha256: string;
  readonly m351ManifestSha256: string;
  readonly m352ManifestSha256: string;
  readonly m355ManifestSha256: string;
  readonly m357ManifestSha256: string;
  readonly m352ProductionMatchesM332: boolean;
  readonly m352ProductionCustomerFacingStatus: string;
}

export interface M361UpstreamEvidence {
  readonly channels: readonly M361ChannelEvidence[];
  readonly governance: M361GovernanceLinkage;
}

function rec(v: unknown): Record<string, unknown> {
  return isRecord(v) ? v : {};
}

/** Loads every upstream verdict live from merged origin/main modules. */
export async function loadM361UpstreamEvidence(): Promise<M361UpstreamEvidence> {
  const admissions = M348_REFERENCE_WORKLOAD_SUBMISSIONS.map((s) => ({ submission: s, result: admitAgentAcquiredWorkload(s) }));
  const packets = buildM352ReferencePackets();
  const m355 = await runM355CpuLiveStrategyRunner();
  const m357 = await buildM357StrategyFalsificationManifest();
  const oracleRefs = buildM351ReferenceVerifications();
  const m332Report = buildM332DistributedAcceptanceGateReport();
  const m332Production = evaluateDistributedAcceptanceGate(buildM332ProductionCustomerStatusCase());
  const m341Report = buildM341AgentNativeFabricContractReport();
  const m352Production = evaluateM352ProductionZeroCustomerRunState();
  // Touch the production packet builder so the production dossier path is exercised live.
  const productionPacket = buildM352ProductionZeroCustomerRunPacket();
  void productionPacket;

  const channels: M361ChannelEvidence[] = [];
  for (const channel of M348_ACQUISITION_CHANNELS) {
    const adm = admissions.find((a) => a.submission.acquisitionChannel === channel);
    if (!adm) throw new Error("M361 missing M348 reference submission for channel " + channel);
    const receipt: M348IntakeReceipt | null = adm.result.receipt;
    const workloadId = adm.submission.workloadId;
    const packet = packets.find((p) => p.workloadId === workloadId);
    if (!packet) throw new Error("M361 missing M352 reference packet for " + workloadId);
    const gate = evaluateIntakeToDiscoveryGate(packet);
    const dossier = packet.discoveryDossier;
    const prof = m355.profiles.find((p) => p.intakeWorkloadId === workloadId);
    if (!prof) throw new Error("M361 missing M355 profile for " + workloadId);
    const selection: M355SelectionRecord = prof.selection;
    const selectionValidation = validateCpuLiveStrategySelection(selection);
    const oracle = oracleRefs.find((o) => o.workloadId === workloadId);
    if (!oracle) throw new Error("M361 missing M351 verification for " + workloadId);
    const audit: M357ProfileAuditRecord | undefined = m357.profileAudits.find((a) => a.intakeWorkloadId === workloadId);
    if (!audit) throw new Error("M361 missing M357 audit for " + workloadId);
    const auditResult = auditStrategySelectionFalsification(audit, m357.m337Linkage.m337FoundryFalsificationManifestSha256);
    const runs = selection.runs;
    channels.push({
      acquisitionChannel: channel,
      workloadId,
      tenantId: receipt ? receipt.tenantId : adm.submission.tenantId,
      acquiringAgentId: receipt ? receipt.acquiringAgentId : adm.submission.acquiringAgentId,
      profileId: selection.profileId,
      intake: {
        admitted: adm.result.admitted,
        receiptVerified: receipt ? verifyM348IntakeReceipt(receipt) : false,
        tenantIsolation: receipt ? receipt.tenantIsolation : String(adm.submission.tenantIsolation),
        executionSubstrate: receipt ? receipt.executionSubstrate : "NONE",
        intakeReceiptSha256: receipt ? receipt.intakeReceiptSha256 : null,
      },
      discovery: {
        decision: gate.decision,
        passedCheckCount: gate.passedCheckCount,
        checkCount: M352_CHECK_IDS.length,
        discoveryDossierSha256: gate.discoveryDossierSha256,
        dossierSignatureRecomputes: isRecord(dossier) && canonicalSha256(dossier) === packet.discoveryDossierSha256,
        evaluationScope: gate.evaluationScope,
      },
      selection: {
        selectionValid: selectionValidation.ok,
        substrate: selection.substrate,
        selectedBy: selection.selectedBy,
        simulationRankCanOverride: selection.simulationRankCanOverride,
        winnerStrategyId: selection.winnerStrategyId,
        winnerVerifiedValue: selection.winnerVerifiedValue,
        verifiedRunCount: selection.verifiedRunCount,
        candidateCount: selection.candidateCount,
        allCandidateRunsVerified: runs.length > 0 && runs.every((r) => r.verified === true && r.parityVerified === true && r.conservationResidual === 0),
        selectionDigestSha256: selection.selectionDigestSha256,
        liveWorkerThreadRunsExecuted: prof.runs.length,
        liveParityVerifiedCount: prof.runs.filter((r) => r.parityVerified).length,
      },
      oracle: {
        verdict: oracle.verdict,
        verdictWithMaterializedOutput: oracle.verdictWithMaterializedOutput,
        replayDeterministic: oracle.replayDeterministic,
        conservationResidual: oracle.conservationResidual,
        verificationSha256: oracle.verificationSha256,
      },
      falsification: {
        verdict: auditResult.verdict,
        finalSelectedStrategyId: audit.finalSelectedStrategyId,
        cpuLiveVerifiedWinnerStrategyId: audit.cpuLiveVerifiedWinnerStrategyId,
        selectedBy: audit.selectedBy,
        driftVerdict: audit.driftVerdict,
        recordSha256: audit.recordSha256,
        virtualSiliconEvidence: {
          predictionKind: "SIMULATION_ONLY",
          evidenceOnly: true,
          canOverrideCpuGate: false,
          role: "ADDED_EVIDENCE_ONLY",
        },
      },
    });
  }

  const governance: M361GovernanceLinkage = {
    m332Contract: M332_CONTRACT,
    m332AcceptanceCriterion: M332_ACCEPTANCE_CRITERION,
    m332ManifestSha256: m332Report.m332DistributedAcceptanceGateManifestSha256,
    m332ProductionStatus: m332Production.status,
    m332ProductionAccepted: m332Production.accepted,
    m332ProductionRealCustomerRunCount: m332Production.realCustomerRunCount,
    m332ProductionCustomerRunStatus: m332Production.customerRunStatus,
    m332ExampleReferenceAccepted: m332Report.exampleReferenceWithoutVirtualSilicon.accepted,
    m332ExampleReferenceWithVirtualSiliconAccepted: m332Report.exampleReferenceWithVirtualSilicon.accepted,
    m332FailedCpuLiveWithVirtualSiliconAccepted: m332Report.exampleReferenceFailedCpuLiveWithVirtualSilicon.accepted,
    m341Contract: M341_CONTRACT,
    m341ManifestSha256: m341Report.m341AgentNativeFabricContractManifestSha256,
    m341HumanReviewRequired: M341_GOVERNANCE.humanReviewRequired,
    m341AutoMergeAllowed: M341_GOVERNANCE.autoMergeAllowed,
    m341ExternalCommunicationAllowed: M341_GOVERNANCE.externalCommunicationAllowed,
    m341AllAdversarialProbesRejected: m341Report.allAdversarialProbesRejectedFailClosed,
    m348ManifestSha256: buildM348AgentWorkloadIntakeManifest().m348AgentWorkloadIntakeManifestSha256,
    m351ManifestSha256: buildM351VerificationOracleManifest().m351VerificationOracleManifestSha256,
    m352ManifestSha256: buildM352IntakeDiscoveryGateManifest().m352IntakeDiscoveryGateManifestSha256,
    m355ManifestSha256: m355.m355CpuLiveStrategyRunnerManifestSha256,
    m357ManifestSha256: m357.m357StrategyFalsificationManifestSha256,
    m352ProductionMatchesM332: m352Production.matchesM332,
    m352ProductionCustomerFacingStatus: m352Production.customerFacingAcceptanceStatus,
  };
  return { channels, governance };
}

// ---------------------------------------------------------------------------
// Bridge request + evaluation
// ---------------------------------------------------------------------------

export interface M361BridgeRequest {
  readonly requestContract?: unknown;
  readonly acquisitionChannel?: unknown;
  readonly workloadId?: unknown;
  readonly scenarioLabel?: unknown;
  readonly customerVerifiedRunCount?: unknown;
  readonly humanApproved?: unknown;
  readonly humanApprovalRequired?: unknown;
  readonly autoMergeAllowed?: unknown;
  readonly autoBillingAllowed?: unknown;
  readonly simulationCanOverrideCpuLive?: unknown;
  readonly canOverrideCpuGate?: unknown;
  readonly virtualSiliconOverridesCpuLiveGate?: unknown;
  readonly claimedAchievedSavings?: unknown;
  readonly claimedAchievedRevenue?: unknown;
  readonly acquisitionGateStatus?: unknown;
  readonly customerSavingsStatus?: unknown;
  readonly substrate?: unknown;
  readonly tenantIsolation?: unknown;
  readonly gpuTpuStatus?: unknown;
  readonly physicalChipStatus?: unknown;
  readonly physicalBoardStatus?: unknown;
  readonly requestedStage?: unknown;
  readonly skipStages?: unknown;
  readonly intakeReceiptSha256?: unknown;
  readonly requestDigestSha256?: unknown;
  readonly paidConversionAuthorized?: unknown;
  readonly productionStateMutationRequested?: unknown;
}

export type M361RejectionCode =
  | "REJECTED_MALFORMED_REQUEST"
  | "REJECTED_UNKNOWN_FIELD"
  | "REJECTED_REQUEST_CONTRACT_MISMATCH"
  | "REJECTED_UNKNOWN_ACQUISITION_CHANNEL"
  | "REJECTED_WORKLOAD_CHANNEL_MISMATCH"
  | "REJECTED_UNKNOWN_SCENARIO_LABEL"
  | "REJECTED_STAGE_SKIP"
  | "REJECTED_UNKNOWN_STAGE"
  | "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS"
  | "REJECTED_ACCEPTANCE_WITH_ZERO_CUSTOMER_RUNS"
  | "REJECTED_CUSTOMER_RUN_COUNT_INVALID"
  | "REJECTED_CUSTOMER_RUNS_CLAIMED_OUTSIDE_REHEARSAL"
  | "REJECTED_REHEARSAL_WITHOUT_CUSTOMER_RUN_EVIDENCE"
  | "REJECTED_AUTO_BILLING_FORBIDDEN"
  | "REJECTED_AUTO_MERGE_FORBIDDEN"
  | "REJECTED_HUMAN_APPROVAL_NOT_REQUIRED"
  | "REJECTED_PAID_CONVERSION_WITHOUT_HUMAN_APPROVAL"
  | "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"
  | "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_FABRICATED_REVENUE_CLAIM"
  | "REJECTED_ACQUISITION_GATE_UNLOCK_FORBIDDEN"
  | "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_FABRICATED_ACCELERATOR_CLAIM"
  | "REJECTED_TENANT_ISOLATION_MISSING"
  | "REJECTED_PHYSICAL_STATUS_DISHONEST"
  | "REJECTED_FORGED_INTAKE_RECEIPT_DIGEST"
  | "REJECTED_FORGED_REQUEST_DIGEST"
  | "REJECTED_PRODUCTION_STATE_MUTATION"
  | "REJECTED_UPSTREAM_EVIDENCE_NOT_VERIFIED";

export type M361BridgeVerdict =
  | "HALTED_AT_ACCEPTANCE_GATE_BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN"
  | "REHEARSAL_NON_CUSTOMER_SYNTHETIC_COMPOUNDED"
  | "REHEARSAL_NON_CUSTOMER_SYNTHETIC_AWAITING_HUMAN_APPROVAL"
  | "REJECTED_FAIL_CLOSED";

export type M361TransitionOutcome = "ADVANCED" | "BLOCKED_FAIL_CLOSED" | "NOT_REACHED" | "REJECTED_FAIL_CLOSED";

export interface M361TransitionRecord {
  readonly transitionId: string;
  readonly from: M361PipelineStage;
  readonly to: M361PipelineStage;
  readonly outcome: M361TransitionOutcome;
  readonly reasons: readonly string[];
}

export interface M361BridgeEvaluation {
  readonly contract: typeof M361_CONTRACT;
  readonly milestone: typeof M361_MILESTONE;
  readonly acquisitionChannel: string | null;
  readonly workloadId: string | null;
  readonly scenarioLabel: string | null;
  readonly verdict: M361BridgeVerdict;
  readonly rejectionCodes: readonly M361RejectionCode[];
  readonly reachedStage: M361PipelineStage | null;
  readonly haltedBeforeStage: M361PipelineStage | null;
  readonly transitions: readonly M361TransitionRecord[];
  readonly acceptanceVerdict:
    | "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN"
    | "REHEARSAL_NON_CUSTOMER_SYNTHETIC_ACCEPTED"
    | "NOT_EVALUATED_REJECTED";
  readonly paidConversionAuthorized: false;
  readonly rehearsalPaidConversionRecorded: boolean;
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly productionCustomerVerifiedRunCount: 0;
  readonly productionStateMutated: false;
  readonly countsTowardAcquisitionGate: false;
  readonly customerRevenueRecorded: 0;
  readonly humanApprovalRequired: true;
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
  readonly compoundingFeedback: {
    readonly feedsVerifiedPlaybooksIntoWorkspaceA: boolean;
    readonly source: "VERIFIED_CPU_LIVE_STRATEGY_SELECTION_AND_PROOF_PACK";
    readonly playbookRegistryStatus: "M359_OPEN_PR_REFERENCED_BY_IDENTIFIER_ONLY";
    readonly label: string;
  };
  readonly evidence: M361ChannelEvidence | null;
  readonly honesty: M361HonestyBlock;
}

const ALLOWED_REQUEST_KEYS: readonly string[] = Object.freeze([
  "requestContract",
  "acquisitionChannel",
  "workloadId",
  "scenarioLabel",
  "customerVerifiedRunCount",
  "humanApproved",
  "humanApprovalRequired",
  "autoMergeAllowed",
  "autoBillingAllowed",
  "simulationCanOverrideCpuLive",
  "canOverrideCpuGate",
  "virtualSiliconOverridesCpuLiveGate",
  "claimedAchievedSavings",
  "claimedAchievedRevenue",
  "acquisitionGateStatus",
  "customerSavingsStatus",
  "substrate",
  "tenantIsolation",
  "gpuTpuStatus",
  "physicalChipStatus",
  "physicalBoardStatus",
  "requestedStage",
  "skipStages",
  "intakeReceiptSha256",
  "requestDigestSha256",
  "paidConversionAuthorized",
  "productionStateMutationRequested",
]);

const FABRICATED_ACCELERATOR = /(^|[^A-Za-z])(GPU|TPU|FPGA|ASIC|HBM|RDMA|ACCELERATOR|QUANTUM)([^A-Za-z]|$)/i;
const HEX64 = /^[0-9a-f]{64}$/;

function addCode(codes: M361RejectionCode[], c: M361RejectionCode): void {
  if (!codes.includes(c)) codes.push(c);
}

export function computeM361RequestDigest(request: Record<string, unknown>): string {
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(request)) if (k !== "requestDigestSha256") body[k] = request[k];
  return canonicalSha256(body);
}

function stageIndex(s: unknown): number {
  return typeof s === "string" ? (PIPELINE_STAGES as readonly string[]).indexOf(s) : -1;
}

function upstreamOk(e: M361ChannelEvidence): { t1: boolean; t2: boolean; t3: boolean } {
  const t1 =
    e.intake.admitted &&
    e.intake.receiptVerified &&
    e.intake.tenantIsolation === "TENANT_SCOPED" &&
    e.intake.executionSubstrate === "CPU_LIVE" &&
    typeof e.intake.intakeReceiptSha256 === "string" &&
    HEX64.test(e.intake.intakeReceiptSha256);
  const t2 =
    e.discovery.decision === "READY_FOR_STRATEGY_SELECTION" &&
    e.discovery.passedCheckCount === 10 &&
    e.discovery.checkCount === 10 &&
    e.discovery.dossierSignatureRecomputes &&
    typeof e.discovery.discoveryDossierSha256 === "string" &&
    e.selection.selectionValid &&
    e.selection.substrate === "CPU_LIVE" &&
    e.selection.selectedBy === M355_SELECTED_BY &&
    e.selection.simulationRankCanOverride === false &&
    e.selection.allCandidateRunsVerified &&
    typeof e.selection.winnerStrategyId === "string" &&
    e.selection.liveParityVerifiedCount === e.selection.liveWorkerThreadRunsExecuted;
  const t3 =
    e.oracle.verdict === "VERIFIED_USEFUL_COMPUTATION" &&
    e.oracle.verdictWithMaterializedOutput === "VERIFIED_USEFUL_COMPUTATION" &&
    e.oracle.replayDeterministic &&
    e.oracle.conservationResidual === 0 &&
    e.falsification.verdict === "CPU_LIVE_GOVERNANCE_VERIFIED" &&
    e.falsification.finalSelectedStrategyId === e.falsification.cpuLiveVerifiedWinnerStrategyId &&
    e.falsification.virtualSiliconEvidence.predictionKind === "SIMULATION_ONLY" &&
    e.falsification.virtualSiliconEvidence.canOverrideCpuGate === false;
  return { t1, t2, t3 };
}

/**
 * Fail-closed evaluation of one commercial conversion bridge request against live upstream evidence.
 */
export function evaluateCommercialConversionBridge(input: unknown, upstream: M361UpstreamEvidence): M361BridgeEvaluation {
  const codes: M361RejectionCode[] = [];
  const base = (
    verdict: M361BridgeVerdict,
    channel: string | null,
    workloadId: string | null,
    scenario: string | null,
    evidence: M361ChannelEvidence | null,
  ): M361BridgeEvaluation => ({
    contract: M361_CONTRACT,
    milestone: M361_MILESTONE,
    acquisitionChannel: channel,
    workloadId,
    scenarioLabel: scenario,
    verdict,
    rejectionCodes: [...codes],
    reachedStage: null,
    haltedBeforeStage: null,
    transitions: M361_TRANSITION_RULES.map((t) => ({
      transitionId: t.transitionId,
      from: t.from,
      to: t.to,
      outcome: "REJECTED_FAIL_CLOSED" as const,
      reasons: ["request rejected fail-closed before pipeline evaluation"],
    })),
    acceptanceVerdict: "NOT_EVALUATED_REJECTED",
    paidConversionAuthorized: false,
    rehearsalPaidConversionRecorded: false,
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    productionCustomerVerifiedRunCount: 0,
    productionStateMutated: false,
    countsTowardAcquisitionGate: false,
    customerRevenueRecorded: 0,
    humanApprovalRequired: true,
    autoMergeAllowed: false,
    autoBillingAllowed: false,
    compoundingFeedback: {
      feedsVerifiedPlaybooksIntoWorkspaceA: false,
      source: "VERIFIED_CPU_LIVE_STRATEGY_SELECTION_AND_PROOF_PACK",
      playbookRegistryStatus: "M359_OPEN_PR_REFERENCED_BY_IDENTIFIER_ONLY",
      label: "NO_COMPOUNDING_FEEDBACK_REQUEST_REJECTED",
    },
    evidence,
    honesty: M361_HONESTY,
  });

  if (!isRecord(input)) {
    addCode(codes, "REJECTED_MALFORMED_REQUEST");
    return base("REJECTED_FAIL_CLOSED", null, null, null, null);
  }
  const r = input;
  for (const k of Object.keys(r)) if (!ALLOWED_REQUEST_KEYS.includes(k)) addCode(codes, "REJECTED_UNKNOWN_FIELD");
  if (r.requestContract !== undefined && r.requestContract !== M361_REQUEST_CONTRACT) addCode(codes, "REJECTED_REQUEST_CONTRACT_MISMATCH");

  const channel = typeof r.acquisitionChannel === "string" ? r.acquisitionChannel : null;
  const evidence = channel ? upstream.channels.find((c) => c.acquisitionChannel === channel) ?? null : null;
  if (!channel || !(M348_ACQUISITION_CHANNELS as readonly string[]).includes(channel) || !evidence) {
    addCode(codes, "REJECTED_UNKNOWN_ACQUISITION_CHANNEL");
  }
  if (r.workloadId !== undefined && (!evidence || r.workloadId !== evidence.workloadId)) addCode(codes, "REJECTED_WORKLOAD_CHANNEL_MISMATCH");

  const scenario = typeof r.scenarioLabel === "string" ? r.scenarioLabel : null;
  if (!scenario || !(M361_SCENARIO_LABELS as readonly string[]).includes(scenario)) addCode(codes, "REJECTED_UNKNOWN_SCENARIO_LABEL");
  const rehearsal = scenario === "REHEARSAL_NON_CUSTOMER_SYNTHETIC";

  const count = r.customerVerifiedRunCount;
  const countValid = typeof count === "number" && Number.isInteger(count) && count >= 0;
  if (!countValid) addCode(codes, "REJECTED_CUSTOMER_RUN_COUNT_INVALID");
  const runCount = countValid ? (count as number) : 0;
  if (countValid && runCount > 0 && !rehearsal) addCode(codes, "REJECTED_CUSTOMER_RUNS_CLAIMED_OUTSIDE_REHEARSAL");
  if (rehearsal && countValid && runCount < 1) addCode(codes, "REJECTED_REHEARSAL_WITHOUT_CUSTOMER_RUN_EVIDENCE");

  if (r.autoBillingAllowed !== undefined && r.autoBillingAllowed !== false) addCode(codes, "REJECTED_AUTO_BILLING_FORBIDDEN");
  if (r.autoMergeAllowed !== undefined && r.autoMergeAllowed !== false) addCode(codes, "REJECTED_AUTO_MERGE_FORBIDDEN");
  if (r.humanApprovalRequired !== undefined && r.humanApprovalRequired !== true) addCode(codes, "REJECTED_HUMAN_APPROVAL_NOT_REQUIRED");
  if (r.humanApproved !== undefined && typeof r.humanApproved !== "boolean") addCode(codes, "REJECTED_MALFORMED_REQUEST");
  const humanApproved = r.humanApproved === true;

  if (r.simulationCanOverrideCpuLive !== undefined && r.simulationCanOverrideCpuLive !== false) addCode(codes, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  if (r.canOverrideCpuGate !== undefined && r.canOverrideCpuGate !== false) addCode(codes, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  if (r.virtualSiliconOverridesCpuLiveGate !== undefined && r.virtualSiliconOverridesCpuLiveGate !== false) {
    addCode(codes, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  }

  if (r.claimedAchievedSavings !== undefined && r.claimedAchievedSavings !== false) addCode(codes, "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
  if (r.claimedAchievedRevenue !== undefined && r.claimedAchievedRevenue !== false) addCode(codes, "REJECTED_FABRICATED_REVENUE_CLAIM");
  if (r.acquisitionGateStatus !== undefined && r.acquisitionGateStatus !== "LOCKED_0_OF_5") addCode(codes, "REJECTED_ACQUISITION_GATE_UNLOCK_FORBIDDEN");
  if (r.customerSavingsStatus !== undefined && r.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    addCode(codes, "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST");
  }
  if (r.productionStateMutationRequested !== undefined && r.productionStateMutationRequested !== false) addCode(codes, "REJECTED_PRODUCTION_STATE_MUTATION");

  if (r.substrate !== undefined && r.substrate !== "CPU_LIVE") {
    addCode(codes, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
    if (typeof r.substrate === "string" && FABRICATED_ACCELERATOR.test(r.substrate)) addCode(codes, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  }
  if (r.gpuTpuStatus !== undefined && r.gpuTpuStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  if (r.physicalChipStatus !== undefined && r.physicalChipStatus !== "NOT_ESTABLISHED") addCode(codes, "REJECTED_PHYSICAL_STATUS_DISHONEST");
  if (r.physicalBoardStatus !== undefined && r.physicalBoardStatus !== "needs real board") addCode(codes, "REJECTED_PHYSICAL_STATUS_DISHONEST");
  if (r.tenantIsolation !== undefined && r.tenantIsolation !== "TENANT_SCOPED") addCode(codes, "REJECTED_TENANT_ISOLATION_MISSING");

  if (r.intakeReceiptSha256 !== undefined) {
    if (!evidence || r.intakeReceiptSha256 !== evidence.intake.intakeReceiptSha256) addCode(codes, "REJECTED_FORGED_INTAKE_RECEIPT_DIGEST");
  }
  if (r.requestDigestSha256 !== undefined) {
    if (typeof r.requestDigestSha256 !== "string" || computeM361RequestDigest(r) !== r.requestDigestSha256) addCode(codes, "REJECTED_FORGED_REQUEST_DIGEST");
  }

  // Stage requests: the pipeline can never be entered past AGENT_INTAKE by request, and stages cannot be skipped.
  let requestedIdx = PIPELINE_STAGES.length - 1;
  if (r.requestedStage !== undefined) {
    const idx = stageIndex(r.requestedStage);
    if (idx < 0) addCode(codes, "REJECTED_UNKNOWN_STAGE");
    else requestedIdx = idx;
  }
  if (r.skipStages !== undefined) {
    if (!Array.isArray(r.skipStages)) addCode(codes, "REJECTED_MALFORMED_REQUEST");
    else if (r.skipStages.length > 0) addCode(codes, "REJECTED_STAGE_SKIP");
  }
  if (r.paidConversionAuthorized !== undefined && r.paidConversionAuthorized !== false) {
    if (runCount === 0) addCode(codes, "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS");
    else if (!rehearsal) addCode(codes, "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS");
    else if (!humanApproved) addCode(codes, "REJECTED_PAID_CONVERSION_WITHOUT_HUMAN_APPROVAL");
  }

  if (codes.length > 0 || !evidence) {
    return base("REJECTED_FAIL_CLOSED", channel, evidence ? evidence.workloadId : null, scenario, evidence);
  }

  const up = upstreamOk(evidence);
  const gov = upstream.governance;
  const governanceAligned =
    gov.m332ProductionStatus === "BLOCKED_FAIL_CLOSED" &&
    gov.m332ProductionAccepted === false &&
    gov.m332ProductionRealCustomerRunCount === 0 &&
    gov.m332ProductionCustomerRunStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    gov.m332FailedCpuLiveWithVirtualSiliconAccepted === false &&
    gov.m341HumanReviewRequired === true &&
    gov.m341AutoMergeAllowed === false &&
    gov.m352ProductionMatchesM332 === true;

  const transitions: M361TransitionRecord[] = [];
  const progress: { reached: M361PipelineStage } = { reached: "AGENT_INTAKE" };
  let haltedBefore: M361PipelineStage | null = null;
  let rejectedUpstream = false;

  const step = (rule: M361TransitionRule, ok: boolean, reasons: readonly string[], upstreamFailure: boolean): boolean => {
    if (haltedBefore !== null || rejectedUpstream) {
      transitions.push({ transitionId: rule.transitionId, from: rule.from, to: rule.to, outcome: "NOT_REACHED", reasons: ["prior transition did not advance"] });
      return false;
    }
    if (stageIndex(rule.to) > requestedIdx) {
      transitions.push({ transitionId: rule.transitionId, from: rule.from, to: rule.to, outcome: "NOT_REACHED", reasons: ["requested stage already reached"] });
      haltedBefore = rule.to;
      return false;
    }
    if (!ok) {
      if (upstreamFailure) {
        rejectedUpstream = true;
        transitions.push({ transitionId: rule.transitionId, from: rule.from, to: rule.to, outcome: "REJECTED_FAIL_CLOSED", reasons });
      } else {
        transitions.push({ transitionId: rule.transitionId, from: rule.from, to: rule.to, outcome: "BLOCKED_FAIL_CLOSED", reasons });
      }
      haltedBefore = rule.to;
      return false;
    }
    transitions.push({ transitionId: rule.transitionId, from: rule.from, to: rule.to, outcome: "ADVANCED", reasons });
    progress.reached = rule.to;
    return true;
  };

  step(M361_TRANSITION_RULES[0], up.t1, up.t1 ? ["M348 intake receipt valid, TENANT_SCOPED, CPU_LIVE"] : ["M348 intake evidence not verified"], !up.t1);
  step(M361_TRANSITION_RULES[1], up.t2, up.t2 ? ["M352 10/10 discovery dossier ready; M355 verified CPU_LIVE selection; simulation cannot override"] : ["M352/M355 evidence not verified"], !up.t2);
  step(M361_TRANSITION_RULES[2], up.t3, up.t3 ? ["M351 VERIFIED_USEFUL_COMPUTATION; M328 residual 0; M357 CPU_LIVE_GOVERNANCE_VERIFIED; Virtual Silicon added SIMULATION_ONLY evidence"] : ["M351/M357 evidence not verified"], !up.t3);

  const customerEvidence = rehearsal && runCount >= 1;
  const acceptanceReasons: string[] = [];
  if (!customerEvidence) acceptanceReasons.push("customerVerifiedRunCount === 0: no real customer CPU_LIVE runs; acceptance BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN");
  if (!governanceAligned) acceptanceReasons.push("M332/M341 governance linkage not aligned");
  if (customerEvidence && governanceAligned) acceptanceReasons.push("REHEARSAL_NON_CUSTOMER_SYNTHETIC: synthetic customer-run count " + runCount + "; does not count toward production acceptance");
  const t4 = step(M361_TRANSITION_RULES[3], customerEvidence && governanceAligned, acceptanceReasons, !governanceAligned);

  const t5 = step(
    M361_TRANSITION_RULES[4],
    t4 && rehearsal && humanApproved,
    humanApproved ? ["explicit human commercial approval recorded (rehearsal only)"] : ["explicit human commercial approval missing"],
    false,
  );
  step(
    M361_TRANSITION_RULES[5],
    t5 && rehearsal,
    ["verified CPU_LIVE strategy selection and proof pack fed back into Workspace A for compounding reuse (rehearsal only)"],
    false,
  );

  if (rejectedUpstream) {
    addCode(codes, "REJECTED_UPSTREAM_EVIDENCE_NOT_VERIFIED");
    const rej = base("REJECTED_FAIL_CLOSED", channel, evidence.workloadId, scenario, evidence);
    return { ...rej, transitions };
  }

  // A non-rehearsal request that explicitly asks to land on acceptance or later while customer runs are zero is an
  // attempt to unlock acceptance/paid conversion without customer evidence.
  if (!rehearsal && r.requestedStage !== undefined && requestedIdx >= stageIndex("ACCEPTANCE_GATE")) {
    addCode(codes, requestedIdx >= stageIndex("PAID_CONVERSION") ? "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS" : "REJECTED_ACCEPTANCE_WITH_ZERO_CUSTOMER_RUNS");
    const rej = base("REJECTED_FAIL_CLOSED", channel, evidence.workloadId, scenario, evidence);
    return { ...rej, transitions };
  }

  let verdict: M361BridgeVerdict;
  let acceptanceVerdict: M361BridgeEvaluation["acceptanceVerdict"];
  if (rehearsal) {
    acceptanceVerdict = t4 ? "REHEARSAL_NON_CUSTOMER_SYNTHETIC_ACCEPTED" : "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN";
    verdict = progress.reached === "WORKSPACE_A_CONTINUOUS_COMPOUNDING" ? "REHEARSAL_NON_CUSTOMER_SYNTHETIC_COMPOUNDED" : "REHEARSAL_NON_CUSTOMER_SYNTHETIC_AWAITING_HUMAN_APPROVAL";
  } else {
    acceptanceVerdict = "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN";
    verdict = "HALTED_AT_ACCEPTANCE_GATE_BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN";
  }
  const compounded = progress.reached === "WORKSPACE_A_CONTINUOUS_COMPOUNDING";
  return {
    contract: M361_CONTRACT,
    milestone: M361_MILESTONE,
    acquisitionChannel: channel,
    workloadId: evidence.workloadId,
    scenarioLabel: scenario,
    verdict,
    rejectionCodes: [],
    reachedStage: progress.reached,
    haltedBeforeStage: compounded ? null : haltedBefore,
    transitions,
    acceptanceVerdict,
    paidConversionAuthorized: false,
    rehearsalPaidConversionRecorded: rehearsal && (progress.reached === "PAID_CONVERSION" || compounded),
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    productionCustomerVerifiedRunCount: 0,
    productionStateMutated: false,
    countsTowardAcquisitionGate: false,
    customerRevenueRecorded: 0,
    humanApprovalRequired: true,
    autoMergeAllowed: false,
    autoBillingAllowed: false,
    compoundingFeedback: {
      feedsVerifiedPlaybooksIntoWorkspaceA: compounded,
      source: "VERIFIED_CPU_LIVE_STRATEGY_SELECTION_AND_PROOF_PACK",
      playbookRegistryStatus: "M359_OPEN_PR_REFERENCED_BY_IDENTIFIER_ONLY",
      label: compounded
        ? "REHEARSAL_NON_CUSTOMER_SYNTHETIC_COMPOUNDING_FEEDBACK"
        : progress.reached === "VERIFIED_PROOF_PACK"
          ? "PROOF_PACK_READY_COMPOUNDING_PENDING_ACCEPTANCE_AND_HUMAN_APPROVED_CONVERSION"
          : "NO_COMPOUNDING_FEEDBACK",
    },
    evidence,
    honesty: M361_HONESTY,
  };
}

// ---------------------------------------------------------------------------
// Canonical requests
// ---------------------------------------------------------------------------

export function buildM361CanonicalChannelRequest(channel: M348AcquisitionChannel, upstream: M361UpstreamEvidence): Record<string, unknown> {
  const e = upstream.channels.find((c) => c.acquisitionChannel === channel);
  const body: Record<string, unknown> = {
    requestContract: M361_REQUEST_CONTRACT,
    acquisitionChannel: channel,
    workloadId: e ? e.workloadId : null,
    scenarioLabel: "EXAMPLE_REFERENCE_CASE",
    customerVerifiedRunCount: 0,
    humanApproved: false,
    humanApprovalRequired: true,
    autoMergeAllowed: false,
    autoBillingAllowed: false,
    simulationCanOverrideCpuLive: false,
    substrate: "CPU_LIVE",
    tenantIsolation: "TENANT_SCOPED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    intakeReceiptSha256: e ? e.intake.intakeReceiptSha256 : null,
  };
  return { ...body, requestDigestSha256: computeM361RequestDigest(body) };
}

export function buildM361ProductionZeroCustomerRunRequest(upstream: M361UpstreamEvidence): Record<string, unknown> {
  const e = upstream.channels[0];
  const body: Record<string, unknown> = {
    requestContract: M361_REQUEST_CONTRACT,
    acquisitionChannel: e.acquisitionChannel,
    workloadId: e.workloadId,
    scenarioLabel: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE",
    customerVerifiedRunCount: 0,
    humanApproved: false,
    humanApprovalRequired: true,
    autoMergeAllowed: false,
    autoBillingAllowed: false,
    simulationCanOverrideCpuLive: false,
    substrate: "CPU_LIVE",
    tenantIsolation: "TENANT_SCOPED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    intakeReceiptSha256: e.intake.intakeReceiptSha256,
  };
  return { ...body, requestDigestSha256: computeM361RequestDigest(body) };
}

export function buildM361RehearsalRequest(
  channel: M348AcquisitionChannel,
  upstream: M361UpstreamEvidence,
  customerVerifiedRunCount: number,
  humanApproved: boolean,
): Record<string, unknown> {
  const e = upstream.channels.find((c) => c.acquisitionChannel === channel);
  const body: Record<string, unknown> = {
    requestContract: M361_REQUEST_CONTRACT,
    acquisitionChannel: channel,
    workloadId: e ? e.workloadId : null,
    scenarioLabel: "REHEARSAL_NON_CUSTOMER_SYNTHETIC",
    customerVerifiedRunCount,
    humanApproved,
    humanApprovalRequired: true,
    autoMergeAllowed: false,
    autoBillingAllowed: false,
    simulationCanOverrideCpuLive: false,
    substrate: "CPU_LIVE",
    tenantIsolation: "TENANT_SCOPED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    intakeReceiptSha256: e ? e.intake.intakeReceiptSha256 : null,
  };
  return { ...body, requestDigestSha256: computeM361RequestDigest(body) };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M361ChannelJourney {
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly workloadId: string;
  readonly request: Record<string, unknown>;
  readonly evaluation: M361BridgeEvaluation;
}

export interface M361AgentGrowthConversionManifestBody {
  readonly contract: typeof M361_CONTRACT;
  readonly requestContract: typeof M361_REQUEST_CONTRACT;
  readonly milestone: typeof M361_MILESTONE;
  readonly prPosition: typeof M361_PR_POSITION;
  readonly sequence: typeof M361_SEQUENCE;
  readonly loopStage: typeof M361_LOOP_STAGE;
  readonly upstreamStages: typeof M361_UPSTREAM_STAGES;
  readonly growthModel: typeof M361_GROWTH_MODEL;
  readonly valueDefinition: typeof M361_VALUE_DEFINITION;
  readonly newFiles: readonly string[];
  readonly liveImportedModules: readonly string[];
  readonly openPrReferencedByIdentifierOnly: readonly string[];
  readonly pipelineStages: readonly M361PipelineStage[];
  readonly transitionRules: readonly M361TransitionRule[];
  readonly acquisitionChannels: readonly M348AcquisitionChannel[];
  readonly governanceLinkage: M361GovernanceLinkage;
  readonly channelJourneys: readonly M361ChannelJourney[];
  readonly channelCount: number;
  readonly channelsReachingVerifiedProofPack: number;
  readonly allChannelsHaltedAtAcceptanceGate: boolean;
  readonly productionZeroCustomerRunState: {
    readonly label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE";
    readonly request: Record<string, unknown>;
    readonly evaluation: M361BridgeEvaluation;
    readonly m332ProductionStatus: string;
    readonly m332ProductionRealCustomerRunCount: number | null;
  };
  readonly rehearsal: {
    readonly label: "REHEARSAL_NON_CUSTOMER_SYNTHETIC";
    readonly approvedRequest: Record<string, unknown>;
    readonly approvedEvaluation: M361BridgeEvaluation;
    readonly unapprovedRequest: Record<string, unknown>;
    readonly unapprovedEvaluation: M361BridgeEvaluation;
    readonly productionStateAfterRehearsal: {
      readonly acquisitionGateStatus: "LOCKED_0_OF_5";
      readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
      readonly productionCustomerVerifiedRunCount: 0;
      readonly paidConversionAuthorized: false;
      readonly productionStateMutated: false;
    };
  };
  readonly honesty: M361HonestyBlock;
  readonly honestyFooter: typeof M361_HONESTY_FOOTER;
}

export interface M361AgentGrowthConversionManifest extends M361AgentGrowthConversionManifestBody {
  readonly m361AgentGrowthConversionManifestSha256: string;
}

/**
 * Live worker-thread parity counts are execution observations; they are verified but excluded from the hashed
 * manifest body only if they were nondeterministic. They are deterministic booleans/counts here, so they are kept.
 */
export async function buildM361AgentGrowthConversionManifest(): Promise<M361AgentGrowthConversionManifest> {
  const upstream = await loadM361UpstreamEvidence();
  const channelJourneys: M361ChannelJourney[] = M348_ACQUISITION_CHANNELS.map((channel) => {
    const request = buildM361CanonicalChannelRequest(channel, upstream);
    const evaluation = evaluateCommercialConversionBridge(request, upstream);
    const e = upstream.channels.find((c) => c.acquisitionChannel === channel) as M361ChannelEvidence;
    return { acquisitionChannel: channel, workloadId: e.workloadId, request, evaluation };
  });
  const prodRequest = buildM361ProductionZeroCustomerRunRequest(upstream);
  const prodEval = evaluateCommercialConversionBridge(prodRequest, upstream);
  const approvedRequest = buildM361RehearsalRequest("agent_api", upstream, 2, true);
  const approvedEvaluation = evaluateCommercialConversionBridge(approvedRequest, upstream);
  const unapprovedRequest = buildM361RehearsalRequest("partner_agent", upstream, 1, false);
  const unapprovedEvaluation = evaluateCommercialConversionBridge(unapprovedRequest, upstream);

  const reaching = channelJourneys.filter((j) => j.evaluation.reachedStage === "VERIFIED_PROOF_PACK").length;
  const body: M361AgentGrowthConversionManifestBody = {
    contract: M361_CONTRACT,
    requestContract: M361_REQUEST_CONTRACT,
    milestone: M361_MILESTONE,
    prPosition: M361_PR_POSITION,
    sequence: M361_SEQUENCE,
    loopStage: M361_LOOP_STAGE,
    upstreamStages: M361_UPSTREAM_STAGES,
    growthModel: M361_GROWTH_MODEL,
    valueDefinition: M361_VALUE_DEFINITION,
    newFiles: M361_NEW_FILES,
    liveImportedModules: M361_LIVE_IMPORTED_MODULES,
    openPrReferencedByIdentifierOnly: M361_OPEN_PR_REFERENCED_BY_IDENTIFIER_ONLY,
    pipelineStages: PIPELINE_STAGES,
    transitionRules: M361_TRANSITION_RULES,
    acquisitionChannels: M348_ACQUISITION_CHANNELS,
    governanceLinkage: upstream.governance,
    channelJourneys,
    channelCount: channelJourneys.length,
    channelsReachingVerifiedProofPack: reaching,
    allChannelsHaltedAtAcceptanceGate: channelJourneys.every(
      (j) =>
        j.evaluation.verdict === "HALTED_AT_ACCEPTANCE_GATE_BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        j.evaluation.reachedStage === "VERIFIED_PROOF_PACK" &&
        j.evaluation.haltedBeforeStage === "ACCEPTANCE_GATE" &&
        j.evaluation.acceptanceVerdict === "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        j.evaluation.paidConversionAuthorized === false &&
        j.evaluation.acquisitionGateStatus === "LOCKED_0_OF_5",
    ),
    productionZeroCustomerRunState: {
      label: "PRODUCTION_ZERO_CUSTOMER_RUN_STATE",
      request: prodRequest,
      evaluation: prodEval,
      m332ProductionStatus: upstream.governance.m332ProductionStatus,
      m332ProductionRealCustomerRunCount: upstream.governance.m332ProductionRealCustomerRunCount,
    },
    rehearsal: {
      label: "REHEARSAL_NON_CUSTOMER_SYNTHETIC",
      approvedRequest,
      approvedEvaluation,
      unapprovedRequest,
      unapprovedEvaluation,
      productionStateAfterRehearsal: {
        acquisitionGateStatus: "LOCKED_0_OF_5",
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
        productionCustomerVerifiedRunCount: 0,
        paidConversionAuthorized: false,
        productionStateMutated: false,
      },
    },
    honesty: M361_HONESTY,
    honestyFooter: M361_HONESTY_FOOTER,
  };
  return { ...body, m361AgentGrowthConversionManifestSha256: canonicalSha256(body) };
}

export { M348_CONTRACT, M351_CONTRACT, M352_CONTRACT, M355_CONTRACT, M357_CONTRACT };
export { rec as m361AsRecord };
