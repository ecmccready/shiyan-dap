/**
 * M199 Deterministic Verification Suite (L1-L8):
 *   L1: Valid signed M198 certificate accepted; tampered or unaccepted M198
 *       certificate rejected fail-closed.
 *   L2: Multi-cycle (2+ cycles) live CPU_LIVE execution across verified
 *       families with bit-exact parity and real measured Verified useful
 *       outcomes / Total compute cost.
 *   L3: Hash-chained cycle ledger integrity & cumulative telemetry roll-up.
 *   L4: Fail-closed drift detection (SLA_DRIFT_ALERT triggered deterministically
 *       when threshold exceeds measured ratio; HEALTHY when met).
 *   L5: Recursive Workspace A prior feedback ranked from real observed CPU_LIVE
 *       efficiency with zero outbound comms/billing writes (outboundExecuted: false).
 *   L6: Optional Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true
 *       only in Proof/Acceptance context, plus clean CPU-only mode when toggled off.
 *   L7: SHA-256 + HMAC-SHA256 receipt signing, deterministic Markdown render,
 *       and 1-byte tamper detection fail-closed.
 *   L8: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200
 *       + GET manifest) and honest boundary invariants (Acquisition gate LOCKED 0 of 5).
 */
import assert from "node:assert/strict";
import { CustomerPilotAcceptanceService } from "../src/lib/customer-pilot-acceptance";
import {
  ACQUISITION_GATE_NOTE,
  CLOSED_LOOP_TENANT_OPS_CONTRACT,
  ClosedLoopTenantOpsError,
  ClosedLoopTenantOpsService,
  CORE_VALUE_METRIC,
  computeCycleDigest,
  computeLedgerGenesisDigest,
  createClosedLoopTenantOpsRuntime,
  renderTenantOpsMarkdown,
  type ClosedLoopTenantOpsReceipt,
} from "../src/lib/closed-loop-tenant-ops";

const TEST_SECRET = "m199-deterministic-signing-secret-2026-shiyan";
const TEST_TENANT = "tenant-m199-silicon";
const TEST_ORG = "shiyan-silicon-ops";

interface AssertionSummary {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
}

async function main(): Promise<void> {
  const results: AssertionSummary[] = [];
  const acceptanceSvc = new CustomerPilotAcceptanceService();
  const opsSvc = new ClosedLoopTenantOpsService();

  // Issue a real live CPU_LIVE signed M198 certificate as enrollment input
  const acceptedPilot = await acceptanceSvc.runPilotAcceptance({
    tenantId: TEST_TENANT,
    organizationHandle: TEST_ORG,
    vertical: "COMPUTE_SILICON",
    workloadFamilies: ["int-matmul", "int-gram", "modp-convolution"],
    repeats: 2,
    seed: 19900,
    minVerifiedOutcomeRate: 1.0,
    minEfficiencyRatio: 0.5,
    includeVirtualSiliconAnnex: false,
    signingSecret: TEST_SECRET,
  });
  assert.equal(acceptedPilot.certificate.acceptance.acceptancePassed, true, "M198 certificate should pass acceptance");

  // Also issue an unaccepted M198 certificate (impossible efficiency ratio)
  const unacceptedPilot = await acceptanceSvc.runPilotAcceptance({
    tenantId: TEST_TENANT,
    organizationHandle: TEST_ORG,
    vertical: "COMPUTE_SILICON",
    workloadFamilies: ["int-matmul"],
    repeats: 1,
    seed: 19900,
    minVerifiedOutcomeRate: 1.0,
    minEfficiencyRatio: 9.99,
    includeVirtualSiliconAnnex: false,
    signingSecret: TEST_SECRET,
  });
  assert.equal(
    unacceptedPilot.certificate.acceptance.acceptancePassed,
    false,
    "Unaccepted M198 certificate must have acceptancePassed=false"
  );

  // L1: Valid signed M198 cert accepted; tampered & unaccepted certs rejected fail-closed
  const validEnrollment = opsSvc.validateEnrollment({
    acceptanceCertificate: acceptedPilot.certificate,
    cycles: 2,
    repeatsPerCycle: 2,
    minOptimizedVsBaselineRatio: 0.5,
    signingSecret: TEST_SECRET,
  });
  assert.equal(validEnrollment.tenantId, TEST_TENANT);
  assert.equal(validEnrollment.vertical, "COMPUTE_SILICON");

  const tamperedCert = JSON.parse(JSON.stringify(acceptedPilot.certificate)) as Record<string, unknown>;
  tamperedCert.pilotId = String(tamperedCert.pilotId) + "X";
  let tamperedRejected = false;
  try {
    opsSvc.validateEnrollment({
      acceptanceCertificate: tamperedCert as unknown as typeof acceptedPilot.certificate,
      signingSecret: TEST_SECRET,
    });
  } catch (err) {
    assert.ok(err instanceof ClosedLoopTenantOpsError);
    assert.equal(err.code, "INVALID_ACCEPTANCE_CERTIFICATE");
    tamperedRejected = true;
  }
  assert.equal(tamperedRejected, true, "Tampered M198 certificate must be rejected fail-closed");

  let unacceptedRejected = false;
  try {
    opsSvc.validateEnrollment({
      acceptanceCertificate: unacceptedPilot.certificate,
      signingSecret: TEST_SECRET,
    });
  } catch (err) {
    assert.ok(err instanceof ClosedLoopTenantOpsError);
    assert.equal(err.code, "UNACCEPTED_PILOT_CERTIFICATE");
    unacceptedRejected = true;
  }
  assert.equal(unacceptedRejected, true, "Unaccepted M198 certificate must be rejected fail-closed");

  results.push({
    id: "L1",
    name: "M198 certificate fail-closed enrollment gate",
    detail: "valid accepted; tampered (INVALID_ACCEPTANCE_CERTIFICATE) & unaccepted (UNACCEPTED_PILOT_CERTIFICATE) rejected",
  });

  // L2: Multi-cycle (3 cycles) live CPU_LIVE execution with bit-exact parity & real measured metric
  const healthyRun = await opsSvc.runTenantOpsLoop({
    acceptanceCertificate: acceptedPilot.certificate,
    cycles: 3,
    repeatsPerCycle: 2,
    seedBase: 19901,
    minOptimizedVsBaselineRatio: 0.5,
    includeVirtualSiliconAnnex: true,
    signingSecret: TEST_SECRET,
  });
  const healthyReceipt = healthyRun.receipt;
  assert.equal(healthyReceipt.cycles.length, 3, "Expected 3 live CPU_LIVE cycles");
  assert.equal(healthyReceipt.cumulative.cyclesExecuted, 3);
  assert.equal(healthyReceipt.cumulative.substrate, "CPU_LIVE");
  assert.equal(healthyReceipt.cumulative.metricName, CORE_VALUE_METRIC);
  assert.equal(healthyReceipt.cumulative.allCyclesVerifiedBitExact, true);
  assert.equal(healthyReceipt.cumulative.allCyclesOutputParity, true);
  assert.ok(healthyReceipt.cumulative.cumulativeBaselineOutcomesPerSec > 0);
  assert.ok(healthyReceipt.cumulative.cumulativeOptimizedOutcomesPerSec > 0);
  assert.ok(healthyReceipt.cumulative.totalOptimizedComputeCostCpuMs > 0);

  for (const cycle of healthyReceipt.cycles) {
    assert.equal(cycle.substrate, "CPU_LIVE");
    assert.equal(cycle.allFamiliesVerifiedBitExact, true);
    assert.equal(cycle.allFamiliesOutputParity, true);
    assert.equal(cycle.familyComparisons.length, 3);
    assert.ok(cycle.baselineOutcomesPerSec > 0);
    assert.ok(cycle.optimizedOutcomesPerSec > 0);
  }

  results.push({
    id: "L2",
    name: "Multi-cycle live CPU_LIVE execution & bit-exact parity",
    detail:
      "3 cycles x 3 families bit-exact; cumulative " +
      String(healthyReceipt.cumulative.cumulativeBaselineOutcomesPerSec) +
      " -> " +
      String(healthyReceipt.cumulative.cumulativeOptimizedOutcomesPerSec) +
      " outcomes/s (" +
      String(healthyReceipt.cumulative.cumulativeEfficiencyRatio) +
      "x)",
  });

  // L3: Hash-chained cycle ledger integrity & cumulative telemetry roll-up
  const expectedGenesis = computeLedgerGenesisDigest(acceptedPilot.certificate.certificateSha256);
  assert.equal(healthyReceipt.cumulative.ledgerGenesisDigest, expectedGenesis);
  let cursor = expectedGenesis;
  let sumBaseOut = 0;
  let sumOptOut = 0;
  for (let i = 0; i < healthyReceipt.cycles.length; i += 1) {
    const c = healthyReceipt.cycles[i];
    assert.equal(c.cycleIndex, i + 1);
    assert.equal(c.prevCycleDigest, cursor);
    const recomputed = computeCycleDigest({
      prevCycleDigest: c.prevCycleDigest,
      cycleIndex: c.cycleIndex,
      cycleSeed: c.cycleSeed,
      familyComparisons: c.familyComparisons,
      measuredEfficiencyRatio: c.measuredEfficiencyRatio,
      driftStatus: c.driftStatus,
    });
    assert.equal(c.cycleDigest, recomputed);
    cursor = c.cycleDigest;
    sumBaseOut += c.totalBaselineVerifiedOutcomes;
    sumOptOut += c.totalOptimizedVerifiedOutcomes;
  }
  assert.equal(healthyReceipt.cumulative.ledgerHeadDigest, cursor);
  assert.equal(healthyReceipt.cumulative.ledgerChainValid, true);
  assert.equal(healthyReceipt.cumulative.totalBaselineVerifiedOutcomes, sumBaseOut);
  assert.equal(healthyReceipt.cumulative.totalOptimizedVerifiedOutcomes, sumOptOut);

  results.push({
    id: "L3",
    name: "Hash-chained cycle ledger & cumulative roll-up",
    detail:
      "3-link chain verified from genesis " +
      expectedGenesis.slice(0, 12) +
      "... to head " +
      cursor.slice(0, 12) +
      "...",
  });

  // L4: Fail-closed drift detection (SLA_DRIFT_ALERT when threshold exceeds measured ratio; HEALTHY when met)
  assert.equal(healthyReceipt.cumulative.overallHealth, "HEALTHY");
  assert.equal(healthyReceipt.cumulative.allCyclesHealthy, true);

  const driftRun = await opsSvc.runTenantOpsLoop({
    acceptanceCertificate: acceptedPilot.certificate,
    cycles: 2,
    repeatsPerCycle: 1,
    seedBase: 19951,
    minOptimizedVsBaselineRatio: 500,
    includeVirtualSiliconAnnex: false,
    signingSecret: TEST_SECRET,
  });
  assert.equal(driftRun.receipt.cumulative.overallHealth, "SLA_DRIFT_ALERT");
  assert.equal(driftRun.receipt.cumulative.allCyclesHealthy, false);
  assert.ok(driftRun.receipt.cycles.every((c) => c.driftStatus === "SLA_DRIFT_ALERT"));

  results.push({
    id: "L4",
    name: "Fail-closed drift detection (HEALTHY vs SLA_DRIFT_ALERT)",
    detail:
      "0.5x floor -> HEALTHY; 500x floor -> SLA_DRIFT_ALERT (allCyclesHealthy=false)",
  });

  // L5: Recursive Workspace A prior feedback ranked from real observed CPU_LIVE efficiency, zero outbound comms
  const fb = healthyReceipt.workspaceAPriorFeedback;
  assert.equal(fb.targetStage, "WORKSPACE_A_ACTIVE_LOOP");
  assert.equal(fb.outboundExecuted, false);
  assert.equal(fb.externalCommsSent, 0);
  assert.equal(fb.invoicesIssued, 0);
  assert.equal(fb.billingWrites, 0);
  assert.equal(fb.stripeCalls, 0);
  assert.equal(fb.rankedFamilies.length, 3);
  for (let i = 0; i < fb.rankedFamilies.length; i += 1) {
    assert.equal(fb.rankedFamilies[i].priorityRank, i + 1);
    assert.equal(fb.rankedFamilies[i].substrate, "CPU_LIVE");
    assert.equal(fb.rankedFamilies[i].cyclesObserved, 3);
    assert.equal(fb.rankedFamilies[i].bitExactRate, 1);
    if (i > 0) {
      assert.ok(
        fb.rankedFamilies[i - 1].observedEfficiencyRatio >= fb.rankedFamilies[i].observedEfficiencyRatio,
        "Workspace A priors must be ranked descending by real observed efficiency ratio"
      );
    }
  }

  results.push({
    id: "L5",
    name: "Recursive Workspace A prior feedback & zero outbound mutations",
    detail:
      "top family " +
      fb.rankedFamilies[0].familyId +
      " (" +
      String(fb.rankedFamilies[0].observedEfficiencyRatio) +
      "x), outboundExecuted=false",
  });

  // L6: Optional Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true, plus clean CPU-only mode
  assert.equal(healthyReceipt.virtualSiliconAnnex.included, true);
  assert.equal(healthyReceipt.virtualSiliconAnnex.substrate, "SIMULATION_ONLY");
  assert.equal(healthyReceipt.virtualSiliconAnnex.evidenceOnly, true);
  assert.deepEqual(healthyReceipt.virtualSiliconAnnex.attachedOnlyIn, ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]);
  assert.equal(healthyReceipt.virtualSiliconAnnex.gatesCpuLiveCycleHealth, false);
  assert.equal(healthyReceipt.virtualSiliconAnnex.gatesDriftEvaluation, false);
  assert.equal(healthyReceipt.virtualSiliconAnnex.substitutesForCpuLiveProof, false);
  assert.ok(healthyReceipt.virtualSiliconAnnex.annex !== null);
  assert.equal(healthyReceipt.virtualSiliconAnnex.annex.substrate, "SIMULATION_ONLY");
  assert.equal(healthyReceipt.virtualSiliconAnnex.annex.evidenceOnly, true);

  assert.equal(driftRun.receipt.virtualSiliconAnnex.included, false);
  assert.equal(driftRun.receipt.virtualSiliconAnnex.annex, null);
  assert.equal(driftRun.receipt.virtualSiliconAnnex.substrate, "SIMULATION_ONLY");
  assert.equal(driftRun.receipt.virtualSiliconAnnex.evidenceOnly, true);

  results.push({
    id: "L6",
    name: "Virtual Silicon annex SIMULATION_ONLY evidenceOnly + CPU-only mode",
    detail: "annex included=true (evidenceOnly=true, Proof/Acceptance only) & included=false (annex=null) verified",
  });

  // L7: SHA-256 + HMAC-SHA256 receipt signing, deterministic Markdown render, 1-byte tamper detection
  const verified = opsSvc.verifyOperatingReceipt(healthyReceipt, TEST_SECRET);
  assert.equal(verified.valid, true);
  assert.equal(verified.code, "VERIFIED");

  const md1 = healthyRun.markdown;
  const md2 = renderTenantOpsMarkdown(healthyReceipt);
  assert.equal(md1, md2, "Markdown rendering must be deterministic");
  assert.ok(md1.includes(healthyReceipt.receiptSha256));
  assert.ok(md1.includes(ACQUISITION_GATE_NOTE));

  const tamperedReceipt = JSON.parse(JSON.stringify(healthyReceipt)) as ClosedLoopTenantOpsReceipt;
  const mutable = tamperedReceipt as unknown as { loopRunId: string };
  mutable.loopRunId =
    mutable.loopRunId.slice(0, -1) + (mutable.loopRunId.endsWith("a") ? "b" : "a");
  const tamperCheck = opsSvc.verifyOperatingReceipt(tamperedReceipt, TEST_SECRET);
  assert.equal(tamperCheck.valid, false);
  assert.equal(tamperCheck.code, "RECEIPT_TAMPER_DETECTED");

  const badSigReceipt = JSON.parse(JSON.stringify(healthyReceipt)) as { signature: string };
  badSigReceipt.signature =
    badSigReceipt.signature.slice(0, -1) + (badSigReceipt.signature.endsWith("0") ? "1" : "0");
  const sigCheck = opsSvc.verifyOperatingReceipt(badSigReceipt, TEST_SECRET);
  assert.equal(sigCheck.valid, false);
  assert.equal(sigCheck.code, "INVALID_RECEIPT_SIGNATURE");

  results.push({
    id: "L7",
    name: "SHA-256 + HMAC-SHA256 receipt signing, deterministic Markdown, 1-byte tamper",
    detail: "VERIFIED + deterministic Markdown + RECEIPT_TAMPER_DETECTED + INVALID_RECEIPT_SIGNATURE",
  });

  // L8: HTTP route fail-closed checks (503, 401, 400, 200 + GET manifest) & honest boundaries
  const unconfiguredRt = createClosedLoopTenantOpsRuntime({ signingSecret: null });
  const getResp = await unconfiguredRt.handleGet();
  assert.equal(getResp.status, 200);
  const getJson = (await getResp.json()) as Record<string, unknown>;
  assert.equal(getJson.ok, true);
  assert.equal(getJson.contract, CLOSED_LOOP_TENANT_OPS_CONTRACT);

  const post503 = await unconfiguredRt.handlePost(
    new Request("http://localhost/api/v1/orchestrator/tenant-ops", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ acceptanceCertificate: acceptedPilot.certificate }),
    })
  );
  assert.equal(post503.status, 503);
  const json503 = (await post503.json()) as { error: { code: string } };
  assert.equal(json503.error.code, "AUTH_NOT_CONFIGURED");

  const configuredRt = createClosedLoopTenantOpsRuntime({ signingSecret: TEST_SECRET });
  const post401 = await configuredRt.handlePost(
    new Request("http://localhost/api/v1/orchestrator/tenant-ops", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer invalid-token",
      },
      body: JSON.stringify({ acceptanceCertificate: acceptedPilot.certificate }),
    })
  );
  assert.equal(post401.status, 401);

  const issued = configuredRt.identity.issueToken({
    agentId: "agent-m199-ops",
    tenantId: TEST_TENANT,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
  });

  const post400Vertical = await configuredRt.handlePost(
    new Request("http://localhost/api/v1/orchestrator/tenant-ops", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + issued.token,
      },
      body: JSON.stringify({
        acceptanceCertificate: acceptedPilot.certificate,
        vertical: "ROBOTICS",
      }),
    })
  );
  assert.equal(post400Vertical.status, 400);
  const json400 = (await post400Vertical.json()) as { error: { code: string } };
  assert.equal(json400.error.code, "VERTICAL_SEPARATION_VIOLATION");

  const post200 = await configuredRt.handlePost(
    new Request("http://localhost/api/v1/orchestrator/tenant-ops", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + issued.token,
      },
      body: JSON.stringify({
        acceptanceCertificate: acceptedPilot.certificate,
        cycles: 2,
        repeatsPerCycle: 1,
        minOptimizedVsBaselineRatio: 0.5,
        includeVirtualSiliconAnnex: false,
      }),
    })
  );
  assert.equal(post200.status, 200);
  const json200 = (await post200.json()) as {
    ok: boolean;
    receipt: ClosedLoopTenantOpsReceipt;
    verification: { valid: boolean };
  };
  assert.equal(json200.ok, true);
  assert.equal(json200.verification.valid, true);
  assert.equal(json200.receipt.acquisitionGate.gateState, "LOCKED");
  assert.equal(json200.receipt.acquisitionGate.verifiedExternalCustomerProofs, 0);
  assert.equal(json200.receipt.honestBoundaries.acquisitionGate, ACQUISITION_GATE_NOTE);
  assert.equal(json200.receipt.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
  assert.equal(json200.receipt.honestBoundaries.gpuTpu, "NOT_AVAILABLE");
  assert.equal(json200.receipt.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
  assert.equal(json200.receipt.honestBoundaries.scp4d, "STUB_ONLY");
  assert.equal(json200.receipt.honestBoundaries.physicalChip, "NOT_ESTABLISHED");

  results.push({
    id: "L8",
    name: "HTTP fail-closed checks (GET, 503, 401, 400, 200) & honest boundaries",
    detail: "GET 200, POST 503/401/400/200 passed; Acquisition gate LOCKED (0 of 5)",
  });

  console.log("M199 Closed-Loop Tenant Operations Verification (" + CLOSED_LOOP_TENANT_OPS_CONTRACT + ")");
  for (const r of results) {
    console.log("  [PASS] " + r.id + " - " + r.name + ": " + r.detail);
  }
  console.log("RESULT: " + String(results.length) + "/8 PASS");
}

main().catch((err) => {
  console.error("M199 CHECK FAILED:", err);
  process.exit(1);
});
