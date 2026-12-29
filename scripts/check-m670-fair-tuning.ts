import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M670_ACTIVE_SEARCH_ARMS,
  M670_AI_ADVICE_SHA256,
  M670_ARMS,
  M670_MAX_SEARCH_RUNS_PER_MODEL,
  M670_MIN_NOISE_FLOOR,
  M670_MODELS,
  evaluateM670Claim,
  honestM670Claim,
} from "../src/lib/autonomous-heterogeneous-compute/m670-fair-tuning-protocol";
import {
  buildM670FairTuningView,
  loadM670FairTuningReceipt,
  verifyM670ReceiptSeal,
} from "../src/lib/autonomous-heterogeneous-compute/m670-fair-tuning-payload";

const ROOT = process.cwd();
const receipt = loadM670FairTuningReceipt();
assert.equal(verifyM670ReceiptSeal(receipt), true, "M670 receipt seal must verify");
assert.equal(receipt.milestone, "M670");
assert.equal(receipt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(receipt.machineTransfer, "UNTESTED_SINGLE_HOST");
assert.equal(receipt.m671ThreeMachineGoalMet, false);
assert.equal(receipt.billingWritesEnabled, false);
assert.equal(receipt.autoBillingAllowed, false);
assert.equal(receipt.autoMergeAllowed, false);

// Verify AI advice file copied unchanged and matches pinned SHA-256
const adviceBytes = readFileSync(path.join(ROOT, "hw/llama-cpu-inference-runner/m670_ai_advice.json"));
const adviceHash = createHash("sha256").update(adviceBytes).digest("hex");
assert.equal(adviceHash, M670_AI_ADVICE_SHA256);
assert.equal(receipt.aiAdvice.sha256, M670_AI_ADVICE_SHA256);
assert.equal(receipt.aiAdvice.alternativesSwappedIn, false);
assert.equal(receipt.host.cpus0to3SeparatePhysicalCores, true);

// Verify stable quality check proof (0% disagreement)
assert.equal(receipt.qualityStabilityProof.passed, true);
assert.equal(receipt.qualityStabilityProof.pairDisagreementRate, 0);
assert.equal(receipt.qualityStabilityProof.trialFlipRate, 0);
assert.equal(receipt.qualityStabilityProof.totalRepeatedEvaluations, 90);

// Verify noise floor never lowered below 3%
assert.ok(receipt.noiseFloor.establishedFloor >= M670_MIN_NOISE_FLOOR);

// Verify equal budgets and full trial-level search logging (3 models x 4 active arms x 24 runs = 288)
for (const modelId of M670_MODELS) {
  for (const arm of M670_ACTIVE_SEARCH_ARMS) {
    const summary = receipt.searchSummaries[modelId]?.[arm];
    assert.ok(summary, "missing search summary " + modelId + "/" + arm);
    assert.equal(summary.runsCharged, M670_MAX_SEARCH_RUNS_PER_MODEL);
  }
}
assert.equal(receipt.searchTrials.length, M670_MODELS.length * M670_ACTIVE_SEARCH_ARMS.length * M670_MAX_SEARCH_RUNS_PER_MODEL);
for (const t of receipt.searchTrials) {
  assert.equal(typeof t.wallMs, "number");
  assert.equal(typeof t.loadMs, "number");
  assert.equal(typeof t.peakRssKb, "number");
  assert.equal(typeof t.qualityPass, "boolean");
  assert.equal(typeof t.elapsedSearchMs, "number");
}

// Verify all 6 arms and 12 held-out cases exist, original pre-rerun data preserved
assert.equal(receipt.heldOutCases.length, 12);
assert.ok(Array.isArray(receipt.originalPreRerunHeldOutCases));
assert.equal(receipt.originalPreRerunHeldOutCases?.length, 12);
assert.equal(receipt.runnerDefectAndRerunDisclosure.originalRawDataPreserved, true);
assert.ok(["WIN", "NO_WIN", "INCONCLUSIVE"].includes(receipt.thresholds.overallVerdict));

const view = buildM670FairTuningView();
assert.equal(view.arms.length, M670_ARMS.length);

// Verify docs file exists and contains no banned words
const doc = readFileSync(path.join(ROOT, "docs/M670_FAIR_CPU_LLM_TUNING.md"), "utf8");
assert.equal(/\blayer\b|diagnos|patient/i.test(doc), false, "docs banned term");
assert.ok(doc.includes(receipt.receiptSha256.slice(0, 12)));
assert.ok(doc.includes("bash hw/llama-cpu-inference-runner/run-m670.sh"));

// Adversarial claim rejection checks
const badClaims = [
  { ...honestM670Claim("unequal"), unequalBudget: true },
  { ...honestM670Claim("mixed_mem"), mixedMemoryIntoLatency: true },
  { ...honestM670Claim("f16_exempt"), exemptedF16FromQuality: true },
  { ...honestM670Claim("post_hoc"), tunedRulesAfterHeldOut: true },
  { ...honestM670Claim("swap_ai"), swappedAiAdviceAlternative: true },
  { ...honestM670Claim("no_trials"), missingTrialLevelLogs: true },
  { ...honestM670Claim("transfer"), claimedMultiMachineTransfer: true },
];
for (const c of badClaims) {
  assert.equal(evaluateM670Claim(c).accepted, false, c.claimId);
}
assert.equal(evaluateM670Claim(honestM670Claim("honest")).accepted, true);

console.log(
  JSON.stringify(
    {
      milestone: "M670",
      status: "M670_FAIR_TUNING_VERIFIED",
      overallVerdict: view.overallVerdict,
      receiptSha256: view.receiptSha256,
      searchTrialsLogged: view.searchTrialsLogged,
      heldOutInconclusiveCases: view.heldOutInconclusiveCases,
    },
    null,
    2
  )
);
