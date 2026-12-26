/**
 * M387 verification suite (CG387_1-CG387_12): Full-Stack M368-M386 Nonlinear Compute Dynamics
 * Convergence Gate & Zero-Drift Release Audit. PR 20 of 20 (FINAL), M368-M387.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M387_HONESTY_BOUNDARY,
  M387_NEW_FILES,
  ROOT,
  buildM387NonlinearDynamicsConvergenceManifest,
  canonicalJson,
  sha256Hex,
  verifyM387NonlinearDynamicsConvergenceManifest,
  type M387LedgerEntry,
  type M387MilestoneId,
} from "../src/lib/nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate";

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
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
  "src/app/workbench/page.tsx",
  ".github/workflows/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((s) => s.trim()).filter((s) => s.length > 0);
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const report = await buildM387NonlinearDynamicsConvergenceManifest();
  const entry = (m: M387MilestoneId): M387LedgerEntry => {
    const e = report.ledger.find((x) => x.milestone === m);
    assert.ok(e, "ledger " + m);
    return e;
  };
  const tree = gitLines("ls-tree -r --name-only origin/main");

  assert.equal(report.contract, "aethel.nonlinear-compute-dynamics.m387-nonlinear-dynamics-convergence-gate/1");
  assert.equal(report.milestone, "M387");
  assert.equal(report.prPosition, "PR 20 of 20");
  assert.equal(report.auditedMilestoneCount, 19);
  results.CG387_1 = "PASS";
  console.log("CG387_1 PASS: manifest identity M387, PR 20 of 20, 19 audited M368-M386 milestones, origin/main " + report.originMainSha.slice(0, 8));

  const m254 = report.anchors.find((a) => a.milestone === "M254");
  assert.ok(m254 && m254.trackedOnOriginMain && m254.invariantsHeld, "CG387_2: M254 anchor");
  results.CG387_2 = "PASS";
  console.log("CG387_2 PASS: M254 Blackwell-reference suite live-imported: " + m254.notes.join("; "));

  const m367 = report.anchors.find((a) => a.milestone === "M367");
  assert.ok(m367 && m367.trackedOnOriginMain && m367.invariantsHeld, "CG387_3: M367 anchor");
  results.CG387_3 = "PASS";
  console.log("CG387_3 PASS: M367 agent-workload convergence gate live-imported: " + m367.notes.join("; "));

  for (const e of report.ledger) {
    const tracked = e.deliverableFiles.length > 0 && e.deliverableFiles.every((f) => tree.includes(f));
    if (e.status === "LANDED_ON_MAIN") {
      assert.equal(tracked || e.filesTrackedOnOriginMain.every((f) => tree.includes(f)), true, "CG387_4: landed files tracked " + e.milestone);
      assert.ok(e.filesTrackedOnOriginMain.length > 0, "CG387_4: landed has files " + e.milestone);
      assert.equal(e.landedOnMain, true);
    } else {
      assert.equal(e.status, "PENDING_OPEN_PR", "CG387_4: status " + e.milestone);
      assert.equal(e.deliverableFiles.some((f) => tree.includes(f)) && e.deliverableFiles.every((f) => tree.includes(f)), false, "CG387_4: pending not fully tracked " + e.milestone);
      assert.equal(e.liveImport, "NOT_IMPORTED_PENDING_OPEN_PR");
      assert.equal(e.contentSha256, null);
    }
  }
  assert.equal(report.landedMilestoneCount + report.pendingOpenPrMilestoneCount, 19);
  results.CG387_4 = "PASS";
  console.log("CG387_4 PASS: ledger agrees with origin/main tree: landed=" + String(report.landedMilestoneCount) + " pendingOpenPr=" + String(report.pendingOpenPrMilestoneCount) + " (" + report.ledger.filter((e) => e.status === "LANDED_ON_MAIN").map((e) => e.milestone).join(", ") + " landed)");

  const m373 = entry("M373");
  if (tree.includes("src/lib/nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter.ts")) {
    assert.equal(m373.status, "LANDED_ON_MAIN");
    assert.equal(m373.liveImport, "LIVE_IMPORTED");
    assert.equal(m373.liveInvariantsHeld, true, "CG387_5: M373 invariants");
  }
  for (const e of report.ledger.filter((x) => x.status === "LANDED_ON_MAIN")) assert.equal(e.liveInvariantsHeld, true, "CG387_5: " + e.milestone);
  results.CG387_5 = "PASS";
  console.log("CG387_5 PASS: landed nonlinear-dynamics deliverables live-imported with invariants held: " + m373.liveInvariantNotes.join(" | "));

  for (const m of ["M383", "M384", "M385", "M386"] as const) {
    const e = entry(m);
    if (e.status === "LANDED_ON_MAIN") {
      for (const f of e.deliverableFiles.filter((x) => x.endsWith(".tsx"))) {
        const src = execSync("git show origin/main:" + f, { cwd: ROOT, encoding: "utf8" });
        assert.equal(src.split("\n")[0].trim(), '"use client";', "CG387_6: use client " + f);
      }
    }
  }
  assert.equal(report.workbenchMount.mountFileTrackedOnOriginMain, report.workbenchMount.pageReferencesMount, "CG387_6: mount agreement");
  results.CG387_6 = "PASS";
  console.log("CG387_6 PASS: Pass 4 UI deliverables " + ["M383", "M384", "M385", "M386"].map((m) => m + "=" + entry(m as M387MilestoneId).status).join(" ") + "; M386 mount tracked=" + String(report.workbenchMount.mountFileTrackedOnOriginMain) + " page references=" + String(report.workbenchMount.pageReferencesMount));

  assert.equal(report.bannedTermScan.matchCount, 0, "CG387_7: banned terms " + report.bannedTermScan.matches.join(", "));
  results.CG387_7 = "PASS";
  console.log("CG387_7 PASS: zero banned terms / escape types across " + String(report.bannedTermScan.scannedFiles.length) + " nonlinear-compute-dynamics files");

  const h = M387_HONESTY_BOUNDARY;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.canOverrideCpuGate, false);
  assert.equal(h.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.deepEqual(report.honestyBoundary, h);
  for (const phrase of ["CPU_LIVE sole live substrate", "SIMULATION_ONLY", "canOverrideCpuGate: false", "LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real board"]) {
    assert.ok(report.honestyFooter.includes(phrase), "CG387_8: footer " + phrase);
  }
  results.CG387_8 = "PASS";
  console.log("CG387_8 PASS: honesty boundary intact: " + report.honestyFooter);

  assert.ok(report.adversarialTamperProbeCount >= 24, "CG387_9: probe count");
  assert.equal(report.adversarialTamperProbesRejectedCount, report.adversarialTamperProbeCount, "CG387_9: all probes rejected");
  const verification = verifyM387NonlinearDynamicsConvergenceManifest(report);
  assert.equal(verification.ok, true, "CG387_9: manifest verifies " + verification.reasons.join("; "));
  results.CG387_9 = "PASS";
  console.log("CG387_9 PASS: " + String(report.adversarialTamperProbesRejectedCount) + "/" + String(report.adversarialTamperProbeCount) + " tamper probes rejected; manifest self-verifies");

  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG387_10: protected path " + p);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(p), false, "CG387_10: protected regex " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "CG387_10: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M387_NEW_FILES.includes(p), "CG387_10: unexpected change " + p);
    for (const f of M387_NEW_FILES) assert.ok(changed.has(f), "CG387_10: missing " + f);
  }
  results.CG387_10 = "PASS";
  console.log("CG387_10 PASS: scope " + (regressionMode ? "regression mode" : "exactly the 2 new M387 files") + "; zero deletions; changed vs origin/main: " + ([...changed].sort().join(", ")));

  const acv27 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256Hex(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "CG387_11: ACV-2.7");
  assert.equal(acv28, sha256Hex(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "CG387_11: ACV-2.8");
  results.CG387_11 = "PASS";
  console.log("CG387_11 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  const again = await buildM387NonlinearDynamicsConvergenceManifest();
  assert.equal(again.m387NonlinearDynamicsConvergenceManifestSha256, report.m387NonlinearDynamicsConvergenceManifestSha256, "CG387_12: deterministic digest");
  assert.equal(canonicalJson(again), canonicalJson(report), "CG387_12: byte-identical manifest");
  assert.equal(/elapsedMs|computeMs/.test(canonicalJson(report)), false, "CG387_12: no wall-clock fields");
  for (const c of report.convergenceChecks) assert.equal(c.held, true, "CG387_12: " + c.checkId);
  results.CG387_12 = "PASS";
  console.log("CG387_12 PASS: double-run byte-identical manifest; gate checks " + report.convergenceChecks.map((c) => c.checkId + ":" + String(c.held)).join(" ") + "; verdict " + report.convergenceVerdict);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const d = report.m387NonlinearDynamicsConvergenceManifestSha256;
  console.log(JSON.stringify({ milestone: "M387", m387NonlinearDynamicsConvergenceManifestSha256: d, originMainSha: report.originMainSha, landed: report.landedMilestoneCount, pendingOpenPr: report.pendingOpenPrMilestoneCount, m367LiveGateVerdict: report.m367LiveGateVerdict, tamperProbesRejected: report.adversarialTamperProbesRejectedCount, tamperProbeCount: report.adversarialTamperProbeCount, verdict: report.convergenceVerdict, result: "CG387_1-CG387_12 " + String(passed) + "/12 PASS" }));
  console.log("m387NonlinearDynamicsConvergenceManifestSha256: " + d);
  console.log("RESULT: CG387_1-CG387_12 " + String(passed) + "/12 PASS");
  assert.equal(passed, 12);
  assert.equal(report.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
