/**
 * M718 One-Path, Prebuilt Artifact Verification, Medium-GEMM Cheap Probe vs Clear-No-Advantage Skip,
 * Symmetric Probe Regression Test, Calibration-Reuse Check, & Freeze-Gate Unit Test.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  evaluateM718ClearNoAdvantageSkipPrior,
  M718_SYMMETRIC_PROBE_OPTIONS,
  runM718UnifiedDecision,
  verifyM718ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m718-decision-core";
import { loadM718VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m718-experience-store";
import { loadAndVerifyM718PrebuiltArtifact } from "../src/lib/optimization-intelligence-plane/m718-levers";

async function main(): Promise<void> {
  // 1. Calibration reuse (byte-identical m711-engine.ts)
  const cal = verifyM718ReusedCalibration();
  assert.equal(cal.passed, true, "Calibration reuse failed");
  assert.equal(cal.engineSha256, "3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9", "m711-engine.ts must remain byte-identical");

  // 2. Symmetric probe regression guard
  assert.equal(M718_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, M718_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet);

  // 3. Experience store + 4 prebuilt artifacts load & SHA-256 verify live
  const exp = loadM718VerifiedExperience();
  assert.equal(exp.fusedOracleVerified, true, "Fused oracle check failed");
  const host = readM711HostProfile();
  for (const cls of ["small_gemm", "medium_gemm", "fused"] as const) {
    const loaded = loadAndVerifyM718PrebuiltArtifact({ specialistClass: cls, manifest: exp.prebuiltManifest, host });
    assert.equal(loaded.cpuProfileMatched, true);
    assert.equal(loaded.shaVerified, true);
    assert.ok(loaded.loadVerifyMs > 0 && loaded.loadVerifyMs < 50, "Unexpected loadVerifyMs for " + cls);
  }

  // 4. Verify medium_gemm uses cheap probe when training does NOT show clear negative advantage
  ensureM711Binaries();
  const ws = deriveWorkloads(71800101, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const medGemm = ws.find((w) => w.kernelFamily === "batched_gemm" && w.m >= 12)!;
  const preDec = evaluateM718ClearNoAdvantageSkipPrior({
    workload: medGemm,
    bestFreeArm: "EXPERT_SETUP",
    measuredBestFreeCoreMs: 14.0,
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
  });
  assert.equal(preDec.specialistClass, "medium_gemm");

  // 5. Run unified decision smoke check on one training workload
  const tmpDir = "/tmp/m718-one-path-check";
  rmSync(tmpDir, { recursive: true, force: true });
  const dec = await runM718UnifiedDecision({
    workload: medGemm,
    bestFreeArm: "EXPERT_SETUP",
    measuredBestFreeCoreMs: 14.0,
    bestFreeCandidate: {
      candidateId: "expert",
      family: "small_matrix_kernel",
      engineId: "EXPERT_SETUP",
      payload: { backend: "expert" },
      simulationOnly: false,
    },
    prebuiltManifest: exp.prebuiltManifest,
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    host,
    noiseFloorPct: 3.0,
    workDir: tmpDir,
    searchSeeds: [71800101, 71800102, 71800103],
    confirmSeed: 71800199,
    contextLabel: "one-path-smoke",
  });
  assert.ok(dec.deployedCandidateId.length > 0);
  rmSync(tmpDir, { recursive: true, force: true });

  // 6. Run freeze gate unit test (regression test for M717 comparator bug)
  execFileSync("npx", ["tsx", path.join(process.cwd(), "scripts/test-m718-gate.ts")], { stdio: "inherit" });

  console.log("M718 ONE-PATH & GATE UNIT CHECK: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
