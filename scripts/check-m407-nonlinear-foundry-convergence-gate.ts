/**
 * M407 verification suite (NF407_1-NF407_10): Full-Stack M388-M406 Nonlinear Foundry Convergence Gate.
 * PR 20 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M407_CONTRACT,
  M407_HONESTY_BOUNDARY,
  M407_MILESTONE_META,
  M407_NEW_FILES,
  buildM407NonlinearFoundryConvergenceManifest,
  canonicalJson,
  originMainTree,
  sha256Hex,
  verifyM407NonlinearFoundryConvergenceManifest,
} from "../src/lib/nonlinear-foundry/m407-nonlinear-foundry-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function run(): void {
  const started = Date.now();
  const m = buildM407NonlinearFoundryConvergenceManifest();
  const tree = originMainTree();

  assert.equal(m.contract, M407_CONTRACT, "NF407_1: contract");
  assert.equal(m.milestone, "M407");
  assert.equal(m.auditedMilestoneCount, 19, "NF407_1: 19 audited milestones");
  assert.equal(M407_MILESTONE_META.length, 19);
  console.log("NF407_1 PASS: manifest identity M407, PR 20 of 20, 19 audited M388-M406 milestones, origin/main " + m.originMainSha.slice(0, 8));

  for (const a of m.anchors) {
    assert.equal(a.trackedOnOriginMain, true, "NF407_2: " + a.milestone + " tracked");
    assert.equal(a.invariantsHeld, true, "NF407_2: " + a.milestone + " invariants: " + a.notes.join(" | "));
    console.log("NF407_2 anchor " + a.milestone + " OK: " + a.notes.join(" | "));
  }
  console.log("NF407_2 PASS: M254, M333, and M387 statically live-imported with invariants held");

  for (const e of m.ledger) {
    const allTracked = e.deliverableFiles.every((f) => tree.includes(f));
    assert.equal(e.status, allTracked ? "LANDED_ON_MAIN" : "PENDING_OPEN_PR", "NF407_3: " + e.milestone + " status agrees with origin/main");
  }
  assert.equal(m.landedMilestoneCount + m.pendingOpenPrMilestoneCount, 19);
  console.log("NF407_3 PASS: ledger agrees with origin/main: landed=" + String(m.landedMilestoneCount) + " pendingOpenPr=" + String(m.pendingOpenPrMilestoneCount) + " (" + m.ledger.filter((e) => e.status === "PENDING_OPEN_PR").map((e) => e.milestone).join(", ") + " pending)");

  for (const c of m.convergenceChecks) console.log("  " + c.checkId + " " + (c.held ? "held" : "NOT HELD") + ": " + c.description);
  for (const e of m.ledger.filter((x) => x.status === "LANDED_ON_MAIN" && x.liveInvariantsHeld !== true)) console.log("  landed invariant failure " + e.milestone + ": " + e.liveInvariantNotes.join(" | "));
  assert.equal(m.convergenceChecks.every((c) => c.held), true, "NF407_4: all convergence checks held");
  console.log("NF407_4 PASS: " + String(m.convergenceChecks.length) + "/" + String(m.convergenceChecks.length) + " convergence checks held");

  assert.ok(m.adversarialTamperProbeCount >= 24, "NF407_5: at least 24 probes");
  assert.equal(m.adversarialTamperProbesRejectedCount, m.adversarialTamperProbeCount, "NF407_5: all probes rejected: " + m.tamperProbes.filter((p) => !p.rejected).map((p) => p.probeId).join(", "));
  console.log("NF407_5 PASS: " + String(m.adversarialTamperProbesRejectedCount) + "/" + String(m.adversarialTamperProbeCount) + " tamper probes rejected fail-closed");

  const v = verifyM407NonlinearFoundryConvergenceManifest(m);
  assert.equal(v.ok, true, "NF407_6: manifest verifies " + v.reasons.join("; "));
  assert.equal(m.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "NF407_6: verdict");
  console.log("NF407_6 PASS: manifest self-verifies; verdict " + m.convergenceVerdict + "; release readiness " + m.releaseReadiness);

  const hb = M407_HONESTY_BOUNDARY;
  assert.equal(hb.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(hb.canOverrideCpuGate, false);
  assert.equal(hb.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(hb.physicalBoardStatus, "needs real board");
  assert.equal(m.bannedTermScan.matchCount, 0, "NF407_7: banned terms " + m.bannedTermScan.matches.join(", "));
  assert.equal(m.protectedPathScan.violationCount, 0, "NF407_7: protected paths");
  const changed = new Set<string>([...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok((M407_NEW_FILES as readonly string[]).includes(p), "NF407_7: unexpected change " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "NF407_7: zero deletions");
  console.log("NF407_7 PASS: honesty boundary intact, zero banned terms, zero protected-path violations, only dedicated files changed");

  const acv27 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "NF407_8: ACV-2.7");
  assert.equal(acv28, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "NF407_8: ACV-2.8");
  console.log("NF407_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  const again = buildM407NonlinearFoundryConvergenceManifest();
  assert.equal(canonicalJson(again), canonicalJson(m), "NF407_9: deterministic");
  console.log("NF407_9 PASS: repeated manifest builds byte-identical");

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "NF407_10: under 15s, took " + String(elapsed) + "ms");
  console.log("NF407_10 PASS: completed in " + String(elapsed) + "ms");
  console.log(JSON.stringify({ milestone: "M407", contract: M407_CONTRACT, landed: m.landedMilestoneCount, pendingOpenPr: m.pendingOpenPrMilestoneCount, verdict: m.convergenceVerdict, releaseReadiness: m.releaseReadiness, tamperProbes: String(m.adversarialTamperProbesRejectedCount) + "/" + String(m.adversarialTamperProbeCount), m407NonlinearFoundryConvergenceManifestSha256: m.m407NonlinearFoundryConvergenceManifestSha256, result: "NF407_1-NF407_10 10/10 PASS" }));
  console.log("m407NonlinearFoundryConvergenceManifestSha256: " + m.m407NonlinearFoundryConvergenceManifestSha256);
  console.log("RESULT: NF407_1-NF407_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
