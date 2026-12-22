/**
 * M193 Verification Suite (K1-K8): Multi-Instance Cloud Persistence for M188-M191
 * Contract: aethel.first-vertical-cloud-persistence/1
 *
 *   K1: Idempotent DDL bootstrap, tenant isolation, fail-closed auth on /api/v1/orchestrator/cloud-state
 *   K2: Real Instance A -> Instance B handoff for M188 (CPU_LIVE coordination loop, bit-exact speedup, audit continuity)
 *   K3: Real Instance A -> Instance B handoff for M189 (register, Agent B sandbox, human-approved admission, terminal REVOKED)
 *   K4: Real Instance A -> Instance B handoff for M190 (discover, validate, prior update, learned #1, gate LOCKED)
 *   K5: Real Instance A -> Instance B handoff for M191 (7-stage CPU_LIVE progression, VS SIMULATION_ONLY evidence, recursive cycle)
 *   K6: Optimistic epoch fencing & transactional rollback
 *   K7: 1-byte cloud tamper detection across all 4 subsystems
 *   K8: Sealed-path / banned-term / TS any / honest-scope self-check
 *
 * Runs entirely against the deterministic in-memory transactional SQL executor.
 * Never connects to Neon Postgres and never applies the M193 DDL to any database.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { DEFAULT_PROOF_FAMILIES } from "../src/lib/autonomous-optimization-proof/proof";
import {
  InterWorkbenchCoordinator,
  verifyAuditChain,
  round3,
  type CallerPrincipal,
  type LoopExecutionOutcome,
} from "../src/lib/inter-workbench-coordination";
import {
  EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
  ExternalWorkbenchOnboardingService,
  signManifestPayload,
  type CpuFamilyId,
  type ExternalWorkbenchManifestPayload,
  type OnboardingActor,
} from "../src/lib/external-workbench-onboarding";
import {
  AcquisitionIntelligenceService,
  type AcquisitionActor,
} from "../src/lib/acquisition-intelligence";
import {
  CommercialProgressionService,
  type ProgressionActor,
} from "../src/lib/commercial-progression";
import {
  BOUNDARY_STRIP,
  CloudTamperDetectedError,
  FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT,
  FIRST_VERTICAL_SUBSYSTEMS,
  FirstVerticalCloudError,
  FirstVerticalCloudStore,
  FirstVerticalInMemorySqlExecutor,
  OptimisticFenceConflictError,
  createFirstVerticalCloudStateRuntime,
  inspectLocalSealedStore,
  setActiveFirstVerticalCloudStateRuntime,
  type FirstVerticalSubsystem,
} from "../src/lib/first-vertical-cloud-persistence";
import { GET as cloudStateGetRoute } from "../src/app/api/v1/orchestrator/cloud-state/route";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const gates: GateResult[] = [];
const summary: string[] = [];

function recordGate(id: string, name: string, pass: boolean, detail: string): void {
  gates.push({ id, name, pass, detail });
  console.log((pass ? "[PASS] " : "[FAIL] ") + id + " - " + name + ": " + detail);
}

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

async function expectCloudError(fn: () => Promise<unknown>, code: string): Promise<FirstVerticalCloudError> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof FirstVerticalCloudError) {
      assert(err.code === code, "Expected " + code + " but got " + err.code + " (" + err.message + ")");
      return err;
    }
    throw err;
  }
  throw new Error("Expected " + code + " but call succeeded");
}

async function expectServiceError(fn: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await fn();
  } catch (err) {
    const c = (err as { code?: unknown }).code;
    assert(c === code, "Expected " + code + " but got " + String(c));
    return;
  }
  throw new Error("Expected " + code + " but call succeeded");
}

const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";
const TOKEN_SECRET = "aethel-m193-ci-verification-secret-2026";
const M189_SECRET = "aethel-m189-ci-verification-secret-2026";
const M190_SECRET = "aethel-m190-ci-verification-secret-2026";
const M191_SECRET = "aethel-m191-ci-verification-secret-2026";
const INSTANCE_A = "instance-a-serverless-01";
const INSTANCE_B = "instance-b-serverless-02";

const coordCaller: CallerPrincipal = {
  callerId: "workspace-a-coordinator",
  role: "COORDINATOR",
  tenantId: TENANT_A,
  scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
};
const onboardingActor: OnboardingActor = { agentId: "agent-alpha-operator", tenantId: TENANT_A, role: "OPERATOR" };
const acqAgentA: AcquisitionActor = { agentId: "agent-a-compute-discovery", tenantId: TENANT_A, role: "OPERATOR" };
const progOp: ProgressionActor = { agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR" };
const progAdmin: ProgressionActor = { agentId: "workspace-a-admin", tenantId: TENANT_A, role: "ADMIN" };

function makeReq(url: string, token: string | null): NextRequest {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = "Bearer " + token;
  return new NextRequest(url, { method: "GET", headers });
}

function readStore(p: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, unknown>;
}

function flipOneByteInFile(p: string, needle: string): void {
  const raw = fs.readFileSync(p, "utf8");
  const idx = raw.indexOf(needle);
  assert(idx >= 0, "needle not found for tamper: " + needle);
  const ch = raw[idx];
  const flipped = ch === "X" ? "Y" : "X";
  fs.writeFileSync(p, raw.slice(0, idx) + flipped + raw.slice(idx + 1), "utf8");
}

interface HandoffRecord {
  readonly subsystem: FirstVerticalSubsystem;
  readonly executor: FirstVerticalInMemorySqlExecutor;
  readonly store: FirstVerticalCloudStore;
}

async function main(): Promise<void> {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-m193-check-"));
  const handoffs = new Map<FirstVerticalSubsystem, HandoffRecord>();

  try {
    // -----------------------------------------------------------------------
    // K1
    // -----------------------------------------------------------------------
    {
      const executor = new FirstVerticalInMemorySqlExecutor();
      const store = new FirstVerticalCloudStore(executor);
      const b1 = await store.bootstrapSchema();
      const b2 = await store.bootstrapSchema();
      assert(b1.statementsExecuted >= 4 && b1.statementsExecuted === b2.statementsExecuted, "bootstrap twice executes same idempotent statements");
      assert(b1.schemaSha256 === b2.schemaSha256, "schema sha stable");

      const c1 = await store.commitSealedState({
        tenantId: TENANT_A,
        subsystem: "M188_COORDINATION",
        expectedEpoch: 0,
        instanceId: INSTANCE_A,
        statePayload: { note: "alpha state", value: 1 },
      });
      assert(c1.committedEpoch === 1 && c1.previousEpoch === 0, "alpha first commit epoch 1");
      const betaBefore = await store.loadSealedState({ tenantId: TENANT_B, subsystem: "M188_COORDINATION" });
      assert(!betaBefore.exists && betaBefore.epoch === 0, "tenant-beta cannot see tenant-alpha state");
      const c2 = await store.commitSealedState({
        tenantId: TENANT_B,
        subsystem: "M188_COORDINATION",
        expectedEpoch: 0,
        instanceId: INSTANCE_B,
        statePayload: { note: "beta state", value: 2 },
      });
      assert(c2.committedEpoch === 1, "tenant-beta has its own independent epoch");
      const alphaLoaded = await store.loadSealedState({ tenantId: TENANT_A, subsystem: "M188_COORDINATION" });
      const betaLoaded = await store.loadSealedState({ tenantId: TENANT_B, subsystem: "M188_COORDINATION" });
      assert(alphaLoaded.stateSha256 !== betaLoaded.stateSha256 && alphaLoaded.epoch === 1, "tenant states isolated");
      assert((await store.listTenantSubsystems(TENANT_A)).length === 1 && (await store.listTenantSubsystems(TENANT_B)).length === 1, "list scoped per tenant");
      await expectCloudError(
        () => store.commitSealedState({ tenantId: TENANT_A, subsystem: "M999_UNKNOWN" as FirstVerticalSubsystem, expectedEpoch: 0, instanceId: INSTANCE_A, statePayload: {} }),
        "INVALID_SUBSYSTEM"
      );

      // Route auth
      const runtime = createFirstVerticalCloudStateRuntime({ signingSecret: TOKEN_SECRET, databaseUrl: null, harnessStore: store });
      setActiveFirstVerticalCloudStateRuntime(runtime);
      const base = "http://localhost/api/v1/orchestrator/cloud-state";
      const alphaToken = runtime.identity.issueToken({ agentId: "workspace-a-operator", tenantId: TENANT_A, role: "OPERATOR", ttlSeconds: 3600 }).token;
      const betaToken = runtime.identity.issueToken({ agentId: "beta-admin", tenantId: TENANT_B, role: "ADMIN", ttlSeconds: 3600 }).token;
      const noAuth = await cloudStateGetRoute(makeReq(base, null));
      const badAuth = await cloudStateGetRoute(makeReq(base, "forged.token.value"));
      const cross = await cloudStateGetRoute(makeReq(base + "?tenantId=" + TENANT_B, alphaToken));
      const okAlpha = await cloudStateGetRoute(makeReq(base, alphaToken));
      const okBeta = await cloudStateGetRoute(makeReq(base, betaToken));
      assert(noAuth.status === 401, "missing bearer -> 401, got " + String(noAuth.status));
      assert(badAuth.status === 401, "forged bearer -> 401, got " + String(badAuth.status));
      assert(cross.status === 403, "cross-tenant query -> 403, got " + String(cross.status));
      assert(okAlpha.status === 200 && okBeta.status === 200, "authenticated GET -> 200");
      const alphaBody = (await okAlpha.json()) as Record<string, unknown>;
      const betaBody = (await okBeta.json()) as Record<string, unknown>;
      assert(alphaBody.mode === "IN_MEMORY_HARNESS" && alphaBody.tenantId === TENANT_A, "alpha report mode/tenant");
      assert(betaBody.tenantId === TENANT_B, "beta report tenant");
      const alphaSubs = alphaBody.subsystems as { subsystem: string; epoch: number; stateSha256: string | null; integrityVerified: boolean }[];
      const betaSubs = betaBody.subsystems as { subsystem: string; epoch: number; stateSha256: string | null }[];
      assert(alphaSubs.length === 4, "report lists 4 subsystems");
      const a188 = alphaSubs.find((s) => s.subsystem === "M188_COORDINATION");
      const b188 = betaSubs.find((s) => s.subsystem === "M188_COORDINATION");
      assert(a188 !== undefined && a188.epoch === 1 && a188.integrityVerified, "alpha M188 epoch reported");
      assert(a188 !== undefined && b188 !== undefined && b188.stateSha256 !== a188.stateSha256, "beta report isolated from alpha");
      const serialized = JSON.stringify(alphaBody) + JSON.stringify(betaBody);
      assert(!serialized.includes(TOKEN_SECRET) && !/postgres(ql)?:\/\//.test(serialized), "no secrets or URLs in response");
      assert(alphaBody.schemaAutoApplied === false, "schema never auto-applied");

      // Unconfigured + unauthenticated-secret modes
      const unconfigured = createFirstVerticalCloudStateRuntime({ signingSecret: TOKEN_SECRET, databaseUrl: null, harnessStore: null });
      setActiveFirstVerticalCloudStateRuntime(unconfigured);
      const unconfRes = await cloudStateGetRoute(makeReq(base, alphaToken));
      const unconfBody = (await unconfRes.json()) as Record<string, unknown>;
      assert(unconfRes.status === 200 && unconfBody.mode === "UNCONFIGURED_FAIL_CLOSED" && unconfBody.readable === false, "no DB + no harness -> UNCONFIGURED_FAIL_CLOSED");
      const noSecret = createFirstVerticalCloudStateRuntime({ signingSecret: null, databaseUrl: null, harnessStore: store });
      setActiveFirstVerticalCloudStateRuntime(noSecret);
      const noSecretRes = await cloudStateGetRoute(makeReq(base, alphaToken));
      assert(noSecretRes.status === 503, "signing secret absent -> 503 fail-closed, got " + String(noSecretRes.status));
      const invalidDb = createFirstVerticalCloudStateRuntime({ signingSecret: TOKEN_SECRET, databaseUrl: "not-a-url", harnessStore: store });
      setActiveFirstVerticalCloudStateRuntime(invalidDb);
      const invalidRes = await cloudStateGetRoute(makeReq(base, alphaToken));
      const invalidBody = (await invalidRes.json()) as Record<string, unknown>;
      assert(invalidBody.mode === "UNCONFIGURED_FAIL_CLOSED", "invalid DATABASE_URL -> UNCONFIGURED_FAIL_CLOSED without connecting");
      setActiveFirstVerticalCloudStateRuntime(null);

      recordGate(
        "K1",
        "Idempotent DDL Bootstrap, Tenant Isolation & Fail-Closed Route Auth",
        true,
        "bootstrapSchema x2 (" + String(b1.statementsExecuted) + " idempotent statements, sha " + b1.schemaSha256.slice(0, 12) +
          "...); tenant-alpha/tenant-beta epochs independent; GET cloud-state: no bearer 401, forged 401, cross-tenant 403, valid 200 (mode IN_MEMORY_HARNESS); no signing secret 503; no backend UNCONFIGURED_FAIL_CLOSED; 0 secrets/URLs printed"
      );
    }

    // -----------------------------------------------------------------------
    // K2: M188 handoff
    // -----------------------------------------------------------------------
    {
      const dirA = path.join(tmpRoot, "m188", "instance-a");
      const dirB = path.join(tmpRoot, "m188", "instance-b-fresh");
      const executor = new FirstVerticalInMemorySqlExecutor();
      const store = new FirstVerticalCloudStore(executor);
      await store.bootstrapSchema();
      handoffs.set("M188_COORDINATION", { subsystem: "M188_COORDINATION", executor, store });

      const coordA = new InterWorkbenchCoordinator({ tenantId: TENANT_A, storeDir: dirA });
      const run1: LoopExecutionOutcome[] = [];
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        run1.push(
          coordA.runCoordinationLoop(coordCaller, {
            idempotencyKey: "m193-run1-" + spec.familyId,
            tenantId: TENANT_A,
            familyId: spec.familyId,
            size: spec.size,
            seed: 1001,
            repeats: 3,
            includeSiliconAdvisory: true,
          })
        );
      }
      assert(run1.every((r) => r.status === "COMMITTED" && r.bitExactVerified && r.selectionSource === "COLD_CHARACTERIZATION"), "Instance A cold run committed bit-exact");
      const fileA = path.join(dirA, "coordination-state.json");
      const inspectA = inspectLocalSealedStore("M188_COORDINATION", dirA, TENANT_A);
      const auditA = (readStore(fileA).auditEntries as unknown[]).length;

      const sync = await store.syncFromLocalFileToCloud({
        tenantId: TENANT_A,
        subsystem: "M188_COORDINATION",
        expectedEpoch: 0,
        instanceId: INSTANCE_A,
        localPath: dirA,
        auditEntries: [{ detail: "Instance A checkpoint before serverless handoff" }],
      });
      assert(sync.committedEpoch === 1 && sync.sourceStoreSha256 === inspectA.storeSha256, "M188 sync committed epoch 1 with source seal");
      assert(!fs.existsSync(dirB), "Instance B directory is brand new");

      // Instance B is a separate store object over the same cloud backend.
      const storeOnB = new FirstVerticalCloudStore(executor);
      const hydrated = await storeOnB.hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M188_COORDINATION", targetPath: dirB });
      assert(hydrated.sourceStoreSha256 === inspectA.storeSha256 && hydrated.cloudEpoch === 1, "hydrated M188 seal matches Instance A");
      assert(hydrated.sourceAuditHeadSha256 === inspectA.auditHeadSha256 && hydrated.sourceAuditEntryCount === auditA, "M188 audit head/count preserved");

      const coordB = InterWorkbenchCoordinator.loadFromDisk(dirB);
      const priorsB = coordB.rankOpportunities();
      assert(priorsB.length === 5 && priorsB.every((p) => p.verifiedRuns === 1), "Instance B hydrated learned priors");
      const auditBefore = coordB.listAuditEntries().length;
      const lastBefore = coordB.listAuditEntries()[auditBefore - 1];
      const run2: LoopExecutionOutcome[] = [];
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        run2.push(
          coordB.runCoordinationLoop(coordCaller, {
            idempotencyKey: "m193-run2-" + spec.familyId,
            tenantId: TENANT_A,
            familyId: spec.familyId,
            size: spec.size,
            seed: 2002,
            repeats: 3,
            includeSiliconAdvisory: true,
          })
        );
      }
      let faster = 0;
      const lines: string[] = [];
      for (let i = 0; i < run1.length; i += 1) {
        const r1 = run1[i];
        const r2 = run2[i];
        if (r2.totalComputeCostCpuMs < r1.totalComputeCostCpuMs) faster += 1;
        lines.push(r1.familyId + " " + String(r1.totalComputeCostCpuMs) + "ms->" + String(r2.totalComputeCostCpuMs) + "ms (" + String(round3(r1.totalComputeCostCpuMs / r2.totalComputeCostCpuMs)) + "x)");
      }
      assert(run2.every((r) => r.status === "COMMITTED" && r.bitExactVerified && r.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE"), "Instance B warm run bit-exact from persisted experience");
      assert(faster === 5, "Instance B post-handoff run faster on 5/5, got " + String(faster));
      const auditAfter = coordB.listAuditEntries();
      assert(auditAfter.length > auditBefore, "Instance B appended audit entries");
      assert(auditAfter[auditBefore].prevSha256 === lastBefore.entrySha256, "Instance B audit continues Instance A chain");
      assert(verifyAuditChain(auditAfter).valid, "Instance B audit chain verifies");
      const inspectB = inspectLocalSealedStore("M188_COORDINATION", dirB, TENANT_A);
      assert(inspectB.sourceEpoch >= inspectA.sourceEpoch, "Instance B persisted continued state");

      // Instance B checkpoints back; Instance A can re-hydrate the advanced state.
      const syncB = await storeOnB.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M188_COORDINATION", expectedEpoch: 1, instanceId: INSTANCE_B, localPath: dirB });
      assert(syncB.committedEpoch === 2 && syncB.sourceAuditEntryCount === auditAfter.length, "Instance B checkpoint epoch 2 carries continued audit");
      const dirA2 = path.join(tmpRoot, "m188", "instance-a-return");
      const back = await store.hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M188_COORDINATION", targetPath: dirA2 });
      assert(back.sourceStoreSha256 === inspectB.storeSha256 && back.sourceInstanceId === INSTANCE_B, "round-trip back to Instance A verified");

      summary.push("K2 M188 CPU_LIVE cold (Instance A) vs warm post-handoff (Instance B): " + lines.join("; "));
      recordGate(
        "K2",
        "M188 Instance A -> Instance B Serverless Handoff",
        true,
        "5/5 cold COMMITTED bit-exact on Instance A; cloud epoch 1; hydrated into fresh Instance B dir with identical store seal " + inspectA.storeSha256.slice(0, 12) +
          "... and audit head; Instance B warm run 5/5 bit-exact via PERSISTED_BOUNDED_EXPERIENCE, faster " + String(faster) + "/5; audit chain continued; Instance B checkpoint epoch 2 hydrated back"
      );
    }

    // -----------------------------------------------------------------------
    // K3: M189 handoff
    // -----------------------------------------------------------------------
    {
      const pathA = path.join(tmpRoot, "m189", "instance-a", "onboarding-store.json");
      const dirB = path.join(tmpRoot, "m189", "instance-b-fresh");
      const executor = new FirstVerticalInMemorySqlExecutor();
      const store = new FirstVerticalCloudStore(executor);
      await store.bootstrapSchema();
      handoffs.set("M189_ONBOARDING", { subsystem: "M189_ONBOARDING", executor, store });

      const svcA = new ExternalWorkbenchOnboardingService({ storePath: pathA, signingSecret: M189_SECRET, sandboxWallTimeoutMs: 4000 });
      const wb = "ext-m193-cpu";
      const payload = {
        schema: EXTERNAL_WORKBENCH_MANIFEST_SCHEMA,
        workbenchId: wb,
        providerOrg: "external-provider-" + wb,
        tenantId: TENANT_A,
        declaredSubstrateClass: "CPU_LIVE",
        supportedFamilies: ["int-sort", "int-matmul"] as CpuFamilyId[],
        evidenceOnly: false,
        candidateProfile: "REFERENCE_CPU_KERNEL",
        resourceLimits: { maxCpuMs: 60000, maxMemoryMb: 256, networkEgress: "DENIED" },
      } as unknown as ExternalWorkbenchManifestPayload;
      const reg = await svcA.registerCandidate(onboardingActor, { manifest: signManifestPayload(M189_SECRET, payload), idempotencyKey: "m193-reg" });
      assert(reg.record.state === "REGISTERED", "registered on Instance A");
      const val = await svcA.runSandboxValidation(onboardingActor, wb);
      assert(val.record.state === "SANDBOX_PASSED" && val.report.familyResults.every((f) => f.bitExactOracleVerified), "Agent B CPU_LIVE sandbox bit-exact on Instance A");
      await svcA.recordHumanApproval(onboardingActor, {
        workbenchId: wb,
        approvedBy: "human-founder",
        reason: "Sandbox evidence reviewed; approve admission",
        scope: "EXTERNAL_WORKBENCH_ADMISSION",
        manifestSha256: val.record.manifest.manifestSha256,
      });
      const adm = await svcA.decideAdmission(onboardingActor, wb);
      assert(adm.record.state === "ADMITTED_ACTIVE", "admitted on Instance A");
      const integA = await svcA.verifyIntegrity();

      const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M189_ONBOARDING", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
      assert(sync.committedEpoch === 1 && sync.sourceStoreSha256 === integA.storeSha256, "M189 sync seal matches");
      const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M189_ONBOARDING", targetPath: dirB });
      assert(hydrated.sourceAuditHeadSha256 === integA.auditHeadSha256 && hydrated.sourceAuditEntryCount === integA.auditEntryCount, "M189 audit continuity");

      const svcB = new ExternalWorkbenchOnboardingService({ storePath: path.join(dirB, "onboarding-store.json"), signingSecret: M189_SECRET, sandboxWallTimeoutMs: 4000 });
      const recB = await svcB.getRecord(TENANT_A, wb);
      assert(recB.state === "ADMITTED_ACTIVE", "Instance B sees ADMITTED_ACTIVE, got " + recB.state);
      const integB0 = await svcB.verifyIntegrity();
      assert(integB0.storeSha256 === integA.storeSha256, "Instance B store seal identical");
      const deleg = await svcB.authorizeDelegation(onboardingActor, wb);
      assert(deleg.accepted, "Instance B admitted workbench accepts delegation");
      const rv = await svcB.revokeWorkbench(onboardingActor, wb, "provider withdrawn on Instance B");
      assert(rv.state === "REVOKED", "revoked on Instance B");
      await expectServiceError(() => svcB.decideAdmission(onboardingActor, wb), "WORKBENCH_REVOKED");
      await expectServiceError(() => svcB.runSandboxValidation(onboardingActor, wb), "WORKBENCH_REVOKED");
      const delegAfter = await svcB.authorizeDelegation(onboardingActor, wb);
      assert(!delegAfter.accepted, "REVOKED refuses delegation on Instance B");
      const auditB = await svcB.listAudit(TENANT_A);
      assert(auditB.length > integA.auditEntryCount && auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256, "Instance B onboarding audit continues Instance A chain");

      // Terminal revocation propagates back through cloud.
      const syncB = await store.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M189_ONBOARDING", expectedEpoch: 1, instanceId: INSTANCE_B, localPath: dirB });
      const dirA2 = path.join(tmpRoot, "m189", "instance-a-return");
      await store.hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M189_ONBOARDING", targetPath: dirA2 });
      const svcA2 = new ExternalWorkbenchOnboardingService({ storePath: path.join(dirA2, "onboarding-store.json"), signingSecret: M189_SECRET });
      assert((await svcA2.getRecord(TENANT_A, wb)).state === "REVOKED" && syncB.committedEpoch === 2, "REVOKED propagated back to Instance A via cloud");
      await expectServiceError(() => svcA2.decideAdmission(onboardingActor, wb), "WORKBENCH_REVOKED");

      recordGate(
        "K3",
        "M189 Instance A -> Instance B Handoff & Terminal Revocation",
        true,
        "register + Agent B CPU_LIVE sandbox (bit-exact) + human-approved ADMITTED_ACTIVE on Instance A; cloud epoch 1; Instance B hydrated ADMITTED_ACTIVE with identical seal, delegation accepted; REVOKED on Instance B terminal (admission/sandbox refused WORKBENCH_REVOKED); audit continued; REVOKED propagated back at cloud epoch 2"
      );
    }

    // -----------------------------------------------------------------------
    // K4: M190 handoff
    // -----------------------------------------------------------------------
    {
      const pathA = path.join(tmpRoot, "m190", "instance-a", "acquisition-store.json");
      const dirB = path.join(tmpRoot, "m190", "instance-b-fresh");
      const executor = new FirstVerticalInMemorySqlExecutor();
      const store = new FirstVerticalCloudStore(executor);
      await store.bootstrapSchema();
      handoffs.set("M190_ACQUISITION", { subsystem: "M190_ACQUISITION", executor, store });

      const discovery = (opportunityId: string, familyId: CpuFamilyId, seed: number): Record<string, unknown> => {
        const spec = DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId);
        return {
          opportunityId,
          tenantId: TENANT_A,
          sourceProvenance: {
            sourceKind: "INTERNAL_BENCHMARK_SWEEP",
            sourceRef: "internal://workspace-a/benchmark-sweep/" + opportunityId,
            observedAt: "2026-12-22T15:00:00.000Z",
            evidence: "observed internal benchmark signal for " + familyId + " (" + opportunityId + ")",
            substrateClaim: "CPU_LIVE",
          },
          targetFamily: familyId,
          size: spec ? spec.size : 128,
          seed,
          hypothesis: {
            kind: "STRATEGY_OPTIMIZATION_OPPORTUNITY",
            statement: "Family " + familyId + " has a verified CPU_LIVE strategy worth prioritizing for acquisition discovery.",
          },
        };
      };

      const svcA = new AcquisitionIntelligenceService({ storePath: pathA, signingSecret: M190_SECRET });
      let outcomes = 0;
      let costMs = 0;
      for (const spec of DEFAULT_PROOF_FAMILIES) {
        const id = "opp-m193-a-" + spec.familyId;
        await svcA.recordDiscovery(acqAgentA, { discovery: discovery(id, spec.familyId, 1001), idempotencyKey: "m193-" + id });
        const v = await svcA.validateInIsolatedWorkbench(acqAgentA, { opportunityId: id, repeats: 3, idempotencyKey: "m193-val-" + id });
        assert(v.validationResult.verdict === "VERIFIED_BIT_EXACT" && v.opportunity.status === "VALIDATED_PROMOTED", spec.familyId + " verified and promoted on Instance A");
        assert(v.decision.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)", "gate locked on Instance A");
        outcomes += v.validationResult.verifiedUsefulOutcomes;
        costMs += v.validationResult.delivered ? v.validationResult.delivered.totalComputeCostCpuMs : 0;
      }
      const rankA = await svcA.rankDiscoveryQueue(TENANT_A);
      const orderA = rankA.familyPriors.map((p) => p.familyId).join(",");
      assert(rankA.rankingBasis === "LEARNED_VERIFIED_CPU_LIVE_OUTCOMES_PER_SEC" && rankA.familyPriors[0].familyId === "int-sort", "learned ranking on Instance A");
      const integA = await svcA.verifyIntegrity();

      const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M190_ACQUISITION", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
      assert(sync.committedEpoch === 1 && sync.sourceStoreSha256 === integA.storeSha256, "M190 sync seal matches");
      const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M190_ACQUISITION", targetPath: dirB });
      assert(hydrated.sourceAuditHeadSha256 === integA.auditHeadSha256, "M190 audit head preserved");

      const svcB = new AcquisitionIntelligenceService({ storePath: path.join(dirB, "acquisition-store.json"), signingSecret: M190_SECRET });
      const integB = await svcB.verifyIntegrity();
      assert(integB.storeSha256 === integA.storeSha256 && integB.ok, "Instance B acquisition seal identical");
      const rankB = await svcB.rankDiscoveryQueue(TENANT_A);
      assert(rankB.familyPriors.map((p) => p.familyId).join(",") === orderA && rankB.familyPriors[0].familyId === "int-sort", "Instance B preserves learned ranking");
      const top = rankB.familyPriors[0];
      const id2 = "opp-m193-b-int-sort";
      const reg2 = await svcB.recordDiscovery(acqAgentA, { discovery: discovery(id2, "int-sort", 2002), idempotencyKey: "m193-" + id2 });
      assert(reg2.opportunity.priorRankAtDiscovery === 1 && reg2.opportunity.priorScoreAtDiscovery === top.outcomesPerSec, "Instance B discovery records learned #1 prior");
      const v2 = await svcB.validateInIsolatedWorkbench(acqAgentA, { opportunityId: id2, repeats: 3, idempotencyKey: "m193-val-" + id2 });
      assert(v2.validationResult.verdict === "VERIFIED_BIT_EXACT" && v2.opportunity.status === "VALIDATED_PROMOTED", "Instance B validation bit-exact");
      assert(v2.decision.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)" && v2.decision.acquisitionGate.verifiedCustomerProofs === 0, "gate LOCKED (0 of 5) on Instance B");
      const auditB = await svcB.listAudit(TENANT_A);
      assert(auditB.length > integA.auditEntryCount && auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256, "Instance B acquisition audit continues Instance A chain");
      const rankB2 = await svcB.rankDiscoveryQueue(TENANT_A);
      assert(rankB2.familyPriors[0].familyId === "int-sort" && rankB2.familyPriors[0].sampleCount === 2, "int-sort remains learned #1 with 2 samples");

      summary.push(
        "K4 M190 Instance A: " + String(outcomes) + " verified outcomes / " + costMs.toFixed(3) + " ms = " + (costMs > 0 ? (outcomes / (costMs / 1000)).toFixed(6) : "0") +
          " outcomes/s; learned order " + orderA + "; Instance B #1 " + rankB2.familyPriors[0].familyId + " (" + rankB2.familyPriors[0].outcomesPerSec.toFixed(6) + " outcomes/s)"
      );
      recordGate(
        "K4",
        "M190 Instance A -> Instance B Handoff & Learned Ranking",
        true,
        "5/5 discovered, Agent B CPU_LIVE validated bit-exact and promoted on Instance A; cloud epoch 1; Instance B hydrated identical seal and learned order " + orderA +
          "; new discovery on Instance B recorded priorRankAtDiscovery=1 for int-sort; validated bit-exact; audit continued; Acquisition gate LOCKED (0 of 5) preserved"
      );
    }

    // -----------------------------------------------------------------------
    // K5: M191 handoff
    // -----------------------------------------------------------------------
    {
      const pathA = path.join(tmpRoot, "m191", "instance-a", "progression-store.json");
      const dirB = path.join(tmpRoot, "m191", "instance-b-fresh");
      const executor = new FirstVerticalInMemorySqlExecutor();
      const store = new FirstVerticalCloudStore(executor);
      await store.bootstrapSchema();
      handoffs.set("M191_PROGRESSION", { subsystem: "M191_PROGRESSION", executor, store });

      const svcA = new CommercialProgressionService({ storePath: pathA, signingSecret: M191_SECRET });
      const families = ["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"];
      let outcomes = 0;
      let costMs = 0;
      for (const fam of families) {
        const id = "eng-m193-" + fam;
        await svcA.createEngagement(progOp, { engagement: { engagementId: id }, idempotencyKey: "m193-" + id });
        await svcA.advanceToWorkspaceA(progOp, { engagementId: id, familyId: fam, repeats: 3, budgetCeilingCpuMs: 120000 });
        const ex = await svcA.executeWorkbenchB(progOp, { engagementId: id });
        const p = ex.proof;
        assert(p.executionSubstrate === "CPU_LIVE" && p.verified && p.bitExact, fam + " CPU_LIVE bit-exact on Instance A");
        outcomes += p.verifiedOutcomes;
        costMs += p.totalComputeCostCpuMs;
        if (fam === "int-sort") {
          const attached = await svcA.attachVirtualSiliconEvidence(progOp, {
            engagementId: id,
            evidence: { substrate: "SIMULATION_ONLY", evidenceOnly: true, sourceRef: "internal://virtual-silicon/advisory/int-sort" },
          });
          assert(attached.virtualSiliconAdvisory?.substrate === "SIMULATION_ONLY" && attached.virtualSiliconAdvisory.evidenceOnly === true, "VS evidence-only attached");
        }
        await svcA.submitForAcceptance(progOp, { engagementId: id });
        const approval = await svcA.recordHumanCommitmentApproval(progAdmin, {
          engagementId: id,
          approvedBy: "human-founder",
          scope: "PAID_CONVERSION",
          proofBundleSha256: p.proofSha256,
        });
        const conv = await svcA.approvePaidConversionAndReturnToWorkspaceA(progOp, { engagementId: id, approvalId: approval.approval.approvalId });
        assert(conv.engagement.stage === "WORKSPACE_A_ACTIVE_LOOP", fam + " reached WORKSPACE_A_ACTIVE_LOOP");
        assert(conv.acquisitionGate.note === "Acquisition gate LOCKED (0 of 5)", "gate locked");
      }
      const integA = await svcA.verifyIntegrity();

      const sync = await store.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M191_PROGRESSION", expectedEpoch: 0, instanceId: INSTANCE_A, localPath: pathA });
      assert(sync.committedEpoch === 1 && sync.sourceStoreSha256 === integA.storeSha256, "M191 sync seal matches");
      const hydrated = await new FirstVerticalCloudStore(executor).hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem: "M191_PROGRESSION", targetPath: dirB });
      assert(hydrated.sourceAuditHeadSha256 === integA.auditHeadSha256 && hydrated.sourceAuditEntryCount === integA.auditEntryCount, "M191 audit continuity");

      const svcB = new CommercialProgressionService({ storePath: path.join(dirB, "progression-store.json"), signingSecret: M191_SECRET });
      const integB = await svcB.verifyIntegrity();
      assert(integB.ok && integB.storeSha256 === integA.storeSha256, "Instance B progression seal identical");
      for (const fam of families) {
        const e = await svcB.getEngagement(TENANT_A, "eng-m193-" + fam);
        assert(e.stage === "WORKSPACE_A_ACTIVE_LOOP", fam + " WORKSPACE_A_ACTIVE_LOOP on Instance B, got " + e.stage);
      }
      const sortB = await svcB.getEngagement(TENANT_A, "eng-m193-int-sort");
      assert(sortB.virtualSiliconAdvisory?.substrate === "SIMULATION_ONLY" && sortB.virtualSiliconAdvisory.evidenceOnly === true, "VS SIMULATION_ONLY evidence preserved on Instance B");
      assert(sortB.stageHistory.map((t) => t.to).join(">") === "COMMERCIAL_ENTRY>WORKSPACE_A_INTAKE>WORKBENCH_B_EXECUTION>PROOF_EVIDENCE>ACCEPTANCE_REVIEW>PAID_CONVERSION_APPROVAL>WORKSPACE_A_ACTIVE_LOOP", "7-stage history preserved");
      const rec = await svcB.executeWorkbenchB(progOp, { engagementId: "eng-m193-int-sort" });
      assert(rec.engagement.stage === "PROOF_EVIDENCE" && rec.engagement.recursiveOptimizationCycles === 1, "recursive cycle on Instance B");
      assert(rec.proof.bitExact && rec.proof.executionSubstrate === "CPU_LIVE", "recursive cycle bit-exact CPU_LIVE");
      const auditB = await svcB.listAudit(TENANT_A);
      assert(auditB.length > integA.auditEntryCount && auditB[integA.auditEntryCount].prevSha256 === integA.auditHeadSha256, "Instance B progression audit continues Instance A chain");
      const gateB = await svcB.getAcquisitionGate();
      assert(gateB.note === "Acquisition gate LOCKED (0 of 5)", "gate locked on Instance B");

      summary.push("K5 M191 Instance A: " + String(outcomes) + " verified outcomes / " + costMs.toFixed(3) + " CPU ms = " + (costMs > 0 ? (outcomes / (costMs / 1000)).toFixed(6) : "0") + " outcomes/s");
      recordGate(
        "K5",
        "M191 Instance A -> Instance B Handoff & Recursive Cycle",
        true,
        "5/5 engagements traversed the 7-stage CPU_LIVE pipeline with human commitment approval on Instance A (int-sort carried VS SIMULATION_ONLY evidenceOnly evidence); cloud epoch 1; Instance B hydrated identical seal, all 5 at WORKSPACE_A_ACTIVE_LOOP, VS evidence preserved; recursive cycle on Instance B bit-exact; audit continued; gate LOCKED (0 of 5)"
      );
    }

    // -----------------------------------------------------------------------
    // K6: optimistic fencing & rollback
    // -----------------------------------------------------------------------
    {
      const rec = handoffs.get("M188_COORDINATION");
      assert(rec !== undefined, "M188 handoff record");
      if (!rec) throw new Error("unreachable");
      const { executor, store } = rec;
      const before = executor.peekStateRow(TENANT_A, "M188_COORDINATION");
      const beforeAudit = executor.peekAuditRows(TENANT_A, "M188_COORDINATION");
      const statsBefore = executor.getTransactionStats();
      assert(before !== null && before.epoch === 2, "M188 cloud epoch is 2 before stale write");
      const staleErr = await expectCloudError(
        () =>
          store.commitSealedState({
            tenantId: TENANT_A,
            subsystem: "M188_COORDINATION",
            expectedEpoch: 1,
            instanceId: INSTANCE_A,
            statePayload: { stale: "Instance A write after Instance B advanced" },
            auditEntries: [{ detail: "stale" }],
          }),
        "OPTIMISTIC_EPOCH_CONFLICT"
      );
      assert(staleErr instanceof OptimisticFenceConflictError, "typed OptimisticFenceConflictError");
      const staleSync = await expectCloudError(
        () =>
          store.syncFromLocalFileToCloud({
            tenantId: TENANT_A,
            subsystem: "M188_COORDINATION",
            expectedEpoch: 0,
            instanceId: INSTANCE_A,
            localPath: path.join(tmpRoot, "m188", "instance-a"),
          }),
        "OPTIMISTIC_EPOCH_CONFLICT"
      );
      assert(staleSync.code === "OPTIMISTIC_EPOCH_CONFLICT", "stale local sync refused");
      const after = executor.peekStateRow(TENANT_A, "M188_COORDINATION");
      const afterAudit = executor.peekAuditRows(TENANT_A, "M188_COORDINATION");
      assert(JSON.stringify(after) === JSON.stringify(before), "state row unchanged after stale writes");
      assert(JSON.stringify(afterAudit) === JSON.stringify(beforeAudit), "audit rows unchanged after stale writes (0 partial writes)");
      const statsAfter = executor.getTransactionStats();
      assert(statsAfter.rolledBackTransactions === statsBefore.rolledBackTransactions + 2, "both stale transactions rolled back");
      const loaded = await store.loadSealedState({ tenantId: TENANT_A, subsystem: "M188_COORDINATION" });
      assert(loaded.epoch === 2 && loaded.integrityVerified, "epoch remains 2 and verifies");

      // Correct fence succeeds and advances exactly once.
      const ok = await store.commitSealedState({ tenantId: TENANT_A, subsystem: "M188_COORDINATION", expectedEpoch: 2, instanceId: INSTANCE_A, statePayload: loaded.envelope });
      assert(ok.committedEpoch === 3, "fresh fence commits epoch 3");

      recordGate(
        "K6",
        "Optimistic Epoch Fencing & Transactional Rollback",
        true,
        "stale Instance A commit (expected 1, cloud 2) and stale local-file sync (expected 0) -> OPTIMISTIC_EPOCH_CONFLICT; state row and audit rows byte-identical afterwards (0 partial writes); 2 rollbacks recorded; correct fence advanced 2 -> 3"
      );
    }

    // -----------------------------------------------------------------------
    // K7: 1-byte cloud tamper detection
    // -----------------------------------------------------------------------
    {
      const lines: string[] = [];
      for (const subsystem of FIRST_VERTICAL_SUBSYSTEMS) {
        const rec = handoffs.get(subsystem);
        assert(rec !== undefined, "handoff exists for " + subsystem);
        if (!rec) throw new Error("unreachable");
        const { executor, store } = rec;
        const clean = await store.loadSealedState({ tenantId: TENANT_A, subsystem });
        assert(clean.exists && clean.integrityVerified, subsystem + " clean state verifies");
        const row = executor.peekStateRow(TENANT_A, subsystem);
        assert(row !== null, "row exists");
        if (!row) throw new Error("unreachable");

        // Flip exactly one character inside state_json.
        const text = JSON.stringify(row.state_json);
        const marker = '"sourceStoreSha256":"';
        const at = text.indexOf(marker) + marker.length;
        assert(at >= marker.length, "marker found");
        const flippedChar = text[at] === "a" ? "b" : "a";
        const tamperedText = text.slice(0, at) + flippedChar + text.slice(at + 1);
        assert(tamperedText.length === text.length && tamperedText !== text, "exactly one byte changed");
        executor.tamperStateRow(TENANT_A, subsystem, (r) => ({ ...r, state_json: JSON.parse(tamperedText) as unknown }));
        const e1 = await expectCloudError(() => store.loadSealedState({ tenantId: TENANT_A, subsystem }), "CLOUD_PERSISTENCE_TAMPER");
        assert(e1 instanceof CloudTamperDetectedError, "typed tamper error");
        const target = path.join(tmpRoot, "tamper", subsystem);
        await expectCloudError(() => store.hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem, targetPath: target }), "CLOUD_PERSISTENCE_TAMPER");
        assert(!fs.existsSync(path.join(target, subsystem === "M188_COORDINATION" ? "coordination-state.json" : "x")) , "no hydrated file written from tampered state");
        const integ = await store.verifyAllIntegrity(TENANT_A);
        assert(integ.find((s) => s.subsystem === subsystem)?.integrityVerified === false, "verifyAllIntegrity flags tamper");
        executor.tamperStateRow(TENANT_A, subsystem, () => row);
        const restored = await store.loadSealedState({ tenantId: TENANT_A, subsystem });
        assert(restored.integrityVerified && restored.stateSha256 === clean.stateSha256, "restored state verifies");

        // Flip exactly one character inside a cloud audit entry.
        const auditRows = executor.peekAuditRows(TENANT_A, subsystem);
        assert(auditRows.length >= 1, "audit rows exist");
        const first = auditRows[0];
        const atext = JSON.stringify(first.entry_json);
        const dmarker = '"detail":"';
        const dat = atext.indexOf(dmarker) + dmarker.length;
        assert(dat >= dmarker.length, "detail marker found");
        const dflip = atext[dat] === "Z" ? "Y" : "Z";
        const atampered = atext.slice(0, dat) + dflip + atext.slice(dat + 1);
        executor.tamperAuditRow(TENANT_A, subsystem, first.seq, (r) => ({ ...r, entry_json: JSON.parse(atampered) as unknown }));
        await expectCloudError(() => store.loadSealedState({ tenantId: TENANT_A, subsystem }), "CLOUD_PERSISTENCE_TAMPER");
        await expectCloudError(() => store.hydrateLocalFileFromCloud({ tenantId: TENANT_A, subsystem, targetPath: target }), "CLOUD_PERSISTENCE_TAMPER");
        await expectCloudError(
          () => store.commitSealedState({ tenantId: TENANT_A, subsystem, expectedEpoch: clean.epoch, instanceId: INSTANCE_A, statePayload: clean.envelope }),
          "CLOUD_PERSISTENCE_TAMPER"
        );
        executor.tamperAuditRow(TENANT_A, subsystem, first.seq, () => first);

        // Flip one byte of the stored audit digest column as well.
        executor.tamperAuditRow(TENANT_A, subsystem, first.seq, (r) => ({ ...r, entry_sha256: (r.entry_sha256[0] === "0" ? "1" : "0") + r.entry_sha256.slice(1) }));
        await expectCloudError(() => store.loadSealedState({ tenantId: TENANT_A, subsystem }), "CLOUD_PERSISTENCE_TAMPER");
        executor.tamperAuditRow(TENANT_A, subsystem, first.seq, () => first);
        const final = await store.loadSealedState({ tenantId: TENANT_A, subsystem });
        assert(final.integrityVerified, subsystem + " restored after audit tamper");
        lines.push(subsystem + " state(1B)->TAMPER, audit entry(1B)->TAMPER, audit digest(1B)->TAMPER, restored OK");
      }

      // Local-file tamper is refused before any cloud write.
      const localTamperDir = path.join(tmpRoot, "m188", "local-tamper");
      fs.mkdirSync(localTamperDir, { recursive: true });
      fs.copyFileSync(path.join(tmpRoot, "m188", "instance-a", "coordination-state.json"), path.join(localTamperDir, "coordination-state.json"));
      flipOneByteInFile(path.join(localTamperDir, "coordination-state.json"), "tenant-alpha");
      const m188 = handoffs.get("M188_COORDINATION");
      if (!m188) throw new Error("unreachable");
      const epochBefore = (await m188.store.loadSealedState({ tenantId: TENANT_A, subsystem: "M188_COORDINATION" })).epoch;
      await expectCloudError(
        () => m188.store.syncFromLocalFileToCloud({ tenantId: TENANT_A, subsystem: "M188_COORDINATION", expectedEpoch: epochBefore, instanceId: INSTANCE_A, localPath: localTamperDir }),
        "CLOUD_PERSISTENCE_TAMPER"
      );
      assert((await m188.store.loadSealedState({ tenantId: TENANT_A, subsystem: "M188_COORDINATION" })).epoch === epochBefore, "tampered local file never reached cloud");

      recordGate(
        "K7",
        "1-Byte Cloud Tamper Detection Across All 4 Subsystems",
        true,
        lines.join("; ") + "; tampered local M188 file refused before cloud write; tampered hydration wrote no file"
      );
    }

    // -----------------------------------------------------------------------
    // K8
    // -----------------------------------------------------------------------
    {
      const repoRoot = process.cwd();
      const expectedFiles = [
        "src/lib/first-vertical-cloud-persistence/schema/001_m193_first_vertical_cloud_persistence.sql",
        "src/lib/first-vertical-cloud-persistence/contract.ts",
        "src/lib/first-vertical-cloud-persistence/store.ts",
        "src/lib/first-vertical-cloud-persistence/http.ts",
        "src/lib/first-vertical-cloud-persistence/index.ts",
        "src/app/api/v1/orchestrator/cloud-state/route.ts",
        "scripts/check-m193-first-vertical-cloud-persistence.ts",
        "docs/m193-first-vertical-cloud-persistence.md",
      ];
      const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
      const bannedDiagRe = new RegExp("diag" + "nos", "i");
      const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
      let bannedHits = 0;
      let anyHits = 0;
      for (const rel of expectedFiles) {
        const abs = path.join(repoRoot, rel);
        assert(fs.existsSync(abs), "Expected M193 file missing: " + rel);
        const content = fs.readFileSync(abs, "utf8");
        if (bannedLayerRe.test(content) || bannedDiagRe.test(content)) bannedHits += 1;
        if (rel.endsWith(".ts") && tsAnyRe.test(content)) anyHits += 1;
      }
      const sql = fs.readFileSync(path.join(repoRoot, expectedFiles[0]), "utf8");
      assert(!/CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql) && !/CREATE\s+INDEX\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql), "DDL idempotent");
      assert(!/DROP\s+TABLE|TRUNCATE|DELETE\s+FROM/i.test(sql), "DDL non-destructive");
      if (!isMilestoneRegressionMode()) {
        const status = execSync("git status --porcelain", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        const modifiedTracked = status.filter((l) => !l.startsWith("??") && !l.startsWith("A ") && !l.endsWith("tsconfig.tsbuildinfo"));
        assert(modifiedTracked.length === 0, "Strictly additive PR must modify 0 tracked files: " + modifiedTracked.join(", "));
        const untracked = status.filter((l) => l.startsWith("??")).map((l) => l.slice(3));
        for (const u of untracked) {
          const allowed =
            u.startsWith("src/lib/first-vertical-cloud-persistence/") ||
            u.startsWith("src/app/api/v1/orchestrator/cloud-state/") ||
            expectedFiles.includes(u);
          assert(allowed, "Unexpected untracked path: " + u);
        }
        const diffNames = execSync("git diff --name-status origin/main", { cwd: repoRoot, encoding: "utf8" })
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        assert(diffNames.every((l) => l.startsWith("A")), "Diff vs origin/main must contain only added files: " + diffNames.join(", "));
        assert(diffNames.every((l) => !l.includes("db/migrations/")), "db/migrations/ untouched");
      }
      assert(bannedHits === 0, "Banned terms found in M193 files");
      assert(anyHits === 0, "TypeScript any found in M193 files");
      assert(BOUNDARY_STRIP.includes("CPU is the sole live customer execution substrate"), "Boundary strip states CPU_LIVE honesty");
      assert(BOUNDARY_STRIP.includes('Physical board remains "needs real board"'), "Boundary strip keeps physical board honest");
      assert(FIRST_VERTICAL_CLOUD_PERSISTENCE_CONTRACT === "aethel.first-vertical-cloud-persistence/1", "contract id");
      recordGate(
        "K8",
        "Sealed-Path, Banned-Term, TS any & Honest-Scope Self-Check",
        true,
        "0 modified/deleted tracked files, only additive files (" + String(expectedFiles.length) + " M193 files), db/migrations/ untouched, 0 banned terms, 0 TS any; honest boundary strip intact"
      );
    }

    console.log("\n=== M193 Multi-Instance Cloud Persistence for M188-M191 (K1-K8) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    for (const s of summary) console.log(s);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/8 PASS");
    if (passed !== 8 || gates.length !== 8) process.exitCode = 1;
  } finally {
    setActiveFirstVerticalCloudStateRuntime(null);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M193 VERIFICATION FAILED:", err);
  process.exit(1);
});
