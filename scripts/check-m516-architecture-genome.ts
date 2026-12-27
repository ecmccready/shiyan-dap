/**
 * M516 verification suite: typed, immutable, SHA-256-hashed virtual architecture genome A_n.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  A0_PARAMETERS,
  M516_NEW_FILES,
  buildGenesisGenome,
  buildM516Manifest,
  buildM516ManifestUncached,
  createGenome,
  validateGenomeParameters,
  verifyGenome,
  verifyM516Manifest,
} from "../src/lib/virtual-silicon-foundry/m516-architecture-genome";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM516Manifest();
  const m2 = buildM516ManifestUncached();
  assert.equal(m1.m516ManifestSha256, m2.m516ManifestSha256, "deterministic");
  const g = buildGenesisGenome();
  assert.equal(g.generation, 0);
  assert.equal(g.parentGenomeSha256, null);
  assert.equal(g.profile, "PROFILE_B_VIRTUAL_REFERENCE");
  assert.equal(g.predictionMode, "SIMULATION_ONLY");
  assert.equal(g.canOverrideCpuGate, false);
  assert.equal(Object.isFrozen(g) && Object.isFrozen(g.parameters), true, "immutable");
  assert.equal(verifyGenome(g).ok, true);
  assert.equal(buildGenesisGenome().genomeSha256, g.genomeSha256, "genesis reproducible");
  const child = createGenome(1, { ...A0_PARAMETERS, schedulerBatchPolicy: 0.4 }, g.genomeSha256);
  assert.equal(child.parentGenomeSha256, g.genomeSha256);
  assert.equal(verifyGenome(child).ok, true);
  assert.notEqual(child.genomeSha256, g.genomeSha256);
  assert.throws(() => createGenome(1, { ...A0_PARAMETERS, tileComputeShare: 0.5 }, g.genomeSha256));
  assert.equal(validateGenomeParameters({ ...A0_PARAMETERS, schedulerBatchPolicy: 2 }).ok, false);
  assert.equal(m1.allStructuralProbesRejected, true);
  assert.ok(m1.structuralProbeCount >= 12);
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  assert.equal(verifyM516Manifest(m1).accepted, true);
  assert.equal(verifyM516Manifest({ ...m1, allStructuralProbesRejected: false }).accepted, false);
  assert.equal(verifyM516Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");

  for (const rel of M516_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M516 PASS: architecture genome A_n " + g.genomeId);
  console.log("  structural probes rejected " + m1.structuralRejectionCount + "/" + m1.structuralProbeCount);
  console.log("  genesisGenomeSha256=" + g.genomeSha256);
  console.log("  m516ManifestSha256=" + m1.m516ManifestSha256);
}

run();
