import {
  M481_CONTRACT,
  buildM481AethelAssetMerkleLineageManifest,
  verifyM481AethelAssetMerkleLineageManifest,
} from "../src/lib/aethel-asset/m481-asset-merkle";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const m = await buildM481AethelAssetMerkleLineageManifest();
  const v = await verifyM481AethelAssetMerkleLineageManifest(m);
  assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));
  assert(m.contract === M481_CONTRACT, "unexpected contract");
  assert(m.canonicalUpstreamRoots.m421PrefixMatched, "M421 canonical root prefix mismatch");
  assert(m.canonicalUpstreamRoots.m440PrefixMatched, "M440 canonical root prefix mismatch");
  assert(m.lineage.leafCount === 6, "expected 6 Merkle leaves");
  assert(m.lineage.allInclusionProofsVerified, "all inclusion proofs must verify");
  assert(m.tamperGate.allTamperProbesRejected, "all tamper probes must be rejected");
  assert(m.tamperGate.totalProbeCount === 8, "expected 8 tamper probes");

  const m2 = await buildM481AethelAssetMerkleLineageManifest();
  assert(
    m.m481AssetMerkleManifestSha256 === m2.m481AssetMerkleManifestSha256,
    "manifest digest not deterministic",
  );
  assert(
    m.lineage.merkleRootSha256 === m2.lineage.merkleRootSha256,
    "Merkle root not deterministic",
  );

  const tampered = { ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } };
  const vt = await verifyM481AethelAssetMerkleLineageManifest(tampered);
  assert(!vt.accepted, "tampered manifest must be rejected");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m.milestone,
        merkleRootSha256: m.lineage.merkleRootSha256,
        manifestSha256: m.m481AssetMerkleManifestSha256,
        m421Root: m.canonicalUpstreamRoots.m421VgpuMerkleRootSha256,
        m440Root: m.canonicalUpstreamRoots.m440EquivalentLinearMerkleRootSha256,
        verifiedInclusionProofCount: m.lineage.verifiedInclusionProofCount,
        rejectedProbeCount: m.tamperGate.rejectedProbeCount,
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
