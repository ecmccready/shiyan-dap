import {
  M479_CONTRACT,
  runM479ExtrapolationGuardBenchmark,
  verifyM479ExtrapolationGuardManifest,
} from "../src/lib/aethel-asset/m479-extrapolation-guard";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const m = runM479ExtrapolationGuardBenchmark();
const v = verifyM479ExtrapolationGuardManifest(m);
assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));
assert(m.contract === M479_CONTRACT, "unexpected contract");
assert(m.rows.length === 16, "expected 16 M449 extrapolation probes");
assert(m.interpolationPreservation.exactZeroInteriorDrift, "interior interpolation drift must be exact 0");
assert(m.interpolationPreservation.negativePredictionsInGuarded === 0, "guarded model must never emit negative cost ratios");
assert(m.overall.improvesOverUnguarded, "guarded model must improve over unguarded 0.3109 RMSE");
assert(m.honesty.canOverrideCpuGate === false, "canOverrideCpuGate must be false");
assert(m.honesty.evidenceOnly === true, "evidenceOnly must be true");
assert(m.honesty.modelMode === "SIMULATION_ONLY", "modelMode must be SIMULATION_ONLY");

// Determinism check
const m2 = runM479ExtrapolationGuardBenchmark();
assert(
  m.m479ExtrapolationGuardManifestSha256 === m2.m479ExtrapolationGuardManifestSha256,
  "manifest digest not deterministic",
);

// Tamper rejection check
const tampered = { ...m, overall: { ...m.overall, promotion: "PROMOTED" } };
const vt = verifyM479ExtrapolationGuardManifest(tampered);
assert(!vt.accepted, "tampered manifest must be rejected");

console.log(
  JSON.stringify(
    {
      ok: true,
      milestone: m.milestone,
      manifestSha256: m.m479ExtrapolationGuardManifestSha256,
      interpolationPreservation: m.interpolationPreservation,
      overall: m.overall,
      perClass: m.perClass.map((c) => ({
        classId: c.classId,
        guardedRmse: c.guardedRmse,
        unguardedRmse: c.unguardedRmse,
        pureLinearRmse: c.pureLinearRmse,
        globalNonlinearRmse: c.globalNonlinearRmse,
        rmseReductionPctVsUnguarded: c.rmseReductionPctVsUnguarded,
        promotion: c.promotion,
      })),
      learningEvidenceCount: m.learningEvidence.length,
    },
    null,
    2,
  ),
);
