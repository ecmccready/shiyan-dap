/**
 * M213 Verification Gate (H1-H8):
 * Hugging Face Archive Reference & Root Topological Anchor
 * Contract: aethel.hf-topological-anchor/1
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
  ANCHOR_GENESIS_DIGEST,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_SNAPSHOT_DATASET_SHA,
  HF_SNAPSHOT_LATEST_Z_SHA256,
  HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HfTopologicalAnchorRuntime,
  archiveReferenceSealFields,
  digestOf,
  renderHfAnchorMarkdown,
  resolveHfArchiveReference,
  type HfAnchorVerificationResult,
  type HfReadOnlyFetch,
  type HfTopologicalAnchorCertificate,
} from "../src/lib/hf-topological-anchor";

const TEST_SECRET = "m213-hf-anchor-test-secret-0123456789abcdef";

interface AnchorResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: HfTopologicalAnchorCertificate;
  readonly verification: HfAnchorVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: HfTopologicalAnchorRuntime, tenantId: string): string {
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
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  return new Request("http://localhost/api/v1/orchestrator/hf-topological-anchor", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

async function postAnchor(
  runtime: HfTopologicalAnchorRuntime,
  body: Record<string, unknown>,
  token: string
): Promise<AnchorResponseBody> {
  const res = await runtime.handlePost(makePostRequest(body, token));
  assert.equal(res.status, 200, "Expected 200 from anchor POST");
  return (await res.json()) as AnchorResponseBody;
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new HfTopologicalAnchorRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m213-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");

  // H1: GET manifest honesty boundaries & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      huggingFaceArchive: {
        hubProfileUrl: string;
        datasetRepo: string;
        verifiedSnapshotDatasetSha: string;
        readOnly: boolean;
        unauthenticatedWritesPermitted: boolean;
        snapshotArchiveRootDigest: string;
      };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; scp4d: string; physicalChip: string; physicalBoard: string; acquisitionGate: string };
      optionalVirtualSiliconAnnex: { substrate: string; evidenceOnly: boolean };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, HF_TOPOLOGICAL_ANCHOR_CONTRACT);
    assert.equal(m.certificateSchema, HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.equal(m.huggingFaceArchive.hubProfileUrl, HF_HUB_PROFILE_URL);
    assert.equal(m.huggingFaceArchive.datasetRepo, HF_DATASET_REPO);
    assert.equal(m.huggingFaceArchive.verifiedSnapshotDatasetSha, HF_SNAPSHOT_DATASET_SHA);
    assert.equal(m.huggingFaceArchive.readOnly, true);
    assert.equal(m.huggingFaceArchive.unauthenticatedWritesPermitted, false);
    assert.equal(m.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(m.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(m.honestBoundaries.scp4d, "STUB_ONLY");
    assert.equal(m.honestBoundaries.physicalChip, "NOT_ESTABLISHED");
    assert.equal(m.honestBoundaries.physicalBoard, "needs real board");
    assert.equal(m.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(m.optionalVirtualSiliconAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(m.optionalVirtualSiliconAnnex.evidenceOnly, true);

    for (const verticalId of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE"]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", verticalId }, tokenA)
      );
      assert.equal(res.status, 400);
      const err = (await res.json()) as { error: { code: string } };
      assert.equal(err.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }

    console.log(
      "PASS H1: GET manifest honesty boundaries (snapshotArchiveRootDigest=" +
        m.huggingFaceArchive.snapshotArchiveRootDigest.slice(0, 16) +
        ") & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON verticals"
    );
  }

  // H2: Deterministic HF archive root anchor + M210 CPU_LIVE paired proof
  let certA: HfTopologicalAnchorCertificate;
  {
    const body = await postAnchor(
      runtimeA,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.ok, true);
    assert.equal(body.contract, HF_TOPOLOGICAL_ANCHOR_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    const ref = p.archiveReference;

    assert.equal(p.schema, HF_TOPOLOGICAL_ANCHOR_CERTIFICATE_SCHEMA);
    assert.equal(ref.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(ref.hubProfileUrl, "https://huggingface.co/shiyan-dap");
    assert.equal(ref.resolutionMode, "DETERMINISTIC_ARCHIVE_SNAPSHOT");
    assert.equal(ref.datasetSha, HF_SNAPSHOT_DATASET_SHA);
    assert.equal(ref.latestZDigest, HF_SNAPSHOT_LATEST_Z_SHA256);
    assert.equal(ref.readOnly, true);
    assert.equal(ref.unauthenticatedWritesPermitted, false);
    assert.equal(ref.matchesVerifiedSnapshot, true);
    assert.equal(ref.artifactInventorySummary.totalFiles, 30);
    assert.equal(ref.artifactInventorySummary.outcomeFiles, 22);
    assert.equal(ref.artifactInventorySummary.eventFiles, 3);
    assert.equal(ref.artifactInventorySummary.mintFiles, 2);
    assert.match(p.archiveRootDigest, /^[0-9a-f]{64}$/);
    assert.equal(p.archiveRootDigest, digestOf(archiveReferenceSealFields(ref)));
    assert.equal(p.memoryAnchor.archiveRootDigest, p.archiveRootDigest);

    // Determinism: independent snapshot resolution yields the identical root digest
    const again = await resolveHfArchiveReference("DETERMINISTIC_ARCHIVE_SNAPSHOT");
    assert.equal(again.archiveRootDigest, p.archiveRootDigest);

    // Fail-closed live probe fallback: unreachable Hub never fabricates live data
    const failingFetch: HfReadOnlyFetch = async () => {
      throw new Error("simulated network failure");
    };
    const fallback = await resolveHfArchiveReference("LIVE_HUB_PROBE", failingFetch, 500);
    assert.equal(fallback.resolutionMode, "DETERMINISTIC_ARCHIVE_SNAPSHOT");
    assert.equal(fallback.archiveRootDigest, p.archiveRootDigest);
    assert.ok(fallback.liveProbe.fallbackReason !== null);

    const cpu = p.cpuLiveProof;
    assert.equal(cpu.substrate, "CPU_LIVE");
    assert.equal(cpu.allBitExactParity, true);
    assert.equal(cpu.totalTrialsPassingParity, cpu.totalPairedTrials);
    assert.equal(cpu.allTrialsFullCostVerified, true);
    for (const fam of ["int-sort", "int-matmul", "int-gram"]) {
      assert.ok(cpu.evaluatedFamilies.includes(fam as (typeof cpu.evaluatedFamilies)[number]));
    }
    for (const f of cpu.familySummaries) {
      assert.equal(f.allBitExactParity, true);
      assert.equal(f.allTrialsFullCostVerified, true);
    }
    const intSort = cpu.familySummaries.find((f) => f.familyId === "int-sort");
    assert.ok(intSort, "int-sort family summary present");
    assert.ok(
      intSort.medianNetImprovementRatio > 1.0,
      "int-sort verified net improvement ratio must exceed 1.0"
    );
    assert.equal(cpu.intSortMedianNetImprovementRatio, intSort.medianNetImprovementRatio);
    assert.equal(p.anchorSeq, 1);
    assert.equal(p.prevCertificateDigest, ANCHOR_GENESIS_DIGEST);
    assert.equal(p.virtualSiliconAnnex, null);

    console.log(
      "PASS H2: Deterministic HF archive root anchor (repo=" +
        ref.datasetRepo +
        ", mode=" +
        ref.resolutionMode +
        ", archiveRootDigest=" +
        p.archiveRootDigest.slice(0, 16) +
        ", readOnly=true, unauthenticatedWritesPermitted=false) + CPU_LIVE paired proof (parity " +
        String(cpu.totalTrialsPassingParity) +
        "/" +
        String(cpu.totalPairedTrials) +
        ", fullCost=" +
        String(cpu.allTrialsFullCostVerified) +
        ", int-sort=" +
        String(intSort.medianNetImprovementRatio) +
        "x " +
        intSort.verdict +
        ", best=" +
        String(cpu.bestVerifiedFamilyId) +
        " " +
        String(cpu.bestVerifiedMedianNetRatio) +
        "x); unreachable live probe fell back honestly (" +
        String(fallback.liveProbe.fallbackReason) +
        ")"
    );
  }

  // Optional live read-only Hub probe (informational; never fails the gate on network issues)
  {
    const live = await resolveHfArchiveReference("LIVE_HUB_PROBE");
    console.log(
      "INFO live Hub probe: resolutionMode=" +
        live.resolutionMode +
        ", datasetSha=" +
        live.datasetSha +
        ", latestZDigest=" +
        live.latestZDigest.slice(0, 16) +
        ", files=" +
        String(live.artifactInventorySummary.totalFiles) +
        ", matchesVerifiedSnapshot=" +
        String(live.matchesVerifiedSnapshot) +
        ", archiveRootDigest=" +
        live.archiveRootDigest.slice(0, 16) +
        (live.liveProbe.fallbackReason ? ", fallbackReason=" + live.liveProbe.fallbackReason : "")
    );
    if (live.resolutionMode === "LIVE_HUB_VERIFIED") {
      assert.equal(live.archiveRootDigest, digestOf(archiveReferenceSealFields(live)));
    } else {
      assert.equal(live.resolutionMode, "DETERMINISTIC_ARCHIVE_SNAPSHOT");
    }
  }

  // H3: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B)
  let certB: HfTopologicalAnchorCertificate;
  {
    const runtimeB = new HfTopologicalAnchorRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m213-instance-b-cold-restart",
    });
    const body = await postAnchor(
      runtimeB,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const a = certA.payload;
    const b = certB.payload;
    assert.equal(b.anchorSeq, a.anchorSeq + 1);
    assert.equal(b.prevCertificateDigest, certA.payloadDigest);
    assert.equal(b.archiveRootDigest, a.archiveRootDigest);
    assert.deepEqual(b.memoryAnchor.priorAnchorCertificateDigests, [certA.payloadDigest]);
    assert.equal(b.memoryAnchor.priorAnchorCount, 1);
    assert.equal(b.memoryAnchor.lineageContinuous, true);
    assert.equal(b.memoryAnchor.coldRestartHydrated, true);
    assert.ok(
      b.memoryAnchor.m202PersistedEpoch > a.memoryAnchor.m202PersistedEpoch,
      "M202 epoch must increment across cold restart"
    );
    assert.ok(b.memoryAnchor.m202PriorEpoch >= a.memoryAnchor.m202PersistedEpoch);
    assert.notEqual(b.triAnchorBinding.recursiveSelfRootDigest, a.triAnchorBinding.recursiveSelfRootDigest);
    assert.equal(b.instanceId, "m213-instance-b-cold-restart");

    // Persisted lineage in M202 SQL must record the exact sealed certificate digests
    const rehydrated = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const persisted = rehydrated.decisionRecords
      .filter((d) => d.payload.rationale.startsWith("M213_HF_TOPOLOGICAL_ANCHOR:"))
      .map((d) => JSON.parse(d.payload.rationale.slice("M213_HF_TOPOLOGICAL_ANCHOR:".length)) as { certificateDigest: string; anchorSeq: number });
    assert.deepEqual(
      persisted.map((x) => x.certificateDigest),
      [certA.payloadDigest, certB.payloadDigest]
    );

    console.log(
      "PASS H3: Cold-restart M202 SQL durability (Instance A epoch " +
        String(a.memoryAnchor.m202PersistedEpoch) +
        " -> SQL -> Instance B epoch " +
        String(b.memoryAnchor.m202PersistedEpoch) +
        ", anchorSeq " +
        String(a.anchorSeq) +
        "->" +
        String(b.anchorSeq) +
        ", prev=" +
        b.prevCertificateDigest.slice(0, 12) +
        " == A digest, archiveRootDigest continuous " +
        b.archiveRootDigest.slice(0, 12) +
        ")"
    );
  }

  // H4: Cross-tenant 403 isolation & fail-closed auth (503 / 401 / 400 / 200)
  {
    const resCross = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(resCross.status, 403);

    const unconfigured = new HfTopologicalAnchorRuntime({ signingSecret: null });
    const res503 = await unconfigured.handlePost(
      makePostRequest({ tenantId: "tenant-x" }, "placeholder-token")
    );
    assert.equal(res503.status, 503);
    assert.equal(((await res503.json()) as { error: { code: string } }).error.code, "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }));
    assert.equal(res401.status, 401);

    const resBadToken = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a" }, "not-a-valid-token")
    );
    assert.equal(resBadToken.status, 401);

    const res400 = await runtimeA.handlePost(makePostRequest(null, tokenA, "{bad-json"));
    assert.equal(res400.status, 400);

    const resBadMode = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", resolutionMode: "WRITE_TO_HUB" }, tokenA)
    );
    assert.equal(resBadMode.status, 400);
    assert.equal(((await resBadMode.json()) as { error: { code: string } }).error.code, "INVALID_RESOLUTION_MODE");

    const resBadLicense = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", licenseId: "UNLICENSED-9.9" }, tokenA)
    );
    assert.equal(resBadLicense.status, 400);
    assert.equal(((await resBadLicense.json()) as { error: { code: string } }).error.code, "INVALID_LICENSE_ID");

    assert.equal((await runtimeA.handleGet()).status, 200);

    // Tenant B runs in its own isolated lineage (starts at genesis)
    const bodyB = await postAnchor(
      runtimeA,
      { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON", licenseId: "SHIYAN-OPEN-EVAL-1.0" },
      tokenB
    );
    assert.equal(bodyB.certificate.payload.anchorSeq, 1);
    assert.equal(bodyB.certificate.payload.prevCertificateDigest, ANCHOR_GENESIS_DIGEST);
    assert.equal(bodyB.certificate.payload.marketplaceAnchor.licenseId, "SHIYAN-OPEN-EVAL-1.0");
    assert.equal(bodyB.certificate.payload.marketplaceAnchor.commercialReuseAllowed, false);

    console.log(
      "PASS H4: Cross-tenant 403 isolation & fail-closed auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 400 invalid JSON/resolution/license, 200 GET) + Tenant B lineage isolated at genesis"
    );
  }

  // H5: Tamper detection
  {
    const svc = runtimeA.service;
    const p = certB.payload;

    const vPayload = svc.verifyCertificate(
      { ...certB, payload: { ...p, anchorSeq: p.anchorSeq + 1 } },
      TEST_SECRET
    );
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    const vSig = svc.verifyCertificate(
      { ...certB, signature: flipLastHexChar(certB.signature) },
      TEST_SECRET
    );
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    const vRoot = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          archiveReference: {
            ...p.archiveReference,
            archiveRootDigest: flipLastHexChar(p.archiveReference.archiveRootDigest),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vRoot.valid, false);
    assert.equal(vRoot.archiveRootDigestMatch, false);

    const vRootTop = svc.verifyCertificate(
      { ...certB, payload: { ...p, archiveRootDigest: flipLastHexChar(p.archiveRootDigest) } },
      TEST_SECRET
    );
    assert.equal(vRootTop.valid, false);
    assert.equal(vRootTop.archiveRootDigestMatch, false);

    const vSha = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          archiveReference: { ...p.archiveReference, datasetSha: flipLastHexChar(p.archiveReference.datasetSha) },
        },
      },
      TEST_SECRET
    );
    assert.equal(vSha.valid, false);
    assert.equal(vSha.archiveRootDigestMatch, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new HfTopologicalAnchorRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m213-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postAnchor(tamperRuntime, { tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken);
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

    console.log(
      "PASS H5: Tamper detection - 1-byte payload tamper, HMAC signature tamper, archive root digest tamper (reference root, top-level root, datasetSha), and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // H6: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated
  let certAnnex: HfTopologicalAnchorCertificate;
  {
    const body = await postAnchor(
      runtimeA,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", includeVirtualSiliconAnnex: true },
      tokenA
    );
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certAnnex = body.certificate;
    const annex = certAnnex.payload.virtualSiliconAnnex;
    assert.ok(annex !== null, "annex present when requested");
    assert.equal(annex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.evidenceOnly, true);
    assert.equal(annex.mixedIntoCpuLiveMetrics, false);
    assert.equal(annex.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
    assert.equal(annex.physicalBoardStatus, "needs real board");
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.sourceAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.sourceAnnex.mixedIntoCpuLiveMetrics, false);
    assert.equal(annex.sourceAnnex.tiers.length, 3);
    assert.equal(certAnnex.payload.cpuLiveProof.substrate, "CPU_LIVE");
    assert.equal(certAnnex.payload.cpuLiveProof.allBitExactParity, true);
    assert.equal(body.verification.annexIsolationValid, true);
    assert.equal(certAnnex.payload.anchorSeq, 3);

    const tamperedAnnex = runtimeA.service.verifyCertificate(
      {
        ...certAnnex,
        payload: {
          ...certAnnex.payload,
          virtualSiliconAnnex: { ...annex, mixedIntoCpuLiveMetrics: true as unknown as false },
        },
      },
      TEST_SECRET
    );
    assert.equal(tamperedAnnex.valid, false);

    console.log(
      "PASS H6: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, NOT_A_PHYSICAL_CHIP_BENCHMARK, physicalBoardStatus='" +
        annex.physicalBoardStatus +
        "', tiers=" +
        String(annex.sourceAnnex.tiers.length) +
        ", annexDigest=" +
        annex.annexDigest.slice(0, 12) +
        ")"
    );
  }

  // H7: Memory/Model/Marketplace tri-anchor integrity & zero billing/outbound mutations
  {
    for (const cert of [certA, certB, certAnnex]) {
      const p = cert.payload;
      const v = runtimeA.service.verifyCertificate(cert, TEST_SECRET);
      assert.equal(v.valid, true);
      assert.equal(v.triAnchorMatch, true);
      assert.equal(p.memoryAnchor.anchorKind, "MEMORY");
      assert.equal(p.memoryAnchor.datasetRepo, "shiyan-dap/founder-z");
      assert.equal(p.modelAnchor.anchorKind, "MODEL");
      assert.equal(p.modelAnchor.substrate, "CPU_LIVE");
      assert.equal(p.modelAnchor.cpuLiveDossierDigest, p.cpuLiveProof.cpuLiveDossierDigest);
      assert.match(p.modelAnchor.endogenousMirrorSelfCalibrationDigest, /^[0-9a-f]{64}$/);
      assert.equal(p.marketplaceAnchor.anchorKind, "MARKETPLACE");
      assert.equal(p.marketplaceAnchor.compatibleContract, "aethel.compute-foundry-design-flywheel/1");
      assert.deepEqual(p.marketplaceAnchor.licensePolicy, [
        "SHIYAN-COMMERCIAL-ROYALTY-1.0",
        "SHIYAN-OPEN-EVAL-1.0",
      ]);
      assert.equal(p.marketplaceAnchor.billingMutationExecuted, false);
      assert.equal(p.marketplaceAnchor.stripeWritesExecuted, false);
      assert.equal(p.marketplaceAnchor.outboundExecuted, false);
      assert.equal(p.commercialSafety.billingMutationExecuted, false);
      assert.equal(p.commercialSafety.outboundExecuted, false);
      assert.equal(p.commercialSafety.humanApprovalExecuted, false);
      assert.equal(p.commercialSafety.huggingFaceWritesExecuted, false);
      assert.equal(p.commercialSafety.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      assert.equal(p.triAnchorBinding.memoryAnchorDigest, p.memoryAnchor.memoryAnchorDigest);
      assert.equal(p.triAnchorBinding.modelAnchorDigest, p.modelAnchor.modelAnchorDigest);
      assert.equal(p.triAnchorBinding.marketplaceAnchorDigest, p.marketplaceAnchor.marketplaceAnchorDigest);
    }
    assert.equal(certA.payload.marketplaceAnchor.licenseId, "SHIYAN-COMMERCIAL-ROYALTY-1.0");

    const p = certB.payload;
    const vMem = runtimeA.service.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          memoryAnchor: { ...p.memoryAnchor, m202PersistedEpoch: p.memoryAnchor.m202PersistedEpoch + 1 },
        },
      },
      TEST_SECRET
    );
    assert.equal(vMem.valid, false);
    assert.equal(vMem.triAnchorMatch, false);

    const md1 = renderHfAnchorMarkdown(certAnnex);
    const md2 = renderHfAnchorMarkdown(certAnnex);
    assert.equal(md1, md2);
    assert.ok(md1.includes(certAnnex.payload.archiveRootDigest));
    assert.ok(md1.includes(certAnnex.payload.triAnchorBinding.triAnchorDigest));
    assert.ok(md1.includes("needs real board"));

    console.log(
      "PASS H7: Memory/Model/Marketplace tri-anchor integrity (memory=" +
        certB.payload.triAnchorBinding.memoryAnchorDigest.slice(0, 12) +
        ", model=" +
        certB.payload.triAnchorBinding.modelAnchorDigest.slice(0, 12) +
        ", marketplace=" +
        certB.payload.triAnchorBinding.marketplaceAnchorDigest.slice(0, 12) +
        ", tri=" +
        certB.payload.triAnchorBinding.triAnchorDigest.slice(0, 12) +
        ", recursiveSelfRoot=" +
        certB.payload.triAnchorBinding.recursiveSelfRootDigest.slice(0, 12) +
        ") & zero billing/Stripe/outbound/HF-write mutations"
    );
  }

  // H8: Zero forbidden imports, zero banned terms, honest boundaries
  {
    const filesToScan = [
      "src/lib/hf-topological-anchor/contract.ts",
      "src/lib/hf-topological-anchor/service.ts",
      "src/lib/hf-topological-anchor/http.ts",
      "src/lib/hf-topological-anchor/index.ts",
      "src/app/api/v1/orchestrator/hf-topological-anchor/route.ts",
      "scripts/check-m213-hf-topological-anchor.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core|customer-execution|unified-proof-evidence)/i,
    ];
    const bannedTermPatterns = [
      new RegExp("\\bl" + "ayer\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp(":\\s*a" + "ny\\b"),
      new RegExp("\\bas\\s+a" + "ny\\b"),
      new RegExp("achieved" + "\\s+savings", "i"),
    ];
    for (const rel of filesToScan) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      for (const pat of forbiddenImportPatterns) {
        assert.equal(pat.test(src), false, "Forbidden import in " + rel + ": " + String(pat));
      }
      for (const pat of bannedTermPatterns) {
        assert.equal(pat.test(src), false, "Banned term in " + rel + ": " + String(pat));
      }
    }
    for (const cert of [certA, certB, certAnnex]) {
      assert.equal(cert.payload.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
      assert.equal(cert.payload.honestBoundaries.physicalBoard, "needs real board");
      assert.equal(cert.payload.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    }
    console.log("PASS H8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M213 CHECKS PASSED (8/8: H1-H8)");
}

main().catch((err: unknown) => {
  console.error("M213 verification failed:", err);
  process.exit(1);
});
