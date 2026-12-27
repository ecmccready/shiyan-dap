/**
 * M520 verification suite: fail-closed Pass 2 recursive builder tamper and overclaim gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M520_NEW_FILES,
  auditRecursiveBuilder,
  buildM520ManifestUncached,
  verifyM520Manifest,
} from "../src/lib/virtual-silicon-foundry/m520-builder-tamper-gate";
import { buildM519ManifestUncached } from "../src/lib/virtual-silicon-foundry/m519-recursive-foundry-loop";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM520ManifestUncached();
  const m2 = buildM520ManifestUncached();
  assert.equal(m1.m520ManifestSha256, m2.m520ManifestSha256, "deterministic");
  assert.equal(m1.honestLoopAudit.accepted, true, "honest loop accepted: " + m1.honestLoopAudit.rejectionCodes.join("|"));
  assert.equal(auditRecursiveBuilder(buildM519ManifestUncached()).accepted, true);
  assert.ok(m1.probeCount >= 12);
  assert.equal(m1.rejectedProbeCount, m1.probeCount, "100% fail-closed rejection");
  assert.equal(m1.allProbesRejectedFailClosed, true);
  assert.equal(m1.gateStatus, "PASS_FAIL_CLOSED");
  assert.equal(verifyM520Manifest(m1).accepted, true);
  assert.equal(verifyM520Manifest({ ...m1, gateStatus: "FAIL" }).accepted, false);
  assert.equal(m1.honesty.canOverrideCpuGate, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");

  for (const rel of M520_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M520 PASS: recursive builder tamper and overclaim gate " + m1.gateStatus);
  console.log("  tamper probes rejected " + m1.rejectedProbeCount + "/" + m1.probeCount);
  for (const p of m1.probes) console.log("  " + p.probeId + " rejected=" + p.rejected);
  console.log("  m520ManifestSha256=" + m1.m520ManifestSha256);
}

run();
