/**
 * M318 verification suite (PS318_1-PS318_10): Commercial Pilot Scoping & Acceptance
 * Criteria Engine. PR 11 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M318_ACCEPTANCE_CRITERION,
  M318_CONTRACT,
  M318_CORE_METRIC,
  M318_HONESTY,
  M318_PIPELINE_STAGE_NAMES,
  M318_REFERENCE_INPUTS,
  M318_SELF_TEST_LABEL,
  M318_VC_DEFINITION,
  buildM318AdversarialInputs,
  buildM318CommercialPilotScopingReport,
  buildM318ReadinessSelfTests,
  buildPilotScopeContract,
  computePilotContractSha256,
  evaluatePilotReadiness,
  verifyPilotScopeContract,
  type ObservedCpuLiveRun,
  type PilotScopeContract,
} from "../src/lib/product-studio/commercial-pilot-scoping-engine";

const ROOT = process.cwd();
const M318_FILES = [
  "src/lib/product-studio/commercial-pilot-scoping-engine.ts",
  "scripts/check-m318-commercial-pilot-scoping-engine.ts",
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

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function mustContract(i: number): PilotScopeContract {
  const r = buildPilotScopeContract(M318_REFERENCE_INPUTS[i]);
  assert.equal(r.accepted, true, "reference pilot " + i + " accepted");
  assert.ok(r.contract, "reference pilot " + i + " contract present");
  return r.contract as PilotScopeContract;
}

function main(): void {
  const report = buildM318CommercialPilotScopingReport();
  assert.equal(report.contract, M318_CONTRACT);
  assert.equal(M318_CONTRACT, "aethel.product-studio.commercial-pilot-scoping-engine/1");
  const contracts = [mustContract(0), mustContract(1), mustContract(2)];

  // PS318_1
  const expectedVerticals = ["compute-silicon", "telemetry-governance", "physical-ai-robotics"];
  assert.equal(report.referencePilots.length, 3);
  contracts.forEach((c, i) => {
    assert.equal(c.vertical, expectedVerticals[i], "PS318_1: vertical " + i);
    assert.equal(c.verticalStage, i + 1, "PS318_1: vertical stage " + i);
    assert.equal(c.executionSubstrate, "CPU_LIVE", "PS318_1: substrate " + i);
    assert.match(c.pilotContractSha256, HEX64, "PS318_1: digest " + i);
    assert.equal(computePilotContractSha256(c), c.pilotContractSha256, "PS318_1: digest recomputes " + i);
    assert.equal(verifyPilotScopeContract(c), true, "PS318_1: contract verifies " + i);
    assert.equal(report.referencePilots[i].pilotContractSha256, c.pilotContractSha256);
    assert.equal(report.referencePilots[i].accepted, true);
  });
  assert.equal(new Set(contracts.map((c) => c.pilotContractSha256)).size, 3, "PS318_1: distinct digests");
  const tampered = { ...contracts[0], workloadFamily: "tampered-workload" };
  assert.equal(verifyPilotScopeContract(tampered), false, "PS318_1: tampered contract fails verification");
  console.log(
    "PS318_1 PASS: Stage 1/2/3 reference pilot contracts generated on CPU_LIVE with valid 64-hex pilotContractSha256 (" +
      contracts.map((c) => c.vertical + "=" + c.pilotContractSha256.slice(0, 12)).join(", ") +
      "); tampered contract fails digest verification",
  );

  // PS318_2
  for (const c of contracts) {
    assert.equal(c.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
    assert.equal(c.coreMetric, "Verified useful outcomes / Total compute cost");
    assert.equal(c.vcDefinition, "VC = Verified Useful Outcomes / Total Cost of Compute");
    assert.equal(c.thresholds.executionSubstrate, "CPU_LIVE");
    assert.ok(c.thresholds.minRepeatableRuns >= 2);
    assert.ok(c.thresholds.minNetVcImprovementPct > 0);
    assert.equal(c.thresholds.exactOutputParityRequired, true);
    assert.equal(c.thresholds.independentVerifierRequired, true);
  }
  assert.equal(M318_ACCEPTANCE_CRITERION, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(M318_CORE_METRIC, "Verified useful outcomes / Total compute cost");
  assert.equal(M318_VC_DEFINITION, "VC = Verified Useful Outcomes / Total Cost of Compute");
  assert.equal(report.acceptanceCriterion, M318_ACCEPTANCE_CRITERION);
  assert.equal(report.coreMetric, M318_CORE_METRIC);
  console.log(
    "PS318_2 PASS: verbatim criterion \"demonstrate repeatable, independently verified net compute improvement\" and core metric \"Verified useful outcomes / Total compute cost\" present in every contract",
  );

  // PS318_3
  const expectedOrder = [
    "Commercial Entry",
    "Workspace A",
    "Workbench B",
    "Proof",
    "Acceptance",
    "Paid Conversion",
    "Workspace A Re-entry",
  ];
  assert.deepEqual([...M318_PIPELINE_STAGE_NAMES], expectedOrder);
  for (const c of contracts) {
    assert.equal(c.pipelineStages.length, 7, "PS318_3: 7 stages");
    assert.deepEqual(c.pipelineStages.map((s) => s.stage), expectedOrder, "PS318_3: exact order");
    assert.deepEqual(c.pipelineStages.map((s) => s.order), [1, 2, 3, 4, 5, 6, 7]);
    assert.equal(c.pipelinePath, expectedOrder.join(" -> "));
    for (const s of c.pipelineStages) {
      const vsStage = s.stage === "Proof" || s.stage === "Acceptance";
      assert.equal(s.virtualSiliconEvidenceAllowed, vsStage, "PS318_3: VS allowed only Proof/Acceptance at " + s.stage);
      assert.equal(s.virtualSiliconEvidenceRequested, vsStage && c.includeOptionalVirtualSiliconEvidence);
      assert.equal(s.virtualSiliconEvidenceOnly, true);
      assert.equal(s.virtualSiliconCanOverrideCpuGate, false);
    }
    assert.equal(c.virtualSiliconPolicy.status, "SIMULATION_ONLY");
    assert.equal(c.virtualSiliconPolicy.evidenceOnly, true);
    assert.equal(c.virtualSiliconPolicy.canOverrideCpuGate, false);
    assert.deepEqual([...c.virtualSiliconPolicy.allowedStages], ["Proof", "Acceptance"]);
  }
  assert.equal(contracts[1].includeOptionalVirtualSiliconEvidence, false);
  assert.equal(contracts[1].pipelineStages.some((s) => s.virtualSiliconEvidenceRequested), false);
  console.log(
    "PS318_3 PASS: all 7 pipeline stages in exact order (Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion -> Workspace A Re-entry); Virtual Silicon evidence allowed ONLY on Proof and Acceptance (evidenceOnly: true, canOverrideCpuGate: false)",
  );

  // PS318_4
  const probes = buildM318AdversarialInputs();
  const required: Record<string, string> = {
    simulationOnlySubstrate: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
    gpuSubstrate: "REJECTED_NON_CPU_LIVE_SUBSTRATE",
    singleRunThreshold: "REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD",
    zeroImprovementThreshold: "REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD",
    independentVerifierWaived: "REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT",
    outputParityWaived: "REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT",
  };
  for (const [id, code] of Object.entries(required)) {
    const p = probes.find((x) => x.probeId === id);
    assert.ok(p, "PS318_4: probe " + id);
    const r = buildPilotScopeContract(p.input);
    assert.equal(r.accepted, false, "PS318_4: " + id + " rejected");
    assert.equal(r.rejectionReason, code, "PS318_4: " + id + " code");
    assert.equal(r.contract, null);
  }
  for (const p of report.adversarialProbes) assert.equal(p.passed, true, "PS318_4: report probe " + p.probeId);
  assert.equal(report.adversarialAllRejected, true);
  const base = M318_REFERENCE_INPUTS[0];
  const extra: [Record<string, unknown>, string][] = [
    [{ minRepeatableRuns: 2.5 }, "REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD"],
    [{ minRepeatableRuns: undefined }, "REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD"],
    [{ minNetVcImprovementPct: -3 }, "REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD"],
    [{ minNetVcImprovementPct: Number.NaN }, "REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD"],
    [{ independentVerifierRequired: undefined }, "REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT"],
    [{ exactOutputParityRequired: "true" }, "REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT"],
    [{ vertical: "unknown-vertical" }, "REJECTED_UNKNOWN_VERTICAL"],
    [{ pilotId: "" }, "REJECTED_INVALID_PILOT_IDENTITY"],
    [{ executionSubstrate: undefined }, "REJECTED_NON_CPU_LIVE_SUBSTRATE"],
  ];
  for (const [ov, code] of extra) {
    const r = buildPilotScopeContract({ ...base, ...(ov as object) } as typeof base);
    assert.equal(r.accepted, false, "PS318_4 extra: " + JSON.stringify(ov));
    assert.equal(r.rejectionReason, code, "PS318_4 extra code: " + JSON.stringify(ov));
  }
  console.log(
    "PS318_4 PASS: adversarial invalid scopes fail closed (SIMULATION_ONLY/GPU substrate -> REJECTED_NON_CPU_LIVE_SUBSTRATE, minRepeatableRuns: 1 -> REJECTED_INSUFFICIENT_REPEATABILITY_THRESHOLD, minNetVcImprovementPct: 0 -> REJECTED_NON_POSITIVE_IMPROVEMENT_THRESHOLD, independentVerifierRequired: false -> REJECTED_MISSING_INDEPENDENT_VERIFIER_REQUIREMENT, exactOutputParityRequired: false -> REJECTED_MISSING_OUTPUT_PARITY_REQUIREMENT); " +
      extra.length +
      " extra malformed inputs also rejected",
  );

  // PS318_5
  const c0 = contracts[0];
  const cases = buildM318ReadinessSelfTests(c0);
  const byId = new Map(cases.map((c) => [c.caseId, evaluatePilotReadiness(c.contract, c.runs)]));
  const zero = byId.get("zeroRuns");
  const one = byId.get("oneRun");
  assert.ok(zero && one);
  assert.equal(zero.readinessStatus, "AWAITING_CUSTOMER_CPU_LIVE_RUN");
  assert.equal(zero.readyForCustomerAcceptanceSignOff, false);
  assert.equal(one.readinessStatus, "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN");
  assert.equal(byId.get("duplicateRunId")?.readinessStatus, "INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN");
  assert.equal(byId.get("parityFailed")?.readinessStatus, "REJECTED_OUTPUT_PARITY_FAILED");
  assert.equal(byId.get("parityMissing")?.readinessStatus, "REJECTED_OUTPUT_PARITY_FAILED");
  assert.equal(byId.get("vcRegression")?.readinessStatus, "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD");
  assert.equal(byId.get("noImprovement")?.readinessStatus, "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD");
  assert.equal(byId.get("belowContractThreshold")?.readinessStatus, "REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD");
  const ready = byId.get("twoDistinctRunsPass");
  assert.ok(ready);
  assert.equal(ready.readinessStatus, "READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF");
  assert.equal(ready.readyForCustomerAcceptanceSignOff, true);
  assert.equal(ready.distinctAcceptedRunCount, 2);
  assert.ok(ready.minObservedNetVcImprovementPct !== null && ready.minObservedNetVcImprovementPct >= c0.thresholds.minNetVcImprovementPct);
  for (const e of ready.evaluations) {
    assert.equal(e.accepted, true);
    assert.ok(e.baselineVc !== null && e.candidateVc !== null && e.netVcImprovementPct !== null);
    assert.ok(Math.abs(((e.candidateVc as number) / (e.baselineVc as number) - 1) * 100 - (e.netVcImprovementPct as number)) < 1e-9);
  }
  for (const c of cases) {
    const r = byId.get(c.caseId);
    assert.ok(r);
    assert.equal(r.readinessStatus, c.expected, "PS318_5: case " + c.caseId);
    assert.equal(r.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PS318_5: platform default " + c.caseId);
    assert.equal(r.defaultPlatformCustomerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  assert.equal(evaluatePilotReadiness(null, []).readinessStatus, "REJECTED_INVALID_PILOT_CONTRACT");
  assert.equal(evaluatePilotReadiness(c0, undefined as unknown as readonly ObservedCpuLiveRun[]).readinessStatus, "AWAITING_CUSTOMER_CPU_LIVE_RUN");
  for (const t of report.readinessSelfTests) {
    assert.equal(t.label, M318_SELF_TEST_LABEL);
    assert.equal(t.passed, true, "PS318_5: report self-test " + t.caseId);
  }
  assert.equal(report.readinessSelfTestsAllPassed, true);
  assert.equal(c0.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "PS318_5: contract unchanged after ready verdict");
  console.log(
    "PS318_5 PASS: 0 runs -> AWAITING_CUSTOMER_CPU_LIVE_RUN; 1 run (and duplicate runId) -> INCOMPLETE_NEEDS_REPEATABLE_SECOND_RUN; parity failure/missing -> REJECTED_OUTPUT_PARITY_FAILED; VC regression/no gain/below threshold -> REJECTED_NET_VC_IMPROVEMENT_BELOW_THRESHOLD; 2 distinct passing runs -> READY_FOR_CUSTOMER_ACCEPTANCE_SIGN_OFF (scoped only, minObservedNetVcImprovementPct=" +
      (ready.minObservedNetVcImprovementPct as number).toFixed(4) +
      "); " +
      cases.length +
      " self-test cases labeled " +
      M318_SELF_TEST_LABEL,
  );

  // PS318_6
  for (const c of contracts) {
    assert.equal(c.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(c.achievedSavingsClaimed, false);
  }
  for (const p of report.referencePilots) assert.equal(p.contract?.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.realCustomerRunCount, 0);
  const serialized = JSON.stringify(report);
  for (const claim of ["SAVINGS_ACHIEVED", "CUSTOMER_SAVINGS_VERIFIED", "achievedSavingsClaimed\":true"]) {
    assert.equal(serialized.includes(claim), false, "PS318_6: no achieved-savings claim " + claim);
  }
  console.log("PS318_6 PASS: customerSavingsStatus === \"UNMEASURED_UNTIL_CUSTOMER_RUN\" on all generated contracts and the report (realCustomerRunCount=0, zero achieved-savings claims)");

  // PS318_7
  for (const c of contracts) assert.equal(c.frontPageOwner, "compute-silicon");
  assert.equal(report.frontPageOwner, "compute-silicon");
  assert.equal(contracts[0].verticalStage, 1);
  assert.match(contracts[0].verticalStageLabel, /Stage 1: Compute\/Silicon/);
  assert.equal(contracts[1].verticalStage, 2);
  assert.equal(contracts[2].verticalStage, 3);
  console.log("PS318_7 PASS: Compute/Silicon remains designated Stage 1 front-page owner (frontPageOwner: \"compute-silicon\"); Stage 2 Telemetry/Governance and Stage 3 Physical AI/Robotics scoped as separate verticals");

  // PS318_8
  const h = report.honesty;
  assert.deepEqual(h, M318_HONESTY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  for (const c of contracts) assert.deepEqual(c.honesty, M318_HONESTY);
  console.log(
    "PS318_8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")",
  );

  // PS318_9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M318_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "PS318_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PS318_9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "PS318_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M318_FILES.includes(p), "PS318_9: unexpected change " + p);
    for (const f of M318_FILES) assert.ok(changed.has(f), "PS318_9: expected new file " + f);
  }
  console.log(
    "PS318_9 PASS: banned-term, escape-type, and protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M318 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // PS318_10
  const second = buildM318CommercialPilotScopingReport();
  assert.equal(JSON.stringify(report), JSON.stringify(second), "PS318_10: byte-identical report");
  assert.equal(report.m318PilotScopingManifestSha256, second.m318PilotScopingManifestSha256, "PS318_10: stable");
  assert.match(report.m318PilotScopingManifestSha256, HEX64);
  console.log("PS318_10 PASS: two builds byte-identical m318PilotScopingManifestSha256=" + report.m318PilotScopingManifestSha256);
  console.log("m318PilotScopingManifestSha256: " + report.m318PilotScopingManifestSha256);
  console.log("RESULT: PS318_1-PS318_10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
