/**
 * Check script for M613 - Unseen Open-Ended Environment Suite (CPU_LIVE).
 */
import { buildM613Manifest, verifyM613Manifest } from "../src/lib/material-z-frontiers/m613-unseen-environment-suite";

const t0 = Date.now();
const manifest = buildM613Manifest();
const check = verifyM613Manifest(manifest);

if (!check.accepted || manifest.suiteStatus !== "M613_UNSEEN_ENVIRONMENT_SUITE_VERIFIED") {
  console.error("M613 FAIL:", check.rejectionCodes);
  process.exit(1);
}

console.log("M613 PASS: unseen open-ended environment suite (CPU_LIVE)");
for (const env of manifest.environments) {
  console.log(
    "  ENV",
    env.envId,
    "role=" + env.role,
    "len=" + String(env.inputLength),
    "baselineOps=" + String(env.baselineOps),
    "oracle=" + env.oracleSha256.slice(0, 12),
    "manualPrimitives=" + String(env.manuallyAuthoredPrimitives),
  );
}
console.log("  corePairsDisjoint=" + String(manifest.corePairsDisjointCount) + "/" + String(manifest.corePairsTotalCount));
console.log("  oodDisjointFromAllCore=" + String(manifest.oodDisjointFromAllCore));
console.log("  m594DomainIdsDisjoint=" + String(manifest.m594DomainIdsDisjoint));
console.log("  m613ManifestSha256=" + manifest.m613ManifestSha256);
console.log("  elapsedMs=" + String(Date.now() - t0));
