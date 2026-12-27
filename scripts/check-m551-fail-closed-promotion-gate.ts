/**
 * M551 verification suite: fail-closed promotion gate and 14 adversarial probes.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM551ManifestUncached,
  M551_NEW_FILES,
  verifyM551Manifest,
} from "../src/lib/successor-machine-proof/m551-fail-closed-promotion-gate";

function main(): void {
  const started = Date.now();
  const m = buildM551ManifestUncached();
  const v = verifyM551Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.probeCount, 14);
  assert.equal(m.rejectedProbeCount, 14, "14/14 probes rejected");
  assert.equal(m.gateStatus, "PASS_FAIL_CLOSED");
  assert.equal(m.nonWinsPreserved, true);
  for (const h of m.horizonVerdicts) assert.equal(h.honestClaimAccepted, true, "honest claim accepted N=" + h.horizonRuns);
  assert.equal(verifyM551Manifest({ ...m, gateStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM551Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M551_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M551 PASS: fail-closed promotion gate " + m.gateStatus);
  console.log("  oracle exact " + m.evidence.oracleExactCount + "/" + m.evidence.oracleTotalCount);
  for (const h of m.horizonVerdicts) {
    console.log("  N=" + h.horizonRuns + " SuccessorAdvantage=" + h.successorAdvantage + " verdict=" + h.verdict);
  }
  console.log("  probes rejected " + m.rejectedProbeCount + "/" + m.probeCount);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join("|"));
  console.log("  m551ManifestSha256=" + m.m551ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
