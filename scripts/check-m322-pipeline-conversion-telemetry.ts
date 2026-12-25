/**
 * M322 verification suite (PT1-PT10): End-to-End Commercial Pipeline Conversion
 * Telemetry. PR 15 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M322_CONTRACT,
  M322_HONESTY,
  M322_PIPELINE_STAGES,
  M322_SELF_TEST_LABEL,
  buildM322PipelineConversionTelemetryReport,
  buildM322SelfTestEvidence,
  evaluatePipelineStageTransition,
  runM322AdversarialTransitionProbes,
} from "../src/lib/product-studio/pipeline-conversion-telemetry";
import { buildComputeProductViewModel } from "../src/lib/product-studio/compute-product-view-model";
import { buildM312CustomerRunEvidenceBridgeReport } from "../src/lib/product-studio/customer-run-evidence-bridge";
import { buildM318CommercialPilotScopingReport } from "../src/lib/product-studio/commercial-pilot-scoping-engine";
import {
  exportAcceptanceDossier,
  verifyAcceptanceDossier,
} from "../src/lib/product-studio/verifiable-acceptance-dossier-exporter";

const ROOT = process.cwd();
const M322_FILES = [
  "src/lib/product-studio/pipeline-conversion-telemetry.ts",
  "scripts/check-m322-pipeline-conversion-telemetry.ts",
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
const HEX64 = /^[0-9a-f]{64}$/;
const CRITERION = "demonstrate repeatable, independently verified net compute improvement";
const EXPECTED_IDS = [
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A",
  "WORKBENCH_B",
  "PROOF",
  "ACCEPTANCE",
  "PAID_CONVERSION",
  "WORKSPACE_A_REENTRY",
];
const EXPECTED_LABELS = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

async function main(): Promise<void> {
  assert.equal(M322_CONTRACT, "aethel.product-studio.pipeline-conversion-telemetry/1");
  const report = await buildM322PipelineConversionTelemetryReport();

  // PT1
  assert.equal(M322_PIPELINE_STAGES.length, 7, "PT1: 7 stages");
  assert.deepEqual(M322_PIPELINE_STAGES.map((s) => s.stageId), EXPECTED_IDS, "PT1: stage ids order");
  assert.deepEqual(M322_PIPELINE_STAGES.map((s) => s.label), EXPECTED_LABELS, "PT1: stage labels order");
  assert.deepEqual(M322_PIPELINE_STAGES.map((s) => s.order), [1, 2, 3, 4, 5, 6, 7], "PT1: ordinal order");
  assert.deepEqual(report.stages.map((s) => s.stageId), EXPECTED_IDS, "PT1: report stage order");
  assert.equal(report.liveComposition.m318.pipelineMatchesM322Order, true, "PT1: matches M318 pipeline labels");
  console.log("PT1 PASS: 7 stages in canonical order " + EXPECTED_LABELS.join(" -> "));

  // PT2
  for (const s of M322_PIPELINE_STAGES) {
    const allowed = s.stageId === "PROOF" || s.stageId === "ACCEPTANCE";
    assert.equal(s.virtualSiliconEvidenceAllowed, allowed, "PT2: VS allowance " + s.stageId);
    assert.equal(s.virtualSiliconSubstrate, allowed ? "SIMULATION_ONLY" : null, "PT2: VS substrate " + s.stageId);
    assert.equal(s.virtualSiliconEvidenceOnly, true, "PT2: evidenceOnly " + s.stageId);
    assert.equal(s.virtualSiliconCanOverrideCpuGate, false, "PT2: canOverrideCpuGate " + s.stageId);
  }
  const vs = { attached: true, substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false };
  const proofOk = evaluatePipelineStageTransition({ currentStage: "WORKBENCH_B" }, "PROOF", { virtualSiliconEvidence: vs });
  assert.equal(proofOk.accepted, true, "PT2: valid VS evidence accepted on Proof");
  const accOk = evaluatePipelineStageTransition({ currentStage: "PROOF" }, "ACCEPTANCE", {
    ...buildM322SelfTestEvidence("ACCEPTANCE"),
  });
  assert.equal(accOk.accepted, true, "PT2: valid VS evidence accepted on Acceptance");
  assert.equal(accOk.virtualSiliconEvidenceAttached, true);
  for (const [from, to] of [
    ["NOT_STARTED", "COMMERCIAL_ENTRY"],
    ["COMMERCIAL_ENTRY", "WORKSPACE_A"],
    ["WORKSPACE_A", "WORKBENCH_B"],
    ["ACCEPTANCE", "PAID_CONVERSION"],
    ["PAID_CONVERSION", "WORKSPACE_A_REENTRY"],
  ] as const) {
    const r = evaluatePipelineStageTransition({ currentStage: from }, to, {
      ...buildM322SelfTestEvidence("PAID_CONVERSION"),
      virtualSiliconEvidence: vs,
    });
    assert.equal(r.accepted, false, "PT2: VS rejected on " + to);
    assert.equal(r.rejectionCode, "REJECTED_VS_STAGE_BOUNDARY_VIOLATION", "PT2: VS boundary code on " + to);
  }
  console.log("PT2 PASS: Virtual Silicon evidence allowed only on PROOF and ACCEPTANCE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false; rejected on the other 5 stages");

  // PT3
  const vm = buildComputeProductViewModel();
  const m312 = buildM312CustomerRunEvidenceBridgeReport();
  const m318 = buildM318CommercialPilotScopingReport();
  const dossier = exportAcceptanceDossier();
  assert.equal(vm.cpuLiveGatePassed, true, "PT3: live M298/M308 cpuLiveGatePassed === true");
  assert.equal(report.liveComposition.m298m308.cpuLiveGatePassed, true);
  assert.equal(report.liveComposition.m298m308.cpuLiveGateChecksPassedCount, 7, "PT3: 7 gate checks");
  assert.equal(report.liveComposition.m298m308.productViewModelManifestSha256, vm.productViewModelManifestSha256);
  assert.equal(m312.platformDefaultCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PT3: M312 unmeasured");
  assert.equal(report.liveComposition.m312.platformDefaultCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.liveComposition.m312.m312CustomerEvidenceBridgeManifestSha256, m312.m312CustomerEvidenceBridgeManifestSha256);
  assert.equal(report.liveComposition.m312.selfTestTwoRunFixtureVerdict, "CUSTOMER_RUN_VERIFIED_NET_IMPROVEMENT");
  assert.equal(m318.acceptanceCriterion, CRITERION, "PT3: M318 verbatim criterion");
  assert.equal(report.acceptanceCriterion, CRITERION);
  assert.equal(report.liveComposition.m318.acceptanceCriterionVerbatim, true);
  assert.equal(report.liveComposition.m318.m318PilotScopingManifestSha256, m318.m318PilotScopingManifestSha256);
  assert.equal(verifyAcceptanceDossier(dossier).valid, true, "PT3: M319 dossier seal valid");
  assert.equal(report.liveComposition.m319.dossierSealValid, true);
  assert.equal(report.liveComposition.m319.dossierWithVirtualSiliconSealValid, true);
  assert.equal(report.liveComposition.m319.dossierSealSha256, dossier.jsonDossier.dossierSealSha256);
  assert.equal(report.liveComposition.m319.allTamperProbesRejected, true);
  assert.match(report.liveComposition.m311.m311CpuLiveBatch2ManifestSha256, HEX64);
  console.log(
    "PT3 PASS: live composition M298/M308 cpuLiveGatePassed === true (7/7 checks), M312 UNMEASURED_UNTIL_CUSTOMER_RUN, M318 verbatim criterion, M319 dossier seal valid (" +
      dossier.jsonDossier.dossierSealSha256.slice(0, 12) + "), M311 calibration " +
      report.liveComposition.m311.calibrationGuardStatus,
  );

  // PT4
  const t = report.liveCommercialTelemetry;
  assert.equal(t.realCustomerRunCount, 0, "PT4: realCustomerRunCount");
  assert.equal(t.verifiedAcceptanceCount, 0, "PT4: verifiedAcceptanceCount");
  assert.equal(t.paidConversionCount, 0, "PT4: paidConversionCount");
  assert.equal(t.paidCustomerCount, 0, "PT4: paidCustomerCount");
  assert.equal(t.revenueUsd, null, "PT4: no fabricated revenue");
  assert.equal(t.conversionRates, null, "PT4: no fabricated conversion rates");
  assert.equal(t.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PT4: savings unmeasured");
  assert.equal(report.frontPageOwner, "compute-silicon", "PT4: front page owner");
  for (const s of report.stages) {
    assert.equal(s.realCustomerCountAtStage, 0, "PT4: stage count " + s.stageId);
    assert.equal(s.conversionRateFromPreviousStage, null, "PT4: stage rate " + s.stageId);
  }
  assert.equal(report.liveComposition.m312.realCustomerRunCount, 0);
  assert.equal(report.liveComposition.m318.realCustomerRunCount, 0);
  assert.equal(report.liveComposition.m319.realCustomerRunCount, 0);
  console.log("PT4 PASS: live telemetry realCustomerRunCount 0, verifiedAcceptanceCount 0, paidConversionCount 0, revenue null, conversion rates null, customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN");

  // PT5
  const fx = report.selfTestFixture;
  assert.equal(fx.label, "CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA");
  assert.equal(M322_SELF_TEST_LABEL, "CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA");
  assert.equal(fx.steps.length, 7, "PT5: 7 transitions");
  assert.equal(fx.allAccepted, true, "PT5: all transitions accepted");
  assert.equal(fx.visitedAllSevenStagesInOrder, true, "PT5: visited all 7 in order");
  assert.equal(fx.finalStage, "WORKSPACE_A_REENTRY", "PT5: ends at Workspace A Re-entry");
  assert.deepEqual(fx.steps.map((s) => s.targetStage), EXPECTED_IDS);
  assert.equal(fx.steps[3].virtualSiliconEvidenceAttached, true, "PT5: VS evidence on Proof");
  assert.equal(fx.steps[4].virtualSiliconEvidenceAttached, true, "PT5: VS evidence on Acceptance");
  console.log("PT5 PASS: CONTRACT_SELF_TEST_FIXTURE_NOT_CUSTOMER_DATA walks all 7 stages end-to-end (NOT_STARTED -> ... -> WORKSPACE_A_REENTRY) with CPU_LIVE and sign-off gates satisfied");

  // PT6
  const probes = runM322AdversarialTransitionProbes();
  const expectedCodes = [
    "REJECTED_STAGE_SKIP_NOT_ALLOWED",
    "REJECTED_MISSING_CPU_LIVE_PROOF",
    "REJECTED_MISSING_ACCEPTANCE_SIGN_OFF",
    "REJECTED_VS_STAGE_BOUNDARY_VIOLATION",
    "REJECTED_VS_OVERRIDE_FORBIDDEN",
  ];
  assert.equal(probes.length, 5, "PT6: 5 probes");
  probes.forEach((p, i) => {
    assert.equal(p.expectedRejectionCode, expectedCodes[i], "PT6: expected code " + p.probeId);
    assert.equal(p.observedRejectionCode, expectedCodes[i], "PT6: observed code " + p.probeId);
    assert.equal(p.rejected, true, "PT6: rejected " + p.probeId);
    assert.equal(p.passed, true, "PT6: passed " + p.probeId);
  });
  assert.equal(report.adversarialAllRejected, true);
  assert.deepEqual(report.adversarialProbes.map((p) => p.observedRejectionCode), expectedCodes);
  assert.equal(report.supplementaryAllRejected, true, "PT6: supplementary fail-closed probes");
  console.log(
    "PT6 PASS: 5/5 adversarial probes fail closed (" + probes.map((p) => p.observedRejectionCode).join(", ") + "); " +
      report.supplementaryFailClosedProbes.length + "/" + report.supplementaryFailClosedProbes.length +
      " supplementary fail-closed probes rejected",
  );

  // PT7
  const ids = report.commercialBlockers.map((b) => b.blockerId);
  assert.ok(report.commercialBlockers.length > 0, "PT7: blockers non-empty");
  assert.ok(ids.includes("AWAITING_FIRST_CUSTOMER_CPU_LIVE_PILOT_RUN"), "PT7: awaiting first customer run");
  assert.ok(ids.includes("PHYSICAL_BOARD_NEEDS_REAL_BOARD"), "PT7: physical board blocker");
  if (report.liveComposition.m311.calibrationGuardStatus === "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED") {
    assert.ok(ids.includes("LOO_CV_OUTLIER_CLASS_7_BLOCKING_CALIBRATION_PROMOTION"), "PT7: LOO-CV class 7 blocker");
    assert.equal(report.liveComposition.m311.largestFoldResidualClassId, "cpu_live_streaming_rle_delta_codec");
  }
  for (const b of report.commercialBlockers) {
    assert.ok(b.detail.length > 0 && b.nextAction.length > 0, "PT7: actionable " + b.blockerId);
  }
  for (const s of report.stages) assert.ok(s.blockers.length > 0, "PT7: stage blockers " + s.stageId);
  console.log("PT7 PASS: actionable commercial blockers listed: " + ids.join(", "));

  // PT8
  assert.deepEqual(report.honesty, M322_HONESTY);
  assert.equal(report.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(report.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(report.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(report.honesty.virtualSiliconEvidenceOnly, true);
  assert.equal(report.honesty.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(report.honesty.scp4dStatus, "STUB_ONLY");
  assert.equal(report.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(report.honesty.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(report.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.honesty.physicalBoardStatus, "needs real board");
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  console.log("PT8 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), physical board \"needs real board\")");

  // PT9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M322_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "PT9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PT9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "PT9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M322_FILES.includes(p), "PT9: unexpected change " + p);
    for (const f of M322_FILES) assert.ok(changed.has(f), "PT9: expected new file " + f);
  }
  console.log(
    "PT9 PASS: banned-term, escape-type, and protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M322 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // PT10
  const second = await buildM322PipelineConversionTelemetryReport();
  assert.equal(JSON.stringify(report), JSON.stringify(second), "PT10: byte-identical report");
  assert.equal(report.m322PipelineTelemetryManifestSha256, second.m322PipelineTelemetryManifestSha256, "PT10: stable");
  assert.match(report.m322PipelineTelemetryManifestSha256, HEX64);
  console.log("PT10 PASS: two builds byte-identical m322PipelineTelemetryManifestSha256=" + report.m322PipelineTelemetryManifestSha256);
  console.log("m322PipelineTelemetryManifestSha256: " + report.m322PipelineTelemetryManifestSha256);
  console.log("RESULT: PT1-PT10 completed");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
