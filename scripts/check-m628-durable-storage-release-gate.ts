/**
 * M628 verification suite: Pass-1 durable tenant storage release-blocking gate.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { buildM628ReleaseGateManifest } from "../src/lib/enterprise-runtime/m628-durable-storage-release-gate";

const ROOT = path.resolve(__dirname, "..");

async function main(): Promise<void> {
  const a = await buildM628ReleaseGateManifest(ROOT);
  const b = await buildM628ReleaseGateManifest(ROOT);
  for (const p of a.tamperProbes) console.log((p.rejected ? "REJECTED " : "MISSED   ") + p.probeId + " " + p.attack);
  assert.equal(a.storageReleaseGateSha256, b.storageReleaseGateSha256, "deterministic gate");
  assert.equal(a.contractProbesRejected, 12);
  assert.equal(a.restartBitExactAll, true);
  assert.equal(a.isolationProbesRejected, 10);
  assert.equal(a.isolationVerdict, "ZERO_CROSS_TENANT_BLEED");
  assert.equal(a.concurrentZeroDuplicateCorruption, true);
  assert.equal(a.n1Verdict, "NOT_PROMOTED");
  assert.equal(a.n10Verdict, "PROMOTED");
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.equal(a.parallelPassImports, 0);
  assert.deepEqual([...a.frozenPathsTouched], []);
  assert.equal(a.sealedAcvUnchanged, true);
  assert.equal(a.tamperProbesRejected, 10);
  assert.equal(a.verdict, "DURABLE_TENANT_STORAGE_RELEASE_READY");
  console.log("M628 PASS: VERDICT: " + a.verdict);
  console.log("  N=1 " + a.n1ImprovementPct + "% " + a.n1Verdict + "; N*_durable=" + a.nStarDurable + "; N=10 " + a.n10ImprovementPct + "% " + a.n10Verdict);
  console.log("  contractSha256=" + a.contractSha256);
  console.log("  m626ProofSha256=" + a.m626ProofSha256);
  console.log("  amortizationSha256=" + a.amortizationSha256);
  console.log("  storageReleaseGateSha256=" + a.storageReleaseGateSha256);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
