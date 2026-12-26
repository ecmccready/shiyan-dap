/**
 * M447 verification suite (EL447_1-EL447_10): Full-Stack M428-M446 Equivalent-Linear Convergence Gate.
 * PR 20 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M447_CONTRACT,
  M447_HONESTY_BOUNDARY,
  M447_HONESTY_FOOTER,
  M447_MILESTONE_META,
  buildM447EquivalentLinearConvergenceManifest,
  canonicalJson,
  verifyM447EquivalentLinearConvergenceManifest,
} from "../src/lib/equivalent-linear-material/m447-equivalent-linear-convergence-gate";

const ROOT = path.resolve(__dirname, "..");
const GATE = "src/lib/equivalent-linear-material/m447-equivalent-linear-convergence-gate.ts";
const CHECK = "scripts/check-m447-equivalent-linear-convergence-gate.ts";
const NEW_FILES = [GATE, CHECK];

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
];

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function run(): void {
  const started = Date.now();
  const m = buildM447EquivalentLinearConvergenceManifest();

  assert.equal(m.contract, M447_CONTRACT);
  assert.equal(m.milestone, "M447");
  const gateSource = readFileSync(path.join(ROOT, GATE), "utf8");
  for (const spec of ["../production-execution/blackwell-reference-suite", "../nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate", "../nonlinear-foundry/m407-nonlinear-foundry-convergence-gate"]) {
    assert.ok(gateSource.includes('from "' + spec + '"'), "EL447_1: static import " + spec);
  }
  assert.equal(/import\(/.test(gateSource), false, "EL447_1: no dynamic import of unmerged modules");
  console.log("EL447_1 PASS: contract set; M254, M387 and M407 statically imported; no dynamic imports");

  assert.equal(m.anchors.length, 3);
  for (const a of m.anchors) {
    assert.equal(a.trackedOnOriginMain, true, "EL447_2: anchor tracked " + a.milestone);
    assert.equal(a.invariantsHeld, true, "EL447_2: anchor invariants " + a.milestone);
  }
  console.log("EL447_2 PASS: M254 live suite and M387/M407 contracts and honesty boundaries hold on origin/main " + m.originMainSha.slice(0, 8));

  assert.equal(M447_MILESTONE_META.length, 19);
  assert.equal(m.ledger.length, 19);
  assert.deepEqual(m.ledger.map((e) => e.milestone), M447_MILESTONE_META.map((e) => e.milestone));
  const tree = gitLines("ls-tree -r --name-only origin/main");
  for (const e of m.ledger) {
    if (e.status === "LANDED_ON_MAIN") {
      assert.equal(e.landedOnMain, true);
      assert.ok(e.deliverableFiles.length > 0 && e.deliverableFiles.every((f) => tree.includes(f)), "EL447_3: landed files tracked " + e.milestone);
      assert.equal(typeof e.contentSha256, "string");
    } else {
      assert.equal(e.status, "PENDING_OPEN_PR", "EL447_3: status " + e.milestone);
      assert.equal(e.landedOnMain, false);
      assert.equal(e.contentSha256, null);
      assert.equal(e.liveInvariantsHeld, null);
      if (!e.discoveredByPrefix) assert.equal(e.deliverableFiles.every((f) => tree.includes(f)), false, "EL447_3: pending known files not all tracked " + e.milestone);
    }
  }
  assert.equal(m.landedMilestoneCount + m.pendingOpenPrMilestoneCount, 19);
  console.log("EL447_3 PASS: ledger covers M428-M446: " + String(m.landedMilestoneCount) + " LANDED_ON_MAIN, " + String(m.pendingOpenPrMilestoneCount) + " PENDING_OPEN_PR");
  for (const e of m.ledger) console.log("  " + e.milestone + " " + e.pass + " " + e.status + (e.discoveredByPrefix ? " (prefix discovery)" : ""));

  for (const c of m.convergenceChecks) assert.equal(c.held, true, "EL447_4: " + c.checkId + " " + c.description);
  assert.equal(m.convergenceChecks.length, 9);
  console.log("EL447_4 PASS: 9/9 convergence checks held");

  assert.ok(m.adversarialTamperProbeCount >= 24);
  assert.equal(m.adversarialTamperProbesRejectedCount, m.adversarialTamperProbeCount);
  for (const p of m.tamperProbes) assert.equal(p.rejected, true, "EL447_5: probe " + p.probeId);
  const self = verifyM447EquivalentLinearConvergenceManifest(JSON.parse(JSON.stringify(m)) as unknown);
  assert.equal(self.ok, true, "EL447_5: manifest verifies: " + self.reasons.join("; "));
  const again = buildM447EquivalentLinearConvergenceManifest();
  assert.equal(again.m447EquivalentLinearConvergenceManifestSha256, m.m447EquivalentLinearConvergenceManifestSha256, "EL447_5: deterministic");
  console.log("EL447_5 PASS: " + String(m.adversarialTamperProbesRejectedCount) + "/" + String(m.adversarialTamperProbeCount) + " tamper probes rejected; manifest verifies and is deterministic");

  const hb = M447_HONESTY_BOUNDARY;
  assert.equal(hb.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(hb.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(hb.equivalentLinearModelStatus, "SIMULATION_ONLY");
  assert.equal(hb.canOverrideCpuGate, false);
  assert.equal(hb.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(hb.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(hb.physicalBoardStatus, "needs real board");
  assert.equal(hb.noExternalCeilingAssumed, true);
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real board"]) {
    assert.ok(M447_HONESTY_FOOTER.includes(phrase), "EL447_6: footer " + phrase);
  }
  console.log("EL447_6 PASS: honesty boundary and footer intact");

  assert.equal(m.bannedTermScan.matchCount, 0, "EL447_7: banned " + m.bannedTermScan.matches.join(","));
  assert.equal(m.protectedPathScan.violationCount, 0);
  const banned = [
    new RegExp("\\blay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpat" + "ients?\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "EL447_7: banned in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "EL447_7: protected " + rel);
  }
  console.log("EL447_7 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const changed = [...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")];
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "EL447_8: only dedicated files: " + unexpected.join(","));
  for (const f of changed) for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "EL447_8: frozen " + f);
  assert.equal(changed.includes("src/app/workbench/page.tsx"), false);
  console.log("EL447_8 PASS: purely additive; frozen paths and /workbench page untouched");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })));
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })));
  console.log("EL447_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "EL447_10: under 15s, took " + String(elapsed));
  assert.equal(m.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  const expectedReadiness = m.pendingOpenPrMilestoneCount === 0 ? "ALL_DELIVERABLES_LANDED" : "PENDING_OPEN_PRS";
  assert.equal(m.releaseReadiness, expectedReadiness);
  void canonicalJson;
  console.log("EL447_10 PASS: verdict " + m.convergenceVerdict + ", release readiness " + m.releaseReadiness + "; completed in " + String(elapsed) + "ms");
  console.log(JSON.stringify({ studioRoute: m.studioRoute }));
  console.log("m447EquivalentLinearConvergenceManifestSha256: " + m.m447EquivalentLinearConvergenceManifestSha256);
  console.log("RESULT: EL447_1-EL447_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
