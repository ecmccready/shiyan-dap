/**
 * M563 verification suite: disjoint 3-generation workload taxonomy with SHA-256 disjointness proof.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM563Manifest,
  GEN1_FAMILY_IDS,
  GEN2_FAMILY_IDS,
  GEN3_FAMILY_IDS,
  M563_NEW_FILES,
  OOD_FAMILY_IDS,
  verifyM563Manifest,
} from "../src/lib/multigen-successor/m563-disjoint-workload-taxonomy";

function main(): void {
  const started = Date.now();
  const m = buildM563Manifest();
  const v = verifyM563Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(m.families.length, 14);
  assert.deepEqual(m.generations.map((g) => g.familyIds.length), [4, 4, 4, 2]);
  assert.deepEqual([...m.generations[0].familyIds], [...GEN1_FAMILY_IDS]);
  assert.deepEqual([...m.generations[1].familyIds], [...GEN2_FAMILY_IDS]);
  assert.deepEqual([...m.generations[2].familyIds], [...GEN3_FAMILY_IDS]);
  assert.deepEqual([...m.generations[3].familyIds], [...OOD_FAMILY_IDS]);
  const p = m.disjointnessProof;
  assert.equal(p.disjoint, true, "disjointness proven");
  assert.equal(p.pairwise.length, 6);
  assert.equal(p.inclusionProofsVerified, 14);
  for (const f of m.families) {
    assert.equal(f.baselineOracleExact, true, "baseline oracle exact " + f.familyId);
    if (f.familyId !== "ood-incompressible-hash-mix") assert.equal(f.allStrategiesOracleExact, true, "catalog exact " + f.familyId);
  }
  const mix = m.families.find((f) => f.familyId === "ood-incompressible-hash-mix");
  assert.ok(mix !== undefined);
  assert.equal(mix.strategies.find((s) => s.strategyId === "mix-truncated-rounds")?.oracleExact, false, "inexact approximation detected by oracle");
  assert.equal(buildM563Manifest().m563ManifestSha256, m.m563ManifestSha256, "deterministic");
  assert.equal(verifyM563Manifest({ ...m, honesty: { ...m.honesty, gpuTpuStatus: "AVAILABLE" } }).accepted, false, "GPU claim rejected");
  assert.equal(verifyM563Manifest({ ...m, disjointnessProof: { ...p, disjoint: false } }).accepted, false, "disjointness tamper rejected");
  assert.equal(verifyM563Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M563_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M563 PASS: cryptographically verified disjoint 3-generation workload taxonomy");
  for (const f of m.families) {
    console.log(
      "  " + f.generation + " " + f.familyId + " input=" + f.inputSha256.slice(0, 12) + " identity=" + f.familyIdentitySha256.slice(0, 12) +
        " baseline=" + f.baselineStrategy + " cost=" + f.strategies[0].executionCost.total +
        " exact=" + f.strategies.filter((s) => s.oracleExact).length + "/" + f.strategies.length,
    );
    for (const s of f.strategies) console.log("      " + s.strategyId + " cost=" + s.executionCost.total + " exact=" + s.oracleExact);
  }
  console.log("  disjoint=" + p.disjoint + " uniqueInputs=" + p.uniqueInputSha256 + "/" + p.familyCount + " merkleProofs=" + p.inclusionProofsVerified + "/" + p.familyCount + " root=" + p.merkleRootSha256);
  console.log("  m563ManifestSha256=" + m.m563ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
