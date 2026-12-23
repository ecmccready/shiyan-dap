/**
 * M237 verification suite (V1–V12): Independent Workload Validation.
 *
 *   V1:  Six independent workload families in the shared 11D M232 state space; deterministic suite
 *   V2:  Strict disjointness by workload ID and 11D coordinate signature; leakage rejected (DATA_LEAKAGE_DETECTED)
 *   V3:  Per-family RMSE reduction, risk-adjusted advantage A and non-degradation
 *   V4:  Aggregate risk-adjusted relative advantage A and cost-selection advantage A_J
 *   V5:  Worst-case tail stability (p10, minDelta, nonDegradationRate, maxCalibrationRegret)
 *   V6:  95% epistemic uncertainty coverage within calibration band; overconfidence rejected
 *   V7:  Provenance separation (SIMULATION_SYNTHETIC_HARNESS vs CPU_LIVE_MEASURED); mixed provenance rejected
 *   V8:  Fail-closed gate rejects uncalibrated, degraded, overfit, duplicate and empty inputs
 *   V9:  Wiring to M232, M233, M234, M194 and the tetrahedral fabric
 *   V10: Honesty envelope on every payload; no measured hardware advantage claimed
 *   V11: Deterministic SHA-256 report digest
 *   V12: Default gate verdict PASS with SIMULATION_ONLY competence stage
 */
import {
  COST_SELECTION_POLICY,
  DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS,
  INDEPENDENT_VALIDATION_CONTRACT,
  INDEPENDENT_VALIDATION_HONESTY,
  INDEPENDENT_WORKLOAD_FAMILIES,
  checkDisjointness,
  coordinateSignature,
  defaultTrainingObservations,
  generateIndependentValidationSuite,
  riskAdjustedAdvantage,
  runDefaultIndependentWorkloadValidation,
  runIndependentWorkloadValidation,
  tailStability,
  type IndependentValidationHonesty,
  type IndependentValidationRecord,
} from "../src/lib/multiscale-virtual-chip/independent-workload-validation";
import {
  STATE_AXES,
  WORKLOAD_STATE_DIMENSION,
  fitResidualCalibration,
  generateSyntheticObservations,
  type CalibrationObservation,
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

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(message);
}

function honestyOk(h: IndependentValidationHonesty): boolean {
  return (
    h.substrateMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.cpuSoleLiveCustomerSubstrate === true &&
    h.measuredHardwareAdvantageClaimed === false &&
    h.measuredHardwareAdvantageEstablished === false &&
    h.physicalChipStatus === "NOT_ESTABLISHED" &&
    h.physicalBoardStatus === "needs real board" &&
    h.acquisitionGate === "LOCKED (0 of 5)" &&
    h.gpuTpu === "NOT_AVAILABLE" &&
    h.scp4d === "STUB_ONLY"
  );
}

const base = runDefaultIndependentWorkloadValidation();

gate("V1", "Six independent families in the 11D M232 state space; deterministic suite", () => {
  assert(INDEPENDENT_WORKLOAD_FAMILIES.length === 6, "six families");
  assert(WORKLOAD_STATE_DIMENSION === 11 && STATE_AXES.length === 11, "11D state");
  const suite = generateIndependentValidationSuite();
  assert(suite.length === 36, "36 records");
  for (const f of INDEPENDENT_WORKLOAD_FAMILIES) {
    assert(suite.filter((r) => r.family === f).length === 6, "6 per family " + f);
  }
  for (const r of suite) {
    for (const axis of STATE_AXES) assert(r.state[axis] >= 0 && r.state[axis] <= 1, "state in [0,1]");
    assert(r.workloadId.startsWith("m237-indep-"), "independent id prefix");
  }
  const again = generateIndependentValidationSuite();
  assert(JSON.stringify(again) === JSON.stringify(suite), "suite deterministic");
  const candidates = new Set(suite.map((r) => r.scale + "/K" + r.topology));
  assert(candidates.size === 12, "suite covers all 12 scale x topology candidates");
  return "families=" + INDEPENDENT_WORKLOAD_FAMILIES.join(",") + "; records=" + suite.length + "; candidates=" + candidates.size;
});

gate("V2", "Disjointness by ID and coordinate signature; leakage rejected", () => {
  const d = base.report.disjointness;
  assert(d.disjoint && d.disjointById && d.disjointByCoordinateSignature, "default suite disjoint");
  // ID leakage: reuse a training workload ID.
  const idLeak: IndependentValidationRecord[] = base.heldOut.map((r, i) => (i === 0 ? { ...r, workloadId: base.train[0].workloadId } : r));
  const idReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: idLeak });
  assert(idReport.verdict === "FAIL" && idReport.reasons.some((x) => x.startsWith("DATA_LEAKAGE_DETECTED")), "ID leakage rejected");
  assert(idReport.disjointness.leakedWorkloadIds.includes(base.train[0].workloadId), "leaked ID reported");
  // Coordinate-signature leakage: different ID, identical 11D state as a training record.
  const sigLeak: IndependentValidationRecord[] = base.heldOut.map((r, i) =>
    i === 1 ? { ...r, workloadId: "m237-indep-renamed-copy", state: base.train[5].state } : r,
  );
  const sigReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: sigLeak });
  assert(sigReport.verdict === "FAIL" && sigReport.reasons.some((x) => x.startsWith("DATA_LEAKAGE_DETECTED")), "signature leakage rejected");
  assert(sigReport.disjointness.leakedWorkloadIds.length === 0, "signature leak is not an ID leak");
  assert(sigReport.disjointness.leakedCoordinateSignatures.includes(coordinateSignature(base.train[5].state)), "leaked signature reported");
  // Leakage against the model's own recorded training IDs even if train list is withheld.
  const modelLeak: IndependentValidationRecord[] = base.heldOut.map((r, i) => (i === 2 ? { ...r, workloadId: base.model.trainWorkloadIds[3] } : r));
  const modelReport = runIndependentWorkloadValidation({ model: base.model, train: [], heldOut: modelLeak });
  assert(modelReport.reasons.some((x) => x.startsWith("DATA_LEAKAGE_DETECTED")), "model train IDs checked");
  assert(idReport.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED", "leak cannot claim competence");
  return "idLeak=" + idReport.reasons.join("|") + "; sigLeak=" + sigReport.reasons.join("|");
});

gate("V3", "Per-family RMSE reduction, advantage A and non-degradation", () => {
  const parts: string[] = [];
  for (const f of base.report.families) {
    assert(f.count === 6, "family count " + f.family);
    assert(f.rmseReductionRatio >= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.minFamilyRmseReductionRatio, "family rmse reduction " + f.family);
    assert(f.rmseCalibrated < f.rmseReference, "calibrated rmse lower " + f.family);
    assert(f.riskAdjustedRelativeAdvantageA > 0.5, "family A " + f.family);
    assert(f.tail.nonDegradationRate >= 0.75, "family non-degradation " + f.family);
    parts.push(f.family + ":red=" + f.rmseReductionRatio.toFixed(4) + ",A=" + f.riskAdjustedRelativeAdvantageA.toFixed(4));
  }
  return parts.join("; ");
});

gate("V4", "Aggregate risk-adjusted advantage A and cost-selection advantage A_J", () => {
  const a = base.report.aggregate;
  assert(a.riskAdjustedRelativeAdvantageA >= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.minAggregateAdvantageA, "aggregate A");
  const deltas = base.report.records.map((r) => r.delta);
  assert(Math.abs(riskAdjustedAdvantage(deltas) - a.riskAdjustedRelativeAdvantageA) < 1e-6, "A formula consistent");
  for (const r of base.report.records) {
    assert(Math.abs(r.delta - (r.absResidualReference - r.absResidualCalibrated)) < 1e-9, "delta = |r_ref| - |r_cal|");
  }
  const cs = base.report.costSelection;
  assert(cs.candidateEvaluationCount === 36 * 12, "12 candidates per workload");
  assert(cs.riskAdjustedCostSelectionAdvantageAJ >= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.minCostSelectionAdvantageAJ, "A_J");
  assert(cs.selectionNonDegradationRate >= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.minSelectionNonDegradationRate, "selection non-degradation");
  assert(cs.policy === COST_SELECTION_POLICY, "policy label");
  return "A=" + a.riskAdjustedRelativeAdvantageA + "; rmse " + a.rmseReference + " -> " + a.rmseCalibrated +
    " (reduction " + a.rmseReductionRatio + "); A_J=" + cs.riskAdjustedCostSelectionAdvantageAJ +
    "; unifiedEstimateAdvantage=" + cs.riskAdjustedUnifiedEstimateAdvantage +
    "; selectionNonDegradation=" + cs.selectionNonDegradationRate +
    "; feasibleRestrictedMeanDelta=" + cs.meanFeasibleRestrictedSelectionDeltaJ;
});

gate("V5", "Worst-case tail stability", () => {
  const t = base.report.aggregate.tail;
  const deltas = base.report.records.map((r) => r.delta);
  const recomputed = tailStability(deltas);
  assert(JSON.stringify(recomputed) === JSON.stringify(t), "tail consistent");
  assert(t.p10Delta <= base.report.records.map((r) => r.delta).sort((x, y) => x - y)[Math.ceil(0.5 * deltas.length)], "p10 below median");
  assert(t.minDelta <= t.p10Delta, "min <= p10");
  assert(t.maxCalibrationRegret <= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.maxCalibrationRegret, "aggregate regret bound");
  for (const f of base.report.families) {
    assert(f.tail.maxCalibrationRegret <= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.maxCalibrationRegret, "family regret bound " + f.family);
  }
  assert(base.report.aggregate.worstFamilyByAdvantageA !== null, "worst family surfaced");
  // A single catastrophic family must not hide behind a good mean: corrupt one family only.
  const shifted: IndependentValidationRecord[] = base.heldOut.map((r) =>
    r.family === "MEMORY_BOUND_STREAMING" ? { ...r, yMeasured: r.yMeasured - 1.5 } : r,
  );
  const shiftedReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: shifted });
  assert(shiftedReport.verdict === "FAIL", "single degraded family fails gate");
  assert(shiftedReport.reasons.some((x) => x.endsWith(":MEMORY_BOUND_STREAMING")), "degraded family named");
  return "p10=" + t.p10Delta + "; minDelta=" + t.minDelta + "; nonDeg=" + t.nonDegradationRate + "; maxRegret=" + t.maxCalibrationRegret +
    "; worstFamily=" + base.report.aggregate.worstFamilyByAdvantageA + " A=" + base.report.aggregate.worstFamilyAdvantageA +
    "; singleFamilyDegraded=" + shiftedReport.reasons.join("|");
});

gate("V6", "95% epistemic coverage band; overconfidence rejected", () => {
  const cov = base.report.aggregate.coverage95;
  assert(cov >= DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS.minCoverage95 && cov <= 1, "coverage in band");
  // Overconfident model: shrink posterior uncertainty by fabricating tiny noise is not possible from outside;
  // instead inflate held-out noise so residuals exceed the 95% interval.
  const noisy = generateIndependentValidationSuite({ noiseSigma: 3 });
  const noisyReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: noisy });
  assert(noisyReport.verdict === "FAIL", "noisy held-out fails");
  assert(noisyReport.reasons.includes("UNCERTAINTY_COVERAGE_BELOW_BAND_OVERCONFIDENT"), "overconfidence detected: " + noisyReport.reasons.join("|"));
  return "coverage95=" + cov + "; noisyCoverage=" + noisyReport.aggregate.coverage95 + "; noisyReasons=" + noisyReport.reasons.join("|");
});

gate("V7", "Provenance separation and mixed-provenance rejection", () => {
  const ps = base.report.provenanceSeparation;
  assert(ps.simulationSyntheticHarness.count === 36 && ps.cpuLiveMeasured.count === 0, "synthetic partition");
  assert(ps.liveCpuValidationCount === 0 && !ps.mixedProvenance, "no live CPU validation");
  assert(base.report.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY", "simulation competence stage");
  const mixed: IndependentValidationRecord[] = base.heldOut.map((r, i) => (i % 2 === 0 ? { ...r, provenance: "CPU_LIVE_MEASURED" } : r));
  const mixedReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: mixed });
  assert(mixedReport.verdict === "FAIL" && mixedReport.reasons.includes("PROVENANCE_MIXED"), "mixed provenance rejected");
  assert(mixedReport.provenanceSeparation.simulationSyntheticHarness.count === 18 && mixedReport.provenanceSeparation.cpuLiveMeasured.count === 18, "partitions kept separate");
  assert(mixedReport.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED", "mixed cannot claim competence");
  const invalid = base.heldOut.map((r, i) => (i === 0 ? ({ ...r, provenance: "GPU_MEASURED" } as unknown as IndependentValidationRecord) : r));
  const invalidReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: invalid });
  assert(invalidReport.verdict === "FAIL" && invalidReport.reasons.includes("INVALID_PROVENANCE"), "invalid provenance rejected");
  // Declared CPU_LIVE_MEASURED held-out set (caller-declared provenance; synthetic values here only exercise the code path).
  const cpu: IndependentValidationRecord[] = base.heldOut.map((r) => ({ ...r, provenance: "CPU_LIVE_MEASURED" }));
  const cpuReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: cpu });
  assert(cpuReport.verdict === "PASS", "declared CPU_LIVE set passes when every gate passes: " + cpuReport.reasons.join("|"));
  assert(cpuReport.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATED_CPU_LIVE", "CPU_LIVE stage only when declared and passing");
  assert(cpuReport.provenanceSeparation.liveCpuValidationCount === 36, "live count recorded");
  assert(cpuReport.honesty.measuredHardwareAdvantageClaimed === false && cpuReport.honesty.physicalChipStatus === "NOT_ESTABLISHED", "CPU_LIVE stage still claims no hardware advantage");
  assert(cpuReport.honesty.physicalBoardStatus === "needs real board", "board note");
  return "mixed=" + mixedReport.reasons.join("|") + "; invalid=" + invalidReport.reasons.join("|") + "; declaredCpuStage=" + cpuReport.competenceStage;
});

gate("V8", "Fail-closed on uncalibrated, degraded, overfit, duplicate and empty inputs", () => {
  const nullReport = runIndependentWorkloadValidation({ model: null, train: base.train, heldOut: base.heldOut });
  assert(nullReport.verdict === "FAIL" && nullReport.reasons.includes("UNCALIBRATED_MODEL"), "null model rejected");
  const uncal = { ...base.model, calibrated: false };
  const uncalReport = runIndependentWorkloadValidation({ model: uncal, train: base.train, heldOut: base.heldOut });
  assert(uncalReport.verdict === "FAIL" && uncalReport.reasons.includes("UNCALIBRATED_MODEL"), "uncalibrated rejected");
  const inverted = generateIndependentValidationSuite({ residualScale: -1 });
  const invertedReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: inverted });
  assert(invertedReport.verdict === "FAIL", "degraded (sign-inverted residual) rejected");
  assert(invertedReport.reasons.some((x) => x.startsWith("FAMILY_RMSE_NOT_IMPROVED") || x.startsWith("FAMILY_DEGRADATION")), "degradation reason");
  const tinyTrain: CalibrationObservation[] = base.train.slice(0, 4);
  const overfitModel = fitResidualCalibration(tinyTrain, { lambda: 1e-9 });
  const overfitReport = runIndependentWorkloadValidation({ model: overfitModel, train: tinyTrain, heldOut: base.heldOut });
  assert(overfitReport.verdict === "FAIL" && overfitReport.reasons.includes("OVERFIT_GENERALIZATION_GAP"), "overfit rejected: " + overfitReport.reasons.join("|"));
  const dup: IndependentValidationRecord[] = [...base.heldOut, { ...base.heldOut[0] }];
  const dupReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: dup });
  assert(dupReport.verdict === "FAIL" && dupReport.reasons.includes("DUPLICATE_HELD_OUT_WORKLOAD_IDS"), "duplicates rejected");
  const emptyReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: [] });
  assert(emptyReport.verdict === "FAIL" && emptyReport.reasons.includes("EMPTY_HELD_OUT_SET"), "empty rejected");
  const missingFamily = base.heldOut.filter((r) => r.family !== "SPARSE_IRREGULAR_GRAPH");
  const missingReport = runIndependentWorkloadValidation({ model: base.model, train: base.train, heldOut: missingFamily });
  assert(missingReport.verdict === "FAIL" && missingReport.reasons.includes("FAMILY_MISSING:SPARSE_IRREGULAR_GRAPH"), "missing family rejected");
  for (const rep of [nullReport, uncalReport, invertedReport, dupReport, emptyReport, missingReport]) {
    assert(rep.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED", "failed gate claims no competence");
  }
  return "inverted=" + invertedReport.reasons.join("|") + "; overfitModelVerdict=" + overfitReport.verdict + " (" + overfitReport.reasons.join("|") +
    "); dup=" + dupReport.reasons.join("|") + "; missing=" + missingReport.reasons.join("|");
});

gate("V9", "Wiring to M232, M233, M234, M194 and tetrahedral fabric", () => {
  const c = base.report.connections;
  assert(c.m232Parity.parity && c.m232Parity.mismatches === 0, "M232 parity");
  assert(c.workloadStateDimension === 11 && c.stateAxes.length === 11, "M232 axes");
  assert(c.m233Contract === "aethel.residual-calibration-engine/1", "M233 contract");
  assert(c.m234Contract === "aethel.tetrahedral-topology-warping/1", "M234 contract");
  assert(c.scaleTiers.join(",") === "CELL,CLUSTER,GLOBAL", "M194 scale tiers");
  assert(c.supportedChipCounts.join(",") === SUPPORTED_CHIP_COUNTS.join(","), "fabric chip counts");
  assert(c.fabricVertexCounts.join(",") === SUPPORTED_CHIP_COUNTS.map((k) => getTetrahedralTopology(k).chipCount).join(","), "fabric topology");
  assert(c.m194ModeledRelativeScalingFactors.length === 3, "M194 evaluator");
  assert(/^[0-9a-f]{64}$/.test(c.warpedGraphSha256Sample), "M234 warped graph digest");
  const sel = selfOptimizeVirtualChip(base.heldOut[0].state, 1).selected;
  assert(c.m232SelfSelectionSample === sel.scale + "/K" + sel.topology, "M232 self() sample");
  const d = checkDisjointness(base.train, base.heldOut, base.model);
  assert(d.disjoint, "disjointness helper");
  const train2 = defaultTrainingObservations();
  assert(train2.length === 72 && generateSyntheticObservations(72, { seed: 233233, idPrefix: "train" }).length === 72, "M233 harness");
  return "m232Self=" + c.m232SelfSelectionSample + "; m233BestFeasible=" + c.m233BestFeasibleSample + "; m194Factors=" + c.m194ModeledRelativeScalingFactors.join(",");
});

gate("V10", "Honesty envelope on every payload", () => {
  assert(honestyOk(INDEPENDENT_VALIDATION_HONESTY) && honestyOk(base.report.honesty), "report honesty");
  for (const f of base.report.families) assert(honestyOk(f.honesty), "family honesty");
  assert(base.report.contract === INDEPENDENT_VALIDATION_CONTRACT && base.report.milestone === "M237", "contract");
  assert(base.report.advantageScope === "MODEL_CALIBRATION_AND_SELECTION_ACCURACY_ON_INDEPENDENT_HELD_OUT_WORKLOADS", "advantage scope");
  const text = JSON.stringify(base.report);
  assert(!/hardware advantage (achieved|established\":true)/i.test(text), "no hardware advantage claim");
  return "honesty ok; stage=" + base.report.competenceStage;
});

gate("V11", "Deterministic SHA-256 report digest", () => {
  const again = runDefaultIndependentWorkloadValidation();
  assert(again.report.reportSha256 === base.report.reportSha256, "digest deterministic");
  assert(/^[0-9a-f]{64}$/.test(base.report.reportSha256), "sha256 hex");
  const perturbed = runIndependentWorkloadValidation({
    model: base.model,
    train: base.train,
    heldOut: generateIndependentValidationSuite({ seed: 237238 }),
  });
  assert(perturbed.reportSha256 !== base.report.reportSha256, "digest changes with inputs");
  return "reportSha256=" + base.report.reportSha256;
});

gate("V12", "Default gate verdict PASS with SIMULATION_ONLY competence stage", () => {
  assert(base.report.verdict === "PASS", "default PASS: " + base.report.reasons.join("|"));
  assert(base.report.reasons.length === 0, "no reasons");
  assert(base.report.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY", "stage");
  assert(base.report.familyCount === 6 && base.report.heldOutRecordCount === 36, "counts");
  return "verdict=" + base.report.verdict + "; stage=" + base.report.competenceStage + "; model=" + base.report.modelSha256;
});

let failed = 0;
for (const r of results) {
  if (!r.pass) failed += 1;
  console.log((r.pass ? "PASS" : "FAIL") + " " + r.id + " " + r.name + " — " + r.detail);
}
console.log(
  "M237 " + (failed === 0 ? "PASS" : "FAIL") + ": " + (results.length - failed) + "/" + results.length +
    " gates; SIMULATION_ONLY; independent synthetic held-out suite; no measured hardware advantage claimed; physical board remains needs real board.",
);
if (failed > 0) process.exit(1);
