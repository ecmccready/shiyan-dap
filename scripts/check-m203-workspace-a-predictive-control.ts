/**
 * M203 Verification Suite - Workspace A Predictive Control Engine
 * (4D-SCP Regime Forecasting x Multiscale Optimization Bridge,
 *  Cross-Request Predictor Learning & Net-Costed Selection Benchmark)
 *
 * Deterministic assertions C1-C10:
 *   C1: Compute/Silicon vertical separation enforced; Trio + Medicare Intelligence +
 *       extensible Workbench network manifest verified; workspaceARole === "PREDICTIVE_CONTROL_ENGINE".
 *   C2: Multi-cycle (3+ cycles) live CPU_LIVE execution driven by 4-axis 4D-SCP regime vectors +
 *       multiscale scale-tier classification (CELL/CLUSTER/GLOBAL with honest GLOBAL overhead > CLUSTER),
 *       bit-exact M172 parity, and real measured Verified useful outcomes / Total compute cost.
 *   C3: Fail-closed low-confidence fallback (minConfidenceThreshold = 0.999 forces BASELINE_SAFE_FALLBACK).
 *   C4: Realized regret accounting & hash-chained control ledger integrity across cycles.
 *   C5: Optional M194 Multiscale Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true
 *       in PROOF_EVIDENCE / ACCEPTANCE_REVIEW only (never gating CPU_LIVE), plus clean CPU-only mode.
 *   C6: SHA-256 + HMAC-SHA256 certificate signing, deterministic Markdown render, and 1-byte tamper fail-closed.
 *   C7: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200 + GET manifest).
 *   C8: Zero imports from src/acv/**, reports/**, hw/scp4d/**, or src/scp/**; honest boundaries verified.
 *   C9: Cross-request predictor learning across separate HTTP POST requests + strict tenant isolation.
 *   C10: Net-costed selection process benchmark math verified (totalComputeCostMs includes predictor
 *        selection + coordination overhead; netSelectedOutcomesPerTotalComputeSecond exact).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  PREDICTIVE_CONTROL_CONTRACT,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  WORKSPACE_A_ROLE,
  WorkspaceAPredictiveControlRuntime,
  WorkspaceAPredictiveControlService,
  PredictiveControlError,
  outcomesPerComputeSecond,
  round6,
  renderPredictiveControlMarkdown,
  type PredictiveControlCertificate,
} from "../src/lib/workspace-a-predictive-control";

const TEST_SECRET = "m203-test-signing-secret-deterministic-0123456789";
const TENANT_A = "tenant-m203-alpha";
const TENANT_B = "tenant-m203-beta";

async function runCheck(id: string, label: string, fn: () => Promise<void> | void): Promise<void> {
  await fn();
  console.log("PASS " + id + ": " + label);
}

async function main(): Promise<void> {
  const service = new WorkspaceAPredictiveControlService();

  // C1: Vertical separation + Workbench Network Scope Manifest + Workspace A role
  await runCheck(
    "C1",
    "Vertical separation, Trio+Medicare+M189 Workbench network manifest, and WORKSPACE_A_ROLE",
    () => {
      assert.equal(WORKSPACE_A_ROLE, "PREDICTIVE_CONTROL_ENGINE");

      const verticals = WORKBENCH_NETWORK_SCOPE_MANIFEST.map((e) => e.vertical);
      assert.ok(verticals.includes("COMPUTE_SILICON"));
      assert.ok(verticals.includes("PHYSICAL_AI_ROBOTICS"));
      assert.ok(verticals.includes("TELEMATICS_GOVERNANCE"));
      assert.ok(verticals.includes("MEDICARE_INTELLIGENCE"));
      assert.ok(verticals.includes("PARTNER_WORKBENCHES_M189"));

      const admitted = WORKBENCH_NETWORK_SCOPE_MANIFEST.filter((e) => e.admittedOnFrontDoorRoute);
      assert.equal(admitted.length, 1);
      assert.equal(admitted[0].vertical, "COMPUTE_SILICON");

      for (const badVertical of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE_INTELLIGENCE"]) {
        assert.throws(
          () =>
            service.runPredictiveControl({
              tenantId: TENANT_A,
              vertical: badVertical,
              signingSecret: TEST_SECRET,
            }),
          (err: unknown) =>
            err instanceof PredictiveControlError &&
            err.code === "VERTICAL_SEPARATION_VIOLATION" &&
            err.httpStatus === 400
        );
      }
    }
  );

  let primaryCert!: PredictiveControlCertificate;
  let primaryMarkdown!: string;

  // C2: Multi-cycle live CPU_LIVE execution with 4D-SCP regime vector + multiscale scale-tier classification
  await runCheck(
    "C2",
    "Multi-cycle (3 cycles) live CPU_LIVE execution with 4D-SCP regime vectors, honest GLOBAL > CLUSTER overhead, and M172 bit-exact parity",
    () => {
      service.resetTenantPriorState();
      const res = service.runPredictiveControl({
        tenantId: TENANT_A,
        vertical: "COMPUTE_SILICON",
        workloadFamilies: ["int-matmul", "int-sort", "modp-convolution"],
        cycles: 3,
        repeatsPerCycle: 3,
        seedBase: 203100,
        minConfidenceThreshold: 0.6,
        maxRegretBudget: 0.5,
        includeVirtualSiliconAnnex: false,
        signingSecret: TEST_SECRET,
      });
      primaryCert = res.certificate;
      primaryMarkdown = res.markdown;

      assert.equal(primaryCert.workspaceARole, "PREDICTIVE_CONTROL_ENGINE");
      assert.equal(primaryCert.cycles.length, 3);
      assert.equal(primaryCert.summary.allCyclesBitExact, true);
      assert.equal(primaryCert.summary.bitExactVerifiedCycles, 3);
      assert.ok(primaryCert.summary.optimizedModeCycles >= 1);
      assert.ok(primaryCert.summary.executedAggregateOutcomesPerSec > 0);
      assert.ok(primaryCert.summary.baselineAggregateOutcomesPerSec > 0);

      for (const c of primaryCert.cycles) {
        assert.equal(c.regimeVector.scpHardwareStatus, "STUB_ONLY");
        assert.equal(c.regimeVector.regimeSource, "SOFTWARE_PREDICTIVE_FORECAST_ONLY");
        assert.ok(c.regimeVector.sparsityDensityScore >= 0 && c.regimeVector.sparsityDensityScore <= 1);
        assert.ok(c.regimeVector.temporalStabilityScore >= 0 && c.regimeVector.temporalStabilityScore <= 1);
        assert.ok(c.regimeVector.spatialLocalityScore >= 0 && c.regimeVector.spatialLocalityScore <= 1);
        assert.equal(c.regimeVector.multiscaleCoordinationOverhead.substrate, "SIMULATION_ONLY");
        assert.equal(c.regimeVector.multiscaleCoordinationOverhead.evidenceOnly, true);
        assert.equal(
          c.regimeVector.multiscaleCoordinationOverhead.globalExceedsClusterOverhead,
          true,
          "GLOBAL coordination overhead must honestly exceed CLUSTER overhead at default sizes"
        );
        assert.ok(
          c.regimeVector.multiscaleCoordinationOverhead.globalOverheadRatio >
            c.regimeVector.multiscaleCoordinationOverhead.clusterOverheadRatio
        );
        assert.equal(c.executedSample.substrate, "CPU_LIVE");
        assert.equal(c.executedSample.bitExact, true);
        assert.equal(c.executedSample.verified, true);
        assert.equal(c.executedSample.verifier, "m172-independent-reference-oracle");
      }

      console.log(
        "  [C2 telemetry] baseline=" +
          String(primaryCert.summary.baselineAggregateOutcomesPerSec) +
          " out/s, executed=" +
          String(primaryCert.summary.executedAggregateOutcomesPerSec) +
          " out/s, ratio=" +
          String(primaryCert.summary.aggregateEfficiencyRatioVsBaseline) +
          "x, netSelected=" +
          String(primaryCert.summary.netCostedBenchmark.netSelectedOutcomesPerTotalComputeSecond) +
          " out/s, netRatio=" +
          String(primaryCert.summary.netCostedBenchmark.netSelectionRatio) +
          "x, dominantTier=" +
          primaryCert.summary.dominantRecommendedScaleTier
      );
    }
  );

  // C3: Fail-closed low-confidence fallback
  await runCheck(
    "C3",
    "Fail-closed low-confidence fallback (minConfidenceThreshold = 0.999 forces BASELINE_SAFE_FALLBACK)",
    () => {
      const fbService = new WorkspaceAPredictiveControlService();
      const res = fbService.runPredictiveControl({
        tenantId: "tenant-m203-fallback",
        vertical: "COMPUTE_SILICON",
        workloadFamilies: ["int-matmul", "int-sort"],
        cycles: 3,
        repeatsPerCycle: 2,
        minConfidenceThreshold: 0.999,
        maxRegretBudget: 5,
        signingSecret: TEST_SECRET,
      });
      assert.equal(res.certificate.summary.safeFallbackCycles, 3);
      assert.equal(res.certificate.summary.optimizedModeCycles, 0);
      for (const c of res.certificate.cycles) {
        assert.equal(c.decision.selectedExecutionMode, "BASELINE_SAFE_FALLBACK");
        assert.equal(c.decision.fallbackTriggered, true);
        assert.equal(c.decision.fallbackReason, "LOW_CONFIDENCE");
        assert.equal(c.decision.selectedStrategyId, c.decision.baselineStrategyId);
        assert.equal(c.executedSample.bitExact, true);
      }
    }
  );

  // C4: Realized regret accounting & hash-chained control ledger integrity
  await runCheck(
    "C4",
    "Realized regret accounting & hash-chained control ledger integrity across cycles",
    () => {
      let prev = "GENESIS";
      let runningRegret = 0;
      for (const c of primaryCert.cycles) {
        assert.equal(c.prevControlDigest, prev);
        assert.equal(c.controlDigest.length, 64);
        assert.ok(c.realizedRegret >= 0);
        runningRegret = round6(runningRegret + c.realizedRegret);
        assert.equal(c.cumulativeRealizedRegret, runningRegret);
        prev = c.controlDigest;
      }
      assert.equal(primaryCert.summary.finalControlDigest, prev);
      assert.equal(primaryCert.summary.cumulativeRealizedRegret, runningRegret);
      assert.equal(
        primaryCert.summary.meanRealizedRegret,
        round6(runningRegret / primaryCert.cycles.length)
      );
    }
  );

  // C5: Optional M194 Multiscale Virtual Silicon annex (SIMULATION_ONLY, evidenceOnly: true) + CPU-only mode
  await runCheck(
    "C5",
    "Optional M194 Virtual Silicon annex strictly SIMULATION_ONLY + evidenceOnly: true in Proof/Acceptance only, plus CPU-only mode",
    () => {
      // CPU-only mode already verified on primaryCert
      assert.equal(primaryCert.virtualSiliconAnnex.included, false);
      assert.equal(primaryCert.virtualSiliconAnnex.annex, null);
      assert.equal(primaryCert.virtualSiliconAnnex.gatesCpuLiveControlExecution, false);

      // With Virtual Silicon annex enabled
      const vsService = new WorkspaceAPredictiveControlService();
      const res = vsService.runPredictiveControl({
        tenantId: "tenant-m203-vs",
        vertical: "COMPUTE_SILICON",
        workloadFamilies: ["int-matmul", "modp-convolution"],
        cycles: 2,
        repeatsPerCycle: 2,
        includeVirtualSiliconAnnex: true,
        signingSecret: TEST_SECRET,
      });
      const vs = res.certificate.virtualSiliconAnnex;
      assert.equal(vs.included, true);
      assert.equal(vs.substrate, "SIMULATION_ONLY");
      assert.equal(vs.evidenceOnly, true);
      assert.deepEqual(vs.attachedOnlyIn, ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]);
      assert.equal(vs.gatesCpuLiveControlExecution, false);
      assert.ok(vs.annex !== null);
      assert.equal(vs.annex.substrate, "SIMULATION_ONLY");
      assert.equal(vs.annex.evidenceOnly, true);
      assert.equal(vs.boundCpuLiveControlDigest, res.certificate.summary.finalControlDigest);
    }
  );

  // C6: SHA-256 + HMAC-SHA256 certificate signing, deterministic Markdown, and 1-byte tamper fail-closed
  await runCheck(
    "C6",
    "SHA-256 + HMAC-SHA256 signing, deterministic Markdown render, and 1-byte tamper detection fail-closed",
    () => {
      const ok = service.verifyControlCertificate(primaryCert, TEST_SECRET);
      assert.equal(ok.valid, true);
      assert.equal(ok.code, "OK");

      const reRendered = renderPredictiveControlMarkdown(primaryCert);
      assert.equal(reRendered, primaryMarkdown);
      assert.ok(reRendered.includes("PREDICTIVE_CONTROL_ENGINE"));
      assert.ok(reRendered.includes("Net-Costed Selection Process Benchmark"));

      // 1-byte tamper on payload field -> fail-closed
      const tamperedPayload = JSON.parse(JSON.stringify(primaryCert)) as Record<string, unknown>;
      tamperedPayload.tenantId = TENANT_A + "x";
      const badPayload = service.verifyControlCertificate(tamperedPayload, TEST_SECRET);
      assert.equal(badPayload.valid, false);
      assert.equal(badPayload.code, "PAYLOAD_SHA256_MISMATCH");

      // 1-byte tamper on signature -> fail-closed
      const tamperedSig = JSON.parse(JSON.stringify(primaryCert)) as Record<string, unknown>;
      const origSig = String(tamperedSig.signatureHmacSha256);
      tamperedSig.signatureHmacSha256 = (origSig[0] === "a" ? "b" : "a") + origSig.slice(1);
      const badSig = service.verifyControlCertificate(tamperedSig, TEST_SECRET);
      assert.equal(badSig.valid, false);
      assert.equal(badSig.code, "SIGNATURE_MISMATCH");

      // 1-byte tamper on cycle ledger -> fail-closed
      const tamperedCycle = JSON.parse(JSON.stringify(primaryCert)) as {
        cycles: Array<{ realizedRegret: number }>;
      };
      tamperedCycle.cycles[0].realizedRegret = tamperedCycle.cycles[0].realizedRegret + 0.01;
      const badCycle = service.verifyControlCertificate(tamperedCycle, TEST_SECRET);
      assert.equal(badCycle.valid, false);
      assert.equal(badCycle.code, "CHAIN_INTEGRITY_MISMATCH");
    }
  );

  // C7: HTTP route fail-closed checks (503, 401, 400, 200 + GET manifest)
  const configuredRt = new WorkspaceAPredictiveControlRuntime({ signingSecret: TEST_SECRET });
  const tokenA = configuredRt.identity.issueToken({
    agentId: "agent-m203-a",
    tenantId: TENANT_A,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
  });
  const tokenB = configuredRt.identity.issueToken({
    agentId: "agent-m203-b",
    tenantId: TENANT_B,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
  });

  await runCheck(
    "C7",
    "HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200 + GET manifest)",
    async () => {
      // GET manifest works without secret and exposes zero secrets
      const unconfiguredRt = new WorkspaceAPredictiveControlRuntime({ signingSecret: null });
      const getResp = await unconfiguredRt.handleGet();
      assert.equal(getResp.status, 200);
      const getBody = (await getResp.json()) as Record<string, unknown>;
      assert.equal(getBody.ok, true);
      assert.equal(getBody.contract, PREDICTIVE_CONTROL_CONTRACT);
      assert.equal(getBody.workspaceARole, "PREDICTIVE_CONTROL_ENGINE");

      // POST without configured secret -> 503 AUTH_NOT_CONFIGURED
      const post503 = await unconfiguredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenantId: TENANT_A }),
        })
      );
      assert.equal(post503.status, 503);
      const body503 = (await post503.json()) as { error: { code: string } };
      assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

      // POST without Authorization header -> 401
      const post401 = await configuredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tenantId: TENANT_A }),
        })
      );
      assert.equal(post401.status, 401);

      // POST with non-Compute vertical -> 400 VERTICAL_SEPARATION_VIOLATION
      const post400 = await configuredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + tokenA.token,
          },
          body: JSON.stringify({ tenantId: TENANT_A, vertical: "MEDICARE_INTELLIGENCE" }),
        })
      );
      assert.equal(post400.status, 400);
      const body400 = (await post400.json()) as { error: { code: string } };
      assert.equal(body400.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }
  );

  // C8: Zero forbidden imports + honest boundaries
  await runCheck(
    "C8",
    "Zero imports from src/acv/**, reports/**, hw/scp4d/**, or src/scp/**; honest boundaries verified",
    () => {
      const filesToScan = [
        "src/lib/workspace-a-predictive-control/contract.ts",
        "src/lib/workspace-a-predictive-control/service.ts",
        "src/lib/workspace-a-predictive-control/http.ts",
        "src/lib/workspace-a-predictive-control/index.ts",
        "src/app/api/v1/orchestrator/predictive-control/route.ts",
      ];
      const forbiddenImportRe = new RegExp("(?:from|import)\\s+[\"'][^\"']*(?:/acv/|/reports/|hw/scp4d|/scp/)");
      for (const rel of filesToScan) {
        const src = readFileSync(resolve(process.cwd(), rel), "utf8");
        assert.equal(
          forbiddenImportRe.test(src),
          false,
          "Forbidden sealed/hardware import found in " + rel
        );
      }

      assert.equal(primaryCert.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
      assert.equal(primaryCert.honestBoundaries.gpuTpu, "NOT_AVAILABLE");
      assert.equal(primaryCert.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
      assert.equal(primaryCert.honestBoundaries.scp4d, "STUB_ONLY");
      assert.equal(primaryCert.honestBoundaries.physicalChip, "NOT_ESTABLISHED");
      assert.equal(primaryCert.honestBoundaries.physicalBoard, "needs real board");
      assert.equal(primaryCert.honestBoundaries.acquisitionGate, "LOCKED (0 of 5)");
      assert.equal(primaryCert.honestBoundaries.outboundExecuted, false);
      assert.equal(primaryCert.honestBoundaries.humanApprovalExecuted, false);
    }
  );

  // C9: Cross-request predictor learning across separate HTTP POST requests + strict tenant isolation
  let req2Cert!: PredictiveControlCertificate;
  await runCheck(
    "C9",
    "Cross-request predictor learning across separate HTTP POST requests + strict tenant isolation",
    async () => {
      configuredRt.service.resetTenantPriorState();

      // Separate HTTP POST Request 1 for Tenant A
      const resp1 = await configuredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + tokenA.token,
          },
          body: JSON.stringify({
            tenantId: TENANT_A,
            vertical: "COMPUTE_SILICON",
            workloadFamilies: ["int-matmul", "modp-convolution"],
            cycles: 2,
            repeatsPerCycle: 3,
            seedBase: 203200,
          }),
        })
      );
      assert.equal(resp1.status, 200);
      const body1 = (await resp1.json()) as {
        ok: boolean;
        certificate: PredictiveControlCertificate;
        verification: { valid: boolean };
      };
      assert.equal(body1.ok, true);
      assert.equal(body1.verification.valid, true);
      assert.equal(body1.certificate.crossRequestLearning.priorRequestCount, 0);
      assert.equal(body1.certificate.crossRequestLearning.requestSequence, 1);
      assert.equal(body1.certificate.crossRequestLearning.loadedPriorStateDigest, "GENESIS");
      assert.equal(body1.certificate.crossRequestLearning.priorsApplied, false);
      assert.equal(body1.certificate.crossRequestLearning.updatedPriorStateDigest.length, 64);

      // Separate HTTP POST Request 2 for Tenant A -> must load Request 1's persisted priors!
      const resp2 = await configuredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + tokenA.token,
          },
          body: JSON.stringify({
            tenantId: TENANT_A,
            vertical: "COMPUTE_SILICON",
            workloadFamilies: ["int-matmul", "modp-convolution"],
            cycles: 2,
            repeatsPerCycle: 3,
            seedBase: 203300,
          }),
        })
      );
      assert.equal(resp2.status, 200);
      const body2 = (await resp2.json()) as {
        ok: boolean;
        certificate: PredictiveControlCertificate;
        verification: { valid: boolean };
      };
      assert.equal(body2.ok, true);
      assert.equal(body2.verification.valid, true);
      req2Cert = body2.certificate;

      assert.equal(req2Cert.crossRequestLearning.priorRequestCount, 1);
      assert.equal(req2Cert.crossRequestLearning.requestSequence, 2);
      assert.equal(
        req2Cert.crossRequestLearning.loadedPriorStateDigest,
        body1.certificate.crossRequestLearning.updatedPriorStateDigest
      );
      assert.notEqual(
        req2Cert.crossRequestLearning.updatedPriorStateDigest,
        req2Cert.crossRequestLearning.loadedPriorStateDigest
      );
      assert.equal(req2Cert.crossRequestLearning.priorsApplied, true);
      assert.ok(req2Cert.crossRequestLearning.learningDelta.length === 2);
      for (const d of req2Cert.crossRequestLearning.learningDelta) {
        assert.ok(d.priorObservations > 0);
        assert.ok(d.updatedObservations > d.priorObservations);
        assert.ok(d.priorEmaNetSelectionRatio !== null);
      }
      // Verify learned prior bias was applied during Request 2's pre-cycle decision
      assert.ok(
        req2Cert.cycles.some((c) => c.decision.priorConfidenceBiasApplied !== 0),
        "Request 2 must apply non-zero learned prior confidence bias from Request 1"
      );

      // Separate HTTP POST Request for Tenant B -> strict tenant isolation (must NOT see Tenant A priors)
      const respB = await configuredRt.handlePost(
        new Request("http://localhost/api/v1/orchestrator/predictive-control", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + tokenB.token,
          },
          body: JSON.stringify({
            tenantId: TENANT_B,
            vertical: "COMPUTE_SILICON",
            workloadFamilies: ["int-matmul", "modp-convolution"],
            cycles: 2,
            repeatsPerCycle: 2,
            seedBase: 203400,
          }),
        })
      );
      assert.equal(respB.status, 200);
      const bodyB = (await respB.json()) as {
        ok: boolean;
        certificate: PredictiveControlCertificate;
      };
      assert.equal(bodyB.ok, true);
      assert.equal(bodyB.certificate.crossRequestLearning.priorRequestCount, 0);
      assert.equal(bodyB.certificate.crossRequestLearning.requestSequence, 1);
      assert.equal(bodyB.certificate.crossRequestLearning.loadedPriorStateDigest, "GENESIS");
      assert.equal(bodyB.certificate.crossRequestLearning.priorsApplied, false);

      console.log(
        "  [C9 learning] TenantA seq 1->2 digest=" +
          body1.certificate.crossRequestLearning.updatedPriorStateDigest.slice(0, 12) +
          "... -> " +
          req2Cert.crossRequestLearning.updatedPriorStateDigest.slice(0, 12) +
          "...; TenantB isolated (priorRequestCount=0)"
      );
    }
  );

  // C10: Net-costed selection process benchmark math verification
  await runCheck(
    "C10",
    "Net-costed selection process benchmark math verified (totalComputeCostMs = executionWallMs + predictorSelectionOverheadMs + coordinationOverheadMs)",
    () => {
      for (const cert of [primaryCert, req2Cert]) {
        let sumExec = 0;
        let sumSel = 0;
        let sumCoord = 0;
        for (const c of cert.cycles) {
          const nc = c.netCosted;
          assert.ok(nc.executionWallMs > 0);
          assert.equal(nc.grossComputeCostMs, nc.executionWallMs);
          assert.ok(nc.predictorSelectionOverheadMs > 0);
          assert.ok(nc.coordinationOverheadMs > 0);
          assert.equal(
            nc.totalComputeCostMs,
            round6(nc.executionWallMs + nc.predictorSelectionOverheadMs + nc.coordinationOverheadMs)
          );
          assert.equal(
            nc.netSelectedOutcomesPerTotalComputeSecond,
            outcomesPerComputeSecond(c.executedSample.verifiedOutcomes, nc.totalComputeCostMs)
          );
          assert.equal(
            nc.netBaselineOutcomesPerTotalComputeSecond,
            outcomesPerComputeSecond(
              c.baselineSample.verifiedOutcomes,
              c.baselineSample.totalComputeCostCpuMs
            )
          );
          assert.equal(
            nc.netCostedAdvantage,
            round6(
              nc.netSelectedOutcomesPerTotalComputeSecond -
                nc.netBaselineOutcomesPerTotalComputeSecond
            )
          );
          assert.ok(nc.netRegret >= 0);

          sumExec += nc.executionWallMs;
          sumSel += nc.predictorSelectionOverheadMs;
          sumCoord += nc.coordinationOverheadMs;
        }

        const nb = cert.summary.netCostedBenchmark;
        assert.equal(nb.totalGrossExecutionWallMs, round6(sumExec));
        assert.equal(nb.totalPredictorSelectionOverheadMs, round6(sumSel));
        assert.equal(nb.totalCoordinationOverheadMs, round6(sumCoord));
        assert.equal(
          nb.totalComputeCostMs,
          round6(
            nb.totalGrossExecutionWallMs +
              nb.totalPredictorSelectionOverheadMs +
              nb.totalCoordinationOverheadMs
          )
        );
        assert.equal(
          nb.netSelectedOutcomesPerTotalComputeSecond,
          outcomesPerComputeSecond(cert.summary.totalVerifiedOutcomes, nb.totalComputeCostMs)
        );
        assert.ok(nb.overheadShareOfTotalCost > 0 && nb.overheadShareOfTotalCost < 1);
      }

      console.log(
        "  [C10 net-costed] exec=" +
          String(primaryCert.summary.netCostedBenchmark.totalGrossExecutionWallMs) +
          "ms, selOverhead=" +
          String(primaryCert.summary.netCostedBenchmark.totalPredictorSelectionOverheadMs) +
          "ms, coordOverhead=" +
          String(primaryCert.summary.netCostedBenchmark.totalCoordinationOverheadMs) +
          "ms, total=" +
          String(primaryCert.summary.netCostedBenchmark.totalComputeCostMs) +
          "ms, netRatio=" +
          String(primaryCert.summary.netCostedBenchmark.netSelectionRatio) +
          "x"
      );
    }
  );

  console.log("ALL M203 CHECKS PASSED (C1-C10: 10/10 PASS)");
}

main().catch((err) => {
  console.error("M203 CHECK FAILED:", err);
  process.exit(1);
});
