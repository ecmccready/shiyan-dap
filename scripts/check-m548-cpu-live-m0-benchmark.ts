/**
 * M548 verification suite: live CPU_LIVE execution of M_0 with independent oracle and V(M_0).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM548Manifest,
  buildM548ManifestUncached,
  M548_NEW_FILES,
  verifyM548Manifest,
} from "../src/lib/successor-machine-proof/m548-cpu-live-m0-benchmark";

function main(): void {
  const started = Date.now();
  const m = buildM548ManifestUncached();
  assert.equal(m.m548ManifestSha256, buildM548Manifest().m548ManifestSha256, "deterministic");
  const v = verifyM548Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.m0AllOracleExact, true, "M_0 outputs oracle exact");
  assert.equal(m.deterministicReplayMatch, true, "deterministic replay");
  assert.ok(m.vM0 > 0);
  const e = m.m0Execution;
  const f = e.aggregateFiveTerm;
  assert.equal(f.compute + f.memory + f.network + f.coordination + f.overhead, f.total, "five-term conservation");
  for (const c of e.classes) {
    assert.equal(c.oracleExact, true, c.classId);
    assert.equal(c.substrate, "CPU_LIVE");
    assert.ok(c.observedWallClockMedianMs > 0, "live wall clock observed " + c.classId);
  }
  assert.equal(verifyM548Manifest({ ...m, vM0: m.vM0 * 2 }).accepted, false, "tampered V(M_0) rejected");
  assert.equal(verifyM548Manifest({ ...m, honesty: { ...m.honesty, physicalChipStatus: "ESTABLISHED" } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M548_NEW_FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M548 PASS: CPU_LIVE M_0 benchmark with independent SHA-256 oracle");
  console.log("  V(M_0)=" + m.vM0 + " C_exec(M_0)=" + m.cExecM0 + " useful=" + e.verifiedUsefulComputationTotal);
  for (const c of e.classes) {
    const t = c.fiveTerm;
    console.log(
      "  " + c.classId + " " + c.strategy + " exact=" + c.oracleExact + " cost=" + t.total +
        " [C " + t.compute + " M " + t.memory + " N " + t.network + " K " + t.coordination + " O " + t.overhead + "]" +
        " value=" + c.classValue + " wallMs=" + c.observedWallClockMedianMs,
    );
  }
  console.log("  m548ManifestSha256=" + m.m548ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
