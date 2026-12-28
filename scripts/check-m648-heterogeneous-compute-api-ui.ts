import assert from "node:assert/strict";
import { buildM647LedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import {
  buildHeterogeneousComputeCardView,
  buildM648HeterogeneousComputeResponse,
  parseHeterogeneousComputeQuery,
} from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

const m647 = buildM647LedgerManifest();
const r1 = buildM648HeterogeneousComputeResponse(null);
const r2 = buildM648HeterogeneousComputeResponse(null);
const card = buildHeterogeneousComputeCardView();

assert.equal(r1.ok, true);
assert.equal(r1.readOnly, true);
assert.equal(r1.route, "/api/v1/orchestrator/heterogeneous-compute");
assert.equal(r1.payloadSha256, r2.payloadSha256, "M648 payloadSha256 must be deterministic");
assert.equal(r1.heterogeneousComputeMerkleRoot, m647.heterogeneousComputeMerkleRoot);
assert.equal(card.merkleRootFull, m647.heterogeneousComputeMerkleRoot);
assert.equal(card.payloadSha256Full, r1.payloadSha256);

// Honesty boundaries
assert.equal(r1.honesty.liveSubstrate, "CPU_LIVE");
assert.equal(r1.honesty.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(r1.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
assert.equal(r1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(r1.honesty.simulationCanOverrideCpuGate, false);
assert.equal(r1.honesty.billingWritesEnabled, false);

// Query parsing
const validQ = parseHeterogeneousComputeQuery(new URLSearchParams("section=residual"));
assert.equal(validQ.ok, true);
const badQ = parseHeterogeneousComputeQuery(new URLSearchParams("section=forged"));
assert.equal(badQ.ok, false);

console.log(
  JSON.stringify(
    {
      milestone: r1.milestone,
      route: r1.route,
      heterogeneousComputeMerkleRoot: r1.heterogeneousComputeMerkleRoot,
      payloadSha256: r1.payloadSha256,
      summary: r1.summary,
    },
    null,
    2
  )
);
