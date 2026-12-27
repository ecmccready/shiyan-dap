/**
 * M586 verification suite: Computational Material Z anti-overclaim gate (18 adversarial probes).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M586_NEW_FILES, buildM586Manifest, validateMaterialZClaim, verifyM586Manifest } from "../src/lib/material-z/m586-material-z-anti-overclaim-gate";

function main(): void {
  const started = Date.now();
  const m = buildM586Manifest();
  const v = verifyM586Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.gateVerdict, "PASS_FAIL_CLOSED");
  assert.equal(m.honestClaimAccepted, true, "honest claim accepted");
  assert.equal(m.totalProbeCount, 18);
  assert.equal(m.rejectedProbeCount, 18);
  for (const p of m.probes) assert.equal(p.rejected, true, p.probeId);
  assert.equal(validateMaterialZClaim({ ...m.honestClaim, gen3StiffnessS2: 99 }).accepted, false, "stiffness overclaim rejected");
  assert.equal(validateMaterialZClaim({ ...m.honestClaim, gen3SingleRunVerdict: "PROMOTED" }).accepted, false, "N=1 promotion overclaim rejected");
  assert.equal(validateMaterialZClaim({ ...m.honestClaim, taxonomyDisjoint: false }).accepted, false, "leakage rejected");
  assert.equal(buildM586Manifest().m586ManifestSha256, m.m586ManifestSha256);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M586_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M586 PASS: Computational Material Z anti-overclaim gate");
  console.log("  gateVerdict=" + m.gateVerdict + " rejected=" + m.rejectedProbeCount + "/" + m.totalProbeCount + " honestAccepted=" + m.honestClaimAccepted);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join(","));
  console.log("  m586ManifestSha256=" + m.m586ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
