/**
 * Standalone verification & head-to-head benchmark CLI for aethel.tetrix-fabric/1.
 *
 * Usage:
 *   npx tsx scripts/check-sierpinski-tetrix-fabric.ts
 *   npx tsx scripts/check-sierpinski-tetrix-fabric.ts --json
 *
 * Exits 0 only when every gate PASSes.
 */
import {
  ALL_TETRIX_REGIMES,
  TETRIX_FABRIC_BOUNDARY_STATEMENT,
  buildTetrixCertificationBundle,
} from "../src/lib/sierpinski-tetrix";

function main(): void {
  const bundle = buildTetrixCertificationBundle();
  if (process.argv.includes("--json")) {
    process.stdout.write(JSON.stringify(bundle, null, 2) + "\n");
    process.exit(bundle.overallStatus === "PASS" ? 0 : 1);
  }
  console.log("=== aethel.tetrix-fabric/1 — Recursive Sierpinski Tetrix Compute Fabric Check ===");
  console.log(`Contract: ${bundle.contractVersion} | Status: ${bundle.componentStatus}`);
  console.log(`Boundary: ${TETRIX_FABRIC_BOUNDARY_STATEMENT}`);
  console.log("");
  console.log("--- Topologies ---");
  console.log("  architecture    | d | chips | hubs | links | maxChipDeg | avgChipDeg | diameter | avgHops | bisection | reduceDepth");
  for (const t of bundle.topologies) {
    console.log(
      `  ${t.architecture.padEnd(15)} | ${t.depth} | ${String(t.chipCount).padStart(5)} | ${String(t.hubCount).padStart(4)} | ${String(t.linkCount).padStart(5)} | ${String(t.maxChipDegree).padStart(10)} | ${t.averageChipDegree.toFixed(4).padStart(10)} | ${String(t.diameterHops).padStart(8)} | ${t.averageHopDistance.toFixed(3).padStart(7)} | ${String(t.bisectionCutWidth).padStart(9)} | ${t.reductionDepthHops}`
    );
  }
  console.log("");
  console.log("--- 64-Point Head-to-Head Matrix ---");
  console.log("  regime     | eng | architecture    | d | chips | ver | maxCyc | sumCyc | disp | red | halo | haloCost | contend | hubCost | icLat | critPath | totCost | spd0x  | out/kCost");
  for (const regime of ALL_TETRIX_REGIMES) {
    for (const p of bundle.matrix.points.filter((x) => x.regime === regime)) {
      console.log(
        `  ${p.regime.padEnd(10)} | ${p.engine} | ${p.architecture.padEnd(15)} | ${p.depth} | ${String(p.chipCount).padStart(5)} | ${p.verified ? "OK " : "ERR"} | ${String(p.maxChipCycles).padStart(6)} | ${String(p.sumChipCycles).padStart(6)} | ${String(p.dispatchCostCycles).padStart(4)} | ${String(p.reductionCostCycles).padStart(3)} | ${String(p.haloMessages).padStart(4)} | ${String(p.haloTransferCostCycles).padStart(8)} | ${String(p.haloContentionCycles).padStart(7)} | ${String(p.hubOperatingCostCycles).padStart(7)} | ${String(p.interconnectLatencyCycles).padStart(5)} | ${String(p.criticalPathCycles).padStart(8)} | ${String(p.totalComputeCostCycles).padStart(7)} | ${p.speedupVsSingleChipCriticalPath.toFixed(2).padStart(5)}x | ${p.verifiedOutcomesPerKCostCycle.toFixed(4).padStart(9)}`
      );
    }
  }
  console.log("");
  console.log("--- Crossover Analysis ---");
  for (const c of bundle.matrix.crossovers) console.log(`  ${c.note}`);
  console.log("");
  console.log("--- Workspace A Verified Selections ---");
  for (const s of bundle.matrix.workspaceASelectionsByCost) {
    console.log(`  [cost]    ${s.regime.padEnd(10)} -> ${s.selectedArchitecture} / ${s.selectedEngine} / d=${s.selectedDepth} (${s.selectedChipCount} chips) out/kCost=${s.selectedOutcomesPerKCostCycle} cost=${s.selectedTotalComputeCostCycles} crit=${s.selectedCriticalPathCycles}`);
  }
  for (const s of bundle.matrix.workspaceASelectionsByLatency) {
    console.log(`  [latency] ${s.regime.padEnd(10)} -> ${s.selectedArchitecture} / ${s.selectedEngine} / d=${s.selectedDepth} (${s.selectedChipCount} chips) crit=${s.selectedCriticalPathCycles} cost=${s.selectedTotalComputeCostCycles}`);
  }
  console.log("");
  console.log("--- Recursive Fault Isolation & Recovery ---");
  for (const f of bundle.faultProofs) {
    console.log(
      `  ${f.scenarioId}: ${f.architecture} d=${f.depth} (${f.chipCount} chips) ${f.engine}/${f.regime} ${f.faultMode} ${f.faultTarget} -> ${f.reassignedTo} | detected=${f.faultDetected} | localCell=${f.containedInLocalCell} | siblingChips=${f.siblingSubtreeCount} siblingsClean=${f.siblingSubtreesUncontaminated} | healthyClean=${f.healthyChipsUncontaminated} | bitExact=${f.recoveredBitExact} | hubFallback=${f.hubFallbackOverVertexBridges} | overhead=${f.recoveryOverheadCycles} cyc`
    );
  }
  console.log("");
  console.log(`--- Acceptance Gates (${bundle.passedGates}/${bundle.totalGates}) ---`);
  for (const g of bundle.gates) console.log(`  [${g.status}] ${g.gateId}: ${g.label} — ${g.detail}`);
  console.log("");
  console.log(`OVERALL: ${bundle.overallStatus} (${bundle.passedGates}/${bundle.totalGates}) | bundleSha256=${bundle.bundleSha256}`);
  process.exit(bundle.overallStatus === "PASS" ? 0 : 1);
}

main();
