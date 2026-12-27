/**
 * M536 verification suite: Bootstrap -> Pre-Seed trajectory contract and milestone ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM536TrajectoryManifest,
  classifyTrajectoryClaim,
  verifyM536TrajectoryManifest,
} from "../src/lib/bootstrap-preseed/m536-bootstrap-to-preseed-trajectory";

const FILES = [
  "src/lib/bootstrap-preseed/m536-bootstrap-to-preseed-trajectory.ts",
  "scripts/check-m536-bootstrap-to-preseed-trajectory.ts",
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
  const m = buildM536TrajectoryManifest();
  assert.equal(verifyM536TrajectoryManifest(m).accepted, true);
  assert.equal(m.trajectory, "Bootstrap -> Pre-Seed");
  assert.deepEqual(m.stages.map((s) => s.stageId), [
    "ASSET_CONSOLIDATION",
    "SELF_CONTAINED_EVALUATION",
    "COMPOUNDING_PROOF",
    "IP_LICENSING_FOUNDATION",
  ]);
  assert.equal(m.counts.verifiedNow, 5);
  assert.equal(m.counts.gatedOnCustomerRun, 2);
  assert.equal(m.counts.notEstablished, 3);
  assert.equal(m.statesDisjointAndComplete, true);
  assert.equal(m.commercialGatesRemainOpen, true);
  assert.equal(m.honesty.billingWritesEnabled, false);
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.honesty.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(buildM536TrajectoryManifest().m536TrajectoryManifestSha256, m.m536TrajectoryManifestSha256);

  assert.equal(classifyTrajectoryClaim("BP-G01", "GATED_ON_CUSTOMER_RUN").accepted, true);
  assert.equal(classifyTrajectoryClaim("BP-G01", "VERIFIED_NOW").accepted, false);
  assert.equal(classifyTrajectoryClaim("BP-N01", "VERIFIED_NOW").accepted, false);
  assert.equal(classifyTrajectoryClaim("BP-UNKNOWN", "VERIFIED_NOW").accepted, false);

  const promoted = {
    ...m,
    ledger: m.ledger.map((e) => (e.entryId === "BP-G02" ? { ...e, evidenceState: "VERIFIED_NOW" } : e)),
  };
  assert.equal(verifyM536TrajectoryManifest(promoted).accepted, false, "promoted commercial gate rejected");
  const billing = { ...m, honesty: { ...m.honesty, billingWritesEnabled: true } };
  assert.equal(verifyM536TrajectoryManifest(billing).accepted, false, "billing writes rejected");
  assert.equal(verifyM536TrajectoryManifest(null).accepted, false);

  scanBanned(FILES);
  console.log("M536 PASS: Bootstrap -> Pre-Seed trajectory contract");
  console.log("  verifiedNow=" + m.counts.verifiedNow + " gatedOnCustomerRun=" + m.counts.gatedOnCustomerRun + " notEstablished=" + m.counts.notEstablished);
  console.log("  manifestSha256=" + m.m536TrajectoryManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
