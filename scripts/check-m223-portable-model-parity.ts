/**
 * M223 Verification Gate (P1-P8):
 * Portable Grok/Hy4 Drop-In Namer Parity & Fail-Closed Calibration Harness
 * Contract: aethel.portable-model-parity/1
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
  PARITY_GATE_NON_OVERRIDE_INVARIANT,
  PARITY_LINEAGE_GENESIS_DIGEST,
  PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA,
  PORTABLE_MODEL_PARITY_CONTRACT,
  PortableModelParityRuntime,
  buildPortableModelProfile,
  digestOf,
  type PortableModelParityCertificate,
  type PortableModelParityVerificationResult,
} from "../src/lib/portable-model-parity";

const TEST_SECRET = "m223-portable-model-parity-test-secret-0123456789";
const CANONICAL_REF = buildPortableModelProfile().portableModelRefDigest;

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: PortableModelParityCertificate;
  readonly verification: PortableModelParityVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: PortableModelParityRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/portable-model-parity", {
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
  runtime: PortableModelParityRuntime,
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

function resign(cert: PortableModelParityCertificate): PortableModelParityCertificate {
  return { payload: cert.payload, payloadDigest: digestOf(cert.payload), signature: cert.signature };
}

type Mutable = Record<string, unknown>;

async function main(): Promise<void> {
  assert.ok(CANONICAL_REF.startsWith("8cd9f51c"), "canonical portable ref starts with 8cd9f51c");
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new PortableModelParityRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m223-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");

  // P1: GET manifest + vertical separation + invalid namer
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      dropInNamers: { namers: readonly string[]; portableModelRefDigest: string; providerVendorLockIn: boolean };
      parityInvariants: { gateNonOverrideInvariant: boolean; gateNonOverrideStatement: string };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; physicalBoard: string };
      optionalVirtualSiliconAnnex: { substrate: string; physicalBoardStatus: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, PORTABLE_MODEL_PARITY_CONTRACT);
    assert.equal(m.certificateSchema, PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.deepEqual([...m.dropInNamers.namers], ["grok_bot", "grok_fast", "hy4_deep"]);
    assert.equal(m.dropInNamers.portableModelRefDigest, CANONICAL_REF);
    assert.equal(m.dropInNamers.providerVendorLockIn, false);
    assert.equal(m.parityInvariants.gateNonOverrideInvariant, true);
    assert.equal(m.parityInvariants.gateNonOverrideStatement, PARITY_GATE_NON_OVERRIDE_INVARIANT);
    assert.equal(m.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(m.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(m.honestBoundaries.physicalBoard, "needs real board");
    assert.equal(m.optionalVirtualSiliconAnnex.substrate, "SIMULATION_ONLY");

    for (const v of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE"]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", verticalId: v }, tokenA)
      );
      assert.equal(res.status, 400);
      assert.equal(await errorCode(res), "VERTICAL_SEPARATION_VIOLATION");
    }
    const badSets: unknown[] = [["operator"], ["grok_bot", "gpt_unknown"], [], "grok_bot", ["grok_bot", "grok_bot"], ["GROK_BOT"]];
    for (const namers of badSets) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", namers }, tokenA)
      );
      assert.equal(res.status, 400, "namers=" + JSON.stringify(namers));
      assert.equal(await errorCode(res), "INVALID_NAMER");
    }
    console.log(
      "PASS P1: GET manifest (3 drop-in namers grok_bot/grok_fast/hy4_deep, portableModelRefDigest=" +
        CANONICAL_REF.slice(0, 12) +
        ", COMPUTE_SILICON) + 400 VERTICAL_SEPARATION_VIOLATION + 400 INVALID_NAMER"
    );
  }

  // P2: Live 3-namer parity run
  let certA: PortableModelParityCertificate;
  {
    const body = await postRun(
      runtimeA,
      {
        tenantId: "tenant-compute-a",
        verticalId: "COMPUTE_SILICON",
        expectedPortableModelRefDigest: CANONICAL_REF,
      },
      tokenA
    );
    assert.equal(body.ok, true);
    assert.equal(body.contract, PORTABLE_MODEL_PARITY_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    assert.equal(p.schema, PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA);
    assert.deepEqual([...p.parityMatrix.namers], ["grok_bot", "grok_fast", "hy4_deep"]);
    assert.equal(p.namerRuns.length, 3);
    for (const r of p.namerRuns) {
      assert.equal(r.portableModelRefDigest, CANONICAL_REF);
      assert.equal(r.selectedNamer, r.namer);
      assert.equal(r.m218CertificateValid, true);
      assert.equal(r.substrate, "CPU_LIVE");
      assert.equal(r.allBitExactParity, true);
      assert.equal(r.m172BitExactParityPassRate, 1);
      assert.equal(r.totalTrialsPassingParity, r.totalPairedTrials);
      assert.ok(r.totalPairedTrials > 0);
      assert.equal(r.gateNonOverrideInvariant, true);
      assert.ok(r.intSortFinalMedianNetImprovementRatio !== null && r.intSortFinalMedianNetImprovementRatio > 1);
    }
    const v = p.parityVerdict;
    assert.equal(v.identicalPortableModelRefDigest, true);
    assert.equal(v.dropInPortabilityVerified, true);
    assert.equal(v.providerVendorLockIn, false);
    assert.equal(v.allBitExactParityAcrossNamers, true);
    assert.equal(v.identicalM172ParityAcrossNamers, true);
    assert.equal(v.minM172BitExactParityPassRate, 1);
    assert.equal(v.gateNonOverrideInvariant, true);
    assert.equal(v.verifiedIntSortNetImprovementAcrossNamers, true);
    assert.equal(p.calibrationConsistency.withinThreshold, true);
    assert.equal(p.lineage.runSeq, 1);
    assert.equal(p.lineage.prevRunCertificateDigest, PARITY_LINEAGE_GENESIS_DIGEST);
    assert.equal(p.virtualSiliconAnnex, null);

    // Configurable subset
    const sub = await postRun(
      runtimeA,
      { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON", namers: ["hy4_deep", "grok_fast"] },
      tokenB
    );
    assert.equal(sub.verification.valid, true, JSON.stringify(sub.verification.errors));
    assert.deepEqual([...sub.certificate.payload.parityMatrix.namers], ["hy4_deep", "grok_fast"]);
    assert.equal(sub.certificate.payload.portableModelRefDigest, CANONICAL_REF);

    console.log(
      "PASS P2: Live 3-namer parity on CPU_LIVE (identical portableModelRefDigest=" +
        CANONICAL_REF.slice(0, 12) +
        ", M172 bit-exact pass rate 100% x3, trials=" +
        p.namerRuns.map((r) => String(r.totalTrialsPassingParity) + "/" + String(r.totalPairedTrials)).join(",") +
        ", gateNonOverrideInvariant=true, int-sort net improvement per namer=" +
        p.namerRuns.map((r) => String(r.intSortFinalMedianNetImprovementRatio) + "x").join(",") +
        ", observedCalibrationSpread=" +
        String(p.calibrationConsistency.observedCalibrationSpread) +
        ", parityMatrixDigest=" +
        p.parityMatrix.parityMatrixDigest.slice(0, 12) +
        ") + configurable subset"
    );
  }

  // P3: Fail-closed calibration drift & expected-digest mismatch rejection
  {
    const before = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const resSpread = await runtimeA.handlePost(
      makePostRequest(
        { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", simulatedCalibrationSpread: 20 },
        tokenA
      )
    );
    assert.equal(resSpread.status, 409);
    assert.equal(await errorCode(resSpread), "CALIBRATION_DRIFT_REJECTED");

    const resTight = await runtimeA.handlePost(
      makePostRequest(
        { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", simulatedCalibrationSpread: 0.001, maxCalibrationSpread: 0.0005 },
        tokenA
      )
    );
    assert.equal(resTight.status, 409);
    assert.equal(await errorCode(resTight), "CALIBRATION_DRIFT_REJECTED");

    const resDigest = await runtimeA.handlePost(
      makePostRequest(
        { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON", expectedPortableModelRefDigest: flipLastHexChar(CANONICAL_REF) },
        tokenA
      )
    );
    assert.equal(resDigest.status, 409);
    assert.equal(await errorCode(resDigest), "CALIBRATION_DRIFT_REJECTED");

    const resBadThreshold = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", maxCalibrationSpread: -1 }, tokenA)
    );
    assert.equal(resBadThreshold.status, 400);
    assert.equal(await errorCode(resBadThreshold), "INVALID_CALIBRATION_THRESHOLD");

    const after = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const runsAfter = after.decisionRecords.filter((d) => d.payload.rationale.startsWith("M223_PORTABLE_MODEL_PARITY:"));
    const runsBefore = before.decisionRecords.filter((d) => d.payload.rationale.startsWith("M223_PORTABLE_MODEL_PARITY:"));
    assert.equal(runsAfter.length, runsBefore.length, "rejected runs do not persist M223 lineage");

    console.log(
      "PASS P3: Fail-closed 409 CALIBRATION_DRIFT_REJECTED (injected spread 20 > default ceiling 10, tightened threshold, expected portable ref digest mismatch) + 400 INVALID_CALIBRATION_THRESHOLD; no lineage persisted on rejection"
    );
  }

  // P4: Cold-restart M202 SQL durability
  let certB: PortableModelParityCertificate;
  {
    const storeA = new DurableFeedbackDecisionStore(sharedSql);
    const stateA = await storeA.loadTenantState("tenant-compute-a");
    const runtimeB = new PortableModelParityRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m223-instance-b",
    });
    const tokenA2 = issueTenantToken(runtimeB, "tenant-compute-a");
    const body = await postRun(runtimeB, { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenA2);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const l = certB.payload.lineage;
    assert.equal(l.runSeq, 2);
    assert.equal(l.prevRunCertificateDigest, certA.payloadDigest);
    assert.equal(l.prevLineageDigest, certA.payload.lineage.lineageDigest);
    assert.equal(l.coldRestartHydrated, true);
    assert.equal(l.lineageContinuous, true);
    assert.ok(l.m202EpochBefore >= stateA.currentEpoch);
    assert.ok(l.m202EpochAfter > l.m202EpochBefore);
    assert.ok(certB.payload.parityMatrix.parityMatrixDigest.length === 64);
    console.log(
      "PASS P4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B, runSeq 1 -> 2, lineage continuous, coldRestartHydrated=true, M202 epoch " +
        String(l.m202EpochBefore) +
        " -> " +
        String(l.m202EpochAfter) +
        ")"
    );
  }

  // P5: Fail-closed HTTP auth & tenant isolation
  {
    const resCross = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(resCross.status, 403);

    const unconfigured = new PortableModelParityRuntime({ signingSecret: null });
    const res503 = await unconfigured.handlePost(makePostRequest({ tenantId: "tenant-x" }, "placeholder-token"));
    assert.equal(res503.status, 503);
    assert.equal(await errorCode(res503), "AUTH_NOT_CONFIGURED");

    const res401 = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }));
    assert.equal(res401.status, 401);
    const resBadToken = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a" }, "not-a-valid-token"));
    assert.equal(resBadToken.status, 401);

    const res400 = await runtimeA.handlePost(makePostRequest(null, tokenA, "{bad-json"));
    assert.equal(res400.status, 400);

    const resBadLicense = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", licenseId: "UNLICENSED-9.9" }, tokenA)
    );
    assert.equal(resBadLicense.status, 400);

    assert.equal((await runtimeA.handleGet()).status, 200);

    const tenantBState = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-b");
    const tenantBRuns = tenantBState.decisionRecords.filter((d) =>
      d.payload.rationale.startsWith("M223_PORTABLE_MODEL_PARITY:")
    );
    assert.equal(tenantBRuns.length, 1);
    const bodyB2 = await postRun(runtimeA, { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON" }, tokenB);
    assert.equal(bodyB2.verification.valid, true);
    assert.equal(bodyB2.certificate.payload.lineage.runSeq, 2);
    assert.equal(bodyB2.certificate.payload.tenantId, "tenant-compute-b");

    console.log(
      "PASS P5: Fail-closed HTTP auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 403 cross-tenant, 400 invalid JSON/license, 200) + tenant isolation (Tenant B lineage independent)"
    );
  }

  // P6: Tamper rejection
  {
    const verify = (c: PortableModelParityCertificate): PortableModelParityVerificationResult =>
      runtimeA.service.verifyCertificate(c, TEST_SECRET);
    const base = certB;
    assert.equal(verify(base).valid, true);

    const payloadTamper = clone(base);
    (payloadTamper.payload as unknown as Mutable).issuedAt = base.payload.issuedAt + "x";
    const vPayload = verify(payloadTamper);
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    const sigTamper = { ...clone(base), signature: flipLastHexChar(base.signature) };
    const vSig = verify(sigTamper);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    const matrixTamper = clone(base);
    (matrixTamper.payload.parityMatrix as unknown as Mutable).parityMatrixDigest = flipLastHexChar(
      base.payload.parityMatrix.parityMatrixDigest
    );
    const vMatrix = verify(resign(matrixTamper));
    assert.equal(vMatrix.parityMatrixMatch, false);
    assert.equal(vMatrix.valid, false);

    const rowTamper = clone(base);
    const rows = rowTamper.payload.parityMatrix.rows as unknown as Mutable[];
    rows[1].totalTrialsPassingParity = (rows[1].totalTrialsPassingParity as number) - 1;
    assert.equal(verify(resign(rowTamper)).parityMatrixMatch, false);

    const namerTamper = clone(base);
    const nrows = namerTamper.payload.parityMatrix.rows as unknown as Mutable[];
    nrows[0].portableModelRefDigest = flipLastHexChar(nrows[0].portableModelRefDigest as string);
    const mt = namerTamper.payload.parityMatrix as unknown as Mutable;
    mt.parityMatrixDigest = digestOf({
      schema: namerTamper.payload.parityMatrix.schema,
      canonicalPortableModelRefDigest: namerTamper.payload.parityMatrix.canonicalPortableModelRefDigest,
      namers: namerTamper.payload.parityMatrix.namers,
      rows: namerTamper.payload.parityMatrix.rows,
    });
    const vNamer = verify(resign(namerTamper));
    assert.equal(vNamer.portableModelRefMatch, false);
    assert.equal(vNamer.valid, false);

    const runTamper = clone(base);
    const runs = runTamper.payload.namerRuns as unknown as Mutable[];
    runs[2].finalMeanCalibrationError = (runs[2].finalMeanCalibrationError as number) + 0.25;
    assert.equal(verify(resign(runTamper)).valid, false);

    const lineageTamper = clone(base);
    (lineageTamper.payload.lineage as unknown as Mutable).lineageDigest = flipLastHexChar(base.payload.lineage.lineageDigest);
    assert.equal(verify(resign(lineageTamper)).lineageMatch, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new PortableModelParityRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m223-tamper",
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
      "PASS P6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, parity matrix digest tamper, parity row tamper, namer digest tamper (re-sealed matrix), embedded namer run tamper, lineage tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // P7: Optional SIMULATION_ONLY Virtual Silicon annex isolated & zero mutations
  let certAnnex: PortableModelParityCertificate;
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
    assert.equal(annex.sourceAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.sourceAnnex.mixedIntoCpuLiveMetrics, false);
    for (const r of certAnnex.payload.namerRuns) assert.equal(r.substrate, "CPU_LIVE");
    assert.equal(certAnnex.payload.lineage.runSeq, 3);

    for (const cert of [certA, certB, certAnnex]) {
      const s = cert.payload.commercialSafety;
      assert.equal(s.billingMutationExecuted, false);
      assert.equal(s.stripeWritesExecuted, false);
      assert.equal(s.outboundExecuted, false);
      assert.equal(s.humanApprovalExecuted, false);
      assert.equal(s.huggingFaceWritesExecuted, false);
      assert.equal(s.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      for (const r of cert.payload.namerRuns) {
        assert.equal(r.m218Certificate.payload.commercialSafety.huggingFaceWritesExecuted, false);
        assert.equal(r.m218Certificate.payload.commercialSafety.billingMutationExecuted, false);
      }
    }
    console.log(
      "PASS P7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, physical board 'needs real board') & zero billing/outbound/HF-write mutations"
    );
  }

  // P8: Zero forbidden imports, zero banned terms, zero any, honest boundaries
  {
    const filesToScan = [
      "src/lib/portable-model-parity/contract.ts",
      "src/lib/portable-model-parity/service.ts",
      "src/lib/portable-model-parity/http.ts",
      "src/lib/portable-model-parity/index.ts",
      "src/app/api/v1/orchestrator/portable-model-parity/route.ts",
      "scripts/check-m223-portable-model-parity.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core|customer-execution|unified-proof-evidence|topological-lineage-integrity)/i,
    ];
    const bannedTermPatterns = [
      new RegExp("\\bl" + "ayer\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\bpatients?\\b", "i"),
      new RegExp(":\\s*a" + "ny\\b"),
      new RegExp("\\bas\\s+a" + "ny\\b"),
    ];
    for (const rel of filesToScan) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      for (const pat of forbiddenImportPatterns) {
        assert.equal(pat.test(src), false, "Forbidden import in " + rel + ": " + String(pat));
      }
      for (const pat of bannedTermPatterns) {
        assert.equal(pat.test(src), false, "Banned term in " + rel + ": " + String(pat));
      }
      for (const line of src.split("\n")) {
        const imp = /from\s+["']([^"']+)["']/.exec(line);
        if (imp) {
          assert.equal(
            new RegExp("roe|mis" + "diag" + "nos|global-snapshot|/global/", "i").test(imp[1]),
            false,
            "protected import path in " + rel
          );
        }
      }
    }
    for (const cert of [certA, certB, certAnnex]) {
      assert.equal(cert.payload.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
      assert.equal(cert.payload.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
      assert.equal(cert.payload.honestBoundaries.physicalBoard, "needs real board");
      assert.equal(cert.payload.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    }
    console.log("PASS P8: Zero forbidden imports, zero banned terms, zero any, honest boundaries verified");
  }

  console.log("ALL M223 CHECKS PASSED (8/8: P1-P8)");
}

main().catch((err: unknown) => {
  console.error("M223 verification failed:", err);
  process.exit(1);
});
