/**
 * M206 Verification Script - Horizontal Telemetry & Governance Contract
 * Contract: aethel.horizontal-telemetry-governance/1
 *
 * Deterministic assertions G1-G9 covering:
 *  - G1: Commercial Architecture Manifest (Workspace A <-> Workbench B, 3-stage
 *        sequencing, Medicare preservation) & Compute/Silicon vertical separation
 *  - G2: Live Compute/Silicon HorizontalGovernanceEnvelope (observability with
 *        full non-undercounted cost breakdown, reproducibility, auditability)
 *  - G3: Cold-restart durability across independent runtime instances via M202
 *        DurableFeedbackDecisionStore + strict tenant isolation
 *  - G4: Hash-chained envelope continuity + SHA-256/HMAC-SHA256 signing +
 *        deterministic Markdown + 1-byte tamper fail-closed (envelope & M202 SQL)
 *  - G5: Adjacent reuse contract for Physical AI/Robotics (isolated, zero shared data)
 *  - G6: Optional M194 Multiscale Virtual Silicon annex (CELL -> CLUSTER -> GLOBAL,
 *        SIMULATION_ONLY, Proof/Acceptance only) & CPU-only mode
 *  - G7: HTTP route fail-closed checks (503, 401, 400, 200, GET manifest)
 *  - G8: Zero forbidden imports, zero banned terms, honest boundaries verified
 *  - G9: Repeatable, independently verified net compute improvement proof on real
 *        host CPU_LIVE (3+ paired independent A/B trials, 100% M172 parity,
 *        full non-undercounted cost sum, repeatableNetImprovementVerified === true)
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
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  ENVELOPE_GENESIS_DIGEST,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  HorizontalTelemetryGovernanceRuntime,
  HorizontalTelemetryGovernanceService,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  resetActiveHorizontalTelemetryGovernanceRuntime,
  round3,
  type HorizontalGovernanceEnvelope,
  type HorizontalGovernanceVerificationResult,
} from "../src/lib/horizontal-telemetry-governance";
import { GET, POST } from "../src/app/api/v1/orchestrator/horizontal-governance/route";

const TEST_SECRET = "m206-check-signing-secret-do-not-use-in-prod-0123456789abcdef";

function makeAuthedRequest(
  runtime: HorizontalTelemetryGovernanceRuntime,
  tenantId: string,
  body: Record<string, unknown>
): Request {
  const issued = runtime.identity.issueToken({
    agentId: `agent-${tenantId}`,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 300,
  });
  return new Request("http://localhost/api/v1/orchestrator/horizontal-governance", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${issued.token}`,
    },
    body: JSON.stringify(body),
  });
}

interface CheckResult {
  readonly id: string;
  readonly status: "PASS";
  readonly detail: string;
}

async function main(): Promise<void> {
  const results: CheckResult[] = [];

  // ---------------------------------------------------------------------------
  // G1: Commercial Architecture Manifest & Compute/Silicon vertical separation
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });

    const getRes = await GET();
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get("x-aethel-contract"), HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT);
    const manifest = (await getRes.json()) as {
      ok: boolean;
      contract: string;
      commercialArchitecture: typeof COMMERCIAL_ARCHITECTURE_MANIFEST;
      adjacentReuseContract: typeof PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT;
    };
    assert.equal(manifest.ok, true);
    assert.equal(manifest.contract, HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT);
    assert.equal(
      manifest.commercialArchitecture.workspaceA.role,
      "AUTONOMOUS_INTELLIGENCE_AND_ORCHESTRATION"
    );
    assert.equal(
      manifest.commercialArchitecture.workbenchB.role,
      "EXECUTION_EXPERIMENTATION_AND_EVIDENCE"
    );
    assert.equal(manifest.commercialArchitecture.commercialSequencing.length, 3);
    assert.equal(manifest.commercialArchitecture.commercialSequencing[0].stage, 1);
    assert.equal(manifest.commercialArchitecture.commercialSequencing[0].vertical, "COMPUTE_SILICON");
    assert.equal(
      manifest.commercialArchitecture.commercialSequencing[0].status,
      "ACTIVE_FIRST_VERTICAL"
    );
    assert.equal(manifest.commercialArchitecture.commercialSequencing[1].stage, 2);
    assert.equal(
      manifest.commercialArchitecture.commercialSequencing[1].vertical,
      "TELEMETRY_GOVERNANCE"
    );
    assert.equal(manifest.commercialArchitecture.commercialSequencing[1].horizontalFromDayOne, true);
    assert.equal(manifest.commercialArchitecture.commercialSequencing[2].stage, 3);
    assert.equal(
      manifest.commercialArchitecture.commercialSequencing[2].vertical,
      "PHYSICAL_AI_ROBOTICS"
    );
    assert.equal(manifest.commercialArchitecture.commercialSequencing[2].verticalIsolated, true);
    assert.equal(
      manifest.commercialArchitecture.medicareIntelligencePreservation.status,
      "SEPARATE_VERTICAL_PRESERVED"
    );

    for (const otherVertical of [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMATICS_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
    ]) {
      const badRes = await POST(
        makeAuthedRequest(runtime, "tenant-g1", { vertical: otherVertical })
      );
      assert.equal(badRes.status, 400);
      const badBody = (await badRes.json()) as { error: { code: string } };
      assert.equal(badBody.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }

    results.push({
      id: "G1",
      status: "PASS",
      detail:
        "Commercial Architecture Manifest (Workspace A <-> Workbench B, 3-stage sequencing, horizontalFromDayOne=true, Medicare preserved) & 400 VERTICAL_SEPARATION_VIOLATION verified",
    });
  }

  // ---------------------------------------------------------------------------
  // G2: Live Compute/Silicon HorizontalGovernanceEnvelope (full cost + parity + M202)
  // ---------------------------------------------------------------------------
  let liveEnvelope: HorizontalGovernanceEnvelope | null = null;
  {
    const service = new HorizontalTelemetryGovernanceService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      "m206-g2-instance"
    );
    const run = await service.runHorizontalGovernance({
      tenantId: "tenant-g2",
      maxRecursionDepth: 2,
      repeatsPerPass: 2,
      seedBase: 20601,
      includeVirtualSiliconAnnex: true,
      signingSecret: TEST_SECRET,
    });
    liveEnvelope = run.envelope;
    const ver = service.verifyEnvelope(liveEnvelope, TEST_SECRET);
    assert.equal(ver.valid, true, `G2 verification failed: ${ver.reasons.join("; ")}`);
    assert.equal(ver.costAccountingValid, true);
    assert.equal(liveEnvelope.observability.executionSubstrate, "CPU_LIVE");
    assert.equal(liveEnvelope.reproducibility.bitExactParity, true);
    assert.ok(liveEnvelope.observability.verifiedUsefulOutcomes > 0);

    const c = liveEnvelope.observability.costBreakdown;
    const sum = round3(
      c.executedWorkloadWallMs +
        c.oracleVerificationWallMs +
        c.durableStoreIoWallMs +
        c.controlSelectionOverheadMs +
        c.recursiveCoordinationOverheadMs
    );
    assert.ok(Math.abs(sum - c.totalComputeCostMs) <= 0.005);
    assert.ok(liveEnvelope.auditability.m202FeedbackDigest.length === 64);
    assert.ok(liveEnvelope.auditability.m202DecisionDigest.length === 64);

    results.push({
      id: "G2",
      status: "PASS",
      detail: `Live CPU_LIVE envelope verified: totalCost=${c.totalComputeCostMs.toFixed(3)}ms (sum=${sum.toFixed(3)}ms), parity=true, m202Epoch=${liveEnvelope.auditability.m202Epoch}`,
    });
  }

  // ---------------------------------------------------------------------------
  // G3: Cold-restart durability across independent runtime instances + tenant isolation
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();

    // Instance A handles Tenant Alpha Request 1
    const runtimeA = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "vercel-m206-instance-A",
    });
    const resA1 = await POST(
      makeAuthedRequest(runtimeA, "tenant-alpha", {
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
        seedBase: 20611,
      })
    );
    assert.equal(resA1.status, 200);
    const bodyA1 = (await resA1.json()) as {
      ok: boolean;
      envelope: HorizontalGovernanceEnvelope;
    };
    assert.equal(bodyA1.ok, true);
    assert.equal(bodyA1.envelope.auditability.m202PriorEpoch, 0);
    assert.equal(bodyA1.envelope.auditability.m202Epoch, 1);
    assert.equal(bodyA1.envelope.auditability.priorsApplied, false);
    assert.equal(bodyA1.envelope.prevEnvelopeDigest, ENVELOPE_GENESIS_DIGEST);

    // Cold-start Instance B (brand-new runtime, zero shared JS memory, only shared M202 SQL)
    const runtimeB = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "vercel-m206-instance-B",
    });
    const resA2 = await POST(
      makeAuthedRequest(runtimeB, "tenant-alpha", {
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
        seedBase: 20612,
      })
    );
    assert.equal(resA2.status, 200);
    const bodyA2 = (await resA2.json()) as {
      ok: boolean;
      envelope: HorizontalGovernanceEnvelope;
    };
    assert.equal(bodyA2.ok, true);
    assert.equal(bodyA2.envelope.auditability.m202PriorEpoch, 1);
    assert.equal(bodyA2.envelope.auditability.m202Epoch, 2);
    assert.equal(bodyA2.envelope.auditability.priorsApplied, true);
    assert.equal(
      bodyA2.envelope.auditability.m202LoadedDecisionHeadDigest,
      bodyA1.envelope.auditability.m202DecisionDigest
    );
    assert.equal(
      bodyA2.envelope.prevEnvelopeDigest,
      bodyA1.envelope.auditability.m202DecisionDigest
    );
    assert.ok(
      bodyA2.envelope.auditability.informedByPriorInstances.includes("vercel-m206-instance-A")
    );

    // Strict tenant isolation: Tenant Beta starts at GENESIS (epoch 0 -> 1)
    const resB1 = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        maxRecursionDepth: 2,
        repeatsPerPass: 2,
        seedBase: 20613,
      })
    );
    assert.equal(resB1.status, 200);
    const bodyB1 = (await resB1.json()) as { envelope: HorizontalGovernanceEnvelope };
    assert.equal(bodyB1.envelope.auditability.m202PriorEpoch, 0);
    assert.equal(bodyB1.envelope.auditability.m202Epoch, 1);
    assert.equal(bodyB1.envelope.auditability.priorsApplied, false);
    assert.equal(
      bodyB1.envelope.auditability.m202LoadedFeedbackHeadDigest,
      FEEDBACK_LEDGER_GENESIS_DIGEST
    );

    results.push({
      id: "G3",
      status: "PASS",
      detail:
        "Cold-restart durability (vercel-m206-instance-A -> M202 SQL -> vercel-m206-instance-B epoch 1->2, priorsApplied=true) & Tenant Beta isolated at GENESIS",
    });
  }

  // ---------------------------------------------------------------------------
  // G4: Hash-chained envelope continuity + signing + Markdown + 1-byte tamper
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();
    const service = new HorizontalTelemetryGovernanceService(
      new DurableFeedbackDecisionStore(sharedSql),
      "m206-g4-instance"
    );

    const r1 = await service.runHorizontalGovernance({
      tenantId: "tenant-g4",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      seedBase: 20621,
      signingSecret: TEST_SECRET,
    });
    const r2 = await service.runHorizontalGovernance({
      tenantId: "tenant-g4",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      seedBase: 20622,
      signingSecret: TEST_SECRET,
    });
    assert.equal(r1.envelope.prevEnvelopeDigest, ENVELOPE_GENESIS_DIGEST);
    assert.equal(r2.envelope.prevEnvelopeDigest, r1.envelope.envelopeDigest);
    assert.equal(r2.envelope.envelopeSequence, 2);

    const md1 = service.renderMarkdown(r2.envelope);
    const md2 = service.renderMarkdown(r2.envelope);
    assert.equal(md1, md2);
    assert.ok(md1.includes(HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT));

    // 1-byte envelope tamper must fail closed
    const tamperedEnv: HorizontalGovernanceEnvelope = {
      ...r2.envelope,
      tenantId: r2.envelope.tenantId.slice(0, -1) + "X",
    };
    const tamperCheck = service.verifyEnvelope(tamperedEnv, TEST_SECRET);
    assert.equal(tamperCheck.valid, false);
    assert.equal(tamperCheck.payloadSha256Valid, false);
    assert.equal(tamperCheck.signatureValid, false);

    // 1-byte M202 SQL ledger tamper must fail closed with 409 LEDGER_TAMPER_DETECTED
    sharedSql.tamperFeedbackEntryForTest("tenant-g4", 1, (row) => {
      row.entry_digest =
        row.entry_digest.slice(0, -1) + (row.entry_digest.endsWith("0") ? "1" : "0");
    });
    const runtimeTamper = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
    });
    const resTamper = await POST(
      makeAuthedRequest(runtimeTamper, "tenant-g4", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
      })
    );
    assert.equal(resTamper.status, 409);
    const tamperBody = (await resTamper.json()) as { error: { code: string } };
    assert.equal(tamperBody.error.code, "LEDGER_TAMPER_DETECTED");

    results.push({
      id: "G4",
      status: "PASS",
      detail:
        "Hash-chained envelope continuity (seq 1->2), SHA-256/HMAC-SHA256, deterministic Markdown, 1-byte envelope tamper & 1-byte M202 SQL tamper -> 409 LEDGER_TAMPER_DETECTED",
    });
  }

  // ---------------------------------------------------------------------------
  // G5: Adjacent reuse contract for Physical AI/Robotics
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveEnvelope);
    const reuse = liveEnvelope.adjacentReuseContract;
    assert.equal(reuse.targetVertical, "PHYSICAL_AI_ROBOTICS");
    assert.equal(reuse.stage, 3);
    assert.equal(reuse.status, "ADJACENT_REUSE_PATH");
    assert.equal(reuse.computeVerticalIsolationPreserved, true);
    assert.equal(reuse.liveComputeDataShared, false);
    const ids = reuse.reusableHorizontalInvariants.map((inv) => inv.id);
    assert.ok(ids.includes("hash_chained_audit_ledger"));
    assert.ok(ids.includes("signed_envelope_verification"));
    assert.ok(ids.includes("full_cost_telemetry_accounting"));
    assert.ok(ids.includes("fail_closed_m184_auth"));
    assert.ok(ids.includes("deterministic_seed_replay"));

    results.push({
      id: "G5",
      status: "PASS",
      detail: `Physical AI/Robotics adjacent reuse contract verified (${ids.length} horizontal invariants, computeVerticalIsolationPreserved=true, liveComputeDataShared=false)`,
    });
  }

  // ---------------------------------------------------------------------------
  // G6: Optional M194 Multiscale Virtual Silicon annex & CPU-only mode
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveEnvelope);
    assert.ok(liveEnvelope.virtualSiliconAnnex !== null);
    const vs = liveEnvelope.virtualSiliconAnnex;
    assert.deepEqual(vs.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(vs.substrateStatus, "SIMULATION_ONLY");
    assert.equal(vs.evidenceOnly, true);
    assert.deepEqual(vs.allowedStages, ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]);
    assert.equal(vs.gatesCpuLiveControlExecution, false);

    const cpuOnlyService = new HorizontalTelemetryGovernanceService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor())
    );
    const cpuOnly = await cpuOnlyService.runHorizontalGovernance({
      tenantId: "tenant-g6-cpu",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    assert.equal(cpuOnly.envelope.virtualSiliconAnnex, null);
    assert.equal(cpuOnlyService.verifyEnvelope(cpuOnly.envelope, TEST_SECRET).valid, true);

    results.push({
      id: "G6",
      status: "PASS",
      detail:
        "Multiscale Virtual Silicon annex strictly CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY (PROOF_EVIDENCE/ACCEPTANCE_REVIEW only) & CPU-only mode clean",
    });
  }

  // ---------------------------------------------------------------------------
  // G7: HTTP route fail-closed checks (503, 401, 400, 200, GET)
  // ---------------------------------------------------------------------------
  {
    resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: null,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const res503 = await POST(
      new Request("http://localhost/api/v1/orchestrator/horizontal-governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    const runtime = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const res401 = await POST(
      new Request("http://localhost/api/v1/orchestrator/horizontal-governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(res401.status, 401);

    const res400 = await POST(
      makeAuthedRequest(runtime, "tenant-g7", { maxRecursionDepth: 99 })
    );
    assert.equal(res400.status, 400);

    const res200 = await POST(
      makeAuthedRequest(runtime, "tenant-g7", { maxRecursionDepth: 1, repeatsPerPass: 2 })
    );
    assert.equal(res200.status, 200);
    const body200 = (await res200.json()) as {
      ok: boolean;
      verification: HorizontalGovernanceVerificationResult;
    };
    assert.equal(body200.ok, true);
    assert.equal(body200.verification.valid, true);

    results.push({
      id: "G7",
      status: "PASS",
      detail: "HTTP route fail-closed checks verified (503 AUTH_NOT_CONFIGURED, 401, 400, 200, GET)",
    });
  }

  // ---------------------------------------------------------------------------
  // G8: Zero forbidden imports, zero banned terms, honest boundaries verified
  // ---------------------------------------------------------------------------
  {
    const filesToScan = [
      "src/lib/horizontal-telemetry-governance/contract.ts",
      "src/lib/horizontal-telemetry-governance/service.ts",
      "src/lib/horizontal-telemetry-governance/http.ts",
      "src/lib/horizontal-telemetry-governance/index.ts",
      "src/app/api/v1/orchestrator/horizontal-governance/route.ts",
    ];
    const forbiddenImports = [new RegExp("(?:from|import|require)\\s*\\(?[\x27\x22][^\x27\x22]*(?:src/acv|/acv/|reports/|hw/scp4d|src/scp|/scp/)", "i")];
    const banned1 = new RegExp("\\blay" + "er\\b", "i");
    const banned2 = new RegExp("diag" + "nos", "i");

    for (const rel of filesToScan) {
      const full = path.join(process.cwd(), rel);
      const src = fs.readFileSync(full, "utf8");
      for (const re of forbiddenImports) {
        assert.equal(re.test(src), false, `Forbidden import pattern ${re} found in ${rel}`);
      }
      assert.equal(banned1.test(src), false, `Banned term 1 found in ${rel}`);
      assert.equal(banned2.test(src), false, `Banned term 2 found in ${rel}`);
    }

    assert.ok(liveEnvelope);
    assert.equal(liveEnvelope.scopeLimits.cpuLiveSoleExecutionSubstrate, true);
    assert.equal(liveEnvelope.scopeLimits.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(liveEnvelope.scopeLimits.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(liveEnvelope.scopeLimits.scp4dHardwareStatus, "STUB_ONLY");
    assert.equal(liveEnvelope.scopeLimits.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(liveEnvelope.scopeLimits.outboundExecuted, false);
    assert.equal(liveEnvelope.scopeLimits.humanApprovalExecuted, false);
    assert.equal(liveEnvelope.acquisitionGate.status, "LOCKED");

    results.push({
      id: "G8",
      status: "PASS",
      detail:
        "Zero forbidden imports, zero banned terms, honest boundaries verified (CPU_LIVE sole live, 4D-SCP STUB_ONLY, Physical chip NOT_ESTABLISHED, Acquisition gate LOCKED 0/5)",
    });
  }

  // ---------------------------------------------------------------------------
  // G9: Repeatable, independently verified net compute improvement proof on real host CPU_LIVE
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveHorizontalTelemetryGovernanceRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      instanceId: "m206-g9-cpu-live",
    });
    const res = await POST(
      makeAuthedRequest(runtime, "tenant-g9", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20691,
        includeNetImprovementProof: true,
        netImprovementTrials: 3,
      })
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      envelope: HorizontalGovernanceEnvelope;
      verification: HorizontalGovernanceVerificationResult;
      markdown: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.verification.valid, true);
    assert.equal(body.verification.repeatableNetImprovementValid, true);
    assert.ok(body.envelope.repeatableNetImprovementProof !== null);

    const proof = body.envelope.repeatableNetImprovementProof;
    assert.equal(proof.proofContract, REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT);
    assert.equal(proof.executionSubstrate, "CPU_LIVE");
    assert.equal(proof.verifier, "m172-independent-reference-oracle");
    assert.equal(proof.trialCount, 3);
    assert.equal(proof.trials.length, 3);
    assert.equal(proof.trialsPassingParity, 3);
    assert.equal(proof.trialsWithNetImprovement, 3);
    assert.equal(proof.repeatableNetImprovementVerified, true);
    assert.ok(proof.medianNetImprovementRatio > 1.0);
    assert.ok(proof.minNetImprovementRatio > 1.0);
    assert.ok(body.markdown.includes(REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT));

    for (const t of proof.trials) {
      assert.equal(t.bitExactParity, true);
      assert.equal(t.outputsMatchBitExact, true);
      assert.ok(t.netImprovementRatio > 1.0);
      const baseSum = round3(
        t.baselineArm.executionWallMs + t.baselineArm.oracleVerificationWallMs
      );
      const selSum = round3(
        t.selectedArm.executionWallMs +
          t.selectedArm.oracleVerificationWallMs +
          t.selectedArm.durableStoreIoWallMs +
          t.selectedArm.controlSelectionOverheadMs +
          t.selectedArm.coordinationOverheadMs
      );
      assert.ok(Math.abs(baseSum - t.baselineArm.totalComputeCostMs) <= 0.005);
      assert.ok(Math.abs(selSum - t.selectedArm.totalComputeCostMs) <= 0.005);
    }

    const t1 = proof.trials[0];
    results.push({
      id: "G9",
      status: "PASS",
      detail: `Repeatable CPU_LIVE net improvement VERIFIED (${proof.trialsWithNetImprovement}/${proof.trialCount} trials, 100% M172 parity): family=${proof.workloadFamily} n=${proof.workloadSize} rep=${proof.repeatsPerTrial}, base=${proof.medianBaselineNetOutPerSec.toFixed(2)} out/s vs sel=${proof.medianSelectedNetOutPerSec.toFixed(2)} out/s, netRatio min/med/max=${proof.minNetImprovementRatio.toFixed(3)}x/${proof.medianNetImprovementRatio.toFixed(3)}x/${proof.maxNetImprovementRatio.toFixed(3)}x (T1 selCost=${t1.selectedArm.totalComputeCostMs.toFixed(3)}ms: exec=${t1.selectedArm.executionWallMs.toFixed(3)}+ora=${t1.selectedArm.oracleVerificationWallMs.toFixed(3)}+m202Io=${t1.selectedArm.durableStoreIoWallMs.toFixed(3)}+ctrl=${t1.selectedArm.controlSelectionOverheadMs.toFixed(3)}+coord=${t1.selectedArm.coordinationOverheadMs.toFixed(3)})`,
    });
  }

  console.log("=== M206 Horizontal Telemetry & Governance Verification (G1-G9) ===");
  for (const r of results) {
    console.log(`[${r.status}] ${r.id}: ${r.detail}`);
  }
  console.log(`TOTAL: ${results.length}/9 PASS`);
}

main().catch((err: unknown) => {
  console.error("M206 check FAILED:", err);
  process.exit(1);
});
