/**
 * M427 verification suite (VG427_1-VG427_10): Full-Stack M408-M426 Virtual GPU Trajectory Convergence Gate.
 * PR 20 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M427_CONTRACT,
  M427_HONESTY_BOUNDARY,
  M427_MILESTONE_META,
  M427_NEW_FILES,
  buildM427VgpuTrajectoryConvergenceManifest,
  canonicalJson,
  originMainTree,
  sha256Hex,
  verifyM427VgpuTrajectoryConvergenceManifest,
} from "../src/lib/virtual-gpu-trajectory/m427-vgpu-trajectory-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function run(): void {
  const started = Date.now();
  const m = buildM427VgpuTrajectoryConvergenceManifest();
  const tree = originMainTree();

  assert.equal(m.contract, M427_CONTRACT, "VG427_1: contract");
  assert.equal(m.milestone, "M427");
  assert.equal(m.auditedMilestoneCount, 19, "VG427_1: 19 audited milestones");
  assert.equal(M427_MILESTONE_META.length, 19);
  console.log("VG427_1 PASS: manifest identity M427, PR 20 of 20, 19 audited M408-M426 milestones, origin/main " + m.originMainSha.slice(0, 8));

  for (const a of m.anchors) {
    assert.equal(a.trackedOnOriginMain, true, "VG427_2: " + a.milestone + " tracked");
    assert.equal(a.invariantsHeld, true, "VG427_2: " + a.milestone + " invariants: " + a.notes.join(" | "));
    console.log("VG427_2 anchor " + a.milestone + " OK: " + a.notes.join(" | "));
  }
  console.log("VG427_2 PASS: M254, M387, and M407 statically live-imported with invariants held");

  for (const e of m.ledger) {
    const allTracked = e.deliverableFiles.length > 0 && e.deliverableFiles.every((f) => tree.includes(f)) && e.deliverableFiles.some((f) => f.startsWith("src/"));
    assert.equal(e.status, allTracked ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR", "VG427_3: " + e.milestone + " status agrees with origin/main");
  }
  assert.equal(m.landedMilestoneCount + m.pendingOpenPrMilestoneCount, 19);
  console.log("VG427_3 PASS: ledger agrees with origin/main: landed=" + String(m.landedMilestoneCount) + " pendingOpenPr=" + String(m.pendingOpenPrMilestoneCount) + " (" + m.ledger.filter((e) => e.status === "PENDING_OPEN_PR").map((e) => e.milestone).join(", ") + " pending)");

  for (const c of m.convergenceChecks) console.log("  " + c.checkId + " " + (c.held ? "held" : "NOT HELD") + ": " + c.description);
  for (const e of m.ledger.filter((x) => x.status === "LANDED_ON_MAIN" && x.liveInvariantsHeld !== true)) console.log("  landed invariant failure " + e.milestone + ": " + e.liveInvariantNotes.join(" | "));
  assert.equal(m.convergenceChecks.every((c) => c.held), true, "VG427_4: all convergence checks held");
  console.log("VG427_4 PASS: " + String(m.convergenceChecks.length) + "/" + String(m.convergenceChecks.length) + " convergence checks held");

  assert.ok(m.adversarialTamperProbeCount >= 24, "VG427_5: at least 24 probes");
  assert.equal(m.adversarialTamperProbesRejectedCount, m.adversarialTamperProbeCount, "VG427_5: all probes rejected: " + m.tamperProbes.filter((p) => !p.rejected).map((p) => p.probeId).join(", "));
  console.log("VG427_5 PASS: " + String(m.adversarialTamperProbesRejectedCount) + "/" + String(m.adversarialTamperProbeCount) + " tamper probes rejected fail-closed");

  const v = verifyM427VgpuTrajectoryConvergenceManifest(m);
  assert.equal(v.ok, true, "VG427_6: manifest verifies " + v.reasons.join("; "));
  assert.equal(m.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "VG427_6: verdict");
  console.log("VG427_6 PASS: manifest self-verifies; verdict " + m.convergenceVerdict + "; release readiness " + m.releaseReadiness);

  const hb = M427_HONESTY_BOUNDARY;
  assert.equal(hb.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(hb.canOverrideCpuGate, false);
  assert.equal(hb.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(hb.physicalBoardStatus, "needs real board");
  assert.equal(m.bannedTermScan.matchCount, 0, "VG427_7: banned terms " + m.bannedTermScan.matches.join(", "));
  assert.equal(m.protectedPathScan.violationCount, 0, "VG427_7: protected paths");
  const changed = new Set<string>([...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok((M427_NEW_FILES as readonly string[]).includes(p), "VG427_7: unexpected change " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "VG427_7: zero deletions");
  console.log("VG427_7 PASS: honesty boundary intact, zero banned terms, zero protected-path violations, only dedicated files changed");

  const acv27 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "VG427_8: ACV-2.7");
  assert.equal(acv28, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "VG427_8: ACV-2.8");
  console.log("VG427_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  const again = buildM427VgpuTrajectoryConvergenceManifest();
  assert.equal(canonicalJson(again), canonicalJson(m), "VG427_9: deterministic");
  console.log("VG427_9 PASS: repeated manifest builds byte-identical");

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "VG427_10: under 15s, took " + String(elapsed) + "ms");
  console.log("VG427_10 PASS: completed in " + String(elapsed) + "ms");
  console.log(JSON.stringify({ milestone: "M427", contract: M427_CONTRACT, landed: m.landedMilestoneCount, pendingOpenPr: m.pendingOpenPrMilestoneCount, verdict: m.convergenceVerdict, releaseReadiness: m.releaseReadiness, tamperProbes: String(m.adversarialTamperProbesRejectedCount) + "/" + String(m.adversarialTamperProbeCount), m427VgpuTrajectoryConvergenceManifestSha256: m.m427VgpuTrajectoryConvergenceManifestSha256, result: "VG427_1-VG427_10 10/10 PASS" }));
  console.log("m427VgpuTrajectoryConvergenceManifestSha256: " + m.m427VgpuTrajectoryConvergenceManifestSha256);
  console.log("RESULT: VG427_1-VG427_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
