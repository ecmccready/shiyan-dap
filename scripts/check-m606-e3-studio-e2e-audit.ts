/**
 * M606 verification suite: Material Z E3 Studio end-to-end audit.
 * Pass 3, PR 4 of 5.
 */
import assert from "node:assert/strict";
import path from "node:path";
import { buildM606E3StudioE2eAuditManifest } from "../src/lib/material-z-e3/m606-e3-studio-e2e-audit";

const ROOT = path.resolve(__dirname, "..");

async function main(): Promise<void> {
  const a = await buildM606E3StudioE2eAuditManifest(ROOT);
  const b = await buildM606E3StudioE2eAuditManifest(ROOT);
  for (const c of a.checks) console.log((c.passed ? "PASS " : "FAIL ") + c.checkId + " " + c.description);
  assert.equal(a.manifestSha256, b.manifestSha256, "deterministic audit manifest");
  assert.equal(a.bannedTermMatches, 0);
  assert.equal(a.protectedPathMatches, 0);
  assert.equal(a.verdict, "E2E_AUDIT_PASS", "failed: " + a.failedCheckIds.join(", "));
  console.log("M606 PASS: E3 Studio E2E audit " + String(a.passedCount) + "/" + String(a.checkCount) + " verdict=" + a.verdict);
  console.log("  payloadSha256=" + a.payloadSha256);
  console.log("  manifestSha256=" + a.manifestSha256);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
