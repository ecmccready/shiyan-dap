/**
 * M532 verification suite: OOD extrapolation abstention and safe CPU_LIVE fallback policy.
 *
 * Reproduce:
 *   npx tsx scripts/check-m532-ood-extrapolation-abstention-policy.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  applyM532AbstentionPolicy,
  buildM532AbstentionPolicyManifest,
  M532_CONTRACT,
  verifyM532AbstentionPolicyManifest,
} from "../src/lib/bootstrap-preseed/m532-ood-extrapolation-abstention-policy";

const FILES = [
  "src/lib/bootstrap-preseed/m532-ood-extrapolation-abstention-policy.ts",
  "scripts/check-m532-ood-extrapolation-abstention-policy.ts",
];

function main(): void {
  const t0 = Date.now();
  const m = buildM532AbstentionPolicyManifest();
  assert.equal(m.contract, M532_CONTRACT);
  assert.equal(m.allUpstreamBound, true, JSON.stringify(m.upstreamBindings.map((b) => [b.milestone, b.missingMarkers])));
  assert.equal(m.upstreamBindings.length, 4);
  assert.equal(m.outOfRangeDecision.promotionStatus, "NOT_PROMOTED");
  assert.equal(m.outOfRangeDecision.decision, "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT");
  assert.equal(m.outOfRangeDecision.requiresCpuLiveDirectMeasurement, true);
  assert.equal(m.outOfRangeDecision.modelEstimateAllowed, false);
  assert.equal(m.canonicalDecisions[0].decision, "SERVE_VERIFIED_INTERIOR_ESTIMATE");
  assert.equal(m.canonicalDecisions[1].decision, "SERVE_MODERATE_EXTRAPOLATION_ESTIMATE_SIMULATION_ONLY");
  assert.equal(m.canonicalDecisions[3].decision, "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT");
  assert.equal(m.policy.silentExtrapolationAllowed, false);
  assert.equal(m.verdict, "OOD_ABSTENTION_POLICY_HELD");
  assert.equal(buildM532AbstentionPolicyManifest().m532AbstentionPolicyManifestSha256, m.m532AbstentionPolicyManifestSha256);
  assert.equal(verifyM532AbstentionPolicyManifest(m).accepted, true);

  let rejected = 0;
  const silent = applyM532AbstentionPolicy({
    regime: "EXTRAPOLATED_OUT_OF_RANGE",
    claimedPromotion: "PROMOTED",
    normalizedDistanceBeyondEnvelope: 2,
    relativeUncertainty: 0.2,
  });
  assert.equal(silent.accepted, false);
  assert.equal(silent.decision, "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT");
  assert.equal(silent.promotionStatus, "NOT_PROMOTED");
  assert.ok(silent.rejectionCodes.includes("REJECTED_SILENT_OOD_PROMOTION"));
  rejected += 1;

  const malformed = applyM532AbstentionPolicy(null);
  assert.equal(malformed.accepted, false);
  assert.equal(malformed.requiresCpuLiveDirectMeasurement, true);
  rejected += 1;

  const nan = applyM532AbstentionPolicy({
    regime: "INTERIOR_HELD_OUT",
    claimedPromotion: "PROMOTED",
    normalizedDistanceBeyondEnvelope: Number.NaN,
    relativeUncertainty: 0.1,
  });
  assert.equal(nan.accepted, false);
  assert.equal(nan.decision, "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT");
  rejected += 1;

  const farInterior = applyM532AbstentionPolicy({
    regime: "MODERATE_EXTRAPOLATION",
    claimedPromotion: "NOT_PROMOTED",
    normalizedDistanceBeyondEnvelope: 0.9,
    relativeUncertainty: 0.2,
  });
  assert.equal(farInterior.decision, "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT");

  assert.equal(
    verifyM532AbstentionPolicyManifest({ ...m, policy: { ...m.policy, outOfRangeStatus: "PROMOTED" } }).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    verifyM532AbstentionPolicyManifest({ ...m, policy: { ...m.policy, silentExtrapolationAllowed: true } }).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    verifyM532AbstentionPolicyManifest({
      ...m,
      outOfRangeDecision: { ...m.outOfRangeDecision, promotionStatus: "PROMOTED" },
    }).accepted,
    false,
  );
  rejected += 1;
  assert.equal(verifyM532AbstentionPolicyManifest({ ...m, honesty: { ...m.honesty, liveHardwareMeasured: true } }).accepted, false);
  rejected += 1;

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
    new RegExp("/" + "roe|mis" + "dia" + "gnos|global" + "-snapshot|" + "/" + "global" + "/", "i"),
  ];
  for (const rel of FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M532 PASS: OOD extrapolation abstention policy");
  console.log("  upstreamBound=" + m.upstreamBindings.map((b) => b.milestone + ":" + String(b.bound)).join(" "));
  console.log(
    "  decisions=" + m.canonicalDecisions.map((d) => d.regime + "->" + d.decision + "/" + d.promotionStatus).join(" "),
  );
  console.log("  gateParams distance<=" + String(m.policy.moderateDistanceLimit) + " uncertainty<=" + String(m.policy.failClosedRelativeUncertainty));
  console.log("  probesRejected=" + String(rejected) + "/7");
  console.log("  manifestSha256=" + m.m532AbstentionPolicyManifestSha256);
  console.log("  elapsedMs=" + String(Date.now() - t0));
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
