/**
 * M579 verification suite: live CPU_LIVE 5-term tangent stiffness tensor, 4/4 oracle-exact, OOD abstention.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M579_NEW_FILES,
  buildM579Manifest,
  buildM579ManifestUncached,
  decideRegime,
  verifyM579Manifest,
} from "../src/lib/material-z/m579-cpu-live-tangent-stiffness-tensor";

function main(): void {
  const started = Date.now();
  const m = buildM579ManifestUncached();
  const v = verifyM579Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.measurementStatus, "CPU_LIVE_TANGENT_STIFFNESS_MEASURED");
  assert.equal(m.upstreamContractVerified, true);
  assert.equal(m.classCount, 4);
  assert.equal(m.oracleExactCount, 4, "4/4 oracle exact");
  assert.equal(m.deterministicRecomputation, true);
  for (const r of m.records) {
    assert.equal(r.tangentStiffness.length, 5);
    for (const row of r.tangentStiffness) assert.equal(row.length, 5);
    assert.equal(r.substrate, "CPU_LIVE");
  }
  assert.equal(m.oodRequestCount, 4);
  assert.equal(m.oodAbstainedNotPromotedCount, 4);
  assert.equal(m.allOodAbstained, true);
  assert.equal(m.inBoundsAdmissibleCount, 2);
  assert.equal(decideRegime({ requestId: "X", classId: "matrix-mult", point: { size: 12, stride: 2, chunk: 4, ranks: 3, passes: 9 } }).verdict, "NOT_PROMOTED");
  assert.equal(buildM579Manifest().m579ManifestSha256, m.m579ManifestSha256);
  assert.equal(verifyM579Manifest({ ...m, measurementStatus: "FAIL" }).accepted, false);
  assert.equal(verifyM579Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M579_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(/r[o]e/i.test(text), false, "substring r-o-e in " + rel);
  }

  console.log("M579 PASS: CPU_LIVE tangent stiffness tensor " + m.measurementStatus);
  for (const r of m.records) {
    console.log("  " + r.classId + " oracleExact=" + r.oracleExact + " baseTotal=" + r.baseCost.total + " dominantSensitiveTerm=" + r.dominantSensitiveTerm + " trace=" + r.stiffnessTrace + " liveExecutions=" + r.liveExecutions);
    console.log("    K=" + JSON.stringify(r.tangentStiffness));
  }
  for (const d of m.regimeDecisions) console.log("  " + d.requestId + " " + d.classId + " " + d.regime + " " + d.verdict + " outOfBounds=" + d.outOfBoundsAxes.join("|"));
  console.log("  oracle exact " + m.oracleExactCount + "/4; OOD abstained NOT_PROMOTED " + m.oodAbstainedNotPromotedCount + "/" + m.oodRequestCount + "; live executions " + m.totalLiveExecutions);
  console.log("  m579ManifestSha256=" + m.m579ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
