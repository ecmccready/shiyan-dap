import assert from "node:assert/strict";
import {
  computeBreakEvenRuns,
  evaluatePromotion,
} from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";
import {
  loadCommittedM668Receipt,
  verifyM668ReceiptIntegrity,
} from "@/lib/autonomous-heterogeneous-compute/m668-heldout-kernel-evidence";

const receipt = loadCommittedM668Receipt();
const integrity = verifyM668ReceiptIntegrity(receipt);
assert.equal(integrity.ok, true, `M668 receipt integrity failed: ${integrity.errors.join(", ")}`);

// Independently verify every verdict and break-even from committed stats (never assert Shiyan wins!)
for (const w of receipt.workloads) {
  const evoCheck = evaluatePromotion(
    w.evolutionaryPrimary,
    w.bestBaselinePrimary,
    w.evolutionaryConfirm,
    w.bestBaselineConfirm,
  );
  assert.equal(evoCheck.verdict, w.evolutionaryVsBestBaseline.verdict, `evo verdict drift on ${w.workload.workloadId}`);

  const randCheck = evaluatePromotion(
    w.randomPrimary,
    w.bestBaselinePrimary,
    w.randomConfirm,
    w.bestBaselineConfirm,
  );
  assert.equal(randCheck.verdict, w.randomVsBestBaseline.verdict, `rand verdict drift on ${w.workload.workloadId}`);

  const beEvo = computeBreakEvenRuns(
    w.evolutionaryArm.totalSearchCostMs,
    w.bestBaselinePrimary.median,
    w.evolutionaryPrimary.median,
    w.evolutionaryVsBestBaseline.verdict,
  );
  assert.equal(beEvo, w.evolutionaryBreakEvenRuns, `evo break-even drift on ${w.workload.workloadId}`);
  assert.ok(w.rawSamples.primary[w.bestBaselineId].length >= 15, "raw primary samples must be retained");
  assert.ok(w.rawSamples.confirm[w.bestBaselineId].length >= 15, "raw confirm samples must be retained");
}

console.log(
  JSON.stringify(
    {
      milestone: "M668",
      status: "M668_HELDOUT_RECEIPT_VERIFIED",
      receiptSha256: receipt.receiptSha256,
      policySha256: receipt.policy.policySha256,
      heldOutSeed: receipt.heldOutSeed,
      summary: receipt.summary,
    },
    null,
    2,
  ),
);
