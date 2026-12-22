/**
 * M202 Verification Suite: Durable Feedback & Decision-Making Ledger for
 * Recursive self() (aethel.durable-feedback-decisions/1).
 *
 * 8 deterministic assertions (D1..D8):
 *   D1: Compute/Silicon vertical separation enforced; non-Compute verticals
 *       rejected fail-closed; Trio + Medicare Intelligence + extensible
 *       Workbench scope manifest verified.
 *   D2: Live CPU_LIVE execution persists real verified feedback
 *       (Verified useful outcomes / Total compute cost, bit-exact parity) into
 *       aethel_m202_feedback_ledger and synthesizes a persisted decision in
 *       aethel_m202_decision_records.
 *   D3: Cold-restart multi-instance handoff (Instance A -> Instance B): fresh
 *       Instance B reloads Instance A's persisted hash-chained feedback &
 *       decisions, verifies chain integrity, and makes its next decision
 *       informed by Instance A's durable priors.
 *   D4: Optimistic epoch fencing rejects stale concurrent writer
 *       (OPTIMISTIC_EPOCH_CONFLICT) + strict cross-tenant isolation enforced.
 *   D5: 1-byte tamper in persisted feedback or decision record detected
 *       fail-closed (LEDGER_TAMPER_DETECTED).
 *   D6: Fail-closed low-confidence / drift fallback persists
 *       BASELINE_SAFE_FALLBACK and DRIFT_CONTAINMENT_HALT with
 *       outboundExecuted=false and humanApprovalExecuted=false.
 *   D7: SHA-256 + HMAC-SHA256 bundle signing, deterministic Markdown render,
 *       and 1-byte bundle tamper rejection; Virtual Silicon strictly
 *       SIMULATION_ONLY (evidenceOnly: true).
 *   D8: HTTP route fail-closed checks (503 AUTH_NOT_CONFIGURED, 401, 400,
 *       200 + GET manifest) and honest boundary invariants
 *       (Acquisition gate LOCKED (0 of 5), schemaAutoApplied: false).
 */
import assert from "node:assert/strict";
import {
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DurableDecisionsHttpRuntime,
  DurableFeedbackDecisionError,
  DurableFeedbackDecisionService,
  DurableFeedbackDecisionStore,
  HONEST_BOUNDARIES,
  M202InMemorySqlExecutor,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  type DurableDecisionBundle,
} from "../src/lib/durable-feedback-decisions";

const TEST_SIGNING_SECRET = "m202-durable-feedback-test-secret-do-not-use-in-prod";

function cloneMutable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function main(): Promise<void> {
  const results: Array<{ id: string; status: "PASS"; summary: string }> = [];

  // Shared SQL backend for D2..D4 cold-restart & concurrency proofs
  const sql = new M202InMemorySqlExecutor();

  // -------------------------------------------------------------------------
  // D1: Vertical separation & Trio + Medicare Intelligence + extensible scope
  // -------------------------------------------------------------------------
  {
    const service = new DurableFeedbackDecisionService();
    const store = new DurableFeedbackDecisionStore(sql);

    const verticalIds = WORKBENCH_NETWORK_SCOPE_MANIFEST.map((v) => v.verticalId);
    assert.ok(verticalIds.includes("COMPUTE_SILICON"));
    assert.ok(verticalIds.includes("PHYSICAL_AI_ROBOTICS"));
    assert.ok(verticalIds.includes("TELEMATICS_GOVERNANCE"));
    assert.ok(verticalIds.includes("MEDICARE_INTELLIGENCE"));
    assert.ok(verticalIds.includes("EXTENSIBLE_WORKBENCH_NETWORK"));

    const liveAllowed = WORKBENCH_NETWORK_SCOPE_MANIFEST.filter((v) => v.liveExecutionAllowed);
    assert.equal(liveAllowed.length, 1);
    assert.equal(liveAllowed[0].verticalId, "COMPUTE_SILICON");

    for (const nonCompute of [
      "PHYSICAL_AI_ROBOTICS",
      "TELEMATICS_GOVERNANCE",
      "MEDICARE_INTELLIGENCE",
    ]) {
      let caught: unknown = null;
      try {
        await service.runDurableFeedbackDecisionCycle(
          {
            tenantId: "tenant-alpha",
            verticalId: nonCompute,
            signingSecret: TEST_SIGNING_SECRET,
          },
          store
        );
      } catch (err) {
        caught = err;
      }
      assert.ok(caught instanceof DurableFeedbackDecisionError);
      assert.equal(caught.code, "VERTICAL_SEPARATION_VIOLATION");
      assert.equal(caught.httpStatus, 400);
    }

    results.push({
      id: "D1",
      status: "PASS",
      summary: "Compute/Silicon vertical separation enforced; 5-entry Trio + Medicare + extensible Workbench manifest verified",
    });
  }

  // -------------------------------------------------------------------------
  // D2: Live CPU_LIVE execution persists verified feedback & decision
  // -------------------------------------------------------------------------
  let instanceAFbDigest = "";
  let instanceADecDigest = "";
  let instanceAThroughputSummary = "";
  {
    const instanceAService = new DurableFeedbackDecisionService();
    const instanceAStore = new DurableFeedbackDecisionStore(sql);

    const resA = await instanceAService.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-alpha",
        verticalId: "COMPUTE_SILICON",
        families: ["int-matmul", "int-sort", "modp-convolution"],
        repeats: 2,
        minConfidenceThreshold: 0.4,
        minEfficiencyRatioFloor: 0.5,
        instanceId: "instance-a-cold-1",
        recordedAt: "2026-12-22T22:20:00.000Z",
        signingSecret: TEST_SIGNING_SECRET,
      },
      instanceAStore
    );

    const fb = resA.bundle.payload.latestFeedback;
    const dec = resA.bundle.payload.latestDecision;
    assert.equal(fb.payload.substrate, "CPU_LIVE");
    assert.equal(fb.payload.allBitExactParity, true);
    assert.equal(fb.payload.epoch, 1);
    assert.equal(fb.payload.seq, 1);
    assert.ok(fb.payload.baselineOutcomesPerSec > 0);
    assert.ok(fb.payload.optimizedOutcomesPerSec > 0);
    assert.equal(dec.payload.epoch, 1);
    assert.equal(dec.payload.linkedFeedbackDigest, fb.entryDigest);
    assert.equal(dec.payload.outboundExecuted, false);
    assert.equal(dec.payload.humanApprovalExecuted, false);
    assert.equal(dec.payload.citedFeedbackDigests.length, 1);

    instanceAFbDigest = fb.entryDigest;
    instanceADecDigest = dec.decisionDigest;
    instanceAThroughputSummary =
      String(fb.payload.baselineOutcomesPerSec) +
      " -> " +
      String(fb.payload.optimizedOutcomesPerSec) +
      " out/s (" +
      String(fb.payload.efficiencyRatio) +
      "x)";

    results.push({
      id: "D2",
      status: "PASS",
      summary:
        "Instance A persisted CPU_LIVE epoch=1 feedback & decision (" +
        instanceAThroughputSummary +
        ", bit-exact parity=true)",
    });
  }

  // -------------------------------------------------------------------------
  // D3: Cold-restart multi-instance handoff (Instance A -> Instance B)
  // -------------------------------------------------------------------------
  let instanceBThroughputSummary = "";
  {
    // Completely fresh service & store instances simulating a cold serverless restart
    const instanceBService = new DurableFeedbackDecisionService();
    const instanceBStore = new DurableFeedbackDecisionStore(sql);

    const hydratedBefore = await instanceBStore.loadTenantState("tenant-alpha");
    assert.equal(hydratedBefore.currentEpoch, 1);
    assert.equal(hydratedBefore.feedbackHeadDigest, instanceAFbDigest);
    assert.equal(hydratedBefore.decisionHeadDigest, instanceADecDigest);

    const resB = await instanceBService.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-alpha",
        verticalId: "COMPUTE_SILICON",
        families: ["int-matmul", "modp-convolution", "modp-poly-square"],
        repeats: 2,
        minConfidenceThreshold: 0.4,
        minEfficiencyRatioFloor: 0.5,
        instanceId: "instance-b-restarted-2",
        recordedAt: "2026-12-22T22:21:00.000Z",
        signingSecret: TEST_SIGNING_SECRET,
      },
      instanceBStore
    );

    const fbB = resB.bundle.payload.latestFeedback;
    const decB = resB.bundle.payload.latestDecision;
    assert.equal(resB.bundle.payload.epoch, 2);
    assert.equal(resB.bundle.payload.totalPersistedFeedbackCount, 2);
    assert.equal(fbB.payload.prevEntryDigest, instanceAFbDigest);
    assert.equal(decB.payload.prevDecisionDigest, instanceADecDigest);
    assert.deepEqual(decB.payload.citedFeedbackDigests, [instanceAFbDigest, fbB.entryDigest]);
    assert.ok(decB.payload.informedByPriorInstances.includes("instance-a-cold-1"));
    // Cumulative priors now cover 4 distinct families across Instance A + Instance B
    assert.equal(decB.payload.rankedPriors.length, 4);

    instanceBThroughputSummary =
      String(fbB.payload.baselineOutcomesPerSec) +
      " -> " +
      String(fbB.payload.optimizedOutcomesPerSec) +
      " out/s (" +
      String(fbB.payload.efficiencyRatio) +
      "x)";

    results.push({
      id: "D3",
      status: "PASS",
      summary:
        "Cold-restart Instance B reloaded epoch=1 chain from Instance A, advanced to epoch=2 (" +
        instanceBThroughputSummary +
        "), cited both digests, ranked 4 cumulative families",
    });
  }

  // -------------------------------------------------------------------------
  // D4: Optimistic epoch fencing & strict cross-tenant isolation
  // -------------------------------------------------------------------------
  {
    const service = new DurableFeedbackDecisionService();
    const store = new DurableFeedbackDecisionStore(sql);

    // Stale writer attempts to commit at expectedEpoch=1 when tenant-alpha is at epoch=2
    let conflictErr: unknown = null;
    try {
      await service.runDurableFeedbackDecisionCycle(
        {
          tenantId: "tenant-alpha",
          families: ["int-sort"],
          repeats: 1,
          expectedEpoch: 1,
          instanceId: "stale-writer",
          signingSecret: TEST_SIGNING_SECRET,
        },
        store
      );
    } catch (err) {
      conflictErr = err;
    }
    assert.ok(conflictErr instanceof DurableFeedbackDecisionError);
    assert.equal(conflictErr.code, "OPTIMISTIC_EPOCH_CONFLICT");
    assert.equal(conflictErr.httpStatus, 409);

    // Cross-tenant isolation: tenant-beta starts at epoch 0 and sees zero tenant-alpha records
    const betaBefore = await store.loadTenantState("tenant-beta");
    assert.equal(betaBefore.currentEpoch, 0);
    assert.equal(betaBefore.feedbackEntries.length, 0);

    const resBeta = await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-beta",
        families: ["int-sort"],
        repeats: 1,
        instanceId: "beta-instance-1",
        signingSecret: TEST_SIGNING_SECRET,
      },
      store
    );
    assert.equal(resBeta.bundle.payload.epoch, 1);
    assert.equal(resBeta.bundle.payload.latestDecision.payload.informedByPriorInstances.length, 0);

    const alphaAfter = await store.loadTenantState("tenant-alpha");
    assert.equal(alphaAfter.currentEpoch, 2);

    results.push({
      id: "D4",
      status: "PASS",
      summary: "Stale expectedEpoch=1 rejected with 409 OPTIMISTIC_EPOCH_CONFLICT; tenant-beta isolated from tenant-alpha",
    });
  }

  // -------------------------------------------------------------------------
  // D5: 1-byte tamper in persisted feedback & decision records fail-closed
  // -------------------------------------------------------------------------
  {
    // Test feedback tamper on isolated SQL backend
    const fbTamperSql = new M202InMemorySqlExecutor();
    const fbStore = new DurableFeedbackDecisionStore(fbTamperSql);
    const service = new DurableFeedbackDecisionService();
    await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-tamper-fb",
        families: ["int-sort"],
        repeats: 1,
        signingSecret: TEST_SIGNING_SECRET,
      },
      fbStore
    );
    fbTamperSql.tamperFeedbackEntryForTest("tenant-tamper-fb", 1, (row) => {
      const raw = String(row.entry_json);
      row.entry_json = raw.replace("int-sort", "int-sorX");
    });
    let fbErr: unknown = null;
    try {
      await fbStore.loadTenantState("tenant-tamper-fb");
    } catch (err) {
      fbErr = err;
    }
    assert.ok(fbErr instanceof DurableFeedbackDecisionError);
    assert.equal(fbErr.code, "LEDGER_TAMPER_DETECTED");

    // Test decision tamper on isolated SQL backend
    const decTamperSql = new M202InMemorySqlExecutor();
    const decStore = new DurableFeedbackDecisionStore(decTamperSql);
    await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-tamper-dec",
        families: ["int-sort"],
        repeats: 1,
        signingSecret: TEST_SIGNING_SECRET,
      },
      decStore
    );
    decTamperSql.tamperDecisionRecordForTest("tenant-tamper-dec", 1, (row) => {
      const raw = String(row.record_json);
      row.record_json = raw.replace('"outboundExecuted":false', '"outboundExecuted":true');
    });
    let decErr: unknown = null;
    try {
      await decStore.loadTenantState("tenant-tamper-dec");
    } catch (err) {
      decErr = err;
    }
    assert.ok(decErr instanceof DurableFeedbackDecisionError);
    assert.equal(decErr.code, "LEDGER_TAMPER_DETECTED");

    results.push({
      id: "D5",
      status: "PASS",
      summary: "1-byte tamper in persisted feedback_ledger and decision_records both rejected fail-closed with LEDGER_TAMPER_DETECTED",
    });
  }

  // -------------------------------------------------------------------------
  // D6: Fail-closed low-confidence & drift fallback persistence
  // -------------------------------------------------------------------------
  {
    const fallbackSql = new M202InMemorySqlExecutor();
    const fallbackStore = new DurableFeedbackDecisionStore(fallbackSql);
    const service = new DurableFeedbackDecisionService();

    // High confidence threshold (0.999 > max 0.98) -> BASELINE_SAFE_FALLBACK
    const lowConf = await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-fallback",
        families: ["int-sort"],
        repeats: 1,
        minConfidenceThreshold: 0.999,
        minEfficiencyRatioFloor: 0.01,
        instanceId: "fallback-instance-1",
        signingSecret: TEST_SIGNING_SECRET,
      },
      fallbackStore
    );
    const dec1 = lowConf.bundle.payload.latestDecision.payload;
    assert.equal(dec1.decisionKind, "BASELINE_SAFE_FALLBACK");
    assert.equal(dec1.chosenExecutionMode, "BASELINE_SAFE_FALLBACK");
    assert.equal(dec1.outboundExecuted, false);
    assert.equal(dec1.humanApprovalExecuted, false);
    assert.ok(dec1.safetyTriggers.some((t) => t.startsWith("CONFIDENCE_BELOW_THRESHOLD:")));

    // Unreachable efficiency floor (500.0x) -> DRIFT_CONTAINMENT_HALT
    const driftHalt = await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-fallback",
        families: ["int-sort"],
        repeats: 1,
        minConfidenceThreshold: 0.1,
        minEfficiencyRatioFloor: 500.0,
        instanceId: "fallback-instance-2",
        signingSecret: TEST_SIGNING_SECRET,
      },
      fallbackStore
    );
    const dec2 = driftHalt.bundle.payload.latestDecision.payload;
    assert.equal(dec2.decisionKind, "DRIFT_CONTAINMENT_HALT");
    assert.equal(dec2.chosenExecutionMode, "BASELINE_SAFE_FALLBACK");
    assert.equal(dec2.outboundExecuted, false);
    assert.equal(dec2.humanApprovalExecuted, false);
    assert.ok(dec2.safetyTriggers.some((t) => t.startsWith("EFFICIENCY_BELOW_FLOOR:")));

    results.push({
      id: "D6",
      status: "PASS",
      summary: "Fail-closed BASELINE_SAFE_FALLBACK and DRIFT_CONTAINMENT_HALT persisted with outboundExecuted=false and humanApprovalExecuted=false",
    });
  }

  // -------------------------------------------------------------------------
  // D7: Bundle signing, Markdown determinism, 1-byte tamper rejection, VS annex
  // -------------------------------------------------------------------------
  {
    const vsSql = new M202InMemorySqlExecutor();
    const vsStore = new DurableFeedbackDecisionStore(vsSql);
    const service = new DurableFeedbackDecisionService();

    const res = await service.runDurableFeedbackDecisionCycle(
      {
        tenantId: "tenant-signed",
        families: ["int-matmul", "modp-convolution"],
        repeats: 1,
        includeVirtualSiliconAnnex: true,
        instanceId: "signed-instance-1",
        recordedAt: "2026-12-22T22:25:00.000Z",
        signingSecret: TEST_SIGNING_SECRET,
      },
      vsStore
    );

    const vOk = service.verifyBundle(res.bundle, TEST_SIGNING_SECRET);
    assert.equal(vOk.valid, true);
    assert.equal(vOk.reason, "OK");

    // Deterministic Markdown
    const mdAgain = service.renderMarkdown(res.bundle);
    assert.equal(res.markdown, mdAgain);
    assert.ok(res.markdown.includes("SIMULATION_ONLY"));
    assert.ok(res.markdown.includes("LOCKED (0 of 5)"));

    // Virtual Silicon strictly SIMULATION_ONLY + evidenceOnly: true
    assert.equal(res.bundle.payload.virtualSiliconAnnex.included, true);
    assert.equal(res.bundle.payload.virtualSiliconAnnex.status, "SIMULATION_ONLY");
    assert.equal(res.bundle.payload.virtualSiliconAnnex.evidenceOnly, true);
    assert.deepEqual(res.bundle.payload.virtualSiliconAnnex.allowedStages, ["PROOF", "ACCEPTANCE"]);
    assert.ok(res.bundle.payload.virtualSiliconAnnex.annex !== null);

    // 1-byte tamper on bundle payload rejected
    const tampered = cloneMutable<DurableDecisionBundle>(res.bundle);
    (tampered.payload as { instanceId: string }).instanceId = "signed-instance-X";
    const vBad = service.verifyBundle(tampered, TEST_SIGNING_SECRET);
    assert.equal(vBad.valid, false);
    assert.equal(vBad.reason, "BUNDLE_SHA256_MISMATCH");

    // Wrong signing secret rejected
    const vWrongKey = service.verifyBundle(res.bundle, "wrong-secret");
    assert.equal(vWrongKey.valid, false);
    assert.equal(vWrongKey.reason, "BUNDLE_HMAC_SIGNATURE_MISMATCH");

    results.push({
      id: "D7",
      status: "PASS",
      summary: "SHA-256 + HMAC-SHA256 bundle verified, 1-byte tamper & wrong key rejected, Markdown deterministic, VS SIMULATION_ONLY evidenceOnly=true",
    });
  }

  // -------------------------------------------------------------------------
  // D8: HTTP route fail-closed checks (503, 401, 400, 200 + GET manifest)
  // -------------------------------------------------------------------------
  {
    const httpSql = new M202InMemorySqlExecutor();
    const httpStore = new DurableFeedbackDecisionStore(httpSql);

    // 503 AUTH_NOT_CONFIGURED when signingSecret is null
    const unconfigured = new DurableDecisionsHttpRuntime({
      signingSecret: null,
      harnessStore: httpStore,
    });
    const res503 = await unconfigured.handlePost(
      new Request("http://localhost/api/v1/orchestrator/durable-decisions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId: "tenant-http" }),
      })
    );
    assert.equal(res503.status, 503);
    const body503 = (await res503.json()) as { error: { code: string } };
    assert.equal(body503.error.code, "AUTH_NOT_CONFIGURED");

    // Configured runtime
    const runtime = new DurableDecisionsHttpRuntime({
      signingSecret: TEST_SIGNING_SECRET,
      harnessStore: httpStore,
      instanceId: "http-instance-1",
    });

    // GET manifest
    const resGet = await runtime.handleGet();
    assert.equal(resGet.status, 200);
    const bodyGet = (await resGet.json()) as {
      ok: boolean;
      contract: string;
      honestBoundaries: typeof HONEST_BOUNDARIES;
    };
    assert.equal(bodyGet.ok, true);
    assert.equal(bodyGet.contract, DURABLE_FEEDBACK_DECISIONS_CONTRACT);
    assert.equal(bodyGet.honestBoundaries.acquisitionGate.label, "LOCKED (0 of 5)");
    assert.equal(bodyGet.honestBoundaries.schemaAutoApplied, false);

    // 401 on missing bearer token
    const res401 = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/durable-decisions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId: "tenant-http" }),
      })
    );
    assert.equal(res401.status, 401);

    // Mint valid M184 bearer token
    const issued = runtime.identity.issueToken({
      agentId: "agent-m202-test",
      tenantId: "tenant-http",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence", "orchestrator:read"],
    });

    // 400 on non-Compute vertical
    const res400 = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/durable-decisions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId: "tenant-http",
          verticalId: "TELEMATICS_GOVERNANCE",
        }),
      })
    );
    assert.equal(res400.status, 400);
    const body400 = (await res400.json()) as { error: { code: string } };
    assert.equal(body400.error.code, "VERTICAL_SEPARATION_VIOLATION");

    // 200 on valid authenticated Compute/Silicon durable cycle
    const res200 = await runtime.handlePost(
      new Request("http://localhost/api/v1/orchestrator/durable-decisions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId: "tenant-http",
          verticalId: "COMPUTE_SILICON",
          families: ["int-sort", "modp-convolution"],
          repeats: 1,
          includeVirtualSiliconAnnex: false,
        }),
      })
    );
    assert.equal(res200.status, 200);
    const body200 = (await res200.json()) as {
      ok: boolean;
      bundle: DurableDecisionBundle;
    };
    assert.equal(body200.ok, true);
    assert.equal(body200.bundle.payload.epoch, 1);
    assert.equal(body200.bundle.payload.honestBoundaries.acquisitionGate.label, "LOCKED (0 of 5)");
    assert.equal(body200.bundle.payload.honestBoundaries.schemaAutoApplied, false);

    results.push({
      id: "D8",
      status: "PASS",
      summary: "HTTP route verified (503 AUTH_NOT_CONFIGURED, GET 200 manifest, 401, 400 VERTICAL_SEPARATION_VIOLATION, 200 durable cycle); Acquisition gate LOCKED (0 of 5), schemaAutoApplied=false",
    });
  }

  console.log("=== M202 Durable Feedback & Decision-Making Verification (D1..D8) ===");
  for (const r of results) {
    console.log("[" + r.status + "] " + r.id + ": " + r.summary);
  }
  console.log("ALL " + String(results.length) + "/8 ASSERTIONS PASSED");
}

main().catch((err) => {
  console.error("M202 verification failed:", err);
  process.exit(1);
});
