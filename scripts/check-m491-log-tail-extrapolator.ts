/**
 * M491 verification suite: Physics-Bounded Log-Log Asymptotic Tail Estimator & Regime Uncertainty Envelope.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M491_CONTRACT,
  runM491LogTailExtrapolator,
  verifyM491LogTailManifest,
} from "../src/lib/production-launch/m491-log-tail-extrapolator";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/production-launch/m491-log-tail-extrapolator.ts",
  "scripts/check-m491-log-tail-extrapolator.ts",
];

function run(): void {
  const m1 = runM491LogTailExtrapolator();
  const m2 = runM491LogTailExtrapolator();
  assert.equal(m1.contract, M491_CONTRACT);
  assert.equal(m1.m491LogTailManifestSha256, m2.m491LogTailManifestSha256, "deterministic across runs");
  assert.equal(m1.classTails.length, 4, "four Compute/Silicon workload classes");
  assert.equal(m1.allTailsContinuousAtBoundary, true, "tails continuous at training boundary");
  assert.equal(m1.interiorDrift.exactZeroInteriorDrift, true, "exact 0.0 interior drift");
  assert.equal(m1.allEnvelopesWidenMonotonically, true, "uncertainty widens monotonically beyond envelope");
  assert.equal(m1.allPredictionsStrictlyPositive, true, "strictly positive predictions");
  assert.equal(m1.honesty.modelMode, "SIMULATION_ONLY");
  assert.equal(m1.honesty.evidenceOnly, true);
  assert.equal(m1.honesty.canOverrideCpuGate, false);

  assert.equal(verifyM491LogTailManifest(m1).accepted, true);
  const tampered = verifyM491LogTailManifest({ ...m1, allTailsContinuousAtBoundary: false });
  assert.equal(tampered.accepted, false, "tampered manifest rejected");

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

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m1.milestone,
        manifestSha256: m1.m491LogTailManifestSha256,
        classTails: m1.classTails.map((c) => ({
          classId: c.classId,
          minSurface: c.minSurface,
          maxSurface: c.maxSurface,
          globalAlpha: c.globalLogLogFit.alpha,
          lowTailAlpha: c.lowTailAlpha,
          highTailAlpha: c.highTailAlpha,
          baseRelativeHalfWidth: c.baseRelativeHalfWidth,
        })),
        allTailsContinuousAtBoundary: m1.allTailsContinuousAtBoundary,
        interiorDrift: m1.interiorDrift,
        allEnvelopesWidenMonotonically: m1.allEnvelopesWidenMonotonically,
        allPredictionsStrictlyPositive: m1.allPredictionsStrictlyPositive,
      },
      null,
      2,
    ),
  );
}

run();
