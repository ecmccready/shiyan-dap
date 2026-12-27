/**
 * M550 verification suite: M_1 execution on the same workloads, oracle verification, full-cost advantage.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM550ManifestUncached,
  horizonAdvantage,
  M550_NEW_FILES,
  verifyM550Manifest,
} from "../src/lib/successor-machine-proof/m550-m1-execution-and-oracle";

function main(): void {
  const started = Date.now();
  const m = buildM550ManifestUncached();
  const v = verifyM550Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.deterministicReplayMatch, true);
  assert.equal(m.sameWorkloadsAsM0, true);
  const e = m.evaluation;
  assert.equal(e.m1AllOracleExact, true, "M_1 oracle exact");
  for (const c of e.classes) assert.equal(c.outputsIdenticalAndOracleExact, true, c.classId);
  const h1 = horizonAdvantage(1, e.usefulM1, e.cConstruct, e.cExecM1, e.vM0);
  assert.equal(h1.successorAdvantage, e.singleRunN1.successorAdvantage);
  assert.equal(e.singleRunN1.cTotalM1, Math.round((e.cConstruct + e.cExecM1) * 1e12) / 1e12);
  assert.equal(verifyM550Manifest({ ...m, honesty: { ...m.honesty, customerSavingsStatus: "MEASURED" } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M550_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M550 PASS: M_1 execution, independent oracle and full-cost Successor Advantage");
  console.log(
    "  V(M_0)=" + e.vM0 + " C_exec(M_0)=" + e.cExecM0 + " C_exec(M_1)=" + e.cExecM1 + " C_construct=" + e.cConstruct +
      " oracle=" + e.oracleStatus,
  );
  console.log("  executionOnlySuccessorAdvantage=" + e.executionOnlySuccessorAdvantage + " (construction excluded, not used for promotion)");
  for (const h of e.horizons) {
    console.log(
      "  N=" + h.horizonRuns + " C_total(M_1)=" + h.cTotalM1 + " V_net(M_1)=" + h.vNetM1 +
        " SuccessorAdvantage=" + h.successorAdvantage + " netImprovement=" + h.netImprovement,
    );
  }
  console.log("  breakEvenRuns=" + e.breakEvenRuns);
  for (const c of e.classes) {
    console.log(
      "  " + c.classId + " " + c.m0Strategy + " -> " + c.m1Strategy + " cost " + c.m0ExecutionCost + " -> " + c.m1ExecutionCost +
        " ratio=" + c.executionCostRatioM1OverM0 + " exact=" + c.outputsIdenticalAndOracleExact +
        " wallMs " + c.m0WallClockMedianMs + " -> " + c.m1WallClockMedianMs,
    );
  }
  console.log("  m550ManifestSha256=" + m.m550ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
