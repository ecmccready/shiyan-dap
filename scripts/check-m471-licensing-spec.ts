/**
 * M471 verification suite: Read-Only Commercial Pilot & Licensing Entitlement Specification.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M471,
  buildM471LicensingSpecManifest,
  buildM471LicensingSpecManifestUncached,
  verifyM471LicensingSpecManifest,
} from "../src/lib/aethel-asset/m471-licensing-spec";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM471LicensingSpecManifest();
  const m2 = buildM471LicensingSpecManifestUncached();

  assert.equal(m1.tierCount, 4);
  assert.equal(m1.tiers.length, 4);
  assert.equal(m1.stageScope, "STAGE_1_COMPUTE_SILICON_ONLY");
  assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.claimedAchievedSavings, false);
  assert.equal(m1.acquisitionGateLocked, true);
  assert.equal(m1.acquisitionGateMetCount, 0);
  assert.equal(m1.acquisitionGateRequiredCount, 5);
  assert.equal(
    m1.verifiableAcceptanceCriterion,
    "demonstrate repeatable, independently verified net compute improvement",
  );
  assert.equal(m1.governanceLocks.readOnlySpecification, true);
  assert.equal(m1.governanceLocks.billingWritesEnabled, false);
  assert.equal(m1.m471LicensingSpecManifestSha256, m2.m471LicensingSpecManifestSha256, "deterministic across runs");

  const ok = verifyM471LicensingSpecManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest must be accepted");

  const forgedSavings = verifyM471LicensingSpecManifest({
    ...m1,
    claimedAchievedSavings: true,
  });
  assert.equal(forgedSavings.accepted, false, "claimed achieved savings must be rejected");

  const forgedBilling = verifyM471LicensingSpecManifest({
    ...m1,
    governanceLocks: { ...m1.governanceLocks, billingWritesEnabled: true },
  });
  assert.equal(forgedBilling.accepted, false, "enabled billing writes must be rejected");

  const forgedGate = verifyM471LicensingSpecManifest({
    ...m1,
    acquisitionGateLocked: false,
    acquisitionGateMetCount: 5,
  });
  assert.equal(forgedGate.accepted, false, "unlocked acquisition gate must be rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of AETHEL_ASSET_NEW_FILES_M471) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    }
  }

  console.log("M471 PASS:");
  for (const t of m1.tiers) {
    console.log("  [" + t.tierOrder + "] " + t.displayName + " (" + t.status + ") virtualEvidenceAllowed=" + t.virtualEvidenceAllowed);
  }
  console.log("  Acceptance criterion: " + m1.verifiableAcceptanceCriterion);
  console.log("  Manifest SHA-256: " + m1.m471LicensingSpecManifestSha256);
}

run();
