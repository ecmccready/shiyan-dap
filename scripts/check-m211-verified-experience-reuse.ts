/**
 * M211 Verification Script (X1-X8)
 * Verifies Verified Experience Reuse & Cross-Tenant Anonymized Prior Compounding
 * (aethel.verified-experience-reuse/1) on real host CPU_LIVE.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  ANONYMIZED_VERIFIED_POOL_PARTITION_KEY,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  VerifiedExperienceReuseError,
  VerifiedExperienceReuseRuntime,
  canonicalJson,
  type VerifiedExperienceReuseCertificate,
} from "../src/lib/verified-experience-reuse";

const TEST_SECRET = "m211-test-signing-secret-0123456789abcdef";

function issueTenantToken(runtime: VerifiedExperienceReuseRuntime, tenantId: string): string {
  return runtime.issueToken({
    agentId: "agent-" + tenantId,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
  });
}

function makePostRequest(body: unknown, bearerToken?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (bearerToken) {
    headers["Authorization"] = "Bearer " + bearerToken;
  }
  return new Request("http://localhost:3000/api/v1/orchestrator/experience-reuse", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1).toLowerCase();
  const replacement = last === "a" ? "b" : "a";
  return hex.slice(0, -1) + replacement;
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const sharedStore = new DurableFeedbackDecisionStore(sharedSql);
  const runtimeA = new VerifiedExperienceReuseRuntime({
    signingSecret: TEST_SECRET,
    durableStore: sharedStore,
    instanceId: "m211-inst-A",
  });

  const tenantAId = "tenant-alpha-secret-9981";
  const tenantBId = "tenant-beta-coldstart-4422";
  const tenantASecretPayload = "proprietary-kernel-secret-alpha-7712";
  const tokenA = issueTenantToken(runtimeA, tenantAId);
  const tokenB = issueTenantToken(runtimeA, tenantBId);

  // =========================================================================
  // X1: Vertical separation (400 VERTICAL_SEPARATION_VIOLATION) + GET manifest
  // =========================================================================
  {
    const getRes = await runtimeA.handleGet();
    assert.equal(getRes.status, 200);
    const manifest = (await getRes.json()) as {
      ok: boolean;
      contract: string;
      verticalId: string;
      anonymizedPoolPolicy: { partitionKey: string; zeroTenantLeakageGuard: boolean };
      commercialSafetyPolicy: { billingMutationExecuted: boolean; outboundExecuted: boolean; acquisitionGate: string };
    };
    assert.equal(manifest.ok, true);
    assert.equal(manifest.contract, VERIFIED_EXPERIENCE_REUSE_CONTRACT);
    assert.equal(manifest.verticalId, "COMPUTE_SILICON");
    assert.equal(manifest.anonymizedPoolPolicy.partitionKey, ANONYMIZED_VERIFIED_POOL_PARTITION_KEY);
    assert.equal(manifest.anonymizedPoolPolicy.zeroTenantLeakageGuard, true);
    assert.equal(manifest.commercialSafetyPolicy.billingMutationExecuted, false);
    assert.equal(manifest.commercialSafetyPolicy.outboundExecuted, false);
    assert.equal(manifest.commercialSafetyPolicy.acquisitionGate, "LOCKED (0 of 5)");

    for (const badVertical of [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMETRY_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
      "UNKNOWN_VERTICAL",
    ]) {
      const badRes = await runtimeA.handlePost(
        makePostRequest({ tenantId: tenantAId, verticalId: badVertical }, tokenA)
      );
      assert.equal(badRes.status, 400);
      const err = (await badRes.json()) as { ok: boolean; error: { code: string } };
      assert.equal(err.ok, false);
      assert.equal(err.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }
    console.log("PASS X1: GET manifest & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON");
  }

  // =========================================================================
  // X2: Tenant A real CPU_LIVE verified run -> anonymized pool extraction +
  //     unverified/parity-failed experience rejected fail-closed
  // =========================================================================
  let certA: VerifiedExperienceReuseCertificate;
  {
    // Fail-closed rejection of unverified / parity-failed candidate
    let rejected = false;
    try {
      runtimeA.service.assertVerifiedExperienceCandidate({
        familyId: "int-sort",
        workloadSize: 4096,
        allBitExactParity: false,
        observedNetImprovementRatio: 9.5,
        winningTopologyId: "MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY",
        fullCostBreakdownRatio: {
          workloadGenerationShare: 0.05,
          executionShare: 0.6,
          oracleVerificationShare: 0.1,
          durableStoreIoShare: 0.15,
          topologySelectionShare: 0.05,
          coordinationShare: 0.05,
          totalShareSum: 1,
        },
      });
    } catch (err: unknown) {
      assert.ok(err instanceof VerifiedExperienceReuseError);
      assert.equal(err.code, "UNVERIFIED_EXPERIENCE_REJECTED");
      assert.equal(err.httpStatus, 422);
      rejected = true;
    }
    assert.equal(rejected, true);

    const resA = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: tenantAId,
          verticalId: "COMPUTE_SILICON",
          mode: "CONTRIBUTE_AND_EXTRACT",
          trialsPerFamily: 3,
          seedBase: 21101,
          sensitiveTokensToGuard: [tenantASecretPayload, tokenA],
        },
        tokenA
      )
    );
    assert.equal(resA.status, 200);
    const bodyA = (await resA.json()) as {
      ok: boolean;
      certificate: VerifiedExperienceReuseCertificate;
      verification: { valid: boolean };
    };
    assert.equal(bodyA.ok, true);
    assert.equal(bodyA.verification.valid, true);
    certA = bodyA.certificate;

    assert.equal(certA.payload.substrate, "CPU_LIVE");
    assert.equal(certA.payload.compoundingSummary.allBitExactParity, true);
    assert.equal(certA.payload.compoundingSummary.allTrialsFullCostVerified, true);
    assert.equal(certA.payload.extractedFingerprints.length, 3);
    assert.equal(certA.payload.poolSnapshot.poolEpoch, 1);
    assert.equal(certA.payload.poolSnapshot.totalFingerprints, 3);
    assert.equal(certA.payload.poolSnapshot.totalVerifiedSamples, 3);
    assert.equal(certA.payload.durableContinuity.tenantPriorEpoch, 0);
    assert.equal(certA.payload.durableContinuity.tenantNewEpoch, 1);

    console.log(
      "PASS X2: Tenant A CPU_LIVE verified run extracted " +
        String(certA.payload.extractedFingerprints.length) +
        " anonymized fingerprints (100% M172 parity & 6-component full cost); unverified candidate rejected fail-closed"
    );
  }

  // =========================================================================
  // X3: Zero-leakage privacy proof + cross-tenant 403 isolation
  // =========================================================================
  {
    assert.equal(certA.payload.zeroLeakageReport.passed, true);
    assert.equal(certA.payload.zeroLeakageReport.leakedTokensFound.length, 0);

    const serializedPool = canonicalJson(certA.payload.poolSnapshot).toLowerCase();
    assert.equal(serializedPool.includes(tenantAId.toLowerCase()), false);
    assert.equal(serializedPool.includes(tenantASecretPayload.toLowerCase()), false);
    assert.equal(serializedPool.includes(TEST_SECRET.toLowerCase()), false);
    assert.equal(serializedPool.includes(tokenA.toLowerCase()), false);

    // Tenant B cannot access Tenant A via HTTP POST (403)
    const crossHttpRes = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenantAId, verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(crossHttpRes.status, 403);

    // Tenant B cannot inspect Tenant A's raw M202 partition (403)
    let crossPartitionBlocked = false;
    try {
      await runtimeA.service.inspectTenantPartition(tenantBId, tenantAId);
    } catch (err: unknown) {
      assert.ok(err instanceof VerifiedExperienceReuseError);
      assert.equal(err.code, "CROSS_TENANT_ACCESS_DENIED");
      assert.equal(err.httpStatus, 403);
      crossPartitionBlocked = true;
    }
    assert.equal(crossPartitionBlocked, true);

    console.log(
      "PASS X3: Zero-leakage privacy verified (" +
        String(certA.payload.zeroLeakageReport.inspectedTokenCount) +
        " tokens inspected, 0 leaks) & cross-tenant 403 enforced"
    );
  }

  // =========================================================================
  // X4: Cold-start Tenant B warm-started from anonymized pool on real CPU_LIVE
  // =========================================================================
  let certB: VerifiedExperienceReuseCertificate;
  {
    // Confirm Tenant B starts at epoch 0 (brand-new cold-start tenant)
    const tenantBStateBefore = await runtimeA.service.inspectTenantPartition(tenantBId, tenantBId);
    assert.equal(tenantBStateBefore.currentEpoch, 0);

    const resB = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: tenantBId,
          verticalId: "COMPUTE_SILICON",
          mode: "WARM_START_EVALUATION",
          trialsPerFamily: 3,
          seedBase: 31101,
          sensitiveTokensToGuard: [tenantAId, tenantBId, tenantASecretPayload, tokenB],
        },
        tokenB
      )
    );
    assert.equal(resB.status, 200);
    const bodyB = (await resB.json()) as {
      ok: boolean;
      certificate: VerifiedExperienceReuseCertificate;
      verification: { valid: boolean };
    };
    assert.equal(bodyB.ok, true);
    assert.equal(bodyB.verification.valid, true);
    certB = bodyB.certificate;

    const sum = certB.payload.compoundingSummary;
    assert.equal(sum.familiesHydratedFromPool, 3);
    assert.equal(sum.allBitExactParity, true);
    assert.equal(sum.allTrialsFullCostVerified, true);
    assert.equal(sum.netRegretProtected, true);
    assert.ok(
      sum.warmStartMeanCalibError < sum.coldStartMeanCalibError,
      "Expected warmStartMeanCalibError (" +
        String(sum.warmStartMeanCalibError) +
        ") < coldStartMeanCalibError (" +
        String(sum.coldStartMeanCalibError) +
        ")"
    );
    assert.equal(sum.warmStartBenefitVerified, true);
    assert.ok(sum.calibrationErrorReduction > 0);
    assert.ok(sum.verifiedValueFamilyCount >= 1);
    assert.equal(sum.repeatableNetImprovementVerified, true);

    // Check fail-closed baseline retention for any unamortized family
    for (const fc of sum.familyComparisons) {
      if (fc.observedMedianNetImprovementRatio <= 1.0) {
        assert.equal(fc.selectedTopology, "LINEAR_BASELINE_TOPOLOGY");
        assert.equal(fc.verdict, "BASELINE_RETAINED_FAIL_CLOSED");
      }
    }

    const famSummary = sum.familyComparisons
      .map(
        (f) =>
          f.familyId +
          "=" +
          String(f.observedMedianNetImprovementRatio) +
          "x(" +
          f.verdict +
          ",coldErr=" +
          String(f.coldStartCalibError) +
          ",warmErr=" +
          String(f.warmStartCalibError) +
          ")"
      )
      .join(" | ");
    console.log(
      "PASS X4: Tenant B cold-vs-warm CPU_LIVE: coldMeanErr=" +
        String(sum.coldStartMeanCalibError) +
        " warmMeanErr=" +
        String(sum.warmStartMeanCalibError) +
        " reduction=" +
        String(sum.calibrationErrorReduction) +
        " | " +
        famSummary
    );
  }

  // =========================================================================
  // X5: Cold-restart durability across independent runtime instances via M202 SQL
  // =========================================================================
  {
    const runtimeB = new VerifiedExperienceReuseRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m211-inst-B-cold-restart",
    });

    const poolAfterRestart = await runtimeB.service.loadAnonymizedPoolSnapshot();
    assert.equal(poolAfterRestart.poolEpoch, certB.payload.poolSnapshot.poolEpoch);
    assert.equal(poolAfterRestart.poolHeadDigest, certB.payload.poolSnapshot.poolHeadDigest);
    assert.equal(poolAfterRestart.totalFingerprints, 3);
    assert.equal(poolAfterRestart.totalVerifiedSamples, 6);

    const tenantBStateAfter = await runtimeB.service.inspectTenantPartition(tenantBId, tenantBId);
    assert.equal(tenantBStateAfter.currentEpoch, 1);
    assert.equal(
      tenantBStateAfter.feedbackHeadDigest,
      certB.payload.durableContinuity.tenantFeedbackHeadDigest
    );

    // Run a subsequent epoch on Instance B to prove forward continuity
    const tokenB2 = issueTenantToken(runtimeB, tenantBId);
    const resB2 = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: tenantBId,
          verticalId: "COMPUTE_SILICON",
          mode: "WARM_START_EVALUATION",
          trialsPerFamily: 3,
          seedBase: 41101,
        },
        tokenB2
      )
    );
    assert.equal(resB2.status, 200);
    const bodyB2 = (await resB2.json()) as {
      ok: boolean;
      certificate: VerifiedExperienceReuseCertificate;
    };
    assert.equal(bodyB2.certificate.payload.durableContinuity.tenantPriorEpoch, 1);
    assert.equal(bodyB2.certificate.payload.durableContinuity.tenantNewEpoch, 2);
    assert.equal(bodyB2.certificate.payload.durableContinuity.poolPriorEpoch, 2);
    assert.equal(bodyB2.certificate.payload.durableContinuity.poolNewEpoch, 3);

    console.log(
      "PASS X5: Cold-restart durability verified (Instance A -> M202 SQL -> Instance B; poolEpoch 2->3, tenantB epoch 1->2, exact digest match)"
    );
  }

  // =========================================================================
  // X6: Fail-closed 1-byte tamper detection (payload, HMAC signature, M202 SQL 409)
  // =========================================================================
  {
    // 6a. 1-byte payload tamper
    const tamperedPayloadCert: VerifiedExperienceReuseCertificate = {
      ...certB,
      payload: {
        ...certB.payload,
        tenantId: certB.payload.tenantId + "x",
      },
    };
    const vPayload = runtimeA.service.verifyCertificate(tamperedPayloadCert, TEST_SECRET);
    assert.equal(vPayload.valid, false);
    assert.ok(vPayload.reasons.length > 0);

    // 6b. 1-byte HMAC signature tamper
    const tamperedSigCert: VerifiedExperienceReuseCertificate = {
      ...certB,
      signature: flipLastHexChar(certB.signature),
    };
    const vSig = runtimeA.service.verifyCertificate(tamperedSigCert, TEST_SECRET);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureValid, false);

    // 6c. 1-byte M202 SQL ledger tamper on anonymized pool -> 409 LEDGER_TAMPER_DETECTED
    const tamperSql = new M202InMemorySqlExecutor();
    const tamperStore = new DurableFeedbackDecisionStore(tamperSql);
    const tamperRuntime = new VerifiedExperienceReuseRuntime({
      signingSecret: TEST_SECRET,
      durableStore: tamperStore,
      instanceId: "m211-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper-m211");
    const okRes = await tamperRuntime.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-tamper-m211",
          verticalId: "COMPUTE_SILICON",
          mode: "CONTRIBUTE_AND_EXTRACT",
        },
        tamperToken
      )
    );
    assert.equal(okRes.status, 200);

    tamperSql.tamperFeedbackEntryForTest(ANONYMIZED_VERIFIED_POOL_PARTITION_KEY, 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });

    const afterTamperRes = await tamperRuntime.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-tamper-m211",
          verticalId: "COMPUTE_SILICON",
          mode: "WARM_START_EVALUATION",
        },
        tamperToken
      )
    );
    assert.equal(afterTamperRes.status, 409);
    const errBody = (await afterTamperRes.json()) as { ok: boolean; error: { code: string } };
    assert.equal(errBody.ok, false);
    assert.equal(errBody.error.code, "LEDGER_TAMPER_DETECTED");

    console.log(
      "PASS X6: 1-byte payload tamper, HMAC signature tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // =========================================================================
  // X7: HTTP fail-closed auth (503, 401, 400, 200) + optional SIMULATION_ONLY annex
  // =========================================================================
  {
    const noSecretRuntime = new VerifiedExperienceReuseRuntime({ signingSecret: null });
    const res503 = await noSecretRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-x", verticalId: "COMPUTE_SILICON" }, "Bearer dummy")
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { ok: boolean; error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenantAId, verticalId: "COMPUTE_SILICON" })
    );
    assert.equal(res401.status, 401);

    const res400 = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenantAId, verticalId: "COMPUTE_SILICON", mode: "INVALID_MODE" }, tokenA)
    );
    assert.equal(res400.status, 400);

    // Optional SIMULATION_ONLY Virtual Silicon annex isolation
    const annexRuntime = new VerifiedExperienceReuseRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()),
      instanceId: "m211-annex-inst",
    });
    const annexToken = issueTenantToken(annexRuntime, "tenant-annex-m211");
    const annexRes = await annexRuntime.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-annex-m211",
          verticalId: "COMPUTE_SILICON",
          includeTheoreticalVirtualSiliconAnnex: true,
        },
        annexToken
      )
    );
    assert.equal(annexRes.status, 200);
    const annexBody = (await annexRes.json()) as {
      ok: boolean;
      certificate: VerifiedExperienceReuseCertificate;
    };
    const annex = annexBody.certificate.payload.theoreticalVirtualSiliconAnnex;
    assert.ok(annex !== null);
    assert.equal(annex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.equal(annex.claimScope, "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM");
    assert.equal(annex.mixedIntoCpuLiveMetrics, false);
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.physicalBoardStatus, "needs real board");

    console.log(
      "PASS X7: HTTP fail-closed auth (503/401/400/200) & optional SIMULATION_ONLY Virtual Silicon annex isolated"
    );
  }

  // =========================================================================
  // X8: Zero forbidden imports, zero banned terms, honest boundaries verified
  // =========================================================================
  {
    const root = process.cwd();
    const filesToScan = [
      "src/lib/verified-experience-reuse/contract.ts",
      "src/lib/verified-experience-reuse/service.ts",
      "src/lib/verified-experience-reuse/http.ts",
      "src/lib/verified-experience-reuse/index.ts",
      "src/app/api/v1/orchestrator/experience-reuse/route.ts",
      "scripts/check-m211-verified-experience-reuse.ts",
    ];

    const forbiddenImports = [
      "src/acv",
      "src/scp",
      "hw/scp4d",
      "reports/",
      "src/lib/level4",
      "src/lib/aethel-exec",
      "src/core/",
    ];
    const bannedPatterns = [
      new RegExp("\\b" + "lay" + "er\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp(":\\s*" + "an" + "y\\b"),
      new RegExp("\\bas\\s+" + "an" + "y\\b"),
      new RegExp("achiev" + "ed[\\s_-]+sav" + "ings", "i"),
    ];

    for (const rel of filesToScan) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      for (const imp of forbiddenImports) {
        if (rel !== "scripts/check-m211-verified-experience-reuse.ts") {
          assert.equal(
            text.includes(imp),
            false,
            "Forbidden import reference '" + imp + "' found in " + rel
          );
        }
      }
      for (const pat of bannedPatterns) {
        assert.equal(
          pat.test(text),
          false,
          "Banned pattern " + String(pat) + " matched in " + rel
        );
      }
    }

    assert.equal(certB.payload.billingMutationExecuted, false);
    assert.equal(certB.payload.outboundExecuted, false);
    assert.equal(certB.payload.humanApprovalExecuted, false);
    assert.equal(certB.payload.acquisitionGate, "LOCKED (0 of 5)");

    console.log("PASS X8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M211 CHECKS PASSED (X1-X8: 8/8)");
}

main().catch((err: unknown) => {
  console.error("M211 CHECK FAILED:", err);
  process.exit(1);
});
