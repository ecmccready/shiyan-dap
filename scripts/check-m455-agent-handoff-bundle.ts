import assert from "node:assert/strict";
import {
  M455_BUNDLE_VERSION,
  M455_CONTRACT,
  buildM455AgentHandoffBundleManifest,
  buildM455AgentHandoffBundleManifestUncached,
  verifyM455AgentHandoffBundleManifest,
} from "../src/lib/commercial-launch/m455-agent-handoff-bundle";

async function main(): Promise<void> {
  const m1 = await buildM455AgentHandoffBundleManifestUncached();
  const m2 = await buildM455AgentHandoffBundleManifest();

  assert.equal(m1.contract, M455_CONTRACT);
  assert.equal(m1.bundle.bundleVersion, M455_BUNDLE_VERSION);
  assert.equal(
    m1.m455AgentHandoffBundleManifestSha256,
    m2.m455AgentHandoffBundleManifestSha256,
  );
  assert.equal(m1.bundle.bundleSha256, m2.bundle.bundleSha256);
  assert.equal(m1.bundle.commercialPath.length, 4);
  assert.deepEqual(
    m1.bundle.commercialPath.map((s) => s.label),
    ["Assessment", "Proof", "Acceptance", "Pilot/License"],
  );
  assert.equal(m1.bundle.guardrails.canOverrideCpuGate, false);
  assert.equal(m1.bundle.guardrails.acquisitionGateMetCount, 0);
  assert.equal(m1.bundle.guardrails.acquisitionGateTotalCount, 5);

  const ok = verifyM455AgentHandoffBundleManifest(m1);
  assert.equal(ok.valid, true, `expected valid M455 manifest: ${ok.reasons.join(",")}`);

  // Tamper check on bundle hash
  const tampered = {
    ...m1,
    bundle: { ...m1.bundle, bundleSha256: "0".repeat(64) },
  };
  const bad = verifyM455AgentHandoffBundleManifest(tampered);
  assert.equal(bad.valid, false);
  assert.ok(bad.reasons.includes("BUNDLE_HASH_MISMATCH"));

  console.log(
    JSON.stringify(
      {
        milestone: m1.milestone,
        status: "PASS",
        bundleSha256: m1.bundle.bundleSha256,
        manifestSha256: m1.m455AgentHandoffBundleManifestSha256,
        m421VgpuMerkleRootSha256: m1.bundle.upstreamAnchors.m421VgpuMerkleRootSha256,
        m440EquivalentLinearMerkleRootSha256:
          m1.bundle.upstreamAnchors.m440EquivalentLinearMerkleRootSha256,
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
