/**
 * M585 verification suite: standalone CPU_LIVE replay verifier for the Material Z sealed ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M585_NEW_FILES, buildM585Manifest, replaySealedMaterialZLedger, verifyM585Manifest } from "../src/lib/material-z/m585-material-z-replay-verifier";
import { buildM584Manifest } from "../src/lib/material-z/m584-material-z-sealed-ledger";

function main(): void {
  const started = Date.now();
  const m = buildM585Manifest();
  const v = verifyM585Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.verdict, "REPLAY_VERIFIED");
  assert.equal(m.passedCheckCount, m.checkCount);
  assert.equal(m.tamperRejectedCount, 6);
  assert.equal(m.tamperProbeCount, 6);
  assert.equal(replaySealedMaterialZLedger(buildM584Manifest()).accepted, true);
  assert.equal(replaySealedMaterialZLedger(null).accepted, false);
  assert.equal(buildM585Manifest().m585ManifestSha256, m.m585ManifestSha256);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M585_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M585 PASS: standalone CPU_LIVE replay verifier for the Material Z sealed ledger");
  console.log("  verdict=" + m.verdict + " checks=" + m.passedCheckCount + "/" + m.checkCount + " tamperRejected=" + m.tamperRejectedCount + "/" + m.tamperProbeCount);
  console.log("  replayedArms=" + m.replayedArmCount + " replayedFamilyConstructions=" + m.replayedFamilyConstructionCount);
  for (const c of m.checks) console.log("  CHECK " + c.checkId + " passed=" + c.passed + " " + c.detail);
  for (const t of m.tamperProbes) console.log("  " + t.probeId + " rejected=" + t.rejected + " codes=" + t.rejectionCodes.join(","));
  console.log("  m585ManifestSha256=" + m.m585ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
