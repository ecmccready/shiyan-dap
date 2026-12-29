import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  evaluateM675Claim,
  honestM675Claim,
  M675_EXCLUSION_RULES,
  M675_MILESTONE,
  M675_PROTOCOL_SHA256,
  M675_RETEST_THRESHOLDS,
  M675_VALIDATION_THRESHOLDS,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity-protocol";
import {
  bootstrapMedianCi,
  calibrateNoiseFloorFromAA,
  computePairedVerdict,
  evaluateInterference,
  flagUnexplainedSlowOutliers,
  generatePairedOrders,
  loadM675Receipt,
  planCoreReservation,
  verifyM675ReceiptSeal,
  type InterferenceSample,
  type PairedAttempt,
  type TrialMetrics,
} from "../src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  loadM676Receipt,
  verifyM676ReceiptSeal,
} from "../src/lib/autonomous-heterogeneous-compute/m676-waste-model";

const ROOT = process.cwd();

function makeSyntheticTrial(overrides: Partial<TrialMetrics> & { wallMs: number }): TrialMetrics {
  const cleanInterference = evaluateInterference(
    [
      {
        tMs: 75,
        externalCpuPct: 12,
        stealPct: 0,
        psiCpuSomePct: 0.5,
        psiCpuFullPct: 0,
        voluntaryCtxtSwitchesDelta: 10,
        involuntaryCtxtSwitchesDelta: 1,
        samplerTickCpuMs: 0.8,
      },
    ],
    overrides.wallMs,
    75
  );
  return {
    specId: overrides.specId ?? "synthetic",
    wallMs: overrides.wallMs,
    cpuUserMs: overrides.cpuUserMs ?? overrides.wallMs * 0.9,
    cpuSysMs: overrides.cpuSysMs ?? overrides.wallMs * 0.05,
    totalCpuMs: overrides.totalCpuMs ?? overrides.wallMs * 0.95,
    peakRssKb: overrides.peakRssKb ?? 16384,
    allocatedCores: overrides.allocatedCores ?? 1,
    totalCostCoreMs: overrides.totalCostCoreMs ?? overrides.wallMs,
    exitCode: overrides.exitCode ?? 0,
    outputCheckPassed: overrides.outputCheckPassed ?? true,
    cacheState: overrides.cacheState ?? "NEW_INPUT",
    lifecyclePhase: overrides.lifecyclePhase ?? "STEADY_STATE",
    unexplainedSlowOutlier: false,
    interference: overrides.interference ?? cleanInterference,
  };
}

// =========================================================================
// 1. Unit tests of interference exclusion & honest degradation (synthetic)
// =========================================================================
{
  // Clean interference with a 10x slow wallMs MUST NOT be excluded (exclusion never depends on time)
  const cleanSlow = evaluateInterference(
    [
      {
        tMs: 75,
        externalCpuPct: 15,
        stealPct: 0.2,
        psiCpuSomePct: 1.0,
        psiCpuFullPct: 0,
        voluntaryCtxtSwitchesDelta: 5,
        involuntaryCtxtSwitchesDelta: 0,
        samplerTickCpuMs: 1.2,
      },
    ],
    5289,
    75
  );
  assert.equal(cleanSlow.disturbed, false, "Slow wall time alone must never cause exclusion");
  assert.equal(cleanSlow.disturbanceReasons.length, 0);

  // External CPU spike > 150% MUST be excluded even with fast wallMs
  const spikeFast = evaluateInterference(
    [
      {
        tMs: 75,
        externalCpuPct: 185,
        stealPct: 0,
        psiCpuSomePct: 2,
        psiCpuFullPct: 0,
        voluntaryCtxtSwitchesDelta: 5,
        involuntaryCtxtSwitchesDelta: 2,
        samplerTickCpuMs: 1.0,
      },
    ],
    100,
    75
  );
  assert.equal(spikeFast.disturbed, true);
  assert.ok(spikeFast.disturbanceReasons.some((r) => r.startsWith("EXTERNAL_CPU_SPIKE")));

  // Steal > 10% and PSI > 25% MUST be excluded
  const stealPsi = evaluateInterference(
    [
      {
        tMs: 75,
        externalCpuPct: 20,
        stealPct: 14.5,
        psiCpuSomePct: 31.0,
        psiCpuFullPct: 5.0,
        voluntaryCtxtSwitchesDelta: 2,
        involuntaryCtxtSwitchesDelta: 4,
        samplerTickCpuMs: 1.0,
      },
    ],
    200,
    75
  );
  assert.equal(stealPsi.disturbed, true);
  assert.ok(stealPsi.disturbanceReasons.some((r) => r.startsWith("CPU_STEAL_EXCEEDED")));
  assert.ok(stealPsi.disturbanceReasons.some((r) => r.startsWith("PSI_CPU_PRESSURE_EXCEEDED")));

  // Missing /proc sources degrade honestly to null / unavailable
  const degradedSamples: InterferenceSample[] = [
    {
      tMs: 75,
      externalCpuPct: 10,
      stealPct: null,
      psiCpuSomePct: null,
      psiCpuFullPct: null,
      voluntaryCtxtSwitchesDelta: null,
      involuntaryCtxtSwitchesDelta: null,
      samplerTickCpuMs: 0.5,
    },
  ];
  const degraded = evaluateInterference(degradedSamples, 200, 75);
  assert.equal(degraded.stealAvailable, false);
  assert.equal(degraded.maxStealPct, null);
  assert.equal(degraded.psiAvailable, false);
  assert.equal(degraded.maxPsiCpuSomePct, null);
  assert.equal(degraded.contextSwitchesAvailable, false);
  assert.equal(degraded.disturbed, false);
}

// =========================================================================
// 2. Unit tests of unexplained slow outlier flagging (keep, never exclude)
// =========================================================================
{
  const flags = flagUnexplainedSlowOutliers([100, 102, 99, 520, 101]);
  assert.deepEqual(flags, [false, false, false, true, false]);
}

// =========================================================================
// 3. Unit tests of paired verdict logic, cache/phase separation & full cost
// =========================================================================
{
  const orders1 = generatePairedOrders(8, 42);
  const orders2 = generatePairedOrders(8, 42);
  assert.deepEqual(orders1, orders2, "Paired orders must be deterministically seeded");

  const plan = planCoreReservation(8);
  assert.deepEqual(plan.trialCores, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(plan.harnessCores, [6, 7]);

  // BETTER requires whole CI below -noiseFloorPct AND all output checks passing
  const betterAttempts: PairedAttempt[] = Array.from({ length: 6 }, (_, i) => ({
    pairIndex: i,
    attemptIndex: 0,
    order: i % 2 === 0 ? "AB" : "BA",
    trialA: makeSyntheticTrial({ wallMs: 200 + (i % 3) }),
    trialB: makeSyntheticTrial({ wallMs: 160 + (i % 3), peakRssKb: 18000 }),
    excluded: false,
    exclusionReasons: [],
  }));
  // Add one excluded rerun attempt to verify full cost includes excluded reruns + search
  betterAttempts.push({
    pairIndex: 5,
    attemptIndex: 1,
    order: "BA",
    trialA: makeSyntheticTrial({ wallMs: 210 }),
    trialB: makeSyntheticTrial({ wallMs: 195 }),
    excluded: true,
    exclusionReasons: ["A:EXTERNAL_CPU_SPIKE (210% > 150%)"],
  });
  const betterRes = computePairedVerdict({
    comparisonId: "syn_better",
    seed: 101,
    pairsRequested: 6,
    noiseFloorPct: 2.0,
    attempts: betterAttempts,
    searchOverheadCoreMs: 500,
  });
  assert.equal(betterRes.verdict, "BETTER");
  assert.equal(betterRes.fullCost.searchOverheadCoreMs, 500);
  assert.ok(betterRes.fullCost.excludedRerunCoreMs > 0);
  assert.equal(
    Math.round(betterRes.fullCost.totalFullCostCoreMs),
    Math.round(
      betterRes.fullCost.searchOverheadCoreMs +
        betterRes.fullCost.cleanTrialsCoreMs +
        betterRes.fullCost.excludedRerunCoreMs
    )
  );
  assert.equal(betterRes.peakMemoryKb.medianB, 18000);

  // Failed output check MUST block BETTER
  const badOutAttempts = betterAttempts.map((a, idx) =>
    idx === 0 ? { ...a, trialB: { ...a.trialB, outputCheckPassed: false } } : a
  );
  const badOutRes = computePairedVerdict({
    comparisonId: "syn_bad_out",
    seed: 101,
    pairsRequested: 6,
    noiseFloorPct: 2.0,
    attempts: badOutAttempts,
  });
  assert.equal(badOutRes.verdict, "INCONCLUSIVE");
  assert.equal(badOutRes.allOutputChecksPassed, false);

  // WORSE when whole CI > +noiseFloorPct
  const worseAttempts: PairedAttempt[] = Array.from({ length: 6 }, (_, i) => ({
    pairIndex: i,
    attemptIndex: 0,
    order: i % 2 === 0 ? "AB" : "BA",
    trialA: makeSyntheticTrial({ wallMs: 200 }),
    trialB: makeSyntheticTrial({ wallMs: 235 }),
    excluded: false,
    exclusionReasons: [],
  }));
  assert.equal(
    computePairedVerdict({
      comparisonId: "syn_worse",
      seed: 102,
      pairsRequested: 6,
      noiseFloorPct: 2.0,
      attempts: worseAttempts,
    }).verdict,
    "WORSE"
  );

  // NO_CLEAR_DIFFERENCE when CI overlaps noise floor
  const tieAttempts: PairedAttempt[] = Array.from({ length: 6 }, (_, i) => ({
    pairIndex: i,
    attemptIndex: 0,
    order: i % 2 === 0 ? "AB" : "BA",
    trialA: makeSyntheticTrial({ wallMs: 200 }),
    trialB: makeSyntheticTrial({ wallMs: 200 + (i % 2 === 0 ? 1 : -1) }),
    excluded: false,
    exclusionReasons: [],
  }));
  assert.equal(
    computePairedVerdict({
      comparisonId: "syn_tie",
      seed: 103,
      pairsRequested: 6,
      noiseFloorPct: 2.0,
      attempts: tieAttempts,
    }).verdict,
    "NO_CLEAR_DIFFERENCE"
  );

  // INCONCLUSIVE when clean pairs < minCleanPairs
  assert.equal(
    computePairedVerdict({
      comparisonId: "syn_few",
      seed: 104,
      pairsRequested: 6,
      noiseFloorPct: 2.0,
      attempts: tieAttempts.slice(0, 3),
    }).verdict,
    "INCONCLUSIVE"
  );

  // Pooling NEW_INPUT and REPEATED_INPUT MUST throw
  assert.throws(
    () =>
      computePairedVerdict({
        comparisonId: "syn_mixed_cache",
        seed: 105,
        pairsRequested: 2,
        noiseFloorPct: 2.0,
        attempts: [
          {
            pairIndex: 0,
            attemptIndex: 0,
            order: "AB",
            trialA: makeSyntheticTrial({ wallMs: 200, cacheState: "NEW_INPUT" }),
            trialB: makeSyntheticTrial({ wallMs: 180, cacheState: "REPEATED_INPUT" }),
            excluded: false,
            exclusionReasons: [],
          },
        ],
      }),
    /M675_PROTOCOL_VIOLATION/
  );

  // Pooling STARTUP and STEADY_STATE MUST throw
  assert.throws(
    () =>
      computePairedVerdict({
        comparisonId: "syn_mixed_phase",
        seed: 106,
        pairsRequested: 2,
        noiseFloorPct: 2.0,
        attempts: [
          {
            pairIndex: 0,
            attemptIndex: 0,
            order: "AB",
            trialA: makeSyntheticTrial({ wallMs: 200, lifecyclePhase: "STARTUP" }),
            trialB: makeSyntheticTrial({ wallMs: 180, lifecyclePhase: "STEADY_STATE" }),
            excluded: false,
            exclusionReasons: [],
          },
        ],
      }),
    /M675_PROTOCOL_VIOLATION/
  );

  // Bootstrap CI & noise floor calibration determinism
  const ci = bootstrapMedianCi([-1, 0, 1, -0.5, 0.5, 0.2], 777);
  assert.ok(ci.ciLow <= ci.median && ci.median <= ci.ciHigh);
  const nf = calibrateNoiseFloorFromAA([-1, 0, 1, -0.5, 0.5, 0.2], 777);
  assert.ok(nf.noiseFloorPct >= M675_VALIDATION_THRESHOLDS.minNoiseFloorPct);
}

// =========================================================================
// 4. Claim evaluator checks
// =========================================================================
{
  assert.equal(evaluateM675Claim(honestM675Claim("honest")).accepted, true);
  assert.equal(
    evaluateM675Claim({ ...honestM675Claim("bad_time"), excludedOnMeasuredTime: true }).accepted,
    false
  );
  assert.equal(
    evaluateM675Claim({ ...honestM675Claim("bad_cache"), pooledCacheStates: true }).accepted,
    false
  );
  assert.equal(
    evaluateM675Claim({ ...honestM675Claim("bad_refit"), refitM676ParametersOnRetest: true })
      .accepted,
    false
  );
}

// =========================================================================
// 5. Sealed M675 protocol & receipt validation + M676 receipt untouched
// =========================================================================
const protocolJson = JSON.parse(
  readFileSync(
    path.join(ROOT, "src/lib/autonomous-heterogeneous-compute/receipts/m675-measurement-integrity-protocol.json"),
    "utf8"
  )
);
assert.equal(sha256Canonical(protocolJson), M675_PROTOCOL_SHA256, "M675 protocol SHA256 mismatch");

const receipt = loadM675Receipt(ROOT);
assert.equal(receipt.milestone, M675_MILESTONE);
assert.equal(receipt.protocolSha256, M675_PROTOCOL_SHA256);
assert.equal(receipt.substrate, "CPU_LIVE");
assert.equal(receipt.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(receipt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(verifyM675ReceiptSeal(receipt), true, "M675 receipt SHA256 seal invalid");

// Part 1 validation passed frozen thresholds
assert.equal(receipt.part1Validation.overallValidationPassed, true);
assert.ok(receipt.part1Validation.aaFalseWinRate <= M675_VALIDATION_THRESHOLDS.maxAaFalseWinRate);
assert.ok(
  receipt.part1Validation.injectedSlowdownDetectionRate >=
    M675_VALIDATION_THRESHOLDS.minSlowdownDetectionRate
);
assert.ok(
  receipt.part1Validation.injectedLoadFlagRate >= M675_VALIDATION_THRESHOLDS.minInjectedLoadFlagRate
);
assert.ok(
  receipt.part1Validation.medianSamplerOverheadPct <=
    M675_VALIDATION_THRESHOLDS.maxMedianSamplerOverheadPct
);

// Part 2 retest used M676 unchanged params and honest verdict
const m676Receipt = loadM676Receipt(ROOT);
assert.equal(verifyM676ReceiptSeal(m676Receipt), true, "M676 receipt must remain untouched and sealed");
assert.deepEqual(
  receipt.part2M676Retest.parametersUnchangedFromM676,
  m676Receipt.fittedParameters,
  "M675 retest must use M676 fitted parameters unchanged"
);
assert.equal(receipt.part2M676Retest.cacheState, "NEW_INPUT");
assert.equal(receipt.part2M676Retest.lifecyclePhase, "STEADY_STATE");
assert.equal(
  receipt.part2M676Retest.thresholdVerdicts.overallRetestVerdict,
  "NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE"
);
assert.equal(receipt.part2M676Retest.thresholdVerdicts.m677DefaultModel, "PLAIN_ROOFLINE");
assert.ok(
  receipt.part2M676Retest.cleanConfigSurvivalRate >=
    M675_RETEST_THRESHOLDS.minCleanConfigSurvivalRate
);
assert.equal(M675_EXCLUSION_RULES.maxExternalCpuPct, 150.0);

// 6. Doc exists, cites frozen commit, and has no banned terms
const doc = readFileSync(path.join(ROOT, "docs/M675_MEASUREMENT_INTEGRITY.md"), "utf8");
assert.ok(doc.includes(receipt.protocolFreezeCommit.slice(0, 8)));
assert.equal(new RegExp("\\b" + "lay" + "er\\b", "i").test(doc), false, "Banned term in M675 doc");
assert.equal(new RegExp("dia" + "gnos", "i").test(doc), false, "Banned term in M675 doc");
assert.equal(new RegExp("\\b" + "pati" + "ents?\\b", "i").test(doc), false, "Banned term in M675 doc");

console.log(
  JSON.stringify({
    ok: true,
    milestone: M675_MILESTONE,
    part1ValidationPassed: receipt.part1Validation.overallValidationPassed,
    aaFalseWinRate: receipt.part1Validation.aaFalseWinRate,
    injectedSlowdownDetectionRate: receipt.part1Validation.injectedSlowdownDetectionRate,
    injectedLoadFlagRate: receipt.part1Validation.injectedLoadFlagRate,
    medianSamplerOverheadPct: receipt.part1Validation.medianSamplerOverheadPct,
    part2RetestVerdict: receipt.part2M676Retest.thresholdVerdicts.overallRetestVerdict,
    m677DefaultModel: receipt.part2M676Retest.thresholdVerdicts.m677DefaultModel,
    receiptSha256: receipt.receiptSha256,
  })
);
