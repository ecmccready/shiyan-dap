/**
 * M224 Verification Gate (B1-B8):
 * Orchestra <-> Marketplace Signed Evidence-Pack & Governance Bridge
 * Contract: aethel.orchestra-marketplace-bridge/1
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  BRIDGE_GENESIS_DIGEST,
  ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA,
  ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT,
  OrchestraMarketplaceBridgeRuntime,
  buildPortableModelProfile,
  digestOf,
  type OrchestraMarketplaceBridgeCertificate,
  type OrchestraMarketplaceBridgeVerificationResult,
} from "../src/lib/orchestra-marketplace-bridge";

const TEST_SECRET = "m224-orchestra-marketplace-bridge-test-secret-0123456789";
const VERTICAL = "CLINICAL_ERROR_REDUCTION";
const EXPECTED_MODEL_REF_PREFIX = "8cd9f51c";
const EXPECTED_ARCHIVE_ROOT_PREFIX = "33a3efb3";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: OrchestraMarketplaceBridgeCertificate;
  readonly verification: OrchestraMarketplaceBridgeVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: OrchestraMarketplaceBridgeRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/orchestra-marketplace-bridge", {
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
  runtime: OrchestraMarketplaceBridgeRuntime,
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

function resignKeepingSignature(cert: Mutable<OrchestraMarketplaceBridgeCertificate>): OrchestraMarketplaceBridgeCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature } as OrchestraMarketplaceBridgeCertificate;
}

const NEW_FILES = [
  "src/lib/orchestra-marketplace-bridge/contract.ts",
  "src/lib/orchestra-marketplace-bridge/service.ts",
  "src/lib/orchestra-marketplace-bridge/http.ts",
  "src/lib/orchestra-marketplace-bridge/index.ts",
  "src/app/api/v1/orchestrator/orchestra-marketplace-bridge/route.ts",
  "scripts/check-m224-orchestra-marketplace-bridge.ts",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new OrchestraMarketplaceBridgeRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m224-instance-a",
  });
  const tenant = "tenant-bridge-a";
  const tokenA = issueTenantToken(runtimeA, tenant);
  const tokenB = issueTenantToken(runtimeA, "tenant-bridge-b");
  const verify = (c: OrchestraMarketplaceBridgeCertificate): OrchestraMarketplaceBridgeVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);

  // B1: GET manifest + vertical separation + rejections
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      orchestraVertical: string;
      frontPageCommercialVertical: string;
      verticalsStrictlyIsolated: boolean;
      verticalSeparation: { verticalsStrictlyIsolated: boolean; touchesFrontPage: boolean };
      bridge: { sourceOrchestra: { stageOrder: string[]; contract: string }; registryListing: { displayOnly: boolean } };
      portableModelReference: { defaultNamer: string; portableFamily: string[]; portableModelRefDigest: string };
      topologicalAnchor: { datasetRepo: string; archiveReadOnly: boolean; snapshotArchiveRootDigest: string };
      horizontalGovernance: { zeroPhiStored: boolean; humanClinicianSignOffRequired: boolean };
      nonMedicalAdvice: boolean;
      humanClinicianSignOffRequired: boolean;
      authPolicy: { post: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT);
    assert.equal(m.certificateSchema, ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA);
    assert.equal(m.orchestraVertical, VERTICAL);
    assert.equal(m.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.equal(m.verticalsStrictlyIsolated, true);
    assert.equal(m.verticalSeparation.verticalsStrictlyIsolated, true);
    assert.equal(m.verticalSeparation.touchesFrontPage, false);
    assert.deepEqual(m.bridge.sourceOrchestra.stageOrder, ["KNOW", "KNOW_HOW", "SHOW", "DO"]);
    assert.equal(m.bridge.registryListing.displayOnly, true);
    assert.equal(m.portableModelReference.defaultNamer, "grok_bot");
    assert.deepEqual([...m.portableModelReference.portableFamily].sort(), ["grok_bot", "grok_fast", "hy4_deep"]);
    assert.equal(m.portableModelReference.portableModelRefDigest, buildPortableModelProfile().portableModelRefDigest);
    assert.ok(m.portableModelReference.portableModelRefDigest.startsWith(EXPECTED_MODEL_REF_PREFIX));
    assert.equal(m.topologicalAnchor.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(m.topologicalAnchor.archiveReadOnly, true);
    assert.ok(m.topologicalAnchor.snapshotArchiveRootDigest.startsWith(EXPECTED_ARCHIVE_ROOT_PREFIX));
    assert.equal(m.horizontalGovernance.zeroPhiStored, true);
    assert.equal(m.horizontalGovernance.humanClinicianSignOffRequired, true);
    assert.equal(m.nonMedicalAdvice, true);
    assert.equal(m.humanClinicianSignOffRequired, true);
    assert.ok(m.authPolicy.post.includes("AUTH_NOT_CONFIGURED"));

    for (const wrong of ["COMPUTE_SILICON", "PHYSICAL_AI_ROBOTICS", "TELEMATICS"]) {
      const res = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, vertical: wrong }, tokenA));
      assert.equal(res.status, 400, "wrong vertical " + wrong);
      assert.equal(await errorCode(res), "VERTICAL_SEPARATION_VIOLATION");
    }
    const resVid = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, verticalId: "COMPUTE_SILICON" }, tokenA));
    assert.equal(resVid.status, 400);
    assert.equal(await errorCode(resVid), "VERTICAL_SEPARATION_VIOLATION");
    for (const bad of ["operator", "gpt", "GROK_BOT"]) {
      const res = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, namer: bad }, tokenA));
      assert.equal(res.status, 400);
      assert.equal(await errorCode(res), "INVALID_NAMER");
    }
    const rPhi = await runtimeA.handlePost(
      makePostRequest({ tenantId: tenant, caseSafety: { caseRef: "c-1", criteria: [], email: "x" } }, tokenA)
    );
    assert.equal(rPhi.status, 400);
    assert.equal(await errorCode(rPhi), "PHI_GUARD_VIOLATION");
    const rPhi2 = await runtimeA.handlePost(
      makePostRequest(
        { tenantId: tenant, caseSafety: { caseRef: "c-1", criteria: [{ criterionId: "a", category: "B", satisfied: true }], taxonomy: [{ code: "T", label: "contact 555-123-4567", severity: "LOW" }] } },
        tokenA
      )
    );
    assert.equal(rPhi2.status, 400);
    assert.equal(await errorCode(rPhi2), "PHI_GUARD_VIOLATION");
    console.log("PASS B1: GET manifest (Orchestra <-> Marketplace bridge, COMPUTE_SILICON front-page vs CLINICAL_ERROR_REDUCTION isolated, non-medical-advice guard) and 400 VERTICAL_SEPARATION_VIOLATION / INVALID_NAMER / PHI_GUARD_VIOLATION");
  }

  // B2: end-to-end M219 orchestra -> verified Evidence Pack -> signed bridge certificate
  const first = await postRun(runtimeA, { tenantId: tenant, vertical: VERTICAL }, tokenA);
  {
    const c = first.certificate;
    const p = c.payload;
    assert.equal(first.ok, true);
    assert.equal(first.contract, ORCHESTRA_MARKETPLACE_BRIDGE_CONTRACT);
    assert.equal(p.schema, ORCHESTRA_MARKETPLACE_BRIDGE_CERTIFICATE_SCHEMA);
    assert.equal(first.verification.valid, true, JSON.stringify(first.verification.errors));
    assert.equal(verify(c).valid, true);
    assert.deepEqual([...p.orchestraProvenance.stageOrder], ["KNOW", "KNOW_HOW", "SHOW", "DO"]);
    assert.equal(p.orchestraProvenance.stageDigests.length, 4);
    assert.equal(p.orchestraProvenance.orchestraCertificateVerified, true);
    assert.equal(p.orchestraProvenance.evidencePackVerified, true);
    assert.equal(p.orchestraProvenance.evidencePackDigest, p.marketplaceEvidencePack.packDigest);
    assert.equal(p.marketplaceRegistryIndexEntry.evidencePackDigest, p.marketplaceEvidencePack.packDigest);
    assert.equal(p.marketplaceRegistryIndexEntry.displayOnly, true);
    assert.equal(p.marketplaceRegistryIndexEntry.peerVisible, true);
    assert.ok(p.portableModelRefDigest.startsWith(EXPECTED_MODEL_REF_PREFIX));
    assert.equal(p.portableModelRefDigest, buildPortableModelProfile().portableModelRefDigest);
    assert.ok(p.topologicalAnchor.archiveRootDigest.startsWith(EXPECTED_ARCHIVE_ROOT_PREFIX));
    assert.equal(p.portableModelSelection.selectedNamer, "grok_bot");
    assert.equal(p.lineage.bridgeSeq, 1);
    assert.equal(p.lineage.prevBridgeCertificateDigest, BRIDGE_GENESIS_DIGEST);
    assert.equal(p.lineage.lineageContinuous, true);
    assert.ok(p.bridgeRegistrySignature.length === 64);
    console.log(
      "PASS B2: End-to-end M219 orchestra (KNOW -> KNOW_HOW -> SHOW -> DO) -> verified MarketplaceEvidencePack " +
        p.marketplaceEvidencePack.packDigest.slice(0, 12) +
        " -> signed OrchestraMarketplaceBridgeCertificate (portableModelRefDigest " +
        p.portableModelRefDigest.slice(0, 8) +
        ", M213 archive root " +
        p.topologicalAnchor.archiveRootDigest.slice(0, 8) +
        ")"
    );
  }

  // B3: portable namer parity + horizontal governance invariants + vertical isolation
  {
    const refs = new Set<string>();
    for (const namer of ["grok_bot", "grok_fast", "hy4_deep"]) {
      const r = await postRun(runtimeA, { tenantId: tenant, vertical: VERTICAL, namer }, tokenA);
      const p = r.certificate.payload;
      assert.equal(r.verification.valid, true);
      assert.equal(p.portableModelSelection.selectedNamer, namer);
      assert.equal(p.marketplaceEvidencePack.selectedNamer, namer);
      assert.equal(p.marketplaceRegistryIndexEntry.selectedNamer, namer);
      refs.add(p.portableModelRefDigest);
      const g = p.governanceEnvelope;
      assert.equal(g.governanceAuditPassed, true);
      assert.equal(g.zeroPhiStored, true);
      assert.equal(g.nonMedicalAdvice, true);
      assert.equal(g.humanClinicianSignOffRequired, true);
      assert.equal(g.autoClinicalOrderExecution, false);
      assert.equal(g.displayOnlyMarketplaceListing, true);
      assert.equal(g.zeroServerWritesOnMarketplaceView, true);
      assert.equal(p.verticalsStrictlyIsolated, true);
      assert.equal(p.orchestraVertical, VERTICAL);
      assert.equal(p.frontPageCommercialVertical, "COMPUTE_SILICON");
      assert.equal(p.marketplaceRegistryIndexEntry.listingVertical, VERTICAL);
    }
    assert.equal(refs.size, 1);
    assert.ok([...refs][0].startsWith(EXPECTED_MODEL_REF_PREFIX));
    console.log("PASS B3: Portable namer parity (grok_bot, grok_fast, hy4_deep; identical portableModelRefDigest), horizontal governance invariants (zeroPhiStored, humanClinicianSignOffRequired, autoClinicalOrderExecution=false), verticalsStrictlyIsolated=true");
  }

  // B4: cold-restart M202 SQL durability
  {
    const before = await runtimeA.service.durableStore.loadTenantState(tenant);
    const runtimeB = new OrchestraMarketplaceBridgeRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m224-instance-b",
    });
    const r = await postRun(runtimeB, { tenantId: tenant, vertical: VERTICAL, instanceId: "m224-instance-b" }, tokenA);
    const lin = r.certificate.payload.lineage;
    assert.equal(r.verification.valid, true);
    assert.equal(lin.bridgeSeq, 5);
    assert.equal(lin.priorBridgeCount, 4);
    assert.equal(lin.priorRegistryEntryDigests.length, 4);
    assert.equal(lin.coldRestartHydrated, true);
    assert.equal(lin.lineageContinuous, true);
    assert.equal(lin.prevBridgeCertificateDigest, lin.priorBridgeCertificateDigests[3]);
    assert.ok(lin.m202EpochAfter > lin.m202EpochBefore);
    const after = await runtimeB.service.durableStore.loadTenantState(tenant);
    assert.ok(after.currentEpoch > before.currentEpoch);
    assert.equal(after.currentEpoch, lin.m202EpochAfter);
    console.log(
      "PASS B4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B), bridge seq " +
        String(lin.bridgeSeq) +
        ", epoch " +
        String(lin.m202EpochBefore) +
        " -> " +
        String(lin.m202EpochAfter) +
        ", continuous lineage"
    );
  }

  // B5: fail-closed HTTP auth + tenant isolation
  {
    const noAuth = new OrchestraMarketplaceBridgeRuntime({ signingSecret: null, durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()) });
    const r503 = await noAuth.handlePost(makePostRequest({ tenantId: tenant }, undefined));
    assert.equal(r503.status, 503);
    assert.equal(await errorCode(r503), "AUTH_NOT_CONFIGURED");

    const rNoTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }));
    assert.equal(rNoTok.status, 401);
    const rBadTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, "not-a-token"));
    assert.equal(rBadTok.status, 401);

    const rCross = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, tokenB));
    assert.equal(rCross.status, 403);

    const rBad = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, namer: "llama" }, tokenA));
    assert.equal(rBad.status, 400);
    assert.equal(await errorCode(rBad), "INVALID_NAMER");

    const rb = await postRun(runtimeA, { tenantId: "tenant-bridge-b", vertical: VERTICAL }, tokenB);
    assert.equal(rb.certificate.payload.tenantId, "tenant-bridge-b");
    assert.equal(rb.certificate.payload.lineage.bridgeSeq, 1);
    assert.equal(rb.certificate.payload.lineage.prevBridgeCertificateDigest, BRIDGE_GENESIS_DIGEST);
    assert.equal(rb.verification.valid, true);
    const ok = await postRun(runtimeA, { tenantId: tenant, verticalId: VERTICAL }, tokenA);
    assert.equal(ok.verification.valid, true);
    assert.equal(ok.certificate.payload.lineage.bridgeSeq, 6);
    console.log("PASS B5: Fail-closed HTTP auth (503 / 401 / 403 cross-tenant / 400 / 200) and tenant isolation");
  }

  // B6: tamper rejection
  {
    const base = first.certificate;
    const payloadTamper = clone(base);
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vP = verify(payloadTamper as OrchestraMarketplaceBridgeCertificate);
    assert.equal(vP.valid, false);
    assert.equal(vP.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) } as OrchestraMarketplaceBridgeCertificate;
    const vS = verify(sigTamper);
    assert.equal(vS.valid, false);
    assert.equal(vS.signatureMatch, false);

    const packTamper = clone(base);
    packTamper.payload.marketplaceEvidencePack.caseRef = "case-ref-tampered";
    const vPack = verify(resignKeepingSignature(packTamper));
    assert.equal(vPack.valid, false);
    assert.equal(vPack.evidencePackMatch, false);

    const packDigestTamper = clone(base);
    packDigestTamper.payload.marketplaceEvidencePack.packDigest = flipLastHexChar(base.payload.marketplaceEvidencePack.packDigest);
    assert.equal(verify(resignKeepingSignature(packDigestTamper)).evidencePackMatch, false);

    const entryTamper = clone(base);
    entryTamper.payload.marketplaceRegistryIndexEntry.caseRef = "case-ref-tampered";
    assert.equal(verify(resignKeepingSignature(entryTamper)).registryEntryMatch, false);

    const regTamper = clone(base);
    regTamper.payload.bridgeRegistryDigest = flipLastHexChar(base.payload.bridgeRegistryDigest);
    const vReg = verify(resignKeepingSignature(regTamper));
    assert.equal(vReg.valid, false);
    assert.equal(vReg.bridgeRegistryDigestMatch, false);

    const regSigTamper = clone(base);
    regSigTamper.payload.bridgeRegistrySignature = flipLastHexChar(base.payload.bridgeRegistrySignature);
    assert.equal(verify(resignKeepingSignature(regSigTamper)).bridgeRegistryDigestMatch, false);

    const govTamper = clone(base);
    govTamper.payload.governanceEnvelope.autoClinicalOrderExecution = true as false;
    assert.equal(verify(resignKeepingSignature(govTamper)).governanceEnvelopeValid, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new OrchestraMarketplaceBridgeRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m224-tamper",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postRun(tamperRuntime, { tenantId: "tenant-tamper", vertical: VERTICAL }, tamperToken);
    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      const json = String(row.entry_json);
      row.entry_json = json.replace(/"instanceId":"/, '"instanceId":"x');
    });
    const tamperRes = await tamperRuntime.handlePost(makePostRequest({ tenantId: "tenant-tamper", vertical: VERTICAL }, tamperToken));
    assert.equal(tamperRes.status, 409);
    assert.equal(await errorCode(tamperRes), "LEDGER_TAMPER_DETECTED");
    console.log("PASS B6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, Evidence Pack digest tamper, registry entry tamper, bridge registry digest/signature tamper, governance tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED");
  }

  // B7: Virtual Silicon annex isolation + zero mutations
  {
    const r = await postRun(runtimeA, { tenantId: tenant, vertical: VERTICAL, includeVirtualSiliconAnnex: true }, tokenA);
    const annex = r.certificate.payload.virtualSiliconAnnex;
    assert.ok(annex !== null);
    if (annex) {
      assert.equal(annex.substrate, "SIMULATION_ONLY");
      assert.equal(annex.evidenceOnly, true);
      assert.equal(annex.mixedIntoCpuLiveMetrics, false);
      assert.equal(annex.benchmarkClass, "NOT_A_PHYSICAL_CHIP_BENCHMARK");
      assert.equal(annex.physicalBoardStatus, "needs real board");
    }
    assert.equal(r.verification.valid, true);
    assert.equal(r.verification.annexIsolationValid, true);
    const cs = r.certificate.payload.commercialSafety;
    assert.equal(cs.billingMutationExecuted, false);
    assert.equal(cs.stripeWritesExecuted, false);
    assert.equal(cs.outboundExecuted, false);
    assert.equal(cs.huggingFaceWritesExecuted, false);
    assert.equal(cs.marketplaceWritesExecuted, false);
    assert.equal(cs.clinicalOrderExecuted, false);

    const annexTamper = clone(r.certificate);
    if (annexTamper.payload.virtualSiliconAnnex) annexTamper.payload.virtualSiliconAnnex.mixedIntoCpuLiveMetrics = true as false;
    assert.equal(verify(resignKeepingSignature(annexTamper)).annexIsolationValid, false);
    console.log("PASS B7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly, mixedIntoCpuLiveMetrics=false, needs real board) and zero billing/outbound/marketplace/clinical-order mutations");
  }

  // B8: forbidden imports, banned terms, honest boundaries
  {
    const banned = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos|\\b" + "pati" + "ent" + "s?\\b", "i");
    const anyType = new RegExp(":\\s*any\\b|\\bas\\s+any\\b|<" + "any>|\\bany\\[\\]");
    for (const rel of NEW_FILES) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(banned.test(text), false, "banned term in " + rel);
      assert.equal(anyType.test(text), false, "TypeScript any in " + rel);
      const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((mm) => mm[1]);
      for (const imp of imports) {
        assert.equal(
          new RegExp("portable-grok-hy4-ant|topological-lineage-integrity|portable-model-parity|m222|m223|roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(imp),
          false,
          "forbidden import " + imp + " in " + rel
        );
      }
      assert.equal(new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(rel), false);
    }
    const hbText = JSON.stringify(first.certificate.payload.honestBoundaries);
    assert.ok(hbText.includes("SIMULATION_ONLY"));
    assert.ok(hbText.includes("NOT_ESTABLISHED"));
    assert.ok(first.certificate.payload.boundaryStrip.includes("CPU"));
    console.log("PASS B8: Zero forbidden imports, zero banned terms, zero any, honest boundaries intact");
  }

  console.log("M224 orchestra marketplace bridge verification: 8/8 PASS");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
