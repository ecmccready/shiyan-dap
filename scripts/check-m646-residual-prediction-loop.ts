import assert from "node:assert/strict";
import {
  buildM646Manifest,
  runLiveCpuResidualProbe,
} from "../src/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop";

const m1 = buildM646Manifest();
const m2 = buildM646Manifest();

assert.equal(m1.status, "M646_RESIDUAL_PREDICTION_LOOP_VERIFIED");
assert.equal(m1.substrate, "CPU_LIVE");
assert.equal(m1.evidenceClass, "MODELED");
assert.equal(m1.liveHardwareMeasured, false);
assert.equal(m1.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(m1.canonicalManifestSha256, m2.canonicalManifestSha256);
assert.equal(m1.monotonicHeldOutImprovement, true);
assert.ok(m1.heldOutErrorReductionPct > 80, `Expected >80% held-out error reduction, got ${m1.heldOutErrorReductionPct}`);

// Amortization honesty checks
const n1 = m1.amortization.points.find((p) => p.runsN === 1);
const n10 = m1.amortization.points.find((p) => p.runsN === 10);
assert.ok(n1 && n1.decision === "NOT_PROMOTED" && n1.netImprovementPct < 0, "N=1 must be honestly NOT_PROMOTED");
assert.ok(m1.amortization.breakEvenNStar >= 2, "Break-even N* must be >= 2");
assert.ok(n10 && n10.decision === "PROMOTED" && n10.netImprovementPct > 0, "N=10 must be PROMOTED");

// Rollback gate checks
assert.equal(m1.rollbackChecks.length, 3);
for (const rb of m1.rollbackChecks) {
  assert.equal(rb.accepted, false);
  assert.equal(rb.rolledBack, true);
}

// Adversarial checks
assert.equal(m1.adversarialProbesPassed, 12);
assert.equal(m1.adversarialProbesTotal, 12);

// Real live CPU residual probe
const liveProbe = runLiveCpuResidualProbe();
assert.equal(liveProbe.substrate, "CPU_LIVE");
assert.equal(liveProbe.liveHardwareMeasured, true);
assert.equal(liveProbe.gpuTpuStatus, "NOT_AVAILABLE");
assert.ok(Number.isFinite(liveProbe.round1SignedResidualMs));
assert.ok(Number.isFinite(liveProbe.round2SignedResidualMs));

console.log(
  JSON.stringify(
    {
      milestone: m1.milestone,
      status: m1.status,
      initialHeldOutMapePct: m1.initialHeldOutMapePct,
      finalHeldOutMapePct: m1.finalHeldOutMapePct,
      heldOutErrorReductionPct: m1.heldOutErrorReductionPct,
      breakEvenNStar: m1.amortization.breakEvenNStar,
      n1: { netImprovementPct: n1.netImprovementPct, decision: n1.decision },
      n10: { netImprovementPct: n10.netImprovementPct, decision: n10.decision },
      rollbacksVerified: m1.rollbackChecks.length,
      adversarial: `${m1.adversarialProbesPassed}/${m1.adversarialProbesTotal}`,
      canonicalManifestSha256: m1.canonicalManifestSha256,
      liveCpuResidualProbe: liveProbe,
    },
    null,
    2
  )
);
