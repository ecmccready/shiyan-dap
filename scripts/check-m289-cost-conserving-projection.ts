/**
 * M289 check - Cost-Conserving CELL -> CLUSTER -> GLOBAL Projection & 6-Term Cost Suture.
 * Runs CP1-CP10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  M273_EXPECTED_ANCHOR_SHA256,
  M288_TOPOLOGY_ANCHOR_SHA256,
  M289_HONESTY_FOOTER,
  IDLE_MEASUREMENT_STATUS,
  PROJECTION_TOLERANCE,
  SIX_TERMS,
  TESSERACT_AXES,
  addVectors,
  allTermsNonNegative,
  buildCostConservingProjectionSnapshot,
  maxVectorDiff,
  verifyCostProjectionSeal,
  type CostConservingProjectionSnapshot,
  type SixTermCostVector,
} from "../src/lib/multiscale-chip/cost-conserving-projection";

const NEW_FILES = [
  "src/lib/multiscale-chip/cost-conserving-projection.ts",
  "scripts/check-m289-cost-conserving-projection.ts",
];
const FOOTER = M289_HONESTY_FOOTER;
const TOL = PROJECTION_TOLERANCE;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const snap: CostConservingProjectionSnapshot = buildCostConservingProjectionSnapshot();
const phases = snap.workloadProjections.flatMap((w) => [
  { classId: w.classId, p: w.baseline },
  { classId: w.classId, p: w.optimized },
]);

// CP1
{
  assert.equal(snap.m273AnchorDigest, M273_EXPECTED_ANCHOR_SHA256, "CP1 M273 anchor digest");
  assert.equal(snap.m273AnchorSealValid, true, "CP1 M273 seal valid");
  assert.equal(snap.m273AnchorDigestMatchesExpected, true);
  assert.equal(snap.m288TopologyAnchorSha256, M288_TOPOLOGY_ANCHOR_SHA256, "CP1 M288 topology anchor");
  assert.equal(snap.workloadProjections.length, 4, "CP1 four workload classes");
  pass("CP1 PASS: live M273 anchor " + snap.m273AnchorDigest + " matches expected, seal valid; M288 topology anchor " + snap.m288TopologyAnchorSha256 + " (" + snap.m288ImportMode + ")");
}

// CP2
{
  const a = snap.sutureAudit;
  assert.equal(a.recordCount, 8, "CP2 4 classes x baseline/optimized");
  for (const r of a.records) {
    for (const t of SIX_TERMS) assert.ok(r.sixTerm[t] >= 0, "CP2 non-negative " + t);
    assert.equal(r.sixTerm.cVerification, r.m253VerificationTerm, "CP2 cVerification restored from M253 verification");
    assert.equal(r.m273CIdle, r.m253VerificationTerm, "CP2 M273 C_idle was the verification term");
    assert.equal(r.sixTerm.cIdle, 0, "CP2 cIdle explicit zero");
    assert.equal(r.idleMeasurementStatus, IDLE_MEASUREMENT_STATUS);
    assert.ok(Math.abs(r.m289SixTermTotal - r.m273LegacyTotal) <= TOL, "CP2 total preserved " + r.classId);
    assert.ok(Math.abs(r.m289SixTermTotal - r.m253TotalJ) <= TOL, "CP2 equals M253 totalJ " + r.classId);
    const legacySum =
      r.m273Components.C_execution + r.m273Components.C_memory + r.m273Components.C_communication +
      r.m273Components.C_idle + r.m273Components.C_orchestration;
    assert.ok(Math.abs(legacySum - r.m289SixTermTotal) <= TOL, "CP2 legacy component sum equals 6-term total");
    assert.equal(r.reconciled, true);
  }
  assert.equal(a.allReconciled, true);
  assert.equal(a.allVerificationRestoredExactly, true);
  assert.equal(a.allIdleExplicitZero, true);
  assert.equal(a.totalCostAltered, false);
  const summary = a.records
    .map((r) => r.classId + "/" + r.phase + " verif=" + r.sixTerm.cVerification + " idle=0 total=" + r.m289SixTermTotal.toFixed(3))
    .join("; ");
  pass("CP2 PASS: 6-term suture reconciled " + a.recordCount + "/8 records, cVerification separated from cIdle (explicit 0, " + IDLE_MEASUREMENT_STATUS + "), max residual " + a.maxReconciliationResidual + "; " + summary);
}

// CP3
{
  for (const { classId, p } of phases) {
    assert.equal(p.cells.length, 16, "CP3 16 cells " + classId);
    assert.deepEqual(p.cells.map((c) => c.vertex), Array.from({ length: 16 }, (_, i) => i));
    for (const c of p.cells) assert.ok(allTermsNonNegative(c.cost), "CP3 non-negative cell vector");
    assert.equal(p.simplex.weightSumExactlyOne, true, "CP3 simplex sums to 1");
    assert.ok(Math.abs(p.simplex.weights.reduce((x, y) => x + y, 0) - 1) <= 1e-12);
    assert.ok(maxVectorDiff(addVectors(p.cells.map((c) => c.cost)), p.sourceSixTerm) <= TOL, "CP3 cell sum equals source");
  }
  pass("CP3 PASS: CELL projection covers all 16 vertices for " + phases.length + " class/phase projections with non-negative 6-term vectors and simplex weights summing to exactly 1");
}

// CP4
{
  let maxRes = 0;
  for (const { p } of phases) {
    for (const cut of p.axisCuts) {
      for (const cl of cut.clusters) {
        assert.equal(cl.vertices.length, 8);
        const sum = addVectors(cl.vertices.map((v) => p.cells[v].cost));
        const d = maxVectorDiff(sum, cl.cost);
        maxRes = Math.max(maxRes, d);
        assert.ok(d <= TOL, "CP4 CELL->CLUSTER " + cut.axis + " " + cl.cluster);
      }
    }
  }
  const compute = snap.partition.axisCuts[0];
  assert.deepEqual(compute.clusterLow, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(compute.clusterHigh, [8, 9, 10, 11, 12, 13, 14, 15]);
  pass("CP4 PASS: CELL -> CLUSTER exact conservation across all 6 terms and totals on all 4 axis cuts; max residual " + maxRes + " <= 1e-9 (compute cut: clusterLow 0..7, clusterHigh 8..15)");
}

// CP5
{
  let maxRes = 0;
  for (const { p } of phases) {
    for (const cut of p.axisCuts) {
      const d = maxVectorDiff(addVectors(cut.clusters.map((c) => c.cost)), p.global.cost);
      maxRes = Math.max(maxRes, d, maxVectorDiff(cut.clusterSum, p.global.cost));
    }
    const primary = addVectors(p.primaryClusters.map((c) => c.cost));
    maxRes = Math.max(maxRes, maxVectorDiff(primary, p.global.cost));
  }
  assert.ok(maxRes <= TOL, "CP5 CLUSTER->GLOBAL");
  pass("CP5 PASS: CLUSTER -> GLOBAL exact conservation across all 6 terms and totals; max residual " + maxRes + " <= 1e-9");
}

// CP6
{
  assert.deepEqual([...TESSERACT_AXES], ["compute", "memory", "communication", "synchronization"]);
  let spread = 0;
  for (const { p } of phases) {
    assert.equal(p.axisCuts.length, 4);
    for (const t of [...SIX_TERMS, "total" as const]) {
      const vals = p.axisCuts.map((a) => a.clusterSum[t as keyof SixTermCostVector]);
      spread = Math.max(spread, Math.max(...vals) - Math.min(...vals));
    }
  }
  assert.ok(spread <= TOL, "CP6 multi-axis invariance");
  assert.equal(snap.multiAxisInvariance.invariant, true);
  pass("CP6 PASS: multi-axis invariance across compute, memory, communication, synchronization cuts; max GLOBAL spread " + spread + " <= 1e-9");
}

// CP7
{
  let maxRes = 0;
  for (const { p } of phases) {
    maxRes = Math.max(maxRes, Math.abs(p.global.cost.total - p.m273TotalCost));
    assert.ok(Math.abs(p.global.cost.total - p.m273TotalCost) <= TOL, "CP7 GLOBAL equals M273 total");
  }
  for (const w of snap.workloadProjections) {
    assert.equal(w.simulationDelta.tag, "SIMULATION_ONLY");
    assert.equal(w.simulationDelta.projectedDeltaEqualsCpuLiveDelta, true);
  }
  assert.equal(snap.summary.allProjectionsConserved, true);
  const deltas = snap.workloadProjections
    .map((w) => w.classId + " ratio=" + w.simulationDelta.effectiveCostRatio.toFixed(6) + " delta=" + w.simulationDelta.projectedDelta.toFixed(3))
    .join("; ");
  pass("CP7 PASS: GLOBAL total matches M273 CPU_LIVE anchor total for all phases; max |GLOBAL - M273| " + maxRes + " <= 1e-9; SIMULATION_ONLY deltas: " + deltas);
}

// CP8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.honestyFooter, FOOTER);
  for (const { p } of phases) assert.equal(p.projectionSubstrate, "SIMULATION_ONLY");
  pass("CP8 PASS: honesty boundaries held (SIMULATION_ONLY projection, CPU_LIVE live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// CP9
{
  const seal = verifyCostProjectionSeal(snap);
  assert.equal(seal.valid, true, "CP9 seal valid");
  const tampered = JSON.parse(JSON.stringify(snap)) as CostConservingProjectionSnapshot;
  (tampered.summary as { workloadClassCount: number }).workloadClassCount = 99;
  assert.equal(verifyCostProjectionSeal(tampered).valid, false, "CP9 tamper detected");
  assert.ok(Object.isFrozen(snap) && Object.isFrozen(snap.workloadProjections) && Object.isFrozen(snap.workloadProjections[0].baseline.cells[0].cost));
  const t0 = performance.now();
  const again = buildCostConservingProjectionSnapshot();
  const elapsed = performance.now() - t0;
  assert.equal(again, snap, "CP9 memoized identity");
  assert.ok(elapsed < 1, "CP9 second call < 1ms, got " + elapsed);
  pass("CP9 PASS: costProjectionManifestSha256 " + snap.costProjectionManifestSha256 + " seal verified, tamper rejected, frozen memoized snapshot (second call " + elapsed.toFixed(4) + " ms)");
}

// CP10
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
    for (const re of banned) assert.equal(re.test(content), false, "CP10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "CP10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "CP10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "CP10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "CP10 no tracked-file edits vs origin/main");
  pass("CP10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M289 CP1-CP10: " + results.length + "/10 PASS");
console.log("costProjectionManifestSha256: " + snap.costProjectionManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
