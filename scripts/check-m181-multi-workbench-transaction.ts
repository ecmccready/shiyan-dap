/**
 * M181 - Multi-Workbench Transaction Control Plane verification suite (aethel.multi-workbench-transaction/1).
 *
 * Offline, self-contained gates T1-T8. Any gate that is not PASS forces exit 1.
 *
 * Usage:
 *   npx tsx scripts/check-m181-multi-workbench-transaction.ts
 *   npx tsx scripts/check-m181-multi-workbench-transaction.ts --json
 *   AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m181-multi-workbench-transaction.ts
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  AuditLedger,
  BOUNDARY_STRIP,
  MULTI_WORKBENCH_TRANSACTION_CONTRACT,
  TRUTH_BOUNDARIES,
  WorkspaceAController,
  buildExecutiveEvidence,
  renderExecutiveReport,
  verifyExecutiveEvidenceSeal,
  verifyReceiptSeal,

  type AblationRecord,
  type CpuFamilyId,
  type TransactionReceipt,
  type WorkbenchFamilyMetric,
  type WorkbenchSpec,
} from "../src/lib/multi-workbench-transaction";
import { round3 } from "../src/lib/autonomous-optimization-proof/contract";
import { warmJit } from "../src/lib/autonomous-optimization-proof";

const M181_FILES: readonly string[] = [
  "src/lib/multi-workbench-transaction/contract.ts",
  "src/lib/multi-workbench-transaction/audit-and-observability.ts",
  "src/lib/multi-workbench-transaction/workbench.ts",
  "src/lib/multi-workbench-transaction/workspace-controller.ts",
  "src/lib/multi-workbench-transaction/index.ts",
  "scripts/check-m181-multi-workbench-transaction.ts",
  "docs/m181-multi-workbench-transaction.md",
];

const SEALED_PREFIXES: readonly string[] = [
  "README.md",
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs/",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const TENANT = "tenant-compute-optimization";
const SPECS: readonly WorkbenchSpec[] = [
  { workbenchId: "wb-linear-algebra", tenantId: TENANT, specialization: "dense integer linear algebra", families: [{ familyId: "int-matmul", size: 192 }, { familyId: "int-gram", size: 192 }], experienceCapacity: 4, budgetCostUnits: 1000 },
  { workbenchId: "wb-ordering", tenantId: TENANT, specialization: "integer ordering", families: [{ familyId: "int-sort", size: 20000 }], experienceCapacity: 4, budgetCostUnits: 1000 },
  { workbenchId: "wb-modular-poly", tenantId: TENANT, specialization: "modular polynomial arithmetic", families: [{ familyId: "modp-convolution", size: 1024 }, { familyId: "modp-poly-square", size: 1024 }], experienceCapacity: 4, budgetCostUnits: 1000 },
];

const SEED_RUN1 = 181001;
const SEED_RUN2 = 181002;
const SEED_RUN3 = 181003;

interface Gate {
  readonly gate: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: string;
}

function gitLines(root: string, args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).split("\n").map((s) => s.trim()).filter(Boolean);
  } catch (err) {
    const stderr = err && typeof err === "object" && "stderr" in err ? String((err as { stderr?: unknown }).stderr ?? "").trim() : "";
    throw new Error("git " + args.join(" ") + " failed" + (stderr ? ": " + stderr : ""));
  }
}

function key(wb: string, family: CpuFamilyId, phase: string): string {
  return wb + ":" + family + ":" + phase;
}

function main(): void {
  const root = process.cwd();
  const jsonMode = process.argv.includes("--json");
  const gates: Gate[] = [];
  const allReceipts: TransactionReceipt[] = [];
  const track = (r: TransactionReceipt): TransactionReceipt => {
    allReceipts.push(r);
    return r;
  };

  warmJit(["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"]);

  let ws = new WorkspaceAController({ workspaceId: "workspace-a-m181", tenantId: TENANT, repeats: 3 });
  ws.registerPrincipal({ principalId: "workspace-operator", tenantId: TENANT, role: "WORKSPACE_OPERATOR" });
  ws.registerPrincipal({ principalId: "executor-ordering", tenantId: TENANT, role: "WORKBENCH_EXECUTOR" }, ["wb-ordering"]);
  ws.registerPrincipal({ principalId: "auditor", tenantId: TENANT, role: "AUDITOR" });
  ws.registerPrincipal({ principalId: "recovery-operator", tenantId: TENANT, role: "RECOVERY_OPERATOR" });
  ws.registerPrincipal({ principalId: "guest", tenantId: TENANT, role: "UNPRIVILEGED" });
  ws.registerPrincipal({ principalId: "other-tenant-operator", tenantId: "tenant-other", role: "WORKSPACE_OPERATOR" });

  // ---- T2 provisioning & isolation
  const unauthProvision = ws.provision("guest", { ...SPECS[0], workbenchId: "wb-guest-attempt" });
  const provisions = SPECS.map((s) => ws.provision("workspace-operator", s));
  const listed = ws.listWorkbenches();

  const run1 = new Map<string, TransactionReceipt>();
  for (const s of SPECS) {
    for (const f of s.families) {
      run1.set(f.familyId, track(ws.submit({ workbenchId: s.workbenchId, principalId: "workspace-operator", familyId: f.familyId, size: f.size, seed: SEED_RUN1, idempotencyKey: key(s.workbenchId, f.familyId, "run1"), phaseLabel: "RUN_1_COLD" })));
    }
  }
  const foreignFamily = track(ws.submit({ workbenchId: "wb-ordering", principalId: "workspace-operator", familyId: "int-matmul", size: 192, seed: SEED_RUN1, idempotencyKey: "foreign-family" }));
  const wrongSize = track(ws.submit({ workbenchId: "wb-ordering", principalId: "workspace-operator", familyId: "int-sort", size: 12345, seed: SEED_RUN1, idempotencyKey: "wrong-size" }));
  const isolationAfterRun1 = ws.isolationReport();

  // Cold restart of the entire multi-Workbench state between Run 1 and Run 2.
  const snapText = ws.snapshot();
  const restored = WorkspaceAController.restore(snapText);
  const headsBefore = SPECS.map((s) => ws.workbench(s.workbenchId).experienceHead());
  if (!restored.ok) throw new Error("workspace cold restart failed: " + restored.reason);
  ws = restored.workspace;
  const headsAfter = SPECS.map((s) => ws.workbench(s.workbenchId).experienceHead());
  const coldRestartHeadsMatch = headsBefore.every((h, i) => h === headsAfter[i]);
  const tamperedSnap = JSON.parse(snapText) as { workbenches: { committedCost: number }[] };
  tamperedSnap.workbenches[0].committedCost += 1;
  const tamperedRestore = WorkspaceAController.restore(JSON.stringify(tamperedSnap));

  // ---- T4 Run 2 warm
  const run2 = new Map<string, TransactionReceipt>();
  for (const s of SPECS) {
    for (const f of s.families) {
      run2.set(f.familyId, track(ws.submit({ workbenchId: s.workbenchId, principalId: "workspace-operator", familyId: f.familyId, size: f.size, seed: SEED_RUN2, idempotencyKey: key(s.workbenchId, f.familyId, "run2"), phaseLabel: "RUN_2_WARM" })));
    }
  }

  const families: WorkbenchFamilyMetric[] = [];
  for (const s of SPECS) {
    for (const f of s.families) {
      const a = run1.get(f.familyId)!;
      const b = run2.get(f.familyId)!;
      families.push({
        workbenchId: s.workbenchId,
        familyId: f.familyId,
        size: f.size,
        run1TransactionId: a.transactionId,
        run2TransactionId: b.transactionId,
        run1SelectionSource: a.selectionSource ?? "",
        run2SelectionSource: b.selectionSource ?? "",
        run1TotalComputeCostCpuMs: a.totalComputeCostCpuMs,
        run2TotalComputeCostCpuMs: b.totalComputeCostCpuMs,
        run1Metric: a.verifiedUsefulOutcomesPerTotalComputeCost,
        run2Metric: b.verifiedUsefulOutcomesPerTotalComputeCost,
        run2CostReductionFactor: b.totalComputeCostCpuMs > 0 ? round3(a.totalComputeCostCpuMs / b.totalComputeCostCpuMs) : 0,
        run2Improved:
          a.status === "COMMITTED" && b.status === "COMMITTED" &&
          a.selectionSource === "COLD_CHARACTERIZATION" && b.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
          b.totalComputeCostCpuMs < a.totalComputeCostCpuMs &&
          b.verifiedUsefulOutcomesPerTotalComputeCost > a.verifiedUsefulOutcomesPerTotalComputeCost,
        run1BitExact: a.oracleBitExact === true && a.transactionVerified,
        run2BitExact: b.oracleBitExact === true && b.transactionVerified,
        run2ExperienceRecordSha256: b.experienceRecordSha256,
      });
    }
  }

  // Causal ablation: clear only wb-linear-algebra's persisted experience.
  const preAblation = ws.snapshot();
  const siblingHeadsBeforeAblation = ["wb-ordering", "wb-modular-poly"].map((id) => ws.workbench(id).experienceHead());
  ws.workbench("wb-linear-algebra").clearExperience();
  const ablations: AblationRecord[] = [];
  for (const f of SPECS[0].families) {
    const ab = track(ws.submit({ workbenchId: "wb-linear-algebra", principalId: "workspace-operator", familyId: f.familyId, size: f.size, seed: SEED_RUN2, idempotencyKey: key("wb-linear-algebra", f.familyId, "ablation"), phaseLabel: "RUN_2_ABLATION_EXPERIENCE_CLEARED" }));
    const warm2 = run2.get(f.familyId)!;
    const siblings: { workbenchId: string; familyId: CpuFamilyId; selectionSource: string; stayedWarm: boolean }[] = [];
    for (const s of SPECS.slice(1)) {
      for (const sf of s.families) {
        const sr = track(ws.submit({ workbenchId: s.workbenchId, principalId: "workspace-operator", familyId: sf.familyId, size: sf.size, seed: SEED_RUN3, idempotencyKey: key(s.workbenchId, sf.familyId, "sibling-after-ablation-" + f.familyId), phaseLabel: "RUN_3_SIBLING_CHECK" }));
        siblings.push({ workbenchId: s.workbenchId, familyId: sf.familyId, selectionSource: sr.selectionSource ?? "", stayedWarm: sr.status === "COMMITTED" && sr.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" && sr.transactionVerified });
      }
    }
    ablations.push({
      ablatedWorkbenchId: "wb-linear-algebra",
      familyId: f.familyId,
      ablatedSelectionSource: ab.selectionSource ?? "",
      ablatedTotalComputeCostCpuMs: ab.totalComputeCostCpuMs,
      warmRun2TotalComputeCostCpuMs: warm2.totalComputeCostCpuMs,
      ablatedReturnedToCold: ab.selectionSource === "COLD_CHARACTERIZATION" && ab.totalComputeCostCpuMs > warm2.totalComputeCostCpuMs,
      siblings,
    });
  }
  const siblingHeadsAfterAblation = ["wb-ordering", "wb-modular-poly"].map((id) => ws.workbench(id).experienceHead());
  const siblingHeadsUnchangedByAblation = siblingHeadsBeforeAblation.every((h, i) => h === siblingHeadsAfterAblation[i]);
  // Restore pre-ablation state so the ablated Workbench keeps its verified experience.
  const restoredPre = WorkspaceAController.restore(preAblation);
  if (!restoredPre.ok) throw new Error("restore after ablation failed: " + restoredPre.reason);
  ws = restoredPre.workspace;

  // ---- T3 oversight: RBAC, tenant, scope, budget
  const guestExec = track(ws.submit({ workbenchId: "wb-ordering", principalId: "guest", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "guest-exec" }));
  const auditorExec = track(ws.submit({ workbenchId: "wb-ordering", principalId: "auditor", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "auditor-exec" }));
  const unknownPrincipal = track(ws.submit({ workbenchId: "wb-ordering", principalId: "nobody", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "nobody-exec" }));
  const crossTenant = track(ws.submit({ workbenchId: "wb-ordering", principalId: "other-tenant-operator", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "cross-tenant" }));
  const outOfScope = track(ws.submit({ workbenchId: "wb-modular-poly", principalId: "executor-ordering", familyId: "modp-convolution", size: 1024, seed: SEED_RUN3, idempotencyKey: "out-of-scope" }));
  const scopedOk = track(ws.submit({ workbenchId: "wb-ordering", principalId: "executor-ordering", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "scoped-ok", phaseLabel: "RUN_3_SCOPED_EXECUTOR" }));
  const recoveryDenied = track(ws.submit({ workbenchId: "wb-ordering", principalId: "executor-ordering", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "executor-recover", mode: "RECOVERY" }));
  const guestAudit = ws.exportAudit("guest");
  const auditorAudit = ws.exportAudit("auditor");
  const deniedAudited = ["guest-exec", "auditor-exec", "nobody-exec", "cross-tenant", "out-of-scope", "executor-recover"].every((k) =>
    ws.audit.list().some((e) => e.eventType === "TRANSACTION_REJECTED" && e.detail.idempotencyKey === k)
  );

  // Budget cap: dedicated Workbench with a zero budget.
  ws.provision("workspace-operator", { workbenchId: "wb-budget-probe", tenantId: TENANT, specialization: "budget probe", families: [{ familyId: "int-sort", size: 20000 }], experienceCapacity: 2, budgetCostUnits: 0 });
  const overBudget = track(ws.submit({ workbenchId: "wb-budget-probe", principalId: "workspace-operator", familyId: "int-sort", size: 20000, seed: SEED_RUN1, idempotencyKey: "budget-probe" }));
  const probe = ws.workbench("wb-budget-probe");
  const budgetStateClean = probe.experienceRecordCount() === 0 && probe.accounting().committedCost === 0 && probe.committedReceipt(  "budget-probe") === null;

  // ---- T5 idempotency
  const committedRun2 = run2.get("int-sort")!;
  const orderingBefore = ws.workbench("wb-ordering").accounting();
  const orderingHeadBefore = ws.workbench("wb-ordering").experienceHead();
  const replay = track(ws.submit({ workbenchId: "wb-ordering", principalId: "workspace-operator", familyId: "int-sort", size: 20000, seed: SEED_RUN2, idempotencyKey: committedRun2.idempotencyKey, phaseLabel: "RUN_2_WARM" }));
  const orderingAfter = ws.workbench("wb-ordering").accounting();
  const conflict = track(ws.submit({ workbenchId: "wb-ordering", principalId: "workspace-operator", familyId: "int-sort", size: 20000, seed: 999999, idempotencyKey: committedRun2.idempotencyKey, phaseLabel: "RUN_2_WARM" }));
  const idem = {
    committedReceiptSha256: committedRun2.receiptSha256,
    replayStatus: replay.status,
    replayOfReceiptSha256: replay.replayOfReceiptSha256,
    replayReturnsExactCommittedReceipt: replay.status === "IDEMPOTENT_REPLAY" && replay.replayOfReceiptSha256 === committedRun2.receiptSha256 && replay.transactionId === committedRun2.transactionId && replay.deliveredOutputSha256 === committedRun2.deliveredOutputSha256,
    committedCostUnchanged: orderingBefore.committedCost === orderingAfter.committedCost,
    committedTransactionsUnchanged: orderingBefore.committedTransactions === orderingAfter.committedTransactions,
    experienceHeadUnchanged: orderingHeadBefore === ws.workbench("wb-ordering").experienceHead(),
    conflictingReplayRejected: conflict.status === "REJECTED" && conflict.reason === "REJECTED_IDEMPOTENCY_CONFLICT",
  };

  // ---- T6 failure containment, rollback, recovery
  const ordering = ws.workbench("wb-ordering");
  const faultHeadBefore = ordering.experienceHead();
  const faultRecordsBefore = ordering.experienceRecordCount();
  const faultAcctBefore = ordering.accounting();
  const siblingStateBefore = ["wb-linear-algebra", "wb-modular-poly"].map((id) => ({ id, head: ws.workbench(id).experienceHead(), acct: JSON.stringify(ws.workbench(id).accounting()) }));
  const fault = track(ws.submit({ workbenchId: "wb-ordering", principalId: "workspace-operator", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "ordering-fault", phaseLabel: "FAULT_INJECTED", faultInjection: "OUTPUT_CORRUPTION" }));
  const faultHeadAfter = ordering.experienceHead();
  const auditAfterFault = ws.audit.list();
  const rollbackAudited = auditAfterFault.some((e) => e.eventType === "TRANSACTION_ROLLED_BACK" && e.transactionId === fault.transactionId && e.outcome === "ROLLBACK_VERIFICATION_MISMATCH");
  const incidentAudited = auditAfterFault.some((e) => e.eventType === "INCIDENT_RECORDED" && e.transactionId === fault.transactionId);
  const siblingStateAfterFault = ["wb-linear-algebra", "wb-modular-poly"].map((id) => ({ id, head: ws.workbench(id).experienceHead(), acct: JSON.stringify(ws.workbench(id).accounting()) }));
  const siblingsUnaffected = siblingStateBefore.every((s, i) => s.head === siblingStateAfterFault[i].head && s.acct === siblingStateAfterFault[i].acct);
  const recovery = track(ws.submit({ workbenchId: "wb-ordering", principalId: "recovery-operator", familyId: "int-sort", size: 20000, seed: SEED_RUN3, idempotencyKey: "ordering-recovery", mode: "RECOVERY", phaseLabel: "RECOVERY" }));
  const budgetFault = track(ws.submit({ workbenchId: "wb-modular-poly", principalId: "workspace-operator", familyId: "modp-poly-square", size: 1024, seed: SEED_RUN3, idempotencyKey: "poly-budget-fault", faultInjection: "BUDGET_EXHAUSTION" }));
  const budgetFaultRecovery = track(ws.submit({ workbenchId: "wb-modular-poly", principalId: "recovery-operator", familyId: "modp-poly-square", size: 1024, seed: SEED_RUN3, idempotencyKey: "poly-budget-recovery", mode: "RECOVERY" }));
  const failureRecovery = {
    faultStatus: fault.status,
    faultReason: fault.reason,
    faultOracleBitExactOnCorruptedCopy: fault.oracleBitExact,
    faultExecutedRealCpu: fault.totalComputeCostCpuMs > 0,
    faultChargedCost: fault.chargedCostAtConfiguredRate,
    experienceHeadUnchangedByRollback: faultHeadBefore === faultHeadAfter && fault.experienceHeadBefore === fault.experienceHeadAfter,
    experienceRecordsUnchanged: faultRecordsBefore === ordering.experienceRecordCount(),
    experienceAdmission: fault.experienceAdmission,
    committedCostUnchangedByRollback: fault.committedCostBefore === fault.committedCostAfter,
    incurredCostIncreased: ordering.accounting().incurredCost > faultAcctBefore.incurredCost,
    rollbackAudited,
    incidentAudited,
    siblingsUnaffected,
    recoveryStatus: recovery.status,
    recoverySelectionSource: recovery.selectionSource,
    recoveryBitExact: recovery.transactionVerified,
    budgetFaultStatus: budgetFault.status,
    budgetFaultReason: budgetFault.reason,
    budgetFaultRecoveryStatus: budgetFaultRecovery.status,
  };

  // Final cold restart durability check.
  const finalSnap = ws.snapshot();
  const finalRestore = WorkspaceAController.restore(finalSnap);
  const finalRestartOk = finalRestore.ok && SPECS.every((s) => finalRestore.ok && finalRestore.workspace.workbench(s.workbenchId).experienceHead() === ws.workbench(s.workbenchId).experienceHead());

  const isolation = ws.isolationReport();

  // ---- evidence
  const oversight = {
    unauthorizedProvisionRejected: !unauthProvision.ok && unauthProvision.reason === "REJECTED_PERMISSION_DENIED",
    guestExecute: guestExec.reason,
    auditorExecute: auditorExec.reason,
    unknownPrincipal: unknownPrincipal.reason,
    crossTenant: crossTenant.reason,
    outOfScope: outOfScope.reason,
    scopedExecutorCommitted: scopedOk.status === "COMMITTED",
    executorRecoveryDenied: recoveryDenied.reason,
    guestAuditDenied: !guestAudit.ok,
    auditorAuditAllowed: auditorAudit.ok,
    deniedAttemptsAudited: deniedAudited,
    overBudgetStatus: overBudget.status,
    overBudgetReason: overBudget.reason,
    overBudgetStateClean: budgetStateClean,
  };
  const bundle = buildExecutiveEvidence({
    workspace: ws,
    families,
    ablations,
    oversight,
    idempotency: idem,
    failureRecovery,
    coldRestart: { betweenRun1AndRun2HeadsMatch: coldRestartHeadsMatch, tamperedSnapshotRejected: !tamperedRestore.ok, tamperedSnapshotReason: tamperedRestore.ok ? null : tamperedRestore.reason, finalRestartVerified: finalRestartOk },
  });
  const report = renderExecutiveReport(bundle);

  // T1
  {
    const ok =
      MULTI_WORKBENCH_TRANSACTION_CONTRACT === "aethel.multi-workbench-transaction/1" &&
      bundle.contract === "aethel.multi-workbench-transaction/1" &&
      bundle.boundaryStrip === BOUNDARY_STRIP &&
      report.includes(BOUNDARY_STRIP) &&
      TRUTH_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      TRUTH_BOUNDARIES.virtualSilicon === "SIMULATION_ONLY" &&
      TRUTH_BOUNDARIES.physicalChip === "NOT_ESTABLISHED" &&
      TRUTH_BOUNDARIES.acquisitionGate === "LOCKED (0 of 5)" &&
      allReceipts.every((r) => r.substrate === "CPU_LIVE");
    gates.push({ gate: "T1", status: ok ? "PASS" : "FAIL", detail: "contract " + bundle.contract + "; boundary strip verbatim; CPU_LIVE / SIMULATION_ONLY / NOT_ESTABLISHED intact; receipts=" + String(allReceipts.length) });
  }

  // T2
  {
    const ok =
      provisions.every((p) => p.ok) && listed.length === 3 &&
      !unauthProvision.ok &&
      [...run1.values()].every((r) => r.status === "COMMITTED" && r.selectionSource === "COLD_CHARACTERIZATION" && r.committedExperienceRecordSha256 !== null) &&
      foreignFamily.status === "REJECTED" && foreignFamily.reason === "REJECTED_FAMILY_NOT_OWNED" &&
      wrongSize.status === "REJECTED" && wrongSize.reason === "REJECTED_INVALID_SIZE" &&
      isolationAfterRun1.zeroCrossWorkbenchLeakage && isolation.zeroCrossWorkbenchLeakage && isolation.distinctPartitions &&
      SPECS.every((s) => ws.workbench(s.workbenchId).spec.tenantId === TENANT);
    gates.push({
      gate: "T2",
      status: ok ? "PASS" : "FAIL",
      detail: "provisioned=" + listed.map((w) => w.workbenchId + "[" + w.families.map((f) => f.familyId).join("+") + "]").join(", ") +
        "; unauthorized provision rejected=" + String(!unauthProvision.ok) + "; foreign family rejected=" + String(foreignFamily.reason) + "; unowned size rejected=" + String(wrongSize.reason) +
        "; zero cross-Workbench leakage=" + String(isolation.zeroCrossWorkbenchLeakage) + "; partitions=" + isolation.workbenches.map((w) => w.workbenchId + ":" + w.retainedSignatures.join("|")).join(" "),
    });
  }

  // T3
  {
    const ok =
      guestExec.reason === "REJECTED_PERMISSION_DENIED" && auditorExec.reason === "REJECTED_PERMISSION_DENIED" &&
      unknownPrincipal.reason === "REJECTED_UNKNOWN_PRINCIPAL" && crossTenant.reason === "REJECTED_TENANT_MISMATCH" &&
      outOfScope.reason === "REJECTED_WORKBENCH_SCOPE" && scopedOk.status === "COMMITTED" &&
      recoveryDenied.reason === "REJECTED_PERMISSION_DENIED" && !guestAudit.ok && auditorAudit.ok && deniedAudited &&
      overBudget.status === "ROLLED_BACK" && overBudget.reason === "ROLLBACK_BUDGET_EXHAUSTED" && budgetStateClean &&
      [guestExec, auditorExec, unknownPrincipal, crossTenant, outOfScope, recoveryDenied].every((r) => r.totalComputeCostCpuMs === 0);
    gates.push({ gate: "T3", status: ok ? "PASS" : "FAIL", detail: JSON.stringify(oversight) });
  }

  // T4
  {
    const improved = families.filter((f) => f.run2Improved).length;
    const bitExact = families.filter((f) => f.run1BitExact && f.run2BitExact).length;
    const warmReused = families.every((f) => f.run2ExperienceRecordSha256 !== null);
    const ablationOk = ablations.every((a) => a.ablatedReturnedToCold && a.siblings.every((s) => s.stayedWarm));
    const ok = families.length === 5 && improved === 5 && bitExact === 5 && warmReused && ablationOk && coldRestartHeadsMatch && siblingHeadsUnchangedByAblation && finalRestartOk && !tamperedRestore.ok;
    gates.push({
      gate: "T4",
      status: ok ? "PASS" : "FAIL",
      detail: "improved " + String(improved) + "/5; bit-exact " + String(bitExact) + "/5; coldRestartHeadsMatch=" + String(coldRestartHeadsMatch) + "; ablation returned to cold and siblings stayed warm=" + String(ablationOk) +
        "; sibling heads unchanged=" + String(siblingHeadsUnchangedByAblation) + " | " +
        families.map((f) => f.workbenchId + "/" + f.familyId + " R1=" + f.run1TotalComputeCostCpuMs.toFixed(3) + "ms R2=" + f.run2TotalComputeCostCpuMs.toFixed(3) + "ms (" + f.run2CostReductionFactor.toFixed(3) + "x) metric " + f.run1Metric.toFixed(3) + "->" + f.run2Metric.toFixed(3)).join("; ") +
        " | ablation " + ablations.map((a) => a.familyId + " cleared=" + a.ablatedTotalComputeCostCpuMs.toFixed(3) + "ms vs warm " + a.warmRun2TotalComputeCostCpuMs.toFixed(3) + "ms").join("; "),
    });
  }

  // T5
  {
    const ok = idem.replayReturnsExactCommittedReceipt && idem.committedCostUnchanged && idem.committedTransactionsUnchanged && idem.experienceHeadUnchanged && idem.conflictingReplayRejected;
    gates.push({ gate: "T5", status: ok ? "PASS" : "FAIL", detail: JSON.stringify(idem) });
  }

  // T6
  {
    const ok =
      fault.status === "ROLLED_BACK" && fault.reason === "ROLLBACK_VERIFICATION_MISMATCH" && fault.oracleBitExact === false && fault.totalComputeCostCpuMs > 0 &&
      fault.chargedCostAtConfiguredRate === 0 && failureRecovery.experienceHeadUnchangedByRollback && failureRecovery.experienceRecordsUnchanged &&
      fault.experienceAdmission === "NOT_ADMITTED_ROLLED_BACK" && rollbackAudited && incidentAudited && siblingsUnaffected &&
      recovery.status === "COMMITTED" && recovery.transactionVerified && recovery.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
      budgetFault.status === "ROLLED_BACK" && budgetFault.reason === "ROLLBACK_BUDGET_EXHAUSTED" && budgetFaultRecovery.status === "COMMITTED";
    gates.push({ gate: "T6", status: ok ? "PASS" : "FAIL", detail: JSON.stringify(failureRecovery) });
  }

  // T7
  {
    const auditText = ws.audit.serialize();
    const parsed = JSON.parse(auditText) as { entries: { outcome: string }[] };
    parsed.entries[2].outcome = "TAMPERED";
    const tampered = AuditLedger.deserialize(JSON.stringify(parsed));
    const intact = AuditLedger.deserialize(auditText);
    const spans = ws.observability.list();
    const retainedAuditTx = new Set(ws.audit.list().filter((e) => ["TRANSACTION_COMMITTED", "TRANSACTION_RECOVERY_COMMITTED", "TRANSACTION_ROLLED_BACK", "TRANSACTION_REJECTED", "TRANSACTION_IDEMPOTENT_REPLAY"].includes(e.eventType)).map((e) => e.transactionId));
    const spansCoverRetainedAudit = [...retainedAuditTx].every((id) => spans.some((s) => s.transactionId === id));
    const spansComplete = retainedAuditTx.size > 0 && spansCoverRetainedAudit &&
      spans.filter((s) => s.status === "COMMITTED").every((s) => ["PREPARE", "AUTHORIZE", "EXECUTE", "VERIFY", "ACCOUNT", "COMMIT"].every((st) => s.stages.some((x) => x.stage === st))) &&
      spans.filter((s) => s.status === "ROLLED_BACK").every((s) => s.stages.some((x) => x.stage === "ROLLBACK") && (s.stages.some((x) => x.stage === "ACCOUNT") || s.stages.some((x) => x.stage === "AUTHORIZE" && x.outcome === "BUDGET_EXHAUSTED_AT_ADMISSION"))) &&
      spans.filter((s) => s.status === "REJECTED").every((s) => s.stages.some((x) => x.stage === "PREPARE"));
    const acct = ws.costAccounting();
    const receiptsSealed = allReceipts.every((r) => verifyReceiptSeal(r));
    const bannedSavings = /achieved savings|projected savings|guaranteed savings|savings of/i;
    const bundleText = JSON.stringify(bundle) + report;
    const cleanClaims = !bannedSavings.test(bundleText.replace(/No achieved, projected, or guaranteed savings are claimed/g, ""));
    const ok = !tampered.ok && tampered.reason === "REJECTED_AUDIT_SEAL_MISMATCH" || false;
    const tamperDetected = !tampered.ok && intact.ok && ws.audit.verifyIntegrity().ok;
    const pass = tamperDetected && spansComplete && acct.workspaceEqualsSumOfWorkbenches && verifyExecutiveEvidenceSeal(bundle) && receiptsSealed && cleanClaims && ok === tamperDetected;
    gates.push({
      gate: "T7",
      status: pass ? "PASS" : "FAIL",
      detail: "audit entries=" + String(ws.audit.length) + " integrity=" + String(ws.audit.verifyIntegrity().ok) + "; tamper rejected=" + String(!tampered.ok) + (tampered.ok ? "" : " (" + tampered.reason + ")") +
        "; spans=" + String(spans.length) + " retainedAuditTransactions=" + String(retainedAuditTx.size) + " covered=" + String(spansCoverRetainedAudit) + " complete=" + String(spansComplete) + "; workspaceCommittedCost=" + String(acct.workspaceCommittedCost) + " sumOfWorkbenches=" + String(acct.sumOfWorkbenchCommittedCosts) +
        " equal=" + String(acct.workspaceEqualsSumOfWorkbenches) + " incurred=" + String(acct.workspaceIncurredCost) + "; receiptsSealed=" + String(receiptsSealed) +
        "; bundleSeal=" + String(verifyExecutiveEvidenceSeal(bundle)) + " cleanClaims=" + String(cleanClaims) + " bundleSha256=" + bundle.bundleSha256,
    });
  }

  // T8
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = new Set<string>();
    let gitError = "";
    let deletions = 0;
    if (!regressionMode) {
      try {
        for (const p of gitLines(root, ["diff", "--name-only", "origin/main...HEAD"])) changed.add(p);
        for (const p of gitLines(root, ["diff", "--name-only", "HEAD"])) changed.add(p);
        for (const p of gitLines(root, ["ls-files", "--others", "--exclude-standard"])) changed.add(p);
        changed.delete("tsconfig.tsbuildinfo");
        for (const args of [["diff", "--numstat", "origin/main"], ["diff", "--numstat", "HEAD"]]) {
          for (const line of gitLines(root, args).filter((l) => !l.endsWith("tsconfig.tsbuildinfo"))) {
            const d = Number(line.split("\t")[1]);
            if (!Number.isNaN(d)) deletions += d;
          }
        }
      } catch (err) {
        gitError = err instanceof Error ? err.message : String(err);
      }
    }
    const sealedTouches = [...changed].filter((p) => SEALED_PREFIXES.some((s) => p === s || p.startsWith(s)));
    const unexpected = [...changed].filter((p) => !M181_FILES.includes(p));
    const apiOrMigration = [...changed].filter((p) => p.startsWith("src/app/api/") || p.startsWith("db/"));
    const bannedPattern = new RegExp("\\b" + ["la", "yer"].join("") + "\\b|" + ["diag", "nos"].join(""), "i");
    const anyPattern = new RegExp(":\\s*" + ["an", "y"].join("") + "\\b|\\bas\\s+" + ["an", "y"].join("") + "\\b|<\\s*" + ["an", "y"].join("") + "\\s*>");
    const bannedHits: string[] = [];
    const anyHits: string[] = [];
    const missingFiles: string[] = [];
    for (const rel of M181_FILES) {
      const abs = resolve(root, rel);
      if (!existsSync(abs)) {
        missingFiles.push(rel);
        continue;
      }
      readFileSync(abs, "utf8").split(/\r?\n/).forEach((line, i) => {
        if (bannedPattern.test(line)) bannedHits.push(rel + ":" + String(i + 1));
        if (rel.endsWith(".ts") && anyPattern.test(line)) anyHits.push(rel + ":" + String(i + 1));
      });
    }
    const contentOk = missingFiles.length === 0 && bannedHits.length === 0 && anyHits.length === 0;
    const scopeOk = gitError === "" && sealedTouches.length === 0 && unexpected.length === 0 && apiOrMigration.length === 0 && deletions === 0;
    const ok = contentOk && (regressionMode || scopeOk);
    gates.push({ gate: "T8", status: ok ? "PASS" : "FAIL", detail: (regressionMode ? "regressionMode=1 prScope=skipped " : "") + "changed=" + String(changed.size) + " sealedTouches=" + String(sealedTouches.length) + " unexpectedFiles=" + String(unexpected.length) + (unexpected.length ? " [" + unexpected.join(",") + "]" : "") + " apiOrMigration=" + String(apiOrMigration.length) + " deletions=" + String(deletions) + " missingFiles=" + String(missingFiles.length) + (missingFiles.length ? " [" + missingFiles.join(",") + "]" : "") + " bannedHits=" + String(bannedHits.length) + (bannedHits.length ? " [" + bannedHits.join(",") + "]" : "") + " anyHits=" + String(anyHits.length) + (gitError ? " gitError=" + gitError : "") });
  }

  const passed = gates.filter((g) => g.status === "PASS").length;
  if (jsonMode) {
    process.stdout.write(JSON.stringify({ contract: bundle.contract, gates, passed, total: gates.length, bundleSha256: bundle.bundleSha256 }, null, 2) + "\n");
  } else {
    console.log("=== M181 Multi-Workbench Transaction Control Plane (" + bundle.contract + ") ===");
    console.log(report);
    for (const g of gates) console.log("[" + g.status + "] " + g.gate + ": " + g.detail);
    console.log("Gates passed: " + String(passed) + "/" + String(gates.length));
  }
  process.exit(passed === gates.length ? 0 : 1);
}

main();
