/**
 * M503 verification gate: Production Drift-Detection & Regression Alarm Engine.
 *
 * Reproduce:
 *   npx tsx scripts/check-m503-drift-alarm-engine.ts
 */
import {
  buildM503DriftAlarmManifest,
  evaluateM503Invariants,
  M503_CONTRACT,
  verifyM503DriftAlarmManifest,
} from "../src/lib/production-launch/m503-drift-alarm-engine";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const m = await buildM503DriftAlarmManifest();
  assert(m.contract === M503_CONTRACT, "unexpected contract");
  assert(m.allInvariantsHeld, "live invariants must hold: " + m.liveEvaluation.breachedInvariantIds.join(","));
  assert(m.liveEvaluation.alarmState === "CLEAR", "live alarm state must be CLEAR");
  assert(m.snapshot.m434OverallRmse <= 0.015, "M434 RMSE ceiling");
  assert(m.snapshot.m435HeldOutKendallTauB === 1, "M435 tau-b must be 1.0");
  assert(m.snapshot.m417RejectProbesRejected === 31 && m.snapshot.m417RejectProbeCount === 31, "M417 31/31");
  assert(m.snapshot.m477AdversarialRejectedCount === 14 && m.snapshot.m477AdversarialProbeCount === 14, "M477 14/14");
  assert(m.snapshot.m449OutOfRangePromotion === "NOT_PROMOTED", "M449 out-of-range must stay NOT_PROMOTED");
  assert(m.regressionInjections.totalInjectionCount === 10, "expected 10 regression injections");
  assert(m.regressionInjections.allInjectionsDetectedFailClosed, "all regression injections must trigger alarms");
  assert(m.regressionInjections.detectionRate === 1, "detection rate must be 100%");
  assert(m.driftAlarmReadiness === "READY_FAIL_CLOSED", "drift alarm readiness");

  // Each injection must breach the invariant it targets.
  for (const inj of m.regressionInjections.injections) {
    assert(inj.breachedInvariantIds.length > 0, inj.injectionId + " must breach at least one invariant");
  }

  const clean = evaluateM503Invariants(m.snapshot);
  assert(clean.alarmState === "CLEAR", "clean snapshot must be CLEAR");

  const v = await verifyM503DriftAlarmManifest(m);
  assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));
  const m2 = await buildM503DriftAlarmManifest();
  assert(m2.m503DriftAlarmManifestSha256 === m.m503DriftAlarmManifestSha256, "manifest digest not deterministic");

  const tampered = { ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } };
  assert(!(await verifyM503DriftAlarmManifest(tampered)).accepted, "honesty tamper must be rejected");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m.milestone,
        manifestSha256: m.m503DriftAlarmManifestSha256,
        snapshot: m.snapshot,
        checks: m.liveEvaluation.checks.map((c) => ({ id: c.invariantId, observed: c.observed, held: c.held })),
        injectionsDetected: m.regressionInjections.detectedInjectionCount + "/" + m.regressionInjections.totalInjectionCount,
        driftAlarmReadiness: m.driftAlarmReadiness,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
