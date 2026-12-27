/**
 * M501 verification gate: Cross-Plane Merkle Continuity & Lineage Auditor.
 *
 * Reproduce:
 *   npx tsx scripts/check-m501-merkle-continuity-auditor.ts
 */
import {
  auditM501ContinuityLinks,
  buildM501MerkleContinuityManifest,
  buildM501MerkleContinuityManifestUncached,
  computeM501ContinuityChain,
  M501_CONTRACT,
  M501_EXPECTED_CHAIN_ORDER,
  verifyM501MerkleContinuityManifest,
} from "../src/lib/production-launch/m501-merkle-continuity-auditor";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const m = await buildM501MerkleContinuityManifest();
  assert(m.contract === M501_CONTRACT, "unexpected contract");
  assert(m.linkCount === 9, "expected 9 continuity links");
  assert(m.canonicalRootLinkCount === 6, "expected 6 canonical Merkle root links");
  assert(m.portableProofLinkCount === 3, "expected 3 portable proof digest links");
  assert(
    m.links.map((l) => l.milestone).join(">") === M501_EXPECTED_CHAIN_ORDER.join(">"),
    "chain order mismatch",
  );
  assert(m.allPinnedCanonicalRootsMatched, "pinned canonical roots must match");
  assert(m.allUpstreamManifestsVerified, "all upstream manifests must verify");
  assert(m.continuityVerified, "continuity must verify");
  assert(m.portableEvidence.m488AllParity, "M488 bit-exact parity required");
  assert(m.portableEvidence.m489AllParity, "M489 bit-exact parity required");
  assert(m.mismatchGate.allMismatchProbesDetectedFailClosed, "all mismatch probes must be detected");
  assert(m.mismatchGate.totalProbeCount === 14, "expected 14 mismatch probes");

  const chain = computeM501ContinuityChain(m.links.map((l) => ({ milestone: l.milestone, digestSha256: l.digestSha256 })));
  assert(chain[chain.length - 1] === m.continuityRootSha256, "continuity root recomputation mismatch");

  const v = await verifyM501MerkleContinuityManifest(m);
  assert(v.accepted, "manifest verification failed: " + v.rejectionCodes.join(","));

  // Independent second live build must reproduce the same continuity root and manifest digest.
  const m2 = await buildM501MerkleContinuityManifestUncached();
  assert(m2.continuityRootSha256 === m.continuityRootSha256, "continuity root not deterministic across live rebuilds");
  assert(
    m2.m501MerkleContinuityManifestSha256 === m.m501MerkleContinuityManifestSha256,
    "manifest digest not deterministic across live rebuilds",
  );

  const tamperedHonesty = { ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } };
  assert(!(await verifyM501MerkleContinuityManifest(tamperedHonesty)).accepted, "honesty tamper must be rejected");

  const tamperedLinks = m.links.map((l, i) =>
    i === 4 ? { ...l, digestSha256: "f".repeat(64) } : l,
  );
  const tamperedRoot = { ...m, links: tamperedLinks };
  assert(!(await verifyM501MerkleContinuityManifest(tamperedRoot)).accepted, "link tamper must be rejected");

  const auditOk = auditM501ContinuityLinks(
    m.links.map((l) => ({ milestone: l.milestone, digestSha256: l.digestSha256 })),
    m.continuityRootSha256,
  );
  assert(auditOk.accepted, "clean audit must accept");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m.milestone,
        continuityRootSha256: m.continuityRootSha256,
        manifestSha256: m.m501MerkleContinuityManifestSha256,
        links: m.links.map((l) => ({ milestone: l.milestone, kind: l.kind, digestSha256: l.digestSha256, pinnedMatched: l.pinnedMatched, verified: l.upstreamManifestVerified })),
        mismatchProbesDetected: m.mismatchGate.detectedProbeCount + "/" + m.mismatchGate.totalProbeCount,
        deterministicRebuild: true,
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
