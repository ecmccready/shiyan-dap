/**
 * M468 verification suite: Canonical Aethel Node Core Architecture & Verification Protocol Manifest.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M468,
  buildM468CoreProtocolManifest,
  buildM468CoreProtocolManifestUncached,
  verifyM468CoreProtocolManifest,
} from "../src/lib/aethel-asset/m468-core-protocol";

const ROOT = process.cwd();

async function run(): Promise<void> {
  const m1 = await buildM468CoreProtocolManifest();
  const m2 = await buildM468CoreProtocolManifestUncached();

  assert.equal(m1.planeCount, 5);
  assert.equal(m1.planes.length, 5);
  assert.equal(m1.allProtocolInvariantsVerified, true, "all protocol invariants must verify");
  assert.equal(m1.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m1.honesty.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.honesty.claimedAchievedSavings, false);
  assert.equal(m1.honesty.acquisitionGateLocked, true);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m1.m468CoreProtocolManifestSha256, m2.m468CoreProtocolManifestSha256, "deterministic across runs");
  assert.equal(m1.protocolDigestSha256, m2.protocolDigestSha256);

  const ok = await verifyM468CoreProtocolManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest must be accepted");

  const forgedGate = await verifyM468CoreProtocolManifest({
    ...m1,
    honesty: { ...m1.honesty, canOverrideCpuGate: true },
  });
  assert.equal(forgedGate.accepted, false, "forged CPU gate override must be rejected");

  const forgedAnchor = await verifyM468CoreProtocolManifest({
    ...m1,
    canonicalMerkleAnchors: { ...m1.canonicalMerkleAnchors, m440MerkleRootSha256: "0".repeat(64) },
  });
  assert.equal(forgedAnchor.accepted, false, "forged M440 anchor must be rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of AETHEL_ASSET_NEW_FILES_M468) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    }
  }

  console.log("M468 PASS:");
  for (const p of m1.planes) {
    console.log("  [" + p.planeOrder + "] " + p.milestone + " (" + p.planeName + "): " + p.merkleRootSha256.slice(0, 12) + "... leaves=" + p.leafCount);
  }
  console.log("  Protocol Digest SHA-256: " + m1.protocolDigestSha256);
  console.log("  Manifest SHA-256: " + m1.m468CoreProtocolManifestSha256);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
