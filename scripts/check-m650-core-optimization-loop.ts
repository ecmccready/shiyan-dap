import assert from "node:assert/strict";
import {
  buildM650CoreOptimizationManifest,
  runLiveCpuOptimizationProbe,
} from "../src/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop";

const m1 = buildM650CoreOptimizationManifest();
const m2 = buildM650CoreOptimizationManifest();

assert.equal(m1.status, "M650_CORE_OPTIMIZATION_LOOP_VERIFIED");
assert.equal(m1.substrate, "CPU_LIVE");
assert.equal(m1.evidenceClass, "MODELED");
assert.equal(m1.liveHardwareMeasured, false);
assert.equal(m1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(m1.physicalBoardStatus, "NEEDS_REAL_BOARD");
assert.equal(m1.canonicalManifestSha256, m2.canonicalManifestSha256, "M650 manifest must be deterministic");

assert.equal(m1.workloadsProcessed, 6);
assert.equal(m1.candidatesEvaluatedTotal, 18);
assert(m1.meanSelectedValue > m1.meanBaselineValue, "Selected strategy Value must beat baseline");
assert(m1.meanValueGainPct > 15, "Expected material full-system Value gain on CPU_LIVE");
assert(m1.meanResidualAbsErrorPct < 5, "Expected tight residual error after M646 calibration");

// Verify SHA-256 experience chain continuity
let expectedPrev = m1.experienceChainGenesis;
for (const rec of m1.experienceRecords) {
  assert.equal(rec.prevRecordSha256, expectedPrev, "Experience chain prev hash mismatch");
  assert.equal(rec.oracleVerified, true);
  assert(rec.valueGainPct > 0, "Selected strategy must improve Value");
  expectedPrev = rec.recordSha256;
}
assert.equal(expectedPrev, m1.experienceChainHeadSha256);

// Full-cost amortization: N=1 NOT_PROMOTED, N* >= 2, N=10 PROMOTED
const n1 = m1.amortization.points.find((p) => p.runsN === 1);
const n10 = m1.amortization.points.find((p) => p.runsN === 10);
assert(n1 && n1.decision === "NOT_PROMOTED" && n1.netImprovementPct < 0, "N=1 must be honestly NOT_PROMOTED");
assert(m1.amortization.breakEvenNStar >= 2, "Break-even N* must reflect construction cost");
assert(n10 && n10.decision === "PROMOTED" && n10.netImprovementPct > 0, "N=10 must be PROMOTED");

// Rollbacks & adversarial rejections
assert.equal(m1.rollbackChecks.length, 3);
assert(m1.rollbackChecks.every((r) => r.rolledBack), "All 3 rollback checks must roll back");
assert.equal(m1.adversarialProbesPassed, 12);
assert.equal(m1.adversarialProbesTotal, 12);

// Real live host CPU_LIVE probe
const live = runLiveCpuOptimizationProbe(32);
assert.equal(live.substrate, "CPU_LIVE");
assert.equal(live.liveHardwareMeasured, true);
assert.equal(live.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(live.allOracleParityMatched, true);
assert.equal(live.measurements.length, 3);

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      workloadsProcessed: m1.workloadsProcessed,
      meanBaselineValue: m1.meanBaselineValue,
      meanSelectedValue: m1.meanSelectedValue,
      meanValueGainPct: m1.meanValueGainPct,
      meanResidualAbsErrorPct: m1.meanResidualAbsErrorPct,
      breakEvenNStar: m1.amortization.breakEvenNStar,
      n1: { netImprovementPct: n1.netImprovementPct, decision: n1.decision },
      n10: { netImprovementPct: n10.netImprovementPct, decision: n10.decision },
      experienceChainHeadSha256: m1.experienceChainHeadSha256,
      adversarial: `${m1.adversarialProbesPassed}/${m1.adversarialProbesTotal}`,
      liveProbeSelected: live.selectedStrategyId,
      canonicalManifestSha256: m1.canonicalManifestSha256,
    },
    null,
    2
  )
);
