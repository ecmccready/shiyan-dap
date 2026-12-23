/**
 * M215 Verification Gate (W1-W8):
 * Generalized Workbench Runtime Wire & Compute/Silicon First-Vertical
 * Commercial Utilization
 * Contract: aethel.workbench-commercial-utilization/1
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
  UTILIZATION_GENESIS_DIGEST,
  WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA,
  WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT,
  WORKBENCH_PIPELINE_STAGES,
  WorkbenchCommercialUtilizationRuntime,
  renderWorkbenchUtilizationMarkdown,
  type UtilizationVerificationResult,
  type WorkbenchCommercialUtilizationCertificate,
} from "../src/lib/workbench-commercial-utilization";

const TEST_SECRET = "m215-workbench-utilization-test-secret-0123456789";
const MARKER = "M215_WORKBENCH_COMMERCIAL_UTILIZATION:";

interface UtilizationResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: WorkbenchCommercialUtilizationCertificate;
  readonly verification: UtilizationVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: WorkbenchCommercialUtilizationRuntime, tenantId: string): string {
  const issued = runtime.identity.issueToken({
    agentId: "agent-" + tenantId,
    tenantId,
    role: "OPERATOR",
    scopes: ["orchestrator:evidence"],
    ttlSeconds: 3600,
  });
  return issued.token;
}

function makePostRequest(body: Record<string, unknown> | null, token?: string, rawBody?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  return new Request("http://localhost/api/v1/orchestrator/workbench-utilization", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

async function postUtilization(
  runtime: WorkbenchCommercialUtilizationRuntime,
  body: Record<string, unknown>,
  token: string
): Promise<UtilizationResponseBody> {
  const res = await runtime.handlePost(makePostRequest(body, token));
  const json = (await res.json()) as UtilizationResponseBody;
  assert.equal(res.status, 200, "Expected 200 from utilization POST: " + JSON.stringify(json).slice(0, 600));
  return json;
}

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new WorkbenchCommercialUtilizationRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m215-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");

  // W1: GET manifest generalized Workbench pipeline, vertical registry separation,
  // honesty boundaries, and 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      adapterProfile: { verticalAgnostic: boolean; profileDigest: string; horizontalGovernanceAttachedToEveryRun: boolean };
      pipeline: { stages: string[]; stageCount: number };
      verticalRegistry: { verticalId: string; status: string; frontDoorExecutionAllowed: boolean }[];
      acceptanceGate: { checks: string[]; failClosed: boolean };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; scp4d: string; physicalChip: string; physicalBoard: string; acquisitionGate: string };
      optionalVirtualSiliconAnnex: { substrate: string; evidenceOnly: boolean };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT);
    assert.equal(m.certificateSchema, WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.equal(m.adapterProfile.verticalAgnostic, true);
    assert.equal(m.adapterProfile.horizontalGovernanceAttachedToEveryRun, true);
    assert.deepEqual(m.pipeline.stages, [
      "COMMERCIAL_ENTRY",
      "WORKSPACE_A_ORCHESTRATION",
      "WORKBENCH_B_EXECUTION",
      "PROOF_VERIFICATION",
      "COMMERCIAL_ACCEPTANCE",
      "PAID_CONVERSION_READY",
      "WORKSPACE_A_RETURN",
    ]);
    assert.equal(m.pipeline.stageCount, 7);
    assert.deepEqual(
      m.verticalRegistry.map((v) => [v.verticalId, v.status]),
      [
        ["COMPUTE_SILICON", "ACTIVE_FIRST_VERTICAL"],
        ["TELEMETRY_GOVERNANCE", "HORIZONTAL_DAY_ONE"],
        ["PHYSICAL_AI_ROBOTICS", "ADJACENT_REUSE_PATH_ISOLATED"],
      ]
    );
    assert.deepEqual(m.verticalRegistry.map((v) => v.frontDoorExecutionAllowed), [true, false, false]);
    assert.equal(m.acceptanceGate.checks.length, 7);
    assert.equal(m.acceptanceGate.failClosed, true);
    assert.equal(m.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(m.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(m.honestBoundaries.scp4d, "STUB_ONLY");
    assert.equal(m.honestBoundaries.physicalChip, "NOT_ESTABLISHED");
    assert.equal(m.honestBoundaries.physicalBoard, "needs real board");
    assert.equal(m.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(m.optionalVirtualSiliconAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(m.optionalVirtualSiliconAnnex.evidenceOnly, true);

    for (const verticalId of ["PHYSICAL_AI_ROBOTICS", "TELEMETRY_GOVERNANCE", "MEDICARE_INTELLIGENCE"]) {
      const res = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a", verticalId }, tokenA));
      assert.equal(res.status, 400, "vertical " + verticalId + " must be rejected");
      const err = (await res.json()) as { error: { code: string } };
      assert.equal(err.error.code, "VERTICAL_SEPARATION_VIOLATION");
    }
    const resVerticalField = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", vertical: "PHYSICAL_AI_ROBOTICS" }, tokenA)
    );
    assert.equal(resVerticalField.status, 400);
    assert.equal(((await resVerticalField.json()) as { error: { code: string } }).error.code, "VERTICAL_SEPARATION_VIOLATION");

    console.log(
      "PASS W1: GET manifest generalized 7-stage Workspace A <-> Workbench B pipeline, vertical registry separation (COMPUTE_SILICON ACTIVE_FIRST_VERTICAL, TELEMETRY_GOVERNANCE HORIZONTAL_DAY_ONE, PHYSICAL_AI_ROBOTICS ADJACENT_REUSE_PATH_ISOLATED), honesty boundaries, and 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON"
    );
  }

  // W2: Compute/Silicon first-vertical CPU_LIVE utilization proof
  let certA: WorkbenchCommercialUtilizationCertificate;
  {
    const body = await postUtilization(runtimeA, { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenA);
    assert.equal(body.ok, true);
    assert.equal(body.contract, WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    assert.equal(p.schema, WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA);
    assert.equal(p.verticalId, "COMPUTE_SILICON");
    assert.equal(p.utilizationSeq, 1);
    assert.equal(p.prevCertificateDigest, UTILIZATION_GENESIS_DIGEST);

    assert.equal(p.handoff.stageCount, 7);
    assert.deepEqual(p.handoff.stages.map((s) => s.stageId), [...WORKBENCH_PIPELINE_STAGES]);
    assert.equal(p.handoff.returnedToWorkspaceA, true);
    assert.equal(p.handoff.allStagesCompleted, true, JSON.stringify(p.handoff.stages.map((s) => [s.stageId, s.status])));
    for (const s of p.handoff.stages) assert.equal(s.horizontalGovernanceAttached, true);
    assert.equal(body.verification.stageChainValid, true);

    const cpu = p.cpuLiveUtilization;
    assert.equal(cpu.substrate, "CPU_LIVE");
    assert.equal(cpu.allBitExactParity, true);
    assert.equal(cpu.totalTrialsPassingParity, cpu.totalPairedTrials);
    assert.equal(cpu.allTrialsFullCostVerified, true);
    for (const fam of ["int-sort", "int-matmul", "int-gram"]) {
      assert.ok(cpu.evaluatedFamilies.includes(fam as (typeof cpu.evaluatedFamilies)[number]), fam + " evaluated");
    }
    for (const f of cpu.familySummaries) {
      assert.equal(f.allBitExactParity, true);
      assert.equal(f.allTrialsFullCostVerified, true);
      if (f.verdict === "TOPOLOGY_VALUE_VERIFIED") {
        assert.ok(f.medianNetImprovementRatio > 1, f.familyId + " verified family must show net ratio > 1");
      } else {
        assert.equal(f.netRegretProtected, true, f.familyId + " non-verified family must retain baseline fail-closed");
      }
      assert.ok(f.verifiedUsefulOutcomesPerTotalComputeCost > 0);
      if (f.verdict !== "TOPOLOGY_VALUE_VERIFIED") {
        assert.ok(f.verdict === "BASELINE_RETAINED_FAIL_CLOSED" || f.verdict === "PARITY_BLOCKED_FAIL_CLOSED");
      }
    }
    assert.equal(cpu.netRegretProtectionEnforced, true);
    const intSort = cpu.familySummaries.find((f) => f.familyId === "int-sort");
    assert.ok(intSort, "int-sort family summary present");
    assert.ok(intSort.medianNetImprovementRatio > 1.0, "int-sort verified net improvement ratio must exceed 1.0");
    assert.equal(intSort.verdict, "TOPOLOGY_VALUE_VERIFIED");
    assert.equal(cpu.repeatableNetImprovementVerified, true);
    assert.equal(p.virtualSiliconAnnex, null);

    console.log(
      "PASS W2: Compute/Silicon first-vertical CPU_LIVE utilization proof (7-stage handoff " +
        p.handoff.stages.map((s) => s.stageId).join(" -> ") +
        ", parity " + String(cpu.totalTrialsPassingParity) + "/" + String(cpu.totalPairedTrials) +
        ", fullCost=" + String(cpu.allTrialsFullCostVerified) +
        ", int-sort=" + String(intSort.medianNetImprovementRatio) + "x " + intSort.verdict +
        ", verdicts=" + cpu.familySummaries.map((f) => f.familyId + ":" + f.verdict + ":" + String(f.medianNetImprovementRatio) + "x").join(",") +
        ", netRegretProtection=" + String(cpu.netRegretProtectionEnforced) +
        ", aggregate verified useful outcomes/total compute cost=" + String(cpu.aggregateVerifiedUsefulOutcomesPerTotalComputeCost) + ")"
    );
  }

  // W3: 7-point gate & horizontal governance envelope + HF root anchor + M212 provenance
  {
    const p = certA.payload;
    const g = p.acceptanceGate;
    assert.equal(g.totalChecks, 7);
    assert.equal(g.checks.length, 7);
    assert.equal(g.failClosed, true);
    assert.equal(g.passedCount, 7, JSON.stringify(g.checks));
    assert.equal(g.passed, true);
    assert.equal(g.verdict, "COMMERCIAL_UTILIZATION_ACCEPTED");
    assert.equal(p.governanceEnvelope.sourceContract, "aethel.horizontal-telemetry-governance/1");
    assert.equal(p.governanceEnvelope.envelopeVerified, true);
    assert.equal(p.governanceEnvelope.horizontalFromDayOne, true);
    assert.equal(p.governanceEnvelope.attachedToEveryStage, true);
    assert.equal(p.hfRootAnchor.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(p.hfRootAnchor.hubProfileUrl, "https://huggingface.co/shiyan-dap");
    assert.equal(p.hfRootAnchor.resolutionMode, "DETERMINISTIC_ARCHIVE_SNAPSHOT");
    assert.equal(p.hfRootAnchor.readOnly, true);
    assert.equal(p.hfRootAnchor.m213CertificateVerified, true);
    assert.match(p.hfRootAnchor.archiveRootDigest, /^[0-9a-f]{64}$/);
    assert.equal(p.experiencePoolBinding.m211CertificateVerified, true);
    assert.equal(p.experiencePoolBinding.zeroTenantLeakagePassed, true);
    assert.equal(p.designNetworkProvenance.sourceContract, "aethel.compute-foundry-design-flywheel/1");
    assert.equal(p.designNetworkProvenance.m212RecordVerified, true);
    assert.equal(p.designNetworkProvenance.provenanceUnbroken, true);
    assert.equal(p.designNetworkProvenance.lineageValid, true);
    assert.equal(p.designNetworkProvenance.foundryArenaSubstrate, "SIMULATION_ONLY");
    assert.equal(p.designNetworkProvenance.foundryArenaMixedIntoCpuLiveMetrics, false);
    console.log(
      "PASS W3: 7-point Commercial Utilization Acceptance Gate " + String(g.passedCount) + "/7 " + g.verdict +
        " + M206 governance envelope " + p.governanceEnvelope.envelopeId +
        " + HF shiyan-dap/founder-z root anchor " + p.hfRootAnchor.archiveRootDigest.slice(0, 16) +
        " + M211 pool epoch " + String(p.experiencePoolBinding.poolEpoch) + " (zero-leakage, tokens inspected " + String(p.experiencePoolBinding.inspectedTokenCount) + ")" +
        " + M212 provenance bound (design " + p.designNetworkProvenance.designDigest.slice(0, 12) + ", forkDepth " + String(p.designNetworkProvenance.forkDepth) + ")"
    );
  }

  // W4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B)
  let certB: WorkbenchCommercialUtilizationCertificate;
  {
    const runtimeB = new WorkbenchCommercialUtilizationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m215-instance-b-cold-restart",
    });
    const body = await postUtilization(runtimeB, { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenA);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const a = certA.payload;
    const b = certB.payload;
    assert.equal(b.utilizationSeq, a.utilizationSeq + 1);
    assert.equal(b.prevCertificateDigest, certA.payloadDigest);
    assert.equal(b.hfRootAnchor.archiveRootDigest, a.hfRootAnchor.archiveRootDigest);
    assert.deepEqual(b.durableContinuity.priorCertificateDigests, [certA.payloadDigest]);
    assert.equal(b.durableContinuity.priorUtilizationCount, 1);
    assert.equal(b.durableContinuity.lineageContinuous, true);
    assert.equal(b.durableContinuity.coldRestartHydrated, true);
    assert.equal(b.durableContinuity.priorUtilizationLineageDigest, a.durableContinuity.utilizationLineageDigest);
    assert.notEqual(b.durableContinuity.utilizationLineageDigest, a.durableContinuity.utilizationLineageDigest);
    assert.ok(b.durableContinuity.m202PersistedEpoch > a.durableContinuity.m202PersistedEpoch, "M202 epoch must increment");
    assert.ok(b.durableContinuity.m202PriorEpoch >= a.durableContinuity.m202PersistedEpoch);
    assert.equal(b.instanceId, "m215-instance-b-cold-restart");

    const rehydrated = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const persisted = rehydrated.decisionRecords
      .filter((d) => d.payload.rationale.startsWith(MARKER))
      .map((d) => JSON.parse(d.payload.rationale.slice(MARKER.length)) as { certificateDigest: string; utilizationLineageDigest: string });
    assert.deepEqual(persisted.map((x) => x.certificateDigest), [certA.payloadDigest, certB.payloadDigest]);
    assert.deepEqual(persisted.map((x) => x.utilizationLineageDigest), [
      a.durableContinuity.utilizationLineageDigest,
      b.durableContinuity.utilizationLineageDigest,
    ]);

    console.log(
      "PASS W4: Cold-restart M202 SQL durability (Instance A epoch " + String(a.durableContinuity.m202PersistedEpoch) +
        " -> SQL -> Instance B epoch " + String(b.durableContinuity.m202PersistedEpoch) +
        ", utilizationSeq " + String(a.utilizationSeq) + "->" + String(b.utilizationSeq) +
        ", prev=" + b.prevCertificateDigest.slice(0, 12) + " == A digest, continuous utilization lineage " +
        a.durableContinuity.utilizationLineageDigest.slice(0, 12) + " -> " + b.durableContinuity.utilizationLineageDigest.slice(0, 12) + ")"
    );
  }

  // W5: Fail-closed HTTP auth & tenant isolation
  {
    const resCross = await runtimeA.handlePost(makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB));
    assert.equal(resCross.status, 403);

    const unconfigured = new WorkbenchCommercialUtilizationRuntime({ signingSecret: null });
    const res503 = await unconfigured.handlePost(makePostRequest({ tenantId: "tenant-x" }, "placeholder-token"));
    assert.equal(res503.status, 503);
    assert.equal(((await res503.json()) as { error: { code: string } }).error.code, "AUTH_NOT_CONFIGURED");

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
    assert.equal(((await resBadLicense.json()) as { error: { code: string } }).error.code, "INVALID_LICENSE_ID");
    assert.equal((await runtimeA.handleGet()).status, 200);

    const bodyB = await postUtilization(
      runtimeA,
      { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON", licenseId: "SHIYAN-OPEN-EVAL-1.0" },
      tokenB
    );
    assert.equal(bodyB.verification.valid, true, JSON.stringify(bodyB.verification.errors));
    assert.equal(bodyB.certificate.payload.utilizationSeq, 1);
    assert.equal(bodyB.certificate.payload.prevCertificateDigest, UTILIZATION_GENESIS_DIGEST);
    assert.equal(bodyB.certificate.payload.durableContinuity.priorUtilizationCount, 0);
    assert.equal(bodyB.certificate.payload.designNetworkProvenance.licenseId, "SHIYAN-OPEN-EVAL-1.0");
    assert.equal(bodyB.certificate.payload.designNetworkProvenance.commercialReuseAllowed, false);

    console.log(
      "PASS W5: Fail-closed HTTP auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 403 cross-tenant, 400 invalid JSON/license, 200 GET/POST) + Tenant B utilization lineage isolated at genesis"
    );
  }

  // W6: Tamper rejection
  {
    const svc = runtimeA.service;
    const p = certB.payload;

    const vPayload = svc.verifyCertificate({ ...certB, payload: { ...p, utilizationSeq: p.utilizationSeq + 1 } }, TEST_SECRET);
    assert.equal(vPayload.valid, false);
    assert.equal(vPayload.payloadDigestMatch, false);

    const vSig = svc.verifyCertificate({ ...certB, signature: flipLastHexChar(certB.signature) }, TEST_SECRET);
    assert.equal(vSig.valid, false);
    assert.equal(vSig.signatureMatch, false);

    const stages = p.handoff.stages;
    const vStage = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          handoff: {
            ...p.handoff,
            stages: stages.map((s, i) => (i === 2 ? { ...s, evidenceDigest: flipLastHexChar(s.evidenceDigest) } : s)),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vStage.valid, false);
    assert.equal(vStage.stageChainValid, false);

    const vStageDigest = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          handoff: {
            ...p.handoff,
            stages: stages.map((s, i) => (i === 5 ? { ...s, stageDigest: flipLastHexChar(s.stageDigest) } : s)),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vStageDigest.valid, false);
    assert.equal(vStageDigest.stageChainValid, false);

    const vGate = svc.verifyCertificate(
      {
        ...certB,
        payload: { ...p, acceptanceGate: { ...p.acceptanceGate, gateDigest: flipLastHexChar(p.acceptanceGate.gateDigest) } },
      },
      TEST_SECRET
    );
    assert.equal(vGate.valid, false);
    assert.equal(vGate.gateDigestValid, false);

    const vGateCheck = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          acceptanceGate: {
            ...p.acceptanceGate,
            checks: p.acceptanceGate.checks.map((c, i) => (i === 0 ? { ...c, passed: false } : c)),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vGateCheck.valid, false);
    assert.equal(vGateCheck.gateDigestValid, false);

    const vLineage = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          durableContinuity: {
            ...p.durableContinuity,
            utilizationLineageDigest: flipLastHexChar(p.durableContinuity.utilizationLineageDigest),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vLineage.valid, false);
    assert.equal(vLineage.anchorBindingsValid, false);

    const vHf = svc.verifyCertificate(
      {
        ...certB,
        payload: { ...p, hfRootAnchor: { ...p.hfRootAnchor, archiveRootDigest: flipLastHexChar(p.hfRootAnchor.archiveRootDigest) } },
      },
      TEST_SECRET
    );
    assert.equal(vHf.valid, false);
    assert.equal(vHf.anchorBindingsValid, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new WorkbenchCommercialUtilizationRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m215-tamper-inst",
    });
    const tamperToken = issueTenantToken(tamperRuntime, "tenant-tamper");
    await postUtilization(tamperRuntime, { tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken);
    tamperSql.tamperFeedbackEntryForTest("tenant-tamper", 1, (row) => {
      row.entry_digest = flipLastHexChar(row.entry_digest);
    });
    const tamperRes = await tamperRuntime.handlePost(
      makePostRequest({ tenantId: "tenant-tamper", verticalId: "COMPUTE_SILICON" }, tamperToken)
    );
    const tamperErr = (await tamperRes.json()) as { ok: boolean; error: { code: string } };
    assert.equal(tamperRes.status, 409, JSON.stringify(tamperErr));
    assert.equal(tamperErr.ok, false);
    assert.equal(tamperErr.error.code, "LEDGER_TAMPER_DETECTED");

    console.log(
      "PASS W6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, stage evidence/stage digest tamper, gate digest/gate check tamper, lineage digest tamper, HF root binding tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // W7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated & zero mutations
  let certAnnex: WorkbenchCommercialUtilizationCertificate;
  {
    const body = await postUtilization(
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
    assert.equal(certAnnex.payload.cpuLiveUtilization.substrate, "CPU_LIVE");
    assert.equal(certAnnex.payload.cpuLiveUtilization.allBitExactParity, true);
    assert.equal(body.verification.annexIsolationValid, true);
    assert.equal(certAnnex.payload.utilizationSeq, 3);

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

    for (const cert of [certA, certB, certAnnex]) {
      const s = cert.payload.commercialSafety;
      assert.equal(s.billingMutationExecuted, false);
      assert.equal(s.stripeWritesExecuted, false);
      assert.equal(s.outboundExecuted, false);
      assert.equal(s.humanApprovalExecuted, false);
      assert.equal(s.paidConversionExecuted, false);
      assert.equal(s.huggingFaceWritesExecuted, false);
      assert.equal(s.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      assert.equal(cert.payload.designNetworkProvenance.billingMutationExecuted, false);
      assert.equal(cert.payload.hfRootAnchor.huggingFaceWritesExecuted, false);
    }
    const md1 = renderWorkbenchUtilizationMarkdown(certAnnex);
    assert.equal(md1, renderWorkbenchUtilizationMarkdown(certAnnex));
    assert.ok(md1.includes("needs real board"));

    console.log(
      "PASS W7: Optional SIMULATION_ONLY Virtual Silicon annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, NOT_A_PHYSICAL_CHIP_BENCHMARK, physicalBoardStatus='" +
        annex.physicalBoardStatus + "', annexDigest=" + annex.annexDigest.slice(0, 12) +
        ") & zero billing/Stripe/outbound/paid-conversion/HF-write mutations"
    );
  }

  // W8: Zero forbidden imports, zero banned terms, honest boundaries
  {
    const filesToScan = [
      "src/lib/workbench-commercial-utilization/contract.ts",
      "src/lib/workbench-commercial-utilization/service.ts",
      "src/lib/workbench-commercial-utilization/http.ts",
      "src/lib/workbench-commercial-utilization/index.ts",
      "src/app/api/v1/orchestrator/workbench-utilization/route.ts",
      "scripts/check-m215-workbench-commercial-utilization.ts",
    ];
    const forbiddenImportPatterns = [
      /from\s+["'][^"']*(?:src\/acv|src\/scp|hw\/scp4d|reports\/|level4|aethel-exec|src\/core|customer-execution|unified-proof-evidence|recursive-self-global)/i,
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
      assert.ok(cert.payload.boundaryStrip.includes("needs real board"));
    }
    console.log("PASS W8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M215 CHECKS PASSED (8/8: W1-W8)");
}

main().catch((err: unknown) => {
  console.error("M215 verification failed:", err);
  process.exit(1);
});
