import assert from "node:assert/strict";
import {
  M456_CONTRACT,
  buildM456LaunchMerkleGateManifest,
  buildM456LaunchMerkleGateManifestUncached,
  verifyM456LaunchMerkleGateManifest,
} from "../src/lib/commercial-launch/m456-launch-merkle-gate";

async function main(): Promise<void> {
  const m1 = await buildM456LaunchMerkleGateManifestUncached();
  const m2 = await buildM456LaunchMerkleGateManifest();

  assert.equal(m1.contract, M456_CONTRACT);
  assert.equal(m1.m456LaunchMerkleGateManifestSha256, m2.m456LaunchMerkleGateManifestSha256);
  assert.equal(m1.lineage.merkleRootSha256, m2.lineage.merkleRootSha256);
  assert.equal(m1.lineage.leafCount, 6);
  assert.equal(m1.lineage.allInclusionProofsVerified, true);
  assert.equal(m1.lineage.allLeafBodiesIntact, true);
  assert.equal(m1.tamperProbeCount, 16);
  assert.equal(m1.tamperProbesRejectedCount, 16);
  assert.equal(m1.allTamperProbesRejectedFailClosed, true);
  assert.equal(m1.gateVerdict, "COMMERCIAL_LAUNCH_GATE_PASSED_FAIL_CLOSED");

  const ok = verifyM456LaunchMerkleGateManifest(m1);
  assert.equal(ok.valid, true, `expected valid M456 manifest: ${ok.reasons.join(",")}`);

  const bad = verifyM456LaunchMerkleGateManifest({
    ...m1,
    m456LaunchMerkleGateManifestSha256: "0".repeat(64),
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes("DIGEST_MISMATCH"));

  console.log(
    JSON.stringify(
      {
        milestone: m1.milestone,
        status: "PASS",
        merkleRootSha256: m1.lineage.merkleRootSha256,
        leafCount: m1.lineage.leafCount,
        tamperProbesRejected: `${m1.tamperProbesRejectedCount}/${m1.tamperProbeCount}`,
        manifestSha256: m1.m456LaunchMerkleGateManifestSha256,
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
