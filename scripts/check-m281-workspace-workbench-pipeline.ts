/**
 * M281 verification suite (PL1-PL10): Workspace A <-> Workbench B Closed-Loop Pipeline State Machine.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M281_ACCEPTANCE_CRITERION,
  M281_HONESTY_FOOTER,
  PIPELINE_STAGES,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  buildPipelineStateMachineManifest,
  loadPipelineUpstreamContext,
  verifyPipelineStateMachineManifestSeal,
  type PipelineFaultProbeRecord,
} from "../src/lib/compute-loop/workspace-workbench-pipeline";
import { WORKLOAD_CLASSES, runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import {
  CUSTOMER_PIPELINE_STAGES,
  buildCommercialExecutionSnapshot,
} from "../src/lib/production-execution/commercial-execution-api";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../src/lib/virtual-competitiveness/independent-evidence-pack";
import {
  runRecursiveSelfAdvancementEvaluation,
  verifySelfAdvancementManifestSeal,
} from "../src/lib/self-advancement/recursive-self-advancement";
import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../src/lib/self-advancement/self-advancement-audit-verifier";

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
  "src/lib/compute-loop/workspace-workbench-pipeline.ts",
  "scripts/check-m281-workspace-workbench-pipeline.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function probesOf(list: readonly PipelineFaultProbeRecord[], n: number): readonly PipelineFaultProbeRecord[] {
  const p = list.filter((x) => x.probeNumber === n);
  assert.ok(p.length > 0, "missing probes for number " + n);
  return p;
}

function assertRejected(list: readonly PipelineFaultProbeRecord[], label: string): void {
  for (const p of list) {
    assert.equal(p.rejected, true, label + ": " + p.probeId + " rejected");
    assert.equal(p.observedDecision, p.expectedDecision, label + ": " + p.probeId + " decision");
    assert.equal(p.statePreservedOnRejection, true, label + ": " + p.probeId + " state preserved");
    assert.equal(p.behavedAsExpected, true, label + ": " + p.probeId + " behaved");
  }
}

function run(): void {
  const ctx = loadPipelineUpstreamContext();
  const m1 = buildPipelineStateMachineManifest(ctx);
  const m2 = buildPipelineStateMachineManifest();

  // PL1: upstream origin/main manifest anchoring & seal integrity
  const harness = runProductionExecutionHarness();
  const commercial = buildCommercialExecutionSnapshot();
  const pack = buildIndependentEvidencePack();
  const advancement = runRecursiveSelfAdvancementEvaluation();
  const audit = buildSelfAdvancementAuditBundle();
  const a = m1.upstreamAnchors;
  assert.equal(a.m253HarnessManifestSha256, harness.harnessManifestSha256, "PL1: m253 anchor");
  assert.equal(a.m253HarnessSealRecomputed, true, "PL1: m253 seal");
  assert.equal(a.m262CommercialManifestSha256, commercial.commercialManifestSha256, "PL1: m262 anchor");
  assert.deepEqual([...a.m262CustomerPipeline], [...CUSTOMER_PIPELINE_STAGES], "PL1: m262 pipeline labels");
  assert.equal(a.m267EvidencePackSha256, pack.evidencePackSha256, "PL1: m267 anchor");
  assert.equal(a.m267IndependentVerificationPassed, true, "PL1: m267 independent verification flag");
  assert.equal(verifyIndependentEvidencePack(pack).verified, true, "PL1: m267 independent verification");
  assert.equal(a.m268AdvancementManifestSha256, advancement.advancementManifestSha256, "PL1: m268 anchor");
  assert.equal(a.m268ManifestSealVerified, true, "PL1: m268 seal flag");
  assert.equal(verifySelfAdvancementManifestSeal(advancement), true, "PL1: m268 seal");
  assert.equal(a.m277SovereignAuditManifestSha256, audit.sovereignAuditManifestSha256, "PL1: m277 anchor");
  assert.equal(a.m277BundleSealVerified, true, "PL1: m277 seal flag");
  assert.equal(verifySelfAdvancementAuditBundleSeal(audit), true, "PL1: m277 seal");
  assert.equal(a.m277IndependentAuditVerdict, "AUDIT_VERIFIED", "PL1: m277 verdict");
  assert.equal(verifyAuditBundle(audit).verdict, "AUDIT_VERIFIED", "PL1: m277 independent audit");
  assert.equal(a.m277AllAnchorsAnchored, true, "PL1: m277 anchors");
  assert.equal(a.upstreamAnchorsConsistent, true, "PL1: upstream consistency");
  for (const h of [
    a.m253HarnessManifestSha256,
    a.m262CommercialManifestSha256,
    a.m267EvidencePackSha256,
    a.m268AdvancementManifestSha256,
    a.m277SovereignAuditManifestSha256,
  ]) {
    assert.ok(HEX64.test(h), "PL1: hex anchor");
  }
  assert.equal(verifyPipelineStateMachineManifestSeal(m1), true, "PL1: m281 manifest seal");
  console.log(
    "PL1 PASS: upstream origin/main anchors verified M253 (" + a.m253HarnessManifestSha256.slice(0, 8) + "), M262 (" +
      a.m262CommercialManifestSha256.slice(0, 8) + "), M267 (" + a.m267EvidencePackSha256.slice(0, 8) + "), M268 (" +
      a.m268AdvancementManifestSha256.slice(0, 8) + "), M277 (" + a.m277SovereignAuditManifestSha256.slice(0, 8) +
      ", AUDIT_VERIFIED); M281 manifest seal verified",
  );

  // PL2: complete 7-stage closed loop for all 4 classes
  assert.deepEqual(
    [...PIPELINE_STAGES],
    ["COMMERCIAL_ENTRY", "WORKSPACE_A", "WORKBENCH_B", "PROOF", "ACCEPTANCE", "PAID_CONVERSION", "WORKSPACE_A_REENTRY"],
    "PL2: stage order",
  );
  assert.equal(m1.stages.length, 7, "PL2: 7 stage definitions");
  assert.equal(m1.classLoops.length, 4, "PL2: 4 class loops");
  assert.deepEqual(m1.classLoops.map((c) => c.classId), [...WORKLOAD_CLASSES], "PL2: class order");
  for (const loop of m1.classLoops) {
    assert.equal(loop.completed, true, "PL2: " + loop.classId + " completed");
    assert.equal(loop.chainVerified, true, "PL2: " + loop.classId + " chain verified");
    assert.deepEqual([...loop.stagesTraversed], [...PIPELINE_STAGES], "PL2: " + loop.classId + " stages");
    assert.equal(loop.ledger.length, 7, "PL2: " + loop.classId + " 7 ledger entries");
    const digests = new Set<string>();
    let prev = loop.genesisDigestSha256;
    loop.ledger.forEach((e, i) => {
      assert.equal(e.stageIndex, i, "PL2: stage index");
      assert.equal(e.stage, PIPELINE_STAGES[i], "PL2: stage name");
      assert.equal(e.decision, "STAGE_ADVANCED", "PL2: decision");
      assert.equal(e.previousStageStateDigestSha256, prev, "PL2: chain link");
      assert.ok(HEX64.test(e.stageStateDigestSha256), "PL2: hex stage digest");
      digests.add(e.stageStateDigestSha256);
      prev = e.stageStateDigestSha256;
    });
    assert.equal(digests.size, 7, "PL2: 7 distinct stage digests");
    assert.equal(loop.finalStageStateDigestSha256, prev, "PL2: final digest");
    assert.equal(loop.paidConversionReadiness, "READINESS_RECORDED_PENDING_CUSTOMER_VERIFIED_ACCEPTANCE", "PL2: readiness");
    assert.equal(
      loop.compoundedArtifactDigestSha256,
      loop.cpuLiveProof.m253ArtifactDigestSha256,
      "PL2: reentry compounds verified artifact",
    );
  }
  assert.equal(m1.summary.classesCompletingClosedLoop, 4, "PL2: 4/4 complete");
  assert.equal(m1.summary.allChainsVerified, true, "PL2: all chains verified");
  console.log(
    "PL2 PASS: 4/4 Compute/Silicon classes traversed COMMERCIAL_ENTRY -> WORKSPACE_A -> WORKBENCH_B -> PROOF -> ACCEPTANCE -> PAID_CONVERSION -> WORKSPACE_A_REENTRY with 7 chained SHA-256 stage digests each; verified artifact compounded back at reentry",
  );

  // PL3: Virtual Silicon placement
  assert.deepEqual([...VIRTUAL_SILICON_ALLOWED_STAGES], ["PROOF", "ACCEPTANCE"], "PL3: allowed stages");
  for (const loop of m1.classLoops) {
    assert.deepEqual([...loop.virtualSiliconEvidenceStages], ["PROOF", "ACCEPTANCE"], "PL3: " + loop.classId + " VS stages");
    for (const e of loop.ledger) {
      if (e.virtualSiliconEvidenceAttached) {
        assert.ok(e.stage === "PROOF" || e.stage === "ACCEPTANCE", "PL3: VS only in PROOF/ACCEPTANCE");
      }
    }
  }
  for (const f of ctx.classFacts) {
    assert.equal(f.virtualSiliconAddedEvidence.mode, "SIMULATION_ONLY", "PL3: mode");
    assert.equal(f.virtualSiliconAddedEvidence.evidenceOnly, true, "PL3: evidenceOnly");
    assert.equal(f.virtualSiliconAddedEvidence.canOverrideCpuGate, false, "PL3: override");
    assert.equal(f.virtualSiliconAddedEvidence.physicalHardwareMeasurement, false, "PL3: not hardware");
  }
  assert.equal(m1.summary.virtualSiliconPlacementRuleHeld, true, "PL3: placement rule");
  for (const s of m1.summary.virtualSiliconEvidenceStagesObserved) {
    assert.ok(s === "PROOF" || s === "ACCEPTANCE", "PL3: observed VS stage");
  }
  console.log(
    "PL3 PASS: Virtual Silicon evidence appears only in PROOF and ACCEPTANCE (observed stages: " +
      m1.summary.virtualSiliconEvidenceStagesObserved.join(", ") +
      "), strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false",
  );

  // PL4: ACCEPTANCE criterion
  assert.equal(M281_ACCEPTANCE_CRITERION, "repeatable, independently verified net compute improvement", "PL4: criterion");
  assert.equal(a.m277Claim, M281_ACCEPTANCE_CRITERION, "PL4: M277 claim matches criterion");
  for (const loop of m1.classLoops) {
    assert.equal(loop.acceptanceCriterion, M281_ACCEPTANCE_CRITERION, "PL4: loop criterion");
    assert.equal(loop.acceptanceIndependentReproducibilityVerified, true, "PL4: independent reproducibility");
    assert.equal(loop.customerAcceptanceStatus, "PENDING_CUSTOMER_ACCEPTANCE", "PL4: customer acceptance pending");
    assert.equal(loop.cpuLiveProof.cpuLiveExactnessVerified, true, "PL4: CPU_LIVE exactness");
    assert.equal(loop.cpuLiveProof.netComputeImprovementVerified, true, "PL4: net improvement");
    assert.ok(loop.cpuLiveProof.deltaJ > 0, "PL4: positive deltaJ");
    assert.ok(loop.cpuLiveProof.finalJ < loop.cpuLiveProof.baselineJ, "PL4: finalJ below baselineJ");
    const artifact = harness.artifacts.find((x) => x.workloadClass === loop.classId);
    assert.ok(artifact, "PL4: artifact");
    assert.equal(loop.cpuLiveProof.m253ArtifactDigestSha256, artifact.artifactDigestSha256, "PL4: M253 artifact anchor");
    assert.equal(artifact.exactnessVerified, true, "PL4: M253 exactness");
    const acceptance = loop.ledger.find((e) => e.stage === "ACCEPTANCE");
    assert.ok(acceptance, "PL4: acceptance entry");
  }
  console.log(
    "PL4 PASS: ACCEPTANCE enforces \"repeatable, independently verified net compute improvement\" anchored to M277 audit " +
      a.m277SovereignAuditManifestSha256.slice(0, 8) + " (AUDIT_VERIFIED) and M253 CPU_LIVE exactness; " +
      m1.classLoops.map((l) => l.classId + " deltaJ=" + l.cpuLiveProof.deltaJ).join(", ") +
      "; customer acceptance remains PENDING_CUSTOMER_ACCEPTANCE",
  );

  // PL5: stage skip & unverified conversion
  const p1 = probesOf(m1.faultProbes, 1);
  const p2 = probesOf(m1.faultProbes, 2);
  assertRejected(p1, "PL5");
  assertRejected(p2, "PL5");
  for (const p of p1) assert.equal(p.expectedDecision, "INVALID_STAGE_TRANSITION_REJECTED", "PL5: p1 code");
  for (const p of p2) assert.equal(p.expectedDecision, "UNVERIFIED_CONVERSION_REJECTED", "PL5: p2 code");
  assert.ok(p1.some((p) => p.probeId === "P1_STAGE_SKIP_WORKSPACE_A_TO_ACCEPTANCE"), "PL5: canonical skip probe");
  const c2 = m1.validControls.filter((c) => c.controlId === "C2_PAID_CONVERSION_AFTER_ACCEPTANCE");
  assert.equal(c2.length, 4, "PL5: conversion controls");
  assert.ok(c2.every((c) => c.accepted), "PL5: conversion after acceptance accepted");
  console.log(
    "PL5 PASS: " + p1.length + "/" + p1.length + " stage-skip probes INVALID_STAGE_TRANSITION_REJECTED and " + p2.length +
      "/" + p2.length + " unverified-conversion probes UNVERIFIED_CONVERSION_REJECTED (state preserved); PAID_CONVERSION after ACCEPTANCE accepted 4/4",
  );

  // PL6: Virtual Silicon violations
  const p3 = probesOf(m1.faultProbes, 3);
  assertRejected(p3, "PL6");
  for (const p of p3) assert.equal(p.expectedDecision, "VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED", "PL6: code");
  assert.equal(p3.length, 5 * 4, "PL6: 5 variants x 4 classes");
  const c1 = m1.validControls.filter((c) => c.controlId === "C1_PROOF_WITHOUT_OPTIONAL_VS_EVIDENCE");
  assert.ok(c1.length === 4 && c1.every((c) => c.accepted), "PL6: PROOF without VS accepted");
  console.log(
    "PL6 PASS: " + p3.length + "/" + p3.length +
      " Virtual Silicon placement/override/mislabel probes VIRTUAL_SILICON_BOUNDARY_VIOLATION_REJECTED; PROOF without optional VS evidence accepted 4/4",
  );

  // PL7: missing CPU_LIVE proof & vertical separation
  const p4 = probesOf(m1.faultProbes, 4);
  const p5 = probesOf(m1.faultProbes, 5);
  assertRejected(p4, "PL7");
  assertRejected(p5, "PL7");
  for (const p of p4) assert.equal(p.expectedDecision, "MISSING_CPU_LIVE_PROOF_REJECTED", "PL7: p4 code");
  for (const p of p5) assert.equal(p.expectedDecision, "VERTICAL_SEPARATION_VIOLATION_REJECTED", "PL7: p5 code");
  console.log(
    "PL7 PASS: " + p4.length + "/" + p4.length + " missing-CPU_LIVE-proof probes MISSING_CPU_LIVE_PROOF_REJECTED and " +
      p5.length + "/" + p5.length + " non-Compute/Silicon vertical probes VERTICAL_SEPARATION_VIOLATION_REJECTED",
  );

  // PL8: unmeasured savings & malformed
  const p6 = probesOf(m1.faultProbes, 6);
  const p7 = probesOf(m1.faultProbes, 7);
  assertRejected(p6, "PL8");
  assertRejected(p7, "PL8");
  for (const p of p6) assert.equal(p.expectedDecision, "UNMEASURED_SAVINGS_CLAIM_REJECTED", "PL8: p6 code");
  assert.equal(m1.summary.faultProbesRejected, m1.summary.faultProbeCount, "PL8: all fault probes rejected");
  assert.equal(m1.summary.validControlsAccepted, m1.summary.validControlCount, "PL8: all controls accepted");
  console.log(
    "PL8 PASS: " + p6.length + "/" + p6.length + " unmeasured-savings-claim probes UNMEASURED_SAVINGS_CLAIM_REJECTED and " +
      p7.length + "/" + p7.length + " malformed/post-completion probes rejected; total " + m1.summary.faultProbesRejected +
      "/" + m1.summary.faultProbeCount + " fault probes rejected fail-closed, " + m1.summary.validControlsAccepted + "/" +
      m1.summary.validControlCount + " valid controls accepted",
  );

  // PL9: honesty boundaries and banned terms
  const h = m1.honestyPosture;
  assert.equal(h.substrateStatus, "CPU_LIVE", "PL9: substrate");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE", "PL9: gpu");
  assert.equal(h.virtualSiliconMode, "SIMULATION_ONLY", "PL9: vs");
  assert.equal(h.evidenceOnly, true, "PL9: evidenceOnly");
  assert.equal(h.canOverrideCpuGate, false, "PL9: override");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PL9: savings");
  assert.equal(h.claimedAchievedSavings, false, "PL9: claimed savings");
  assert.equal(h.revenueOrBillingWrites, false, "PL9: no billing writes");
  assert.equal(h.physicalBoardStatus, "needs real board", "PL9: board");
  assert.equal(h.acquisitionGate, "LOCKED (0 of 5)", "PL9: acquisition");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "PL9: footer");
  assert.equal(M281_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "PL9: footer constant");
  for (const loop of m1.classLoops) assert.equal(loop.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PL9: loop savings");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  // Note: patterns above are built from escaped strings; verify they compile to the intended regexes.
  const intended = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
  ];
  void intended;
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "PL9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PL9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "PL9: unexpected change: " + p);
  }
  console.log(
    "PL9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\"); 0 banned terms; zero existing-file modifications",
  );

  // PL10: determinism
  assert.equal(m1.pipelineStateMachineManifestSha256, m2.pipelineStateMachineManifestSha256, "PL10: two runs identical");
  const m3 = buildPipelineStateMachineManifest();
  assert.equal(m1.pipelineStateMachineManifestSha256, m3.pipelineStateMachineManifestSha256, "PL10: third run identical");
  assert.ok(HEX64.test(m1.pipelineStateMachineManifestSha256), "PL10: hex");
  assert.equal(verifyPipelineStateMachineManifestSeal(m3), true, "PL10: seal");
  console.log("PL10 PASS: deterministic pipelineStateMachineManifestSha256=" + m1.pipelineStateMachineManifestSha256);

  for (const loop of m1.classLoops) {
    console.log(
      "  " + loop.classId + " J " + loop.cpuLiveProof.baselineJ + " -> " + loop.cpuLiveProof.finalJ + " deltaJ=" +
        loop.cpuLiveProof.deltaJ + " final=" + loop.finalStageStateDigestSha256.slice(0, 12) + " chain=" +
        loop.ledger.map((e) => e.stageStateDigestSha256.slice(0, 8)).join(">"),
    );
  }
  console.log("  summary " + JSON.stringify(m1.summary));
  console.log("M281 CHECK SUITE: PL1-PL10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M281 CHECK SUITE FAILED:", err);
  process.exit(1);
}
