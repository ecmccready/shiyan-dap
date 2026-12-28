/**
 * M601 verification suite: independent outside-evaluator deterministic replay verifier for M598-M600.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M601_NEW_FILES, buildM601Manifest, honestEvidenceBundle, replayE3Evidence, verifyM601Manifest } from "../src/lib/material-z-e3/m601-e3-standalone-replay-verifier";

async function main(): Promise<void> {
  const started = Date.now();
  const m = await buildM601Manifest();
  const v = await verifyM601Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal((await buildM601Manifest()).m601ManifestSha256, m.m601ManifestSha256, "deterministic");
  assert.equal(m.verdict, "E3_REPLAY_VERIFIED");
  assert.equal(m.passedCheckCount, m.checkCount);
  assert.equal(m.tamperProbeCount, 6);
  assert.equal(m.tamperRejectedCount, 6);
  assert.equal(replayE3Evidence(await honestEvidenceBundle()).accepted, true);
  assert.equal(replayE3Evidence(null).accepted, false);
  assert.equal(replayE3Evidence({}).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M601_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M601 PASS: independent outside-evaluator deterministic replay verifier for M598-M600");
  console.log("  verdict=" + m.verdict + " checks=" + m.passedCheckCount + "/" + m.checkCount + " tamperRejected=" + m.tamperRejectedCount + "/" + m.tamperProbeCount);
  for (const c of m.replay.checks) console.log("  CHECK " + c.checkId + " passed=" + c.passed + " " + c.detail);
  for (const t of m.tamperProbes) console.log("  " + t.probeId + " rejected=" + t.rejected + " codes=" + t.rejectionCodes.join(","));
  console.log("  e3MerkleRoot=" + m.e3MerkleRoot);
  console.log("  m601ManifestSha256=" + m.m601ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
