import {
  M478_CONTRACT,
  runM478FourWayCompoundingProof,
  verifyM478FourWayCompoundingManifest,
} from "../src/lib/aethel-asset/m478-four-way-compounding";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const m = runM478FourWayCompoundingProof();
const v = verifyM478FourWayCompoundingManifest(m);
assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));
assert(m.contract === M478_CONTRACT, "unexpected contract");
assert(m.stages.length === 4, "expected 4 compounding stages");
assert(m.perClass.length === 4, "expected 4 Compute/Silicon classes");
assert(m.learningEvidence.length > 0, "expected non-empty learningEvidence preserving rollbacks/non-wins");
assert(m.honesty.canOverrideCpuGate === false, "canOverrideCpuGate must be false");
assert(m.honesty.evidenceOnly === true, "evidenceOnly must be true");
assert(m.honesty.modelMode === "SIMULATION_ONLY", "modelMode must be SIMULATION_ONLY");

// Determinism check
const m2 = runM478FourWayCompoundingProof();
assert(
  m.m478FourWayCompoundingManifestSha256 === m2.m478FourWayCompoundingManifestSha256,
  "manifest digest not deterministic",
);

// Tamper rejection check
const tampered = { ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } };
const vt = verifyM478FourWayCompoundingManifest(tampered);
assert(!vt.accepted, "tampered manifest must be rejected");

console.log(
  JSON.stringify(
    {
      ok: true,
      milestone: m.milestone,
      manifestSha256: m.m478FourWayCompoundingManifestSha256,
      headlineMetrics: m.headlineMetrics,
      stages: m.stages.map((s) => ({
        stageId: s.stageId,
        overallHeldOutRmse: s.overallHeldOutRmse,
        rmseReductionPctVsColdStart: s.rmseReductionPctVsColdStart,
        topKCpuLiveVerifiedValue: s.topKCpuLiveVerifiedValue,
        valueGainPctVsColdStart: s.valueGainPctVsColdStart,
        kendallTauVsLive: s.kendallTauVsLive,
        verifiedWinCount: s.verifiedWinCount,
        totalEvaluatedCount: s.totalEvaluatedCount,
        verdict: s.verdict,
      })),
      learningEvidenceCount: m.learningEvidence.length,
    },
    null,
    2,
  ),
);
