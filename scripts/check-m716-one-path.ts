/**
 * M716 One-Path, Lazy Per-Class Compile Cache Billing, Best-Free-Aware Skip Prior,
 * Symmetric-Probe Regression Test, Fused Byte-Parity Test, & Calibration-Reuse Integrity Check.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { expertCandidate } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { deriveWorkloads, searchSeedsFor } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import {
  evaluateM716BestFreeSkipPrior,
  M716_SYMMETRIC_PROBE_OPTIONS,
  runM716SymmetricPairedSearchProbe,
  runM716UnifiedDecision,
  verifyM716ReusedCalibration,
} from "../src/lib/optimization-intelligence-plane/m716-decision-core";
import { loadM716VerifiedExperience } from "../src/lib/optimization-intelligence-plane/m716-experience-store";
import { M716WithinRunCompileCache } from "../src/lib/optimization-intelligence-plane/m716-levers";
import { M716_PRE_PROBE_SKIP } from "../src/lib/optimization-intelligence-plane/m716-protocol";

async function main(): Promise<void> {
  const baseBins = ensureM711Binaries();
  const host = readM711HostProfile();

  // 1) Byte-identical m711-engine.ts & calibration reuse
  const cal = verifyM716ReusedCalibration();
  assert.equal(cal.passed, true);
  console.log(
    "PASS [m711-engine.ts byte-identical SHA-256 & M711 calibration reused: " +
      cal.falseWins + "/" + cal.totalChecks + " (" + cal.falseWinRatePct + "%), SHIYAN=" +
      cal.shiyanFalseWins + "/" + cal.shiyanChecks + "]",
  );

  // 2) Experience receipt & LOSO validation integrity
  const exp = loadM716VerifiedExperience();
  assert.equal(exp.extraBilledArchiveCostMs, 0);
  assert.ok(exp.discardedVariants.length >= 8, "Expected >=8 discarded gemm variants recorded");
  assert.equal(exp.losoValidation.folds, 8);
  console.log(
    "PASS [M716 experience verified: admitted small=" + exp.admittedSpecialists.small_gemm.variantId +
      ", medium=" + exp.admittedSpecialists.medium_gemm.variantId +
      ", discarded=" + exp.discardedVariants.length +
      ", LOSO gemm MAE=" + exp.losoValidation.gemmMaePct + "%]",
  );

  // 3) Symmetric probe regression test
  assert.equal(M716_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet, M716_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet);
  const ws = deriveWorkloads(71600101, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const smallGemm = ws.find((w) => w.kernelFamily === "batched_gemm" && w.m <= 10)!;
  const fusedW = ws.find((w) => w.kernelFamily === "fused_gemm_bias_relu")!;

  const tmpDir = "/tmp/m716-one-path-check";
  rmSync(tmpDir, { recursive: true, force: true });
  const cache = new M716WithinRunCompileCache(tmpDir);

  // 4) Lazy per-class compile: cold miss bills > 0ms, cache hit bills 0ms, fused parity bit-exact
  const f1 = cache.ensureCompiled("fused", exp.admittedSpecialists, host);
  assert.equal(f1.cacheHit, false);
  assert.ok(f1.billedCompileMs > 10, "Cold miss must bill live compile+link ms");
  const f2 = cache.ensureCompiled("fused", exp.admittedSpecialists, host);
  assert.equal(f2.cacheHit, true);
  assert.equal(f2.billedCompileMs, 0, "Within-run cache hit must bill 0ms");

  const p711 = path.join(tmpDir, "p711.bin");
  const p716 = path.join(tmpDir, "p716.bin");
  execFileSync(baseBins.shiyan, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", String(fusedW.m), String(fusedW.n), String(fusedW.k), String(fusedW.batchCount), String(fusedW.inputSeed), "1", p711], { stdio: "pipe" });
  execFileSync(f1.binaryPath, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", String(fusedW.m), String(fusedW.n), String(fusedW.k), String(fusedW.batchCount), String(fusedW.inputSeed), "1", p716], { stdio: "pipe" });
  assert.equal(readFileSync(p711).equals(readFileSync(p716)), true, "Fused output must be bit-exact with M711");
  console.log("PASS [Lazy per-class compile cold-miss=" + f1.billedCompileMs + "ms, cache-hit=0ms, fused byte-exact with M711]");

  // 5) Best-free-aware skip prior unit test: fast best-free triggers PRE_PROBE_SKIP at <=5ms with 0ms compile!
  const skipCheck = evaluateM716BestFreeSkipPrior({
    workload: smallGemm,
    bestFreeArm: "LIBXSMM_OR_OPENBLAS",
    measuredBestFreeCoreMs: 8.0, // Already faster than Shiyan -> MUST skip!
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    aaNoiseFloorPct: 4.0,
  });
  assert.equal(skipCheck.shouldSkipPreProbe, true, "Fast best-free arm must trigger PRE_PROBE_SKIP");
  assert.ok(skipCheck.routingOverheadCoreMs <= M716_PRE_PROBE_SKIP.maxSkipOverheadCoreMs);

  const skipRun = await runM716UnifiedDecision({
    workload: smallGemm,
    bestFreeArm: "LIBXSMM_OR_OPENBLAS",
    measuredBestFreeCoreMs: 8.0,
    bestFreeCandidate: expertCandidate(smallGemm),
    admittedSpecialists: exp.admittedSpecialists,
    priors: exp.bestFreeSkipPriors,
    preProbeRoutingCoreMs: exp.preProbeRoutingCoreMs,
    compileCache: cache,
    host,
    noiseFloorPct: 4.0,
    workDir: path.join(tmpDir, "skip-run"),
    searchSeeds: searchSeedsFor(71600101, 0, 2),
    confirmSeed: 71600101 + 99,
    contextLabel: "one-path-skip-test",
  });
  assert.equal(skipRun.action, "PRE_PROBE_SKIP");
  assert.equal(skipRun.billedCompileCoreMs, 0);
  assert.equal(cache.has("small_gemm"), false, "Skipped class must NOT be compiled!");
  assert.ok(skipRun.totalOneTimeCoreMs <= M716_PRE_PROBE_SKIP.maxSkipOverheadCoreMs);
  console.log("PASS [Best-free-aware PRE_PROBE_SKIP fires at " + skipRun.totalOneTimeCoreMs + "ms <= 5ms, 0ms compile]");

  // 6) Symmetric probe runtime check
  const g1 = cache.ensureCompiled("small_gemm", exp.admittedSpecialists, host);
  const probe = await runM716SymmetricPairedSearchProbe({
    workload: smallGemm,
    candidate: {
      candidateId: g1.variantId,
      family: "small_matrix_kernel",
      engineId: "PRIOR",
      payload: { backend: g1.variantId, binaryPath: g1.binaryPath, leanBinaryNoOpenBlas: true },
      simulationOnly: false,
    },
    bestFreeCandidate: expertCandidate(smallGemm),
    workDir: path.join(tmpDir, "sym-probe"),
    pairSeed: 71600101,
  });
  assert.equal(probe.waitForQuietUsed[0], probe.waitForQuietUsed[1]);
  assert.equal(probe.pairedSearchSample.answerPassed, true);
  console.log("PASS [Symmetric paired probe waitForQuiet=" + JSON.stringify(probe.waitForQuietUsed) + ", answerPassed=true]");

  rmSync(tmpDir, { recursive: true, force: true });
  console.log("M716 ONE-PATH CHECKS: ALL PASSED");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
