/**
 * M222 Verification Gate (T1-T8):
 * Cross-Surface Topological Lineage Integrity Hardening across M213-M219
 * Contract: aethel.topological-lineage-integrity/1
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  TOPOLOGICAL_LINEAGE_MARKER,
  LINEAGE_INTEGRITY_GENESIS_DIGEST,
  TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA,
  TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT,
  TopologicalLineageIntegrityRuntime,
  buildPortableModelProfile,
  crossSurfaceLineageDigestOf,
  digestOf,
  type TopologicalIntegrityCertificate,
  type TopologicalIntegrityVerificationResult,
} from "../src/lib/topological-lineage-integrity";

const TEST_SECRET = "m222-topological-lineage-test-secret-0123456789abcdef";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: TopologicalIntegrityCertificate;
  readonly verification: TopologicalIntegrityVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: TopologicalLineageIntegrityRuntime, tenantId: string): string {
  const issued = runtime.identity.issueToken({
    agentId: "agent-" + tenantId,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 3600,
  });
  return issued.token;
}

function makePostRequest(body: Record<string, unknown> | null, token?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  return new Request("http://localhost/api/v1/orchestrator/topological-lineage-integrity", {
    method: "POST",
    headers,
    body: JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

type Mutable<T> = T extends readonly (infer U)[]
  ? Mutable<U>[]
  : T extends object
    ? { -readonly [K in keyof T]: Mutable<T[K]> }
    : T;

function clone<T>(value: T): Mutable<T> {
  return JSON.parse(JSON.stringify(value)) as Mutable<T>;
}

async function postRun(
  runtime: TopologicalLineageIntegrityRuntime,
  body: Record<string, unknown>,
  token: string
): Promise<RunResponseBody> {
  const res = await runtime.handlePost(makePostRequest(body, token));
  if (res.status !== 200) {
    throw new Error("Expected 200, got " + String(res.status) + ": " + (await res.text()));
  }
  return (await res.json()) as RunResponseBody;
}

async function errorCode(res: Response): Promise<string> {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

function resignKeepingSignature(cert: Mutable<TopologicalIntegrityCertificate>): TopologicalIntegrityCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature } as TopologicalIntegrityCertificate;
}

const NEW_FILES = [
  "src/lib/topological-lineage-integrity/contract.ts",
  "src/lib/topological-lineage-integrity/service.ts",
  "src/lib/topological-lineage-integrity/http.ts",
  "src/lib/topological-lineage-integrity/index.ts",
  "src/app/api/v1/orchestrator/topological-lineage-integrity/route.ts",
  "scripts/check-m222-topological-lineage-integrity.ts",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new TopologicalLineageIntegrityRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m222-instance-a",
  });
  const tenant = "tenant-topo-a";
  const tokenA = issueTenantToken(runtimeA, tenant);
  const tokenB = issueTenantToken(runtimeA, "tenant-topo-b");
  const verify = (c: TopologicalIntegrityCertificate): TopologicalIntegrityVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);
  const canonicalRef = buildPortableModelProfile().portableModelRefDigest;
  assert.ok(canonicalRef.startsWith("8cd9f51c"));

  // T1: GET manifest + vertical separation
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      frontPageCommercialVertical: string;
      verticalSeparation: { m219IsolatedVertical: string; verticalsMixed: boolean };
      boundAnchors: { anchorId: string }[];
      canonicalDigests: { archiveRootDigest: string; portableModelRefDigest: string };
      honestBoundaries: Record<string, unknown>;
      authPolicy: { post: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, TOPOLOGICAL_LINEAGE_INTEGRITY_CONTRACT);
    assert.equal(m.certificateSchema, TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA);
    assert.equal(m.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.equal(m.verticalSeparation.m219IsolatedVertical, "CLINICAL_ERROR_REDUCTION");
    assert.equal(m.verticalSeparation.verticalsMixed, false);
    assert.deepEqual(
      m.boundAnchors.map((a) => a.anchorId),
      ["M213_HF_ARCHIVE_ROOT", "M214_RECURSIVE_SELF", "M218_PORTABLE_GROK_HY4_ANT", "M219_CLINICAL_ORCHESTRA_REFERENCE"]
    );
    assert.ok(m.canonicalDigests.archiveRootDigest.startsWith("33a3efb3"));
    assert.equal(m.canonicalDigests.portableModelRefDigest, canonicalRef);
    assert.ok(JSON.stringify(m.honestBoundaries).includes("SIMULATION_ONLY"));
    assert.ok(m.authPolicy.post.includes("AUTH_NOT_CONFIGURED"));

    for (const wrong of ["CLINICAL_ERROR_REDUCTION", "PHYSICAL_AI_ROBOTICS", "TELEMATICS"]) {
      const res = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, vertical: wrong }, tokenA));
      assert.equal(res.status, 400, "wrong vertical " + wrong);
      assert.equal(await errorCode(res), "VERTICAL_SEPARATION_VIOLATION");
    }
    const resVid = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, verticalId: "CLINICAL_ERROR_REDUCTION" }, tokenA));
    assert.equal(resVid.status, 400);
    assert.equal(await errorCode(resVid), "VERTICAL_SEPARATION_VIOLATION");
    console.log(
      "PASS T1: GET manifest (4 bound anchors, canonical roots " +
        m.canonicalDigests.archiveRootDigest.slice(0, 8) +
        " / " +
        canonicalRef.slice(0, 8) +
        ", COMPUTE_SILICON front-page vertical) and 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON"
    );
  }

  // T2: live cross-surface CPU_LIVE verification
  const first = await postRun(runtimeA, { tenantId: tenant, vertical: "COMPUTE_SILICON" }, tokenA);
  {
    const p = first.certificate.payload;
    const a = p.anchors;
    assert.equal(first.ok, true);
    assert.equal(first.verification.valid, true, first.verification.errors.join("; "));
    assert.equal(verify(first.certificate).valid, true);
    assert.equal(p.schema, TOPOLOGICAL_INTEGRITY_CERTIFICATE_SCHEMA);
    assert.equal(a.m213.archiveRootDigest, a.m213.canonicalArchiveRootDigest);
    assert.ok(a.m213.archiveRootDigest.startsWith("33a3efb3"));
    assert.equal(a.m213.observedByM214, a.m213.archiveRootDigest);
    assert.equal(a.m213.observedByM218, a.m213.archiveRootDigest);
    assert.equal(a.m213.observedByM219, a.m213.archiveRootDigest);
    assert.equal(a.m213.archiveReadOnly, true);
    assert.equal(a.m214.m214CertificateValid, true);
    assert.equal(a.m214.substrate, "CPU_LIVE");
    assert.ok(a.m214.totalPairedTrials > 0);
    assert.equal(a.m214.totalTrialsPassingParity, a.m214.totalPairedTrials);
    assert.equal(a.m214.allBitExactParity, true);
    assert.equal(a.m214.allTrialsFullCostVerified, true);
    assert.equal(a.m214.fullCostComponents, 6);
    assert.equal(a.m214.netRegretProtectedAcrossCycles, true);
    assert.ok(a.m214.intSortFinalMedianNetImprovementRatio !== null && a.m214.intSortFinalMedianNetImprovementRatio > 1);
    assert.equal(a.m218.m218CertificateValid, true);
    assert.equal(a.m218.portableModelRefDigest, canonicalRef);
    assert.equal(a.m218.gateNonOverrideInvariant, true);
    assert.equal(a.m218.boundM214CertificateDigest, a.m214.m214CertificateDigest);
    assert.equal(a.m219.m219CertificateValid, true);
    assert.equal(a.m219.portableModelRefDigest, canonicalRef);
    assert.equal(a.m219.vertical, "CLINICAL_ERROR_REDUCTION");
    assert.equal(a.m219.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.deepEqual([...a.m219.stageOrder], ["KNOW", "KNOW_HOW", "SHOW", "DO"]);
    assert.equal(a.m219.safetyBoundary.nonMedicalAdvice, true);
    assert.equal(p.consistency.archiveRootConsistent, true);
    assert.equal(p.consistency.portableModelRefConsistent, true);
    assert.equal(p.consistency.recursiveSelfConsistent, true);
    assert.equal(p.consistency.verticalSeparationConsistent, true);
    assert.equal(p.lineage.runSeq, 1);
    assert.equal(p.lineage.prevLineageDigest, LINEAGE_INTEGRITY_GENESIS_DIGEST);
    assert.equal(p.virtualSiliconAnnex, null);
    assert.ok(first.markdown.includes("M222"));
    console.log(
      "PASS T2: Live cross-surface CPU_LIVE certificate binding M213 + M214 + M218 + M219; M172 parity " +
        String(a.m214.totalTrialsPassingParity) +
        "/" +
        String(a.m214.totalPairedTrials) +
        ", int-sort=" +
        String(a.m214.intSortFinalMedianNetImprovementRatio) +
        "x, full cost 6 components, net-regret protected"
    );
  }

  // T3: deterministic crossSurfaceLineageDigest + anchor drift
  {
    const p = first.certificate.payload;
    const lin = p.lineage;
    const recomputed = crossSurfaceLineageDigestOf({
      runSeq: lin.runSeq,
      prevLineageDigest: lin.prevLineageDigest,
      prevRunCertificateDigest: lin.prevRunCertificateDigest,
      anchorSetDigest: p.anchorSetDigest,
      archiveRootDigest: p.anchors.m213.archiveRootDigest,
      recursiveSelfRootDigest: p.anchors.m214.recursiveSelfRootDigest,
      portableModelRefDigest: p.anchors.m218.portableModelRefDigest,
      m219CertificateDigest: p.anchors.m219.m219CertificateDigest,
      m202EpochBefore: lin.ledger.m202EpochBefore,
      m202DecisionHeadDigestBefore: lin.ledger.m202DecisionHeadDigestBefore,
    });
    assert.equal(recomputed, lin.crossSurfaceLineageDigest);

    const detSql = new M202InMemorySqlExecutor();
    const detRuntime = new TopologicalLineageIntegrityRuntime({ signingSecret: TEST_SECRET, durableStore: new DurableFeedbackDecisionStore(detSql) });
    const detTok = issueTenantToken(detRuntime, tenant);
    const det = await postRun(
      detRuntime,
      { tenantId: tenant, expectedAnchors: { archiveRootDigest: p.anchors.m213.archiveRootDigest, portableModelRefDigest: canonicalRef } },
      detTok
    );
    assert.equal(det.certificate.payload.anchorSetDigest.length, 64);
    assert.equal(det.certificate.payload.anchors.m213.anchorDigest, p.anchors.m213.anchorDigest);
    const dp = det.certificate.payload;
    const dl = dp.lineage;
    assert.equal(
      crossSurfaceLineageDigestOf({
        runSeq: dl.runSeq,
        prevLineageDigest: dl.prevLineageDigest,
        prevRunCertificateDigest: dl.prevRunCertificateDigest,
        anchorSetDigest: dp.anchorSetDigest,
        archiveRootDigest: dp.anchors.m213.archiveRootDigest,
        recursiveSelfRootDigest: dp.anchors.m214.recursiveSelfRootDigest,
        portableModelRefDigest: dp.anchors.m218.portableModelRefDigest,
        m219CertificateDigest: dp.anchors.m219.m219CertificateDigest,
        m202EpochBefore: dl.ledger.m202EpochBefore,
        m202DecisionHeadDigestBefore: dl.ledger.m202DecisionHeadDigestBefore,
      }),
      dl.crossSurfaceLineageDigest
    );
    assert.equal(dl.runSeq, lin.runSeq);
    assert.equal(dl.ledger.m202EpochBefore, lin.ledger.m202EpochBefore);

    const countM222 = async (): Promise<number> =>
      (await runtimeA.service.durableStore.loadTenantState(tenant)).decisionRecords.filter((d) =>
        d.payload.rationale.startsWith(TOPOLOGICAL_LINEAGE_MARKER)
      ).length;
    const before = { m222Runs: await countM222() };
    const driftArchive = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenant, expectedAnchors: { archiveRootDigest: flipLastHexChar(p.anchors.m213.archiveRootDigest) } }, tokenA)
    );
    assert.equal(driftArchive.status, 409);
    assert.equal(await errorCode(driftArchive), "ANCHOR_DRIFT_DETECTED");
    const driftRef = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenant, expectedAnchors: { portableModelRefDigest: flipLastHexChar(canonicalRef) } }, tokenA)
    );
    assert.equal(driftRef.status, 409);
    assert.equal(await errorCode(driftRef), "ANCHOR_DRIFT_DETECTED");
    const driftRs = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenant, expectedAnchors: { recursiveSelfRootDigest: "f".repeat(64) } }, tokenA)
    );
    assert.equal(driftRs.status, 409);
    assert.equal(await errorCode(driftRs), "ANCHOR_DRIFT_DETECTED");
    assert.equal(await countM222(), before.m222Runs, "drift rejections must not persist an M222 lineage entry");
    console.log(
      "PASS T3: Deterministic crossSurfaceLineageDigest " +
        lin.crossSurfaceLineageDigest.slice(0, 12) +
        " recomputed identically on an independent instance; anchor drift rejected with 409 ANCHOR_DRIFT_DETECTED (archive root, portable ref, recursive self root)"
    );
  }

  // T4: cold restart durability
  {
    const before = await runtimeA.service.durableStore.loadTenantState(tenant);
    const priorHead = (await postRun(runtimeA, { tenantId: tenant }, tokenA)).certificate;
    const runtimeB = new TopologicalLineageIntegrityRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m222-instance-b",
    });
    const tokenBInst = issueTenantToken(runtimeB, tenant);
    const r = await postRun(
      runtimeB,
      {
        tenantId: tenant,
        instanceId: "m222-instance-b",
        expectedRunSeq: priorHead.payload.lineage.runSeq + 1,
        expectedPrevLineageDigest: priorHead.payload.lineage.crossSurfaceLineageDigest,
      },
      tokenBInst
    );
    const lin = r.certificate.payload.lineage;
    assert.equal(lin.runSeq, priorHead.payload.lineage.runSeq + 1);
    assert.equal(lin.prevRunCertificateDigest, priorHead.payloadDigest);
    assert.equal(lin.prevLineageDigest, priorHead.payload.lineage.crossSurfaceLineageDigest);
    assert.equal(lin.coldRestartHydrated, true);
    assert.equal(lin.lineageContinuous, true);
    assert.ok(lin.ledger.m202EpochAfter > lin.ledger.m202EpochBefore);
    assert.ok(lin.ledger.m202EpochBefore >= before.currentEpoch);
    assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
    const after = await runtimeB.service.durableStore.loadTenantState(tenant);
    assert.equal(after.currentEpoch, lin.ledger.m202EpochAfter);

    // Replay: reusing the stale prior head is rejected fail-closed.
    const replay = await runtimeB.handlePost(
      makePostRequest({ tenantId: tenant, expectedPrevLineageDigest: priorHead.payload.lineage.prevLineageDigest }, tokenBInst)
    );
    assert.equal(replay.status, 409);
    assert.equal(await errorCode(replay), "LINEAGE_REPLAY_DETECTED");
    const replaySeq = await runtimeB.handlePost(makePostRequest({ tenantId: tenant, expectedRunSeq: 1 }, tokenBInst));
    assert.equal(replaySeq.status, 409);
    assert.equal(await errorCode(replaySeq), "LINEAGE_REPLAY_DETECTED");
    console.log(
      "PASS T4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B), runSeq " +
        String(priorHead.payload.lineage.runSeq) +
        " -> " +
        String(lin.runSeq) +
        ", epoch " +
        String(lin.ledger.m202EpochBefore) +
        " -> " +
        String(lin.ledger.m202EpochAfter) +
        ", continuous lineage, stale replay rejected 409 LINEAGE_REPLAY_DETECTED"
    );
  }

  // T5: fail-closed HTTP auth + tenant isolation
  {
    const noAuth = new TopologicalLineageIntegrityRuntime({ signingSecret: null, durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()) });
    const r503 = await noAuth.handlePost(makePostRequest({ tenantId: tenant }, undefined));
    assert.equal(r503.status, 503);
    assert.equal(await errorCode(r503), "AUTH_NOT_CONFIGURED");
    assert.equal((await noAuth.handleGet()).status, 200);

    const rNoTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }));
    assert.equal(rNoTok.status, 401);
    const rBadTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, "not-a-token"));
    assert.equal(rBadTok.status, 401);

    const rCross = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, tokenB));
    assert.equal(rCross.status, 403);

    const rBadJson = await runtimeA.handlePost(
      new Request("http://localhost/api/v1/orchestrator/topological-lineage-integrity", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA },
        body: "[1,2]",
      })
    );
    assert.equal(rBadJson.status, 400);
    const rCycles = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, cycles: 9 }, tokenA));
    assert.equal(rCycles.status, 400);
    assert.equal(await errorCode(rCycles), "INVALID_CYCLE_COUNT");
    const rExp = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, expectedAnchors: { archiveRootDigest: "xyz" } }, tokenA));
    assert.equal(rExp.status, 400);

    const rb = await postRun(runtimeA, { tenantId: "tenant-topo-b" }, tokenB);
    assert.equal(rb.certificate.payload.tenantId, "tenant-topo-b");
    assert.equal(rb.certificate.payload.lineage.runSeq, 1);
    assert.equal(rb.certificate.payload.lineage.prevRunCertificateDigest, LINEAGE_INTEGRITY_GENESIS_DIGEST);
    assert.equal(rb.verification.valid, true);
    const ok = await postRun(runtimeA, { tenantId: tenant, verticalId: "COMPUTE_SILICON" }, tokenA);
    assert.equal(ok.verification.valid, true);
    console.log("PASS T5: Fail-closed HTTP auth (503 / 401 / 403 cross-tenant / 400 / 200) and tenant isolation (Tenant B lineage independent)");
  }

  // T6: tamper rejection
  {
    const base = first.certificate;
    const payloadTamper = clone(base);
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vP = verify(payloadTamper as TopologicalIntegrityCertificate);
    assert.equal(vP.valid, false);
    assert.equal(vP.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) } as TopologicalIntegrityCertificate;
    const vS = verify(sigTamper);
    assert.equal(vS.valid, false);
    assert.equal(vS.signatureMatch, false);

    const anchorTamper = clone(base);
    anchorTamper.payload.anchors.m214.totalTrialsPassingParity -= 1;
    const vA = verify(resignKeepingSignature(anchorTamper));
    assert.equal(vA.valid, false);
    assert.equal(vA.anchorDigestsMatch, false);

    const driftTamper = clone(base);
    driftTamper.payload.anchors.m213.observedByM219 = flipLastHexChar(base.payload.anchors.m213.observedByM219);
    driftTamper.payload.anchors.m213.anchorDigest = digestOf(
      Object.fromEntries(Object.entries(driftTamper.payload.anchors.m213).filter(([k]) => k !== "anchorDigest"))
    );
    const vD = verify(resignKeepingSignature(driftTamper));
    assert.equal(vD.valid, false);
    assert.equal(vD.anchorDriftDetected, true);
    assert.ok(vD.failureCodes.includes("ANCHOR_DRIFT_DETECTED"));

    const refTamper = clone(base);
    refTamper.payload.anchors.m219.portableModelRefDigest = flipLastHexChar(base.payload.anchors.m219.portableModelRefDigest);
    refTamper.payload.anchors.m219.anchorDigest = digestOf(
      Object.fromEntries(Object.entries(refTamper.payload.anchors.m219).filter(([k]) => k !== "anchorDigest"))
    );
    assert.equal(verify(resignKeepingSignature(refTamper)).anchorDriftDetected, true);

    const linTamper = clone(base);
    linTamper.payload.lineage.crossSurfaceLineageDigest = flipLastHexChar(base.payload.lineage.crossSurfaceLineageDigest);
    const vL = verify(resignKeepingSignature(linTamper));
    assert.equal(vL.valid, false);
    assert.equal(vL.crossSurfaceLineageMatch, false);

    const epochTamper = clone(base);
    epochTamper.payload.lineage.ledger.m202EpochBefore += 1;
    assert.equal(verify(resignKeepingSignature(epochTamper)).crossSurfaceLineageMatch, false);

    const replayTamper = clone(base);
    replayTamper.payload.lineage.runSeq = 5;
    const vR = verify(resignKeepingSignature(replayTamper));
    assert.equal(vR.valid, false);
    assert.equal(vR.lineageReplayDetected, true);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new TopologicalLineageIntegrityRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m222-tamper",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postRun(tamperRuntime, { tenantId: "tenant-tamper" }, tamperToken);
    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      const json = String(row.entry_json);
      row.entry_json = json.replace(/"instanceId":"/, '"instanceId":"x');
    });
    const tamperRes = await tamperRuntime.handlePost(makePostRequest({ tenantId: "tenant-tamper" }, tamperToken));
    assert.equal(tamperRes.status, 409);
    assert.equal(await errorCode(tamperRes), "LEDGER_TAMPER_DETECTED");
    console.log(
      "PASS T6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, anchor binding tamper, anchor digest drift (ANCHOR_DRIFT_DETECTED), lineage digest / epoch tamper, replayed runSeq, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // T7: optional SIMULATION_ONLY annex + zero mutations
  {
    const r = await postRun(runtimeA, { tenantId: tenant, includeVirtualSiliconAnnex: true }, tokenA);
    const annex = r.certificate.payload.virtualSiliconAnnex;
    assert.ok(annex !== null);
    if (annex) {
      assert.equal(annex.substrate, "SIMULATION_ONLY");
      assert.equal(annex.evidenceOnly, true);
      assert.equal(annex.mixedIntoCpuLiveMetrics, false);
      assert.equal(annex.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
      assert.equal(annex.physicalBoardStatus, "needs real board");
    }
    assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
    assert.equal(r.certificate.payload.anchors.m214.substrate, "CPU_LIVE");
    const cs = r.certificate.payload.commercialSafety;
    assert.equal(cs.billingMutationExecuted, false);
    assert.equal(cs.stripeWritesExecuted, false);
    assert.equal(cs.outboundExecuted, false);
    assert.equal(cs.huggingFaceWritesExecuted, false);
    const annexTamper = clone(r.certificate);
    if (annexTamper.payload.virtualSiliconAnnex) annexTamper.payload.virtualSiliconAnnex.mixedIntoCpuLiveMetrics = true as false;
    assert.equal(verify(resignKeepingSignature(annexTamper)).annexIsolationValid, false);
    console.log(
      "PASS T7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly, mixedIntoCpuLiveMetrics=false, needs real board) and zero billing/outbound/HF-write mutations"
    );
  }

  // T8: forbidden imports, banned terms, honest boundaries
  {
    const banned = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos|\\b" + "pati" + "ent" + "s?\\b", "i");
    const anyType = new RegExp(":\\s*any\\b|\\bas\\s+any\\b|<" + "any>|\\bany\\[\\]");
    for (const rel of NEW_FILES) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(banned.test(text), false, "banned term in " + rel);
      assert.equal(anyType.test(text), false, "TypeScript any in " + rel);
      const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((mm) => mm[1]);
      for (const imp of imports) {
        assert.equal(new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(imp), false, "forbidden import " + imp + " in " + rel);
      }
      assert.equal(new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(rel), false);
    }
    const hbText = JSON.stringify(first.certificate.payload.honestBoundaries);
    assert.ok(hbText.includes("SIMULATION_ONLY"));
    assert.ok(hbText.includes("NOT_ESTABLISHED"));
    assert.ok(first.certificate.payload.boundaryStrip.includes("CPU"));
    console.log("PASS T8: Zero forbidden imports, zero banned terms, zero any, honest boundaries intact");
  }

  console.log("M222 topological lineage integrity verification: 8/8 PASS");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
