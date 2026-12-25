/**
 * M341 verification suite (AF1-AF10): Agent-Native Distributed Fabric Advancement Contract.
 * PR 14 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M341_ALLOWED_TRANSITIONS,
  M341_CONTRACT,
  M341_GOVERNANCE,
  M341_HONESTY,
  M341_PROTECTED_PATH_PREFIXES,
  buildM341AgentNativeFabricContractReport,
  canonicalJson,
  evaluateM341Transition,
  recomputeTrailDigest,
  runM341AdversarialProbes,
  sha256Hex,
} from "../src/lib/distributed-fabric/m341-agent-native-fabric-contract";

const ROOT = process.cwd();
const M341_FILES = [
  "src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts",
  "scripts/check-m341-agent-native-fabric-contract.ts",
];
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
const HEX64 = /^[0-9a-f]{64}$/;
const TOL = 1e-12;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function costSum(c: { computeCostUnits: number; memoryCostUnits: number; networkCostUnits: number; coordinationCostUnits: number; overheadCostUnits: number }): number {
  return c.computeCostUnits + c.memoryCostUnits + c.networkCostUnits + c.coordinationCostUnits + c.overheadCostUnits;
}

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM341AgentNativeFabricContractReport();
  const runs = report.canonicalRuns;

  // AF1
  assert.equal(M341_CONTRACT, "aethel.distributed-fabric.m341-agent-native-fabric-contract/1", "AF1: contract");
  assert.equal(report.contract, M341_CONTRACT);
  assert.equal(runs.length, 2, "AF1: two canonical runs");
  const full = runs[0];
  const direct = runs[1];
  assert.deepEqual([...full.stageTrajectory], ["START", "PROPOSED", "SIMULATED_FOUNDRY_OPTIONAL", "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED"]);
  assert.deepEqual([...direct.stageTrajectory], ["START", "PROPOSED", "CPU_LIVE_FABRIC_VERIFIED", "CANDIDATE_SUBMITTED"]);
  assert.equal(full.pathKind, "FULL_4_STAGE_WITH_OPTIONAL_FOUNDRY");
  assert.equal(direct.pathKind, "DIRECT_3_STAGE_FOUNDRY_SKIPPED");
  for (const run of runs) {
    assert.equal(run.reachedCandidateSubmitted, true, "AF1: " + run.runId + " submitted");
    assert.ok(run.steps.every((s) => s.accepted && s.reasonCode === "ACCEPTED"), "AF1: all steps accepted " + run.runId);
    assert.ok(run.transitionTrailDigestSha256 !== null && HEX64.test(run.transitionTrailDigestSha256), "AF1: trail digest hex");
    assert.equal(run.trailDigestRecomputes, true, "AF1: trail recomputes");
    assert.equal(recomputeTrailDigest(run.transitionTrail), run.transitionTrailDigestSha256, "AF1: independent trail recompute");
    assert.equal(run.transitionTrail.length, run.steps.length, "AF1: one trail entry per step");
  }
  assert.notEqual(full.transitionTrailDigestSha256, direct.transitionTrailDigestSha256, "AF1: distinct trails");
  assert.ok(full.foundryEvidence !== null, "AF1: full path carries Foundry guidance");
  assert.equal(direct.foundryEvidence, null, "AF1: direct path has no Foundry step");
  assert.equal(report.foundryStepOptional, true);
  assert.ok(M341_ALLOWED_TRANSITIONS.some((t) => t.from === "PROPOSED" && t.to === "CPU_LIVE_FABRIC_VERIFIED"), "AF1: direct transition allowed");
  results.AF1 = "PASS";
  console.log(
    "AF1 PASS: contract " + M341_CONTRACT + "; full 4-stage path " + full.stageTrajectory.join(" -> ") +
      " (trail " + full.transitionTrailDigestSha256 + "); direct 3-stage path " + direct.stageTrajectory.join(" -> ") +
      " (trail " + direct.transitionTrailDigestSha256 + "); both reach CANDIDATE_SUBMITTED with recomputable SHA-256 trail digests",
  );

  // AF2
  for (const run of runs) {
    assert.equal(run.passedCpuLiveFabricVerified, true, "AF2: passed CPU_LIVE_FABRIC_VERIFIED " + run.runId);
    const idxVerified = run.transitionTrail.findIndex((e) => e.toStage === "CPU_LIVE_FABRIC_VERIFIED");
    const idxSubmit = run.transitionTrail.findIndex((e) => e.toStage === "CANDIDATE_SUBMITTED");
    assert.ok(idxVerified >= 0 && idxSubmit === idxVerified + 1, "AF2: submission immediately follows CPU_LIVE verification");
    const v = run.cpuLiveVerification;
    assert.ok(v !== null, "AF2: verification record present");
    assert.equal(v.provenance, "CPU_LIVE");
    assert.equal(v.cpuLiveGatePassed, true);
    assert.equal(v.parityVerified, true);
    assert.equal(v.baselineOutputSha256, v.candidateOutputSha256, "AF2: output parity");
    assert.ok(v.valueRatio > 1.0, "AF2: valueRatio > 1");
    assert.ok(v.candidateValue > v.baselineValue, "AF2: candidateValue > baselineValue");
    assert.ok(Math.abs(v.candidateValue / v.baselineValue - v.valueRatio) <= TOL, "AF2: ratio consistent");
  }
  assert.equal(report.cpuLiveVerificationMandatory, true);
  results.AF2 = "PASS";
  console.log(
    "AF2 PASS: mandatory CPU_LIVE invariant holds for both submitted candidates (cpuLiveGatePassed === true, parityVerified === true, valueRatio " +
      runs.map((r) => (r.cpuLiveVerification ? r.cpuLiveVerification.valueRatio.toFixed(4) : "n/a")).join(" / ") + " > 1.0)",
  );

  // AF3
  const fe = full.foundryEvidence;
  assert.ok(fe !== null);
  assert.equal(fe.substrate, "SIMULATION_ONLY");
  assert.equal(fe.evidenceOnly, true);
  assert.equal(fe.canOverrideCpuGate, false);
  assert.equal(M341_ALLOWED_TRANSITIONS.some((t) => t.from === "SIMULATED_FOUNDRY_OPTIONAL" && t.to === "CANDIDATE_SUBMITTED"), false);
  assert.equal(M341_ALLOWED_TRANSITIONS.some((t) => t.from === "PROPOSED" && t.to === "CANDIDATE_SUBMITTED"), false);
  for (const p of report.adversarialProbes.filter((x) => x.probeId === "AF-P02" || x.probeId === "AF-P03" || x.probeId === "AF-P30")) {
    assert.equal(p.rejectedFailClosed, true, "AF3: " + p.probeId);
  }
  // Foundry guidance with an inflated simulated ratio cannot rescue a failing CPU_LIVE candidate.
  const badProposal = evaluateM341Transition({
    agentId: "agent-check",
    candidateId: "cand-check-bad",
    fromStage: "START",
    toStage: "PROPOSED",
    policyHypothesis: { ...report.baselinePolicy },
    targetPaths: ["src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts"],
  });
  assert.equal(badProposal.accepted, true);
  const badFoundry = evaluateM341Transition({
    agentId: "agent-check",
    candidateId: "cand-check-bad",
    fromStage: "PROPOSED",
    toStage: "SIMULATED_FOUNDRY_OPTIONAL",
    session: badProposal.session,
    foundryEvidence: { candidateId: "cand-check-bad", substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false, topologyHint: "dragonfly", simulatedValueRatio: 99 },
  });
  assert.equal(badFoundry.accepted, true);
  const badVerify = evaluateM341Transition({
    agentId: "agent-check",
    candidateId: "cand-check-bad",
    fromStage: "SIMULATED_FOUNDRY_OPTIONAL",
    toStage: "CPU_LIVE_FABRIC_VERIFIED",
    session: badFoundry.session,
  });
  assert.equal(badVerify.accepted, false, "AF3: inflated Foundry guidance cannot rescue baseline-equivalent candidate");
  assert.equal(badVerify.nextStage, "REJECTED");
  results.AF3 = "PASS";
  console.log("AF3 PASS: Foundry step strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false; no transition from PROPOSED or SIMULATED_FOUNDRY_OPTIONAL to CANDIDATE_SUBMITTED; inflated simulated ratio (" + badVerify.reasonCode + ") cannot rescue a non-improving CPU_LIVE candidate");

  // AF4
  assert.deepEqual(report.governance, M341_GOVERNANCE);
  assert.equal(report.governance.autoMergeAllowed, false);
  assert.equal(report.governance.externalCommunicationAllowed, false);
  assert.equal(report.governance.humanReviewRequired, true);
  assert.equal(report.governance.canModifyProtectedPaths, false);
  assert.equal(report.governance.noExternalCeilingAssumed, true);
  for (const run of runs) assert.deepEqual(run.governance, M341_GOVERNANCE, "AF4: run governance " + run.runId);
  for (const prefix of ["src/acv", "src/core", "src/lib/level4", "hw/scp4d", "db/migrations", "reports", "fixtures", "src/lib/customer-execution"]) {
    assert.ok(M341_PROTECTED_PATH_PREFIXES.includes(prefix), "AF4: protected prefix " + prefix);
  }
  results.AF4 = "PASS";
  console.log("AF4 PASS: governance invariants hold (autoMergeAllowed false, externalCommunicationAllowed false, humanReviewRequired true, canModifyProtectedPaths false, noExternalCeilingAssumed true); protected prefixes " + M341_PROTECTED_PATH_PREFIXES.join(", "));

  // AF5
  const residuals: string[] = [];
  for (const run of runs) {
    const v = run.cpuLiveVerification;
    assert.ok(v !== null);
    const rb = Math.abs(costSum(v.baselineCosts) - v.baselineTotalCostUnits);
    const rc = Math.abs(costSum(v.candidateCosts) - v.candidateTotalCostUnits);
    assert.ok(rb <= TOL, "AF5: baseline conserved");
    assert.ok(rc <= TOL, "AF5: candidate conserved");
    assert.ok(v.baselineConservationResidual <= TOL && v.candidateConservationResidual <= TOL);
    residuals.push(run.runId + "=" + Math.max(rb, rc));
  }
  results.AF5 = "PASS";
  console.log("AF5 PASS: exact 5-term cost conservation (residual <= 1e-12) across verified transitions: " + residuals.join(", "));

  // AF6
  const probes = runM341AdversarialProbes();
  assert.ok(probes.length >= 16, "AF6: at least 16 probes");
  assert.equal(probes.length, report.adversarialProbeCount);
  for (const p of probes) {
    assert.equal(p.rejectedFailClosed, true, "AF6: " + p.probeId + " " + p.description + " expected " + p.expectedReasonCode + " got " + p.observedReasonCode);
    assert.equal(p.nextStage, "REJECTED");
    assert.match(p.observedReasonCode, /^REJECTED_/);
  }
  assert.equal(report.allAdversarialProbesRejectedFailClosed, true);
  assert.equal(report.adversarialProbesRejectedCount, probes.length);
  const codes = new Set(probes.map((p) => p.observedReasonCode));
  results.AF6 = "PASS";
  console.log("AF6 PASS: " + probes.length + "/" + probes.length + " adversarial probes rejected fail-closed with explicit rejection codes (" + codes.size + " distinct codes)");

  // AF7
  assert.deepEqual(report.honesty, M341_HONESTY);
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
  results.AF7 = "PASS";
  console.log('AF7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly, canOverrideCpuGate false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // AF8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M341_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "AF8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "AF8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "AF8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.length > 0, "AF8: imports found " + rel);
    for (const imp of imports) {
      assert.ok(imp.startsWith("node:") || imp === "../src/lib/distributed-fabric/m341-agent-native-fabric-contract.ts" || imp === "../src/lib/distributed-fabric/m341-agent-native-fabric-contract", "AF8: self-contained import " + imp + " in " + rel);
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M341_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "AF8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M341_FILES].sort(), "AF8: single-PR diff allowlist exactly the 2 new M341 files");
  } else {
    for (const f of M341_FILES) assert.ok(existsSync(path.join(ROOT, f)), "AF8: M341 file present " + f);
  }
  results.AF8 = "PASS";
  console.log(
    "AF8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M341 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // AF9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "AF9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "AF9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "AF9: byte-identical " + s);
  }
  results.AF9 = "PASS";
  console.log("AF9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // AF10
  const second = buildM341AgentNativeFabricContractReport();
  const { m341AgentNativeFabricContractManifestSha256: d1, ...body1 } = report;
  const { m341AgentNativeFabricContractManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "AF10: digest is canonical hash of body");
  assert.equal(d1, d2, "AF10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "AF10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.AF10 = "PASS";
  console.log("AF10 PASS: builder run twice produced byte-identical m341AgentNativeFabricContractManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m341AgentNativeFabricContractManifestSha256: " + d1);
  console.log("adversarialProbesRejected: " + report.adversarialProbesRejectedCount + "/" + report.adversarialProbeCount);
  console.log("RESULT: AF1-AF10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
