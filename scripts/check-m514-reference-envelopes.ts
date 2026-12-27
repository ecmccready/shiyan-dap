/**
 * M514 verification suite: Blackwell Reference Architecture Envelopes (abstract, SIMULATION_ONLY).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M514_ENVELOPE_DISCLAIMER,
  M514_ENVELOPE_TAG,
  VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M514,
  buildM514ReferenceEnvelopesManifest,
  buildM514ReferenceEnvelopesManifestUncached,
  verifyM514ReferenceEnvelopesManifest,
} from "../src/lib/virtual-silicon-foundry/m514-reference-envelopes";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM514ReferenceEnvelopesManifest();
  const m2 = buildM514ReferenceEnvelopesManifestUncached();
  assert.equal(m1.m514ReferenceEnvelopesManifestSha256, m2.m514ReferenceEnvelopesManifestSha256, "deterministic");
  assert.equal(m1.envelopeCount, 2);
  assert.equal(m1.envelopes[0].envelopeId, "B200_CLASS_SINGLE_NODE_REF");
  assert.equal(m1.envelopes[1].envelopeId, "GB300_NVL72_CLASS_RACK_REF");
  assert.equal(m1.envelopes[0].referenceScale, "CLUSTER");
  assert.equal(m1.envelopes[1].referenceScale, "GLOBAL");
  for (const e of m1.envelopes) {
    assert.equal(e.envelopeTag, M514_ENVELOPE_TAG);
    assert.equal(e.disclaimer, M514_ENVELOPE_DISCLAIMER);
    assert.equal(e.liveHardwareMeasured, false);
    assert.equal(e.canOverrideCpuGate, false);
    assert.equal(e.fabricatedHardwareNumbers, false);
    assert.equal(e.classRatios.length, 4);
  }
  assert.equal(m1.upstreamEvidenceVerified, true);
  assert.equal(m1.allRatiosDimensionlessAndFinite, true);
  assert.equal(m1.rackContentionExceedsSingleNode, true);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");

  const ok = verifyM514ReferenceEnvelopesManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest accepted: " + ok.rejectionCodes.join(","));

  const [node, rack] = m1.envelopes;
  const probes: ReadonlyArray<readonly [string, unknown]> = [
    ["not object", null],
    ["live hardware measured", { ...m1, liveHardwareMeasured: true }],
    ["envelope live hardware", { ...m1, envelopes: [{ ...node, liveHardwareMeasured: true }, rack] }],
    ["cpu gate override", { ...m1, canOverrideCpuGate: true }],
    ["disclaimer removed", { ...m1, envelopes: [node, { ...rack, disclaimer: "" }] }],
    ["tag changed", { ...m1, envelopeTag: "LIVE_HARDWARE" }],
    ["fabricated numbers flag", { ...m1, envelopes: [{ ...node, fabricatedHardwareNumbers: true }, rack] }],
    ["absolute hardware figure", { ...m1, envelopes: [{ ...node, flops: 1 }, rack] }],
    ["bandwidth figure", { ...m1, hbmBandwidth: 1 }],
    ["units changed", { ...m1, envelopes: [{ ...node, classRatios: [{ ...node.classRatios[0], units: "TFLOPS" }, ...node.classRatios.slice(1)] }, rack] }],
    ["gpu claimed", { ...m1, honesty: { ...m1.honesty, gpuTpuStatus: "AVAILABLE" } }],
    ["digest tamper", { ...m1, m514ReferenceEnvelopesManifestSha256: "0".repeat(64) }],
  ];
  let rejected = 0;
  for (const [label, p] of probes) {
    assert.equal(verifyM514ReferenceEnvelopesManifest(p).accepted, false, "probe rejected: " + label);
    rejected += 1;
  }

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  const protectedRe = new RegExp("/r" + "oe|misdia" + "gnos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M514) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(protectedRe.test(rel), false, "protected path " + rel);
  }

  console.log("M514 PASS:");
  for (const e of m1.envelopes) {
    console.log(
      "  " +
        e.envelopeId +
        " (" +
        e.referenceScale +
        "): computeToMemory=" +
        e.meanComputeToMemoryRatio.toFixed(4) +
        " kvCachePressure=" +
        e.meanKvCachePressureIndex.toFixed(4) +
        " fabricContention=" +
        e.meanCollectiveFabricContentionIndex.toFixed(4) +
        " coordOverheadShare=" +
        e.meanCoordinationOverheadShare.toFixed(4),
    );
  }
  console.log("  tamper probes rejected: " + rejected + "/" + probes.length);
  console.log("  Manifest SHA-256: " + m1.m514ReferenceEnvelopesManifestSha256);
}

run();
