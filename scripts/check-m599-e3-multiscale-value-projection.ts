/**
 * M599 verification suite: multiscale five-term Value projection (SIMULATION_ONLY) with Black Energy conservation.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { M599_NEW_FILES, buildM599Manifest, verifyM599Manifest } from "../src/lib/material-z-e3/m599-e3-multiscale-value-projection";

function main(): void {
  const started = Date.now();
  const m = buildM599Manifest();
  const v = verifyM599Manifest(m);
  assert.equal(v.accepted, true, "manifest verifies: " + v.rejectionCodes.join(","));
  assert.equal(buildM599Manifest().m599ManifestSha256, m.m599ManifestSha256, "deterministic");
  assert.equal(m.projectionStatus, "E3_MULTISCALE_VALUE_PROJECTION_VERIFIED_SIMULATION_ONLY");
  assert.equal(m.mode, "SIMULATION_ONLY");
  assert.equal(m.evidenceOnly, true);
  assert.equal(m.canOverrideCpuGate, false);
  assert.equal(m.liveHardwareMeasured, false);
  assert.equal(m.upstreamVerified, true);
  assert.equal(m.classCount, 4);
  assert.equal(m.allFiveTermConserved, true);
  assert.equal(m.allSharesNormalized, true);
  assert.equal(m.etaBoundMonotoneAcrossScales, true);
  assert.equal(m.meanEtaBoundMonotone, true);
  assert.equal(m.referenceEnvelopesDimensionless, true);
  assert.ok(m.referenceEnvelopeIds.includes("B200_CLASS_SINGLE_NODE_REF"));
  assert.ok(m.referenceEnvelopeIds.includes("GB300_NVL72_CLASS_RACK_REF"));
  assert.equal(m.freeLunchProbeCount, 12);
  assert.equal(m.freeLunchRejectedCount, 12);
  assert.equal(m.legitimateControlAdmitted, true);

  assert.equal(verifyM599Manifest({ ...m, mode: "CPU_LIVE" }).accepted, false, "SIMULATION_ONLY swapped to CPU_LIVE rejected");
  assert.equal(verifyM599Manifest({ ...m, canOverrideCpuGate: true }).accepted, false);
  assert.equal(verifyM599Manifest({ ...m, liveHardwareMeasured: true }).accepted, false);
  assert.equal(verifyM599Manifest({ ...m, honesty: { ...m.honesty, acquisitionGate: "OPEN" } }).accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M599_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M599 PASS: E3 multiscale five-term Value projection " + m.projectionStatus);
  for (const p of m.projections) {
    console.log("  " + p.classId + " etaBound " + p.etaBoundPath.map((x) => x.toFixed(6)).join(" -> ") + " monotone=" + p.etaBoundMonotoneAcrossScales + " envelopes=" + p.envelopes.map((e) => e.envelopeId + "@" + e.referenceScale).join(","));
    for (const s of p.scales) console.log("    " + s.scale + " value=" + s.value + " total=" + s.totalDenominatorCost + " fiveTermSum=" + s.fiveTermSum + " conserved=" + s.fiveTermConserved + " shares C/M/N/K/O=" + [s.shares.compute, s.shares.memory, s.shares.network, s.shares.coordination, s.shares.overhead].map((x) => x.toFixed(4)).join("/"));
  }
  console.log("  meanEtaBound " + m.meanEtaBoundByScale.map((x) => x.scale + "=" + x.meanEtaBound).join(" "));
  for (const p of m.freeLunchProbes) console.log("  " + p.probeId + " " + p.deltaId + " rejected=" + p.rejected + " codes=" + p.rejectionCodes.join(","));
  console.log("  freeLunchRejected=" + m.freeLunchRejectedCount + "/" + m.freeLunchProbeCount);
  console.log("  m599ManifestSha256=" + m.m599ManifestSha256);
  console.log("  elapsedMs=" + (Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
