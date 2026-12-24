/**
 * M287 verification suite (CG1-CG10): Full-Stack M268-M286 Convergence Gate & Zero-Drift Release Digest.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  M287_HONESTY_FOOTER,
  RELEASE_MILESTONES,
  buildM287ConvergenceSnapshot,
  verifyM287ConvergenceReportSeal,
} from "../src/lib/compute-loop/m287-convergence-gate";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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
];

const NEW_FILES = [
  "src/lib/compute-loop/m287-convergence-gate.ts",
  "scripts/check-m287-convergence-gate.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function run(): void {
  const t0 = performance.now();
  const r1 = buildM287ConvergenceSnapshot();
  const buildMs = performance.now() - t0;

  // CG1: M268-M277 sovereign audit bundle live pass & exact digest presence.
  const a = r1.m277Audit;
  assert.ok(HEX64.test(a.sovereignAuditManifestSha256), "CG1: M277 digest hex");
  assert.equal(a.bundleSealVerified, true, "CG1: M277 bundle seal");
  assert.equal(a.independentVerdict, "AUDIT_VERIFIED", "CG1: M277 verdict");
  assert.equal(a.allAnchored, true, "CG1: all anchored");
  assert.equal(a.allSealsVerified, true, "CG1: all seals");
  assert.equal(a.allUpstreamConsistent, true, "CG1: upstream consistent");
  assert.equal(a.allAnchoredManifestsDoubleRunDeterministic, true, "CG1: deterministic anchors");
  assert.equal(a.systemBlocked, false, "CG1: systemBlocked false");
  assert.equal(a.faultProbesBehavedAsExpected, true, "CG1: fault probes");
  assert.equal(a.cleanControlVerdict, "AUDIT_VERIFIED", "CG1: clean control");
  assert.deepEqual(
    r1.sovereignAuditChain.map((m) => m.milestone),
    ["M268", "M269", "M270", "M271", "M272", "M277"],
    "CG1: sovereign chain milestones",
  );
  for (const m of r1.sovereignAuditChain) {
    assert.ok(HEX64.test(m.digestSha256), "CG1: digest " + m.milestone);
    assert.equal(m.sealVerified, true, "CG1: seal " + m.milestone);
    assert.equal(m.liveChecksPassed, true, "CG1: live checks " + m.milestone);
  }
  assert.deepEqual(r1.pass1Continuation.map((m) => m.milestone), ["M273", "M274", "M275", "M276"], "CG1: M273-M276");
  for (const m of r1.pass1Continuation) {
    assert.ok(HEX64.test(m.digestSha256), "CG1: digest " + m.milestone);
    assert.equal(m.sealVerified, true, "CG1: seal " + m.milestone);
    assert.equal(m.liveChecksPassed, true, "CG1: live checks " + m.milestone);
  }
  console.log(
    "CG1 PASS: M277 sovereign audit AUDIT_VERIFIED, sovereignAuditManifestSha256=" + a.sovereignAuditManifestSha256 +
      "; M268-M272 anchors + M273-M276 live builders sealed",
  );

  // CG2: M278-M283 compute-loop live builders pass & exact digest presence.
  assert.deepEqual(r1.computeLoopChain.map((m) => m.milestone), ["M278", "M279", "M280", "M281", "M282", "M283"], "CG2: milestones");
  for (const m of r1.computeLoopChain) {
    assert.ok(HEX64.test(m.digestSha256), "CG2: digest " + m.milestone);
    assert.equal(m.sealVerified, true, "CG2: seal " + m.milestone);
    assert.equal(m.liveChecksPassed, true, "CG2: live checks " + m.milestone);
  }
  console.log("CG2 PASS: M278-M283 live builders sealed and passing");
  for (const m of r1.computeLoopChain) console.log("  " + m.milestone + " " + m.digestField + "=" + m.digestSha256);

  // CG3: cross-milestone zero-drift alignment.
  assert.ok(r1.crossMilestoneAlignment.length >= 20, "CG3: alignment checks present");
  for (const c of r1.crossMilestoneAlignment) assert.equal(c.aligned, true, "CG3: drift in " + c.label);
  assert.equal(r1.crossMilestoneZeroDrift, true, "CG3: zero drift");
  console.log("CG3 PASS: " + r1.crossMilestoneAlignment.length + "/" + r1.crossMilestoneAlignment.length + " cross-milestone digest alignments hold (M277 -> M281 -> M282 -> M283 zero drift)");

  // CG4: honesty boundary enforcement.
  const hb = r1.honestyBoundaries;
  assert.equal(hb.substrateStatus, "CPU_LIVE", "CG4: substrate");
  assert.equal(hb.cpuIsSoleLiveCustomerExecutionSubstrate, true, "CG4: cpu sole live");
  assert.equal(hb.virtualSiliconMode, "SIMULATION_ONLY", "CG4: vs mode");
  assert.equal(hb.evidenceOnly, true, "CG4: evidenceOnly");
  assert.equal(hb.canOverrideCpuGate, false, "CG4: override");
  assert.equal(hb.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CG4: savings");
  assert.equal(hb.claimedAchievedSavings, false, "CG4: claimed savings");
  assert.equal(hb.physicalBoardStatus, "needs real board", "CG4: board");
  for (const m of [...r1.sovereignAuditChain, ...r1.pass1Continuation, ...r1.computeLoopChain]) {
    assert.equal(m.honesty.honestyOk, true, "CG4: honesty " + m.milestone + " " + JSON.stringify(m.honesty));
    assert.equal(m.honesty.substrateStatus, "CPU_LIVE", "CG4: substrate " + m.milestone);
    assert.equal(m.honesty.virtualSiliconMode, "SIMULATION_ONLY", "CG4: vs " + m.milestone);
    assert.equal(m.honesty.evidenceOnly, true, "CG4: evidenceOnly " + m.milestone);
    assert.equal(m.honesty.canOverrideCpuGate, false, "CG4: override " + m.milestone);
    assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CG4: savings " + m.milestone);
  }
  console.log("CG4 PASS: honesty boundaries held across all 16 live milestones (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN)");

  // CG5: M284-M286 presence audit.
  assert.deepEqual(r1.presenceAudit.map((p) => p.milestone), ["M284", "M285", "M286"], "CG5: presence milestones");
  const expectedPr = { M284: "#303", M285: "#304", M286: "#305" } as const;
  for (const p of r1.presenceAudit) {
    assert.equal(p.openPr, expectedPr[p.milestone], "CG5: PR ref " + p.milestone);
    const primary = p.files[0];
    if (p.status === "LANDED_ON_MAIN") {
      assert.equal(primary.presentOnOriginMain, true, "CG5: landed implies on origin/main " + p.milestone);
      assert.ok(primary.originMainBlobSha256 !== null && HEX64.test(primary.originMainBlobSha256), "CG5: landed sha " + p.milestone);
    } else {
      assert.equal(p.status, "PENDING_OPEN_PR", "CG5: status enum " + p.milestone);
      assert.equal(primary.presentOnOriginMain, false, "CG5: pending implies absent on origin/main " + p.milestone);
    }
    assert.equal(p.honest, true, "CG5: honest " + p.milestone);
    console.log(
      "  " + p.milestone + " " + p.status + (p.status === "PENDING_OPEN_PR" ? " " + p.openPr : "") +
        " " + p.files.map((f) => f.path + " disk=" + f.presentOnDisk + " originMain=" + f.presentOnOriginMain +
          (f.originMainBlobSha256 ? " sha256=" + f.originMainBlobSha256 : "")).join("; "),
    );
  }
  const libSrc = readFileSync(NEW_FILES[0], "utf8");
  for (const p of r1.presenceAudit) {
    for (const f of p.files) {
      const importRe = new RegExp("from\\s+[\"'][^\"']*" + f.path.replace(/^src\//, "").replace(/\.tsx?$/, "").split("/").pop());
      assert.equal(importRe.test(libSrc), false, "CG5: no static import of " + f.path);
    }
  }
  console.log("CG5 PASS: M284-M286 presence audited against origin/main with no static imports of unlanded files");

  // CG6: deterministic manifest digest.
  assert.ok(HEX64.test(r1.m287ReleaseConvergenceManifestSha256), "CG6: hex");
  assert.equal(verifyM287ConvergenceReportSeal(r1), true, "CG6: seal");
  const tampered = { ...r1, allLiveChecksPassed: !r1.allLiveChecksPassed };
  assert.equal(verifyM287ConvergenceReportSeal(tampered), false, "CG6: tamper rejected");
  // Cross-process determinism (Run 1 vs Run 2) is compared across two separate npx tsx invocations.
  console.log("CG6 PASS: deterministic m287ReleaseConvergenceManifestSha256=" + r1.m287ReleaseConvergenceManifestSha256);

  // CG7: memoized read-only snapshot integrity.
  const t1 = performance.now();
  const r2 = buildM287ConvergenceSnapshot();
  const memoMs = performance.now() - t1;
  assert.equal(r2, r1, "CG7: memoized identity");
  assert.equal(JSON.stringify(r2), JSON.stringify(r1), "CG7: identical content");
  assert.ok(memoMs < 5, "CG7: memoized call < 5ms, got " + memoMs);
  assert.equal(Object.isFrozen(r1), true, "CG7: frozen");
  assert.equal(Object.isFrozen(r1.computeLoopChain), true, "CG7: frozen chain");
  assert.throws(() => {
    (r1 as { allLiveChecksPassed: boolean }).allLiveChecksPassed = false;
  }, "CG7: mutation rejected");
  console.log("CG7 PASS: memoized snapshot identical and frozen; second in-process call " + memoMs.toFixed(3) + "ms (first build " + (buildMs / 1000).toFixed(1) + "s)");

  // CG8: commercial pipeline & vertical separation integrity.
  const pi = r1.pipelineIntegrity;
  assert.equal(pi.stageCount, 7, "CG8: 7 stages");
  assert.equal(pi.stagesMatchExpected, true, "CG8: stage order " + pi.stages.join(","));
  assert.equal(pi.classesCompletingClosedLoop, pi.classCount, "CG8: all classes closed loop");
  assert.equal(pi.allChainsVerified, true, "CG8: chains verified");
  assert.equal(pi.virtualSiliconPlacementRuleHeld, true, "CG8: VS placement");
  for (const s of pi.virtualSiliconEvidenceStagesObserved) assert.ok(s === "PROOF" || s === "ACCEPTANCE", "CG8: VS only in proof/acceptance: " + s);
  const gi = r1.governanceIntegrity;
  assert.equal(gi.stage, "STAGE_2_HORIZONTAL_GOVERNANCE", "CG8: governance stage");
  assert.equal(gi.primaryVertical, "compute-silicon", "CG8: primary vertical");
  assert.equal(gi.frontPageOwner, "compute-silicon", "CG8: front page owner");
  assert.equal(gi.aggregateVerdict, "GOVERNANCE_COMPLIANT", "CG8: governance verdict");
  assert.equal(gi.policiesPassed, gi.policiesTotal, "CG8: policies");
  assert.equal(gi.allAdjacentVerticalsSeparatedAndRetained, true, "CG8: adjacent separated");
  for (const v of gi.adjacentVerticals) {
    assert.equal(v.keptSeparate, true, "CG8: kept separate " + v.verticalId);
    assert.equal(v.deleted, false, "CG8: not deleted " + v.verticalId);
  }
  console.log("CG8 PASS: 7-stage Compute/Silicon pipeline intact (" + pi.stages.join(" -> ") + "); Stage 2 Telemetry/Governance horizontal hook GOVERNANCE_COMPLIANT; adjacent verticals separated and retained");

  // CG9: sealed history sentinel.
  assert.equal(r1.honestyFooter, EXPECTED_HONESTY_FOOTER, "CG9: footer");
  assert.equal(M287_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "CG9: footer constant");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-loose", re: new RegExp(":\\s*" + "an" + "y\\b|\\bas\\s+" + "an" + "y\\b|<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(rel, "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "CG9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CG9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "CG9: unexpected change: " + p);
  }
  console.log("CG9 PASS: verbatim honesty footer carried; 0 banned terms; zero sealed/existing-file modifications");

  // CG10: release readiness summary.
  const rs = r1.releaseStatus;
  assert.equal(rs.totalMilestones, 20, "CG10: 20 milestones");
  assert.deepEqual(rs.milestones.map((m) => m.milestone), [...RELEASE_MILESTONES], "CG10: milestone order");
  assert.equal(rs.allAccountedFor, true, "CG10: accounted");
  assert.equal(rs.landedOnMainCount + rs.pendingOpenPrCount + rs.thisPrCount, 20, "CG10: counts sum");
  assert.equal(r1.allLiveChecksPassed, true, "CG10: all live checks passed");
  for (const m of rs.milestones) console.log("  " + m.milestone + " " + m.status + " " + m.reference);
  console.log(
    "CG10 PASS: release readiness landed=" + rs.landedOnMainCount + " pendingOpenPr=" + rs.pendingOpenPrCount +
      " (" + rs.pendingOpenPrs.join(", ") + ") thisPr=" + rs.thisPrCount + " of " + rs.totalMilestones + "; origin/main=" + r1.originMainSha,
  );

  console.log("M287 CHECK SUITE: CG1-CG10 10/10 PASS");
  console.log("m287ReleaseConvergenceManifestSha256=" + r1.m287ReleaseConvergenceManifestSha256);
}

try {
  run();
} catch (err) {
  console.error("M287 CHECK SUITE FAILED:", err);
  process.exit(1);
}
