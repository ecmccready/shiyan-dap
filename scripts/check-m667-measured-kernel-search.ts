import assert from "node:assert/strict";
import {
  computeBreakEvenRuns,
  detectBaselineLibraries,
  evaluatePromotion,
  m667PolicySnapshot,
} from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";
import { summarizeSamples } from "@/lib/autonomous-heterogeneous-compute/m655-measured-protocol";

const policy = m667PolicySnapshot();
assert.equal(policy.policySha256.length, 64);
assert.equal(policy.noiseFloorRelative, 0.03);
assert.equal(policy.requiresSecondConfirmationRun, true);

const ref = summarizeSamples([10.0, 10.1, 9.9, 10.05, 9.95, 10.0, 10.02, 9.98, 10.01], 1);
const tinyGain = summarizeSamples([9.85, 9.86, 9.84, 9.85, 9.87, 9.83, 9.85, 9.86, 9.84], 2);
const realGain = summarizeSamples([8.0, 8.1, 7.9, 8.05, 7.95, 8.0, 8.02, 7.98, 8.01], 3);
const loss = summarizeSamples([11.0, 11.1, 10.9, 11.05, 10.95, 11.0, 11.02, 10.98, 11.01], 4);

assert.equal(evaluatePromotion(tinyGain, ref, tinyGain, ref).verdict, "NOT_PROMOTED");
assert.equal(evaluatePromotion(loss, ref, loss, ref).verdict, "NOT_PROMOTED");
assert.equal(evaluatePromotion(realGain, ref, tinyGain, ref).verdict, "INCONCLUSIVE");
assert.equal(evaluatePromotion(realGain, ref, realGain, ref).verdict, "PROMOTED");

assert.equal(computeBreakEvenRuns(1000, 10, 11, "NOT_PROMOTED"), "NEVER");
assert.equal(computeBreakEvenRuns(1000, 10, 8, "PROMOTED"), 500);

const libs = detectBaselineLibraries();

console.log(
  JSON.stringify(
    {
      milestone: "M667",
      status: "M667_SEARCH_ENGINE_AND_RULE_VERIFIED",
      policySha256: policy.policySha256,
      libraries: libs,
    },
    null,
    2,
  ),
);
