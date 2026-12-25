/**
 * M347 verification suite (CG347_1-CG347_12): Full-Stack M328-M346 Distributed Fabric
 * Convergence Gate & Zero-Drift Release Audit. PR 20 of 20 (FINAL) in the M328-M347
 * Distributed Compute Fabric sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M347_HONESTY_BOUNDARY,
  M347_NEW_FILES,
  M347_PINNED_MERKLE_ROOT,
  ROOT,
  buildM347FabricConvergenceReport,
  canonicalJson,
  sha256Hex,
  trackedOnOriginMain,
  type M347FabricConvergenceReport,
  type M347LedgerEntry,
  type M347MilestoneId,
} from "../src/lib/distributed-fabric/m347-fabric-convergence-gate";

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
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function entry(report: M347FabricConvergenceReport, m: M347MilestoneId): M347LedgerEntry {
  const e = report.ledger.find((x) => x.milestone === m);
  assert.ok(e, "ledger entry " + m);
  return e;
}
function assertLandedAndHeld(report: M347FabricConvergenceReport, ids: readonly M347MilestoneId[], label: string): void {
  for (const m of ids) {
    const e = entry(report, m);
    assert.equal(e.presentOnDisk, true, label + ": " + m + " present on disk");
    assert.equal(e.trackedOnOriginMain, true, label + ": " + m + " tracked on origin/main");
    assert.equal(e.landedOnMain, true, label + ": " + m + " landed on origin/main");
    assert.equal(e.status, "LANDED_ON_MAIN", label + ": " + m + " status");
    assert.equal(e.liveImported, true, label + ": " + m + " live-imported");
    assert.equal(e.invariantsHeld, true, label + ": " + m + " invariants held: " + e.invariantNotes.join(" | "));
    assert.match(e.digestSha256 ?? "", /^[0-9a-f]{64}$/, label + ": " + m + " digest hex");
    if (e.publishedManifestSha256) {
      assert.equal(e.digestSha256, e.publishedManifestSha256, label + ": " + m + " digest matches published seal");
      assert.equal(e.sealValid, true, label + ": " + m + " seal valid");
    }
  }
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const t0 = Date.now();
  const report = await buildM347FabricConvergenceReport();
  const elapsedMs = Date.now() - t0;

  assert.equal(report.contract, "aethel.distributed-fabric.m347-fabric-convergence-gate/1");
  assert.equal(report.milestone, "M347");
  assert.equal(report.prPosition, "PR 20 of 20");
  assert.equal(report.rolloutSequence, "M328-M347");
  assert.equal(report.auditedMilestoneCount, 19);
  assert.equal(report.ledger.length, 19);
  assert.deepEqual(
    report.ledger.map((e) => e.milestone),
    ["M328", "M329", "M330", "M331", "M332", "M333", "M334", "M335", "M336", "M337", "M338", "M339", "M340", "M341", "M342", "M343", "M344", "M345", "M346"],
  );
  assert.deepEqual(
    report.ledger.map((e) => e.prNumber),
    [347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365],
  );
  assert.equal(report.landedMilestoneCount + report.pendingOpenPrMilestoneCount, 19);
  assert.equal(report.allLandedInvariantsHeld, true, "all landed invariants held");
  assert.equal(report.zeroFabricatedLandedClaims, true, "zero fabricated LANDED_ON_MAIN claims");

  // CG347_1
  assertLandedAndHeld(report, ["M328", "M329", "M330", "M331", "M332"], "CG347_1");
  results.CG347_1 = "PASS";
  console.log(
    "CG347_1 PASS: Pass 1 M328-M332 live-verified with exact manifest seals: " +
      ["M328", "M329", "M330", "M331", "M332"].map((m) => m + "=" + (entry(report, m as M347MilestoneId).digestSha256 ?? "")).join(" "),
  );

  // CG347_2
  assertLandedAndHeld(report, ["M333", "M334", "M335", "M336", "M337"], "CG347_2");
  assert.equal(report.honestyBoundary.cpuLiveAlwaysGoverns, true, "CG347_2: cpuLiveAlwaysGoverns");
  assert.equal(report.honestyBoundary.virtualSiliconStatus, "SIMULATION_ONLY", "CG347_2: VS SIMULATION_ONLY");
  assert.equal(report.honestyBoundary.virtualSiliconCanOverrideCpuGate, false, "CG347_2: VS cannot override");
  results.CG347_2 = "PASS";
  console.log(
    "CG347_2 PASS: Pass 2 M333-M337 live-verified (SIMULATION_ONLY containment + cpuLiveAlwaysGoverns=true): " +
      ["M333", "M334", "M335", "M336", "M337"].map((m) => m + "=" + (entry(report, m as M347MilestoneId).digestSha256 ?? "")).join(" "),
  );

  // CG347_3
  assertLandedAndHeld(report, ["M338", "M339", "M340", "M341", "M342"], "CG347_3");
  assert.equal(report.merkle.merkleRootSha256, M347_PINNED_MERKLE_ROOT, "CG347_3: Merkle root");
  assert.equal(entry(report, "M342").verificationMode, "LIVE_ROUTE_HANDLER_VERIFIED", "CG347_3: M342 route verified");
  results.CG347_3 = "PASS";
  console.log(
    "CG347_3 PASS: Pass 3 M338-M342 live-verified (recursive self(), transfer, Merkle root " +
      report.merkle.merkleRootSha256 +
      ", agent contract, M342 API): " +
      ["M338", "M339", "M340", "M341", "M342"].map((m) => m + "=" + (entry(report, m as M347MilestoneId).digestSha256 ?? "")).join(" "),
  );

  // CG347_4
  assert.equal(report.pass4Panels.length, 4, "CG347_4: four Pass 4 entries");
  for (const id of ["M343", "M344", "M345"] as const) {
    const p = report.pass4Panels.find((x) => x.milestone === id);
    assert.ok(p, "CG347_4: panel " + id);
    const e = entry(report, id);
    assert.equal(p.landedOnMain, true, "CG347_4: " + id + " landed");
    assert.equal(p.status, "LANDED_ON_MAIN", "CG347_4: " + id + " status");
    assert.equal(e.status, "LANDED_ON_MAIN", "CG347_4: ledger " + id);
    assert.equal(p.useClientDirective, true, "CG347_4: " + id + " use client");
    assert.equal(p.reactOnlyImports, true, "CG347_4: " + id + " react-only");
    assert.equal(p.nodeImportsAbsent, true, "CG347_4: " + id + " zero node:*");
    assert.equal(p.canonicalAccepted, true, "CG347_4: " + id + " canonical accepted");
    assert.equal(p.invalidRejected, true, "CG347_4: " + id + " invalid rejected fail-closed");
    assert.equal(p.verified, true, "CG347_4: " + id + " verified");
  }
  const m346 = report.pass4Panels.find((x) => x.milestone === "M346");
  assert.ok(m346, "CG347_4: M346 panel record");
  const m346Ledger = entry(report, "M346");
  if (m346.landedOnMain) {
    assert.equal(m346.status, "LANDED_ON_MAIN", "CG347_4: M346 landed");
    assert.equal(m346Ledger.status, "LANDED_ON_MAIN", "CG347_4: ledger M346 landed");
    assert.equal(m346.useClientDirective, true, "CG347_4: M346 use client");
    assert.equal(m346.reactOnlyImports, true, "CG347_4: M346 react-only");
    assert.equal(m346.nodeImportsAbsent, true, "CG347_4: M346 zero node:*");
    assert.equal(m346.workbenchMountReferenced, true, "CG347_4: M346 /workbench mount");
    assert.equal(m346.verified, true, "CG347_4: M346 verified");
    assert.equal(trackedOnOriginMain("src/components/distributed-fabric/DistributedFabricStudioMount.tsx"), true, "CG347_4: M346 mount tracked");
  } else {
    assert.equal(m346.status, "PENDING_OPEN_PR_365", "CG347_4: M346 honestly pending");
    assert.equal(m346Ledger.status, "PENDING_OPEN_PR_365", "CG347_4: ledger M346 pending");
    assert.equal(m346.landedOnMain, false, "CG347_4: M346 not claimed landed");
    assert.equal(m346Ledger.landedOnMain, false, "CG347_4: ledger M346 not claimed landed");
    assert.equal(m346Ledger.liveImported, false, "CG347_4: M346 not imported");
    assert.equal(trackedOnOriginMain("src/components/distributed-fabric/DistributedFabricStudioMount.tsx"), false, "CG347_4: M346 mount absent from origin/main");
  }
  assert.equal(report.m346Status, m346.status, "CG347_4: m346Status matches panel");
  results.CG347_4 = "PASS";
  console.log(
    "CG347_4 PASS: Pass 4 M343-M345 panels verified (\"use client\", react-only, fail-closed); M346 = " +
      m346.status +
      "; landed=" +
      String(report.landedMilestoneCount) +
      " pending=" +
      String(report.pendingOpenPrMilestoneCount),
  );

  // CG347_5
  const v = report.valueConservation;
  assert.equal(v.formula, "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)", "CG347_5: formula");
  assert.equal(v.m328ResidualsAllZero, true, "CG347_5: M328 residual 0");
  assert.equal(v.m329ResidualsAllZero, true, "CG347_5: M329 residual 0");
  assert.equal(v.m330ResidualsAllZero, true, "CG347_5: M330 residual 0");
  assert.equal(v.m333ResidualsAllZero, true, "CG347_5: M333 residual 0");
  assert.equal(v.m334ResidualsAllZero, true, "CG347_5: M334 residual 0");
  assert.equal(v.m335ResidualsAllZero, true, "CG347_5: M335 residual 0");
  assert.equal(v.m336ResidualsAllZero, true, "CG347_5: M336 residual 0");
  assert.equal(v.m338MaxConservationResidual, 0, "CG347_5: M338 residual 0");
  assert.equal(v.residualAcrossFabric, 0, "CG347_5: fabric residual 0");
  assert.equal(v.held, true, "CG347_5: conservation held");
  const g = report.cpuLiveGate;
  assert.equal(g.checkCount, 10, "CG347_5: 10 checks");
  assert.equal(g.strictExplicitTrueCheckPresent, true, "CG347_5: strict explicit true check");
  assert.equal(g.cpuLiveGatePassedStrictTrueOnly, true, "CG347_5: cpuLiveGatePassed === true strict");
  assert.equal(g.failedCpuLiveWithVirtualSiliconAccepted, false, "CG347_5: VS cannot rescue failed CPU_LIVE");
  assert.equal(g.failedCpuLiveWithVirtualSiliconStatus, "BLOCKED_FAIL_CLOSED", "CG347_5: failed gate blocked");
  assert.equal(g.productionAccepted, false, "CG347_5: production not accepted");
  assert.equal(g.productionStatus, "BLOCKED_FAIL_CLOSED", "CG347_5: production blocked");
  assert.equal(g.productionCustomerRunStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CG347_5: unmeasured");
  assert.equal(g.productionRealCustomerRunCount, 0, "CG347_5: zero customer runs");
  assert.equal(g.virtualSiliconCanOverrideCpuGate, false, "CG347_5: VS cannot override");
  assert.equal(g.held, true, "CG347_5: gate held");
  results.CG347_5 = "PASS";
  console.log("CG347_5 PASS: 5-term Value conservation residual=0 across the fabric; strict fail-closed CPU_LIVE gate (cpuLiveGatePassed === true) holds; production customer acceptance BLOCKED_FAIL_CLOSED + UNMEASURED_UNTIL_CUSTOMER_RUN");

  // CG347_6
  const c = report.calibration;
  assert.equal(c.totalLiveClasses, 12, "CG347_6: 12 real classes");
  assert.equal(c.deficit, 0, "CG347_6: deficit 0");
  assert.equal(c.globalCalibrationStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "CG347_6: honest LOO-CV block");
  assert.equal(c.globalGuardPreservedVerbatim, true, "CG347_6: guard preserved");
  assert.equal(c.globalGuardOverridden, false, "CG347_6: guard not overridden");
  assert.equal(c.boundsWeakened, false, "CG347_6: bounds not weakened");
  assert.equal(c.syntheticClassesAdded, 0, "CG347_6: 0 synthetic classes added");
  assert.equal(c.syntheticProfilesCountedTowardCpuLive, 0, "CG347_6: 0 synthetic profiles counted");
  assert.equal(c.largestFoldResidualClassId, "cpu_live_streaming_rle_delta_codec", "CG347_6: Class 7 outlier");
  assert.equal(c.class7ExceedsBound, true, "CG347_6: Class 7 exceeds bound");
  assert.ok(c.class7AbsoluteResidualPct > 57.5 && c.class7AbsoluteResidualPct < 57.52, "CG347_6: Class 7 ~57.51pp");
  assert.equal(c.held, true, "CG347_6: calibration held");
  results.CG347_6 = "PASS";
  console.log(
    "CG347_6 PASS: honest 12-class calibration preserved; M331 keeps " +
      c.globalCalibrationStatus +
      "; boundsWeakened=false; syntheticClassesAdded=0; Class 7 residual " +
      String(c.class7AbsoluteResidualPct) +
      "pp",
  );

  // CG347_7
  const rf = report.recursiveFrontier;
  assert.deepEqual([...rf.trajectoryLabels], ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"], "CG347_7: S_0 -> S_5");
  assert.equal(rf.strictlyMonotoneStructuralValue, true, "CG347_7: monotone");
  assert.equal(rf.noExternalCeilingAssumed, true, "CG347_7: no external ceiling");
  assert.equal(rf.remainingUnexploredNeighborhoods, 10, "CG347_7: 10 unexplored");
  assert.equal(rf.rollbackVerified, true, "CG347_7: rollback verified");
  assert.ok(Math.abs(rf.startSystemValue - 0.998416) < 1e-6, "CG347_7: S_0 value");
  assert.ok(Math.abs(rf.frontierSystemValue - 3.996814) < 1e-6, "CG347_7: S_5 value");
  assert.equal(rf.held, true, "CG347_7: recursive held");
  assert.equal(report.merkle.linkCount, 12, "CG347_7: 12 links");
  assert.equal(report.merkle.merkleRootMatchesPinned, true, "CG347_7: pinned root");
  assert.equal(report.merkle.inclusionProofsVerified, 12, "CG347_7: 12/12 proofs");
  assert.equal(report.merkle.tamperTotalCaught, 212, "CG347_7: 212 chain tamper");
  assert.equal(report.merkle.merkleProofProbeCount, 86, "CG347_7: 86 proof probes");
  assert.equal(report.merkle.merkleProofProbesAllRejected, true, "CG347_7: proof probes rejected");
  assert.equal(report.merkle.liveDigestsMatchLinks, true, "CG347_7: live digests match links");
  assert.equal(report.merkle.held, true, "CG347_7: merkle held");
  assert.equal(report.agentGovernance.autoMergeAllowed, false, "CG347_7: autoMergeAllowed false");
  assert.equal(report.agentGovernance.canModifyProtectedPaths, false, "CG347_7: protected paths locked");
  assert.equal(report.agentGovernance.noExternalCeilingAssumed, true, "CG347_7: agent no ceiling");
  assert.equal(report.agentGovernance.adversarialProbesRejectedCount, 30, "CG347_7: 30/30");
  assert.equal(report.agentGovernance.held, true, "CG347_7: governance held");
  assert.equal(report.transfer.requiresTargetCpuLiveReverification, true, "CG347_7: target reverify");
  assert.equal(report.transfer.positivePromoted, true, "CG347_7: positive promoted");
  assert.equal(report.transfer.negativeRejected, true, "CG347_7: negative rejected");
  results.CG347_7 = "PASS";
  console.log(
    "CG347_7 PASS: recursive self() " +
      rf.trajectoryLabels.join(" -> ") +
      " (" +
      String(rf.startSystemValue) +
      " -> " +
      String(rf.frontierSystemValue) +
      "), noExternalCeilingAssumed=true; 12-link Merkle root " +
      report.merkle.merkleRootSha256 +
      "; agent-native governance autoMergeAllowed=false",
  );

  // CG347_8
  const pl = report.commercial;
  assert.equal(pl.frontPageOwner, "compute-silicon", "CG347_8: front page owner");
  assert.equal(pl.soleFrontPageOwnerIsComputeSilicon, true, "CG347_8: sole owner");
  assert.equal(pl.retainedVerticalCount, 4, "CG347_8: 4 verticals retained");
  assert.equal(pl.deletedVerticalCount, 0, "CG347_8: 0 deleted");
  assert.equal(pl.pipelineStageCount, 7, "CG347_8: 7 stages");
  assert.equal(pl.virtualSiliconOnlyOnProofAndAcceptance, true, "CG347_8: VS only Proof & Acceptance");
  assert.deepEqual([...pl.virtualSiliconAllowedStages], ["Proof", "Acceptance"], "CG347_8: VS stages");
  assert.equal(pl.realCustomerRunCount, 0, "CG347_8: realCustomerRunCount 0");
  assert.equal(pl.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CG347_8: savings unmeasured");
  assert.equal(pl.acceptanceCriterionVerbatim, true, "CG347_8: acceptance criterion");
  assert.equal(pl.m320SealValid, true, "CG347_8: M320 seal");
  assert.equal(pl.held, true, "CG347_8: commercial held");
  results.CG347_8 = "PASS";
  console.log(
    "CG347_8 PASS: compute-silicon sole / owner; 7-stage pipeline " +
      pl.pipelineStages.join(" -> ") +
      "; Virtual Silicon only on " +
      pl.virtualSiliconAllowedStages.join(" & ") +
      "; realCustomerRunCount=0; UNMEASURED_UNTIL_CUSTOMER_RUN",
  );

  // CG347_9
  assert.deepEqual(report.honestyBoundary, M347_HONESTY_BOUNDARY, "CG347_9: honesty boundary");
  assert.equal(report.honestyBoundary.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(report.honestyBoundary.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(report.honestyBoundary.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(report.honestyBoundary.hbmStatus, "NOT_AVAILABLE");
  assert.equal(report.honestyBoundary.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(report.honestyBoundary.virtualSiliconEvidenceOnly, true);
  assert.equal(report.honestyBoundary.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(report.honestyBoundary.cpuLiveAlwaysGoverns, true);
  assert.equal(report.honestyBoundary.scp4dStatus, "STUB_ONLY");
  assert.equal(report.honestyBoundary.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(report.honestyBoundary.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(report.honestyBoundary.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.honestyBoundary.physicalBoardStatus, "needs real board");
  for (const phrase of [
    "CPU is the sole live customer execution substrate",
    "GPU/TPU NOT_AVAILABLE",
    "Virtual Silicon SIMULATION_ONLY",
    "4D-SCP STUB_ONLY",
    "Physical chip NOT_ESTABLISHED",
    "Acquisition gate LOCKED (0 of 5)",
    'Physical board remains "needs real board"',
  ]) {
    assert.ok(report.honestyFooter.includes(phrase), "CG347_9: footer phrase " + phrase);
  }
  results.CG347_9 = "PASS";
  console.log('CG347_9 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, HBM NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false, cpuLiveAlwaysGoverns=true, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // CG347_10
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M347_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "CG347_10: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CG347_10: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  if (!regressionMode) {
    for (const p of changedAll) assert.ok(M347_NEW_FILES.includes(p), "CG347_10: unexpected change " + p);
    for (const f of M347_NEW_FILES) assert.ok(changedAll.has(f), "CG347_10: new file present in diff " + f);
  }
  for (const p of changedAll) {
    if (regressionMode && !M347_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG347_10: frozen path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "CG347_10: zero deleted files");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "CG347_10: ci.yml untouched");
  results.CG347_10 = "PASS";
  console.log(
    "CG347_10 PASS: zero banned terms, zero escape-types, zero protected paths in M347 files; .github/workflows/ci.yml untouched; changed vs origin/main: " +
      ([...changedAll].sort().join(", ") || "(none)") +
      (regressionMode ? " (single-PR allowlist skipped: AETHEL_MILESTONE_REGRESSION=1)" : " (exactly the 2 new M347 files)"),
  );

  // CG347_11
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CG347_11: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CG347_11: sealed script untouched " + s);
    const base = git("show origin/main:" + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(base), "CG347_11: sealed script byte-identical to origin/main " + s);
  }
  results.CG347_11 = "PASS";
  console.log(
    "CG347_11 PASS: sealed " +
      ACV_27_SCRIPT +
      " and " +
      ACV_28_SCRIPT +
      " untouched (byte-identical to origin/main); referenced honestly: ACV-2.7 remains NOT MET (sealed " +
      ACV_27_SEALED_SHA256 +
      "), ACV-2.8 remains MET (sealed " +
      ACV_28_SEALED_SHA256 +
      ")",
  );

  // CG347_12
  const second = await buildM347FabricConvergenceReport();
  const { m347FabricConvergenceManifestSha256: d1, ...body1 } = report;
  const { m347FabricConvergenceManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CG347_12: digest is canonical hash of body");
  assert.equal(d1, d2, "CG347_12: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CG347_12: byte-identical bodies");
  assert.equal(/elapsedMs|ElapsedMs/.test(canonicalJson(body1)), false, "CG347_12: no wall-clock fields in manifest body");
  results.CG347_12 = "PASS";
  console.log("CG347_12 PASS: convergence builder run twice produced byte-identical m347FabricConvergenceManifestSha256");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("M347 m347FabricConvergenceManifestSha256=" + d1);
  console.log(
    "M347 landed=" +
      String(report.landedMilestoneCount) +
      " pendingOpenPr=" +
      String(report.pendingOpenPrMilestoneCount) +
      " of " +
      String(report.auditedMilestoneCount) +
      " audited M328-M346 milestones; M346=" +
      report.m346Status,
  );
  console.log("M347 gateElapsedMs=" + String(elapsedMs) + " (runtime telemetry, excluded from manifest)");
  console.log("RESULT: CG347_1-CG347_12 " + String(passed) + "/12 PASS");
  assert.equal(passed, 12);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
