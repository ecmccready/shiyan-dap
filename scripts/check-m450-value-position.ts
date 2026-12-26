/**
 * M450 verification suite: Canonical Compute/Silicon Commercial Value-Position Synthesizer.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM450CommercialValuePositionManifest,
  verifyM450CommercialValuePositionManifest,
} from "../src/lib/commercial-launch/m450-value-position";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/commercial-launch/m450-value-position.ts",
  "scripts/check-m450-value-position.ts",
];

function run(): void {
  const m1 = buildM450CommercialValuePositionManifest();
  const m2 = buildM450CommercialValuePositionManifest();

  assert.equal(m1.m450CommercialValuePositionManifestSha256, m2.m450CommercialValuePositionManifestSha256, "deterministic");
  assert.equal(m1.pillars.length, 5);
  assert.ok(m1.nonWinDisclosures.length >= 3, "must preserve explicit non-win disclosures");
  assert.equal(m1.boundaryPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.boundaryPosture.claimedAchievedSavings, false);
  assert.equal(m1.boundaryPosture.canOverrideCpuGate, false);
  assert.equal(m1.boundaryPosture.zeroHardwareParityOrSpeedupClaims, true);
  assert.equal(m1.verifiedBenchmarks.m434OverallHeldOutRmse.promotedScopeCount, 5);
  assert.equal(m1.verifiedBenchmarks.m435HeldOutRanking.secantKendallTau, 1);
  assert.equal(m1.verifiedBenchmarks.m436TangentStepVerification.acceptedSteps, 38);

  const ok = verifyM450CommercialValuePositionManifest(m1);
  assert.equal(ok.accepted, true);

  const forged = verifyM450CommercialValuePositionManifest({
    ...m1,
    boundaryPosture: { ...m1.boundaryPosture, claimedAchievedSavings: true },
  });
  assert.equal(forged.accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M450 PASS:");
  console.log("  M434 overall RMSE: " + m1.verifiedBenchmarks.m434OverallHeldOutRmse.equivalentLinear.toFixed(4) + " (-" + m1.verifiedBenchmarks.m434OverallHeldOutRmse.reductionVsLinearPct.toFixed(1) + "% vs linear)");
  console.log("  M435 held-out tau-b: " + m1.verifiedBenchmarks.m435HeldOutRanking.secantKendallTau.toFixed(4));
  console.log("  M436 tangent steps: " + m1.verifiedBenchmarks.m436TangentStepVerification.acceptedSteps + "/" + m1.verifiedBenchmarks.m436TangentStepVerification.proposedSteps);
  console.log("  M418 V_0->V_5: " + m1.verifiedBenchmarks.m418VirtualGpuTrajectory.initialCpuLiveVerifiedValue.toFixed(4) + " -> " + m1.verifiedBenchmarks.m418VirtualGpuTrajectory.finalCpuLiveVerifiedValue.toFixed(4));
  console.log("  Non-win disclosures preserved: " + m1.nonWinDisclosures.length);
  console.log("  Manifest SHA-256: " + m1.m450CommercialValuePositionManifestSha256);
}

run();
