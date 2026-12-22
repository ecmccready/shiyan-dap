/**
 * M200 Verification Suite (P1-P8) — Bounded Predictive Autonomy & Pre-Cycle Regime Selector
 * (aethel.predictive-autonomy-loop/1).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  GENESIS_DECISION_DIGEST,
  PREDICTIVE_AUTONOMY_CONTRACT,
  PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA,
  PredictiveAutonomyError,
  PredictiveAutonomyLoopService,
  PredictiveAutonomyRuntime,
  forecastNextCycle,
  renderAutonomyReceiptMarkdown,
  verifyCycleLedgerChain,
  type PredictiveAutonomyReceipt,
  type PredictiveCycleRecord,
} from "../src/lib/predictive-autonomy-loop";

const TEST_SECRET = "m200-test-signing-secret-do-not-use-in-prod-0123456789";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error("Assertion failed: " + message);
  }
}

function flipLastHexChar(hex: string): string {
  const last = hex[hex.length - 1];
  const flipped = last === "a" ? "b" : "a";
  return hex.slice(0, -1) + flipped;
}

async function main(): Promise<void> {
  const service = new PredictiveAutonomyLoopService();
  const results: { readonly id: string; readonly name: string; readonly pass: boolean; readonly detail: string }[] = [];

  // P1: Bounded Compute/Silicon request validation & vertical separation enforcement
  {
    const valid = service.validateSpec({
      tenantId: "tenant-shiyan-m200",
      organizationHandle: "acme-compute-m200",
      vertical: "COMPUTE_SILICON",
      cycles: 4,
      repeatsPerCycle: 2,
      minConfidenceThreshold: 0.7,
      maxRegretBudget: 0.1,
      signingSecret: TEST_SECRET,
    });
    assert(valid.vertical === "COMPUTE_SILICON", "P1 valid vertical");
    assert(valid.cycles === 4, "P1 valid cycles");
    assert(valid.families.length === 5, "P1 defaults to all 5 verified CPU_LIVE families");

    let rejectedVerticalCount = 0;
    for (const badVertical of ["PHYSICAL_AI_ROBOTICS", "TELEMATICS_GOVERNANCE", "MEDICARE", "UNKNOWN"]) {
      try {
        service.validateSpec({
          tenantId: "tenant-shiyan-m200",
          organizationHandle: "acme-compute-m200",
          vertical: badVertical,
          signingSecret: TEST_SECRET,
        });
        throw new Error("Expected vertical rejection for " + badVertical);
      } catch (err) {
        assert(
          err instanceof PredictiveAutonomyError &&
            err.code === "VERTICAL_SEPARATION_VIOLATION" &&
            err.httpStatus === 400,
          "P1 vertical separation HTTP 400"
        );
        rejectedVerticalCount += 1;
      }
    }

    let rejectedBounds = 0;
    for (const badInput of [
      { cycles: 1 },
      { cycles: 7 },
      { families: ["gpu-gemm-fake"] },
      { minConfidenceThreshold: 0.3 },
      { minConfidenceThreshold: 1.0 },
      { maxRegretBudget: 0.001 },
      { maxRegretBudget: 0.9 },
    ]) {
      try {
        service.validateSpec({
          tenantId: "tenant-shiyan-m200",
          organizationHandle: "acme-compute-m200",
          ...badInput,
          signingSecret: TEST_SECRET,
        });
        throw new Error("Expected bounds rejection");
      } catch (err) {
        assert(err instanceof PredictiveAutonomyError && err.httpStatus === 400, "P1 bounds HTTP 400");
        rejectedBounds += 1;
      }
    }

    results.push({
      id: "P1",
      name: "Bounded Compute/Silicon request validation & vertical separation",
      pass: true,
      detail:
        "vertical=COMPUTE_SILICON, families=5, rejectedNonCompute=" +
        String(rejectedVerticalCount) +
        ", rejectedOutOfBounds=" +
        String(rejectedBounds),
    });
  }

  // P2: Multi-cycle (4 cycles) live CPU_LIVE execution with pre-cycle regime forecasts & real telemetry
  const primaryRun = await service.runPredictiveAutonomyLoop({
    tenantId: "tenant-shiyan-m200",
    organizationHandle: "acme-compute-m200",
    vertical: "COMPUTE_SILICON",
    cycles: 4,
    repeatsPerCycle: 2,
    seed: 20011,
    minConfidenceThreshold: 0.7,
    maxRegretBudget: 0.1,
    includeVirtualSiliconAnnex: true,
    signingSecret: TEST_SECRET,
  });

  {
    const receipt = primaryRun.receipt;
    const p = receipt.payload;
    assert(p.contract === PREDICTIVE_AUTONOMY_CONTRACT, "P2 contract");
    assert(p.schema === PREDICTIVE_AUTONOMY_RECEIPT_SCHEMA, "P2 schema");
    assert(p.cycleLedger.length === 4, "P2 4 cycles executed");
    assert(p.summary.substrate === "CPU_LIVE", "P2 substrate CPU_LIVE");
    assert(p.summary.allCyclesBitExact === true, "P2 all cycles bit-exact");
    assert(p.summary.totalExecutedVerifiedOutcomes === 4 * 5 * 2, "P2 verified outcomes count");
    assert(p.summary.cumulativeExecutedOutcomesPerSec > 0, "P2 positive executed outcomes/s");
    assert(p.summary.cumulativeBaselineOutcomesPerSec > 0, "P2 positive baseline outcomes/s");
    assert(p.summary.cumulativeOptimizedOutcomesPerSec > 0, "P2 positive optimized outcomes/s");
    assert(p.cycleLedger[0].forecast.regimeShiftIndicator === "COLD_START_BOOTSTRAP", "P2 cycle 1 bootstrap");
    for (const c of p.cycleLedger) {
      assert(c.allFamiliesBitExact === true, "P2 cycle bit-exact");
      assert(c.parityBreachDetected === false, "P2 no parity breach");
      assert(c.forecast.confidence >= 0 && c.forecast.confidence <= 1, "P2 confidence bounded");
      assert(c.forecast.forecastReason.length > 10, "P2 forecast reason present");
    }

    results.push({
      id: "P2",
      name: "Multi-cycle live CPU_LIVE execution with pre-cycle regime forecasts",
      pass: true,
      detail:
        "cycles=4, bitExact=true, baseline=" +
        p.summary.cumulativeBaselineOutcomesPerSec.toFixed(2) +
        " out/s, executed=" +
        p.summary.cumulativeExecutedOutcomesPerSec.toFixed(2) +
        " out/s (" +
        p.summary.cumulativeEfficiencyRatioVsBaseline.toFixed(2) +
        "x), optimizedCycles=" +
        String(p.summary.optimizedModeCycles) +
        "/4",
    });
  }

  // P3: Fail-closed low-confidence fallback (minConfidenceThreshold = 0.999) + parity/regret lockouts
  {
    const strictRun = await service.runPredictiveAutonomyLoop({
      tenantId: "tenant-shiyan-m200",
      organizationHandle: "acme-compute-m200",
      cycles: 3,
      families: ["int-matmul", "modp-convolution"],
      repeatsPerCycle: 1,
      seed: 20022,
      minConfidenceThreshold: 0.999,
      maxRegretBudget: 0.1,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    const sp = strictRun.receipt.payload;
    assert(sp.summary.totalCycles === 3, "P3 3 cycles");
    assert(sp.summary.baselineFallbackCycles === 3, "P3 all 3 cycles fell back to baseline");
    assert(sp.summary.lowConfidenceFallbackCycles === 3, "P3 all 3 due to LOW_CONFIDENCE");
    assert(sp.summary.optimizedModeCycles === 0, "P3 zero optimized cycles");
    for (const c of sp.cycleLedger) {
      assert(c.executedMode === "BASELINE_SAFE_FALLBACK", "P3 executed mode baseline fallback");
      assert(c.forecast.fallbackTriggered === true, "P3 fallback triggered");
      assert(c.forecast.fallbackReason === "LOW_CONFIDENCE", "P3 fallback reason LOW_CONFIDENCE");
    }

    // Verify deterministic fail-closed lockout on prior parity breach & regret budget overrun.
    // Pin synthetic throughput so lockout reasons do not depend on live CPU_LIVE timing:
    // forecastNextCycle evaluates empirical confidence before the regret-budget check, and a
    // live optimized/baseline ratio below 1.0 yields confidence ~0.65 (below 0.7).
    const timingIndependentCycle0: PredictiveCycleRecord = {
      ...sp.cycleLedger[0],
      baselineOutcomesPerSec: 1000,
      optimizedOutcomesPerSec: 1000,
    };
    const syntheticParityRow: PredictiveCycleRecord = {
      ...timingIndependentCycle0,
      allFamiliesBitExact: false,
      parityBreachDetected: true,
    };
    const parityForecast = forecastNextCycle(2, [syntheticParityRow], 0.7, 0.1);
    assert(parityForecast.selectedMode === "BASELINE_SAFE_FALLBACK", "P3 parity lockout mode");
    assert(parityForecast.fallbackReason === "PRIOR_PARITY_BREACH", "P3 parity lockout reason");

    const syntheticRegretRow: PredictiveCycleRecord = {
      ...timingIndependentCycle0,
      parityBreachDetected: false,
      cumulativeMeanRegret: 0.25,
    };
    const regretForecast = forecastNextCycle(2, [syntheticRegretRow], 0.7, 0.1);
    assert(regretForecast.selectedMode === "BASELINE_SAFE_FALLBACK", "P3 regret lockout mode");
    assert(regretForecast.fallbackReason === "REGRET_BUDGET_EXCEEDED", "P3 regret lockout reason");

    results.push({
      id: "P3",
      name: "Fail-closed low-confidence, parity-breach, and regret-budget fallback",
      pass: true,
      detail:
        "threshold=0.999 -> 3/3 BASELINE_SAFE_FALLBACK (LOW_CONFIDENCE), parityLockout=PASS, regretLockout=PASS",
    });
  }

  // P4: Realized regret accounting & hash-chained predictive decision ledger integrity
  {
    const ledger = primaryRun.receipt.payload.cycleLedger;
    assert(ledger[0].prevDecisionDigest === GENESIS_DECISION_DIGEST, "P4 genesis prev digest");
    assert(verifyCycleLedgerChain(ledger) === true, "P4 valid ledger hash chain");

    let regretSum = 0;
    for (let i = 0; i < ledger.length; i += 1) {
      const row = ledger[i];
      assert(row.realizedRegret >= 0 && row.realizedRegret <= 1, "P4 regret in [0,1]");
      assert(
        row.hindsightBestOutcomesPerSec + 1e-6 >= row.executedOutcomesPerSec,
        "P4 hindsight >= executed"
      );
      regretSum += row.realizedRegret;
      const expectedMean = Math.round((regretSum / (i + 1)) * 1_000_000) / 1_000_000;
      assert(Math.abs(row.cumulativeMeanRegret - expectedMean) <= 1e-5, "P4 cumulative mean regret");
      if (i > 0) {
        assert(row.prevDecisionDigest === ledger[i - 1].decisionDigest, "P4 prev digest link");
      }
    }

    // Tamper 1 cycle record -> hash chain verification MUST fail closed
    const tamperedLedger: PredictiveCycleRecord[] = ledger.map((row, idx) =>
      idx === 1 ? { ...row, realizedRegret: row.realizedRegret + 0.0001 } : row
    );
    assert(verifyCycleLedgerChain(tamperedLedger) === false, "P4 tampered ledger rejected");

    results.push({
      id: "P4",
      name: "Realized regret accounting & hash-chained decision ledger integrity",
      pass: true,
      detail:
        "meanRegret=" +
        primaryRun.receipt.payload.summary.meanRealizedRegret.toFixed(6) +
        ", maxRegret=" +
        primaryRun.receipt.payload.summary.maxCycleRealizedRegret.toFixed(6) +
        ", chainValid=true, tamperDetected=true",
    });
  }

  // P5: Optional Virtual Silicon annex (SIMULATION_ONLY + evidenceOnly: true) + CPU-only mode
  {
    const vs = primaryRun.receipt.payload.virtualSiliconAnnex;
    assert(vs.included === true, "P5 annex included");
    assert(vs.substrate === "SIMULATION_ONLY", "P5 substrate SIMULATION_ONLY");
    assert(vs.evidenceOnly === true, "P5 evidenceOnly true");
    assert(vs.gatesPreCycleSelection === false, "P5 never gates pre-cycle selection");
    assert(vs.gatesCpuLiveExecution === false, "P5 never gates CPU_LIVE execution");
    assert(vs.substitutesForCpuLiveProof === false, "P5 never substitutes for CPU_LIVE proof");
    assert(
      vs.attachedOnlyIn.length === 2 &&
        vs.attachedOnlyIn[0] === "PROOF_EVIDENCE" &&
        vs.attachedOnlyIn[1] === "ACCEPTANCE_REVIEW",
      "P5 attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW"
    );
    assert(vs.annex !== null, "P5 annex object present");

    const cpuOnlyRun = await service.runPredictiveAutonomyLoop({
      tenantId: "tenant-shiyan-m200",
      organizationHandle: "acme-compute-m200",
      cycles: 2,
      families: ["int-matmul"],
      repeatsPerCycle: 1,
      seed: 20033,
      includeVirtualSiliconAnnex: false,
      signingSecret: TEST_SECRET,
    });
    const vsOff = cpuOnlyRun.receipt.payload.virtualSiliconAnnex;
    assert(vsOff.included === false && vsOff.annex === null, "P5 CPU-only mode omits annex");
    assert(vsOff.substrate === "SIMULATION_ONLY" && vsOff.evidenceOnly === true, "P5 CPU-only boundary tags");

    results.push({
      id: "P5",
      name: "Virtual Silicon annex SIMULATION_ONLY/evidenceOnly & CPU-only mode",
      pass: true,
      detail: "annexIncluded=true (SIMULATION_ONLY, evidenceOnly=true, gatesSelection=false), cpuOnlyMode=PASS",
    });
  }

  // P6: SHA-256 + HMAC-SHA256 receipt signing, deterministic Markdown, and 1-byte tamper fail-closed
  {
    const verification = service.verifyAutonomyReceipt(primaryRun.receipt, TEST_SECRET);
    assert(verification.ok === true, "P6 valid receipt verifies");
    assert(verification.signatureValid === true, "P6 signature valid");
    assert(verification.ledgerChainValid === true, "P6 ledger chain valid");

    const md1 = renderAutonomyReceiptMarkdown(primaryRun.receipt);
    const md2 = renderAutonomyReceiptMarkdown(primaryRun.receipt);
    assert(md1 === primaryRun.markdown && md1 === md2, "P6 deterministic Markdown");

    // 1-byte signature tamper
    const tamperedSig: PredictiveAutonomyReceipt = {
      ...primaryRun.receipt,
      signatureHmacSha256: flipLastHexChar(primaryRun.receipt.signatureHmacSha256),
    };
    const sigCheck = service.verifyAutonomyReceipt(tamperedSig, TEST_SECRET);
    assert(sigCheck.ok === false && sigCheck.signatureValid === false, "P6 1-byte signature tamper rejected");

    // 1-byte payload tamper
    const tamperedPayload: PredictiveAutonomyReceipt = {
      ...primaryRun.receipt,
      payload: {
        ...primaryRun.receipt.payload,
        receiptId: primaryRun.receipt.payload.receiptId + "x",
      },
    };
    const payloadCheck = service.verifyAutonomyReceipt(tamperedPayload, TEST_SECRET);
    assert(payloadCheck.ok === false, "P6 1-byte payload tamper rejected");

    results.push({
      id: "P6",
      name: "SHA-256/HMAC-SHA256 signing, deterministic Markdown, 1-byte tamper fail-closed",
      pass: true,
      detail:
        "payloadSha256=" +
        primaryRun.receipt.payloadSha256.slice(0, 12) +
        "..., markdownBytes=" +
        String(Buffer.byteLength(md1, "utf8")) +
        ", sigTamperRejected=true, payloadTamperRejected=true",
    });
  }

  // P7: HTTP route fail-closed checks (503, 401, 400, 200, GET manifest)
  {
    // Unconfigured runtime -> 503 AUTH_NOT_CONFIGURED on POST, 200 on GET
    const unconfiguredRt = new PredictiveAutonomyRuntime({ signingSecret: null });
    const getRes = await unconfiguredRt.handleGet();
    assert(getRes.status === 200, "P7 GET 200");
    assert(getRes.headers.get("x-aethel-contract") === PREDICTIVE_AUTONOMY_CONTRACT, "P7 contract header");
    const getJson = (await getRes.json()) as Record<string, unknown>;
    assert(getJson.ok === true && getJson.contract === PREDICTIVE_AUTONOMY_CONTRACT, "P7 GET manifest body");

    const post503 = await unconfiguredRt.handlePost(
      new Request("http://localhost/api/v1/orchestrator/predictive-autonomy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationHandle: "acme-compute" }),
      })
    );
    assert(post503.status === 503, "P7 POST 503 when auth unset");
    const body503 = (await post503.json()) as { readonly error?: { readonly code?: string } };
    assert(body503.error?.code === "AUTH_NOT_CONFIGURED", "P7 503 AUTH_NOT_CONFIGURED");

    // Configured runtime -> 401 missing/bad token, 400 bad vertical, 200 valid run
    const rt = new PredictiveAutonomyRuntime({ signingSecret: TEST_SECRET });
    const post401 = await rt.handlePost(
      new Request("http://localhost/api/v1/orchestrator/predictive-autonomy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ organizationHandle: "acme-compute" }),
      })
    );
    assert(post401.status === 401, "P7 POST 401 without token");

    const issued = rt.identity.issueToken({
      agentId: "agent-m200-verifier",
      tenantId: "tenant-shiyan-m200",
      role: "OPERATOR",
      scopes: ["orchestrator:evidence"],
      ttlSeconds: 300,
    });

    const post400 = await rt.handlePost(
      new Request("http://localhost/api/v1/orchestrator/predictive-autonomy", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId: "tenant-shiyan-m200",
          organizationHandle: "acme-compute-m200",
          vertical: "MEDICARE",
        }),
      })
    );
    assert(post400.status === 400, "P7 POST 400 non-Compute vertical");

    const post200 = await rt.handlePost(
      new Request("http://localhost/api/v1/orchestrator/predictive-autonomy", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + issued.token,
        },
        body: JSON.stringify({
          tenantId: "tenant-shiyan-m200",
          organizationHandle: "acme-compute-m200",
          cycles: 2,
          families: ["int-matmul", "modp-convolution"],
          repeatsPerCycle: 1,
          minConfidenceThreshold: 0.7,
          includeVirtualSiliconAnnex: true,
        }),
      })
    );
    assert(post200.status === 200, "P7 POST 200 valid run");
    const body200 = (await post200.json()) as { readonly ok?: boolean; readonly receipt?: PredictiveAutonomyReceipt };
    assert(body200.ok === true && body200.receipt !== undefined, "P7 200 receipt present");
    if (!body200.receipt) throw new Error("P7 missing receipt");
    assert(service.verifyAutonomyReceipt(body200.receipt, TEST_SECRET).ok === true, "P7 HTTP receipt verifies");

    results.push({
      id: "P7",
      name: "HTTP route fail-closed checks (GET, 503, 401, 400, 200)",
      pass: true,
      detail: "GET=200, unset=503 AUTH_NOT_CONFIGURED, noToken=401, nonCompute=400, valid=200",
    });
  }

  // P8: Zero imports from src/acv/** or reports/**, honest boundaries, Acquisition gate LOCKED, outboundExecuted=false
  {
    const p = primaryRun.receipt.payload;
    assert(p.sealedAcvSeparation.sealedAcvUntouched === true, "P8 sealedAcvUntouched true");
    assert(p.sealedAcvSeparation.importsFromSrcAcv === 0, "P8 importsFromSrcAcv 0");
    assert(p.sealedAcvSeparation.importsFromReports === 0, "P8 importsFromReports 0");
    assert(p.acquisitionGate.gateState === "LOCKED", "P8 acquisition gate LOCKED");
    assert(p.acquisitionGate.verifiedExternalCustomerProofs === 0, "P8 0 external proofs");
    assert(p.acquisitionGate.requiredExternalCustomerProofs === 5, "P8 5 required proofs");
    assert(p.externalInteractionPolicy.outboundExecuted === false, "P8 outboundExecuted false");
    assert(p.honestBoundaries.liveCustomerExecutionSubstrate === "CPU_LIVE", "P8 CPU_LIVE");
    assert(p.honestBoundaries.gpuTpu === "NOT_AVAILABLE", "P8 GPU/TPU NOT_AVAILABLE");
    assert(p.honestBoundaries.virtualSilicon === "SIMULATION_ONLY", "P8 VS SIMULATION_ONLY");
    assert(p.honestBoundaries.scp4d === "STUB_ONLY", "P8 4D-SCP STUB_ONLY");
    assert(p.honestBoundaries.physicalChip === "NOT_ESTABLISHED", "P8 physical chip NOT_ESTABLISHED");

    // Static source inspection for zero imports from src/acv or reports
    const filesToInspect = [
      "src/lib/predictive-autonomy-loop/contract.ts",
      "src/lib/predictive-autonomy-loop/service.ts",
      "src/lib/predictive-autonomy-loop/http.ts",
      "src/lib/predictive-autonomy-loop/index.ts",
      "src/app/api/v1/orchestrator/predictive-autonomy/route.ts",
    ];
    for (const relPath of filesToInspect) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      const importLines = content
        .split("\n")
        .filter((line) => /^\s*(import|export)\b/.test(line));
      for (const line of importLines) {
        assert(!/\bacv\b|reports\//i.test(line), "P8 forbidden import in " + relPath + ": " + line);
      }
    }

    results.push({
      id: "P8",
      name: "Zero src/acv or reports imports, honest boundaries, LOCKED gate, outbound=false",
      pass: true,
      detail:
        "sealedAcvUntouched=true, inspectedFiles=5, acquisitionGate=LOCKED (0 of 5), outboundExecuted=false",
    });
  }

  for (const r of results) {
    console.log((r.pass ? "[PASS] " : "[FAIL] ") + r.id + " - " + r.name + " :: " + r.detail);
  }
  const passCount = results.filter((r) => r.pass).length;
  console.log("\nM200 Predictive Autonomy Verification: " + String(passCount) + "/" + String(results.length) + " PASS");
  if (passCount !== results.length) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error("M200 verification failed:", err);
  process.exit(1);
});
