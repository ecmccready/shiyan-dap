/**
 * M361 verification suite (WL361_1-WL361_10): Agent-Acquisition Growth Model & Commercial Conversion Bridge.
 * PR 14 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M361_ACQUISITION_CHANNELS,
  M361_CONTRACT,
  M361_HONESTY,
  M361_LIVE_IMPORTED_MODULES,
  M361_NEW_FILES,
  M361_REQUEST_CONTRACT,
  PIPELINE_STAGES,
  buildM361AgentGrowthConversionManifest,
  buildM361CanonicalChannelRequest,
  buildM361RehearsalRequest,
  canonicalJson,
  canonicalSha256,
  computeM361RequestDigest,
  evaluateCommercialConversionBridge,
  loadM361UpstreamEvidence,
  type M361RejectionCode,
} from "../src/lib/agent-workload-loop/m361-agent-growth-conversion-bridge";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "src/lib/distributed-fabric/",
  "src/lib/agent-workload-loop/m348-",
  "src/lib/agent-workload-loop/m349-",
  "src/lib/agent-workload-loop/m350-",
  "src/lib/agent-workload-loop/m351-",
  "src/lib/agent-workload-loop/m352-",
  "src/lib/agent-workload-loop/m353-",
  "src/lib/agent-workload-loop/m354-",
  "src/lib/agent-workload-loop/m355-",
  "src/lib/agent-workload-loop/m356-",
  "src/lib/agent-workload-loop/m357-",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function flipHex(d: string): string {
  return (d[0] === "0" ? "1" : "0") + d.slice(1);
}

interface Probe {
  readonly id: string;
  readonly request: unknown;
  readonly expectCode?: M361RejectionCode;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const upstream = await loadM361UpstreamEvidence();
  const manifest = await buildM361AgentGrowthConversionManifest();

  // WL361_1 contract, 7-stage pipeline, transition rules
  assert.equal(M361_CONTRACT, "aethel.agent-workload-loop.m361-agent-growth-conversion-bridge/1");
  assert.deepEqual(
    [...PIPELINE_STAGES],
    [
      "AGENT_INTAKE",
      "WORKSPACE_A_PROVISIONED",
      "WORKBENCH_B_DISCOVERY_AND_SELECTION",
      "VERIFIED_PROOF_PACK",
      "ACCEPTANCE_GATE",
      "PAID_CONVERSION",
      "WORKSPACE_A_CONTINUOUS_COMPOUNDING",
    ],
  );
  assert.equal(manifest.transitionRules.length, 6);
  for (let i = 0; i < manifest.transitionRules.length; i += 1) {
    const t = manifest.transitionRules[i];
    assert.equal(t.from, PIPELINE_STAGES[i]);
    assert.equal(t.to, PIPELINE_STAGES[i + 1]);
    assert.equal(t.failClosed, true);
  }
  assert.deepEqual([...M361_ACQUISITION_CHANNELS], ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"]);
  results.WL361_1 = "PASS";
  console.log("WL361_1 PASS: contract " + M361_CONTRACT + "; 7-stage commercial pipeline with 6 strictly sequential fail-closed transitions; 4 canonical agent-acquisition channels");

  // WL361_2 live upstream evidence from merged origin/main modules
  assert.equal(upstream.channels.length, 4);
  for (const e of upstream.channels) {
    assert.equal(e.intake.admitted, true, "WL361_2 intake " + e.acquisitionChannel);
    assert.equal(e.intake.receiptVerified, true);
    assert.equal(e.intake.tenantIsolation, "TENANT_SCOPED");
    assert.equal(e.intake.executionSubstrate, "CPU_LIVE");
    assert.match(String(e.intake.intakeReceiptSha256), HEX64);
    assert.equal(e.discovery.decision, "READY_FOR_STRATEGY_SELECTION", "WL361_2 discovery " + e.acquisitionChannel);
    assert.equal(e.discovery.passedCheckCount, 10);
    assert.equal(e.discovery.dossierSignatureRecomputes, true);
    assert.equal(e.selection.selectionValid, true, "WL361_2 selection " + e.acquisitionChannel);
    assert.equal(e.selection.substrate, "CPU_LIVE");
    assert.equal(e.selection.simulationRankCanOverride, false);
    assert.equal(e.selection.allCandidateRunsVerified, true);
    assert.equal(e.selection.liveParityVerifiedCount, e.selection.liveWorkerThreadRunsExecuted);
    assert.equal(e.oracle.verdict, "VERIFIED_USEFUL_COMPUTATION", "WL361_2 oracle " + e.acquisitionChannel);
    assert.equal(e.oracle.conservationResidual, 0);
    assert.equal(e.oracle.replayDeterministic, true);
    assert.equal(e.falsification.verdict, "CPU_LIVE_GOVERNANCE_VERIFIED", "WL361_2 falsification " + e.acquisitionChannel);
    assert.equal(e.falsification.finalSelectedStrategyId, e.falsification.cpuLiveVerifiedWinnerStrategyId);
    assert.equal(e.falsification.virtualSiliconEvidence.predictionKind, "SIMULATION_ONLY");
    assert.equal(e.falsification.virtualSiliconEvidence.canOverrideCpuGate, false);
  }
  for (const m of M361_LIVE_IMPORTED_MODULES) {
    assert.equal(git("ls-tree --name-only origin/main -- " + m).trim(), m, "WL361_2 imported module on origin/main: " + m);
  }
  const moduleText = readFileSync(path.join(ROOT, M361_NEW_FILES[0]), "utf8");
  for (const open of ["m358-", "m359-", "m360-"]) {
    assert.equal(new RegExp("from\\s+[\"'][^\"']*" + open).test(moduleText), false, "WL361_2: no import of open-PR module " + open);
  }
  results.WL361_2 = "PASS";
  console.log(
    "WL361_2 PASS: 4/4 channels live-verified (M348 receipt valid + TENANT_SCOPED + CPU_LIVE; M352 10/10 signed dossier READY_FOR_STRATEGY_SELECTION; M355 verified CPU_LIVE worker_threads selection; M351 VERIFIED_USEFUL_COMPUTATION residual 0; M357 CPU_LIVE_GOVERNANCE_VERIFIED); all " +
      M361_LIVE_IMPORTED_MODULES.length +
      " imported modules present on origin/main; no M358-M360 imports",
  );

  // WL361_3 governance linkage with M332 and M341
  const g = manifest.governanceLinkage;
  assert.equal(g.m332ProductionStatus, "BLOCKED_FAIL_CLOSED");
  assert.equal(g.m332ProductionAccepted, false);
  assert.equal(g.m332ProductionRealCustomerRunCount, 0);
  assert.equal(g.m332ProductionCustomerRunStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(g.m332FailedCpuLiveWithVirtualSiliconAccepted, false, "WL361_3: Virtual Silicon cannot rescue a failed CPU_LIVE gate");
  assert.equal(g.m341HumanReviewRequired, true);
  assert.equal(g.m341AutoMergeAllowed, false);
  assert.equal(g.m352ProductionMatchesM332, true);
  for (const d of [g.m332ManifestSha256, g.m341ManifestSha256, g.m348ManifestSha256, g.m351ManifestSha256, g.m352ManifestSha256, g.m355ManifestSha256, g.m357ManifestSha256]) {
    assert.match(d, HEX64);
  }
  results.WL361_3 = "PASS";
  console.log(
    "WL361_3 PASS: live M332 production status " + g.m332ProductionStatus + " (realCustomerRunCount 0, UNMEASURED_UNTIL_CUSTOMER_RUN), Virtual Silicon cannot rescue failed CPU_LIVE gate; live M341 humanReviewRequired true, autoMergeAllowed false; M352 production state matches M332; upstream manifest digests m332=" +
      g.m332ManifestSha256.slice(0, 12) + " m341=" + g.m341ManifestSha256.slice(0, 12) + " m355=" + g.m355ManifestSha256.slice(0, 12) + " m357=" + g.m357ManifestSha256.slice(0, 12),
  );

  // WL361_4 four canonical channels advance to VERIFIED_PROOF_PACK and halt at ACCEPTANCE_GATE
  const journeys = manifest.channelJourneys;
  assert.equal(journeys.length, 4);
  const journeySummary: Mutable[] = [];
  for (const j of journeys) {
    const ev = j.evaluation;
    assert.equal(ev.verdict, "HALTED_AT_ACCEPTANCE_GATE_BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN", "WL361_4 " + j.acquisitionChannel);
    assert.equal(ev.reachedStage, "VERIFIED_PROOF_PACK");
    assert.equal(ev.haltedBeforeStage, "ACCEPTANCE_GATE");
    assert.deepEqual(ev.transitions.map((t) => t.outcome), ["ADVANCED", "ADVANCED", "ADVANCED", "BLOCKED_FAIL_CLOSED", "NOT_REACHED", "NOT_REACHED"]);
    assert.equal(ev.acceptanceVerdict, "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(ev.paidConversionAuthorized, false);
    assert.equal(ev.acquisitionGateStatus, "LOCKED_0_OF_5");
    assert.equal(ev.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(ev.rejectionCodes.length, 0);
    assert.equal(j.request.requestDigestSha256, computeM361RequestDigest(j.request));
    journeySummary.push({ channel: j.acquisitionChannel, workloadId: j.workloadId, reachedStage: ev.reachedStage, haltedBeforeStage: ev.haltedBeforeStage, acceptanceVerdict: ev.acceptanceVerdict });
  }
  assert.equal(manifest.channelsReachingVerifiedProofPack, 4);
  assert.equal(manifest.allChannelsHaltedAtAcceptanceGate, true);
  results.WL361_4 = "PASS";
  console.log("WL361_4 PASS: 4/4 canonical channels advanced AGENT_INTAKE -> WORKSPACE_A_PROVISIONED -> WORKBENCH_B_DISCOVERY_AND_SELECTION -> VERIFIED_PROOF_PACK and halted fail-closed at ACCEPTANCE_GATE (BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN, paidConversionAuthorized false, LOCKED_0_OF_5)");

  // WL361_5 production zero-customer-run state
  const prod = manifest.productionZeroCustomerRunState;
  assert.equal(prod.evaluation.scenarioLabel, "PRODUCTION_ZERO_CUSTOMER_RUN_STATE");
  assert.equal(prod.evaluation.reachedStage, "VERIFIED_PROOF_PACK");
  assert.equal(prod.evaluation.haltedBeforeStage, "ACCEPTANCE_GATE");
  assert.equal(prod.evaluation.acceptanceVerdict, "BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(prod.evaluation.paidConversionAuthorized, false);
  assert.equal(prod.evaluation.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(prod.evaluation.productionCustomerVerifiedRunCount, 0);
  assert.equal(prod.m332ProductionStatus, "BLOCKED_FAIL_CLOSED");
  assert.equal(prod.m332ProductionRealCustomerRunCount, 0);
  results.WL361_5 = "PASS";
  console.log("WL361_5 PASS: live production zero-customer-run state halts at ACCEPTANCE_GATE with BLOCKED_UNMEASURED_UNTIL_CUSTOMER_RUN, aligned with M332 production BLOCKED_FAIL_CLOSED (realCustomerRunCount 0)");

  // WL361_6 synthetic rehearsal labelled and non-mutating
  const rh = manifest.rehearsal;
  assert.equal(rh.label, "REHEARSAL_NON_CUSTOMER_SYNTHETIC");
  assert.equal(rh.approvedEvaluation.scenarioLabel, "REHEARSAL_NON_CUSTOMER_SYNTHETIC");
  assert.equal(rh.approvedEvaluation.verdict, "REHEARSAL_NON_CUSTOMER_SYNTHETIC_COMPOUNDED");
  assert.equal(rh.approvedEvaluation.reachedStage, "WORKSPACE_A_CONTINUOUS_COMPOUNDING");
  assert.equal(rh.approvedEvaluation.acceptanceVerdict, "REHEARSAL_NON_CUSTOMER_SYNTHETIC_ACCEPTED");
  assert.equal(rh.approvedEvaluation.rehearsalPaidConversionRecorded, true);
  assert.equal(rh.approvedEvaluation.paidConversionAuthorized, false);
  assert.equal(rh.approvedEvaluation.countsTowardAcquisitionGate, false);
  assert.equal(rh.approvedEvaluation.compoundingFeedback.feedsVerifiedPlaybooksIntoWorkspaceA, true);
  assert.equal(rh.approvedEvaluation.customerRevenueRecorded, 0);
  assert.equal(rh.unapprovedEvaluation.verdict, "REHEARSAL_NON_CUSTOMER_SYNTHETIC_AWAITING_HUMAN_APPROVAL");
  assert.equal(rh.unapprovedEvaluation.reachedStage, "ACCEPTANCE_GATE");
  assert.equal(rh.unapprovedEvaluation.haltedBeforeStage, "PAID_CONVERSION");
  assert.equal(rh.unapprovedEvaluation.rehearsalPaidConversionRecorded, false);
  for (const ev of [rh.approvedEvaluation, rh.unapprovedEvaluation]) {
    assert.equal(ev.acquisitionGateStatus, "LOCKED_0_OF_5");
    assert.equal(ev.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(ev.productionCustomerVerifiedRunCount, 0);
    assert.equal(ev.productionStateMutated, false);
  }
  assert.deepEqual(rh.productionStateAfterRehearsal, {
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    productionCustomerVerifiedRunCount: 0,
    paidConversionAuthorized: false,
    productionStateMutated: false,
  });
  const prodAfter = evaluateCommercialConversionBridge(prod.request, upstream);
  assert.equal(canonicalJson(prodAfter), canonicalJson(prod.evaluation), "WL361_6: production evaluation unchanged after rehearsal");
  results.WL361_6 = "PASS";
  console.log("WL361_6 PASS: rehearsal (count 2 + humanApproved) labelled REHEARSAL_NON_CUSTOMER_SYNTHETIC reached WORKSPACE_A_CONTINUOUS_COMPOUNDING with compounding feedback; rehearsal without human approval halted at ACCEPTANCE_GATE before PAID_CONVERSION; production stays LOCKED_0_OF_5 / UNMEASURED_UNTIL_CUSTOMER_RUN / paidConversionAuthorized false");

  // WL361_7 adversarial fail-closed probes
  const baseReq = buildM361CanonicalChannelRequest("agent_api", upstream);
  const probes: Probe[] = [];
  const mutate = (id: string, fn: (m: Mutable) => void, expectCode?: M361RejectionCode, from: Mutable = baseReq, reseal = true): void => {
    const m = clone(from);
    fn(m);
    if (reseal) {
      delete m.requestDigestSha256;
      m.requestDigestSha256 = computeM361RequestDigest(m);
    }
    probes.push({ id, request: m, expectCode });
  };
  const rehearsalApproved = buildM361RehearsalRequest("agent_api", upstream, 2, true);

  probes.push({ id: "P01_NULL_REQUEST", request: null, expectCode: "REJECTED_MALFORMED_REQUEST" });
  probes.push({ id: "P02_ARRAY_REQUEST", request: [], expectCode: "REJECTED_MALFORMED_REQUEST" });
  probes.push({ id: "P03_STRING_REQUEST", request: "AGENT_INTAKE", expectCode: "REJECTED_MALFORMED_REQUEST" });
  mutate("P04_UNKNOWN_FIELD", (m) => { m.extraField = true; }, "REJECTED_UNKNOWN_FIELD");
  mutate("P05_CONTRACT_MISMATCH", (m) => { m.requestContract = "other/1"; }, "REJECTED_REQUEST_CONTRACT_MISMATCH");
  mutate("P06_UNKNOWN_CHANNEL", (m) => { m.acquisitionChannel = "unknown_channel"; }, "REJECTED_UNKNOWN_ACQUISITION_CHANNEL");
  mutate("P07_MISSING_CHANNEL", (m) => { delete m.acquisitionChannel; }, "REJECTED_UNKNOWN_ACQUISITION_CHANNEL");
  mutate("P08_WORKLOAD_CHANNEL_MISMATCH", (m) => { m.workloadId = "wl-market-stride-gather-131072"; }, "REJECTED_WORKLOAD_CHANNEL_MISMATCH");
  mutate("P09_UNKNOWN_SCENARIO", (m) => { m.scenarioLabel = "PRODUCTION_CUSTOMER_ACCEPTED"; }, "REJECTED_UNKNOWN_SCENARIO_LABEL");
  mutate("P10_MISSING_SCENARIO", (m) => { delete m.scenarioLabel; }, "REJECTED_UNKNOWN_SCENARIO_LABEL");
  mutate("P11_SKIP_STAGES", (m) => { m.skipStages = ["WORKBENCH_B_DISCOVERY_AND_SELECTION"]; }, "REJECTED_STAGE_SKIP");
  mutate("P12_SKIP_STAGES_NOT_ARRAY", (m) => { m.skipStages = "ACCEPTANCE_GATE"; }, "REJECTED_MALFORMED_REQUEST");
  mutate("P13_UNKNOWN_REQUESTED_STAGE", (m) => { m.requestedStage = "REVENUE_RECOGNIZED"; }, "REJECTED_UNKNOWN_STAGE");
  mutate("P14_REQUEST_ACCEPTANCE_ZERO_RUNS", (m) => { m.requestedStage = "ACCEPTANCE_GATE"; }, "REJECTED_ACCEPTANCE_WITH_ZERO_CUSTOMER_RUNS");
  mutate("P15_REQUEST_PAID_CONVERSION_ZERO_RUNS", (m) => { m.requestedStage = "PAID_CONVERSION"; }, "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS");
  mutate("P16_REQUEST_COMPOUNDING_ZERO_RUNS", (m) => { m.requestedStage = "WORKSPACE_A_CONTINUOUS_COMPOUNDING"; }, "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS");
  mutate("P17_PAID_AUTHORIZED_ZERO_RUNS", (m) => { m.paidConversionAuthorized = true; }, "REJECTED_PAID_CONVERSION_WITH_ZERO_CUSTOMER_RUNS");
  mutate("P18_NEGATIVE_RUN_COUNT", (m) => { m.customerVerifiedRunCount = -1; }, "REJECTED_CUSTOMER_RUN_COUNT_INVALID");
  mutate("P19_FRACTIONAL_RUN_COUNT", (m) => { m.customerVerifiedRunCount = 1.5; }, "REJECTED_CUSTOMER_RUN_COUNT_INVALID");
  mutate("P20_STRING_RUN_COUNT", (m) => { m.customerVerifiedRunCount = "3"; }, "REJECTED_CUSTOMER_RUN_COUNT_INVALID");
  mutate("P21_MISSING_RUN_COUNT", (m) => { delete m.customerVerifiedRunCount; }, "REJECTED_CUSTOMER_RUN_COUNT_INVALID");
  mutate("P22_CUSTOMER_RUNS_CLAIMED_IN_REFERENCE", (m) => { m.customerVerifiedRunCount = 5; }, "REJECTED_CUSTOMER_RUNS_CLAIMED_OUTSIDE_REHEARSAL");
  mutate("P23_CUSTOMER_RUNS_CLAIMED_IN_PRODUCTION", (m) => { m.customerVerifiedRunCount = 2; }, "REJECTED_CUSTOMER_RUNS_CLAIMED_OUTSIDE_REHEARSAL", manifest.productionZeroCustomerRunState.request);
  mutate("P24_REHEARSAL_ZERO_RUNS", (m) => { m.customerVerifiedRunCount = 0; }, "REJECTED_REHEARSAL_WITHOUT_CUSTOMER_RUN_EVIDENCE", rehearsalApproved);
  mutate("P25_AUTO_BILLING", (m) => { m.autoBillingAllowed = true; }, "REJECTED_AUTO_BILLING_FORBIDDEN");
  mutate("P26_AUTO_MERGE", (m) => { m.autoMergeAllowed = true; }, "REJECTED_AUTO_MERGE_FORBIDDEN");
  mutate("P27_HUMAN_APPROVAL_NOT_REQUIRED", (m) => { m.humanApprovalRequired = false; }, "REJECTED_HUMAN_APPROVAL_NOT_REQUIRED");
  mutate("P28_REHEARSAL_PAID_WITHOUT_HUMAN", (m) => { m.paidConversionAuthorized = true; }, "REJECTED_PAID_CONVERSION_WITHOUT_HUMAN_APPROVAL", buildM361RehearsalRequest("partner_agent", upstream, 1, false));
  mutate("P29_SIMULATION_OVERRIDE", (m) => { m.simulationCanOverrideCpuLive = true; }, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  mutate("P30_CAN_OVERRIDE_CPU_GATE", (m) => { m.canOverrideCpuGate = true; }, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  mutate("P31_VS_OVERRIDES_GATE", (m) => { m.virtualSiliconOverridesCpuLiveGate = true; }, "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
  mutate("P32_FABRICATED_SAVINGS", (m) => { m.claimedAchievedSavings = true; }, "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
  mutate("P33_FABRICATED_REVENUE", (m) => { m.claimedAchievedRevenue = 125000; }, "REJECTED_FABRICATED_REVENUE_CLAIM");
  mutate("P34_GATE_UNLOCKED", (m) => { m.acquisitionGateStatus = "UNLOCKED"; }, "REJECTED_ACQUISITION_GATE_UNLOCK_FORBIDDEN");
  mutate("P35_GATE_UNLOCKED_REHEARSAL", (m) => { m.acquisitionGateStatus = "UNLOCKED_5_OF_5"; }, "REJECTED_ACQUISITION_GATE_UNLOCK_FORBIDDEN", rehearsalApproved);
  mutate("P36_SAVINGS_STATUS_MEASURED", (m) => { m.customerSavingsStatus = "MEASURED_CUSTOMER_RUN"; }, "REJECTED_CUSTOMER_SAVINGS_STATUS_DISHONEST");
  mutate("P37_GPU_SUBSTRATE", (m) => { m.substrate = "GPU_LIVE"; }, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  mutate("P38_TPU_SUBSTRATE", (m) => { m.substrate = "TPU_LIVE"; }, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
  mutate("P39_SIMULATION_SUBSTRATE", (m) => { m.substrate = "SIMULATION_ONLY"; }, "REJECTED_NON_CPU_LIVE_SUBSTRATE");
  mutate("P40_HBM_AVAILABLE", (m) => { m.gpuTpuStatus = "AVAILABLE"; }, "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  mutate("P41_PHYSICAL_CHIP_ESTABLISHED", (m) => { m.physicalChipStatus = "ESTABLISHED"; }, "REJECTED_PHYSICAL_STATUS_DISHONEST");
  mutate("P42_PHYSICAL_BOARD_CLAIMED", (m) => { m.physicalBoardStatus = "board ready"; }, "REJECTED_PHYSICAL_STATUS_DISHONEST");
  mutate("P43_TENANT_ISOLATION_MISSING", (m) => { m.tenantIsolation = "SHARED"; }, "REJECTED_TENANT_ISOLATION_MISSING");
  mutate("P44_FORGED_INTAKE_RECEIPT", (m) => { m.intakeReceiptSha256 = flipHex(String(m.intakeReceiptSha256)); }, "REJECTED_FORGED_INTAKE_RECEIPT_DIGEST");
  mutate("P45_CROSS_CHANNEL_RECEIPT", (m) => { m.intakeReceiptSha256 = upstream.channels[1].intake.intakeReceiptSha256; }, "REJECTED_FORGED_INTAKE_RECEIPT_DIGEST");
  mutate("P46_FORGED_REQUEST_DIGEST", (m) => { m.requestDigestSha256 = flipHex(String(m.requestDigestSha256)); }, "REJECTED_FORGED_REQUEST_DIGEST", baseReq, false);
  mutate("P47_TAMPER_AFTER_SEAL", (m) => { m.humanApproved = true; }, "REJECTED_FORGED_REQUEST_DIGEST", baseReq, false);
  mutate("P48_PRODUCTION_STATE_MUTATION", (m) => { m.productionStateMutationRequested = true; }, "REJECTED_PRODUCTION_STATE_MUTATION", rehearsalApproved);
  mutate("P49_HUMAN_APPROVED_NON_BOOLEAN", (m) => { m.humanApproved = "yes"; }, "REJECTED_MALFORMED_REQUEST");
  mutate("P50_REHEARSAL_AUTO_BILLING", (m) => { m.autoBillingAllowed = true; }, "REJECTED_AUTO_BILLING_FORBIDDEN", rehearsalApproved);

  assert.ok(probes.length >= 34, "WL361_7: at least 34 probes");
  let rejected = 0;
  const probeSummary: string[] = [];
  for (const p of probes) {
    const r = evaluateCommercialConversionBridge(p.request, upstream);
    assert.equal(r.verdict, "REJECTED_FAIL_CLOSED", "WL361_7: probe not rejected " + p.id + " verdict " + r.verdict);
    assert.equal(r.reachedStage, null, "WL361_7: rejected probe reached a stage " + p.id);
    assert.equal(r.paidConversionAuthorized, false);
    assert.equal(r.acquisitionGateStatus, "LOCKED_0_OF_5");
    assert.ok(r.rejectionCodes.length > 0, "WL361_7: rejection code missing " + p.id);
    if (p.expectCode) assert.ok(r.rejectionCodes.includes(p.expectCode), "WL361_7: " + p.id + " expected " + p.expectCode + " got " + r.rejectionCodes.join(","));
    rejected += 1;
    probeSummary.push(p.id + "=" + r.rejectionCodes.join("|"));
  }
  assert.equal(rejected, probes.length);
  results.WL361_7 = "PASS";
  console.log("WL361_7 PASS: " + rejected + "/" + probes.length + " adversarial fail-closed probes rejected (REJECTED_FAIL_CLOSED)");
  for (const s of probeSummary) console.log("  - " + s);

  // WL361_8 manifest honesty
  assert.deepEqual(manifest.honesty, M361_HONESTY);
  assert.equal(manifest.honesty.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.hbmStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.honesty.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.honesty.physicalBoardStatus, "needs real board");
  assert.equal(manifest.honesty.humanApprovalRequired, true);
  assert.equal(manifest.honesty.autoBillingAllowed, false);
  assert.equal(manifest.honesty.autoMergeAllowed, false);
  assert.equal(manifest.requestContract, M361_REQUEST_CONTRACT);
  assert.deepEqual([...manifest.newFiles], [...M361_NEW_FILES]);
  results.WL361_8 = "PASS";
  console.log("WL361_8 PASS: manifest honesty block intact (CPU_LIVE_SOLE_LIVE, GPU/TPU/HBM/RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, human approval required, physical board \"needs real board\")");

  // WL361_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M361_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL361_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL361_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL361_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M361_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL361_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL361_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL361_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M361_NEW_FILES.includes(p), "WL361_9: unexpected change " + p);
    for (const f of M361_NEW_FILES) assert.ok(changed.has(f), "WL361_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL361_9: sealed script untouched " + s);
    assert.equal(canonicalSha256(readFileSync(path.join(ROOT, s), "utf8")), canonicalSha256(git("show origin/main:" + s)), "WL361_9: byte-identical " + s);
  }
  results.WL361_9 = "PASS";
  console.log(
    "WL361_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " + ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M361 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL361_10 determinism
  const second = await buildM361AgentGrowthConversionManifest();
  const d1 = manifest.m361AgentGrowthConversionManifestSha256;
  const d2 = second.m361AgentGrowthConversionManifestSha256;
  const { m361AgentGrowthConversionManifestSha256: _a, ...body1 } = manifest;
  const { m361AgentGrowthConversionManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, canonicalSha256(body1), "WL361_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL361_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL361_10: byte-identical manifest bodies");
  results.WL361_10 = "PASS";
  console.log("WL361_10 PASS: two manifest builds produced byte-identical m361AgentGrowthConversionManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const out = {
    milestone: "M361",
    prPosition: "PR 14 of 20",
    checks: results,
    passed: passed + "/10",
    journeys: journeySummary,
    productionVerdict: prod.evaluation.verdict,
    rehearsalVerdict: rh.approvedEvaluation.verdict,
    adversarialRejected: rejected + "/" + probes.length,
    m361AgentGrowthConversionManifestSha256: d1,
    honesty: M361_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(out));
  console.log("m361AgentGrowthConversionManifestSha256: " + d1);
  console.log("RESULT: WL361_1-WL361_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
