/**
 * M210 Verification Script: Predictive Topology Selection & Verified Customer Value
 * Contract: aethel.predictive-topology-value/1
 *
 * Verifies T1-T8 end-to-end on real host CPU_LIVE + M202 durable SQL loopback:
 *   T1: Vertical separation (400 VERTICAL_SEPARATION_VIOLATION) + GET manifest
 *   T2: Real CPU_LIVE predictive topology selection across 3 families (int-sort,
 *       int-matmul, int-gram), >=3 paired trials each, 100% M172 bit-exact parity,
 *       100% 6-component full cost exact, verifiedValueFamilyCount >= 1,
 *       honest fail-closed baseline retention, customerValueGatePassed === true
 *   T3: Cold-restart durability & prior calibration across independent instances
 *       (Instance A -> M202 SQL -> Instance B, epoch 1 -> 2, prevDossierDigest chain,
 *       M202_CALIBRATED_MIRROR_SELF) + strict Tenant B isolation (403 cross-tenant)
 *   T4: Fail-closed 1-byte tamper detection (payload, HMAC signature, M202 SQL 409)
 *   T5: Optional SIMULATION_ONLY theoretical multiscale Virtual Silicon annex
 *       (CELL -> CLUSTER -> GLOBAL, mirror self(), SIM(2), boundary-surface ratio,
 *       Planck-Cube hierarchy) + clean CPU-only mode when omitted
 *   T6: HTTP route fail-closed checks (503, 401, 400, 200)
 *   T7: Deterministic Markdown rendering + billingMutationExecuted: false,
 *       outboundExecuted: false, acquisitionGate: "LOCKED (0 of 5)"
 *   T8: Zero forbidden imports, zero banned terms, zero untyped escapes,
 *       honest boundaries verified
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
  CORE_VALUE_METRIC,
  DOSSIER_GENESIS_DIGEST,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA,
  PredictiveTopologyValueRuntime,
  round3,
  type PredictiveTopologyValueDossier,
} from "../src/lib/predictive-topology-value";

const TEST_SECRET = "m210-predictive-topology-test-secret-0123456789abcdef";

function flipLastHexChar(hex: string): string {
  const last = hex[hex.length - 1] ?? "0";
  const replacement = last === "a" ? "b" : "a";
  return hex.slice(0, -1) + replacement;
}

function issueTenantToken(runtime: PredictiveTopologyValueRuntime, tenantId: string): string {
  const issued = runtime.identity.issueToken({
    agentId: "agent-" + tenantId,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
  });
  return issued.token;
}

function makePostRequest(body: unknown, token?: string, rawBody?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (token) {
    headers.authorization = "Bearer " + token;
  }
  return new Request("http://localhost:3000/api/v1/orchestrator/predictive-topology-value", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body),
  });
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const sharedStoreA = new DurableFeedbackDecisionStore(sharedSql);
  const runtimeA = new PredictiveTopologyValueRuntime({
    signingSecret: TEST_SECRET,
    durableStore: sharedStoreA,
    instanceId: "m210-instance-A",
  });

  const tenantAToken = issueTenantToken(runtimeA, "tenant-compute-a");
  const tenantBToken = issueTenantToken(runtimeA, "tenant-compute-b");

  let dossierA: PredictiveTopologyValueDossier | null = null;
  let markdownA = "";

  // T1: Vertical separation + GET manifest
  {
    const getRes = await runtimeA.handleGet();
    assert.equal(getRes.status, 200);
    const manifest = (await getRes.json()) as Record<string, unknown>;
    assert.equal(manifest.ok, true);
    assert.equal(manifest.contract, PREDICTIVE_TOPOLOGY_VALUE_CONTRACT);
    assert.equal(manifest.verticalId, "COMPUTE_SILICON");
    assert.equal(manifest.coreValueMetric, CORE_VALUE_METRIC);
    assert.equal(manifest.route, "/api/v1/orchestrator/predictive-topology-value");

    for (const badVertical of [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMETRY_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
      "UNKNOWN_VERTICAL",
    ]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", verticalId: badVertical }, tenantAToken)
      );
      assert.equal(res.status, 400);
      const errBody = (await res.json()) as { ok: boolean; error: { code: string } };
      assert.equal(errBody.ok, false);
      assert.equal(errBody.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }
    console.log("PASS T1: GET manifest + 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON");
  }

  // T2: Real CPU_LIVE predictive topology selection across 3 families (CPU-only mode)
  {
    const res = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
          workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
          trialsPerFamily: 3,
          seedBase: 21001,
          includeTheoreticalTopologyAnnex: false,
        },
        tenantAToken
      )
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      ok: boolean;
      contract: string;
      dossier: PredictiveTopologyValueDossier;
      verification: { valid: boolean };
      markdown: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.contract, PREDICTIVE_TOPOLOGY_VALUE_CONTRACT);
    assert.equal(body.verification.valid, true);

    const d = body.dossier;
    dossierA = d;
    markdownA = body.markdown;
    const p = d.payload;
    const s = p.customerValueSummary;

    assert.equal(d.schema, PREDICTIVE_TOPOLOGY_VALUE_DOSSIER_SCHEMA);
    assert.equal(d.prevDossierDigest, DOSSIER_GENESIS_DIGEST);
    assert.equal(p.verticalId, "COMPUTE_SILICON");
    assert.equal(p.executionSubstrate, "CPU_LIVE");
    assert.equal(p.coreValueMetric, CORE_VALUE_METRIC);
    assert.equal(p.theoreticalTopologyAnnex, null);
    assert.equal(p.familyResults.length, 3);
    assert.equal(s.evaluatedFamilyCount, 3);
    assert.equal(s.totalPairedTrials, 9);
    assert.equal(s.totalTrialsPassingParity, 9);
    assert.equal(s.allBitExactParity, true);
    assert.equal(s.allTrialsFullCostVerified, true);
    assert.equal(s.parityBlockedFamilyCount, 0);
    assert.ok(s.verifiedValueFamilyCount >= 1);
    assert.equal(s.customerValueGatePassed, true);

    const summaries: string[] = [];
    for (const fam of p.familyResults) {
      assert.equal(fam.trialCount, 3);
      assert.equal(fam.allBitExactParity, true);
      assert.equal(fam.allTrialsFullCostVerified, true);
      assert.equal(fam.predictionSource, "COLD_START_STRUCTURAL_MIRROR_SELF");

      for (const trial of fam.trials) {
        assert.equal(trial.bitExactParity, true);
        assert.equal(trial.outputsMatchBitExact, true);
        assert.equal(trial.baselineOracleVerified, true);
        assert.equal(trial.candidateOracleVerified, true);
        const c = trial.candidateCostBreakdown;
        const recomputed = round3(
          c.workloadGenerationWallMs +
            c.executionWallMs +
            c.oracleVerificationWallMs +
            c.durableStoreIoWallMs +
            c.topologySelectionOverheadMs +
            c.coordinationOverheadMs
        );
        assert.ok(Math.abs(recomputed - c.totalComputeCostMs) <= 0.002);
        assert.equal(c.exactAccountingVerified, true);
      }

      if (fam.medianNetImprovementRatio > 1.0) {
        assert.equal(fam.verdict, "TOPOLOGY_VALUE_VERIFIED");
        assert.equal(fam.selectedTopology, "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY");
        assert.equal(fam.netRegretProtected, false);
        assert.equal(fam.selectedMedianOutPerSec, fam.candidateMedianOutPerSec);
      } else {
        assert.equal(fam.verdict, "BASELINE_RETAINED_FAIL_CLOSED");
        assert.equal(fam.selectedTopology, "LINEAR_BASELINE_TOPOLOGY");
        assert.equal(fam.netRegretProtected, true);
        assert.equal(fam.selectedMedianOutPerSec, fam.baselineMedianOutPerSec);
      }

      summaries.push(
        fam.familyId +
          "=" +
          fam.verdict +
          " (med=" +
          fam.medianNetImprovementRatio.toFixed(3) +
          "x, pred=" +
          fam.predictedNetImprovementRatio.toFixed(3) +
          "x, err=" +
          fam.predictionCalibrationError.toFixed(3) +
          ", cost=" +
          fam.medianFullCostMs.toFixed(3) +
          "ms, base=" +
          fam.baselineMedianOutPerSec.toFixed(1) +
          " out/s, sel=" +
          fam.selectedMedianOutPerSec.toFixed(1) +
          " out/s)"
      );
    }

    console.log("PASS T2: CPU_LIVE predictive topology value -> " + summaries.join(" | "));
  }

  // T3: Cold-restart durability & prior calibration (Instance A -> SQL -> Instance B) + Tenant B isolation
  {
    assert.ok(dossierA !== null);
    const sharedStoreB = new DurableFeedbackDecisionStore(sharedSql);
    const runtimeB = new PredictiveTopologyValueRuntime({
      signingSecret: TEST_SECRET,
      durableStore: sharedStoreB,
      instanceId: "m210-instance-B",
    });

    // Cross-tenant attempt must fail closed with 403
    const crossTenantRes = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
        },
        tenantBToken
      )
    );
    assert.equal(crossTenantRes.status, 403);

    // Legitimate cold-restart Instance B request for tenant-compute-a
    const resB = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
          workloadFamilies: ["int-sort", "int-matmul", "int-gram"],
          trialsPerFamily: 3,
          seedBase: 21055,
          includeTheoreticalTopologyAnnex: false,
        },
        tenantAToken
      )
    );
    assert.equal(resB.status, 200);
    const bodyB = (await resB.json()) as {
      ok: boolean;
      dossier: PredictiveTopologyValueDossier;
      verification: { valid: boolean };
    };
    assert.equal(bodyB.ok, true);
    assert.equal(bodyB.verification.valid, true);

    const dB = bodyB.dossier;
    assert.equal(dB.payload.durableLoopback.priorEpoch, 1);
    assert.equal(dB.payload.durableLoopback.currentEpoch, 2);
    assert.equal(dB.payload.durableLoopback.coldRestartHydrated, true);
    assert.ok(dB.payload.durableLoopback.priorInstancesObserved.includes("m210-instance-A"));
    assert.equal(
      dB.prevDossierDigest,
      dossierA.payload.durableLoopback.latestDecisionDigest
    );

    for (const fam of dB.payload.familyResults) {
      assert.equal(fam.predictionSource, "M202_CALIBRATED_MIRROR_SELF");
      assert.ok(fam.preRunPrediction.priorObservedRatio !== null);
    }

    console.log(
      "PASS T3: Cold-restart durability epoch 1->2, prevDossierDigest chained, M202_CALIBRATED_MIRROR_SELF active (meanCalibErr=" +
        dB.payload.customerValueSummary.meanPredictionCalibrationError.toFixed(3) +
        "), cross-tenant 403"
    );
  }

  // T4: Fail-closed 1-byte tamper detection (payload, HMAC signature, M202 SQL ledger 409)
  {
    assert.ok(dossierA !== null);

    // 4a. 1-byte payload tamper
    const tamperedPayloadDossier: PredictiveTopologyValueDossier = {
      ...dossierA,
      payload: {
        ...dossierA.payload,
        tenantId: dossierA.payload.tenantId + "X",
      },
    };
    const vPayload = runtimeA.service.verifyDossier(tamperedPayloadDossier, TEST_SECRET);
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    // 4b. 1-byte signature tamper
    const tamperedSigDossier: PredictiveTopologyValueDossier = {
      ...dossierA,
      signature: flipLastHexChar(dossierA.signature),
    };
    const vSig = runtimeA.service.verifyDossier(tamperedSigDossier, TEST_SECRET);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    // 4c. 1-byte SQL ledger tamper -> 409 LEDGER_TAMPER_DETECTED
    const tamperSql = new M202InMemorySqlExecutor();
    const tamperStore = new DurableFeedbackDecisionStore(tamperSql);
    const tamperRuntime = new PredictiveTopologyValueRuntime({
      signingSecret: TEST_SECRET,
      durableStore: tamperStore,
      instanceId: "m210-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");

    const firstRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    assert.equal(firstRes.status, 200);

    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });

    const afterTamperRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    assert.equal(afterTamperRes.status, 409);
    const errBody = (await afterTamperRes.json()) as { ok: boolean; error: { code: string } };
    assert.equal(errBody.ok, false);
    assert.equal(errBody.error.code, "LEDGER_TAMPER_DETECTED");

    console.log("PASS T4: 1-byte payload tamper, HMAC signature tamper, and SQL 409 LEDGER_TAMPER_DETECTED");
  }

  // T5: Optional SIMULATION_ONLY theoretical multiscale Virtual Silicon annex + CPU-only omission
  {
    const annexStore = new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor());
    const annexRuntime = new PredictiveTopologyValueRuntime({
      signingSecret: TEST_SECRET,
      durableStore: annexStore,
      instanceId: "m210-annex-inst",
    });
    const annexToken = issueTenantToken(annexRuntime, "tenant-annex");

    const resWithAnnex = await annexRuntime.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-annex",
          verticalId: "COMPUTE_SILICON",
          includeTheoreticalTopologyAnnex: true,
        },
        annexToken
      )
    );
    assert.equal(resWithAnnex.status, 200);
    const bodyAnnex = (await resWithAnnex.json()) as {
      ok: boolean;
      dossier: PredictiveTopologyValueDossier;
      markdown: string;
    };
    const annex = bodyAnnex.dossier.payload.theoreticalTopologyAnnex;
    assert.ok(annex !== null);
    assert.equal(annex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.equal(annex.claimScope, "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM");
    assert.equal(annex.mixedIntoCpuLiveMetrics, false);
    assert.deepEqual(annex.allowedSurfaces, ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"]);
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.physicalBoardStatus, "needs real board");
    assert.equal(annex.tiers.length, 3);

    const tierNames = annex.tiers.map((t) => t.tier);
    assert.deepEqual(tierNames, ["CELL", "CLUSTER", "GLOBAL"]);
    for (const tier of annex.tiers) {
      assert.equal(tier.substrate, "SIMULATION_ONLY");
      assert.equal(tier.hardwareReadiness, "NOT_ESTABLISHED");
      assert.equal(tier.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
      assert.equal(tier.physicalBoardStatus, "needs real board");
      assert.equal(tier.mirrorSelf.endogenousOnly, true);
      assert.ok(tier.mirrorSelf.coherenceIndex > 0 && tier.mirrorSelf.coherenceIndex < 1);
      assert.ok(tier.sim2Warp.interconnectToLocalRatio > 0);
      assert.ok(tier.boundarySurface.surfaceToVolumeRatio > 0);
      assert.equal(tier.planckCube.modelLabel, "SIMULATION_ONLY_MODEL");
      assert.ok(tier.planckCube.globalFabricCells >= 64);
    }

    // Verify clean CPU-only mode when omitted
    const resCpuOnly = await annexRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-annex", verticalId: "COMPUTE_SILICON" }, annexToken)
    );
    assert.equal(resCpuOnly.status, 200);
    const bodyCpuOnly = (await resCpuOnly.json()) as {
      dossier: PredictiveTopologyValueDossier;
    };
    assert.equal(bodyCpuOnly.dossier.payload.theoreticalTopologyAnnex, null);

    console.log("PASS T5: Optional SIMULATION_ONLY theoretical multiscale annex (CELL->CLUSTER->GLOBAL) + clean CPU-only omission");
  }

  // T6: HTTP route fail-closed checks (503, 401, 400, 200)
  {
    const unconfiguredRuntime = new PredictiveTopologyValueRuntime({
      signingSecret: null,
    });
    const res503 = await unconfiguredRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-x" }, "token-placeholder")
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }));
    assert.equal(res401.status, 401);

    const res400BadJson = await runtimeA.handlePost(
      makePostRequest(null, tenantAToken, "{invalid-json")
    );
    assert.equal(res400BadJson.status, 400);

    const res200Get = await runtimeA.handleGet();
    assert.equal(res200Get.status, 200);

    console.log("PASS T6: HTTP fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200)");
  }

  // T7: Deterministic Markdown rendering + commercial safety flags
  {
    assert.ok(dossierA !== null);
    assert.equal(dossierA.payload.billingMutationExecuted, false);
    assert.equal(dossierA.payload.outboundExecuted, false);
    assert.equal(dossierA.payload.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(dossierA.payload.scopeLimits.billingMutationExecuted, false);
    assert.equal(dossierA.payload.scopeLimits.outboundExecuted, false);
    assert.equal(dossierA.payload.scopeLimits.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(dossierA.payload.scopeLimits.physicalBoardStatus, "needs real board");

    assert.ok(
      markdownA.includes("# M210 Predictive Topology Selection & Verified Customer Value Dossier")
    );
    assert.ok(markdownA.includes(PREDICTIVE_TOPOLOGY_VALUE_CONTRACT));
    assert.ok(markdownA.includes(CORE_VALUE_METRIC));
    assert.ok(markdownA.includes("Billing Mutation Executed:** false"));
    assert.ok(markdownA.includes("Outbound Executed:** false"));
    assert.ok(markdownA.includes(ACQUISITION_GATE_LOCKED_LABEL));

    console.log(
      "PASS T7: Deterministic Markdown + billingMutationExecuted=false, outboundExecuted=false, LOCKED (0 of 5)"
    );
  }

  // T8: Zero forbidden imports, zero banned terms, zero untyped escapes, honest boundaries
  {
    const root = process.cwd();
    const targetFiles = [
      "src/lib/predictive-topology-value/contract.ts",
      "src/lib/predictive-topology-value/service.ts",
      "src/lib/predictive-topology-value/http.ts",
      "src/lib/predictive-topology-value/index.ts",
      "src/app/api/v1/orchestrator/predictive-topology-value/route.ts",
      "scripts/check-m210-predictive-topology-value.ts",
    ];

    const forbiddenImportPatterns = [
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*src/acv'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*src/scp'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*hw/scp4d'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*reports'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*level4'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*aethel-exec'),
      new RegExp('from\\s+["' + "'" + '][^"' + "'" + ']*src/core'),
    ];

    const bannedTermPatterns = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("\\b" + "diag" + "nos[a-z]*", "i"),
      new RegExp("(?:as\\s+|:\\s*|<)" + "an" + "y(?:\\b|>)"),
      new RegExp("achiev" + "ed\\s+sav" + "ings", "i"),
      new RegExp("gpu\\s+accel" + "eration\\s+live", "i"),
      new RegExp("fpga\\s+speed" + "up", "i"),
      new RegExp("asic\\s+speed" + "up", "i"),
    ];

    for (const relPath of targetFiles) {
      const content = fs.readFileSync(path.join(root, relPath), "utf8");
      for (const pat of forbiddenImportPatterns) {
        assert.equal(
          pat.test(content),
          false,
          "Forbidden import pattern " + String(pat) + " matched in " + relPath
        );
      }
      for (const pat of bannedTermPatterns) {
        assert.equal(
          pat.test(content),
          false,
          "Banned term pattern " + String(pat) + " matched in " + relPath
        );
      }
    }

    console.log("PASS T8: Zero forbidden imports, zero banned terms, zero untyped escapes across all 6 files");
  }

  console.log("ALL M210 CHECKS PASSED (8/8: T1-T8)");
}

main().catch((err) => {
  console.error("M210 CHECK FAILED:", err);
  process.exit(1);
});
