/**
 * M212 Verification Gate (F1-F8):
 * Closed-Loop Compute-to-Foundry-to-Design-Network Flywheel
 * Contract: aethel.compute-foundry-design-flywheel/1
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
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  ComputeFoundryDesignFlywheelRuntime,
  DESIGN_GENESIS_DIGEST,
  FLYWHEEL_GENESIS_DIGEST,
  renderFlywheelMarkdown,
  type ComputeFoundryDesignFlywheelRecord,
  type FlywheelVerificationResult,
} from "../src/lib/compute-foundry-design-flywheel";

const TEST_SECRET = "m212-flywheel-test-secret-0123456789abcdef";

function issueTenantToken(
  runtime: ComputeFoundryDesignFlywheelRuntime,
  tenantId: string
): string {
  const issued = runtime.identity.issueToken({
    agentId: "agent-" + tenantId,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 3600,
  });
  return issued.token;
}

function makePostRequest(
  body: Record<string, unknown> | null,
  token?: string,
  rawBody?: string
): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = "Bearer " + token;
  }
  return new Request("http://localhost/api/v1/orchestrator/design-flywheel", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  const next = last === "a" ? "b" : "a";
  return hex.slice(0, -1) + next;
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const storeA = new DurableFeedbackDecisionStore(sharedSql);
  const runtimeA = new ComputeFoundryDesignFlywheelRuntime({
    signingSecret: TEST_SECRET,
    durableStore: storeA,
    instanceId: "m212-instance-a",
  });
  const tenantAToken = issueTenantToken(runtimeA, "tenant-compute-a");
  const tenantBToken = issueTenantToken(runtimeA, "tenant-compute-b");

  // F1: Vertical separation (400 VERTICAL_SEPARATION_VIOLATION), invalid license (400), GET manifest
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const manifest = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      verticalId: string;
      pillars: {
        pillar1: { substrate: string };
        pillar2: { substrate: string; evidenceOnly: boolean };
        pillar3: { supportedLicenses: string[] };
      };
    };
    assert.equal(manifest.ok, true);
    assert.equal(manifest.contract, COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT);
    assert.equal(manifest.verticalId, "COMPUTE_SILICON");
    assert.equal(manifest.pillars.pillar1.substrate, "CPU_LIVE");
    assert.equal(manifest.pillars.pillar2.substrate, "SIMULATION_ONLY");
    assert.equal(manifest.pillars.pillar2.evidenceOnly, true);
    assert.deepEqual(manifest.pillars.pillar3.supportedLicenses, [
      "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      "SHIYAN-OPEN-EVAL-1.0",
    ]);

    const resWrongVertical = await runtimeA.handlePost(
      makePostRequest(
        { tenantId: "tenant-compute-a", verticalId: "PHYSICAL_AI_ROBOTICS" },
        tenantAToken
      )
    );
    assert.equal(resWrongVertical.status, 400);
    const wrongVertBody = (await resWrongVertical.json()) as { error: { code: string } };
    assert.equal(wrongVertBody.error.code, "VERTICAL_SEPARATION_VIOLATION");

    const resBadLicense = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
          licenseId: "UNLICENSED-PROPRIETARY-9.9",
        },
        tenantAToken
      )
    );
    assert.equal(resBadLicense.status, 400);
    const badLicBody = (await resBadLicense.json()) as { error: { code: string } };
    assert.equal(badLicBody.error.code, "INVALID_LICENSE_ID");

    console.log("PASS F1: Vertical separation (400), invalid license rejection (400), and GET manifest");
  }

  // F2: End-to-end 3-pillar flywheel run on real host CPU_LIVE (root design publication)
  let rootRecord: ComputeFoundryDesignFlywheelRecord;
  let rootMarkdown: string;
  {
    const resRoot = await runtimeA.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
          licenseId: "SHIYAN-COMMERCIAL-ROYALTY-1.0",
        },
        tenantAToken
      )
    );
    assert.equal(resRoot.status, 200);
    const body = (await resRoot.json()) as {
      ok: boolean;
      contract: string;
      record: ComputeFoundryDesignFlywheelRecord;
      verification: FlywheelVerificationResult;
      markdown: string;
    };
    assert.equal(body.ok, true);
    assert.equal(body.contract, COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT);
    assert.equal(body.verification.valid, true);

    rootRecord = body.record;
    rootMarkdown = body.markdown;
    const p1 = rootRecord.payload.pillar1CpuLive;
    const p2 = rootRecord.payload.pillar2FoundryArena;
    const p3 = rootRecord.payload.pillar3DesignNetwork;

    // Pillar 1 CPU_LIVE checks
    assert.equal(p1.substrate, "CPU_LIVE");
    assert.equal(p1.allBitExactParity, true);
    assert.equal(p1.allTrialsFullCostVerified, true);
    assert.ok(p1.verifiedValueFamilies.length >= 1, "Expected >=1 verified net improvement family on CPU_LIVE");
    assert.ok(p1.bestVerifiedMedianNetRatio > 1.0);

    // Pillar 2 SIMULATION_ONLY Foundry Arena checks
    assert.equal(p2.substrate, "SIMULATION_ONLY");
    assert.equal(p2.evidenceOnly, true);
    assert.equal(p2.sourceCpuLiveDossierDigest, p1.cpuLiveSourceDigest);
    assert.deepEqual(p2.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(p2.candidates.length, 2);
    assert.equal(p2.tierComparisons.length, 3);
    assert.equal(p2.winningTopologyId, "MULTISCALE_LOCALITY_FABRIC_VIRTUAL");
    assert.ok(p2.winningArenaScore > p2.runnerUpArenaScore);

    // Pillar 3 Reusable Design Network root asset checks
    assert.equal(p3.asset.payload.licenseId, "SHIYAN-COMMERCIAL-ROYALTY-1.0");
    assert.equal(p3.asset.payload.commercialReuseAllowed, true);
    assert.equal(p3.asset.payload.parentDesignDigest, DESIGN_GENESIS_DIGEST);
    assert.equal(p3.forkDepth, 0);
    assert.equal(p3.isFork, false);
    assert.equal(p3.lineageValid, true);
    assert.equal(p3.asset.payload.sourceCpuLiveDossierDigest, p1.cpuLiveSourceDigest);
    assert.equal(p3.asset.payload.sourceFoundryEvaluationDigest, p2.foundryEvaluationDigest);
    assert.equal(rootRecord.payload.prevRecordDigest, FLYWHEEL_GENESIS_DIGEST);
    assert.equal(rootRecord.payload.provenanceChain.unbroken, true);

    console.log(
      "PASS F2: End-to-end 3-pillar flywheel (CPU_LIVE best=" +
        String(p1.bestVerifiedFamilyId) +
        " " +
        String(p1.bestVerifiedMedianNetRatio) +
        "x, Foundry winner=" +
        p2.winningTopologyId +
        " score=" +
        String(p2.winningArenaScore) +
        ", rootDesign=" +
        p3.asset.designDigest.slice(0, 12) +
        ")"
    );
  }

  // F3: Cryptographic fork-lineage DAG across cold restart (Instance A -> M202 SQL -> Instance B) + Tenant B isolation (403)
  let forkedRecord: ComputeFoundryDesignFlywheelRecord;
  {
    const storeB = new DurableFeedbackDecisionStore(sharedSql);
    const runtimeB = new ComputeFoundryDesignFlywheelRuntime({
      signingSecret: TEST_SECRET,
      durableStore: storeB,
      instanceId: "m212-instance-b-cold-restart",
    });

    // Cross-tenant attempt using Tenant B token targeting Tenant A -> 403
    const resCrossTenant = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
        },
        tenantBToken
      )
    );
    assert.equal(resCrossTenant.status, 403);

    // Tenant B trying to fork Tenant A's rootDesignDigest -> 400 INVALID_PARENT_DESIGN
    const resCrossParent = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-b",
          verticalId: "COMPUTE_SILICON",
          parentDesignDigest: rootRecord.payload.pillar3DesignNetwork.asset.designDigest,
        },
        tenantBToken
      )
    );
    assert.equal(resCrossParent.status, 400);
    const crossParentBody = (await resCrossParent.json()) as { error: { code: string } };
    assert.equal(crossParentBody.error.code, "INVALID_PARENT_DESIGN");

    // Cold-restarted Instance B forks Tenant A's root design with SHIYAN-OPEN-EVAL-1.0
    const resFork = await runtimeB.handlePost(
      makePostRequest(
        {
          tenantId: "tenant-compute-a",
          verticalId: "COMPUTE_SILICON",
          licenseId: "SHIYAN-OPEN-EVAL-1.0",
          parentDesignDigest: rootRecord.payload.pillar3DesignNetwork.asset.designDigest,
        },
        tenantAToken
      )
    );
    assert.equal(resFork.status, 200);
    const forkBody = (await resFork.json()) as {
      ok: boolean;
      record: ComputeFoundryDesignFlywheelRecord;
      verification: FlywheelVerificationResult;
    };
    assert.equal(forkBody.ok, true);
    assert.equal(forkBody.verification.valid, true);

    forkedRecord = forkBody.record;
    const p3Fork = forkedRecord.payload.pillar3DesignNetwork;
    assert.equal(
      p3Fork.asset.payload.parentDesignDigest,
      rootRecord.payload.pillar3DesignNetwork.asset.designDigest
    );
    assert.equal(p3Fork.forkDepth, 1);
    assert.equal(p3Fork.isFork, true);
    assert.equal(p3Fork.lineageValid, true);
    assert.equal(p3Fork.asset.payload.licenseId, "SHIYAN-OPEN-EVAL-1.0");
    assert.equal(p3Fork.asset.payload.commercialReuseAllowed, false);
    assert.deepEqual(p3Fork.asset.payload.lineageDigests, [
      rootRecord.payload.pillar3DesignNetwork.asset.designDigest,
    ]);
    assert.equal(forkedRecord.payload.flywheelSeq, 2);
    assert.notEqual(forkedRecord.payload.prevRecordDigest, FLYWHEEL_GENESIS_DIGEST);

    console.log(
      "PASS F3: Cold-restart fork-lineage DAG (Instance A -> SQL -> Instance B, forkDepth=1, parent=" +
        p3Fork.asset.payload.parentDesignDigest.slice(0, 12) +
        " -> child=" +
        p3Fork.asset.designDigest.slice(0, 12) +
        ") + strict Tenant B isolation (403)"
    );
  }

  // F4: Strict SIMULATION_ONLY & truth-boundary enforcement
  {
    for (const rec of [rootRecord, forkedRecord]) {
      const p2 = rec.payload.pillar2FoundryArena;
      const p3 = rec.payload.pillar3DesignNetwork.asset.payload;
      const safety = rec.payload.commercialSafety;

      assert.equal(p2.substrate, "SIMULATION_ONLY");
      assert.equal(p2.evidenceOnly, true);
      assert.equal(p2.mixedIntoCpuLiveMetrics, false);
      assert.equal(p2.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
      assert.equal(p2.hardwareReadiness, "NOT_ESTABLISHED");
      assert.equal(p2.physicalBoardStatus, "needs real board");

      assert.equal(p3.substrate, "SIMULATION_ONLY");
      assert.equal(p3.evidenceOnly, true);
      assert.equal(p3.mixedIntoCpuLiveMetrics, false);
      assert.equal(p3.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
      assert.equal(p3.hardwareReadiness, "NOT_ESTABLISHED");
      assert.equal(p3.physicalBoardStatus, "needs real board");

      assert.equal(safety.billingMutationExecuted, false);
      assert.equal(safety.outboundExecuted, false);
      assert.equal(safety.humanApprovalExecuted, false);
      assert.equal(safety.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    }

    console.log("PASS F4: Strict SIMULATION_ONLY & honest commercial safety boundaries enforced");
  }

  // F5: Fail-closed 1-byte tamper detection (payload, HMAC signature, fork-lineage digest, SQL ledger 409)
  {
    // 5a. 1-byte payload tamper
    const tamperedPayload: ComputeFoundryDesignFlywheelRecord = {
      ...forkedRecord,
      payload: {
        ...forkedRecord.payload,
        flywheelSeq: forkedRecord.payload.flywheelSeq + 1,
      },
    };
    const vPayload = runtimeA.service.verifyFlywheelRecord(tamperedPayload, TEST_SECRET);
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    // 5b. 1-byte HMAC signature tamper
    const tamperedSig: ComputeFoundryDesignFlywheelRecord = {
      ...forkedRecord,
      signature: flipLastHexChar(forkedRecord.signature),
    };
    const vSig = runtimeA.service.verifyFlywheelRecord(tamperedSig, TEST_SECRET);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    // 5c. 1-byte fork-lineage digest tamper
    const tamperedLineage: ComputeFoundryDesignFlywheelRecord = {
      ...forkedRecord,
      payload: {
        ...forkedRecord.payload,
        pillar3DesignNetwork: {
          ...forkedRecord.payload.pillar3DesignNetwork,
          asset: {
            ...forkedRecord.payload.pillar3DesignNetwork.asset,
            designDigest: flipLastHexChar(
              forkedRecord.payload.pillar3DesignNetwork.asset.designDigest
            ),
          },
        },
      },
    };
    const vLineage = runtimeA.service.verifyFlywheelRecord(tamperedLineage, TEST_SECRET);
    assert.equal(vLineage.valid, false);
    assert.equal(vLineage.designDigestMatch, false);
    assert.equal(vLineage.provenanceChainValid, false);

    // 5d. 1-byte M202 SQL ledger tamper -> 409 LEDGER_TAMPER_DETECTED
    const tamperSql = new M202InMemorySqlExecutor();
    const tamperStore = new DurableFeedbackDecisionStore(tamperSql);
    const tamperRuntime = new ComputeFoundryDesignFlywheelRuntime({
      signingSecret: TEST_SECRET,
      durableStore: tamperStore,
      instanceId: "m212-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");

    const okRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    assert.equal(okRes.status, 200);

    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });

    const tamperRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    assert.equal(tamperRes.status, 409);
    const tamperErr = (await tamperRes.json()) as { ok: boolean; error: { code: string } };
    assert.equal(tamperErr.ok, false);
    assert.equal(tamperErr.error.code, "LEDGER_TAMPER_DETECTED");

    console.log("PASS F5: 1-byte payload, HMAC signature, fork-lineage digest, and M202 SQL 409 tamper detection");
  }

  // F6: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200)
  {
    const unconfiguredRuntime = new ComputeFoundryDesignFlywheelRuntime({
      signingSecret: null,
    });
    const res503 = await unconfiguredRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-x" }, "placeholder-token")
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }));
    assert.equal(res401.status, 401);

    const res400 = await runtimeA.handlePost(
      makePostRequest(null, tenantAToken, "{bad-json")
    );
    assert.equal(res400.status, 400);

    const res200Get = await runtimeA.handleGet();
    assert.equal(res200Get.status, 200);

    console.log("PASS F6: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400, 200)");
  }

  // F7: Deterministic Markdown rendering containing all 3 pillars and exact provenance digests
  {
    const md1 = renderFlywheelMarkdown(rootRecord);
    const md2 = renderFlywheelMarkdown(rootRecord);
    assert.equal(md1, md2);
    assert.equal(md1, rootMarkdown);
    assert.ok(md1.includes("Pillar 1"));
    assert.ok(md1.includes("Pillar 2"));
    assert.ok(md1.includes("Pillar 3"));
    assert.ok(md1.includes(rootRecord.payload.pillar1CpuLive.cpuLiveSourceDigest));
    assert.ok(md1.includes(rootRecord.payload.pillar2FoundryArena.foundryEvaluationDigest));
    assert.ok(md1.includes(rootRecord.payload.pillar3DesignNetwork.asset.designDigest));
    assert.ok(md1.includes("needs real board"));

    console.log("PASS F7: Deterministic Markdown rendering with all 3 pillars & exact provenance digests");
  }

  // F8: Zero forbidden imports, zero banned terms, honest boundaries verified
  {
    const filesToScan = [
      "src/lib/compute-foundry-design-flywheel/contract.ts",
      "src/lib/compute-foundry-design-flywheel/service.ts",
      "src/lib/compute-foundry-design-flywheel/http.ts",
      "src/lib/compute-foundry-design-flywheel/index.ts",
      "src/app/api/v1/orchestrator/design-flywheel/route.ts",
      "scripts/check-m212-compute-foundry-design-flywheel.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core)/i,
    ];
    const bannedTermPatterns = [
      new RegExp("\\bl" + "ayer\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp(":\\s*a" + "ny\\b"),
      new RegExp("\\bas\\s+a" + "ny\\b"),
      new RegExp("achieved" + "\\s+savings", "i"),
    ];

    for (const rel of filesToScan) {
      const fullPath = path.resolve(process.cwd(), rel);
      const src = fs.readFileSync(fullPath, "utf8");
      for (const pat of forbiddenImportPatterns) {
        assert.equal(pat.test(src), false, "Forbidden import in " + rel + ": " + String(pat));
      }
      for (const pat of bannedTermPatterns) {
        assert.equal(pat.test(src), false, "Banned term in " + rel + ": " + String(pat));
      }
    }

    console.log("PASS F8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M212 CHECKS PASSED (8/8: F1-F8)");
}

main().catch((err: unknown) => {
  console.error("M212 verification failed:", err);
  process.exit(1);
});
