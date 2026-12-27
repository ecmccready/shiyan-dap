/**
 * M497 verification suite: Portable Buyer Evaluation Package & Deterministic Verification Manifest.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PRODUCTION_LAUNCH_NEW_FILES_M497,
  buildM497BuyerEvalPackageManifest,
  buildM497BuyerEvalPackageManifestUncached,
  verifyM497BuyerEvalPackageManifest,
} from "../src/lib/production-launch/m497-buyer-eval-package";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM497BuyerEvalPackageManifest();
  const m2 = buildM497BuyerEvalPackageManifestUncached();
  assert.equal(m1.buyerEvalPackageSha256, m2.buyerEvalPackageSha256, "deterministic");
  assert.equal(m1.allExpectedDigestsVerified, true);
  assert.equal(m1.expectedDigests.length, 9);
  assert.equal(m1.evaluationSteps.length, 6);
  assert.equal(m1.fiveTermValueReference.m469Verified, true);
  assert.equal(m1.sourceM496Verified, true);
  assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.billingWritesEnabled, false);
  assert.equal(verifyM497BuyerEvalPackageManifest(m1).accepted, true);
  assert.equal(verifyM497BuyerEvalPackageManifest(JSON.parse(JSON.stringify(m1))).accepted, true, "JSON round trip");

  const first = m1.expectedDigests[0];
  assert.ok(first);
  const mutations: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["savings", { ...m1, claimedAchievedSavings: true }],
    ["billing", { ...m1, billingWritesEnabled: true }],
    ["gate", { ...m1, acquisitionGateLocked: false }],
    ["seal", { ...m1, buyerEvalPackageSha256: "f".repeat(64) }],
    ["disclaimers", { ...m1, evidenceDisclaimers: [] }],
    [
      "digest",
      { ...m1, expectedDigests: m1.expectedDigests.map((d, i) => (i === 0 ? { ...d, sha256: "0".repeat(64) } : d)) },
    ],
  ];
  for (const [label, mutated] of mutations) {
    assert.equal(verifyM497BuyerEvalPackageManifest(mutated).accepted, false, label + " must be rejected");
  }

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of PRODUCTION_LAUNCH_NEW_FILES_M497) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M497 PASS: portable buyer evaluation package");
  for (const d of m1.expectedDigests) console.log("  " + d.digestId + "=" + d.sha256 + " verified=" + d.verified);
  console.log("  buyerEvalPackageSha256=" + m1.buyerEvalPackageSha256);
}

run();
