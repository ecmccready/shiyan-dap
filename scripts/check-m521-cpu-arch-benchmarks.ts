/**
 * M521 verification suite: deterministic CPU_LIVE proxy benchmark suite for virtual architectures.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM521CpuArchBenchmarkManifest,
  verifyM521CpuArchBenchmarkManifest,
  M521_CLASS_IDS,
} from "../src/lib/virtual-silicon-foundry/m521-cpu-arch-benchmarks";

const FILES = [
  "src/lib/virtual-silicon-foundry/m521-cpu-arch-benchmarks.ts",
  "scripts/check-m521-cpu-arch-benchmarks.ts",
];

function main(): void {
  const m = buildM521CpuArchBenchmarkManifest();
  const v = verifyM521CpuArchBenchmarkManifest(m);
  assert.equal(v.accepted, true, "manifest verification: " + v.rejectionCodes.join(","));
  assert.equal(m.classCount, 4);
  assert.deepEqual(m.classes.map((c) => c.classId), [...M521_CLASS_IDS]);
  assert.equal(m.allProfilesExactOnCpuLive, true, "all profiles exact on CPU_LIVE");
  assert.equal(m.allConservationInvariantsHold, true, "five-term conservation");
  for (const c of m.classes) {
    assert.equal(c.baseline.profileId, "BASELINE_VIRTUAL_ARCH");
    assert.equal(c.optimized.profileId, "OPTIMIZED_VIRTUAL_ARCH");
    assert.ok(c.optimized.cpuLiveCostRatio <= c.baseline.cpuLiveCostRatio, "optimized not worse: " + c.classId);
    assert.equal(c.rmseStability.deterministicReplayMatch, true, "RMSE replay stable: " + c.classId);
    assert.ok(["PROMOTED", "NOT_PROMOTED"].includes(c.architectureVerdict));
    assert.equal(c.optimized.fiveTerm.decompositionSubstrate, "SIMULATION_ONLY");
    assert.equal(c.optimized.fiveTerm.totalCostSubstrate, "CPU_LIVE");
    const f = c.optimized.fiveTerm;
    assert.ok(Math.abs(f.compute + f.memory + f.network + f.coordination + f.overhead - f.totalDenominatorCost) <= 1e-9);
  }
  assert.equal(m.promotedClassIds.length + m.notPromotedClassIds.length, 4);
  assert.equal(m.honesty.canOverrideCpuGate, false);
  assert.equal(m.honesty.liveHardwareMeasured, false);
  assert.equal(m.honesty.claimedAchievedSavings, false);
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

  const m2 = buildM521CpuArchBenchmarkManifest();
  assert.equal(m.m521CpuArchBenchmarkManifestSha256, m2.m521CpuArchBenchmarkManifestSha256, "deterministic");

  const tampered = { ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } };
  assert.equal(verifyM521CpuArchBenchmarkManifest(tampered).accepted, false, "tampered honesty rejected");
  const tamperedClass = {
    ...m,
    classes: m.classes.map((c, i) => (i === 0 ? { ...c, architectureVerdict: "PROMOTED", cpuLiveCostReductionRatio: 0.999 } : c)),
  };
  assert.equal(verifyM521CpuArchBenchmarkManifest(tamperedClass).accepted, false, "tampered class rejected");
  assert.equal(verifyM521CpuArchBenchmarkManifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M521 PASS: CPU-only virtual architecture benchmarks");
  for (const c of m.classes) {
    console.log(
      "  " + c.classId + " baseline=" + c.baseline.cpuLiveCostRatio + " optimized=" + c.optimized.sourceProbeId +
        "@" + c.optimized.cpuLiveCostRatio + " valueLift=" + c.fiveTermValueLiftRatio +
        " heldOutElRmse=" + c.rmseStability.equivalentLinearHeldOutRmse + " arch=" + c.architectureVerdict +
        " model=" + c.rmseStability.modelAccuracyVerdict,
    );
  }
  console.log("  manifestSha256=" + m.m521CpuArchBenchmarkManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
