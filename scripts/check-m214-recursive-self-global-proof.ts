/**
 * M214 Verification Gate (R1-R8):
 * Global Recursive self() Prediction, Advancement & Proof Engine
 * Contract: aethel.recursive-self-global-proof/1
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
  RECURSIVE_SELF_GENESIS_DIGEST,
  RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  RecursiveSelfGlobalRuntime,
  cycleSealFields,
  digestOf,
  renderRecursiveSelfMarkdown,
  type RecursiveSelfGlobalCertificate,
  type RecursiveSelfVerificationResult,
} from "../src/lib/recursive-self-global-proof";

const TEST_SECRET = "m214-recursive-self-test-secret-0123456789abcdef";

interface RunResponseBody {
  readonly ok: boolean;
  readonly contract: string;
  readonly certificate: RecursiveSelfGlobalCertificate;
  readonly verification: RecursiveSelfVerificationResult;
  readonly markdown: string;
}

function issueTenantToken(runtime: RecursiveSelfGlobalRuntime, tenantId: string): string {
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
  return new Request("http://localhost/api/v1/orchestrator/recursive-self-global", {
    method: "POST",
    headers,
    body: rawBody !== undefined ? rawBody : JSON.stringify(body ?? {}),
  });
}

function flipLastHexChar(hex: string): string {
  const last = hex.slice(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

async function postRun(
  runtime: RecursiveSelfGlobalRuntime,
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

async function main(): Promise<void> {
  const sharedSql = new M202InMemorySqlExecutor();
  const runtimeA = new RecursiveSelfGlobalRuntime({
    signingSecret: TEST_SECRET,
    durableStore: new DurableFeedbackDecisionStore(sharedSql),
    instanceId: "m214-instance-a",
  });
  const tokenA = issueTenantToken(runtimeA, "tenant-compute-a");
  const tokenB = issueTenantToken(runtimeA, "tenant-compute-b");

  // R1: GET manifest honesty boundaries & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON
  {
    const resGet = await runtimeA.handleGet();
    assert.equal(resGet.status, 200);
    const m = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      certificateSchema: string;
      verticalId: string;
      composition: {
        memory: { datasetRepo: string; hubProfileUrl: string; readOnly: boolean; snapshotArchiveRootDigest: string };
        model: { substrate: string };
        marketplace: { licenses: readonly string[] };
      };
      recursiveCycles: { defaultCycles: number; minCycles: number };
      honestBoundaries: { liveCustomerExecutionSubstrate: string; virtualSilicon: string; scp4d: string; physicalChip: string; physicalBoard: string; acquisitionGate: string };
      optionalVirtualSiliconAnnex: { substrate: string; evidenceOnly: boolean; claimScope: string };
    };
    assert.equal(m.ok, true);
    assert.equal(m.contract, RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT);
    assert.equal(m.certificateSchema, RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA);
    assert.equal(m.verticalId, "COMPUTE_SILICON");
    assert.equal(m.composition.memory.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(m.composition.memory.hubProfileUrl, "https://huggingface.co/shiyan-dap");
    assert.equal(m.composition.memory.readOnly, true);
    assert.equal(m.composition.model.substrate, "CPU_LIVE");
    assert.deepEqual(m.composition.marketplace.licenses, [
      "SHIYAN-COMMERCIAL-ROYALTY-1.0",
      "SHIYAN-OPEN-EVAL-1.0",
    ]);
    assert.ok(m.recursiveCycles.defaultCycles >= 2 && m.recursiveCycles.minCycles >= 2);
    assert.equal(m.honestBoundaries.liveCustomerExecutionSubstrate, "CPU_LIVE");
    assert.equal(m.honestBoundaries.virtualSilicon, "SIMULATION_ONLY");
    assert.equal(m.honestBoundaries.scp4d, "STUB_ONLY");
    assert.equal(m.honestBoundaries.physicalChip, "NOT_ESTABLISHED");
    assert.equal(m.honestBoundaries.physicalBoard, "needs real board");
    assert.equal(m.honestBoundaries.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
    assert.equal(m.optionalVirtualSiliconAnnex.substrate, "SIMULATION_ONLY");
    assert.equal(m.optionalVirtualSiliconAnnex.evidenceOnly, true);
    assert.equal(m.optionalVirtualSiliconAnnex.claimScope, "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM");

    for (const verticalId of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE"]) {
      const res = await runtimeA.handlePost(
        makePostRequest({ tenantId: "tenant-compute-a", verticalId }, tokenA)
      );
      assert.equal(res.status, 400);
      assert.equal(await errorCode(res), "VERTICAL_SEPARATION_VIOLATION");
    }
    console.log(
      "PASS R1: GET manifest honesty boundaries & Memory/Model/Marketplace composition (snapshotArchiveRootDigest=" +
        m.composition.memory.snapshotArchiveRootDigest.slice(0, 16) +
        ") & 400 VERTICAL_SEPARATION_VIOLATION on non-COMPUTE_SILICON verticals"
    );
  }

  // R2: Tri-pillar composition with CPU_LIVE proof
  let certA: RecursiveSelfGlobalCertificate;
  {
    const body = await postRun(
      runtimeA,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.ok, true);
    assert.equal(body.contract, RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT);
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certA = body.certificate;
    const p = certA.payload;
    assert.equal(p.schema, RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA);
    assert.equal(p.runSeq, 1);
    assert.equal(p.prevRunCertificateDigest, RECURSIVE_SELF_GENESIS_DIGEST);
    assert.equal(p.chainSummary.runStartRecursiveSelfDigest, RECURSIVE_SELF_GENESIS_DIGEST);

    const mem = p.memoryPillar;
    assert.equal(mem.pillarKind, "MEMORY");
    assert.equal(mem.datasetRepo, "shiyan-dap/founder-z");
    assert.equal(mem.archiveRootDigest, p.archiveRootDigest);
    assert.equal(mem.archiveReadOnly, true);
    assert.equal(mem.hfAnchorContract, "aethel.hf-topological-anchor/1");
    assert.equal(mem.experienceReuseContract, "aethel.verified-experience-reuse/1");
    assert.match(mem.m211CertificateDigest, /^[0-9a-f]{64}$/);
    assert.equal(mem.m211ZeroTenantLeakagePassed, true);
    assert.ok(mem.anonymizedPoolFingerprints > 0, "M211 anonymized pool populated");
    assert.ok(mem.anonymizedPoolVerifiedSamples > 0);

    const model = p.modelPillar;
    assert.equal(model.pillarKind, "MODEL");
    assert.equal(model.substrate, "CPU_LIVE");
    assert.equal(model.selectorContract, "aethel.predictive-topology-value/1");
    for (const fam of ["int-sort", "int-matmul", "int-gram"]) {
      assert.ok(model.evaluatedFamilies.includes(fam as (typeof model.evaluatedFamilies)[number]));
    }
    assert.equal(model.allBitExactParity, true);
    assert.equal(model.totalTrialsPassingParity, model.totalPairedTrials);
    assert.equal(model.allTrialsFullCostVerified, true);
    for (const c of p.cycles) {
      assert.equal(c.allBitExactParity, true);
      assert.equal(c.allTrialsFullCostVerified, true);
      for (const o of c.outcomes) {
        assert.equal(o.allBitExactParity, true);
        assert.equal(o.allTrialsFullCostVerified, true);
        assert.ok(o.baselineMedianFullCostMs > 0 && o.selectedMedianFullCostMs > 0);
      }
    }
    const intSort = model.finalCycleFamilyOutcomes.find((o) => o.familyId === "int-sort");
    assert.ok(intSort, "int-sort outcome present");
    assert.ok(intSort.medianNetImprovementRatio > 1.0, "int-sort verified net improvement > 1.0");
    assert.equal(model.intSortFinalMedianNetImprovementRatio, intSort.medianNetImprovementRatio);

    const mk = p.marketplacePillar;
    assert.equal(mk.pillarKind, "MARKETPLACE");
    assert.equal(mk.designNetworkContract, "aethel.compute-foundry-design-flywheel/1");
    assert.equal(mk.licenseId, "SHIYAN-COMMERCIAL-ROYALTY-1.0");
    assert.match(mk.designDigest, /^[0-9a-f]{64}$/);
    assert.equal(mk.lineageValid, true);
    assert.equal(mk.lineageDigests.length, mk.forkDepth);
    assert.equal(mk.billingMutationExecuted, false);
    assert.equal(p.triPillarBinding.memoryPillarDigest, mem.memoryPillarDigest);
    assert.equal(p.triPillarBinding.modelPillarDigest, model.modelPillarDigest);
    assert.equal(p.triPillarBinding.marketplacePillarDigest, mk.marketplacePillarDigest);
    assert.equal(p.virtualSiliconAnnex, null);

    console.log(
      "PASS R2: Tri-pillar composition (Memory HF archiveRoot=" +
        p.archiveRootDigest.slice(0, 12) +
        " mode=" +
        p.archiveReference.resolutionMode +
        ", M211 pool fingerprints=" +
        String(mem.anonymizedPoolFingerprints) +
        "; Model M210 CPU_LIVE cycles=" +
        String(model.cycleCount) +
        "; Marketplace M212 design=" +
        mk.designDigest.slice(0, 12) +
        " forkDepth=" +
        String(mk.forkDepth) +
        ") with M172 parity " +
        String(model.totalTrialsPassingParity) +
        "/" +
        String(model.totalPairedTrials) +
        ", fullCost=" +
        String(model.allTrialsFullCostVerified) +
        ", int-sort=" +
        String(intSort.medianNetImprovementRatio) +
        "x " +
        intSort.verdict
    );
  }

  // R3: Multi-cycle recursive self() advancement
  {
    const p = certA.payload;
    assert.ok(p.cycles.length >= 2, "at least 2 recursive cycles");
    const c1 = p.cycles[0];
    const c2 = p.cycles[1];
    assert.equal(c1.prevRecursiveSelfDigest, RECURSIVE_SELF_GENESIS_DIGEST);
    assert.equal(c2.prevRecursiveSelfDigest, c1.recursiveSelfDigest);
    assert.notEqual(c1.recursiveSelfDigest, c2.recursiveSelfDigest);
    assert.equal(p.chainSummary.finalRecursiveSelfDigest, p.cycles[p.cycles.length - 1].recursiveSelfDigest);
    assert.equal(p.chainSummary.chainContinuous, true);
    assert.equal(p.chainSummary.advancedBeyondStart, true);
    for (const c of p.cycles) {
      assert.equal(digestOf(cycleSealFields(c)), c.recursiveSelfDigest);
      assert.equal(c.archiveRootDigest, p.archiveRootDigest);
      assert.equal(c.marketplaceDesignProvenanceDigest, p.marketplacePillar.designProvenanceDigest);
      assert.ok(c.m202EpochAfter > c.m202EpochBefore);
    }
    // Predictions: cycle 1 cold (no prior cycle), cycle 2 informed by prior cycle / memory
    for (const pr of c1.predictions) {
      assert.equal(pr.priorCycleObservedNetRatio, null);
    }
    for (const pr of c2.predictions) {
      const prevOutcome = c1.outcomes.find((o) => o.familyId === pr.familyId);
      assert.ok(prevOutcome);
      assert.equal(pr.priorCycleObservedNetRatio, prevOutcome.medianNetImprovementRatio);
      assert.notEqual(pr.recursivePredictionSource, "COLD_START_MODEL_MIRROR_SELF");
    }
    const traj = p.calibrationTrajectory;
    assert.equal(traj.allErrorsFiniteAndNonNegative, true);
    assert.equal(traj.bounded, true);
    assert.equal(traj.coldStartMeanCalibrationError, c1.meanCalibrationError);
    assert.equal(traj.finalMeanCalibrationError, p.cycles[p.cycles.length - 1].meanCalibrationError);
    assert.ok(
      traj.status === "IMPROVED_COLD_TO_WARM" ||
        traj.status === "BOUNDED_CONVERGED" ||
        traj.status === "BOUNDED_NOT_IMPROVED"
    );
    assert.equal(traj.improvedFromColdToWarm, traj.finalMeanCalibrationError < traj.coldStartMeanCalibrationError);

    const retained = p.cycles.flatMap((c) =>
      c.outcomes.filter((o) => o.verdict === "BASELINE_RETAINED_FAIL_CLOSED")
    );
    for (const o of retained) {
      assert.equal(o.selectedTopology, "LINEAR_BASELINE_TOPOLOGY");
      assert.equal(o.netRegretProtected, true);
    }
    assert.equal(p.netRegretProtectedAcrossCycles, true);

    console.log(
      "PASS R3: Multi-cycle recursive self() advancement (cycle 1 " +
        c1.recursiveSelfDigest.slice(0, 12) +
        " -> cycle 2 " +
        c2.recursiveSelfDigest.slice(0, 12) +
        ", cycle2 sources=" +
        c2.predictions.map((x) => x.familyId + ":" + x.recursivePredictionSource).join(",") +
        "); calibration trajectory " +
        traj.status +
        " (cold " +
        String(traj.coldStartMeanCalibrationError) +
        " -> final " +
        String(traj.finalMeanCalibrationError) +
        ", reduction " +
        String(traj.calibrationErrorReduction) +
        "); BASELINE_RETAINED_FAIL_CLOSED outcomes=" +
        String(retained.length) +
        " [" +
        [...new Set(retained.map((o) => o.familyId))].join(",") +
        "], netRegretProtected=" +
        String(p.netRegretProtectedAcrossCycles)
    );
  }

  // R4: Cold-restart M202 SQL durability (Instance A -> SQL -> Instance B)
  let certB: RecursiveSelfGlobalCertificate;
  {
    const runtimeB = new RecursiveSelfGlobalRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(sharedSql),
      instanceId: "m214-instance-b-cold-restart",
    });
    const body = await postRun(
      runtimeB,
      { tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" },
      tokenA
    );
    assert.equal(body.verification.valid, true, JSON.stringify(body.verification.errors));
    certB = body.certificate;
    const a = certA.payload;
    const b = certB.payload;
    assert.equal(b.runSeq, a.runSeq + 1);
    assert.equal(b.prevRunCertificateDigest, certA.payloadDigest);
    assert.equal(b.chainSummary.runStartRecursiveSelfDigest, a.chainSummary.finalRecursiveSelfDigest);
    assert.equal(b.cycles[0].prevRecursiveSelfDigest, a.chainSummary.finalRecursiveSelfDigest);
    assert.equal(b.archiveRootDigest, a.archiveRootDigest);
    assert.deepEqual(b.memoryPillar.priorRunCertificateDigests, [certA.payloadDigest]);
    assert.equal(b.memoryPillar.lineageContinuous, true);
    assert.equal(b.memoryPillar.coldRestartHydrated, true);
    assert.ok(b.memoryPillar.m202PersistedEpoch > a.memoryPillar.m202PersistedEpoch);
    assert.ok(b.memoryPillar.m202PriorEpoch >= a.memoryPillar.m202PersistedEpoch);
    assert.equal(b.instanceId, "m214-instance-b-cold-restart");
    assert.equal(b.cycles[0].globalCycleIndex, a.cycles.length + 1);

    const rehydrated = await new DurableFeedbackDecisionStore(sharedSql).loadTenantState("tenant-compute-a");
    const persisted = rehydrated.decisionRecords
      .filter((d) => d.payload.rationale.startsWith("M214_RECURSIVE_SELF_GLOBAL:"))
      .map(
        (d) =>
          JSON.parse(d.payload.rationale.slice("M214_RECURSIVE_SELF_GLOBAL:".length)) as {
            certificateDigest: string;
          }
      );
    assert.deepEqual(
      persisted.map((x) => x.certificateDigest),
      [certA.payloadDigest, certB.payloadDigest]
    );

    console.log(
      "PASS R4: Cold-restart M202 SQL durability (Instance A epoch " +
        String(a.memoryPillar.m202PersistedEpoch) +
        " -> SQL -> Instance B epoch " +
        String(b.memoryPillar.m202PersistedEpoch) +
        ", runSeq " +
        String(a.runSeq) +
        "->" +
        String(b.runSeq) +
        ", runStart=" +
        b.chainSummary.runStartRecursiveSelfDigest.slice(0, 12) +
        " == A final, archiveRootDigest continuous " +
        b.archiveRootDigest.slice(0, 12) +
        "); Instance B trajectory " +
        b.calibrationTrajectory.status +
        " (" +
        String(b.calibrationTrajectory.coldStartMeanCalibrationError) +
        " -> " +
        String(b.calibrationTrajectory.finalMeanCalibrationError) +
        ")"
    );
  }

  // R5: Fail-closed HTTP auth & tenant isolation
  {
    const resCross = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", verticalId: "COMPUTE_SILICON" }, tokenB)
    );
    assert.equal(resCross.status, 403);

    const unconfigured = new RecursiveSelfGlobalRuntime({ signingSecret: null });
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

    const resBadLicense = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", licenseId: "UNLICENSED-9.9" }, tokenA)
    );
    assert.equal(resBadLicense.status, 400);
    assert.equal(await errorCode(resBadLicense), "INVALID_LICENSE_ID");

    const resBadMode = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", resolutionMode: "WRITE_TO_HUB" }, tokenA)
    );
    assert.equal(resBadMode.status, 400);
    assert.equal(await errorCode(resBadMode), "INVALID_RESOLUTION_MODE");

    const resBadCycles = await runtimeA.handlePost(
      makePostRequest({ tenantId: "tenant-compute-a", cycles: 1 }, tokenA)
    );
    assert.equal(resBadCycles.status, 400);
    assert.equal(await errorCode(resBadCycles), "INVALID_CYCLE_COUNT");

    assert.equal((await runtimeA.handleGet()).status, 200);

    const bodyB = await postRun(
      runtimeA,
      { tenantId: "tenant-compute-b", verticalId: "COMPUTE_SILICON", licenseId: "SHIYAN-OPEN-EVAL-1.0" },
      tokenB
    );
    assert.equal(bodyB.verification.valid, true, JSON.stringify(bodyB.verification.errors));
    assert.equal(bodyB.certificate.payload.runSeq, 1);
    assert.equal(bodyB.certificate.payload.prevRunCertificateDigest, RECURSIVE_SELF_GENESIS_DIGEST);
    assert.equal(bodyB.certificate.payload.chainSummary.runStartRecursiveSelfDigest, RECURSIVE_SELF_GENESIS_DIGEST);
    assert.equal(bodyB.certificate.payload.marketplacePillar.licenseId, "SHIYAN-OPEN-EVAL-1.0");
    assert.equal(bodyB.certificate.payload.marketplacePillar.commercialReuseAllowed, false);

    console.log(
      "PASS R5: Fail-closed HTTP auth (503 AUTH_NOT_CONFIGURED, 401 missing/bad token, 403 cross-tenant, 400 invalid JSON/license/resolution/cycles, 200) + Tenant B lineage isolated at genesis"
    );
  }

  // R6: Tamper rejection
  {
    const svc = runtimeA.service;
    const p = certB.payload;

    const vPayload = svc.verifyCertificate(
      { ...certB, payload: { ...p, runSeq: p.runSeq + 1 } },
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

    const tamperedCycles = p.cycles.map((c, i) =>
      i === 0 ? { ...c, recursiveSelfDigest: flipLastHexChar(c.recursiveSelfDigest) } : c
    );
    const vChain = svc.verifyCertificate(
      { ...certB, payload: { ...p, cycles: tamperedCycles } },
      TEST_SECRET
    );
    assert.equal(vChain.valid, false);
    assert.equal(vChain.recursiveChainMatch, false);

    const tamperedPrev = p.cycles.map((c, i) =>
      i === 1 ? { ...c, prevRecursiveSelfDigest: flipLastHexChar(c.prevRecursiveSelfDigest) } : c
    );
    const vPrev = svc.verifyCertificate(
      { ...certB, payload: { ...p, cycles: tamperedPrev } },
      TEST_SECRET
    );
    assert.equal(vPrev.valid, false);
    assert.equal(vPrev.recursiveChainMatch, false);

    const vFinal = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          chainSummary: {
            ...p.chainSummary,
            finalRecursiveSelfDigest: flipLastHexChar(p.chainSummary.finalRecursiveSelfDigest),
          },
        },
      },
      TEST_SECRET
    );
    assert.equal(vFinal.valid, false);
    assert.equal(vFinal.recursiveChainMatch, false);

    const vRoot = svc.verifyCertificate(
      { ...certB, payload: { ...p, archiveRootDigest: flipLastHexChar(p.archiveRootDigest) } },
      TEST_SECRET
    );
    assert.equal(vRoot.valid, false);
    assert.equal(vRoot.archiveRootDigestMatch, false);

    const vMarket = svc.verifyCertificate(
      {
        ...certB,
        payload: {
          ...p,
          marketplacePillar: { ...p.marketplacePillar, forkDepth: p.marketplacePillar.forkDepth + 1 },
        },
      },
      TEST_SECRET
    );
    assert.equal(vMarket.valid, false);
    assert.equal(vMarket.triPillarMatch, false);

    const tamperSql = new M202InMemorySqlExecutor();
    const tamperRuntime = new RecursiveSelfGlobalRuntime({
      signingSecret: TEST_SECRET,
      durableStore: new DurableFeedbackDecisionStore(tamperSql),
      instanceId: "m214-tamper-inst",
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
      "PASS R6: Tamper rejection - 1-byte payload tamper, HMAC signature tamper, recursive chain digest tamper (cycle digest, prev link, final digest), archive root tamper, marketplace pillar tamper, and M202 SQL 409 LEDGER_TAMPER_DETECTED"
    );
  }

  // R7: Optional SIMULATION_ONLY multiscale annex isolated & zero mutations
  let certAnnex: RecursiveSelfGlobalCertificate;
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
    assert.equal(annex.sourceAnnex.tiers.length, 3);
    for (const c of certAnnex.payload.cycles) assert.equal(c.substrate, "CPU_LIVE");

    for (const cert of [certA, certB, certAnnex]) {
      const s = cert.payload.commercialSafety;
      assert.equal(s.billingMutationExecuted, false);
      assert.equal(s.outboundExecuted, false);
      assert.equal(s.humanApprovalExecuted, false);
      assert.equal(s.huggingFaceWritesExecuted, false);
      assert.equal(s.acquisitionGate, ACQUISITION_GATE_LOCKED_LABEL);
      assert.equal(cert.payload.marketplacePillar.stripeWritesExecuted, false);
      assert.equal(cert.payload.archiveReference.readOnly, true);
    }

    const md1 = renderRecursiveSelfMarkdown(certAnnex);
    assert.equal(md1, renderRecursiveSelfMarkdown(certAnnex));
    assert.ok(md1.includes(certAnnex.payload.archiveRootDigest));
    assert.ok(md1.includes("needs real board"));

    console.log(
      "PASS R7: Optional SIMULATION_ONLY multiscale annex strictly isolated (evidenceOnly=true, mixedIntoCpuLiveMetrics=false, MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM, NOT_A_PHYSICAL_CHIP_BENCHMARK, 'needs real board') & zero billing/Stripe/outbound/HF-write mutations"
    );
  }

  // R8: Zero forbidden imports, zero banned terms, honest boundaries
  {
    const filesToScan = [
      "src/lib/recursive-self-global-proof/contract.ts",
      "src/lib/recursive-self-global-proof/service.ts",
      "src/lib/recursive-self-global-proof/http.ts",
      "src/lib/recursive-self-global-proof/index.ts",
      "src/app/api/v1/orchestrator/recursive-self-global/route.ts",
      "scripts/check-m214-recursive-self-global-proof.ts",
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
    console.log("PASS R8: Zero forbidden imports, zero banned terms, honest boundaries verified");
  }

  console.log("ALL M214 CHECKS PASSED (8/8: R1-R8)");
}

main().catch((err: unknown) => {
  console.error("M214 verification failed:", err);
  process.exit(1);
});
