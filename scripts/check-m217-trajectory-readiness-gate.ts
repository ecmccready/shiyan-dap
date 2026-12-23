/**
 * M217 Verification Gate (Q1-Q8):
 * Comprehensive Trajectory Audit, Polish & Production Readiness Gate
 * Contract: aethel.trajectory-readiness-gate/1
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
  TRAJECTORY_GATE_IDS,
  TRAJECTORY_GENESIS_DIGEST,
  TRAJECTORY_READINESS_CERTIFICATE_SCHEMA,
  TRAJECTORY_READINESS_GATE_CONTRACT,
  TrajectoryReadinessRuntime,
  renderTrajectoryReadinessMarkdown,
  verifyTrajectoryReadinessCertificate,
  type TrajectoryReadinessCertificate,
  type TrajectoryReadinessVerificationResult,
} from "../src/lib/trajectory-readiness-gate";

const TEST_SECRET = "m217-trajectory-readiness-test-secret-0123456789";

interface AuditResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: TrajectoryReadinessCertificate;
  readonly verification: TrajectoryReadinessVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: TrajectoryReadinessRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/trajectory-readiness", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

async function postAudit(
  runtime: TrajectoryReadinessRuntime,
  body: Record<string, unknown>,
  token: string
): Promise<AuditResponseBody> {
  const res = await runtime.handlePost(makePostRequest(body, token));
  assert.equal(res.status, 200, "Expected 200 from trajectory readiness POST");
  return (await res.json()) as AuditResponseBody;
}

function configuredEnvSecretValues(): string[] {
  const out: string[] = [];
  for (const name of ["AETHEL_AGENT_TOKEN_SECRET", "DATABASE_URL", "POSTGRES_URL"]) {
    const v = process.env[name];
    if (typeof v === "string" && v.trim().length >= 6) out.push(v.trim());
  }
  return out;
}

function assertNoSecretExposure(serialized: string, label: string): void {
  for (const v of configuredEnvSecretValues()) {
    assert.equal(serialized.includes(v), false, label + " exposed a configured env value");
  }
  assert.equal(serialized.includes(TEST_SECRET), false, label + " exposed the signing secret");
  assert.equal(/postgres(ql)?:\/\//i.test(serialized), false, label + " exposed a database URL");
}

function gateSummary(cert: TrajectoryReadinessCertificate): string {
  return cert.payload.readinessGate.checks
    .map((c) => c.gateId.split("_")[0] + "=" + String(c.passed))
    .join(" ");
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new TrajectoryReadinessRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m217-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");

  // Q1: GET manifest 10-point gate, honesty boundaries, boolean-only preflight, vertical separation
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const raw = await resGet.text();
    assertNoSecretExposure(raw, "GET manifest");
    const m = JSON.parse(raw) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      trajectoryReadinessGate: { totalChecks: number; failClosed: boolean; checks: { gateId: string }[] };
      stackInventory: { milestone: string }[];
      operatorPreflight: Record<string, unknown>;
      huggingFaceArchive: { datasetRepo: string; readOnly: boolean; unauthenticatedWritesPermitted: boolean };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; scp4d: string; physicalChip: string; physicalBoard: string; acquisitionGate: string };
      optionalVirtualSiliconAnnex: { substrate: string; evidenceOnly: boolean };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, TRAJECTORY_READINESS_GATE_CONTRACT);
    assert.equal(m.certificateSchema, TRAJECTORY_READINESS_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.equal(m.trajectoryReadinessGate.totalChecks, 10);
    assert.equal(m.trajectoryReadinessGate.failClosed, true);
    assert.deepEqual(m.trajectoryReadinessGate.checks.map((c) => c.gateId), [...TRAJECTORY_GATE_IDS]);
    assert.deepEqual(
      m.stackInventory.map((s) => s.milestone),
      ["M202", "M206", "M207", "M209", "M210", "M211", "M212", "M213"]
    );
    assert.equal(m.huggingFaceArchive.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(m.huggingFaceArchive.readOnly, true);
    assert.equal(m.huggingFaceArchive.unauthenticatedWritesPermitted, false);
    const pre = m.operatorPreflight;
    assert.equal(typeof pre.authSecretConfigured, "boolean");
    assert.equal(typeof pre.postgresConfigured, "boolean");
    assert.equal(pre.failClosedWhenUnconfigured, true);
    assert.equal(pre.secretValuesExposed, false);
    assert.ok(
      pre.operatorRuntimeReadiness === "OPERATOR_RUNTIME_READY" ||
        pre.operatorRuntimeReadiness === "CODE_READY_PENDING_OPERATOR_AUTH_SECRET"
    );
    assert.equal(pre.operatorRuntimeReadiness === "OPERATOR_RUNTIME_READY", pre.authSecretConfigured);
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
      "PASS Q1: GET manifest 10-point gate (" +
        m.trajectoryReadinessGate.checks.length +
        " checks), stack inventory " +
        m.stackInventory.map((s) => s.milestone).join("/") +
        ", boolean-only operator preflight (authSecretConfigured=" +
        String(pre.authSecretConfigured) +
        ", postgresConfigured=" +
        String(pre.postgresConfigured) +
        ", " +
        String(pre.operatorRuntimeReadiness) +
        ", no secret exposure), honesty boundaries & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON"
    );
  }

  // Q2: Consolidated stack execution passing 10/10 gate
  let certA: TrajectoryReadinessCertificate;
  {
    const body = await postAudit(
      runtimeA,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.ok, true);
    assert.equal(body.contract, TRAJECTORY_READINESS_GATE_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    assert.equal(p.schema, TRAJECTORY_READINESS_CERTIFICATE_SCHEMA);
    assert.equal(p.auditSeq, 1);
    assert.equal(p.prevCertificateDigest, TRAJECTORY_GENESIS_DIGEST);
    assert.equal(p.virtualSiliconAnnex, null);

    const failed = p.readinessGate.checks.filter((c) => !c.passed);
    assert.equal(
      p.readinessGate.passedChecks,
      10,
      "Gate failures: " + JSON.stringify(failed.map((c) => c.gateId + ": " + c.evidence))
    );
    assert.equal(p.readinessGate.allPassed, true);
    assert.equal(p.readinessGate.verdict, "TRAJECTORY_READINESS_GATE_PASSED");

    assert.equal(p.hfAnchor.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(p.hfAnchor.readOnly, true);
    assert.equal(p.hfAnchor.certificateSignatureValid, true);
    assert.equal(p.cpuLive.substrate, "CPU_LIVE");
    assert.equal(p.cpuLive.allBitExactParity, true);
    assert.equal(p.cpuLive.totalTrialsPassingParity, p.cpuLive.totalPairedTrials);
    assert.equal(p.cpuLive.allTrialsFullCostVerified, true);
    const intSort = p.cpuLive.familySummaries.find((f) => f.familyId === "int-sort");
    assert.ok(intSort);
    assert.ok(intSort.medianNetImprovementRatio > 1.0);
    assert.equal(p.experienceReuse.certificateSignatureValid, true);
    assert.equal(p.experienceReuse.zeroLeakagePassed, true);
    assert.equal(p.experienceReuse.leakedTokenCount, 0);
    assert.equal(p.flywheel.recordSignatureValid, true);
    assert.equal(p.flywheel.provenanceUnbroken, true);
    assert.equal(p.governance.envelopeSignatureValid, true);
    assert.equal(p.governance.repeatableProofAttached, true);
    for (const f of p.cpuLive.familySummaries) {
      assert.ok(
        f.verdict === "TOPOLOGY_VALUE_VERIFIED" ||
          (f.netRegretProtected && f.selectedTopology === "LINEAR_BASELINE_TOPOLOGY"),
        "family must be verified or baseline-retained fail-closed"
      );
      if (f.verdict !== "TOPOLOGY_VALUE_VERIFIED") {
        assert.ok(f.medianNetImprovementRatio <= 1.0 || f.verdict === "BASELINE_RETAINED_FAIL_CLOSED" || f.verdict === "PARITY_BLOCKED_FAIL_CLOSED");
      }
    }

    console.log(
      "PASS Q2: Consolidated stack execution (M213 HF anchor " +
        p.hfAnchor.archiveRootDigest.slice(0, 12) +
        " + M211 zero-leakage reuse [inspected " +
        String(p.experienceReuse.inspectedTokenCount) +
        ", leaked 0] + M210 CPU_LIVE parity " +
        String(p.cpuLive.totalTrialsPassingParity) +
        "/" +
        String(p.cpuLive.totalPairedTrials) +
        " + M212 provenance + M206 governance) passing " +
        String(p.readinessGate.passedChecks) +
        "/10 [" +
        gateSummary(certA) +
        "]; int-sort=" +
        String(intSort.medianNetImprovementRatio) +
        "x " +
        intSort.verdict +
        "; families " +
        p.cpuLive.familySummaries.map((f) => f.familyId + ":" + f.verdict).join(",") +
        "; m206 repeatableVerified=" +
        String(p.governance.repeatableNetImprovementVerified)
    );
  }

  // Q3: Cold-restart M202 SQL durability
  let certB: TrajectoryReadinessCertificate;
  {
    const runtimeB = new TrajectoryReadinessRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m217-instance-b-cold-restart",
    });
    const body = await postAudit(
      runtimeB,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const a = certA.payload;
    const b = certB.payload;
    assert.equal(b.auditSeq, a.auditSeq + 1);
    assert.equal(b.prevCertificateDigest, certA.payloadDigest);
    assert.deepEqual(b.durableContinuity.priorAuditCertificateDigests, [certA.payloadDigest]);
    assert.equal(b.durableContinuity.coldRestartHydrated, true);
    assert.equal(b.durableContinuity.auditLineageContinuous, true);
    assert.ok(b.durableContinuity.m202EpochBeforeAudit >= a.durableContinuity.m202EpochAfterAudit);
    assert.ok(b.durableContinuity.m202EpochAfterAudit > a.durableContinuity.m202EpochAfterAudit);
    assert.equal(b.instanceId, "m217-instance-b-cold-restart");
    assert.equal(b.hfAnchor.archiveRootDigest, a.hfAnchor.archiveRootDigest);
    assert.notEqual(
      b.durableContinuity.trajectoryAuditLineageDigest,
      a.durableContinuity.trajectoryAuditLineageDigest
    );
    assert.equal(b.readinessGate.passedChecks, 10, gateSummary(certB));

    const rehydrated = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const marker = "M217_TRAJECTORY_READINESS_AUDIT:";
    const persisted = rehydrated.decisionRecords
      .filter((d) => d.payload.rationale.startsWith(marker))
      .map((d) => JSON.parse(d.payload.rationale.slice(marker.length)) as { certificateDigest: string });
    assert.deepEqual(
      persisted.map((x) => x.certificateDigest),
      [certA.payloadDigest, certB.payloadDigest]
    );

    console.log(
      "PASS Q3: Cold-restart M202 SQL durability (Instance A epoch " +
        String(a.durableContinuity.m202EpochAfterAudit) +
        " -> SQL -> Instance B epoch " +
        String(b.durableContinuity.m202EpochBeforeAudit) +
        " -> " +
        String(b.durableContinuity.m202EpochAfterAudit) +
        ", auditSeq " +
        String(a.auditSeq) +
        "->" +
        String(b.auditSeq) +
        ", prev=" +
        b.prevCertificateDigest.slice(0, 12) +
        " == A digest, lineage digest " +
        b.durableContinuity.trajectoryAuditLineageDigest.slice(0, 12) +
        ", gate " +
        String(b.readinessGate.passedChecks) +
        "/10)"
    );
  }

  // Q4: Fail-closed HTTP auth & tenant isolation
  {
    const resCross = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(resCross.status, 403);

    const unconfigured = new TrajectoryReadinessRuntime({ signingSecret: null });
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

    const bodyB = await postAudit(
      runtimeA,
      { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON", licenseId: "SHIYAN-OPEN-EVAL-1.0" },
      tokenB
    );
    assert.equal(bodyB.verification.valid, true, JSON.stringify(bodyB.verification.errors));
    assert.equal(bodyB.certificate.payload.auditSeq, 1);
    assert.equal(bodyB.certificate.payload.prevCertificateDigest, TRAJECTORY_GENESIS_DIGEST);
    assert.equal(bodyB.certificate.payload.flywheel.licenseId, "SHIYAN-OPEN-EVAL-1.0");
    assert.equal(bodyB.certificate.payload.durableContinuity.priorAuditCount, 0);

    console.log(
      "PASS Q4: Fail-closed HTTP auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 403 cross-tenant, 400 invalid JSON/resolution/license, 200 GET/POST) + Tenant B audit lineage isolated at genesis (gate " +
        String(bodyB.certificate.payload.readinessGate.passedChecks) +
        "/10)"
    );
  }

  // Q5: Tamper rejection
  {
    const p = certB.payload;
    const vPayload = verifyTrajectoryReadinessCertificate(
      { ...certB, payload: { ...p, auditSeq: p.auditSeq + 1 } },
      TEST_SECRET
    );
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    const vSig = verifyTrajectoryReadinessCertificate(
      { ...certB, signature: flipLastHexChar(certB.signature) },
      TEST_SECRET
    );
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    const vGate = verifyTrajectoryReadinessCertificate(
      {
        ...certB,
        payload: {
          ...p,
          readinessGate: { ...p.readinessGate, gateDigest: flipLastHexChar(p.readinessGate.gateDigest) },
        },
      },
      TEST_SECRET
    );
    assert.equal(vGate.valid, false);
    assert.equal(vGate.gateDigestMatch, false);

    const flippedChecks = p.readinessGate.checks.map((c, i) => (i === 3 ? { ...c, passed: !c.passed } : c));
    const vGateCheck = verifyTrajectoryReadinessCertificate(
      { ...certB, payload: { ...p, readinessGate: { ...p.readinessGate, checks: flippedChecks } } },
      TEST_SECRET
    );
    assert.equal(vGateCheck.valid, false);
    assert.equal(vGateCheck.gateDigestMatch, false);

    const vRoot = verifyTrajectoryReadinessCertificate(
      {
        ...certB,
        payload: { ...p, hfAnchor: { ...p.hfAnchor, archiveRootDigest: flipLastHexChar(p.hfAnchor.archiveRootDigest) } },
      },
      TEST_SECRET
    );
    assert.equal(vRoot.valid, false);
    assert.equal(vRoot.payloadDigestMatch, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new TrajectoryReadinessRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m217-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postAudit(tamperRuntime, { tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken);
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
      "PASS Q5: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, gate digest tamper (digest + flipped check), HF archive root tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // Q6: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated
  let certAnnex: TrajectoryReadinessCertificate;
  {
    const body = await postAudit(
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
    assert.equal(annex.hardwareReadiness, "NOT_ESTABLISHED");
    assert.equal(annex.physicalBoardStatus, "needs real board");
    assert.deepEqual(annex.hierarchyOrder, ["CELL", "CLUSTER", "GLOBAL"]);
    assert.equal(annex.sourceAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(annex.sourceAnnex.mixedIntoCpuLiveMetrics, false);
    assert.equal(certAnnex.payload.cpuLive.substrate, "CPU_LIVE");
    assert.equal(certAnnex.payload.cpuLive.allBitExactParity, true);
    assert.equal(body.verification.annexIsolationValid, true);
    assert.equal(certAnnex.payload.auditSeq, 3);

    const tamperedAnnex = verifyTrajectoryReadinessCertificate(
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
      "PASS Q6: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, NOT_A_PHYSICAL_CHIP_BENCHMARK, hardwareReadiness=NOT_ESTABLISHED, physicalBoardStatus='" +
        annex.physicalBoardStatus +
        "', gate " +
        String(certAnnex.payload.readinessGate.passedChecks) +
        "/10)"
    );
  }

  // Q7: Zero billing, zero outbound mutations, zero unauthenticated HF writes, zero secret exposure
  {
    for (const cert of [certA, certB, certAnnex]) {
      const p = cert.payload;
      const v = verifyTrajectoryReadinessCertificate(cert, TEST_SECRET);
      assert.equal(v.valid, true, JSON.stringify(v.errors));
      assert.equal(p.commercialSafety.billingMutationExecuted, false);
      assert.equal(p.commercialSafety.stripeWritesExecuted, false);
      assert.equal(p.commercialSafety.outboundExecuted, false);
      assert.equal(p.commercialSafety.humanApprovalExecuted, false);
      assert.equal(p.commercialSafety.huggingFaceWritesExecuted, false);
      assert.equal(p.commercialSafety.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      assert.equal(p.hfAnchor.unauthenticatedWritesPermitted, false);
      assert.equal(p.hfAnchor.huggingFaceWritesExecuted, false);
      assert.equal(p.experienceReuse.billingMutationExecuted, false);
      assert.equal(p.flywheel.outboundExecuted, false);
      assert.equal(p.operatorPreflight.secretValuesExposed, false);
      assertNoSecretExposure(JSON.stringify(cert), "certificate");
      assertNoSecretExposure(JSON.stringify(p.operatorPreflight), "operator preflight");
    }
    const md1 = renderTrajectoryReadinessMarkdown(certAnnex);
    const md2 = renderTrajectoryReadinessMarkdown(certAnnex);
    assert.equal(md1, md2);
    assert.ok(md1.includes(certAnnex.payload.hfAnchor.archiveRootDigest));
    assert.ok(md1.includes("needs real board"));
    assertNoSecretExposure(md1, "markdown");

    console.log(
      "PASS Q7: Zero billing/Stripe/outbound/human-approval mutations, zero unauthenticated HF writes, zero secret exposure in manifest, certificate, preflight, and markdown"
    );
  }

  // Q8: Zero forbidden imports, zero banned terms, honest boundaries
  {
    const filesToScan = [
      "src/lib/trajectory-readiness-gate/contract.ts",
      "src/lib/trajectory-readiness-gate/service.ts",
      "src/lib/trajectory-readiness-gate/http.ts",
      "src/lib/trajectory-readiness-gate/index.ts",
      "src/app/api/v1/orchestrator/trajectory-readiness/route.ts",
      "scripts/check-m217-trajectory-readiness-gate.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core|customer-execution|unified-proof-evidence)/i,
      /from\s+["'][^"']*(?:recursive-self-global|workbench-commercial-utilization|workbench-utilization)/i,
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
    console.log("PASS Q8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M217 CHECKS PASSED (8/8: Q1-Q8)");
}

main().catch((err: unknown) => {
  console.error("M217 verification failed:", err);
  process.exit(1);
});
