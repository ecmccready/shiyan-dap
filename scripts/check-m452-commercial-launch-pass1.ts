/**
 * M452 verification suite: Commercial Launch Pass 1 Integrity & Honesty Gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM452CommercialLaunchPass1GateManifest,
  verifyM452CommercialLaunchPass1GateManifest,
} from "../src/lib/commercial-launch/m452-pass1-gate";

const ROOT = process.cwd();
const PASS1_FILES = [
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
  "src/lib/commercial-launch/m448-cross-plane-lineage.ts",
  "src/lib/commercial-launch/m449-ood-generalization.ts",
  "src/lib/commercial-launch/m450-value-position.ts",
  "src/lib/commercial-launch/m451-pipeline-readiness.ts",
  "src/lib/commercial-launch/m452-pass1-gate.ts",
  "scripts/check-m448-cross-plane-lineage.ts",
  "scripts/check-m449-ood-generalization.ts",
  "scripts/check-m450-value-position.ts",
  "scripts/check-m451-pipeline-readiness.ts",
  "scripts/check-m452-commercial-launch-pass1.ts",
];

async function run(): Promise<void> {
  const m1 = await buildM452CommercialLaunchPass1GateManifest();
  const m2 = await buildM452CommercialLaunchPass1GateManifest();

  assert.equal(m1.m452Pass1GateManifestSha256, m2.m452Pass1GateManifestSha256, "deterministic across runs");
  assert.equal(m1.verdict, "PASS1_GATE_PASSED_FAIL_CLOSED");
  assert.equal(m1.passedCheckCount, m1.totalCheckCount);
  assert.equal(m1.allTamperProbesRejected, true);
  assert.equal(m1.tamperProbesRejectedCount, 4);

  const ok = await verifyM452CommercialLaunchPass1GateManifest(m1);
  assert.equal(ok.accepted, true);

  const forged = await verifyM452CommercialLaunchPass1GateManifest({ ...m1, verdict: "PASS1_GATE_FAILED" });
  assert.equal(forged.accepted, false);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  const protectedPathRe = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of PASS1_FILES) {
    assert.equal(protectedPathRe.test(rel), false, "protected path pattern in " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M452 PASS (" + m1.verdict + "):");
  for (const c of m1.checks) {
    console.log("  [" + (c.passed ? "PASS" : "FAIL") + "] " + c.checkId + ": " + c.detail);
  }
  console.log("  Tamper probes rejected: " + m1.tamperProbesRejectedCount + "/" + m1.tamperProbes.length);
  console.log("  Canonical M440 root: " + m1.manifestAnchors.canonicalM440MerkleRootSha256);
  console.log("  Pass 1 Gate SHA-256: " + m1.m452Pass1GateManifestSha256);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
