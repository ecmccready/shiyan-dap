import assert from "node:assert/strict";
import { buildM641Manifest } from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";
import { buildM642LedgerManifest } from "@/lib/frontier-redefinition/m642-frontier-redefinition-ledger";
import { buildM643FrontierRedefinitionResponse } from "@/lib/frontier-redefinition/m643-frontier-redefinition-payload";
import {
  buildM645Manifest,
  measureLiveCpuWorkloadProbe,
} from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  buildM646Manifest,
  runLiveCpuResidualProbe,
} from "@/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop";
import { buildM647LedgerManifest } from "@/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import {
  buildM650CoreOptimizationManifest,
  runLiveCpuOptimizationProbe,
} from "@/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop";
import { buildM651GeneralizationManifest } from "@/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility";
import { buildM652ConsolidatedLedgerManifest } from "@/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger";

const m641 = buildM641Manifest();
assert.equal(m641.evidenceClass, "MODELED");
assert.equal(m641.claimStatus, "UNPROVEN");
assert.equal(m641.liveHardwareMeasured, false);
assert.equal(m641.cpuAmortization.substrate, "MODELED");
assert.equal(m641.cpuAmortization.evidenceClass, "MODELED");
assert.equal(m641.cpuAmortization.claimStatus, "UNPROVEN");
assert.equal(m641.cpuAmortization.liveHardwareMeasured, false);
assert.notEqual(m641.cpuAmortization.singleRunN1.verdict, "PROMOTED");
assert.notEqual(m641.cpuAmortization.tenRunN10.verdict, "PROMOTED");

const m642 = buildM642LedgerManifest();
assert.equal(
  m642.supersededMerkleRoot,
  "f6f3b16243efd6c0db73346594e5e8db566b94025ede00daa35f075a19dd4dd8",
);
assert.notEqual(m642.frontierRedefinitionMerkleRoot, m642.supersededMerkleRoot);

const m643 = buildM643FrontierRedefinitionResponse(null);
assert.equal(
  m643.supersededPayloadSha256,
  "c937a387acc2fbf8d138eb8dee9ba3add79dc38d94311a53a38649b0be24518b",
);
assert.notEqual(m643.payloadSha256, m643.supersededPayloadSha256);

const m645 = buildM645Manifest();
assert.equal(m645.evidenceClass, "MODELED");
assert.equal(m645.liveHardwareMeasured, false);
for (const w of m645.canonicalWorkloads) {
  assert.equal(w.evidenceClass, "MODELED");
  assert.equal(w.liveHardwareMeasured, false);
}

const m646 = buildM646Manifest();
assert.equal(m646.evidenceClass, "MODELED");
assert.equal(m646.liveHardwareMeasured, false);

const m650 = buildM650CoreOptimizationManifest();
assert.equal(m650.evidenceClass, "MODELED");
assert.equal(m650.liveHardwareMeasured, false);

const m651 = buildM651GeneralizationManifest();
assert.equal(m651.evidenceClass, "MODELED");
assert.equal(m651.liveHardwareMeasured, false);
for (const h of m651.heldOutEvaluations) {
  assert.equal(h.evidenceClass, "MODELED");
  assert.equal(h.liveHardwareMeasured, false);
}

const p645 = measureLiveCpuWorkloadProbe(24);
assert.equal(p645.evidenceClass, "MEASURED_HOST_PROBE");
assert.equal(p645.liveHardwareMeasured, true);

const p646a = runLiveCpuResidualProbe();
const p646b = runLiveCpuResidualProbe();
assert.equal(p646a.evidenceClass, "MEASURED_HOST_PROBE");
assert.equal(p646a.liveHardwareMeasured, true);
assert.equal(p646a.round1PredictedMs, p646b.round1PredictedMs);

const p650a = runLiveCpuOptimizationProbe(20);
const p650b = runLiveCpuOptimizationProbe(20);
assert.equal(p650a.evidenceClass, "MEASURED_HOST_PROBE");
assert.equal(p650a.liveHardwareMeasured, true);
for (let i = 0; i < p650a.measurements.length; i += 1) {
  assert.equal(p650a.measurements[i].predictedCostUnits, p650b.measurements[i].predictedCostUnits);
}

const m647 = buildM647LedgerManifest();
const m652 = buildM652ConsolidatedLedgerManifest();

console.log(
  JSON.stringify(
    {
      milestone: "M665",
      status: "M665_EVIDENCE_LABELS_VERIFIED",
      resealed: {
        m642MerkleRoot: m642.frontierRedefinitionMerkleRoot,
        m642SupersededMerkleRoot: m642.supersededMerkleRoot,
        m643PayloadSha256: m643.payloadSha256,
        m643SupersededPayloadSha256: m643.supersededPayloadSha256,
        m647MerkleRoot: m647.heterogeneousComputeMerkleRoot,
        m652MerkleRoot: m652.consolidatedCoreMerkleRoot,
      },
    },
    null,
    2,
  ),
);
