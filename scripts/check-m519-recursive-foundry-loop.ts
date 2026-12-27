/**
 * M519 verification suite: multi-generation recursive foundry loop A_0 -> A_5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M519_NEW_FILES,
  buildM519ManifestUncached,
  verifyM519Manifest,
} from "../src/lib/virtual-silicon-foundry/m519-recursive-foundry-loop";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM519ManifestUncached();
  const m2 = buildM519ManifestUncached();
  assert.equal(m1.m519ManifestSha256, m2.m519ManifestSha256, "deterministic");
  assert.equal(m1.trajectory.length, 6);
  assert.deepEqual(m1.trajectory.map((t) => t.label), ["A0", "A1", "A2", "A3", "A4", "A5"]);
  assert.equal(m1.generations.length, 5);
  assert.equal(m1.promotedGenerationCount + m1.rolledBackGenerationCount, 5);
  assert.equal(m1.promotedDeltaCount + m1.rejectedDeltaCount, m1.proposedDeltaCount);
  assert.equal(m1.rejectedLedgerVerified, true);
  assert.equal(m1.generationChainVerified, true);
  assert.equal(m1.valueMonotonicNonDecreasing, true);
  assert.ok(m1.rejectedDeltaCount >= 1, "at least one rejected delta preserved");
  assert.ok(m1.rolledBackGenerationCount >= 1 || m1.rejectedDeltaCount >= 1, "honest rollback evidence preserved");
  assert.ok(m1.valueTrajectory[5] > m1.valueTrajectory[0], "A_5 improves on A_0");
  assert.equal(verifyM519Manifest(m1).accepted, true);
  assert.equal(verifyM519Manifest({ ...m1, promotedGenerationCount: 99 }).accepted, false);
  assert.equal(verifyM519Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");

  for (const rel of M519_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M519 PASS: recursive foundry loop A_0 -> A_5");
  for (const t of m1.trajectory) console.log("  " + t.label + " " + t.genomeId + " fiveTermValue=" + t.fiveTermValue + " proxyMaxAbsError=" + t.proxyMaxAbsError);
  for (const g of m1.generations) console.log("  " + g.fromLabel + "->" + g.toLabel + " " + g.outcome + " " + (g.decision.promotedDeltaId ?? "-") + " hash=" + g.generationHash.slice(0, 16));
  console.log("  promotedGenerations=" + m1.promotedGenerationCount + " rolledBackGenerations=" + m1.rolledBackGenerationCount);
  console.log("  proposedDeltas=" + m1.proposedDeltaCount + " promotedDeltas=" + m1.promotedDeltaCount + " rejectedOrRolledBackDeltas=" + m1.rejectedDeltaCount);
  console.log("  finalGenerationHash=" + m1.finalGenerationHash);
  console.log("  m519ManifestSha256=" + m1.m519ManifestSha256);
}

run();
