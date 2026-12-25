/**
 * M315 verification suite (MC1-MC10): Multiscale Cost-Curve Envelope & Bottleneck
 * Sensitivity Engine. PR 8 of 20 in the M308-M327 sequential additive rollout.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M315_CELL_SCALES,
  M315_CONTRACT,
  M315_HONESTY_BOUNDARY,
  M315_NEW_FILES,
  M315_TERM_NAMES,
  M315_TOLERANCE,
  buildMultiscaleCostCurveEnvelope,
  type ElasticityReport,
} from "../src/lib/multiscale-chip/multiscale-cost-curve-envelope";
import {
  buildCostConservingProjectionSnapshot,
  canonicalJson,
  canonicalSha256,
} from "../src/lib/multiscale-chip/cost-conserving-projection";
import { buildLatentOpportunityFieldSnapshot } from "../src/lib/multiscale-chip/latent-opportunity-field";
import { buildBottleneckCouplingSnapshot } from "../src/lib/multiscale-chip/bottleneck-coupling-simulator";

const ROOT = path.resolve(__dirname, "..");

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

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

function checkEuler(e: ElasticityReport, label: string): void {
  assert.equal(e.allNonNegative, true, label + ": elasticities non-negative");
  for (const t of e.terms) assert.ok(t.elasticity >= 0, label + ": " + t.term + " >= 0");
  assert.ok(Math.abs(e.elasticitySum - 1) <= M315_TOLERANCE, label + ": elasticity sum " + e.elasticitySum);
  assert.equal(e.eulerIdentityHeld, true, label + ": Euler identity held");
  assert.deepEqual([...e.terms.map((t) => t.term)].sort(), [...M315_TERM_NAMES].sort(), label + ": six terms");
}

function main(): void {
  const results: Record<string, string> = {};
  const first = buildMultiscaleCostCurveEnvelope();
  const s = first.snapshot;
  assert.equal(s.contract, M315_CONTRACT);
  assert.equal(s.milestone, "M315");

  // MC1
  assert.deepEqual(s.cellScale.points.map((p) => p.n), [...M315_CELL_SCALES]);
  assert.equal(s.cellScale.points.length, 4);
  for (const p of s.cellScale.points) {
    assert.equal(p.baseline.substrate, "CPU_LIVE", "MC1: baseline CPU_LIVE N=" + p.n);
    assert.equal(p.optimized.substrate, "CPU_LIVE", "MC1: optimized CPU_LIVE N=" + p.n);
    assert.equal(p.baseline.executedLiveOnCpu, true);
    assert.equal(p.optimized.executedLiveOnCpu, true);
    assert.equal(p.exactOutputParity, true, "MC1: exact parity N=" + p.n);
    assert.equal(p.baseline.outputChecksum, p.optimized.outputChecksum, "MC1: checksum parity N=" + p.n);
    assert.ok(p.optimized.vc > p.baseline.vc, "MC1: optimized VC > baseline VC N=" + p.n);
    assert.equal(p.baseline.vc, p.baseline.verifiedUsefulOutcomes / p.baseline.deterministicWorkCost);
    assert.equal(p.optimized.vc, p.optimized.verifiedUsefulOutcomes / p.optimized.deterministicWorkCost);
  }
  assert.ok(Math.abs(s.cellScale.baselineScalingExponent - 3) < 0.05, "MC1: baseline exponent near cubic");
  assert.ok(Math.abs(s.cellScale.optimizedScalingExponent - 3) < 0.05, "MC1: optimized exponent near cubic");
  results.MC1 = "PASS";
  console.log(
    "MC1 PASS: 4 CELL scales (N=" + M315_CELL_SCALES.join(",") + ") executed live on CPU_LIVE, exact output parity at all scales, optimized VC > baseline VC; scaling exponents baseline=" +
      s.cellScale.baselineScalingExponent.toFixed(6) + " optimized=" + s.cellScale.optimizedScalingExponent.toFixed(6) + "; " +
      s.cellScale.points.map((p) => "N" + p.n + " vc " + p.baseline.vc.toExponential(4) + "->" + p.optimized.vc.toExponential(4) + " work-" + (p.workCostReductionFraction * 100).toFixed(2) + "%").join("; "),
  );

  // MC2
  for (const grp of [s.clusterScale, s.globalScale]) {
    assert.equal(grp.projectionSubstrate, "SIMULATION_ONLY", "MC2: " + grp.scale + " SIMULATION_ONLY");
    assert.equal(grp.evidenceOnly, true, "MC2: " + grp.scale + " evidenceOnly");
    assert.equal(grp.canOverrideCpuGate, false, "MC2: " + grp.scale + " cannot override CPU gate");
    for (const p of grp.points) {
      assert.equal(p.projectionSubstrate, "SIMULATION_ONLY");
      assert.equal(p.evidenceOnly, true);
      assert.equal(p.canOverrideCpuGate, false);
    }
  }
  assert.equal(s.globalScale.clusterCount, 4);
  results.MC2 = "PASS";
  console.log("MC2 PASS: CLUSTER (16-vertex hypercube) and GLOBAL (4-cluster) envelopes strictly SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false");

  // MC3
  assert.ok(s.conservation.maxConservationResidual <= 1e-9, "MC3: max residual " + s.conservation.maxConservationResidual);
  assert.equal(s.conservation.allConserved, true);
  for (const p of s.cellScale.points) {
    for (const ph of [p.baseline.sixTerm, p.optimized.sixTerm]) {
      const sum = M315_TERM_NAMES.reduce((a, t) => a + ph[t], 0);
      assert.ok(Math.abs(sum - ph.total) <= 1e-9, "MC3: CELL six-term sum");
    }
  }
  for (const p of [...s.clusterScale.points, ...s.globalScale.points]) {
    assert.equal(p.conserved, true, "MC3: " + p.scale + " conserved N=" + p.n);
    const sum = M315_TERM_NAMES.reduce((a, t) => a + p.sixTerm[t], 0);
    assert.ok(Math.abs(sum - p.sixTerm.total) <= 1e-9, "MC3: " + p.scale + " six-term sum");
  }
  for (let i = 0; i < s.cellScale.points.length; i++) {
    assert.ok(Math.abs(s.clusterScale.points[i].sixTerm.total - s.cellScale.points[i].optimized.sixTerm.total) <= 1e-9, "MC3: CLUSTER equals projected CELL optimized");
  }
  results.MC3 = "PASS";
  console.log("MC3 PASS: 6-term cost conservation holds at CELL, CLUSTER and GLOBAL (maxConservationResidual=" + s.conservation.maxConservationResidual.toExponential(3) + " <= 1e-9)");

  // MC4
  for (const e of s.cellScale.elasticitiesByScale) checkEuler(e.elasticities, "MC4 CELL N=" + e.n);
  for (const p of s.clusterScale.points) checkEuler(p.elasticities, "MC4 CLUSTER N=" + p.n);
  for (const p of s.globalScale.points) checkEuler(p.elasticities, "MC4 GLOBAL N=" + p.n);
  const maxEuler = Math.max(
    ...s.cellScale.elasticitiesByScale.map((e) => e.elasticities.eulerIdentityResidual),
    ...s.clusterScale.points.map((p) => p.elasticities.eulerIdentityResidual),
    ...s.globalScale.points.map((p) => p.elasticities.eulerIdentityResidual),
  );
  results.MC4 = "PASS";
  console.log("MC4 PASS: marginal bottleneck elasticities non-negative and sum to 1.0 at CELL, CLUSTER, GLOBAL (max Euler residual=" + maxEuler.toExponential(3) + " <= 1e-9)");

  // MC5
  const fmt = (xs: readonly { n: number; dominantBottleneck: string }[]) => xs.map((x) => "N" + x.n + ":" + x.dominantBottleneck).join(",");
  for (const p of s.clusterScale.points) assert.equal(p.projectedInterconnectCongestion.antipodalLowerThanNaive, true, "MC5: CLUSTER antipodal lower N=" + p.n);
  for (const p of s.globalScale.points) assert.equal(p.projectedInterconnectCongestion.antipodalLowerThanNaive, true, "MC5: GLOBAL antipodal lower N=" + p.n);
  assert.equal(s.congestion.antipodalLowersPeakToMean, true, "MC5: antipodal lowers peak-to-mean");
  assert.equal(s.congestion.antipodalLowersOrEqualsMaxEdgeLoad, true, "MC5: antipodal lowers max edge load");
  const second = buildMultiscaleCostCurveEnvelope().snapshot;
  assert.deepEqual(second.cellScale.dominantBottleneckByScale, s.cellScale.dominantBottleneckByScale);
  assert.deepEqual(second.clusterScale.dominantBottleneckByScale, s.clusterScale.dominantBottleneckByScale);
  assert.deepEqual(second.globalScale.dominantBottleneckByScale, s.globalScale.dominantBottleneckByScale);
  for (const e of s.cellScale.elasticitiesByScale) {
    const r = e.elasticities.rankedBottlenecks;
    for (let i = 1; i < r.length; i++) {
      const prev = e.elasticities.terms.find((t) => t.term === r[i - 1]);
      const cur = e.elasticities.terms.find((t) => t.term === r[i]);
      assert.ok(prev && cur && prev.elasticity >= cur.elasticity, "MC5: ranking descending");
    }
  }
  results.MC5 = "PASS";
  console.log(
    "MC5 PASS: dominant bottlenecks deterministic - CELL " + fmt(s.cellScale.dominantBottleneckByScale) + " | CLUSTER " + fmt(s.clusterScale.dominantBottleneckByScale) + " | GLOBAL " + fmt(s.globalScale.dominantBottleneckByScale) +
      "; antipodal peak-to-mean " + s.congestion.antipodalDisjointBalancedPeakToMean.toFixed(6) + " < naive " + s.congestion.naiveDimensionOrderedPeakToMean.toFixed(6) +
      "; antipodal max edge load " + s.congestion.antipodalMaxEdgeLoad.toFixed(6) + " <= naive " + s.congestion.naiveMaxEdgeLoad.toFixed(6),
  );

  // MC6
  const m289 = buildCostConservingProjectionSnapshot();
  const m290 = buildLatentOpportunityFieldSnapshot();
  const m293 = buildBottleneckCouplingSnapshot();
  assert.equal(s.upstream.allUpstreamSealsValid, true, "MC6: upstream seals valid");
  assert.equal(s.upstream.m289CostProjectionManifestSha256, m289.costProjectionManifestSha256, "MC6: M289 digest intact");
  assert.equal(s.upstream.m290OpportunityFieldManifestSha256, m290.opportunityFieldManifestSha256, "MC6: M290 digest intact");
  assert.equal(s.upstream.m293BottleneckCouplingManifestSha256, m293.bottleneckCouplingManifestSha256, "MC6: M293 digest intact");
  assert.equal(s.headroom.verifiedCpuLiveReducibleCost.substrate, "CPU_LIVE");
  assert.equal(s.headroom.verifiedCpuLiveReducibleCost.m290PhiVerified, m290.globalFieldSummary.phiVerified, "MC6: verified reducible anchored to M290 phiVerified");
  assert.equal(s.headroom.projectedMultiscaleHeadroom.substrate, "SIMULATION_ONLY");
  assert.equal(s.headroom.projectedMultiscaleHeadroom.m290PhiResidual, m290.globalFieldSummary.phiResidual, "MC6: headroom anchored to M290 phiResidual");
  assert.equal(s.headroom.projectedMultiscaleHeadroom.m290PhiEstimated, m290.globalFieldSummary.phiEstimated, "MC6: headroom anchored to M290 phiEstimated");
  assert.equal(s.headroom.separated, true);
  assert.ok(s.headroom.verifiedCpuLiveReducibleCost.measuredCellReducibleCostByScale.every((r) => r.reducibleCost > 0), "MC6: measured reducible positive");
  results.MC6 = "PASS";
  console.log(
    "MC6 PASS: M289 " + m289.costProjectionManifestSha256.slice(0, 12) + ", M290 " + m290.opportunityFieldManifestSha256.slice(0, 12) + ", M293 " + m293.bottleneckCouplingManifestSha256.slice(0, 12) +
      " composed read-only with intact seals; verifiedCpuLiveReducibleCost (CPU_LIVE, M290 phiVerified=" + m290.globalFieldSummary.phiVerified + ") separated from projectedMultiscaleHeadroom (SIMULATION_ONLY, M290 phiResidual=" + m290.globalFieldSummary.phiResidual.toFixed(4) + ", phiEstimated=" + m290.globalFieldSummary.phiEstimated.toFixed(4) + ")",
  );

  // MC7
  const h = s.honestyBoundary;
  assert.deepEqual(h, M315_HONESTY_BOUNDARY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.claimedAchievedSavings, false);
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.noExternalHardwareCeilingAssumed, true);
  assert.equal(s.headroom.noExternalHardwareCeilingAssumed, true);
  assert.equal(s.headroom.openEnded, true);
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "4D-SCP STUB_ONLY", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", 'Physical board remains "needs real board"']) {
    assert.ok(s.honestyFooter.includes(phrase), "MC7: footer phrase " + phrase);
  }
  assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(canonicalJson(s)), false, "MC7: no fabricated savings claims");
  results.MC7 = "PASS";
  console.log("MC7 PASS: open-endedness and honesty boundaries intact (noExternalHardwareCeilingAssumed=true, CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // MC8
  const tel = first.runtimeTelemetry;
  assert.equal(tel.excludedFromManifest, true);
  assert.ok(Number.isFinite(tel.totalElapsedMs) && tel.totalElapsedMs > 0, "MC8: total elapsed positive");
  for (const t of tel.cell) {
    assert.ok(Number.isFinite(t.baselineElapsedMs) && t.baselineElapsedMs > 0, "MC8: baseline elapsed N=" + t.n);
    assert.ok(Number.isFinite(t.optimizedElapsedMs) && t.optimizedElapsedMs > 0, "MC8: optimized elapsed N=" + t.n);
    assert.ok(Number.isFinite(t.measuredWallClockSpeedup) && t.measuredWallClockSpeedup > 0, "MC8: speedup finite N=" + t.n);
  }
  const { m315CostCurveEnvelopeManifestSha256: digest, ...body } = s;
  assert.equal(digest, canonicalSha256(body), "MC8: digest is canonical hash of body");
  assert.equal(/elapsedMs|runtimeTelemetry|Speedup/i.test(canonicalJson(body)), false, "MC8: telemetry excluded from manifest body");
  results.MC8 = "PASS";
  console.log("MC8 PASS: runtime telemetry finite and positive (total " + tel.totalElapsedMs.toFixed(1) + " ms; wall-clock speedups " + tel.cell.map((t) => "N" + t.n + ":" + t.measuredWallClockSpeedup.toFixed(3) + "x").join(", ") + ") and excluded from m315CostCurveEnvelopeManifestSha256");

  // MC9
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M315_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "MC9: pattern " + pat.label + " in " + rel);
  }
  const regression = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  if (!regression) {
    for (const p of changedAll) {
      assert.ok(M315_NEW_FILES.includes(p), "MC9: unexpected change " + p);
      for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "MC9: frozen path " + p);
    }
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "MC9: zero deleted files");
  results.MC9 = "PASS";
  console.log("MC9 PASS: zero banned terms, zero escape-types, zero protected paths in M315 files; " + (regression ? "single-PR diff allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "changed vs origin/main: " + ([...changedAll].sort().join(", ") || "(none)")));

  // MC10
  const { m315CostCurveEnvelopeManifestSha256: d2, ...body2 } = second;
  assert.equal(digest, d2, "MC10: deterministic digest");
  assert.equal(canonicalJson(body), canonicalJson(body2), "MC10: byte-identical bodies");
  results.MC10 = "PASS";
  console.log("MC10 PASS: builder run twice produced byte-identical m315CostCurveEnvelopeManifestSha256");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("M315 m315CostCurveEnvelopeManifestSha256=" + digest);
  console.log("RESULT: MC1-MC10 " + String(passed) + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (e: unknown) {
  console.error(e);
  process.exit(1);
}
