/**
 * M183 - Universal Failure Containment Protocol controller (aethel.universal-failure-protocol/1).
 *
 * Wraps execution, autonomous Workbench provisioning, and atomic epoch persistence in a universal
 * containment boundary so zero unexpected exceptions escape, every submitted intent reaches a
 * recoverable terminal state, idempotency holds across crashes and failures, unhealthy Workbenches
 * are quarantined with safe isolated failover, and zero unverified experience or bad charges occur.
 */
import { deepFreeze, hashOf, round3, round6 } from "../autonomous-optimization-proof/contract";
import {
  SpecializedWorkbench,
  type FaultInjection,
  type TransactionRequest,
} from "../multi-workbench-transaction";
import {
  AtomicProtocolStore,
  type LedgerAppendSpec,
  type PartialWriteRecoveryNotice,
  type PersistedMetadataPayload,
  type PersistenceFaultStep,
} from "./atomic-store";
import {
  BOUNDARY_STRIP,
  HONEST_SCOPE_LIMITS,
  NO_ACHIEVED_SAVINGS_CLAIM,
  PROTOCOL_EVIDENCE_SCHEMA,
  ROLE_PERMISSIONS,
  TRUTH_BOUNDARIES,
  UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
  domainForFamily,
  type ContainedIntentRequest,
  type ContainedTransactionReceipt,
  type ContainedTransactionReceiptPayload,
  type CpuFamilyId,
  type FailureClass,
  type FailureDomain,
  type FaultRecord,
  type FaultRecordPayload,
  type IdempotencyRecord,
  type IntentLifecycleState,
  type Permission,
  type PortfolioMetricSummary,
  type Principal,
  type ProtocolEvidenceBundle,
  type ProtocolEvidenceBundlePayload,
  type ProtocolPrincipalRecord,
  type ProtocolWorkbenchRecord,
  type QuarantineAction,
  type TerminalIntentState,
  type WorkbenchPortfolioRow,
  type WorkbenchSpec,
  type WorkbenchStateSnapshot,
} from "./contract";

export interface ProtocolInitConfig {
  readonly storageDir: string;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly defaultExperienceCapacity?: number;
  readonly tenantBudgetCostUnits?: number;
  readonly maxFailoverAttempts?: number;
  readonly mismatchQuarantineThreshold?: number;
}

export interface OpenProtocolSuccess {
  readonly ok: true;
  readonly controller: UniversalFailureProtocolController;
  readonly recoveryNotices: readonly PartialWriteRecoveryNotice[];
  readonly recoveredInFlightKeys: readonly string[];
}

export interface OpenProtocolFailure {
  readonly ok: false;
  readonly failureClass: "PERSISTENCE_COMMITTED_TAMPER";
  readonly reason: string;
}

export type OpenProtocolResult = OpenProtocolSuccess | OpenProtocolFailure;

export interface WorkbenchRecoveryResult {
  readonly ok: boolean;
  readonly workbenchId: string;
  readonly status: "RECOVERED" | "REJECTED";
  readonly reason: string;
  readonly incidentId: string | null;
}

export function intentFingerprint(req: ContainedIntentRequest): string {
  return hashOf({
    principalId: req.principalId,
    familyId: req.familyId,
    size: req.size,
    seed: req.seed,
    mode: req.mode ?? "NORMAL",
    experienceEnabled: req.experienceEnabled ?? true,
  });
}

export function sealContainedReceipt(
  body: ContainedTransactionReceiptPayload
): ContainedTransactionReceipt {
  return deepFreeze({ ...body, receiptSha256: hashOf(body) });
}

export function verifyContainedReceiptSeal(r: ContainedTransactionReceipt): boolean {
  const { receiptSha256, ...body } = r;
  return hashOf(body) === receiptSha256;
}

function sealFaultRecord(body: FaultRecordPayload): FaultRecord {
  return deepFreeze({ ...body, incidentSha256: hashOf(body) });
}

function hasPermission(principal: Principal, perm: Permission): boolean {
  const granted = ROLE_PERMISSIONS[principal.role];
  return granted.includes(perm);
}

function isCommittedState(state: TerminalIntentState): boolean {
  return state === "COMMITTED" || state === "FAILED_OVER_AND_COMMITTED";
}

export class UniversalFailureProtocolController {
  readonly store: AtomicProtocolStore;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats: number;
  readonly defaultBudgetCostUnits: number;
  readonly defaultExperienceCapacity: number;
  readonly maxFailoverAttempts: number;
  readonly mismatchQuarantineThreshold: number;

  private tenantBudgetCostUnits: number;
  private tenantCommittedCostUnits = 0;
  private nextWorkbenchSequence = new Map<string, number>();
  private nextReceiptSequence = 1;
  private nextIncidentSequence = 1;
  private unverifiedAdmissions = 0;
  private nonCommittedChargeMs = 0;

  private workbenches = new Map<string, SpecializedWorkbench>();
  private workbenchRecords = new Map<string, ProtocolWorkbenchRecord>();
  private principals = new Map<string, ProtocolPrincipalRecord>();
  private idempotencyRecords = new Map<string, IdempotencyRecord>();
  private faultIncidents: FaultRecord[] = [];
  private startupRecoveryNotices: PartialWriteRecoveryNotice[] = [];

  private constructor(
    store: AtomicProtocolStore,
    config: {
      readonly workspaceId: string;
      readonly tenantId: string;
      readonly repeats: number;
      readonly defaultBudgetCostUnits: number;
      readonly defaultExperienceCapacity: number;
      readonly tenantBudgetCostUnits: number;
      readonly maxFailoverAttempts: number;
      readonly mismatchQuarantineThreshold: number;
    }
  ) {
    this.store = store;
    this.workspaceId = config.workspaceId;
    this.tenantId = config.tenantId;
    this.repeats = config.repeats;
    this.defaultBudgetCostUnits = config.defaultBudgetCostUnits;
    this.defaultExperienceCapacity = config.defaultExperienceCapacity;
    this.tenantBudgetCostUnits = config.tenantBudgetCostUnits;
    this.maxFailoverAttempts = config.maxFailoverAttempts;
    this.mismatchQuarantineThreshold = config.mismatchQuarantineThreshold;
  }

  static create(config: ProtocolInitConfig): UniversalFailureProtocolController {
    const store = new AtomicProtocolStore(config.storageDir);
    const opened = store.openAndRecover();
    if (!opened.ok) {
      throw new Error("Cannot initialize store with tampered data: " + opened.reason);
    }
    const ctrl = new UniversalFailureProtocolController(store, {
      workspaceId: config.workspaceId,
      tenantId: config.tenantId,
      repeats: config.repeats ?? 3,
      defaultBudgetCostUnits: config.defaultBudgetCostUnits ?? 20,
      defaultExperienceCapacity: config.defaultExperienceCapacity ?? 64,
      tenantBudgetCostUnits: config.tenantBudgetCostUnits ?? 100,
      maxFailoverAttempts: config.maxFailoverAttempts ?? 1,
      mismatchQuarantineThreshold: config.mismatchQuarantineThreshold ?? 2,
    });
    ctrl.commitState(
      [
        {
          eventType: "PROTOCOL_INITIALIZED",
          tenantId: ctrl.tenantId,
          outcome: "INITIALIZED",
          detail: {
            workspaceId: ctrl.workspaceId,
            tenantBudgetCostUnits: ctrl.tenantBudgetCostUnits,
            maxFailoverAttempts: ctrl.maxFailoverAttempts,
          },
        },
      ],
      new Map()
    );
    return ctrl;
  }

  static open(storageDir: string): OpenProtocolResult {
    const store = new AtomicProtocolStore(storageDir);
    const opened = store.openAndRecover();
    if (!opened.ok) {
      return {
        ok: false,
        failureClass: opened.failureClass,
        reason: opened.reason,
      };
    }
    if (opened.isFresh || opened.metadata === null) {
      return {
        ok: false,
        failureClass: "PERSISTENCE_COMMITTED_TAMPER",
        reason: "cannot open uninitialized protocol store (missing metadata.json)",
      };
    }

    const meta = opened.metadata;
    const ctrl = new UniversalFailureProtocolController(store, {
      workspaceId: meta.workspaceId,
      tenantId: meta.tenantId,
      repeats: meta.repeats,
      defaultBudgetCostUnits: meta.defaultBudgetCostUnits,
      defaultExperienceCapacity: meta.defaultExperienceCapacity,
      tenantBudgetCostUnits: meta.tenantBudgetCostUnits,
      maxFailoverAttempts: meta.maxFailoverAttempts,
      mismatchQuarantineThreshold: meta.mismatchQuarantineThreshold,
    });

    ctrl.tenantCommittedCostUnits = meta.tenantCommittedCostUnits;
    for (const [k, v] of Object.entries(meta.nextWorkbenchSequence)) {
      ctrl.nextWorkbenchSequence.set(k, v);
    }
    ctrl.nextReceiptSequence = meta.nextReceiptSequence;
    ctrl.nextIncidentSequence = meta.nextIncidentSequence;
    ctrl.unverifiedAdmissions = meta.unverifiedAdmissions;
    ctrl.nonCommittedChargeMs = meta.nonCommittedChargeMs;
    ctrl.startupRecoveryNotices = opened.recoveryNotices.slice();

    for (const p of meta.principals) {
      ctrl.principals.set(p.principal.principalId, p);
    }
    for (const r of meta.idempotencyRecords) {
      ctrl.idempotencyRecords.set(r.idempotencyKey, r);
    }
    for (const f of meta.faultIncidents) {
      ctrl.faultIncidents.push(f);
    }

    for (const wbRec of meta.workbenches) {
      const snap = opened.snapshots.get(wbRec.workbenchId);
      if (!snap) {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "missing restored snapshot for workbench " + wbRec.workbenchId,
        };
      }
      const restored = SpecializedWorkbench.restore(snap);
      if (!restored.ok) {
        return {
          ok: false,
          failureClass: "PERSISTENCE_COMMITTED_TAMPER",
          reason: "failed restoring workbench " + wbRec.workbenchId + ": " + restored.reason,
        };
      }
      ctrl.workbenches.set(wbRec.workbenchId, restored.workbench);
      ctrl.workbenchRecords.set(wbRec.workbenchId, wbRec);
    }

    // Record any partial-write recovery notices cleanly as fault records and ledger events.
    const postRecoveryEvents: LedgerAppendSpec[] = [];
    for (const notice of opened.recoveryNotices) {
      const fault = ctrl.createFaultRecord({
        domain: "PERSISTENCE",
        failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
        recoverable: true,
        workbenchId: null,
        principalId: null,
        idempotencyKey: null,
        quarantineAction: "NONE",
        failoverWorkbenchId: null,
        message: notice.actionTaken,
        detail: { artifact: notice.artifact },
      });
      postRecoveryEvents.push({
        eventType: "PERSISTENCE_RECOVERY_APPLIED",
        tenantId: ctrl.tenantId,
        failureClass: "PERSISTENCE_PARTIAL_WRITE_RECOVERED",
        outcome: "RECOVERED_PARTIAL_WRITE",
        detail: { incidentId: fault.incidentId, artifact: notice.artifact },
      });
    }

    // Reconcile any interrupted IN_FLIGHT intents to RECOVERED_ABORTED_IN_FLIGHT with 0 charge and 0 admission.
    const recoveredInFlightKeys: string[] = [];
    for (const pending of opened.pendingInFlightIntents) {
      const existing = ctrl.idempotencyRecords.get(pending.idempotencyKey);
      if (existing && isCommittedState(existing.state)) {
        // Already committed before crash; simply finalize journal.
        ctrl.store.appendIntentJournal({
          action: "FINALIZED",
          idempotencyKey: pending.idempotencyKey,
          intentSha256: pending.intentSha256,
          tenantId: pending.tenantId,
          principalId: pending.principalId,
          familyId: pending.familyId,
          size: pending.size,
          seed: pending.seed,
          phaseLabel: pending.phaseLabel,
          terminalState: existing.state,
          receiptSha256: existing.receipt.receiptSha256,
        });
        continue;
      }

      const receipt = ctrl.buildReceipt({
        idempotencyKey: pending.idempotencyKey,
        intentSha256: pending.intentSha256,
        principalId: pending.principalId,
        familyId: pending.familyId,
        size: pending.size,
        seed: pending.seed,
        phaseLabel: pending.phaseLabel,
        terminalState: "RECOVERED_ABORTED_IN_FLIGHT",
        stateHistory: ["SUBMITTED", "IN_FLIGHT", "RECOVERED_ABORTED_IN_FLIGHT"],
        workbenchId: null,
        failoverFromWorkbenchId: null,
        failoverAttempted: false,
        failoverSucceeded: false,
        replayed: false,
        retriedAfterInterruption: false,
        rejectionReason: null,
        failureClass: null,
        faultIncidentId: null,
        verifiedBitExact: false,
        committed: false,
        experienceAdmitted: false,
        committedCostUnits: 0,
        computeCostMs: 0,
        selectedStrategyId: null,
        selectionSource: null,
        outputSha256: null,
        innerReceiptSha256: null,
      });

      ctrl.idempotencyRecords.set(pending.idempotencyKey, {
        idempotencyKey: pending.idempotencyKey,
        intentSha256: pending.intentSha256,
        state: "RECOVERED_ABORTED_IN_FLIGHT",
        receipt,
        attemptCount: (existing?.attemptCount ?? 0) + 1,
      });

      ctrl.store.appendIntentJournal({
        action: "FINALIZED",
        idempotencyKey: pending.idempotencyKey,
        intentSha256: pending.intentSha256,
        tenantId: pending.tenantId,
        principalId: pending.principalId,
        familyId: pending.familyId,
        size: pending.size,
        seed: pending.seed,
        phaseLabel: pending.phaseLabel,
        terminalState: "RECOVERED_ABORTED_IN_FLIGHT",
        receiptSha256: receipt.receiptSha256,
      });

      recoveredInFlightKeys.push(pending.idempotencyKey);
      postRecoveryEvents.push({
        eventType: "INTENT_RECOVERED_ABORTED_IN_FLIGHT",
        tenantId: ctrl.tenantId,
        principalId: pending.principalId,
        idempotencyKey: pending.idempotencyKey,
        outcome: "RECOVERED_ABORTED_IN_FLIGHT",
        detail: {
          receiptSha256: receipt.receiptSha256,
          committedCostUnits: 0,
          experienceAdmitted: false,
        },
      });
    }

    if (postRecoveryEvents.length > 0) {
      ctrl.commitState(postRecoveryEvents, new Map());
    }

    return {
      ok: true,
      controller: ctrl,
      recoveryNotices: opened.recoveryNotices,
      recoveredInFlightKeys,
    };
  }

  registerPrincipal(principal: Principal, workbenchScope: readonly string[] | null = null): void {
    this.principals.set(principal.principalId, {
      principal: deepFreeze({ ...principal }),
      workbenchScope: workbenchScope ? Object.freeze(workbenchScope.slice()) : null,
    });
    this.commitState([], new Map());
  }

  setTenantBudgetCostUnits(newBudget: number): void {
    this.tenantBudgetCostUnits = round6(newBudget);
    this.commitState([], new Map());
  }

  getStartupRecoveryNotices(): readonly PartialWriteRecoveryNotice[] {
    return this.startupRecoveryNotices.slice();
  }

  getWorkbenchRecord(workbenchId: string): ProtocolWorkbenchRecord | null {
    return this.workbenchRecords.get(workbenchId) ?? null;
  }

  listWorkbenchRecords(): readonly ProtocolWorkbenchRecord[] {
    return Array.from(this.workbenchRecords.values());
  }

  listFaultIncidents(): readonly FaultRecord[] {
    return this.faultIncidents.slice();
  }

  getIdempotencyRecord(idempotencyKey: string): IdempotencyRecord | null {
    return this.idempotencyRecords.get(idempotencyKey) ?? null;
  }

  /**
   * Simulates a process crash immediately after writing IN_FLIGHT to the write-ahead intent journal,
   * before any execution or commit completes. Used to deterministically verify crash recovery in F5.
   */
  recordUnfinishedInFlightForCrashTest(req: ContainedIntentRequest): void {
    const fp = intentFingerprint(req);
    this.store.appendIntentJournal({
      action: "IN_FLIGHT",
      idempotencyKey: req.idempotencyKey,
      intentSha256: fp,
      tenantId: this.tenantId,
      principalId: req.principalId,
      familyId: req.familyId,
      size: req.size,
      seed: req.seed,
      phaseLabel: req.phaseLabel,
    });
  }

  clearWorkbenchExperience(principalId: string, workbenchId: string): { readonly ok: boolean; readonly reason: string } {
    const pRec = this.principals.get(principalId);
    if (!pRec || pRec.principal.tenantId !== this.tenantId || !hasPermission(pRec.principal, "recover")) {
      return { ok: false, reason: "REJECTED_UNAUTHORIZED_EXPERIENCE_CLEAR" };
    }
    const wb = this.workbenches.get(workbenchId);
    if (!wb) {
      return { ok: false, reason: "REJECTED_UNKNOWN_WORKBENCH" };
    }
    wb.clearExperience();
    const updated = new Map<string, WorkbenchStateSnapshot>([[workbenchId, wb.snapshot()]]);
    this.commitState(
      [
        {
          eventType: "EXPERIENCE_CLEARED",
          tenantId: this.tenantId,
          workbenchId,
          principalId,
          outcome: "EXPERIENCE_CLEARED",
        },
      ],
      updated
    );
    return { ok: true, reason: "CLEARED" };
  }

  recoverQuarantinedWorkbench(
    principalId: string,
    workbenchId: string,
    reason: string
  ): WorkbenchRecoveryResult {
    const pRec = this.principals.get(principalId);
    if (!pRec) {
      const fault = this.createFaultRecord({
        domain: "PROVISIONING",
        failureClass: "PROVISIONING_POLICY_DENIED",
        recoverable: true,
        workbenchId,
        principalId,
        idempotencyKey: null,
        quarantineAction: "NONE",
        failoverWorkbenchId: null,
        message: "unknown principal attempted workbench recovery",
        detail: { reason },
      });
      this.commitState(
        [
          {
            eventType: "FAULT_CONTAINED",
            tenantId: this.tenantId,
            workbenchId,
            principalId,
            failureClass: "PROVISIONING_POLICY_DENIED",
            outcome: "REJECTED_UNKNOWN_PRINCIPAL",
            detail: { incidentId: fault.incidentId },
          },
        ],
        new Map()
      );
      return { ok: false, workbenchId, status: "REJECTED", reason: "REJECTED_UNKNOWN_PRINCIPAL", incidentId: fault.incidentId };
    }

    if (pRec.principal.tenantId !== this.tenantId || !hasPermission(pRec.principal, "recover")) {
      const fault = this.createFaultRecord({
        domain: "PROVISIONING",
        failureClass: "PROVISIONING_POLICY_DENIED",
        recoverable: true,
        workbenchId,
        principalId,
        idempotencyKey: null,
        quarantineAction: "NONE",
        failoverWorkbenchId: null,
        message: "unauthorized principal attempted workbench recovery",
        detail: { role: pRec.principal.role, tenantId: pRec.principal.tenantId },
      });
      this.commitState(
        [
          {
            eventType: "FAULT_CONTAINED",
            tenantId: this.tenantId,
            workbenchId,
            principalId,
            failureClass: "PROVISIONING_POLICY_DENIED",
            outcome: "REJECTED_UNAUTHORIZED_RECOVERY",
            detail: { incidentId: fault.incidentId },
          },
        ],
        new Map()
      );
      return { ok: false, workbenchId, status: "REJECTED", reason: "REJECTED_UNAUTHORIZED_RECOVERY", incidentId: fault.incidentId };
    }

    const rec = this.workbenchRecords.get(workbenchId);
    if (!rec) {
      return { ok: false, workbenchId, status: "REJECTED", reason: "REJECTED_UNKNOWN_WORKBENCH", incidentId: null };
    }

    const updatedRec: ProtocolWorkbenchRecord = deepFreeze({
      ...rec,
      status: "ACTIVE",
      consecutiveFaults: 0,
      quarantineReason: null,
      quarantinedByFailureClass: null,
      quarantinedAtIso: null,
      recoveredAtIso: new Date().toISOString(),
      recoveredByPrincipalId: principalId,
    });
    this.workbenchRecords.set(workbenchId, updatedRec);

    this.commitState(
      [
        {
          eventType: "WORKBENCH_RECOVERED",
          tenantId: this.tenantId,
          workbenchId,
          principalId,
          outcome: "RE_ADMITTED_ACTIVE",
          detail: { reason },
        },
      ],
      new Map()
    );

    return { ok: true, workbenchId, status: "RECOVERED", reason: "RE_ADMITTED_ACTIVE", incidentId: null };
  }

  /**
   * Universal containment entry point. Never throws uncaught; every submitted intent deterministically
   * reaches a recoverable terminal state and returns a SHA-256-sealed ContainedTransactionReceipt.
   */
  submitContainedIntent(req: ContainedIntentRequest): ContainedTransactionReceipt {
    const fp = intentFingerprint(req);
    const stateHistory: IntentLifecycleState[] = ["SUBMITTED"];
    let retriedAfterInterruption = false;

    try {
      // 1. Idempotency check BEFORE authorization/execution.
      const existing = this.idempotencyRecords.get(req.idempotencyKey);
      if (existing) {
        if (existing.intentSha256 !== fp) {
          const fault = this.createFaultRecord({
            domain: "EXECUTION",
            failureClass: "PROVISIONING_POLICY_DENIED",
            recoverable: false,
            workbenchId: existing.receipt.workbenchId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            quarantineAction: "NONE",
            failoverWorkbenchId: null,
            message: "idempotency key reused with conflicting payload",
            detail: { priorState: existing.state },
          });
          stateHistory.push("FAILED_CONTAINED");
          const conflictReceipt = this.buildReceipt({
            idempotencyKey: req.idempotencyKey,
            intentSha256: fp,
            principalId: req.principalId,
            familyId: req.familyId,
            size: req.size,
            seed: req.seed,
            phaseLabel: req.phaseLabel,
            terminalState: "FAILED_CONTAINED",
            stateHistory,
            workbenchId: null,
            failoverFromWorkbenchId: null,
            failoverAttempted: false,
            failoverSucceeded: false,
            replayed: false,
            retriedAfterInterruption: false,
            rejectionReason: "REJECTED_IDEMPOTENCY_CONFLICT",
            failureClass: "PROVISIONING_POLICY_DENIED",
            faultIncidentId: fault.incidentId,
            verifiedBitExact: false,
            committed: false,
            experienceAdmitted: false,
            committedCostUnits: 0,
            computeCostMs: 0,
            selectedStrategyId: null,
            selectionSource: null,
            outputSha256: null,
            innerReceiptSha256: null,
          });
          this.commitState(
            [
              {
                eventType: "INTENT_FAILED_CONTAINED",
                tenantId: this.tenantId,
                principalId: req.principalId,
                idempotencyKey: req.idempotencyKey,
                failureClass: "PROVISIONING_POLICY_DENIED",
                outcome: "REJECTED_IDEMPOTENCY_CONFLICT",
                detail: { incidentId: fault.incidentId },
              },
            ],
            new Map()
          );
          return conflictReceipt;
        }

        if (isCommittedState(existing.state)) {
          // Exact committed replay: zero re-execution, zero second charge.
          const base = existing.receipt;
          const { receiptSha256: _ignored, ...rest } = base;
          void _ignored;
          return sealContainedReceipt({
            ...rest,
            replayed: true,
          });
        }

        // Prior attempt was interrupted (RECOVERED_ABORTED_IN_FLIGHT) or failed/rolled back: allow safe retry.
        retriedAfterInterruption = true;
      }

      // 2. Authorization & tenant oversight BEFORE recording IN_FLIGHT or doing CPU work.
      const pRec = this.principals.get(req.principalId);
      if (!pRec) {
        return this.containPolicyDenial(req, fp, stateHistory, retriedAfterInterruption, "REJECTED_UNKNOWN_PRINCIPAL");
      }
      if (pRec.principal.tenantId !== this.tenantId) {
        return this.containPolicyDenial(req, fp, stateHistory, retriedAfterInterruption, "REJECTED_CROSS_TENANT");
      }
      if (!hasPermission(pRec.principal, "execute")) {
        return this.containPolicyDenial(req, fp, stateHistory, retriedAfterInterruption, "REJECTED_UNAUTHORIZED_EXECUTE");
      }

      // 3. Write-ahead journal: mark IN_FLIGHT before provisioning/execution.
      stateHistory.push("IN_FLIGHT");
      this.store.appendIntentJournal({
        action: "IN_FLIGHT",
        idempotencyKey: req.idempotencyKey,
        intentSha256: fp,
        tenantId: this.tenantId,
        principalId: req.principalId,
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        phaseLabel: req.phaseLabel,
      });

      // 4. Select existing healthy Workbench or autonomously provision one.
      let targetWbId: string;
      const existingWbId = this.findHealthyWorkbenchFor(req.familyId, req.size, pRec.workbenchScope);
      if (existingWbId !== null) {
        targetWbId = existingWbId;
      } else {
        const provisioned = this.provisionWorkbenchContained(
          req,
          fp,
          pRec,
          req.protocolFault === "PROVISIONING_UNEXPECTED_THROW"
        );
        if (!provisioned.ok) {
          return this.finalizeContainedFailure({
            req,
            fp,
            stateHistory,
            retriedAfterInterruption,
            workbenchId: null,
            failoverFromWorkbenchId: null,
            failoverAttempted: false,
            rejectionReason: provisioned.reason,
            failureClass: provisioned.failureClass,
            faultIncidentId: provisioned.incidentId,
            terminalState: "FAILED_CONTAINED",
          });
        }
        targetWbId = provisioned.workbenchId;
      }

      // 5. Execute on target Workbench inside universal containment boundary.
      const primaryOutcome = this.executeOnWorkbenchContained(
        targetWbId,
        req,
        fp,
        req.protocolFault ?? "NONE"
      );

      if (primaryOutcome.kind === "COMMITTED") {
        stateHistory.push("COMMITTED");
        const receipt = this.buildReceipt({
          idempotencyKey: req.idempotencyKey,
          intentSha256: fp,
          principalId: req.principalId,
          familyId: req.familyId,
          size: req.size,
          seed: req.seed,
          phaseLabel: req.phaseLabel,
          terminalState: "COMMITTED",
          stateHistory,
          workbenchId: targetWbId,
          failoverFromWorkbenchId: null,
          failoverAttempted: false,
          failoverSucceeded: false,
          replayed: false,
          retriedAfterInterruption,
          rejectionReason: null,
          failureClass: null,
          faultIncidentId: null,
          verifiedBitExact: true,
          committed: true,
          experienceAdmitted: primaryOutcome.experienceAdmitted,
          committedCostUnits: primaryOutcome.committedCostUnits,
          computeCostMs: primaryOutcome.computeCostMs,
          selectedStrategyId: primaryOutcome.selectedStrategyId,
          selectionSource: primaryOutcome.selectionSource,
          outputSha256: primaryOutcome.outputSha256,
          innerReceiptSha256: primaryOutcome.innerReceiptSha256,
        });
        this.recordIdempotencyAndFinalizeJournal(req, fp, receipt);
        this.commitState(
          [
            {
              eventType: "INTENT_COMMITTED",
              tenantId: this.tenantId,
              workbenchId: targetWbId,
              principalId: req.principalId,
              idempotencyKey: req.idempotencyKey,
              outcome: "COMMITTED",
              detail: {
                receiptSha256: receipt.receiptSha256,
                computeCostMs: receipt.computeCostMs,
                committedCostUnits: receipt.committedCostUnits,
              },
            },
          ],
          new Map([[targetWbId, this.mustWorkbench(targetWbId).snapshot()]])
        );
        return receipt;
      }

      // 6. Primary execution faulted: evaluate quarantine and safe automatic failover.
      if (primaryOutcome.quarantined && primaryOutcome.allowFailover) {
        const safeCheck = this.evaluateFailoverSafety(pRec, targetWbId);
        if (!safeCheck.safe) {
          const refusedFault = this.createFaultRecord({
            domain: "PROVISIONING",
            failureClass: safeCheck.failureClass,
            recoverable: true,
            workbenchId: targetWbId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            quarantineAction: "FAILOVER_REFUSED_UNSAFE",
            failoverWorkbenchId: null,
            message: "automatic failover refused: " + safeCheck.reason,
            detail: {
              primaryFailureClass: primaryOutcome.failureClass,
              tenantRemainingBudget: round6(this.tenantBudgetCostUnits - this.tenantCommittedCostUnits),
            },
          });
          return this.finalizeContainedFailure({
            req,
            fp,
            stateHistory,
            retriedAfterInterruption,
            workbenchId: targetWbId,
            failoverFromWorkbenchId: targetWbId,
            failoverAttempted: true,
            rejectionReason: safeCheck.reason,
            failureClass: safeCheck.failureClass,
            faultIncidentId: refusedFault.incidentId,
            terminalState: "FAILED_CONTAINED",
          });
        }

        // Provision isolated replacement Workbench.
        const replacement = this.provisionWorkbenchContained(
          req,
          fp,
          pRec,
          req.protocolFault === "PROVISIONING_REPLACEMENT_THROW",
          targetWbId
        );
        if (!replacement.ok) {
          const refusedFault = this.createFaultRecord({
            domain: "PROVISIONING",
            failureClass: replacement.failureClass,
            recoverable: true,
            workbenchId: targetWbId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            quarantineAction: "FAILOVER_REFUSED_UNSAFE",
            failoverWorkbenchId: null,
            message: "failover replacement provisioning failed: " + replacement.reason,
            detail: { primaryFailureClass: primaryOutcome.failureClass },
          });
          return this.finalizeContainedFailure({
            req,
            fp,
            stateHistory,
            retriedAfterInterruption,
            workbenchId: targetWbId,
            failoverFromWorkbenchId: targetWbId,
            failoverAttempted: true,
            rejectionReason: replacement.reason,
            failureClass: replacement.failureClass,
            faultIncidentId: refusedFault.incidentId,
            terminalState: "FAILED_CONTAINED",
          });
        }

        // Execute cleanly on isolated replacement Workbench (no fault injection on replacement).
        const failoverOutcome = this.executeOnWorkbenchContained(
          replacement.workbenchId,
          req,
          fp,
          "NONE"
        );
        if (failoverOutcome.kind === "COMMITTED") {
          const oldRec = this.workbenchRecords.get(targetWbId);
          if (oldRec) {
            this.workbenchRecords.set(
              targetWbId,
              deepFreeze({ ...oldRec, replacedByWorkbenchId: replacement.workbenchId })
            );
          }
          const failoverFault = this.createFaultRecord({
            domain: primaryOutcome.domain,
            failureClass: primaryOutcome.failureClass,
            recoverable: true,
            workbenchId: targetWbId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            quarantineAction: "QUARANTINED_AND_FAILED_OVER",
            failoverWorkbenchId: replacement.workbenchId,
            message: "quarantined unhealthy workbench and completed isolated failover commit",
            detail: { primaryIncidentId: primaryOutcome.incidentId },
          });

          stateHistory.push("FAILED_OVER_AND_COMMITTED");
          const receipt = this.buildReceipt({
            idempotencyKey: req.idempotencyKey,
            intentSha256: fp,
            principalId: req.principalId,
            familyId: req.familyId,
            size: req.size,
            seed: req.seed,
            phaseLabel: req.phaseLabel,
            terminalState: "FAILED_OVER_AND_COMMITTED",
            stateHistory,
            workbenchId: replacement.workbenchId,
            failoverFromWorkbenchId: targetWbId,
            failoverAttempted: true,
            failoverSucceeded: true,
            replayed: false,
            retriedAfterInterruption,
            rejectionReason: null,
            failureClass: primaryOutcome.failureClass,
            faultIncidentId: failoverFault.incidentId,
            verifiedBitExact: true,
            committed: true,
            experienceAdmitted: failoverOutcome.experienceAdmitted,
            committedCostUnits: failoverOutcome.committedCostUnits,
            computeCostMs: failoverOutcome.computeCostMs,
            selectedStrategyId: failoverOutcome.selectedStrategyId,
            selectionSource: failoverOutcome.selectionSource,
            outputSha256: failoverOutcome.outputSha256,
            innerReceiptSha256: failoverOutcome.innerReceiptSha256,
          });
          this.recordIdempotencyAndFinalizeJournal(req, fp, receipt);
          this.commitState(
            [
              {
                eventType: "WORKBENCH_FAILOVER_COMPLETED",
                tenantId: this.tenantId,
                workbenchId: replacement.workbenchId,
                principalId: req.principalId,
                idempotencyKey: req.idempotencyKey,
                failureClass: primaryOutcome.failureClass,
                outcome: "FAILED_OVER_AND_COMMITTED",
                detail: {
                  failedFromWorkbenchId: targetWbId,
                  receiptSha256: receipt.receiptSha256,
                  incidentId: failoverFault.incidentId,
                },
              },
            ],
            new Map([[replacement.workbenchId, this.mustWorkbench(replacement.workbenchId).snapshot()]])
          );
          return receipt;
        }
      }

      // 7. Contained non-committed terminal state (ROLLED_BACK or FAILED_CONTAINED).
      return this.finalizeContainedFailure({
        req,
        fp,
        stateHistory,
        retriedAfterInterruption,
        workbenchId: targetWbId,
        failoverFromWorkbenchId: null,
        failoverAttempted: false,
        rejectionReason: primaryOutcome.reason,
        failureClass: primaryOutcome.failureClass,
        faultIncidentId: primaryOutcome.incidentId,
        terminalState: primaryOutcome.terminalState,
      });
    } catch (unexpected) {
      // Absolute outer safety net: even an unforeseen runtime error is caught, classified, and contained.
      const msg = unexpected instanceof Error ? unexpected.message : String(unexpected);
      const fault = this.createFaultRecord({
        domain: "EXECUTION",
        failureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
        recoverable: true,
        workbenchId: null,
        principalId: req.principalId,
        idempotencyKey: req.idempotencyKey,
        quarantineAction: "NONE",
        failoverWorkbenchId: null,
        message: "outer containment caught unexpected error: " + msg,
        detail: {},
      });
      stateHistory.push("FAILED_CONTAINED");
      const receipt = this.buildReceipt({
        idempotencyKey: req.idempotencyKey,
        intentSha256: fp,
        principalId: req.principalId,
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        phaseLabel: req.phaseLabel,
        terminalState: "FAILED_CONTAINED",
        stateHistory,
        workbenchId: null,
        failoverFromWorkbenchId: null,
        failoverAttempted: false,
        failoverSucceeded: false,
        replayed: false,
        retriedAfterInterruption,
        rejectionReason: "CONTAINED_OUTER_EXCEPTION",
        failureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
        faultIncidentId: fault.incidentId,
        verifiedBitExact: false,
        committed: false,
        experienceAdmitted: false,
        committedCostUnits: 0,
        computeCostMs: 0,
        selectedStrategyId: null,
        selectionSource: null,
        outputSha256: null,
        innerReceiptSha256: null,
      });
      this.recordIdempotencyAndFinalizeJournal(req, fp, receipt);
      return receipt;
    }
  }

  private findHealthyWorkbenchFor(
    familyId: CpuFamilyId,
    size: number,
    scope: readonly string[] | null
  ): string | null {
    for (const [wbId, rec] of this.workbenchRecords.entries()) {
      if (rec.status !== "ACTIVE") continue;
      if (scope !== null && !scope.includes(wbId)) continue;
      const wb = this.workbenches.get(wbId);
      if (wb && wb.ownsFamily(familyId, size)) {
        return wbId;
      }
    }
    return null;
  }

  private evaluateFailoverSafety(
    pRec: ProtocolPrincipalRecord,
    failedWbId: string
  ): { readonly safe: true } | { readonly safe: false; readonly failureClass: FailureClass; readonly reason: string } {
    if (pRec.principal.tenantId !== this.tenantId || !hasPermission(pRec.principal, "execute")) {
      return {
        safe: false,
        failureClass: "PROVISIONING_POLICY_DENIED",
        reason: "FAILOVER_REFUSED_RBAC_DENIED",
      };
    }
    if (this.maxFailoverAttempts <= 0) {
      return {
        safe: false,
        failureClass: "PROVISIONING_POLICY_DENIED",
        reason: "FAILOVER_REFUSED_LIMIT_ZERO",
      };
    }
    const remainingTenantBudget = round6(this.tenantBudgetCostUnits - this.tenantCommittedCostUnits);
    if (remainingTenantBudget <= 0) {
      return {
        safe: false,
        failureClass: "EXECUTION_BUDGET_EXHAUSTED",
        reason: "FAILOVER_REFUSED_TENANT_BUDGET_EXHAUSTED",
      };
    }
    if (pRec.workbenchScope !== null && !pRec.workbenchScope.includes(failedWbId)) {
      return {
        safe: false,
        failureClass: "PROVISIONING_POLICY_DENIED",
        reason: "FAILOVER_REFUSED_OUT_OF_SCOPE",
      };
    }
    return { safe: true };
  }

  private provisionWorkbenchContained(
    req: ContainedIntentRequest,
    _fp: string,
    pRec: ProtocolPrincipalRecord,
    injectThrow: boolean,
    replacingWbId: string | null = null
  ):
    | { readonly ok: true; readonly workbenchId: string }
    | { readonly ok: false; readonly failureClass: FailureClass; readonly reason: string; readonly incidentId: string } {
    void _fp;
    try {
      const domain = domainForFamily(req.familyId);
      const remainingTenantBudget = round6(this.tenantBudgetCostUnits - this.tenantCommittedCostUnits);
      if (remainingTenantBudget <= 0) {
        const fault = this.createFaultRecord({
          domain: "PROVISIONING",
          failureClass: "EXECUTION_BUDGET_EXHAUSTED",
          recoverable: true,
          workbenchId: replacingWbId,
          principalId: pRec.principal.principalId,
          idempotencyKey: req.idempotencyKey,
          quarantineAction: "NONE",
          failoverWorkbenchId: null,
          message: "tenant budget exhausted during workbench provisioning",
          detail: { remainingTenantBudget },
        });
        this.commitState(
          [
            {
              eventType: "FAULT_CONTAINED",
              tenantId: this.tenantId,
              principalId: pRec.principal.principalId,
              idempotencyKey: req.idempotencyKey,
              failureClass: "EXECUTION_BUDGET_EXHAUSTED",
              outcome: "PROVISIONING_BUDGET_EXHAUSTED",
              detail: { incidentId: fault.incidentId },
            },
          ],
          new Map()
        );
        return {
          ok: false,
          failureClass: "EXECUTION_BUDGET_EXHAUSTED",
          reason: "PROVISIONING_TENANT_BUDGET_EXHAUSTED",
          incidentId: fault.incidentId,
        };
      }

      if (injectThrow) {
        throw new Error("INJECTED_PROVISIONING_EXCEPTION: runtime failure while provisioning domain " + domain.domainId);
      }

      const seq = (this.nextWorkbenchSequence.get(domain.domainId) ?? 0) + 1;
      const workbenchId = "wb-" + domain.domainId + "-" + String(seq).padStart(2, "0");
      const families = domain.defaultFamilies.some((f) => f.familyId === req.familyId && f.size === req.size)
        ? domain.defaultFamilies.map((f) => ({ ...f }))
        : [...domain.defaultFamilies.map((f) => ({ ...f })), { familyId: req.familyId, size: req.size }];

      const spec: WorkbenchSpec = deepFreeze({
        workbenchId,
        tenantId: this.tenantId,
        specialization: domain.specialization,
        families,
        experienceCapacity: this.defaultExperienceCapacity,
        budgetCostUnits: Math.min(this.defaultBudgetCostUnits, remainingTenantBudget),
      });

      const wb = new SpecializedWorkbench(spec);
      const record: ProtocolWorkbenchRecord = deepFreeze({
        workbenchId,
        tenantId: this.tenantId,
        domainId: domain.domainId,
        specialization: domain.specialization,
        spec,
        status: "ACTIVE",
        createdAtIso: new Date().toISOString(),
        consecutiveFaults: 0,
        totalFaults: 0,
        quarantineReason: null,
        quarantinedByFailureClass: null,
        quarantinedAtIso: null,
        replacedByWorkbenchId: null,
        recoveredAtIso: null,
        recoveredByPrincipalId: null,
      });

      this.nextWorkbenchSequence.set(domain.domainId, seq);
      this.workbenches.set(workbenchId, wb);
      this.workbenchRecords.set(workbenchId, record);

      this.commitState(
        [
          {
            eventType: "WORKBENCH_PROVISIONED",
            tenantId: this.tenantId,
            workbenchId,
            principalId: pRec.principal.principalId,
            idempotencyKey: req.idempotencyKey,
            outcome: "PROVISIONED",
            detail: { domainId: domain.domainId, replacingWbId },
          },
        ],
        new Map([[workbenchId, wb.snapshot()]])
      );

      return { ok: true, workbenchId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const fault = this.createFaultRecord({
        domain: "PROVISIONING",
        failureClass: "PROVISIONING_UNEXPECTED_EXCEPTION",
        recoverable: true,
        workbenchId: replacingWbId,
        principalId: pRec.principal.principalId,
        idempotencyKey: req.idempotencyKey,
        quarantineAction: "NONE",
        failoverWorkbenchId: null,
        message: msg,
        detail: { familyId: req.familyId, replacingWbId },
      });
      this.commitState(
        [
          {
            eventType: "FAULT_CONTAINED",
            tenantId: this.tenantId,
            workbenchId: replacingWbId,
            principalId: pRec.principal.principalId,
            idempotencyKey: req.idempotencyKey,
            failureClass: "PROVISIONING_UNEXPECTED_EXCEPTION",
            outcome: "CONTAINED_PROVISIONING_EXCEPTION",
            detail: { incidentId: fault.incidentId },
          },
        ],
        new Map()
      );
      return {
        ok: false,
        failureClass: "PROVISIONING_UNEXPECTED_EXCEPTION",
        reason: "CONTAINED_PROVISIONING_EXCEPTION",
        incidentId: fault.incidentId,
      };
    }
  }

  private executeOnWorkbenchContained(
    workbenchId: string,
    req: ContainedIntentRequest,
    _fp: string,
    faultMode: NonNullable<ContainedIntentRequest["protocolFault"]>
  ):
    | {
        readonly kind: "COMMITTED";
        readonly experienceAdmitted: boolean;
        readonly committedCostUnits: number;
        readonly computeCostMs: number;
        readonly selectedStrategyId: string | null;
        readonly selectionSource: string | null;
        readonly outputSha256: string | null;
        readonly innerReceiptSha256: string;
      }
    | {
        readonly kind: "FAULTED";
        readonly domain: FailureDomain;
        readonly failureClass: FailureClass;
        readonly reason: string;
        readonly incidentId: string;
        readonly terminalState: "ROLLED_BACK" | "FAILED_CONTAINED";
        readonly quarantined: boolean;
        readonly allowFailover: boolean;
      } {
    void _fp;
    const wb = this.mustWorkbench(workbenchId);
    const preSnap = wb.snapshot();

    try {
      if (faultMode === "EXECUTION_UNEXPECTED_THROW") {
        throw new Error("INJECTED_EXECUTION_EXCEPTION: unexpected runtime crash inside workbench " + workbenchId);
      }

      const mappedFault: FaultInjection =
        faultMode === "EXECUTION_VERIFICATION_MISMATCH"
          ? "OUTPUT_CORRUPTION"
          : faultMode === "EXECUTION_BUDGET_EXHAUSTED"
            ? "BUDGET_EXHAUSTION"
            : "NONE";

      const txReq: TransactionRequest = {
        idempotencyKey: req.idempotencyKey,
        workbenchId,
        principalId: req.principalId,
        familyId: req.familyId,
        size: req.size,
        seed: req.seed,
        phaseLabel: req.phaseLabel,
        mode: req.mode ?? "NORMAL",
        experienceEnabled: req.experienceEnabled ?? true,
        faultInjection: mappedFault,
      };

      const txId = wb.nextTransactionId();
      const { receipt: inner } = wb.executeTransaction(txId, txReq, this.repeats);

      if (inner.status !== "COMMITTED" || !inner.transactionVerified || inner.oracleBitExact !== true) {
        // Restore pre-transaction snapshot so rolled-back work admits 0 experience and 0 charges.
        const restored = SpecializedWorkbench.restore(preSnap);
        if (restored.ok) {
          this.workbenches.set(workbenchId, restored.workbench);
        }

        const isBudget = inner.reason === "ROLLBACK_BUDGET_EXHAUSTED";
        const failureClass: FailureClass = isBudget
          ? "EXECUTION_BUDGET_EXHAUSTED"
          : "EXECUTION_VERIFICATION_MISMATCH";

        const rec = this.mustWorkbenchRecord(workbenchId);
        const nextConsecutive = isBudget ? rec.consecutiveFaults : rec.consecutiveFaults + 1;
        const shouldQuarantine = !isBudget && nextConsecutive >= this.mismatchQuarantineThreshold;

        const updatedRec: ProtocolWorkbenchRecord = deepFreeze({
          ...rec,
          consecutiveFaults: nextConsecutive,
          totalFaults: rec.totalFaults + 1,
          status: shouldQuarantine ? "QUARANTINED" : rec.status,
          quarantineReason: shouldQuarantine ? "verification mismatch threshold reached" : rec.quarantineReason,
          quarantinedByFailureClass: shouldQuarantine ? failureClass : rec.quarantinedByFailureClass,
          quarantinedAtIso: shouldQuarantine ? new Date().toISOString() : rec.quarantinedAtIso,
        });
        this.workbenchRecords.set(workbenchId, updatedRec);

        const fault = this.createFaultRecord({
          domain: "EXECUTION",
          failureClass,
          recoverable: true,
          workbenchId,
          principalId: req.principalId,
          idempotencyKey: req.idempotencyKey,
          quarantineAction: shouldQuarantine ? "QUARANTINED" : "NONE",
          failoverWorkbenchId: null,
          message: "workbench transaction rolled back: " + String(inner.reason),
          detail: { consecutiveFaults: nextConsecutive, threshold: this.mismatchQuarantineThreshold },
        });

        const events: LedgerAppendSpec[] = [
          {
            eventType: "INTENT_ROLLED_BACK",
            tenantId: this.tenantId,
            workbenchId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            failureClass,
            outcome: String(inner.reason),
            detail: { incidentId: fault.incidentId },
          },
        ];
        if (shouldQuarantine) {
          events.push({
            eventType: "WORKBENCH_QUARANTINED",
            tenantId: this.tenantId,
            workbenchId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            failureClass,
            outcome: "QUARANTINED",
            detail: { incidentId: fault.incidentId },
          });
        }
        this.commitState(events, new Map([[workbenchId, this.mustWorkbench(workbenchId).snapshot()]]));

        return {
          kind: "FAULTED",
          domain: "EXECUTION",
          failureClass,
          reason: String(inner.reason ?? "ROLLBACK"),
          incidentId: fault.incidentId,
          terminalState: "ROLLED_BACK",
          quarantined: shouldQuarantine,
          allowFailover: shouldQuarantine,
        };
      }

      // Check tenant-level budget ceiling BEFORE committing persistence.
      const projectedTenantCost = round6(this.tenantCommittedCostUnits + inner.chargedCostAtConfiguredRate);
      if (projectedTenantCost > this.tenantBudgetCostUnits) {
        const restored = SpecializedWorkbench.restore(preSnap);
        if (restored.ok) {
          this.workbenches.set(workbenchId, restored.workbench);
        }
        const fault = this.createFaultRecord({
          domain: "EXECUTION",
          failureClass: "EXECUTION_BUDGET_EXHAUSTED",
          recoverable: true,
          workbenchId,
          principalId: req.principalId,
          idempotencyKey: req.idempotencyKey,
          quarantineAction: "NONE",
          failoverWorkbenchId: null,
          message: "tenant budget ceiling exceeded; transaction rolled back with zero charge",
          detail: { projectedTenantCost, tenantBudgetCostUnits: this.tenantBudgetCostUnits },
        });
        this.commitState(
          [
            {
              eventType: "INTENT_ROLLED_BACK",
              tenantId: this.tenantId,
              workbenchId,
              principalId: req.principalId,
              idempotencyKey: req.idempotencyKey,
              failureClass: "EXECUTION_BUDGET_EXHAUSTED",
              outcome: "ROLLBACK_TENANT_BUDGET_EXHAUSTED",
              detail: { incidentId: fault.incidentId },
            },
          ],
          new Map([[workbenchId, this.mustWorkbench(workbenchId).snapshot()]])
        );
        return {
          kind: "FAULTED",
          domain: "EXECUTION",
          failureClass: "EXECUTION_BUDGET_EXHAUSTED",
          reason: "ROLLBACK_TENANT_BUDGET_EXHAUSTED",
          incidentId: fault.incidentId,
          terminalState: "ROLLED_BACK",
          quarantined: false,
          allowFailover: false,
        };
      }

      // Simulate persistence write failure during atomic commit if requested.
      if (faultMode === "PERSISTENCE_WRITE_ERROR") {
        try {
          this.commitState(
            [
              {
                eventType: "INTENT_COMMITTED",
                tenantId: this.tenantId,
                workbenchId,
                principalId: req.principalId,
                idempotencyKey: req.idempotencyKey,
                outcome: "SIMULATED_WRITE_ERROR",
              },
            ],
            new Map([[workbenchId, wb.snapshot()]]),
            "METADATA_RENAME"
          );
        } catch (persistErr) {
          // Restore pre-transaction Workbench snapshot so 0 experience and 0 charges leak!
          const restored = SpecializedWorkbench.restore(preSnap);
          if (restored.ok) {
            this.workbenches.set(workbenchId, restored.workbench);
          }
          const msg = persistErr instanceof Error ? persistErr.message : String(persistErr);
          const rec = this.mustWorkbenchRecord(workbenchId);
          this.workbenchRecords.set(
            workbenchId,
            deepFreeze({
              ...rec,
              consecutiveFaults: rec.consecutiveFaults + 1,
              totalFaults: rec.totalFaults + 1,
              status: "QUARANTINED",
              quarantineReason: "persistence write failure during commit",
              quarantinedByFailureClass: "PERSISTENCE_WRITE_FAILURE",
              quarantinedAtIso: new Date().toISOString(),
            })
          );
          const fault = this.createFaultRecord({
            domain: "PERSISTENCE",
            failureClass: "PERSISTENCE_WRITE_FAILURE",
            recoverable: true,
            workbenchId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            quarantineAction: "QUARANTINED",
            failoverWorkbenchId: null,
            message: msg,
            detail: { rolledBackToCommittedEpoch: this.store.getCommittedMetadata()?.committedEpoch ?? 0 },
          });
          // Persist the fault & quarantine cleanly on a healthy write path.
          this.commitState(
            [
              {
                eventType: "WORKBENCH_QUARANTINED",
                tenantId: this.tenantId,
                workbenchId,
                principalId: req.principalId,
                idempotencyKey: req.idempotencyKey,
                failureClass: "PERSISTENCE_WRITE_FAILURE",
                outcome: "QUARANTINED_AFTER_PERSISTENCE_FAILURE",
                detail: { incidentId: fault.incidentId },
              },
            ],
            new Map([[workbenchId, this.mustWorkbench(workbenchId).snapshot()]])
          );
          return {
            kind: "FAULTED",
            domain: "PERSISTENCE",
            failureClass: "PERSISTENCE_WRITE_FAILURE",
            reason: "CONTAINED_PERSISTENCE_WRITE_FAILURE",
            incidentId: fault.incidentId,
            terminalState: "FAILED_CONTAINED",
            quarantined: true,
            allowFailover: false,
          };
        }
      }

      // Healthy verified commit: update tenant committed cost and reset consecutive faults.
      this.tenantCommittedCostUnits = projectedTenantCost;
      const rec = this.mustWorkbenchRecord(workbenchId);
      if (rec.consecutiveFaults > 0) {
        this.workbenchRecords.set(workbenchId, deepFreeze({ ...rec, consecutiveFaults: 0 }));
      }

      return {
        kind: "COMMITTED",
        experienceAdmitted: inner.committedExperienceRecordSha256 !== null,
        committedCostUnits: inner.chargedCostAtConfiguredRate,
        computeCostMs: inner.totalComputeCostCpuMs,
        selectedStrategyId: inner.deliveredStrategyId,
        selectionSource: inner.selectionSource,
        outputSha256: inner.deliveredOutputSha256,
        innerReceiptSha256: inner.receiptSha256,
      };
    } catch (err) {
      // Unexpected execution exception: restore preSnap, quarantine immediately, allow safe failover!
      const restored = SpecializedWorkbench.restore(preSnap);
      if (restored.ok) {
        this.workbenches.set(workbenchId, restored.workbench);
      }
      const msg = err instanceof Error ? err.message : String(err);
      const rec = this.mustWorkbenchRecord(workbenchId);
      this.workbenchRecords.set(
        workbenchId,
        deepFreeze({
          ...rec,
          consecutiveFaults: rec.consecutiveFaults + 1,
          totalFaults: rec.totalFaults + 1,
          status: "QUARANTINED",
          quarantineReason: "unexpected execution exception",
          quarantinedByFailureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
          quarantinedAtIso: new Date().toISOString(),
        })
      );
      const fault = this.createFaultRecord({
        domain: "EXECUTION",
        failureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
        recoverable: true,
        workbenchId,
        principalId: req.principalId,
        idempotencyKey: req.idempotencyKey,
        quarantineAction: "QUARANTINED",
        failoverWorkbenchId: null,
        message: msg,
        detail: { immediateQuarantine: true },
      });
      this.commitState(
        [
          {
            eventType: "WORKBENCH_QUARANTINED",
            tenantId: this.tenantId,
            workbenchId,
            principalId: req.principalId,
            idempotencyKey: req.idempotencyKey,
            failureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
            outcome: "QUARANTINED_UNEXPECTED_EXCEPTION",
            detail: { incidentId: fault.incidentId },
          },
        ],
        new Map([[workbenchId, this.mustWorkbench(workbenchId).snapshot()]])
      );

      return {
        kind: "FAULTED",
        domain: "EXECUTION",
        failureClass: "EXECUTION_UNEXPECTED_EXCEPTION",
        reason: "CONTAINED_EXECUTION_EXCEPTION",
        incidentId: fault.incidentId,
        terminalState: "FAILED_CONTAINED",
        quarantined: true,
        allowFailover: true,
      };
    }
  }

  private containPolicyDenial(
    req: ContainedIntentRequest,
    fp: string,
    stateHistory: IntentLifecycleState[],
    retriedAfterInterruption: boolean,
    reason: string
  ): ContainedTransactionReceipt {
    const fault = this.createFaultRecord({
      domain: "PROVISIONING",
      failureClass: "PROVISIONING_POLICY_DENIED",
      recoverable: false,
      workbenchId: null,
      principalId: req.principalId,
      idempotencyKey: req.idempotencyKey,
      quarantineAction: "NONE",
      failoverWorkbenchId: null,
      message: "intent denied by oversight policy: " + reason,
      detail: {},
    });
    stateHistory.push("FAILED_CONTAINED");
    const receipt = this.buildReceipt({
      idempotencyKey: req.idempotencyKey,
      intentSha256: fp,
      principalId: req.principalId,
      familyId: req.familyId,
      size: req.size,
      seed: req.seed,
      phaseLabel: req.phaseLabel,
      terminalState: "FAILED_CONTAINED",
      stateHistory,
      workbenchId: null,
      failoverFromWorkbenchId: null,
      failoverAttempted: false,
      failoverSucceeded: false,
      replayed: false,
      retriedAfterInterruption,
      rejectionReason: reason,
      failureClass: "PROVISIONING_POLICY_DENIED",
      faultIncidentId: fault.incidentId,
      verifiedBitExact: false,
      committed: false,
      experienceAdmitted: false,
      committedCostUnits: 0,
      computeCostMs: 0,
      selectedStrategyId: null,
      selectionSource: null,
      outputSha256: null,
      innerReceiptSha256: null,
    });
    this.idempotencyRecords.set(req.idempotencyKey, {
      idempotencyKey: req.idempotencyKey,
      intentSha256: fp,
      state: "FAILED_CONTAINED",
      receipt,
      attemptCount: (this.idempotencyRecords.get(req.idempotencyKey)?.attemptCount ?? 0) + 1,
    });
    this.commitState(
      [
        {
          eventType: "INTENT_FAILED_CONTAINED",
          tenantId: this.tenantId,
          principalId: req.principalId,
          idempotencyKey: req.idempotencyKey,
          failureClass: "PROVISIONING_POLICY_DENIED",
          outcome: reason,
          detail: { incidentId: fault.incidentId },
        },
      ],
      new Map()
    );
    return receipt;
  }

  private finalizeContainedFailure(input: {
    readonly req: ContainedIntentRequest;
    readonly fp: string;
    readonly stateHistory: IntentLifecycleState[];
    readonly retriedAfterInterruption: boolean;
    readonly workbenchId: string | null;
    readonly failoverFromWorkbenchId: string | null;
    readonly failoverAttempted: boolean;
    readonly rejectionReason: string;
    readonly failureClass: FailureClass;
    readonly faultIncidentId: string;
    readonly terminalState: "ROLLED_BACK" | "FAILED_CONTAINED";
  }): ContainedTransactionReceipt {
    const history = [...input.stateHistory, input.terminalState];
    const receipt = this.buildReceipt({
      idempotencyKey: input.req.idempotencyKey,
      intentSha256: input.fp,
      principalId: input.req.principalId,
      familyId: input.req.familyId,
      size: input.req.size,
      seed: input.req.seed,
      phaseLabel: input.req.phaseLabel,
      terminalState: input.terminalState,
      stateHistory: history,
      workbenchId: input.workbenchId,
      failoverFromWorkbenchId: input.failoverFromWorkbenchId,
      failoverAttempted: input.failoverAttempted,
      failoverSucceeded: false,
      replayed: false,
      retriedAfterInterruption: input.retriedAfterInterruption,
      rejectionReason: input.rejectionReason,
      failureClass: input.failureClass,
      faultIncidentId: input.faultIncidentId,
      verifiedBitExact: false,
      committed: false,
      experienceAdmitted: false,
      committedCostUnits: 0,
      computeCostMs: 0,
      selectedStrategyId: null,
      selectionSource: null,
      outputSha256: null,
      innerReceiptSha256: null,
    });
    this.recordIdempotencyAndFinalizeJournal(input.req, input.fp, receipt);
    this.commitState(
      [
        {
          eventType:
            input.terminalState === "ROLLED_BACK" ? "INTENT_ROLLED_BACK" : "INTENT_FAILED_CONTAINED",
          tenantId: this.tenantId,
          workbenchId: input.workbenchId,
          principalId: input.req.principalId,
          idempotencyKey: input.req.idempotencyKey,
          failureClass: input.failureClass,
          outcome: input.rejectionReason,
          detail: {
            incidentId: input.faultIncidentId,
            receiptSha256: receipt.receiptSha256,
            committedCostUnits: 0,
            experienceAdmitted: false,
          },
        },
      ],
      new Map()
    );
    return receipt;
  }

  private recordIdempotencyAndFinalizeJournal(
    req: ContainedIntentRequest,
    fp: string,
    receipt: ContainedTransactionReceipt
  ): void {
    const prior = this.idempotencyRecords.get(req.idempotencyKey);
    this.idempotencyRecords.set(req.idempotencyKey, {
      idempotencyKey: req.idempotencyKey,
      intentSha256: fp,
      state: receipt.terminalState,
      receipt,
      attemptCount: (prior?.attemptCount ?? 0) + 1,
    });
    this.store.appendIntentJournal({
      action: "FINALIZED",
      idempotencyKey: req.idempotencyKey,
      intentSha256: fp,
      tenantId: this.tenantId,
      principalId: req.principalId,
      familyId: req.familyId,
      size: req.size,
      seed: req.seed,
      phaseLabel: req.phaseLabel,
      terminalState: receipt.terminalState,
      receiptSha256: receipt.receiptSha256,
    });
  }

  private buildReceipt(
    fields: Omit<ContainedTransactionReceiptPayload, "contract" | "receiptId" | "tenantId" | "substrate">
  ): ContainedTransactionReceipt {
    const receiptId = this.workspaceId + "-rcpt-" + String(this.nextReceiptSequence).padStart(5, "0");
    this.nextReceiptSequence += 1;
    return sealContainedReceipt({
      contract: UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
      receiptId,
      tenantId: this.tenantId,
      substrate: "CPU_LIVE",
      ...fields,
    });
  }

  private createFaultRecord(
    fields: Omit<FaultRecordPayload, "incidentId" | "timestampIso" | "tenantId">
  ): FaultRecord {
    const incidentId = this.workspaceId + "-inc-" + String(this.nextIncidentSequence).padStart(5, "0");
    this.nextIncidentSequence += 1;
    const record = sealFaultRecord({
      incidentId,
      timestampIso: new Date().toISOString(),
      tenantId: this.tenantId,
      ...fields,
    });
    this.faultIncidents.push(record);
    return record;
  }

  private mustWorkbench(workbenchId: string): SpecializedWorkbench {
    const wb = this.workbenches.get(workbenchId);
    if (!wb) {
      throw new Error("missing workbench runtime: " + workbenchId);
    }
    return wb;
  }

  private mustWorkbenchRecord(workbenchId: string): ProtocolWorkbenchRecord {
    const rec = this.workbenchRecords.get(workbenchId);
    if (!rec) {
      throw new Error("missing workbench record: " + workbenchId);
    }
    return rec;
  }

  private buildMetadataWithoutEpoch(): Omit<
    PersistedMetadataPayload,
    "schema" | "committedEpoch" | "ledgerLength" | "ledgerHeadSha256" | "snapshotSeals"
  > {
    const seqObj: Record<string, number> = {};
    for (const [k, v] of this.nextWorkbenchSequence.entries()) {
      seqObj[k] = v;
    }
    return {
      workspaceId: this.workspaceId,
      tenantId: this.tenantId,
      repeats: this.repeats,
      defaultBudgetCostUnits: this.defaultBudgetCostUnits,
      defaultExperienceCapacity: this.defaultExperienceCapacity,
      tenantBudgetCostUnits: this.tenantBudgetCostUnits,
      tenantCommittedCostUnits: this.tenantCommittedCostUnits,
      maxFailoverAttempts: this.maxFailoverAttempts,
      mismatchQuarantineThreshold: this.mismatchQuarantineThreshold,
      nextWorkbenchSequence: seqObj,
      nextReceiptSequence: this.nextReceiptSequence,
      nextIncidentSequence: this.nextIncidentSequence,
      unverifiedAdmissions: this.unverifiedAdmissions,
      nonCommittedChargeMs: this.nonCommittedChargeMs,
      workbenches: Array.from(this.workbenchRecords.values()),
      principals: Array.from(this.principals.values()),
      idempotencyRecords: Array.from(this.idempotencyRecords.values()),
      faultIncidents: this.faultIncidents.slice(),
    };
  }

  private commitState(
    events: readonly LedgerAppendSpec[],
    updatedSnapshots: ReadonlyMap<string, WorkbenchStateSnapshot>,
    faultStep: PersistenceFaultStep = "NONE"
  ): void {
    this.store.commitEpoch({
      events,
      updatedSnapshots,
      metadataWithoutEpoch: this.buildMetadataWithoutEpoch(),
      faultStep,
    });
  }

  computePortfolioMetrics(): PortfolioMetricSummary {
    const rows: WorkbenchPortfolioRow[] = [];
    let sumOutcomes = 0;
    let sumComputeMs = 0;
    let sumCostUnits = 0;

    for (const [wbId, rec] of this.workbenchRecords.entries()) {
      const wb = this.mustWorkbench(wbId);
      const receipts = wb.listCommittedReceipts();
      const wbOutcomes = receipts.reduce((acc, r) => acc + r.verifiedUsefulOutcomes, 0);
      const wbComputeMs = round3(receipts.reduce((acc, r) => acc + r.totalComputeCostCpuMs, 0));
      const wbCostUnits = round6(receipts.reduce((acc, r) => acc + r.chargedCostAtConfiguredRate, 0));
      const wbRate = wbComputeMs > 0 ? round6((wbOutcomes / wbComputeMs) * 1000) : 0;

      sumOutcomes += wbOutcomes;
      sumComputeMs = round3(sumComputeMs + wbComputeMs);
      sumCostUnits = round6(sumCostUnits + wbCostUnits);

      rows.push(
        deepFreeze({
          workbenchId: wbId,
          domainId: rec.domainId,
          status: rec.status,
          verifiedUsefulOutcomes: wbOutcomes,
          totalComputeCostMs: wbComputeMs,
          totalCommittedCostUnits: wbCostUnits,
          outcomesPerComputeSecond: wbRate,
          experienceRecordCount: wb.experienceRecordCount(),
          totalFaults: rec.totalFaults,
        })
      );
    }

    const portfolioRate = sumComputeMs > 0 ? round6((sumOutcomes / sumComputeMs) * 1000) : 0;
    const costReconciled = Math.abs(sumCostUnits - this.tenantCommittedCostUnits) < 1e-5;

    return deepFreeze({
      contract: UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
      tenantId: this.tenantId,
      metricDefinition: "Verified useful outcomes / Total compute cost",
      substrate: "CPU_LIVE",
      portfolioVerifiedUsefulOutcomes: sumOutcomes,
      portfolioTotalComputeCostMs: sumComputeMs,
      portfolioTotalCommittedCostUnits: sumCostUnits,
      portfolioOutcomesPerComputeSecond: portfolioRate,
      sumWorkbenchVerifiedOutcomes: sumOutcomes,
      sumWorkbenchComputeCostMs: sumComputeMs,
      reconciled: costReconciled && this.unverifiedAdmissions === 0 && this.nonCommittedChargeMs === 0,
      unverifiedAdmissions: this.unverifiedAdmissions,
      nonCommittedChargeMs: this.nonCommittedChargeMs,
      workbenches: rows,
    });
  }

  buildEvidenceBundle(): ProtocolEvidenceBundle {
    const meta = this.store.getCommittedMetadata();
    const portfolio = this.computePortfolioMetrics();
    const counts: Record<string, number> = {};
    for (const f of this.faultIncidents) {
      counts[f.failureClass] = (counts[f.failureClass] ?? 0) + 1;
    }

    const payload: ProtocolEvidenceBundlePayload = {
      schema: PROTOCOL_EVIDENCE_SCHEMA,
      contract: UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
      workspaceId: this.workspaceId,
      tenantId: this.tenantId,
      boundaryStrip: BOUNDARY_STRIP,
      truthBoundaries: TRUTH_BOUNDARIES,
      noAchievedSavingsClaim: NO_ACHIEVED_SAVINGS_CLAIM,
      committedEpoch: meta?.committedEpoch ?? 0,
      ledgerLength: this.store.getLedgerEntries().length,
      ledgerHeadSha256: this.store.getLedgerHead(),
      metadataSha256: meta?.metadataSha256 ?? "0".repeat(64),
      totalFaultsContained: this.faultIncidents.length,
      faultCountsByClass: counts,
      portfolioMetrics: portfolio,
      honestScopeLimits: HONEST_SCOPE_LIMITS,
    };

    return deepFreeze({
      ...payload,
      evidenceSha256: hashOf(payload),
    });
  }
}
