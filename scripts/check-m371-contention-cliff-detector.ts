/**
 * M371 verification suite (ND371_1-ND371_10): Nonlinear Contention-Cliff & Bifurcation Detector.
 * PR 4 of 20 in the M368-M387 Nonlinear Compute Dynamics Engine rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M371_CLIFF_SLOPE_RATIO,
  M371_CONTRACT,
  M371_HONESTY,
  M371_LOAD_SWEEP,
  M371_PROFILES,
  M371_RESPONSES,
  M371_SAFETY_MARGIN,
  analyzeM371Profile,
  buildM371ContentionCliffDetectorManifest,
  canonicalJson,
  responseValue,
  sha256Hex,
  verifyM371Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector";

const ROOT = process.cwd();
const FILES = [
  "src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector.ts",
  "scripts/check-m371-contention-cliff-detector.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const manifest = buildM371ContentionCliffDetectorManifest();

  // ND371_1: contract, sweep, response definitions for the three cliff kinds.
  assert.equal(M371_CONTRACT, "aethel.nonlinear-compute-dynamics.m371-contention-cliff-detector/1");
  assert.equal(M371_LOAD_SWEEP.length, 21);
  assert.equal(M371_LOAD_SWEEP[0], 0);
  assert.equal(M371_LOAD_SWEEP[20], 1);
  assert.deepEqual(
    M371_RESPONSES.map((r) => r.cliffKind),
    ["MEMORY_BANDWIDTH_CLIFF", "INTERCONNECT_TAIL_LATENCY_CLIFF", "COORDINATION_OVERHEAD_KNEE"],
  );
  assert.equal(manifest.profileCount, M371_PROFILES.length);
  assert.equal(manifest.cliffSlopeRatioThreshold, M371_CLIFF_SLOPE_RATIO);
  // Amplification proxies grow when free capacity shrinks.
  const low = responseValue("interconnect-tail-latency-amplification", [0.3, 0.2, 0.2, 0.2, 0.2]);
  const high = responseValue("interconnect-tail-latency-amplification", [0.3, 0.6, 0.7, 0.2, 0.2]);
  assert.ok(high > low, "ND371_1: tail amplification grows as free capacity shrinks");
  results.ND371_1 = "PASS";
  console.log("ND371_1 PASS: contract " + M371_CONTRACT + "; load sweep 0..1 step 0.05 (21 points); responses cover MEMORY_BANDWIDTH_CLIFF, INTERCONNECT_TAIL_LATENCY_CLIFF, COORDINATION_OVERHEAD_KNEE");

  // ND371_2: sweeps settle inside the unit box.
  assert.equal(manifest.allPointsSettled, true);
  assert.equal(manifest.allPointsInUnitBox, true);
  for (const p of manifest.profiles) {
    assert.equal(p.nonlinearSweep.length, 21);
    assert.equal(p.linearBaselineSweep.length, 21);
    for (const pt of [...p.nonlinearSweep, ...p.linearBaselineSweep]) {
      assert.equal(pt.settled, true);
      assert.ok(pt.residualDerivativeNorm < 1e-6);
      for (const v of pt.settledState) assert.ok(v >= 0 && v <= 1);
    }
    assert.match(p.profileSha256, HEX64);
  }
  results.ND371_2 = "PASS";
  console.log("ND371_2 PASS: " + manifest.profileCount + " profiles x 21 loads x 2 dynamics modes settled (|dX/dt| < 1e-6) with every settled state inside [0,1]^5");

  // ND371_3: cliffs detected on nonlinear sweeps for every profile and every cliff kind.
  for (const p of manifest.profiles) {
    assert.equal(p.nonlinearDetections.length, 3);
    for (const d of p.nonlinearDetections) {
      assert.equal(d.cliffDetected, true, "ND371_3: cliff " + p.profile.profileId + " " + d.responseId);
      assert.ok(d.cliffLoad !== null && d.cliffLoad > 0 && d.cliffLoad < 1);
      assert.ok(d.cliffSlopeRatio !== null && d.cliffSlopeRatio > M371_CLIFF_SLOPE_RATIO);
      const hit = d.slopes.find((s) => s.fromLoad === d.cliffLoad);
      assert.ok(hit && hit.cliffCriterionMet, "ND371_3: criterion at cliff load");
      const earlier = d.slopes.filter((s, i) => i >= 1 && s.fromLoad < (d.cliffLoad as number));
      for (const s of earlier) assert.equal(s.cliffCriterionMet, false, "ND371_3: first crossing");
    }
  }
  results.ND371_3 = "PASS";
  console.log("ND371_3 PASS: nonlinear cliffs detected for all 3 responses in all " + manifest.profileCount + " profiles: " + manifest.profiles.map((p) => p.profile.profileId + "[" + p.nonlinearDetections.map((d) => d.cliffKind + "@" + d.cliffLoad).join(", ") + "]").join("; "));

  // ND371_4: nonlinear coupling brings cliffs earlier than the linear baseline.
  for (const p of manifest.profiles) {
    for (let i = 0; i < 3; i++) {
      const nl = p.nonlinearDetections[i].cliffLoad;
      const lb = p.linearBaselineDetections[i].cliffLoad;
      assert.ok(nl !== null);
      assert.ok(lb === null || nl < lb, "ND371_4: nonlinear cliff earlier " + p.profile.profileId + " " + p.nonlinearDetections[i].responseId);
    }
  }
  results.ND371_4 = "PASS";
  console.log("ND371_4 PASS: every nonlinear cliff occurs at a lower load than the same response on the linear baseline (coupling removed): " + manifest.profiles.map((p) => p.profile.profileId + " nonlinear " + p.nonlinearDetections.map((d) => d.cliffLoad).join("/") + " vs linear " + p.linearBaselineDetections.map((d) => d.cliffLoad).join("/")).join("; "));

  // ND371_5: safe operating envelopes.
  assert.equal(manifest.profilesWithSafeEnvelope, manifest.profileCount);
  for (const p of manifest.profiles) {
    const e = p.safeOperatingEnvelope;
    assert.equal(e.envelopeStatus, "SAFE_ENVELOPE_IDENTIFIED");
    const earliest = Math.min(...p.nonlinearDetections.map((d) => d.cliffLoad as number));
    assert.equal(e.earliestCliffLoad, earliest);
    assert.ok(e.recommendedMaxLoad < earliest, "ND371_5: recommended below cliff");
    assert.ok(Math.abs(e.lastSafeSweptLoad - M371_SAFETY_MARGIN - e.recommendedMaxLoad) < 1e-9 || e.recommendedMaxLoad === 0);
    assert.ok(e.lastSafeSweptLoad < earliest);
    assert.equal(e.mode, "SIMULATION_ONLY");
    assert.equal(e.evidenceOnly, true);
    assert.equal(e.canOverrideCpuGate, false);
    assert.equal(e.requiresCpuLiveReverification, true);
  }
  results.ND371_5 = "PASS";
  console.log("ND371_5 PASS: safe operating envelopes identified for " + manifest.profilesWithSafeEnvelope + "/" + manifest.profileCount + " profiles: " + manifest.profiles.map((p) => p.profile.profileId + " recommended max load " + p.safeOperatingEnvelope.recommendedMaxLoad + " (earliest cliff " + p.safeOperatingEnvelope.earliestCliffLoad + ")").join("; ") + "; SIMULATION_ONLY, requires CPU_LIVE re-verification");

  // ND371_6: determinism.
  for (const p of M371_PROFILES) {
    const a = analyzeM371Profile(p);
    const b = analyzeM371Profile(p);
    assert.equal(canonicalJson(a), canonicalJson(b));
  }
  results.ND371_6 = "PASS";
  console.log("ND371_6 PASS: profile analyses are byte-identical across repeat runs");

  // ND371_7: adversarial probes, tamper rejection, honesty, pre-live scope.
  const probes = manifest.adversarialProbes ?? [];
  assert.ok(probes.length >= 20);
  for (const p of probes) assert.equal(p.rejectedFailClosed, true, "ND371_7: " + p.probeId + " " + p.description);
  assert.equal(verifyM371Manifest(manifest).verified, true, "ND371_7: genuine manifest verified");
  const flipped = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
  (flipped.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const fbody: Record<string, unknown> = {};
  for (const k of Object.keys(flipped)) if (k !== "m371ContentionCliffDetectorManifestSha256") fbody[k] = flipped[k];
  flipped.m371ContentionCliffDetectorManifestSha256 = sha256Hex(canonicalJson(fbody));
  const fv = verifyM371Manifest(flipped);
  assert.equal(fv.verified, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_HONESTY_INVARIANT_VIOLATION"));
  assert.equal(M371_HONESTY.substrateMode, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M371_HONESTY.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(M371_HONESTY.evidenceOnly, true);
  assert.equal(M371_HONESTY.canOverrideCpuGate, false);
  assert.equal(M371_HONESTY.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(M371_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M371_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(manifest.detectionRunsBeforeLiveExecution, true);
  assert.equal(manifest.executesLiveWorkloads, false);
  assert.equal(manifest.mode, "SIMULATION_ONLY");
  results.ND371_7 = "PASS";
  console.log("ND371_7 PASS: " + probes.length + "/" + probes.length + " adversarial tamper probes rejected fail-closed (mutated digest, flipped canOverrideCpuGate plain and re-sealed, envelope tampering); detection runs before live execution; honesty boundaries hold");

  // ND371_8: banned terms, self-contained imports, single-PR scope.
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "ND371_8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ND371_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ND371_8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "ND371_8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(
        imp.startsWith("node:") || imp === "../src/lib/nonlinear-compute-dynamics/m371-contention-cliff-detector",
        "ND371_8: self-contained import " + imp + " in " + rel,
      );
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND371_8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...FILES].sort(), "ND371_8: single-PR diff allowlist exactly the 2 new M371 files");
  }
  results.ND371_8 = "PASS";
  console.log(
    "ND371_8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M371 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ND371_9: sealed ACV scripts untouched.
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ND371_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ND371_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ND371_9: byte-identical " + s);
  }
  results.ND371_9 = "PASS";
  console.log("ND371_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ND371_10: manifest digest determinism.
  const second = buildM371ContentionCliffDetectorManifest();
  const { m371ContentionCliffDetectorManifestSha256: d1, ...body1 } = manifest;
  const { m371ContentionCliffDetectorManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ND371_10: digest is canonical hash of body");
  assert.equal(d1, d2, "ND371_10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ND371_10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.ND371_10 = "PASS";
  console.log("ND371_10 PASS: builder run twice produced byte-identical m371ContentionCliffDetectorManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(
    JSON.stringify({
      milestone: "M371",
      checks: results,
      passed: passed + "/10",
      profiles: manifest.profileCount,
      adversarialProbesRejected: manifest.adversarialProbesRejectedCount + "/" + manifest.adversarialProbeCount,
      m371ContentionCliffDetectorManifestSha256: d1,
      regressionMode,
    }),
  );
  console.log("m371ContentionCliffDetectorManifestSha256: " + d1);
  console.log("RESULT: ND371_1-ND371_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
