/**
 * M207 Verification Script - Commercial Launch Pipeline Consolidation Engine
 * Contract: aethel.commercial-launch-consolidation/1
 *
 * Deterministic assertions L1-L8 covering:
 *  - L1: Vertical separation (400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON)
 *        + GET manifest & 4-stage pipeline contract
 *  - L2: End-to-end CPU_LIVE consolidated pipeline run through M205 + M202 + M206
 *        with repeatableNetImprovementProof (>=3 paired seeded trials, 100% M172
 *        bit-exact parity, full non-undercounted cost, medianNetImprovementRatio > 1.0,
 *        acceptanceStatus === "READY_FOR_CUSTOMER_ACCEPTANCE")
 *  - L3: Loop-back durability across cold restart (Instance A -> M202 SQL -> Instance B,
 *        epoch 1 -> 2, prevDossierDigest hash-chain verified) + strict Tenant B isolation
 *        (GENESIS / 403 on cross-tenant access)
 *  - L4: Fail-closed acceptance gating & tamper detection (1-byte tamper on dossier
 *        payload, signature, or M202 SQL ledger fails closed; unverified acceptance -> BLOCKED)
 *  - L5: Virtual Silicon CELL -> CLUSTER -> GLOBAL SIMULATION_ONLY (evidenceOnly: true)
 *        annex isolation in Proof/Acceptance + clean CPU-only mode
 *  - L6: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED when unset, 401 on
 *        missing/bad bearer token, 400 on invalid body, 200 on GET and authenticated POST)
 *  - L7: Deterministic Markdown rendering + billingMutationExecuted: false,
 *        outboundExecuted: false, acquisitionGate: "LOCKED (0 of 5)"
 *  - L8: Zero forbidden imports (src/acv, src/scp, hw/scp4d, reports, src/lib/level4,
 *        src/lib/aethel-exec, src/core), zero banned terms, honest substrate/hardware boundaries
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  COMMERCIAL_ACCEPTANCE_CHECK_IDS,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  COMMERCIAL_PIPELINE_STAGES,
  CommercialLaunchConsolidationRuntime,
  CommercialLaunchConsolidationService,
  CORE_VALUE_METRIC,
  DOSSIER_GENESIS_DIGEST,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  resetActiveCommercialLaunchConsolidationRuntime,
  round3,
  type CommercialLaunchConsolidationDossier,
  type CommercialLaunchDossierVerificationResult,
} from "../src/lib/commercial-launch-consolidation";
import { GET, POST } from "../src/app/api/v1/orchestrator/commercial-launch/route";

const TEST_SECRET = "m207-check-signing-secret-do-not-use-in-prod-0123456789abcdef";

function makeAuthedRequest(
  runtime: CommercialLaunchConsolidationRuntime,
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
  return new Request("http://localhost/api/v1/orchestrator/commercial-launch", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${issued.token}`,
    },
    body: JSON.stringify(body),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex[hex.length - 1];
  const replacement = last === "a" ? "b" : "a";
  return hex.slice(0, -1) + replacement;
}

interface CheckResult {
  readonly id: string;
  readonly status: "PASS";
  readonly detail: string;
}

async function main(): Promise<void> {
  const results: CheckResult[] = [];
  let liveDossier: CommercialLaunchConsolidationDossier | null = null;

  // ---------------------------------------------------------------------------
  // L1: Vertical separation + GET manifest & 4-stage pipeline contract
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      instanceId: "m207-l1-instance",
    });

    const getRes = await GET();
    assert.equal(getRes.status, 200);
    assert.equal(
      getRes.headers.get("X-Aethel-Contract"),
      COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT
    );
    const manifest = (await getRes.json()) as {
      ok: boolean;
      contract: string;
      route: string;
      verticalId: string;
      coreValueMetric: string;
      pipelineStages: typeof COMMERCIAL_PIPELINE_STAGES;
      acceptanceChecklistIds: typeof COMMERCIAL_ACCEPTANCE_CHECK_IDS;
    };
    assert.equal(manifest.ok, true);
    assert.equal(manifest.contract, COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT);
    assert.equal(manifest.route, "/api/v1/orchestrator/commercial-launch");
    assert.equal(manifest.verticalId, "COMPUTE_SILICON");
    assert.equal(manifest.coreValueMetric, CORE_VALUE_METRIC);
    assert.equal(manifest.pipelineStages.length, 4);
    assert.equal(manifest.acceptanceChecklistIds.length, 8);

    const rejectedVerticals = [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMETRY_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
      "UNKNOWN_VERTICAL",
    ];
    for (const badVertical of rejectedVerticals) {
      const badRes = await POST(
        makeAuthedRequest(runtime, "tenant-l1", {
          verticalId: badVertical,
          maxRecursionDepth: 1,
          repeatsPerPass: 2,
        })
      );
      assert.equal(badRes.status, 400, `Expected 400 for verticalId=${badVertical}`);
      const errBody = (await badRes.json()) as { ok: boolean; error: { code: string } };
      assert.equal(errBody.ok, false);
      assert.equal(errBody.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }

    results.push({
      id: "L1",
      status: "PASS",
      detail: `GET manifest verified (4 stages, 8 acceptance checks); rejected ${rejectedVerticals.length} non-COMPUTE_SILICON verticals with 400 VERTICAL_SEPARATION_VIOLATION`,
    });
  }

  // ---------------------------------------------------------------------------
  // L2: End-to-end CPU_LIVE consolidated pipeline run (M205 + M202 + M206)
  // ---------------------------------------------------------------------------
  {
    const runtime = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      instanceId: "m207-l2-cpu-live",
    });

    const res = await POST(
      makeAuthedRequest(runtime, "tenant-l2", {
        verticalId: "COMPUTE_SILICON",
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20721,
        includeNetImprovementProof: true,
        netImprovementTrials: 3,
      })
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      contract: string;
      dossier: CommercialLaunchConsolidationDossier;
      verification: CommercialLaunchDossierVerificationResult;
      markdown: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.contract, COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT);
    assert.equal(body.verification.valid, true);

    const d = body.dossier;
    liveDossier = d;
    assert.equal(d.verticalId, "COMPUTE_SILICON");
    assert.equal(d.stage2Execution.executionSubstrate, "CPU_LIVE");
    assert.equal(d.stage2Execution.coreValueMetric, CORE_VALUE_METRIC);
    assert.equal(d.stage2Execution.bitExactParity, true);
    assert.equal(d.stage2Execution.horizontalEnvelopeVerified, true);

    const cb = d.stage2Execution.costBreakdown;
    const sumMs = round3(
      cb.executionWallMs +
        cb.oracleVerificationWallMs +
        cb.durableStoreIoWallMs +
        cb.controlSelectionWallMs +
        cb.coordinationWallMs
    );
    assert.ok(cb.totalComputeCostMs > 0);
    assert.ok(Math.abs(sumMs - cb.totalComputeCostMs) <= 0.005);

    const rp = d.stage2Execution.repeatableNetImprovement;
    assert.equal(rp.proofIncluded, true);
    assert.equal(rp.proofContract, REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT);
    assert.equal(rp.executionSubstrate, "CPU_LIVE");
    assert.equal(rp.verifier, "m172-independent-reference-oracle");
    assert.equal(rp.trialCount, 3);
    assert.equal(rp.trialsPassingParity, 3);
    assert.equal(rp.trialsWithNetImprovement, 3);
    assert.equal(rp.allBitExactParity, true);
    assert.equal(rp.repeatableVerified, true);
    assert.ok(rp.medianNetImprovementRatio > 1.0);
    assert.ok(rp.minNetImprovementRatio > 1.0);
    assert.ok(rp.proof !== null);

    const s3 = d.stage3Acceptance;
    assert.equal(s3.acceptanceStatus, "READY_FOR_CUSTOMER_ACCEPTANCE");
    assert.equal(s3.passedCount, 8);
    assert.equal(s3.totalChecks, 8);
    assert.equal(s3.blockerCodes.length, 0);
    assert.equal(s3.paidConversionHandoff.readyForCustomerAcceptance, true);

    const t1 = rp.proof.trials[0];
    results.push({
      id: "L2",
      status: "PASS",
      detail: `READY_FOR_CUSTOMER_ACCEPTANCE (8/8); CPU_LIVE net improvement VERIFIED (${rp.trialsWithNetImprovement}/${rp.trialCount} trials, 100% M172 parity): base=${rp.medianBaselineNetOutPerSec.toFixed(2)} out/s vs sel=${rp.medianSelectedNetOutPerSec.toFixed(2)} out/s, netRatio min/med/max=${rp.minNetImprovementRatio.toFixed(3)}x/${rp.medianNetImprovementRatio.toFixed(3)}x/${rp.maxNetImprovementRatio.toFixed(3)}x; pipelineCost=${cb.totalComputeCostMs.toFixed(3)}ms (exec=${cb.executionWallMs.toFixed(3)}+ora=${cb.oracleVerificationWallMs.toFixed(3)}+m202Io=${cb.durableStoreIoWallMs.toFixed(3)}+ctrl=${cb.controlSelectionWallMs.toFixed(3)}+coord=${cb.coordinationWallMs.toFixed(3)}); T1 selCost=${t1.selectedArm.totalComputeCostMs.toFixed(3)}ms`,
    });
  }

  // ---------------------------------------------------------------------------
  // L3: Loop-back durability across cold restart + strict Tenant B isolation
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();

    // Instance A (cold start epoch 0 -> 1)
    const runtimeA = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m207-cold-instance-A",
    });
    const resA = await POST(
      makeAuthedRequest(runtimeA, "tenant-alpha", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20731,
        includeNetImprovementProof: true,
        netImprovementTrials: 3,
      })
    );
    assert.equal(resA.status, 200);
    const bodyA = (await resA.json()) as {
      dossier: CommercialLaunchConsolidationDossier;
      verification: CommercialLaunchDossierVerificationResult;
    };
    assert.equal(bodyA.verification.valid, true);
    assert.equal(bodyA.dossier.stage4LoopBack.m202PriorEpoch, 0);
    assert.equal(bodyA.dossier.stage4LoopBack.m202Epoch, 1);
    assert.equal(bodyA.dossier.prevDossierDigest, DOSSIER_GENESIS_DIGEST);

    // Instance B (cold restart reading same M202 SQL store, epoch 1 -> 2)
    const runtimeB = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m207-cold-instance-B",
    });
    const resB = await POST(
      makeAuthedRequest(runtimeB, "tenant-alpha", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20732,
        includeNetImprovementProof: true,
        netImprovementTrials: 3,
      })
    );
    assert.equal(resB.status, 200);
    const bodyB = (await resB.json()) as {
      dossier: CommercialLaunchConsolidationDossier;
      verification: CommercialLaunchDossierVerificationResult;
    };
    assert.equal(bodyB.verification.valid, true);
    assert.equal(bodyB.dossier.stage4LoopBack.m202PriorEpoch, 1);
    assert.equal(bodyB.dossier.stage4LoopBack.m202Epoch, 2);
    assert.equal(
      bodyB.dossier.stage4LoopBack.m202LoadedDecisionHeadDigest,
      bodyA.dossier.stage4LoopBack.m202DecisionDigest
    );
    assert.equal(
      bodyB.dossier.prevDossierDigest,
      bodyA.dossier.stage4LoopBack.m202DecisionDigest
    );
    assert.ok(
      bodyB.dossier.stage4LoopBack.informedByPriorInstances.includes("m207-cold-instance-A")
    );

    // Tenant B isolation: fresh GENESIS epoch 0 -> 1 on same SQL store
    const resTenantB = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20733,
        includeNetImprovementProof: true,
        netImprovementTrials: 3,
      })
    );
    assert.equal(resTenantB.status, 200);
    const bodyTenantB = (await resTenantB.json()) as {
      dossier: CommercialLaunchConsolidationDossier;
    };
    assert.equal(bodyTenantB.dossier.stage4LoopBack.m202PriorEpoch, 0);
    assert.equal(bodyTenantB.dossier.stage4LoopBack.m202Epoch, 1);
    assert.equal(bodyTenantB.dossier.prevDossierDigest, DOSSIER_GENESIS_DIGEST);

    // Cross-tenant access rejected with 403
    const crossTenantRes = await POST(
      makeAuthedRequest(runtimeB, "tenant-beta", {
        tenantId: "tenant-alpha",
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
      })
    );
    assert.equal(crossTenantRes.status, 403);

    results.push({
      id: "L3",
      status: "PASS",
      detail: `Cold-restart durability Instance A -> M202 SQL -> Instance B (epoch 1 -> 2, prevDossierDigest chained to prior M202 decision digest ${bodyB.dossier.prevDossierDigest.slice(0, 16)}); Tenant B isolated at GENESIS & cross-tenant POST blocked with 403`,
    });
  }

  // ---------------------------------------------------------------------------
  // L4: Fail-closed acceptance gating & 1-byte tamper detection (dossier + SQL)
  // ---------------------------------------------------------------------------
  {
    const sharedSql = new M202InMemorySqlExecutor();
    const store = new DurableFeedbackDecisionStore(sharedSql);
    const service = new CommercialLaunchConsolidationService(store, "m207-l4-instance");

    // 4a. Unverified/missing repeatable net improvement proof -> BLOCKED
    const blockedRes = await service.runConsolidatedPipeline({
      tenantId: "tenant-l4",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      seedBase: 20741,
      includeNetImprovementProof: false,
      signingSecret: TEST_SECRET,
    });
    assert.equal(blockedRes.dossier.stage3Acceptance.acceptanceStatus, "BLOCKED");
    assert.ok(
      blockedRes.dossier.stage3Acceptance.blockerCodes.includes(
        "REPEATABLE_NET_IMPROVEMENT_VERIFIED"
      )
    );
    assert.equal(
      blockedRes.dossier.stage3Acceptance.paidConversionHandoff.readyForCustomerAcceptance,
      false
    );
    assert.equal(
      blockedRes.dossier.stage3Acceptance.paidConversionHandoff.nextCommercialAction,
      "RESOLVE_BLOCKERS_BEFORE_ACCEPTANCE"
    );
    assert.equal(service.verifyDossier(blockedRes.dossier, TEST_SECRET).valid, true);

    // 4b. 1-byte tamper on dossier payload -> fail closed
    assert.ok(liveDossier !== null);
    const tamperedPayload: CommercialLaunchConsolidationDossier = {
      ...liveDossier,
      tenantId: `${liveDossier.tenantId}!`,
    };
    const payloadTamperCheck = service.verifyDossier(tamperedPayload, TEST_SECRET);
    assert.equal(payloadTamperCheck.valid, false);
    assert.equal(payloadTamperCheck.payloadDigestValid, false);

    // 4c. 1-byte tamper on dossier signature -> fail closed
    const tamperedSig: CommercialLaunchConsolidationDossier = {
      ...liveDossier,
      signature: flipLastHexChar(liveDossier.signature),
    };
    const sigTamperCheck = service.verifyDossier(tamperedSig, TEST_SECRET);
    assert.equal(sigTamperCheck.valid, false);
    assert.equal(sigTamperCheck.signatureValid, false);

    // 4d. 1-byte tamper in M202 SQL feedback ledger -> 409 LEDGER_TAMPER_DETECTED
    sharedSql.tamperFeedbackEntryForTest("tenant-l4", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });
    const runtimeTampered = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m207-l4-after-tamper",
    });
    const tamperPostRes = await POST(
      makeAuthedRequest(runtimeTampered, "tenant-l4", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20742,
      })
    );
    assert.equal(tamperPostRes.status, 409);
    const tamperErr = (await tamperPostRes.json()) as { error: { code: string } };
    assert.equal(tamperErr.error.code, "LEDGER_TAMPER_DETECTED");

    results.push({
      id: "L4",
      status: "PASS",
      detail:
        "Unverified proof -> BLOCKED (REPEATABLE_NET_IMPROVEMENT_VERIFIED); 1-byte dossier payload & signature tamper rejected; M202 SQL tamper rejected with 409 LEDGER_TAMPER_DETECTED",
    });
  }

  // ---------------------------------------------------------------------------
  // L5: Virtual Silicon SIMULATION_ONLY annex isolation + CPU-only mode
  // ---------------------------------------------------------------------------
  {
    const service = new CommercialLaunchConsolidationService(
      new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      "m207-l5-instance"
    );

    const cpuOnly = await service.runConsolidatedPipeline({
      tenantId: "tenant-l5-cpu",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      seedBase: 20751,
      includeVirtualSiliconAnnex: false,
      includeNetImprovementProof: true,
      netImprovementTrials: 3,
      signingSecret: TEST_SECRET,
    });
    assert.equal(cpuOnly.dossier.stage3Acceptance.virtualSiliconAnnex, null);
    assert.equal(cpuOnly.dossier.stage3Acceptance.virtualSiliconMixedIntoCpuLiveMetrics, false);
    assert.equal(service.verifyDossier(cpuOnly.dossier, TEST_SECRET).valid, true);

    const withVs = await service.runConsolidatedPipeline({
      tenantId: "tenant-l5-vs",
      maxRecursionDepth: 1,
      repeatsPerPass: 2,
      seedBase: 20752,
      includeVirtualSiliconAnnex: true,
      includeNetImprovementProof: true,
      netImprovementTrials: 3,
      signingSecret: TEST_SECRET,
    });
    const annex = withVs.dossier.stage3Acceptance.virtualSiliconAnnex;
    assert.ok(annex !== null);
    assert.equal(annex.substrateStatus, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.equal(annex.gatesCpuLiveControlExecution, false);
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.deepEqual(withVs.dossier.stage3Acceptance.virtualSiliconAllowedStages, [
      "PROOF_EVIDENCE",
      "ACCEPTANCE_REVIEW",
    ]);
    assert.equal(withVs.dossier.stage3Acceptance.virtualSiliconMixedIntoCpuLiveMetrics, false);
    assert.equal(service.verifyDossier(withVs.dossier, TEST_SECRET).valid, true);

    results.push({
      id: "L5",
      status: "PASS",
      detail:
        "CPU-only mode omits annex; Virtual Silicon annex strictly SIMULATION_ONLY (evidenceOnly=true, CELL -> CLUSTER -> GLOBAL, PROOF_EVIDENCE/ACCEPTANCE_REVIEW only, never mixed into CPU_LIVE metrics)",
    });
  }

  // ---------------------------------------------------------------------------
  // L6: HTTP route fail-closed checks (503, 401, 400, 200)
  // ---------------------------------------------------------------------------
  {
    // 503 AUTH_NOT_CONFIGURED when signingSecret is unset
    resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: null,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const noSecretRes = await POST(
      new Request("http://localhost/api/v1/orchestrator/commercial-launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(noSecretRes.status, 503);
    const noSecretBody = (await noSecretRes.json()) as { error: { code: string } };
    assert.equal(noSecretBody.error.code, "AUTH_NOT_CONFIGURED");

    // Configured runtime: 401 on missing / bad bearer token
    const configured = resetActiveCommercialLaunchConsolidationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
    });
    const missingAuth = await POST(
      new Request("http://localhost/api/v1/orchestrator/commercial-launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    assert.equal(missingAuth.status, 401);

    const badAuth = await POST(
      new Request("http://localhost/api/v1/orchestrator/commercial-launch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid.token.value",
        },
        body: JSON.stringify({}),
      })
    );
    assert.equal(badAuth.status, 401);

    // 400 on invalid JSON body
    const issued = configured.identity.issueToken({
      agentId: "agent-l6",
      tenantId: "tenant-l6",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
      ttlSeconds: 300,
    });
    const badJson = await POST(
      new Request("http://localhost/api/v1/orchestrator/commercial-launch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${issued.token}`,
        },
        body: "not-valid-json",
      })
    );
    assert.equal(badJson.status, 400);

    // 200 on valid GET and authenticated POST
    const okGet = await GET();
    assert.equal(okGet.status, 200);
    const okPost = await POST(
      makeAuthedRequest(configured, "tenant-l6", {
        maxRecursionDepth: 1,
        repeatsPerPass: 2,
        seedBase: 20761,
      })
    );
    assert.equal(okPost.status, 200);

    results.push({
      id: "L6",
      status: "PASS",
      detail:
        "HTTP fail-closed verified: 503 AUTH_NOT_CONFIGURED (unset), 401 (missing/bad token), 400 (invalid body), 200 (GET & authenticated POST)",
    });
  }

  // ---------------------------------------------------------------------------
  // L7: Deterministic Markdown + zero unapproved billing/outbound
  // ---------------------------------------------------------------------------
  {
    assert.ok(liveDossier !== null);
    const service = new CommercialLaunchConsolidationService();
    const md1 = service.renderMarkdown(liveDossier);
    const md2 = service.renderMarkdown(liveDossier);
    assert.equal(md1, md2);
    assert.ok(md1.includes(COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT));
    assert.ok(md1.includes("READY_FOR_CUSTOMER_ACCEPTANCE"));
    assert.ok(md1.includes('Physical board remains "needs real board".'));
    assert.equal(liveDossier.scopeLimits.billingMutationExecuted, false);
    assert.equal(liveDossier.scopeLimits.outboundExecuted, false);
    assert.equal(liveDossier.scopeLimits.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(
      liveDossier.stage3Acceptance.paidConversionHandoff.billingMutationExecuted,
      false
    );
    assert.equal(liveDossier.stage3Acceptance.paidConversionHandoff.outboundExecuted, false);
    assert.equal(
      liveDossier.stage3Acceptance.paidConversionHandoff.acquisitionGate,
      ACQUISITION_GATE_LOCKED_LABEL
    );

    results.push({
      id: "L7",
      status: "PASS",
      detail: `Deterministic Markdown verified (${md1.length} chars, byte-identical across renders); billingMutationExecuted=false, outboundExecuted=false, acquisitionGate="LOCKED (0 of 5)"`,
    });
  }

  // ---------------------------------------------------------------------------
  // L8: Zero forbidden imports, zero banned terms, honest boundaries
  // ---------------------------------------------------------------------------
  {
    const filesToScan = [
      "src/lib/commercial-launch-consolidation/contract.ts",
      "src/lib/commercial-launch-consolidation/service.ts",
      "src/lib/commercial-launch-consolidation/http.ts",
      "src/lib/commercial-launch-consolidation/index.ts",
      "src/app/api/v1/orchestrator/commercial-launch/route.ts",
      "scripts/check-m207-commercial-launch-consolidation.ts",
    ];
    const forbiddenImports = new RegExp(
      "(?:from|import|require)\\s*\\(?[\x27\x22][^\x27\x22]*(?:src/acv|/acv/|src/scp|/scp/|hw/scp4d|reports/|src/lib/level4|/level4/|src/lib/aethel-exec|/aethel-exec/|src/core|/core/)",
      "i"
    );
    const banned1 = new RegExp("\\blay" + "er\\b", "i");
    const banned2 = new RegExp("diag" + "nos", "i");

    for (const rel of filesToScan) {
      const full = path.join(process.cwd(), rel);
      const src = fs.readFileSync(full, "utf8");
      assert.equal(forbiddenImports.test(src), false, `Forbidden import found in ${rel}`);
      assert.equal(banned1.test(src), false, `Banned term 1 found in ${rel}`);
      assert.equal(banned2.test(src), false, `Banned term 2 found in ${rel}`);
    }

    assert.ok(liveDossier !== null);
    assert.equal(liveDossier.scopeLimits.cpuLiveSoleExecutionSubstrate, true);
    assert.equal(liveDossier.scopeLimits.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(liveDossier.scopeLimits.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(liveDossier.scopeLimits.scp4dHardwareStatus, "STUB_ONLY");
    assert.equal(liveDossier.scopeLimits.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(liveDossier.acquisitionGate.status, "LOCKED");

    results.push({
      id: "L8",
      status: "PASS",
      detail:
        "Zero forbidden imports, zero banned terms, honest boundaries verified (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, Physical chip NOT_ESTABLISHED, Acquisition gate LOCKED 0/5)",
    });
  }

  console.log("=== M207 Commercial Launch Pipeline Consolidation Verification (L1-L8) ===");
  for (const r of results) {
    console.log(`[${r.status}] ${r.id}: ${r.detail}`);
  }
  console.log(`TOTAL: ${results.length}/8 PASS`);
}

main().catch((err: unknown) => {
  console.error("M207 check FAILED:", err);
  process.exit(1);
});
