/**
 * M197 Deterministic Verification Suite (A1-A8)
 * Contract: aethel.commercial-launch-preflight/1
 *
 * Verifies:
 *   A1 - Production preflight certificate (env booleans only, 12 core + 2 archive tables, signature)
 *   A2 - Controlled customer-pilot replay across all 7 pipeline stages (CPU_LIVE + VS evidenceOnly in Proof/Acceptance)
 *   A3 - Cross-instance cold-restart replay & cryptographic re-verification (Instance A -> Instance B)
 *   A4 - Optimistic concurrency epoch fencing (stale writer rejected, sequential epoch=2 succeeds)
 *   A5 - Fail-closed tamper rejection on archived record, signature, and audit hash chain
 *   A6 - Fail-closed HTTP auth (503 unset secret, 401 missing/forged, 403 cross-tenant, 200 authorized)
 *   A7 - CPU-only annex toggle (includeVirtualSiliconAnnex: false) preserves all 7 stages & honest boundaries
 *   A8 - Honest commercial & hardware truth boundaries (CPU_LIVE, SIMULATION_ONLY, LOCKED 0 of 5, zero DDL/outbound)
 */
import assert from "node:assert/strict";
import {
  BOUNDARY_STRIP,
  COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT,
  CORE_NEON_TABLES,
  CommercialLaunchPreflightRuntime,
  CommercialLaunchPreflightService,
  LaunchPreflightError,
  M197InMemorySqlExecutor,
  M197_ARCHIVE_TABLES,
  PILOT_PIPELINE_STAGES,
  PilotDossierArchiveStore,
  canonicalSha256,
  verifyDigestHmac,
} from "../src/lib/commercial-launch-preflight";

const SIGNING_SECRET = "m197-deterministic-test-signing-secret-do-not-use-in-prod";
const TENANT_A = "tenant-compute-alpha";
const TENANT_B = "tenant-compute-beta";
const PILOT_ID = "pilot-compute-001";
const FIXED_TIME_1 = "2026-12-22T20:00:00.000Z";
const FIXED_TIME_2 = "2026-12-22T20:05:00.000Z";
const BASE_URL = "https://shiyan-dap.local/api/v1/orchestrator/launch-preflight";

interface CheckResult {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
}

const results: CheckResult[] = [];

function pass(id: string, name: string, detail: string): void {
  results.push({ id, name, detail });
  console.log("[PASS] " + id + " - " + name + ": " + detail);
}

async function expectErrorCode(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof LaunchPreflightError && err.code === expectedCode) return;
    throw new Error("Expected LaunchPreflightError(" + expectedCode + "), got: " + String(err));
  }
  throw new Error("Expected LaunchPreflightError(" + expectedCode + "), but call succeeded.");
}

async function main(): Promise<void> {
  const sharedSql = new M197InMemorySqlExecutor({ includeM197ArchiveTables: true });
  const storeInstanceA = new PilotDossierArchiveStore(sharedSql);
  const storeInstanceB = new PilotDossierArchiveStore(sharedSql);
  const serviceA = new CommercialLaunchPreflightService();
  const serviceB = new CommercialLaunchPreflightService();

  // -------------------------------------------------------------------------
  // A1: Production Preflight Certificate
  // -------------------------------------------------------------------------
  {
    const reportReady = await serviceA.runProductionPreflight({
      tenantId: TENANT_A,
      envFlags: { DATABASE_URL: true, AETHEL_AGENT_TOKEN_SECRET: true },
      store: storeInstanceA,
      signingSecret: SIGNING_SECRET,
      evaluatedAt: FIXED_TIME_1,
    });
    assert.equal(reportReady.contract, COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT);
    assert.equal(reportReady.readinessStatus, "READY_FOR_CONTROLLED_PILOT");
    assert.equal(reportReady.schemaReadiness.corePresentCount, CORE_NEON_TABLES.length);
    assert.equal(reportReady.schemaReadiness.archivePresentCount, M197_ARCHIVE_TABLES.length);
    assert.equal(reportReady.schemaReadiness.schemaAutoApplied, false);
    assert.equal(reportReady.pipelineCheck.stageCount, 7);
    assert.equal(reportReady.pipelineCheck.pipelineIntact, true);
    assert.equal(reportReady.operatorNextSteps.length, 0);
    assert.ok(reportReady.signature !== null);
    assert.equal(verifyDigestHmac(reportReady.reportSha256, reportReady.signature, SIGNING_SECRET), true);

    const payloadOnly = { ...reportReady } as Record<string, unknown>;
    delete payloadOnly.reportSha256;
    delete payloadOnly.signature;
    assert.equal(canonicalSha256(payloadOnly), reportReady.reportSha256);

    // Ensure no secret value leaks into serialized report
    const serialized = JSON.stringify(reportReady);
    assert.equal(serialized.includes(SIGNING_SECRET), false);

    // Also test core-only mode (12 core tables live, M197 optional archive pending)
    const coreOnlySql = new M197InMemorySqlExecutor({ includeM197ArchiveTables: false });
    const coreOnlyReport = await serviceA.runProductionPreflight({
      tenantId: TENANT_A,
      envFlags: { DATABASE_URL: true, AETHEL_AGENT_TOKEN_SECRET: true },
      store: new PilotDossierArchiveStore(coreOnlySql),
      signingSecret: SIGNING_SECRET,
      evaluatedAt: FIXED_TIME_1,
    });
    assert.equal(coreOnlyReport.readinessStatus, "READY_CORE_ONLY_ARCHIVE_OPTIONAL");
    assert.equal(coreOnlyReport.schemaReadiness.corePresentCount, 12);
    assert.equal(coreOnlyReport.schemaReadiness.archivePresentCount, 0);

    pass(
      "A1",
      "Production preflight certificate & schema inspection",
      "status=" + reportReady.readinessStatus + ", core=12/12, archive=2/2, sha256=" + reportReady.reportSha256.slice(0, 12)
    );
  }

  // -------------------------------------------------------------------------
  // A2: Controlled Customer-Pilot Replay & Archival (Instance A, epoch=1)
  // -------------------------------------------------------------------------
  let epoch1RecordSha = "";
  let epoch1DossierSha = "";
  {
    const replay = await serviceA.executeControlledPilotReplay({
      spec: {
        pilotId: PILOT_ID,
        tenantId: TENANT_A,
        customerLabel: "Acme Compute Pilot",
        workloadKind: "CONTROLLED_INTERNAL",
        includeVirtualSiliconAnnex: true,
        notes: "Initial controlled pilot replay",
      },
      store: storeInstanceA,
      instanceId: "instance-a-us-east-1",
      expectedEpoch: 0,
      signingSecret: SIGNING_SECRET,
      nowIso: FIXED_TIME_1,
    });

    assert.equal(replay.commit.epoch, 1);
    assert.equal(replay.commit.auditSeq, 1);
    assert.equal(replay.record.pipelineStages.length, PILOT_PIPELINE_STAGES.length);

    // Check Virtual Silicon boundary per stage
    for (const s of replay.record.pipelineStages) {
      if (s.stage === "PROOF_EVIDENCE" || s.stage === "ACCEPTANCE_REVIEW") {
        assert.equal(s.virtualSiliconAttached, true);
        assert.equal(s.virtualSiliconSubstrate, "SIMULATION_ONLY");
        assert.equal(s.virtualSiliconEvidenceOnly, true);
      } else {
        assert.equal(s.virtualSiliconAttached, false);
        assert.equal(s.virtualSiliconSubstrate, null);
        assert.equal(s.virtualSiliconEvidenceOnly, null);
      }
      if (s.stage === "WORKBENCH_B_EXECUTION") {
        assert.equal(s.executionSubstrate, "CPU_LIVE");
      }
      if (s.stage === "PAID_CONVERSION_APPROVAL") {
        assert.equal(s.status, "GATED_HUMAN_APPROVAL");
      }
    }

    epoch1RecordSha = replay.record.recordSha256;
    epoch1DossierSha = replay.record.dossierSha256;

    pass(
      "A2",
      "Controlled customer-pilot replay & durable archival",
      "7/7 stages verified, epoch=1, recordSha256=" + epoch1RecordSha.slice(0, 12) + ", dossierSha256=" + epoch1DossierSha.slice(0, 12)
    );
  }

  // -------------------------------------------------------------------------
  // A3: Cross-Instance Cold-Restart Replay & Cryptographic Verification (Instance B)
  // -------------------------------------------------------------------------
  {
    const verified = await serviceB.replayAndVerifyArchivedPilot({
      tenantId: TENANT_A,
      pilotId: PILOT_ID,
      store: storeInstanceB,
      signingSecret: SIGNING_SECRET,
    });
    assert.equal(verified.valid, true);
    assert.equal(verified.epoch, 1);
    assert.equal(verified.recordSha256, epoch1RecordSha);
    assert.equal(verified.dossierSha256, epoch1DossierSha);
    assert.equal(verified.archiveDigestValid, true);
    assert.equal(verified.archiveSignatureValid, true);
    assert.equal(verified.auditChainValid, true);
    assert.equal(verified.innerDossierValid, true);
    assert.equal(verified.pipelineBoundaryValid, true);
    assert.equal(verified.auditEntryCount, 1);

    pass(
      "A3",
      "Cross-instance cold-restart replay & verification",
      "Instance B verified Instance A archive (epoch=1, auditEntries=1, all 5 checks true)"
    );
  }

  // -------------------------------------------------------------------------
  // A4: Optimistic Concurrency Epoch Fencing
  // -------------------------------------------------------------------------
  {
    // Stale writer presenting expectedEpoch=0 when epoch=1 is already committed -> rejected
    await expectErrorCode(
      () =>
        serviceB.executeControlledPilotReplay({
          spec: {
            pilotId: PILOT_ID,
            tenantId: TENANT_A,
            customerLabel: "Acme Compute Pilot",
            includeVirtualSiliconAnnex: true,
          },
          store: storeInstanceB,
          instanceId: "instance-stale",
          expectedEpoch: 0,
          signingSecret: SIGNING_SECRET,
          nowIso: FIXED_TIME_2,
        }),
      "EXPECTED_EPOCH_MISMATCH"
    );

    // Valid sequential update presenting expectedEpoch=1 -> succeeds at epoch=2
    const replay2 = await serviceB.executeControlledPilotReplay({
      spec: {
        pilotId: PILOT_ID,
        tenantId: TENANT_A,
        customerLabel: "Acme Compute Pilot",
        includeVirtualSiliconAnnex: true,
        notes: "Epoch 2 verified refresh",
      },
      store: storeInstanceB,
      instanceId: "instance-b-us-west-2",
      expectedEpoch: 1,
      signingSecret: SIGNING_SECRET,
      nowIso: FIXED_TIME_2,
    });
    assert.equal(replay2.commit.epoch, 2);
    assert.equal(replay2.commit.auditSeq, 2);

    const verified2 = await serviceA.replayAndVerifyArchivedPilot({
      tenantId: TENANT_A,
      pilotId: PILOT_ID,
      store: storeInstanceA,
      signingSecret: SIGNING_SECRET,
    });
    assert.equal(verified2.valid, true);
    assert.equal(verified2.epoch, 2);
    assert.equal(verified2.auditEntryCount, 2);

    pass("A4", "Optimistic concurrency epoch fencing", "stale expectedEpoch=0 rejected (409), sequential epoch=2 committed");
  }

  // -------------------------------------------------------------------------
  // A5: Fail-Closed Tamper Rejection (record, signature, audit chain)
  // -------------------------------------------------------------------------
  {
    const tamperSql = new M197InMemorySqlExecutor({ includeM197ArchiveTables: true });
    const tamperStore = new PilotDossierArchiveStore(tamperSql);
    await serviceA.executeControlledPilotReplay({
      spec: { pilotId: "pilot-tamper", tenantId: TENANT_A, customerLabel: "Tamper Test" },
      store: tamperStore,
      instanceId: "instance-a",
      expectedEpoch: 0,
      signingSecret: SIGNING_SECRET,
      nowIso: FIXED_TIME_1,
    });

    // 5a: Signature tamper
    let origSig = "";
    tamperSql.mutateRawDossierForTamperTest(TENANT_A, "pilot-tamper", (row) => {
      origSig = row.archive_signature;
      row.archive_signature = "0".repeat(64);
    });
    await expectErrorCode(
      () =>
        serviceB.replayAndVerifyArchivedPilot({
          tenantId: TENANT_A,
          pilotId: "pilot-tamper",
          store: tamperStore,
          signingSecret: SIGNING_SECRET,
        }),
      "ARCHIVE_SIGNATURE_INVALID"
    );
    tamperSql.mutateRawDossierForTamperTest(TENANT_A, "pilot-tamper", (row) => {
      row.archive_signature = origSig;
    });

    // 5b: Payload tamper
    let origJson: unknown = null;
    tamperSql.mutateRawDossierForTamperTest(TENANT_A, "pilot-tamper", (row) => {
      origJson = row.record_json;
      row.record_json = String(row.record_json).replace("Tamper Test", "Tamper Mod!");
    });
    await expectErrorCode(
      () =>
        serviceB.replayAndVerifyArchivedPilot({
          tenantId: TENANT_A,
          pilotId: "pilot-tamper",
          store: tamperStore,
          signingSecret: SIGNING_SECRET,
        }),
      "ARCHIVE_TAMPER_DETECTED"
    );
    tamperSql.mutateRawDossierForTamperTest(TENANT_A, "pilot-tamper", (row) => {
      row.record_json = origJson;
    });

    // 5c: Audit chain tamper
    tamperSql.mutateRawAuditForTamperTest(TENANT_A, "pilot-tamper", (rows) => {
      rows[0].entry_sha256 = "f".repeat(64);
    });
    await expectErrorCode(
      () =>
        serviceB.replayAndVerifyArchivedPilot({
          tenantId: TENANT_A,
          pilotId: "pilot-tamper",
          store: tamperStore,
          signingSecret: SIGNING_SECRET,
        }),
      "ARCHIVE_AUDIT_CHAIN_BROKEN"
    );

    pass("A5", "Fail-closed tamper rejection", "signature, payload, and audit-chain mutations all rejected fail-closed");
  }

  // -------------------------------------------------------------------------
  // A6: Fail-Closed HTTP Auth & Strict Tenant Isolation
  // -------------------------------------------------------------------------
  {
    // Unset signing secret -> 503 AUTH_NOT_CONFIGURED
    const unconfiguredRuntime = new CommercialLaunchPreflightRuntime({
      signingSecret: null,
      databaseUrl: null,
      harnessStore: storeInstanceA,
    });
    const res503 = await unconfiguredRuntime.handleGet(new Request(BASE_URL, { method: "GET" }));
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error?: { code?: string } };
    assert.equal(body503.error?.code, "AUTH_NOT_CONFIGURED");
    assert.equal(res503.headers.get("X-Aethel-Contract"), COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT);

    const runtime = new CommercialLaunchPreflightRuntime({
      signingSecret: SIGNING_SECRET,
      databaseUrl: null,
      instanceId: "http-instance-a",
      harnessStore: storeInstanceA,
    });
    const tokenAlpha = runtime.identity.issueToken({
      agentId: "alpha-op",
      tenantId: TENANT_A,
      role: "OPERATOR",
      ttlSeconds: 3600,
    }).token;
    const tokenBeta = runtime.identity.issueToken({
      agentId: "beta-admin",
      tenantId: TENANT_B,
      role: "ADMIN",
      ttlSeconds: 3600,
    }).token;

    // Missing token -> 401
    const res401 = await runtime.handleGet(new Request(BASE_URL, { method: "GET" }));
    assert.equal(res401.status, 401);

    // Cross-tenant GET -> 403
    const res403 = await runtime.handleGet(
      new Request(BASE_URL + "?tenantId=" + TENANT_A, {
        method: "GET",
        headers: { authorization: "Bearer " + tokenBeta },
      })
    );
    assert.equal(res403.status, 403);

    // Authorized GET -> 200 with archived pilots list for TENANT_A
    const res200Get = await runtime.handleGet(
      new Request(BASE_URL, {
        method: "GET",
        headers: { authorization: "Bearer " + tokenAlpha },
      })
    );
    assert.equal(res200Get.status, 200);
    const getBody = (await res200Get.json()) as {
      ok: boolean;
      preflight: { readinessStatus: string };
      archivedPilots: readonly { pilotId: string }[];
    };
    assert.equal(getBody.ok, true);
    assert.equal(getBody.preflight.readinessStatus, "READY_FOR_CONTROLLED_PILOT");
    assert.equal(getBody.archivedPilots.some((p) => p.pilotId === PILOT_ID), true);
    assert.equal(JSON.stringify(getBody).includes(SIGNING_SECRET), false);

    // Authorized POST verify_archived -> 200
    const res200Verify = await runtime.handlePost(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + tokenAlpha },
        body: JSON.stringify({ action: "verify_archived", pilotId: PILOT_ID }),
      })
    );
    assert.equal(res200Verify.status, 200);
    const verifyBody = (await res200Verify.json()) as { ok: boolean; verification: { valid: boolean } };
    assert.equal(verifyBody.ok, true);
    assert.equal(verifyBody.verification.valid, true);

    // Tenant B cannot see Tenant A's pilot archive -> 404 ARCHIVE_NOT_FOUND
    const res404Beta = await runtime.handlePost(
      new Request(BASE_URL, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + tokenBeta },
        body: JSON.stringify({ action: "verify_archived", pilotId: PILOT_ID }),
      })
    );
    assert.equal(res404Beta.status, 404);

    pass("A6", "Fail-closed HTTP auth & tenant isolation", "503 unset, 401 missing, 403 cross-tenant, 200 authorized, 404 isolated");
  }

  // -------------------------------------------------------------------------
  // A7: CPU-Only Annex Toggle (includeVirtualSiliconAnnex: false)
  // -------------------------------------------------------------------------
  {
    const cpuOnlyReplay = await serviceA.executeControlledPilotReplay({
      spec: {
        pilotId: "pilot-cpu-only",
        tenantId: TENANT_A,
        customerLabel: "CPU-Only Customer Pilot",
        includeVirtualSiliconAnnex: false,
      },
      store: storeInstanceA,
      instanceId: "instance-a",
      expectedEpoch: 0,
      signingSecret: SIGNING_SECRET,
      nowIso: FIXED_TIME_1,
    });
    assert.equal(cpuOnlyReplay.record.includeVirtualSiliconAnnex, false);
    assert.equal(cpuOnlyReplay.record.pipelineStages.length, 7);
    assert.equal(
      cpuOnlyReplay.record.pipelineStages.every((s) => s.virtualSiliconAttached === false),
      true
    );

    const verifiedCpuOnly = await serviceB.replayAndVerifyArchivedPilot({
      tenantId: TENANT_A,
      pilotId: "pilot-cpu-only",
      store: storeInstanceB,
      signingSecret: SIGNING_SECRET,
    });
    assert.equal(verifiedCpuOnly.valid, true);
    assert.equal(verifiedCpuOnly.pipelineBoundaryValid, true);

    pass("A7", "CPU-only annex toggle", "includeVirtualSiliconAnnex=false verified across all 7 stages");
  }

  // -------------------------------------------------------------------------
  // A8: Honest Commercial & Hardware Truth Boundaries
  // -------------------------------------------------------------------------
  {
    // Unverified EXTERNAL_CUSTOMER claim is rejected fail-closed
    await expectErrorCode(
      () =>
        serviceA.executeControlledPilotReplay({
          spec: {
            pilotId: "pilot-ext-unverified",
            tenantId: TENANT_A,
            customerLabel: "Unverified External",
            workloadKind: "EXTERNAL_CUSTOMER",
          },
          store: storeInstanceA,
          instanceId: "instance-a",
          expectedEpoch: 0,
          signingSecret: SIGNING_SECRET,
          nowIso: FIXED_TIME_1,
        }),
      "UNSUPPORTED_EXTERNAL_CUSTOMER_PROOF"
    );

    const verified = await serviceB.replayAndVerifyArchivedPilot({
      tenantId: TENANT_A,
      pilotId: PILOT_ID,
      store: storeInstanceB,
      signingSecret: SIGNING_SECRET,
    });
    const b = verified.record.honestBoundaries;
    assert.equal(b.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(b.gpuTpu, "NOT_AVAILABLE");
    assert.equal(b.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(b.virtualSiliconEvidenceOnly, true);
    assert.equal(b.scp4d, "STUB_ONLY");
    assert.equal(b.physicalChip, "NOT_ESTABLISHED");
    assert.equal(b.acquisitionGate, "Acquisition gate LOCKED (0 of 5)");
    assert.equal(verified.record.boundaryStrip, BOUNDARY_STRIP);

    pass(
      "A8",
      "Honest commercial & hardware truth boundaries",
      "CPU_LIVE sole live substrate, VS SIMULATION_ONLY evidenceOnly, Acquisition gate LOCKED (0 of 5)"
    );
  }

  console.log("\nM197 SUMMARY: " + results.length + "/8 assertions PASSED (contract=" + COMMERCIAL_LAUNCH_PREFLIGHT_CONTRACT + ")");
}

main().catch((err) => {
  console.error("M197 VERIFICATION FAILED:", err);
  process.exit(1);
});
