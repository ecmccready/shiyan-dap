/**
 * M549 verification suite: recursive M_1 constructor with full construction cost accounting.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM549ManifestUncached,
  M549_NEW_FILES,
  verifyM549Manifest,
} from "../src/lib/successor-machine-proof/m549-recursive-m1-constructor";
import { verifyMachineGenome } from "../src/lib/successor-machine-proof/m547-workload-and-m0-generator";

function main(): void {
  const started = Date.now();
  const m = buildM549ManifestUncached();
  const v = verifyM549Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.deterministicReplayMatch, true);
  assert.equal(m.m1GenomeVerified, true);
  assert.equal(m.m1ParentMatchesM0, true);
  const c = m.construction;
  assert.equal(verifyMachineGenome(c.m1).ok, true);
  assert.equal(c.m1.generation, 1);
  const cc = c.constructionCost;
  assert.equal(cc.synthesis + cc.exploration + cc.oracleChecks, cc.total, "construction cost conservation");
  assert.equal(cc.hiddenOverhead, 0);
  assert.ok(cc.total > 0);
  assert.equal(verifyM549Manifest({ ...m, cConstruct: 0 }).accepted, false, "omitted construction cost rejected");
  assert.equal(verifyM549Manifest({ ...m, honesty: { ...m.honesty, blackwellHardwareExecuted: true } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M549_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M549 PASS: recursive M_1 constructor with full construction cost");
  console.log("  M_1 " + c.m1.machineId + " sha256=" + c.m1.machineSha256 + " parent=" + c.m1.parentMachineSha256);
  console.log(
    "  C_construct=" + cc.total + " synthesis=" + cc.synthesis + " exploration=" + cc.exploration +
      " oracleChecks=" + cc.oracleChecks + " candidateExecutions=" + cc.candidateExecutions +
      " observedConstructionMs=" + c.observedConstructionWallClockMs,
  );
  for (const k of c.classes) {
    console.log(
      "  " + k.classId + " " + k.incumbentStrategy + "(" + k.incumbentExecutionCost + ") -> " + k.selectedStrategy +
        "(" + k.selectedExecutionCost + ") applied=" + (k.appliedDeltaId ?? "none"),
    );
    for (const d of k.candidates) console.log("    " + d.deltaId + " cost=" + d.candidateExecutionCost.total + " exact=" + d.oracleExact + " " + d.verdict);
  }
  console.log("  m549ManifestSha256=" + m.m549ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
