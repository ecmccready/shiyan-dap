import assert from "node:assert/strict";
import { buildM647LedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";

const l1 = buildM647LedgerManifest();
const l2 = buildM647LedgerManifest();

assert.equal(l1.status, "HETEROGENEOUS_COMPUTE_LEDGER_SEALED");
assert.equal(l1.heterogeneousComputeMerkleRoot, l2.heterogeneousComputeMerkleRoot, "Merkle root must be deterministic");
assert.equal(l1.leaves.length, 6);
assert.equal(l1.proofsVerified, 6);
assert.equal(l1.proofsTotal, 6);
assert.equal(l1.tamperProbesRejected, 6);
assert.equal(l1.tamperProbesTotal, 6);
assert.equal(l1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(l1.virtualSiliconStatus, "SIMULATION_ONLY");
assert.equal(l1.physicalChipStatus, "NOT_ESTABLISHED");
assert.equal(l1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

for (const profile of l1.simulatedProfiles) {
  assert.equal(profile.substrate, "SIMULATION_ONLY");
  assert.equal(profile.evidenceOnly, true);
  assert.equal(profile.canOverrideCpuGate, false);
  assert.equal(profile.liveHardwareMeasured, false);
  assert.equal(profile.gpuTpuStatus, "NOT_AVAILABLE");
}

console.log(
  JSON.stringify(
    {
      milestone: l1.milestone,
      status: l1.status,
      leaves: l1.leaves.length,
      proofsVerified: `${l1.proofsVerified}/${l1.proofsTotal}`,
      tamperProbesRejected: `${l1.tamperProbesRejected}/${l1.tamperProbesTotal}`,
      simulatedTiers: l1.simulatedProfiles.map((p) => `${p.tier}:${p.modeledFullSystemValueRatio}x`),
      heterogeneousComputeMerkleRoot: l1.heterogeneousComputeMerkleRoot,
    },
    null,
    2
  )
);
