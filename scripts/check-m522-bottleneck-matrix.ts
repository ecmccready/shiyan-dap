/**
 * M522 verification suite: reference-envelope bottleneck sensitivity matrix.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM522BottleneckMatrixManifest,
  verifyM522BottleneckMatrixManifest,
  REFERENCE_ENVELOPE_IDS,
} from "../src/lib/virtual-silicon-foundry/m522-bottleneck-matrix";

const FILES = [
  "src/lib/virtual-silicon-foundry/m522-bottleneck-matrix.ts",
  "scripts/check-m522-bottleneck-matrix.ts",
];

function main(): void {
  const m = buildM522BottleneckMatrixManifest();
  const v = verifyM522BottleneckMatrixManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));
  assert.equal(m.classCount, 4);
  assert.equal(m.rows.length, 4);
  assert.deepEqual(m.envelopes.map((e) => e.envelopeId), [...REFERENCE_ENVELOPE_IDS]);
  assert.equal(m.liveHardwareMeasured, false);
  assert.equal(m.referenceEnvelopeMode, "REFERENCE_ENVELOPE_SIMULATION_ONLY");
  assert.equal(m.allSharesNormalized, true);
  assert.equal(m.allShiftsDimensionless, true);
  for (const e of m.envelopes) {
    assert.equal(e.liveHardwareMeasured, false);
    assert.equal(e.vendorSpecification, false);
    assert.equal(e.containsHardwarePerformanceNumbers, false);
  }
  for (const r of m.rows) {
    assert.equal(r.cells.length, 5);
    assert.equal(r.liveHardwareMeasured, false);
    const shiftSum = r.cells.reduce((a, c) => a + c.dimensionlessShiftRackMinusSingleNode, 0);
    assert.ok(Math.abs(shiftSum) <= 1e-9, "shifts sum to zero: " + r.classId + " " + shiftSum);
  }
  assert.equal(m.honesty.canOverrideCpuGate, false);
  assert.equal(m.honesty.physicalChipStatus, "NOT_ESTABLISHED");

  const m2 = buildM522BottleneckMatrixManifest();
  assert.equal(m.m522BottleneckMatrixManifestSha256, m2.m522BottleneckMatrixManifestSha256, "deterministic");

  assert.equal(verifyM522BottleneckMatrixManifest({ ...m, liveHardwareMeasured: true }).accepted, false);
  assert.equal(
    verifyM522BottleneckMatrixManifest({ ...m, honesty: { ...m.honesty, physicalChipStatus: "ESTABLISHED" } }).accepted,
    false,
  );
  assert.equal(verifyM522BottleneckMatrixManifest(undefined).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const hardwareNumber = /\b\d+(\.\d+)?\s*(TFLOPS|PFLOPS|TB\/s|GB\/s|GB HBM)\b/i;
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    assert.equal(hardwareNumber.test(t), false, "fabricated hardware number in " + rel);
  }

  console.log("M522 PASS: reference-envelope bottleneck sensitivity matrix");
  for (const r of m.rows) {
    console.log(
      "  " + r.classId + " singleDominant=" + r.singleNode.dominantTerm + " rackDominant=" + r.rackScale.dominantTerm +
        " largestShift=" + r.largestAbsoluteShiftTerm + ":" + r.largestAbsoluteShift +
        " shifts=" + r.cells.map((c) => c.term + ":" + c.dimensionlessShiftRackMinusSingleNode).join(","),
    );
  }
  console.log("  manifestSha256=" + m.m522BottleneckMatrixManifestSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
