/**
 * M225 Verification Gate (E1-E8):
 * Emergent Recursive self() Sum-of-the-Whole Composer across 5 stack pillars
 * Contract: aethel.emergent-recursive-self/1
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  EMERGENT_HONESTY_SCOPE,
  EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA,
  EMERGENT_RECURSIVE_SELF_CONTRACT,
  EMERGENT_RECURSIVE_SELF_MARKER,
  EmergentRecursiveSelfRuntime,
  buildPortableModelProfile,
  coherenceDigestOf,
  digestOf,
  emergentLineageDigestOf,
  emergentWholeDigestOf,
  pillarSetDigestOf,
  type EmergentRecursiveSelfCertificate,
  type EmergentRecursiveSelfVerificationResult,
} from "../src/lib/emergent-recursive-self";

const TEST_SECRET = "m225-emergent-recursive-self-test-secret-0123456789abcdef";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: EmergentRecursiveSelfCertificate;
  readonly verification: EmergentRecursiveSelfVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: EmergentRecursiveSelfRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/emergent-recursive-self", {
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
  runtime: EmergentRecursiveSelfRuntime,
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

function resignKeepingSignature(cert: Mutable<EmergentRecursiveSelfCertificate>): EmergentRecursiveSelfCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature } as EmergentRecursiveSelfCertificate;
}

function recomputeWhole(cert: EmergentRecursiveSelfCertificate): string {
  const p = cert.payload;
  return emergentWholeDigestOf({
    pillarSetDigest: p.pillars.pillarSetDigest,
    coherenceDigest: p.wholeCoherenceSummary.coherenceDigest,
    selectedNamer: p.pillars.model.selectedNamer,
    archiveRootDigest: p.pillars.memory.archiveRootDigest,
    portableModelRefDigest: p.pillars.model.portableModelRefDigest,
    runSeq: p.lineage.runSeq,
    prevLineageDigest: p.lineage.prevLineageDigest,
    prevRunCertificateDigest: p.lineage.prevRunCertificateDigest,
    m202EpochBefore: p.lineage.ledger.m202EpochBefore,
    m202DecisionHeadDigestBefore: p.lineage.ledger.m202DecisionHeadDigestBefore,
  });
}

const NEW_FILES = [
  "src/lib/emergent-recursive-self/contract.ts",
  "src/lib/emergent-recursive-self/service.ts",
  "src/lib/emergent-recursive-self/http.ts",
  "src/lib/emergent-recursive-self/index.ts",
  "src/app/api/v1/orchestrator/emergent-recursive-self/route.ts",
  "scripts/check-m225-emergent-recursive-self.ts",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new EmergentRecursiveSelfRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m225-instance-a",
  });
  const tenant = "tenant-emergent-a";
  const tokenA = issueTenantToken(runtimeA, tenant);
  const tokenB = issueTenantToken(runtimeA, "tenant-emergent-b");
  const verify = (c: EmergentRecursiveSelfCertificate): EmergentRecursiveSelfVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);
  const canonicalRef = buildPortableModelProfile().portableModelRefDigest;
  assert.ok(canonicalRef.startsWith("8cd9f51c"));

  // E1: GET manifest + vertical separation + invalid namer
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      frontPageCommercialVertical: string;
      honestyScope: string;
      verticalSeparation: { m219IsolatedVertical: string; verticalsMixed: boolean };
      composedPillars: { pillarId: string }[];
      canonicalDigests: { archiveRootDigest: string; portableModelRefDigest: string };
      honestBoundaries: Record<string, unknown>;
      authPolicy: { post: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, EMERGENT_RECURSIVE_SELF_CONTRACT);
    assert.equal(m.certificateSchema, EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA);
    assert.equal(m.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.equal(m.honestyScope, EMERGENT_HONESTY_SCOPE);
    assert.equal(m.verticalSeparation.m219IsolatedVertical, "CLINICAL_ERROR_REDUCTION");
    assert.equal(m.verticalSeparation.verticalsMixed, false);
    assert.deepEqual(
      m.composedPillars.map((a) => a.pillarId),
      ["MEMORY", "MODEL", "MARKETPLACE", "WORKBENCH", "ENDOGENOUS_ANT"]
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
      "PASS E1: GET manifest (5 composed pillars, canonical roots " +
        m.canonicalDigests.archiveRootDigest.slice(0, 8) +
        " / " +
        canonicalRef.slice(0, 8) +
        ", COMPUTE_SILICON front-page vertical, " +
        m.honestyScope +
        "), 400 VERTICAL_SEPARATION_VIOLATION and 400 INVALID_NAMER"
    );
  }

  // E2: live CPU_LIVE sum-of-the-whole composition
  const first = await postRun(runtimeA, { tenantId: tenant, vertical: "COMPUTE_SILICON" }, tokenA);
  {
    const p = first.certificate.payload;
    const s = p.pillars;
    const c = p.wholeCoherenceSummary;
    assert.equal(first.ok, true);
    assert.equal(first.verification.valid, true, first.verification.errors.join("; "));
    assert.equal(verify(first.certificate).valid, true);
    assert.equal(p.schema, EMERGENT_RECURSIVE_SELF_CERTIFICATE_SCHEMA);
    assert.equal(p.honestyScope, "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM");
    assert.equal(s.memory.verified, true);
    assert.equal(s.model.verified, true);
    assert.equal(s.marketplace.verified, true);
    assert.equal(s.workbench.verified, true);
    assert.equal(s.endogenousAnt.verified, true);
    assert.equal(c.verifiedPillarCount, 5);
    assert.equal(c.verifiedPillarCoverage, "5/5");
    assert.equal(c.verifiedCrossPillarLinkCount, c.crossPillarLinkCount);
    assert.ok(s.memory.archiveRootDigest.startsWith("33a3efb3"));
    assert.equal(s.memory.m211ZeroTenantLeakagePassed, true);
    assert.equal(s.memory.coldRestartLineageContinuous, true);
    assert.equal(s.model.portableModelRefDigest, canonicalRef);
    assert.equal(s.model.selectedNamer, "grok_bot");
    assert.equal(s.model.providerVendorLockIn, false);
    assert.equal(s.model.substrate, "CPU_LIVE");
    assert.equal(s.model.totalTrialsPassingParity, s.model.totalPairedTrials);
    assert.equal(s.workbench.totalTrialsPassingParity, s.workbench.totalPairedTrials);
    assert.equal(s.workbench.allBitExactParity, true);
    assert.equal(s.workbench.fullCostComponents, 6);
    assert.equal(s.workbench.coreValueMetric, "Verified useful outcomes / Total compute cost");
    assert.ok(s.workbench.intSortMedianNetImprovementRatio !== null && s.workbench.intSortMedianNetImprovementRatio > 1);
    assert.ok(s.model.intSortFinalMedianNetImprovementRatio !== null && s.model.intSortFinalMedianNetImprovementRatio > 1);
    assert.equal(c.cpuLiveNetComputeImprovementVerified, true);
    assert.equal(s.marketplace.m219IsolatedVertical, "CLINICAL_ERROR_REDUCTION");
    assert.equal(s.marketplace.isolatedVerticalMixedIntoComputeSilicon, false);
    assert.equal(s.endogenousAnt.actorCount, 5);
    assert.equal(s.endogenousAnt.gateNonOverrideInvariant, true);
    assert.equal(c.gateNonOverrideInvariant, true);
    assert.equal(c.wholeExceedsIsolatedPillars, true);
    assert.ok(c.compoundingCoherenceRatio > 1);
    console.log(
      "PASS E2: Live CPU_LIVE sum-of-the-whole composition, pillars " +
        c.verifiedPillarCoverage +
        ", cross-pillar links " +
        String(c.verifiedCrossPillarLinkCount) +
        "/" +
        String(c.crossPillarLinkCount) +
        ", M172 parity model " +
        String(s.model.totalTrialsPassingParity) +
        "/" +
        String(s.model.totalPairedTrials) +
        " workbench " +
        String(s.workbench.totalTrialsPassingParity) +
        "/" +
        String(s.workbench.totalPairedTrials) +
        ", int-sort model=" +
        String(s.model.intSortFinalMedianNetImprovementRatio) +
        "x workbench=" +
        String(s.workbench.intSortMedianNetImprovementRatio) +
        "x, ANT coordination gain=" +
        String(c.antCoordinationGainRatio) +
        ", compounding coherence=" +
        String(c.compoundingCoherenceRatio) +
        ", gateNonOverrideInvariant=true"
    );
  }

  // E3: deterministic emergentWholeDigest + portable namers
  {
    const p = first.certificate.payload;
    assert.equal(recomputeWhole(first.certificate), p.emergentWholeDigest);
    assert.equal(pillarSetDigestOf(p.pillars), p.pillars.pillarSetDigest);
    assert.equal(coherenceDigestOf(p.wholeCoherenceSummary), p.wholeCoherenceSummary.coherenceDigest);
    assert.equal(
      emergentLineageDigestOf({
        runSeq: p.lineage.runSeq,
        emergentWholeDigest: p.emergentWholeDigest,
        prevLineageDigest: p.lineage.prevLineageDigest,
        prevRunCertificateDigest: p.lineage.prevRunCertificateDigest,
      }),
      p.lineage.emergentLineageDigest
    );
    const seen: string[] = [];
    for (const namer of ["hy4_deep", "grok_fast", "grok_bot"]) {
      const r = await postRun(runtimeA, { tenantId: tenant, namer }, tokenA);
      assert.equal(r.certificate.payload.pillars.model.selectedNamer, namer);
      assert.equal(r.certificate.payload.pillars.model.portableModelRefDigest, canonicalRef);
      assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
      assert.equal(recomputeWhole(r.certificate), r.certificate.payload.emergentWholeDigest);
      assert.equal(r.certificate.payload.wholeCoherenceSummary.verifiedPillarCoverage, "5/5");
      seen.push(namer);
    }
    console.log(
      "PASS E3: Deterministic emergentWholeDigest " +
        p.emergentWholeDigest.slice(0, 12) +
        " recomputed identically; portable namers supported (" +
        seen.join(", ") +
        ") with identical portable ref " +
        canonicalRef.slice(0, 8)
    );
  }

  // E4: cold restart durability
  {
    const priorHead = (await postRun(runtimeA, { tenantId: tenant }, tokenA)).certificate;
    const runtimeB = new EmergentRecursiveSelfRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m225-instance-b",
    });
    const tokenBInst = issueTenantToken(runtimeB, tenant);
    const r = await postRun(
      runtimeB,
      {
        tenantId: tenant,
        instanceId: "m225-instance-b",
        expectedRunSeq: priorHead.payload.lineage.runSeq + 1,
        expectedPrevLineageDigest: priorHead.payload.lineage.emergentLineageDigest,
      },
      tokenBInst
    );
    const lin = r.certificate.payload.lineage;
    assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
    assert.equal(lin.runSeq, priorHead.payload.lineage.runSeq + 1);
    assert.equal(lin.prevRunCertificateDigest, priorHead.payloadDigest);
    assert.equal(lin.prevLineageDigest, priorHead.payload.lineage.emergentLineageDigest);
    assert.equal(lin.coldRestartHydrated, true);
    assert.equal(lin.lineageContinuous, true);
    assert.ok(lin.ledger.m202EpochAfter > lin.ledger.m202EpochBefore);
    assert.ok(lin.ledger.m202EpochBefore >= priorHead.payload.lineage.ledger.m202EpochAfter);
    const replay = await runtimeB.handlePost(
      makePostRequest({ tenantId: tenant, expectedPrevLineageDigest: priorHead.payload.lineage.prevLineageDigest }, tokenBInst)
    );
    assert.equal(replay.status, 409);
    assert.equal(await errorCode(replay), "LINEAGE_REPLAY_DETECTED");
    const replaySeq = await runtimeB.handlePost(makePostRequest({ tenantId: tenant, expectedRunSeq: 1 }, tokenBInst));
    assert.equal(replaySeq.status, 409);
    assert.equal(await errorCode(replaySeq), "LINEAGE_REPLAY_DETECTED");
    console.log(
      "PASS E4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B), runSeq " +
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

  // E5: fail-closed HTTP auth + tenant isolation
  {
    const noAuth = new EmergentRecursiveSelfRuntime({ signingSecret: null, durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()) });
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
      new Request("http://localhost/api/v1/orchestrator/emergent-recursive-self", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenA },
        body: "[1,2]",
      })
    );
    assert.equal(rBadJson.status, 400);
    const rCycles = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, cycles: 9 }, tokenA));
    assert.equal(rCycles.status, 400);
    assert.equal(await errorCode(rCycles), "INVALID_CYCLE_COUNT");

    const rb = await postRun(runtimeA, { tenantId: "tenant-emergent-b" }, tokenB);
    assert.equal(rb.certificate.payload.lineage.runSeq, 1);
    assert.equal(rb.certificate.payload.tenantId, "tenant-emergent-b");
    const ok = await postRun(runtimeA, { tenantId: tenant, verticalId: "COMPUTE_SILICON" }, tokenA);
    assert.equal(ok.verification.valid, true);
    assert.ok(ok.certificate.payload.lineage.runSeq > 1);
    console.log("PASS E5: Fail-closed HTTP auth (503 / 401 / 403 cross-tenant / 400 / 200) and tenant isolation (Tenant B lineage independent)");
  }

  // E6: tamper rejection
  {
    const base = first.certificate;
    const payloadTamper = clone(base);
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vP = verify(payloadTamper as EmergentRecursiveSelfCertificate);
    assert.equal(vP.valid, false);
    assert.equal(vP.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) } as EmergentRecursiveSelfCertificate;
    const vS = verify(sigTamper);
    assert.equal(vS.valid, false);
    assert.equal(vS.signatureMatch, false);

    const pillarTamper = clone(base);
    pillarTamper.payload.pillars.workbench.totalTrialsPassingParity -= 1;
    const vA = verify(resignKeepingSignature(pillarTamper));
    assert.equal(vA.valid, false);
    assert.equal(vA.pillarDigestsMatch, false);

    const driftTamper = clone(base);
    driftTamper.payload.pillars.marketplace.m219ArchiveRootDigest = flipLastHexChar(base.payload.pillars.marketplace.m219ArchiveRootDigest);
    driftTamper.payload.pillars.marketplace.pillarDigest = digestOf(
      Object.fromEntries(Object.entries(driftTamper.payload.pillars.marketplace).filter(([k]) => k !== "pillarDigest"))
    );
    const vD = verify(resignKeepingSignature(driftTamper));
    assert.equal(vD.valid, false);
    assert.equal(vD.pillarDriftDetected, true);

    const wholeTamper = clone(base);
    wholeTamper.payload.emergentWholeDigest = flipLastHexChar(base.payload.emergentWholeDigest);
    const vW = verify(resignKeepingSignature(wholeTamper));
    assert.equal(vW.valid, false);
    assert.equal(vW.emergentWholeDigestMatch, false);

    const cohTamper = clone(base);
    cohTamper.payload.wholeCoherenceSummary.compoundingCoherenceRatio += 1;
    const vC = verify(resignKeepingSignature(cohTamper));
    assert.equal(vC.valid, false);
    assert.equal(vC.coherenceMatch, false);

    const replayTamper = clone(base);
    replayTamper.payload.lineage.runSeq = 5;
    const vR = verify(resignKeepingSignature(replayTamper));
    assert.equal(vR.valid, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new EmergentRecursiveSelfRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m225-tamper",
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
      "PASS E6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, pillar binding tamper, pillar digest drift (PILLAR_DRIFT_DETECTED), emergentWholeDigest tamper, coherence tamper, replayed runSeq, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // E7: optional SIMULATION_ONLY annex + zero mutations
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
    assert.equal(r.certificate.payload.pillars.model.substrate, "CPU_LIVE");
    const cs = r.certificate.payload.commercialSafety;
    assert.equal(cs.billingMutationExecuted, false);
    assert.equal(cs.stripeWritesExecuted, false);
    assert.equal(cs.outboundExecuted, false);
    assert.equal(cs.huggingFaceWritesExecuted, false);
    const annexTamper = clone(r.certificate);
    if (annexTamper.payload.virtualSiliconAnnex) annexTamper.payload.virtualSiliconAnnex.mixedIntoCpuLiveMetrics = true as false;
    assert.equal(verify(resignKeepingSignature(annexTamper)).annexIsolationValid, false);
    console.log(
      "PASS E7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly, mixedIntoCpuLiveMetrics=false, needs real board) and zero billing/outbound/HF-write mutations"
    );
  }

  // E8: forbidden imports, banned terms, honest boundaries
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
        assert.equal(/portable-model-parity|orchestra-marketplace-bridge|m223|m224/.test(imp), false, "open-PR import " + imp);
      }
      assert.equal(forbidden.test(rel), false);
    }
    const markerCount = (await runtimeA.service.durableStore.loadTenantState(tenant)).decisionRecords.filter((d) =>
      d.payload.rationale.startsWith(EMERGENT_RECURSIVE_SELF_MARKER)
    ).length;
    assert.ok(markerCount > 0);
    const hbText = JSON.stringify(first.certificate.payload.honestBoundaries);
    assert.ok(hbText.includes("SIMULATION_ONLY"));
    assert.ok(hbText.includes("NOT_ESTABLISHED"));
    assert.ok(first.certificate.payload.boundaryStrip.includes("CPU"));
    console.log("PASS E8: Zero forbidden imports, zero banned terms, zero any, honest boundaries intact");
  }

  console.log("M225 emergent recursive self() verification: 8/8 PASS");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
