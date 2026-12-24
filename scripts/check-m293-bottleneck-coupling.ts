/**
 * M293 check - Cross-Axis Bottleneck Coupling & Tesseract Congestion Simulator.
 * Runs BC1-BC10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  buildTesseractTopologySnapshot,
  verifyTesseractTopologySeal,
} from "../src/lib/multiscale-chip/tesseract-topology";
import {
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
} from "../src/lib/multiscale-chip/cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "../src/lib/multiscale-chip/latent-opportunity-field";
import {
  COUPLING_TOLERANCE,
  M288_EXPECTED_TOPOLOGY_SHA256,
  M289_EXPECTED_PROJECTION_SHA256,
  M290_EXPECTED_OPPORTUNITY_FIELD_SHA256,
  M293_HONESTY_FOOTER,
  SYMMETRY_TOLERANCE,
  buildBottleneckCouplingSnapshot,
  verifyBottleneckCouplingSeal,
  type BottleneckCouplingSnapshot,
  type EdgeLoad,
} from "../src/lib/multiscale-chip/bottleneck-coupling-simulator";

const NEW_FILES = [
  "src/lib/multiscale-chip/bottleneck-coupling-simulator.ts",
  "scripts/check-m293-bottleneck-coupling.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const TOL = COUPLING_TOLERANCE;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const t0 = performance.now();
const snap: BottleneckCouplingSnapshot = buildBottleneckCouplingSnapshot();
const coldMs = performance.now() - t0;

// BC1
{
  const topo = buildTesseractTopologySnapshot();
  const proj = buildCostConservingProjectionSnapshot();
  const field = buildLatentOpportunityFieldSnapshot();
  assert.equal(topo.tesseractTopologyManifestSha256, M288_EXPECTED_TOPOLOGY_SHA256, "BC1 M288 digest");
  assert.equal(proj.costProjectionManifestSha256, M289_EXPECTED_PROJECTION_SHA256, "BC1 M289 digest");
  assert.equal(field.opportunityFieldManifestSha256, M290_EXPECTED_OPPORTUNITY_FIELD_SHA256, "BC1 M290 digest");
  assert.equal(verifyTesseractTopologySeal(topo).valid, true, "BC1 M288 seal");
  assert.equal(verifyCostProjectionSeal(proj).valid, true, "BC1 M289 seal");
  assert.equal(verifyOpportunityFieldSeal(field).valid, true, "BC1 M290 seal");
  assert.equal(snap.m288TopologyDigest, topo.tesseractTopologyManifestSha256, "BC1 snapshot M288 digest");
  assert.equal(snap.m289ProjectionDigest, proj.costProjectionManifestSha256, "BC1 snapshot M289 digest");
  assert.equal(snap.m290OpportunityFieldDigest, field.opportunityFieldManifestSha256, "BC1 snapshot M290 digest");
  assert.equal(snap.upstreamSealsValid, true);
  assert.equal(snap.upstreamDigestsMatchExpected, true);
  assert.equal(snap.milestone, "M293");
  pass(
    "BC1 PASS: live M288 " + snap.m288TopologyDigest + ", M289 " + snap.m289ProjectionDigest + ", M290 " +
      snap.m290OpportunityFieldDigest + " loaded directly, seals valid, digests match expected",
  );
}

// BC2
{
  const k = snap.couplingMatrix;
  const m = k.matrix;
  assert.equal(m.length, 4);
  let maxAsym = 0;
  for (let i = 0; i < 4; i++) {
    assert.equal(m[i].length, 4);
    assert.equal(m[i][i], 1, "BC2 unit diagonal " + i);
    for (let j = 0; j < 4; j++) {
      maxAsym = Math.max(maxAsym, Math.abs(m[i][j] - m[j][i]));
      if (i !== j) {
        assert.ok(m[i][j] >= 0 && m[i][j] <= 0.5, "BC2 off-diagonal bounds " + i + "," + j + " = " + m[i][j]);
      }
    }
  }
  assert.ok(maxAsym <= SYMMETRY_TOLERANCE, "BC2 symmetry " + maxAsym);
  assert.equal(k.symmetric, true);
  assert.equal(k.unitDiagonal, true);
  assert.equal(k.offDiagonalWithinBounds, true);
  assert.equal(k.positiveSemidefinite, true, "BC2 PSD");
  assert.ok(k.leadingPrincipalMinors.every((x) => x >= -SYMMETRY_TOLERANCE), "BC2 principal minors");
  assert.equal(k.executionSubstrate, "SIMULATION_ONLY");
  pass(
    "BC2 PASS: 4x4 coupling matrix symmetric (max asymmetry " + maxAsym + "), unit diagonal 1.0, off-diagonal in [" +
      k.minOffDiagonal + ", " + k.maxOffDiagonal + "] within [0, 0.5], PSD (all principal minors >= 0), SIMULATION_ONLY",
  );
}

// BC3
{
  const classes = snap.workloadCouplings.map((w) => w.classId);
  assert.deepEqual(classes, ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"]);
  const k = snap.couplingMatrix.matrix;
  const lines: string[] = [];
  for (const w of snap.workloadCouplings) {
    const sum = w.unCoupledAxisPressure.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) <= TOL, "BC3 normalized sum " + w.classId + " = " + sum);
    assert.ok(w.unCoupledAxisPressure.every((x) => x >= 0), "BC3 non-negative pressure " + w.classId);
    for (let i = 0; i < 4; i++) {
      assert.ok(w.spilloverAmplification[i] >= -TOL, "BC3 spillover non-negative " + w.classId + " axis " + i);
      const kv = [0, 1, 2, 3].reduce((s, j) => s + k[i][j] * w.unCoupledAxisPressure[j], 0);
      assert.ok(Math.abs(kv - w.coupledAxisPressure[i]) <= 1e-9, "BC3 coupled = K * uncoupled " + w.classId);
      assert.ok(
        Math.abs(w.coupledAxisPressure[i] - w.unCoupledAxisPressure[i] - w.spilloverAmplification[i]) <= 1e-9,
        "BC3 spillover identity " + w.classId,
      );
    }
    assert.equal(w.spilloverNonNegative, true);
    const total = w.spilloverAmplification.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total / sum - w.couplingSpilloverRatio) <= 1e-9, "BC3 spillover ratio " + w.classId);
    let best = 0;
    for (let i = 1; i < 4; i++) if (w.coupledAxisPressure[i] > w.coupledAxisPressure[best]) best = i;
    assert.equal(w.dominantCoupledAxis, w.axes[best], "BC3 dominant coupled axis " + w.classId);
    lines.push(w.classId + " dominant=" + w.dominantCoupledAxis + " spilloverRatio=" + w.couplingSpilloverRatio);
  }
  pass("BC3 PASS: 4 workload classes normalized unCoupledAxisPressure (sum 1.0), coupled = K * uncoupled, non-negative spillover; " + lines.join("; "));
}

const cmp = snap.congestionComparison;
const policies = [cmp.dimensionOrdered, cmp.antipodalDisjointBalanced];

// BC4
{
  const topoEdges = buildTesseractTopologySnapshot().edges.map((e) => e.id).sort();
  assert.equal(topoEdges.length, 32);
  for (const p of policies) {
    assert.equal(p.edgeLoads.length, 32, "BC4 32 edges " + p.policy);
    assert.equal(p.edgeCount, 32);
    assert.deepEqual(p.edgeLoads.map((e) => e.edgeId).sort(), topoEdges, "BC4 edge ids " + p.policy);
    assert.ok(p.edgeLoads.every((e) => Number.isFinite(e.load) && e.load >= 0), "BC4 loads >= 0 " + p.policy);
    assert.equal(p.allLoadsNonNegative, true);
  }
  pass("BC4 PASS: both routing policies cover all 32 M288 tesseract edges with loads >= 0 (dimension_ordered loaded " +
    cmp.dimensionOrdered.loadedEdgeCount + "/32, antipodal_disjoint_balanced loaded " + cmp.antipodalDisjointBalanced.loadedEdgeCount + "/32)");
}

// BC5
{
  assert.equal(cmp.demands.length, 16, "BC5 16 antipodal demands");
  const expected = cmp.demands.reduce((s, d) => s + d.demand * d.hammingDistance, 0);
  for (const d of cmp.demands) {
    assert.equal(d.hammingDistance, 4, "BC5 antipodal distance");
    assert.equal(d.antipode, d.src ^ 0b1111);
    assert.ok(d.demand > 0);
    assert.equal(d.disjointPaths.length, 4, "BC5 four disjoint paths");
  }
  for (const p of policies) {
    const edgeSum = p.edgeLoads.reduce((s, e) => s + e.load, 0);
    assert.ok(Math.abs(edgeSum - expected) <= TOL, "BC5 edge sum vs expected " + p.policy + " " + edgeSum + " vs " + expected);
    assert.ok(Math.abs(p.totalRoutedHopLoad - p.expectedHopLoad) <= TOL, "BC5 recorded conservation " + p.policy);
    assert.ok(Math.abs(p.expectedHopLoad - expected) <= TOL, "BC5 expected hop load " + p.policy);
    assert.equal(p.flowConserved, true);
  }
  pass("BC5 PASS: flow/hop conservation holds for both policies: totalRoutedHopLoad " + cmp.dimensionOrdered.totalRoutedHopLoad +
    " (dimension_ordered) and " + cmp.antipodalDisjointBalanced.totalRoutedHopLoad + " (antipodal_disjoint_balanced) equal sum(flow * hammingDistance) " +
    expected.toFixed(12) + " within 1e-9");
}

// BC6
{
  const a = cmp.dimensionOrdered;
  const b = cmp.antipodalDisjointBalanced;
  assert.ok(b.peakToMeanCongestionRatio <= a.peakToMeanCongestionRatio + TOL, "BC6 peak-to-mean");
  assert.ok(b.maxEdgeLoad <= a.maxEdgeLoad + TOL, "BC6 max edge load");
  assert.equal(cmp.balancedReducesOrEqualsPeakToMean, true);
  assert.equal(cmp.balancedReducesOrEqualsMaxEdgeLoad, true);
  pass(
    "BC6 PASS: antipodal_disjoint_balanced peakToMeanCongestionRatio " + b.peakToMeanCongestionRatio + " vs dimension_ordered " +
      a.peakToMeanCongestionRatio + " (delta " + cmp.peakToMeanDelta + "); maxEdgeLoad " + b.maxEdgeLoad + " vs " + a.maxEdgeLoad +
      " (delta " + cmp.maxEdgeLoadDelta + "); meanEdgeLoad " + a.meanEdgeLoad + " / " + b.meanEdgeLoad,
  );
}

// BC7
{
  const valid = new Set(buildTesseractTopologySnapshot().edges.map((e) => e.id));
  for (const p of policies) {
    assert.ok(p.hotEdges.length > 0, "BC7 hot edges present " + p.policy);
    for (let i = 0; i < p.hotEdges.length; i++) {
      const h: EdgeLoad = p.hotEdges[i];
      assert.ok(valid.has(h.edgeId), "BC7 valid edge id " + h.edgeId);
      if (i > 0) {
        const prev = p.hotEdges[i - 1];
        assert.ok(prev.load > h.load || (prev.load === h.load && prev.edgeId <= h.edgeId), "BC7 sorted " + p.policy);
      }
    }
    const sortedAll = [...p.edgeLoads].sort((x, y) => y.load - x.load || (x.edgeId < y.edgeId ? -1 : 1));
    assert.deepEqual(p.hotEdges.map((h) => h.edgeId), sortedAll.slice(0, p.hotEdges.length).map((h) => h.edgeId), "BC7 top edges " + p.policy);
    assert.equal(p.hotEdges[0].load, p.maxEdgeLoad, "BC7 hottest equals max " + p.policy);
  }
  const again = buildBottleneckCouplingSnapshot();
  assert.deepEqual(again.congestionComparison.dimensionOrdered.hotEdges, cmp.dimensionOrdered.hotEdges);
  pass(
    "BC7 PASS: hotEdges deterministically sorted by descending load within valid M288 edge IDs; dimension_ordered top " +
      cmp.dimensionOrdered.hotEdges.map((h) => h.edgeId + "=" + h.load).join(", ") + "; antipodal_disjoint_balanced top " +
      cmp.antipodalDisjointBalanced.hotEdges.map((h) => h.edgeId + "=" + h.load).join(", "),
  );
}

// BC8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(M293_HONESTY_FOOTER, FOOTER);
  assert.equal(snap.couplingMatrix.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(cmp.executionSubstrate, "SIMULATION_ONLY");
  for (const w of snap.workloadCouplings) assert.equal(w.executionSubstrate, "SIMULATION_ONLY");
  for (const p of policies) assert.equal(p.executionSubstrate, "SIMULATION_ONLY");
  pass("BC8 PASS: honesty boundaries hold (SIMULATION_ONLY coupling and congestion, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// BC9
{
  const seal = verifyBottleneckCouplingSeal(snap);
  assert.equal(seal.valid, true, "BC9 seal valid");
  assert.equal(seal.expectedSha256, snap.bottleneckCouplingManifestSha256);
  const tampered = JSON.parse(JSON.stringify(snap)) as BottleneckCouplingSnapshot;
  const tamperedMatrix = tampered.couplingMatrix.matrix.map((row) => [...row]);
  tamperedMatrix[0][1] = tamperedMatrix[0][1] + 0.01;
  const tamperedSnap = {
    ...tampered,
    couplingMatrix: { ...tampered.couplingMatrix, matrix: tamperedMatrix },
  } as unknown as BottleneckCouplingSnapshot;
  assert.equal(verifyBottleneckCouplingSeal(tamperedSnap).valid, false, "BC9 tamper rejected");
  const t1 = performance.now();
  const second = buildBottleneckCouplingSnapshot();
  const warmMs = performance.now() - t1;
  assert.equal(second, snap, "BC9 memoized identity");
  assert.equal(second.bottleneckCouplingManifestSha256, snap.bottleneckCouplingManifestSha256);
  assert.ok(warmMs < 1, "BC9 warm call < 1ms, got " + warmMs);
  const frozenDeep = (v: unknown): boolean => {
    if (v === null || typeof v !== "object") return true;
    if (!Object.isFrozen(v)) return false;
    return Object.values(v as Record<string, unknown>).every(frozenDeep);
  };
  assert.equal(frozenDeep(snap), true, "BC9 deeply frozen");
  pass(
    "BC9 PASS: bottleneckCouplingManifestSha256 " + snap.bottleneckCouplingManifestSha256 + " seal verified, tamper rejected, memoized deeply frozen snapshot warm call " +
      warmMs.toFixed(4) + " ms (cold " + coldMs.toFixed(1) + " ms)",
  );
}

// BC10
{
  const root = process.cwd();
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "BC10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "BC10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "BC10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "BC10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "BC10 no tracked-file edits vs origin/main");
  pass("BC10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

assert.equal(results.length, 10, "10 checks");
console.log("M293 BC1-BC10 PASS 10/10; bottleneckCouplingManifestSha256 " + snap.bottleneckCouplingManifestSha256);
console.log(FOOTER);
