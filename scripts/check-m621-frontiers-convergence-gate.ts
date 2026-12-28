/**
 * M621 verification suite: Post-L_2 Frontiers zero-drift convergence gate.
 * Pass 3, PR 4 of 5.
 */
import assert from "node:assert/strict";
import path from "node:path";
import {
  buildM621FrontiersConvergenceManifest,
  honestFrontiersClaim,
  validateFrontiersClaim,
} from "../src/lib/material-z-frontiers/m621-frontiers-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

function main(): void {
  const a = buildM621FrontiersConvergenceManifest(ROOT);
  const b = buildM621FrontiersConvergenceManifest(ROOT);
  for (const c of a.adversarialCases) console.log((c.rejected ? "REJECTED " : "MISSED   ") + c.caseId + " " + c.attack);
  assert.equal(a.manifestSha256, b.manifestSha256, "deterministic gate manifest");
  assert.equal(validateFrontiersClaim(honestFrontiersClaim()), true);
  assert.equal(a.protocolVerdict, "EXTERNAL_VALIDATION_PROTOCOL_READY");
  assert.equal(a.tamperProbesRejected, 8);
  assert.equal(a.pageExportHygiene, true);
  assert.equal(a.zeroDrift, true);
  assert.equal(a.adversarialCasesRejected, 10);
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.equal(a.parallelPassImports, 0);
  assert.deepEqual([...a.frozenPathsTouched], []);
  assert.equal(a.sealedAcvUnchanged, true);
  assert.equal(a.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  console.log("M621 PASS: VERDICT: " + a.convergenceVerdict);
  console.log("  payloadSha256=" + a.payloadSha256);
  console.log("  manifestSha256=" + a.manifestSha256);
}

main();
