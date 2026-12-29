import assert from "node:assert/strict";
import {
  buildM645Manifest,
  measureLiveCpuWorkloadProbe,
} from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

const m1 = buildM645Manifest();
const m2 = buildM645Manifest();

assert.equal(m1.status, "M645_FIVE_TERM_CPU_INSTRUMENTATION_VERIFIED");
assert.equal(m1.substrate, "CPU_LIVE");
assert.equal(m1.evidenceClass, "MODELED");
assert.equal(m1.liveHardwareMeasured, false);
for (const w of m1.canonicalWorkloads) {
  assert.equal(w.evidenceClass, "MODELED");
  assert.equal(w.liveHardwareMeasured, false);
}
assert.equal(m1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(m1.canonicalManifestSha256, m2.canonicalManifestSha256, "M645 manifest digest must be deterministic");
assert.equal(m1.canonicalWorkloads.length, 6);
assert.equal(m1.adversarialProbesPassed, 12);
assert.equal(m1.adversarialProbesTotal, 12);
assert.equal(m1.storageGuard.zeroSilentTmpFallbackOnVercel, true);
assert.equal(m1.storageGuard.vercelDurableDirAllowed, true);
assert.equal(m1.storageGuard.localOffVercelPreserved, true);

// Execute real live CPU_LIVE hardware probe
const liveProbe = measureLiveCpuWorkloadProbe(32);
assert.equal(liveProbe.substrate, "CPU_LIVE");
assert.equal(liveProbe.liveHardwareMeasured, true);
assert.equal(liveProbe.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(liveProbe.oracleVerified, true);
assert.ok(liveProbe.costs.computeCostUnits > 0);
assert.ok(liveProbe.costs.memoryCostUnits > 0);
assert.ok(liveProbe.costs.networkIpcCostUnits > 0);
assert.ok(liveProbe.costs.coordinationCostUnits > 0);
assert.ok(liveProbe.costs.overheadCostUnits > 0);
assert.ok(liveProbe.costs.totalFullSystemCostUnits > 0);
assert.ok(liveProbe.fullSystemValue > 0);
assert.ok(liveProbe.serializedIpcBytes > 0);
assert.ok(liveProbe.coordinationDispatches > 0);

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      canonicalWorkloads: m1.canonicalWorkloads.length,
      meanNonComputeCostSharePct: m1.meanNonComputeCostSharePct,
      meanFullSystemValue: m1.meanFullSystemValue,
      adversarial: `${m1.adversarialProbesPassed}/${m1.adversarialProbesTotal}`,
      storageGuard: m1.storageGuard,
      canonicalManifestSha256: m1.canonicalManifestSha256,
      liveCpuProbe: {
        probeId: liveProbe.probeId,
        wallClockMs: liveProbe.wallClockMs,
        fullSystemValue: liveProbe.fullSystemValue,
        serializedIpcBytes: liveProbe.serializedIpcBytes,
        coordinationDispatches: liveProbe.coordinationDispatches,
      },
    },
    null,
    2
  )
);
