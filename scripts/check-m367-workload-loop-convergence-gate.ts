/**
 * M367 verification suite (CG367_1-CG367_12): Full-Stack M348-M366 Agent-Workload Loop
 * Convergence Gate & Zero-Drift Release Audit. PR 20 of 20 (FINAL) in the M348-M367
 * Agent-Acquired Distributed Workload Loop sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M366_PUBLISHED_SEAL,
  M367_HONESTY_BOUNDARY,
  M367_NEW_FILES,
  M367_PINNED_M340_MERKLE_ROOT,
  ROOT,
  buildM367WorkloadLoopConvergenceManifest,
  canonicalJson,
  sha256Hex,
  trackedOnOriginMain,
  verifyM367WorkloadLoopConvergenceManifest,
  type M367LedgerEntry,
  type M367MilestoneId,
  type M367WorkloadLoopConvergenceManifest,
} from "../src/lib/agent-workload-loop/m367-workload-loop-convergence-gate";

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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
  ".github/workflows/",
];

const IDS: readonly M367MilestoneId[] = ["M348", "M349", "M350", "M351", "M352", "M353", "M354", "M355", "M356", "M357", "M358", "M359", "M360", "M361", "M362", "M363", "M364", "M365", "M366"];

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}
function entry(report: M367WorkloadLoopConvergenceManifest, m: M367MilestoneId): M367LedgerEntry {
  const e = report.ledger.find((x) => x.milestone === m);
  assert.ok(e, "ledger entry " + m);
  return e;
}
function assertLandedAndHeld(report: M367WorkloadLoopConvergenceManifest, ids: readonly M367MilestoneId[], label: string): void {
  for (const m of ids) {
    const e = entry(report, m);
    assert.equal(e.presentOnDisk, true, label + ": " + m + " present on disk");
    assert.equal(e.trackedOnOriginMain, true, label + ": " + m + " tracked on origin/main");
    assert.equal(e.landedOnMain, true, label + ": " + m + " landed on origin/main");
    assert.equal(e.status, "LANDED_ON_MAIN", label + ": " + m + " status");
    assert.equal(e.liveImported, true, label + ": " + m + " live-imported");
    assert.equal(e.invariantsHeld, true, label + ": " + m + " invariants held: " + e.invariantNotes.join(" | "));
    assert.equal(e.sealValid, true, label + ": " + m + " seal valid: " + String(e.digestSha256) + " vs " + String(e.publishedManifestSha256));
    assert.match(e.digestSha256 ?? "", /^[0-9a-f]{64}$/, label + ": " + m + " digest hex");
  }
}
function seals(report: M367WorkloadLoopConvergenceManifest, ids: readonly M367MilestoneId[]): string {
  return ids.map((m) => m + "=" + (entry(report, m).digestSha256 ?? "")).join(" ");
}
function checkHeld(report: M367WorkloadLoopConvergenceManifest, id: string): void {
  const c = report.convergenceChecks.find((x) => x.checkId === id);
  assert.ok(c, id + " present");
  assert.equal(c.held, true, id + " held");
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const t0 = Date.now();
  const report = await buildM367WorkloadLoopConvergenceManifest();
  const elapsedMs = Date.now() - t0;

  assert.equal(report.contract, "aethel.agent-workload-loop.m367-workload-loop-convergence-gate/1");
  assert.equal(report.milestone, "M367");
  assert.equal(report.prPosition, "PR 20 of 20");
  assert.equal(report.rolloutSequence, "M348-M367");
  assert.equal(report.auditedMilestoneCount, 19);
  assert.deepEqual(report.ledger.map((e) => e.milestone), [...IDS]);
  assert.deepEqual(report.ledger.map((e) => e.prNumber), [367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385]);
  assert.equal(report.landedMilestoneCount + report.pendingOpenPrMilestoneCount, 19);
  assert.equal(report.convergenceChecks.length, 12);

  // CG367_1
  assertLandedAndHeld(report, ["M348", "M349", "M350", "M351", "M352"], "CG367_1");
  checkHeld(report, "CG367_1");
  results.CG367_1 = "PASS";
  console.log("CG367_1 PASS: Pass 1 M348-M352 live-verified (conservation residual 0, M331 LOO_CV_CRITERIA_NOT_PASSED_BLOCKED, M351 VERIFIED_USEFUL_COMPUTATION, M352 zero-customer-run BLOCKED_FAIL_CLOSED): " + seals(report, ["M348", "M349", "M350", "M351", "M352"]));

  // CG367_2
  assertLandedAndHeld(report, ["M353", "M354", "M355", "M356", "M357"], "CG367_2");
  checkHeld(report, "CG367_2");
  results.CG367_2 = "PASS";
  console.log("CG367_2 PASS: Pass 2 M353-M357 live-verified (Virtual Silicon SIMULATION_ONLY containment, CPU_LIVE governing winner, target re-verification on transfer, cpuLiveAlwaysGoverns=true): " + seals(report, ["M353", "M354", "M355", "M356", "M357"]));

  // CG367_3
  assertLandedAndHeld(report, ["M358", "M359", "M360", "M361", "M362"], "CG367_3");
  checkHeld(report, "CG367_3");
  assert.equal(entry(report, "M362").verificationMode, "LIVE_ROUTE_HANDLER_VERIFIED", "CG367_3: M362 route verified");
  assert.equal(report.merkle.parentM340MerkleRootSha256, M367_PINNED_M340_MERKLE_ROOT, "CG367_3: M340 anchor");
  assert.equal(report.merkle.liveImportedCount, 12, "CG367_3: 12/12 live imported");
  results.CG367_3 = "PASS";
  console.log("CG367_3 PASS: Pass 3 M358-M362 live-verified (self() S_0 -> S_5, playbook registry, M360 Merkle root " + report.merkle.merkleRootSha256 + " anchored to M340 " + report.merkle.parentM340MerkleRootSha256 + ", commercial bridge, M362 no-store API): " + seals(report, ["M358", "M359", "M360", "M361", "M362"]));

  // CG367_4
  assert.equal(report.pass4Panels.length, 4, "CG367_4: four Pass 4 entries");
  for (const id of ["M363", "M364", "M365"] as const) {
    const p = report.pass4Panels.find((x) => x.milestone === id);
    assert.ok(p, "CG367_4: panel " + id);
    assert.equal(p.landedOnMain, true, "CG367_4: " + id + " landed");
    assert.equal(p.useClientDirective, true, "CG367_4: " + id + " use client");
    assert.equal(p.reactOnlyImports, true, "CG367_4: " + id + " react-only");
    assert.equal(p.nodeImportsAbsent, true, "CG367_4: " + id + " zero node:*");
    assert.equal(p.invalidInputsRejected, true, "CG367_4: " + id + " invalid rejected");
    assert.equal(p.invalidInputsRenderedUnavailable, true, "CG367_4: " + id + " unavailable rendered");
    assert.equal(p.calmZeroDigitFailClosedBanner, true, "CG367_4: " + id + " calm zero-digit banner");
    assert.equal(p.identicalCalmBanner, true, "CG367_4: " + id + " identical banner");
    assert.equal(p.loadingRenderedCalm, true, "CG367_4: " + id + " calm loading");
    assert.equal(p.uiManifestRecompute?.matchesPublished, true, "CG367_4: " + id + " UI manifest matches published");
    assert.equal(p.verified, true, "CG367_4: " + id + " verified");
    assertLandedAndHeld(report, [id], "CG367_4");
  }
  const m366 = report.pass4Panels.find((x) => x.milestone === "M366");
  assert.ok(m366, "CG367_4: M366 record");
  const m366Ledger = entry(report, "M366");
  if (m366.landedOnMain) {
    assert.equal(m366.status, "LANDED_ON_MAIN", "CG367_4: M366 landed");
    assert.equal(m366Ledger.status, "LANDED_ON_MAIN", "CG367_4: ledger M366 landed");
    assert.equal(m366.useClientDirective, true, "CG367_4: M366 use client");
    assert.equal(m366.reactOnlyImports, true, "CG367_4: M366 react-only");
    assert.equal(m366.workbenchMountReferenced, true, "CG367_4: M366 /workbench mount");
    assert.equal(m366.uiManifestRecompute?.recomputedManifestSha256, M366_PUBLISHED_SEAL, "CG367_4: M366 seal");
    assert.equal(m366.verified, true, "CG367_4: M366 verified");
    assert.equal(trackedOnOriginMain("src/components/agent-workload-loop/AgentWorkloadLoopStudioMount.tsx"), true, "CG367_4: M366 mount tracked");
  } else {
    assert.equal(m366.status, "PENDING_OPEN_PR_385", "CG367_4: M366 honestly pending");
    assert.equal(m366Ledger.status, "PENDING_OPEN_PR_385", "CG367_4: ledger M366 pending");
    assert.equal(m366.landedOnMain, false, "CG367_4: M366 not claimed landed");
    assert.equal(m366Ledger.landedOnMain, false, "CG367_4: ledger M366 not claimed landed");
    assert.equal(m366Ledger.liveImported, false, "CG367_4: M366 not imported");
    assert.equal(m366Ledger.digestSha256, null, "CG367_4: M366 no live digest claimed");
    assert.equal(m366Ledger.publishedManifestSha256, M366_PUBLISHED_SEAL, "CG367_4: M366 published seal recorded");
    assert.equal(trackedOnOriginMain("src/components/agent-workload-loop/AgentWorkloadLoopStudioMount.tsx"), false, "CG367_4: M366 mount absent from origin/main");
  }
  assert.equal(report.m366Status, m366.status, "CG367_4: m366Status matches");
  checkHeld(report, "CG367_4");
  results.CG367_4 = "PASS";
  console.log("CG367_4 PASS: Pass 4 M363-M365 panels verified (\"use client\", react-only, calm zero-digit fail-closed, UI manifest seals recomputed): " + seals(report, ["M363", "M364", "M365"]) + "; M366 = " + m366.status + "; landed=" + String(report.landedMilestoneCount) + " pending=" + String(report.pendingOpenPrMilestoneCount));

  // CG367_5
  assert.equal(report.merkleLinkAlignment.length, 12, "CG367_5: 12 links");
  assert.deepEqual(report.merkleLinkAlignment.map((l) => l.milestoneId), ["M348", "M349", "M350", "M351", "M352", "M353", "M354", "M355", "M356", "M357", "M358", "M359"]);
  for (const l of report.merkleLinkAlignment) {
    assert.equal(l.aligned, true, "CG367_5: link " + l.milestoneId + " aligned");
    assert.equal(l.linkArtifactManifestSha256, l.liveManifestSha256, "CG367_5: link " + l.milestoneId + " equals live");
    assert.equal(l.verificationSource, "LIVE_IMPORTED_ON_MAIN", "CG367_5: link " + l.milestoneId + " live source");
  }
  assert.equal(report.merkle.allLinksAligned, true);
  assert.equal(report.merkle.inclusionProofsVerified, 12);
  assert.equal(report.merkle.chainValid, true);
  assert.equal(report.merkle.parentAnchorHeld, true);
  checkHeld(report, "CG367_5");
  results.CG367_5 = "PASS";
  console.log("CG367_5 PASS: M360 Merkle links M348-M359 all 12 aligned with live recomputed manifests; root " + report.merkle.merkleRootSha256 + "; 12/12 inclusion proofs; chain valid");

  // CG367_6
  for (const e of report.ledger.filter((x) => x.landedOnMain)) assert.equal(e.sealValid, true, "CG367_6: zero drift " + e.milestone);
  checkHeld(report, "CG367_6");
  results.CG367_6 = "PASS";
  console.log("CG367_6 PASS: zero-drift manifest recomputation across " + String(report.landedMilestoneCount) + " landed milestones (M360 live baseline " + String(entry(report, "M360").digestSha256) + ")");

  // CG367_7
  assert.equal(report.bannedTermScan.matchCount, 0, "CG367_7: banned matches " + report.bannedTermScan.matches.join(","));
  assert.equal(report.bannedTermScan.held, true);
  assert.ok(report.bannedTermScan.scannedFiles.some((f) => f.startsWith("src/lib/agent-workload-loop/")));
  assert.ok(report.bannedTermScan.scannedFiles.some((f) => f.startsWith("src/components/agent-workload-loop/")));
  checkHeld(report, "CG367_7");
  results.CG367_7 = "PASS";
  console.log("CG367_7 PASS: banned-term hygiene clean across " + String(report.bannedTermScan.scannedFileCount) + " files in src/lib/agent-workload-loop, src/components/agent-workload-loop and M367 check");

  // CG367_8
  assert.deepEqual(report.honestyBoundary, M367_HONESTY_BOUNDARY, "CG367_8: honesty boundary");
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(report.honestyFooter.includes(phrase), "CG367_8: footer phrase " + phrase);
  }
  checkHeld(report, "CG367_8");
  results.CG367_8 = "PASS";
  console.log("CG367_8 PASS: honesty boundary intact (CPU_LIVE_SOLE_LIVE, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board)");

  // CG367_9
  assert.equal(report.zeroFabricatedLandedClaims, true, "CG367_9: zero fabricated landed claims");
  assert.equal(report.allLandedInvariantsHeld, true, "CG367_9: all landed invariants held");
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  if (!regressionMode) {
    for (const p of changedAll) assert.ok(M367_NEW_FILES.includes(p), "CG367_9: unexpected change " + p);
    for (const f of M367_NEW_FILES) assert.ok(changedAll.has(f), "CG367_9: new file present in diff " + f);
  }
  for (const p of changedAll) {
    if (regressionMode && !M367_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG367_9: frozen path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "CG367_9: zero deleted files");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "CG367_9: ci.yml untouched");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CG367_9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CG367_9: sealed script untouched " + s);
    const base = git("show origin/main:" + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(base), "CG367_9: sealed script byte-identical " + s);
  }
  results.CG367_9 = "PASS";
  console.log("CG367_9 PASS: zero fabricated LANDED_ON_MAIN claims; zero edits to sealed ACV scripts / protected paths; .github/workflows/ci.yml untouched; changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)") + (regressionMode ? " (single-PR allowlist skipped: AETHEL_MILESTONE_REGRESSION=1)" : " (exactly the 2 new M367 files)") + "; ACV-2.7 sealed " + ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256);

  // CG367_10
  const self = verifyM367WorkloadLoopConvergenceManifest(report);
  assert.equal(self.valid, true, "CG367_10: manifest self-verifies " + self.rejectionCodes.join(","));
  results.CG367_10 = "PASS";
  console.log("CG367_10 PASS: M367 manifest passes its own fail-closed verifier");

  // CG367_11
  assert.ok(report.adversarialTamperProbeCount >= 24, "CG367_11: >= 24 tamper probes");
  assert.equal(report.adversarialTamperProbesRejectedCount, report.adversarialTamperProbeCount, "CG367_11: all tamper probes rejected: " + report.adversarialTamperProbes.filter((p) => !p.rejected).map((p) => p.probeId + " " + p.description).join("; "));
  for (const p of report.adversarialTamperProbes) assert.ok(p.rejectionCodes.length > 0, "CG367_11: " + p.probeId + " has rejection code");
  results.CG367_11 = "PASS";
  console.log("CG367_11 PASS: adversarial convergence-tamper probes rejected fail-closed " + String(report.adversarialTamperProbesRejectedCount) + "/" + String(report.adversarialTamperProbeCount));

  // CG367_12
  const second = await buildM367WorkloadLoopConvergenceManifest();
  const { m367WorkloadLoopConvergenceManifestSha256: d1, ...body1 } = report;
  const { m367WorkloadLoopConvergenceManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CG367_12: digest is canonical hash of body");
  assert.equal(d1, d2, "CG367_12: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CG367_12: byte-identical bodies");
  assert.equal(/elapsedMs|ElapsedMs|computeMs/.test(canonicalJson(body1)), false, "CG367_12: no wall-clock fields in manifest body");
  assert.equal(report.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "CG367_12: converged");
  results.CG367_12 = "PASS";
  console.log("CG367_12 PASS: convergence builder run twice produced byte-identical m367WorkloadLoopConvergenceManifestSha256; verdict " + report.convergenceVerdict);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("M367 m367WorkloadLoopConvergenceManifestSha256=" + d1);
  console.log("M367 landed=" + String(report.landedMilestoneCount) + " pendingOpenPr=" + String(report.pendingOpenPrMilestoneCount) + " of " + String(report.auditedMilestoneCount) + " audited M348-M366 milestones; M366=" + report.m366Status);
  console.log("M367 tamperProbes=" + String(report.adversarialTamperProbesRejectedCount) + "/" + String(report.adversarialTamperProbeCount));
  console.log("M367 gateElapsedMs=" + String(elapsedMs) + " (runtime telemetry, excluded from manifest)");
  console.log(JSON.stringify({ milestone: "M367", m367WorkloadLoopConvergenceManifestSha256: d1, landed: report.landedMilestoneCount, pendingOpenPr: report.pendingOpenPrMilestoneCount, m366Status: report.m366Status, m360LiveManifestSha256: entry(report, "M360").digestSha256, m360MerkleRootSha256: report.merkle.merkleRootSha256, tamperProbesRejected: report.adversarialTamperProbesRejectedCount, tamperProbeCount: report.adversarialTamperProbeCount, verdict: report.convergenceVerdict, result: "CG367_1-CG367_12 " + String(passed) + "/12 PASS" }));
  console.log("RESULT: CG367_1-CG367_12 " + String(passed) + "/12 PASS");
  assert.equal(passed, 12);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
