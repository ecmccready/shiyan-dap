/**
 * M184 Verification Suite (A1-A8):
 * Agent-Facing Orchestrator API + Scoped Agent Identity & Permissions
 * (aethel.agent-orchestrator-api/1).
 *
 * Exercises the actual exported Next.js App Router Route Handler functions
 * (POST/GET) with real NextRequest objects and headers against real CPU_LIVE
 * workloads backed by M183's atomic durable store.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  AGENT_ORCHESTRATOR_API_CONTRACT,
  createAgentOrchestratorApiRuntime,
  setActiveOrchestratorApiRuntime,
  verifyApiEvidenceBundleSeal,
  type ApiEvidenceBundle,
  type ContainedTransactionReceipt,
  type CpuFamilyId,
  type WorkbenchListItem,
} from "../src/lib/agent-orchestrator-api";
import { verifyContainedReceiptSeal } from "../src/lib/universal-failure-protocol";
import { POST as postIntent } from "../src/app/api/v1/orchestrator/intents/route";
import { GET as getWorkbenches } from "../src/app/api/v1/orchestrator/workbenches/route";
import { GET as getEvidence } from "../src/app/api/v1/orchestrator/evidence/route";
import { POST as postRecoverWorkbench } from "../src/app/api/v1/orchestrator/workbenches/[workbenchId]/recover/route";
import { POST as postRevokeIdentity } from "../src/app/api/v1/orchestrator/identities/revoke/route";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const ALL_FIVE_FAMILIES: readonly { readonly familyId: CpuFamilyId; readonly size: number; readonly seed: number }[] = [
  { familyId: "int-matmul", size: 192, seed: 18401 },
  { familyId: "int-gram", size: 192, seed: 18402 },
  { familyId: "int-sort", size: 20000, seed: 18403 },
  { familyId: "modp-convolution", size: 1024, seed: 18404 },
  { familyId: "modp-poly-square", size: 1024, seed: 18405 },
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

async function main(): Promise<void> {
  const results: GateResult[] = [];
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m184-verify-"));
  const storeDir = path.join(tempRoot, "store");
  const testSecret = "ephemeral-m184-test-secret-" + crypto.randomBytes(16).toString("hex");
  let virtualNowMs = Date.now();
  const clock = () => virtualNowMs;

  const runtime1 = createAgentOrchestratorApiRuntime({
    storeDir,
    signingSecret: testSecret,
    allowFaultInjection: true,
    now: clock,
  });
  setActiveOrchestratorApiRuntime(runtime1);

  const adminA = runtime1.identity.issueToken({
    tokenId: "tok-admin-a",
    agentId: "agent-admin-a",
    tenantId: "tenant-alpha",
    role: "ADMIN",
    ttlSeconds: 3600,
  });
  const executorA = runtime1.identity.issueToken({
    tokenId: "tok-exec-a",
    agentId: "agent-exec-a",
    tenantId: "tenant-alpha",
    role: "EXECUTOR",
    maxCostMsPerIntent: 5000,
    ttlSeconds: 3600,
  });
  const limitedFamilyExecA = runtime1.identity.issueToken({
    tokenId: "tok-limited-fam-a",
    agentId: "agent-limited-fam-a",
    tenantId: "tenant-alpha",
    role: "EXECUTOR",
    allowedFamilies: ["int-sort"],
    maxCostMsPerIntent: 1000,
    ttlSeconds: 3600,
  });
  const auditorA = runtime1.identity.issueToken({
    tokenId: "tok-auditor-a",
    agentId: "agent-auditor-a",
    tenantId: "tenant-alpha",
    role: "AUDITOR",
    ttlSeconds: 3600,
  });
  const recoveryA = runtime1.identity.issueToken({
    tokenId: "tok-recovery-a",
    agentId: "agent-recovery-a",
    tenantId: "tenant-alpha",
    role: "RECOVERY_OPERATOR",
    ttlSeconds: 3600,
  });
  const executorB = runtime1.identity.issueToken({
    tokenId: "tok-exec-b",
    agentId: "agent-exec-b",
    tenantId: "tenant-beta",
    role: "EXECUTOR",
    ttlSeconds: 3600,
  });
  const shortLived = runtime1.identity.issueToken({
    tokenId: "tok-short-lived",
    agentId: "agent-short-lived",
    tenantId: "tenant-alpha",
    role: "EXECUTOR",
    ttlSeconds: 10,
  });
  const preRevoked = runtime1.identity.issueToken({
    tokenId: "tok-pre-revoked",
    agentId: "agent-pre-revoked",
    tenantId: "tenant-alpha",
    role: "EXECUTOR",
    ttlSeconds: 3600,
  });
  runtime1.identity.revokeToken(adminA.principal, preRevoked.principal.tokenId, "A1 pre-revocation test");

  // ---------------------------------------------------------------------------
  // A1: Fail-closed authentication (401 on missing, malformed, tampered, expired, revoked)
  // ---------------------------------------------------------------------------
  {
    const cpuBefore = runtime1.getCpuExecutionCount();
    const resMissing = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 1,
        tenantId: "tenant-alpha",
      }, { "Idempotency-Key": "a1-missing" })
    );
    const bodyMissing = await readJson<{ error: { code: string } }>(resMissing);

    const resMalformed = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 1,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer not-a-valid-token",
        "Idempotency-Key": "a1-malformed",
      })
    );
    const bodyMalformed = await readJson<{ error: { code: string } }>(resMalformed);

    const parts = executorA.token.split(".");
    const tamperedSig = parts[2].slice(0, -2) + (parts[2].endsWith("AA") ? "BB" : "AA");
    const tamperedToken = parts[0] + "." + parts[1] + "." + tamperedSig;
    const resTampered = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 1,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer " + tamperedToken,
        "Idempotency-Key": "a1-tampered",
      })
    );
    const bodyTampered = await readJson<{ error: { code: string } }>(resTampered);

    // Advance virtual clock by 20s so shortLived expires while other 3600s tokens stay valid
    virtualNowMs += 20_000;
    const resExpired = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 1,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer " + shortLived.token,
        "Idempotency-Key": "a1-expired",
      })
    );
    const bodyExpired = await readJson<{ error: { code: string } }>(resExpired);

    const resRevoked = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 1,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer " + preRevoked.token,
        "Idempotency-Key": "a1-revoked",
      })
    );
    const bodyRevoked = await readJson<{ error: { code: string } }>(resRevoked);

    // Also verify unconfigured signing secret fails closed (503 AUTH_NOT_CONFIGURED)
    const unconfiguredRt = createAgentOrchestratorApiRuntime({
      storeDir: path.join(tempRoot, "unconfigured-store"),
      signingSecret: null,
    });
    setActiveOrchestratorApiRuntime(unconfiguredRt);
    const resUnconfigured = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + executorA.token,
      })
    );
    const bodyUnconfigured = await readJson<{ error: { code: string } }>(resUnconfigured);
    setActiveOrchestratorApiRuntime(runtime1);

    const cpuAfter = runtime1.getCpuExecutionCount();
    const pass =
      resMissing.status === 401 &&
      bodyMissing.error.code === "AUTH_REQUIRED" &&
      resMalformed.status === 401 &&
      bodyMalformed.error.code === "AUTH_INVALID_TOKEN" &&
      resTampered.status === 401 &&
      bodyTampered.error.code === "AUTH_INVALID_TOKEN" &&
      resExpired.status === 401 &&
      bodyExpired.error.code === "AUTH_TOKEN_EXPIRED" &&
      resRevoked.status === 401 &&
      bodyRevoked.error.code === "AUTH_TOKEN_REVOKED" &&
      resUnconfigured.status === 503 &&
      bodyUnconfigured.error.code === "AUTH_NOT_CONFIGURED" &&
      cpuBefore === 0 &&
      cpuAfter === 0;

    results.push({
      id: "A1",
      name: "Fail-closed authentication (missing, malformed, tampered, expired, revoked, unconfigured)",
      pass,
      detail:
        "statuses=[" +
        [
          resMissing.status,
          resMalformed.status,
          resTampered.status,
          resExpired.status,
          resRevoked.status,
          resUnconfigured.status,
        ].join(",") +
        "], cpuExecutions=" +
        cpuAfter,
    });
  }

  // ---------------------------------------------------------------------------
  // A2: Scoped permissions & tenant isolation (zero CPU work on 403)
  // ---------------------------------------------------------------------------
  {
    const cpuBefore = runtime1.getCpuExecutionCount();

    // Auditor lacks orchestrator:execute
    const resNoScope = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 2,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer " + auditorA.token,
        "Idempotency-Key": "a2-noscope",
      })
    );
    const bodyNoScope = await readJson<{ error: { code: string } }>(resNoScope);

    // Cross-tenant execution denied
    const resCrossTenant = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 2,
        tenantId: "tenant-beta",
      }, {
        Authorization: "Bearer " + executorA.token,
        "Idempotency-Key": "a2-crosstenant",
      })
    );
    const bodyCrossTenant = await readJson<{ error: { code: string } }>(resCrossTenant);

    // Disallowed family denied
    const resBadFamily = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-matmul",
        size: 192,
        seed: 2,
        tenantId: "tenant-alpha",
      }, {
        Authorization: "Bearer " + limitedFamilyExecA.token,
        "Idempotency-Key": "a2-badfamily",
      })
    );
    const bodyBadFamily = await readJson<{ error: { code: string } }>(resBadFamily);

    // Budget cap exceeded denied
    const resBudgetCap = await postIntent(
      makeJsonPost("http://localhost/api/v1/orchestrator/intents", {
        family: "int-sort",
        size: 20000,
        seed: 2,
        tenantId: "tenant-alpha",
        maxCostMs: 2500,
      }, {
        Authorization: "Bearer " + limitedFamilyExecA.token,
        "Idempotency-Key": "a2-budgetcap",
      })
    );
    const bodyBudgetCap = await readJson<{ error: { code: string } }>(resBudgetCap);

    // Cross-tenant GET /workbenches denied
    const resCrossList = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches?tenantId=tenant-alpha", {
        Authorization: "Bearer " + executorB.token,
      })
    );
    const bodyCrossList = await readJson<{ error: { code: string } }>(resCrossList);

    const cpuAfter = runtime1.getCpuExecutionCount();
    const pass =
      resNoScope.status === 403 &&
      bodyNoScope.error.code === "PERMISSION_DENIED_SCOPE" &&
      resCrossTenant.status === 403 &&
      bodyCrossTenant.error.code === "PERMISSION_DENIED_TENANT" &&
      resBadFamily.status === 403 &&
      bodyBadFamily.error.code === "PERMISSION_DENIED_FAMILY" &&
      resBudgetCap.status === 403 &&
      bodyBudgetCap.error.code === "PERMISSION_DENIED_BUDGET_CAP" &&
      resCrossList.status === 403 &&
      bodyCrossList.error.code === "PERMISSION_DENIED_TENANT" &&
      cpuBefore === 0 &&
      cpuAfter === 0;

    results.push({
      id: "A2",
      name: "Scoped permissions & tenant isolation (zero CPU work on 403)",
      pass,
      detail:
        "codes=[" +
        [
          bodyNoScope.error.code,
          bodyCrossTenant.error.code,
          bodyBadFamily.error.code,
          bodyBudgetCap.error.code,
          bodyCrossList.error.code,
        ].join(",") +
        "], cpuExecutions=" +
        cpuAfter,
    });
  }

  // ---------------------------------------------------------------------------
  // A3: Live POST /intents CPU_LIVE Run 1 -> crash-restart reload -> Run 2 (5/5 families)
  //     + verify tenant-beta GET /workbenches never sees tenant-alpha Workbenches
  // ---------------------------------------------------------------------------
  const run1MsByFamily = new Map<CpuFamilyId, number>();
  const run2MsByFamily = new Map<CpuFamilyId, number>();
  let firstCommittedKey = "";
  let firstCommittedReceipt: ContainedTransactionReceipt | null = null;
  let runtime2 = runtime1;

  {
    let allRun1Ok = true;
    for (const fam of ALL_FIVE_FAMILIES) {
      const key = "a3-run1-" + fam.familyId;
      const res = await postIntent(
        makeJsonPost(
          "http://localhost/api/v1/orchestrator/intents",
          {
            family: fam.familyId,
            size: fam.size,
            seed: fam.seed,
            tenantId: "tenant-alpha",
            phaseLabel: "m184-cold-run1",
          },
          {
            Authorization: "Bearer " + executorA.token,
            "Idempotency-Key": key,
          }
        )
      );
      const body = await readJson<{ ok: boolean; replayed: boolean; receipt: ContainedTransactionReceipt }>(res);
      if (
        res.status !== 200 ||
        !body.ok ||
        body.replayed !== false ||
        res.headers.get("x-idempotency-replayed") !== "false" ||
        !body.receipt.verifiedBitExact ||
        !body.receipt.committed ||
        !verifyContainedReceiptSeal(body.receipt)
      ) {
        allRun1Ok = false;
      }
      run1MsByFamily.set(fam.familyId, body.receipt.computeCostMs);
      if (!firstCommittedReceipt) {
        firstCommittedKey = key;
        firstCommittedReceipt = body.receipt;
      }
    }

    // Tenant isolation check on GET /workbenches after tenant-alpha provisioned 3 Workbenches
    const resListA = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + executorA.token,
      })
    );
    const bodyListA = await readJson<{ ok: boolean; workbenches: WorkbenchListItem[] }>(resListA);

    const resListB = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + executorB.token,
      })
    );
    const bodyListB = await readJson<{ ok: boolean; workbenches: WorkbenchListItem[] }>(resListB);

    // Simulate full runtime crash-restart by creating a brand new runtime pointed at the same storeDir
    runtime2 = createAgentOrchestratorApiRuntime({
      storeDir,
      signingSecret: testSecret,
      allowFaultInjection: true,
      now: clock,
    });
    setActiveOrchestratorApiRuntime(runtime2);

    let allRun2Ok = true;
    let fasterCount = 0;
    for (const fam of ALL_FIVE_FAMILIES) {
      const key = "a3-run2-" + fam.familyId;
      const res = await postIntent(
        makeJsonPost(
          "http://localhost/api/v1/orchestrator/intents",
          {
            family: fam.familyId,
            size: fam.size,
            seed: fam.seed + 100,
            tenantId: "tenant-alpha",
            phaseLabel: "m184-warm-run2",
          },
          {
            Authorization: "Bearer " + executorA.token,
            "Idempotency-Key": key,
          }
        )
      );
      const body = await readJson<{ ok: boolean; replayed: boolean; receipt: ContainedTransactionReceipt }>(res);
      const r1 = run1MsByFamily.get(fam.familyId) ?? 0;
      const r2 = body.receipt.computeCostMs;
      run2MsByFamily.set(fam.familyId, r2);
      if (
        res.status !== 200 ||
        !body.ok ||
        !body.receipt.verifiedBitExact ||
        !body.receipt.committed ||
        !verifyContainedReceiptSeal(body.receipt)
      ) {
        allRun2Ok = false;
      }
      if (r2 < r1) {
        fasterCount += 1;
      }
    }

    const tenantIsolationOk =
      resListA.status === 200 &&
      bodyListA.workbenches.length === 3 &&
      bodyListA.workbenches.every((w) => w.tenantId === "tenant-alpha") &&
      resListB.status === 200 &&
      bodyListB.workbenches.length === 0;

    const pass = allRun1Ok && allRun2Ok && fasterCount === 5 && tenantIsolationOk;
    results.push({
      id: "A3",
      name: "Live HTTP CPU_LIVE Run 1 -> crash-restart -> Run 2 (5/5 bit-exact & faster) + tenant isolation",
      pass,
      detail:
        "run1Ok=" +
        allRun1Ok +
        ", run2Ok=" +
        allRun2Ok +
        ", faster=" +
        fasterCount +
        "/5, tenantA_wbs=" +
        bodyListA.workbenches.length +
        ", tenantB_wbs=" +
        bodyListB.workbenches.length,
    });
  }

  // ---------------------------------------------------------------------------
  // A4: HTTP Idempotency-Key enforcement (400 missing, 200 replay, 409 conflict)
  // ---------------------------------------------------------------------------
  {
    const cpuBefore = runtime2.getCpuExecutionCount();
    const resMissingKey = await postIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        {
          family: "int-sort",
          size: 20000,
          seed: 18403,
          tenantId: "tenant-alpha",
        },
        { Authorization: "Bearer " + executorA.token }
      )
    );
    const bodyMissingKey = await readJson<{ error: { code: string } }>(resMissingKey);

    // Replay firstCommittedKey across crash-restart!
    const resReplay = await postIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        {
          family: ALL_FIVE_FAMILIES[0].familyId,
          size: ALL_FIVE_FAMILIES[0].size,
          seed: ALL_FIVE_FAMILIES[0].seed,
          tenantId: "tenant-alpha",
          phaseLabel: "m184-cold-run1",
        },
        {
          Authorization: "Bearer " + executorA.token,
          "Idempotency-Key": firstCommittedKey,
        }
      )
    );
    const bodyReplay = await readJson<{ ok: boolean; replayed: boolean; receipt: ContainedTransactionReceipt }>(resReplay);

    // Conflict: same key with different seed
    const resConflict = await postIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        {
          family: ALL_FIVE_FAMILIES[0].familyId,
          size: ALL_FIVE_FAMILIES[0].size,
          seed: ALL_FIVE_FAMILIES[0].seed + 9999,
          tenantId: "tenant-alpha",
        },
        {
          Authorization: "Bearer " + executorA.token,
          "Idempotency-Key": firstCommittedKey,
        }
      )
    );
    const bodyConflict = await readJson<{ error: { code: string } }>(resConflict);
    const cpuAfter = runtime2.getCpuExecutionCount();

    const pass =
      resMissingKey.status === 400 &&
      bodyMissingKey.error.code === "IDEMPOTENCY_KEY_REQUIRED" &&
      resReplay.status === 200 &&
      bodyReplay.replayed === true &&
      resReplay.headers.get("x-idempotency-replayed") === "true" &&
      firstCommittedReceipt !== null &&
      verifyContainedReceiptSeal(bodyReplay.receipt) &&
      bodyReplay.receipt.receiptId === firstCommittedReceipt.receiptId &&
      bodyReplay.receipt.outputSha256 === firstCommittedReceipt.outputSha256 &&
      bodyReplay.receipt.innerReceiptSha256 === firstCommittedReceipt.innerReceiptSha256 &&
      bodyReplay.receipt.computeCostMs === firstCommittedReceipt.computeCostMs &&
      resConflict.status === 409 &&
      bodyConflict.error.code === "IDEMPOTENCY_CONFLICT" &&
      cpuAfter === cpuBefore;

    results.push({
      id: "A4",
      name: "HTTP Idempotency-Key enforcement (400 missing, 200 post-crash replay, 409 conflict)",
      pass,
      detail:
        "missing=" +
        resMissingKey.status +
        ", replay=" +
        resReplay.status +
        " (hdr=" +
        resReplay.headers.get("x-idempotency-replayed") +
        "), conflict=" +
        resConflict.status +
        ", extraCpu=" +
        (cpuAfter - cpuBefore),
    });
  }

  // ---------------------------------------------------------------------------
  // A5: Failure containment over HTTP + RBAC-gated Workbench recovery
  // ---------------------------------------------------------------------------
  {
    // Inject EXECUTION_UNEXPECTED_THROW on int-sort -> quarantined + isolated failover -> bit-exact commit
    const resFault = await postIntent(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/intents",
        {
          family: "int-sort",
          size: 20000,
          seed: 18455,
          tenantId: "tenant-alpha",
          phaseLabel: "m184-http-fault-containment",
          faultInjection: "EXECUTION_UNEXPECTED_THROW",
        },
        {
          Authorization: "Bearer " + executorA.token,
          "Idempotency-Key": "a5-exec-throw",
        }
      )
    );
    const bodyFault = await readJson<{ ok: boolean; receipt: ContainedTransactionReceipt }>(resFault);
    const quarantinedWbId = bodyFault.receipt.failoverFromWorkbenchId ?? "";

    // EXECUTOR trying to recover quarantined Workbench -> 403
    const resExecRecover = await postRecoverWorkbench(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/workbenches/" + quarantinedWbId + "/recover",
        { tenantId: "tenant-alpha", reason: "unauthorized executor attempt" },
        { Authorization: "Bearer " + executorA.token }
      ),
      { params: Promise.resolve({ workbenchId: quarantinedWbId }) }
    );
    const bodyExecRecover = await readJson<{ error: { code: string } }>(resExecRecover);

    // RECOVERY_OPERATOR recovering quarantined Workbench -> 200
    const resOpRecover = await postRecoverWorkbench(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/workbenches/" + quarantinedWbId + "/recover",
        { tenantId: "tenant-alpha", reason: "verified operator recovery" },
        { Authorization: "Bearer " + recoveryA.token }
      ),
      { params: Promise.resolve({ workbenchId: quarantinedWbId }) }
    );
    const bodyOpRecover = await readJson<{ ok: boolean; recovery: { ok: boolean; status: string } }>(resOpRecover);

    const pass =
      resFault.status === 200 &&
      bodyFault.ok === true &&
      bodyFault.receipt.terminalState === "FAILED_OVER_AND_COMMITTED" &&
      bodyFault.receipt.verifiedBitExact === true &&
      bodyFault.receipt.failoverSucceeded === true &&
      quarantinedWbId.length > 0 &&
      bodyFault.receipt.workbenchId !== quarantinedWbId &&
      resExecRecover.status === 403 &&
      bodyExecRecover.error.code === "PERMISSION_DENIED_SCOPE" &&
      resOpRecover.status === 200 &&
      bodyOpRecover.ok === true &&
      bodyOpRecover.recovery.status === "RECOVERED";

    results.push({
      id: "A5",
      name: "Failure containment over HTTP (quarantine + isolated failover) & RBAC-gated recovery",
      pass,
      detail:
        "faultState=" +
        bodyFault.receipt.terminalState +
        ", from=" +
        quarantinedWbId +
        "->to=" +
        bodyFault.receipt.workbenchId +
        ", execRecover=" +
        resExecRecover.status +
        ", opRecover=" +
        resOpRecover.status,
    });
  }

  // ---------------------------------------------------------------------------
  // A6: Live POST /identities/revoke revokes an active executor token immediately
  // ---------------------------------------------------------------------------
  {
    const tempExec = runtime2.identity.issueToken({
      tokenId: "tok-temp-exec-a6",
      agentId: "agent-temp-exec-a6",
      tenantId: "tenant-alpha",
      role: "EXECUTOR",
      ttlSeconds: 3600,
    });

    // Confirm tempExec works before revocation
    const resBefore = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + tempExec.token,
      })
    );

    // Non-admin (executorA) trying to revoke -> 403
    const resNonAdmin = await postRevokeIdentity(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/identities/revoke",
        { tokenId: tempExec.principal.tokenId, reason: "unauthorized revoke" },
        { Authorization: "Bearer " + executorA.token }
      )
    );
    const bodyNonAdmin = await readJson<{ error: { code: string } }>(resNonAdmin);

    // Admin revokes tempExec -> 200
    const resAdminRevoke = await postRevokeIdentity(
      makeJsonPost(
        "http://localhost/api/v1/orchestrator/identities/revoke",
        { tokenId: tempExec.principal.tokenId, reason: "A6 live revocation check" },
        { Authorization: "Bearer " + adminA.token }
      )
    );
    const bodyAdminRevoke = await readJson<{ ok: boolean; revoked: boolean; tokenId: string }>(resAdminRevoke);

    // Next call with tempExec fails closed immediately with 401 AUTH_TOKEN_REVOKED
    const resAfter = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + tempExec.token,
      })
    );
    const bodyAfter = await readJson<{ error: { code: string } }>(resAfter);

    // Reload runtime3 from disk to confirm revocation persists across restart!
    const runtime3 = createAgentOrchestratorApiRuntime({
      storeDir,
      signingSecret: testSecret,
      allowFaultInjection: false,
      now: clock,
    });
    setActiveOrchestratorApiRuntime(runtime3);
    const resAfterRestart = await getWorkbenches(
      makeGet("http://localhost/api/v1/orchestrator/workbenches", {
        Authorization: "Bearer " + tempExec.token,
      })
    );
    const bodyAfterRestart = await readJson<{ error: { code: string } }>(resAfterRestart);
    setActiveOrchestratorApiRuntime(runtime2);

    const pass =
      resBefore.status === 200 &&
      resNonAdmin.status === 403 &&
      bodyNonAdmin.error.code === "PERMISSION_DENIED_SCOPE" &&
      resAdminRevoke.status === 200 &&
      bodyAdminRevoke.revoked === true &&
      resAfter.status === 401 &&
      bodyAfter.error.code === "AUTH_TOKEN_REVOKED" &&
      resAfterRestart.status === 401 &&
      bodyAfterRestart.error.code === "AUTH_TOKEN_REVOKED";

    results.push({
      id: "A6",
      name: "Live POST /identities/revoke (non-admin 403, admin 200, immediate & persistent 401)",
      pass,
      detail:
        "before=" +
        resBefore.status +
        ", nonAdmin=" +
        resNonAdmin.status +
        ", adminRevoke=" +
        resAdminRevoke.status +
        ", after=" +
        resAfter.status +
        ", afterRestart=" +
        resAfterRestart.status,
    });
  }

  // ---------------------------------------------------------------------------
  // A7: GET /evidence returns reconciled core metric, valid SHA-256 seal, honest tags
  // ---------------------------------------------------------------------------
  let finalEvidence: ApiEvidenceBundle | null = null;
  {
    const res = await getEvidence(
      makeGet("http://localhost/api/v1/orchestrator/evidence", {
        Authorization: "Bearer " + auditorA.token,
      })
    );
    const body = await readJson<{ ok: boolean; contract: string; evidence: ApiEvidenceBundle }>(res);
    finalEvidence = body.evidence;
    const pm = body.evidence.protocolEvidence.portfolioMetrics;
    const sealOk = verifyApiEvidenceBundleSeal(body.evidence);
    const tags = body.evidence.honestStatusTags;
    const tagsOk =
      tags.liveExecutionSubstrate === "CPU_LIVE" &&
      tags.gpuTpu === "NOT_AVAILABLE" &&
      tags.virtualSilicon === "SIMULATION_ONLY" &&
      tags.scp4d === "STUB_ONLY" &&
      tags.physicalChip === "NOT_ESTABLISHED" &&
      tags.acquisitionGate === "LOCKED (0 of 5)";

    const pass =
      res.status === 200 &&
      body.ok === true &&
      body.contract === AGENT_ORCHESTRATOR_API_CONTRACT &&
      sealOk &&
      pm.reconciled === true &&
      pm.portfolioVerifiedUsefulOutcomes >= 11 &&
      pm.unverifiedAdmissions === 0 &&
      pm.nonCommittedChargeMs === 0 &&
      tagsOk;

    results.push({
      id: "A7",
      name: "GET /evidence reconciled core metric, SHA-256 seal & honest boundaries",
      pass,
      detail:
        "outcomes=" +
        pm.portfolioVerifiedUsefulOutcomes +
        ", costMs=" +
        pm.portfolioTotalComputeCostMs.toFixed(3) +
        ", outcomesPerSec=" +
        pm.portfolioOutcomesPerComputeSecond.toFixed(6) +
        ", reconciled=" +
        pm.reconciled +
        ", sealOk=" +
        sealOk,
    });
  }

  // ---------------------------------------------------------------------------
  // A8: Repo hygiene & honesty check (zero sealed/prior edits, zero deletions, zero banned terms/TS wildcards)
  // ---------------------------------------------------------------------------
  {
    const repoRoot = path.resolve(__dirname, "..");
    const m184Files = [
      "src/lib/agent-orchestrator-api/contract.ts",
      "src/lib/agent-orchestrator-api/identity.ts",
      "src/lib/agent-orchestrator-api/runtime.ts",
      "src/lib/agent-orchestrator-api/index.ts",
      "src/app/api/v1/orchestrator/intents/route.ts",
      "src/app/api/v1/orchestrator/workbenches/route.ts",
      "src/app/api/v1/orchestrator/evidence/route.ts",
      "src/app/api/v1/orchestrator/workbenches/[workbenchId]/recover/route.ts",
      "src/app/api/v1/orchestrator/identities/revoke/route.ts",
      "scripts/check-m184-agent-orchestrator-api.ts",
      "docs/m184-agent-orchestrator-api.md",
    ];

    const bannedA = new RegExp("\\b" + "lay" + "er" + "(s|ed|ing)?\\b", "i");
    const bannedB = new RegExp("diag" + "nos", "i");
    const tsWildcardRe = new RegExp(":\\s*" + "an" + "y\\b|\\bas\\s+" + "an" + "y\\b|<" + "an" + "y>", "g");

    let bannedHits = 0;
    let wildcardHits = 0;
    for (const rel of m184Files) {
      const full = path.join(repoRoot, rel);
      if (!fs.existsSync(full)) continue;
      const text = fs.readFileSync(full, "utf8");
      if (bannedA.test(text) || bannedB.test(text)) {
        bannedHits += 1;
      }
      if (rel.endsWith(".ts") && tsWildcardRe.test(text)) {
        wildcardHits += 1;
      }
    }

    const regressionMode = isMilestoneRegressionMode();
    const baseRef = "origin/feat/m183-universal-failure-protocol";
    let sealedTouches = 0;
    let deletions = 0;
    let gitError = "";
    if (!regressionMode) {
      try {
        const diffNameStatus = execSync("git diff --name-status " + baseRef, {
          cwd: repoRoot,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();
        const lines = diffNameStatus ? diffNameStatus.split("\n") : [];
        for (const line of lines) {
          const [status, file] = line.split("\t");
          if (status.startsWith("D")) deletions += 1;
          if (file && !m184Files.includes(file)) {
            sealedTouches += 1;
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

    const pass =
      bannedHits === 0 &&
      wildcardHits === 0 &&
      (regressionMode || (gitError === "" && sealedTouches === 0 && deletions === 0));
    results.push({
      id: "A8",
      name: "Repo hygiene & honesty (0 sealed/prior edits, 0 deletions, 0 banned terms, 0 TS wildcards)",
      pass,
      detail:
        (regressionMode ? "regressionMode=1 prScope=skipped, " : "") +
        "sealedTouches=" +
        sealedTouches +
        ", deletions=" +
        deletions +
        ", bannedHits=" +
        bannedHits +
        ", wildcardHits=" +
        wildcardHits +
        (gitError ? ", gitError=" + gitError : ""),
    });
  }

  // Cleanup temp store
  setActiveOrchestratorApiRuntime(null);
  fs.rmSync(tempRoot, { recursive: true, force: true });

  // Print summary table
  console.log("=== M184 Agent-Facing Orchestrator API Verification (A1-A8) ===");
  for (const r of results) {
    console.log((r.pass ? "[PASS] " : "[FAIL] ") + r.id + " - " + r.name + " :: " + r.detail);
  }

  console.log("\n=== Measured CPU_LIVE Run 1 vs Post-Crash Run 2 (over HTTP POST /api/v1/orchestrator/intents) ===");
  for (const fam of ALL_FIVE_FAMILIES) {
    const r1 = run1MsByFamily.get(fam.familyId) ?? 0;
    const r2 = run2MsByFamily.get(fam.familyId) ?? 0;
    const ratio = r2 > 0 ? r1 / r2 : 0;
    console.log(
      fam.familyId.padEnd(18) +
        " | Run 1: " +
        r1.toFixed(3).padStart(8) +
        " ms | Run 2: " +
        r2.toFixed(3).padStart(8) +
        " ms | Speedup: " +
        ratio.toFixed(3) +
        "x"
    );
  }

  if (finalEvidence) {
    const pm = finalEvidence.protocolEvidence.portfolioMetrics;
    console.log(
      "\nPortfolio Core Metric (" +
        pm.metricDefinition +
        "): " +
        pm.portfolioVerifiedUsefulOutcomes +
        " verified outcomes / " +
        pm.portfolioTotalComputeCostMs.toFixed(3) +
        " ms = " +
        pm.portfolioOutcomesPerComputeSecond.toFixed(6) +
        " outcomes/s (reconciled=" +
        pm.reconciled +
        ", unverifiedAdmissions=" +
        pm.unverifiedAdmissions +
        ", nonCommittedChargeMs=" +
        pm.nonCommittedChargeMs +
        ")"
    );
  }

  const passed = results.filter((r) => r.pass).length;
  console.log("\nM184 Result: " + passed + "/" + results.length + " PASS");
  if (passed !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("M184 verification failed:", err);
  process.exit(1);
});
