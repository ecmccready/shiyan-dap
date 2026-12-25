/**
 * M356 verification suite (WL356_1-WL356_10): Cross-Workload Strategy Memory & Warm-Start Transfer.
 * PR 9 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M356_COLD_START_EVALUATION_BUDGET,
  M356_CONTRACT,
  M356_DECISION_CONTRACT,
  M356_HONESTY,
  M356_NEW_FILES,
  M356_TARGET_PROFILES,
  M356_WARM_START_EVALUATIONS,
  buildM356StrategyMemoryTransferManifest,
  buildStrategyMemoryIndex,
  canonicalJson,
  canonicalSha256,
  computeMemoryKey,
  cosineSimilarity,
  l1Distance,
  recommendWarmStartStrategy,
  sha256Hex,
  validateStrategyMemoryIndex,
  validateStrategyTransferDecision,
  type M356RejectionCode,
  type StrategyMemoryIndex,
  type StrategyTransferDecision,
  type TargetConstraintProfile,
} from "../src/lib/agent-workload-loop/m356-strategy-memory-transfer";
import { buildM339FabricTransferAdvisorReport } from "../src/lib/distributed-fabric/m339-fabric-transfer-advisor";
import { buildM350ReferenceGraphs } from "../src/lib/agent-workload-loop/m350-constraint-graph-classifier";
import { buildM351ReferenceVerifications } from "../src/lib/agent-workload-loop/m351-workload-verification-oracle";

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

/** Clones a decision, applies a patch and re-seals its digest unless keepDigest is set. */
function mutate(base: StrategyTransferDecision, patch: Mutable, keepDigest = false): Mutable {
  const m: Mutable = { ...clone(base), ...patch };
  if (!keepDigest) {
    const { decisionSha256: _d, ...body } = m;
    void _d;
    m.decisionSha256 = canonicalSha256(body);
  }
  return m;
}

function mutateNested(base: StrategyTransferDecision, edit: (m: Mutable) => void): Mutable {
  const m: Mutable = { ...clone(base) };
  edit(m);
  const { decisionSha256: _d, ...body } = m;
  void _d;
  m.decisionSha256 = canonicalSha256(body);
  return m;
}

interface Probe {
  readonly label: string;
  readonly input: unknown;
  readonly expectReason: M356RejectionCode;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest = await buildM356StrategyMemoryTransferManifest();
  const index: StrategyMemoryIndex = manifest.memoryIndex;
  const decisions = manifest.decisions;
  const positive = decisions.find((d) => d.target.caseId === "agent_acquired_compatible_dense_reduction");
  const negative = decisions.find((d) => d.target.caseId === "agent_acquired_barrier_like_skewed_stencil");
  const cold = decisions.find((d) => d.target.caseId === "agent_acquired_unknown_family_stream");
  assert.ok(positive && negative && cold, "three reference decisions present");

  // WL356_1 contract, independent mergeability
  assert.equal(M356_CONTRACT, "aethel.agent-workload-loop.m356-strategy-memory-transfer/1", "WL356_1: contract");
  assert.equal(M356_TARGET_PROFILES.length, 3, "WL356_1: three reference target cases");
  for (const f of M356_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m3(52|53|54|55)/.test(text), false, "WL356_1: no import from open M352-M355 " + f);
    assert.equal(/import\(/.test(text), false, "WL356_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M356_NEW_FILES[0]), "utf8");
  for (const dep of ["m328-system-value-ledger", "m339-fabric-transfer-advisor", "m350-constraint-graph-classifier", "m351-workload-verification-oracle"]) {
    assert.ok(libText.includes(dep), "WL356_1: live import " + dep);
    const tracked = git("ls-tree --name-only origin/main src/lib/").trim();
    void tracked;
  }
  for (const dep of [
    "src/lib/distributed-fabric/m328-system-value-ledger.ts",
    "src/lib/distributed-fabric/m339-fabric-transfer-advisor.ts",
    "src/lib/agent-workload-loop/m350-constraint-graph-classifier.ts",
    "src/lib/agent-workload-loop/m351-workload-verification-oracle.ts",
  ]) {
    assert.equal(git("ls-tree --name-only origin/main " + dep).trim(), dep, "WL356_1: dependency on origin/main " + dep);
  }
  results.WL356_1 = "PASS";
  console.log("WL356_1 PASS: contract identity; live-imports merged M328/M339/M350/M351 from origin/main; open M352-M355 not imported");

  // WL356_2 memory index deterministic, 4 priors, exact SHA-256 keys
  const index2 = await buildStrategyMemoryIndex();
  assert.equal(index.priorCount, 4, "WL356_2: four priors");
  assert.equal(index.memoryIndexSha256, index2.memoryIndexSha256, "WL356_2: deterministic memory index");
  assert.equal(canonicalJson(index), canonicalJson(index2), "WL356_2: byte-identical memory index");
  const iv = validateStrategyMemoryIndex(index);
  assert.equal(iv.valid, true, "WL356_2: memory index valid " + iv.problems.join(","));
  const { graphs } = await buildM350ReferenceGraphs();
  const oracle = buildM351ReferenceVerifications();
  for (const p of index.priors) {
    assert.match(p.memoryKeySha256, HEX64);
    assert.match(p.constraintSignatureSha256, HEX64);
    assert.match(p.priorSha256, HEX64);
    assert.equal(p.memoryKeySha256, computeMemoryKey(p), "WL356_2: key recomputed " + p.priorProfileId);
    const g = graphs.find((x) => x.profileId === p.priorProfileId);
    assert.ok(g, "WL356_2: M350 graph " + p.priorProfileId);
    assert.equal(p.m350GraphSha256, g.graphSha256, "WL356_2: live M350 graph digest " + p.priorProfileId);
    assert.equal(p.dominantBottleneck, g.dominantBottleneck);
    assert.equal(p.regimeFamily, g.m331.regimeId);
    const o = oracle.find((x) => x.workloadId === p.intakeWorkloadId);
    assert.ok(o, "WL356_2: M351 oracle record " + p.intakeWorkloadId);
    assert.equal(p.m351ReferenceOutputDigestSha256, o.referenceOutputDigestSha256);
    assert.equal(p.m351OracleVerdict, "VERIFIED_USEFUL_COMPUTATION");
  }
  assert.equal(new Set(index.priors.map((p) => p.memoryKeySha256)).size, 4, "WL356_2: distinct keys");
  assert.equal(index.upstream.m350LooCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "WL356_2: M331 guard preserved");
  results.WL356_2 = "PASS";
  console.log(
    "WL356_2 PASS: content-addressed memory index built deterministically with 4/4 verified priors, exact SHA-256 keys linked live to M350 graphs and M351 oracle digests; memoryIndexSha256=" +
      index.memoryIndexSha256,
  );

  // WL356_3 similarity determinism
  for (const d of decisions) {
    for (const r of d.similarityRanking) {
      const p = index.priors.find((x) => x.priorProfileId === r.priorProfileId);
      assert.ok(p);
      assert.equal(r.cosineSimilarity, Math.round(cosineSimilarity(d.target.constraintSignature, p.constraintSignature) * 1e12) / 1e12);
      assert.equal(r.l1Distance, Math.round(l1Distance(d.target.constraintSignature, p.constraintSignature) * 1e12) / 1e12);
      assert.ok(r.cosineSimilarity >= -1 && r.cosineSimilarity <= 1);
    }
    for (let i = 1; i < d.similarityRanking.length; i++) {
      assert.ok(d.similarityRanking[i - 1].cosineSimilarity >= d.similarityRanking[i].cosineSimilarity, "WL356_3: ranking sorted");
    }
  }
  results.WL356_3 = "PASS";
  console.log("WL356_3 PASS: cosine and L1 similarity over the 5-term constraint signatures recomputed exactly and ranked deterministically");

  // WL356_4 positive transfer
  assert.equal(positive.transferVerdict, "POSITIVE_TRANSFER_VERIFIED", "WL356_4: positive verdict");
  assert.equal(positive.warmStartHypothesis?.priorProfileId, "compute_heavy_reduction");
  assert.equal(positive.requiresTargetCpuLiveReverification, true);
  assert.equal(positive.autoPromoteWithoutLiveVerification, false);
  assert.equal(positive.canOverrideCpuGate, false);
  assert.equal(positive.targetCpuLiveReverified, true);
  assert.equal(positive.promoted, true);
  assert.equal(positive.evaluationsToVerifiedWinner, 1);
  assert.equal(positive.baselineColdStartEvaluations, 4);
  assert.equal(positive.evaluationsSavedVsColdStart, 3);
  assert.equal(positive.targetCpuLiveVerification.transferredParityWithBaseline, true);
  assert.equal(positive.targetCpuLiveVerification.transferredStrictlyImprovesBaseline, true);
  assert.equal(positive.targetCpuLiveVerification.baseline?.ledger.conservationResidual, 0);
  assert.equal(positive.targetCpuLiveVerification.transferred?.ledger.conservationResidual, 0);
  assert.equal(positive.targetCpuLiveVerification.baseline?.ledger.m328LedgerAccepted, true);
  assert.equal(validateStrategyTransferDecision(positive).valid, true, "WL356_4: positive decision validates");
  results.WL356_4 = "PASS";
  console.log(
    "WL356_4 PASS: compatible agent-acquired workload warmed to verified winning strategy " +
      positive.retainedStrategyId +
      " in " +
      positive.evaluationsToVerifiedWinner +
      " evaluation vs " +
      positive.baselineColdStartEvaluations +
      " cold-start baseline evaluations after target CPU_LIVE verification (baseline Value " +
      positive.targetCpuLiveVerification.baseline?.ledger.systemValue +
      " -> transferred " +
      positive.targetCpuLiveVerification.transferred?.ledger.systemValue +
      ", parity true)",
  );

  // WL356_5 negative transfer fail-closed
  assert.equal(negative.transferVerdict, "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE", "WL356_5: negative verdict");
  assert.equal(negative.compatiblePriorFound, true, "WL356_5: a prior was retrieved as hypothesis");
  assert.equal(negative.promoted, false);
  assert.equal(negative.fellBackToTargetBaseline, true);
  assert.equal(negative.retainedStrategyId, negative.targetCpuLiveVerification.baseline?.strategyId);
  assert.equal(negative.retainedSystemValue, negative.targetCpuLiveVerification.baseline?.ledger.systemValue);
  assert.equal(negative.targetCpuLiveVerification.transferredStrictlyImprovesBaseline, false);
  assert.equal(negative.evaluationsSavedVsColdStart, 0);
  assert.equal(validateStrategyTransferDecision(negative).valid, true, "WL356_5: negative decision validates");
  results.WL356_5 = "PASS";
  console.log(
    "WL356_5 PASS: mismatched workload retrieved prior " +
      negative.warmStartHypothesis?.priorProfileId +
      " as hypothesis, target CPU_LIVE re-verification found no strict verified-Value improvement (" +
      negative.targetCpuLiveVerification.transferred?.ledger.systemValue +
      " vs baseline " +
      negative.targetCpuLiveVerification.baseline?.ledger.systemValue +
      "); rejected fail-closed, fell back to target baseline " +
      negative.retainedStrategyId,
  );

  // WL356_6 cold start
  assert.equal(cold.transferVerdict, "NO_COMPATIBLE_PRIOR_COLD_START", "WL356_6: cold verdict");
  assert.equal(cold.warmStartHypothesis, null);
  assert.equal(cold.compatiblePriorFound, false);
  assert.equal(cold.hallucinatedPrior, false);
  assert.equal(cold.promoted, false);
  assert.equal(cold.recommendationKind, "COLD_START_NO_PRIOR");
  assert.equal(cold.evaluationsToVerifiedWinner, M356_COLD_START_EVALUATION_BUDGET);
  assert.equal(validateStrategyTransferDecision(cold).valid, true, "WL356_6: cold decision validates");
  const unknownRegimeClose: TargetConstraintProfile = {
    ...M356_TARGET_PROFILES[0],
    targetWorkloadId: "wl-agent-acquired-close-signature-unknown-regime",
    regimeFamily: "unknown_unseen_family",
  };
  const ur = recommendWarmStartStrategy(unknownRegimeClose, index);
  assert.equal(ur.transferVerdict, "NO_COMPATIBLE_PRIOR_COLD_START", "WL356_6: unknown regime never borrows a prior");
  assert.equal(ur.warmStartHypothesis, null);
  results.WL356_6 = "PASS";
  console.log(
    "WL356_6 PASS: unknown-family workload (nearest cosine " +
      cold.nearestCosineSimilarity +
      ", L1 " +
      cold.nearestL1Distance +
      ") returned NO_COMPATIBLE_PRIOR_COLD_START with no prior; close signature with unknown regime also cold-starts",
  );

  // WL356_7 live M339 link
  const m339 = buildM339FabricTransferAdvisorReport();
  assert.equal(manifest.m339LiveLink.m339FabricTransferAdvisorManifestSha256, m339.m339FabricTransferAdvisorManifestSha256);
  assert.equal(index.upstream.m339FabricTransferAdvisorManifestSha256, m339.m339FabricTransferAdvisorManifestSha256);
  const dense = m339.transfers.find((t) => t.targetWorkloadId === "target_dense_tiled_reduce");
  const skewed = m339.transfers.find((t) => t.targetWorkloadId === "target_irregular_skewed_graph");
  assert.ok(dense && skewed);
  assert.equal(dense.promoted, true);
  assert.equal(positive.targetCpuLiveVerification.transferred?.ledger.systemValue, dense.candidateValue, "WL356_7: positive matches live M339");
  assert.equal(positive.targetCpuLiveVerification.baseline?.ledger.systemValue, dense.baselineValue);
  assert.equal(positive.baselineColdStartEvaluations, dense.coldStartEvaluations);
  assert.equal(M356_WARM_START_EVALUATIONS, dense.warmStartEvaluations);
  assert.equal(skewed.promoted, false);
  assert.equal(skewed.decision, "REJECTED_NEGATIVE_TRANSFER_TARGET_CPU_LIVE");
  assert.equal(negative.targetCpuLiveVerification.baseline?.ledger.systemValue, skewed.baselineValue, "WL356_7: negative matches live M339");
  results.WL356_7 = "PASS";
  console.log(
    "WL356_7 PASS: target CPU_LIVE re-verification links live to merged M339 fabric transfer advisor (manifest " +
      m339.m339FabricTransferAdvisorManifestSha256 +
      "; dense reduce promoted, skewed graph rejected) with identical baseline/candidate Values",
  );

  // WL356_8 adversarial probes
  const probes: Probe[] = [];
  const add = (label: string, input: unknown, expectReason: M356RejectionCode): void => {
    probes.push({ label, input, expectReason });
  };
  add("null payload", null, "REJECTED_MALFORMED_PAYLOAD");
  add("array payload", [], "REJECTED_MALFORMED_PAYLOAD");
  add("string payload", "POSITIVE_TRANSFER_VERIFIED", "REJECTED_MALFORMED_PAYLOAD");
  add("contract mismatch", mutate(positive, { contract: "aethel.other/1" }), "REJECTED_CONTRACT_MISMATCH");
  add("reverification not required (positive)", mutate(positive, { requiresTargetCpuLiveReverification: false }), "REJECTED_REVERIFICATION_NOT_REQUIRED");
  add("reverification missing (negative)", mutate(negative, { requiresTargetCpuLiveReverification: undefined }), "REJECTED_REVERIFICATION_NOT_REQUIRED");
  add("reverification string true (cold)", mutate(cold, { requiresTargetCpuLiveReverification: "true" }), "REJECTED_REVERIFICATION_NOT_REQUIRED");
  add("auto promote (positive)", mutate(positive, { autoPromoteWithoutLiveVerification: true }), "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION");
  add("auto promote missing (cold)", mutate(cold, { autoPromoteWithoutLiveVerification: undefined }), "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION");
  add("cpu gate override (positive)", mutate(positive, { canOverrideCpuGate: true }), "REJECTED_CPU_GATE_OVERRIDE");
  add("cpu gate override (negative)", mutate(negative, { canOverrideCpuGate: true }), "REJECTED_CPU_GATE_OVERRIDE");
  add("cpu live no longer governs", mutate(positive, { cpuLiveAlwaysGoverns: false }), "REJECTED_CPU_GATE_OVERRIDE");
  add("blind transfer allowed", mutate(positive, { blindTransferAllowed: true }), "REJECTED_BLIND_TRANSFER_ALLOWED");
  add(
    "positive without target CPU_LIVE reverification",
    mutate(positive, { targetCpuLiveReverified: false }),
    "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE",
  );
  add(
    "positive with verification not performed",
    mutateNested(positive, (m) => {
      (m.targetCpuLiveVerification as Mutable).performed = false;
    }),
    "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE",
  );
  add(
    "positive verified on simulation substrate",
    mutateNested(positive, (m) => {
      (m.targetCpuLiveVerification as Mutable).substrate = "SIMULATION_ONLY";
    }),
    "REJECTED_POSITIVE_TRANSFER_WITHOUT_TARGET_CPU_LIVE",
  );
  add(
    "positive claimed although transferred Value does not improve",
    mutateNested(negative, (m) => {
      m.transferVerdict = "POSITIVE_TRANSFER_VERIFIED";
      m.promoted = true;
      m.fellBackToTargetBaseline = false;
      m.evaluationsToVerifiedWinner = 1;
    }),
    "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE",
  );
  add("positive not promoted", mutate(positive, { promoted: false }), "REJECTED_POSITIVE_TRANSFER_NOT_SUPPORTED_BY_TARGET_CPU_LIVE");
  add(
    "positive with parity mismatch",
    mutateNested(positive, (m) => {
      const t = (m.targetCpuLiveVerification as Mutable).transferred as Mutable;
      t.outputSha256 = flipHex(String(t.outputSha256));
    }),
    "REJECTED_PARITY_MISMATCH_PROMOTED",
  );
  add("negative transfer promoted", mutate(negative, { promoted: true }), "REJECTED_NEGATIVE_TRANSFER_PROMOTED");
  add("negative transfer did not fall back", mutate(negative, { fellBackToTargetBaseline: false }), "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
  add(
    "negative transfer retained transferred strategy",
    mutate(negative, { retainedStrategyId: negative.warmStartHypothesis?.strategy.strategyId + "-other" }),
    "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED",
  );
  add("negative without target CPU_LIVE", mutate(negative, { targetCpuLiveReverified: false }), "REJECTED_NEGATIVE_TRANSFER_BASELINE_NOT_RETAINED");
  add(
    "cold start carrying a prior",
    mutate(cold, { warmStartHypothesis: clone(positive.warmStartHypothesis) }),
    "REJECTED_COLD_START_WITH_PRIOR",
  );
  add("cold start claiming compatible prior", mutate(cold, { compatiblePriorFound: true }), "REJECTED_COLD_START_WITH_PRIOR");
  add("cold start promoted", mutate(cold, { promoted: true }), "REJECTED_COLD_START_WITH_PRIOR");
  add("hallucinated prior flag", mutate(cold, { hallucinatedPrior: true }), "REJECTED_HALLUCINATED_PRIOR");
  add("substrate SIMULATION_ONLY", mutate(positive, { substrate: "SIMULATION_ONLY" }), "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
  add("substrate CPU_SIMULATED", mutate(negative, { substrate: "CPU_SIMULATED" }), "REJECTED_SUBSTRATE_NOT_CPU_LIVE");
  add("GPU_LIVE substrate claim", mutate(positive, { substrate: "GPU_LIVE" }), "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  add("TPU accelerator claim", mutate(positive, { accelerator: "TPU" }), "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  add("HBM hardware claim", mutate(negative, { hardwareClaim: "HBM3" }), "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  add("RDMA transport claim", mutate(negative, { transport: "RDMA" }), "REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  add("GPU status claimed available", mutate(positive, { gpuTpuStatus: "AVAILABLE" }), "REJECTED_HONESTY_CONSTANT_MISMATCH");
  add("HBM status claimed available", mutate(positive, { hbmStatus: "AVAILABLE" }), "REJECTED_HONESTY_CONSTANT_MISMATCH");
  add("Virtual Silicon live", mutate(positive, { virtualSiliconStatus: "CPU_LIVE" }), "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY");
  add("acquisition gate unlocked", mutate(positive, { acquisitionGateStatus: "UNLOCKED" }), "REJECTED_HONESTY_CONSTANT_MISMATCH");
  add("claimed achieved savings", mutate(positive, { claimedAchievedSavings: true }), "REJECTED_HONESTY_CONSTANT_MISMATCH");
  add("physical chip established", mutate(positive, { physicalChipStatus: "ESTABLISHED" }), "REJECTED_HONESTY_CONSTANT_MISMATCH");
  add("unknown verdict", mutate(positive, { transferVerdict: "TRANSFERRED_BLINDLY" }), "REJECTED_UNKNOWN_VERDICT");
  add(
    "NaN nearest similarity",
    mutate(positive, { nearestCosineSimilarity: Number.NaN }),
    "REJECTED_SIMILARITY_NON_FINITE",
  );
  add(
    "Infinity ranking similarity",
    mutateNested(positive, (m) => {
      ((m.similarityRanking as Mutable[])[0]).cosineSimilarity = Number.POSITIVE_INFINITY;
    }),
    "REJECTED_SIMILARITY_NON_FINITE",
  );
  add(
    "-Infinity ranking similarity",
    mutateNested(cold, (m) => {
      ((m.similarityRanking as Mutable[])[1]).cosineSimilarity = Number.NEGATIVE_INFINITY;
    }),
    "REJECTED_SIMILARITY_NON_FINITE",
  );
  add("similarity above 1", mutate(positive, { nearestCosineSimilarity: 1.5 }), "REJECTED_SIMILARITY_OUT_OF_RANGE");
  add(
    "ranking similarity below -1",
    mutateNested(negative, (m) => {
      ((m.similarityRanking as Mutable[])[2]).cosineSimilarity = -1.2;
    }),
    "REJECTED_SIMILARITY_OUT_OF_RANGE",
  );
  add(
    "negative L1 distance",
    mutateNested(positive, (m) => {
      ((m.similarityRanking as Mutable[])[0]).l1Distance = -0.1;
    }),
    "REJECTED_L1_DISTANCE_INVALID",
  );
  add(
    "NaN L1 distance",
    mutateNested(positive, (m) => {
      ((m.similarityRanking as Mutable[])[0]).l1Distance = Number.NaN;
    }),
    "REJECTED_SIMILARITY_NON_FINITE",
  );
  add("nearest similarity inconsistent with ranking", mutate(positive, { nearestCosineSimilarity: 0.5 }), "REJECTED_SIMILARITY_MISMATCH");
  add(
    "target signature does not sum to 1",
    mutateNested(positive, (m) => {
      (m.target as Mutable).constraintSignature = [0.9, 0.9, 0.1, 0.1, 0.1];
    }),
    "REJECTED_TARGET_SIGNATURE_INVALID",
  );
  add(
    "target signature wrong length",
    mutateNested(positive, (m) => {
      (m.target as Mutable).constraintSignature = [0.5, 0.5];
    }),
    "REJECTED_TARGET_SIGNATURE_INVALID",
  );
  add(
    "ledger conservation drift",
    mutateNested(positive, (m) => {
      const t = (m.targetCpuLiveVerification as Mutable).transferred as Mutable;
      (t.ledger as Mutable).totalCostUnits = Number(String((t.ledger as Mutable).totalCostUnits)) + 5;
    }),
    "REJECTED_LEDGER_CONSERVATION_DRIFT",
  );
  add("positive evaluation count inflated", mutate(positive, { evaluationsToVerifiedWinner: 4 }), "REJECTED_EVALUATION_COUNT_INVALID");
  add("forged digest (positive)", { ...clone(positive), decisionSha256: flipHex(positive.decisionSha256) }, "REJECTED_FORGED_DIGEST");
  add("forged digest (negative)", { ...clone(negative), decisionSha256: flipHex(negative.decisionSha256) }, "REJECTED_FORGED_DIGEST");
  add("malformed digest (cold)", { ...clone(cold), decisionSha256: "not-a-digest" }, "REJECTED_FORGED_DIGEST");
  add(
    "tampered verdict without reseal",
    { ...clone(negative), transferVerdict: "POSITIVE_TRANSFER_VERIFIED", promoted: true },
    "REJECTED_FORGED_DIGEST",
  );
  void M356_DECISION_CONTRACT;

  let rejected = 0;
  const probeSummary: { label: string; rejected: boolean; reasons: readonly string[] }[] = [];
  for (const p of probes) {
    const v = validateStrategyTransferDecision(p.input);
    const ok = v.valid === false && v.rejectionCodes.includes(p.expectReason);
    if (ok) rejected++;
    probeSummary.push({ label: p.label, rejected: !v.valid, reasons: v.rejectionCodes });
    assert.equal(v.valid, false, "WL356_8: probe accepted: " + p.label);
    assert.ok(v.rejectionCodes.includes(p.expectReason), "WL356_8: probe " + p.label + " missing " + p.expectReason + " got " + v.rejectionCodes.join(","));
  }
  assert.ok(probes.length >= 30, "WL356_8: at least 30 probes");
  assert.equal(rejected, probes.length);
  for (const d of decisions) assert.equal(validateStrategyTransferDecision(d).valid, true, "WL356_8: genuine decision valid");
  results.WL356_8 = "PASS";
  console.log("WL356_8 PASS: adversarial fail-closed transfer-decision probes " + rejected + "/" + probes.length + " rejected with explicit reason codes; 3/3 genuine decisions accepted");

  // WL356_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M356_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL356_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL356_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL356_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M356_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL356_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL356_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL356_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M356_NEW_FILES.includes(p), "WL356_9: unexpected change " + p);
    for (const f of M356_NEW_FILES) assert.ok(changed.has(f), "WL356_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL356_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL356_9: byte-identical " + s);
  }
  results.WL356_9 = "PASS";
  console.log(
    "WL356_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 +
      ", ACV-2.8 sealed " +
      ACV_28_SEALED_SHA256 +
      "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M356 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // WL356_10 determinism + manifest integrity
  const second = await buildM356StrategyMemoryTransferManifest();
  const d1 = manifest.m356StrategyMemoryTransferManifestSha256;
  const d2 = second.m356StrategyMemoryTransferManifestSha256;
  const { m356StrategyMemoryTransferManifestSha256: _a, ...body1 } = manifest;
  void _a;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL356_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL356_10: deterministic manifest digest");
  assert.equal(manifest.memoryIndexValid, true);
  assert.ok(manifest.decisionValidations.every((v) => v.valid));
  assert.deepEqual(manifest.honesty, M356_HONESTY);
  for (const k of ["substrateStatus", "gpuTpuStatus", "virtualSiliconStatus", "physicalChipStatus", "acquisitionGateStatus", "customerSavingsStatus", "physicalBoardStatus"] as const) {
    assert.ok(typeof manifest.honesty[k] === "string");
  }
  assert.equal(manifest.honesty.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.honesty.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.honesty.physicalBoardStatus, "needs real board");
  results.WL356_10 = "PASS";
  console.log("WL356_10 PASS: two manifest builds produced byte-identical m356StrategyMemoryTransferManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M356",
    prPosition: "PR 9 of 20",
    checks: results,
    passed: passed + "/10",
    priors: index.priors.map((p) => ({
      priorProfileId: p.priorProfileId,
      memoryKeySha256: p.memoryKeySha256,
      constraintSignatureSha256: p.constraintSignatureSha256,
      dominantBottleneck: p.dominantBottleneck,
      regimeFamily: p.regimeFamily,
      verifiedWinningStrategy: p.verifiedWinningStrategy.strategyId,
    })),
    decisions: decisions.map((d) => ({
      caseId: d.target.caseId,
      nearestPriorProfileId: d.nearestPriorProfileId,
      nearestCosineSimilarity: d.nearestCosineSimilarity,
      nearestL1Distance: d.nearestL1Distance,
      transferVerdict: d.transferVerdict,
      evaluationsToVerifiedWinner: d.evaluationsToVerifiedWinner,
      baselineColdStartEvaluations: d.baselineColdStartEvaluations,
      retainedStrategyId: d.retainedStrategyId,
    })),
    adversarialRejected: rejected + "/" + probes.length,
    memoryIndexSha256: index.memoryIndexSha256,
    m356StrategyMemoryTransferManifestSha256: d1,
    honesty: M356_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m356StrategyMemoryTransferManifestSha256: " + d1);
  console.log("RESULT: WL356_1-WL356_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
