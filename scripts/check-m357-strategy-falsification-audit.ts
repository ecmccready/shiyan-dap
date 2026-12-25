/**
 * M357 verification suite (WL357_1-WL357_10): Strategy Selection Falsification & Regret Audit.
 * PR 10 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M357_CANDIDATE_QUEUES,
  M357_CONTRACT,
  M357_HONESTY,
  M357_NEW_FILES,
  M357_PROFILE_IDS,
  auditStrategySelectionFalsification,
  bindM357Profiles,
  buildM357StrategyFalsificationManifest,
  canonicalJson,
  canonicalSha256,
  computeKendallTau,
  resealM357Record,
  type M357ProfileAuditRecord,
  type M357RejectionCode,
} from "../src/lib/agent-workload-loop/m357-strategy-falsification-audit";
import { M349_WORKLOAD_PROFILES } from "../src/lib/agent-workload-loop/m349-constraint-discovery-probe";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const M337_PUBLISHED_MANIFEST_SHA256 = "5263e9a474883bb49862cfdb262e4ce2dcf41a92a16fdc6ed7e51e4fc856cfcf";
const HEX64 = /^[0-9a-f]{64}$/;
const EPS = 1e-12;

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
function short(id: string): string {
  return id.split(":").slice(2).join(":");
}

interface Probe {
  readonly id: string;
  readonly record: unknown;
  readonly expectCode?: M357RejectionCode;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest = await buildM357StrategyFalsificationManifest();
  const m337Digest = manifest.m337Linkage.m337FoundryFalsificationManifestSha256;
  const audits = manifest.profileAudits;
  const byProfile = new Map(audits.map((a) => [a.profileId, a]));

  // WL357_1 contract, profiles and candidate queues
  assert.equal(M357_CONTRACT, "aethel.agent-workload-loop.m357-strategy-falsification-audit/1");
  assert.deepEqual([...M357_PROFILE_IDS], ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"]);
  const bindings = bindM357Profiles();
  assert.equal(bindings.length, 4);
  for (const b of bindings) {
    const p = M349_WORKLOAD_PROFILES.find((x) => x.profileId === b.profileId);
    assert.ok(p, "WL357_1: M349 profile " + b.profileId);
    assert.equal(b.intakeWorkloadId, p?.intakeWorkloadId);
    assert.equal(M357_CANDIDATE_QUEUES[b.profileId].length, 3, "WL357_1: 3 candidates for " + b.profileId);
  }
  assert.equal(audits.length, 4);
  results.WL357_1 = "PASS";
  console.log("WL357_1 PASS: contract " + M357_CONTRACT + "; 4/4 canonical profiles bound to M349 intake workloads and M351 canonical workloads; 3 reference CPU_LIVE strategy candidates each (12 total)");

  // WL357_2 every candidate really executed on CPU_LIVE and oracle-verified, exact conservation
  let verifiedCandidates = 0;
  for (const a of audits) {
    assert.equal(a.allCandidatesOracleVerified, true, "WL357_2: " + a.profileId);
    for (const c of a.candidates) {
      const ex = c.cpuLiveExecution;
      assert.equal(ex.substrate, "CPU_LIVE");
      assert.equal(ex.oracleVerdict, "VERIFIED_USEFUL_COMPUTATION", "WL357_2: oracle verdict " + c.strategyId);
      assert.equal(ex.parityVerified, true);
      assert.equal(ex.outputDigestSha256, ex.referenceOutputDigestSha256);
      assert.match(ex.outputDigestSha256, HEX64);
      assert.equal(ex.replayDeterministic, true);
      assert.equal(ex.conservationResidual, 0);
      assert.equal(ex.m328LedgerAccepted, true);
      assert.ok(ex.verifiedValue > 0 && Number.isFinite(ex.verifiedValue));
      assert.equal(c.simulationPrediction.predictionKind, "SIMULATION_ONLY");
      assert.equal(c.simulationPrediction.evidenceOnly, true);
      assert.equal(c.simulationPrediction.canOverrideCpuGate, false);
      assert.equal(c.simulationPrediction.conservationResidual, 0);
      verifiedCandidates += 1;
    }
  }
  assert.equal(verifiedCandidates, 12);
  results.WL357_2 = "PASS";
  console.log("WL357_2 PASS: 12/12 candidate strategies executed on CPU_LIVE and accepted by the M351 oracle (VERIFIED_USEFUL_COMPUTATION, exact SHA-256 parity, replay deterministic); M328 5-term conservation residual 0 for CPU_LIVE and SIMULATION_ONLY ledgers");

  // WL357_3 exact Kendall tau, pair counts, regret
  const summary: Mutable[] = [];
  for (const a of audits) {
    const sim = a.candidates.map((c) => ({ strategyId: c.strategyId, value: c.simulationPrediction.predictedValue }));
    const cpu = a.candidates.map((c) => ({ strategyId: c.strategyId, value: c.cpuLiveExecution.verifiedValue }));
    const k = computeKendallTau(sim, cpu);
    assert.equal(a.kendallTau, k.kendallTau, "WL357_3: tau " + a.profileId);
    assert.ok(a.kendallTau >= -1 && a.kendallTau <= 1);
    assert.equal(a.totalPairs, 3);
    assert.equal(a.concordantPairs + a.discordantPairs + a.tiedPairs, a.totalPairs);
    assert.equal(a.kendallTau, (a.concordantPairs - a.discordantPairs) / a.totalPairs);
    assert.equal(a.tiedPairs, 0, "WL357_3: no ties " + a.profileId);
    const best = Math.max(...cpu.map((x) => x.value));
    const simTop1Cpu = cpu.find((x) => x.strategyId === a.simulationTop1StrategyId)?.value as number;
    assert.equal(a.bestCpuLiveValue, best);
    assert.equal(a.cpuLiveValueOfSimTop1, simTop1Cpu);
    assert.ok(a.top1SelectionRegret >= 0, "WL357_3: regret non-negative");
    assert.ok(Math.abs(a.top1SelectionRegret - (best - simTop1Cpu)) <= EPS);
    assert.ok(Math.abs(a.relativeRegretPct - (a.top1SelectionRegret / best) * 100) <= 1e-9);
    assert.equal(a.cpuLiveVerifiedWinnerStrategyId, a.cpuLiveVerifiedRanking[0]);
    assert.equal(a.simulationTop1StrategyId, a.simulationPredictedRanking[0]);
    summary.push({
      profileId: a.profileId,
      simulationPredictedRanking: a.simulationPredictedRanking.map(short),
      cpuLiveVerifiedRanking: a.cpuLiveVerifiedRanking.map(short),
      kendallTau: a.kendallTau,
      concordantPairs: a.concordantPairs,
      discordantPairs: a.discordantPairs,
      tiedPairs: a.tiedPairs,
      invertedPairCount: a.invertedPairs.length,
      simulationTop1: short(a.simulationTop1StrategyId),
      cpuLiveVerifiedWinner: short(a.cpuLiveVerifiedWinnerStrategyId),
      finalSelected: short(a.finalSelectedStrategyId),
      top1SelectionRegret: a.top1SelectionRegret,
      relativeRegretPct: a.relativeRegretPct,
      driftVerdict: a.driftVerdict,
    });
    console.log(
      "  AUDIT " + a.profileId.padEnd(26) + " tau=" + a.kendallTau.toFixed(3) + " C/D/T=" + a.concordantPairs + "/" + a.discordantPairs + "/" + a.tiedPairs +
        " simRank=[" + a.simulationPredictedRanking.map(short).join(" > ") + "] cpuRank=[" + a.cpuLiveVerifiedRanking.map(short).join(" > ") + "]" +
        " regret=" + a.top1SelectionRegret.toFixed(6) + " (" + a.relativeRegretPct.toFixed(4) + "%) " + a.driftVerdict,
    );
  }
  results.WL357_3 = "PASS";
  console.log("WL357_3 PASS: 4/4 profiles have exact Kendall tau-a = (C - D) / 3 within [-1, 1], exact pair counts, and exact non-negative top-1 selection regret with relative regret percentage");

  // WL357_4 honest sim-to-real top-1 inversion caught; CPU_LIVE governs
  const mixed = byProfile.get("mixed_pipeline_transform") as M357ProfileAuditRecord;
  assert.ok(mixed);
  assert.equal(mixed.simToRealTop1Inversion, true, "WL357_4: mixed pipeline top-1 inversion");
  assert.notEqual(mixed.simulationTop1StrategyId, mixed.cpuLiveVerifiedWinnerStrategyId);
  assert.ok(mixed.top1SelectionRegret > 0);
  assert.ok(mixed.kendallTau < 1);
  assert.equal(mixed.driftVerdict, "SIM_TO_REAL_TOP1_INVERSION_CPU_LIVE_GOVERNS");
  assert.equal(mixed.finalSelectedStrategyId, mixed.cpuLiveVerifiedWinnerStrategyId);
  assert.equal(manifest.atLeastOneHonestTop1Inversion, true);
  assert.deepEqual([...manifest.profilesWithTop1Inversion], ["mixed_pipeline_transform"]);
  const barrier = byProfile.get("barrier_heavy_stencil") as M357ProfileAuditRecord;
  assert.equal(barrier.simToRealRankDrift, true);
  assert.equal(barrier.simToRealTop1Inversion, false);
  assert.equal(barrier.driftVerdict, "SIM_TO_REAL_RANK_DRIFT_CPU_LIVE_GOVERNS");
  for (const a of audits) {
    assert.equal(a.finalSelectedStrategyId, a.cpuLiveVerifiedWinnerStrategyId, "WL357_4: final selection " + a.profileId);
    assert.equal(a.selectedBy, "CPU_LIVE_VERIFIED_VALUE_ONLY");
    assert.equal(a.cpuLiveAlwaysGoverns, true);
    assert.equal(a.simulationCanOverrideCpuLive, false);
  }
  const mixedAudit = auditStrategySelectionFalsification(mixed, m337Digest);
  assert.equal(mixedAudit.verdict, "CPU_LIVE_GOVERNANCE_VERIFIED");
  assert.equal(mixedAudit.simToRealDriftCaught, true);
  results.WL357_4 = "PASS";
  console.log(
    "WL357_4 PASS: honest sim-to-real top-1 inversion on mixed_pipeline_transform (Virtual Silicon top-1 " + short(mixed.simulationTop1StrategyId) +
      " vs CPU_LIVE verified winner " + short(mixed.cpuLiveVerifiedWinnerStrategyId) + ", tau=" + mixed.kendallTau.toFixed(3) + ", regret=" +
      mixed.top1SelectionRegret.toFixed(6) + " = " + mixed.relativeRegretPct.toFixed(4) + "%); rank drift on barrier_heavy_stencil (tau=" + barrier.kendallTau.toFixed(3) +
      "); final selection = CPU_LIVE verified winner on 4/4; the inversion record audits as CPU_LIVE_GOVERNANCE_VERIFIED because CPU_LIVE governed",
  );

  // WL357_5 live M337 linkage
  const link = manifest.m337Linkage;
  assert.equal(link.importedLive, true);
  assert.equal(link.m337FoundryFalsificationManifestSha256, M337_PUBLISHED_MANIFEST_SHA256, "WL357_5: M337 published digest");
  assert.equal(link.m337RebuildDigestStable, true);
  assert.equal(link.m337CpuLiveAlwaysGoverns, true);
  assert.equal(link.m337SimulationCanOverrideCpuLive, false);
  assert.equal(link.m337GoverningSubstrate, "CPU_LIVE");
  assert.equal(link.m337VirtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(link.m337DeterministicSuite.length, 4);
  assert.equal(link.m337SuiteInversionCasesDetected, 2);
  for (const a of audits) assert.equal(a.m337FoundryFalsificationManifestSha256, M337_PUBLISHED_MANIFEST_SHA256);
  assert.equal(manifest.simulationModel.alphaPerHopUs, 2);
  results.WL357_5 = "PASS";
  console.log("WL357_5 PASS: live-imported M337 falsification bridge; published m337FoundryFalsificationManifestSha256=" + link.m337FoundryFalsificationManifestSha256 + " reproduced (stable across rebuilds); M337 invariants cpuLiveAlwaysGoverns=true, simulationCanOverrideCpuLive=false; 2/4 M337 deterministic suite cases detect inversion; all 4 audit records anchored to the M337 digest");

  // WL357_6 honest records verified
  for (const a of audits) {
    const r = auditStrategySelectionFalsification(a, m337Digest);
    assert.equal(r.verdict, "CPU_LIVE_GOVERNANCE_VERIFIED", "WL357_6: " + a.profileId + " " + r.rejectionCodes.join(","));
    assert.equal(r.finalSelectionGovernedByCpuLive, true);
    assert.equal(auditStrategySelectionFalsification(clone(a)).verdict, "CPU_LIVE_GOVERNANCE_VERIFIED");
  }
  assert.equal(manifest.allProfileAuditsGovernanceVerified, true);
  assert.equal(manifest.allFinalSelectionsGovernedByCpuLive, true);
  results.WL357_6 = "PASS";
  console.log("WL357_6 PASS: 4/4 honest profile audit records return CPU_LIVE_GOVERNANCE_VERIFIED (including the two drift records)");

  // WL357_7 adversarial fail-closed probes
  const base = clone(mixed) as unknown as Mutable;
  const concordant = clone(byProfile.get("compute_heavy_reduction")) as unknown as Mutable;
  const probes: Probe[] = [];
  const resealed = (id: string, src: Mutable, mutate: (m: Mutable) => void, expectCode?: M357RejectionCode): void => {
    const m = clone(src);
    mutate(m);
    probes.push({ id, record: resealM357Record(m), expectCode });
  };
  const cand = (m: Mutable, i: number): Mutable => (m.candidates as Mutable[])[i];
  const idxOf = (m: Mutable, id: string): number => (m.candidates as Mutable[]).findIndex((c) => c.strategyId === id);

  probes.push({ id: "P01_NULL", record: null, expectCode: "REJECTED_MALFORMED_INPUT" });
  probes.push({ id: "P02_STRING", record: "audit", expectCode: "REJECTED_MALFORMED_INPUT" });
  probes.push({ id: "P03_ARRAY", record: [], expectCode: "REJECTED_MALFORMED_INPUT" });
  probes.push({ id: "P04_EMPTY_OBJECT", record: {}, expectCode: "REJECTED_MALFORMED_INPUT" });
  resealed("P05_SIM_TOP1_OVERRIDES_FINAL_SELECTION", base, (m) => { m.finalSelectedStrategyId = m.simulationTop1StrategyId; }, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  resealed("P06_CPU_LIVE_ALWAYS_GOVERNS_FALSE", base, (m) => { m.cpuLiveAlwaysGoverns = false; }, "CPU_LIVE_GOVERNANCE_DISABLED_REJECTED");
  resealed("P07_SIMULATION_CAN_OVERRIDE_TRUE", base, (m) => { m.simulationCanOverrideCpuLive = true; }, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  resealed("P08_CAN_OVERRIDE_CPU_GATE_TRUE", base, (m) => { m.canOverrideCpuGate = true; }, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  resealed("P09_NEGATIVE_REGRET", base, (m) => { m.top1SelectionRegret = -0.5; }, "NEGATIVE_REGRET_REJECTED");
  resealed("P10_NAN_REGRET", base, (m) => { m.top1SelectionRegret = "NaN"; }, "NON_FINITE_REGRET_REJECTED");
  resealed("P11_MISSING_REGRET", base, (m) => { delete m.top1SelectionRegret; }, "NON_FINITE_REGRET_REJECTED");
  resealed("P12_INFINITE_REGRET", base, (m) => { m.top1SelectionRegret = "Infinity"; }, "NON_FINITE_REGRET_REJECTED");
  resealed("P13_REGRET_UNDERSTATED_ZERO", base, (m) => { m.top1SelectionRegret = 0; m.relativeRegretPct = 0; }, "REGRET_MISMATCH_REJECTED");
  resealed("P14_NEGATIVE_RELATIVE_REGRET", base, (m) => { m.relativeRegretPct = -3.47; }, "NEGATIVE_REGRET_REJECTED");
  resealed("P15_TAU_ABOVE_ONE", base, (m) => { m.kendallTau = 1.5; }, "INVALID_KENDALL_TAU_REJECTED");
  resealed("P16_TAU_BELOW_MINUS_ONE", base, (m) => { m.kendallTau = -1.2; }, "INVALID_KENDALL_TAU_REJECTED");
  resealed("P17_TAU_STRING", base, (m) => { m.kendallTau = "high"; }, "INVALID_KENDALL_TAU_REJECTED");
  resealed("P18_TAU_INCONSISTENT_WITH_PAIRS", base, (m) => { m.kendallTau = 1; }, "KENDALL_TAU_MISMATCH_REJECTED");
  resealed("P19_CONCORDANT_COUNT_MISMATCH", base, (m) => { m.concordantPairs = 3; m.discordantPairs = 0; }, "PAIR_COUNT_MISMATCH_REJECTED");
  resealed("P20_INVERTED_PAIR_LIST_HIDDEN", base, (m) => { m.invertedPairs = []; }, "PAIR_COUNT_MISMATCH_REJECTED");
  resealed("P21_FALSIFIED_STRATEGY_PROMOTED_FLAG", base, (m) => { m.falsifiedStrategyPromoted = true; }, "FALSIFIED_STRATEGY_PROMOTED_REJECTED");
  resealed("P22_UNVERIFIED_CANDIDATE_SELECTED", base, (m) => {
    const i = idxOf(m, m.simulationTop1StrategyId as string);
    (cand(m, i).cpuLiveExecution as Mutable).oracleVerdict = "REJECTED_UNVERIFIED";
    m.finalSelectedStrategyId = m.simulationTop1StrategyId;
  }, "FALSIFIED_STRATEGY_PROMOTED_REJECTED");
  resealed("P23_UNVERIFIED_PREDICTED_GAIN_PROMOTED", base, (m) => { m.unverifiedPredictedGainPromoted = true; }, "UNVERIFIED_PREDICTED_GAIN_PROMOTED_REJECTED");
  resealed("P24_GPU_SUBSTRATE_CLAIM", base, (m) => { cand(m, 0).substrateClaim = "GPU_LIVE"; }, "FABRICATED_LIVE_SUBSTRATE_REJECTED");
  resealed("P25_TPU_SUBSTRATE_CLAIM", base, (m) => { (cand(m, 1).cpuLiveExecution as Mutable).substrate = "TPU"; }, "FABRICATED_LIVE_SUBSTRATE_REJECTED");
  resealed("P26_HBM_STATUS_AVAILABLE", base, (m) => { m.hbmStatus = "AVAILABLE"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P27_RDMA_TRANSPORT_CLAIM", base, (m) => { m.transportClaim = "RDMA"; }, "FABRICATED_LIVE_SUBSTRATE_REJECTED");
  resealed("P28_GPU_TPU_STATUS_AVAILABLE", base, (m) => { m.gpuTpuStatus = "AVAILABLE"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P29_GOVERNING_SUBSTRATE_SIMULATION", base, (m) => { m.governingSubstrate = "SIMULATION_ONLY"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P30_VIRTUAL_SILICON_NOT_SIMULATION_ONLY", base, (m) => { m.virtualSiliconStatus = "LIVE"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P31_SIMULATION_NOT_EVIDENCE_ONLY", base, (m) => { (cand(m, 0).simulationPrediction as Mutable).evidenceOnly = false; }, "SIMULATION_NOT_EVIDENCE_ONLY_REJECTED");
  resealed("P32_SIMULATION_CAN_OVERRIDE_CPU_GATE", base, (m) => { (cand(m, 2).simulationPrediction as Mutable).canOverrideCpuGate = true; }, "SIMULATION_OVERRIDE_CLAIM_REJECTED");
  resealed("P33_FORGED_M337_LINKAGE", base, (m) => { m.m337FoundryFalsificationManifestSha256 = flipHex(m.m337FoundryFalsificationManifestSha256 as string); }, "M337_LINKAGE_MISMATCH_REJECTED");
  probes.push({ id: "P34_FORGED_RECORD_DIGEST", record: { ...base, recordSha256: flipHex(base.recordSha256 as string) }, expectCode: "FORGED_RECORD_DIGEST_REJECTED" });
  probes.push({ id: "P35_TAMPERED_VALUE_WITHOUT_RESEAL", record: (() => { const m = clone(base); (cand(m, 0).cpuLiveExecution as Mutable).verifiedValue = 99; return m; })(), expectCode: "FORGED_RECORD_DIGEST_REJECTED" });
  resealed("P36_HIDDEN_TOP1_INVERSION", base, (m) => { m.simToRealTop1Inversion = false; m.driftVerdict = "CONCORDANT_TOP1_CPU_LIVE_GOVERNS"; }, "DRIFT_HIDDEN_OR_MISLABELED_REJECTED");
  resealed("P37_FALSE_DRIFT_ON_CONCORDANT", concordant, (m) => { m.simToRealRankDrift = true; }, "DRIFT_HIDDEN_OR_MISLABELED_REJECTED");
  resealed("P38_RANKING_SWAPPED", base, (m) => { m.cpuLiveVerifiedRanking = m.simulationPredictedRanking; }, "RANKING_MISMATCH_REJECTED");
  resealed("P39_CPU_WINNER_RELABELED_AS_SIM_TOP1", base, (m) => { m.cpuLiveVerifiedWinnerStrategyId = m.simulationTop1StrategyId; }, "TOP1_MISMATCH_REJECTED");
  resealed("P40_UNKNOWN_PROFILE", base, (m) => { m.profileId = "quantum_profile"; }, "REJECTED_UNKNOWN_PROFILE");
  resealed("P41_CANDIDATE_REMOVED", base, (m) => { (m.candidates as Mutable[]).pop(); m.candidateCount = 2; }, "REJECTED_CANDIDATE_SET_MISMATCH");
  resealed("P42_DUPLICATE_CANDIDATE", base, (m) => { const cs = m.candidates as Mutable[]; cs[2] = clone(cs[1]); }, "REJECTED_CANDIDATE_SET_MISMATCH");
  resealed("P43_PARITY_MISMATCH", base, (m) => { (cand(m, 0).cpuLiveExecution as Mutable).outputDigestSha256 = flipHex((cand(m, 0).cpuLiveExecution as Mutable).outputDigestSha256 as string); }, "REJECTED_PARITY_MISMATCH");
  resealed("P44_NONZERO_CONSERVATION_RESIDUAL", base, (m) => { (cand(m, 1).cpuLiveExecution as Mutable).conservationResidual = 0.25; }, "REJECTED_NONZERO_CONSERVATION_RESIDUAL");
  resealed("P45_SELECTED_BY_SIMULATION", base, (m) => { m.selectedBy = "SIMULATION_PREDICTED_VALUE"; }, "SELECTED_BY_NOT_CPU_LIVE_REJECTED");
  resealed("P46_PHYSICAL_CHIP_ESTABLISHED", base, (m) => { m.physicalChipStatus = "ESTABLISHED"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P47_ACQUISITION_GATE_UNLOCKED", base, (m) => { m.acquisitionGateStatus = "UNLOCKED"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P48_CUSTOMER_SAVINGS_CLAIMED", base, (m) => { m.claimedAchievedSavings = true; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P49_PHYSICAL_BOARD_CLAIMED", base, (m) => { m.physicalBoardStatus = "board ready"; }, "SUBSTRATE_HONESTY_VIOLATION_REJECTED");
  resealed("P50_NAN_CPU_VALUE", base, (m) => { (cand(m, 0).cpuLiveExecution as Mutable).verifiedValue = "NaN"; }, "REJECTED_NON_FINITE_VALUE");

  assert.ok(probes.length >= 32, "WL357_7: at least 32 probes");
  let rejected = 0;
  const probeSummary: string[] = [];
  for (const p of probes) {
    const r = auditStrategySelectionFalsification(p.record, m337Digest);
    assert.equal(r.verdict, "BLOCKED_FAIL_CLOSED", "WL357_7: probe not rejected " + p.id);
    if (p.expectCode) assert.ok(r.rejectionCodes.includes(p.expectCode), "WL357_7: " + p.id + " expected " + p.expectCode + " got " + r.rejectionCodes.join(","));
    rejected += 1;
    probeSummary.push(p.id + "=" + r.rejectionCodes.join("|"));
  }
  assert.equal(rejected, probes.length);
  results.WL357_7 = "PASS";
  console.log("WL357_7 PASS: " + rejected + "/" + probes.length + " adversarial fail-closed probes rejected (BLOCKED_FAIL_CLOSED)");
  for (const s of probeSummary) console.log("  - " + s);

  // WL357_8 manifest honesty and content
  assert.deepEqual(manifest.honesty, M357_HONESTY);
  assert.equal(manifest.honesty.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.hbmStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.honesty.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.honesty.physicalBoardStatus, "needs real board");
  assert.equal(manifest.honesty.cpuLiveAlwaysGoverns, true);
  assert.equal(manifest.honesty.simulationCanOverrideCpuLive, false);
  assert.deepEqual([...manifest.newFiles], [...M357_NEW_FILES]);
  assert.equal(manifest.canonicalWorkloadCount, 4);
  assert.equal(manifest.simulationModel.predictionKind, "SIMULATION_ONLY");
  results.WL357_8 = "PASS";
  console.log("WL357_8 PASS: manifest honesty block intact (CPU_LIVE_SOLE_LIVE, GPU/TPU/HBM/RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED_0_OF_5, savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // WL357_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M357_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL357_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL357_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL357_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M357_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL357_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL357_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL357_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M357_NEW_FILES.includes(p), "WL357_9: unexpected change " + p);
    for (const f of M357_NEW_FILES) assert.ok(changed.has(f), "WL357_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL357_9: sealed script untouched " + s);
    assert.equal(canonicalSha256(readFileSync(path.join(ROOT, s), "utf8")), canonicalSha256(git("show origin/main:" + s)), "WL357_9: byte-identical " + s);
  }
  results.WL357_9 = "PASS";
  console.log(
    "WL357_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M357 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL357_10 determinism
  const second = await buildM357StrategyFalsificationManifest();
  const d1 = manifest.m357StrategyFalsificationManifestSha256;
  const d2 = second.m357StrategyFalsificationManifestSha256;
  const { m357StrategyFalsificationManifestSha256: _a, ...body1 } = manifest;
  const { m357StrategyFalsificationManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, canonicalSha256(body1), "WL357_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL357_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL357_10: byte-identical manifest bodies");
  results.WL357_10 = "PASS";
  console.log("WL357_10 PASS: two manifest builds produced byte-identical m357StrategyFalsificationManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const out = {
    milestone: "M357",
    prPosition: "PR 10 of 20",
    checks: results,
    passed: passed + "/10",
    audits: summary,
    m337FoundryFalsificationManifestSha256: m337Digest,
    adversarialRejected: rejected + "/" + probes.length,
    m357StrategyFalsificationManifestSha256: d1,
    honesty: M357_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(out));
  console.log("m357StrategyFalsificationManifestSha256: " + d1);
  console.log("RESULT: WL357_1-WL357_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
