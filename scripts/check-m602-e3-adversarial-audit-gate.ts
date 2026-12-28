/**
 * M602 verification suite: E3 adversarial, anti-overclaim and rollback audit gate (24 probes).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M602_NEW_FILES, buildM602Manifest, evaluateE3Claim, honestE3Claim, verifyM602Manifest } from "../src/lib/material-z-e3/m602-e3-adversarial-audit-gate";

async function main(): Promise<void> {
  const started = Date.now();
  const m = await buildM602Manifest();
  const v = await verifyM602Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal((await buildM602Manifest()).m602ManifestSha256, m.m602ManifestSha256, "deterministic");
  assert.equal(m.verdict, "E3_ADVERSARIAL_AUDIT_SEALED");
  assert.equal(m.honestClaimAccepted, true, "honest claim accepted");
  assert.equal((await evaluateE3Claim(await honestE3Claim())).accepted, true);
  assert.equal(m.probeCount, 24);
  assert.equal(m.rejectedCount, 24);
  for (const p of m.probes) assert.equal(p.rejected, true, p.probeId + " rejected");
  assert.equal((await evaluateE3Claim(null)).accepted, false);
  assert.equal(/^[0-9a-f]{64}$/.test(m.adversarialGateSha256), true);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M602_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M602 PASS: E3 adversarial, anti-overclaim and rollback audit gate");
  console.log("  verdict=" + m.verdict + " gateMode=" + m.gateMode + " honestAccepted=" + m.honestClaimAccepted + " rejected=" + m.rejectedCount + "/" + m.probeCount);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join(","));
  console.log("  e3MerkleRoot=" + m.e3MerkleRoot);
  console.log("  adversarialGateSha256=" + m.adversarialGateSha256);
  console.log("  m602ManifestSha256=" + m.m602ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
