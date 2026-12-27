/**
 * M567 verification suite: fail-closed multi-generation promotion gate, 16 adversarial probes.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M567_NEW_FILES, buildM567Manifest, buildM567ManifestUncached, verifyM567Manifest } from "../src/lib/multigen-successor/m567-multigen-promotion-gate";

function main(): void {
  const started = Date.now();
  const m = buildM567ManifestUncached();
  const v = verifyM567Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.honestClaimDecision.accepted, true, "honest claim accepted: " + m.honestClaimDecision.rejectionCodes.join(","));
  assert.equal(m.probeCount, 16);
  assert.equal(m.probesRejected, 16, "16/16 probes rejected: " + m.probes.filter((p) => !p.rejected).map((p) => p.probeId).join(","));
  assert.equal(m.gateStatus, "PASS_FAIL_CLOSED");
  assert.equal(m.nonWinsPreserved, true);
  assert.equal(buildM567Manifest().m567ManifestSha256, m.m567ManifestSha256);
  assert.equal(verifyM567Manifest({ ...m, gateStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM567Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M567_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M567 PASS: fail-closed multi-generation promotion gate " + m.gateStatus);
  for (const a of m.armVerdicts) console.log("  " + a.mode + " N=" + a.horizonRuns + " C_construct=" + a.cConstruct + " lookup=" + a.ledgerLookup + " adv=" + a.successorAdvantage + " N*=" + a.breakEvenNStar + " oracle=" + a.oracleExactCount + "/4 " + a.verdict);
  console.log("  probes rejected " + m.probesRejected + "/" + m.probeCount);
  for (const p of m.probes) console.log("  " + p.probeId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join("|"));
  console.log("  m567ManifestSha256=" + m.m567ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
