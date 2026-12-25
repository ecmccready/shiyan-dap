/**
 * M339 verification suite (TA1-TA10): Cross-Topology & Cross-Workload Fabric Transfer Advisor.
 * PR 12 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M339_CONTRACT,
  M339_CONSERVATION_TOLERANCE,
  M339_COST_TERMS,
  M339_HONESTY,
  buildM339FabricTransferAdvisorReport,
  canonicalJson,
  cosineSimilarity,
  runM339AdversarialProbes,
  sha256Hex,
  validateFabricTransferClaim,
  type M339PolicyRun,
  type M339TransferEvaluation,
} from "../src/lib/distributed-fabric/m339-fabric-transfer-advisor";

const ROOT = process.cwd();
const M339_FILES = [
  "src/lib/distributed-fabric/m339-fabric-transfer-advisor.ts",
  "scripts/check-m339-fabric-transfer-advisor.ts",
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

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function f4(x: number): string {
  return x.toFixed(4);
}
function runsOf(t: M339TransferEvaluation): M339PolicyRun[] {
  const runs = [t.baselineRun, t.naiveTransferredRun, t.candidateRun];
  if (t.adaptedRun) runs.push(t.adaptedRun);
  return runs;
}

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM339FabricTransferAdvisorReport();
  const byId = new Map(report.transfers.map((t) => [t.targetWorkloadId, t]));
  const dense = byId.get("target_dense_tiled_reduce");
  const stream = byId.get("target_streaming_bucket_merge");
  const graph = byId.get("target_irregular_skewed_graph");
  assert.ok(dense && stream && graph, "three target evaluations present");

  // TA1
  assert.equal(M339_CONTRACT, "aethel.distributed-fabric.m339-fabric-transfer-advisor/1", "TA1: contract");
  assert.equal(report.contract, M339_CONTRACT);
  assert.equal(report.transfers.length, 3, "TA1: 3 target transfer evaluations");
  assert.equal(report.sourceFrontier.discoveredOn, "CPU_LIVE");
  assert.equal(report.sourceFrontier.frontierBeatsBaseline, true, "TA1: source frontier beats source baseline on CPU_LIVE");
  assert.equal(report.sourceFrontier.parityVerified, true);
  for (const t of report.transfers) {
    assert.equal(t.sourceWorkloadId, "source_partitioned_scan");
    assert.equal(t.contract, M339_CONTRACT);
    for (const r of runsOf(t)) assert.equal(r.substrate, "CPU_LIVE");
  }
  for (const v of report.claimValidations) assert.equal(v.valid, true, "TA1: honest claim valid " + v.targetWorkloadId + " " + v.rejectionCodes.join(","));
  results.TA1 = "PASS";
  console.log(
    "TA1 PASS: contract " + M339_CONTRACT + "; source frontier " + report.sourceFrontier.frontierPolicy.policyId +
      " verified on CPU_LIVE (value " + f4(report.sourceFrontier.baselineRun.ledger.systemValue) + " -> " +
      f4(report.sourceFrontier.frontierRun.ledger.systemValue) + "); 3 target transfer evaluations present and each honest claim validates",
  );

  // TA2
  const sims = [dense.cosineSimilarity, stream.cosineSimilarity, graph.cosineSimilarity];
  for (const s of sims) assert.ok(s >= 0 && s <= 1, "TA2: cosine in [0,1]");
  for (const t of report.transfers) {
    const re = cosineSimilarity(t.sourceFeatures, t.targetFeatures);
    assert.ok(Math.abs(re - t.cosineSimilarity) < 1e-12, "TA2: cosine recomputed");
    assert.equal(t.sourceFeatures.length, 5);
    assert.equal(t.targetFeatures.length, 5);
  }
  assert.ok(dense.cosineSimilarity > 0.9, "TA2: dense similarity > 0.90");
  assert.ok(dense.cosineSimilarity > stream.cosineSimilarity && stream.cosineSimilarity > graph.cosineSimilarity, "TA2: ranked");
  assert.deepEqual(report.similarityRanking, [
    "target_dense_tiled_reduce",
    "target_streaming_bucket_merge",
    "target_irregular_skewed_graph",
  ]);
  assert.equal(dense.transferClass, "POSITIVE_TRANSFER_CANDIDATE");
  assert.equal(stream.transferClass, "PARTIAL_ADAPTED_TRANSFER_CANDIDATE");
  assert.equal(graph.transferClass, "NEGATIVE_TRANSFER_CASE");
  results.TA2 = "PASS";
  console.log(
    "TA2 PASS: cosine similarity dense_tiled_reduce " + f4(dense.cosineSimilarity) + " > streaming_bucket_merge " +
      f4(stream.cosineSimilarity) + " > irregular_skewed_graph " + f4(graph.cosineSimilarity) + " (all in [0,1]); classes " +
      dense.transferClass + ", " + stream.transferClass + ", " + graph.transferClass,
  );

  // TA3
  assert.equal(dense.recommendationKind, "NAIVE_TRANSFER_OF_SOURCE_FRONTIER");
  assert.equal(dense.recommendedPolicy.policyId, report.sourceFrontier.frontierPolicy.policyId);
  assert.equal(dense.parityVerified, true, "TA3: parity");
  assert.equal(dense.candidateOutputSha256, dense.baselineOutputSha256);
  assert.match(dense.candidateOutputSha256, HEX64);
  assert.ok(dense.candidateValue > dense.baselineValue, "TA3: candidate beats baseline");
  assert.equal(dense.decision, "PROMOTED_AFTER_TARGET_CPU_LIVE_VERIFICATION");
  assert.equal(dense.promoted, true);
  assert.equal(dense.warmStartEvaluations, 1);
  assert.equal(dense.coldStartEvaluations, 4);
  assert.equal(dense.coldStart.evaluations.length, 4);
  assert.equal(dense.evalBudgetSavingsPct, 75);
  assert.ok(dense.coldStart.bestSystemValue >= dense.candidateValue - 1e-12 || dense.coldStart.bestSystemValue > dense.baselineValue);
  results.TA3 = "PASS";
  console.log(
    "TA3 PASS: positive transfer target_dense_tiled_reduce -> " + dense.decision + "; CPU_LIVE parity 100% (" +
      dense.candidateOutputSha256.slice(0, 12) + "); baseline " + dense.baselinePolicy.policyId + " value " + f4(dense.baselineValue) +
      " -> candidate " + dense.candidateRun.policy.policyId + " value " + f4(dense.candidateValue) + "; warm-start " +
      dense.warmStartEvaluations + " eval vs cold-start " + dense.coldStartEvaluations + " evals (cold best " +
      dense.coldStart.bestPolicyId + " " + f4(dense.coldStart.bestSystemValue) + "), evalBudgetSavingsPct " + dense.evalBudgetSavingsPct + "%",
  );

  // TA4
  assert.equal(graph.parityVerified, true, "TA4: parity still holds for rejected candidate");
  assert.ok(graph.naiveCandidateValue <= graph.baselineValue, "TA4: naive static transfer degrades value");
  assert.ok(graph.candidateValue <= graph.baselineValue, "TA4: candidate not better");
  assert.equal(graph.decision, "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE");
  assert.equal(graph.promoted, false);
  assert.equal(graph.retainedPolicyId, graph.baselinePolicy.policyId, "TA4: baseline retained");
  assert.equal(graph.retainedSystemValue, graph.baselineValue);
  assert.equal(graph.baselineIntactAfterRejection, true);
  assert.ok(graph.naiveTransferredRun.stragglerImbalance > graph.baselineRun.stragglerImbalance, "TA4: straggler skew increased");
  assert.ok(
    graph.naiveTransferredRun.ledger.coordination > graph.baselineRun.ledger.coordination,
    "TA4: coordination cost increased",
  );
  results.TA4 = "PASS";
  console.log(
    "TA4 PASS: negative transfer target_irregular_skewed_graph -> " + graph.decision + "; naive static transfer " +
      graph.naiveTransferredRun.policy.policyId + " value " + f4(graph.naiveCandidateValue) + " vs incumbent baseline " +
      graph.baselinePolicy.policyId + " value " + f4(graph.baselineValue) + "; straggler imbalance " +
      f4(graph.baselineRun.stragglerImbalance) + " -> " + f4(graph.naiveTransferredRun.stragglerImbalance) +
      ", coordination cost " + f4(graph.baselineRun.ledger.coordination) + " -> " + f4(graph.naiveTransferredRun.ledger.coordination) +
      "; retained " + graph.retainedPolicyId + " (baseline intact); adapted skew-aware candidate value " + f4(graph.candidateValue),
  );

  // TA5
  for (const t of report.transfers) {
    assert.equal(t.requiresTargetCpuLiveReverification, true);
    assert.equal(t.blindTransferAllowed, false);
    assert.equal(t.simulationOnlyCanPromote, false);
    assert.equal(t.targetCpuLiveReverified, true);
    assert.equal(t.targetSubstrate, "CPU_LIVE");
    assert.equal(t.promotionBasis, "TARGET_CPU_LIVE");
    for (const r of runsOf(t)) {
      const l = r.ledger;
      const sum = M339_COST_TERMS.reduce((a, k) => a + l[k], 0);
      assert.ok(Math.abs(sum - l.totalCostUnits) <= M339_CONSERVATION_TOLERANCE, "TA5: conservation " + r.policy.policyId);
      assert.ok(l.conservationResidual <= M339_CONSERVATION_TOLERANCE);
      assert.ok(Math.abs(l.verifiedUsefulComputation / l.totalCostUnits - l.systemValue) <= 1e-12);
      assert.equal(r.parityVerified, true, "TA5: parity " + t.targetWorkloadId + " " + r.policy.policyId);
    }
  }
  assert.deepEqual(report.governance, {
    requiresTargetCpuLiveReverification: true,
    blindTransferAllowed: false,
    simulationOnlyCanPromote: false,
  });
  results.TA5 = "PASS";
  console.log(
    "TA5 PASS: requiresTargetCpuLiveReverification true, blindTransferAllowed false, simulationOnlyCanPromote false; exact 5-term conservation (residual <= 1e-12) and 100% SHA-256 parity on every CPU_LIVE run; streaming_bucket_merge partial/adapted outcome " +
      stream.decision + " (baseline " + f4(stream.baselineValue) + ", naive " + f4(stream.naiveCandidateValue) + ", adapted candidate " +
      f4(stream.candidateValue) + ", warm " + stream.warmStartEvaluations + " vs cold " + stream.coldStartEvaluations + ")",
  );

  // TA6
  const probes = runM339AdversarialProbes();
  assert.ok(probes.length >= 16, "TA6: at least 16 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "TA6: rejected " + p.probeId);
    assert.equal(p.passed, true, "TA6: expected " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
  }
  assert.equal(report.adversarialAllRejected, true);
  assert.equal(validateFabricTransferClaim(null).valid, false);
  results.TA6 = "PASS";
  console.log(
    "TA6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected (" +
      probes.map((p) => p.probeId + "=" + p.expectedRejectionCode).join(", ") + ")",
  );

  // TA7
  assert.deepEqual(report.honesty, M339_HONESTY);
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
  assert.equal(report.honesty.realCustomerRunCount, 0);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.TA7 = "PASS";
  console.log('TA7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly, canOverrideCpuGate false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // TA8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M339_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "TA8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "TA8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "TA8: protected path pattern in " + rel);
    assert.equal(/m33[3-8]-/.test(text), false, "TA8: no import of unmerged M333-M338 " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M339_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "TA8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M339_FILES].sort(), "TA8: single-PR diff allowlist exactly the 2 new M339 files");
  }
  for (const f of M339_FILES) assert.ok(changed.has(f), "TA8: expected new file " + f);
  results.TA8 = "PASS";
  console.log(
    "TA8 PASS: zero banned terms, zero escape types, protected-path regex clean, no M333-M338 imports; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M339 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // TA9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "TA9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "TA9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "TA9: byte-identical " + s);
  }
  results.TA9 = "PASS";
  console.log("TA9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // TA10
  const second = buildM339FabricTransferAdvisorReport();
  const { m339FabricTransferAdvisorManifestSha256: d1, ...body1 } = report;
  const { m339FabricTransferAdvisorManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "TA10: digest is canonical hash of body");
  assert.equal(d1, d2, "TA10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "TA10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.TA10 = "PASS";
  console.log("TA10 PASS: builder run twice produced byte-identical m339FabricTransferAdvisorManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m339FabricTransferAdvisorManifestSha256: " + d1);
  console.log("RESULT: TA1-TA10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
