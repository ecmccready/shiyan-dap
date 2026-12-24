/**
 * M273 Verification Suite (CA1-CA10):
 * Multi-Scale Cost-Decomposition & Bottleneck Attribution Engine.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  ATTRIBUTION_COMPONENTS,
  CONSERVATION_TOLERANCE,
  M273_HONESTY_FOOTER,
  MULTISCALE_TIERS,
  SHARE_UNIT_SCALE,
  rankComponents,
  runMultiscaleCostAttributionEvaluation,
  shareSum,
  shareUnitSum,
  validateDecompositionCandidate,
  validateMultiscaleTierClaim,
  verifyClassAttributionRecordSeal,
  verifyCostAttributionManifestSeal,
} from "../src/lib/self-advancement/multiscale-cost-attribution";
import {
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
} from "../src/lib/production-execution/recursive-cost-harness";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";
import {
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
} from "../src/lib/virtual-competitiveness/reproducible-baselines";
import {
  runHeterogeneousCompositionEvaluation,
  verifyCompositionManifestSeal,
} from "../src/lib/virtual-competitiveness/heterogeneous-composition";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  console.log("[" + (passed ? "PASS" : "FAIL") + "] " + id + ": " + detail);
}

const NEW_FILES = [
  "src/lib/self-advancement/multiscale-cost-attribution.ts",
  "scripts/check-m273-multiscale-cost-attribution.ts",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const fmt = (n: number): string => String(Math.round(n * 1e6) / 1e6);

function main(): void {
  const repoRoot = process.cwd();
  const sha64 = /^[0-9a-f]{64}$/;

  const m1 = runMultiscaleCostAttributionEvaluation();
  const m2 = runMultiscaleCostAttributionEvaluation();

  // CA1: upstream origin/main manifest anchoring & seal verification
  const harness = runProductionExecutionHarness();
  const suite = runBlackwellReferenceSuite();
  const baselines = runVirtualCompetitivenessBaselines();
  const composition = runHeterogeneousCompositionEvaluation();
  const up = m1.upstream;
  const ca1Pass =
    up.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    up.m254SuiteManifestSha256 === suite.suiteManifestSha256 &&
    up.m263BaselineManifestSha256 === baselines.baselineManifestSha256 &&
    up.m265CompositionManifestSha256 === composition.compositionManifestSha256 &&
    up.m263BaselineManifestSealValid === true &&
    up.m265CompositionManifestSealValid === true &&
    verifyBaselineManifestSeal(baselines) &&
    verifyCompositionManifestSeal(composition) &&
    [up.m253HarnessManifestSha256, up.m254SuiteManifestSha256, up.m263BaselineManifestSha256, up.m265CompositionManifestSha256].every((d) => sha64.test(d)) &&
    m1.classes.every((c) => {
      const a = harness.artifacts.find((x) => x.workloadClass === c.classId);
      return a !== undefined && a.artifactDigestSha256 === c.m253ArtifactDigestSha256 && a.stateSignatureSha256 === c.stateSignatureSha256 && c.exactnessVerified && c.monotoneInvariantHeld;
    }) &&
    m1.classes.every((c) => verifyClassAttributionRecordSeal(c)) &&
    verifyCostAttributionManifestSeal(m1) &&
    m1.canonicalAnchors.archiveRootDigest.startsWith("33a3efb3") &&
    m1.canonicalAnchors.portableModelRefDigest.startsWith("8cd9f51c");
  record(
    "CA1",
    ca1Pass,
    "m253=" + up.m253HarnessManifestSha256.slice(0, 12) + " m254=" + up.m254SuiteManifestSha256.slice(0, 12) + " m263=" + up.m263BaselineManifestSha256.slice(0, 12) + " (seal " + up.m263BaselineManifestSealValid + ") m265=" + up.m265CompositionManifestSha256.slice(0, 12) + " (seal " + up.m265CompositionManifestSealValid + "); 4/4 M253 artifacts anchored, record & manifest seals valid=" + verifyCostAttributionManifestSeal(m1),
  );

  // CA2: exact baseline & optimized 5-component conservation
  const consDetails: string[] = [];
  let ca2Pass = m1.classes.length === 4 && m1.classes.every((c, i) => c.classId === WORKLOAD_CLASSES[i]);
  for (const c of m1.classes) {
    for (const d of [c.baseline, c.optimized]) {
      const sum = ATTRIBUTION_COMPONENTS.reduce((acc, k) => acc + d.components[k], 0);
      const ok =
        d.substrate === "CPU_LIVE" &&
        ATTRIBUTION_COMPONENTS.every((k) => typeof d.components[k] === "number") &&
        Math.abs(sum - d.totalJ) <= CONSERVATION_TOLERANCE &&
        d.conserved;
      if (!ok) ca2Pass = false;
      consDetails.push(c.classId + ":" + d.phase + " sum=" + fmt(sum) + " J=" + fmt(d.totalJ) + " res=" + (sum - d.totalJ).toExponential(2));
    }
    const a = harness.artifacts.find((x) => x.workloadClass === c.classId);
    if (!a || a.baselineJ !== c.baseline.totalJ || a.finalJ !== c.optimized.totalJ) ca2Pass = false;
    if (c.baseline.components.C_idle !== a?.baselineBreakdown.verification || c.optimized.components.C_idle !== a?.finalBreakdown.verification) ca2Pass = false;
  }
  record("CA2", ca2Pass, consDetails.join(" | "));

  // CA3: exact delta attribution and non-negativity
  let ca3Pass = true;
  const deltaDetails: string[] = [];
  for (const c of m1.classes) {
    const dsum = ATTRIBUTION_COMPONENTS.reduce((acc, k) => acc + c.deltaComponents[k], 0);
    const consistent = ATTRIBUTION_COMPONENTS.every(
      (k) => Math.abs(c.deltaComponents[k] - (c.baseline.components[k] - c.optimized.components[k])) <= CONSERVATION_TOLERANCE,
    );
    const nonNeg = [c.baseline, c.optimized].every((d) => ATTRIBUTION_COMPONENTS.every((k) => d.components[k] >= 0 && Number.isFinite(d.components[k])));
    const ok = Math.abs(dsum - c.deltaJ) <= CONSERVATION_TOLERANCE && Math.abs(c.deltaJ - (c.baseline.totalJ - c.optimized.totalJ)) <= CONSERVATION_TOLERANCE && consistent && nonNeg && c.deltaJ > 0;
    if (!ok) ca3Pass = false;
    deltaDetails.push(
      c.classId + ": dJ=" + fmt(c.deltaJ) + " [" + ATTRIBUTION_COMPONENTS.map((k) => k.replace("C_", "") + "=" + fmt(c.deltaComponents[k])).join(",") + "] res=" + (dsum - c.deltaJ).toExponential(2),
    );
  }
  ca3Pass = ca3Pass && m1.summary.allComponentsNonNegative && m1.summary.allDeltaAttributionExact && Math.abs(m1.summary.aggregateDeltaAttributionResidual) <= CONSERVATION_TOLERANCE;
  record("CA3", ca3Pass, deltaDetails.join(" | ") + " | aggregate dJ=" + fmt(m1.summary.aggregateDeltaJ));

  // CA4: dominant bottleneck & primary reduction-driver ranking determinism
  let ca4Pass = true;
  const rankDetails: string[] = [];
  for (let i = 0; i < m1.classes.length; i++) {
    const c = m1.classes[i];
    const d = m2.classes[i];
    const optMax = Math.max(...ATTRIBUTION_COMPONENTS.map((k) => c.optimized.components[k]));
    const drvMax = Math.max(...ATTRIBUTION_COMPONENTS.map((k) => c.deltaComponents[k]));
    const rerankOpt = rankComponents(c.optimized.components, c.optimized.shares);
    const rerankDrv = rankComponents(c.deltaComponents);
    const ok =
      c.optimized.components[c.optimizedDominantBottleneck] === optMax &&
      c.deltaComponents[c.primaryReductionDriver] === drvMax &&
      rerankOpt[0].component === c.optimizedDominantBottleneck &&
      rerankDrv[0].component === c.primaryReductionDriver &&
      c.optimizedBottleneckRanking.length === 5 &&
      c.reductionDriverRanking.length === 5 &&
      c.optimizedBottleneckRanking.every((r, j) => r.rank === j + 1 && (j === 0 || c.optimizedBottleneckRanking[j - 1].value >= r.value)) &&
      c.reductionDriverRanking.every((r, j) => r.rank === j + 1 && (j === 0 || c.reductionDriverRanking[j - 1].value >= r.value)) &&
      d.classId === c.classId &&
      d.optimizedDominantBottleneck === c.optimizedDominantBottleneck &&
      d.primaryReductionDriver === c.primaryReductionDriver &&
      d.recordSha256 === c.recordSha256;
    if (!ok) ca4Pass = false;
    rankDetails.push(c.classId + ": baselineDom=" + c.baselineDominantBottleneck + " optimizedDom=" + c.optimizedDominantBottleneck + " driver=" + c.primaryReductionDriver + " (" + (c.primaryReductionDriverShareOfDeltaJ * 100).toFixed(2) + "% of dJ)");
  }
  record("CA4", ca4Pass, rankDetails.join(" | "));

  // CA5: multiscale completeness & per-tier share sum === 1.0
  let ca5Pass = true;
  const msDetails: string[] = [];
  for (const c of m1.classes) {
    const ms = c.multiscale;
    const complete =
      ms.tiers.length === 3 &&
      ms.tiers.every((t, i) => t.tier === MULTISCALE_TIERS[i]) &&
      ms.tiers.every(
        (t) =>
          ATTRIBUTION_COMPONENTS.every((k) => Number.isFinite(t.shares[k]) && t.shares[k] >= 0 && Number.isInteger(t.shareUnits[k])) &&
          t.shareUnitSum === SHARE_UNIT_SCALE &&
          shareUnitSum(t.shareUnits) === SHARE_UNIT_SCALE &&
          Math.abs(shareSum(t.shares) - 1) <= 1e-9 &&
          t.shareSumIsOne &&
          t.dominantBottleneck === t.ranking[0].component,
      ) &&
      [c.baseline, c.optimized].every((d) => d.shareUnitSum === SHARE_UNIT_SCALE);
    // Every tier declares positive finite scale factors and non-negative projections.
    const factorsOk = ms.tiers.every((t) =>
      ATTRIBUTION_COMPONENTS.every(
        (k) => Number.isFinite(t.scaleFactors[k]) && t.scaleFactors[k] > 0 && t.projectedComponents[k] >= 0,
      ),
    );
    const shiftsOk = ms.communicationShareMonotoneIncreasing && ms.crossLaneShareMonotoneIncreasing;
    if (!complete || !factorsOk || !shiftsOk) ca5Pass = false;
    msDetails.push(
      c.classId + ": " + ms.tiers.map((t) => t.tier + "=" + t.dominantBottleneck + "(units " + t.shareUnitSum + ", comm " + t.shares.C_communication.toFixed(4) + ")").join(" -> ") + " " + ms.scaleShift,
    );
  }
  ca5Pass = ca5Pass && m1.summary.allMultiscaleShareSumsOne;
  record("CA5", ca5Pass, msDetails.join(" | "));

  // CA6: multiscale SIMULATION_ONLY honesty on every tier record
  const allTiers = m1.classes.flatMap((c) => c.multiscale.tiers);
  const ca6Pass =
    allTiers.length === 12 &&
    allTiers.every(
      (t) =>
        t.substrate === "SIMULATION_ONLY" &&
        t.evidenceOnly === true &&
        t.canOverrideCpuGate === false &&
        t.physicalHardwareMeasurement === false &&
        t.anchorSubstrate === "CPU_LIVE" &&
        validateMultiscaleTierClaim({ tier: t.tier, substrate: t.substrate, evidenceOnly: t.evidenceOnly, canOverrideCpuGate: t.canOverrideCpuGate, physicalHardwareMeasurement: t.physicalHardwareMeasurement }).accepted,
    ) &&
    m1.multiscaleFactorStatus === "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED" &&
    m1.summary.allMultiscaleTiersSimulationOnly;
  record("CA6", ca6Pass, allTiers.length + "/12 tier records SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, physicalHardwareMeasurement=false");

  // CA7: conservation-violation & negative-component probes fail closed
  const p1 = m1.decompositionFaultProbes.filter((p) => p.probeId === "PROBE_1_CONSERVATION");
  const p2 = m1.decompositionFaultProbes.filter((p) => p.probeId === "PROBE_2_NEGATIVE");
  const directNeg = validateDecompositionCandidate({ components: { C_execution: 5, C_memory: -2, C_communication: 1, C_idle: 1, C_orchestration: 1 }, totalJ: 6 });
  const directCons = validateDecompositionCandidate({ components: { C_execution: 5, C_memory: 2, C_communication: 1, C_idle: 1, C_orchestration: 1 }, totalJ: 11 });
  const directMissing = validateDecompositionCandidate({ components: { C_execution: 5, C_memory: 2 }, totalJ: 7 });
  const ca7Pass =
    p1.length === 2 &&
    p2.length === 2 &&
    p1.every((p) => p.failClosed && !p.validation.accepted && p.validation.primaryReason === "CONSERVATION_VIOLATION_REJECTED") &&
    p2.every((p) => p.failClosed && !p.validation.accepted && p.validation.primaryReason === "NEGATIVE_COST_COMPONENT_REJECTED") &&
    directNeg.primaryReason === "NEGATIVE_COST_COMPONENT_REJECTED" &&
    directCons.primaryReason === "CONSERVATION_VIOLATION_REJECTED" &&
    !directMissing.accepted &&
    m1.validControls.length === 8 &&
    m1.validControls.every((c) => c.validation.accepted);
  record(
    "CA7",
    ca7Pass,
    [...p1, ...p2].map((p) => p.probeId + ":" + p.validation.primaryReason).join(" | ") + "; directNeg=" + directNeg.primaryReason + " directCons=" + directCons.primaryReason + " missingComponentRejected=" + !directMissing.accepted + "; validControlsAccepted=" + m1.validControls.filter((c) => c.validation.accepted).length + "/8",
  );

  // CA8: multiscale-honesty & non-finite probes fail closed
  const p3 = m1.multiscaleFaultProbes;
  const p4 = m1.decompositionFaultProbes.filter((p) => p.probeId === "PROBE_4_NON_FINITE");
  const directNan = validateDecompositionCandidate({ components: { C_execution: Number.NaN, C_memory: 2, C_communication: 1, C_idle: 1, C_orchestration: 1 }, totalJ: 5 });
  const directInf = validateDecompositionCandidate({ components: { C_execution: 1, C_memory: 2, C_communication: 1, C_idle: 1, C_orchestration: Number.POSITIVE_INFINITY }, totalJ: 5 });
  const directUnknownTier = validateMultiscaleTierClaim({ tier: "PLANET", substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false, physicalHardwareMeasurement: false });
  const ca8Pass =
    p3.length === 4 &&
    p3.every((p) => p.failClosed && !p.validation.accepted && p.validation.rejectionReasons.includes("MULTISCALE_HONESTY_VIOLATION_REJECTED")) &&
    p4.length === 3 &&
    p4.every((p) => p.failClosed && !p.validation.accepted && p.validation.primaryReason === "NON_FINITE_COST_REJECTED") &&
    directNan.primaryReason === "NON_FINITE_COST_REJECTED" &&
    directInf.primaryReason === "NON_FINITE_COST_REJECTED" &&
    !directUnknownTier.accepted &&
    m1.allFaultProbesFailClosed;
  record(
    "CA8",
    ca8Pass,
    "honesty probes rejected=" + p3.filter((p) => p.failClosed).length + "/4 [MULTISCALE_HONESTY_VIOLATION_REJECTED]; non-finite probes rejected=" + p4.filter((p) => p.failClosed).length + "/3 [NON_FINITE_COST_REJECTED]; unknownTierRejected=" + !directUnknownTier.accepted,
  );

  // CA9: global honesty boundaries
  const cp = m1.commercialPosture;
  const ve = m1.virtualSiliconEvidence;
  const ca9Pass =
    m1.milestone === "M273" &&
    m1.substrate === "CPU_LIVE" &&
    m1.substrateStatus === "CPU_LIVE" &&
    m1.virtualSiliconMode === "SIMULATION_ONLY" &&
    m1.evidenceOnly === true &&
    m1.canOverrideCpuGate === false &&
    m1.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    ve.mode === "SIMULATION_ONLY" &&
    ve.evidenceOnly === true &&
    ve.canOverrideCpuGate === false &&
    cp.claimedAchievedSavings === false &&
    cp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    cp.acquisitionGate === "LOCKED (0 of 5)" &&
    cp.substrate === "CPU_LIVE" &&
    cp.coreMetric === "Verified useful outcomes / Total compute cost" &&
    m1.honestyFooter === EXPECTED_FOOTER &&
    M273_HONESTY_FOOTER === EXPECTED_FOOTER &&
    m1.liveCpuSummaryMs.includedInDigest === false;
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) if (re.test(content)) hits.push(rel + ":" + label);
    if (new RegExp("roe|misdiag" + "nos|global-snapshot|/global/", "i").test(rel)) hits.push(rel + ":protected-path");
  }
  record("CA9", ca9Pass && hits.length === 0, "substrateStatus=CPU_LIVE, virtualSiliconMode=SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, customerSavingsStatus=UNMEASURED_UNTIL_CUSTOMER_RUN, footer verbatim; banned-term & any hits=" + hits.length);

  // CA10: deterministic digest & zero modification of existing files
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set(NEW_FILES);
  const unexpected: string[] = [];
  for (const line of statusOut.split("\n").filter((l) => l.trim().length > 0)) {
    const p = line.slice(3).trim();
    if (!allowed.has(p)) unexpected.push(line.trim());
  }
  const diffExisting = execSync("git diff --name-only HEAD", { cwd: repoRoot, encoding: "utf8" }).trim();
  const ca10Pass =
    sha64.test(m1.costAttributionManifestSha256) &&
    m1.costAttributionManifestSha256 === m2.costAttributionManifestSha256 &&
    verifyCostAttributionManifestSeal(m1) &&
    verifyCostAttributionManifestSeal(m2) &&
    m1.liveCpuSummaryMs.totalMs > 0 &&
    unexpected.length === 0 &&
    diffExisting.length === 0;
  record(
    "CA10",
    ca10Pass,
    "costAttributionManifestSha256=" + m1.costAttributionManifestSha256 + " vs run2 " + m2.costAttributionManifestSha256 + "; unexpected paths=" + unexpected.length + (unexpected.length ? " (" + unexpected.join(", ") + ")" : "") + "; modified existing=" + (diffExisting.length === 0 ? "0" : diffExisting),
  );

  const passedCount = results.filter((r) => r.passed).length;
  console.log("\nM273 Verification Summary: " + passedCount + "/" + results.length + " PASS");
  console.log("costAttributionManifestSha256=" + m1.costAttributionManifestSha256);
  if (passedCount !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M273 check script failed:", err);
  process.exit(1);
}
