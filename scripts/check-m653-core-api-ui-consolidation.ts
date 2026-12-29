import assert from "node:assert/strict";
import { buildM647LedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import { buildM652ConsolidatedLedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger";
import {
  buildHeterogeneousComputeCardView,
  buildM648HeterogeneousComputeResponse,
  parseHeterogeneousComputeQuery,
} from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

const m647 = buildM647LedgerManifest();
const m652 = buildM652ConsolidatedLedgerManifest();
const r1 = buildM648HeterogeneousComputeResponse(null);
const r2 = buildM648HeterogeneousComputeResponse(null);
const card = buildHeterogeneousComputeCardView();

assert.equal(r1.ok, true);
assert.equal(r1.readOnly, true);
assert.equal(r1.consolidationMilestone, "M653");
assert.equal(r1.consolidatedStatus, "CONSOLIDATED_CORE_LEDGER_SEALED");
assert.equal(r1.payloadSha256, r2.payloadSha256, "Consolidated payloadSha256 must be deterministic");
assert.equal(r1.heterogeneousComputeMerkleRoot, m647.heterogeneousComputeMerkleRoot);
assert.equal(r1.consolidatedCoreMerkleRoot, m652.consolidatedCoreMerkleRoot);
assert.equal(card.consolidatedMerkleRootFull, m652.consolidatedCoreMerkleRoot);
assert.equal(card.payloadSha256Full, r1.payloadSha256);

// New optional section filters (including case-insensitive lookup)
for (const sec of ["coreLoop", "coreloop", "generalization", "consolidatedLedger", "consolidatedledger"]) {
  const q = parseHeterogeneousComputeQuery(new URLSearchParams(`section=${sec}`));
  assert.equal(q.ok, true, `Expected section ${sec} to parse`);
  if (q.ok && q.section) {
    const partial = buildM648HeterogeneousComputeResponse(q.section);
    assert.equal(partial.section, q.section);
  }
}

const badQ = parseHeterogeneousComputeQuery(new URLSearchParams("section=nonexistent"));
assert.equal(badQ.ok, false);

// Full payload contains consolidated sections
assert(r1.coreLoop && r1.coreLoop.status === "M650_CORE_OPTIMIZATION_LOOP_VERIFIED");
assert(r1.generalization && r1.generalization.status === "M651_HELDOUT_GENERALIZATION_VERIFIED");
assert(r1.consolidatedLedger && r1.consolidatedLedger.consolidatedCoreMerkleRoot === m652.consolidatedCoreMerkleRoot);

// Honesty boundaries preserved
assert.equal(r1.honesty.liveSubstrate, "CPU_LIVE");
assert.equal(r1.honesty.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(r1.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
assert.equal(r1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(r1.honesty.simulationCanOverrideCpuGate, false);
assert.equal(r1.honesty.billingWritesEnabled, false);

console.log(
  JSON.stringify(
    {
      milestone: "M653",
      route: r1.route,
      consolidatedCoreMerkleRoot: r1.consolidatedCoreMerkleRoot,
      payloadSha256: r1.payloadSha256,
      coreLoopMeanValueGainPct: r1.summary.coreLoopMeanValueGainPct,
      heldOutValueCompoundingLiftPct: r1.summary.heldOutValueCompoundingLiftPct,
    },
    null,
    2
  )
);
