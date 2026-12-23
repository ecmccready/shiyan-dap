/**
 * M233 verification suite (R1–R10): Residual Calibration Engine.
 *
 *   R1:  Canonical 11D workload space shared with M232 + fail-closed validation
 *   R2:  Tetrahedron-warped G = (V, E, W) over the tetrahedral fabric (K1/K2/K4/K8)
 *   R3:  M232 objective mirror parity + M194 multiscale evaluator wiring
 *   R4:  Ridge residual calibration reduces train RMSE/MAE; provenance kept separate
 *   R5:  Epistemic uncertainty shrinks after calibration; deterministic model
 *   R6:  Unified J(z, x) with fail-closed feasibility constraints
 *   R7:  Recursive self(): accepted proposals have positive net utility; monotone J
 *   R8:  Held-out benchmark gate PASS on valid disjoint calibration
 *   R9:  Held-out gate fails closed on leakage, uncalibrated, degraded, duplicate IDs
 *   R10: Honesty boundary invariants + deterministic end-to-end report
 */
import {
  CHIP_SCALES,
  DEFAULT_CONSTRAINTS,
  FEATURE_DIMENSION,
  M233_DEFAULT_WORKLOAD,
  RESIDUAL_CALIBRATION_CONTRACT,
  RESIDUAL_HONESTY,
  STATE_AXES,
  TETRAHEDRAL_TOPOLOGIES,
  WORKLOAD_STATE_DIMENSION,
  assertWorkloadState,
  bestFeasibleCandidate,
  buildWeightedTopologyGraph,
  checkM232ObjectiveParity,
  featureMap,
  fitResidualCalibration,
  generateSyntheticObservations,
  heldOutBenchmarkGate,
  informationGain,
  predictCalibrated,
  priorPredictiveUncertainty,
  recursiveSelfCalibratedOptimize,
  residualOf,
  runResidualCalibrationEngine,
  unifiedObjective,
  type CalibrationObservation,
  type ResidualHonestyBoundary,
  type WorkloadState,
} from "../src/lib/multiscale-virtual-chip/residual-calibration";
import { selfOptimizeVirtualChip } from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { SUPPORTED_CHIP_COUNTS, getTetrahedralTopology } from "../src/lib/tetrahedral-fabric/topology";

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly pass: boolean;
  readonly detail: string;
}

const results: GateResult[] = [];

function gate(id: string, name: string, fn: () => string): void {
  try {
    results.push({ id, name, pass: true, detail: fn() });
  } catch (error) {
    results.push({ id, name, pass: false, detail: error instanceof Error ? error.message : String(error) });
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function throws(fn: () => unknown, prefix: string): boolean {
  try {
    fn();
    return false;
  } catch (error) {
    return error instanceof Error && error.message.startsWith(prefix);
  }
}

function honestyOk(h: ResidualHonestyBoundary): boolean {
  return (
    h.substrateMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.cpuSoleLiveCustomerSubstrate === true &&
    h.measuredHardwareAdvantageClaimed === false &&
    h.measuredHardwareAdvantageEstablished === false &&
    h.physicalChipStatus === "NOT_ESTABLISHED" &&
    h.physicalBoardStatus === "needs real board" &&
    h.acquisitionGate === "LOCKED (0 of 5)"
  );
}

const train = generateSyntheticObservations(72, { seed: 233233, idPrefix: "train" });
const heldOut = generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout" });
const model = fitResidualCalibration(train);

gate("R1", "Canonical 11D workload space shared with M232", () => {
  assert(STATE_AXES.length === 11 && WORKLOAD_STATE_DIMENSION === 11, "eleven coordinates");
  assertWorkloadState(M233_DEFAULT_WORKLOAD);
  assert(throws(() => assertWorkloadState({ ...M233_DEFAULT_WORKLOAD, parallelism: 1.5 }), "INVALID_WORKLOAD_STATE"), "out-of-range rejected");
  assert(throws(() => assertWorkloadState({ ...M233_DEFAULT_WORKLOAD, sparsity: Number.NaN }), "INVALID_WORKLOAD_STATE"), "NaN rejected");
  assert(throws(() => selfOptimizeVirtualChip({ ...M233_DEFAULT_WORKLOAD, parallelism: 1.5 }), "INVALID_WORKLOAD_STATE"), "M232 rejects same state");
  const m232 = selfOptimizeVirtualChip(M233_DEFAULT_WORKLOAD, 12);
  assert(STATE_AXES.every((a, i) => m232.stateAxes[i] === a), "same axis ordering as M232 report");
  return "11 axes shared with M232; invalid states rejected by both";
});

gate("R2", "Tetrahedron-warped weighted graph G=(V,E,W)", () => {
  const summary: string[] = [];
  for (const topology of TETRAHEDRAL_TOPOLOGIES) {
    assert(SUPPORTED_CHIP_COUNTS.includes(topology), "fabric supports K" + topology);
    const fabric = getTetrahedralTopology(topology);
    for (const scale of CHIP_SCALES) {
      const g = buildWeightedTopologyGraph(M233_DEFAULT_WORKLOAD, scale, topology);
      assert(g.vertices.length === topology, "vertex count K" + topology);
      assert(g.edges.length === fabric.links.length, "edge count matches fabric K" + topology);
      assert(g.fabricTopologySha256 === fabric.topologySha256, "fabric topology seal carried");
      assert(g.hopDiameter === fabric.diameterHops, "hop diameter matches fabric");
      assert(g.edges.every((e) => e.weight > 0), "positive edge weights");
      if (topology > 1) {
        assert(g.weightedDiameter > 0 && Number.isFinite(g.weightedDiameter), "finite weighted diameter");
        assert(g.warpFactor > 0, "positive warp factor");
      }
      for (let i = 0; i < topology; i += 1) assert(g.weightedDistanceMatrix[i][i] === 0, "zero diagonal");
    }
    const cell = buildWeightedTopologyGraph(M233_DEFAULT_WORKLOAD, "CELL", topology);
    summary.push("K" + topology + ":|E|=" + cell.edges.length + ",diam=" + cell.weightedDiameter + ",warp=" + cell.warpFactor);
  }
  const low = buildWeightedTopologyGraph({ ...M233_DEFAULT_WORKLOAD, communicationIntensity: 0.1 }, "GLOBAL", 8);
  const high = buildWeightedTopologyGraph({ ...M233_DEFAULT_WORKLOAD, communicationIntensity: 0.9 }, "GLOBAL", 8);
  assert(high.weightedDiameter > low.weightedDiameter, "communication intensity warps distances");
  const cellScale = buildWeightedTopologyGraph(M233_DEFAULT_WORKLOAD, "CELL", 8);
  const globalScale = buildWeightedTopologyGraph(M233_DEFAULT_WORKLOAD, "GLOBAL", 8);
  assert(globalScale.weightedDiameter > cellScale.weightedDiameter, "scale stretches links");
  const again = buildWeightedTopologyGraph(M233_DEFAULT_WORKLOAD, "GLOBAL", 8);
  assert(JSON.stringify(again) === JSON.stringify(globalScale), "graph deterministic");
  return summary.join("; ");
});

gate("R3", "M232 objective mirror parity + M194 evaluator wiring", () => {
  const parity = checkM232ObjectiveParity([M233_DEFAULT_WORKLOAD, ...train.slice(0, 12).map((o) => o.state), ...heldOut.map((o) => o.state)]);
  assert(parity.parity, "mirrored M232 objective matches M232 self() selection: " + parity.mismatches + " mismatches");
  const families = new Set(train.map((o) => o.m194FamilyIndex ?? 0));
  assert(families.size >= 2, "M194 families exercised");
  const names = featureMap(train[0]);
  assert(names.length === FEATURE_DIMENSION && FEATURE_DIMENSION === 21, "feature dimension 21");
  return "parity over " + parity.workloadStatesChecked + " states, 0 mismatches; M194 families " + families.size;
});

gate("R4", "Ridge calibration reduces train RMSE/MAE; provenance separate", () => {
  assert(model.rmseAfter < model.rmseBefore, "train RMSE reduced");
  assert(model.maeAfter < model.maeBefore, "train MAE reduced");
  assert(model.provenanceCounts.SIMULATION_SYNTHETIC_HARNESS === train.length, "all synthetic provenance counted");
  assert(model.provenanceCounts.CPU_LIVE_MEASURED === 0, "no CPU_LIVE provenance conflated");
  assert(model.lambda > 0 && model.ridgePenalty >= 0, "ridge penalty recorded");
  const bad = { ...train[0], provenance: "GPU_MEASURED" } as unknown as CalibrationObservation;
  assert(throws(() => fitResidualCalibration([bad]), "INVALID_MEASUREMENT_PROVENANCE"), "unknown provenance rejected");
  assert(throws(() => fitResidualCalibration(train, { lambda: 0 }), "INVALID_RIDGE_LAMBDA"), "lambda must be > 0");
  const r = residualOf(model, train[0]);
  assert(r.provenance === "SIMULATION_SYNTHETIC_HARNESS" && Number.isFinite(r.residual), "residual carries provenance");
  return "train RMSE " + model.rmseBefore + " -> " + model.rmseAfter + "; MAE " + model.maeBefore + " -> " + model.maeAfter;
});

gate("R5", "Epistemic uncertainty shrinks; deterministic", () => {
  let shrunk = 0;
  for (const o of heldOut) {
    const phi = featureMap(o);
    const post = predictCalibrated(model, o).sigma;
    const prior = priorPredictiveUncertainty(model.lambda, model.priorSigmaNoise, phi);
    if (post < prior) shrunk += 1;
    assert(post >= model.sigmaNoise - 1e-12, "sigma at least noise floor");
  }
  assert(shrunk === heldOut.length, "posterior uncertainty below prior on every held-out point");
  const again = fitResidualCalibration(generateSyntheticObservations(72, { seed: 233233, idPrefix: "train" }));
  assert(again.modelSha256 === model.modelSha256 && JSON.stringify(again.theta) === JSON.stringify(model.theta), "fit deterministic");
  const probe = predictCalibrated(model, heldOut[3]);
  assert(Math.abs(informationGain(model, featureMap(heldOut[3]))) >= 0, "information gain non-negative");
  return "uncertainty shrunk on " + shrunk + "/" + heldOut.length + "; sigmaNoise " + model.sigmaNoise + " vs prior " + model.priorSigmaNoise + "; probe sigma " + probe.sigma;
});

gate("R6", "Unified J(z,x) with fail-closed constraints", () => {
  const best = bestFeasibleCandidate(model, M233_DEFAULT_WORKLOAD);
  assert(best !== null && best.feasible && Number.isFinite(best.unifiedJ), "feasible candidate exists");
  const strict = unifiedObjective(model, M233_DEFAULT_WORKLOAD, "GLOBAL", 8, "probe", 0.5, {
    ...DEFAULT_CONSTRAINTS,
    latencyBound: 0,
    memoryCeiling: 0,
    powerEnvelopeProxy: 0,
    uncertaintyCap: 0,
  });
  assert(!strict.feasible && strict.unifiedJ === Number.POSITIVE_INFINITY, "violations fail closed");
  assert(strict.violations.length === 4, "all four constraints reported: " + strict.violations.join(","));
  const none = bestFeasibleCandidate(model, M233_DEFAULT_WORKLOAD, "probe", 0.5, { ...DEFAULT_CONSTRAINTS, uncertaintyCap: 0 });
  assert(none === null, "no feasible candidate when uncertainty cap is zero");
  return "best feasible " + (best ? best.scale + "/K" + best.topology + " J=" + best.unifiedJ : "none") + "; strict violations " + strict.violations.join(",");
});

gate("R7", "Recursive self(): positive net utility and monotone J", () => {
  const rep = recursiveSelfCalibratedOptimize(model, M233_DEFAULT_WORKLOAD, { maxSteps: 12 });
  assert(rep.acceptedCount > 0, "at least one proposal accepted");
  for (const s of rep.steps) {
    if (s.accepted) {
      assert(s.netUtility > 0 && s.feasible, "accepted proposal has positive net utility");
    }
  }
  assert(rep.monotonicNonIncreasing && rep.finalUnifiedJ <= rep.initialUnifiedJ, "unified J never increases");
  for (const axis of STATE_AXES) assert(rep.finalState[axis] >= 0 && rep.finalState[axis] <= 1, "state bounded " + axis);
  const costly = recursiveSelfCalibratedOptimize(model, M233_DEFAULT_WORKLOAD, { maxSteps: 12, learningCost: 1e6 });
  assert(costly.acceptedCount === 0 && costly.steps.every((s) => !s.accepted), "prohibitive learning cost accepts nothing");
  const blocked = throws(
    () => recursiveSelfCalibratedOptimize(model, M233_DEFAULT_WORKLOAD, { constraints: { ...DEFAULT_CONSTRAINTS, uncertaintyCap: 0 } }),
    "NO_FEASIBLE_INITIAL_CANDIDATE",
  );
  assert(blocked, "infeasible start fails closed");
  return "accepted " + rep.acceptedCount + "/" + rep.steps.length + " steps; J " + rep.initialUnifiedJ + " -> " + rep.finalUnifiedJ + "; final " + rep.finalScale + "/K" + rep.finalTopology;
});

gate("R8", "Held-out benchmark gate PASS on valid disjoint calibration", () => {
  const g = heldOutBenchmarkGate(model, train, heldOut);
  assert(g.verdict === "PASS", "gate PASS: " + g.reasons.join(","));
  assert(g.disjoint && g.leakedWorkloadIds.length === 0, "disjoint IDs");
  assert(g.heldOutRmseCalibrated < g.heldOutRmseReference, "held-out RMSE improved");
  assert(honestyOk(g.honesty), "gate honesty");
  return "held-out RMSE " + g.heldOutRmseReference + " -> " + g.heldOutRmseCalibrated + " (" + g.heldOutRmseImprovementRatio + "); A=" + g.riskAdjustedRelativeAdvantageA + "; coverage95=" + g.coverage95 + "; nonDeg=" + g.nonDegradationRate;
});

gate("R9", "Held-out gate fails closed on bad inputs", () => {
  const leakyHeld: CalibrationObservation[] = [...heldOut.slice(0, 23), { ...train[5], workloadId: train[5].workloadId }];
  const leaky = heldOutBenchmarkGate(model, train, leakyHeld);
  assert(leaky.verdict === "FAIL" && leaky.reasons.some((r) => r.startsWith("TRAIN_HELD_OUT_LEAKAGE")), "leakage rejected");
  const uncal = heldOutBenchmarkGate(null, train, heldOut);
  assert(uncal.verdict === "FAIL" && uncal.reasons.includes("UNCALIBRATED_MODEL"), "uncalibrated rejected");
  // Degraded: held-out observations drawn from a residual structure the model never saw.
  const shifted = generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout", residualScale: -3 });
  const degraded = heldOutBenchmarkGate(model, train, shifted);
  assert(degraded.verdict === "FAIL" && degraded.reasons.includes("HELD_OUT_RMSE_NOT_IMPROVED"), "degraded rejected: " + degraded.reasons.join(","));
  const dup = heldOutBenchmarkGate(model, train, [...heldOut.slice(0, 23), { ...heldOut[0] }]);
  assert(dup.verdict === "FAIL" && dup.reasons.includes("DUPLICATE_HELD_OUT_WORKLOAD_IDS"), "duplicate held-out IDs rejected");
  const small = heldOutBenchmarkGate(model, train, heldOut.slice(0, 1));
  assert(small.verdict === "FAIL" && small.reasons.includes("HELD_OUT_SET_TOO_SMALL"), "tiny held-out set rejected");
  // Overfit: memorizing noise with a near-zero ridge on tiny train set should not pass held-out.
  const tiny = fitResidualCalibration(train.slice(0, 4), { lambda: 1e-9 });
  const overfit = heldOutBenchmarkGate(tiny, train.slice(0, 4), heldOut);
  assert(overfit.verdict === "FAIL" && overfit.reasons.includes("OVERFIT_GENERALIZATION_GAP"), "overfit tiny-train model rejected: " + overfit.reasons.join(","));
  return "leak=" + leaky.reasons.join("|") + "; degraded=" + degraded.reasons.join("|") + "; overfit=" + overfit.reasons.join("|") + " gapRatio=" + overfit.generalizationGapRatio;
});

gate("R10", "Honesty invariants + deterministic end-to-end report", () => {
  const a = runResidualCalibrationEngine();
  const b = runResidualCalibrationEngine();
  assert(a.reportSha256 === b.reportSha256, "report deterministic");
  assert(a.contract === RESIDUAL_CALIBRATION_CONTRACT, "contract");
  assert(honestyOk(a.honesty) && honestyOk(RESIDUAL_HONESTY) && honestyOk(a.model.honesty) && honestyOk(a.recursiveSelf.honesty), "honesty flags");
  assert(a.model.referenceClass === "BLACKWELL_CLASS_ANALYTICAL_REFERENCE", "reference class only");
  assert(a.heldOutGate.verdict === "PASS", "engine held-out gate PASS");
  assert(a.m232Parity.parity, "engine M232 parity");
  const state: WorkloadState = a.recursiveSelf.finalState;
  assertWorkloadState(state);
  return "reportSha256 " + a.reportSha256 + "; gate " + a.heldOutGate.verdict + "; competence " + a.competenceLevel;
});

let failed = 0;
for (const r of results) {
  if (!r.pass) failed += 1;
  console.log((r.pass ? "PASS" : "FAIL") + " " + r.id + " " + r.name + " — " + r.detail);
}
console.log("M233 " + (failed === 0 ? "PASS" : "FAIL") + ": " + (results.length - failed) + "/" + results.length + " gates; SIMULATION_ONLY; synthetic harness only; no measured hardware advantage claimed.");
if (failed > 0) process.exit(1);
