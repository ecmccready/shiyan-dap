/**
 * M266 verification suite (NT1-NT10): Cross-Workbench Network-Effect Transfer Benchmark.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  REUSE_COUNTS,
  runCrossWorkbenchTransferBenchmark,
  verifyTransferManifestSeal,
  verifyTransferRecordSeal,
} from "../src/lib/virtual-competitiveness/cross-workbench-transfer";
import { buildCanonicalArtifactRegistry } from "../src/lib/production-execution/artifact-registry";
import { runCrossWorkbenchReuseEvaluation } from "../src/lib/production-execution/cross-workbench-reuse";
import { runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXPECTED_CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"];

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
  "src/lib/virtual-competitiveness/cross-workbench-transfer.ts",
  "scripts/check-m266-cross-workbench-transfer.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function run(): void {
  const m1 = runCrossWorkbenchTransferBenchmark();
  const m2 = runCrossWorkbenchTransferBenchmark();

  // NT1
  const harness = runProductionExecutionHarness();
  const registry = buildCanonicalArtifactRegistry();
  const reuse = runCrossWorkbenchReuseEvaluation();
  assert.equal(registry.manifest.substrate, "CPU_LIVE", "NT1: registry substrate");
  assert.equal(reuse.manifest.substrate, "CPU_LIVE", "NT1: reuse substrate");
  assert.equal(m1.upstreamAnchors.m253HarnessManifestSha256, harness.harnessManifestSha256, "NT1: m253 anchor");
  assert.equal(m1.upstreamAnchors.m257RegistryManifestSha256, registry.manifest.registryManifestSha256, "NT1: m257 anchor");
  assert.equal(m1.upstreamAnchors.m258ReuseManifestSha256, reuse.manifest.reuseManifestSha256, "NT1: m258 anchor");
  assert.equal(m1.upstreamAnchors.upstreamM253AnchorsConsistent, true, "NT1: upstream consistent");
  assert.ok(HEX64.test(m1.upstreamAnchors.m257RegistryManifestSha256), "NT1: m257 hex");
  assert.ok(HEX64.test(m1.upstreamAnchors.m258ReuseManifestSha256), "NT1: m258 hex");
  assert.equal(m1.registryEntryCount, 4, "NT1: registry entries");
  assert.equal(verifyTransferManifestSeal(m1), true, "NT1: manifest seal");
  console.log(
    "NT1 PASS: M257 registry (" + m1.upstreamAnchors.m257RegistryManifestSha256.slice(0, 8) + ") and M258 reuse (" +
      m1.upstreamAnchors.m258ReuseManifestSha256.slice(0, 8) + ") ran live on CPU_LIVE and are anchored with M253 (" +
      m1.upstreamAnchors.m253HarnessManifestSha256.slice(0, 8) + ")",
  );

  // NT2
  assert.deepEqual([...m1.classRecords.map((r) => r.workloadClass)], EXPECTED_CLASSES, "NT2: classes");
  assert.deepEqual([...REUSE_COUNTS], [1, 2, 4, 8], "NT2: reuse counts");
  for (const r of m1.classRecords) {
    assert.equal(r.exactnessVerified, true, "NT2: exact " + r.workloadClass);
    assert.equal(r.verifiedUsefulOutcomes, 1, "NT2: vou " + r.workloadClass);
    assert.equal(r.transferStatus, "WARM_TRANSFER_REVERIFIED", "NT2: status " + r.workloadClass);
    assert.equal(r.matchType, "EXACT_SIGNATURE_HIT", "NT2: match " + r.workloadClass);
    assert.equal(r.registryArtifactMatchesM258Source, true, "NT2: registry/M258 source match " + r.workloadClass);
    assert.ok(r.warmTransferRunCost < r.coldStartRunCost, "NT2: warm < cold " + r.workloadClass);
    assert.ok(r.reverificationCost > 0, "NT2: reverification still paid " + r.workloadClass);
    assert.ok(HEX64.test(r.transferRecordSha256), "NT2: record hash format " + r.workloadClass);
    assert.equal(verifyTransferRecordSeal(r), true, "NT2: record seal " + r.workloadClass);
  }
  assert.equal(m1.allClassesWarmTransferReverified, true, "NT2: all reverified");
  assert.equal(m1.allClassesWarmCheaperThanCold, true, "NT2: all warm cheaper");
  console.log("NT2 PASS: 4/4 classes exact, warm-transfer re-verified via M257 artifact + M258 gate, warmTransferRunCost < coldStartRunCost, valid transferRecordSha256");

  // NT3
  for (const r of m1.classRecords) {
    const c = r.amortizationCurve;
    assert.deepEqual(c.map((p) => p.reuseCountN), [1, 2, 4, 8], "NT3: N values " + r.workloadClass);
    assert.equal(c[0].networkEffectVcLiftRatio, 1, "NT3: lift(1) === 1 " + r.workloadClass);
    assert.ok(
      c[0].networkEffectVcLiftRatio < c[1].networkEffectVcLiftRatio &&
        c[1].networkEffectVcLiftRatio < c[2].networkEffectVcLiftRatio &&
        c[2].networkEffectVcLiftRatio < c[3].networkEffectVcLiftRatio,
      "NT3: strictly increasing " + r.workloadClass,
    );
    for (const p of c) {
      assert.equal(p.coldStartCumulativeCost, p.reuseCountN * r.coldStartRunCost, "NT3: cold cumulative cost " + r.workloadClass);
      assert.equal(
        p.warmTransferCumulativeCost,
        r.coldStartRunCost + (p.reuseCountN - 1) * r.warmTransferRunCost,
        "NT3: warm cumulative cost " + r.workloadClass,
      );
    }
  }
  assert.equal(m1.allClassesLiftStrictlyIncreasing, true, "NT3: manifest flag");
  console.log("NT3 PASS: lift(1) === 1 and lift(1) < lift(2) < lift(4) < lift(8) on 4/4 classes");

  // NT4
  const ood = m1.outOfDistributionFallbackProbe;
  assert.equal(ood.matchType, "COLD_START_FALLBACK", "NT4: matchType");
  assert.equal(ood.reuseDecision, "COLD_START_FALLBACK", "NT4: reuseDecision");
  assert.equal(ood.appliedPlanSource, "COLD_BASELINE_FALLBACK", "NT4: appliedPlanSource");
  assert.equal(ood.warmTransferRunCost, ood.coldStartRunCost, "NT4: no transfer discount");
  assert.equal(ood.claimedNetworkEffectVcLiftRatio, 1, "NT4: claimed lift 1");
  for (const p of ood.amortizationCurve) assert.equal(p.networkEffectVcLiftRatio, 1, "NT4: lift 1 at N=" + p.reuseCountN);
  assert.equal(ood.allLiftRatiosEqualOne, true, "NT4: all one");
  assert.equal(ood.zeroFabricatedReuseLift, true, "NT4: zero fabricated lift");
  console.log("NT4 PASS: " + ood.queryId + " routed to COLD_START_FALLBACK with networkEffectVcLiftRatio === 1 for N = 1, 2, 4, 8");

  // NT5
  assert.equal(m1.tamperedTransferProbes.length, 4, "NT5: 4 probes");
  for (const p of m1.tamperedTransferProbes) {
    assert.equal(p.transferAccepted, false, "NT5: not accepted " + p.probeId);
    assert.equal(p.verifiedUsefulOutcomes, 0, "NT5: vou 0 " + p.probeId);
    assert.equal(p.warmTransferVC, 0, "NT5: warmTransferVC 0 " + p.probeId);
    assert.equal(p.failClosed, true, "NT5: failClosed " + p.probeId);
    assert.equal(p.appliedPlanSource, "COLD_BASELINE_FALLBACK", "NT5: fallback " + p.probeId);
  }
  const unverified = m1.tamperedTransferProbes.find((p) => p.faultInjection === "UNVERIFIED_SOURCE");
  const seal = m1.tamperedTransferProbes.find((p) => p.faultInjection === "SEAL_MISMATCH");
  assert.ok(unverified && unverified.rejectionReason === "SOURCE_ARTIFACT_UNVERIFIED", "NT5: unverified reason");
  assert.ok(seal && seal.rejectionReason === "SOURCE_ARTIFACT_SEAL_MISMATCH", "NT5: seal reason");
  assert.equal(m1.allTamperedTransferProbesFailClosed, true, "NT5: all fail closed");
  assert.equal(m1.honestTransferControlProbe.transferAccepted, true, "NT5: honest control accepted");
  assert.equal(m1.honestTransferControlProbe.verifiedUsefulOutcomes, 1, "NT5: honest control vou");
  console.log(
    "NT5 PASS: tampered / unverified transfer probes fail closed (verifiedUsefulOutcomes === 0, warmTransferVC === 0): " +
      m1.tamperedTransferProbes.map((p) => p.probeId + "=" + p.rejectionReason).join(", ") +
      "; honest control ACCEPTED_REVERIFIED_WARM_START",
  );

  // NT6
  assert.ok(m1.liveCpuSummaryMs.totalMs > 0, "NT6: totalMs > 0");
  assert.ok(m1.liveCpuSummaryMs.upstreamLiveMs > 0, "NT6: upstream live > 0");
  assert.equal(m1.liveCpuSummaryMs.includedInDigest, false, "NT6: excluded flag");
  assert.equal(m1.liveCpuSummaryMs.substrate, "CPU_LIVE", "NT6: substrate");
  assert.equal(verifyTransferManifestSeal(m1), true, "NT6: seal excludes live ms");
  assert.ok(HEX64.test(m1.transferManifestSha256), "NT6: hash format");
  assert.equal(m1.transferManifestSha256, m2.transferManifestSha256, "NT6: deterministic across two runs");
  assert.notEqual(m1.liveCpuSummaryMs, m2.liveCpuSummaryMs, "NT6: separate live summaries");
  console.log(
    "NT6 PASS: live CPU_LIVE execution totalMs=" + m1.liveCpuSummaryMs.totalMs + " (discovery evaluations=" +
      m1.liveCpuSummaryMs.discoveryEvaluations + "), excluded from seal, deterministic across two runs",
  );

  // NT7
  const m3 = runCrossWorkbenchTransferBenchmark();
  const m4 = runCrossWorkbenchTransferBenchmark();
  assert.equal(m3.transferManifestSha256, m4.transferManifestSha256, "NT7: fresh calls identical");
  assert.equal(m1.transferManifestSha256, m3.transferManifestSha256, "NT7: matches first run");
  assert.equal(verifyTransferManifestSeal(m3), true, "NT7: seal");
  console.log("NT7 PASS: reproducible transferManifestSha256=" + m1.transferManifestSha256);

  // NT8
  assert.equal(m1.milestone, "M266", "NT8: milestone");
  assert.equal(m1.substrate, "CPU_LIVE", "NT8: substrate");
  assert.equal(m1.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "NT8: VS mode");
  assert.equal(m1.virtualSiliconEvidence.evidenceOnly, true, "NT8: evidenceOnly");
  assert.equal(m1.virtualSiliconEvidence.canOverrideCpuGate, false, "NT8: canOverrideCpuGate");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "NT8: claimedAchievedSavings");
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "NT8: savings status");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "NT8: acquisition gate");
  assert.equal(m1.commercialPosture.coreMetric, "Verified useful outcomes / Total compute cost", "NT8: core metric");
  assert.equal(m1.blackwellPosture.fabricatedHardwareNumbers, false, "NT8: fabricated");
  assert.equal(m1.blackwellPosture.measuredBlackwellMetrics, null, "NT8: measured Blackwell");
  assert.equal(m1.blackwellPosture.gpuAvailability, "NOT_AVAILABLE", "NT8: gpu");
  assert.ok(m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3"), "NT8: anchor 1");
  assert.ok(m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c"), "NT8: anchor 2");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "NT8: footer");
  console.log("NT8 PASS: honesty boundaries verified");

  // NT9
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) {
      assert.equal(pat.re.test(content), false, "NT9: pattern " + pat.label + " matched in " + rel);
    }
  }
  console.log("NT9 PASS: 0 banned terms and 0 TypeScript any usages");

  // NT10
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(p === frozen || p.startsWith(frozen), false, "NT10: frozen path modified: " + p);
    }
    assert.ok(NEW_FILES.includes(p), "NT10: unexpected change: " + p);
  }
  console.log("NT10 PASS: zero frozen-path or existing-file modifications");

  for (const r of m1.classRecords) {
    console.log(
      "  " + r.workloadClass + " finalJ=" + r.finalJ + " searchOverhead=" + r.discovery.searchOrchestrationOverhead +
        " reverificationCost=" + r.reverificationCost + " cold=" + r.coldStartRunCost + " warm=" + r.warmTransferRunCost +
        " lift=" + r.amortizationCurve.map((p) => "N" + p.reuseCountN + ":" + p.networkEffectVcLiftRatio).join(" ") +
        " record=" + r.transferRecordSha256.slice(0, 8),
    );
  }
  console.log("  meanLiftAtMaxReuseCount(N=8)=" + m1.meanLiftAtMaxReuseCount);
  console.log("  ood " + ood.queryId + " coldCost=" + ood.coldStartRunCost + " lift=" + ood.amortizationCurve.map((p) => p.networkEffectVcLiftRatio).join(","));
  console.log("M266 CHECK SUITE: NT1-NT10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M266 CHECK SUITE FAILED:", err);
  process.exit(1);
}
