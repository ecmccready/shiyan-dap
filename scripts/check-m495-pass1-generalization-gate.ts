/**
 * M495 verification suite: Fail-Closed Pass 1 Generalization & Honesty Verification Gate.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M495_CONTRACT,
  runM495Pass1GeneralizationGate,
  verifyM495Pass1GateManifest,
} from "../src/lib/production-launch/m495-pass1-generalization-gate";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/production-launch/m491-log-tail-extrapolator.ts",
  "src/lib/production-launch/m492-ood-extrapolation-benchmark.ts",
  "src/lib/production-launch/m493-noisy-cpu-stress.ts",
  "src/lib/production-launch/m494-confidence-gated-selector.ts",
  "src/lib/production-launch/m495-pass1-generalization-gate.ts",
  "scripts/check-m491-log-tail-extrapolator.ts",
  "scripts/check-m492-ood-extrapolation-benchmark.ts",
  "scripts/check-m493-noisy-cpu-stress.ts",
  "scripts/check-m494-confidence-gated-selector.ts",
  "scripts/check-m495-pass1-generalization-gate.ts",
];

function run(): void {
  const m1 = runM495Pass1GeneralizationGate();
  const m2 = runM495Pass1GeneralizationGate();
  assert.equal(m1.contract, M495_CONTRACT);
  assert.equal(m1.m495Pass1GateManifestSha256, m2.m495Pass1GateManifestSha256, "deterministic across runs");
  for (const c of m1.gateChecks) assert.equal(c.passed, true, "gate check " + c.checkId + " " + c.description);
  assert.equal(m1.controlProbeAccepted, true, "untampered control accepted");
  assert.equal(m1.allAdversarialProbesRejected, true, "all adversarial probes rejected: " + m1.adversarialProbes.filter((p) => !p.rejectedFailClosed).map((p) => p.probeId).join(","));
  assert.equal(m1.gateVerdict, "PASS_FAIL_CLOSED");
  assert.equal(verifyM495Pass1GateManifest(m1).accepted, true);
  assert.equal(verifyM495Pass1GateManifest({ ...m1, gateVerdict: "FAIL" }).accepted, false, "tamper rejected");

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
    const protectedPath = new RegExp("r" + "oe|mis" + "diag" + "nos|global-" + "snapshot|/glob" + "al/", "i");
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m1.milestone,
        manifestSha256: m1.m495Pass1GateManifestSha256,
        gateVerdict: m1.gateVerdict,
        gateChecks: m1.gateChecks.map((c) => c.checkId + ":" + (c.passed ? "PASS" : "FAIL")),
        oodVerdicts: m1.oodVerdicts,
        noisyCpuVerdicts: m1.noisyCpuVerdicts,
        adversarialRejected: m1.adversarialRejectedCount + "/" + m1.adversarialProbeCount,
        controlProbeAccepted: m1.controlProbeAccepted,
      },
      null,
      2,
    ),
  );
}

run();
