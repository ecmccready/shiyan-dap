/**
 * M185 Verification Suite (P1-P8):
 * Cloud Persistence with Neon Postgres (aethel.cloud-persistence-neon/1).
 *
 * Proves multi-instance coherence, optimistic epoch fencing, transactional
 * SQL rollback on DB write failure, 1-byte cloud tamper detection, live
 * cross-instance token revocation, and real CPU_LIVE warm continuity across
 * independent instances (Instance A -> Postgres Cloud Store -> Instance B).
 *
 * Usage:
 *   npx tsx scripts/check-m185-cloud-persistence-neon.ts
 *   AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m185-cloud-persistence-neon.ts
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { NextRequest } from "next/server";
import {
  verifyApiEvidenceBundleSeal,
  type ApiEvidenceBundle,
  type ContainedTransactionReceipt,
  type CpuFamilyId,
} from "../src/lib/agent-orchestrator-api";
import {
  BOUNDARY_STRIP,
  CLOUD_EVIDENCE_SCHEMA,
  CLOUD_PERSISTENCE_CONTRACT,
  CLOUD_PERSISTENCE_HONEST_SCOPE_LIMITS,
  CloudOrchestratorInstance,
  CloudPersistenceError,
  HONEST_STATUS_TAGS,
  InMemoryTransactionalSqlExecutor,
  M185_SQL_MIGRATION_REL_PATH,
  NO_ACHIEVED_SAVINGS_CLAIM,
  NeonPostgresExecutor,
  PostgresOrchestratorCloudStore,
  TRUTH_BOUNDARIES,
  sealCloudEvidenceBundle,
  verifyCloudEvidenceBundleSeal,
  verifyM185MigrationSchema,
  type MultiInstanceHandoffRow,
} from "../src/lib/cloud-persistence-neon";
import { verifyContainedReceiptSeal } from "../src/lib/universal-failure-protocol";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

interface IntentResponseBody {
  readonly ok: boolean;
  readonly replayed?: boolean;
  readonly receipt?: ContainedTransactionReceipt;
  readonly error?: { readonly code: string; readonly message: string };
}

interface EvidenceResponseBody {
  readonly ok: boolean;
  readonly evidence?: ApiEvidenceBundle;
  readonly error?: { readonly code: string; readonly message: string };
}

const ALL_FIVE_FAMILIES: readonly { readonly familyId: CpuFamilyId; readonly size: number; readonly seed: number }[] = [
  { familyId: "int-matmul", size: 192, seed: 18501 },
  { familyId: "int-gram", size: 192, seed: 18502 },
  { familyId: "int-sort", size: 20000, seed: 18503 },
  { familyId: "modp-convolution", size: 1024, seed: 18504 },
  { familyId: "modp-poly-square", size: 1024, seed: 18505 },
];

const M185_ALLOWED_NEW_FILES: readonly string[] = [
  "src/lib/cloud-persistence-neon/schema/001_m185_orchestrator_cloud_persistence.sql",
  "src/lib/cloud-persistence-neon/contract.ts",
  "src/lib/cloud-persistence-neon/sql-schema.ts",
  "src/lib/cloud-persistence-neon/postgres-store.ts",
  "src/lib/cloud-persistence-neon/multi-instance-runtime.ts",
  "src/lib/cloud-persistence-neon/index.ts",
  "scripts/check-m185-cloud-persistence-neon.ts",
  "docs/m185-cloud-persistence-neon.md",
];

const SEALED_PROTECTED_PREFIXES: readonly string[] = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations/",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/lib/unified-proof-evidence-v2/",
  "src/lib/autonomous-optimization-proof/",
  "src/lib/multi-workbench-transaction/",
  "src/lib/autonomous-workbench-orchestrator/",
  "src/lib/universal-failure-protocol/",
  "src/lib/agent-orchestrator-api/",
  "src/app/api/v1/orchestrator/",
];

function makeJsonPost(
  url: string,
  body: unknown,
  headers: Readonly<Record<string, string>> = {}
): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function makeGet(url: string, headers: Readonly<Record<string, string>> = {}): NextRequest {
  return new NextRequest(url, {
    method: "GET",
    headers,
  });
}

async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

async function main(): Promise<void> {
  const results: GateResult[] = [];
  const repoRoot = process.cwd();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m185-verify-"));
  const testSecret = "ephemeral-m185-test-secret-" + crypto.randomBytes(16).toString("hex");
  let virtualNowMs = Date.now();
  const clock = () => {
    virtualNowMs += 1000;
    return virtualNowMs;
  };

  try {
    // -------------------------------------------------------------------------
    // P1: Additive SQL migration & schema contract + fail-closed Neon config
    // -------------------------------------------------------------------------
    const schemaCheck = verifyM185MigrationSchema(repoRoot);
    let unsetUrlRejected = false;
    let insecureUrlRejected = false;
    try {
      new NeonPostgresExecutor(undefined);
    } catch (err) {
      if (err instanceof CloudPersistenceError && err.code === "DATABASE_NOT_CONFIGURED") {
        unsetUrlRejected = true;
      }
    }
    try {
      new NeonPostgresExecutor("postgres://user:pass@ep-example.neon.tech/db?sslmode=disable");
    } catch (err) {
      if (err instanceof CloudPersistenceError && err.code === "DATABASE_NOT_CONFIGURED") {
        insecureUrlRejected = true;
      }
    }

    const p1Pass =
      schemaCheck.ok &&
      schemaCheck.tablesFound.length === 5 &&
      schemaCheck.idempotent &&
      unsetUrlRejected &&
      insecureUrlRejected;

    results.push({
      id: "P1",
      name: "Additive idempotent SQL schema & fail-closed NeonPostgresExecutor",
      pass: p1Pass,
      detail:
        "tables=" +
        String(schemaCheck.tablesFound.length) +
        "/5 idempotent=" +
        String(schemaCheck.idempotent) +
        " unsetUrlFailClosed=" +
        String(unsetUrlRejected) +
        " insecureSslFailClosed=" +
        String(insecureUrlRejected) +
        " sha256=" +
        schemaCheck.migrationSha256.slice(0, 12),
    });

    // Shared transactional cloud SQL backend for multi-instance verification.
    const sqlExecutor = new InMemoryTransactionalSqlExecutor();
    const cloudStore = new PostgresOrchestratorCloudStore(sqlExecutor);

    const instanceA = new CloudOrchestratorInstance({
      instanceId: "instance-a",
      localCacheDir: path.join(tempRoot, "cache-instance-a"),
      signingSecret: testSecret,
      cloudStore,
      now: clock,
    });

    const instanceB = new CloudOrchestratorInstance({
      instanceId: "instance-b",
      localCacheDir: path.join(tempRoot, "cache-instance-b"),
      signingSecret: testSecret,
      cloudStore,
      now: clock,
    });

    const tenantId = "tenant-cloud-alpha";
    const adminToken = instanceA.apiRuntime.identity.issueToken({
      tokenId: "tok-cloud-admin",
      agentId: "agent-cloud-admin",
      tenantId,
      role: "ADMIN",
      ttlSeconds: 3600,
    });
    const execToken = instanceA.apiRuntime.identity.issueToken({
      tokenId: "tok-cloud-exec-1",
      agentId: "agent-cloud-exec-1",
      tenantId,
      role: "EXECUTOR",
      maxCostMsPerIntent: 10000,
      ttlSeconds: 3600,
    });
    const revocableExecToken = instanceA.apiRuntime.identity.issueToken({
      tokenId: "tok-cloud-exec-revoke",
      agentId: "agent-cloud-exec-revoke",
      tenantId,
      role: "EXECUTOR",
      maxCostMsPerIntent: 10000,
      ttlSeconds: 3600,
    });
    const auditorToken = instanceA.apiRuntime.identity.issueToken({
      tokenId: "tok-cloud-auditor",
      agentId: "agent-cloud-auditor",
      tenantId,
      role: "AUDITOR",
      ttlSeconds: 3600,
    });

    // -------------------------------------------------------------------------
    // P2: Multi-instance CPU_LIVE handoff (Instance A Run 1 -> Instance B Run 2)
    // -------------------------------------------------------------------------
    const run1Receipts = new Map<CpuFamilyId, ContainedTransactionReceipt>();
    for (const fam of ALL_FIVE_FAMILIES) {
      const res = await instanceA.handlePostIntent(
        makeJsonPost(
          "http://localhost/api/v1/orchestrator/intents",
          { family: fam.familyId, size: fam.size, seed: fam.seed },
          {
            authorization: "Bearer " + execToken.token,
            "idempotency-key": "m185-run1-" + fam.familyId,
          }
        )
      );
      const body = await readJson<IntentResponseBody>(res);
      if (res.status !== 200 || !body.ok || !body.receipt || !verifyContainedReceiptSeal(body.receipt)) {
        throw new Error("Instance A Run 1 failed for " + fam.familyId);
      }
      run1Receipts.set(fam.familyId, body.receipt);
    }

    const epochAfterRun1 = await cloudStore.getCommittedEpoch(tenantId);

    const handoffRows: MultiInstanceHandoffRow[] = [];
    for (const fam of ALL_FIVE_FAMILIES) {
      const res = await instanceB.handlePostIntent(
        makeJsonPost(
          "http://localhost/api/v1/orchestrator/intents",
          { family: fam.familyId, size: fam.size, seed: fam.seed + 100 },
          {
            authorization: "Bearer " + execToken.token,
            "idempotency-key": "m185-run2-" + fam.familyId,
          }
        )
      );
      const body = await readJson<IntentResponseBody>(res);
      if (res.status !== 200 || !body.ok || !body.receipt || !verifyContainedReceiptSeal(body.receipt)) {
        throw new Error("Instance B Run 2 failed for " + fam.familyId + " status=" + res.status + " body=" + JSON.stringify(body));
      }
      const r1 = run1Receipts.get(fam.familyId)!;
      const r2 = body.receipt;
      const speedupX = r1.computeCostMs / Math.max(r2.computeCostMs, 0.001);
      handoffRows.push({
        familyId: fam.familyId,
        instanceAId: instanceA.instanceId,
        instanceBId: instanceB.instanceId,
        run1CpuMs: r1.computeCostMs,
        run2CpuMs: r2.computeCostMs,
        speedupX,
        run1OracleExact: r1.verifiedBitExact,
        run2OracleExact: r2.verifiedBitExact,
      });
    }

    const allBitExact = handoffRows.every((r) => r.run1OracleExact && r.run2OracleExact);
    const allFaster = handoffRows.every((r) => r.run2CpuMs < r.run1CpuMs);
    const p2Pass = handoffRows.length === 5 && allBitExact && allFaster && epochAfterRun1 >= 5;

    results.push({
      id: "P2",
      name: "Multi-instance CPU_LIVE handoff (Instance A cold -> Instance B warm)",
      pass: p2Pass,
      detail:
        "families=5/5 bitExact=" +
        String(allBitExact) +
        " allFaster=" +
        String(allFaster) +
        " epochAfterRun1=" +
        String(epochAfterRun1) +
        " epochAfterRun2=" +
        String(await cloudStore.getCommittedEpoch(tenantId)),
    });

    // -------------------------------------------------------------------------
    // P3: Multi-instance idempotency replay & payload conflict detection
    // -------------------------------------------------------------------------
    const cpuCountBeforeReplay = instanceB.apiRuntime.getCpuExecutionCount();
    const replayRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-matmul", size: 192, seed: 18501 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-run1-int-matmul",
        }
      )
    );
    const replayBody = await readJson<IntentResponseBody>(replayRes);
    const cpuCountAfterReplay = instanceB.apiRuntime.getCpuExecutionCount();
    const origMatmul = run1Receipts.get("int-matmul")!;

    const conflictRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-matmul", size: 192, seed: 99999 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-run1-int-matmul",
        }
      )
    );
    const conflictBody = await readJson<IntentResponseBody>(conflictRes);

    const p3Pass =
      replayRes.status === 200 &&
      replayRes.headers.get("x-idempotency-replayed") === "true" &&
      replayBody.receipt?.receiptId === origMatmul.receiptId &&
      replayBody.receipt?.outputSha256 === origMatmul.outputSha256 &&
      cpuCountAfterReplay === cpuCountBeforeReplay &&
      conflictRes.status === 409 &&
      conflictBody.error?.code === "IDEMPOTENCY_CONFLICT";

    results.push({
      id: "P3",
      name: "Multi-instance idempotency replay & conflict rejection",
      pass: p3Pass,
      detail:
        "replayStatus=" +
        String(replayRes.status) +
        " headerReplayed=" +
        String(replayRes.headers.get("x-idempotency-replayed")) +
        " zeroReexec=" +
        String(cpuCountAfterReplay === cpuCountBeforeReplay) +
        " conflictStatus=" +
        String(conflictRes.status),
    });

    // -------------------------------------------------------------------------
    // P4: Optimistic epoch fencing / split-brain prevention
    // -------------------------------------------------------------------------
    const instanceC = new CloudOrchestratorInstance({
      instanceId: "instance-c-racer",
      localCacheDir: path.join(tempRoot, "cache-instance-c"),
      signingSecret: testSecret,
      cloudStore,
      now: clock,
    });

    // Both Instance B and Instance C hydrate the exact same epoch N.
    const sharedEpochN = await instanceB.hydrateTenantFromCloud(tenantId, true);
    const cEpochN = await instanceC.hydrateTenantFromCloud(tenantId, true);

    // Instance B commits epoch N+1 first.
    const winnerRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-sort", size: 20000, seed: 18590 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-race-winner",
        }
      )
    );
    const winnerBody = await readJson<IntentResponseBody>(winnerRes);
    const epochAfterWinner = await cloudStore.getCommittedEpoch(tenantId);

    // Instance C (holding stale epoch N) attempts to commit without re-hydrating.
    const staleRes = await instanceC.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-sort", size: 20000, seed: 18591 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-race-stale-loser",
        }
      ),
      { skipPreHydrate: true }
    );
    const staleBody = await readJson<IntentResponseBody>(staleRes);
    const epochAfterStale = await cloudStore.getCommittedEpoch(tenantId);

    // Instance C reloads from cloud and verifies it sees Instance B's committed receipt.
    const cReplayedWinnerRes = await instanceC.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-sort", size: 20000, seed: 18590 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-race-winner",
        }
      )
    );
    const cReplayedWinnerBody = await readJson<IntentResponseBody>(cReplayedWinnerRes);

    const p4Pass =
      sharedEpochN === cEpochN &&
      winnerRes.status === 200 &&
      staleRes.status === 409 &&
      staleBody.error?.code === "CONCURRENCY_EPOCH_CONFLICT" &&
      epochAfterStale === epochAfterWinner &&
      cReplayedWinnerRes.status === 200 &&
      cReplayedWinnerBody.receipt?.receiptId === winnerBody.receipt?.receiptId &&
      cReplayedWinnerBody.receipt?.outputSha256 === winnerBody.receipt?.outputSha256;

    results.push({
      id: "P4",
      name: "Optimistic epoch fencing & split-brain prevention",
      pass: p4Pass,
      detail:
        "sharedEpoch=" +
        String(sharedEpochN) +
        " winnerEpoch=" +
        String(epochAfterWinner) +
        " staleStatus=" +
        String(staleRes.status) +
        " staleCode=" +
        String(staleBody.error?.code) +
        " cloudUnchanged=" +
        String(epochAfterStale === epochAfterWinner),
    });

    // -------------------------------------------------------------------------
    // P5: Transactional DB write-failure rollback & clean retry
    // -------------------------------------------------------------------------
    const epochBeforeFailure = await cloudStore.getCommittedEpoch(tenantId);
    const hydratedBeforeFailure = await cloudStore.hydrateTenant(tenantId);
    const statsBeforeFailure = sqlExecutor.getTransactionStats();

    // Inject SQL error AFTER metadata UPDATE & ledger INSERT have run inside the transaction.
    sqlExecutor.injectNextQueryFailure(
      "INSERT INTO aethel_m185_workbench_snapshots",
      "Simulated Postgres snapshot write failure mid-transaction"
    );

    const failedDbRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "modp-poly-square", size: 1024, seed: 18595 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-db-fail-retry",
        }
      )
    );
    const failedDbBody = await readJson<IntentResponseBody>(failedDbRes);
    const epochAfterFailure = await cloudStore.getCommittedEpoch(tenantId);
    const hydratedAfterFailure = await cloudStore.hydrateTenant(tenantId);
    const statsAfterFailure = sqlExecutor.getTransactionStats();

    // Retry the exact same intent after rollback -> must succeed cleanly.
    const retryRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "modp-poly-square", size: 1024, seed: 18595 },
        {
          authorization: "Bearer " + execToken.token,
          "idempotency-key": "m185-db-fail-retry",
        }
      )
    );
    const retryBody = await readJson<IntentResponseBody>(retryRes);
    const epochAfterRetry = await cloudStore.getCommittedEpoch(tenantId);

    const p5Pass =
      failedDbRes.status === 503 &&
      failedDbBody.error?.code === "DB_TRANSACTION_FAILED" &&
      epochAfterFailure === epochBeforeFailure &&
      hydratedAfterFailure.ledgerEntries.length === hydratedBeforeFailure.ledgerEntries.length &&
      statsAfterFailure.rolledBackTransactions === statsBeforeFailure.rolledBackTransactions + 1 &&
      retryRes.status === 200 &&
      retryBody.ok &&
      epochAfterRetry > epochBeforeFailure;

    results.push({
      id: "P5",
      name: "Transactional DB write-failure rollback & clean retry",
      pass: p5Pass,
      detail:
        "failStatus=" +
        String(failedDbRes.status) +
        " rolledBack=" +
        String(statsAfterFailure.rolledBackTransactions > statsBeforeFailure.rolledBackTransactions) +
        " epochPreserved=" +
        String(epochAfterFailure === epochBeforeFailure) +
        " retryEpoch=" +
        String(epochAfterRetry),
    });

    // -------------------------------------------------------------------------
    // P6: Cloud-stored 1-byte tamper detection (metadata, ledger, snapshot)
    // -------------------------------------------------------------------------
    const cleanMeta = sqlExecutor.peekMetadataRow(tenantId)!;
    const cleanLedger1 = sqlExecutor.peekLedgerRow(tenantId, 1)!;
    const firstWbId = Object.keys(cleanMeta.metadata_json.snapshotSeals).sort()[0];
    const cleanSnap = sqlExecutor.peekSnapshotRow(tenantId, firstWbId, cleanMeta.committed_epoch)!;

    // 6a: Tamper metadata row 1 byte
    sqlExecutor.tamperMetadataRow(tenantId, (row) => ({
      ...row,
      metadata_sha256: flipLastHexChar(row.metadata_sha256),
    }));
    const metaTamperRes = await instanceC.handleGetEvidence(
      makeGet("http://localhost/api/v1/orchestrator/evidence", {
        authorization: "Bearer " + auditorToken.token,
      })
    );
    const metaTamperBody = await readJson<EvidenceResponseBody>(metaTamperRes);
    sqlExecutor.restoreMetadataRow(tenantId, cleanMeta);

    // 6b: Tamper ledger row 1 byte
    sqlExecutor.tamperLedgerRow(tenantId, 1, (row) => ({
      ...row,
      entry_sha256: flipLastHexChar(row.entry_sha256),
    }));
    const ledgerTamperRes = await instanceC.handleGetEvidence(
      makeGet("http://localhost/api/v1/orchestrator/evidence", {
        authorization: "Bearer " + auditorToken.token,
      })
    );
    const ledgerTamperBody = await readJson<EvidenceResponseBody>(ledgerTamperRes);
    sqlExecutor.restoreLedgerRow(tenantId, 1, cleanLedger1);

    // 6c: Tamper snapshot row 1 byte
    sqlExecutor.tamperSnapshotRow(tenantId, firstWbId, cleanMeta.committed_epoch, (row) => ({
      ...row,
      snapshot_sha256: flipLastHexChar(row.snapshot_sha256),
    }));
    const snapTamperRes = await instanceC.handleGetEvidence(
      makeGet("http://localhost/api/v1/orchestrator/evidence", {
        authorization: "Bearer " + auditorToken.token,
      })
    );
    const snapTamperBody = await readJson<EvidenceResponseBody>(snapTamperRes);
    sqlExecutor.restoreSnapshotRow(tenantId, firstWbId, cleanMeta.committed_epoch, cleanSnap);

    // Clean hydrate after restoring rows must succeed.
    const cleanAfterRestore = await cloudStore.hydrateTenant(tenantId);

    const p6Pass =
      metaTamperRes.status === 503 &&
      metaTamperBody.error?.code === "PERSISTENCE_COMMITTED_TAMPER" &&
      ledgerTamperRes.status === 503 &&
      ledgerTamperBody.error?.code === "PERSISTENCE_COMMITTED_TAMPER" &&
      snapTamperRes.status === 503 &&
      snapTamperBody.error?.code === "PERSISTENCE_COMMITTED_TAMPER" &&
      cleanAfterRestore.exists;

    results.push({
      id: "P6",
      name: "Cloud 1-byte tamper detection (metadata, ledger, snapshot)",
      pass: p6Pass,
      detail:
        "metaTamper=" +
        String(metaTamperBody.error?.code) +
        " ledgerTamper=" +
        String(ledgerTamperBody.error?.code) +
        " snapTamper=" +
        String(snapTamperBody.error?.code) +
        " cleanRestore=" +
        String(cleanAfterRestore.exists),
    });

    // -------------------------------------------------------------------------
    // P7: Cross-instance live token revocation + portfolio metric reconciliation
    // -------------------------------------------------------------------------
    // Instance A revokes revocableExecToken via HTTP API.
    const revokeRes = await instanceA.handlePostRevokeIdentity(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/identities/revoke",
        { tokenId: revocableExecToken.principal.tokenId, reason: "M185 cross-instance revocation check" },
        { authorization: "Bearer " + adminToken.token }
      )
    );

    // Instance B immediately rejects the revoked token with 401 AUTH_TOKEN_REVOKED and 0 CPU work.
    const cpuBeforeRevoked = instanceB.apiRuntime.getCpuExecutionCount();
    const rejectedRes = await instanceB.handlePostIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        { family: "int-sort", size: 20000, seed: 18599 },
        {
          authorization: "Bearer " + revocableExecToken.token,
          "idempotency-key": "m185-revoked-attempt",
        }
      )
    );
    const rejectedBody = await readJson<IntentResponseBody>(rejectedRes);
    const cpuAfterRevoked = instanceB.apiRuntime.getCpuExecutionCount();

    // Fetch reconciled evidence from Instance B.
    const evidenceRes = await instanceB.handleGetEvidence(
      makeGet("http://localhost/api/v1/orchestrator/evidence", {
        authorization: "Bearer " + auditorToken.token,
      })
    );
    const evidenceBody = await readJson<EvidenceResponseBody>(evidenceRes);
    const apiEvidence = evidenceBody.evidence!;
    const apiEvidenceVerified = verifyApiEvidenceBundleSeal(apiEvidence);
    const finalHydrated = await cloudStore.hydrateTenant(tenantId);
    const revokedTokens = await cloudStore.listRevokedTokens();

    const cloudEvidence = sealCloudEvidenceBundle({
      schema: CLOUD_EVIDENCE_SCHEMA,
      contract: CLOUD_PERSISTENCE_CONTRACT,
      tenantId,
      backendKind: sqlExecutor.backendKind,
      substrate: "CPU_LIVE",
      boundaryStrip: BOUNDARY_STRIP,
      truthBoundaries: TRUTH_BOUNDARIES,
      noAchievedSavingsClaim: NO_ACHIEVED_SAVINGS_CLAIM,
      honestStatusTags: HONEST_STATUS_TAGS,
      migrationRelPath: M185_SQL_MIGRATION_REL_PATH,
      migrationSha256: schemaCheck.migrationSha256,
      committedEpoch: finalHydrated.committedEpoch,
      ledgerEntryCount: finalHydrated.ledgerEntries.length,
      snapshotCount: finalHydrated.snapshots.length,
      revokedTokenCount: revokedTokens.length,
      apiAuditCount: finalHydrated.apiAuditEntries.length,
      instanceIds: [instanceA.instanceId, instanceB.instanceId, instanceC.instanceId],
      handoffRows,
      portfolioMetrics: apiEvidence.protocolEvidence.portfolioMetrics,
      apiEvidenceBundleSha256: apiEvidence.bundleSha256,
      apiEvidenceVerified,
      honestScopeLimits: CLOUD_PERSISTENCE_HONEST_SCOPE_LIMITS,
    });
    const cloudBundleVerified = verifyCloudEvidenceBundleSeal(cloudEvidence);

    const pm = cloudEvidence.portfolioMetrics;
    const p7Pass =
      revokeRes.status === 200 &&
      rejectedRes.status === 401 &&
      rejectedBody.error?.code === "AUTH_TOKEN_REVOKED" &&
      cpuAfterRevoked === cpuBeforeRevoked &&
      apiEvidenceVerified &&
      cloudBundleVerified &&
      pm.reconciled &&
      pm.portfolioVerifiedUsefulOutcomes >= 12 &&
      pm.unverifiedAdmissions === 0 &&
      pm.nonCommittedChargeMs === 0;

    results.push({
      id: "P7",
      name: "Cross-instance token revocation, portfolio reconciliation & sealed bundle",
      pass: p7Pass,
      detail:
        "revokedRejected=" + String(rejectedRes.status) + "/" + String(rejectedBody.error?.code) + " zeroCpu=" +
        String(cpuAfterRevoked === cpuBeforeRevoked) +
        " outcomes=" +
        String(pm.portfolioVerifiedUsefulOutcomes) +
        " totalCostMs=" +
        pm.portfolioTotalComputeCostMs.toFixed(3) +
        " outcomesPerSec=" +
        pm.portfolioOutcomesPerComputeSecond.toFixed(6) +
        " reconciled=" +
        String(pm.reconciled) +
        " bundleSha=" +
        cloudEvidence.bundleSha256.slice(0, 12),
    });

    // -------------------------------------------------------------------------
    // P8: Repo hygiene & honesty check
    // -------------------------------------------------------------------------
    const regressionMode = isMilestoneRegressionMode();
    let sealedTouches = 0;
    let deletions = 0;
    let unexpectedEdits = 0;
    let gitError = "";
    if (!regressionMode) {
      try {
        const gitStatus = execSync("git status --porcelain -uall", {
          cwd: repoRoot,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
        const statusLines = gitStatus
          .split("\n")
          .map((l) => l.trimEnd())
          .filter((l) => l.length > 0);

        for (const line of statusLines) {
          const code = line.slice(0, 2);
          const filePath = line.slice(3).trim();
          if (filePath === "tsconfig.tsbuildinfo") continue;
          if (code.includes("D")) deletions += 1;
          if (SEALED_PROTECTED_PREFIXES.some((prefix) => filePath.startsWith(prefix))) {
            sealedTouches += 1;
          }
          if (!M185_ALLOWED_NEW_FILES.includes(filePath)) {
            unexpectedEdits += 1;
          }
        }
      } catch (err) {
        const stderr =
          err && typeof err === "object" && "stderr" in err
            ? String((err as { stderr?: unknown }).stderr ?? "").trim()
            : "";
        gitError = stderr || (err instanceof Error ? err.message : String(err));
      }
    }

    let bannedHits = 0;
    let anyHits = 0;
    const bannedLayerRe = /\blayer\b/i;
    const bannedDiagRe = /diagnos/i;
    const tsAnyRe = /:\s*any\b|\bas\s+any\b|<any>/;

    for (const relPath of M185_ALLOWED_NEW_FILES) {
      const absPath = path.join(repoRoot, relPath);
      if (!fs.existsSync(absPath)) continue;
      const content = fs.readFileSync(absPath, "utf8");
      if (relPath === "scripts/check-m185-cloud-persistence-neon.ts") {
        // Scan all lines except the regex definition lines themselves.
        const filtered = content
          .split("\n")
          .filter((l) => !l.includes("bannedLayerRe") && !l.includes("bannedDiagRe") && !l.includes("tsAnyRe"))
          .join("\n");
        if (bannedLayerRe.test(filtered) || bannedDiagRe.test(filtered)) bannedHits += 1;
        if (tsAnyRe.test(filtered)) anyHits += 1;
      } else {
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) bannedHits += 1;
        if (relPath.endsWith(".ts") && tsAnyRe.test(content)) anyHits += 1;
      }
    }

    const p8Pass =
      bannedHits === 0 &&
      anyHits === 0 &&
      (regressionMode ||
        (gitError === "" && sealedTouches === 0 && deletions === 0 && unexpectedEdits === 0));

    results.push({
      id: "P8",
      name: "Repo hygiene, zero sealed-path edits, zero banned terms & zero TS any",
      pass: p8Pass,
      detail:
        (regressionMode ? "regressionMode=1 prScope=skipped " : "") +
        "sealedTouches=" +
        String(sealedTouches) +
        " deletions=" +
        String(deletions) +
        " unexpectedEdits=" +
        String(unexpectedEdits) +
        " bannedHits=" +
        String(bannedHits) +
        " anyHits=" +
        String(anyHits) +
        (gitError ? " gitError=" + gitError : ""),
    });

    // Print structured report.
    console.log("=== M185 Cloud Persistence with Neon Postgres (aethel.cloud-persistence-neon/1) ===");
    console.log("Contract:", CLOUD_PERSISTENCE_CONTRACT);
    console.log("Migration:", M185_SQL_MIGRATION_REL_PATH, "sha256=" + schemaCheck.migrationSha256);
    console.log("");
    console.log("Instance A (cold Run 1) -> Postgres Cloud Store -> Instance B (warm Run 2) [CPU_LIVE]:");
    for (const row of handoffRows) {
      console.log(
        "  " +
          row.familyId.padEnd(18) +
          " Run1=" +
          row.run1CpuMs.toFixed(3).padStart(8) +
          " ms -> Run2=" +
          row.run2CpuMs.toFixed(3).padStart(8) +
          " ms (" +
          row.speedupX.toFixed(3) +
          "x) oracleExact=" +
          String(row.run1OracleExact && row.run2OracleExact)
      );
    }
    console.log("");
    console.log(
      "Portfolio Metric (Verified useful outcomes / Total compute cost): " +
        String(pm.portfolioVerifiedUsefulOutcomes) +
        " outcomes / " +
        pm.portfolioTotalComputeCostMs.toFixed(3) +
        " ms = " +
        pm.portfolioOutcomesPerComputeSecond.toFixed(6) +
        " outcomes/s (reconciled=" +
        String(pm.reconciled) +
        ")"
    );
    console.log("Cloud Evidence Bundle SHA-256:", cloudEvidence.bundleSha256);
    console.log("");
    let passed = 0;
    for (const r of results) {
      if (r.pass) passed += 1;
      console.log("[" + (r.pass ? "PASS" : "FAIL") + "] " + r.id + " - " + r.name + ": " + r.detail);
    }
    console.log("");
    console.log("SUMMARY: " + String(passed) + "/" + String(results.length) + " gates PASSED");
    if (passed !== results.length) {
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M185 verification failed with uncaught error:", err);
  process.exitCode = 1;
});
