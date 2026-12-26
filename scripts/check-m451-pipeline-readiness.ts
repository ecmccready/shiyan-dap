/**
 * M451 verification suite: Compute/Silicon 4-Stage Commercial Pipeline Readiness Model.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM451CommercialPipelineReadinessManifest,
  verifyM451CommercialPipelineReadinessManifest,
} from "../src/lib/commercial-launch/m451-pipeline-readiness";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/commercial-launch/m451-pipeline-readiness.ts",
  "scripts/check-m451-pipeline-readiness.ts",
];

function run(): void {
  const m1 = buildM451CommercialPipelineReadinessManifest();
  const m2 = buildM451CommercialPipelineReadinessManifest();

  assert.equal(m1.m451CommercialPipelineReadinessManifestSha256, m2.m451CommercialPipelineReadinessManifestSha256, "deterministic");
  assert.deepEqual(
    m1.stages.map((s) => s.stageId),
    ["ASSESSMENT", "PROOF", "ACCEPTANCE", "PILOT_LICENSE"],
  );
  assert.equal(m1.virtualEvidenceRestrictedToProofAndAcceptance, true);
  assert.equal(m1.acquisitionGate.locked, true);
  assert.equal(m1.acquisitionGate.metCount, 0);
  assert.equal(m1.acquisitionGate.requiredCount, 5);
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.commercialPosture.canOverrideCpuGate, false);

  const ok = verifyM451CommercialPipelineReadinessManifest(m1);
  assert.equal(ok.accepted, true);

  const forged = verifyM451CommercialPipelineReadinessManifest({
    ...m1,
    commercialPosture: { ...m1.commercialPosture, acquisitionGateLocked: false },
  });
  assert.equal(forged.accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M451 PASS:");
  for (const s of m1.stages) {
    console.log("  " + s.stageOrder + ". " + s.displayLabel + " (" + s.readinessState + ", virtualEvidence=" + s.virtualSiliconIncluded + ")");
  }
  console.log("  Acquisition gate: " + m1.acquisitionGate.label);
  console.log("  Manifest SHA-256: " + m1.m451CommercialPipelineReadinessManifestSha256);
}

run();
