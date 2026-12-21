/**
 * M183 - Universal Failure Containment Protocol (aethel.universal-failure-protocol/1).
 *
 * Resolves the failure-containment weakness identified after M182:
 *   1. Catches and classifies execution, provisioning, and persistence failures deterministically
 *      so unexpected exceptions never escape the containment boundary.
 *   2. Guarantees every submitted intent reaches a recoverable terminal state via a write-ahead
 *      intent journal.
 *   3. Preserves idempotency across committed, interrupted, and failed transactions.
 *   4. Prevents partial writes from corrupting ledger, snapshot, and metadata consistency via
 *      atomic epoch commits and startup rollback recovery while rejecting committed tampering.
 *   5. Quarantines unhealthy Workbenches across failure classes and performs safe isolated
 *      failover when authorized and within budget (refusing unsafe failover cleanly).
 *   6. Enforces zero unverified experience admission and zero charges for non-committed work,
 *      with exact portfolio Verified useful outcomes / Total compute cost reconciliation.
 *
 * Strictly additive: imports read-only from M180, M181, and M182 without editing any existing file.
 */
import {
  BOUNDARY_STRIP as M182_BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE as M182_CONFIGURED_CPU_RATE,
  NO_ACHIEVED_SAVINGS_CLAIM as M182_NO_ACHIEVED_SAVINGS_CLAIM,
  PERMISSIONS as M182_PERMISSIONS,
  ROLE_PERMISSIONS as M182_ROLE_PERMISSIONS,
  SPECIALIZATION_DOMAINS as M182_SPECIALIZATION_DOMAINS,
  TRUTH_BOUNDARIES as M182_TRUTH_BOUNDARIES,
  domainForFamily as m182DomainForFamily,
  type CpuFamilyId,
  type Permission,
  type Principal,
  type Role,
  type SpecializationDomain,
  type TransactionReceipt,
  type WorkbenchSpec,
} from "../autonomous-workbench-orchestrator";
import type { TransactionMode, WorkbenchStateSnapshot } from "../multi-workbench-transaction";

export const UNIVERSAL_FAILURE_PROTOCOL_CONTRACT = "aethel.universal-failure-protocol/1" as const;
export const ATOMIC_LEDGER_SCHEMA = "aethel.universal-failure-ledger/1" as const;
export const ATOMIC_METADATA_SCHEMA = "aethel.universal-failure-metadata/1" as const;
export const ATOMIC_SNAPSHOT_SCHEMA = "aethel.universal-failure-snapshot/1" as const;
export const INTENT_JOURNAL_SCHEMA = "aethel.universal-failure-intent-journal/1" as const;
export const PROTOCOL_EVIDENCE_SCHEMA = "aethel.universal-failure-evidence/1" as const;

export const BOUNDARY_STRIP = M182_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M182_TRUTH_BOUNDARIES;
export const CONFIGURED_CPU_RATE = M182_CONFIGURED_CPU_RATE;
export const NO_ACHIEVED_SAVINGS_CLAIM = M182_NO_ACHIEVED_SAVINGS_CLAIM;
export const PERMISSIONS = M182_PERMISSIONS;
export const ROLE_PERMISSIONS = M182_ROLE_PERMISSIONS;
export const SPECIALIZATION_DOMAINS = M182_SPECIALIZATION_DOMAINS;
export const domainForFamily = m182DomainForFamily;

export type {
  CpuFamilyId,
  Permission,
  Principal,
  Role,
  SpecializationDomain,
  TransactionMode,
  TransactionReceipt,
  WorkbenchSpec,
  WorkbenchStateSnapshot,
};

export type FailureDomain = "EXECUTION" | "PROVISIONING" | "PERSISTENCE";

export type FailureClass =
  | "EXECUTION_UNEXPECTED_EXCEPTION"
  | "EXECUTION_VERIFICATION_MISMATCH"
  | "EXECUTION_BUDGET_EXHAUSTED"
  | "PROVISIONING_UNEXPECTED_EXCEPTION"
  | "PROVISIONING_POLICY_DENIED"
  | "PERSISTENCE_WRITE_FAILURE"
  | "PERSISTENCE_PARTIAL_WRITE_RECOVERED"
  | "PERSISTENCE_COMMITTED_TAMPER";

export type IntentLifecycleState =
  | "SUBMITTED"
  | "IN_FLIGHT"
  | "COMMITTED"
  | "ROLLED_BACK"
  | "FAILED_CONTAINED"
  | "FAILED_OVER_AND_COMMITTED"
  | "RECOVERED_ABORTED_IN_FLIGHT";

export type TerminalIntentState =
  | "COMMITTED"
  | "ROLLED_BACK"
  | "FAILED_CONTAINED"
  | "FAILED_OVER_AND_COMMITTED"
  | "RECOVERED_ABORTED_IN_FLIGHT";

export type QuarantineAction =
  | "NONE"
  | "QUARANTINED"
  | "QUARANTINED_AND_FAILED_OVER"
  | "FAILOVER_REFUSED_UNSAFE";

export type ProtocolFaultInjection =
  | "NONE"
  | "EXECUTION_UNEXPECTED_THROW"
  | "EXECUTION_VERIFICATION_MISMATCH"
  | "EXECUTION_BUDGET_EXHAUSTED"
  | "PROVISIONING_UNEXPECTED_THROW"
  | "PROVISIONING_REPLACEMENT_THROW"
  | "PERSISTENCE_WRITE_ERROR";

export type ProtocolWorkbenchStatus = "ACTIVE" | "QUARANTINED";

export interface ProtocolWorkbenchRecord {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly domainId: string;
  readonly specialization: string;
  readonly spec: WorkbenchSpec;
  readonly status: ProtocolWorkbenchStatus;
  readonly createdAtIso: string;
  readonly consecutiveFaults: number;
  readonly totalFaults: number;
  readonly quarantineReason: string | null;
  readonly quarantinedByFailureClass: FailureClass | null;
  readonly quarantinedAtIso: string | null;
  readonly replacedByWorkbenchId: string | null;
  readonly recoveredAtIso: string | null;
  readonly recoveredByPrincipalId: string | null;
}

export interface FaultRecordPayload {
  readonly incidentId: string;
  readonly timestampIso: string;
  readonly domain: FailureDomain;
  readonly failureClass: FailureClass;
  readonly recoverable: boolean;
  readonly tenantId: string;
  readonly workbenchId: string | null;
  readonly principalId: string | null;
  readonly idempotencyKey: string | null;
  readonly quarantineAction: QuarantineAction;
  readonly failoverWorkbenchId: string | null;
  readonly message: string;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
}

export interface FaultRecord extends FaultRecordPayload {
  readonly incidentSha256: string;
}

export interface ContainedIntentRequest {
  readonly idempotencyKey: string;
  readonly principalId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly phaseLabel: string;
  readonly mode?: TransactionMode;
  readonly experienceEnabled?: boolean;
  readonly protocolFault?: ProtocolFaultInjection;
}

export interface ContainedTransactionReceiptPayload {
  readonly contract: typeof UNIVERSAL_FAILURE_PROTOCOL_CONTRACT;
  readonly receiptId: string;
  readonly idempotencyKey: string;
  readonly intentSha256: string;
  readonly tenantId: string;
  readonly principalId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly phaseLabel: string;
  readonly substrate: "CPU_LIVE";
  readonly terminalState: TerminalIntentState;
  readonly stateHistory: readonly IntentLifecycleState[];
  readonly workbenchId: string | null;
  readonly failoverFromWorkbenchId: string | null;
  readonly failoverAttempted: boolean;
  readonly failoverSucceeded: boolean;
  readonly replayed: boolean;
  readonly retriedAfterInterruption: boolean;
  readonly rejectionReason: string | null;
  readonly failureClass: FailureClass | null;
  readonly faultIncidentId: string | null;
  readonly verifiedBitExact: boolean;
  readonly committed: boolean;
  readonly experienceAdmitted: boolean;
  readonly committedCostUnits: number;
  readonly computeCostMs: number;
  readonly selectedStrategyId: string | null;
  readonly selectionSource: string | null;
  readonly outputSha256: string | null;
  readonly innerReceiptSha256: string | null;
}

export interface ContainedTransactionReceipt extends ContainedTransactionReceiptPayload {
  readonly receiptSha256: string;
}

export interface IdempotencyRecord {
  readonly idempotencyKey: string;
  readonly intentSha256: string;
  readonly state: TerminalIntentState;
  readonly receipt: ContainedTransactionReceipt;
  readonly attemptCount: number;
}

export interface ProtocolPrincipalRecord {
  readonly principal: Principal;
  readonly workbenchScope: readonly string[] | null;
}

export type AtomicLedgerEventType =
  | "PROTOCOL_INITIALIZED"
  | "WORKBENCH_PROVISIONED"
  | "INTENT_COMMITTED"
  | "INTENT_ROLLED_BACK"
  | "INTENT_FAILED_CONTAINED"
  | "INTENT_RECOVERED_ABORTED_IN_FLIGHT"
  | "FAULT_CONTAINED"
  | "WORKBENCH_QUARANTINED"
  | "WORKBENCH_FAILOVER_COMPLETED"
  | "WORKBENCH_RECOVERED"
  | "EXPERIENCE_CLEARED"
  | "PERSISTENCE_RECOVERY_APPLIED";

export interface AtomicLedgerEntryPayload {
  readonly schema: typeof ATOMIC_LEDGER_SCHEMA;
  readonly sequence: number;
  readonly epoch: number;
  readonly timestampIso: string;
  readonly prevSha256: string;
  readonly eventType: AtomicLedgerEventType;
  readonly tenantId: string;
  readonly workbenchId: string | null;
  readonly principalId: string | null;
  readonly idempotencyKey: string | null;
  readonly failureClass: FailureClass | null;
  readonly outcome: string;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
}

export interface AtomicLedgerEntry extends AtomicLedgerEntryPayload {
  readonly entrySha256: string;
}

export type IntentJournalAction = "IN_FLIGHT" | "FINALIZED";

export interface IntentJournalEntryPayload {
  readonly schema: typeof INTENT_JOURNAL_SCHEMA;
  readonly sequence: number;
  readonly timestampIso: string;
  readonly action: IntentJournalAction;
  readonly idempotencyKey: string;
  readonly intentSha256: string;
  readonly tenantId: string;
  readonly principalId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly phaseLabel: string;
  readonly terminalState: TerminalIntentState | null;
  readonly receiptSha256: string | null;
}

export interface IntentJournalEntry extends IntentJournalEntryPayload {
  readonly entrySha256: string;
}

export interface WorkbenchPortfolioRow {
  readonly workbenchId: string;
  readonly domainId: string;
  readonly status: ProtocolWorkbenchStatus;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostMs: number;
  readonly totalCommittedCostUnits: number;
  readonly outcomesPerComputeSecond: number;
  readonly experienceRecordCount: number;
  readonly totalFaults: number;
}

export interface PortfolioMetricSummary {
  readonly contract: typeof UNIVERSAL_FAILURE_PROTOCOL_CONTRACT;
  readonly tenantId: string;
  readonly metricDefinition: "Verified useful outcomes / Total compute cost";
  readonly substrate: "CPU_LIVE";
  readonly portfolioVerifiedUsefulOutcomes: number;
  readonly portfolioTotalComputeCostMs: number;
  readonly portfolioTotalCommittedCostUnits: number;
  readonly portfolioOutcomesPerComputeSecond: number;
  readonly sumWorkbenchVerifiedOutcomes: number;
  readonly sumWorkbenchComputeCostMs: number;
  readonly reconciled: boolean;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly workbenches: readonly WorkbenchPortfolioRow[];
}

export interface ProtocolEvidenceBundlePayload {
  readonly schema: typeof PROTOCOL_EVIDENCE_SCHEMA;
  readonly contract: typeof UNIVERSAL_FAILURE_PROTOCOL_CONTRACT;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly noAchievedSavingsClaim: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly committedEpoch: number;
  readonly ledgerLength: number;
  readonly ledgerHeadSha256: string;
  readonly metadataSha256: string;
  readonly totalFaultsContained: number;
  readonly faultCountsByClass: Readonly<Record<string, number>>;
  readonly portfolioMetrics: PortfolioMetricSummary;
  readonly honestScopeLimits: readonly string[];
}

export interface ProtocolEvidenceBundle extends ProtocolEvidenceBundlePayload {
  readonly evidenceSha256: string;
}

export const HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Execution substrate is real host CPU only (CPU_LIVE); GPU and TPU remain NOT_AVAILABLE.",
  "Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.",
  "Run 2 cost reductions come from reusing persisted verified strategy selections across crash-restarts and skipping cold candidate search, not from beating an externally hand-tuned baseline.",
  "Durable persistence uses local filesystem atomic write-ahead epochs (ledger.jsonl, snapshots, metadata.json, intent-journal.jsonl), not a distributed multi-node consensus database.",
  "Workbench isolation is enforced in-process per Workbench state partition and on-disk per-Workbench snapshot file, not via hardware virtualization or separate OS containers.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the commercial acquisition gate remains LOCKED (0 of 5).",
  "Library and offline verification suite only: no new HTTP API routes, database migrations, billing writes, or UI wiring.",
  "No achieved, projected, or guaranteed customer savings are claimed.",
]);
