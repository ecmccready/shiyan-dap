/**
 * M538 verification suite: IP boundary and Stage-1 licensing foundation.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM538IpLicensingManifest,
  verifyM538IpLicensingManifest,
} from "../src/lib/bootstrap-preseed/m538-ip-and-licensing-foundation";

const FILES = [
  "src/lib/bootstrap-preseed/m538-ip-and-licensing-foundation.ts",
  "scripts/check-m538-ip-and-licensing-foundation.ts",
];

const banned = [
  new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
  new RegExp("diag" + "nos", "i"),
  new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  new RegExp(":\\s*" + "an" + "y\\b"),
  new RegExp("\\bas\\s+" + "an" + "y\\b"),
  new RegExp("<" + "an" + "y>"),
  new RegExp("/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|" + "\\/" + "glob" + "al" + "\\/", "i"),
];
function scanBanned(files: readonly string[]): void {
  for (const rel of files) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }
}

function main(): void {
  const m = buildM538IpLicensingManifest();
  assert.equal(verifyM538IpLicensingManifest(m).accepted, true);
  assert.equal(m.readOnly, true);
  assert.equal(m.assetCount, 5);
  assert.equal(m.allAssetsPresent, true);
  assert.deepEqual(m.assets.map((a) => a.assetId), [
    "CORE_PROTOCOL",
    "FIVE_TERM_VALUE_ENGINE",
    "EQUIVALENT_LINEAR_CALIBRATOR",
    "MERKLE_VERIFIER",
    "RECURSIVE_FOUNDRY_LOOP",
  ]);
  assert.equal(m.stage1Terms.billingWritesEnabled, false);
  assert.equal(m.stage1Terms.humanCommercialApprovalRequired, true);
  assert.equal(m.stage1Terms.licenseGranted, false);
  assert.equal(m.stage1Terms.entryConditionState, "GATED_ON_CUSTOMER_RUN");
  assert.equal(m.stage1Terms.crossTenantEvidenceReuse, false);
  assert.equal(buildM538IpLicensingManifest().m538IpLicensingManifestSha256, m.m538IpLicensingManifestSha256);

  const billed = { ...m, stage1Terms: { ...m.stage1Terms, billingWritesEnabled: true } };
  assert.equal(verifyM538IpLicensingManifest(billed).accepted, false, "billing writes rejected");
  const granted = { ...m, stage1Terms: { ...m.stage1Terms, licenseGranted: true } };
  assert.equal(verifyM538IpLicensingManifest(granted).accepted, false, "license grant overclaim rejected");
  assert.equal(verifyM538IpLicensingManifest(null).accepted, false);

  scanBanned(FILES);
  console.log("M538 PASS: IP and licensing foundation");
  for (const a of m.assets) console.log("  " + a.assetId + " " + a.sourcePath + " " + a.sourceSha256);
  console.log("  assetInventorySha256=" + m.assetInventorySha256);
  console.log("  manifestSha256=" + m.m538IpLicensingManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
