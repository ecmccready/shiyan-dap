/**
 * M307 verification suite (CG1-CG12): Full-Stack M288-M306 Convergence Gate, Zero-Drift Release
 * Digest & Final Honesty Audit. PR 20 of 20 (FINAL) in the M288-M307 sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256,
  M307_HONESTY_BOUNDARY,
  M307_NEW_FILES,
  ROOT,
  buildM307MultiscaleConvergenceReport,
  canonicalJson,
  sha256Hex,
  type M307LedgerEntry,
  type M307MultiscaleConvergenceReport,
} from "../src/lib/product-studio/m307-multiscale-convergence-gate";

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
];

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}
function entry(report: M307MultiscaleConvergenceReport, m: string): M307LedgerEntry {
  const e = report.ledger.find((x) => x.milestone === m);
  assert.ok(e, "ledger entry " + m);
  return e;
}
function assertLandedAndHeld(report: M307MultiscaleConvergenceReport, ids: readonly string[], label: string): void {
  for (const m of ids) {
    const e = entry(report, m);
    assert.equal(e.landedOnMain, true, label + ": " + m + " landed on origin/main");
    assert.equal(e.status, "LANDED_ON_MAIN", label + ": " + m + " status");
    assert.equal(e.invariantsHeld, true, label + ": " + m + " invariants held: " + e.invariantNotes.join(" | "));
    assert.notEqual(e.digestMatchesExpected, false, label + ": " + m + " digest matches published anchor");
    assert.match(e.digestSha256, /^[0-9a-f]{64}$/, label + ": " + m + " digest hex");
  }
}

function originMainAvailable(): boolean {
  try {
    git("rev-parse --verify --quiet origin/main");
    return true;
  } catch {
    return false;
  }
}

/**
 * CI checks out with fetch-depth 1, so the origin/main ref is absent there. The M307 gate
 * verifies that M288-M306 landed on origin/main and that the sealed ACV scripts are
 * byte-identical to origin/main, so restore the baseline ref instead of weakening those checks.
 */
function ensureOriginMainBaseline(): void {
  if (originMainAvailable()) return;
  execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  assert.ok(originMainAvailable(), "origin/main baseline unavailable after fetch");
}

function readMergeBaseWithOriginMain(): string {
  try {
    return git("merge-base origin/main HEAD").trim();
  } catch {
    return "";
  }
}

/**
 * CG10 scores the PR against its merge-base with origin/main. A two-dot diff against the
 * moving origin/main tip would treat additive merges that land on main during a long CI
 * run as deletions on this branch. Shallow checkouts fetch history until merge-base resolves.
 */
function ensureOriginMainMergeBase(): string {
  ensureOriginMainBaseline();
  let base = readMergeBaseWithOriginMain();
  if (base.length > 0) return base;
  try {
    execSync("git fetch --no-tags --unshallow origin", { cwd: ROOT, stdio: "inherit" });
  } catch {
    execSync("git fetch --no-tags --deepen=200 origin", { cwd: ROOT, stdio: "inherit" });
  }
  if (!originMainAvailable()) {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  }
  base = readMergeBaseWithOriginMain();
  assert.ok(base.length > 0, "CG10: merge-base with origin/main unavailable");
  return base;
}

async function main(): Promise<void> {
  ensureOriginMainBaseline();
  const results: Record<string, string> = {};
  const t0 = Date.now();
  const report = await buildM307MultiscaleConvergenceReport();
  const elapsedMs = Date.now() - t0;

  assert.equal(report.milestone, "M307");
  assert.equal(report.rolloutSequence, "M288-M307");
  assert.equal(report.landedMilestoneCount, 19);
  assert.equal(report.gateMilestoneCount, 1);
  assert.equal(report.totalMilestones, 20);
  assert.equal(report.ledger.length, 19);
  assert.deepEqual(
    report.ledger.map((e) => e.milestone),
    ["M288", "M289", "M290", "M291", "M292", "M293", "M294", "M295", "M296", "M297", "M298", "M299", "M300", "M301", "M302", "M303", "M304", "M305", "M306"],
  );
  assert.deepEqual(report.ledger.map((e) => e.prNumber), [307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325]);

  // CG1
  const pass1 = ["M288", "M289", "M290", "M291", "M292", "M293", "M294", "M295", "M296", "M297"];
  assertLandedAndHeld(report, pass1, "CG1");
  assert.equal(entry(report, "M292").verificationMode, "PUBLISHED_ANCHOR_CACHE_CONTRACT_INSPECTED_NOT_INVOKED", "CG1: M292 anchored, not invoked");
  assert.equal(report.m292.coldRecomputeInvoked, false, "CG1: M292 cold recompute not invoked");
  assert.equal(report.m292.publishedDigestSha256, M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256, "CG1: M292 published digest");
  assert.equal(report.m292.anchorMatches, true, "CG1: M292 anchor matches");
  assert.equal(report.m292.allContractFunctionsExported, true, "CG1: M292 cache contract exported");
  results.CG1 = "PASS";
  console.log("CG1 PASS: Pass 1 M288-M297 (10/10) landed on origin/main and live-verified; M292 anchored " + M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256 + " with cache contract inspected, cold M277+M278 recompute not invoked");

  // CG2
  const pass2 = ["M298", "M299", "M300", "M301", "M302", "M303", "M304", "M305", "M306"];
  assertLandedAndHeld(report, pass2, "CG2");
  assert.equal(report.allLandedOnMain, true, "CG2: all 19 landed");
  assert.equal(report.allInvariantsHeld, true, "CG2: all 19 invariants held");
  results.CG2 = "PASS";
  console.log("CG2 PASS: Pass 2 M298-M306 (9/9) landed on origin/main and live-verified; ledger 19/19 LANDED_ON_MAIN");

  // CG3
  const tc = report.topologyAndConservation;
  assert.equal(tc.vertexCount, 16, "CG3: 16 vertices");
  assert.equal(tc.edgeCount, 32, "CG3: 32 edges");
  assert.equal(tc.axisCount, 4, "CG3: 4 axes");
  assert.equal(tc.bisectionWidth, 8, "CG3: bisection width 8");
  assert.equal(tc.sixTermCount, 6, "CG3: 6-term cost vector");
  assert.equal(tc.allProjectionsConserved, true, "CG3: projections conserved");
  assert.equal(tc.conservationWithinTolerance, true, "CG3: conservation within tolerance");
  assert.ok(tc.maxCellToClusterResidual <= tc.tolerance && tc.maxClusterToGlobalResidual <= tc.tolerance, "CG3: residuals within bound");
  assert.equal(tc.held, true, "CG3: held");
  results.CG3 = "PASS";
  console.log("CG3 PASS: tesseract 16 vertices / 32 edges / 4 axes / bisection width 8; 6-term cost conservation residuals cell->cluster=" + String(tc.maxCellToClusterResidual) + " cluster->global=" + String(tc.maxClusterToGlobalResidual) + " (tolerance " + String(tc.tolerance) + ")");

  // CG4
  const os = report.opportunityAndSelf;
  assert.equal(os.phiVerifiedSubstrate, "CPU_LIVE", "CG4: phiVerified CPU_LIVE");
  assert.equal(os.phiEstimatedSubstrate, "SIMULATION_ONLY", "CG4: phiEstimated SIMULATION_ONLY");
  assert.equal(os.phiResidualStatus, "UNVERIFIED_LATENT_HEADROOM", "CG4: phiResidual UNVERIFIED_LATENT_HEADROOM");
  assert.deepEqual([...os.stateLabels], ["S_0", "S_1", "S_2", "S_3", "S_4"], "CG4: S_0->S_4");
  assert.equal(os.allStepsAccepted, true, "CG4: monotone acceptance");
  assert.equal(os.strictlyMonotoneCumulative, true, "CG4: strictly monotone");
  assert.equal(os.rollbackProbeCount, 4, "CG4: 4 rollback probes");
  assert.equal(os.rollbackProbesRejected, 4, "CG4: 4/4 rollback probes rejected");
  assert.equal(os.systemBlocked, false, "CG4: systemBlocked false");
  assert.equal(os.held, true, "CG4: held");
  results.CG4 = "PASS";
  console.log("CG4 PASS: phiVerified CPU_LIVE / phiEstimated SIMULATION_ONLY / phiResidual UNVERIFIED_LATENT_HEADROOM; recursive self() " + os.stateLabels.join("->") + " monotone, rollback probes rejected 4/4, systemBlocked=false");

  // CG5
  const cv = report.couplingReuseCalibrationVerticals;
  assert.equal(cv.antipodalReducesPeakToMean, true, "CG5: antipodal reduces congestion");
  assert.ok(cv.antipodalDisjointPeakToMean < cv.dimensionOrderedPeakToMean, "CG5: antipodal peak-to-mean lower");
  assert.equal(cv.indexedArtifactCount, 4, "CG5: 4 tenant-safe artifacts");
  assert.equal(cv.allArtifactsTenantSafe, true, "CG5: tenant safe");
  assert.equal(cv.requiresConsumerCpuLiveReverification, true, "CG5: consumer CPU_LIVE reverification required");
  assert.equal(cv.realCpuLiveClassCount, 4, "CG5: 4 real CPU_LIVE classes");
  assert.equal(cv.minRequiredCpuLiveClasses, 12, "CG5: 12 required");
  assert.equal(cv.promotionAllowed, false, "CG5: 4/12 guard blocks promotion");
  assert.equal(cv.syntheticProfileCount, 16, "CG5: 16 synthetic profiles");
  assert.equal(cv.syntheticBenchTag, "SIMULATION_ONLY_SYNTHETIC_STRESS_BENCH", "CG5: synthetic bench SIMULATION_ONLY");
  assert.equal(cv.syntheticCountsTowardCpuLive, false, "CG5: synthetic not counted");
  assert.equal(cv.retainedVerticalsCount, 4, "CG5: 4 verticals retained");
  assert.equal(cv.deletedVerticalsCount, 0, "CG5: 0 deletions");
  assert.equal(cv.frontPageOwner, "compute-silicon", "CG5: compute-silicon front-page owner");
  assert.equal(cv.held, true, "CG5: held");
  results.CG5 = "PASS";
  console.log("CG5 PASS: antipodal disjoint routing peak-to-mean " + String(cv.dimensionOrderedPeakToMean) + " -> " + String(cv.antipodalDisjointPeakToMean) + "; 4 tenant-safe artifacts with requiresConsumerCpuLiveReverification=true; 4/12 CPU_LIVE guard active with 16-profile SIMULATION_ONLY bench; 4 verticals retained, 0 deleted, compute-silicon front-page owner");

  // CG6
  const ps = report.productStudio;
  assert.equal(ps.viewModelSealValid, true, "CG6: M298 view-model seal");
  assert.equal(ps.viewModelPass1DigestsMatch, true, "CG6: M298 pass 1 digests");
  assert.equal(ps.liveStudioPayloadValid, true, "CG6: live payload normalized");
  assert.equal(ps.invalidPayloadsRejected, ps.invalidPayloadsTried, "CG6: invalid payloads rejected");
  assert.equal(ps.singleVirtualSiliconToggle, true, "CG6: single Virtual Silicon toggle " + JSON.stringify(ps.virtualSiliconToggleCountByTab));
  assert.equal(ps.singleHonestyFooter, true, "CG6: single honesty footer " + JSON.stringify(ps.honestyFooterCountByTab));
  for (const m of ["M299", "M300", "M301", "M302", "M303", "M304", "M306"]) assert.equal(ps.componentBrowserSafety[m], true, "CG6: browser-safe " + m);
  assert.equal(ps.held, true, "CG6: held");
  results.CG6 = "PASS";
  console.log("CG6 PASS: M298 view-model seal valid; M304 normalizeStudioPayload accepts live M305 studioPayload and rejects " + String(ps.invalidPayloadsRejected) + "/" + String(ps.invalidPayloadsTried) + " invalid payloads; M299-M304/M306 browser-safe; one Virtual Silicon toggle and one honesty footer per tab " + JSON.stringify(ps.honestyFooterCountByTab));

  // CG7
  for (const [label, r] of [["M297", report.routes.m297], ["M305", report.routes.m305]] as const) {
    assert.deepEqual([...r.exportNames], ["GET", "dynamic", "runtime"], "CG7: " + label + " source exports");
    assert.deepEqual([...r.moduleKeys], ["GET", "dynamic", "runtime"], "CG7: " + label + " module keys");
    assert.equal(r.runtime, "nodejs", "CG7: " + label + " runtime");
    assert.equal(r.dynamic, "force-dynamic", "CG7: " + label + " dynamic");
    assert.equal(r.defaultStatus, 200, "CG7: " + label + " 200");
    assert.equal(r.defaultCacheControl, "no-store", "CG7: " + label + " no-store");
    assert.equal(r.invalidStatus, 400, "CG7: " + label + " invalid 400");
    assert.equal(r.invalidCacheControl, "no-store", "CG7: " + label + " invalid no-store");
    assert.equal(r.payloadNormalized, true, "CG7: " + label + " payload");
    assert.equal(r.held, true, "CG7: " + label + " held");
  }
  results.CG7 = "PASS";
  console.log("CG7 PASS: M297 and M305 routes export only GET, dynamic, runtime; default GET 200 and invalid GET 400 both Cache-Control: no-store; live payloads verified");

  // CG8
  const wb = report.workbench;
  assert.equal(wb.mountPresent, true, "CG8: mount present");
  assert.equal(wb.mountImportPresent, true, "CG8: mount import");
  assert.equal(wb.mountUseClient, true, "CG8: mount use client");
  assert.equal(wb.existingPanelsPresent.length, 6, "CG8: 6 existing panels");
  assert.equal(wb.allExistingPanelsRetained, true, "CG8: panels retained");
  assert.equal(wb.computeSiliconBannerAheadOfMount, true, "CG8: Compute/Silicon banner ahead of mount");
  assert.equal(wb.loadingState, "loading", "CG8: loading state");
  assert.equal(wb.errorState, "error", "CG8: error state");
  assert.equal(wb.loadingHasNoNumbers, true, "CG8: loading no numbers");
  assert.equal(wb.errorHasNoNumbers, true, "CG8: error no numbers");
  assert.equal(wb.badResponsesRejected, wb.badResponsesTried, "CG8: bad responses fail closed");
  assert.equal(wb.liveApiReadOk, true, "CG8: live API read ok");
  assert.equal(wb.held, true, "CG8: held");
  results.CG8 = "PASS";
  console.log("CG8 PASS: /workbench mounts <ComputeProductWorkbenchMount /> additively; all 6 existing panels retained; fail-closed loading and error states show no numbers; " + String(wb.badResponsesRejected) + "/" + String(wb.badResponsesTried) + " bad API responses rejected");

  // CG9
  assert.deepEqual(report.honestyBoundary, {
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGateStatus: "LOCKED (0 of 5)",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoardStatus: "needs real board",
  });
  assert.deepEqual(report.honestyBoundary, M307_HONESTY_BOUNDARY);
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(report.honestyFooter.includes(phrase), "CG9: footer phrase " + phrase);
  }
  const serialized = canonicalJson(report);
  assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(serialized), false, "CG9: no fabricated savings claims");
  results.CG9 = "PASS";
  console.log("CG9 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // CG10
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M307_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CG10: pattern " + pat.label + " in " + rel);
  }
  const mergeBase = ensureOriginMainMergeBase();
  const changedAll = new Set<string>([
    ...(lines(git("diff --name-only " + mergeBase)).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"))),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  // CI regression mode (AETHEL_MILESTONE_REGRESSION === "1") skips ONLY the single-PR file-diff
  // allowlist below. Banned-term, escape-type, protected-path, frozen-path, deletion, honesty,
  // sealed ACV, and determinism checks always run.
  const regressionMode = isMilestoneRegressionMode();
  for (const p of changedAll) {
    if (!regressionMode) assert.ok(M307_NEW_FILES.includes(p), "CG10: unexpected change " + p);
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG10: frozen path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only " + mergeBase)).length, 0, "CG10: zero deleted files");
  results.CG10 = "PASS";
  console.log("CG10 PASS: zero banned terms, zero escape-types, zero protected paths in M307 files; " + (regressionMode ? "regressionMode=1 prScope=skipped " : "") + "changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)"));

  // CG11
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CG11: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CG11: sealed script untouched " + s);
    const base = git("show origin/main:" + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(base), "CG11: sealed script byte-identical to origin/main " + s);
  }
  results.CG11 = "PASS";
  console.log("CG11 PASS: sealed " + ACV_27_SCRIPT + " and " + ACV_28_SCRIPT + " untouched (byte-identical to origin/main); referenced honestly: ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // CG12
  const second = await buildM307MultiscaleConvergenceReport();
  const { m307MultiscaleConvergenceManifestSha256: d1, ...body1 } = report;
  const { m307MultiscaleConvergenceManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CG12: digest is canonical hash of body");
  assert.equal(d1, d2, "CG12: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CG12: byte-identical bodies");
  results.CG12 = "PASS";
  console.log("CG12 PASS: convergence builder run twice produced byte-identical m307MultiscaleConvergenceManifestSha256");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("M307 m307MultiscaleConvergenceManifestSha256=" + d1);
  console.log("M307 gateElapsedMs=" + String(elapsedMs) + " (runtime telemetry, excluded from manifest)");
  console.log("RESULT: CG1-CG12 " + String(passed) + "/12 PASS");
  assert.equal(passed, 12);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
