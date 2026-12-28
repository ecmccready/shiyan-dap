/**
 * M607 verification suite: Material Z E3 zero-drift convergence gate.
 * Pass 3, PR 5 of 5.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { buildM607E3ConvergenceManifest, honestE3Claim, validateE3Claim } from "../src/lib/material-z-e3/m607-e3-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

async function main(): Promise<void> {
  const a = await buildM607E3ConvergenceManifest(ROOT);
  const b = await buildM607E3ConvergenceManifest(ROOT);
  for (const c of a.adversarialCases) console.log((c.rejected ? "REJECTED " : "MISSED   ") + c.caseId + " " + c.attack);
  assert.equal(a.manifestSha256, b.manifestSha256, "deterministic gate manifest");
  assert.equal(validateE3Claim(honestE3Claim()), true);
  assert.equal(a.e2eAuditVerdict, "E2E_AUDIT_PASS");
  assert.equal(a.zeroDrift, true);
  assert.equal(a.adversarialCasesRejected, 10);
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.deepEqual([...a.frozenPathsTouched], []);
  assert.equal(a.sealedAcvUnchanged, true);
  assert.equal(a.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  console.log("M607 PASS: VERDICT: " + a.convergenceVerdict);
  console.log("  payloadSha256=" + a.payloadSha256);
  console.log("  e2eAuditManifestSha256=" + a.e2eAuditManifestSha256);
  console.log("  manifestSha256=" + a.manifestSha256);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
