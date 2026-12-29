import assert from "node:assert/strict";
import { buildM651GeneralizationManifest } from "../src/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility";

const m1 = buildM651GeneralizationManifest();
const m2 = buildM651GeneralizationManifest();

assert.equal(m1.status, "M651_HELDOUT_GENERALIZATION_VERIFIED");
assert.equal(m1.liveSubstrate, "CPU_LIVE");
assert.equal(m1.evidenceClass, "MODELED");
assert.equal(m1.liveHardwareMeasured, false);
assert.equal(m1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(m1.physicalChipStatus, "NOT_ESTABLISHED");
assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(m1.canonicalManifestSha256, m2.canonicalManifestSha256, "M651 manifest must be deterministic");

assert.equal(m1.heldOutCount, 4);
assert.equal(m1.oodControlCount, 2);
assert.equal(m1.allHeldOutDisjointFromM650, true);
assert(m1.meanExperienceValue > m1.meanColdStartValue, "Sealed experience must compound Value");
assert(m1.meanValueCompoundingLiftPct > 20, "Expected strong compounding lift on held-out workloads");
assert(m1.meanWastedExplorationReductionPct > 60, "Expected strong exploration cost reduction");

for (const e of m1.heldOutEvaluations) {
  assert.equal(e.disjointFromM650, true);
  assert.equal(e.oracleVerified, true);
  assert(e.experienceFullSystemValue > e.coldStartFullSystemValue);
  assert(e.lookupOverheadUnits > 0);
}

for (const o of m1.oodControlEvaluations) {
  assert.equal(o.abstained, true);
  assert.equal(o.decision, "ABSTAIN_KEEP_BASELINE");
  assert.equal(o.promoted, false);
  assert.equal(o.baselinePreserved, true);
}

// Strict Blackwell SIMULATION_ONLY honesty
const bw = m1.blackwellComparison;
assert.equal(bw.substrate, "SIMULATION_ONLY");
assert.equal(bw.evidenceOnly, true);
assert.equal(bw.canOverrideCpuGate, false);
assert.equal(bw.liveHardwareMeasured, false);
assert.equal(bw.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(bw.regimes.length, 3);

assert.equal(m1.adversarialProbesPassed, 12);
assert.equal(m1.adversarialProbesTotal, 12);

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      heldOutCount: m1.heldOutCount,
      oodControlCount: m1.oodControlCount,
      meanColdStartValue: m1.meanColdStartValue,
      meanExperienceValue: m1.meanExperienceValue,
      meanValueCompoundingLiftPct: m1.meanValueCompoundingLiftPct,
      meanWastedExplorationReductionPct: m1.meanWastedExplorationReductionPct,
      blackwellRegimes: bw.regimes.map((r) => ({ id: r.regimeId, ratio: r.modeledValueRatio })),
      adversarial: `${m1.adversarialProbesPassed}/${m1.adversarialProbesTotal}`,
      canonicalManifestSha256: m1.canonicalManifestSha256,
    },
    null,
    2
  )
);
