/**
 * M263 verification suite (VC1-VC10): Reproducible Baselines & Virtual Competitiveness Metric.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  REFERENCE_ENVELOPE_STATUS,
  VIRTUAL_COMPETITIVENESS_PLANES,
  computeRelativeVC,
  computeVirtualCompetitiveness,
  countVerifiedUsefulOutcomes,
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
  verifyBaselineRecordSeal,
} from "../src/lib/virtual-competitiveness/reproducible-baselines";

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
  "src/lib/virtual-competitiveness/reproducible-baselines.ts",
  "scripts/check-m263-virtual-competitiveness-baselines.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;
const close = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function run(): void {
  const m1 = runVirtualCompetitivenessBaselines();
  const m2 = runVirtualCompetitivenessBaselines();

  // VC1
  assert.equal(m1.classCount, 4, "VC1: classCount");
  assert.deepEqual(m1.classes.map((c) => c.classId), EXPECTED_CLASSES, "VC1: class ids");
  for (const c of m1.classes) {
    assert.equal(c.substrate, "CPU_LIVE", "VC1: substrate " + c.classId);
    assert.equal(c.exactnessVerified, true, "VC1: exactness " + c.classId);
    assert.equal(c.monotoneGatePassed, true, "VC1: monotone " + c.classId);
    assert.equal(c.verifiedUsefulOutcomes, 1, "VC1: outcomes " + c.classId);
    assert.ok(HEX64.test(c.baselineRecordSha256), "VC1: record hash format " + c.classId);
    assert.equal(verifyBaselineRecordSeal(c), true, "VC1: record seal " + c.classId);
  }
  assert.equal(m1.allClassesVerified, true, "VC1: allClassesVerified");
  console.log("VC1 PASS: 4/4 classes live on CPU_LIVE, exact, monotone, verifiedUsefulOutcomes=1, sealed records");

  // VC2
  for (const c of m1.classes) {
    assert.ok(close(c.baselineVC, 1 / c.baselineJ, 1e-12), "VC2: baselineVC " + c.classId);
    assert.ok(close(c.optimizedVC, 1 / c.optimizedJ, 1e-12), "VC2: optimizedVC " + c.classId);
    assert.ok(c.optimizedVC >= c.baselineVC, "VC2: optimizedVC >= baselineVC " + c.classId);
    assert.ok(c.vcGainRatio >= 1, "VC2: vcGainRatio >= 1 " + c.classId);
    assert.ok(close(c.vcGainRatio, c.optimizedVC / c.baselineVC, 1e-5), "VC2: vcGainRatio formula " + c.classId);
  }
  console.log("VC2 PASS: VC = outcomes / cost exact for every class; optimizedVC >= baselineVC; vcGainRatio >= 1");

  // VC3
  for (const c of m1.classes) {
    const env = c.referenceEnvelope;
    assert.equal(env.source, "M254_BLACKWELL_REFERENCE_SUITE", "VC3: source");
    assert.equal(env.referenceClassId, c.classId, "VC3: aligned class");
    assert.equal(env.referenceEnvelopeStatus, REFERENCE_ENVELOPE_STATUS, "VC3: envelope status");
    assert.equal(m1.referenceEnvelopeStatus, "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU", "VC3: manifest envelope status");
    assert.equal(env.measuredBlackwellMetrics, null, "VC3: no measured Blackwell metrics");
    assert.ok(c.referenceEnvelopeCostUnits > 0, "VC3: envelope cost > 0");
    assert.ok(
      close(c.referenceEnvelopeCostUnits, c.baselineJ * (env.m254StructuredUnits / env.m254BaselineUnits), 1e-6),
      "VC3: envelope derivation " + c.classId,
    );
    assert.ok(close(c.referenceEnvelopeVC, 1 / c.referenceEnvelopeCostUnits, 1e-12), "VC3: referenceEnvelopeVC");
    assert.equal(c.relativeVC, computeRelativeVC(c.optimizedVC, c.referenceEnvelopeVC), "VC3: relativeVC formula");
  }
  console.log("VC3 PASS: Relative VC vs M254 modeled reference envelopes verified (NOT_MEASURED_GPU)");

  // VC4
  const probe = m1.unverifiedOutcomeProbe;
  assert.equal(probe.allFailClosed, true, "VC4: probe allFailClosed");
  assert.ok(probe.cases.length >= 5, "VC4: probe cases");
  for (const p of probe.cases) {
    assert.equal(p.verifiedUsefulOutcomes, 0, "VC4: outcomes " + p.label);
    assert.equal(p.vc, 0, "VC4: vc " + p.label);
    assert.equal(p.relativeVC, 0, "VC4: relativeVC " + p.label);
  }
  const direct: Array<[boolean, boolean, number]> = [
    [false, true, 100],
    [true, false, 100],
    [true, true, 0],
    [true, true, -1],
  ];
  for (const [e, g, cost] of direct) {
    const input = { exactnessVerified: e, monotoneGatePassed: g, totalComputeCost: cost };
    assert.equal(countVerifiedUsefulOutcomes(input), 0, "VC4: direct outcomes");
    assert.equal(computeVirtualCompetitiveness(input), 0, "VC4: direct VC");
    assert.equal(computeRelativeVC(computeVirtualCompetitiveness(input), 0.001), 0, "VC4: direct relativeVC");
  }
  assert.equal(computeVirtualCompetitiveness({ exactnessVerified: true, monotoneGatePassed: true, totalComputeCost: 4 }), 0.25, "VC4: positive control");
  console.log("VC4 PASS: unverified / non-positive-cost inputs fail closed to outcomes=0, VC=0, relativeVC=0");

  // VC5
  assert.equal(VIRTUAL_COMPETITIVENESS_PLANES.length, 3, "VC5: 3 planes");
  assert.deepEqual(m1.planes.map((p) => p.plane), [
    "VIRTUAL_SILICON_REPRESENTATION_PLANE",
    "RECURSIVE_OPTIMIZATION_PLANE",
    "PHYSICAL_EXECUTION_PLANE",
  ], "VC5: plane order");
  const [vs, opt, phys] = m1.planes;
  assert.equal(vs.substrate, "SIMULATION_ONLY", "VC5: VS substrate");
  assert.equal(vs.evidenceOnly, true, "VC5: VS evidenceOnly");
  assert.equal(vs.canOverrideCpuGate, false, "VC5: VS canOverrideCpuGate");
  assert.equal(opt.monotoneGate, "J_{t+1} <= J_t", "VC5: monotone gate");
  assert.equal(opt.residualUpdate, "self()", "VC5: residual update");
  assert.equal(phys.substrate, "CPU_LIVE", "VC5: physical substrate");
  assert.equal(phys.soleLiveCustomerExecutionSubstrate, true, "VC5: sole live substrate");
  console.log("VC5 PASS: 3-plane declaration verified");

  // VC6
  assert.ok(m1.liveCpuSummaryMs.totalMs > 0, "VC6: live totalMs > 0");
  assert.equal(m1.liveCpuSummaryMs.includedInDigest, false, "VC6: excluded flag");
  assert.equal(verifyBaselineManifestSeal(m1), true, "VC6: manifest seal excludes live ms");
  assert.equal(m1.baselineManifestSha256, m2.baselineManifestSha256, "VC6: deterministic manifest");
  console.log("VC6 PASS: live CPU execution totalMs=" + m1.liveCpuSummaryMs.totalMs + " excluded from seal; deterministic");

  // VC7
  assert.equal(m1.baselineManifestSha256, m2.baselineManifestSha256, "VC7: manifest hash");
  assert.deepEqual(
    m1.classes.map((c) => c.baselineRecordSha256),
    m2.classes.map((c) => c.baselineRecordSha256),
    "VC7: record hashes",
  );
  console.log("VC7 PASS: reproducible baselineManifestSha256=" + m1.baselineManifestSha256);

  // VC8
  assert.equal(m1.substrate, "CPU_LIVE", "VC8: substrate");
  assert.equal(m1.virtualSiliconEvidence.mode, "SIMULATION_ONLY", "VC8: VS mode");
  assert.equal(m1.virtualSiliconEvidence.evidenceOnly, true, "VC8: VS evidenceOnly");
  assert.equal(m1.virtualSiliconEvidence.canOverrideCpuGate, false, "VC8: VS override");
  assert.equal(m1.commercialPosture.claimedAchievedSavings, false, "VC8: claimed savings");
  assert.equal(m1.commercialPosture.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "VC8: savings status");
  assert.equal(m1.aggregate.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "VC8: aggregate savings status");
  assert.equal(m1.aggregate.costModelUnitsOnly, true, "VC8: costModelUnitsOnly");
  assert.equal(m1.commercialPosture.acquisitionGate, "LOCKED (0 of 5)", "VC8: acquisition gate");
  assert.equal(m1.commercialPosture.coreMetric, "Verified useful outcomes / Total compute cost", "VC8: core metric");
  assert.equal(m1.blackwellPosture.fabricatedHardwareNumbers, false, "VC8: fabricated");
  assert.equal(m1.blackwellPosture.measuredBlackwellMetrics, null, "VC8: measured Blackwell");
  assert.ok(m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3"), "VC8: anchor 1");
  assert.ok(m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c"), "VC8: anchor 2");
  assert.equal(m1.honestyFooter, EXPECTED_HONESTY_FOOTER, "VC8: footer");
  console.log("VC8 PASS: honesty boundaries verified");

  // VC9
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
      assert.equal(pat.re.test(content), false, "VC9: pattern " + pat.label + " matched in " + rel);
    }
  }
  console.log("VC9 PASS: 0 banned terms and 0 TypeScript any usages");

  // VC10
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(p === frozen || p.startsWith(frozen), false, "VC10: frozen path modified: " + p);
    }
    assert.ok(NEW_FILES.includes(p), "VC10: unexpected change: " + p);
  }
  console.log("VC10 PASS: zero frozen-path or existing-file modifications");

  for (const c of m1.classes) {
    console.log(
      "  " + c.classId +
        " baselineJ=" + c.baselineJ + " optimizedJ=" + c.optimizedJ +
        " reductionPct=" + c.relativeCostReductionPct +
        " baselineVC=" + c.baselineVC + " optimizedVC=" + c.optimizedVC +
        " vcGainRatio=" + c.vcGainRatio +
        " refEnvelopeCost=" + c.referenceEnvelopeCostUnits +
        " refEnvelopeVC=" + c.referenceEnvelopeVC +
        " relativeVC=" + c.relativeVC +
        " record=" + c.baselineRecordSha256.slice(0, 12),
    );
  }
  console.log("  aggregate meanVcGainRatio=" + m1.aggregate.meanVcGainRatio + " meanRelativeVC=" + m1.aggregate.meanRelativeVC + " meanReductionPct=" + m1.aggregate.meanRelativeCostReductionPct);
  console.log("  upstream m253=" + m1.upstream.m253HarnessManifestSha256 + " m254=" + m1.upstream.m254SuiteManifestSha256);
  console.log("M263 CHECK SUITE: VC1-VC10 10/10 PASS");
}

try {
  run();
} catch (err) {
  console.error("M263 CHECK SUITE FAILED:", err);
  process.exit(1);
}
