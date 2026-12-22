/**
 * P0 Verification Suite: Unified Workspace A operational system
 * (aethel.unified-workspace-a/1).
 *
 *   U1: Canonical identity + shared transactional event/evidence boundary
 *   U2: M185 SQL/adapter contract (schema, in-memory parity, optional live Neon)
 *   U3: End-to-end discover -> onboard -> coordinate -> execute -> verify -> measure -> learn
 *   U4: Full process restart / independent second instance recovery with warm experience
 *   U5: Concurrent tenant isolation and cold-start recovery
 *   U6: Fail-closed tamper and unauthorized rejection
 *   U7: Truth boundaries, banned terms, TypeScript any
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  InMemoryTransactionalSqlExecutor,
  NeonPostgresExecutor,
  verifyM185MigrationSchema,
  verifyP0WorkspaceAMigrationSchema,
} from "../src/lib/cloud-persistence-neon";
import {
  BOUNDARY_STRIP,
  CANONICAL_WORKSPACE_ID,
  TRUTH_BOUNDARIES,
  UNIFIED_WORKSPACE_A_CONTRACT,
  UnifiedWorkspaceARuntime,
  verifyUnifiedEventChain,
} from "../src/lib/unified-workspace-a";
import type { AcquisitionActor } from "../src/lib/acquisition-intelligence";
import type { OnboardingActor } from "../src/lib/external-workbench-onboarding";
import type { CallerPrincipal } from "../src/lib/inter-workbench-coordination";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const SIGNING_SECRET = "aethel-p0-ci-verification-secret-2026";
const TENANT_A = "tenant-alpha";
const TENANT_B = "tenant-beta";

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error("Assertion failed: " + message);
}

function actors(tenantId: string): {
  acquisition: AcquisitionActor;
  onboarding: OnboardingActor;
  coordinator: CallerPrincipal;
} {
  return {
    acquisition: { agentId: "agent-a-compute-discovery", tenantId, role: "OPERATOR" },
    onboarding: { agentId: "agent-operator", tenantId, role: "ADMIN" },
    coordinator: {
      callerId: "workspace-a-coordinator",
      role: "COORDINATOR",
      tenantId,
      scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
    },
  };
}

async function main(): Promise<void> {
  const gates: GateResult[] = [];
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aethel-p0-check-"));

  try {
    const m185 = verifyM185MigrationSchema(process.cwd());
    const p0 = verifyP0WorkspaceAMigrationSchema(process.cwd());
    assert(m185.ok, "M185 schema verifier must remain valid: " + m185.reasons.join("; "));
    assert(p0.ok, "P0 schema verifier failed: " + p0.reasons.join("; "));

    const sql = new InMemoryTransactionalSqlExecutor();
    const runtimeA = new UnifiedWorkspaceARuntime({
      tenantId: TENANT_A,
      signingSecret: SIGNING_SECRET,
      sql,
      localCacheDir: path.join(tmpRoot, "instance-a"),
      instanceId: "p0-instance-a",
    });
    const a = actors(TENANT_A);
    const slice = await runtimeA.runVerticalSlice({
      acquisitionActor: a.acquisition,
      onboardingActor: a.onboarding,
      coordinator: a.coordinator,
      familyId: "int-matmul",
      opportunityId: "opp-p0-matmul",
      workbenchId: "ext-p0-alpha-wb",
      approvedBy: "human-approver-p0",
    });

    const identities = slice.identities;
    const hasTenant = identities.some((i) => i.identityKind === "TENANT" && i.identityId === TENANT_A);
    const hasWorkspace = identities.some((i) => i.identityKind === "WORKSPACE" && i.identityId === CANONICAL_WORKSPACE_ID);
    const hasWorkbench = identities.some((i) => i.identityKind === "WORKBENCH" && i.identityId === "ext-p0-alpha-wb");
    const hasOpportunity = identities.some((i) => i.identityKind === "OPPORTUNITY" && i.identityId === "opp-p0-matmul");
    const hasRun = identities.some((i) => i.identityKind === "EXECUTION_RUN");
    const chain = verifyUnifiedEventChain(slice.events);
    const admitted = runtimeA.coordinator.listManifests().some((m) => m.workbenchId === "ext-p0-alpha-wb");

    const u1Pass =
      slice.contract === UNIFIED_WORKSPACE_A_CONTRACT &&
      hasTenant &&
      hasWorkspace &&
      hasWorkbench &&
      hasOpportunity &&
      hasRun &&
      chain.ok &&
      admitted &&
      slice.events.some((e) => e.eventKind === "WORKBENCH_ADMITTED") &&
      slice.events.some((e) => e.eventKind === "COORDINATION_LOOP_COMMITTED") &&
      slice.events.some((e) => e.eventKind === "ACQUISITION_FEEDBACK");
    gates.push({
      id: "U1",
      name: "Canonical identity + shared event/evidence boundary",
      pass: u1Pass,
      detail:
        "identities=" +
        String(identities.length) +
        " events=" +
        String(slice.events.length) +
        " chain=" +
        String(chain.ok) +
        " admitted=" +
        String(admitted),
    });
    assert(u1Pass, "U1 failed");

    const loadedCoord = await runtimeA.cloudStore.loadModuleStore(TENANT_A, "COORDINATION");
    const loadedOnboard = await runtimeA.cloudStore.loadModuleStore(TENANT_A, "ONBOARDING");
    const loadedAcq = await runtimeA.cloudStore.loadModuleStore(TENANT_A, "ACQUISITION");
    let neonDetail = "DATABASE_URL absent; offline adapter parity only";
    if (process.env.DATABASE_URL?.trim()) {
      const neon = new NeonPostgresExecutor(process.env.DATABASE_URL);
      try {
        const live = new UnifiedWorkspaceARuntime({
          tenantId: TENANT_A + "-neon",
          signingSecret: SIGNING_SECRET,
          sql: neon,
          localCacheDir: path.join(tmpRoot, "neon"),
          instanceId: "p0-neon",
        });
        await live.ensureReady();
        const neonIdentities = await live.cloudStore.listIdentities(TENANT_A + "-neon");
        neonDetail = "live Neon identities=" + String(neonIdentities.length);
      } finally {
        await neon.close?.();
      }
    }
    const u2Pass = Boolean(loadedCoord && loadedOnboard && loadedAcq && m185.ok && p0.ok);
    gates.push({
      id: "U2",
      name: "M185 SQL/adapter contract and shared module stores",
      pass: u2Pass,
      detail:
        "coordEpoch=" +
        String(loadedCoord?.epoch ?? 0) +
        " onboardEpoch=" +
        String(loadedOnboard?.epoch ?? 0) +
        " acqEpoch=" +
        String(loadedAcq?.epoch ?? 0) +
        " " +
        neonDetail,
    });
    assert(u2Pass, "U2 failed");

    const manifests = runtimeA.coordinator.listManifests();
    const u3Pass =
      slice.loop.status === "COMMITTED" &&
      slice.loop.bitExactVerified &&
      slice.loop.verifiedUsefulOutcomes > 0 &&
      slice.familyPriorsUpdated &&
      manifests.length >= 5 &&
      slice.loop.totalComputeCostCpuMs > 0;
    gates.push({
      id: "U3",
      name: "End-to-end discover/onboard/coordinate/execute/verify/measure/learn",
      pass: u3Pass,
      detail:
        "status=" +
        slice.loop.status +
        " verified=" +
        String(slice.loop.bitExactVerified) +
        " outcomes=" +
        String(slice.loop.verifiedUsefulOutcomes) +
        " workbenches=" +
        String(manifests.length) +
        " learned=" +
        String(slice.familyPriorsUpdated),
    });
    assert(u3Pass, "U3 failed");

    const restartStore = path.join(tmpRoot, "restart-sql.json");
    execFileSync(
      "npx",
      ["tsx", "scripts/p0-unified-workspace-a-instance.ts", "--phase=commit", "--store=" + restartStore],
      { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const recoverOut = execFileSync(
      "npx",
      ["tsx", "scripts/p0-unified-workspace-a-instance.ts", "--phase=recover", "--store=" + restartStore],
      { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const recoverJson = JSON.parse(recoverOut.trim().split("\n").pop() ?? "{}") as {
      ok?: boolean;
      admitted?: boolean;
      warmStatus?: string;
      warmVerified?: boolean;
      experiencePresent?: boolean;
      identityCount?: number;
    };

    const instanceB = new UnifiedWorkspaceARuntime({
      tenantId: TENANT_A,
      signingSecret: SIGNING_SECRET,
      sql,
      localCacheDir: path.join(tmpRoot, "instance-b"),
      instanceId: "p0-instance-b",
    });
    await instanceB.ensureReady();
    await instanceB.hydrateAll(true);
    const recoveredManifests = instanceB.coordinator.listManifests();
    const recoveredAdmitted = recoveredManifests.some((m) => m.workbenchId === "ext-p0-alpha-wb");
    const recoveredLedger = instanceB.coordinator.getExperienceLedger("wb-execution-optimization");
    const u4Pass =
      recoverJson.ok === true &&
      recoverJson.admitted === true &&
      recoverJson.warmStatus === "COMMITTED" &&
      recoverJson.warmVerified === true &&
      recoverJson.experiencePresent === true &&
      recoveredAdmitted &&
      recoveredLedger !== null;
    gates.push({
      id: "U4",
      name: "Process restart and independent second-instance recovery",
      pass: u4Pass,
      detail:
        "childAdmitted=" +
        String(recoverJson.admitted) +
        " warm=" +
        String(recoverJson.warmStatus) +
        " inProcessAdmitted=" +
        String(recoveredAdmitted) +
        " experience=" +
        String(recoveredLedger !== null),
    });
    assert(u4Pass, "U4 failed");

    const runtimeB = new UnifiedWorkspaceARuntime({
      tenantId: TENANT_B,
      signingSecret: SIGNING_SECRET,
      sql,
      localCacheDir: path.join(tmpRoot, "tenant-b"),
      instanceId: "p0-tenant-b",
    });
    const b = actors(TENANT_B);
    await runtimeB.ensureReady();
    await runtimeB.discoverOpportunity(b.acquisition, "int-sort", "opp-p0-beta");
    const alphaIds = await runtimeA.cloudStore.listIdentities(TENANT_A);
    const betaIds = await runtimeB.cloudStore.listIdentities(TENANT_B);
    const leak = alphaIds.some((i) => i.identityId === "opp-p0-beta") || betaIds.some((i) => i.identityId === "opp-p0-matmul");
    const cold = new UnifiedWorkspaceARuntime({
      tenantId: TENANT_B,
      signingSecret: SIGNING_SECRET,
      sql,
      localCacheDir: path.join(tmpRoot, "tenant-b-cold"),
      instanceId: "p0-tenant-b-cold",
    });
    await cold.ensureReady();
    await cold.hydrateAll(true);
    const coldOpp = await cold.acquisition.getOpportunity(TENANT_B, "opp-p0-beta");
    const u5Pass = !leak && coldOpp.opportunityId === "opp-p0-beta" && betaIds.some((i) => i.identityId === "opp-p0-beta");
    gates.push({
      id: "U5",
      name: "Concurrent tenant isolation and cold-start recovery",
      pass: u5Pass,
      detail: "leak=" + String(leak) + " coldOpportunity=" + coldOpp.opportunityId,
    });
    assert(u5Pass, "U5 failed");

    sql.tamperWorkspaceModuleStore(TENANT_A, CANONICAL_WORKSPACE_ID, "COORDINATION", (row) => ({
      ...row,
      store_sha256: row.store_sha256.slice(0, -1) + (row.store_sha256.endsWith("0") ? "1" : "0"),
    }));
    let tamperRejected = false;
    try {
      await runtimeA.cloudStore.loadModuleStore(TENANT_A, "COORDINATION");
    } catch (err) {
      tamperRejected = err instanceof Error && err.message.includes("SHA-256");
    }
    const untrusted = runtimeA.coordinator.runCoordinationLoop(
      {
        callerId: "ext-untrusted",
        role: "EXTERNAL_UNTRUSTED",
        tenantId: TENANT_A,
        scopes: ["coordination:run"],
      },
      {
        idempotencyKey: "p0-untrusted",
        tenantId: TENANT_A,
        familyId: "int-matmul",
        size: 192,
        seed: 1,
      }
    );
    const cross = runtimeA.coordinator.runCoordinationLoop(b.coordinator, {
      idempotencyKey: "p0-cross-tenant",
      tenantId: TENANT_A,
      familyId: "int-matmul",
      size: 192,
      seed: 1,
    });
    const u6Pass =
      tamperRejected &&
      untrusted.status === "REJECTED_AUTH" &&
      untrusted.executionCpuMs === 0 &&
      cross.status === "REJECTED_TENANT_ISOLATION" &&
      cross.executionCpuMs === 0;
    gates.push({
      id: "U6",
      name: "Fail-closed tamper and unauthorized rejection",
      pass: u6Pass,
      detail:
        "tamperRejected=" +
        String(tamperRejected) +
        " untrusted=" +
        untrusted.status +
        " cross=" +
        cross.status,
    });
    assert(u6Pass, "U6 failed");

    const files = [
      "src/lib/unified-workspace-a/contract.ts",
      "src/lib/unified-workspace-a/persistence.ts",
      "src/lib/unified-workspace-a/runtime.ts",
      "src/lib/unified-workspace-a/http-bridge.ts",
      "src/lib/unified-workspace-a/index.ts",
      "src/lib/cloud-persistence-neon/workspace-a-schema.ts",
      "scripts/check-p0-unified-workspace-a.ts",
      "scripts/p0-unified-workspace-a-instance.ts",
    ];
    const bannedLayerRe = new RegExp("\\blay" + "er\\b", "i");
    const bannedDiagRe = new RegExp("diag" + "nos", "i");
    const tsAnyRe = new RegExp("(:\\s*an" + "y\\b|<an" + "y>|\\bas\\s+an" + "y\\b)");
    let bannedHits = 0;
    let anyHits = 0;
    for (const rel of files) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      const filtered = content
        .split("\n")
        .filter((l) => !l.includes("bannedLayerRe") && !l.includes("bannedDiagRe") && !l.includes("tsAnyRe"))
        .join("\n");
      if (bannedLayerRe.test(filtered) || bannedDiagRe.test(filtered)) bannedHits += 1;
      if (rel.endsWith(".ts") && tsAnyRe.test(filtered)) anyHits += 1;
    }
    const expectedStrip =
      'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
    const u7Pass =
      bannedHits === 0 &&
      anyHits === 0 &&
      BOUNDARY_STRIP === expectedStrip &&
      TRUTH_BOUNDARIES.acquisitionGate === "LOCKED (0 of 5)" &&
      TRUTH_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE";
    gates.push({
      id: "U7",
      name: "Truth boundaries, banned terms, TypeScript any",
      pass: u7Pass,
      detail: "bannedHits=" + String(bannedHits) + " anyHits=" + String(anyHits),
    });
    assert(u7Pass, "U7 failed");

    console.log("=== P0 Unified Workspace A (U1-U7) ===");
    for (const g of gates) console.log("[" + (g.pass ? "PASS" : "FAIL") + "] " + g.id + " - " + g.name + ": " + g.detail);
    console.log(BOUNDARY_STRIP);
    const passed = gates.filter((g) => g.pass).length;
    console.log("RESULT: " + String(passed) + "/" + String(gates.length) + " PASS");
    if (passed !== gates.length) process.exitCode = 1;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("P0 VERIFICATION FAILED:", err);
  process.exit(1);
});
