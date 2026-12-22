/**
 * M182 - Autonomous Multi-Workbench Orchestrator verification suite
 * (aethel.autonomous-workbench-orchestrator/1).
 *
 * Offline, self-contained gates O1-O8. Any gate that is not PASS forces exit 1.
 *
 * Usage:
 *   npx tsx scripts/check-m182-autonomous-workbench-orchestrator.ts
 *   npx tsx scripts/check-m182-autonomous-workbench-orchestrator.ts --json
 *   AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m182-autonomous-workbench-orchestrator.ts
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { round3 } from "../src/lib/autonomous-optimization-proof/contract";
import { warmJit } from "../src/lib/autonomous-optimization-proof";
import { verifyReceiptSeal } from "../src/lib/multi-workbench-transaction";
import {
  AUTONOMOUS_ORCHESTRATOR_CONTRACT,
  AutonomousWorkbenchOrchestrator,
  BOUNDARY_STRIP,
  DurableLedgerStore,
  HONEST_SCOPE_LIMITS,
  NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES,
  buildOrchestratorExecutiveEvidence,
  renderOrchestratorExecutiveReport,
  verifyDecisionSeal,
  verifyOrchestratorExecutiveEvidenceSeal,
  type CpuFamilyId,
  type OrchestrationDecision,
  type OrchestratorFamilyComparison,
} from "../src/lib/autonomous-workbench-orchestrator";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const M182_FILES: readonly string[] = [
  "src/lib/autonomous-workbench-orchestrator/contract.ts",
  "src/lib/autonomous-workbench-orchestrator/durable-ledger.ts",
  "src/lib/autonomous-workbench-orchestrator/orchestrator.ts",
  "src/lib/autonomous-workbench-orchestrator/index.ts",
  "scripts/check-m182-autonomous-workbench-orchestrator.ts",
  "docs/m182-autonomous-workbench-orchestrator.md",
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
  "src/lib/autonomous-optimization-proof/",
  "src/lib/multi-workbench-transaction/",
];

const TENANT = "tenant-compute-optimization";

const WORKLOAD_FAMILIES: readonly { readonly familyId: CpuFamilyId; readonly size: number }[] = [
  { familyId: "int-matmul", size: 192 },
  { familyId: "int-gram", size: 192 },
  { familyId: "int-sort", size: 20000 },
  { familyId: "modp-convolution", size: 1024 },
  { familyId: "modp-poly-square", size: 1024 },
];

interface GateResult {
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
    })
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch (err) {
    const stderr =
      err && typeof err === "object" && "stderr" in err
        ? String((err as { stderr?: unknown }).stderr ?? "").trim()
        : "";
    throw new Error("git " + args.join(" ") + " failed" + (stderr ? ": " + stderr : ""));
  }
}

function main(): void {
  const root = process.cwd();
  const jsonMode = process.argv.includes("--json");
  const gates: GateResult[] = [];
  const tempRoot = mkdtempSync(join(tmpdir(), "aethel-m182-"));
  const primaryDir = join(tempRoot, "primary");
  const tamperLedgerDir = join(tempRoot, "tamper-ledger");
  const tamperSnapshotDir = join(tempRoot, "tamper-snapshot");

  try {
    warmJit(["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"]);

    // Instantiate fresh orchestrator backed by primaryDir on disk.
    let orch = new AutonomousWorkbenchOrchestrator({
      workspaceId: "workspace-a-m182",
      tenantId: TENANT,
      storageDir: primaryDir,
      repeats: 3,
      faultQuarantineThreshold: 2,
      defaultBudgetCostUnits: 1000,
      defaultExperienceCapacity: 4,
    });

    orch.registerPrincipal({ principalId: "operator", tenantId: TENANT, role: "WORKSPACE_OPERATOR" });
    orch.registerPrincipal({ principalId: "executor", tenantId: TENANT, role: "WORKBENCH_EXECUTOR" });
    orch.registerPrincipal({ principalId: "auditor", tenantId: TENANT, role: "AUDITOR" });
    orch.registerPrincipal({ principalId: "recovery-op", tenantId: TENANT, role: "RECOVERY_OPERATOR" });
    orch.registerPrincipal({ principalId: "guest", tenantId: TENANT, role: "UNPRIVILEGED" });
    orch.registerPrincipal({ principalId: "other-tenant-op", tenantId: "tenant-other", role: "WORKSPACE_OPERATOR" });

    // =========================================================================
    // O1: Autonomous on-demand provisioning & routing + RBAC/tenant oversight
    // =========================================================================
    const refusedGuest = orch.submitIntent({
      principalId: "guest",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 182000,
      idempotencyKey: "m182:refuse:guest",
    });
    const refusedAuditor = orch.submitIntent({
      principalId: "auditor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182000,
      idempotencyKey: "m182:refuse:auditor",
    });
    const refusedUnknown = orch.submitIntent({
      principalId: "unknown-caller",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182000,
      idempotencyKey: "m182:refuse:unknown",
    });
    const refusedCrossTenant = orch.submitIntent({
      principalId: "other-tenant-op",
      tenantId: "tenant-other",
      familyId: "int-matmul",
      size: 192,
      seed: 182000,
      idempotencyKey: "m182:refuse:cross-tenant",
    });
    const refusedZeroBudget = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 182000,
      maxCostMs: 0,
      idempotencyKey: "m182:refuse:zero-budget",
    });

    const allRefusalsZeroCpu = [
      refusedGuest,
      refusedAuditor,
      refusedUnknown,
      refusedCrossTenant,
      refusedZeroBudget,
    ].every(
      (d) =>
        d.routingAction === "REJECTED" &&
        d.receipt.status === "REJECTED" &&
        d.receipt.totalComputeCostCpuMs === 0 &&
        d.receipt.chargedCostAtConfiguredRate === 0 &&
        verifyDecisionSeal(d) &&
        verifyReceiptSeal(d.receipt)
    );

    const run1Decisions = new Map<CpuFamilyId, OrchestrationDecision>();
    for (const wf of WORKLOAD_FAMILIES) {
      const dec = orch.submitIntent({
        principalId: "executor",
        tenantId: TENANT,
        familyId: wf.familyId,
        size: wf.size,
        seed: 182001,
        idempotencyKey: "m182:run1:" + wf.familyId,
        phaseLabel: "run1-cold",
      });
      run1Decisions.set(wf.familyId, dec);
    }

    const provisionedCount = [...run1Decisions.values()].filter(
      (d) => d.routingAction === "PROVISIONED_ON_DEMAND" && d.provisionedNewWorkbench
    ).length;
    const routedCount = [...run1Decisions.values()].filter(
      (d) => d.routingAction === "ROUTED_EXISTING" && !d.provisionedNewWorkbench
    ).length;
    const allRun1Committed = [...run1Decisions.values()].every(
      (d) =>
        d.receipt.status === "COMMITTED" &&
        d.receipt.oracleBitExact === true &&
        d.receipt.selectionSource === "COLD_CHARACTERIZATION" &&
        verifyDecisionSeal(d) &&
        verifyReceiptSeal(d.receipt)
    );

    const o1Pass =
      allRefusalsZeroCpu &&
      refusedGuest.receipt.reason === "REJECTED_PERMISSION_DENIED" &&
      refusedAuditor.receipt.reason === "REJECTED_PERMISSION_DENIED" &&
      refusedUnknown.receipt.reason === "REJECTED_UNKNOWN_PRINCIPAL" &&
      refusedCrossTenant.receipt.reason === "REJECTED_TENANT_MISMATCH" &&
      refusedZeroBudget.receipt.reason === "REJECTED_BUDGET_CAP" &&
      provisionedCount === 3 &&
      routedCount === 2 &&
      allRun1Committed &&
      orch.listWorkbenchRecords().length === 3;

    gates.push({
      gate: "O1",
      status: o1Pass ? "PASS" : "FAIL",
      detail:
        "provisioned=" +
        String(provisionedCount) +
        " routedExisting=" +
        String(routedCount) +
        " run1Committed5of5=" +
        String(allRun1Committed) +
        " refusalsZeroCpu=" +
        String(allRefusalsZeroCpu),
    });

    // =========================================================================
    // O2: Durable on-disk ledger + true cold crash-restart replay
    // =========================================================================
    const preCrashHead = orch.ledgerHeadSha256();
    const preCrashCount = orch.listLedgerEntries().length;
    const preCrashWorkbenches = orch.listWorkbenchRecords().map((w) => ({
      workbenchId: w.workbenchId,
      expHead: orch.controller().workbench(w.workbenchId).experienceHead(),
      committedCost: orch.controller().workbench(w.workbenchId).accounting().committedCost,
      expCount: orch.controller().workbench(w.workbenchId).experienceRecordCount(),
    }));

    // Copy pristine disk state for tamper tests in O3 before modifying anything further.
    cpSync(primaryDir, tamperLedgerDir, { recursive: true });
    cpSync(primaryDir, tamperSnapshotDir, { recursive: true });

    // Simulate full process crash by dropping all in-memory references and recovering from disk.
    const recovered = AutonomousWorkbenchOrchestrator.recoverFromDisk(primaryDir);
    let o2Pass = false;
    if (recovered.ok) {
      orch = recovered.orchestrator;
      const postCrashHead = orch.ledgerHeadSha256();
      const postCrashCount = orch.listLedgerEntries().length;
      const workbenchesMatch = preCrashWorkbenches.every((before) => {
        const afterWb = orch.controller().workbench(before.workbenchId);
        return (
          afterWb.experienceHead() === before.expHead &&
          afterWb.accounting().committedCost === before.committedCost &&
          afterWb.experienceRecordCount() === before.expCount
        );
      });
      o2Pass =
        postCrashHead === preCrashHead &&
        postCrashCount === preCrashCount &&
        recovered.restoredWorkbenchIds.length === 3 &&
        workbenchesMatch;
    }

    gates.push({
      gate: "O2",
      status: o2Pass ? "PASS" : "FAIL",
      detail: recovered.ok
        ? "replayedEntries=" +
          String(recovered.replayedLedgerEntries) +
          " restoredWorkbenches=" +
          String(recovered.restoredWorkbenchIds.length) +
          " headMatch=" +
          String(recovered.ledgerHeadSha256 === preCrashHead)
        : "recoverFailed=" + recovered.reason,
    });

    // =========================================================================
    // O3: On-disk ledger & snapshot 1-byte tamper detection
    // =========================================================================
    const ledgerFile = join(tamperLedgerDir, "ledger.jsonl");
    const rawLedger = readFileSync(ledgerFile, "utf8");
    const midIdx = Math.floor(rawLedger.length / 2);
    const flippedChar = rawLedger[midIdx] === "a" ? "b" : "a";
    writeFileSync(
      ledgerFile,
      rawLedger.slice(0, midIdx) + flippedChar + rawLedger.slice(midIdx + 1),
      "utf8"
    );
    const tamperLedgerResult = AutonomousWorkbenchOrchestrator.recoverFromDisk(tamperLedgerDir);

    const snapFile = join(tamperSnapshotDir, "snapshots", "wb-linear-algebra-01.json");
    const rawSnap = readFileSync(snapFile, "utf8");
    const snapMid = Math.floor(rawSnap.length / 2);
    const snapFlipped = rawSnap[snapMid] === "1" ? "2" : "1";
    writeFileSync(
      snapFile,
      rawSnap.slice(0, snapMid) + snapFlipped + rawSnap.slice(snapMid + 1),
      "utf8"
    );
    const tamperSnapResult = AutonomousWorkbenchOrchestrator.recoverFromDisk(tamperSnapshotDir);

    const o3Pass = !tamperLedgerResult.ok && !tamperSnapResult.ok;
    gates.push({
      gate: "O3",
      status: o3Pass ? "PASS" : "FAIL",
      detail:
        "ledgerTamperRejected=" +
        String(!tamperLedgerResult.ok) +
        "(" +
        (tamperLedgerResult.ok ? "NONE" : tamperLedgerResult.reason) +
        ") snapshotTamperRejected=" +
        String(!tamperSnapResult.ok) +
        "(" +
        (tamperSnapResult.ok ? "NONE" : tamperSnapResult.reason) +
        ")",
    });

    // =========================================================================
    // O4: Post-crash idempotency (exact replay + conflicting payload refusal)
    // =========================================================================
    const originalMatmul = run1Decisions.get("int-matmul");
    if (!originalMatmul) throw new Error("missing run1 int-matmul decision");
    const costBeforeReplay = orch.controller().workbench(originalMatmul.selectedWorkbenchId ?? "").accounting().committedCost;

    const replayDecision = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 182001,
      idempotencyKey: "m182:run1:int-matmul",
      phaseLabel: "run1-cold",
    });
    const costAfterReplay = orch.controller().workbench(originalMatmul.selectedWorkbenchId ?? "").accounting().committedCost;

    const conflictDecision = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 999999,
      idempotencyKey: "m182:run1:int-matmul",
      phaseLabel: "run1-conflict",
    });

    const o4Pass =
      replayDecision.routingAction === "IDEMPOTENT_REPLAY" &&
      replayDecision.receipt.status === "IDEMPOTENT_REPLAY" &&
      replayDecision.receipt.replayOfReceiptSha256 === originalMatmul.receipt.receiptSha256 &&
      costAfterReplay === costBeforeReplay &&
      conflictDecision.routingAction === "REJECTED" &&
      conflictDecision.receipt.reason === "REJECTED_IDEMPOTENCY_CONFLICT" &&
      conflictDecision.receipt.totalComputeCostCpuMs === 0;

    gates.push({
      gate: "O4",
      status: o4Pass ? "PASS" : "FAIL",
      detail:
        "replayMatchedReceipt=" +
        String(replayDecision.receipt.replayOfReceiptSha256 === originalMatmul.receipt.receiptSha256) +
        " zeroSecondCharge=" +
        String(costAfterReplay === costBeforeReplay) +
        " conflictRejected=" +
        String(conflictDecision.receipt.reason === "REJECTED_IDEMPOTENCY_CONFLICT"),
    });

    // =========================================================================
    // O5: Post-crash warm CPU_LIVE Run 2 (5/5 improved) + causal ablation
    // =========================================================================
    const run2Decisions = new Map<CpuFamilyId, OrchestrationDecision>();
    const comparisons: OrchestratorFamilyComparison[] = [];

    for (const wf of WORKLOAD_FAMILIES) {
      const r1 = run1Decisions.get(wf.familyId);
      if (!r1) throw new Error("missing run1 for " + wf.familyId);
      const r2 = orch.submitIntent({
        principalId: "executor",
        tenantId: TENANT,
        familyId: wf.familyId,
        size: wf.size,
        seed: 182002,
        idempotencyKey: "m182:run2:" + wf.familyId,
        phaseLabel: "run2-warm-post-crash",
      });
      run2Decisions.set(wf.familyId, r2);
      const factor =
        r2.receipt.totalComputeCostCpuMs > 0
          ? round3(r1.receipt.totalComputeCostCpuMs / r2.receipt.totalComputeCostCpuMs)
          : 0;
      comparisons.push({
        familyId: wf.familyId,
        size: wf.size,
        workbenchId: r2.selectedWorkbenchId ?? "none",
        run1RoutingAction: r1.routingAction,
        run2RoutingAction: r2.routingAction,
        run1SelectionSource: r1.receipt.selectionSource ?? "NONE",
        run2SelectionSource: r2.receipt.selectionSource ?? "NONE",
        run1ComputeCostMs: r1.receipt.totalComputeCostCpuMs,
        run2ComputeCostMs: r2.receipt.totalComputeCostCpuMs,
        run2CostReductionFactor: factor,
        run1BitExact: r1.receipt.oracleBitExact === true,
        run2BitExact: r2.receipt.oracleBitExact === true,
        run2Improved: r2.receipt.totalComputeCostCpuMs < r1.receipt.totalComputeCostCpuMs,
      });
    }

    const allRun2WarmAndImproved = comparisons.every(
      (c) =>
        c.run2RoutingAction === "ROUTED_EXISTING" &&
        c.run2SelectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
        c.run1BitExact &&
        c.run2BitExact &&
        c.run2Improved
    );

    // Causal ablation: clear wb-linear-algebra-01 only; confirm it returns to cold while peers stay warm.
    const ablateRes = orch.ablateWorkbenchExperience("operator", "wb-linear-algebra-01");
    const ablatedMatmul = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-matmul",
      size: 192,
      seed: 182003,
      idempotencyKey: "m182:ablation:int-matmul",
      phaseLabel: "ablation-cold",
    });
    const peerSortWarm = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182003,
      idempotencyKey: "m182:ablation:peer-int-sort",
      phaseLabel: "ablation-peer-warm",
    });
    const peerPolyWarm = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "modp-convolution",
      size: 1024,
      seed: 182003,
      idempotencyKey: "m182:ablation:peer-modp-conv",
      phaseLabel: "ablation-peer-warm",
    });

    const ablationVerified =
      ablateRes.ok &&
      ablatedMatmul.receipt.selectionSource === "COLD_CHARACTERIZATION" &&
      ablatedMatmul.receipt.oracleBitExact === true &&
      peerSortWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
      peerSortWarm.receipt.oracleBitExact === true &&
      peerPolyWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
      peerPolyWarm.receipt.oracleBitExact === true;

    const o5Pass = allRun2WarmAndImproved && ablationVerified;
    gates.push({
      gate: "O5",
      status: o5Pass ? "PASS" : "FAIL",
      detail:
        "run2Warm5of5=" +
        String(allRun2WarmAndImproved) +
        " ablationReturnedCold=" +
        String(ablatedMatmul.receipt.selectionSource === "COLD_CHARACTERIZATION") +
        " peersStayedWarm=" +
        String(
          peerSortWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
            peerPolyWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE"
        ),
    });

    // =========================================================================
    // O6: Autonomous fault quarantine, isolated failover, audited re-admission
    // =========================================================================
    const fault1 = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182004,
      idempotencyKey: "m182:fault:sort-1",
      phaseLabel: "fault-injection-1",
      faultInjection: "OUTPUT_CORRUPTION",
    });
    const fault2 = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182005,
      idempotencyKey: "m182:fault:sort-2",
      phaseLabel: "fault-injection-2",
      faultInjection: "OUTPUT_CORRUPTION",
    });

    const quarantinedRecord = orch.workbenchRecord("wb-ordering-01");
    const quarantineTriggered =
      fault1.receipt.status === "ROLLED_BACK" &&
      fault1.receipt.reason === "ROLLBACK_VERIFICATION_MISMATCH" &&
      fault1.receipt.chargedCostAtConfiguredRate === 0 &&
      fault2.receipt.status === "ROLLED_BACK" &&
      fault2.receipt.reason === "ROLLBACK_VERIFICATION_MISMATCH" &&
      fault2.receipt.chargedCostAtConfiguredRate === 0 &&
      fault2.quarantinedWorkbenchId === "wb-ordering-01" &&
      quarantinedRecord?.healthState === "QUARANTINED";

    // Next int-sort intent must automatically fail over to a freshly provisioned isolated replacement.
    const failoverDecision = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182006,
      idempotencyKey: "m182:failover:sort-1",
      phaseLabel: "failover-commit",
    });
    const failoverVerified =
      failoverDecision.routingAction === "FAILOVER_PROVISIONED" &&
      failoverDecision.provisionedNewWorkbench &&
      failoverDecision.failoverFromWorkbenchId === "wb-ordering-01" &&
      failoverDecision.selectedWorkbenchId === "wb-ordering-02" &&
      failoverDecision.receipt.status === "COMMITTED" &&
      failoverDecision.receipt.oracleBitExact === true;

    // Unprivileged and executor recovery attempts must be refused.
    const deniedRecoveryGuest = orch.readmitWorkbench("guest", "wb-ordering-01", "unauthorized attempt");
    const deniedRecoveryExecutor = orch.readmitWorkbench("executor", "wb-ordering-01", "executor attempt");
    const recoveryRefusalsOk =
      !deniedRecoveryGuest.ok &&
      deniedRecoveryGuest.reason === "REJECTED_PERMISSION_DENIED" &&
      !deniedRecoveryExecutor.ok &&
      deniedRecoveryExecutor.reason === "REJECTED_PERMISSION_DENIED" &&
      orch.workbenchRecord("wb-ordering-01")?.healthState === "QUARANTINED";

    // Privileged recovery operator re-admits wb-ordering-01; verify it executes bit-exact again.
    const readmit = orch.readmitWorkbench("recovery-op", "wb-ordering-01", "fault root cause cleared");
    const postRecoveryCommit = orch.submitIntent({
      principalId: "executor",
      tenantId: TENANT,
      familyId: "int-sort",
      size: 20000,
      seed: 182007,
      idempotencyKey: "m182:post-recovery:sort-1",
      phaseLabel: "post-recovery-commit",
    });
    const readmissionVerified =
      readmit.ok &&
      readmit.newState === "ACTIVE" &&
      postRecoveryCommit.selectedWorkbenchId === "wb-ordering-01" &&
      postRecoveryCommit.receipt.status === "COMMITTED" &&
      postRecoveryCommit.receipt.oracleBitExact === true &&
      postRecoveryCommit.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE";

    const o6Pass =
      quarantineTriggered && failoverVerified && recoveryRefusalsOk && readmissionVerified;
    gates.push({
      gate: "O6",
      status: o6Pass ? "PASS" : "FAIL",
      detail:
        "quarantined=" +
        String(quarantineTriggered) +
        " failoverTo=" +
        String(failoverDecision.selectedWorkbenchId) +
        " unprivRecoveryRefused=" +
        String(recoveryRefusalsOk) +
        " readmittedAndCommitted=" +
        String(readmissionVerified),
    });

    // =========================================================================
    // O7: Portfolio metric reconciliation + sealed executive evidence bundle
    // =========================================================================
    const ledgerFinalVerify = DurableLedgerStore.verifyOnDiskLedger(primaryDir);
    const portfolio = orch.portfolioMetrics();
    const isolation = orch.isolationReport();

    const evidence = buildOrchestratorExecutiveEvidence({
      orchestrator: orch,
      familyComparisons: comparisons,
      crashRecovery: {
        replayedEntries: recovered.ok ? recovered.replayedLedgerEntries : 0,
        restoredWorkbenches: recovered.ok ? recovered.restoredWorkbenchIds.length : 0,
        exactStateRestored: o2Pass,
      },
      tamperDetection: {
        ledgerOneByteTamperRejected: !tamperLedgerResult.ok,
        snapshotOneByteTamperRejected: !tamperSnapResult.ok,
      },
      idempotency: {
        postCrashExactReplay: replayDecision.routingAction === "IDEMPOTENT_REPLAY",
        zeroSecondCharge: costAfterReplay === costBeforeReplay,
        conflictingPayloadRejected: conflictDecision.receipt.reason === "REJECTED_IDEMPOTENCY_CONFLICT",
      },
      faultFailoverAndRecovery: {
        quarantineTriggered,
        failoverWorkbenchId: failoverDecision.selectedWorkbenchId ?? "none",
        unprivilegedRecoveryRefused: recoveryRefusalsOk,
        readmittedAndCommitted: readmissionVerified,
      },
      ablation: {
        ablatedWorkbenchId: "wb-linear-algebra-01",
        ablatedReturnedToCold: ablatedMatmul.receipt.selectionSource === "COLD_CHARACTERIZATION",
        peersStayedWarm:
          peerSortWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE" &&
          peerPolyWarm.receipt.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE",
      },
    });
    const evidenceSealOk = verifyOrchestratorExecutiveEvidenceSeal(evidence);
    const renderedReport = renderOrchestratorExecutiveReport(evidence);

    const o7Pass =
      ledgerFinalVerify.ok &&
      portfolio.reconciliationExact &&
      portfolio.portfolioVerifiedUsefulOutcomes === portfolio.sumOfWorkbenchOutcomes &&
      portfolio.portfolioTotalComputeCostMs === portfolio.sumOfWorkbenchComputeCostMs &&
      portfolio.warmOverColdEfficiencyRatio > 1 &&
      isolation.zeroCrossWorkbenchLeakage &&
      evidenceSealOk &&
      evidence.contract === AUTONOMOUS_ORCHESTRATOR_CONTRACT &&
      evidence.boundaryStrip === BOUNDARY_STRIP &&
      evidence.truthBoundaries === TRUTH_BOUNDARIES &&
      evidence.noAchievedSavingsClaim === NO_ACHIEVED_SAVINGS_CLAIM &&
      evidence.honestScopeLimits === HONEST_SCOPE_LIMITS &&
      renderedReport.includes(BOUNDARY_STRIP) &&
      renderedReport.includes(evidence.evidenceSha256);

    gates.push({
      gate: "O7",
      status: o7Pass ? "PASS" : "FAIL",
      detail:
        "outcomes=" +
        String(portfolio.portfolioVerifiedUsefulOutcomes) +
        " costMs=" +
        String(portfolio.portfolioTotalComputeCostMs) +
        " outcomesPerSec=" +
        String(portfolio.portfolioOutcomesPerComputeSecond) +
        " warmOverCold=" +
        String(portfolio.warmOverColdEfficiencyRatio) +
        "x reconciled=" +
        String(portfolio.reconciliationExact) +
        " sealOk=" +
        String(evidenceSealOk),
    });

    // =========================================================================
    // O8: Repo hygiene & honesty check
    // =========================================================================
    const regressionMode = isMilestoneRegressionMode();
    let changedVsMain: string[] = [];
    let deletedVsMain: string[] = [];
    let gitError = "";
    if (!regressionMode) {
      try {
        changedVsMain = gitLines(root, ["diff", "--name-only", "origin/main"]);
        deletedVsMain = gitLines(root, ["diff", "--diff-filter=D", "--name-only", "origin/main"]);
      } catch (err) {
        gitError = err instanceof Error ? err.message : String(err);
      }
    }
    const sealedTouches = changedVsMain.filter((f) =>
      SEALED_PREFIXES.some((p) => f === p || f.startsWith(p))
    );
    const nonM182Changes = changedVsMain.filter((f) => !M182_FILES.includes(f));

    let bannedTermHits = 0;
    let tsAnyHits = 0;
    const bannedRegex = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos", "i");
    const anyRegex = new RegExp("(?:^|[^a-zA-Z0-9_])(:\\s*" + "any\\b|as\\s+" + "any\\b|<\\s*" + "any\\s*>)");

    for (const rel of M182_FILES) {
      const full = resolve(root, rel);
      if (!existsSync(full)) {
        bannedTermHits += 1;
        continue;
      }
      const content = readFileSync(full, "utf8");
      // Exclude the regex literal line in this verification script itself.
      const lines = content.split("\n");
      for (const line of lines) {
        if (rel.endsWith("check-m182-autonomous-workbench-orchestrator.ts") && line.includes("bannedRegex")) {
          continue;
        }
        if (rel.endsWith("check-m182-autonomous-workbench-orchestrator.ts") && line.includes("anyRegex")) {
          continue;
        }
        if (bannedRegex.test(line)) bannedTermHits += 1;
        if (rel.endsWith(".ts") && anyRegex.test(line)) tsAnyHits += 1;
      }
    }

    const contentOk = bannedTermHits === 0 && tsAnyHits === 0;
    const scopeOk =
      gitError === "" &&
      sealedTouches.length === 0 &&
      deletedVsMain.length === 0 &&
      nonM182Changes.length === 0;
    const o8Pass = contentOk && (regressionMode || scopeOk);

    gates.push({
      gate: "O8",
      status: o8Pass ? "PASS" : "FAIL",
      detail:
        (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
        "sealedTouches=" +
        String(sealedTouches.length) +
        " deletions=" +
        String(deletedVsMain.length) +
        " nonM182Changes=" +
        String(nonM182Changes.length) +
        " bannedTerms=" +
        String(bannedTermHits) +
        " tsAny=" +
        String(tsAnyHits) +
        (gitError ? " gitError=" + gitError : ""),
    });

    const allPass = gates.every((g) => g.status === "PASS");
    if (jsonMode) {
      console.log(
        JSON.stringify(
          {
            contract: AUTONOMOUS_ORCHESTRATOR_CONTRACT,
            allPass,
            gates,
            familyComparisons: comparisons,
            portfolioMetrics: portfolio,
            evidenceSha256: evidence.evidenceSha256,
          },
          null,
          2
        )
      );
    } else {
      console.log("M182 Autonomous Multi-Workbench Orchestrator (" + AUTONOMOUS_ORCHESTRATOR_CONTRACT + ")");
      console.log("Boundary: " + BOUNDARY_STRIP);
      console.log("");
      for (const g of gates) {
        console.log("[" + g.status + "] " + g.gate + ": " + g.detail);
      }
      console.log("");
      console.log("Run 1 (cold) vs Post-Crash Warm Run 2 (CPU_LIVE):");
      for (const c of comparisons) {
        console.log(
          "  " +
            c.familyId.padEnd(18) +
            " | " +
            c.workbenchId.padEnd(21) +
            " | Run1=" +
            String(c.run1ComputeCostMs).padStart(8) +
            " ms -> Run2=" +
            String(c.run2ComputeCostMs).padStart(7) +
            " ms (" +
            String(c.run2CostReductionFactor) +
            "x) | bitExact=" +
            String(c.run1BitExact && c.run2BitExact)
        );
      }
      console.log("");
      console.log(
        "Portfolio: " +
          String(portfolio.portfolioVerifiedUsefulOutcomes) +
          " verified outcomes / " +
          String(portfolio.portfolioTotalComputeCostMs) +
          " ms (" +
          String(portfolio.portfolioOutcomesPerComputeSecond) +
          " outcomes/s) | Cold->Warm efficiency: " +
          String(portfolio.warmOverColdEfficiencyRatio) +
          "x | Reconciled=" +
          String(portfolio.reconciliationExact)
      );
      console.log("Evidence SHA-256: " + evidence.evidenceSha256);
      console.log("Summary: " + String(gates.filter((g) => g.status === "PASS").length) + "/" + String(gates.length) + " PASS");
    }

    if (!allPass) {
      process.exitCode = 1;
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

main();
