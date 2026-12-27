/**
 * M539 verification suite: Pre-Seed readiness rubric.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM539ReadinessRubricManifest,
  runPreseedAdversarialProbes,
  verifyM539ReadinessRubricManifest,
} from "../src/lib/bootstrap-preseed/m539-preseed-readiness-rubric";

const FILES = [
  "src/lib/bootstrap-preseed/m539-preseed-readiness-rubric.ts",
  "scripts/check-m539-preseed-readiness-rubric.ts",
];

const banned = [
  new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
  new RegExp("diag" + "nos", "i"),
  new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  new RegExp(":\\s*" + "an" + "y\\b"),
  new RegExp("\\bas\\s+" + "an" + "y\\b"),
  new RegExp("<" + "an" + "y>"),
  new RegExp("/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|" + "\\/" + "glob" + "al" + "\\/", "i"),
];
function scanBanned(files: readonly string[]): void {
  for (const rel of files) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }
}

function main(): void {
  const m = buildM539ReadinessRubricManifest();
  const v = verifyM539ReadinessRubricManifest(m);
  assert.equal(v.accepted, true, "rubric verification: " + v.rejectionCodes.join(","));
  assert.equal(m.technicalCriteriaTotal, 10);
  assert.equal(m.technicalCriteriaPassed, 10);
  assert.equal(m.rubricVerdict, "TECHNICALLY_READY_COMMERCIAL_GATES_OPEN");
  assert.equal(m.commercialGatesClosed, 0);
  assert.equal(m.openCommercialGates.every((g) => g.closedByTechnicalReadiness === false), true);
  assert.equal(m.honesty.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");

  const closed = { ...m, commercialGatesClosed: 1 };
  assert.equal(verifyM539ReadinessRubricManifest(closed).accepted, false, "closed commercial gate rejected");

  const probes = runPreseedAdversarialProbes();
  assert.equal(probes.honestClaimAccepted, true);
  assert.equal(probes.totalProbeCount, 14);
  assert.equal(probes.rejectedProbeCount, 14);
  assert.equal(probes.allProbesRejected, true);

  scanBanned(FILES);
  console.log("M539 PASS: Pre-Seed readiness rubric");
  console.log("  technical=" + m.technicalCriteriaPassed + "/" + m.technicalCriteriaTotal + " verdict=" + m.rubricVerdict);
  console.log("  openCommercialGates=" + m.openCommercialGateCount + " closed=" + m.commercialGatesClosed);
  console.log("  probes=" + probes.rejectedProbeCount + "/" + probes.totalProbeCount);
  console.log("  manifestSha256=" + m.m539ReadinessRubricManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
