/**
 * M449 verification suite: Out-of-Distribution Generalization & CPU-Jitter Stress Suite.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  runM449OodGeneralizationStressSuite,
  verifyM449OodGeneralizationManifest,
} from "../src/lib/commercial-launch/m449-ood-generalization";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/commercial-launch/m449-ood-generalization.ts",
  "scripts/check-m449-ood-generalization.ts",
];

function run(): void {
  const m1 = runM449OodGeneralizationStressSuite();
  const m2 = runM449OodGeneralizationStressSuite();

  assert.equal(m1.m449OodGeneralizationManifestSha256, m2.m449OodGeneralizationManifestSha256, "deterministic across runs");
  assert.equal(m1.regimes.length, 3);
  assert.equal(m1.totalProbeCount, 16 + 8 + 60);
  assert.equal(m1.honesty.modelMode, "SIMULATION_ONLY");
  assert.equal(m1.honesty.evidenceOnly, true);
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m1.learningEvidence.length, m1.notPromotedRegimes.length, "every NOT_PROMOTED regime has learning evidence");

  const ok = verifyM449OodGeneralizationManifest(m1);
  assert.equal(ok.accepted, true);

  const tampered = verifyM449OodGeneralizationManifest({ ...m1, promotedRegimes: ["EXTRAPOLATED_OUT_OF_RANGE", "SHIFTED_WORKLOAD_MIX", "BOUNDED_CPU_JITTER"] });
  assert.equal(tampered.accepted, false);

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

  console.log("M449 PASS (total probes: " + m1.totalProbeCount + "):");
  for (const r of m1.regimes) {
    console.log(
      "  " +
        r.regimeId +
        ": " +
        r.promotion +
        " | EL=" +
        r.equivalentLinearRmse.toFixed(4) +
        " vs Linear=" +
        r.pureLinearRmse.toFixed(4) +
        " vs GlobalNL=" +
        r.globalNonlinearRmse.toFixed(4) +
        " (wins " +
        r.probeWinCount +
        "/" +
        r.probeCount +
        ")",
    );
  }
  console.log(
    "  OVERALL: " +
      m1.overall.promotion +
      " | EL=" +
      m1.overall.equivalentLinearRmse.toFixed(4) +
      " vs Linear=" +
      m1.overall.pureLinearRmse.toFixed(4) +
      " vs GlobalNL=" +
      m1.overall.globalNonlinearRmse.toFixed(4),
  );
  console.log("  Promoted: " + m1.promotedRegimes.length + "/3 | Not Promoted: " + m1.notPromotedRegimes.length + "/3 | Learning entries: " + m1.learningEvidence.length);
  console.log("  Manifest SHA-256: " + m1.m449OodGeneralizationManifestSha256);
}

run();
