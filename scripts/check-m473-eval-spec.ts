import assert from "node:assert/strict";
import {
  EVAL_CLASS_IDS,
  M473_CONTRACT,
  buildM473EvalSpecPack,
  buildM473EvalSpecPackUncached,
  verifyM473EvalSpecPack,
} from "../src/lib/aethel-asset/m473-eval-spec";

function main(): void {
  const p1 = buildM473EvalSpecPackUncached();
  const p2 = buildM473EvalSpecPack();

  assert.equal(p1.contract, M473_CONTRACT);
  assert.equal(p1.specPackSha256, p2.specPackSha256);
  assert.equal(p1.classSpecs.length, EVAL_CLASS_IDS.length);
  assert.equal(p1.totalExpectedHeldOutProbes, 20);
  assert.equal(p1.zeroExternalDependencies, true);
  assert.equal(p1.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(p1.honesty.projectionMode, "SIMULATION_ONLY");
  assert.equal(p1.honesty.canOverrideCpuGate, false);
  assert.equal(p1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

  const ok = verifyM473EvalSpecPack(p1);
  assert.equal(ok.valid, true, "expected valid M473 spec pack: " + ok.reasons.join(","));

  const badDigest = verifyM473EvalSpecPack({ ...p1, specPackSha256: "0".repeat(64) });
  assert.equal(badDigest.valid, false);
  assert.ok(badDigest.reasons.includes("DIGEST_MISMATCH"));

  const badGate = verifyM473EvalSpecPack({
    ...p1,
    honesty: { ...p1.honesty, canOverrideCpuGate: true },
  });
  assert.equal(badGate.valid, false);
  assert.ok(badGate.reasons.includes("CPU_GATE_OVERRIDE_FORBIDDEN"));

  console.log(
    JSON.stringify(
      {
        milestone: p1.milestone,
        status: "PASS",
        classCount: p1.classSpecs.length,
        totalExpectedHeldOutProbes: p1.totalExpectedHeldOutProbes,
        specPackSha256: p1.specPackSha256,
      },
      null,
      2,
    ),
  );
}

main();
