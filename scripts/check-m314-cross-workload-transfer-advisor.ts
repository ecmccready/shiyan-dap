/**
 * M314 verification suite (WT1-WT10): Cross-Workload Structural Transfer & Regret-Bounded Advisor.
 * PR 7 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CPU_LIVE_STRUCTURAL_LIBRARY,
  M314_CONTRACT,
  M314_HONESTY,
  M314_UNSEEN_STREAMING_TARGET,
  decideTransferPromotion,
  recommendTransferPolicies,
  runM314TransferAdvisor,
  verifyM314ManifestSeal,
} from "../src/lib/multiscale-chip/cross-workload-transfer-advisor";
import {
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "../src/lib/multiscale-chip/multiscale-artifact-reuse";
import { canonicalSha256 } from "../src/lib/multiscale-chip/tesseract-topology";

const ROOT = process.cwd();
const M314_FILES = [
  "src/lib/multiscale-chip/cross-workload-transfer-advisor.ts",
  "scripts/check-m314-cross-workload-transfer-advisor.ts",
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
  "src/lib/multiscale-chip/multiscale-artifact-reuse.ts",
];

const EXPECTED_CLASS_IDS = [
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
  "cpu_live_graph_dijkstra_csr",
  "cpu_live_tiled_gemm_f64",
  "cpu_live_streaming_rle_delta_codec",
  "cpu_live_branch_bound_knapsack",
  "cpu_live_radix2_fft_spectrum",
  "cpu_live_stratified_antithetic_mc",
  "cpu_live_hash_join_aggregation",
  "cpu_live_dpll_unit_prop_sat",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const report = runM314TransferAdvisor();
  assert.equal(report.contract, M314_CONTRACT);
  assert.equal(M314_CONTRACT, "aethel.multiscale-chip.cross-workload-transfer-advisor/1");

  // WT1
  assert.equal(CPU_LIVE_STRUCTURAL_LIBRARY.length, 12, "WT1: 12 descriptors");
  assert.deepEqual(CPU_LIVE_STRUCTURAL_LIBRARY.map((d) => d.classId), EXPECTED_CLASS_IDS, "WT1: taxonomy");
  assert.deepEqual(CPU_LIVE_STRUCTURAL_LIBRARY.map((d) => d.classNumber), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      assert.notDeepEqual(CPU_LIVE_STRUCTURAL_LIBRARY[i].signature, CPU_LIVE_STRUCTURAL_LIBRARY[j].signature, "WT1: distinct " + i + "/" + j);
    }
    for (const v of Object.values(CPU_LIVE_STRUCTURAL_LIBRARY[i].signature)) assert.ok(v >= 0 && v <= 1, "WT1: axis range");
  }
  assert.equal(report.libraryDistinctness.allMutuallyDistinct, true);
  assert.equal(report.structuralAxes.length, 5);
  console.log("WT1 PASS: all 12 CPU_LIVE structural descriptors present (M272 1-4, M310 5-8, M311 9-12) across 5 axes and mutually distinct");

  // WT2
  const full = report.fullRanking;
  assert.equal(full.length, 12);
  for (let i = 1; i < full.length; i++) {
    assert.ok(full[i - 1].cosineSimilarity >= full[i].cosineSimilarity, "WT2: ranked by similarity at " + i);
    assert.equal(full[i].rank, i + 1);
  }
  for (const r of full) {
    assert.ok(Number.isFinite(r.upperRegretBound) && r.upperRegretBound >= 0, "WT2: finite non-negative regret " + r.sourceClassId);
    assert.ok(Number.isFinite(r.cosineSimilarity) && Number.isFinite(r.l2Distance) && r.l2Distance >= 0);
  }
  assert.equal(report.regretBoundMonotonicity.strictlyTighteningWithSimilarity, true, "WT2: monotone");
  assert.equal(report.regretBoundMonotonicity.allFiniteAndNonNegative, true);
  const again = recommendTransferPolicies(M314_UNSEEN_STREAMING_TARGET, CPU_LIVE_STRUCTURAL_LIBRARY, 3);
  assert.deepEqual(again, report.advice, "WT2: deterministic advice");
  assert.equal(report.advice.recommendations.length, 3);
  console.log(
    "WT2 PASS: top-K ranked deterministically; regret bounds finite, non-negative, strictly tightening with similarity (" +
      report.regretBoundMonotonicity.checkedPairs +
      " pairs). Top-3: " +
      report.advice.recommendations
        .map((r) => "#" + r.rank + " " + r.sourceClassId + " cos=" + r.cosineSimilarity.toFixed(6) + " l2=" + r.l2Distance.toFixed(6) + " regret<=" + r.upperRegretBound.toFixed(6) + " prior=" + r.recommendedPolicyPrior)
        .join("; "),
  );

  // WT3
  for (const r of [...full, ...report.advice.recommendations]) {
    assert.equal(r.requiresTargetCpuLiveReverification, true, "WT3: reverification " + r.sourceClassId);
    assert.equal(r.autoPromoteAllowed, false, "WT3: autoPromote " + r.sourceClassId);
    assert.equal(r.promoted, false, "WT3: prior not promoted " + r.sourceClassId);
  }
  assert.equal(report.advice.requiresTargetCpuLiveReverification, true);
  assert.equal(report.advice.autoPromoteAllowed, false);
  console.log("WT3 PASS: every recommendation sets requiresTargetCpuLiveReverification === true and autoPromoteAllowed === false");

  // WT4
  const base = report.baseline;
  const pos = report.positiveTransfer;
  assert.equal(base.substrate, "CPU_LIVE");
  assert.equal(pos.evaluation.substrate, "CPU_LIVE");
  assert.equal(pos.evaluation.executedLiveOnCpu, true);
  assert.equal(pos.evaluation.exactOutputParity, true, "WT4: parity");
  assert.equal(pos.evaluation.outputChecksumSha256, base.outputChecksumSha256);
  assert.ok(pos.evaluation.vc > base.vc, "WT4: VC improved");
  assert.equal(pos.decision.decision, "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION");
  assert.equal(pos.decision.promoted, true);
  assert.equal(pos.decision.cpuLiveReverified, true);
  assert.equal(report.convergence.positiveTransferAcceleratesConvergence, true, "WT4: convergence");
  console.log(
    "WT4 PASS: positive transfer from " + pos.sourceClassId + " (" + pos.evaluation.policyId + ") ran live on CPU_LIVE, exact parity, VC " +
      base.vc.toFixed(8) + " -> " + pos.evaluation.vc.toFixed(8) + " (cost " + base.deterministicWorkCost + " -> " + pos.evaluation.deterministicWorkCost +
      "), " + pos.decision.decision + "; convergence cold=" + report.convergence.coldStartEvaluationsToFirstImprovement +
      " vs transfer-guided=" + report.convergence.transferGuidedEvaluationsToFirstImprovement + " live evaluations",
  );

  // WT5
  const neg = report.negativeTransferProbe;
  assert.equal(neg.evaluation.substrate, "CPU_LIVE");
  assert.equal(neg.evaluation.exactOutputParity, true, "WT5: negative prior still parity-correct but costlier");
  assert.ok(neg.evaluation.vc < base.vc, "WT5: negative VC lower");
  assert.equal(neg.decision.decision, "REJECTED_NEGATIVE_TRANSFER_ROLLBACK");
  assert.equal(neg.decision.promoted, false);
  assert.equal(neg.decision.baselinePreserved, true);
  console.log(
    "WT5 PASS: adversarial negative-transfer prior from " + neg.sourceClassId + " (" + neg.evaluation.policyId + ") VC " +
      neg.evaluation.vc.toFixed(8) + " < baseline " + base.vc.toFixed(8) + " (cost " + neg.evaluation.deterministicWorkCost + ") -> " +
      neg.decision.decision + ", active policy preserved = " + neg.decision.activePolicyAfter,
  );

  // WT6
  const unv = report.unverifiedPromotionProbe.decision;
  assert.equal(unv.decision, "REJECTED_MISSING_CPU_LIVE_REVERIFICATION");
  assert.equal(unv.promoted, false);
  assert.equal(unv.cpuLiveReverified, false);
  assert.equal(unv.baselinePreserved, true);
  const missingEval = decideTransferPromotion(
    { policyId: pos.evaluation.policyId, cpuLiveReverified: true, evaluation: null, baselineVc: base.vc },
    "BASELINE_TWO_PASS_STREAM",
  );
  assert.equal(missingEval.decision, "REJECTED_MISSING_CPU_LIVE_REVERIFICATION");
  assert.equal(report.virtualSiliconOverrideProbe.decision.decision, "REJECTED_NOT_CPU_LIVE");
  assert.equal(report.virtualSiliconOverrideProbe.decision.promoted, false);
  console.log("WT6 PASS: unverified promotion (cpuLiveReverified: false) -> " + unv.decision + "; missing evaluation -> " + missingEval.decision + "; SIMULATION_ONLY claim -> " + report.virtualSiliconOverrideProbe.decision.decision);

  // WT7
  const m294 = buildMultiscaleArtifactReuseSnapshot();
  assert.equal(verifyMultiscaleArtifactReuseSeal(m294).valid, true, "WT7: M294 seal");
  assert.ok(m294.indexedArtifacts.length > 0);
  for (const a of m294.indexedArtifacts) assert.equal(a.reverificationContract.requiresConsumerCpuLiveReverification, true, "WT7: " + a.artifactId);
  assert.equal(report.m294Composition.sealValid, true);
  assert.equal(report.m294Composition.allArtifactsRequireConsumerCpuLiveReverification, true);
  assert.equal(report.m294Composition.mutated, false);
  assert.equal(report.m294Composition.multiscaleArtifactReuseManifestSha256, m294.multiscaleArtifactReuseManifestSha256);
  assert.equal(gitLines("diff --name-only origin/main -- src/lib/multiscale-chip/multiscale-artifact-reuse.ts").length, 0, "WT7: M294 unmodified");
  console.log("WT7 PASS: composes with M294 (" + m294.indexedArtifacts.length + " indexed artifacts, every requiresConsumerCpuLiveReverification === true, seal valid) multiscaleArtifactReuseManifestSha256=" + m294.multiscaleArtifactReuseManifestSha256);

  // WT8
  const h = report.honesty;
  assert.deepEqual(h, M314_HONESTY);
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
  assert.equal(verifyM314ManifestSeal(report), true, "WT8: seal");
  const perturbed = { ...report, runtimeTelemetry: { ...report.runtimeTelemetry, totalElapsedMs: report.runtimeTelemetry.totalElapsedMs + 999 } };
  assert.equal(verifyM314ManifestSeal(perturbed), true, "WT8: telemetry excluded");
  console.log("WT8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\"); manifest seal valid and excludes runtime telemetry");

  // WT9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M314_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WT9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WT9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WT9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M314_FILES.includes(p), "WT9: unexpected change " + p);
    for (const f of M314_FILES) assert.ok(changed.has(f), "WT9: expected new file " + f);
  }
  console.log(
    "WT9 PASS: banned-term, escape-type and protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M314 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WT10
  const second = runM314TransferAdvisor();
  assert.equal(report.m314TransferAdvisorManifestSha256, second.m314TransferAdvisorManifestSha256, "WT10: stable");
  assert.match(report.m314TransferAdvisorManifestSha256, /^[0-9a-f]{64}$/);
  const { runtimeTelemetry, m314TransferAdvisorManifestSha256, ...rest } = report;
  void runtimeTelemetry;
  void rest;
  assert.equal(JSON.stringify({ ...report.baseline }).includes("elapsedMs"), true);
  void canonicalSha256;
  void m314TransferAdvisorManifestSha256;
  console.log("WT10 PASS: two runs byte-identical m314TransferAdvisorManifestSha256=" + report.m314TransferAdvisorManifestSha256);
  console.log("m314TransferAdvisorManifestSha256: " + report.m314TransferAdvisorManifestSha256);
  console.log("RESULT: WT1-WT10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
