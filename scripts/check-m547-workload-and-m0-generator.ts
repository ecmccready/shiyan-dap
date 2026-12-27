/**
 * M547 verification suite: deterministic 4-class workload generator and baseline machine M_0 genome.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM0Genome,
  buildM547Manifest,
  buildM547ManifestUncached,
  M547_NEW_FILES,
  SMP_CLASS_IDS,
  verifyM547Manifest,
  verifyMachineGenome,
} from "../src/lib/successor-machine-proof/m547-workload-and-m0-generator";

function main(): void {
  const started = Date.now();
  const m = buildM547ManifestUncached();
  const m2 = buildM547Manifest();
  assert.equal(m.m547ManifestSha256, m2.m547ManifestSha256, "deterministic manifest");
  assert.equal(verifyM547Manifest(m).accepted, true, "manifest verifies: " + verifyM547Manifest(m).rejectionCodes.join(","));
  assert.equal(m.classCount, 4);
  assert.deepEqual(m.classes.map((c) => c.classId), [...SMP_CLASS_IDS]);
  assert.equal(m.allCatalogStrategiesOracleExact, true, "every catalog strategy is SHA-256 exact against the independent oracle");
  const g = buildM0Genome();
  assert.equal(g.machineSha256, m.m0IdentitySha256);
  assert.equal(verifyMachineGenome(g).ok, true);
  assert.equal(verifyMachineGenome({ ...g, strategies: { ...g.strategies, "matrix-mult": "mm-ikj-row" } }).ok, false, "mutated genome rejected");
  assert.equal(verifyM547Manifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } }).accepted, false, "honesty tamper rejected");
  assert.equal(verifyM547Manifest({ ...m, honesty: { ...m.honesty, gpuTpuStatus: "AVAILABLE" } }).accepted, false, "GPU claim rejected");
  assert.equal(verifyM547Manifest(null).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M547_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M547 PASS: deterministic 4-class workload generator and baseline machine M_0");
  console.log("  M_0 identity " + m.m0Genome.machineId + " sha256=" + m.m0IdentitySha256);
  for (const c of m.classes) {
    console.log(
      "  " + c.classId + " [" + c.workload.shape + "] input=" + c.workload.inputSha256.slice(0, 12) +
        " M0=" + c.m0Strategy + " oracle=" + c.oracleSha256.slice(0, 12) +
        " catalogExact=" + c.catalogExactness.filter((x) => x.oracleExact).length + "/" + c.catalogExactness.length,
    );
  }
  console.log("  m547ManifestSha256=" + m.m547ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
