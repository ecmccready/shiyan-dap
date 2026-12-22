/**
 * M205 Verification Script — Workspace A 8-Axis Recursive Control Engine with Recursive Scale
 * Contract: aethel.workspace-a-recursive-control-8axis/1
 *
 * Deterministic assertions E1–E8 covering:
 *  - 8-axis recursive control model & bounded recursive scale (depth 1..3)
 *  - M202 DurableFeedbackDecisionStore cold-restart persistence, tenant isolation, & 1-byte ledger tamper
 *  - Full non-undercounted net-costed execution cost accounting
 *  - Multiscale Virtual Silicon CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY Proof/Acceptance annex
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  FEEDBACK_LEDGER_GENESIS_DIGEST,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  EIGHT_AXIS_COUNT,
  EIGHT_AXIS_NAMES,
  MULTISCALE_HIERARCHY_ORDER,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  WORKSPACE_A_8AXIS_ROLE,
  WorkspaceARecursiveControl8AxisRuntime,
  WorkspaceARecursiveControl8AxisService,
  resetActiveWorkspaceARecursiveControl8AxisRuntime,
  round3,
  type RecursiveControl8AxisCertificate,
} from "../src/lib/workspace-a-recursive-control";
import { GET, POST } from "../src/app/api/v1/orchestrator/recursive-control-8axis/route";

const TEST_SECRET = "m205-deterministic-test-secret-0123456789abcdef";

function makeAuthedRequest(
  runtime: WorkspaceARecursiveControl8AxisRuntime,
  tenantId: string,
  body: Record<string, unknown>
): Request {
  const token = runtime.identity.issueToken({
    agentId: `agent-${tenantId}`,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 300,
  });
  return new Request("http://localhost/api/v1/orchestrator/recursive-control-8axis", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token.token}`,
    },
    body: JSON.stringify(body),
  });
}

async function main(): Promise<void> {
  const results: Array<{ id: string; status: "PASS"; detail: string }> = [];

  // ---------------------------------------------------------------------------
  // E1: Vertical separation, Workbench Network Scope, 8-axis role & manifest
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const getRes = await GET();
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get("x-aethel-contract"), RECURSIVE_CONTROL_8AXIS_CONTRACT);
    const manifest = (await getRes.json()) as Record<string, unknown>;
    assert.equal(manifest.ok, true);
    assert.equal(manifest.workspaceARole, WORKSPACE_A_8AXIS_ROLE);
    assert.equal(manifest.axisCount, EIGHT_AXIS_COUNT);
    assert.deepEqual(manifest.axisNames, [...EIGHT_AXIS_NAMES]);
    assert.equal(manifest.vertical, "COMPUTE_SILICON");

    const networkScope = manifest.workbenchNetworkScope as ReadonlyArray<{
      readonly vertical?: string;
      readonly admittedOnFrontDoorRoute?: boolean;
    }>;
    assert.ok(Array.isArray(networkScope));
    assert.ok(networkScope.length >= 5, "Trio + Medicare + extensible Workbench expected");
    const admitted = networkScope.filter((e) => e.admittedOnFrontDoorRoute);
    assert.equal(admitted.length, 1);
    assert.equal(admitted[0].vertical, "COMPUTE_SILICON");

    for (const badVertical of [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMATICS_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
    ]) {
      const req = makeAuthedRequest(runtime, "tenant-e1", {
        vertical: badVertical,
        maxRecursionDepth: 2,
      });
      const res = await POST(req);
      assert.equal(res.status, 400, `Expected 400 for ${badVertical}`);
      const errBody = (await res.json()) as { ok: boolean; error: { code: string } };
      assert.equal(errBody.ok, false);
      assert.equal(errBody.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }

    results.push({
      id: "E1",
      status: "PASS",
      detail: `COMPUTE_SILICON enforced (400 on other verticals), axisCount=8, role=${WORKSPACE_A_8AXIS_ROLE}`,
    });
  }

  // ---------------------------------------------------------------------------
  // E2: Bounded recursive scale (depth 1..3) live CPU_LIVE + 8-axis + FULL net-costed accounting
  // ---------------------------------------------------------------------------
  let liveCertForSummary: RecursiveControl8AxisCertificate | null = null;
  {
    const service = new WorkspaceARecursiveControl8AxisService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      "m205-e2-instance"
    );
    const { certificate } = await service.runRecursiveControl({
      tenantId: "tenant-e2",
      vertical: "COMPUTE_SILICON",
      workloadFamilies: ["int-matmul", "int-gram"],
      maxRecursionDepth: 3,
      repeatsPerPass: 3,
      seedBase: 20511,
      includeVirtualSiliconAnnex: true,
      signingSecret: TEST_SECRET,
    });
    liveCertForSummary = certificate;

    assert.equal(certificate.executionSubstrate, "CPU_LIVE");
    assert.equal(certificate.axisCount, 8);
    assert.ok(certificate.passes.length >= 1 && certificate.passes.length <= 3);
    assert.equal(certificate.summary.allParityVerified, true);

    for (const pass of certificate.passes) {
      assert.equal(pass.eightAxisVector.axisCount, 8);
      assert.equal(pass.eightAxisVector.axisValues.length, 8);
      for (const v of pass.eightAxisVector.axisValues) {
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `Axis value out of [0,1]: ${v}`);
      }
      assert.equal(pass.baselineSample.substrate, "CPU_LIVE");
      assert.equal(pass.executedSample.substrate, "CPU_LIVE");
      assert.equal(pass.parityVerified, true);
      assert.equal(pass.executedSample.bitExact, true);

      const m = pass.netCostedMetrics;
      const expectedWorkload = round3(m.baselineWorkloadWallMs + m.candidateWorkloadWallMs);
      assert.ok(Math.abs(m.executedWorkloadWallMs - expectedWorkload) <= 0.002);
      const expectedTotal = round3(
        m.executedWorkloadWallMs +
          m.oracleVerificationWallMs +
          m.durableStoreIoWallMs +
          m.controlSelectionOverheadMs +
          m.recursiveCoordinationOverheadMs
      );
      assert.ok(Math.abs(m.totalComputeCostMs - expectedTotal) <= 0.002);
      assert.ok(m.oracleVerificationWallMs > 0);
      assert.ok(m.controlSelectionOverheadMs > 0);
      assert.ok(m.recursiveCoordinationOverheadMs > 0);
    }

    const s = certificate.summary;
    const expectedSummaryTotal = round3(
      s.totalExecutedWorkloadWallMs +
        s.totalOracleVerificationWallMs +
        s.totalDurableStoreIoWallMs +
        s.totalControlSelectionOverheadMs +
        s.totalRecursiveCoordinationOverheadMs
    );
    assert.ok(Math.abs(s.totalComputeCostMs - expectedSummaryTotal) <= 0.002);
    assert.ok(s.totalDurableStoreIoWallMs > 0);

    results.push({
      id: "E2",
      status: "PASS",
      detail: `CPU_LIVE depth=${s.maxDepthReached}/${s.maxDepthConfigured} (${s.terminationReason}), totalCost=${s.totalComputeCostMs}ms (workload=${s.totalExecutedWorkloadWallMs}ms + oracle=${s.totalOracleVerificationWallMs}ms + M202_IO=${s.totalDurableStoreIoWallMs}ms + ctrl=${s.totalControlSelectionOverheadMs}ms + coord=${s.totalRecursiveCoordinationOverheadMs}ms), baseline=${s.aggregateBaselineOutcomesPerSec} out/s, gross=${s.aggregateGrossSelectedOutcomesPerSec} out/s (${s.aggregateGrossSelectionRatio}x), full-cost net=${s.aggregateNetSelectedOutcomesPerTotalComputeSecond} out/s (${s.aggregateNetSelectionRatio}x)`,
    });
  }

  // ---------------------------------------------------------------------------
  // E3: Fail-closed gates (confidence threshold & amortization threshold)
  // ---------------------------------------------------------------------------
  {
    const service = new WorkspaceARecursiveControl8AxisService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor())
    );
    const highConf = await service.runRecursiveControl({
      tenantId: "tenant-e3-conf",
      maxRecursionDepth: 3,
      repeatsPerPass: 2,
      minConfidenceThreshold: 0.999,
      signingSecret: TEST_SECRET,
    });
    assert.equal(highConf.certificate.summary.terminationReason, "FAIL_CLOSED_FALLBACK");
    assert.equal(highConf.certificate.passes.length, 1);
    assert.equal(highConf.certificate.passes[0].decision.mode, "BASELINE_SAFE_FALLBACK");
    assert.equal(highConf.certificate.passes[0].decision.fallbackReason, "LOW_COMPOSITE_CONFIDENCE");

    const highAmort = await service.runRecursiveControl({
      tenantId: "tenant-e3-amort",
      maxRecursionDepth: 3,
      repeatsPerPass: 2,
      minConfidenceThreshold: 0.1,
      minAmortizationThreshold: 0.999,
      signingSecret: TEST_SECRET,
    });
    assert.equal(highAmort.certificate.summary.terminationReason, "FAIL_CLOSED_FALLBACK");
    assert.equal(highAmort.certificate.passes.length, 1);
    assert.equal(highAmort.certificate.passes[0].decision.mode, "BASELINE_SAFE_FALLBACK");
    assert.equal(
      highAmort.certificate.passes[0].decision.fallbackReason,
      "LOW_NET_COST_AMORTIZATION"
    );

    results.push({
      id: "E3",
      status: "PASS",
      detail: "Fail-closed gates force BASELINE_SAFE_FALLBACK on low confidence and low amortization",
    });
  }

  // ---------------------------------------------------------------------------
  // E4: M202 DurableFeedbackDecisionStore cold-restart learning (Instance A -> Instance B),
  //     strict tenant isolation, & 1-byte ledger tamper detection (409 LEDGER_TAMPER_DETECTED)
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();

    // Instance A handles Tenant Alpha Request 1
    const runtimeA = resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "vercel-instance-A",
    });
    const resA1 = await POST(
      makeAuthedRequest(runtimeA, "tenant-alpha", {
        workloadFamilies: ["int-matmul"],
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
      })
    );
    assert.equal(resA1.status, 200);
    const bodyA1 = (await resA1.json()) as { certificate: RecursiveControl8AxisCertificate };
    assert.equal(bodyA1.certificate.durableLearning.priorEpoch, 0);
    assert.equal(bodyA1.certificate.durableLearning.persistedEpoch, 1);
    assert.equal(bodyA1.certificate.durableLearning.priorsApplied, false);
    assert.equal(
      bodyA1.certificate.durableLearning.loadedFeedbackHeadDigest,
      FEEDBACK_LEDGER_GENESIS_DIGEST
    );
    assert.equal(bodyA1.certificate.durableLearning.instanceId, "vercel-instance-A");

    // Cold-start Instance B (fresh runtime, zero shared memory, same M202 SQL backing)
    const runtimeB = resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "vercel-instance-B",
    });
    const resA2 = await POST(
      makeAuthedRequest(runtimeB, "tenant-alpha", {
        workloadFamilies: ["int-matmul"],
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
      })
    );
    assert.equal(resA2.status, 200);
    const bodyA2 = (await resA2.json()) as { certificate: RecursiveControl8AxisCertificate };
    assert.equal(bodyA2.certificate.durableLearning.priorEpoch, 1);
    assert.equal(bodyA2.certificate.durableLearning.persistedEpoch, 2);
    assert.equal(bodyA2.certificate.durableLearning.priorsApplied, true);
    assert.equal(
      bodyA2.certificate.durableLearning.loadedFeedbackHeadDigest,
      bodyA1.certificate.durableLearning.persistedFeedbackDigest
    );
    assert.deepEqual(bodyA2.certificate.durableLearning.informedByPriorInstances, [
      "vercel-instance-A",
    ]);

    // Strict tenant isolation for Tenant Beta on Instance B
    const resB1 = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        workloadFamilies: ["int-matmul"],
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
      })
    );
    assert.equal(resB1.status, 200);
    const bodyB1 = (await resB1.json()) as { certificate: RecursiveControl8AxisCertificate };
    assert.equal(bodyB1.certificate.durableLearning.priorEpoch, 0);
    assert.equal(bodyB1.certificate.durableLearning.persistedEpoch, 1);
    assert.equal(bodyB1.certificate.durableLearning.priorsApplied, false);
    assert.equal(
      bodyB1.certificate.durableLearning.loadedFeedbackHeadDigest,
      FEEDBACK_LEDGER_GENESIS_DIGEST
    );

    // 1-byte tamper on persisted M202 feedback row must fail closed with 409 LEDGER_TAMPER_DETECTED
    sharedSql.tamperFeedbackEntryForTest("tenant-alpha", 1, (row) => {
      row.entry_digest =
        row.entry_digest.slice(0, -1) + (row.entry_digest.endsWith("0") ? "1" : "0");
    });
    const resTamper = await POST(
      makeAuthedRequest(runtimeB, "tenant-alpha", {
        workloadFamilies: ["int-matmul"],
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
      })
    );
    assert.equal(resTamper.status, 409);
    const tamperBody = (await resTamper.json()) as { error: { code: string } };
    assert.equal(tamperBody.error.code, "LEDGER_TAMPER_DETECTED");

    results.push({
      id: "E4",
      status: "PASS",
      detail: `Cold-restart M202 DurableFeedbackDecisionStore (vercel-instance-A -> vercel-instance-B epoch 1->2), Tenant B isolated (GENESIS), 1-byte ledger tamper -> 409 LEDGER_TAMPER_DETECTED`,
    });
  }

  // ---------------------------------------------------------------------------
  // E5: Hash-chained recursive pass ledger & max recursion depth cap (<= 3)
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveCertForSummary);
    let prev = "GENESIS";
    for (const p of liveCertForSummary.passes) {
      assert.equal(p.prevPassDigest, prev);
      assert.match(p.passDigest, /^[0-9a-f]{64}$/);
      prev = p.passDigest;
    }
    assert.equal(liveCertForSummary.passChainHeadDigest, prev);

    const runtime = resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const badDepthRes = await POST(
      makeAuthedRequest(runtime, "tenant-e5", { maxRecursionDepth: 4 })
    );
    assert.equal(badDepthRes.status, 400);
    const badBody = (await badDepthRes.json()) as { error: { code: string } };
    assert.equal(badBody.error.code, "INVALID_REQUEST");

    results.push({
      id: "E5",
      status: "PASS",
      detail: `Pass hash chain verified (${liveCertForSummary.passes.length} passes) & depth > 3 rejected with 400`,
    });
  }

  // ---------------------------------------------------------------------------
  // E6: M194 Multiscale Virtual Silicon annex (CELL -> CLUSTER -> GLOBAL) & CPU-only mode
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveCertForSummary && liveCertForSummary.virtualSiliconAnnex);
    const annex = liveCertForSummary.virtualSiliconAnnex;
    assert.deepEqual(annex.hierarchyOrder, [...MULTISCALE_HIERARCHY_ORDER]);
    assert.equal(annex.substrateStatus, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.deepEqual(annex.allowedStages, ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]);
    assert.equal(annex.gatesCpuLiveControlExecution, false);

    const service = new WorkspaceARecursiveControl8AxisService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor())
    );
    const cpuOnly = await service.runRecursiveControl({
      tenantId: "tenant-e6-cpu-only",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    assert.equal(cpuOnly.certificate.virtualSiliconAnnex, null);

    results.push({
      id: "E6",
      status: "PASS",
      detail:
        "CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY Proof/Acceptance annex + clean CPU-only mode verified",
    });
  }

  // ---------------------------------------------------------------------------
  // E7: SHA-256 + HMAC-SHA256 signing, Markdown, 1-byte tamper, & HTTP fail-closed
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveCertForSummary);
    const service = new WorkspaceARecursiveControl8AxisService();
    const valid = service.verifyCertificate(liveCertForSummary, TEST_SECRET);
    assert.equal(valid.valid, true);
    assert.equal(valid.payloadSha256Valid, true);
    assert.equal(valid.signatureValid, true);
    assert.equal(valid.passChainValid, true);
    assert.equal(valid.axisCountValid, true);
    assert.equal(valid.hierarchyValid, true);
    assert.equal(valid.costAccountingValid, true);

    const md1 = service.renderMarkdown(liveCertForSummary);
    const md2 = service.renderMarkdown(liveCertForSummary);
    assert.equal(md1, md2);
    assert.ok(md1.includes(RECURSIVE_CONTROL_8AXIS_CONTRACT));

    const tampered: RecursiveControl8AxisCertificate = {
      ...liveCertForSummary,
      tenantId: liveCertForSummary.tenantId.slice(0, -1) + "X",
    };
    const tamperVer = service.verifyCertificate(tampered, TEST_SECRET);
    assert.equal(tamperVer.valid, false);
    assert.equal(tamperVer.payloadSha256Valid, false);
    assert.equal(tamperVer.signatureValid, false);

    resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: null,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const res503 = await POST(
      new Request("http://localhost/api/v1/orchestrator/recursive-control-8axis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    resetActiveWorkspaceARecursiveControl8AxisRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const res401 = await POST(
      new Request("http://localhost/api/v1/orchestrator/recursive-control-8axis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(res401.status, 401);

    results.push({
      id: "E7",
      status: "PASS",
      detail:
        "SHA-256 + HMAC-SHA256, deterministic Markdown, 1-byte tamper fail-closed, HTTP 503/401/400/200/GET verified",
    });
  }

  // ---------------------------------------------------------------------------
  // E8: Zero forbidden imports & honest boundaries
  // ---------------------------------------------------------------------------
  {
    const filesToScan = [
      "src/lib/workspace-a-recursive-control/contract.ts",
      "src/lib/workspace-a-recursive-control/service.ts",
      "src/lib/workspace-a-recursive-control/http.ts",
      "src/lib/workspace-a-recursive-control/index.ts",
      "src/app/api/v1/orchestrator/recursive-control-8axis/route.ts",
    ];
    const forbidden = [
      /from\s+["'][^"']*\/acv\b/,
      /from\s+["'][^"']*\/reports\b/,
      /from\s+["'][^"']*hw\/scp4d/,
      /from\s+["'][^"']*\/scp\b/,
    ];
    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      for (const rx of forbidden) {
        assert.equal(rx.test(content), false, `Forbidden import ${rx} found in ${rel}`);
      }
    }

    assert.ok(liveCertForSummary);
    assert.equal(liveCertForSummary.scpHardwareStatus, "STUB_ONLY");
    assert.equal(liveCertForSummary.scopeLimits.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(
      liveCertForSummary.scopeLimits.acquisitionGateNote,
      "Acquisition gate LOCKED (0 of 5)"
    );
    assert.equal(liveCertForSummary.scopeLimits.outboundExecuted, false);
    assert.equal(liveCertForSummary.scopeLimits.humanApprovalExecuted, false);

    results.push({
      id: "E8",
      status: "PASS",
      detail:
        "Zero forbidden imports; 4D-SCP STUB_ONLY, Physical chip NOT_ESTABLISHED, Acquisition gate LOCKED (0 of 5), outboundExecuted=false",
    });
  }

  for (const r of results) {
    console.log(`[${r.id}] ${r.status} — ${r.detail}`);
  }
  console.log(`M205 CHECK SUMMARY: ${results.length}/8 PASS`);
}

main().catch((err: unknown) => {
  console.error("M205 CHECK FAILED:", err);
  process.exit(1);
});
