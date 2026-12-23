/**
 * M226 Verification Gate (N1-N8):
 * Workbench Network-Effect & Endogenous ANT Infusion Engine
 * Contract: aethel.workbench-network-effect/1
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT,
  NETWORK_EFFECT_SCOPE_TAG,
  WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA,
  WORKBENCH_NETWORK_EFFECT_CONTRACT,
  WORKBENCH_NETWORK_EFFECT_MARKER,
  WorkbenchNetworkEffectRuntime,
  buildPortableModelProfile,
  digestOf,
  infusionDigestOf,
  networkEffectGraphDigestOf,
  networkEffectLineageDigestOf,
  sourceDigestOf,
  type WorkbenchNetworkEffectCertificate,
  type WorkbenchNetworkEffectVerificationResult,
} from "../src/lib/workbench-network-effect";

const TEST_SECRET = "m226-workbench-network-effect-test-secret-0123456789abcdef";
const ROUTE = "http://localhost/api/v1/orchestrator/workbench-network-effect";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: WorkbenchNetworkEffectCertificate;
  readonly verification: WorkbenchNetworkEffectVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: WorkbenchNetworkEffectRuntime, tenantId: string): string {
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
  return new Request(ROUTE, { method: "POST", headers, body: JSON.stringify(body ?? {}) });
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
  runtime: WorkbenchNetworkEffectRuntime,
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

function resignKeepingSignature(cert: Mutable<WorkbenchNetworkEffectCertificate>): WorkbenchNetworkEffectCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature } as WorkbenchNetworkEffectCertificate;
}

const NEW_FILES = [
  "src/lib/workbench-network-effect/contract.ts",
  "src/lib/workbench-network-effect/service.ts",
  "src/lib/workbench-network-effect/http.ts",
  "src/lib/workbench-network-effect/index.ts",
  "src/app/api/v1/orchestrator/workbench-network-effect/route.ts",
  "scripts/check-m226-workbench-network-effect.ts",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new WorkbenchNetworkEffectRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m226-instance-a",
  });
  const tenant = "tenant-network-a";
  const tokenA = issueTenantToken(runtimeA, tenant);
  const tokenB = issueTenantToken(runtimeA, "tenant-network-b");
  const verify = (c: WorkbenchNetworkEffectCertificate): WorkbenchNetworkEffectVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);
  const canonicalRef = buildPortableModelProfile().portableModelRefDigest;
  assert.ok(canonicalRef.startsWith("8cd9f51c"));

  // N1: GET manifest + vertical separation + invalid namer
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      frontPageCommercialVertical: string;
      scopeTag: string;
      gateNonOverrideInvariant: boolean;
      gateNonOverrideStatement: string;
      endogenousAntTopology: { actorCount: number; actors: { label: string }[] };
      canonicalDigests: { archiveRootDigest: string; portableModelRefDigest: string };
      honestBoundaries: Record<string, unknown>;
      authPolicy: { post: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, WORKBENCH_NETWORK_EFFECT_CONTRACT);
    assert.equal(m.certificateSchema, WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA);
    assert.equal(m.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.equal(m.scopeTag, NETWORK_EFFECT_SCOPE_TAG);
    assert.equal(m.gateNonOverrideInvariant, true);
    assert.equal(m.gateNonOverrideStatement, NETWORK_EFFECT_GATE_NON_OVERRIDE_INVARIANT);
    assert.equal(m.endogenousAntTopology.actorCount, 5);
    assert.deepEqual(
      m.endogenousAntTopology.actors.map((a) => a.label),
      ["Control A", "Actor Network N", "Workbench B", "Memory Archive M", "Marketplace Registry K"]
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
    for (const bad of ["operator", "gpt", ""]) {
      const res = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, namer: bad }, tokenA));
      assert.equal(res.status, 400, "bad namer " + bad);
      assert.equal(await errorCode(res), "INVALID_NAMER");
    }
    console.log(
      "PASS N1: GET manifest (5 endogenous ANT actors, canonical roots " +
        m.canonicalDigests.archiveRootDigest.slice(0, 8) +
        " / " +
        canonicalRef.slice(0, 8) +
        ", gateNonOverrideInvariant=true, COMPUTE_SILICON first vertical), 400 VERTICAL_SEPARATION_VIOLATION and 400 INVALID_NAMER"
    );
  }

  // N2: live CPU_LIVE Workbench network-effect run
  const first = await postRun(runtimeA, { tenantId: tenant, vertical: "COMPUTE_SILICON" }, tokenA);
  {
    const p = first.certificate.payload;
    const g = p.networkEffectGraph;
    const t = g.telemetry;
    const inf = p.emergentSelfInfusion;
    assert.equal(first.ok, true);
    assert.equal(first.verification.valid, true, first.verification.errors.join("; "));
    assert.equal(verify(first.certificate).valid, true);
    assert.equal(p.schema, WORKBENCH_NETWORK_EFFECT_CERTIFICATE_SCHEMA);
    assert.equal(p.scopeTag, "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM");
    assert.equal(p.vertical, "COMPUTE_SILICON");
    assert.equal(t.actorCount, 5);
    assert.equal(g.actors.length, 5);
    assert.ok(t.verifiedDirectedEdgeCount > 0);
    assert.equal(t.infusedEdgeCount, 2);
    assert.ok(t.missingEdgeProposalCount >= 1);
    for (const pr of g.missingEdgeProposals) {
      assert.equal(pr.overridesGate, false);
      assert.ok(pr.closureRationale.length > 0);
    }
    assert.ok(t.networkDensity > 0 && t.networkDensity <= 1);
    assert.ok(t.compoundingExperienceFactor > 0);
    assert.equal(inf.allSourcesVerified, true, JSON.stringify(inf.sources.map((s) => [s.sourceId, s.verified])));
    assert.equal(inf.verifiedSourceCount, 5);
    assert.ok(inf.archiveRootDigest.startsWith("33a3efb3"));
    assert.equal(inf.portableModelRefDigest, canonicalRef);
    assert.equal(inf.selectedNamer, "grok_bot");
    assert.equal(inf.m211ZeroTenantLeakagePassed, true);
    const w = t.workbenchNetComputeImprovement;
    assert.equal(w.metric, "Verified useful outcomes / Total compute cost");
    assert.equal(w.substrate, "CPU_LIVE");
    assert.equal(w.allBitExactParity, true);
    assert.equal(w.fullCostComponents, 6);
    assert.equal(w.totalTrialsPassingParity, w.totalPairedTrials);
    assert.ok(w.intSortMedianNetImprovementRatio !== null && w.intSortMedianNetImprovementRatio > 1);
    assert.equal(w.verified, true);
    assert.equal(p.gateNonOverrideInvariant, true);
    assert.equal(t.gateNonOverrideInvariant, true);
    console.log(
      "PASS N2: Live CPU_LIVE Workbench network-effect run, sources " +
        String(inf.verifiedSourceCount) +
        "/5, actors " +
        String(t.actorCount) +
        ", verified directed edges " +
        String(t.verifiedDirectedEdgeCount) +
        " (infused " +
        String(t.infusedEdgeCount) +
        "), missing-edge proposals " +
        String(t.missingEdgeProposalCount) +
        " (closed " +
        String(t.closedMissingEdgeProposalCount) +
        ", open " +
        String(t.openMissingEdgeProposalCount) +
        "), density " +
        String(t.networkDensity) +
        ", M172 parity " +
        String(w.totalTrialsPassingParity) +
        "/" +
        String(w.totalPairedTrials) +
        ", int-sort net compute improvement " +
        String(w.intSortMedianNetImprovementRatio) +
        "x, coordination gain " +
        String(t.coordinationGainRatio) +
        ", compounding " +
        String(t.compoundingExperienceFactor) +
        ", gateNonOverrideInvariant=true"
    );
  }

  // N3: deterministic networkEffectGraphDigest + portable namer parity
  {
    const p = first.certificate.payload;
    assert.equal(networkEffectGraphDigestOf(p.networkEffectGraph), p.networkEffectGraph.networkEffectGraphDigest);
    assert.equal(p.networkEffectGraphDigest, p.networkEffectGraph.networkEffectGraphDigest);
    assert.equal(infusionDigestOf(p.emergentSelfInfusion), p.emergentSelfInfusion.infusionDigest);
    for (const s of p.emergentSelfInfusion.sources) assert.equal(sourceDigestOf(s), s.sourceDigest);
    assert.equal(
      networkEffectLineageDigestOf({
        runSeq: p.lineage.runSeq,
        networkEffectGraphDigest: p.networkEffectGraphDigest,
        infusionDigest: p.emergentSelfInfusion.infusionDigest,
        prevLineageDigest: p.lineage.prevLineageDigest,
        prevRunCertificateDigest: p.lineage.prevRunCertificateDigest,
        m202EpochBefore: p.lineage.ledger.m202EpochBefore,
        m202DecisionHeadDigestBefore: p.lineage.ledger.m202DecisionHeadDigestBefore,
      }),
      p.lineage.networkEffectLineageDigest
    );
    const seen: string[] = [];
    for (const namer of ["hy4_deep", "grok_fast", "grok_bot"]) {
      const r = await postRun(runtimeA, { tenantId: tenant, namer }, tokenA);
      const rp = r.certificate.payload;
      assert.equal(rp.emergentSelfInfusion.selectedNamer, namer);
      assert.equal(rp.networkEffectGraph.selectedNamer, namer);
      assert.equal(rp.emergentSelfInfusion.portableModelRefDigest, canonicalRef);
      assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
      assert.equal(networkEffectGraphDigestOf(rp.networkEffectGraph), rp.networkEffectGraphDigest);
      assert.equal(rp.networkEffectGraph.telemetry.actorCount, 5);
      assert.equal(rp.emergentSelfInfusion.allSourcesVerified, true);
      seen.push(namer + "=" + rp.networkEffectGraphDigest.slice(0, 8));
    }
    console.log(
      "PASS N3: Deterministic networkEffectGraphDigest " +
        p.networkEffectGraphDigest.slice(0, 12) +
        " recomputed identically; portable namer parity (" +
        seen.join(", ") +
        ") with identical portable ref " +
        canonicalRef.slice(0, 8)
    );
  }

  // N4: cold restart durability
  {
    const priorHead = (await postRun(runtimeA, { tenantId: tenant }, tokenA)).certificate;
    const runtimeB = new WorkbenchNetworkEffectRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m226-instance-b",
    });
    const tokenBInst = issueTenantToken(runtimeB, tenant);
    const r = await postRun(
      runtimeB,
      {
        tenantId: tenant,
        instanceId: "m226-instance-b",
        expectedRunSeq: priorHead.payload.lineage.runSeq + 1,
        expectedPrevLineageDigest: priorHead.payload.lineage.networkEffectLineageDigest,
      },
      tokenBInst
    );
    const lin = r.certificate.payload.lineage;
    assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
    assert.equal(lin.runSeq, priorHead.payload.lineage.runSeq + 1);
    assert.equal(lin.prevRunCertificateDigest, priorHead.payloadDigest);
    assert.equal(lin.prevLineageDigest, priorHead.payload.lineage.networkEffectLineageDigest);
    assert.equal(lin.coldRestartHydrated, true);
    assert.equal(lin.lineageContinuous, true);
    assert.ok(lin.ledger.m202EpochAfter > lin.ledger.m202EpochBefore);
    assert.ok(lin.ledger.m202EpochBefore >= priorHead.payload.lineage.ledger.m202EpochAfter);
    assert.equal(
      r.certificate.payload.networkEffectGraph.telemetry.priorVerifiedDirectedEdgeCount,
      priorHead.payload.networkEffectGraph.telemetry.verifiedDirectedEdgeCount
    );
    const replay = await runtimeB.handlePost(
      makePostRequest({ tenantId: tenant, expectedPrevLineageDigest: priorHead.payload.lineage.prevLineageDigest }, tokenBInst)
    );
    assert.equal(replay.status, 409);
    assert.equal(await errorCode(replay), "LINEAGE_REPLAY_DETECTED");
    const replaySeq = await runtimeB.handlePost(makePostRequest({ tenantId: tenant, expectedRunSeq: 1 }, tokenBInst));
    assert.equal(replaySeq.status, 409);
    assert.equal(await errorCode(replaySeq), "LINEAGE_REPLAY_DETECTED");
    console.log(
      "PASS N4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B), runSeq " +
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

  // N5: fail-closed HTTP auth + tenant isolation
  {
    const noAuth = new WorkbenchNetworkEffectRuntime({ signingSecret: null, durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()) });
    const r503 = await noAuth.handlePost(makePostRequest({ tenantId: tenant }, undefined));
    assert.equal(r503.status, 503);
    assert.equal(await errorCode(r503), "AUTH_NOT_CONFIGURED");

    const rNoTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }));
    assert.equal(rNoTok.status, 401);
    const rBadTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, "not-a-token"));
    assert.equal(rBadTok.status, 401);

    const rCross = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, tokenB));
    assert.equal(rCross.status, 403);

    const rBadJson = await runtimeA.handlePost(
      new Request(ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA },
        body: "[1,2]",
      })
    );
    assert.equal(rBadJson.status, 400);
    const rCycles = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, cycles: 99 }, tokenA));
    assert.equal(rCycles.status, 400);
    assert.equal(await errorCode(rCycles), "INVALID_CYCLE_COUNT");

    const rb = await postRun(runtimeA, { tenantId: "tenant-network-b" }, tokenB);
    assert.equal(rb.certificate.payload.lineage.runSeq, 1);
    assert.equal(rb.certificate.payload.tenantId, "tenant-network-b");
    const ok = await postRun(runtimeA, { tenantId: tenant, verticalId: "COMPUTE_SILICON" }, tokenA);
    assert.equal(ok.verification.valid, true);
    assert.ok(ok.certificate.payload.lineage.runSeq > 1);
    console.log("PASS N5: Fail-closed HTTP auth (503 / 401 / 403 cross-tenant / 400 / 200) and tenant isolation (Tenant B lineage independent)");
  }

  // N6: tamper rejection
  {
    const base = first.certificate;
    const payloadTamper = clone(base);
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vP = verify(payloadTamper as WorkbenchNetworkEffectCertificate);
    assert.equal(vP.valid, false);
    assert.equal(vP.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) } as WorkbenchNetworkEffectCertificate;
    const vS = verify(sigTamper);
    assert.equal(vS.valid, false);
    assert.equal(vS.signatureMatch, false);

    const graphTamper = clone(base);
    graphTamper.payload.networkEffectGraph.networkEffectGraphDigest = flipLastHexChar(base.payload.networkEffectGraph.networkEffectGraphDigest);
    const vG = verify(resignKeepingSignature(graphTamper));
    assert.equal(vG.valid, false);
    assert.equal(vG.graphDigestMatch, false);

    const topTamper = clone(base);
    topTamper.payload.networkEffectGraphDigest = flipLastHexChar(base.payload.networkEffectGraphDigest);
    const vT = verify(resignKeepingSignature(topTamper));
    assert.equal(vT.valid, false);
    assert.equal(vT.networkEffectGraphDigestMatch, false);

    const edgeTamper = clone(base);
    edgeTamper.payload.networkEffectGraph.edges[0].verified = !edgeTamper.payload.networkEffectGraph.edges[0].verified;
    const vE = verify(resignKeepingSignature(edgeTamper));
    assert.equal(vE.valid, false);
    assert.equal(vE.graphDigestMatch, false);

    const gateTamper = clone(base);
    gateTamper.payload.gateNonOverrideInvariant = false as true;
    gateTamper.payload.networkEffectGraph.telemetry.gateNonOverrideInvariant = false as true;
    const vGate = verify(resignKeepingSignature(gateTamper));
    assert.equal(vGate.valid, false);
    assert.equal(vGate.gateNonOverrideValid, false);

    const driftTamper = clone(base);
    driftTamper.payload.emergentSelfInfusion.archiveRootDigest = flipLastHexChar(base.payload.emergentSelfInfusion.archiveRootDigest);
    const vD = verify(resignKeepingSignature(driftTamper));
    assert.equal(vD.valid, false);
    assert.equal(vD.canonicalRootsMatch, false);

    const replayTamper = clone(base);
    replayTamper.payload.lineage.runSeq = 5;
    const vR = verify(resignKeepingSignature(replayTamper));
    assert.equal(vR.valid, false);
    assert.equal(vR.lineageReplayDetected, true);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new WorkbenchNetworkEffectRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m226-tamper",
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
      "PASS N6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, networkEffectGraphDigest tamper, certificate graph digest tamper, edge tamper, gate-non-override tamper, canonical root drift, replayed runSeq, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // N7: optional SIMULATION_ONLY annex + zero mutations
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
    assert.equal(r.certificate.payload.networkEffectGraph.telemetry.workbenchNetComputeImprovement.substrate, "CPU_LIVE");
    const cs = r.certificate.payload.commercialSafety;
    assert.equal(cs.billingMutationExecuted, false);
    assert.equal(cs.stripeWritesExecuted, false);
    assert.equal(cs.outboundExecuted, false);
    assert.equal(cs.huggingFaceWritesExecuted, false);
    const annexTamper = clone(r.certificate);
    if (annexTamper.payload.virtualSiliconAnnex) annexTamper.payload.virtualSiliconAnnex.mixedIntoCpuLiveMetrics = true as false;
    assert.equal(verify(resignKeepingSignature(annexTamper)).annexIsolationValid, false);
    console.log(
      "PASS N7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly, mixedIntoCpuLiveMetrics=false, needs real board) and zero billing/outbound/HF-write mutations"
    );
  }

  // N8: forbidden imports, banned terms, honest boundaries
  {
    const banned = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos|\\b" + "pati" + "ent" + "s?\\b", "i");
    const anyType = new RegExp(":\\s*any\\b|\\bas\\s+any\\b|<" + "any>|\\bany\\[\\]");
    const forbidden = new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i");
    for (const rel of NEW_FILES) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(banned.test(text), false, "banned term in " + rel);
      assert.equal(anyType.test(text), false, "TypeScript any in " + rel);
      const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((mm) => mm[1]);
      for (const imp of imports) {
        assert.equal(forbidden.test(imp), false, "forbidden import " + imp + " in " + rel);
        assert.equal(/emergent-recursive-self|m225/.test(imp), false, "unmerged-PR import " + imp);
      }
      assert.equal(forbidden.test(rel), false);
    }
    const markerCount = (await runtimeA.service.durableStore.loadTenantState(tenant)).decisionRecords.filter((d) =>
      d.payload.rationale.startsWith(WORKBENCH_NETWORK_EFFECT_MARKER)
    ).length;
    assert.ok(markerCount > 0);
    const hbText = JSON.stringify(first.certificate.payload.honestBoundaries);
    assert.ok(hbText.includes("SIMULATION_ONLY"));
    assert.ok(hbText.includes("NOT_ESTABLISHED"));
    assert.ok(first.certificate.payload.boundaryStrip.includes("CPU"));
    console.log("PASS N8: Zero forbidden imports, zero banned terms, zero any, honest boundaries intact");
  }

  console.log("M226 Workbench network-effect verification: 8/8 PASS");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
