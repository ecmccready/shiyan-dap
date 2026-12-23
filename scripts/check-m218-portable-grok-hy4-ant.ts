/**
 * M218 Verification Gate (A1-A8):
 * Portable Grok/Hy4 Topological Recursive self() Reference & Endogenous ANT
 * Contract: aethel.portable-grok-hy4-ant/1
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
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_LINEAGE_GENESIS_DIGEST,
  ANT_SCOPE_TAG,
  PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PortableGrokHy4AntRuntime,
  antGraphSealFields,
  buildPortableModelProfile,
  digestOf,
  portableModelProfileSealFields,
  verifyPortableGrokHy4AntCertificate,
  type PortableGrokHy4AntCertificate,
  type PortableGrokHy4AntVerificationResult,
} from "../src/lib/portable-grok-hy4-ant";

const TEST_SECRET = "m218-portable-ant-test-secret-0123456789abcdef";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: PortableGrokHy4AntCertificate;
  readonly verification: PortableGrokHy4AntVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: PortableGrokHy4AntRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/portable-grok-hy4-ant", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function postRun(
  runtime: PortableGrokHy4AntRuntime,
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

function resign(cert: PortableGrokHy4AntCertificate): PortableGrokHy4AntCertificate {
  const payloadDigest = digestOf(cert.payload);
  return { payload: cert.payload, payloadDigest, signature: cert.signature };
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new PortableGrokHy4AntRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m218-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");
  const verify = (c: PortableGrokHy4AntCertificate): PortableGrokHy4AntVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);

  // A1: GET manifest portable profile, ANT structure, honesty, vertical separation
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      portableModelReference: {
        defaultNamer: string;
        portableFamily: readonly string[];
        portableModelRefDigest: string;
        providerVendorLockIn: boolean;
        zeroExternalSecretRequiredForManifest: boolean;
        convention: string;
      };
      topologicalRecursiveSelf: { datasetRepo: string; hubProfileUrl: string; archiveReadOnly: boolean; recursiveSelfContract: string };
      endogenousActorNetwork: {
        actors: readonly { actorId: string }[];
        gateNonOverrideInvariant: boolean;
        gateNonOverrideStatement: string;
        scopeTag: string;
      };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; scp4d: string; physicalChip: string; physicalBoard: string; acquisitionGate: string };
      optionalVirtualSiliconAnnex: { substrate: string; evidenceOnly: boolean; physicalBoardStatus: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, PORTABLE_GROK_HY4_ANT_CONTRACT);
    assert.equal(m.certificateSchema, PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.equal(m.portableModelReference.defaultNamer, "grok_bot");
    assert.deepEqual(m.portableModelReference.portableFamily, ["grok_fast", "hy4_deep", "grok_bot"]);
    assert.equal(m.portableModelReference.providerVendorLockIn, false);
    assert.equal(m.portableModelReference.zeroExternalSecretRequiredForManifest, true);
    assert.equal(m.portableModelReference.convention, "Grok / Hy4 / Grok Bot are drop-in namers of y inside A");
    assert.equal(m.portableModelReference.portableModelRefDigest, buildPortableModelProfile().portableModelRefDigest);
    assert.equal(
      digestOf(portableModelProfileSealFields(buildPortableModelProfile())),
      m.portableModelReference.portableModelRefDigest
    );
    assert.equal(m.topologicalRecursiveSelf.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(m.topologicalRecursiveSelf.hubProfileUrl, "https://huggingface.co/shiyan-dap");
    assert.equal(m.topologicalRecursiveSelf.archiveReadOnly, true);
    assert.equal(m.topologicalRecursiveSelf.recursiveSelfContract, "aethel.recursive-self-global-proof/1");
    assert.deepEqual(
      m.endogenousActorNetwork.actors.map((a) => a.actorId),
      ["CONTROL_A", "ACTOR_NETWORK_N", "WORKBENCH_B", "MEMORY_ARCHIVE_M", "MARKETPLACE_REGISTRY_K"]
    );
    assert.equal(m.endogenousActorNetwork.gateNonOverrideInvariant, true);
    assert.equal(m.endogenousActorNetwork.gateNonOverrideStatement, ANT_GATE_NON_OVERRIDE_INVARIANT);
    assert.equal(m.endogenousActorNetwork.scopeTag, ANT_SCOPE_TAG);
    assert.equal(m.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(m.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(m.honestBoundaries.scp4d, "STUB_ONLY");
    assert.equal(m.honestBoundaries.physicalChip, "NOT_ESTABLISHED");
    assert.equal(m.honestBoundaries.physicalBoard, "needs real board");
    assert.equal(m.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(m.optionalVirtualSiliconAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(m.optionalVirtualSiliconAnnex.evidenceOnly, true);
    assert.equal(m.optionalVirtualSiliconAnnex.physicalBoardStatus, "needs real board");
    assert.equal(JSON.stringify(m).includes(TEST_SECRET), false);

    for (const verticalId of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE"]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", verticalId }, tokenA)
      );
      assert.equal(res.status, 400);
      assert.equal(await errorCode(res), "VERTICAL_SEPARATION_VIOLATION");
    }
    console.log(
      "PASS A1: GET manifest portable Grok/Hy4 default profile (defaultNamer=grok_bot, ref=" +
        m.portableModelReference.portableModelRefDigest.slice(0, 16) +
        "), endogenous ANT actor structure, honesty boundaries & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON"
    );
  }

  // A2: Endogenous ANT + portable Grok/Hy4 recursive self() execution
  let certA: PortableGrokHy4AntCertificate;
  {
    const body = await postRun(
      runtimeA,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.ok, true);
    assert.equal(body.contract, PORTABLE_GROK_HY4_ANT_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    assert.equal(p.schema, PORTABLE_GROK_HY4_ANT_CERTIFICATE_SCHEMA);
    assert.equal(p.instanceId, "m218-instance-a");
    assert.equal(p.portableModelSelection.selectedNamer, "grok_bot");
    assert.equal(p.portableModelSelection.selectionSource, "DEFAULT_PORTABLE_NAMER");
    const a = p.recursiveSelfAnchor;
    assert.equal(a.m214CertificateValid, true);
    assert.equal(a.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(a.archiveReadOnly, true);
    assert.equal(a.archiveRootDigest, a.m214Certificate.payload.archiveRootDigest);
    assert.equal(a.archiveRootDigest, a.m214Certificate.payload.archiveReference.archiveRootDigest);
    assert.ok(a.cycleCount >= 2);
    assert.equal(a.substrate, "CPU_LIVE");
    assert.equal(a.allBitExactParity, true);
    assert.equal(a.allTrialsFullCostVerified, true);
    assert.equal(a.fullCostComponents, 6);
    assert.equal(a.totalTrialsPassingParity, a.totalPairedTrials);
    assert.ok(a.totalPairedTrials > 0);
    assert.equal(a.chainContinuous, true);
    assert.equal(a.netRegretProtectedAcrossCycles, true);
    assert.equal(a.m211ZeroTenantLeakagePassed, true);
    assert.equal(a.marketplaceLineageValid, true);
    const intSort = a.intSortFinalMedianNetImprovementRatio;
    assert.ok(intSort !== null && intSort > 1.0, "int-sort verified net improvement > 1.0, got " + String(intSort));
    assert.ok(a.verifiedValueFamilies.includes("int-sort"));
    for (const c of a.m214Certificate.payload.cycles) {
      assert.equal(c.substrate, "CPU_LIVE");
      for (const o of c.outcomes) {
        if (o.verdict === "BASELINE_RETAINED_FAIL_CLOSED") {
          assert.equal(o.selectedTopology, "LINEAR_BASELINE_TOPOLOGY");
          assert.equal(o.netRegretProtected, true);
        }
      }
    }
    assert.equal(p.lineage.runSeq, 1);
    assert.equal(p.lineage.prevRunCertificateDigest, ANT_LINEAGE_GENESIS_DIGEST);
    assert.equal(p.virtualSiliconAnnex, null);
    assert.equal(verifyPortableGrokHy4AntCertificate(certA, TEST_SECRET).valid, true);
    assert.equal(verifyPortableGrokHy4AntCertificate(certA, "wrong-secret").valid, false);

    // Drop-in namers: hy4_deep and grok_fast select without changing the portable ref digest.
    for (const namer of ["hy4_deep", "grok_fast"]) {
      const nb = await postRun(runtimeA, { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", namer }, tokenA);
      assert.equal(nb.verification.valid, true, JSON.stringify(nb.verification.errors));
      assert.equal(nb.certificate.payload.portableModelSelection.selectedNamer, namer);
      assert.equal(
        nb.certificate.payload.portableModelProfile.portableModelRefDigest,
        p.portableModelProfile.portableModelRefDigest
      );
    }
    console.log(
      "PASS A2: Endogenous ANT + portable Grok/Hy4 recursive self() anchored to M213 HF founder-z (archiveRoot=" +
        a.archiveRootDigest.slice(0, 12) +
        ", mode=" +
        a.archiveResolutionMode +
        ") + M214 CPU_LIVE cycles=" +
        String(a.cycleCount) +
        "; M172 parity " +
        String(a.totalTrialsPassingParity) +
        "/" +
        String(a.totalPairedTrials) +
        ", 6-component full cost=" +
        String(a.allTrialsFullCostVerified) +
        ", int-sort=" +
        String(intSort) +
        "x, fail-closed net-regret protected=" +
        String(a.netRegretProtectedAcrossCycles) +
        "; drop-in namers hy4_deep/grok_fast keep ref digest stable"
    );
  }

  // A3: Workbench network-effect graph & gate-non-override invariant
  {
    const p = certA.payload;
    const g = p.endogenousAntGraph;
    const ne = g.networkEffect;
    assert.equal(ne.gateNonOverrideInvariant, true);
    assert.equal(ne.gateNonOverrideStatement, ANT_GATE_NON_OVERRIDE_INVARIANT);
    assert.equal(ne.scopeTag, ANT_SCOPE_TAG);
    assert.equal(ne.actorCount, 5);
    assert.equal(g.actors.length, 5);
    assert.ok(ne.verifiedEdgeCount > 0 && ne.verifiedEdgeCount <= g.edges.length);
    assert.equal(ne.verifiedEdgeCount, g.edges.filter((e) => e.verified).length);
    assert.equal(ne.missingEdgeProposals, g.missingEdgeProposals.length);
    assert.ok(ne.missingEdgeProposals >= 1);
    assert.ok(g.missingEdgeProposals.every((m) => m.overridesGate === false));
    assert.ok(ne.networkDensity > 0 && ne.networkDensity <= 1);
    assert.ok(Number.isFinite(ne.coordinationGainRatio) && ne.coordinationGainRatio > 0);
    assert.equal(digestOf(antGraphSealFields(g)), g.antGraphDigest);
    assert.equal(g.portableModelRefDigest, p.portableModelProfile.portableModelRefDigest);
    assert.equal(g.recursiveSelfRootDigest, p.recursiveSelfAnchor.recursiveSelfRootDigest);
    for (const d of [p.portableModelProfile.portableModelRefDigest, g.antGraphDigest, g.recursiveSelfRootDigest, p.lineage.lineageDigest]) {
      assert.match(d, /^[0-9a-f]{64}$/);
    }
    // Determinism: a second tenant's genesis run yields identical portable ref and ANT structure digests are well-formed.
    const g2 = await postRun(runtimeA, { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON" }, tokenB);
    assert.equal(g2.verification.valid, true, JSON.stringify(g2.verification.errors));
    assert.equal(
      g2.certificate.payload.portableModelProfile.portableModelRefDigest,
      p.portableModelProfile.portableModelRefDigest
    );
    assert.equal(g2.certificate.payload.endogenousAntGraph.networkEffect.actorCount, 5);
    assert.deepEqual(
      g2.certificate.payload.endogenousAntGraph.edges.map((e) => e.edgeId),
      g.edges.map((e) => e.edgeId)
    );
    console.log(
      "PASS A3: Workbench network-effect graph (actors=" +
        String(ne.actorCount) +
        ", verifiedEdges=" +
        String(ne.verifiedEdgeCount) +
        "/" +
        String(g.edges.length) +
        ", missingEdgeProposals=" +
        String(ne.missingEdgeProposals) +
        ", density=" +
        String(ne.networkDensity) +
        ", coordinationGainRatio=" +
        String(ne.coordinationGainRatio) +
        "), gateNonOverrideInvariant=true, deterministic portableModelRefDigest=" +
        p.portableModelProfile.portableModelRefDigest.slice(0, 12) +
        ", antGraphDigest=" +
        g.antGraphDigest.slice(0, 12) +
        ", recursiveSelfRootDigest=" +
        g.recursiveSelfRootDigest.slice(0, 12)
    );
  }

  // A4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B)
  let certB: PortableGrokHy4AntCertificate;
  {
    const stateA = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const lastA = stateA.decisionRecords
      .filter((d) => d.payload.rationale.startsWith("M218_PORTABLE_GROK_HY4_ANT:"))
      .map((d) => JSON.parse(d.payload.rationale.slice("M218_PORTABLE_GROK_HY4_ANT:".length)) as { certificateDigest: string; lineageDigest: string; runSeq: number });
    const latestA = lastA[lastA.length - 1];
    assert.equal(latestA.runSeq, 3);

    const runtimeB = new PortableGrokHy4AntRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m218-instance-b-cold-restart",
    });
    const body = await postRun(
      runtimeB,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", namer: "hy4_deep" },
      tokenA
    );
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const b = certB.payload;
    assert.equal(b.instanceId, "m218-instance-b-cold-restart");
    assert.equal(b.lineage.runSeq, 4);
    assert.equal(b.lineage.prevRunCertificateDigest, latestA.certificateDigest);
    assert.equal(b.lineage.prevLineageDigest, latestA.lineageDigest);
    assert.equal(b.lineage.lineageContinuous, true);
    assert.equal(b.lineage.coldRestartHydrated, true);
    assert.notEqual(b.lineage.lineageDigest, latestA.lineageDigest);
    assert.ok(b.lineage.m202EpochAfter > b.lineage.m202EpochBefore);
    assert.ok(b.lineage.m202EpochBefore >= certA.payload.lineage.m202EpochAfter);
    assert.equal(b.recursiveSelfAnchor.archiveRootDigest, certA.payload.recursiveSelfAnchor.archiveRootDigest);
    assert.equal(
      b.portableModelProfile.portableModelRefDigest,
      certA.payload.portableModelProfile.portableModelRefDigest
    );
    assert.notEqual(b.lineage.priorVerifiedEdgeCount, null);

    const rehydrated = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const persisted = rehydrated.decisionRecords
      .filter((d) => d.payload.rationale.startsWith("M218_PORTABLE_GROK_HY4_ANT:"))
      .map((d) => JSON.parse(d.payload.rationale.slice("M218_PORTABLE_GROK_HY4_ANT:".length)) as { certificateDigest: string; runSeq: number });
    assert.deepEqual(persisted.map((x) => x.runSeq), [1, 2, 3, 4]);
    assert.equal(persisted[3].certificateDigest, certB.payloadDigest);

    console.log(
      "PASS A4: Cold-restart M202 SQL durability (Instance A epoch " +
        String(certA.payload.lineage.m202EpochAfter) +
        " -> SQL -> Instance B epoch " +
        String(b.lineage.m202EpochBefore) +
        " -> " +
        String(b.lineage.m202EpochAfter) +
        ", runSeq 3->4, continuous ANT/recursive-self lineage " +
        b.lineage.prevLineageDigest.slice(0, 12) +
        " -> " +
        b.lineage.lineageDigest.slice(0, 12) +
        ", coldRestartHydrated=true)"
    );
  }

  // A5: Fail-closed HTTP auth & tenant isolation
  {
    const resCross = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(resCross.status, 403);

    const unconfigured = new PortableGrokHy4AntRuntime({ signingSecret: null });
    const res503 = await unconfigured.handlePost(
      makePostRequest({ tenantId: "tenant-x" }, "placeholder-token")
    );
    assert.equal(res503.status, 503);
    assert.equal(await errorCode(res503), "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }));
    assert.equal(res401.status, 401);
    const resBadToken = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a" }, "not-a-valid-token")
    );
    assert.equal(resBadToken.status, 401);

    const res400 = await runtimeA.handlePost(makePostRequest(null, tokenA, "{bad-json"));
    assert.equal(res400.status, 400);

    for (const namer of ["operator", "gpt_unknown", "GROK_BOT"]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", namer }, tokenA)
      );
      assert.equal(res.status, 400);
      assert.equal(await errorCode(res), "INVALID_NAMER");
    }

    const resVertical = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", vertical: "PHYSICAL_AI_ROBOTICS" }, tokenA)
    );
    assert.equal(resVertical.status, 400);
    assert.equal(await errorCode(resVertical), "VERTICAL_SEPARATION_VIOLATION");

    const resBadLicense = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", licenseId: "UNLICENSED-9.9" }, tokenA)
    );
    assert.equal(resBadLicense.status, 400);
    assert.equal(await errorCode(resBadLicense), "INVALID_LICENSE_ID");

    const resBadCycles = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", cycles: 1 }, tokenA)
    );
    assert.equal(resBadCycles.status, 400);
    assert.equal(await errorCode(resBadCycles), "INVALID_CYCLE_COUNT");

    assert.equal((await runtimeA.handleGet()).status, 200);

    const tenantBState = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-b");
    const tenantBRuns = tenantBState.decisionRecords.filter((d) =>
      d.payload.rationale.startsWith("M218_PORTABLE_GROK_HY4_ANT:")
    );
    assert.equal(tenantBRuns.length, 1);
    const bodyB2 = await postRun(runtimeA, { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON" }, tokenB);
    assert.equal(bodyB2.verification.valid, true);
    assert.equal(bodyB2.certificate.payload.lineage.runSeq, 2);
    assert.equal(bodyB2.certificate.payload.tenantId, "tenant-compute-b");

    console.log(
      "PASS A5: Fail-closed HTTP auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 403 cross-tenant, 400 INVALID_NAMER / VERTICAL_SEPARATION_VIOLATION / invalid JSON/license/cycles, 200) + tenant isolation (Tenant B lineage independent)"
    );
  }

  // A6: Tamper rejection
  {
    const base = certB;
    assert.equal(verify(base).valid, true);

    const payloadTamper = clone(base) as { payload: { issuedAt: string }; payloadDigest: string; signature: string };
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vPayload = verify(payloadTamper as PortableGrokHy4AntCertificate);
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) };
    const vSig = verify(sigTamper);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    const graphTamper = clone(base) as unknown as {
      payload: { endogenousAntGraph: { networkEffect: { verifiedEdgeCount: number }; antGraphDigest: string } };
      payloadDigest: string;
      signature: string;
    };
    graphTamper.payload.endogenousAntGraph.networkEffect.verifiedEdgeCount += 1;
    const vGraph = verify(resign(graphTamper as unknown as PortableGrokHy4AntCertificate) as PortableGrokHy4AntCertificate);
    assert.equal(vGraph.antGraphMatch, false);
    assert.equal(vGraph.valid, false);

    const graphDigestTamper = clone(base) as unknown as {
      payload: { endogenousAntGraph: { antGraphDigest: string } };
      payloadDigest: string;
      signature: string;
    };
    graphDigestTamper.payload.endogenousAntGraph.antGraphDigest = flipLastHexChar(base.payload.endogenousAntGraph.antGraphDigest);
    assert.equal(verify(resign(graphDigestTamper as unknown as PortableGrokHy4AntCertificate)).antGraphMatch, false);

    const refTamper = clone(base) as unknown as {
      payload: { portableModelProfile: { portableModelRefDigest: string } };
      payloadDigest: string;
      signature: string;
    };
    refTamper.payload.portableModelProfile.portableModelRefDigest = flipLastHexChar(base.payload.portableModelProfile.portableModelRefDigest);
    const vRef = verify(resign(refTamper as unknown as PortableGrokHy4AntCertificate));
    assert.equal(vRef.portableModelRefMatch, false);
    assert.equal(vRef.valid, false);

    const rootTamper = clone(base) as unknown as {
      payload: { recursiveSelfAnchor: { recursiveSelfRootDigest: string } };
      payloadDigest: string;
      signature: string;
    };
    rootTamper.payload.recursiveSelfAnchor.recursiveSelfRootDigest = flipLastHexChar(base.payload.recursiveSelfAnchor.recursiveSelfRootDigest);
    assert.equal(verify(resign(rootTamper as unknown as PortableGrokHy4AntCertificate)).valid, false);

    const gateTamper = clone(base) as unknown as {
      payload: { endogenousAntGraph: { networkEffect: { gateNonOverrideInvariant: boolean } } };
      payloadDigest: string;
      signature: string;
    };
    gateTamper.payload.endogenousAntGraph.networkEffect.gateNonOverrideInvariant = false;
    assert.equal(verify(resign(gateTamper as unknown as PortableGrokHy4AntCertificate)).valid, false);

    const lineageTamper = clone(base) as unknown as {
      payload: { lineage: { lineageDigest: string } };
      payloadDigest: string;
      signature: string;
    };
    lineageTamper.payload.lineage.lineageDigest = flipLastHexChar(base.payload.lineage.lineageDigest);
    assert.equal(verify(resign(lineageTamper as unknown as PortableGrokHy4AntCertificate)).lineageMatch, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new PortableGrokHy4AntRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m218-tamper",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postRun(tamperRuntime, { tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken);
    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });
    const tamperRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    assert.equal(tamperRes.status, 409);
    assert.equal(await errorCode(tamperRes), "LEDGER_TAMPER_DETECTED");

    console.log(
      "PASS A6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, ANT graph digest tamper (network effect + digest), portable model ref tamper, recursive self() root tamper, gate invariant tamper, lineage tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // A7: Optional SIMULATION_ONLY Virtual Silicon annex isolated & zero mutations
  let certAnnex: PortableGrokHy4AntCertificate;
  {
    const body = await postRun(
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
    assert.equal(annex.claimScope, "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM");
    assert.equal(annex.mixedIntoCpuLiveMetrics, false);
    assert.equal(annex.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
    assert.equal(annex.hardwareReadiness, "NOT_ESTABLISHED");
    assert.equal(annex.physicalBoardStatus, "needs real board");
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.sourceAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.sourceAnnex.mixedIntoCpuLiveMetrics, false);
    assert.equal(certAnnex.payload.recursiveSelfAnchor.substrate, "CPU_LIVE");
    for (const c of certAnnex.payload.recursiveSelfAnchor.m214Certificate.payload.cycles) {
      assert.equal(c.substrate, "CPU_LIVE");
    }

    for (const cert of [certA, certB, certAnnex]) {
      const s = cert.payload.commercialSafety;
      assert.equal(s.billingMutationExecuted, false);
      assert.equal(s.stripeWritesExecuted, false);
      assert.equal(s.outboundExecuted, false);
      assert.equal(s.humanApprovalExecuted, false);
      assert.equal(s.huggingFaceWritesExecuted, false);
      assert.equal(s.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      const mk = cert.payload.recursiveSelfAnchor.m214Certificate.payload.marketplacePillar;
      assert.equal(mk.billingMutationExecuted, false);
      assert.equal(mk.stripeWritesExecuted, false);
      assert.equal(mk.outboundExecuted, false);
    }
    console.log(
      "PASS A7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, physical board 'needs real board') & zero billing/outbound/HF-write mutations"
    );
  }

  // A8: Zero forbidden imports, zero banned terms, honest boundaries
  {
    const filesToScan = [
      "src/lib/portable-grok-hy4-ant/contract.ts",
      "src/lib/portable-grok-hy4-ant/service.ts",
      "src/lib/portable-grok-hy4-ant/http.ts",
      "src/lib/portable-grok-hy4-ant/index.ts",
      "src/app/api/v1/orchestrator/portable-grok-hy4-ant/route.ts",
      "scripts/check-m218-portable-grok-hy4-ant.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core|customer-execution|unified-proof-evidence)/i,
    ];
    const bannedTermPatterns = [
      new RegExp("\\bl" + "ayer\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\bpatients?\\b", "i"),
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
      assert.equal(cert.payload.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
      assert.equal(cert.payload.honestBoundaries.physicalBoard, "needs real board");
      assert.equal(cert.payload.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    }
    console.log("PASS A8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M218 CHECKS PASSED (8/8: A1-A8)");
}

main().catch((err: unknown) => {
  console.error("M218 verification failed:", err);
  process.exit(1);
});
