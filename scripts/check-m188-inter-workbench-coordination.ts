/**
 * M188 Verification Suite (C1-C8): Autonomous Inter-Workbench Coordination
 * Contract: aethel.inter-workbench-coordination/1
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { DEFAULT_PROOF_FAMILIES } from "../src/lib/autonomous-optimization-proof/proof";
import {
  ALL_COORDINATION_STAGES,
  BOUNDARY_STRIP,
  DEFAULT_WORKBENCH_IDS,
  HUMAN_APPROVAL_POLICY,
  INTER_WORKBENCH_COORDINATION_CONTRACT,
  InterWorkbenchCoordinator,
  TRUTH_BOUNDARIES,
  hashOf,
  round3,
  verifyArtifactEnvelope,
  verifyAuditChain,
  verifyManifest,
  type CallerPrincipal,
  type LoopExecutionOutcome,
} from "../src/lib/inter-workbench-coordination";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const gates: GateResult[] = [];

function recordGate(id: string, name: string, passed: boolean, detail: string): void {
  gates.push({ id, name, passed, detail });
  console.log((passed ? "[PASS] " : "[FAIL] ") + id + " - " + name + ": " + detail);
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error("ASSERTION_FAILED: " + msg);
}

const TENANT_ALPHA = "tenant-alpha";
const TENANT_BETA = "tenant-beta";

const coordCaller: CallerPrincipal = {
  callerId: "workspace-a-coordinator",
  role: "COORDINATOR",
  tenantId: TENANT_ALPHA,
  scopes: ["coordination:run", "coordination:read", "coordination:ablate"],
};

const recoveryCaller: CallerPrincipal = {
  callerId: "ops-recovery-01",
  role: "RECOVERY_OPERATOR",
  tenantId: TENANT_ALPHA,
  scopes: ["coordination:recover", "coordination:read"],
};

const untrustedCaller: CallerPrincipal = {
  callerId: "ext-untrusted-01",
  role: "EXTERNAL_UNTRUSTED",
  tenantId: TENANT_ALPHA,
  scopes: ["coordination:run"],
};

const crossTenantCaller: CallerPrincipal = {
  callerId: "beta-coordinator",
  role: "COORDINATOR",
  tenantId: TENANT_BETA,
  scopes: ["coordination:run", "coordination:read"],
};

const mainStoreDir = mkdtempSync(join(tmpdir(), "m188-main-"));
const faultStoreDir = mkdtempSync(join(tmpdir(), "m188-fault-"));

try {
  // =========================================================================
  // C1: Persistent identities & manifests + RBAC & cross-tenant refusal
  // =========================================================================
  const coord1 = new InterWorkbenchCoordinator({ tenantId: TENANT_ALPHA, storeDir: mainStoreDir });
  const manifests = coord1.listManifests();
  const byId = new Map(manifests.map((m) => [m.workbenchId, m]));

  const hasAll4 =
    manifests.length === 4 &&
    byId.has(DEFAULT_WORKBENCH_IDS.computeDiscovery) &&
    byId.has(DEFAULT_WORKBENCH_IDS.siliconArchitecture) &&
    byId.has(DEFAULT_WORKBENCH_IDS.executionOptimization) &&
    byId.has(DEFAULT_WORKBENCH_IDS.independentVerification);
  const allManifestsValid = manifests.every((m) => verifyManifest(m));
  const siliconManifest = byId.get(DEFAULT_WORKBENCH_IDS.siliconArchitecture);
  const siliconHonest =
    siliconManifest !== undefined &&
    siliconManifest.substrate === "SIMULATION_ONLY" &&
    siliconManifest.evidenceOnly === true;
  const cpuLiveManifests =
    byId.get(DEFAULT_WORKBENCH_IDS.computeDiscovery)?.substrate === "CPU_LIVE" &&
    byId.get(DEFAULT_WORKBENCH_IDS.executionOptimization)?.substrate === "CPU_LIVE" &&
    byId.get(DEFAULT_WORKBENCH_IDS.independentVerification)?.substrate === "CPU_LIVE";

  const authReject = coord1.runCoordinationLoop(untrustedCaller, {
    idempotencyKey: "c1-untrusted",
    tenantId: TENANT_ALPHA,
    familyId: "int-matmul",
    size: 192,
    seed: 101,
  });
  const tenantReject = coord1.runCoordinationLoop(crossTenantCaller, {
    idempotencyKey: "c1-cross-tenant",
    tenantId: TENANT_ALPHA,
    familyId: "int-matmul",
    size: 192,
    seed: 101,
  });
  const c1Pass =
    hasAll4 &&
    allManifestsValid &&
    siliconHonest &&
    cpuLiveManifests &&
    authReject.status === "REJECTED_AUTH" &&
    authReject.executionCpuMs === 0 &&
    authReject.chargedCpuMs === 0 &&
    tenantReject.status === "REJECTED_TENANT_ISOLATION" &&
    tenantReject.executionCpuMs === 0 &&
    tenantReject.chargedCpuMs === 0 &&
    HUMAN_APPROVAL_POLICY.externalCommunicationAllowed === false &&
    HUMAN_APPROVAL_POLICY.requiresExplicitHumanApproval === true;

  recordGate(
    "C1",
    "Persistent Workbench identities, manifests, RBAC & cross-tenant refusal",
    c1Pass,
    "manifests=" +
      String(manifests.length) +
      " silicon=SIMULATION_ONLY(evidenceOnly=true) authReject=" +
      authReject.status +
      " tenantReject=" +
      tenantReject.status +
      " zeroCpu=true"
  );
  assert(c1Pass, "C1 failed");

  // =========================================================================
  // C2: Full 8-stage closed loop across all 5/5 CPU_LIVE families (Run 1 Cold)
  // =========================================================================
  const run1Results: LoopExecutionOutcome[] = [];
  for (const spec of DEFAULT_PROOF_FAMILIES) {
    const out = coord1.runCoordinationLoop(coordCaller, {
      idempotencyKey: "run1-" + spec.familyId,
      tenantId: TENANT_ALPHA,
      familyId: spec.familyId,
      size: spec.size,
      seed: 1001,
      repeats: 3,
      includeSiliconAdvisory: true,
    });
    run1Results.push(out);
  }

  // Also check idempotent replay of Run 1 int-matmul (0 re-execution, 0 double charge)
  const run1Replay = coord1.runCoordinationLoop(coordCaller, {
    idempotencyKey: "run1-int-matmul",
    tenantId: TENANT_ALPHA,
    familyId: "int-matmul",
    size: 192,
    seed: 1001,
    repeats: 3,
    includeSiliconAdvisory: true,
  });

  const allArtifactsRun1 = coord1.listArtifacts();
  const allArtifactsValid = allArtifactsRun1.every((a) => verifyArtifactEnvelope(a, TENANT_ALPHA).valid);
  const siliconArtifacts = allArtifactsRun1.filter((a) => a.kind === "SILICON_ADVISORY_EVIDENCE");
  const siliconArtifactsSeparated =
    siliconArtifacts.length === 5 &&
    siliconArtifacts.every((a) => a.substrate === "SIMULATION_ONLY" && a.evidenceOnly === true);
  const execArtifacts = allArtifactsRun1.filter((a) => a.kind === "EXECUTION_RESULT");
  const execArtifactsCpuLive =
    execArtifacts.length === 5 &&
    execArtifacts.every((a) => a.substrate === "CPU_LIVE" && a.evidenceOnly === false);

  const c2Pass =
    run1Results.length === 5 &&
    run1Results.every(
      (r) =>
        r.status === "COMMITTED" &&
        r.bitExactVerified &&
        r.selectionSource === "COLD_CHARACTERIZATION" &&
        r.admittedToExperience &&
        r.siliconAdvisoryIncluded &&
        r.siliconAdvisorySubstrate === "SIMULATION_ONLY" &&
        r.stagesCompleted.join(",") === ALL_COORDINATION_STAGES.join(",")
    ) &&
    run1Replay.replayed === true &&
    run1Replay.loopId === run1Results[0].loopId &&
    allArtifactsValid &&
    siliconArtifactsSeparated &&
    execArtifactsCpuLive;

  recordGate(
    "C2",
    "Full 8-stage loop across 5/5 CPU_LIVE families + SIMULATION_ONLY separation",
    c2Pass,
    "5/5 COMMITTED, 8/8 stages, bitExact=5/5, artifacts=" +
      String(allArtifactsRun1.length) +
      ", replay=true, siliconAdvisory=SIMULATION_ONLY(5/5)"
  );
  assert(c2Pass, "C2 failed");

  // =========================================================================
  // C3: Sealed artifact exchange tamper & cross-tenant rejection
  // =========================================================================
  const faultCoord = new InterWorkbenchCoordinator({ tenantId: TENANT_ALPHA, storeDir: faultStoreDir });
  const tamperOut = faultCoord.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c3-tamper",
    tenantId: TENANT_ALPHA,
    familyId: "int-sort",
    size: 10000,
    seed: 2001,
    faultInjection: { mode: "TAMPER_ARTIFACT_IN_FLIGHT" },
  });
  const crossTenantArtOut = faultCoord.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c3-cross-tenant-art",
    tenantId: TENANT_ALPHA,
    familyId: "int-sort",
    size: 10000,
    seed: 2001,
    faultInjection: { mode: "CROSS_TENANT_ARTIFACT" },
  });

  const c3Pass =
    tamperOut.status === "REJECTED_ARTIFACT_TAMPER" &&
    tamperOut.executionCpuMs === 0 &&
    tamperOut.chargedCpuMs === 0 &&
    tamperOut.admittedToExperience === false &&
    crossTenantArtOut.status === "REJECTED_CROSS_TENANT_ARTIFACT" &&
    crossTenantArtOut.executionCpuMs === 0 &&
    crossTenantArtOut.chargedCpuMs === 0 &&
    crossTenantArtOut.admittedToExperience === false;

  recordGate(
    "C3",
    "Sealed artifact exchange tamper & cross-tenant rejection",
    c3Pass,
    "tamper=" +
      tamperOut.status +
      " crossTenant=" +
      crossTenantArtOut.status +
      " zeroCpu=true zeroCharge=true"
  );
  assert(c3Pass, "C3 failed");

  // =========================================================================
  // C4: Agent B verification failure containment, failover & privileged recovery
  // =========================================================================
  const corruptFailoverOut = faultCoord.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c4-corrupt-failover",
    tenantId: TENANT_ALPHA,
    familyId: "modp-poly-square",
    size: 1024,
    seed: 3001,
    repeats: 3,
    faultInjection: { mode: "CORRUPT_EXECUTION_OUTPUT" },
  });

  // Unexpected delegation & execution exceptions contained with 0 charge / 0 admission
  const delExOut = faultCoord.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c4-delegation-ex",
    tenantId: TENANT_ALPHA,
    familyId: "modp-poly-square",
    size: 1024,
    seed: 3002,
    faultInjection: { mode: "UNEXPECTED_DELEGATION_EXCEPTION" },
  });
  const execExOut = faultCoord.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c4-exec-ex",
    tenantId: TENANT_ALPHA,
    familyId: "modp-poly-square",
    size: 1024,
    seed: 3003,
    faultInjection: { mode: "UNEXPECTED_EXECUTION_EXCEPTION" },
  });

  // Unprivileged recovery refused; RECOVERY_OPERATOR succeeds
  const unprivRecover = faultCoord.recoverWorkbench(coordCaller, DEFAULT_WORKBENCH_IDS.executionOptimization);
  const privRecover = faultCoord.recoverWorkbench(recoveryCaller, DEFAULT_WORKBENCH_IDS.executionOptimization);
  const faultPortfolio = faultCoord.buildPortfolioSummary();

  const c4Pass =
    corruptFailoverOut.status === "COMMITTED" &&
    corruptFailoverOut.bitExactVerified &&
    corruptFailoverOut.failoverUsed &&
    corruptFailoverOut.quarantinedWorkbenchIds.includes(DEFAULT_WORKBENCH_IDS.executionOptimization) &&
    corruptFailoverOut.activeExecutionWorkbenchId === DEFAULT_WORKBENCH_IDS.executionOptimization + "-02" &&
    delExOut.status === "FAILED_CONTAINED" &&
    delExOut.chargedCpuMs === 0 &&
    delExOut.admittedToExperience === false &&
    execExOut.status === "FAILED_CONTAINED" &&
    execExOut.chargedCpuMs === 0 &&
    execExOut.admittedToExperience === false &&
    unprivRecover.ok === false &&
    unprivRecover.status === "REJECTED_AUTH" &&
    privRecover.ok === true &&
    privRecover.manifest?.status === "ACTIVE" &&
    faultPortfolio.reconciled &&
    faultPortfolio.unverifiedAdmissions === 0 &&
    faultPortfolio.nonCommittedChargeMs === 0;

  recordGate(
    "C4",
    "Agent B verification containment, isolated failover & privileged recovery",
    c4Pass,
    "failoverWb=" +
      String(corruptFailoverOut.activeExecutionWorkbenchId) +
      " quarantined=" +
      corruptFailoverOut.quarantinedWorkbenchIds.join(",") +
      " unprivRecover=" +
      unprivRecover.status +
      " privRecover=" +
      privRecover.status +
      " reconciled=" +
      String(faultPortfolio.reconciled)
  );
  assert(c4Pass, "C4 failed");

  // =========================================================================
  // C5: Durable crash-restart & recursive CPU_LIVE learning (Run 2 Warm)
  // =========================================================================
  // Simulate cold process crash-restart by loading brand-new coordinator instance from disk
  const coord2 = InterWorkbenchCoordinator.loadFromDisk(mainStoreDir);
  const priorsAfterRun1 = coord2.rankOpportunities();
  const priorsUpdatedFromRun1 =
    priorsAfterRun1.length === 5 &&
    priorsAfterRun1.every((p) => p.verifiedRuns === 1 && p.priorScore !== 1.0 && p.lastVerifiedStrategyId !== null);

  const run2Results: LoopExecutionOutcome[] = [];
  for (const spec of DEFAULT_PROOF_FAMILIES) {
    const out = coord2.runCoordinationLoop(coordCaller, {
      idempotencyKey: "run2-" + spec.familyId,
      tenantId: TENANT_ALPHA,
      familyId: spec.familyId,
      size: spec.size,
      seed: 2002,
      repeats: 3,
      includeSiliconAdvisory: true,
    });
    run2Results.push(out);
  }

  console.log("\n=== CPU_LIVE Run 1 (Cold) vs Post-Crash Run 2 (Warm) ===");
  let fasterCount = 0;
  for (let i = 0; i < DEFAULT_PROOF_FAMILIES.length; i += 1) {
    const r1 = run1Results[i];
    const r2 = run2Results[i];
    const speedup = r2.totalComputeCostCpuMs > 0 ? round3(r1.totalComputeCostCpuMs / r2.totalComputeCostCpuMs) : 0;
    const isFaster = r2.totalComputeCostCpuMs < r1.totalComputeCostCpuMs;
    if (isFaster) fasterCount += 1;
    console.log(
      "  " +
        r1.familyId.padEnd(18) +
        " Run1=" +
        String(r1.totalComputeCostCpuMs).padStart(7) +
        "ms -> Run2=" +
        String(r2.totalComputeCostCpuMs).padStart(7) +
        "ms (" +
        String(speedup) +
        "x) bitExact=" +
        String(r2.bitExactVerified) +
        " priorScore=" +
        String(r2.learningUpdate?.previousPriorScore) +
        "->" +
        String(r2.learningUpdate?.updatedPriorScore)
    );
  }

  const priorsAfterRun2 = coord2.rankOpportunities();
  const priorsUpdatedInRun2 =
    priorsAfterRun2.length === 5 &&
    priorsAfterRun2.every((p) => p.verifiedRuns === 2 && p.scoreHistory.length === 3);

  const c5Pass =
    priorsUpdatedFromRun1 &&
    priorsUpdatedInRun2 &&
    run2Results.every(
      (r) =>
        r.status === "COMMITTED" &&
        r.bitExactVerified &&
        r.selectionSource === "PERSISTED_BOUNDED_EXPERIENCE"
    ) &&
    fasterCount === 5;

  recordGate(
    "C5",
    "Durable crash-restart, 5/5 CPU_LIVE speedup & recursive discovery prior learning",
    c5Pass,
    "faster=" +
      String(fasterCount) +
      "/5 bitExact=5/5 topPrior=" +
      priorsAfterRun2[0].familyId +
      "(" +
      String(priorsAfterRun2[0].priorScore) +
      " outcomes/s)"
  );
  assert(c5Pass, "C5 failed");

  // =========================================================================
  // C6: Causal ablation (clearing experience returns to cold cost, provenance intact)
  // =========================================================================
  const ablateRes = coord2.clearExecutionExperience(coordCaller, DEFAULT_WORKBENCH_IDS.executionOptimization);
  const ablatedOut = coord2.runCoordinationLoop(coordCaller, {
    idempotencyKey: "c6-ablation-int-sort",
    tenantId: TENANT_ALPHA,
    familyId: "int-sort",
    size: 10000,
    seed: 3003,
    repeats: 3,
    includeSiliconAdvisory: true,
  });
  const warmSort = run2Results.find((r) => r.familyId === "int-sort");
  const auditAfterAblation = verifyAuditChain(coord2.listAuditEntries());

  const c6Pass =
    ablateRes.ok &&
    ablatedOut.status === "COMMITTED" &&
    ablatedOut.bitExactVerified &&
    ablatedOut.selectionSource === "COLD_CHARACTERIZATION" &&
    warmSort !== undefined &&
    ablatedOut.totalComputeCostCpuMs > warmSort.totalComputeCostCpuMs * 3 &&
    auditAfterAblation.valid;

  recordGate(
    "C6",
    "Causal ablation returns execution to cold cost while preserving provenance/audit",
    c6Pass,
    "warmSort=" +
      String(warmSort?.totalComputeCostCpuMs) +
      "ms ablatedSort=" +
      String(ablatedOut.totalComputeCostCpuMs) +
      "ms selection=" +
      String(ablatedOut.selectionSource) +
      " auditValid=" +
      String(auditAfterAblation.valid)
  );
  assert(c6Pass, "C6 failed");

  // =========================================================================
  // C7: Provenance completeness, 1-byte tamper detection & reconciled evidence bundle
  // =========================================================================
  const portfolio = coord2.buildPortfolioSummary();
  const evidence = coord2.buildEvidenceBundle();
  const { bundleSha256, ...unsignedBundle } = evidence;
  const bundleSealValid = hashOf(unsignedBundle) === bundleSha256;

  // Test 1-byte tamper detection on persisted store file
  const storePath = coord2.getStoreFilePath();
  assert(storePath !== null, "storePath missing");
  const originalRaw = readFileSync(storePath!, "utf8");
  const tamperedRaw = originalRaw.replace("COMMITTED", "COMMITTEX");
  writeFileSync(storePath!, tamperedRaw, "utf8");
  let storeTamperRejected = false;
  try {
    InterWorkbenchCoordinator.loadFromDisk(mainStoreDir);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    storeTamperRejected = msg.includes("PERSISTENCE_COMMITTED_TAMPER");
  }
  writeFileSync(storePath!, originalRaw, "utf8");

  // Test 1-byte tamper detection on audit chain
  const auditCopy = [...coord2.listAuditEntries()];
  auditCopy[0] = { ...auditCopy[0], detail: auditCopy[0].detail + "X" };
  const auditTamperCheck = verifyAuditChain(auditCopy);

  const c7Pass =
    portfolio.reconciled &&
    portfolio.verifiedUsefulOutcomes === 11 &&
    portfolio.sumOfWorkbenchOutcomes === 11 &&
    portfolio.unverifiedAdmissions === 0 &&
    portfolio.nonCommittedChargeMs === 0 &&
    bundleSealValid &&
    storeTamperRejected &&
    auditTamperCheck.valid === false &&
    auditTamperCheck.reason.includes("PERSISTENCE_COMMITTED_TAMPER") &&
    evidence.contract === INTER_WORKBENCH_COORDINATION_CONTRACT &&
    evidence.boundaryStrip === BOUNDARY_STRIP &&
    evidence.truthBoundaries.acquisitionGate === TRUTH_BOUNDARIES.acquisitionGate;

  recordGate(
    "C7",
    "Provenance completeness, 1-byte tamper rejection & reconciled evidence bundle",
    c7Pass,
    "outcomes=" +
      String(portfolio.verifiedUsefulOutcomes) +
      " totalCpuMs=" +
      String(portfolio.totalComputeCostCpuMs) +
      " outcomes/s=" +
      String(portfolio.outcomesPerComputeSecond) +
      " reconciled=" +
      String(portfolio.reconciled) +
      " storeTamperRejected=" +
      String(storeTamperRejected) +
      " auditTamperRejected=" +
      String(!auditTamperCheck.valid) +
      " bundleSha=" +
      bundleSha256.slice(0, 12)
  );
  assert(c7Pass, "C7 failed");

  // =========================================================================
  // C8: Repo hygiene & honesty check
  // =========================================================================
  const repoRoot = process.cwd();
  const newFiles = [
    "src/lib/inter-workbench-coordination/contract.ts",
    "src/lib/inter-workbench-coordination/registry.ts",
    "src/lib/inter-workbench-coordination/coordinator.ts",
    "src/lib/inter-workbench-coordination/index.ts",
    "scripts/check-m188-inter-workbench-coordination.ts",
    "docs/m188-inter-workbench-coordination.md",
  ];

  const bannedLayer = new RegExp("\\b" + "lay" + "er\\b", "i");
  const bannedDiag = new RegExp("diag" + "nos", "i");
  const bannedAny = new RegExp(":\\s*an" + "y\\b|<an" + "y>|as\\s+an" + "y\\b");
  let bannedHits = 0;

  for (const rel of newFiles) {
    const text = readFileSync(join(repoRoot, rel), "utf8");
    if (bannedLayer.test(text) || bannedDiag.test(text) || bannedAny.test(text)) {
      bannedHits += 1;
      console.error("Banned term or TS any found in " + rel);
    }
  }

  const regressionMode = isMilestoneRegressionMode();
  let modifiedTracked: string[] = [];
  if (!regressionMode) {
    const diffStat = execFileSync("git", ["diff", "--name-status", "origin/main"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();
    modifiedTracked = diffStat
      .split("\n")
      .filter((l) => l.trim().length > 0 && !l.startsWith("A	") && !l.includes("tsconfig.tsbuildinfo"));
  }

  const c8Pass =
    bannedHits === 0 &&
    modifiedTracked.length === 0 &&
    TRUTH_BOUNDARIES.acquisitionGate === "LOCKED (0 of 5)" &&
    TRUTH_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
    TRUTH_BOUNDARIES.virtualSilicon === "SIMULATION_ONLY" &&
    TRUTH_BOUNDARIES.physicalChip === "NOT_ESTABLISHED";

  recordGate(
    "C8",
    "Repo hygiene & honesty boundaries",
    c8Pass,
    "bannedHits=" +
      String(bannedHits) +
      " modifiedTracked=" +
      String(modifiedTracked.length) +
      " acquisitionGate=" +
      TRUTH_BOUNDARIES.acquisitionGate
  );
  assert(c8Pass, "C8 failed");

  console.log("\nSUMMARY: " + String(gates.filter((g) => g.passed).length) + "/" + String(gates.length) + " gates PASSED");
  console.log(BOUNDARY_STRIP);
} finally {
  rmSync(mainStoreDir, { recursive: true, force: true });
  rmSync(faultStoreDir, { recursive: true, force: true });
}
