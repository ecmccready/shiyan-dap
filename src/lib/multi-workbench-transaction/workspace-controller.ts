/**
 * M181 - Workspace A controller: provisioning, oversight, dispatch, isolation verification,
 * cold-restart snapshot/restore, and sealed executive evidence.
 *
 * Workspace A is the oversight plane. Before any Workbench transaction begins it enforces:
 *   - principal identity (registered principals only),
 *   - tenant identity (principal tenant must equal the Workbench tenant),
 *   - role/permission checks (provision, execute, audit, recover),
 *   - Workbench scope for scoped principals,
 *   - family ownership (a Workbench only runs the families it was specialized for),
 *   - idempotency (a replayed committed key returns the exact committed receipt).
 * Every decision, commit, rollback, and replay is appended to the tamper-evident audit ledger.
 */
import { canonicalJson, deepFreeze, hashOf, round3, round6 } from "../autonomous-optimization-proof/contract";
import {
  BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE,
  EXECUTIVE_EVIDENCE_SCHEMA,
  MULTI_WORKBENCH_TRANSACTION_CONTRACT,
  NO_ACHIEVED_SAVINGS_CLAIM,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  TRUTH_BOUNDARIES,
  WORKSPACE_SNAPSHOT_SCHEMA,
  type CpuFamilyId,
  type Permission,
  type Principal,
  type RejectionReason,
  type StageTrace,
  type TransactionRequest,
  type TransactionStage,
  type WorkbenchSpec,
} from "./contract";
import { AuditLedger, ObservabilityRecorder, type AuditEntry, type TransactionSpan } from "./audit-and-observability";
import {
  SpecializedWorkbench,
  requestFingerprint,
  sealReceipt,
  verifyReceiptSeal,
  type TransactionReceipt,
  type WorkbenchStateSnapshot,
} from "./workbench";

export interface WorkspaceOptions {
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats?: number;
}

export interface ProvisionResult {
  readonly ok: boolean;
  readonly reason: RejectionReason | null;
  readonly workbenchId: string;
}

export interface WorkspaceCostAccounting {
  readonly substrate: "CPU_LIVE";
  readonly configuredRateId: string;
  readonly perWorkbench: readonly {
    readonly workbenchId: string;
    readonly budgetCostUnits: number;
    readonly committedCost: number;
    readonly incurredCost: number;
    readonly committedOutcomes: number;
    readonly committedTransactions: number;
    readonly rolledBackTransactions: number;
    readonly rejectedTransactions: number;
    readonly idempotentReplays: number;
    readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  }[];
  readonly workspaceCommittedCost: number;
  readonly workspaceIncurredCost: number;
  readonly workspaceCommittedOutcomes: number;
  readonly sumOfWorkbenchCommittedCosts: number;
  readonly workspaceEqualsSumOfWorkbenches: boolean;
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly note: string;
}

export interface IsolationReport {
  readonly workbenches: readonly {
    readonly workbenchId: string;
    readonly tenantId: string;
    readonly ownedSignatures: readonly string[];
    readonly retainedSignatures: readonly string[];
    readonly foreignSignatures: readonly string[];
    readonly experienceHeadSha256: string;
    readonly partitionIntegrityVerified: boolean;
  }[];
  readonly distinctPartitions: boolean;
  readonly zeroCrossWorkbenchLeakage: boolean;
}

interface WorkspaceSnapshot {
  readonly schema: typeof WORKSPACE_SNAPSHOT_SCHEMA;
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats: number;
  readonly principals: readonly (Principal & { readonly workbenchScope: readonly string[] | null })[];
  readonly workbenches: readonly WorkbenchStateSnapshot[];
  readonly audit: string;
  readonly spans: readonly TransactionSpan[];
  readonly sealSha256: string;
}

export class WorkspaceAController {
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly repeats: number;
  private principals = new Map<string, Principal & { readonly workbenchScope: readonly string[] | null }>();
  private workbenches = new Map<string, SpecializedWorkbench>();
  readonly audit = new AuditLedger();
  readonly observability = new ObservabilityRecorder();

  constructor(options: WorkspaceOptions) {
    this.workspaceId = options.workspaceId;
    this.tenantId = options.tenantId;
    this.repeats = options.repeats ?? 3;
  }

  registerPrincipal(principal: Principal, workbenchScope: readonly string[] | null = null): void {
    this.principals.set(principal.principalId, deepFreeze({ ...principal, workbenchScope: workbenchScope ? [...workbenchScope] : null }));
  }

  hasPermission(principalId: string, permission: Permission): boolean {
    const p = this.principals.get(principalId);
    return p !== undefined && ROLE_PERMISSIONS[p.role].includes(permission);
  }

  provision(principalId: string, spec: WorkbenchSpec): ProvisionResult {
    const p = this.principals.get(principalId);
    let reason: RejectionReason | null = null;
    if (!p) reason = "REJECTED_UNKNOWN_PRINCIPAL";
    else if (!ROLE_PERMISSIONS[p.role].includes("provision")) reason = "REJECTED_PERMISSION_DENIED";
    else if (p.tenantId !== this.tenantId || spec.tenantId !== this.tenantId) reason = "REJECTED_TENANT_MISMATCH";
    if (reason === null && this.workbenches.has(spec.workbenchId)) throw new Error("workbench already provisioned: " + spec.workbenchId);
    this.audit.append({
      eventType: "WORKBENCH_PROVISION",
      tenantId: spec.tenantId,
      workbenchId: spec.workbenchId,
      principalId,
      outcome: reason ?? "PROVISIONED",
      detail: { specialization: spec.specialization, families: spec.families.map((f) => f.familyId + "|n=" + String(f.size)).join(","), budgetCostUnits: spec.budgetCostUnits },
    });
    if (reason !== null) return { ok: false, reason, workbenchId: spec.workbenchId };
    this.workbenches.set(spec.workbenchId, new SpecializedWorkbench(spec));
    return { ok: true, reason: null, workbenchId: spec.workbenchId };
  }

  listWorkbenches(): readonly WorkbenchSpec[] {
    return deepFreeze([...this.workbenches.values()].map((w) => w.spec));
  }

  workbench(workbenchId: string): SpecializedWorkbench {
    const wb = this.workbenches.get(workbenchId);
    if (!wb) throw new Error("unknown workbench " + workbenchId);
    return wb;
  }

  private reject(
    transactionId: string,
    req: TransactionRequest,
    wb: SpecializedWorkbench | null,
    reason: RejectionReason,
    stages: StageTrace[]
  ): TransactionReceipt {
    const tenantId = wb ? wb.spec.tenantId : this.tenantId;
    if (wb) wb.countRejected();
    this.audit.append({
      eventType: "TRANSACTION_REJECTED",
      tenantId,
      workbenchId: req.workbenchId,
      principalId: req.principalId,
      transactionId,
      outcome: reason,
      detail: { idempotencyKey: req.idempotencyKey, familyId: req.familyId, mode: req.mode ?? "NORMAL" },
    });
    return sealReceipt({
      contract: MULTI_WORKBENCH_TRANSACTION_CONTRACT,
      transactionId,
      idempotencyKey: req.idempotencyKey,
      requestSha256: requestFingerprint(req),
      tenantId,
      workbenchId: req.workbenchId,
      principalId: req.principalId,
      mode: req.mode ?? "NORMAL",
      phaseLabel: req.phaseLabel ?? "",
      substrate: "CPU_LIVE",
      status: "REJECTED",
      reason,
      stagesCompleted: stages.map((s) => s.stage),
      familyId: req.familyId,
      size: req.size,
      seed: req.seed,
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
      faultInjection: req.faultInjection ?? "NONE",
      executionCpuMs: 0,
      verificationCpuMs: 0,
      totalComputeCostCpuMs: 0,
      totalComputeCostAtConfiguredRate: 0,
      chargedCostAtConfiguredRate: 0,
      verifiedUsefulOutcomes: 0,
      verifiedUsefulOutcomesPerTotalComputeCost: 0,
      experienceAdmission: "NOT_ATTEMPTED",
      committedExperienceRecordSha256: null,
      experienceHeadBefore: wb ? wb.experienceHead() : "0".repeat(64),
      experienceHeadAfter: wb ? wb.experienceHead() : "0".repeat(64),
      committedCostBefore: wb ? wb.accounting().committedCost : 0,
      committedCostAfter: wb ? wb.accounting().committedCost : 0,
      replayOfReceiptSha256: null,
    });
  }

  private span(receipt: TransactionReceipt, stages: readonly StageTrace[]): void {
    this.observability.record({
      spanId: "span-" + receipt.transactionId + (receipt.status === "IDEMPOTENT_REPLAY" ? "-replay" : ""),
      transactionId: receipt.transactionId,
      workbenchId: receipt.workbenchId,
      principalId: receipt.principalId,
      idempotencyKey: receipt.idempotencyKey,
      status: receipt.status,
      stages: stages.map((s) => ({ ...s })),
      totalDurationMs: round3(stages.reduce((a, s) => a + s.durationMs, 0)),
      substrate: "CPU_LIVE",
    });
  }

  /** Workspace A admission control followed by the Workbench atomic lifecycle. */
  submit(req: TransactionRequest): TransactionReceipt {
    const wb = this.workbenches.get(req.workbenchId) ?? null;
    const transactionId = wb ? wb.nextTransactionId() : req.workbenchId + "-tx-unprovisioned";
    const stages: StageTrace[] = [];
    const mode = req.mode ?? "NORMAL";
    const requiredPermission: Permission = mode === "RECOVERY" ? "recover" : "execute";

    // PREPARE: identity and existence.
    const p = this.principals.get(req.principalId);
    let reason: RejectionReason | null = null;
    if (!wb) reason = "REJECTED_UNKNOWN_WORKBENCH";
    else if (!p) reason = "REJECTED_UNKNOWN_PRINCIPAL";
    stages.push({ stage: "PREPARE", durationMs: 0, outcome: reason ?? "IDENTIFIED" });
    if (reason === null && wb && p) {
      // AUTHORIZE: tenant, RBAC permission, Workbench scope, family ownership, size.
      if (p.tenantId !== wb.spec.tenantId) reason = "REJECTED_TENANT_MISMATCH";
      else if (!ROLE_PERMISSIONS[p.role].includes(requiredPermission)) reason = "REJECTED_PERMISSION_DENIED";
      else if (p.workbenchScope !== null && !p.workbenchScope.includes(wb.workbenchId)) reason = "REJECTED_WORKBENCH_SCOPE";
      else if (!wb.spec.families.some((f) => f.familyId === req.familyId)) reason = "REJECTED_FAMILY_NOT_OWNED";
      else if (!Number.isInteger(req.size) || req.size < 2 || !wb.ownsFamily(req.familyId, req.size)) reason = "REJECTED_INVALID_SIZE";
      stages.push({ stage: "AUTHORIZE", durationMs: 0, outcome: reason ?? "AUTHORIZED_" + requiredPermission.toUpperCase() });
    }

    if (reason !== null || !wb) {
      const receipt = this.reject(transactionId, req, wb, reason ?? "REJECTED_UNKNOWN_WORKBENCH", stages);
      this.span(receipt, stages);
      return receipt;
    }

    // Idempotency: replay of a committed key returns the exact committed receipt.
    const prior = wb.committedReceipt(req.idempotencyKey);
    if (prior) {
      if (prior.requestSha256 !== requestFingerprint(req)) {
        const receipt = this.reject(transactionId, req, wb, "REJECTED_IDEMPOTENCY_CONFLICT", stages);
        this.span(receipt, stages);
        return receipt;
      }
      wb.countReplay();
      const { receiptSha256, ...body } = prior;
      const replay = sealReceipt({ ...body, status: "IDEMPOTENT_REPLAY", transactionId: prior.transactionId, replayOfReceiptSha256: receiptSha256 });
      this.audit.append({
        eventType: "TRANSACTION_IDEMPOTENT_REPLAY",
        tenantId: wb.spec.tenantId,
        workbenchId: wb.workbenchId,
        principalId: req.principalId,
        transactionId: prior.transactionId,
        outcome: "RETURNED_COMMITTED_RECEIPT",
        detail: { idempotencyKey: req.idempotencyKey, committedReceiptSha256: receiptSha256, reExecuted: false, doubleCharged: false },
      });
      this.span(replay, stages);
      return replay;
    }

    this.audit.append({
      eventType: "TRANSACTION_ADMITTED",
      tenantId: wb.spec.tenantId,
      workbenchId: wb.workbenchId,
      principalId: req.principalId,
      transactionId,
      outcome: "ADMITTED",
      detail: { idempotencyKey: req.idempotencyKey, familyId: req.familyId, mode, faultInjection: req.faultInjection ?? "NONE" },
    });

    const result = wb.executeTransaction(transactionId, req, this.repeats);
    const receipt = result.receipt;
    const allStages = [...stages, ...result.stages];
    if (receipt.status === "COMMITTED") {
      this.audit.append({
        eventType: mode === "RECOVERY" ? "TRANSACTION_RECOVERY_COMMITTED" : "TRANSACTION_COMMITTED",
        tenantId: wb.spec.tenantId,
        workbenchId: wb.workbenchId,
        principalId: req.principalId,
        transactionId,
        outcome: "COMMITTED",
        detail: {
          idempotencyKey: req.idempotencyKey,
          selectionSource: receipt.selectionSource,
          deliveredStrategyId: receipt.deliveredStrategyId,
          bitExact: receipt.oracleBitExact,
          experienceAdmission: receipt.experienceAdmission,
          chargedCostAtConfiguredRate: receipt.chargedCostAtConfiguredRate,
          receiptSha256: receipt.receiptSha256,
        },
      });
    } else {
      this.audit.append({
        eventType: "TRANSACTION_ROLLED_BACK",
        tenantId: wb.spec.tenantId,
        workbenchId: wb.workbenchId,
        principalId: req.principalId,
        transactionId,
        outcome: receipt.reason ?? "ROLLED_BACK",
        detail: {
          idempotencyKey: req.idempotencyKey,
          faultInjection: receipt.faultInjection,
          experienceHeadBefore: receipt.experienceHeadBefore,
          experienceHeadAfter: receipt.experienceHeadAfter,
          experienceAdmission: receipt.experienceAdmission,
          chargedCostAtConfiguredRate: receipt.chargedCostAtConfiguredRate,
        },
      });
      this.audit.append({
        eventType: "INCIDENT_RECORDED",
        tenantId: wb.spec.tenantId,
        workbenchId: wb.workbenchId,
        principalId: req.principalId,
        transactionId,
        outcome: receipt.reason ?? "INCIDENT",
        detail: { failureDomain: wb.workbenchId, siblingsAffected: false, recoveryRequired: true },
      });
    }
    this.span(receipt, allStages);
    return receipt;
  }

  /** Read-only audit export; requires the audit permission. */
  exportAudit(principalId: string): { ok: true; entries: readonly AuditEntry[] } | { ok: false; reason: RejectionReason } {
    const p = this.principals.get(principalId);
    if (!p) return { ok: false, reason: "REJECTED_UNKNOWN_PRINCIPAL" };
    if (p.tenantId !== this.tenantId) return { ok: false, reason: "REJECTED_TENANT_MISMATCH" };
    if (!ROLE_PERMISSIONS[p.role].includes("audit")) {
      this.audit.append({ eventType: "AUDIT_EXPORT_DENIED", tenantId: this.tenantId, principalId, outcome: "REJECTED_PERMISSION_DENIED" });
      return { ok: false, reason: "REJECTED_PERMISSION_DENIED" };
    }
    return { ok: true, entries: this.audit.list() };
  }

  costAccounting(): WorkspaceCostAccounting {
    const per = [...this.workbenches.values()].map((wb) => {
      const a = wb.accounting();
      return {
        workbenchId: wb.workbenchId,
        ...a,
        verifiedUsefulOutcomesPerTotalComputeCost: a.committedCost > 0 ? round6(a.committedOutcomes / a.committedCost) : 0,
      };
    });
    const sum = round6(per.reduce((a, w) => a + w.committedCost, 0));
    const outcomes = per.reduce((a, w) => a + w.committedOutcomes, 0);
    const incurred = round6(per.reduce((a, w) => a + w.incurredCost, 0));
    // Workspace-level committed cost is accumulated independently from committed receipts.
    const fromReceipts = round6(
      [...this.workbenches.values()].flatMap((wb) => [...wb.listCommittedReceipts()]).reduce((a, r) => a + r.chargedCostAtConfiguredRate, 0)
    );
    return deepFreeze({
      substrate: "CPU_LIVE" as const,
      configuredRateId: CONFIGURED_CPU_RATE.rateId,
      perWorkbench: per,
      workspaceCommittedCost: fromReceipts,
      workspaceIncurredCost: incurred,
      workspaceCommittedOutcomes: outcomes,
      sumOfWorkbenchCommittedCosts: sum,
      workspaceEqualsSumOfWorkbenches: Math.abs(fromReceipts - sum) < 1e-9,
      verifiedUsefulOutcomesPerTotalComputeCost: fromReceipts > 0 ? round6(outcomes / fromReceipts) : 0,
      note: "measured, at the configured rate; committed cost only; rolled-back work is incurred but never charged",
    });
  }

  isolationReport(): IsolationReport {
    const rows = [...this.workbenches.values()].map((wb) => {
      const owned = wb.spec.families.map((f) => f.familyId + "|n=" + String(f.size));
      const retained = [...wb.experienceSignatures()];
      return {
        workbenchId: wb.workbenchId,
        tenantId: wb.spec.tenantId,
        ownedSignatures: owned,
        retainedSignatures: retained,
        foreignSignatures: retained.filter((s) => !owned.includes(s)),
        experienceHeadSha256: wb.experienceHead(),
        partitionIntegrityVerified: wb.verifyExperienceIntegrity(),
      };
    });
    const heads = rows.map((r) => r.experienceHeadSha256);
    const distinctPartitions = new Set([...this.workbenches.values()].map((w) => w)).size === rows.length;
    return deepFreeze({
      workbenches: rows,
      distinctPartitions,
      zeroCrossWorkbenchLeakage: rows.every((r) => r.foreignSignatures.length === 0 && r.partitionIntegrityVerified) && new Set(heads).size === heads.length,
    });
  }

  snapshot(): string {
    const body = {
      schema: WORKSPACE_SNAPSHOT_SCHEMA,
      workspaceId: this.workspaceId,
      tenantId: this.tenantId,
      repeats: this.repeats,
      principals: [...this.principals.values()],
      workbenches: [...this.workbenches.values()].map((w) => w.snapshot()),
      audit: this.audit.serialize(),
      spans: this.observability.list(),
    };
    return canonicalJson({ ...body, sealSha256: hashOf(body) });
  }

  static restore(text: string): { ok: true; workspace: WorkspaceAController } | { ok: false; reason: string } {
    let parsed: WorkspaceSnapshot;
    try {
      parsed = JSON.parse(text) as WorkspaceSnapshot;
    } catch {
      return { ok: false, reason: "REJECTED_SNAPSHOT_UNPARSEABLE" };
    }
    if (!parsed || parsed.schema !== WORKSPACE_SNAPSHOT_SCHEMA) return { ok: false, reason: "REJECTED_SNAPSHOT_SCHEMA" };
    const { sealSha256, ...body } = parsed;
    if (hashOf(body) !== sealSha256) return { ok: false, reason: "REJECTED_SNAPSHOT_SEAL_MISMATCH" };
    const audit = AuditLedger.deserialize(parsed.audit);
    if (!audit.ok) return { ok: false, reason: audit.reason };
    const ws = new WorkspaceAController({ workspaceId: parsed.workspaceId, tenantId: parsed.tenantId, repeats: parsed.repeats });
    for (const p of parsed.principals) ws.principals.set(p.principalId, deepFreeze({ ...p }));
    for (const s of parsed.workbenches) {
      const r = SpecializedWorkbench.restore(s);
      if (!r.ok) return r;
      ws.workbenches.set(s.spec.workbenchId, r.workbench);
    }
    (ws as { audit: AuditLedger }).audit = audit.ledger;
    ws.observability.restore(parsed.spans);
    ws.audit.append({ eventType: "WORKSPACE_COLD_RESTART", tenantId: ws.tenantId, outcome: "RESTORED_AND_VERIFIED", detail: { workbenches: parsed.workbenches.length } });
    return { ok: true, workspace: ws };
  }
}

export interface ExecutiveEvidenceInput {
  readonly workspace: WorkspaceAController;
  readonly families: readonly unknown[];
  readonly ablations: readonly unknown[];
  readonly oversight: Readonly<Record<string, unknown>>;
  readonly idempotency: Readonly<Record<string, unknown>>;
  readonly failureRecovery: Readonly<Record<string, unknown>>;
  readonly coldRestart: Readonly<Record<string, unknown>>;
}

export interface ExecutiveEvidenceBundle {
  readonly schema: typeof EXECUTIVE_EVIDENCE_SCHEMA;
  readonly contract: typeof MULTI_WORKBENCH_TRANSACTION_CONTRACT;
  readonly substrate: "CPU_LIVE";
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly configuredRate: typeof CONFIGURED_CPU_RATE;
  readonly permissions: readonly Permission[];
  readonly workbenches: readonly WorkbenchSpec[];
  readonly families: readonly unknown[];
  readonly ablations: readonly unknown[];
  readonly oversight: Readonly<Record<string, unknown>>;
  readonly idempotency: Readonly<Record<string, unknown>>;
  readonly failureRecovery: Readonly<Record<string, unknown>>;
  readonly coldRestart: Readonly<Record<string, unknown>>;
  readonly isolation: IsolationReport;
  readonly costAccounting: WorkspaceCostAccounting;
  readonly audit: { readonly entries: number; readonly headSha256: string; readonly integrityVerified: boolean };
  readonly observability: { readonly spans: number };
  readonly claimsPolicy: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly scopeLimits: readonly string[];
  readonly bundleSha256: string;
}

export const SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Controlled, generated CPU_LIVE workloads on one host; not an external customer workload.",
  "Run 2 cost reduction comes from reusing the Workbench's verified persisted strategy and skipping cold strategy search; it does not claim the chosen kernel beats a customer's own tuned baseline.",
  "Pure library plus offline verification harness; not yet wired to HTTP endpoints, database migrations, or the live Proof and Acceptance pages.",
  "Workbench isolation is enforced in-process by separate identity, experience partition, budget, receipt cache, and failure domain per Workbench; it is not OS-process or hardware isolation.",
  "Virtual Silicon remains SIMULATION_ONLY and is not used here. Physical chip remains NOT_ESTABLISHED.",
]);

export function buildExecutiveEvidence(input: ExecutiveEvidenceInput): ExecutiveEvidenceBundle {
  const ws = input.workspace;
  const body = {
    schema: EXECUTIVE_EVIDENCE_SCHEMA,
    contract: MULTI_WORKBENCH_TRANSACTION_CONTRACT,
    substrate: "CPU_LIVE" as const,
    truthBoundaries: TRUTH_BOUNDARIES,
    boundaryStrip: BOUNDARY_STRIP,
    configuredRate: CONFIGURED_CPU_RATE,
    permissions: PERMISSIONS,
    workbenches: ws.listWorkbenches(),
    families: input.families,
    ablations: input.ablations,
    oversight: input.oversight,
    idempotency: input.idempotency,
    failureRecovery: input.failureRecovery,
    coldRestart: input.coldRestart,
    isolation: ws.isolationReport(),
    costAccounting: ws.costAccounting(),
    audit: { entries: ws.audit.length, headSha256: ws.audit.headSha256(), integrityVerified: ws.audit.verifyIntegrity().ok },
    observability: { spans: ws.observability.list().length },
    claimsPolicy: NO_ACHIEVED_SAVINGS_CLAIM,
    scopeLimits: SCOPE_LIMITS,
  };
  return deepFreeze({ ...body, bundleSha256: hashOf(body) });
}

export function verifyExecutiveEvidenceSeal(bundle: ExecutiveEvidenceBundle): boolean {
  const { bundleSha256, ...body } = bundle;
  return hashOf(body) === bundleSha256 && bundle.boundaryStrip === BOUNDARY_STRIP;
}

export function renderExecutiveReport(bundle: ExecutiveEvidenceBundle): string {
  const lines: string[] = [];
  lines.push("# M181 Multi-Workbench Transaction Control Plane (" + bundle.contract + ")");
  lines.push("");
  lines.push("## What was shown");
  lines.push("");
  lines.push(
    "Workspace A provisioned " + String(bundle.workbenches.length) + " specialized Workbenches, enforced identity, permission, scope, family-ownership, and budget admission, " +
      "and drove each Workbench through Run 1 (cold characterization) -> verify -> commit -> Run 2 (warm experience-guided) on real host CPU execution, with every delivered output checked bit-exact against the independent reference oracle."
  );
  lines.push("");
  lines.push("## Specialized Workbenches");
  lines.push("");
  for (const w of bundle.workbenches) {
    lines.push("- " + w.workbenchId + " (" + w.specialization + "): " + w.families.map((f) => f.familyId + " n=" + String(f.size)).join(", "));
  }
  lines.push("");
  lines.push("## Scope and boundaries");
  lines.push("");
  for (const s of bundle.scopeLimits) lines.push("- " + s);
  lines.push("- " + bundle.claimsPolicy);
  lines.push("");
  lines.push("Evidence bundle SHA-256: " + bundle.bundleSha256);
  lines.push("");
  lines.push(bundle.boundaryStrip);
  return lines.join("\n") + "\n";
}

export { verifyReceiptSeal };
export type { CpuFamilyId, TransactionStage };
