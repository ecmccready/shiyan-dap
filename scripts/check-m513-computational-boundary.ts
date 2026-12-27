/**
 * M513 verification suite: Black Energy & Planck-Inspired Computational Boundary Model.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M513_MODEL_TAG,
  VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M513,
  buildM513ComputationalBoundaryManifest,
  buildM513ComputationalBoundaryManifestUncached,
  verifyM513ComputationalBoundaryManifest,
} from "../src/lib/virtual-silicon-foundry/m513-computational-boundary";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM513ComputationalBoundaryManifest();
  const m2 = buildM513ComputationalBoundaryManifestUncached();
  assert.equal(m1.m513ComputationalBoundaryManifestSha256, m2.m513ComputationalBoundaryManifestSha256, "deterministic");
  assert.equal(m1.modelTag, M513_MODEL_TAG);
  assert.equal(m1.recordCount, 12);
  assert.equal(m1.upstreamEvidenceVerified, true);
  assert.equal(m1.allEtaWithinOpenClosedUnitInterval, true);
  assert.equal(m1.allResidualsStrictlyPositive, true);
  assert.equal(m1.physicalQuantumClaim, false);
  assert.equal(m1.canOverrideCpuGate, false);
  assert.equal(m1.honesty.physicalBoardStatus, "needs real board");
  for (const r of m1.records) {
    assert.ok(r.etaBound > 0 && r.etaBound <= 1, "etaBound in (0,1] " + r.recordId);
    assert.ok(r.blackEnergyResidual > 0, "residual positive " + r.recordId);
  }

  const ok = verifyM513ComputationalBoundaryManifest(m1);
  assert.equal(ok.accepted, true, "valid manifest accepted: " + ok.rejectionCodes.join(","));

  const first = m1.records[0];
  const withRecord = (patch: Record<string, unknown>): unknown => ({ ...m1, records: [{ ...first, ...patch }, ...m1.records.slice(1)] });
  const probes: ReadonlyArray<readonly [string, unknown]> = [
    ["not object", "x"],
    ["eta above 1", withRecord({ etaBound: 1.2 })],
    ["eta zero", withRecord({ etaBound: 0 })],
    ["eta negative", withRecord({ etaBound: -0.1 })],
    ["residual zero", withRecord({ blackEnergyResidual: 0 })],
    ["quantum claim", { ...m1, physicalQuantumClaim: true }],
    ["model tag changed", { ...m1, modelTag: "PHYSICAL_MEASUREMENT" }],
    ["disclaimer removed", { ...m1, modelDisclaimer: "" }],
    ["cpu gate override", { ...m1, canOverrideCpuGate: true }],
    ["anchor tamper", { ...m1, sourceM512ManifestSha256: "a".repeat(64) }],
    ["digest tamper", { ...m1, m513ComputationalBoundaryManifestSha256: "0".repeat(64) }],
    ["conservation broken", withRecord({ reducibleCost: first.reducibleCost + 1 })],
  ];
  let rejected = 0;
  for (const [label, p] of probes) {
    assert.equal(verifyM513ComputationalBoundaryManifest(p).accepted, false, "probe rejected: " + label);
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
  for (const rel of VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M513) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
    assert.equal(protectedRe.test(rel), false, "protected path " + rel);
  }

  console.log("M513 PASS:");
  for (const a of m1.scaleAggregates) {
    console.log("  " + a.scale + ": meanEtaBound=" + a.meanEtaBound.toFixed(6) + " meanBlackEnergyResidualShare=" + a.meanBlackEnergyResidualShare.toFixed(6));
  }
  console.log("  residualShareNonDecreasingWithScale=" + m1.residualShareNonDecreasingWithScale);
  console.log("  etaBound range: " + m1.minEtaBound + " .. " + m1.maxEtaBound);
  console.log("  tamper probes rejected: " + rejected + "/" + probes.length);
  console.log("  Manifest SHA-256: " + m1.m513ComputationalBoundaryManifestSha256);
}

run();
