/**
 * M290 check - Latent Opportunity Field Phi Engine.
 * Runs OF1-OF10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  FIELD_TERMS,
  FIELD_TOLERANCE,
  M273_EXPECTED_ANCHOR_SHA256,
  M288_TOPOLOGY_ANCHOR_SHA256,
  M289_PROJECTION_ANCHOR_SHA256,
  M290_HONESTY_FOOTER,
  TESSERACT_AXES,
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
  type FieldVector,
  type LatentOpportunityFieldSnapshot,
} from "../src/lib/multiscale-chip/latent-opportunity-field";

const NEW_FILES = [
  "src/lib/multiscale-chip/latent-opportunity-field.ts",
  "scripts/check-m290-latent-opportunity-field.ts",
];
const FOOTER = M290_HONESTY_FOOTER;
const TOL = FIELD_TOLERANCE;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const snap: LatentOpportunityFieldSnapshot = buildLatentOpportunityFieldSnapshot();
const fields = snap.workloadFields;

// OF1
{
  assert.equal(snap.m273AnchorDigest, M273_EXPECTED_ANCHOR_SHA256, "OF1 M273 anchor digest");
  assert.equal(snap.m273AnchorSealValid, true, "OF1 M273 seal valid");
  assert.equal(snap.m273AnchorDigestMatchesExpected, true);
  assert.equal(snap.m288TopologyAnchorSha256, M288_TOPOLOGY_ANCHOR_SHA256, "OF1 M288 anchor");
  assert.equal(snap.m289ProjectionAnchorSha256, M289_PROJECTION_ANCHOR_SHA256, "OF1 M289 anchor");
  assert.equal(fields.length, 4, "OF1 four workload classes");
  assert.deepEqual(fields.map((w) => w.classId), [
    "matrix-mult",
    "memory-hierarchy",
    "interconnect-network",
    "llm-inference-runtime",
  ]);
  for (const w of fields) {
    assert.equal(w.baselineReconcilesToM273, true, "OF1 baseline reconciles " + w.classId);
    assert.equal(w.optimizedReconcilesToM273, true, "OF1 optimized reconciles " + w.classId);
    assert.equal(w.phiVerifiedReconcilesToM273DeltaJ, true, "OF1 verified reconciles to M273 deltaJ " + w.classId);
    assert.equal(w.multiscale.cells.length, 16, "OF1 16 cells " + w.classId);
  }
  pass(
    "OF1 PASS: live M273 anchor " + snap.m273AnchorDigest + " matches expected, seal valid; M288 anchor " +
      snap.m288TopologyAnchorSha256 + "; M289 anchor " + snap.m289ProjectionAnchorSha256 + " (" + snap.upstreamImportMode +
      "); 4 classes x 16 cells, baseline/optimized/phiVerified reconcile exactly to M273 totals and deltaJ",
  );
}

// OF2
{
  for (const w of fields) {
    assert.equal(w.baselineSubstrate, "CPU_LIVE");
    for (const a of w.axes) {
      assert.equal(a.phiVerifiedSubstrate, "CPU_LIVE", "OF2 verified substrate");
      assert.equal(a.phiEstimatedSubstrate, "SIMULATION_ONLY", "OF2 estimated substrate");
      assert.equal(a.phiResidualSubstrate, "SIMULATION_ONLY", "OF2 residual substrate");
      assert.equal(a.phiResidualStatus, "UNVERIFIED_LATENT_HEADROOM", "OF2 residual status");
      assert.ok(Math.abs(a.phiVerified - Math.max(0, a.baselineCost - a.optimizedCost)) <= TOL, "OF2 verified = baseline - optimized");
    }
    assert.equal(w.gradPhi.substrate, "SIMULATION_ONLY");
  }
  assert.equal(snap.globalFieldSummary.phiVerifiedSubstrate, "CPU_LIVE");
  assert.equal(snap.globalFieldSummary.phiEstimatedSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.globalFieldSummary.phiResidualStatus, "UNVERIFIED_LATENT_HEADROOM");
  const zero = fields
    .map((w) => w.classId + "=[" + (snap.globalFieldSummary.zeroVerifiedAxesByClass[w.classId] ?? []).join(",") + "]")
    .join("; ");
  pass(
    "OF2 PASS: phiVerified strictly CPU_LIVE (= max(0, baseline - optimized) from M273), phiEstimated SIMULATION_ONLY (" +
      snap.estimatedEnvelopeStatus + ", fraction " + snap.estimatedRemainingReducibleFraction +
      "), phiResidual SIMULATION_ONLY UNVERIFIED_LATENT_HEADROOM; axes with zero verified CPU_LIVE reduction reported honestly: " + zero,
  );
}

// OF3
{
  let minFloor = Number.POSITIVE_INFINITY;
  let checked = 0;
  const checkBound = (label: string, b: FieldVector, v: FieldVector, e: FieldVector) => {
    for (const t of FIELD_TERMS) {
      checked += 1;
      assert.ok(v[t] >= -TOL, "OF3 verified >= 0 " + label + " " + t);
      assert.ok(v[t] <= e[t] + TOL, "OF3 verified <= estimated " + label + " " + t);
      if (b[t] > 0) {
        assert.ok(e[t] < b[t], "OF3 estimated < baseline " + label + " " + t);
        assert.ok(b[t] - e[t] > 0, "OF3 cFloor > 0 " + label + " " + t);
        minFloor = Math.min(minFloor, b[t] - e[t]);
      } else {
        assert.ok(Math.abs(e[t]) <= TOL && Math.abs(v[t]) <= TOL, "OF3 zero-baseline term has zero field " + label + " " + t);
      }
    }
  };
  for (const w of fields) {
    for (const a of w.axes) {
      checked += 1;
      assert.equal(a.boundInvariantHeld, true, "OF3 axis bound " + w.classId + " " + a.axis);
      assert.ok(a.phiVerified >= 0 && a.phiVerified <= a.phiEstimated + TOL && a.phiEstimated < a.baselineCost && a.cFloor > 0);
      minFloor = Math.min(minFloor, a.cFloor);
    }
    assert.ok(w.totals.cFloor > 0 && w.totals.phiEstimated < w.totals.baselineCost, "OF3 class totals bound " + w.classId);
    for (const c of w.multiscale.cells) checkBound(w.classId + "/cell" + c.vertex, c.baseline, c.phiVerified, c.phiEstimated);
    for (const cut of w.multiscale.axisCuts)
      for (const cl of cut.clusters) checkBound(w.classId + "/" + cut.axis + "/" + cl.cluster, cl.baseline, cl.phiVerified, cl.phiEstimated);
    const g = w.multiscale.global;
    checkBound(w.classId + "/global", g.baseline, g.phiVerified, g.phiEstimated);
  }
  const gs = snap.globalFieldSummary;
  assert.ok(gs.cFloor > 0 && gs.phiEstimated < gs.baselineCost, "OF3 aggregate bound");
  pass(
    "OF3 PASS: bound 0 <= phiVerified <= phiEstimated < baselineCost with cFloor > 0 held on every class, axis, vertex, cluster and global plane (" +
      checked + " term checks); minimum positive-baseline cFloor " + minFloor.toFixed(6) + " cost-model units (no 100% cost elimination claimed)",
  );
}

// OF4
{
  let maxRes = 0;
  const resid = (label: string, v: FieldVector, e: FieldVector, r: FieldVector) => {
    for (const t of FIELD_TERMS) {
      const d = Math.abs(r[t] - (e[t] - v[t]));
      maxRes = Math.max(maxRes, d);
      assert.ok(d <= TOL, "OF4 residual identity " + label + " " + t);
      assert.ok(r[t] >= -TOL, "OF4 residual >= 0 " + label + " " + t);
    }
  };
  let axisZeroCapture = 0;
  for (const w of fields) {
    for (const a of w.axes) {
      const d = Math.abs(a.phiResidual - (a.phiEstimated - a.phiVerified));
      maxRes = Math.max(maxRes, d);
      assert.ok(d <= TOL && a.phiResidual >= -TOL, "OF4 axis residual " + w.classId + " " + a.axis);
      if (a.phiVerified > 0) {
        assert.ok(a.captureRatio !== null && a.captureRatio > 0 && a.captureRatio <= 1, "OF4 axis capture (0,1]");
        assert.ok(Math.abs(a.captureRatio - a.phiVerified / a.phiEstimated) <= TOL);
      } else {
        axisZeroCapture += 1;
        assert.equal(a.captureRatio, 0, "OF4 zero-verified axis capture is exactly 0");
        assert.equal(a.captureRatioStatus, "ZERO_VERIFIED_REDUCTION_ON_AXIS");
      }
    }
    resid(w.classId + "/class", w.vectors.phiVerified, w.vectors.phiEstimated, w.vectors.phiResidual);
    assert.ok(Math.abs(w.totals.phiResidual - (w.totals.phiEstimated - w.totals.phiVerified)) <= TOL);
    assert.equal(w.classCaptureRatioInOpenClosedUnitInterval, true, "OF4 class capture (0,1] " + w.classId);
    for (const c of w.multiscale.cells) resid(w.classId + "/cell" + c.vertex, c.phiVerified, c.phiEstimated, c.phiResidual);
    for (const cut of w.multiscale.axisCuts)
      for (const cl of cut.clusters) resid(w.classId + "/" + cl.cluster, cl.phiVerified, cl.phiEstimated, cl.phiResidual);
    const g = w.multiscale.global;
    resid(w.classId + "/global", g.phiVerified, g.phiEstimated, g.phiResidual);
  }
  const gs = snap.globalFieldSummary;
  assert.ok(Math.abs(gs.phiResidual - (gs.phiEstimated - gs.phiVerified)) <= TOL);
  assert.equal(gs.captureRatioInOpenClosedUnitInterval, true, "OF4 aggregate capture (0,1]");
  const caps = fields.map((w) => w.classId + "=" + (w.totals.captureRatio ?? Number.NaN).toFixed(6)).join("; ");
  pass(
    "OF4 PASS: phiResidual === phiEstimated - phiVerified >= 0 everywhere (max deviation " + maxRes + " <= 1e-9); class captureRatio in (0,1]: " +
      caps + "; aggregate=" + (gs.captureRatio ?? Number.NaN).toFixed(6) + "; " + axisZeroCapture +
      " class/axis pairs have zero verified CPU_LIVE reduction so their per-axis captureRatio is exactly 0 (reported, not inflated)",
  );
}

// OF5
{
  const lines: string[] = [];
  for (const w of fields) {
    const g = w.gradPhi;
    assert.equal(g.ranked.length, 4);
    assert.deepEqual(g.ranked.map((r) => r.rank), [1, 2, 3, 4]);
    assert.equal(new Set(g.ranked.map((r) => r.axis)).size, 4, "OF5 all axes ranked once");
    for (let i = 1; i < g.ranked.length; i++) {
      assert.ok(g.ranked[i - 1].phiResidual >= g.ranked[i].phiResidual, "OF5 descending residual " + w.classId);
    }
    const maxResidual = Math.max(...w.axes.map((a) => a.phiResidual));
    const expectedDominant = TESSERACT_AXES.find((ax) => {
      const a = w.axes.find((x) => x.axis === ax);
      return a !== undefined && a.phiResidual === maxResidual;
    });
    assert.equal(g.dominantTargetAxis, expectedDominant, "OF5 dominant axis " + w.classId);
    assert.equal(w.dominantTargetAxis, g.dominantTargetAxis);
    assert.equal(g.ranked[0].axis, g.dominantTargetAxis);
    const shareSum = g.ranked.reduce((a, r) => a + r.residualShare, 0);
    assert.ok(Math.abs(shareSum - 1) <= TOL, "OF5 residual shares sum to 1 " + w.classId);
    assert.equal(g.evidenceOnly, true);
    assert.equal(g.canOverrideCpuGate, false);
    lines.push(w.classId + " -> " + g.dominantTargetAxis + " [" + g.ranked.map((r) => r.axis + ":" + r.phiResidual.toFixed(3)).join(" > ") + "]");
  }
  const again = buildLatentOpportunityFieldSnapshot();
  assert.deepEqual(again.workloadFields.map((w) => w.gradPhi), fields.map((w) => w.gradPhi));
  pass(
    "OF5 PASS: deterministic gradPhi ranking per class (descending phiResidual, canonical tie-break), dominantTargetAxis = highest-residual axis, residual shares sum to 1: " +
      lines.join("; ") + "; aggregate -> " + snap.globalFieldSummary.dominantTargetAxis,
  );
}

// OF6
{
  let maxC2K = 0;
  let maxK2G = 0;
  let maxG2C = 0;
  let cuts = 0;
  for (const w of fields) {
    const m = w.multiscale;
    assert.equal(m.conserved, true, "OF6 conserved " + w.classId);
    assert.equal(m.axisCuts.length, 4);
    for (const cut of m.axisCuts) {
      cuts += 1;
      assert.equal(cut.conserved, true, "OF6 cut conserved " + cut.axis);
      for (const cl of cut.clusters) {
        assert.equal(cl.vertices.length, 8);
        for (const key of ["phiVerified", "phiEstimated", "phiResidual"] as const) {
          const sum: Record<string, number> = {};
          for (const t of FIELD_TERMS) sum[t] = cl.vertices.reduce((a, v) => a + m.cells[v][key][t], 0);
          for (const t of FIELD_TERMS) {
            const d = Math.abs(sum[t] - cl[key][t]);
            maxC2K = Math.max(maxC2K, d);
            assert.ok(d <= TOL, "OF6 CELL->CLUSTER " + key);
          }
        }
      }
      for (const key of ["phiVerified", "phiEstimated", "phiResidual"] as const) {
        for (const t of FIELD_TERMS) {
          const d = Math.abs(cut.clusters[0][key][t] + cut.clusters[1][key][t] - m.global[key][t]);
          maxK2G = Math.max(maxK2G, d);
          assert.ok(d <= TOL, "OF6 CLUSTER->GLOBAL " + key);
        }
      }
    }
    for (const cl of m.primaryClusters) assert.ok(cl.boundInvariantHeld);
    for (const key of ["baseline", "phiVerified", "phiEstimated", "phiResidual"] as const) {
      const d = Math.abs(m.global[key].total - w.vectors[key].total);
      maxG2C = Math.max(maxG2C, d);
      assert.ok(d <= TOL, "OF6 GLOBAL equals class " + key);
      assert.ok(m.global.phiEstimated.total + TOL >= m.global.phiVerified.total);
    }
    for (const c of m.cells) assert.ok(c.phiEstimated.total + TOL >= c.phiVerified.total);
  }
  pass(
    "OF6 PASS: CELL -> CLUSTER -> GLOBAL exact conservation of phiVerified, phiEstimated, phiResidual (and baseline) across " + cuts +
      " axis cuts; max CELL->CLUSTER " + maxC2K + ", max CLUSTER->GLOBAL " + maxK2G + ", max |GLOBAL - class| " + maxG2C +
      " (all <= 1e-9); phiEstimated >= phiVerified at every vertex, cluster and global plane",
  );
}

// OF7
{
  const gs = snap.globalFieldSummary;
  const sum = (f: (w: (typeof fields)[number]) => number) => fields.reduce((a, w) => a + f(w), 0);
  const checks: [string, number, number][] = [
    ["baselineCost", gs.baselineCost, sum((w) => w.totals.baselineCost)],
    ["optimizedCost", gs.optimizedCost, sum((w) => w.totals.optimizedCost)],
    ["phiVerified", gs.phiVerified, sum((w) => w.totals.phiVerified)],
    ["phiEstimated", gs.phiEstimated, sum((w) => w.totals.phiEstimated)],
    ["phiResidual", gs.phiResidual, sum((w) => w.totals.phiResidual)],
    ["cFloor", gs.cFloor, sum((w) => w.totals.cFloor)],
    ["m273DeltaJ", gs.phiVerified, sum((w) => w.m273DeltaJ)],
    ["planesBaseline", gs.sumOfClassGlobalPlanes.baseline.total, gs.baselineCost],
    ["planesVerified", gs.sumOfClassGlobalPlanes.phiVerified.total, gs.phiVerified],
    ["planesEstimated", gs.sumOfClassGlobalPlanes.phiEstimated.total, gs.phiEstimated],
    ["planesResidual", gs.sumOfClassGlobalPlanes.phiResidual.total, gs.phiResidual],
  ];
  let maxDev = 0;
  for (const [label, a, b] of checks) {
    const d = Math.abs(a - b);
    maxDev = Math.max(maxDev, d);
    assert.ok(d <= TOL, "OF7 " + label);
  }
  for (const axis of TESSERACT_AXES) {
    const d = Math.abs(
      gs.sumOfClassGlobalPlanes.phiResidual[axis] - sum((w) => w.axes.find((a) => a.axis === axis)?.phiResidual ?? Number.NaN),
    );
    maxDev = Math.max(maxDev, d);
    assert.ok(d <= TOL, "OF7 axis residual " + axis);
  }
  assert.equal(gs.workloadClassCount, 4);
  pass(
    "OF7 PASS: globalFieldSummary equals sum of 4 workload classes (baseline " + gs.baselineCost.toFixed(3) + ", phiVerified " +
      gs.phiVerified.toFixed(3) + " = sum M273 deltaJ, phiEstimated " + gs.phiEstimated.toFixed(3) + ", phiResidual " +
      gs.phiResidual.toFixed(3) + " UNVERIFIED_LATENT_HEADROOM, cFloor " + gs.cFloor.toFixed(3) + "); max deviation " + maxDev + " <= 1e-9",
  );
}

// OF8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.honestyFooter, FOOTER);
  for (const w of fields) {
    assert.equal(w.multiscale.projectionSubstrate, "SIMULATION_ONLY");
    assert.equal(w.gradPhi.substrate, "SIMULATION_ONLY");
  }
  assert.equal(snap.globalFieldSummary.aggregateGradPhi.canOverrideCpuGate, false);
  pass("OF8 PASS: honesty boundaries held (SIMULATION_ONLY field, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, claimedAchievedSavings false, verbatim honesty footer)");
}

// OF9
{
  const seal = verifyOpportunityFieldSeal(snap);
  assert.equal(seal.valid, true, "OF9 seal valid");
  const tampered = JSON.parse(JSON.stringify(snap)) as LatentOpportunityFieldSnapshot;
  (tampered.globalFieldSummary as { phiVerified: number }).phiVerified += 1;
  assert.equal(verifyOpportunityFieldSeal(tampered).valid, false, "OF9 tamper detected");
  const tampered2 = JSON.parse(JSON.stringify(snap)) as LatentOpportunityFieldSnapshot;
  (tampered2.workloadFields[0].axes[0] as { phiEstimated: number }).phiEstimated += 0.5;
  assert.equal(verifyOpportunityFieldSeal(tampered2).valid, false, "OF9 axis tamper detected");
  assert.ok(
    Object.isFrozen(snap) && Object.isFrozen(snap.workloadFields) && Object.isFrozen(snap.workloadFields[0].multiscale.cells[0].phiResidual),
    "OF9 deeply frozen",
  );
  const t0 = performance.now();
  const again = buildLatentOpportunityFieldSnapshot();
  const elapsed = performance.now() - t0;
  assert.equal(again, snap, "OF9 memoized identity");
  assert.ok(elapsed < 1, "OF9 second call < 1ms, got " + elapsed);
  pass(
    "OF9 PASS: opportunityFieldManifestSha256 " + snap.opportunityFieldManifestSha256 +
      " seal verified, tamper rejected (summary and axis), deeply frozen memoized snapshot (second call " + elapsed.toFixed(4) + " ms)",
  );
}

// OF10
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
    for (const re of banned) assert.equal(re.test(content), false, "OF10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "OF10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "OF10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "OF10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "OF10 no tracked-file edits vs origin/main");
  pass("OF10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M290 OF1-OF10: " + results.length + "/10 PASS");
console.log("opportunityFieldManifestSha256: " + snap.opportunityFieldManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
