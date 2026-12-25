/**
 * M312 verification suite (CE1-CE10): Live Customer-Run CPU_LIVE Evidence Ingestion
 * & Independent Verification Bridge. PR 5 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M312_ACCEPTANCE_CRITERION,
  M312_CONTRACT,
  M312_HONESTY,
  M312_SELF_TEST_LABEL,
  M312_VC_DEFINITION,
  buildM312CustomerRunEvidenceBridgeReport,
  buildM312SelfTestFixtures,
  computeBundleDigestSha256,
  ingestCustomerRunBundles,
} from "../src/lib/product-studio/customer-run-evidence-bridge";

const ROOT = process.cwd();
const M312_FILES = [
  "src/lib/product-studio/customer-run-evidence-bridge.ts",
  "scripts/check-m312-customer-run-evidence-bridge.ts",
];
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

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const report = buildM312CustomerRunEvidenceBridgeReport();
  const fx = buildM312SelfTestFixtures();
  assert.equal(report.contract, M312_CONTRACT);
  assert.equal(M312_CONTRACT, "aethel.product-studio.customer-run-evidence-bridge/1");

  // CE1
  const zero = ingestCustomerRunBundles([]);
  assert.equal(zero.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CE1: zero status");
  assert.equal(zero.acceptanceVerdict, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CE1: zero verdict");
  assert.equal(zero.verifiedRunCount, 0, "CE1: verifiedRunCount 0");
  assert.equal(zero.netComputeImprovementPct, null, "CE1: pct null");
  assert.equal(zero.acceptanceCriterionMet, false);
  assert.equal(report.platformDefault.acceptanceVerdict, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.platformDefaultCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.realCustomerRunCount, 0);
  console.log("CE1 PASS: zero customer runs -> UNMEASURED_UNTIL_CUSTOMER_RUN (verifiedRunCount=0, netComputeImprovementPct=null)");

  // CE2
  for (const id of ["simulationOnly", "gpu", "asic"] as const) {
    const r = ingestCustomerRunBundles(fx[id]);
    assert.equal(r.acceptanceVerdict, "REJECTED_NON_CPU_LIVE_SUBSTRATE", "CE2: " + id);
    assert.equal(r.acceptanceCriterionMet, false);
    assert.equal(r.netComputeImprovementPct, null);
  }
  for (const id of ["vsOverride", "vsNotEvidenceOnly"] as const) {
    const r = ingestCustomerRunBundles(fx[id]);
    assert.equal(r.acceptanceVerdict, "REJECTED_VS_BOUNDARY_VIOLATION", "CE2: " + id);
    assert.equal(r.acceptanceCriterionMet, false);
  }
  console.log("CE2 PASS: SIMULATION_ONLY/GPU/ASIC bundles rejected (REJECTED_NON_CPU_LIVE_SUBSTRATE); Virtual Silicon override or non-evidence-only rejected (REJECTED_VS_BOUNDARY_VIOLATION)");

  // CE3
  for (const id of ["tamperedDigest", "malformedDigest"] as const) {
    const r = ingestCustomerRunBundles(fx[id]);
    assert.equal(r.acceptanceVerdict, "REJECTED_DIGEST_MISMATCH", "CE3: " + id);
  }
  assert.notEqual(fx.tamperedDigest[1].bundleDigestSha256, computeBundleDigestSha256(fx.tamperedDigest[1]), "CE3: tamper detected");
  for (const id of ["parityFailed", "parityMissing"] as const) {
    const r = ingestCustomerRunBundles(fx[id]);
    assert.equal(r.acceptanceVerdict, "REJECTED_OUTPUT_PARITY_FAILED", "CE3: " + id);
  }
  assert.equal(ingestCustomerRunBundles(fx.missingVerifier).acceptanceVerdict, "REJECTED_MISSING_INDEPENDENT_VERIFIER");
  assert.equal(ingestCustomerRunBundles(fx.selfVerified).acceptanceVerdict, "REJECTED_MISSING_INDEPENDENT_VERIFIER");
  assert.equal(ingestCustomerRunBundles(fx.invalidMetrics).acceptanceVerdict, "REJECTED_INVALID_METRICS");
  assert.equal(ingestCustomerRunBundles(fx.negativeOutcomes).acceptanceVerdict, "REJECTED_INVALID_METRICS");
  console.log("CE3 PASS: tampered/malformed bundleDigestSha256 -> REJECTED_DIGEST_MISMATCH; outputParityVerified false/missing -> REJECTED_OUTPUT_PARITY_FAILED; missing verifier and non-positive metrics fail closed");

  // CE4
  const single = ingestCustomerRunBundles(fx.singleRun);
  assert.equal(single.acceptanceVerdict, "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN", "CE4: single run");
  assert.equal(single.acceptanceCriterionMet, false);
  assert.equal(single.netComputeImprovementPct, null);
  const dup = ingestCustomerRunBundles(fx.duplicateRunId);
  assert.equal(dup.acceptanceVerdict, "INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN", "CE4: duplicate runId is not distinct");
  assert.equal(dup.distinctVerifiedRunCount, 1);
  console.log("CE4 PASS: single valid CPU_LIVE run -> INSUFFICIENT_REPEATABILITY_NEEDS_SECOND_RUN; duplicate runId does not count as a second run");

  // CE5
  const pass = ingestCustomerRunBundles(fx.twoRunPass);
  assert.equal(pass.acceptanceVerdict, "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT", "CE5: two-run pass");
  assert.equal(pass.acceptanceCriterionMet, true);
  assert.equal(pass.distinctVerifiedRunCount, 2);
  assert.ok(pass.minVcImprovementRatio !== null && pass.minVcImprovementRatio > 1.0, "CE5: min ratio > 1");
  assert.ok(pass.netComputeImprovementPct !== null && pass.netComputeImprovementPct > 0);
  assert.equal(pass.scopeTenantId, "self-test-tenant");
  assert.equal(pass.scopeWorkloadId, "self-test-workload");
  assert.equal(pass.evaluations[1].virtualSiliconEvidenceAttached, true, "CE5: VS evidence attached as evidence only");
  for (const e of pass.evaluations) {
    assert.equal(e.accepted, true);
    assert.ok(e.baselineVc !== null && e.candidateVc !== null && e.vcImprovementRatio !== null);
    assert.ok(Math.abs((e.candidateVc as number) / (e.baselineVc as number) - (e.vcImprovementRatio as number)) < 1e-12);
  }
  const regr = ingestCustomerRunBundles(fx.regression);
  assert.equal(regr.acceptanceVerdict, "REJECTED_NET_COMPUTE_REGRESSION", "CE5: regression");
  assert.equal(regr.acceptanceCriterionMet, false);
  assert.equal(ingestCustomerRunBundles(fx.noImprovement).acceptanceVerdict, "REJECTED_NET_COMPUTE_REGRESSION", "CE5: ratio == 1 is not improvement");
  assert.equal(ingestCustomerRunBundles(fx.scopeMismatch).acceptanceVerdict, "REJECTED_SCOPE_MISMATCH");
  // Platform default is untouched by self-test passes.
  assert.equal(ingestCustomerRunBundles([]).customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(pass.defaultPlatformCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  for (const c of report.selfTestCases) {
    assert.equal(c.label, M312_SELF_TEST_LABEL, "CE5: self-test label " + c.caseId);
    assert.equal(c.passed, true, "CE5: self-test case " + c.caseId + " expected " + c.expectation + " got " + c.verdict);
  }
  assert.equal(report.selfTestAllPassed, true);
  console.log(
    "CE5 PASS: two independent valid CPU_LIVE runs with positive VC gain -> CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT (self-test minVcImprovementRatio=" +
      (pass.minVcImprovementRatio as number).toFixed(6) +
      ", netComputeImprovementPct=" +
      (pass.netComputeImprovementPct as number).toFixed(4) +
      "); second-run regression -> REJECTED_NET_COMPUTE_REGRESSION; " +
      report.selfTestCases.length +
      " self-test cases labeled " +
      M312_SELF_TEST_LABEL,
  );

  // CE6
  assert.equal(M312_ACCEPTANCE_CRITERION, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(pass.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(report.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(M312_VC_DEFINITION, "VC = Verified Useful Outcomes / Total Cost of Compute");
  assert.equal(pass.vcDefinition, M312_VC_DEFINITION);
  const a = fx.twoRunPass[0];
  const ev = pass.evaluations[0];
  assert.equal(ev.baselineVc, a.baselineVerifiedUsefulOutcomes / a.baselineTotalComputeCost, "CE6: baseline VC");
  assert.equal(ev.candidateVc, a.candidateVerifiedUsefulOutcomes / a.candidateTotalComputeCost, "CE6: candidate VC");
  console.log("CE6 PASS: verbatim criterion \"demonstrate repeatable, independently verified net compute improvement\" and VC = Verified Useful Outcomes / Total Cost of Compute enforced");

  // CE7
  const h = report.honesty;
  assert.deepEqual(h, M312_HONESTY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.defaultPlatformCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.deepEqual(pass.honesty, M312_HONESTY);
  console.log("CE7 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // CE8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M312_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CE8: pattern " + pat.label + " in " + rel);
  }
  console.log("CE8 PASS: banned-term, escape-type, and protected-path scans clean on both M312 files");

  // CE9
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CE9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "CE9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M312_FILES.includes(p), "CE9: unexpected change " + p);
    for (const f of M312_FILES) assert.ok(changed.has(f), "CE9: expected new file " + f);
  }
  console.log(
    "CE9 PASS: single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M312 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // CE10
  const second = buildM312CustomerRunEvidenceBridgeReport();
  assert.equal(report.m312CustomerEvidenceBridgeManifestSha256, second.m312CustomerEvidenceBridgeManifestSha256, "CE10: stable");
  assert.match(report.m312CustomerEvidenceBridgeManifestSha256, /^[0-9a-f]{64}$/);
  console.log("CE10 PASS: two builds byte-identical m312CustomerEvidenceBridgeManifestSha256=" + report.m312CustomerEvidenceBridgeManifestSha256);
  console.log("m312CustomerEvidenceBridgeManifestSha256: " + report.m312CustomerEvidenceBridgeManifestSha256);
  console.log("RESULT: CE1-CE10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
