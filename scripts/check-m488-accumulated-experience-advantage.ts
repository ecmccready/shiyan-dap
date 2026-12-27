/**
 * M488 verification gate: accumulated-experience computable advantage proof.
 *
 * Re-runs the live CPU_LIVE A/B experiment, asserts fail-closed invariants,
 * and rejects tampered / overclaiming / uncounted-overhead artifacts.
 *
 * Reproduce:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m488-accumulated-experience-advantage.ts
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  AETHEL_ASSET_NEW_FILES_M488,
  M488_CONTRACT,
  M488_REPEATED_RUNS,
  M488_WORKLOADS,
  buildM488AccumulatedExperienceAdvantageProof,
  verifyFiveTermConservation,
  verifyM488ProofManifest,
} from "../src/lib/aethel-asset/m488-accumulated-experience-advantage";

const ROOT = path.resolve(__dirname, "..");

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "README.md",
  "LICENSE",
] as const;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}

function gitLines(args: string): string[] {
  return git(args)
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function ensureMergeBase(): string {
  try {
    git("rev-parse --verify origin/main");
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  }
  try {
    return git("merge-base origin/main HEAD").trim();
  } catch {
    execSync("git fetch --no-tags --unshallow origin || git fetch --no-tags --deepen=200 origin", {
      cwd: ROOT,
      stdio: "inherit",
    });
    return git("merge-base origin/main HEAD").trim();
  }
}

function main(): void {
  const started = Date.now();
  const proof = buildM488AccumulatedExperienceAdvantageProof(ROOT);

  assert.equal(proof.contract, M488_CONTRACT);
  assert.equal(proof.repeatedRuns, M488_REPEATED_RUNS);
  assert.equal(proof.runs.length, M488_REPEATED_RUNS);
  assert.equal(proof.workloadCount, M488_WORKLOADS.length);
  assert.equal(proof.allParity, true, "bit-exact parity required on every workload and run");
  assert.equal(proof.freshInstanceBoundaryVerified, true, "Arm B must reload experience in a fresh process");
  assert.equal(proof.allWinFamiliesRepeatable, true, "at least 3 distinct families must win on every repeated run");
  assert.equal(proof.allNonWinsBaselineRetained, true, "non-win workloads must retain baseline fail-closed");
  assert.equal(proof.winWorkloadCount >= 3, true, "at least three workloads must show accumulated-experience advantage");
  assert.equal(proof.nonWinWorkloadCount >= 1, true, "honest non-win baseline retention must be reported");
  assert.equal(proof.allNegativeControlsRejected, true, "negative controls must behave fail-closed");
  assert.equal(proof.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(proof.honesty.canOverrideCpuGate, false);
  assert.equal(proof.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(proof.preservedNonWinRegistry.length >= 13, true, "M480 non-win registry must be preserved");

  for (const run of proof.runs) {
    assert.equal(run.length, M488_WORKLOADS.length);
    for (const row of run) {
      assert.equal(row.armA.bitExactParity, true, row.workloadId + " Arm A parity");
      assert.equal(row.armB.bitExactParity, true, row.workloadId + " Arm B parity");
      assert.equal(row.armA.outputSha256, row.armB.outputSha256, row.workloadId + " A/B output parity");
      assert.equal(verifyFiveTermConservation(row.armA.fiveTerm), true, row.workloadId + " Arm A five-term conservation");
      assert.equal(verifyFiveTermConservation(row.armB.fiveTerm), true, row.workloadId + " Arm B five-term conservation");
      assert.equal(row.armB.experienceLoadedFromDisk, true);
      assert.equal(row.armB.overhead.fingerprintCpuMs >= 0, true);
      assert.equal(row.armB.overhead.lookupCpuMs >= 0, true);
      assert.equal(row.armB.overhead.selectionCpuMs >= 0, true);
      assert.equal(row.armB.overhead.verificationCpuMs >= 0, true);
      assert.equal(row.armA.overhead.verificationCpuMs >= 0, true);
      const charged =
        row.armB.overhead.inputGenerationCpuMs +
        row.armB.overhead.fingerprintCpuMs +
        row.armB.overhead.experienceReloadCpuMs +
        row.armB.overhead.lookupCpuMs +
        row.armB.overhead.selectionCpuMs +
        row.armB.overhead.executionCpuMs +
        row.armB.overhead.verificationCpuMs +
        row.armB.overhead.coordinationCpuMs;
      assert.equal(
        Math.abs(charged - row.armB.overhead.totalFullCostCpuMs) <= 1e-5,
        true,
        row.workloadId + " Arm B uncounted overhead",
      );
      if (row.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED") {
        assert.equal(row.armB.overhead.totalFullCostCpuMs < row.armA.overhead.totalFullCostCpuMs, true);
        assert.equal(row.armB.selectedStrategyId !== row.armA.selectedStrategyId, true);
        assert.equal(row.kernelRegression, false);
      } else {
        assert.equal(row.verdict, "BASELINE_RETAINED_FAIL_CLOSED", row.workloadId + " run " + String(row.runIndex));
        if (row.role === "HONEST_NON_WIN_CANDIDATE") {
          assert.equal(row.armB.selectedStrategyId, row.armA.selectedStrategyId);
        }
      }
    }
  }

  const verified = verifyM488ProofManifest(proof);
  assert.equal(verified.accepted, true, "proof manifest rejected: " + verified.rejectionCodes.join(","));

  const tampered = { ...proof, allParity: false };
  assert.equal(verifyM488ProofManifest(tampered).accepted, false, "tampered proof must be rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of AETHEL_ASSET_NEW_FILES_M488) {
    if (rel === ".github/workflows/ci.yml" || rel === "package.json") continue;
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) {
      assert.equal(re.test(text), false, "banned pattern " + String(re) + " in " + rel);
    }
  }

  const mergeBase = ensureMergeBase();
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = [
    ...gitLines("diff --name-only " + mergeBase),
    ...gitLines("ls-files --others --exclude-standard"),
  ].filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts");
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "frozen path touched: " + f);
    }
  }
  if (!regressionMode) {
    const unexpected = changed.filter((f) => !(AETHEL_ASSET_NEW_FILES_M488 as readonly string[]).includes(f));
    assert.deepEqual(unexpected, [], "unexpected changed files: " + unexpected.join(", "));
  }

  console.log("M488 PASS: accumulated-experience computable advantage proof");
  console.log("  reproduce: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m488-accumulated-experience-advantage.ts");
  console.log("  deterministicProofSha256=" + proof.deterministicProofSha256);
  console.log("  experienceArtifactSha256=" + proof.experienceArtifactSha256);
  console.log("  freshInstancePids=" + proof.armBPids.join(","));
  console.log("  winWorkloads=" + String(proof.winWorkloadCount) + " nonWinWorkloads=" + String(proof.nonWinWorkloadCount));
  console.log("  meanCalibrationErrorReduction=" + String(proof.meanCalibrationErrorReduction));
  console.log("  elapsedMs=" + String(Date.now() - started));
  console.log("");
  console.log(
    [
      "workloadId",
      "role",
      "verdict",
      "wins",
      "meanArmAFullCostMs",
      "meanArmBFullCostMs",
      "meanArmBOverheadMs",
      "meanNetCostReductionPct",
      "meanSpeedup",
      "meanCalibErrReduction",
      "parity",
      "consistent",
    ].join("\t"),
  );
  for (const w of proof.perWorkload) {
    console.log(
      [
        w.workloadId,
        w.role,
        w.verdict,
        String(w.winCount) + "/" + String(w.runs),
        w.meanArmAFullCostCpuMs.toFixed(4),
        w.meanArmBFullCostCpuMs.toFixed(4),
        w.meanArmBOverheadCpuMs.toFixed(4),
        w.meanNetCostReductionPct.toFixed(2),
        w.meanThroughputSpeedupRatio.toFixed(3),
        w.meanCalibrationErrorReduction.toFixed(4),
        String(w.allParity),
        String(w.allWinConsistent),
      ].join("\t"),
    );
  }
  console.log("");
  console.log("per-run detail:");
  for (const run of proof.runs) {
    for (const row of run) {
      console.log(
        [
          "run" + String(row.runIndex),
          row.workloadId,
          "A:" + row.armA.selectedStrategyId + "@" + row.armA.overhead.totalFullCostCpuMs.toFixed(4) + "ms",
          "B:" + row.armB.selectedStrategyId + "@" + row.armB.overhead.totalFullCostCpuMs.toFixed(4) + "ms",
          "save=" + row.netCostReductionPct.toFixed(2) + "%",
          "speedup=" + row.throughputSpeedupRatio.toFixed(3),
          "calibΔ=" + row.calibrationErrorReduction.toFixed(4),
          row.verdict,
          "parity=" + String(row.armA.bitExactParity && row.armB.bitExactParity),
        ].join(" "),
      );
    }
  }
  console.log("");
  for (const probe of proof.negativeControls) {
    console.log(
      probe.probeId +
        " expectedBehavior=" +
        String(probe.rejectedFailClosed) +
        " reason=" +
        probe.rejectionReason,
    );
  }
  assert.equal(existsSync(path.join(ROOT, "scripts/check-m488-accumulated-experience-advantage.ts")), true);
}

main();
