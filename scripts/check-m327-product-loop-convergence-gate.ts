/**
 * M327 verification suite (CG327_1-CG327_12): Full-Stack M308-M326 Convergence Gate &
 * Zero-Drift Release Audit. PR 20 of 20 (FINAL) in the M308-M327 sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M327_HONESTY_BOUNDARY,
  M327_NEW_FILES,
  ROOT,
  buildM327ProductLoopConvergenceReport,
  canonicalJson,
  presentOnDisk,
  sha256Hex,
  trackedOnOriginMain,
  type M327LedgerEntry,
  type M327MilestoneId,
  type M327ProductLoopConvergenceReport,
} from "../src/lib/product-studio/m327-product-loop-convergence-gate";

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

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}
function entry(report: M327ProductLoopConvergenceReport, m: M327MilestoneId): M327LedgerEntry {
  const e = report.ledger.find((x) => x.milestone === m);
  assert.ok(e, "ledger entry " + m);
  return e;
}
function assertLandedAndHeld(report: M327ProductLoopConvergenceReport, ids: readonly M327MilestoneId[], label: string): void {
  for (const m of ids) {
    const e = entry(report, m);
    assert.equal(e.presentOnDisk, true, label + ": " + m + " present on disk");
    assert.equal(e.trackedOnOriginMain, true, label + ": " + m + " tracked on origin/main");
    assert.equal(e.landedOnMain, true, label + ": " + m + " landed on origin/main");
    assert.equal(e.status, "LANDED_ON_MAIN", label + ": " + m + " status");
    assert.equal(e.liveImported, true, label + ": " + m + " live-imported");
    assert.equal(e.invariantsHeld, true, label + ": " + m + " invariants held: " + e.invariantNotes.join(" | "));
    assert.match(e.digestSha256 ?? "", /^[0-9a-f]{64}$/, label + ": " + m + " digest hex");
    assert.notEqual(e.sealValid, false, label + ": " + m + " seal not invalid");
  }
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const t0 = Date.now();
  const report = await buildM327ProductLoopConvergenceReport();
  const elapsedMs = Date.now() - t0;

  assert.equal(report.contract, "aethel.product-studio.m327-product-loop-convergence-gate/1");
  assert.equal(report.milestone, "M327");
  assert.equal(report.prPosition, "PR 20 of 20");
  assert.equal(report.rolloutSequence, "M308-M327");
  assert.equal(report.auditedMilestoneCount, 19);
  assert.equal(report.ledger.length, 19);
  assert.deepEqual(
    report.ledger.map((e) => e.milestone),
    ["M308", "M309", "M310", "M311", "M312", "M313", "M314", "M315", "M316", "M317", "M318", "M319", "M320", "M321", "M322", "M323", "M324", "M325", "M326"],
  );
  assert.deepEqual(report.ledger.map((e) => e.prNumber), [327, 336, 328, 329, 330, 331, 332, 333, 334, 335, 337, 338, 339, 340, 341, 342, 343, 344, 345]);
  assert.equal(report.landedMilestoneCount + report.pendingOpenPrMilestoneCount, 19);
  assert.equal(report.allLandedInvariantsHeld, true, "all landed invariants held");

  // CG327_1
  assertLandedAndHeld(report, ["M308", "M310", "M311", "M312"], "CG327_1");
  const m309 = entry(report, "M309");
  const ci = report.ciLockin;
  if (ci.wiresM307Gate && ci.wiresM308Gate) {
    assert.equal(m309.status, "LANDED_ON_MAIN", "CG327_1: M309 landed when CI wires M307/M308");
  } else {
    assert.equal(m309.status, "PENDING_OPEN_PR_336", "CG327_1: M309 pending PR #336");
    assert.equal(m309.landedOnMain, false, "CG327_1: M309 not claimed landed");
  }
  assert.equal(m309.verificationMode, "CI_WORKFLOW_INSPECTED_READ_ONLY");
  results.CG327_1 = "PASS";
  console.log("CG327_1 PASS: Pass 1 landed modules M308, M310, M311, M312 live-verified; M309 = " + m309.status + " (ci.yml wires M307=" + String(ci.wiresM307Gate) + ", M308=" + String(ci.wiresM308Gate) + "; inspected read-only)");

  // CG327_2
  assertLandedAndHeld(report, ["M313", "M314", "M315", "M316", "M317"], "CG327_2");
  for (const m of ["M313", "M314", "M316", "M317"] as const) assert.equal(entry(report, m).sealValid, true, "CG327_2: " + m + " seal valid");
  results.CG327_2 = "PASS";
  console.log("CG327_2 PASS: Pass 2 landed modules M313-M317 live-verified with valid seals/digests: " + ["M313", "M314", "M315", "M316", "M317"].map((m) => m + "=" + (entry(report, m as M327MilestoneId).digestSha256 ?? "").slice(0, 8)).join(" "));

  // CG327_3
  assertLandedAndHeld(report, ["M318", "M319", "M320", "M321", "M322"], "CG327_3");
  for (const m of ["M318", "M319", "M320", "M321"] as const) assert.equal(entry(report, m).sealValid, true, "CG327_3: " + m + " seal valid");
  results.CG327_3 = "PASS";
  console.log("CG327_3 PASS: Pass 3 landed modules M318-M322 live-verified with valid seals/digests: " + ["M318", "M319", "M320", "M321", "M322"].map((m) => m + "=" + (entry(report, m as M327MilestoneId).digestSha256 ?? "").slice(0, 8)).join(" ") + "; M321 route " + String(report.studioApi.defaultStatus) + "/" + String(report.studioApi.invalidStatus) + " Cache-Control " + String(report.studioApi.defaultCacheControl));

  // CG327_4
  assert.equal(report.pass4Panels.length, 4, "CG327_4: four Pass 4 panels");
  const pass4Summary: string[] = [];
  for (const p of report.pass4Panels) {
    const e = entry(report, p.milestone);
    const component = p.files[0];
    const reallyOnMain = trackedOnOriginMain(component) && presentOnDisk(component);
    if (reallyOnMain) {
      assert.equal(p.status, "LANDED_ON_MAIN", "CG327_4: " + p.milestone + " landed");
      assert.equal(e.status, "LANDED_ON_MAIN", "CG327_4: ledger " + p.milestone);
      assert.equal(p.useClientDirective, true, "CG327_4: " + p.milestone + " use client");
      assert.equal(p.nodeImportsAbsent, true, "CG327_4: " + p.milestone + " zero node:* imports");
      assert.equal(p.reactOnlyImports, true, "CG327_4: " + p.milestone + " browser-safe imports");
      assert.equal(p.verified, true, "CG327_4: " + p.milestone + " verified");
      if (p.milestone === "M326") assert.equal(p.workbenchMountReferenced, true, "CG327_4: M326 /workbench mount");
    } else {
      assert.equal(p.status, "PENDING_OPEN_PR", "CG327_4: " + p.milestone + " honestly pending");
      assert.equal(e.status, "PENDING_OPEN_PR", "CG327_4: ledger " + p.milestone + " pending");
      assert.equal(e.landedOnMain, false, "CG327_4: " + p.milestone + " not claimed landed");
      assert.equal(e.liveImported, false, "CG327_4: " + p.milestone + " not imported");
      assert.equal(p.prNumber, e.prNumber);
    }
    pass4Summary.push(p.milestone + "=" + p.status + " (#" + String(p.prNumber) + ")");
  }
  assert.equal(report.zeroFabricatedLandedClaims, true, "CG327_4: zero fabricated LANDED_ON_MAIN claims");
  for (const e of report.ledger) {
    if (e.status === "LANDED_ON_MAIN" && e.milestone !== "M309") {
      assert.ok(e.files.every((f) => trackedOnOriginMain(f)), "CG327_4: landed claim backed by origin/main " + e.milestone);
    }
  }
  results.CG327_4 = "PASS";
  console.log("CG327_4 PASS: Pass 4 " + pass4Summary.join(", ") + "; zero fabricated LANDED_ON_MAIN claims; landed=" + String(report.landedMilestoneCount) + " pending=" + String(report.pendingOpenPrMilestoneCount) + " [" + report.pendingOpenPrMilestones.join(", ") + "]");

  // CG327_5
  const g = report.cpuLiveGate;
  assert.equal(g.acceptanceProofViewStrictTrueOnly, true, "CG327_5: AcceptanceProofView strict === true");
  assert.equal(g.acceptanceProofViewLooseNotFalseAbsent, true, "CG327_5: loose !== false absent");
  assert.equal(g.classifyTrue, "PASSED");
  assert.equal(g.classifyFalse, "FAILED");
  assert.equal(g.classifyOmitted, "MISSING");
  assert.equal(g.classifyNonBoolean, "INVALID");
  assert.equal(g.omittedFailsClosed, true);
  assert.equal(g.falseFailsClosed, true);
  assert.equal(g.nonBooleanFailsClosed, true);
  assert.equal(g.virtualSiliconNeverOverridesMissingOrFailedGate, true, "CG327_5: VS never overrides");
  assert.equal(g.m298CpuLiveGatePassed, true, "CG327_5: M298 gate passed");
  assert.equal(g.m298CpuLiveGateCheckCount, 7, "CG327_5: 7 live checks");
  assert.equal(g.m298CpuLiveGateChecksAllTrue, true, "CG327_5: all 7 checks true");
  assert.equal(g.m298ViewModelSealValid, true, "CG327_5: M298 seal");
  assert.equal(report.honestyBoundary.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(report.studioApi.snapshotGateCheckCount, 7, "CG327_5: M321 propagates 7 checks");
  assert.equal(g.held, true);
  results.CG327_5 = "PASS";
  console.log("CG327_5 PASS: fail-closed CPU_LIVE gate holds end-to-end (AcceptanceProofView passes only on === true; omitted=MISSING, false=FAILED, non-boolean=INVALID; M298 emits 7/7 live checks true; Virtual Silicon canOverrideCpuGate=false)");

  // CG327_6
  const c = report.calibration;
  assert.equal(c.realCpuLiveClassCount, 12, "CG327_6: 12 real classes");
  assert.equal(c.minRequiredCpuLiveClasses, 12);
  assert.equal(c.deficitClassesNeeded, 0, "CG327_6: deficit 0");
  assert.equal(c.classCountLabel, "12/12");
  assert.equal(c.smallSampleGuardPassed, true, "CG327_6: small sample guard passed");
  assert.equal(c.validationStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "CG327_6: honest LOO-CV block reported");
  assert.equal(c.looCvCriteriaPassed, false);
  assert.equal(c.promotionAllowed, false, "CG327_6: promotion not forced");
  assert.equal(c.holdoutCriteriaPassed, true, "CG327_6: holdout passed");
  assert.equal(c.looCvLargestFoldResidualClassId, "cpu_live_streaming_rle_delta_codec", "CG327_6: Class 7 outlier");
  assert.ok(c.looCvMaxFoldResidualPct > c.maxLooFoldResidualBoundPct, "CG327_6: outlier exceeds bound");
  assert.equal(c.syntheticProfilesCountedTowardCpuLive, 0, "CG327_6: 0 synthetic classes counted");
  assert.equal(c.allTwelveClassIdsDistinct, true);
  assert.equal(c.allNewClassesCpuLive, true);
  assert.equal(c.allNewClassesExactParity, true);
  assert.equal(c.m311SourceMode, "LIVE_ON_MAIN");
  assert.equal(c.held, true);
  results.CG327_6 = "PASS";
  console.log("CG327_6 PASS: honest 12-class CPU_LIVE calibration " + c.classCountLabel + " (deficit " + String(c.deficitClassesNeeded) + ", smallSampleGuardPassed=true) with " + c.validationStatus + " reported honestly: Class 7 " + c.looCvLargestFoldResidualClassId + " largest fold residual " + c.looCvMaxFoldResidualPct.toFixed(2) + "pp vs " + String(c.maxLooFoldResidualBoundPct) + "pp bound; holdout RMSE " + c.holdoutRmsePct.toFixed(2) + "%; 0 synthetic classes counted");

  // CG327_7
  const rf = report.recursiveFrontier;
  assert.deepEqual([...rf.trajectoryLabels], ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"], "CG327_7: S_0 -> S_5");
  assert.equal(rf.strictlyMonotoneAcceptedChain, true);
  assert.equal(rf.allTrajectoryStepsCpuLiveWithParity, true);
  assert.equal(rf.rollbackVerified, true);
  assert.equal(rf.rollbackProbesRolledBack, rf.rollbackProbeCount);
  assert.equal(rf.noExternalCeilingAssumed, true);
  assert.equal(rf.unexploredNeighborhoodCount, 102);
  assert.equal(rf.sealValid, true);
  const ln = report.lineage;
  assert.equal(ln.linkCount, 14, "CG327_7: 14 links");
  assert.equal(ln.verificationValid, true, "CG327_7: lineage valid");
  assert.equal(ln.merkleRootSha256, ln.recomputedMerkleRootSha256);
  assert.equal(ln.allTamperProbesFailedClosed, true);
  assert.equal(ln.sealValid, true);
  const an = report.agentNative;
  assert.equal(an.completedFourStageLoop, true);
  assert.equal(an.adversarialProbeCount, 6);
  assert.equal(an.adversarialProbesRejected, 6, "CG327_7: 6/6 probes rejected");
  assert.equal(an.allAdversarialProbesRejectedFailClosed, true);
  assert.equal(an.sealValid, true);
  const tr = report.transfer;
  assert.equal(tr.requiresTargetCpuLiveReverification, true);
  assert.equal(tr.positiveTransferPromoted, true);
  assert.equal(tr.negativeTransferRejected, true);
  const cc = report.costCurve;
  assert.equal(cc.cellSubstrate, "CPU_LIVE");
  assert.deepEqual([...cc.cellScales], [64, 128, 256, 512]);
  assert.equal(cc.clusterProjectionSubstrate, "SIMULATION_ONLY");
  assert.equal(cc.globalProjectionSubstrate, "SIMULATION_ONLY");
  assert.equal(cc.sixTermCount, 6);
  assert.equal(cc.maxConservationResidual, 0);
  assert.ok(cc.maxEulerIdentityResidual <= 1e-9);
  results.CG327_7 = "PASS";
  console.log("CG327_7 PASS: recursive self() " + rf.trajectoryLabels.join(" -> ") + " monotone on CPU_LIVE, noExternalCeilingAssumed=true, " + String(rf.unexploredNeighborhoodCount) + " unexplored neighborhoods; 14-link Merkle lineage valid (root " + ln.merkleRootSha256.slice(0, 8) + ", " + String(ln.tamperProbeCount) + " tamper probes failed closed); agent-native contract 6/6 probes rejected; transfer reverification required; cost curve conservation residual 0, Euler residual " + cc.maxEulerIdentityResidual.toExponential(3));

  // CG327_8
  const ps = report.pilotScoping;
  assert.equal(ps.acceptanceCriterionVerbatim, true);
  assert.deepEqual([...ps.referencePilotStages], [1, 2, 3]);
  assert.equal(ps.referencePilotsAllAcceptedOnCpuLive, true);
  assert.equal(ps.pipelineStageNames.length, 7);
  assert.deepEqual([...ps.virtualSiliconAllowedStages], ["Proof", "Acceptance"]);
  const pl = report.pipeline;
  assert.equal(pl.stageCount, 7, "CG327_8: 7 stages");
  assert.deepEqual([...pl.stageIds], ["COMMERCIAL_ENTRY", "WORKSPACE_A", "WORKBENCH_B", "PROOF", "ACCEPTANCE", "PAID_CONVERSION", "WORKSPACE_A_REENTRY"]);
  assert.equal(pl.virtualSiliconOnlyOnProofAndAcceptance, true, "CG327_8: VS only Proof & Acceptance");
  assert.equal(pl.realCustomerRunCount, 0);
  assert.equal(pl.paidConversionCount, 0);
  assert.equal(pl.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.ok(pl.commercialBlockerIds.length > 0, "CG327_8: live blockers listed");
  const vt = report.verticals;
  assert.equal(vt.frontPageOwner, "compute-silicon");
  assert.equal(vt.soleFrontPageOwnerIsComputeSilicon, true);
  assert.equal(vt.retainedVerticalCount, 4);
  assert.equal(vt.deletedVerticalCount, 0);
  const ce = report.customerEvidence;
  assert.equal(ce.realCustomerRunCount, 0);
  assert.equal(ce.platformDefaultCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(ce.acceptanceCriterionVerbatim, true);
  const ds = report.dossier;
  assert.equal(ds.sealWithoutVirtualSiliconValid, true);
  assert.equal(ds.sealWithVirtualSiliconValid, true);
  assert.equal(ds.allTamperProbesRejected, true);
  results.CG327_8 = "PASS";
  console.log("CG327_8 PASS: 7-stage pipeline " + pl.stageIds.join(" -> ") + "; Virtual Silicon only on " + pl.virtualSiliconAllowedStageIds.join(" & ") + "; compute-silicon sole / owner; 4 verticals retained, 0 deleted; realCustomerRunCount=0, paidConversionCount=0, UNMEASURED_UNTIL_CUSTOMER_RUN; live blockers: " + pl.commercialBlockerIds.join(", "));

  // CG327_9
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
  assert.deepEqual(report.honestyBoundary, M327_HONESTY_BOUNDARY);
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(report.honestyFooter.includes(phrase), "CG327_9: footer phrase " + phrase);
  }
  assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(canonicalJson(report)), false, "CG327_9: no fabricated savings claims");
  results.CG327_9 = "PASS";
  console.log("CG327_9 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // CG327_10
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M327_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "CG327_10: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CG327_10: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  if (!regressionMode) {
    for (const p of changedAll) assert.ok(M327_NEW_FILES.includes(p), "CG327_10: unexpected change " + p);
    for (const f of M327_NEW_FILES) assert.ok(changedAll.has(f), "CG327_10: new file present in diff " + f);
  }
  for (const p of changedAll) {
    if (regressionMode && !M327_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG327_10: frozen path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "CG327_10: zero deleted files");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "CG327_10: ci.yml untouched");
  results.CG327_10 = "PASS";
  console.log("CG327_10 PASS: zero banned terms, zero escape-types, zero protected paths in M327 files; .github/workflows/ci.yml untouched; changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)") + (regressionMode ? " (single-PR allowlist skipped: AETHEL_MILESTONE_REGRESSION=1)" : " (exactly the 2 new M327 files)"));

  // CG327_11
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CG327_11: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CG327_11: sealed script untouched " + s);
    const base = git("show origin/main:" + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(base), "CG327_11: sealed script byte-identical to origin/main " + s);
  }
  results.CG327_11 = "PASS";
  console.log("CG327_11 PASS: sealed " + ACV_27_SCRIPT + " and " + ACV_28_SCRIPT + " untouched (byte-identical to origin/main); referenced honestly: ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // CG327_12
  const second = await buildM327ProductLoopConvergenceReport();
  const { m327ProductLoopConvergenceManifestSha256: d1, ...body1 } = report;
  const { m327ProductLoopConvergenceManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CG327_12: digest is canonical hash of body");
  assert.equal(d1, d2, "CG327_12: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CG327_12: byte-identical bodies");
  assert.equal(/elapsedMs|ElapsedMs/.test(canonicalJson(body1)), false, "CG327_12: no wall-clock fields in manifest body");
  results.CG327_12 = "PASS";
  console.log("CG327_12 PASS: convergence builder run twice produced byte-identical m327ProductLoopConvergenceManifestSha256");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("M327 m327ProductLoopConvergenceManifestSha256=" + d1);
  console.log("M327 landed=" + String(report.landedMilestoneCount) + " pendingOpenPr=" + String(report.pendingOpenPrMilestoneCount) + " of " + String(report.auditedMilestoneCount) + " audited M308-M326 milestones");
  console.log("M327 gateElapsedMs=" + String(elapsedMs) + " (runtime telemetry, excluded from manifest)");
  console.log("RESULT: CG327_1-CG327_12 " + String(passed) + "/12 PASS");
  assert.equal(passed, 12);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
