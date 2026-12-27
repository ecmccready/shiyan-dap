/**
 * M583 verification suite: CPU_LIVE structural-memory (work-hardening) proof for Computational Material Z.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M583_NEW_FILES, armById, buildM583Manifest, runStructuralMemory, verifyM583Manifest } from "../src/lib/material-z/m583-structural-memory-work-hardening";

function main(): void {
  const started = Date.now();
  const m = buildM583Manifest();
  const v = verifyM583Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM583Manifest().m583ManifestSha256, m.m583ManifestSha256, "deterministic");
  assert.equal(m.taxonomyDisjoint, true, "taxonomy disjoint");
  assert.equal(m.arms.length, 9);
  assert.equal(m.structuralMemory.length, 3);
  for (const s of m.structuralMemory) assert.equal(s.sealedStoreVerified, true, "sealed store " + s.snapshotId);
  assert.equal(m.memoryAccumulates, true, "memory accumulates");
  for (const a of m.arms) {
    assert.equal(a.fiveTermResidual, 0, "five-term residual " + a.armId);
    assert.equal(a.breakdownConserved, true, "breakdown conserved " + a.armId);
    assert.equal(a.lookupChargedWhenGuided, true, "lookup charged " + a.armId);
    assert.equal(a.allOracleExact, true, "oracle exact " + a.armId);
  }
  assert.equal(m.fiveTermConservationHolds, true);
  assert.equal(m.workHardeningObserved, true, "work hardening observed");
  assert.equal(m.gen3SingleRunHonestlyNotPromoted, true, "N=1 NOT_PROMOTED");
  assert.equal(m.oodPreservation.nonWinsPreserved, true, "OOD non-wins preserved");
  assert.equal(m.oodPreservation.controlCount, 2);
  assert.equal(verifyM583Manifest({ ...m, m563ManifestSha256: "0".repeat(64) }).accepted, false);
  assert.equal(verifyM583Manifest({ ...m, honesty: { ...m.honesty, physicalMaterialClaimed: true } }).accepted, false);
  assert.equal(verifyM583Manifest({ ...m, honesty: { ...m.honesty, liveHardwareMeasured: true } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M583_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  const run = runStructuralMemory();
  console.log("M583 PASS: CPU_LIVE structural-memory (work-hardening) proof for Computational Material Z");
  for (const s of m.structuralMemory) {
    console.log("  MEMORY " + s.snapshotId + " records=" + s.recordCount + " motifs=" + s.motifPriorCount + " wins=" + s.verifiedWinCount + " negatives=" + s.negativePriorCount + " nonWins=" + s.nonWinCount + " store=" + s.storeSha256.slice(0, 12));
  }
  for (const r of m.workHardeningCurve) {
    console.log("  " + r.armId + " memory=" + r.memorySnapshot + "(" + r.memoryRecordCount + ") C_construct=" + r.cConstruct + " lookup=" + r.ledgerLookupCost + " explored=" + r.exploredCandidates + " K_Z=" + r.constitutiveStiffnessKZ + " reduction=" + r.constructReductionVsCold + " N*=" + r.breakEvenNStar + " N=1 " + r.singleRunAdvantage + " " + r.singleRunVerdict + " N=10 " + r.atN10Advantage + " " + r.atN10Verdict);
  }
  for (const id of ["GEN3_COLD_START", "GEN3_S2_GUIDED"] as const) {
    const a = armById(run, id);
    for (const f of a.advantages) console.log("    " + id + " " + f.familyId + " " + f.baselineStrategy + " -> " + f.successorStrategy + " C_construct=" + f.cConstruct + " N*=" + f.breakEvenNStar + " N=1 " + f.singleRun.successorAdvantage + " " + f.singleRun.verdict);
  }
  console.log("  gen2 K_Z(S1)=" + m.gen2StiffnessS1 + " gen3 K_Z(S1)=" + m.gen3StiffnessS1 + " gen3 K_Z(S2)=" + m.gen3StiffnessS2 + " gen3 reduction(S2)=" + m.gen3ConstructReductionS2VsCold + " N* " + m.gen3ColdBreakEvenNStar + " -> " + m.gen3S2GuidedBreakEvenNStar);
  console.log("  ood " + JSON.stringify(m.oodPreservation));
  console.log("  m583ManifestSha256=" + m.m583ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
