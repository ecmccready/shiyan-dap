/**
 * M621 verification suite: Post-L_2 Frontiers zero-drift convergence gate.
 * Pass 3, PR 4 of 5.
 */
import assert from "node:assert/strict";
import path from "node:path";
import {
  buildM621FrontiersConvergenceManifest,
  honestFrontiersClaim,
  rejectStaleFrontiersSurface,
  validateFrontiersClaim,
} from "../src/lib/material-z-frontiers/m621-frontiers-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

function main(): void {
  const a = buildM621FrontiersConvergenceManifest(ROOT);
  const b = buildM621FrontiersConvergenceManifest(ROOT);
  for (const c of a.adversarialCases) console.log((c.rejected ? "REJECTED " : "MISSED   ") + c.caseId + " " + c.attack);
  assert.equal(a.manifestSha256, b.manifestSha256, "deterministic gate manifest");
  assert.equal(validateFrontiersClaim(honestFrontiersClaim()), true);
  assert.equal(rejectStaleFrontiersSurface({ ...honestFrontiersClaim(), l3ConstructedByL2: "NOT_ESTABLISHED_ON_THIS_SURFACE" }), true);
  assert.equal(rejectStaleFrontiersSurface({ ...honestFrontiersClaim(), l3GateSha256: "" }), true);
  assert.equal(rejectStaleFrontiersSurface({ ...honestFrontiersClaim(), openEndedGateSha256: "" }), true);
  assert.equal(a.protocolVerdict, "EXTERNAL_VALIDATION_PROTOCOL_READY");
  assert.equal(a.tamperProbesRejected, 8);
  assert.equal(a.pageExportHygiene, true);
  assert.equal(a.zeroDrift, true);
  assert.equal(a.frontierFreshness, true);
  assert.equal(a.liveL3GateSha256, a.servedL3GateSha256);
  assert.equal(a.liveL3GateSha256, "230e6a631425dde6833edf433f04e8605ce96b03d97aaea6a490b3a87b5bd2f5");
  assert.equal(a.liveFrontiersMerkleRoot, a.servedFrontiersMerkleRoot);
  assert.equal(a.liveFrontiersMerkleRoot, "afd801395b84195fc28a54ea8a26ea1ccac1331df747475803ea77e513afc1fe");
  assert.equal(a.liveOpenEndedGateSha256, a.servedOpenEndedGateSha256);
  assert.equal(a.liveOpenEndedGateSha256, "b359a1963be30bc35db3b6d22009417723e59d86c6751046adf12bab9bb87b98");
  assert.equal(a.liveM618ManifestSha256, a.servedM618ManifestSha256);
  assert.equal(a.liveM618ManifestSha256, "627a8f09bfe90c77771582dbb3b280660b6c3fe7c0b12e22856c30c6cacb81ea");
  assert.equal(a.adversarialCasesRejected, 14);
  assert.equal(a.adversarialCaseCount, 14);
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.equal(a.requiredFrontierImports, 4);
  assert.equal(a.stalePlaceholderMatches, 0);
  assert.deepEqual([...a.frozenPathsTouched], []);
  assert.equal(a.sealedAcvUnchanged, true);
  assert.equal(a.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  console.log("M621 PASS: VERDICT: " + a.convergenceVerdict);
  console.log("  payloadSha256=" + a.payloadSha256);
  console.log("  l3GateSha256=" + a.liveL3GateSha256);
  console.log("  frontiersMerkleRoot=" + a.liveFrontiersMerkleRoot);
  console.log("  openEndedGateSha256=" + a.liveOpenEndedGateSha256);
  console.log("  m618ManifestSha256=" + a.liveM618ManifestSha256);
  console.log("  manifestSha256=" + a.manifestSha256);
}

main();
