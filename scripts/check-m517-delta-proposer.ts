/**
 * M517 verification suite: tangent-guided architecture delta proposer (Delta A).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildGenesisGenome } from "../src/lib/virtual-silicon-foundry/m516-architecture-genome";
import {
  M517_NEW_FILES,
  TRUST_RADII,
  applyDelta,
  buildM517ManifestUncached,
  proposeArchitectureDeltas,
  valueSensitivity,
  verifyArchitectureDelta,
} from "../src/lib/virtual-silicon-foundry/m517-delta-proposer";

const ROOT = process.cwd();

function run(): void {
  const parent = buildGenesisGenome();
  const m1 = buildM517ManifestUncached(parent);
  const m2 = buildM517ManifestUncached(parent);
  assert.equal(m1.m517ManifestSha256, m2.m517ManifestSha256, "deterministic");
  assert.equal(m1.proposals.length, 4);
  assert.equal(m1.allProposalsBounded, true);
  assert.equal(m1.allProposalsSimplexPreserved, true);
  assert.equal(m1.allProposalsUnpromoted, true);
  const sens = valueSensitivity(parent);
  assert.ok(sens.finiteDifferenceMaxAbsError < 1e-4, "tangent sensitivity matches finite differences: " + sens.finiteDifferenceMaxAbsError);
  const shareGradSum =
    sens.simplexProjectedGradient.tileComputeShare +
    sens.simplexProjectedGradient.cacheHierarchyShare +
    sens.simplexProjectedGradient.kvCacheBudgetShare +
    sens.simplexProjectedGradient.fabricTopologyWeight;
  assert.ok(Math.abs(shareGradSum) < 1e-9, "projected gradient is tangent to the simplex");
  const proposals = proposeArchitectureDeltas(parent, TRUST_RADII[0]);
  for (const d of proposals) {
    assert.equal(verifyArchitectureDelta(d, parent).ok, true, d.kind);
    const child = applyDelta(parent, d);
    assert.equal(child.parentGenomeSha256, parent.genomeSha256);
    assert.equal(child.generation, 1);
    const shareStep = Math.max(Math.abs(d.delta.tileComputeShare), Math.abs(d.delta.cacheHierarchyShare), Math.abs(d.delta.kvCacheBudgetShare), Math.abs(d.delta.fabricTopologyWeight), Math.abs(d.delta.schedulerBatchPolicy));
    assert.ok(shareStep <= Math.max(TRUST_RADII[0], 0.35) + 1e-9, "bounded step");
  }
  const byKind = new Map(m1.proposals.map((p) => [p.delta.kind, p.predictedValueDelta]));
  assert.ok((byKind.get("TANGENT_ASCENT") ?? 0) > 0, "tangent ascent improves proxy Value");
  assert.ok((byKind.get("ANTI_TANGENT_CONTROL") ?? 0) < 0, "anti-tangent control reduces proxy Value");
  assert.equal(verifyArchitectureDelta({ ...proposals[0], promoted: true }, parent).ok, false, "proposal claiming promotion rejected");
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

  for (const rel of M517_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M517 PASS: tangent-guided delta proposer");
  for (const p of m1.proposals) console.log("  " + p.delta.kind + " predictedValueDelta=" + p.predictedValueDelta);
  console.log("  finiteDifferenceMaxAbsError=" + sens.finiteDifferenceMaxAbsError);
  console.log("  m517ManifestSha256=" + m1.m517ManifestSha256);
}

run();
