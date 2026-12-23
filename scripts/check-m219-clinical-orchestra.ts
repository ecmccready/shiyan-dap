/**
 * M219 Verification Gate (C1-C8):
 * Grok-Bot Orchestra for Global Clinical Error Reduction (Know -> Know How -> Show -> Do)
 * Contract: aethel.clinical-orchestra/1
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DurableFeedbackDecisionStore,
  M202InMemorySqlExecutor,
} from "../src/lib/durable-feedback-decisions";
import {
  CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA,
  CLINICAL_ORCHESTRA_CONTRACT,
  ClinicalOrchestraRuntime,
  ORCHESTRA_GENESIS_DIGEST,
  buildPortableModelProfile,
  digestOf,
  type ClinicalOrchestraCertificate,
  type ClinicalOrchestraVerificationResult,
} from "../src/lib/clinical-orchestra";

const TEST_SECRET = "m219-clinical-orchestra-test-secret-0123456789abcdef";
const VERTICAL = "CLINICAL_ERROR_REDUCTION";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: ClinicalOrchestraCertificate;
  readonly verification: ClinicalOrchestraVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: ClinicalOrchestraRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/clinical-orchestra", {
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
  runtime: ClinicalOrchestraRuntime,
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

function resignKeepingSignature(cert: Mutable<ClinicalOrchestraCertificate>): ClinicalOrchestraCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature } as ClinicalOrchestraCertificate;
}

const NEW_FILES = [
  "src/lib/clinical-orchestra/contract.ts",
  "src/lib/clinical-orchestra/service.ts",
  "src/lib/clinical-orchestra/http.ts",
  "src/lib/clinical-orchestra/index.ts",
  "src/app/api/v1/orchestrator/clinical-orchestra/route.ts",
  "scripts/check-m219-clinical-orchestra.ts",
];

async function main(): Promise<void> {
  const root = process.cwd();
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new ClinicalOrchestraRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m219-instance-a",
  });
  const tenant = "tenant-care-a";
  const tokenA = issueTenantToken(runtimeA, tenant);
  const tokenB = issueTenantToken(runtimeA, "tenant-care-b");
  const verify = (c: ClinicalOrchestraCertificate): ClinicalOrchestraVerificationResult =>
    runtimeA.service.verifyCertificate(c, TEST_SECRET);

  // C1: GET manifest + vertical separation
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      vertical: string;
      frontPageCommercialVertical: string;
      verticalSeparation: { isolatedVertical: boolean; touchesFrontPage: boolean };
      orchestra: { stageOrder: string[]; stages: { botId: string }[]; gateNonOverrideInvariant: boolean };
      portableModelReference: { defaultNamer: string; portableFamily: string[]; portableModelRefDigest: string };
      topologicalAnchor: { datasetRepo: string; archiveReadOnly: boolean };
      marketplaceEvidencePack: { schema: string; marketplaceReady: boolean };
      nonMedicalAdvice: boolean;
      clinicalDeploymentStatus: string;
      humanClinicianSignOffRequired: boolean;
      authPolicy: { post: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, CLINICAL_ORCHESTRA_CONTRACT);
    assert.equal(m.certificateSchema, CLINICAL_ORCHESTRA_CERTIFICATE_SCHEMA);
    assert.deepEqual(m.orchestra.stageOrder, ["KNOW", "KNOW_HOW", "SHOW", "DO"]);
    assert.deepEqual(
      m.orchestra.stages.map((s) => s.botId),
      ["know_sentinel", "know_how_protocol", "show_evidence", "do_action_gate"]
    );
    assert.equal(m.orchestra.gateNonOverrideInvariant, true);
    assert.equal(m.portableModelReference.defaultNamer, "grok_bot");
    assert.deepEqual([...m.portableModelReference.portableFamily].sort(), ["grok_bot", "grok_fast", "hy4_deep"]);
    assert.equal(m.portableModelReference.portableModelRefDigest, buildPortableModelProfile().portableModelRefDigest);
    assert.equal(m.vertical, VERTICAL);
    assert.equal(m.frontPageCommercialVertical, "COMPUTE_SILICON");
    assert.equal(m.verticalSeparation.isolatedVertical, true);
    assert.equal(m.verticalSeparation.touchesFrontPage, false);
    assert.equal(m.topologicalAnchor.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(m.topologicalAnchor.archiveReadOnly, true);
    assert.equal(m.marketplaceEvidencePack.marketplaceReady, true);
    assert.equal(m.nonMedicalAdvice, true);
    assert.equal(m.clinicalDeploymentStatus, "DECISION_SUPPORT_EVIDENCE_PACK_ONLY");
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
    console.log("PASS C1: GET manifest (KNOW -> KNOW_HOW -> SHOW -> DO, portable Grok/Hy4 namers, COMPUTE_SILICON front-page vertical, non-medical-advice guard) and 400 VERTICAL_SEPARATION_VIOLATION on wrong vertical");
  }

  // C2: end-to-end 4-stage run
  const first = await postRun(runtimeA, { tenantId: tenant, vertical: VERTICAL }, tokenA);
  {
    const c = first.certificate;
    const p = c.payload;
    assert.equal(first.ok, true);
    assert.equal(first.verification.valid, true, first.verification.errors.join("; "));
    assert.equal(verify(c).valid, true);
    assert.equal(p.stages.length, 4);
    assert.deepEqual(p.stages.map((s) => s.stageId), ["KNOW", "KNOW_HOW", "SHOW", "DO"]);
    assert.equal(p.stages[0].prevStageDigest, ORCHESTRA_GENESIS_DIGEST);
    assert.equal(p.stages[1].prevStageDigest, p.stages[0].stageDigest);
    assert.equal(p.stages[2].prevStageDigest, p.stages[1].stageDigest);
    assert.equal(p.stages[3].prevStageDigest, p.stages[2].stageDigest);
    assert.equal(p.stages[1].inputDigest, p.stages[0].stageDigest);
    assert.equal(p.stages[2].inputDigest, p.stages[1].stageDigest);
    assert.equal(p.stages[3].inputDigest, p.stages[2].stageDigest);
    const know = p.stages[0].output;
    assert.equal(know.kind, "KNOW");
    if (know.kind === "KNOW") assert.ok(know.uncertaintyFlags.length >= 2);
    const kh = p.stages[1].output;
    assert.equal(kh.kind, "KNOW_HOW");
    if (kh.kind === "KNOW_HOW") {
      const kinds = new Set(kh.protocolSteps.map((s) => s.kind));
      assert.ok(kinds.has("DIFFERENTIAL_VERIFICATION") && kinds.has("ESCALATION_CHECKLIST") && kinds.has("COUNTERFACTUAL_SAFETY_CHECK"));
    }
    const show = p.stages[2].output;
    assert.equal(show.kind, "SHOW");
    if (show.kind === "SHOW") {
      assert.equal(show.auditProvenance.datasetRepo, "shiyan-dap/founder-z");
      assert.match(show.auditProvenance.archiveRootDigest, /^[0-9a-f]{64}$/);
      assert.equal(show.auditProvenance.knowDigest, p.stages[0].stageDigest);
      assert.equal(show.auditProvenance.knowHowDigest, p.stages[1].stageDigest);
      assert.ok(show.evidenceTrace.length > 0);
    }
    const pack = p.marketplaceEvidencePack;
    assert.equal(pack.marketplaceReady, true);
    assert.equal(pack.vertical, VERTICAL);
    assert.equal(pack.displayOnly, true);
    const doOut = p.stages[3].output;
    if (doOut.kind === "DO") assert.equal(doOut.marketplaceEvidencePackDigest, pack.packDigest);
    assert.equal(p.governanceAudit.policyCheckPassed, true);
    assert.equal(p.governanceAudit.failClosedGateEnforced, true);
    assert.equal(p.governanceAudit.zeroPhiStored, true);
    assert.equal(p.governanceAudit.tenantId, tenant);
    assert.ok(p.governanceAudit.governanceEventId.startsWith("gov-m219-"));
    const ant = p.endogenousAntProjection;
    assert.deepEqual(
      ant.actors.map((a) => a.actorId),
      ["know_sentinel", "know_how_protocol", "show_evidence", "do_action_gate", "WORKBENCH_B", "MARKETPLACE_REGISTRY_K"]
    );
    assert.equal(ant.verifiedEdgeCount, ant.edges.length);
    assert.equal(ant.gateNonOverrideInvariant, true);
    assert.equal(p.safetyBoundary.nonMedicalAdvice, true);
    assert.equal(p.virtualSiliconAnnex, null);
    // Determinism: same input on a fresh tenant reproduces identical stage digests.
    const detSql = new M202InMemorySqlExecutor();
    const detRuntime = new ClinicalOrchestraRuntime({ signingSecret: TEST_SECRET, durableStore: new DurableFeedbackDecisionStore(detSql) });
    const detTok = issueTenantToken(detRuntime, tenant);
    const det = await postRun(detRuntime, { tenantId: tenant, vertical: VERTICAL }, detTok);
    assert.deepEqual(det.certificate.payload.stages.map((s) => s.stageDigest), p.stages.map((s) => s.stageDigest));
    assert.equal(det.certificate.payload.marketplaceEvidencePack.packDigest, pack.packDigest);
    console.log("PASS C2: End-to-end KNOW -> KNOW_HOW -> SHOW -> DO run with chained stage digests, M213 shiyan-dap/founder-z root reference, governance audit, ANT projection and marketplace-ready Evidence Pack");
  }

  // C3: namer parity + gate non-override
  {
    assert.equal(first.certificate.payload.portableModelSelection.selectedNamer, "grok_bot");
    assert.equal(first.certificate.payload.portableModelSelection.selectionSource, "DEFAULT_PORTABLE_NAMER");
    for (const namer of ["grok_bot", "hy4_deep", "grok_fast"]) {
      const r = await postRun(runtimeA, { tenantId: tenant, vertical: VERTICAL, namer }, tokenA);
      const p = r.certificate.payload;
      assert.equal(p.portableModelSelection.selectedNamer, namer);
      assert.ok(p.stages.every((s) => s.namer === namer));
      assert.equal(p.portableModelProfile.portableModelRefDigest, buildPortableModelProfile().portableModelRefDigest);
      assert.equal(p.marketplaceEvidencePack.selectedNamer, namer);
      assert.equal(r.verification.valid, true);
      const doOut = p.stages[3].output;
      assert.equal(doOut.kind, "DO");
      if (doOut.kind === "DO") {
        assert.equal(doOut.gateNonOverrideInvariant, true);
        assert.equal(doOut.humanClinicianSignOffRequired, true);
        assert.equal(doOut.autoClinicalOrderExecution, false);
        assert.ok(doOut.actionChecklist.every((a) => a.autoExecutable === false && a.status === "PENDING_HUMAN_CLINICIAN_SIGN_OFF"));
      }
      assert.equal(p.safetyBoundary.humanClinicianSignOffRequired, true);
      assert.equal(p.safetyBoundary.autoClinicalOrderExecution, false);
      assert.equal(p.commercialSafety.clinicalOrderExecuted, false);
    }
    console.log("PASS C3: Portable Grok/Hy4 namer parity (grok_bot default, hy4_deep, grok_fast) and gateNonOverrideInvariant with humanClinicianSignOffRequired=true, autoClinicalOrderExecution=false");
  }

  // C4: cold restart durability
  {
    const before = await runtimeA.service.durableStore.loadTenantState(tenant);
    const runtimeB = new ClinicalOrchestraRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m219-instance-b",
    });
    const tokenBInst = issueTenantToken(runtimeB, tenant);
    const r = await postRun(runtimeB, { tenantId: tenant, vertical: VERTICAL, instanceId: "m219-instance-b" }, tokenBInst);
    const lin = r.certificate.payload.lineage;
    assert.equal(lin.runSeq, lin.priorRunCount + 1);
    assert.ok(lin.runSeq >= 5);
    assert.equal(lin.m202EpochBefore, before.currentEpoch);
    assert.equal(lin.m202EpochAfter, before.currentEpoch + 1);
    assert.equal(lin.coldRestartHydrated, true);
    assert.equal(lin.lineageContinuous, true);
    assert.equal(lin.prevRunCertificateDigest, lin.priorRunCertificateDigests[lin.priorRunCertificateDigests.length - 1]);
    assert.equal(r.verification.valid, true, r.verification.errors.join("; "));
    const after = await runtimeB.service.durableStore.loadTenantState(tenant);
    assert.equal(after.currentEpoch, before.currentEpoch + 1);
    console.log("PASS C4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B), run seq " + String(lin.runSeq) + ", epoch " + String(lin.m202EpochBefore) + " -> " + String(lin.m202EpochAfter) + ", continuous lineage");
  }

  // C5: fail-closed HTTP auth + tenant isolation
  {
    const noAuth = new ClinicalOrchestraRuntime({ signingSecret: null, durableStore: new DurableFeedbackDecisionStore(new M202InMemorySqlExecutor()) });
    const r503 = await noAuth.handlePost(makePostRequest({ tenantId: tenant }, undefined));
    assert.equal(r503.status, 503);
    assert.equal(await errorCode(r503), "AUTH_NOT_CONFIGURED");

    const rNoTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }));
    assert.equal(rNoTok.status, 401);
    const rBadTok = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, "not-a-token"));
    assert.equal(rBadTok.status, 401);

    const rCross = await runtimeA.handlePost(makePostRequest({ tenantId: tenant }, tokenB));
    assert.equal(rCross.status, 403);

    for (const bad of ["operator", "gpt", "GROK_BOT"]) {
      const r = await runtimeA.handlePost(makePostRequest({ tenantId: tenant, namer: bad }, tokenA));
      assert.equal(r.status, 400);
      assert.equal(await errorCode(r), "INVALID_NAMER");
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

    // Tenant isolation: tenant B starts its own lineage at run 1.
    const rb = await postRun(runtimeA, { tenantId: "tenant-care-b", vertical: VERTICAL }, tokenB);
    assert.equal(rb.certificate.payload.tenantId, "tenant-care-b");
    assert.equal(rb.certificate.payload.lineage.runSeq, 1);
    assert.equal(rb.certificate.payload.lineage.prevRunCertificateDigest, ORCHESTRA_GENESIS_DIGEST);
    assert.equal(rb.verification.valid, true);
    const ok = await postRun(runtimeA, { tenantId: tenant, verticalId: VERTICAL }, tokenA);
    assert.equal(ok.verification.valid, true);
    console.log("PASS C5: Fail-closed HTTP auth (503 / 401 / 403 cross-tenant / 400 INVALID_NAMER, PHI_GUARD_VIOLATION, VERTICAL_SEPARATION_VIOLATION / 200) and tenant isolation");
  }

  // C6: tamper rejection
  {
    const base = first.certificate;
    const payloadTamper = clone(base);
    payloadTamper.payload.issuedAt = payloadTamper.payload.issuedAt + "x";
    const vP = verify(payloadTamper as ClinicalOrchestraCertificate);
    assert.equal(vP.valid, false);
    assert.equal(vP.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) } as ClinicalOrchestraCertificate;
    const vS = verify(sigTamper);
    assert.equal(vS.valid, false);
    assert.equal(vS.signatureMatch, false);

    const stageTamper = clone(base);
    const knowOut = stageTamper.payload.stages[0].output;
    if (knowOut.kind === "KNOW") knowOut.criteriaCount += 1;
    const vStage = verify(resignKeepingSignature(stageTamper));
    assert.equal(vStage.valid, false);
    assert.equal(vStage.stageChainMatch, false);

    const chainTamper = clone(base);
    chainTamper.payload.stages[2].prevStageDigest = flipLastHexChar(base.payload.stages[2].prevStageDigest);
    assert.equal(verify(resignKeepingSignature(chainTamper)).stageChainMatch, false);

    const packTamper = clone(base);
    packTamper.payload.marketplaceEvidencePack.caseRef = "case-ref-tampered";
    const vPack = verify(resignKeepingSignature(packTamper));
    assert.equal(vPack.valid, false);
    assert.equal(vPack.evidencePackMatch, false);

    const packSigTamper = clone(base);
    packSigTamper.payload.marketplaceEvidencePack.packSignature = flipLastHexChar(base.payload.marketplaceEvidencePack.packSignature);
    assert.equal(verify(resignKeepingSignature(packSigTamper)).evidencePackMatch, false);

    const gateTamper = clone(base);
    const d = gateTamper.payload.stages[3].output;
    if (d.kind === "DO") d.autoClinicalOrderExecution = true as false;
    assert.equal(verify(resignKeepingSignature(gateTamper)).valid, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new ClinicalOrchestraRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m219-tamper",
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
    console.log("PASS C6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, stage-chain digest tamper, Evidence Pack digest/signature tamper, gate tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED");
  }

  // C7: Virtual Silicon annex isolation + zero mutations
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
    assert.equal(cs.clinicalOrderExecuted, false);
    assert.equal(cs.acquisitionGate, first.certificate.payload.commercialSafety.acquisitionGate);

    const annexTamper = clone(r.certificate);
    if (annexTamper.payload.virtualSiliconAnnex) annexTamper.payload.virtualSiliconAnnex.mixedIntoCpuLiveMetrics = true as false;
    assert.equal(verify(resignKeepingSignature(annexTamper)).annexIsolationValid, false);
    console.log("PASS C7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly, mixedIntoCpuLiveMetrics=false, needs real board) and zero billing/outbound/clinical-order mutations");
  }

  // C8: forbidden imports, banned terms, honest boundaries
  {
    const banned = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos|\\b" + "pati" + "ent" + "s?\\b", "i");
    const anyType = new RegExp(":\\s*any\\b|\\bas\\s+any\\b|<" + "any>|\\bany\\[\\]");
    for (const rel of NEW_FILES) {
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      assert.equal(banned.test(text), false, "banned term in " + rel);
      assert.equal(anyType.test(text), false, "TypeScript any in " + rel);
      const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((mm) => mm[1]);
      for (const imp of imports) {
        assert.equal(new RegExp("portable-grok-hy4-ant|roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(imp), false, "forbidden import " + imp + " in " + rel);
      }
      assert.equal(new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(rel), false);
    }
    const hb = first.certificate.payload.honestBoundaries as unknown as Record<string, unknown>;
    const hbText = JSON.stringify(hb);
    assert.ok(hbText.includes("SIMULATION_ONLY"));
    assert.ok(hbText.includes("NOT_ESTABLISHED"));
    assert.ok(first.certificate.payload.boundaryStrip.includes("CPU"));
    console.log("PASS C8: Zero forbidden imports, zero banned terms, honest boundaries intact");
  }

  console.log("M219 clinical orchestra verification: 8/8 PASS");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
