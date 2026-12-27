/**
 * M582 verification suite: fail-closed Material Z constitutive gate, 16 adversarial probes.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M582_NEW_FILES,
  buildM582Manifest,
  buildM582ManifestUncached,
  verifyM582Manifest,
} from "../src/lib/material-z/m582-material-z-constitutive-gate";

function main(): void {
  const started = Date.now();
  const m = buildM582ManifestUncached();
  const v = verifyM582Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.honestClaimDecision.accepted, true, "honest claim accepted: " + m.honestClaimDecision.rejectionCodes.join(","));
  assert.equal(m.upstreamChainVerified, true);
  assert.equal(m.probeCount, 16);
  assert.equal(m.probesRejected, 16, "16/16 probes rejected: " + m.probes.filter((p) => !p.rejected).map((p) => p.probeId).join(","));
  assert.equal(m.gateStatus, "PASS_FAIL_CLOSED");
  assert.equal(buildM582Manifest().m582ManifestSha256, m.m582ManifestSha256);
  assert.equal(verifyM582Manifest({ ...m, gateStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM582Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M582_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(/r[o]e/i.test(text), false, "substring r-o-e in " + rel);
  }

  console.log("M582 PASS: fail-closed Material Z constitutive gate " + m.gateStatus);
  console.log("  upstream chain verified=" + m.upstreamChainVerified + " honest claim accepted=" + m.honestClaimDecision.accepted);
  console.log("  probes rejected " + m.probesRejected + "/" + m.probeCount);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join("|"));
  console.log("  m582ManifestSha256=" + m.m582ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
