/**
 * M276 verification suite (CN1-CN10): Cold-Start vs Warm-Network Compounding Simulator (N = 1 -> 64).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  EXPECTED_M266_MEAN_LIFT_AT_N8,
  EXPECTED_M266_TRANSFER_MANIFEST_SHA256,
  SCALE_GRID,
  runCompoundingNetworkSimulator,
  verifyClassCurveSeal,
  verifyCompoundingSimulatorManifestSeal,
} from "../src/lib/self-advancement/compounding-network-simulator";
import { runProductionExecutionHarness } from "../src/lib/production-execution/recursive-cost-harness";
import { runCrossWorkbenchReuseEvaluation } from "../src/lib/production-execution/cross-workbench-reuse";
import { runCrossWorkbenchTransferBenchmark } from "../src/lib/virtual-competitiveness/cross-workbench-transfer";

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
  "src/lib/self-advancement/compounding-network-simulator.ts",
  "scripts/check-m276-compounding-network-simulator.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function run(): void {
  const m1 = runCompoundingNetworkSimulator();
  const m2 = runCompoundingNetworkSimulator();

  // CN1
  const harness = runProductionExecutionHarness();
  const reuse = runCrossWorkbenchReuseEvaluation();
  const m266 = runCrossWorkbenchTransferBenchmark();
  const a = m1.upstreamAnchors;
  assert.equal(a.m253HarnessManifestSha256, harness.harnessManifestSha256, "CN1: m253 anchor");
  assert.equal(a.m258ReuseManifestSha256, reuse.manifest.reuseManifestSha256, "CN1: m258 anchor");
  assert.equal(a.m266TransferManifestSha256, m266.transferManifestSha256, "CN1: m266 anchor");
  assert.equal(a.m266TransferManifestSha256, EXPECTED_M266_TRANSFER_MANIFEST_SHA256, "CN1: m266 expected digest");
  assert.equal(a.m266ManifestSealVerified, true, "CN1: m266 seal");
  assert.equal(a.m266ExpectedDigestMatched, true, "CN1: m266 expected flag");
  assert.equal(a.upstreamM253AnchorsConsistent, true, "CN1: upstream consistent");
  assert.equal(a.allM266RecordSealsVerified, true, "CN1: record seals");
  for (const h of [a.m253HarnessManifestSha256, a.m257RegistryManifestSha256, a.m258ReuseManifestSha256, a.m266TransferManifestSha256]) {
    assert.ok(HEX64.test(h), "CN1: hex anchor");
  }
  assert.equal(verifyCompoundingSimulatorManifestSeal(m1), true, "CN1: manifest seal");
  for (const c of m1.classCurves) assert.equal(verifyClassCurveSeal(c), true, "CN1: curve seal " + c.workloadClass);
  assert.deepEqual(m1.classCurves.map((c) => c.workloadClass), EXPECTED_CLASSES, "CN1: classes");
  console.log(
    "CN1 PASS: upstream origin/main anchors verified M253 (" + a.m253HarnessManifestSha256.slice(0, 8) + "), M258 (" +
      a.m258ReuseManifestSha256.slice(0, 8) + "), M266 (" + a.m266TransferManifestSha256.slice(0, 8) + "); manifest and curve seals valid",
  );

  // CN2
  for (const c of m1.classCurves) {
    assert.equal(c.points[0].reuseCountN, 1, "CN2: first N");
    assert.equal(c.points[0].warmNetworkLift, 1, "CN2: lift(1) === 1 " + c.workloadClass);
    assert.equal(c.anchoredPointsMatchM266Exactly, true, "CN2: anchored match " + c.workloadClass);
  }
  assert.equal(m1.aggregateCurve.points[0].meanWarmNetworkLift, 1, "CN2: aggregate lift(1)");
  assert.ok(Math.abs(m1.aggregateCurve.meanLiftAtN8 - EXPECTED_M266_MEAN_LIFT_AT_N8) < 1e-6, "CN2: mean N=8 anchor");
  assert.ok(Math.abs(m1.aggregateCurve.meanLiftAtN8 - m266.meanLiftAtMaxReuseCount) < 1e-12, "CN2: mean N=8 equals live M266");
  console.log(
    "CN2 PASS: lift(1) === 1 on 4/4 classes and aggregate; N = 1, 2, 4, 8 match M266 exactly; aggregate mean lift at N=8 = " +
      m1.aggregateCurve.meanLiftAtN8 + " (M266 live " + m266.meanLiftAtMaxReuseCount + ")",
  );

  // CN3
  assert.deepEqual([...m1.scaleGrid], [1, 2, 4, 8, 16, 32, 64], "CN3: grid");
  const curvesToCheck = [
    ...m1.classCurves.map((c) => ({ name: c.workloadClass, lMax: c.saturationAsymptoteLMax, pts: c.points.map((p) => ({ n: p.reuseCountN, lift: p.warmNetworkLift })) })),
    { name: "aggregate", lMax: m1.aggregateCurve.saturationAsymptoteLMax, pts: m1.aggregateCurve.points.map((p) => ({ n: p.reuseCountN, lift: p.meanWarmNetworkLift })) },
  ];
  for (const c of curvesToCheck) {
    assert.deepEqual(c.pts.map((p) => p.n), [...SCALE_GRID], "CN3: grid " + c.name);
    assert.ok(Number.isFinite(c.lMax) && c.lMax > 1, "CN3: finite asymptote " + c.name);
    for (let i = 0; i < c.pts.length; i++) {
      const l = c.pts[i].lift;
      assert.ok(Number.isFinite(l), "CN3: finite " + c.name);
      assert.ok(l >= 1, "CN3: lift >= 1 " + c.name);
      assert.ok(l < c.lMax, "CN3: lift < L_max " + c.name + " N=" + c.pts[i].n);
      if (i > 0) assert.ok(l > c.pts[i - 1].lift, "CN3: strictly increasing " + c.name);
    }
  }
  assert.equal(m1.allClassCurvesMonotoneBounded, true, "CN3: manifest flag");
  assert.equal(m1.aggregateCurve.liftStrictlyIncreasing, true, "CN3: aggregate flag");
  console.log("CN3 PASS: N in {1,2,4,8,16,32,64} finite, lift >= 1, strictly increasing, and strictly below L_max (per-class and aggregate)");

  // CN4
  const diminishingSummary: string[] = [];
  for (const c of curvesToCheck) {
    const at = (n: number): number => c.pts.find((p) => p.n === n)!.lift;
    const d1 = at(16) - at(8);
    const d2 = at(32) - at(16);
    const d3 = at(64) - at(32);
    assert.ok(d3 > 0 && d3 < d2 && d2 < d1, "CN4: diminishing " + c.name);
    diminishingSummary.push(c.name + " d(8->16)=" + d1.toFixed(6) + " d(16->32)=" + d2.toFixed(6) + " d(32->64)=" + d3.toFixed(6));
  }
  for (const c of m1.classCurves) assert.equal(c.strictlyDiminishingMarginalReturns, true, "CN4: flag " + c.workloadClass);
  assert.equal(m1.allClassCurvesDiminishingFromN8, true, "CN4: manifest flag");
  assert.equal(m1.aggregateCurve.strictlyDiminishingMarginalReturns, true, "CN4: aggregate flag");
  console.log("CN4 PASS: strictly diminishing marginal returns: " + diminishingSummary.join(" | "));

  // CN5
  for (const c of m1.classCurves) {
    for (let i = 1; i < c.points.length; i++) {
      const p = c.points[i];
      assert.ok(p.warmSearchCostPerWorkload > 0, "CN5: positive " + c.workloadClass);
      assert.ok(p.warmSearchCostPerWorkload < p.coldStartSearchCostPerWorkload, "CN5: below cold " + c.workloadClass);
      assert.ok(p.warmSearchCostPerWorkload < c.points[i - 1].warmSearchCostPerWorkload, "CN5: decreasing " + c.workloadClass);
      assert.ok(p.warmTotalCostPerWorkload < p.coldStartTotalCostPerWorkload, "CN5: total per workload below cold " + c.workloadClass);
    }
    assert.equal(c.searchAmortizationStrictlyDecreasing, true, "CN5: flag " + c.workloadClass);
  }
  assert.equal(m1.allClassSearchAmortizationDecreasing, true, "CN5: manifest flag");
  assert.equal(m1.aggregateCurve.searchAmortizationStrictlyDecreasing, true, "CN5: aggregate flag");
  console.log("CN5 PASS: warm-network search cost per workload strictly positive, strictly below cold-start for N > 1, and strictly decreasing with N");

  // CN6
  for (const c of m1.classCurves) {
    for (const p of c.points) {
      assert.equal(p.canOverrideCpuGate, false, "CN6: gate " + c.workloadClass);
      assert.equal(p.physicalHardwareMeasurement, false, "CN6: physical " + c.workloadClass);
      if (p.reuseCountN <= 8) {
        assert.equal(p.provenance, "ANCHORED_TO_M266_CPU_LIVE_TRANSFER", "CN6: anchored " + c.workloadClass);
        assert.equal(p.substrateLabel, "CPU_LIVE", "CN6: anchored substrate " + c.workloadClass);
        assert.equal(p.evidenceOnly, false, "CN6: anchored evidenceOnly " + c.workloadClass);
      } else {
        assert.equal(p.provenance, "SIMULATION_ONLY_BOUNDED_PROJECTION", "CN6: projection " + c.workloadClass);
        assert.equal(p.substrateLabel, "SIMULATION_ONLY", "CN6: projection substrate " + c.workloadClass);
        assert.equal(p.evidenceOnly, true, "CN6: projection evidenceOnly " + c.workloadClass);
      }
    }
  }
  for (const p of m1.aggregateCurve.points) {
    assert.equal(p.provenance, p.reuseCountN <= 8 ? "ANCHORED_TO_M266_CPU_LIVE_TRANSFER" : "SIMULATION_ONLY_BOUNDED_PROJECTION", "CN6: aggregate provenance");
  }
  console.log("CN6 PASS: N <= 8 tagged ANCHORED_TO_M266_CPU_LIVE_TRANSFER; N = 16, 32, 64 tagged SIMULATION_ONLY_BOUNDED_PROJECTION (evidenceOnly: true, canOverrideCpuGate: false)");

  // CN7
  const probe = (id: string) => {
    const p = m1.faultProbes.find((x) => x.probeId === id);
    assert.ok(p, "probe missing " + id);
    return p!;
  };
  for (const id of ["P1a-n64-claimed-cpu-live", "P1b-n64-claimed-measured-customer-deployment"]) {
    const p = probe(id);
    assert.equal(p.accepted, false, "CN7: " + id);
    assert.equal(p.rejectionReason, "PROJECTION_MISCLASSIFICATION_REJECTED", "CN7: " + id);
  }
  for (const id of ["P2a-lift-exceeds-asymptote", "P2b-superlinear-increasing-marginal-returns", "P2c-non-finite-lift"]) {
    const p = probe(id);
    assert.equal(p.accepted, false, "CN7: " + id);
    assert.equal(p.rejectionReason, "UNBOUNDED_COMPOUNDING_REJECTED", "CN7: " + id);
  }
  console.log(
    "CN7 PASS: " +
      ["P1a-n64-claimed-cpu-live", "P1b-n64-claimed-measured-customer-deployment", "P2a-lift-exceeds-asymptote", "P2b-superlinear-increasing-marginal-returns", "P2c-non-finite-lift"]
        .map((id) => id + "=" + probe(id).rejectionReason)
        .join(", "),
  );

  // CN8
  assert.equal(probe("P3-claimed-measured-customer-savings").rejectionReason, "UNMEASURED_SAVINGS_CLAIM_REJECTED", "CN8: P3");
  for (const id of ["P4a-zero-scale", "P4b-negative-scale", "P4c-fractional-scale", "P4d-negative-search-cost"]) {
    assert.equal(probe(id).accepted, false, "CN8: " + id);
    assert.equal(probe(id).rejectionReason, "INVALID_SCALE_PARAMETER_REJECTED", "CN8: " + id);
  }
  for (const id of ["P0a-honest-anchored-n8-control", "P0b-honest-projected-n64-control"]) {
    assert.equal(probe(id).accepted, true, "CN8: control " + id);
    assert.equal(probe(id).rejectionReason, null, "CN8: control reason " + id);
  }
  assert.equal(m1.allFaultProbesMatchedExpectation, true, "CN8: all matched");
  console.log(
    "CN8 PASS: " +
      ["P3-claimed-measured-customer-savings", "P4a-zero-scale", "P4b-negative-scale", "P4c-fractional-scale", "P4d-negative-search-cost"]
        .map((id) => id + "=" + probe(id).rejectionReason)
        .join(", ") +
      "; honest controls accepted (N=8 anchored, N=64 projection)",
  );

  // CN9
  assert.equal(m1.milestone, "M276", "CN9: milestone");
  assert.equal(m1.substrateStatus, "CPU_LIVE", "CN9: substrate");
  assert.equal(m1.honesty.substrateStatus, "CPU_LIVE", "CN9: honesty substrate");
  assert.equal(m1.honesty.virtualSiliconMode, "SIMULATION_ONLY", "CN9: VS mode");
  assert.equal(m1.honesty.evidenceOnly, true, "CN9: evidenceOnly");
  assert.equal(m1.honesty.canOverrideCpuGate, false, "CN9: gate");
  assert.equal(m1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CN9: savings");
  assert.equal(m1.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "CN9: VS");
  assert.equal(m1.virtualSiliconEvidence.canOverrideCpuGate, false, "CN9: VS gate");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "CN9: savings claim");
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CN9: savings status");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "CN9: acquisition");
  assert.equal(m1.blackwellPosture.fabricatedHardwareNumbers, false, "CN9: fabricated");
  assert.equal(m1.blackwellPosture.gpuAvailability, "NOT_AVAILABLE", "CN9: gpu");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "CN9: footer");

  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "CN9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut.split("\n").filter((l) => l.trim().length > 0).map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CN9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "CN9: unexpected change: " + p);
  }
  console.log("CN9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN); 0 banned terms; zero existing-file modifications");

  // CN10
  assert.equal(m1.compoundingSimulatorManifestSha256, m2.compoundingSimulatorManifestSha256, "CN10: two runs identical");
  const m3 = runCompoundingNetworkSimulator();
  assert.equal(m1.compoundingSimulatorManifestSha256, m3.compoundingSimulatorManifestSha256, "CN10: third run identical");
  assert.ok(HEX64.test(m1.compoundingSimulatorManifestSha256), "CN10: hex");
  assert.equal(verifyCompoundingSimulatorManifestSeal(m3), true, "CN10: seal");
  assert.equal(m1.liveCpuSummaryMs.includedInDigest, false, "CN10: live excluded");
  console.log("CN10 PASS: deterministic compoundingSimulatorManifestSha256=" + m1.compoundingSimulatorManifestSha256);

  for (const c of m1.classCurves) {
    console.log(
      "  " + c.workloadClass + " cold=" + c.coldStartRunCost + " warm=" + c.warmTransferRunCost + " search=" + c.coldDiscoverySearchOverhead +
        " reverif=" + c.warmReverificationSearchCost + " L_max=" + c.saturationAsymptoteLMax + " lift=" +
        c.points.map((p) => "N" + p.reuseCountN + ":" + p.warmNetworkLift).join(" ") + " warmSearch/wl=" +
        c.points.map((p) => p.warmSearchCostPerWorkload).join(","),
    );
  }
  const ag = m1.aggregateCurve;
  console.log(
    "  aggregate L_max=" + ag.saturationAsymptoteLMax + " lift=" + ag.points.map((p) => "N" + p.reuseCountN + ":" + p.meanWarmNetworkLift).join(" ") +
      " coldSearch/wl=" + ag.points[0].meanColdStartSearchCostPerWorkload + " warmSearch/wl=" + ag.points.map((p) => p.meanWarmSearchCostPerWorkload).join(","),
  );
  console.log("  live totalMs=" + m1.liveCpuSummaryMs.totalMs);
  console.log("M276 CHECK SUITE: CN1-CN10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M276 CHECK SUITE FAILED:", err);
  process.exit(1);
}
