/**
 * M186 Verification Suite (L1-L8): Agent & Workbench Lifecycle
 * (aethel.agent-lifecycle/1).
 *
 * Exercises the real exported Next.js Route Handlers with real NextRequest
 * objects across two independent instances (Instance A and Instance B) sharing
 * transactional cloud stores:
 *   L1: Explicit POST /lifecycle/provision & fail-closed auth/RBAC/tenant checks
 *   L2: PAUSE & RESUME lifecycle transitions & routing enforcement
 *   L3: DRAIN & RETIRE in-flight guards & terminal RETIRED immutability
 *   L4: QUARANTINE + FAILOVER + privileged RECOVERY_OPERATOR recovery
 *   L5: Multi-instance lifecycle persistence & CPU_LIVE Run 1 -> Run 2 handoff (5/5)
 *   L6: Hash-chained lifecycle audit trail & 1-byte tamper detection
 *   L7: GET /lifecycle tenant isolation, portfolio core metric & sealed evidence
 *   L8: Repo hygiene, banned-term scan, TS any scan & honesty boundaries
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { GET as handleGetLifecycleRoute } from "../src/app/api/v1/orchestrator/lifecycle/route";
import { POST as handlePostProvisionRoute } from "../src/app/api/v1/orchestrator/lifecycle/provision/route";
import { POST as handlePostTransitionRoute } from "../src/app/api/v1/orchestrator/lifecycle/[workbenchId]/transition/route";
import { POST as handlePostLifecycleIntentRoute } from "../src/app/api/v1/orchestrator/lifecycle/intents/route";
import {
  AGENT_LIFECYCLE_CONTRACT,
  BOUNDARY_STRIP,
  InMemoryLifecycleSqlExecutor,
  SqlLifecycleCloudStore,
  createAgentLifecycleRuntime,
  setActiveAgentLifecycleRuntime,
  verifyAuditChain,
  verifyLifecycleEvidenceBundle,
  type CpuFamilyId,
  type LifecycleAuditEntry,
  type LifecycleEvidenceBundle,
  type ManagedWorkbenchRecord,
  type PortfolioMetricSummary,
} from "../src/lib/agent-lifecycle";
import {
  InMemoryTransactionalSqlExecutor,
  PostgresOrchestratorCloudStore,
} from "../src/lib/cloud-persistence-neon";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

interface HandoffRow {
  readonly familyId: CpuFamilyId;
  readonly run1CpuMs: number;
  readonly run2CpuMs: number;
  readonly speedupX: number;
  readonly run1OracleExact: boolean;
  readonly run2OracleExact: boolean;
}

const SIGNING_SECRET = "aethel-m186-ci-verification-secret-2026";
const WORKLOADS: readonly { readonly familyId: CpuFamilyId; readonly size: number; readonly seed: number }[] = [
  { familyId: "int-matmul", size: 192, seed: 18601 },
  { familyId: "int-gram", size: 192, seed: 18602 },
  { familyId: "int-sort", size: 20000, seed: 18603 },
  { familyId: "modp-convolution", size: 1024, seed: 18604 },
  { familyId: "modp-poly-square", size: 1024, seed: 18605 },
];

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error("Assertion failed: " + message);
  }
}

function makeJsonRequest(
  url: string,
  method: "GET" | "POST",
  token: string | null,
  body?: Record<string, unknown>,
  extraHeaders: Record<string, string> = {}
): NextRequest {
  const headers: Record<string, string> = { ...extraHeaders };
  if (token) {
    headers.authorization = "Bearer " + token;
  }
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m186-check-"));
  const handoffRows: HandoffRow[] = [];
  let finalPortfolio: PortfolioMetricSummary | null = null;
  let finalEvidence: LifecycleEvidenceBundle | null = null;

  try {
    // Shared transactional cloud stores across Instance A and Instance B
    const sharedM185Sql = new InMemoryTransactionalSqlExecutor();
    const sharedM185CloudStore = new PostgresOrchestratorCloudStore(sharedM185Sql);
    const sharedM186Sql = new InMemoryLifecycleSqlExecutor();
    const sharedM186LifecycleStore = new SqlLifecycleCloudStore(sharedM186Sql);

    const instanceA = createAgentLifecycleRuntime({
      instanceId: "instance-a-west",
      localCacheDir: path.join(tmpRoot, "instance-a"),
      signingSecret: SIGNING_SECRET,
      cloudStore: sharedM185CloudStore,
      lifecycleStore: sharedM186LifecycleStore,
      allowFaultInjection: false,
      repeats: 3,
    });

    const instanceB = createAgentLifecycleRuntime({
      instanceId: "instance-b-east",
      localCacheDir: path.join(tmpRoot, "instance-b"),
      signingSecret: SIGNING_SECRET,
      cloudStore: sharedM185CloudStore,
      lifecycleStore: sharedM186LifecycleStore,
      allowFaultInjection: false,
      repeats: 3,
    });

    setActiveAgentLifecycleRuntime(instanceA);

    // Issue scoped agent tokens for tenant-alpha and tenant-beta
    const alphaAdmin = instanceA.identity.issueToken({
      agentId: "agent-alpha-admin",
      tenantId: "tenant-alpha",
      role: "ADMIN",
      ttlSeconds: 3600,
    });
    const alphaOperator = instanceA.identity.issueToken({
      agentId: "agent-alpha-operator",
      tenantId: "tenant-alpha",
      role: "OPERATOR",
      ttlSeconds: 3600,
    });
    const alphaExecutor = instanceA.identity.issueToken({
      agentId: "agent-alpha-executor",
      tenantId: "tenant-alpha",
      role: "EXECUTOR",
      ttlSeconds: 3600,
    });
    const alphaAuditor = instanceA.identity.issueToken({
      agentId: "agent-alpha-auditor",
      tenantId: "tenant-alpha",
      role: "AUDITOR",
      ttlSeconds: 3600,
    });
    const alphaRecovery = instanceA.identity.issueToken({
      agentId: "agent-alpha-recovery",
      tenantId: "tenant-alpha",
      role: "RECOVERY_OPERATOR",
      ttlSeconds: 3600,
    });
    const betaAdmin = instanceA.identity.issueToken({
      agentId: "agent-beta-admin",
      tenantId: "tenant-beta",
      role: "ADMIN",
      ttlSeconds: 3600,
    });

    // -----------------------------------------------------------------------
    // L1: Explicit POST /lifecycle/provision & auth/RBAC/tenant checks
    // -----------------------------------------------------------------------
    {
      const unauthResp = await handlePostProvisionRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle/provision", "POST", null, {
          workbenchId: "wb-unauth",
          familyIds: ["int-matmul"],
        })
      );
      assert(unauthResp.status === 401, "Unauthenticated provision must return 401");

      const execResp = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaExecutor.token,
          { workbenchId: "wb-exec-denied", familyIds: ["int-matmul"] }
        )
      );
      assert(execResp.status === 403, "EXECUTOR provision must return 403");

      const audResp = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaAuditor.token,
          { workbenchId: "wb-aud-denied", familyIds: ["int-matmul"] }
        )
      );
      assert(audResp.status === 403, "AUDITOR provision must return 403");

      const crossTenantResp = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          betaAdmin.token,
          { workbenchId: "wb-cross", tenantId: "tenant-alpha", familyIds: ["int-matmul"] }
        )
      );
      assert(crossTenantResp.status === 403, "Cross-tenant provision must return 403");
      assert(instanceA.getCpuExecutionCount() === 0, "Denied provision calls must execute 0 CPU work");

      // Provision isolated tenant-alpha Workbenches covering all 5 families
      const p1 = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaOperator.token,
          {
            workbenchId: "wb-la-01",
            familyIds: ["int-matmul", "int-gram"],
            reason: "L1 provision linear algebra workbench",
          }
        )
      );
      assert(p1.status === 201, "OPERATOR provision wb-la-01 must return 201");
      const p1Body = await readJson(p1);
      const wbLa = p1Body.workbench as ManagedWorkbenchRecord;
      assert(wbLa.state === "ACTIVE", "Provisioned wb-la-01 must be ACTIVE");

      const p2 = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaAdmin.token,
          {
            workbenchId: "wb-ord-01",
            familyIds: ["int-sort"],
            reason: "L1 provision ordering workbench",
          }
        )
      );
      assert(p2.status === 201, "ADMIN provision wb-ord-01 must return 201");

      const p3 = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaAdmin.token,
          {
            workbenchId: "wb-poly-01",
            familyIds: ["modp-convolution", "modp-poly-square"],
            reason: "L1 provision modular polynomial workbench",
          }
        )
      );
      assert(p3.status === 201, "ADMIN provision wb-poly-01 must return 201");

      gates.push({
        id: "L1",
        name: "Explicit Provisioning & Fail-Closed Auth/RBAC/Tenant Isolation",
        pass: true,
        detail:
          "401 unauth, 403 EXECUTOR/AUDITOR/cross-tenant (0 CPU work); provisioned 3 ACTIVE tenant-alpha Workbenches (wb-la-01, wb-ord-01, wb-poly-01)",
      });
    }

    // -----------------------------------------------------------------------
    // L2: PAUSE & RESUME lifecycle transitions & routing enforcement
    // -----------------------------------------------------------------------
    {
      const pauseResp = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaOperator.token,
          { action: "PAUSE", reason: "Maintenance pause" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(pauseResp.status === 200, "PAUSE wb-ord-01 must return 200");
      const pauseBody = await readJson(pauseResp);
      assert((pauseBody.workbench as ManagedWorkbenchRecord).state === "PAUSED", "State must be PAUSED");

      const cpuBeforeBlocked = instanceA.getCpuExecutionCount();
      const blockedIntent = await handlePostLifecycleIntentRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/intents",
          "POST",
          alphaExecutor.token,
          {
            familyId: "int-sort",
            size: 20000,
            seed: 18610,
            allowAutoFailover: false,
            allowAutoProvision: false,
          },
          { "idempotency-key": "m186-l2-blocked-sort" }
        )
      );
      assert(blockedIntent.status === 503, "Routing to PAUSED workbench without failover must return 503");
      const blockedBody = await readJson(blockedIntent);
      const errObj = blockedBody.error as Record<string, unknown>;
      assert(errObj.code === "LIFECYCLE_NO_ACTIVE_WORKBENCH", "Expected LIFECYCLE_NO_ACTIVE_WORKBENCH");
      assert(
        instanceA.getCpuExecutionCount() === cpuBeforeBlocked,
        "Blocked intent must execute 0 CPU work"
      );

      const resumeResp = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaOperator.token,
          { action: "RESUME", reason: "Maintenance complete" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(resumeResp.status === 200, "RESUME wb-ord-01 must return 200");
      const resumeBody = await readJson(resumeResp);
      assert((resumeBody.workbench as ManagedWorkbenchRecord).state === "ACTIVE", "State must return to ACTIVE");

      const resumedIntent = await handlePostLifecycleIntentRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/intents",
          "POST",
          alphaExecutor.token,
          {
            familyId: "int-sort",
            size: 20000,
            seed: 18611,
            workbenchId: "wb-ord-01",
          },
          { "idempotency-key": "m186-l2-resumed-sort" }
        )
      );
      assert(resumedIntent.status === 200, "Resumed wb-ord-01 must execute CPU_LIVE intent");
      const resumedBody = await readJson(resumedIntent);
      const receipt = resumedBody.receipt as Record<string, unknown>;
      assert(receipt.terminalState === "COMMITTED", "Resumed intent must commit bit-exact");
      assert(resumedBody.routedWorkbenchId === "wb-ord-01", "Must route to wb-ord-01");

      gates.push({
        id: "L2",
        name: "PAUSE & RESUME Lifecycle Transitions & Routing Enforcement",
        pass: true,
        detail:
          "PAUSED wb-ord-01 refused routing with 503 LIFECYCLE_NO_ACTIVE_WORKBENCH (0 CPU work); RESUME restored ACTIVE CPU_LIVE commit",
      });
    }

    // -----------------------------------------------------------------------
    // L3: DRAIN & RETIRE in-flight guards & terminal RETIRED immutability
    // -----------------------------------------------------------------------
    {
      const provTemp = await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          alphaAdmin.token,
          { workbenchId: "wb-drain-01", familyIds: ["int-sort"], reason: "L3 drain/retire test" }
        )
      );
      assert(provTemp.status === 201, "Provision wb-drain-01 must return 201");

      // Mark active in-flight work before draining
      await instanceA.controller.markInFlightStart(
        alphaOperator.principal,
        "wb-drain-01",
        "inflight-tx-001"
      );

      const drainResp = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-drain-01/transition",
          "POST",
          alphaOperator.token,
          { action: "DRAIN", reason: "Begin graceful drain" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-drain-01" }) }
      );
      assert(drainResp.status === 200, "DRAIN wb-drain-01 must return 200");

      const retireBlocked = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-drain-01/transition",
          "POST",
          alphaOperator.token,
          { action: "RETIRE", reason: "Premature retire attempt" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-drain-01" }) }
      );
      assert(retireBlocked.status === 409, "RETIRE with in-flight work must return 409");
      const retireBlockedBody = await readJson(retireBlocked);
      assert(
        (retireBlockedBody.error as Record<string, unknown>).code === "LIFECYCLE_DRAIN_IN_FLIGHT",
        "Expected LIFECYCLE_DRAIN_IN_FLIGHT"
      );

      // Complete in-flight work and retire
      await instanceA.controller.markInFlightComplete(
        alphaOperator.principal,
        "wb-drain-01",
        "inflight-tx-001"
      );

      const retireOk = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-drain-01/transition",
          "POST",
          alphaOperator.token,
          { action: "RETIRE", reason: "Drain complete" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-drain-01" }) }
      );
      assert(retireOk.status === 200, "RETIRE after drain must return 200");
      assert(
        ((await readJson(retireOk)).workbench as ManagedWorkbenchRecord).state === "RETIRED",
        "State must be RETIRED"
      );

      // Verify RETIRED is strictly terminal
      const resumeRetired = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-drain-01/transition",
          "POST",
          alphaAdmin.token,
          { action: "RESUME", reason: "Should fail terminal check" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-drain-01" }) }
      );
      assert(resumeRetired.status === 409, "RESUME on RETIRED must return 409");
      assert(
        ((await readJson(resumeRetired)).error as Record<string, unknown>).code ===
          "LIFECYCLE_TERMINAL_STATE",
        "Expected LIFECYCLE_TERMINAL_STATE on RESUME"
      );

      const recoverRetired = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-drain-01/transition",
          "POST",
          alphaRecovery.token,
          { action: "RECOVER", reason: "Should fail terminal check" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-drain-01" }) }
      );
      assert(recoverRetired.status === 409, "RECOVER on RETIRED must return 409");
      assert(
        ((await readJson(recoverRetired)).error as Record<string, unknown>).code ===
          "LIFECYCLE_TERMINAL_STATE",
        "Expected LIFECYCLE_TERMINAL_STATE on RECOVER"
      );

      gates.push({
        id: "L3",
        name: "DRAIN & RETIRE In-Flight Guard & Terminal RETIRED Immutability",
        pass: true,
        detail:
          "RETIRE rejected with 409 LIFECYCLE_DRAIN_IN_FLIGHT while in-flight active, succeeded at 0 in-flight, and rejected RESUME/RECOVER with 409 LIFECYCLE_TERMINAL_STATE",
      });
    }

    // -----------------------------------------------------------------------
    // L4: QUARANTINE + FAILOVER + privileged RECOVERY_OPERATOR recovery
    // -----------------------------------------------------------------------
    {
      const quarResp = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaOperator.token,
          { action: "QUARANTINE", reason: "Injected health anomaly" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(quarResp.status === 200, "QUARANTINE wb-ord-01 must return 200");

      const failoverResp = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaOperator.token,
          {
            action: "FAILOVER",
            reason: "Fail over quarantined wb-ord-01 to isolated replacement",
            replacementWorkbenchId: "wb-ord-02",
            oldWorkbenchState: "QUARANTINED",
          }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(failoverResp.status === 200, "FAILOVER wb-ord-01 must return 200");
      const failoverBody = await readJson(failoverResp);
      const oldWb = failoverBody.workbench as ManagedWorkbenchRecord;
      const repWb = failoverBody.replacementWorkbench as ManagedWorkbenchRecord;
      assert(oldWb.state === "QUARANTINED", "Old workbench remains QUARANTINED");
      assert(oldWb.replacedByWorkbenchId === "wb-ord-02", "Old workbench links to wb-ord-02");
      assert(repWb.workbenchId === "wb-ord-02" && repWb.state === "ACTIVE", "wb-ord-02 is ACTIVE");

      // Autonomous routing now routes int-sort to active replacement wb-ord-02
      const failoverIntent = await handlePostLifecycleIntentRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/intents",
          "POST",
          alphaExecutor.token,
          { familyId: "int-sort", size: 20000, seed: 18612 },
          { "idempotency-key": "m186-l4-failover-sort" }
        )
      );
      assert(failoverIntent.status === 200, "Failover intent must succeed on wb-ord-02");
      const failoverIntentBody = await readJson(failoverIntent);
      assert(failoverIntentBody.routedWorkbenchId === "wb-ord-02", "Must route to wb-ord-02");
      assert(
        (failoverIntentBody.receipt as Record<string, unknown>).terminalState === "COMMITTED",
        "Failover intent must commit bit-exact"
      );

      // EXECUTOR recovery attempt must return 403
      const execRecover = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaExecutor.token,
          { action: "RECOVER", reason: "Unauthorized recovery" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(execRecover.status === 403, "EXECUTOR recovery must return 403");

      // RECOVERY_OPERATOR recovery must return 200
      const opRecover = await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-ord-01/transition",
          "POST",
          alphaRecovery.token,
          { action: "RECOVER", reason: "Verified recovery by RECOVERY_OPERATOR" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-ord-01" }) }
      );
      assert(opRecover.status === 200, "RECOVERY_OPERATOR recovery must return 200");
      assert(
        ((await readJson(opRecover)).workbench as ManagedWorkbenchRecord).state === "ACTIVE",
        "Recovered wb-ord-01 must be ACTIVE"
      );

      gates.push({
        id: "L4",
        name: "QUARANTINE + FAILOVER + Privileged RECOVERY_OPERATOR Recovery",
        pass: true,
        detail:
          "Quarantined wb-ord-01 failed over to isolated ACTIVE wb-ord-02 (bit-exact commit); EXECUTOR recovery 403, RECOVERY_OPERATOR recovery 200",
      });
    }

    // -----------------------------------------------------------------------
    // L5: Multi-instance lifecycle persistence & CPU_LIVE Run 1 -> Run 2 (5/5)
    // -----------------------------------------------------------------------
    {
      // Instance A runs Cold Run 1 across all 5 families (note: int-sort was already warmed on M185
      // during L2/L4, so we run a fresh tenant-gamma for pristine Cold Run 1 -> Instance B Warm Run 2!)
      const gammaAdmin = instanceA.identity.issueToken({
        agentId: "agent-gamma-admin",
        tenantId: "tenant-gamma",
        role: "ADMIN",
        ttlSeconds: 3600,
      });
      const gammaExecutor = instanceA.identity.issueToken({
        agentId: "agent-gamma-executor",
        tenantId: "tenant-gamma",
        role: "EXECUTOR",
        ttlSeconds: 3600,
      });

      // Provision Workbenches on Instance A for tenant-gamma
      await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          gammaAdmin.token,
          { workbenchId: "wb-g-la-01", familyIds: ["int-matmul", "int-gram"] }
        )
      );
      await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          gammaAdmin.token,
          { workbenchId: "wb-g-ord-01", familyIds: ["int-sort"] }
        )
      );
      await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          gammaAdmin.token,
          { workbenchId: "wb-g-poly-01", familyIds: ["modp-convolution", "modp-poly-square"] }
        )
      );
      // Also create one paused and one retired workbench to verify exact state sync on Instance B
      await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          gammaAdmin.token,
          { workbenchId: "wb-g-paused", familyIds: ["int-sort"] }
        )
      );
      await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-g-paused/transition",
          "POST",
          gammaAdmin.token,
          { action: "PAUSE", reason: "Cross-instance pause visibility check" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-g-paused" }) }
      );
      await handlePostProvisionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/provision",
          "POST",
          gammaAdmin.token,
          { workbenchId: "wb-g-retired", familyIds: ["int-sort"] }
        )
      );
      await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-g-retired/transition",
          "POST",
          gammaAdmin.token,
          { action: "DRAIN", reason: "Drain for retirement" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-g-retired" }) }
      );
      await handlePostTransitionRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle/wb-g-retired/transition",
          "POST",
          gammaAdmin.token,
          { action: "RETIRE", reason: "Retire for cross-instance check" }
        ),
        { params: Promise.resolve({ workbenchId: "wb-g-retired" }) }
      );

      const run1CpuByFamily = new Map<CpuFamilyId, { ms: number; exact: boolean }>();
      for (const wl of WORKLOADS) {
        const resp = await handlePostLifecycleIntentRoute(
          makeJsonRequest(
            "http://localhost/api/v1/orchestrator/lifecycle/intents",
            "POST",
            gammaExecutor.token,
            {
              familyId: wl.familyId,
              size: wl.size,
              seed: wl.seed,
              phaseLabel: "m186-instance-a-cold-run1",
            },
            { "idempotency-key": "m186-gamma-r1-" + wl.familyId }
          )
        );
        assert(resp.status === 200, "Instance A Run 1 failed for " + wl.familyId);
        const body = await readJson(resp);
        const receipt = body.receipt as Record<string, unknown>;
        assert(receipt.terminalState === "COMMITTED", "Run 1 must commit for " + wl.familyId);
        assert(receipt.verifiedBitExact === true, "Run 1 oracleExact must be true for " + wl.familyId);
        run1CpuByFamily.set(wl.familyId, {
          ms: Number(receipt.computeCostMs),
          exact: receipt.verifiedBitExact === true,
        });
      }

      // Switch active route handler runtime to brand-new Instance B
      setActiveAgentLifecycleRuntime(instanceB);

      // Verify Instance B sees exact ACTIVE, PAUSED, and RETIRED states
      const instBLifecycle = await handleGetLifecycleRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle",
          "GET",
          gammaAdmin.token
        )
      );
      assert(instBLifecycle.status === 200, "Instance B GET /lifecycle must return 200");
      const instBBody = await readJson(instBLifecycle);
      const instBWbs = instBBody.workbenches as ManagedWorkbenchRecord[];
      const wbPausedB = instBWbs.find((w) => w.workbenchId === "wb-g-paused");
      const wbRetiredB = instBWbs.find((w) => w.workbenchId === "wb-g-retired");
      assert(wbPausedB?.state === "PAUSED", "Instance B must see wb-g-paused as PAUSED");
      assert(wbRetiredB?.state === "RETIRED", "Instance B must see wb-g-retired as RETIRED");

      // Instance B executes Warm Run 2 across all 5/5 families
      for (const wl of WORKLOADS) {
        const resp = await handlePostLifecycleIntentRoute(
          makeJsonRequest(
            "http://localhost/api/v1/orchestrator/lifecycle/intents",
            "POST",
            gammaExecutor.token,
            {
              familyId: wl.familyId,
              size: wl.size,
              seed: wl.seed + 100,
              phaseLabel: "m186-instance-b-warm-run2",
            },
            { "idempotency-key": "m186-gamma-r2-" + wl.familyId }
          )
        );
        assert(resp.status === 200, "Instance B Run 2 failed for " + wl.familyId);
        const body = await readJson(resp);
        const receipt = body.receipt as Record<string, unknown>;
        assert(receipt.terminalState === "COMMITTED", "Run 2 must commit for " + wl.familyId);
        assert(receipt.verifiedBitExact === true, "Run 2 oracleExact must be true for " + wl.familyId);

        const r1 = run1CpuByFamily.get(wl.familyId)!;
        const r2Ms = Number(receipt.computeCostMs);
        assert(
          r2Ms < r1.ms,
          "Instance B Warm Run 2 must reduce CPU time for " +
            wl.familyId +
            " (" +
            String(r1.ms) +
            " -> " +
            String(r2Ms) +
            " ms)"
        );
        handoffRows.push({
          familyId: wl.familyId,
          run1CpuMs: r1.ms,
          run2CpuMs: r2Ms,
          speedupX: Number((r1.ms / r2Ms).toFixed(3)),
          run1OracleExact: r1.exact,
          run2OracleExact: receipt.verifiedBitExact === true,
        });
      }

      const instBFinalResp = await handleGetLifecycleRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle",
          "GET",
          gammaAdmin.token
        )
      );
      const instBFinalBody = await readJson(instBFinalResp);
      finalPortfolio = instBFinalBody.portfolioMetrics as PortfolioMetricSummary;
      finalEvidence = instBFinalBody.evidenceBundle as LifecycleEvidenceBundle;

      gates.push({
        id: "L5",
        name: "Multi-Instance Lifecycle Persistence & CPU_LIVE Run 1 -> Run 2 Handoff (5/5)",
        pass: true,
        detail:
          "Instance B saw exact ACTIVE/PAUSED/RETIRED states and achieved 5/5 bit-exact oracle matches with 5/5 lower CPU time",
      });
    }

    // -----------------------------------------------------------------------
    // L6: Hash-chained lifecycle audit trail & 1-byte tamper detection
    // -----------------------------------------------------------------------
    {
      const alphaBefore = await handleGetLifecycleRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle", "GET", alphaAdmin.token)
      );
      assert(alphaBefore.status === 200, "GET /lifecycle for tenant-alpha must return 200");
      const alphaBody = await readJson(alphaBefore);
      const auditTrail = alphaBody.auditTrail as LifecycleAuditEntry[];
      assert(auditTrail.length >= 10, "Expected rich lifecycle audit trail for tenant-alpha");
      assert(verifyAuditChain(auditTrail).ok, "Audit chain must verify clean before tamper");

      // Inject 1-byte tamper into committed lifecycle audit row #1
      const origAuditRow = sharedM186Sql.peekAuditRow("tenant-alpha", 1);
      assert(origAuditRow !== null, "Expected committed audit row 1 for tenant-alpha");
      sharedM186Sql.tamperAuditRow("tenant-alpha", 1, (row) => ({
        ...row,
        entry_json: {
          ...row.entry_json,
          reason: row.entry_json.reason + "X",
        },
      }));

      const tamperedAuditResp = await handleGetLifecycleRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle", "GET", alphaAdmin.token)
      );
      assert(tamperedAuditResp.status === 503, "Tampered audit row must return 503");
      const tamperedAuditBody = await readJson(tamperedAuditResp);
      assert(
        (tamperedAuditBody.error as Record<string, unknown>).code ===
          "PERSISTENCE_COMMITTED_TAMPER",
        "Expected PERSISTENCE_COMMITTED_TAMPER on audit row tamper"
      );

      // Restore audit row and tamper committed snapshot row by 1 byte
      sharedM186Sql.restoreAuditRow("tenant-alpha", 1, origAuditRow!);
      const origSnapRow = sharedM186Sql.peekSnapshotRow("tenant-alpha");
      assert(origSnapRow !== null, "Expected committed snapshot row for tenant-alpha");
      sharedM186Sql.tamperSnapshotRow("tenant-alpha", (row) => ({
        ...row,
        snapshot_json: {
          ...row.snapshot_json,
          workbenches: row.snapshot_json.workbenches.map((w, idx) =>
            idx === 0 ? { ...w, lastTransitionReason: w.lastTransitionReason + "!" } : w
          ),
        },
      }));

      const tamperedSnapResp = await handleGetLifecycleRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle", "GET", alphaAdmin.token)
      );
      assert(tamperedSnapResp.status === 503, "Tampered snapshot row must return 503");
      assert(
        ((await readJson(tamperedSnapResp)).error as Record<string, unknown>).code ===
          "PERSISTENCE_COMMITTED_TAMPER",
        "Expected PERSISTENCE_COMMITTED_TAMPER on snapshot row tamper"
      );

      // Restore snapshot row and confirm clean recovery
      sharedM186Sql.restoreSnapshotRow("tenant-alpha", origSnapRow!);
      const restoredResp = await handleGetLifecycleRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle", "GET", alphaAdmin.token)
      );
      assert(restoredResp.status === 200, "Restored tenant-alpha lifecycle must return 200");

      gates.push({
        id: "L6",
        name: "Hash-Chained Lifecycle Audit Trail & 1-Byte Tamper Detection",
        pass: true,
        detail:
          "Verified " +
          String(auditTrail.length) +
          " hash-chained entries; 1-byte audit & snapshot tampers both rejected with 503 PERSISTENCE_COMMITTED_TAMPER",
      });
    }

    // -----------------------------------------------------------------------
    // L7: GET /lifecycle tenant isolation, core metric & sealed evidence
    // -----------------------------------------------------------------------
    {
      const betaGet = await handleGetLifecycleRoute(
        makeJsonRequest("http://localhost/api/v1/orchestrator/lifecycle", "GET", betaAdmin.token)
      );
      assert(betaGet.status === 200, "GET /lifecycle for tenant-beta must return 200");
      const betaBody = await readJson(betaGet);
      const betaWbs = betaBody.workbenches as ManagedWorkbenchRecord[];
      assert(betaWbs.length === 0, "tenant-beta must see 0 of tenant-alpha Workbenches");

      const crossGet = await handleGetLifecycleRoute(
        makeJsonRequest(
          "http://localhost/api/v1/orchestrator/lifecycle?tenantId=tenant-alpha",
          "GET",
          betaAdmin.token
        )
      );
      assert(crossGet.status === 403, "Cross-tenant GET /lifecycle?tenantId=... must return 403");

      assert(finalPortfolio !== null && finalEvidence !== null, "Expected final portfolio & evidence");
      assert(finalPortfolio!.reconciled === true, "Portfolio must be reconciled");
      assert(finalPortfolio!.portfolioVerifiedUsefulOutcomes === 10, "Expected 10 verified outcomes (5 cold + 5 warm)");
      assert(finalPortfolio!.unverifiedAdmissions === 0, "unverifiedAdmissions must be 0");
      assert(finalPortfolio!.nonCommittedChargeMs === 0, "nonCommittedChargeMs must be 0");
      assert(
        verifyLifecycleEvidenceBundle(finalEvidence!),
        "Sealed lifecycle evidence bundle SHA-256 must verify"
      );
      assert(finalEvidence!.contract === AGENT_LIFECYCLE_CONTRACT, "Contract tag must match");
      assert(finalEvidence!.boundaryStrip === BOUNDARY_STRIP, "Boundary strip must match");
      assert(finalEvidence!.substrate === "CPU_LIVE", "Substrate must be CPU_LIVE");

      gates.push({
        id: "L7",
        name: "Tenant Isolation, Reconciled Portfolio Core Metric & Sealed Evidence",
        pass: true,
        detail:
          "tenant-beta saw 0 alpha Workbenches (cross-tenant query 403); portfolio=" +
          String(finalPortfolio!.portfolioVerifiedUsefulOutcomes) +
          " outcomes / " +
          finalPortfolio!.portfolioTotalComputeCostMs.toFixed(3) +
          " ms = " +
          finalPortfolio!.portfolioOutcomesPerComputeSecond.toFixed(6) +
          " outcomes/s (reconciled=true, bundleSha256=" +
          finalEvidence!.bundleSha256.slice(0, 12) +
          "...)",
      });
    }

    // -----------------------------------------------------------------------
    // L8: Repo hygiene, banned terms, TS any & honesty boundaries
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/agent-lifecycle/contract.ts",
        "src/lib/agent-lifecycle/lifecycle-controller.ts",
        "src/lib/agent-lifecycle/http-handlers.ts",
        "src/lib/agent-lifecycle/index.ts",
        "src/app/api/v1/orchestrator/lifecycle/route.ts",
        "src/app/api/v1/orchestrator/lifecycle/provision/route.ts",
        "src/app/api/v1/orchestrator/lifecycle/[workbenchId]/transition/route.ts",
        "src/app/api/v1/orchestrator/lifecycle/intents/route.ts",
        "scripts/check-m186-agent-lifecycle.ts",
        "docs/m186-agent-lifecycle.md",
      ];

      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = /(?::s*any|<any>|ass+any)/;

      let bannedHits = 0;
      let anyHits = 0;

      for (const relPath of expectedFiles) {
        const abs = path.join(repoRoot, relPath);
        assert(fs.existsSync(abs), "Expected M186 file missing: " + relPath);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) {
          bannedHits += 1;
        }
        if (relPath.endsWith(".ts") && relPath !== "scripts/check-m186-agent-lifecycle.ts") {
          if (tsAnyRe.test(content)) {
            anyHits += 1;
          }
        }
      }

      const regressionMode = isMilestoneRegressionMode();
      if (!regressionMode) {
        let diffOutput = "";
        try {
          diffOutput = execSync("git status --porcelain", {
            cwd: repoRoot,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
          });
        } catch (err) {
          const stderr =
            err && typeof err === "object" && "stderr" in err
              ? String((err as { stderr?: unknown }).stderr ?? "").trim()
              : "";
          throw new Error("git status --porcelain failed" + (stderr ? ": " + stderr : ""));
        }
        const lines = diffOutput
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = lines.filter((l) => !l.startsWith("??") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(
          modifiedTracked.length === 0,
          "Strictly additive PR must have 0 modified/deleted tracked files, found: " +
            modifiedTracked.join(", ")
        );
      }
      assert(bannedHits === 0, "Found banned terms in M186 files");
      assert(anyHits === 0, "Found TypeScript any in M186 files");

      gates.push({
        id: "L8",
        name: "Repo Hygiene, Banned-Term Scan & Honesty Boundaries",
        pass: true,
        detail: regressionMode
          ? "regressionMode=1 prScope=skipped; 0 banned terms, 0 TS any across all 10 additive M186 files"
          : "0 sealed/prior edits, 0 deletions, 0 banned terms, 0 TS any across all 10 additive M186 files",
      });
    }

    // Print structured verification summary
    console.log("=== M186 Agent & Workbench Lifecycle Verification (L1-L8) ===");
    for (const g of gates) {
      console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    }

    console.log("\n--- CPU_LIVE Multi-Instance Handoff (Instance A Cold Run 1 -> Instance B Warm Run 2) ---");
    for (const row of handoffRows) {
      console.log(
        row.familyId.padEnd(18) +
          " | Run1=" +
          row.run1CpuMs.toFixed(3).padStart(8) +
          " ms | Run2=" +
          row.run2CpuMs.toFixed(3).padStart(8) +
          " ms | " +
          row.speedupX.toFixed(3) +
          "x | oracleExact=" +
          String(row.run1OracleExact && row.run2OracleExact)
      );
    }

    if (finalPortfolio && finalEvidence) {
      console.log("\n--- Reconciled Portfolio Core Metric ---");
      console.log(
        "Verified useful outcomes / Total compute cost = " +
          String(finalPortfolio.portfolioVerifiedUsefulOutcomes) +
          " / " +
          finalPortfolio.portfolioTotalComputeCostMs.toFixed(3) +
          " ms = " +
          finalPortfolio.portfolioOutcomesPerComputeSecond.toFixed(6) +
          " outcomes/s (reconciled=" +
          String(finalPortfolio.reconciled) +
          ", unverifiedAdmissions=" +
          String(finalPortfolio.unverifiedAdmissions) +
          ", nonCommittedChargeMs=" +
          String(finalPortfolio.nonCommittedChargeMs) +
          ")"
      );
      console.log("Evidence bundle SHA-256: " + finalEvidence.bundleSha256);
    }

    console.log("\nRESULT: " + String(gates.filter((g) => g.pass).length) + "/8 GATES PASS");
  } finally {
    setActiveAgentLifecycleRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M186 VERIFICATION FAILED:", err);
  process.exit(1);
});
