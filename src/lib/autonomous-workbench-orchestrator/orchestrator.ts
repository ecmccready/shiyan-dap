/**
 * M182 - Autonomous Multi-Workbench Orchestrator (aethel.autonomous-workbench-orchestrator/1).
 *
 * Workspace A autonomous orchestration plane on top of M181 WorkspaceAController and M180 CPU_LIVE
 * execution primitives:
 *   - Intent-driven routing and on-demand specialized Workbench provisioning
 *   - Durable append-only hash-chained on-disk JSONL ledger + per-Workbench snapshot files
 *   - True crash-recovery replay from disk with tamper detection and post-crash idempotency
 *   - Autonomous circuit-breaker fault quarantine, isolated failover provisioning, and audited recovery
 *   - Portfolio & per-Workbench Verified useful outcomes / Total compute cost reconciliation
 *   - Sealed SHA-256 executive evidence bundle
 */
import { canonicalJson, deepFreeze, hashOf, round3, round6 } from "../autonomous-optimization-proof/contract";
import {
  WORKSPACE_SNAPSHOT_SCHEMA,
  WorkspaceAController,
  requestFingerprint,
  sealReceipt,
  type IsolationReport,
  type Principal,
  type RejectionReason,
  type TransactionReceipt,
  type WorkbenchSpec,
  type WorkbenchStateSnapshot,
} from "../multi-workbench-transaction";
import {
  AUTONOMOUS_ORCHESTRATOR_CONTRACT,
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  HONEST_SCOPE_LIMITS,
  NO_ACHIEVED_SAVINGS_CLAIM,
  ORCHESTRATOR_EVIDENCE_SCHEMA,
  ORCHESTRATOR_META_SCHEMA,
  ROLE_PERMISSIONS,
  TRUTH_BOUNDARIES,
  domainForFamily,
  type DurableLedgerEntry,
  type OrchestrationDecision,
  type OrchestratorFamilyComparison,
  type OrchestratorRejectionReason,
  type PortfolioMetrics,
  type RecoveryResult,
  type RoutingAction,
  type WorkbenchPortfolioMetric,
  type WorkbenchRuntimeRecord,
  type WorkloadIntent,
} from "./contract";
import {
  DurableLedgerStore,
  type PersistedIdempotencyBinding,
  type PersistedOrchestratorMetaPayload,
  type PersistedPrincipalRecord,
} from "./durable-ledger";

const DEFAULT_SYSTEM_PROVISIONER_ID = "workspace-a-system-provisioner";

export interface OrchestratorOptions {
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly storageDir: string;
  readonly repeats?: number;
  readonly faultQuarantineThreshold?: number;
  readonly defaultBudgetCostUnits?: number;
  readonly defaultExperienceCapacity?: number;
  readonly systemProvisionerId?: string;
}

export type CrashRecoveryResult =
  | {
      readonly ok: true;
      readonly orchestrator: AutonomousWorkbenchOrchestrator;
      readonly replayedLedgerEntries: number;
      readonly restoredWorkbenchIds: readonly string[];
      readonly ledgerHeadSha256: string;
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly lineNumber?: number;
    };

export function intentFingerprint(intent: WorkloadIntent): string {
  return hashOf({
    principalId: intent.principalId,
    tenantId: intent.tenantId,
    familyId: intent.familyId,
    size: intent.size,
    seed: intent.seed,
    maxCostMs: intent.maxCostMs ?? null,
    experienceEnabled: intent.experienceEnabled ?? true,
    faultInjection: intent.faultInjection ?? "NONE",
  });
}

function sealDecision(body: Omit<OrchestrationDecision, "decisionSha256">): OrchestrationDecision {
  return deepFreeze({ ...body, decisionSha256: hashOf(body) });
}

export function verifyDecisionSeal(decision: OrchestrationDecision): boolean {
  const { decisionSha256, ...body } = decision;
  return hashOf(body) === decisionSha256;
}

export class AutonomousWorkbenchOrchestrator {
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly storageDir: string;
  readonly repeats: number;
  readonly faultQuarantineThreshold: number;
  readonly defaultBudgetCostUnits: number;
  readonly defaultExperienceCapacity: number;
  readonly systemProvisionerId: string;

  private readonly workspace: WorkspaceAController;
  private readonly ledger: DurableLedgerStore;
  private readonly principals = new Map<string, PersistedPrincipalRecord>();
  private readonly workbenchRecords = new Map<string, WorkbenchRuntimeRecord>();
  private readonly idempotencyBindings = new Map<string, PersistedIdempotencyBinding>();
  private readonly nextDomainSequence = new Map<string, number>();

  constructor(
    options: OrchestratorOptions,
    restored?: {
      readonly workspace: WorkspaceAController;
      readonly ledger: DurableLedgerStore;
      readonly principals: readonly PersistedPrincipalRecord[];
      readonly workbenches: readonly WorkbenchRuntimeRecord[];
      readonly idempotencyBindings: readonly PersistedIdempotencyBinding[];
      readonly nextDomainSequence: Readonly<Record<string, number>>;
    }
  ) {
    this.workspaceId = options.workspaceId;
    this.tenantId = options.tenantId;
    this.storageDir = options.storageDir;
    this.repeats = options.repeats ?? 3;
    this.faultQuarantineThreshold = options.faultQuarantineThreshold ?? 2;
    this.defaultBudgetCostUnits = options.defaultBudgetCostUnits ?? 1000;
    this.defaultExperienceCapacity = options.defaultExperienceCapacity ?? 4;
    this.systemProvisionerId = options.systemProvisionerId ?? DEFAULT_SYSTEM_PROVISIONER_ID;

    if (restored) {
      this.workspace = restored.workspace;
      this.ledger = restored.ledger;
      for (const p of restored.principals) {
        this.principals.set(p.principal.principalId, deepFreeze({ ...p }));
      }
      for (const w of restored.workbenches) {
        this.workbenchRecords.set(w.workbenchId, deepFreeze({ ...w }));
      }
      for (const b of restored.idempotencyBindings) {
        this.idempotencyBindings.set(b.idempotencyKey, deepFreeze({ ...b }));
      }
      for (const [domainId, seq] of Object.entries(restored.nextDomainSequence)) {
        this.nextDomainSequence.set(domainId, seq);
      }
    } else {
      this.workspace = new WorkspaceAController({
        workspaceId: this.workspaceId,
        tenantId: this.tenantId,
        repeats: this.repeats,
      });
      this.ledger = new DurableLedgerStore(this.storageDir);
      const sysPrincipal: Principal = {
        principalId: this.systemProvisionerId,
        tenantId: this.tenantId,
        role: "WORKSPACE_OPERATOR",
      };
      this.workspace.registerPrincipal(sysPrincipal, null);
      this.principals.set(sysPrincipal.principalId, deepFreeze({ principal: sysPrincipal, workbenchScope: null }));
      this.ledger.append({
        eventType: "ORCHESTRATOR_INIT",
        tenantId: this.tenantId,
        principalId: this.systemProvisionerId,
        outcome: "INITIALIZED",
        detail: {
          workspaceId: this.workspaceId,
          faultQuarantineThreshold: this.faultQuarantineThreshold,
          defaultBudgetCostUnits: this.defaultBudgetCostUnits,
        },
      });
      this.persistMeta();
    }
  }

  private persistMeta(): string {
    const seqObj: Record<string, number> = {};
    for (const [k, v] of this.nextDomainSequence.entries()) {
      seqObj[k] = v;
    }
    const payload: PersistedOrchestratorMetaPayload = {
      schema: ORCHESTRATOR_META_SCHEMA,
      workspaceId: this.workspaceId,
      tenantId: this.tenantId,
      repeats: this.repeats,
      faultQuarantineThreshold: this.faultQuarantineThreshold,
      defaultBudgetCostUnits: this.defaultBudgetCostUnits,
      defaultExperienceCapacity: this.defaultExperienceCapacity,
      systemProvisionerId: this.systemProvisionerId,
      nextDomainSequence: seqObj,
      principals: [...this.principals.values()],
      workbenches: [...this.workbenchRecords.values()],
      idempotencyBindings: [...this.idempotencyBindings.values()],
      auditSerialized: this.workspace.audit.serialize(),
      spans: this.workspace.observability.list(),
    };
    return this.ledger.writeMeta(payload);
  }

  registerPrincipal(principal: Principal, workbenchScope: readonly string[] | null = null): void {
    const record: PersistedPrincipalRecord = deepFreeze({
      principal: deepFreeze({ ...principal }),
      workbenchScope: workbenchScope ? Object.freeze([...workbenchScope]) : null,
    });
    this.workspace.registerPrincipal(principal, workbenchScope);
    this.principals.set(principal.principalId, record);
    this.ledger.append({
      eventType: "PRINCIPAL_REGISTERED",
      tenantId: principal.tenantId,
      principalId: principal.principalId,
      outcome: "REGISTERED",
      detail: {
        role: principal.role,
        scoped: workbenchScope !== null,
      },
    });
    this.persistMeta();
  }

  listWorkbenchRecords(): readonly WorkbenchRuntimeRecord[] {
    return deepFreeze([...this.workbenchRecords.values()]);
  }

  workbenchRecord(workbenchId: string): WorkbenchRuntimeRecord | null {
    return this.workbenchRecords.get(workbenchId) ?? null;
  }

  listLedgerEntries(): readonly DurableLedgerEntry[] {
    return this.ledger.list();
  }

  ledgerHeadSha256(): string {
    return this.ledger.headSha256();
  }

  isolationReport(): IsolationReport {
    return this.workspace.isolationReport();
  }

  controller(): WorkspaceAController {
    return this.workspace;
  }

  private buildRejectedReceipt(
    intent: WorkloadIntent,
    reason: RejectionReason,
    workbenchId: string | null
  ): TransactionReceipt {
    const req = {
      workbenchId: workbenchId ?? "unassigned",
      principalId: intent.principalId,
      familyId: intent.familyId,
      size: intent.size,
      seed: intent.seed,
      idempotencyKey: intent.idempotencyKey,
      phaseLabel: intent.phaseLabel,
      experienceEnabled: intent.experienceEnabled,
      faultInjection: intent.faultInjection,
    };
    return sealReceipt({
      contract: "aethel.multi-workbench-transaction/1",
      transactionId: "orchestrator-rejected-" + String(this.ledger.length).padStart(4, "0"),
      idempotencyKey: intent.idempotencyKey,
      requestSha256: requestFingerprint(req),
      tenantId: intent.tenantId,
      workbenchId: workbenchId ?? "unassigned",
      principalId: intent.principalId,
      mode: "NORMAL",
      phaseLabel: intent.phaseLabel ?? "",
      substrate: "CPU_LIVE",
      status: "REJECTED",
      reason,
      stagesCompleted: ["PREPARE", "AUTHORIZE"],
      familyId: intent.familyId,
      size: intent.size,
      seed: intent.seed,
      signature: null,
      inputSha256: null,
      selectionSource: null,
      experienceRecordSha256: null,
      strategiesExecuted: [],
      deliveredStrategyId: null,
      deliveredOutputSha256: null,
      referenceSha256: null,
      oracleBitExact: null,
      transactionVerified: false,
      faultInjection: intent.faultInjection ?? "NONE",
      executionCpuMs: 0,
      verificationCpuMs: 0,
      totalComputeCostCpuMs: 0,
      totalComputeCostAtConfiguredRate: 0,
      chargedCostAtConfiguredRate: 0,
      verifiedUsefulOutcomes: 0,
      verifiedUsefulOutcomesPerTotalComputeCost: 0,
      experienceAdmission: "NOT_ATTEMPTED",
      committedExperienceRecordSha256: null,
      experienceHeadBefore: "0".repeat(64),
      experienceHeadAfter: "0".repeat(64),
      committedCostBefore: 0,
      committedCostAfter: 0,
      replayOfReceiptSha256: null,
    });
  }

  private rejectIntent(
    intent: WorkloadIntent,
    intentSha256: string,
    reason: RejectionReason,
    workbenchId: string | null = null
  ): OrchestrationDecision {
    const receipt = this.buildRejectedReceipt(intent, reason, workbenchId);
    const entry = this.ledger.append({
      eventType: "TRANSACTION_REJECTED",
      tenantId: intent.tenantId,
      workbenchId,
      principalId: intent.principalId,
      idempotencyKey: intent.idempotencyKey,
      outcome: reason,
      detail: {
        familyId: intent.familyId,
        size: intent.size,
        cpuExecuted: false,
      },
    });
    this.persistMeta();
    return sealDecision({
      contract: AUTONOMOUS_ORCHESTRATOR_CONTRACT,
      intentSha256,
      tenantId: intent.tenantId,
      principalId: intent.principalId,
      familyId: intent.familyId,
      size: intent.size,
      idempotencyKey: intent.idempotencyKey,
      routingAction: "REJECTED",
      selectedWorkbenchId: workbenchId,
      provisionedNewWorkbench: false,
      failoverFromWorkbenchId: null,
      quarantinedWorkbenchId: null,
      receipt,
      ledgerSequence: entry.sequence,
      ledgerEntrySha256: entry.entrySha256,
    });
  }

  private provisionOnDemand(
    intent: WorkloadIntent,
    replacedWorkbenchId: string | null
  ): { readonly workbenchId: string; readonly snapshotSha256: string } {
    const domain = domainForFamily(intent.familyId);
    const seq = (this.nextDomainSequence.get(domain.domainId) ?? 0) + 1;
    this.nextDomainSequence.set(domain.domainId, seq);

    const workbenchId = "wb-" + domain.domainId + "-" + String(seq).padStart(2, "0");
    const usesDomainDefaults = domain.defaultFamilies.some(
      (f) => f.familyId === intent.familyId && f.size === intent.size
    );
    const families = usesDomainDefaults
      ? domain.defaultFamilies
      : Object.freeze([Object.freeze({ familyId: intent.familyId, size: intent.size })]);

    const budgetCostUnits =
      intent.maxCostMs !== undefined
        ? round6((intent.maxCostMs / 1000) * CONFIGURED_CPU_RATE.costUnitsPerCpuSecond)
        : this.defaultBudgetCostUnits;

    const spec: WorkbenchSpec = {
      workbenchId,
      tenantId: this.tenantId,
      specialization: domain.specialization,
      families,
      experienceCapacity: this.defaultExperienceCapacity,
      budgetCostUnits,
    };

    const prov = this.workspace.provision(this.systemProvisionerId, spec);
    if (!prov.ok) {
      throw new Error("autonomous provisioning failed: " + String(prov.reason));
    }

    const record: WorkbenchRuntimeRecord = deepFreeze({
      workbenchId,
      tenantId: this.tenantId,
      domainId: domain.domainId,
      specialization: domain.specialization,
      healthState: "ACTIVE",
      consecutiveFaults: 0,
      provisionedOrder: this.workbenchRecords.size + 1,
      replacedWorkbenchId,
    });
    this.workbenchRecords.set(workbenchId, record);

    const wb = this.workspace.workbench(workbenchId);
    const snapshotSha256 = this.ledger.writeWorkbenchSnapshot(workbenchId, wb.snapshot());

    this.ledger.append({
      eventType: "WORKBENCH_PROVISIONED",
      tenantId: this.tenantId,
      workbenchId,
      principalId: intent.principalId,
      idempotencyKey: intent.idempotencyKey,
      outcome: "PROVISIONED_ON_DEMAND",
      experienceSnapshotSha256: snapshotSha256,
      detail: {
        domainId: domain.domainId,
        specialization: domain.specialization,
        families: families.map((f) => f.familyId + "|n=" + String(f.size)).join(","),
        budgetCostUnits,
        replacedWorkbenchId,
      },
    });

    if (replacedWorkbenchId !== null) {
      this.ledger.append({
        eventType: "WORKBENCH_FAILOVER",
        tenantId: this.tenantId,
        workbenchId,
        principalId: intent.principalId,
        idempotencyKey: intent.idempotencyKey,
        outcome: "FAILOVER_PROVISIONED",
        experienceSnapshotSha256: snapshotSha256,
        detail: {
          fromWorkbenchId: replacedWorkbenchId,
          toWorkbenchId: workbenchId,
          familyId: intent.familyId,
          size: intent.size,
        },
      });
    }

    return { workbenchId, snapshotSha256 };
  }

  /**
   * Submit a workload intent without specifying a workbenchId.
   * Workspace A enforces RBAC/tenant oversight, checks portfolio-wide idempotency,
   * autonomously routes to a matching healthy Workbench or provisions one on demand,
   * executes via M181 atomic transaction semantics, persists the snapshot + ledger entry,
   * and enforces circuit-breaker quarantine on repeated verification faults.
   */
  submitIntent(intent: WorkloadIntent): OrchestrationDecision {
    const intentSha256 = intentFingerprint(intent);

    // 1. Identity, tenant, RBAC, and input validation with zero CPU work on failure.
    const principalRecord = this.principals.get(intent.principalId);
    if (!principalRecord) {
      return this.rejectIntent(intent, intentSha256, "REJECTED_UNKNOWN_PRINCIPAL");
    }
    if (principalRecord.principal.tenantId !== this.tenantId || intent.tenantId !== this.tenantId) {
      return this.rejectIntent(intent, intentSha256, "REJECTED_TENANT_MISMATCH");
    }
    if (!ROLE_PERMISSIONS[principalRecord.principal.role].includes("execute")) {
      return this.rejectIntent(intent, intentSha256, "REJECTED_PERMISSION_DENIED");
    }
    if (!Number.isInteger(intent.size) || intent.size < 2) {
      return this.rejectIntent(intent, intentSha256, "REJECTED_INVALID_SIZE");
    }
    if (intent.maxCostMs !== undefined && intent.maxCostMs <= 0) {
      return this.rejectIntent(intent, intentSha256, "REJECTED_BUDGET_CAP");
    }

    // 2. Portfolio-wide idempotency check (survives crash-restart).
    const priorBinding = this.idempotencyBindings.get(intent.idempotencyKey);
    if (priorBinding) {
      if (priorBinding.intentSha256 !== intentSha256) {
        return this.rejectIntent(intent, intentSha256, "REJECTED_IDEMPOTENCY_CONFLICT", priorBinding.workbenchId);
      }
      const replayReceipt = this.workspace.submit({
        workbenchId: priorBinding.workbenchId,
        principalId: intent.principalId,
        familyId: intent.familyId,
        size: intent.size,
        seed: intent.seed,
        idempotencyKey: intent.idempotencyKey,
        phaseLabel: intent.phaseLabel,
        experienceEnabled: intent.experienceEnabled,
        faultInjection: intent.faultInjection,
      });
      const wb = this.workspace.workbench(priorBinding.workbenchId);
      const snapshotSha256 = this.ledger.writeWorkbenchSnapshot(priorBinding.workbenchId, wb.snapshot());
      const entry = this.ledger.append({
        eventType: "TRANSACTION_IDEMPOTENT_REPLAY",
        tenantId: this.tenantId,
        workbenchId: priorBinding.workbenchId,
        principalId: intent.principalId,
        idempotencyKey: intent.idempotencyKey,
        outcome: "IDEMPOTENT_REPLAY",
        experienceSnapshotSha256: snapshotSha256,
        detail: {
          replayOfReceiptSha256: replayReceipt.replayOfReceiptSha256,
          reExecuted: false,
          doubleCharged: false,
        },
      });
      this.persistMeta();
      return sealDecision({
        contract: AUTONOMOUS_ORCHESTRATOR_CONTRACT,
        intentSha256,
        tenantId: this.tenantId,
        principalId: intent.principalId,
        familyId: intent.familyId,
        size: intent.size,
        idempotencyKey: intent.idempotencyKey,
        routingAction: "IDEMPOTENT_REPLAY",
        selectedWorkbenchId: priorBinding.workbenchId,
        provisionedNewWorkbench: false,
        failoverFromWorkbenchId: null,
        quarantinedWorkbenchId: null,
        receipt: replayReceipt,
        ledgerSequence: entry.sequence,
        ledgerEntrySha256: entry.entrySha256,
      });
    }

    // 3. Autonomous routing / on-demand provisioning / failover selection.
    const matchingRecords = [...this.workbenchRecords.values()]
      .filter((r) => this.workspace.workbench(r.workbenchId).ownsFamily(intent.familyId, intent.size))
      .sort((a, b) => a.provisionedOrder - b.provisionedOrder);

    const activeMatches = matchingRecords.filter((r) => {
      if (r.healthState !== "ACTIVE") return false;
      if (principalRecord.workbenchScope !== null && !principalRecord.workbenchScope.includes(r.workbenchId)) {
        return false;
      }
      return true;
    });
    const quarantinedMatches = matchingRecords.filter((r) => r.healthState === "QUARANTINED");

    let selectedWorkbenchId: string;
    let routingAction: RoutingAction;
    let provisionedNewWorkbench = false;
    let failoverFromWorkbenchId: string | null = null;

    if (activeMatches.length > 0) {
      selectedWorkbenchId = activeMatches[0].workbenchId;
      if (quarantinedMatches.length > 0) {
        routingAction = "FAILOVER_PEER";
        failoverFromWorkbenchId = quarantinedMatches[quarantinedMatches.length - 1].workbenchId;
      } else {
        routingAction = "ROUTED_EXISTING";
      }
    } else {
      if (principalRecord.workbenchScope !== null) {
        return this.rejectIntent(intent, intentSha256, "REJECTED_WORKBENCH_SCOPE");
      }
      failoverFromWorkbenchId =
        quarantinedMatches.length > 0 ? quarantinedMatches[quarantinedMatches.length - 1].workbenchId : null;
      const provisioned = this.provisionOnDemand(intent, failoverFromWorkbenchId);
      selectedWorkbenchId = provisioned.workbenchId;
      provisionedNewWorkbench = true;
      routingAction = failoverFromWorkbenchId !== null ? "FAILOVER_PROVISIONED" : "PROVISIONED_ON_DEMAND";
    }

    // 4. Execute through M181 atomic transaction lifecycle.
    const receipt = this.workspace.submit({
      workbenchId: selectedWorkbenchId,
      principalId: intent.principalId,
      familyId: intent.familyId,
      size: intent.size,
      seed: intent.seed,
      idempotencyKey: intent.idempotencyKey,
      phaseLabel: intent.phaseLabel,
      experienceEnabled: intent.experienceEnabled,
      faultInjection: intent.faultInjection,
    });

    const wb = this.workspace.workbench(selectedWorkbenchId);
    const snapshotSha256 = this.ledger.writeWorkbenchSnapshot(selectedWorkbenchId, wb.snapshot());
    const currentRecord = this.workbenchRecords.get(selectedWorkbenchId);
    if (!currentRecord) {
      throw new Error("missing runtime record for workbench: " + selectedWorkbenchId);
    }

    let quarantinedWorkbenchId: string | null = null;
    let finalEntry: DurableLedgerEntry;

    if (receipt.status === "COMMITTED") {
      if (currentRecord.consecutiveFaults !== 0) {
        this.workbenchRecords.set(
          selectedWorkbenchId,
          deepFreeze({ ...currentRecord, consecutiveFaults: 0 })
        );
      }
      this.idempotencyBindings.set(
        intent.idempotencyKey,
        deepFreeze({
          idempotencyKey: intent.idempotencyKey,
          workbenchId: selectedWorkbenchId,
          intentSha256,
        })
      );
      finalEntry = this.ledger.append({
        eventType: "TRANSACTION_COMMITTED",
        tenantId: this.tenantId,
        workbenchId: selectedWorkbenchId,
        principalId: intent.principalId,
        idempotencyKey: intent.idempotencyKey,
        outcome: "COMMITTED",
        experienceSnapshotSha256: snapshotSha256,
        detail: {
          routingAction,
          familyId: intent.familyId,
          size: intent.size,
          selectionSource: receipt.selectionSource,
          deliveredStrategyId: receipt.deliveredStrategyId,
          oracleBitExact: receipt.oracleBitExact,
          totalComputeCostCpuMs: receipt.totalComputeCostCpuMs,
          chargedCostAtConfiguredRate: receipt.chargedCostAtConfiguredRate,
          receiptSha256: receipt.receiptSha256,
        },
      });
    } else if (receipt.status === "ROLLED_BACK") {
      finalEntry = this.ledger.append({
        eventType: "TRANSACTION_ROLLED_BACK",
        tenantId: this.tenantId,
        workbenchId: selectedWorkbenchId,
        principalId: intent.principalId,
        idempotencyKey: intent.idempotencyKey,
        outcome: receipt.reason ?? "ROLLED_BACK",
        experienceSnapshotSha256: snapshotSha256,
        detail: {
          routingAction,
          familyId: intent.familyId,
          size: intent.size,
          faultInjection: receipt.faultInjection,
          chargedCostAtConfiguredRate: receipt.chargedCostAtConfiguredRate,
          experienceAdmission: receipt.experienceAdmission,
        },
      });

      if (receipt.reason === "ROLLBACK_VERIFICATION_MISMATCH") {
        const nextFaults = currentRecord.consecutiveFaults + 1;
        const shouldQuarantine = nextFaults >= this.faultQuarantineThreshold;
        this.workbenchRecords.set(
          selectedWorkbenchId,
          deepFreeze({
            ...currentRecord,
            consecutiveFaults: nextFaults,
            healthState: shouldQuarantine ? "QUARANTINED" : currentRecord.healthState,
          })
        );
        if (shouldQuarantine) {
          quarantinedWorkbenchId = selectedWorkbenchId;
          finalEntry = this.ledger.append({
            eventType: "WORKBENCH_QUARANTINED",
            tenantId: this.tenantId,
            workbenchId: selectedWorkbenchId,
            principalId: intent.principalId,
            idempotencyKey: intent.idempotencyKey,
            outcome: "QUARANTINED_CIRCUIT_BREAKER",
            experienceSnapshotSha256: snapshotSha256,
            detail: {
              consecutiveFaults: nextFaults,
              threshold: this.faultQuarantineThreshold,
              reason: receipt.reason,
            },
          });
        }
      }
    } else {
      finalEntry = this.ledger.append({
        eventType: "TRANSACTION_REJECTED",
        tenantId: this.tenantId,
        workbenchId: selectedWorkbenchId,
        principalId: intent.principalId,
        idempotencyKey: intent.idempotencyKey,
        outcome: receipt.reason ?? "REJECTED",
        experienceSnapshotSha256: snapshotSha256,
        detail: {
          familyId: intent.familyId,
          size: intent.size,
        },
      });
    }

    this.persistMeta();

    return sealDecision({
      contract: AUTONOMOUS_ORCHESTRATOR_CONTRACT,
      intentSha256,
      tenantId: this.tenantId,
      principalId: intent.principalId,
      familyId: intent.familyId,
      size: intent.size,
      idempotencyKey: intent.idempotencyKey,
      routingAction,
      selectedWorkbenchId,
      provisionedNewWorkbench,
      failoverFromWorkbenchId,
      quarantinedWorkbenchId,
      receipt,
      ledgerSequence: finalEntry.sequence,
      ledgerEntrySha256: finalEntry.entrySha256,
    });
  }

  /**
   * Privileged audited recovery / re-admission of a quarantined Workbench.
   * Requires recover permission in the same tenant; unauthorized attempts are refused and audited.
   */
  readmitWorkbench(principalId: string, workbenchId: string, reasonNote: string): RecoveryResult {
    const principalRecord = this.principals.get(principalId);
    const wbRecord = this.workbenchRecords.get(workbenchId) ?? null;

    let rejection: OrchestratorRejectionReason | null = null;
    if (!principalRecord) rejection = "REJECTED_UNKNOWN_PRINCIPAL";
    else if (principalRecord.principal.tenantId !== this.tenantId) rejection = "REJECTED_TENANT_MISMATCH";
    else if (!ROLE_PERMISSIONS[principalRecord.principal.role].includes("recover")) rejection = "REJECTED_PERMISSION_DENIED";
    else if (!wbRecord) rejection = "REJECTED_UNKNOWN_WORKBENCH";
    else if (wbRecord.healthState !== "QUARANTINED") rejection = "REJECTED_RECOVERY_NOT_QUARANTINED";

    if (rejection !== null || !wbRecord) {
      const entry = this.ledger.append({
        eventType: "WORKBENCH_RECOVERY_DENIED",
        tenantId: this.tenantId,
        workbenchId,
        principalId,
        outcome: rejection ?? "REJECTED_UNKNOWN_WORKBENCH",
        detail: { reasonNote },
      });
      this.persistMeta();
      return deepFreeze({
        ok: false,
        workbenchId,
        principalId,
        previousState: wbRecord ? wbRecord.healthState : null,
        newState: wbRecord ? wbRecord.healthState : null,
        reason: rejection ?? "REJECTED_UNKNOWN_WORKBENCH",
        ledgerSequence: entry.sequence,
        ledgerEntrySha256: entry.entrySha256,
      });
    }

    const updated: WorkbenchRuntimeRecord = deepFreeze({
      ...wbRecord,
      healthState: "ACTIVE",
      consecutiveFaults: 0,
    });
    this.workbenchRecords.set(workbenchId, updated);

    const wb = this.workspace.workbench(workbenchId);
    const snapshotSha256 = this.ledger.writeWorkbenchSnapshot(workbenchId, wb.snapshot());
    const entry = this.ledger.append({
      eventType: "WORKBENCH_READMITTED",
      tenantId: this.tenantId,
      workbenchId,
      principalId,
      outcome: "READMITTED_ACTIVE",
      experienceSnapshotSha256: snapshotSha256,
      detail: {
        previousState: wbRecord.healthState,
        newState: "ACTIVE",
        reasonNote,
      },
    });
    this.persistMeta();

    return deepFreeze({
      ok: true,
      workbenchId,
      principalId,
      previousState: wbRecord.healthState,
      newState: "ACTIVE",
      reason: null,
      ledgerSequence: entry.sequence,
      ledgerEntrySha256: entry.entrySha256,
    });
  }

  /**
   * Privileged causal ablation: clears one Workbench's persisted experience partition
   * without touching any sibling Workbench.
   */
  ablateWorkbenchExperience(
    principalId: string,
    workbenchId: string
  ): { readonly ok: boolean; readonly reason: RejectionReason | null; readonly snapshotSha256: string | null } {
    const principalRecord = this.principals.get(principalId);
    if (!principalRecord) return { ok: false, reason: "REJECTED_UNKNOWN_PRINCIPAL", snapshotSha256: null };
    if (principalRecord.principal.tenantId !== this.tenantId) {
      return { ok: false, reason: "REJECTED_TENANT_MISMATCH", snapshotSha256: null };
    }
    const perms = ROLE_PERMISSIONS[principalRecord.principal.role];
    if (!perms.includes("recover") && !perms.includes("provision")) {
      return { ok: false, reason: "REJECTED_PERMISSION_DENIED", snapshotSha256: null };
    }
    if (!this.workbenchRecords.has(workbenchId)) {
      return { ok: false, reason: "REJECTED_UNKNOWN_WORKBENCH", snapshotSha256: null };
    }

    const wb = this.workspace.workbench(workbenchId);
    wb.clearExperience();
    const snapshotSha256 = this.ledger.writeWorkbenchSnapshot(workbenchId, wb.snapshot());
    this.ledger.append({
      eventType: "WORKBENCH_EXPERIENCE_CLEARED",
      tenantId: this.tenantId,
      workbenchId,
      principalId,
      outcome: "EXPERIENCE_CLEARED",
      experienceSnapshotSha256: snapshotSha256,
      detail: { experienceRecordCount: wb.experienceRecordCount() },
    });
    this.persistMeta();
    return { ok: true, reason: null, snapshotSha256 };
  }

  /**
   * True crash-recovery replay from disk:
   *   1. Verifies the entire append-only hash-chained ledger.jsonl on disk
   *   2. Reads and verifies sealed orchestrator-meta.json
   *   3. Reads and verifies every per-Workbench snapshot file against its latest ledger snapshot hash
   *   4. Reconstructs the M181 WorkspaceAController, all SpecializedWorkbenches, budgets,
   *      experience partitions, quarantine states, and idempotency bindings
   */
  static recoverFromDisk(storageDir: string): CrashRecoveryResult {
    const ledgerCheck = DurableLedgerStore.verifyOnDiskLedger(storageDir);
    if (!ledgerCheck.ok) {
      return { ok: false, reason: ledgerCheck.reason, lineNumber: ledgerCheck.lineNumber };
    }

    const metaCheck = DurableLedgerStore.readMeta(storageDir);
    if (!metaCheck.ok) {
      return { ok: false, reason: metaCheck.reason };
    }
    const meta = metaCheck.meta;

    // Determine latest verified snapshot hash per Workbench recorded in the ledger.
    const latestExpectedSnapshot = new Map<string, string>();
    for (const entry of ledgerCheck.entries) {
      if (entry.workbenchId && entry.experienceSnapshotSha256) {
        latestExpectedSnapshot.set(entry.workbenchId, entry.experienceSnapshotSha256);
      }
    }

    const restoredSnapshots: WorkbenchStateSnapshot[] = [];
    for (const wbRecord of meta.workbenches) {
      const snapCheck = DurableLedgerStore.readWorkbenchSnapshot(storageDir, wbRecord.workbenchId);
      if (!snapCheck.ok) {
        return { ok: false, reason: snapCheck.reason };
      }
      const expectedSha = latestExpectedSnapshot.get(wbRecord.workbenchId);
      if (expectedSha && snapCheck.snapshotSha256 !== expectedSha) {
        return { ok: false, reason: "REJECTED_SNAPSHOT_LEDGER_MISMATCH" };
      }
      restoredSnapshots.push(snapCheck.snapshot);
    }

    // Reconstruct a sealed M181 WorkspaceSnapshot from verified on-disk components.
    const wsSnapshotBody = {
      schema: WORKSPACE_SNAPSHOT_SCHEMA,
      workspaceId: meta.workspaceId,
      tenantId: meta.tenantId,
      repeats: meta.repeats,
      principals: meta.principals.map((p) => ({
        ...p.principal,
        workbenchScope: p.workbenchScope,
      })),
      workbenches: restoredSnapshots,
      audit: meta.auditSerialized,
      spans: meta.spans,
    };
    const wsSnapshotText = canonicalJson({
      ...wsSnapshotBody,
      sealSha256: hashOf(wsSnapshotBody),
    });

    const wsRestore = WorkspaceAController.restore(wsSnapshotText);
    if (!wsRestore.ok) {
      return { ok: false, reason: wsRestore.reason };
    }

    const ledgerStore = new DurableLedgerStore(storageDir, {
      entries: ledgerCheck.entries,
      headSha256: ledgerCheck.headSha256,
    });

    const orchestrator = new AutonomousWorkbenchOrchestrator(
      {
        workspaceId: meta.workspaceId,
        tenantId: meta.tenantId,
        storageDir,
        repeats: meta.repeats,
        faultQuarantineThreshold: meta.faultQuarantineThreshold,
        defaultBudgetCostUnits: meta.defaultBudgetCostUnits,
        defaultExperienceCapacity: meta.defaultExperienceCapacity,
        systemProvisionerId: meta.systemProvisionerId,
      },
      {
        workspace: wsRestore.workspace,
        ledger: ledgerStore,
        principals: meta.principals,
        workbenches: meta.workbenches,
        idempotencyBindings: meta.idempotencyBindings,
        nextDomainSequence: meta.nextDomainSequence,
      }
    );

    return {
      ok: true,
      orchestrator,
      replayedLedgerEntries: ledgerCheck.entries.length,
      restoredWorkbenchIds: meta.workbenches.map((w) => w.workbenchId),
      ledgerHeadSha256: ledgerCheck.headSha256,
    };
  }

  /**
   * Computes portfolio-wide and per-Workbench Verified useful outcomes / Total compute cost
   * with exact integer-microsecond reconciliation.
   */
  portfolioMetrics(): PortfolioMetrics {
    const perWorkbench: WorkbenchPortfolioMetric[] = [];
    let portfolioOutcomes = 0;
    let portfolioCostMicros = 0;
    let portfolioCostNanoUnits = 0;

    let coldMicros = 0;
    let coldOutcomes = 0;
    let warmMicros = 0;
    let warmOutcomes = 0;

    for (const record of this.workbenchRecords.values()) {
      const wb = this.workspace.workbench(record.workbenchId);
      const acct = wb.accounting();
      const receipts = wb.listCommittedReceipts();

      let wbCostMicros = 0;
      let wbCostNanoUnits = 0;
      let wbOutcomes = 0;

      for (const r of receipts) {
        const micros = Math.round(r.totalComputeCostCpuMs * 1000);
        const nanoUnits = Math.round(r.chargedCostAtConfiguredRate * 1_000_000);
        wbCostMicros += micros;
        wbCostNanoUnits += nanoUnits;
        wbOutcomes += r.verifiedUsefulOutcomes;

        if (r.phaseLabel.startsWith("run1")) {
          coldMicros += micros;
          coldOutcomes += r.verifiedUsefulOutcomes;
        } else if (r.phaseLabel.startsWith("run2")) {
          warmMicros += micros;
          warmOutcomes += r.verifiedUsefulOutcomes;
        }
      }

      const wbCostMs = round3(wbCostMicros / 1000);
      const wbCostUnits = round6(wbCostNanoUnits / 1_000_000);
      const outcomesPerSec = wbCostMs > 0 ? round6(wbOutcomes / (wbCostMs / 1000)) : 0;

      portfolioOutcomes += wbOutcomes;
      portfolioCostMicros += wbCostMicros;
      portfolioCostNanoUnits += wbCostNanoUnits;

      perWorkbench.push(
        deepFreeze({
          workbenchId: record.workbenchId,
          tenantId: record.tenantId,
          specialization: record.specialization,
          families: wb.spec.families,
          healthState: record.healthState,
          consecutiveFaults: record.consecutiveFaults,
          verifiedUsefulOutcomes: wbOutcomes,
          totalComputeCostMs: wbCostMs,
          totalComputeCostUnits: wbCostUnits,
          outcomesPerComputeSecond: outcomesPerSec,
          committedTransactions: acct.committedTransactions,
          rolledBackTransactions: acct.rolledBackTransactions,
          rejectedTransactions: acct.rejectedTransactions,
          idempotentReplays: acct.idempotentReplays,
          experienceRecordCount: wb.experienceRecordCount(),
          experienceHeadSha256: wb.experienceHead(),
        })
      );
    }

    const portfolioCostMs = round3(portfolioCostMicros / 1000);
    const portfolioCostUnits = round6(portfolioCostNanoUnits / 1_000_000);

    const sumOutcomes = perWorkbench.reduce((acc, w) => acc + w.verifiedUsefulOutcomes, 0);
    const sumCostMicros = perWorkbench.reduce((acc, w) => acc + Math.round(w.totalComputeCostMs * 1000), 0);
    const sumCostMs = round3(sumCostMicros / 1000);
    const sumCostNanoUnits = perWorkbench.reduce(
      (acc, w) => acc + Math.round(w.totalComputeCostUnits * 1_000_000),
      0
    );
    const sumCostUnits = round6(sumCostNanoUnits / 1_000_000);

    const coldMs = round3(coldMicros / 1000);
    const warmMs = round3(warmMicros / 1000);
    const coldOpsPerSec = coldMs > 0 ? round6(coldOutcomes / (coldMs / 1000)) : 0;
    const warmOpsPerSec = warmMs > 0 ? round6(warmOutcomes / (warmMs / 1000)) : 0;
    const warmOverCold = coldOpsPerSec > 0 ? round3(warmOpsPerSec / coldOpsPerSec) : 0;

    return deepFreeze({
      substrate: "CPU_LIVE",
      configuredRateId: CONFIGURED_CPU_RATE.rateId,
      perWorkbench,
      portfolioVerifiedUsefulOutcomes: portfolioOutcomes,
      portfolioTotalComputeCostMs: portfolioCostMs,
      portfolioTotalComputeCostUnits: portfolioCostUnits,
      portfolioOutcomesPerComputeSecond:
        portfolioCostMs > 0 ? round6(portfolioOutcomes / (portfolioCostMs / 1000)) : 0,
      sumOfWorkbenchOutcomes: sumOutcomes,
      sumOfWorkbenchComputeCostMs: sumCostMs,
      sumOfWorkbenchComputeCostUnits: sumCostUnits,
      reconciliationExact:
        portfolioOutcomes === sumOutcomes &&
        portfolioCostMicros === sumCostMicros &&
        portfolioCostNanoUnits === sumCostNanoUnits,
      coldRun1TotalComputeCostMs: coldMs,
      warmRun2TotalComputeCostMs: warmMs,
      coldOutcomesPerComputeSecond: coldOpsPerSec,
      warmOutcomesPerComputeSecond: warmOpsPerSec,
      warmOverColdEfficiencyRatio: warmOverCold,
      note: NO_ACHIEVED_SAVINGS_CLAIM,
    });
  }
}

export interface OrchestratorExecutiveEvidenceInput {
  readonly orchestrator: AutonomousWorkbenchOrchestrator;
  readonly familyComparisons: readonly OrchestratorFamilyComparison[];
  readonly crashRecovery: Readonly<Record<string, string | number | boolean>>;
  readonly tamperDetection: Readonly<Record<string, string | number | boolean>>;
  readonly idempotency: Readonly<Record<string, string | number | boolean>>;
  readonly faultFailoverAndRecovery: Readonly<Record<string, string | number | boolean>>;
  readonly ablation: Readonly<Record<string, string | number | boolean>>;
}

export interface OrchestratorExecutiveEvidence {
  readonly schema: typeof ORCHESTRATOR_EVIDENCE_SCHEMA;
  readonly contract: typeof AUTONOMOUS_ORCHESTRATOR_CONTRACT;
  readonly substrate: "CPU_LIVE";
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly configuredRate: typeof CONFIGURED_CPU_RATE;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly ledgerEntriesCount: number;
  readonly ledgerHeadSha256: string;
  readonly workbenches: readonly WorkbenchRuntimeRecord[];
  readonly familyComparisons: readonly OrchestratorFamilyComparison[];
  readonly portfolioMetrics: PortfolioMetrics;
  readonly isolation: IsolationReport;
  readonly crashRecovery: Readonly<Record<string, string | number | boolean>>;
  readonly tamperDetection: Readonly<Record<string, string | number | boolean>>;
  readonly idempotency: Readonly<Record<string, string | number | boolean>>;
  readonly faultFailoverAndRecovery: Readonly<Record<string, string | number | boolean>>;
  readonly ablation: Readonly<Record<string, string | number | boolean>>;
  readonly honestScopeLimits: readonly string[];
  readonly noAchievedSavingsClaim: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly evidenceSha256: string;
}

export function buildOrchestratorExecutiveEvidence(
  input: OrchestratorExecutiveEvidenceInput
): OrchestratorExecutiveEvidence {
  const body: Omit<OrchestratorExecutiveEvidence, "evidenceSha256"> = {
    schema: ORCHESTRATOR_EVIDENCE_SCHEMA,
    contract: AUTONOMOUS_ORCHESTRATOR_CONTRACT,
    substrate: "CPU_LIVE",
    boundaryStrip: BOUNDARY_STRIP,
    truthBoundaries: TRUTH_BOUNDARIES,
    configuredRate: CONFIGURED_CPU_RATE,
    workspaceId: input.orchestrator.workspaceId,
    tenantId: input.orchestrator.tenantId,
    ledgerEntriesCount: input.orchestrator.listLedgerEntries().length,
    ledgerHeadSha256: input.orchestrator.ledgerHeadSha256(),
    workbenches: input.orchestrator.listWorkbenchRecords(),
    familyComparisons: input.familyComparisons.map((c) => deepFreeze({ ...c })),
    portfolioMetrics: input.orchestrator.portfolioMetrics(),
    isolation: input.orchestrator.isolationReport(),
    crashRecovery: deepFreeze({ ...input.crashRecovery }),
    tamperDetection: deepFreeze({ ...input.tamperDetection }),
    idempotency: deepFreeze({ ...input.idempotency }),
    faultFailoverAndRecovery: deepFreeze({ ...input.faultFailoverAndRecovery }),
    ablation: deepFreeze({ ...input.ablation }),
    honestScopeLimits: HONEST_SCOPE_LIMITS,
    noAchievedSavingsClaim: NO_ACHIEVED_SAVINGS_CLAIM,
  };
  return deepFreeze({ ...body, evidenceSha256: hashOf(body) });
}

export function verifyOrchestratorExecutiveEvidenceSeal(
  bundle: OrchestratorExecutiveEvidence
): boolean {
  const { evidenceSha256, ...body } = bundle;
  return hashOf(body) === evidenceSha256;
}

export function renderOrchestratorExecutiveReport(
  bundle: OrchestratorExecutiveEvidence
): string {
  const lines: string[] = [
    "# M182 Autonomous Multi-Workbench Orchestrator — Executive Evidence",
    "",
    "Contract: " + bundle.contract,
    "Substrate: " + bundle.substrate,
    "Boundary Strip: " + bundle.boundaryStrip,
    "Evidence SHA-256: " + bundle.evidenceSha256,
    "",
    "## Portfolio Metric (Verified useful outcomes / Total compute cost)",
    "- Verified useful outcomes: " + String(bundle.portfolioMetrics.portfolioVerifiedUsefulOutcomes),
    "- Total compute cost (CPU_LIVE): " + String(bundle.portfolioMetrics.portfolioTotalComputeCostMs) + " ms",
    "- Outcomes / compute second: " + String(bundle.portfolioMetrics.portfolioOutcomesPerComputeSecond),
    "- Cold Run 1 total: " + String(bundle.portfolioMetrics.coldRun1TotalComputeCostMs) + " ms (" + String(bundle.portfolioMetrics.coldOutcomesPerComputeSecond) + " outcomes/s)",
    "- Warm Run 2 total (post-crash): " + String(bundle.portfolioMetrics.warmRun2TotalComputeCostMs) + " ms (" + String(bundle.portfolioMetrics.warmOutcomesPerComputeSecond) + " outcomes/s)",
    "- Warm/Cold efficiency ratio: " + String(bundle.portfolioMetrics.warmOverColdEfficiencyRatio) + "x",
    "- Exact reconciliation: " + String(bundle.portfolioMetrics.reconciliationExact),
    "",
    "## Family Run 1 vs Post-Crash Warm Run 2",
  ];
  for (const f of bundle.familyComparisons) {
    lines.push(
      "- " +
        f.familyId +
        " (n=" +
        String(f.size) +
        ", " +
        f.workbenchId +
        "): Run 1 " +
        String(f.run1ComputeCostMs) +
        " ms -> Run 2 " +
        String(f.run2ComputeCostMs) +
        " ms (" +
        String(f.run2CostReductionFactor) +
        "x, bit-exact=" +
        String(f.run1BitExact && f.run2BitExact) +
        ")"
    );
  }
  lines.push("", "## Honest Scope Limits");
  for (const limit of bundle.honestScopeLimits) {
    lines.push("- " + limit);
  }
  lines.push("", bundle.noAchievedSavingsClaim);
  return lines.join("\n");
}
