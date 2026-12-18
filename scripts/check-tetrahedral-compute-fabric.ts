/**
 * Standalone verification & 32-point benchmark CLI for aethel.tetra-fabric/1.
 *
 * Usage:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-tetrahedral-compute-fabric.ts
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-tetrahedral-compute-fabric.ts --json
 *
 * Runs all 7 acceptance test families and exits 0 only when 7/7 gates PASS.
 */
import {
  ALL_WORKLOAD_REGIMES,
  TETRA_FABRIC_BOUNDARY_STATEMENT,
  buildTetrahedralCertificationBundle,
} from "../src/lib/tetrahedral-fabric";

function main(): void {
  const jsonMode = process.argv.includes("--json");
  const bundle = buildTetrahedralCertificationBundle();

  if (jsonMode) {
    process.stdout.write(JSON.stringify(bundle, null, 2) + "\n");
    process.exit(bundle.overallStatus === "PASS" ? 0 : 1);
  }

  console.log("=== aethel.tetra-fabric/1 — Replicated Tetrahedral Compute & Interconnect Check ===");
  console.log(`Contract: ${bundle.contractVersion} | Status: ${bundle.componentStatus}`);
  console.log(`Physical silicon: ${bundle.physicalSiliconStatus} | Board: ${bundle.physicalBoardNote}`);
  console.log(`Boundary: ${TETRA_FABRIC_BOUNDARY_STATEMENT}`);
  console.log("");

  console.log("--- Topologies (1 / 2 / 4 / 8 Virtual Chips) ---");
  for (const t of bundle.topologies) {
    console.log(
      `  k=${t.chipCount} | ${t.hierarchyKind.padEnd(24)} | links=${String(t.linkCount).padStart(2)} | diameter=${t.diameterHops} | sha=${t.topologySha256.slice(0, 12)}`
    );
  }
  console.log("");

  console.log("--- 32-Point Matrix: FSD vs EDE x 4 Regimes x 1/2/4/8 Chips ---");
  console.log(
    "  Regime      | Eng | k | Ver | MaxCyc | SumCyc | CommCyc | Halo | Comm%  | CritPath | TotCost | Spd1x  | Out/kCost"
  );
  for (const regime of ALL_WORKLOAD_REGIMES) {
    for (const engine of ["FSD", "EDE"] as const) {
      const pts = bundle.matrix.points.filter((p) => p.regime === regime && p.engine === engine);
      for (const p of pts) {
        console.log(
          `  ${p.regime.padEnd(11)} | ${p.engine} | ${p.chipCount} | ${p.verified ? "OK " : "ERR"} | ${String(p.maxChipCycles).padStart(6)} | ${String(p.sumChipCycles).padStart(6)} | ${String(p.interconnectCycles).padStart(7)} | ${String(p.haloMessages).padStart(4)} | ${(p.communicationOverheadRatio * 100).toFixed(1).padStart(5)}% | ${String(p.criticalPathCycles).padStart(8)} | ${String(p.totalComputeCostCycles).padStart(7)} | ${p.speedupVsSingleChipCriticalPath.toFixed(2).padStart(5)}x | ${p.verifiedOutcomesPerKCostCycle.toFixed(2).padStart(9)}`
        );
      }
    }
  }
  console.log("");

  console.log("--- Honest Engine Scaling Verdicts ---");
  for (const v of bundle.matrix.engineScalingVerdicts) {
    console.log(`  [${v.regime}/${v.engine}] ${v.honestScalingNote}`);
  }
  console.log("");

  console.log("--- Workspace A Verified Configuration Selections ---");
  console.log("  Objective: verified_outcomes_per_total_compute_cost");
  for (const s of bundle.matrix.workspaceASelectionsByCost) {
    console.log(
      `    ${s.regime.padEnd(11)} -> ${s.selectedEngine} @ k=${s.selectedChipCount} (cost=${s.selectedTotalComputeCostCycles} cyc, crit=${s.selectedCriticalPathCycles} cyc, out/kCost=${s.selectedOutcomesPerKCostCycle}, sha=${s.selectionSha256.slice(0, 12)})`
    );
  }
  console.log("  Objective: min_critical_path_latency");
  for (const s of bundle.matrix.workspaceASelectionsByLatency) {
    console.log(
      `    ${s.regime.padEnd(11)} -> ${s.selectedEngine} @ k=${s.selectedChipCount} (crit=${s.selectedCriticalPathCycles} cyc, cost=${s.selectedTotalComputeCostCycles} cyc, thr=${s.selectedThroughputFramesPerKCycle} f/kCyc, sha=${s.selectionSha256.slice(0, 12)})`
    );
  }
  console.log("");

  console.log("--- Failure Isolation & Deterministic Recovery Proofs ---");
  for (const f of bundle.failureIsolationProofs) {
    console.log(
      `  ${f.scenarioId}: ${f.engine} k=${f.chipCount} mode=${f.faultMode} chip=${f.faultedChipId}->${f.reassignedToChipId} | detected=${f.faultDetected} | uncontaminated=${f.healthyChipsUncontaminated} | bitExact=${f.recoveredBitExact} | recOverhead=${f.recoveryOverheadCycles} cyc`
    );
  }
  console.log("");

  console.log(`--- Acceptance Gates (${bundle.passedGates}/${bundle.totalGates}) ---`);
  for (const g of bundle.gates) {
    console.log(`  [${g.status}] ${g.gateId}: ${g.label} — ${g.detail}`);
  }
  console.log("");
  console.log(`OVERALL: ${bundle.overallStatus} (${bundle.passedGates}/${bundle.totalGates}) | bundleSha256=${bundle.bundleSha256}`);

  process.exit(bundle.overallStatus === "PASS" ? 0 : 1);
}

main();
