/**
 * M183 Verification Suite - Universal Failure Containment Protocol (F1-F8).
 *
 * Verifies:
 *   F1: Unexpected execution exception containment, quarantine, and safe isolated failover
 *   F2: Provisioning exception containment and clean subsequent retry
 *   F3: Persistence write failure containment + partial-write startup rollback recovery
 *   F4: Committed 1-byte tamper detection across ledger, snapshot, and metadata
 *   F5: Interrupted IN_FLIGHT crash recovery and idempotency preservation
 *   F6: Unsafe failover refusal (budget exhausted) + privileged RECOVERY_OPERATOR re-admission
 *   F7: Real CPU_LIVE Run 1 -> crash-restart -> Run 2 warm continuity (5/5 families) + portfolio reconciliation
 *   F8: Repo hygiene & honesty check (0 sealed touches, 0 deletions, 0 banned terms, 0 TS any)
 *
 * Usage:
 *   npx tsx scripts/check-m183-universal-failure-protocol.ts
 *   AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m183-universal-failure-protocol.ts
 */
import { execSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { hashOf, round3 } from "../src/lib/autonomous-optimization-proof/contract";
import {
  ATOMIC_SNAPSHOT_SCHEMA,
  BOUNDARY_STRIP,
  HONEST_SCOPE_LIMITS,
  NO_ACHIEVED_SAVINGS_CLAIM,
  UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
  UniversalFailureProtocolController,
  verifyContainedReceiptSeal,
  type CpuFamilyId,
  type PersistedSnapshotFile,
  type Principal,
} from "../src/lib/universal-failure-protocol";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

interface GateResult {
  readonly gate: string;
  readonly status: "PASS" | "FAIL";
  readonly detail: string;
}

interface FamilyComparison {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly workbenchId: string;
  readonly run1ComputeCostMs: number;
  readonly run2ComputeCostMs: number;
  readonly run2CostReductionFactor: number;
  readonly run1BitExact: boolean;
  readonly run2BitExact: boolean;
}

const ALL_FIVE_FAMILIES: readonly { readonly familyId: CpuFamilyId; readonly size: number }[] = [
  { familyId: "int-matmul", size: 192 },
  { familyId: "int-gram", size: 192 },
  { familyId: "int-sort", size: 20000 },
  { familyId: "modp-convolution", size: 1024 },
  { familyId: "modp-poly-square", size: 1024 },
];

const M183_FILES: readonly string[] = [
  "src/lib/universal-failure-protocol/contract.ts",
  "src/lib/universal-failure-protocol/atomic-store.ts",
  "src/lib/universal-failure-protocol/protocol.ts",
  "src/lib/universal-failure-protocol/index.ts",
  "scripts/check-m183-universal-failure-protocol.ts",
  "docs/m183-universal-failure-protocol.md",
];

const SEALED_PREFIXES: readonly string[] = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/lib/autonomous-optimization-proof/",
  "src/lib/multi-workbench-transaction/",
  "src/lib/autonomous-workbench-orchestrator/",
];

function flipOneByte(filePath: string): void {
  const buf = readFileSync(filePath);
  if (buf.length === 0) throw new Error("cannot tamper empty file: " + filePath);
  const idx = Math.min(24, buf.length - 1);
  buf[idx] = buf[idx] === 0x58 ? 0x59 : 0x58;
  writeFileSync(filePath, buf);
}

function makePrincipals(tenantId: string): {
  readonly executor: Principal;
  readonly operator: Principal;
  readonly auditor: Principal;
} {
  return {
    executor: {
      principalId: "p-executor",
      tenantId,
      role: "WORKBENCH_EXECUTOR",
    },
    operator: {
      principalId: "p-recovery-op",
      tenantId,
      role: "RECOVERY_OPERATOR",
    },
    auditor: {
      principalId: "p-auditor",
      tenantId,
      role: "AUDITOR",
    },
  };
}

function main(): void {
  const jsonMode = process.argv.includes("--json");
  const root = resolve(__dirname, "..");
  const workRoot = mkdtempSync(join(tmpdir(), "aethel-m183-"));
  const gates: GateResult[] = [];
  const comparisons: FamilyComparison[] = [];

  try {
    const tenantId = "tenant-m183";
    const principals = makePrincipals(tenantId);

    // =========================================================================
    // Store A: Fault containment, recovery, tamper detection, idempotency (F1-F6)
    // =========================================================================
    const storeADir = join(workRoot, "store-a");
    let ctrl = UniversalFailureProtocolController.create({
      storageDir: storeADir,
      workspaceId: "ws-m183-a",
      tenantId,
      repeats: 2,
      defaultBudgetCostUnits: 20,
      tenantBudgetCostUnits: 100,
      maxFailoverAttempts: 1,
      mismatchQuarantineThreshold: 2,
    });
    ctrl.registerPrincipal(principals.executor);
    ctrl.registerPrincipal(principals.operator);
    ctrl.registerPrincipal(principals.auditor);

    // -------------------------------------------------------------------------
    // F1: Unexpected execution exception containment + quarantine + isolated failover
    // -------------------------------------------------------------------------
    const f1Warmup = ctrl.submitContainedIntent({
      idempotencyKey: "f1-warmup-sort",
      principalId: principals.executor.principalId,
      familyId: "int-sort",
      size: 20000,
      seed: 101,
      phaseLabel: "f1-warmup",
    });
    const wbOrd1 = f1Warmup.workbenchId ?? "";
    const f1Faulted = ctrl.submitContainedIntent({
      idempotencyKey: "f1-exec-throw",
      principalId: principals.executor.principalId,
      familyId: "int-sort",
      size: 20000,
      seed: 102,
      phaseLabel: "f1-exec-throw",
      protocolFault: "EXECUTION_UNEXPECTED_THROW",
    });
    const wbOrd1Rec = ctrl.getWorkbenchRecord(wbOrd1);
    const wbOrd2 = f1Faulted.workbenchId ?? "";
    const f1Pass =
      f1Warmup.terminalState === "COMMITTED" &&
      verifyContainedReceiptSeal(f1Faulted) &&
      f1Faulted.terminalState === "FAILED_OVER_AND_COMMITTED" &&
      f1Faulted.failureClass === "EXECUTION_UNEXPECTED_EXCEPTION" &&
      f1Faulted.failoverAttempted === true &&
      f1Faulted.failoverSucceeded === true &&
      f1Faulted.failoverFromWorkbenchId === wbOrd1 &&
      wbOrd2 !== "" &&
      wbOrd2 !== wbOrd1 &&
      f1Faulted.verifiedBitExact === true &&
      f1Faulted.committed === true &&
      wbOrd1Rec !== null &&
      wbOrd1Rec.status === "QUARANTINED" &&
      wbOrd1Rec.quarantinedByFailureClass === "EXECUTION_UNEXPECTED_EXCEPTION";

    gates.push({
      gate: "F1",
      status: f1Pass ? "PASS" : "FAIL",
      detail:
        "terminal=" +
        f1Faulted.terminalState +
        " class=" +
        String(f1Faulted.failureClass) +
        " quarantined=" +
        wbOrd1 +
        "(" +
        String(wbOrd1Rec?.status) +
        ") failover=" +
        wbOrd2 +
        " bitExact=" +
        String(f1Faulted.verifiedBitExact),
    });

    // -------------------------------------------------------------------------
    // F2: Provisioning exception containment & clean retry
    // -------------------------------------------------------------------------
    const wbCountBeforeF2 = ctrl.listWorkbenchRecords().length;
    const f2Fail = ctrl.submitContainedIntent({
      idempotencyKey: "f2-prov-key",
      principalId: principals.executor.principalId,
      familyId: "modp-convolution",
      size: 1024,
      seed: 201,
      phaseLabel: "f2-prov-throw",
      protocolFault: "PROVISIONING_UNEXPECTED_THROW",
    });
    const wbCountAfterF2Fail = ctrl.listWorkbenchRecords().length;
    const f2Retry = ctrl.submitContainedIntent({
      idempotencyKey: "f2-prov-key",
      principalId: principals.executor.principalId,
      familyId: "modp-convolution",
      size: 1024,
      seed: 201,
      phaseLabel: "f2-prov-retry",
      protocolFault: "NONE",
    });
    const f2Pass =
      verifyContainedReceiptSeal(f2Fail) &&
      f2Fail.terminalState === "FAILED_CONTAINED" &&
      f2Fail.failureClass === "PROVISIONING_UNEXPECTED_EXCEPTION" &&
      f2Fail.committedCostUnits === 0 &&
      f2Fail.experienceAdmitted === false &&
      wbCountAfterF2Fail === wbCountBeforeF2 &&
      verifyContainedReceiptSeal(f2Retry) &&
      f2Retry.terminalState === "COMMITTED" &&
      f2Retry.retriedAfterInterruption === true &&
      f2Retry.verifiedBitExact === true &&
      f2Retry.workbenchId !== null;

    gates.push({
      gate: "F2",
      status: f2Pass ? "PASS" : "FAIL",
      detail:
        "first=" +
        f2Fail.terminalState +
        "(" +
        String(f2Fail.failureClass) +
        ") danglingWbs=" +
        String(wbCountAfterF2Fail - wbCountBeforeF2) +
        " retry=" +
        f2Retry.terminalState +
        " wb=" +
        String(f2Retry.workbenchId),
    });

    // -------------------------------------------------------------------------
    // F3: Persistence write failure containment + partial-write startup rollback recovery
    // -------------------------------------------------------------------------
    const epochBeforePersistFault = ctrl.store.getCommittedMetadata()?.committedEpoch ?? 0;
    const f3PersistFail = ctrl.submitContainedIntent({
      idempotencyKey: "f3-persist-fault",
      principalId: principals.executor.principalId,
      familyId: "modp-convolution",
      size: 1024,
      seed: 301,
      phaseLabel: "f3-persist-fault",
      protocolFault: "PERSISTENCE_WRITE_ERROR",
    });

    const committedBeforeCrash = ctrl.computePortfolioMetrics().portfolioVerifiedUsefulOutcomes;
    const metaBeforeCrash = ctrl.store.getCommittedMetadata();
    if (!metaBeforeCrash) throw new Error("missing metadata before simulated partial-write crash");

    // Simulate 3 partial-write crash artifacts on disk:
    // (1) Torn/incomplete trailing line appended to ledger.jsonl
    appendFileSync(ctrl.store.ledgerPath, '{"schema":"aethel.universal-failure-ledger/1","torn":true', "utf8");
    // (2) Orphaned staging .tmp file
    writeFileSync(join(storeADir, "metadata.json.tmp"), '{"partial":true}', "utf8");
    // (3) Uncommitted newer-epoch snapshot renamed before metadata.json rename (with .committed-prev intact)
    const snapOrd2Path = ctrl.store.snapshotFilePath(wbOrd2);
    const prevOrd2Path = ctrl.store.prevSnapshotFilePath(wbOrd2);
    const rawCommittedOrd2 = readFileSync(snapOrd2Path, "utf8");
    writeFileSync(prevOrd2Path, rawCommittedOrd2, "utf8");
    const parsedOrd2 = JSON.parse(rawCommittedOrd2) as PersistedSnapshotFile;
    const modifiedSnap = {
      ...parsedOrd2.snapshot,
      committedOutcomes: parsedOrd2.snapshot.committedOutcomes + 99,
    };
    const uncommittedSnapFile: PersistedSnapshotFile = {
      schema: ATOMIC_SNAPSHOT_SCHEMA,
      workbenchId: wbOrd2,
      committedEpoch: metaBeforeCrash.committedEpoch + 1,
      snapshot: modifiedSnap,
      snapshotSha256: hashOf(modifiedSnap),
    };
    writeFileSync(snapOrd2Path, JSON.stringify(uncommittedSnapFile), "utf8");

    const reopenedF3 = UniversalFailureProtocolController.open(storeADir);
    let f3Pass = false;
    let f3Notices = 0;
    if (reopenedF3.ok) {
      ctrl = reopenedF3.controller;
      f3Notices = reopenedF3.recoveryNotices.length;
      const committedAfterRecovery = ctrl.computePortfolioMetrics().portfolioVerifiedUsefulOutcomes;
      f3Pass =
        f3PersistFail.terminalState === "FAILED_CONTAINED" &&
        f3PersistFail.failureClass === "PERSISTENCE_WRITE_FAILURE" &&
        f3PersistFail.committedCostUnits === 0 &&
        f3PersistFail.experienceAdmitted === false &&
        epochBeforePersistFault > 0 &&
        f3Notices >= 3 &&
        reopenedF3.recoveryNotices.every((n) => n.failureClass === "PERSISTENCE_PARTIAL_WRITE_RECOVERED") &&
        committedAfterRecovery === committedBeforeCrash &&
        ctrl.computePortfolioMetrics().reconciled === true;
    }

    gates.push({
      gate: "F3",
      status: f3Pass ? "PASS" : "FAIL",
      detail:
        "writeFault=" +
        String(f3PersistFail.failureClass) +
        " partialWriteNotices=" +
        String(f3Notices) +
        " committedPreserved=" +
        String(committedBeforeCrash) +
        " reconciled=" +
        String(ctrl.computePortfolioMetrics().reconciled),
    });

    // -------------------------------------------------------------------------
    // F4: Committed 1-byte tamper detection across ledger, snapshot, and metadata
    // -------------------------------------------------------------------------
    const tamperLedgerDir = join(workRoot, "tamper-ledger");
    const tamperSnapDir = join(workRoot, "tamper-snapshot");
    const tamperMetaDir = join(workRoot, "tamper-metadata");
    cpSync(storeADir, tamperLedgerDir, { recursive: true });
    cpSync(storeADir, tamperSnapDir, { recursive: true });
    cpSync(storeADir, tamperMetaDir, { recursive: true });

    flipOneByte(join(tamperLedgerDir, "ledger.jsonl"));
    flipOneByte(join(tamperSnapDir, "snapshots", wbOrd2 + ".json"));
    flipOneByte(join(tamperMetaDir, "metadata.json"));

    const rLedger = UniversalFailureProtocolController.open(tamperLedgerDir);
    const rSnap = UniversalFailureProtocolController.open(tamperSnapDir);
    const rMeta = UniversalFailureProtocolController.open(tamperMetaDir);

    const f4Pass =
      !rLedger.ok &&
      rLedger.failureClass === "PERSISTENCE_COMMITTED_TAMPER" &&
      !rSnap.ok &&
      rSnap.failureClass === "PERSISTENCE_COMMITTED_TAMPER" &&
      !rMeta.ok &&
      rMeta.failureClass === "PERSISTENCE_COMMITTED_TAMPER";

    gates.push({
      gate: "F4",
      status: f4Pass ? "PASS" : "FAIL",
      detail:
        "ledger=" +
        (rLedger.ok ? "UNEXPECTED_OK" : rLedger.failureClass) +
        " snapshot=" +
        (rSnap.ok ? "UNEXPECTED_OK" : rSnap.failureClass) +
        " metadata=" +
        (rMeta.ok ? "UNEXPECTED_OK" : rMeta.failureClass),
    });

    // -------------------------------------------------------------------------
    // F5: Interrupted IN_FLIGHT crash recovery & idempotency preservation
    // -------------------------------------------------------------------------
    const inFlightReq = {
      idempotencyKey: "f5-inflight-key",
      principalId: principals.executor.principalId,
      familyId: "int-sort" as CpuFamilyId,
      size: 20000,
      seed: 501,
      phaseLabel: "f5-inflight",
    };
    ctrl.recordUnfinishedInFlightForCrashTest(inFlightReq);

    const reopenedF5 = UniversalFailureProtocolController.open(storeADir);
    let f5Pass = false;
    let f5Detail = "open_failed";
    if (reopenedF5.ok) {
      ctrl = reopenedF5.controller;
      const recoveredRec = ctrl.getIdempotencyRecord(inFlightReq.idempotencyKey);
      const retryCommitted = ctrl.submitContainedIntent(inFlightReq);
      const outcomesAfterCommit = ctrl.computePortfolioMetrics().portfolioVerifiedUsefulOutcomes;
      const replayCommitted = ctrl.submitContainedIntent(inFlightReq);
      const outcomesAfterReplay = ctrl.computePortfolioMetrics().portfolioVerifiedUsefulOutcomes;
      const conflictReceipt = ctrl.submitContainedIntent({
        ...inFlightReq,
        seed: 999,
      });

      f5Pass =
        reopenedF5.recoveredInFlightKeys.includes(inFlightReq.idempotencyKey) &&
        recoveredRec !== null &&
        recoveredRec.state === "RECOVERED_ABORTED_IN_FLIGHT" &&
        recoveredRec.receipt.committedCostUnits === 0 &&
        recoveredRec.receipt.experienceAdmitted === false &&
        retryCommitted.terminalState === "COMMITTED" &&
        retryCommitted.retriedAfterInterruption === true &&
        retryCommitted.verifiedBitExact === true &&
        replayCommitted.replayed === true &&
        replayCommitted.innerReceiptSha256 === retryCommitted.innerReceiptSha256 &&
        outcomesAfterReplay === outcomesAfterCommit &&
        conflictReceipt.terminalState === "FAILED_CONTAINED" &&
        conflictReceipt.rejectionReason === "REJECTED_IDEMPOTENCY_CONFLICT" &&
        conflictReceipt.committedCostUnits === 0;

      f5Detail =
        "recovered=" +
        String(recoveredRec?.state) +
        " retry=" +
        retryCommitted.terminalState +
        " replay=" +
        String(replayCommitted.replayed) +
        " conflict=" +
        String(conflictReceipt.rejectionReason);
    }

    gates.push({
      gate: "F5",
      status: f5Pass ? "PASS" : "FAIL",
      detail: f5Detail,
    });

    // -------------------------------------------------------------------------
    // F6: Unsafe failover refusal + privileged RECOVERY_OPERATOR re-admission
    // -------------------------------------------------------------------------
    const f6Warmup = ctrl.submitContainedIntent({
      idempotencyKey: "f6-la-warmup",
      principalId: principals.executor.principalId,
      familyId: "int-matmul",
      size: 192,
      seed: 601,
      phaseLabel: "f6-la-warmup",
    });
    const wbLa1 = f6Warmup.workbenchId ?? "";
    const spentNow = ctrl.computePortfolioMetrics().portfolioTotalCommittedCostUnits;
    // Exhaust tenant remaining budget so failover is unsafe.
    ctrl.setTenantBudgetCostUnits(spentNow);

    const f6Unsafe = ctrl.submitContainedIntent({
      idempotencyKey: "f6-unsafe-failover",
      principalId: principals.executor.principalId,
      familyId: "int-matmul",
      size: 192,
      seed: 602,
      phaseLabel: "f6-unsafe-failover",
      protocolFault: "EXECUTION_UNEXPECTED_THROW",
    });

    // Restore budget and verify privileged vs unprivileged recovery.
    ctrl.setTenantBudgetCostUnits(100);
    const unprivRecover = ctrl.recoverQuarantinedWorkbench(
      principals.executor.principalId,
      wbLa1,
      "executor attempt"
    );
    const privRecover = ctrl.recoverQuarantinedWorkbench(
      principals.operator.principalId,
      wbLa1,
      "operator verified recovery"
    );
    const postRecoverCommit = ctrl.submitContainedIntent({
      idempotencyKey: "f6-post-recover",
      principalId: principals.executor.principalId,
      familyId: "int-matmul",
      size: 192,
      seed: 603,
      phaseLabel: "f6-post-recover",
    });

    const f6Pass =
      f6Unsafe.terminalState === "FAILED_CONTAINED" &&
      f6Unsafe.failoverAttempted === true &&
      f6Unsafe.failoverSucceeded === false &&
      f6Unsafe.rejectionReason === "FAILOVER_REFUSED_TENANT_BUDGET_EXHAUSTED" &&
      f6Unsafe.committedCostUnits === 0 &&
      f6Unsafe.experienceAdmitted === false &&
      unprivRecover.ok === false &&
      unprivRecover.reason === "REJECTED_UNAUTHORIZED_RECOVERY" &&
      privRecover.ok === true &&
      privRecover.status === "RECOVERED" &&
      postRecoverCommit.terminalState === "COMMITTED" &&
      postRecoverCommit.workbenchId === wbLa1 &&
      postRecoverCommit.verifiedBitExact === true;

    gates.push({
      gate: "F6",
      status: f6Pass ? "PASS" : "FAIL",
      detail:
        "unsafeFailover=" +
        String(f6Unsafe.rejectionReason) +
        " unprivRecover=" +
        unprivRecover.reason +
        " privRecover=" +
        privRecover.status +
        " postRecoverCommit=" +
        postRecoverCommit.terminalState,
    });

    // =========================================================================
    // F7: Real CPU_LIVE Run 1 -> crash-restart -> Run 2 warm continuity (5/5) + portfolio
    // =========================================================================
    const storeBDir = join(workRoot, "store-b");
    const ctrlB1 = UniversalFailureProtocolController.create({
      storageDir: storeBDir,
      workspaceId: "ws-m183-b",
      tenantId,
      repeats: 3,
      defaultBudgetCostUnits: 50,
      tenantBudgetCostUnits: 200,
      maxFailoverAttempts: 1,
      mismatchQuarantineThreshold: 2,
    });
    ctrlB1.registerPrincipal(principals.executor);
    ctrlB1.registerPrincipal(principals.operator);

    const run1Map = new Map<CpuFamilyId, { wbId: string; ms: number; bitExact: boolean }>();
    for (let i = 0; i < ALL_FIVE_FAMILIES.length; i += 1) {
      const fam = ALL_FIVE_FAMILIES[i];
      const r1 = ctrlB1.submitContainedIntent({
        idempotencyKey: "f7-r1-" + fam.familyId,
        principalId: principals.executor.principalId,
        familyId: fam.familyId,
        size: fam.size,
        seed: 700 + i,
        phaseLabel: "f7-cold-run1",
      });
      run1Map.set(fam.familyId, {
        wbId: r1.workbenchId ?? "",
        ms: r1.computeCostMs,
        bitExact: r1.verifiedBitExact && r1.terminalState === "COMMITTED",
      });
    }

    // Full cold crash-restart from disk.
    const reopenedB = UniversalFailureProtocolController.open(storeBDir);
    if (!reopenedB.ok) {
      throw new Error("F7 reopen failed: " + reopenedB.reason);
    }
    const ctrlB2 = reopenedB.controller;

    for (let i = 0; i < ALL_FIVE_FAMILIES.length; i += 1) {
      const fam = ALL_FIVE_FAMILIES[i];
      const r1 = run1Map.get(fam.familyId);
      if (!r1) throw new Error("missing run1 for " + fam.familyId);
      const r2 = ctrlB2.submitContainedIntent({
        idempotencyKey: "f7-r2-" + fam.familyId,
        principalId: principals.executor.principalId,
        familyId: fam.familyId,
        size: fam.size,
        seed: 800 + i,
        phaseLabel: "f7-warm-run2",
      });
      comparisons.push({
        familyId: fam.familyId,
        size: fam.size,
        workbenchId: r2.workbenchId ?? "",
        run1ComputeCostMs: r1.ms,
        run2ComputeCostMs: r2.computeCostMs,
        run2CostReductionFactor: r2.computeCostMs > 0 ? round3(r1.ms / r2.computeCostMs) : 0,
        run1BitExact: r1.bitExact,
        run2BitExact: r2.verifiedBitExact && r2.terminalState === "COMMITTED",
      });
    }

    const portfolioB = ctrlB2.computePortfolioMetrics();
    const evidenceB = ctrlB2.buildEvidenceBundle();
    const { evidenceSha256, ...evidenceBody } = evidenceB;
    const evidenceSealValid = hashOf(evidenceBody) === evidenceSha256;

    const allBitExact = comparisons.every((c) => c.run1BitExact && c.run2BitExact);
    const allFaster = comparisons.every((c) => c.run2ComputeCostMs < c.run1ComputeCostMs);
    const f7Pass =
      comparisons.length === 5 &&
      allBitExact &&
      allFaster &&
      portfolioB.portfolioVerifiedUsefulOutcomes === 10 &&
      portfolioB.reconciled === true &&
      portfolioB.unverifiedAdmissions === 0 &&
      portfolioB.nonCommittedChargeMs === 0 &&
      evidenceSealValid &&
      evidenceB.noAchievedSavingsClaim === NO_ACHIEVED_SAVINGS_CLAIM &&
      HONEST_SCOPE_LIMITS.length >= 6;

    gates.push({
      gate: "F7",
      status: f7Pass ? "PASS" : "FAIL",
      detail:
        "families=5/5 bitExact=" +
        String(allBitExact) +
        " allWarmFaster=" +
        String(allFaster) +
        " outcomes=" +
        String(portfolioB.portfolioVerifiedUsefulOutcomes) +
        " totalMs=" +
        String(portfolioB.portfolioTotalComputeCostMs) +
        " reconciled=" +
        String(portfolioB.reconciled) +
        " evidenceSeal=" +
        String(evidenceSealValid),
    });

    // =========================================================================
    // F8: Repo hygiene & honesty check
    // =========================================================================
    const regressionMode = isMilestoneRegressionMode();
    let changedPaths: string[] = [];
    let deletedVsMain: string[] = [];
    let gitError = "";
    if (!regressionMode) {
      try {
        const changedRaw = execSync("git status --porcelain -uall", {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
        changedPaths = changedRaw
          .split("\n")
          .filter((l) => l.length > 3)
          .map((l) => l.slice(3).trim());

        const deletedRaw = execSync("git diff --name-only --diff-filter=D origin/main", {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
        deletedVsMain = deletedRaw
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
      } catch (err) {
        const stderr =
          err && typeof err === "object" && "stderr" in err
            ? String((err as { stderr?: unknown }).stderr ?? "").trim()
            : "";
        gitError = stderr || (err instanceof Error ? err.message : String(err));
      }
    }

    const sealedTouches = changedPaths.filter((p) =>
      SEALED_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix))
    );
    const nonM183Changes = changedPaths.filter(
      (p) => !M183_FILES.includes(p) && p !== "tsconfig.tsbuildinfo"
    );

    const bannedRegex = /\blayer\b|diagnos/i;
    const anyRegex = /(?::\s*any\b|\bas\s+any\b|<any>|\bany\[\])/;
    let bannedTermHits = 0;
    let tsAnyHits = 0;

    for (const rel of M183_FILES) {
      const full = resolve(root, rel);
      if (!existsSync(full)) {
        bannedTermHits += 1;
        continue;
      }
      const lines = readFileSync(full, "utf8").split("\n");
      for (const line of lines) {
        if (
          rel.endsWith("check-m183-universal-failure-protocol.ts") &&
          (line.includes("bannedRegex") || line.includes("anyRegex"))
        ) {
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
      nonM183Changes.length === 0;
    const f8Pass = contentOk && (regressionMode || scopeOk);

    gates.push({
      gate: "F8",
      status: f8Pass ? "PASS" : "FAIL",
      detail:
        (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
        "sealedTouches=" +
        String(sealedTouches.length) +
        " deletions=" +
        String(deletedVsMain.length) +
        " nonM183Changes=" +
        String(nonM183Changes.length) +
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
            contract: UNIVERSAL_FAILURE_PROTOCOL_CONTRACT,
            allPass,
            gates,
            familyComparisons: comparisons,
            portfolioMetrics: portfolioB,
            evidenceSha256: evidenceB.evidenceSha256,
          },
          null,
          2
        )
      );
    } else {
      console.log("M183 Universal Failure Containment Protocol (" + UNIVERSAL_FAILURE_PROTOCOL_CONTRACT + ")");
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
        "Portfolio (Store B): " +
          String(portfolioB.portfolioVerifiedUsefulOutcomes) +
          " verified outcomes / " +
          String(portfolioB.portfolioTotalComputeCostMs) +
          " ms (" +
          String(portfolioB.portfolioOutcomesPerComputeSecond) +
          " outcomes/s) | reconciled=" +
          String(portfolioB.reconciled) +
          " | unverifiedAdmissions=" +
          String(portfolioB.unverifiedAdmissions) +
          " | nonCommittedChargeMs=" +
          String(portfolioB.nonCommittedChargeMs)
      );
      console.log("Evidence SHA-256: " + evidenceB.evidenceSha256);
    }

    if (!allPass) {
      process.exitCode = 1;
    }
  } finally {
    rmSync(workRoot, { recursive: true, force: true });
  }
}

main();
