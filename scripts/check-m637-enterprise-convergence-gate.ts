/**
 * M637 verification suite: Enterprise Runtime zero-drift convergence gate.
 * Pass 3, PR 4 of 5.
 */
import assert from "node:assert/strict";
import path from "node:path";
import {
  buildM637EnterpriseConvergenceManifest,
  honestEnterpriseClaim,
  validateEnterpriseClaim,
} from "../src/lib/enterprise-runtime/m637-enterprise-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

function main(): void {
  const a = buildM637EnterpriseConvergenceManifest(ROOT);
  const b = buildM637EnterpriseConvergenceManifest(ROOT);
  for (const c of a.adversarialCases) console.log((c.rejected ? "REJECTED " : "MISSED   ") + c.caseId + " " + c.attack);
  assert.equal(a.manifestSha256, b.manifestSha256, "deterministic gate manifest");
  assert.equal(validateEnterpriseClaim(honestEnterpriseClaim()), true);
  assert.equal(a.governanceVerdict, "ENTERPRISE_GOVERNANCE_CONTRACT_SEALED_STORAGE_RELEASE_BLOCKING");
  assert.equal(a.governanceProbesRejected, 10);
  assert.equal(a.pageExportHygiene, true);
  assert.equal(a.zeroDrift, true);
  assert.equal(a.standingRulesPresent, 5);
  assert.equal(a.adversarialCasesRejected, 10);
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.equal(a.parallelPassImports, 0);
  assert.deepEqual([...a.frozenPathsTouched], []);
  assert.equal(a.sealedAcvUnchanged, true);
  assert.equal(a.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  console.log("M637 PASS: VERDICT: " + a.convergenceVerdict);
  console.log("  payloadSha256=" + a.payloadSha256);
  console.log("  manifestSha256=" + a.manifestSha256);
}

main();
