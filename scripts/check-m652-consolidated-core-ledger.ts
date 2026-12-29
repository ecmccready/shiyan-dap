import assert from "node:assert/strict";
import { buildM647LedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import { buildM652ConsolidatedLedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger";

const m647 = buildM647LedgerManifest();
const l1 = buildM652ConsolidatedLedgerManifest();
const l2 = buildM652ConsolidatedLedgerManifest();

assert.equal(l1.status, "CONSOLIDATED_CORE_LEDGER_SEALED");
assert.equal(l1.consolidatedCoreMerkleRoot, l2.consolidatedCoreMerkleRoot, "M652 Merkle root must be deterministic");
assert.equal(l1.parentM647MerkleRoot, m647.heterogeneousComputeMerkleRoot, "Must chain M647 parent root");
assert.equal(l1.leaves.length, 8);
assert.equal(l1.proofsVerified, 8);
assert.equal(l1.proofsTotal, 8);
assert.equal(l1.tamperProbesRejected, 8);
assert.equal(l1.tamperProbesTotal, 8);

assert.equal(l1.liveSubstrate, "CPU_LIVE");
assert.equal(l1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(l1.virtualSiliconStatus, "SIMULATION_ONLY");
assert.equal(l1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

console.log(
  JSON.stringify(
    {
      milestone: l1.milestone,
      status: l1.status,
      parentM647MerkleRoot: l1.parentM647MerkleRoot,
      consolidatedCoreMerkleRoot: l1.consolidatedCoreMerkleRoot,
      proofs: `${l1.proofsVerified}/${l1.proofsTotal}`,
      tamperRejected: `${l1.tamperProbesRejected}/${l1.tamperProbesTotal}`,
    },
    null,
    2
  )
);
