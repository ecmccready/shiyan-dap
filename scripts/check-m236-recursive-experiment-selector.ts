/**
 * M236 verification suite (X1–X10): Recursive Experiment Selection.
 *
 *   X1:  Bayesian prior over the M233 Φ(x, z) feature map; M232/M194/fabric/M234 wiring
 *   X2:  Sherman–Morrison update exact vs direct precision inversion; PD + symmetric
 *   X3:  Strict trace & log-det monotonicity; informationGain == ½(logDet before − after)
 *   X4:  Net utility decomposition and deterministic learning cost model
 *   X5:  Bounded self() loop: no duplicates, positive utility, budget respected
 *   X6:  Active selection shrinks posterior uncertainty faster than sequential baseline
 *   X7:  Fail-closed stopping rules (budget, net utility, information, pool, max steps)
 *   X8:  Fail-closed invalid inputs (state, scale, topology, duplicates, options)
 *   X9:  Determinism and SHA-256 digest stability
 *   X10: Honesty envelope invariants on every payload
 */
import {
  DEFAULT_LEARNING_COST_MODEL,
  EXPERIMENT_SELECTION_CONTRACT,
  EXPERIMENT_SELECTION_HONESTY,
  M236_WORKLOAD_CATALOG,
  buildExperimentPool,
  compareActiveVsSequential,
  covarianceFromPrecision,
  covarianceHealth,
  createPriorPosterior,
  describeExperiment,
  experimentLearningCost,
  invertMatrix,
  logDeterminant,
  matrixTrace,
  maxAbsDifference,
  mutualInformationGain,
  observeExperiment,
  runExperimentSelectionLoop,
  runRecursiveExperimentSelection,
  scoreExperiment,
  shermanMorrisonUpdate,
  type ExperimentCandidate,
} from "../src/lib/multiscale-virtual-chip/recursive-experiment-selector";
import { FEATURE_DIMENSION, featureMap } from "../src/lib/multiscale-virtual-chip/residual-calibration";
import { STATE_AXES, selfOptimizeVirtualChip } from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { HONEST_BOUNDARIES, SCALE_TIERS, VALID_CPU_FAMILIES, hashOf } from "../src/lib/multiscale-virtual-chip/contract";
import { SUPPORTED_CHIP_COUNTS, getTetrahedralTopology } from "../src/lib/tetrahedral-fabric/topology";

interface GateResult {
  readonly id: string;
  readonly name: string;
  pass: boolean;
  detail: string;
}

const results: GateResult[] = [];

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function gate(id: string, name: string, fn: () => string): void {
  try {
    results.push({ id, name, pass: true, detail: fn() });
  } catch (error) {
    results.push({ id, name, pass: false, detail: error instanceof Error ? error.message : String(error) });
  }
}

function throws(fn: () => unknown, prefix: string): boolean {
  try {
    fn();
    return false;
  } catch (error) {
    return error instanceof Error && error.message.startsWith(prefix);
  }
}

const pool = buildExperimentPool(M236_WORKLOAD_CATALOG);

function phiOf(c: ExperimentCandidate): number[] {
  return featureMap({
    workloadId: c.workloadId,
    state: c.state,
    scale: c.scale,
    topology: c.topology,
    yMeasured: 0,
    provenance: "SIMULATION_SYNTHETIC_HARNESS",
    m194FamilyIndex: c.m194FamilyIndex ?? 0,
  });
}

gate("X1", "Bayesian prior + M232/M233/M234/M194/tetrahedral-fabric wiring", () => {
  const prior = createPriorPosterior();
  assert(prior.featureDimension === FEATURE_DIMENSION && FEATURE_DIMENSION === 21, "21-feature M233 map");
  assert(STATE_AXES.length === 11, "11D M232 workload state");
  assert(Math.abs(prior.trace - FEATURE_DIMENSION) < 1e-12, "prior Σ₀ = I / priorPrecision");
  assert(Math.abs(prior.logDet) < 1e-9, "prior log det = 0");
  assert(pool.length === M236_WORKLOAD_CATALOG.length * 12, "pool = workloads × 12 scale×topology candidates");
  assert(SCALE_TIERS.length === 3 && SUPPORTED_CHIP_COUNTS.length === 4, "M194 tiers and fabric chip counts");
  const scales = new Set(pool.map((c) => c.scale + "/K" + c.topology));
  assert(scales.size === 12, "12 distinct scale×topology candidates");
  for (const c of pool) {
    const d = describeExperiment(c);
    assert(d.phi.length === FEATURE_DIMENSION, "feature dimension");
    assert(maxAbsDifference([d.phi], [phiOf(c)]) === 0, "φ equals M233 featureMap");
    assert(d.fabricTopologySha256 === getTetrahedralTopology(c.topology).topologySha256, "fabric topology seal");
    assert(Number.isFinite(d.unifiedJ) && Number.isFinite(d.warpedWeightedDiameter), "M232 J and M234 warped diameter finite");
    assert(Number.isFinite(d.m194ModeledInterconnectOverheadRatio), "M194 interconnect feature");
  }
  assert(VALID_CPU_FAMILIES.length > 0, "M194 CPU families available");
  const rep = selfOptimizeVirtualChip(M236_WORKLOAD_CATALOG[0].state, 1);
  assert(rep.substrate === "SIMULATION_ONLY", "M232 self() simulation-only");
  return "pool " + pool.length + "; features " + FEATURE_DIMENSION + "; prior trace " + prior.trace.toFixed(6);
});

gate("X2", "Sherman–Morrison exact vs direct precision inversion", () => {
  let posterior = createPriorPosterior();
  let worst = 0;
  for (let i = 0; i < 24; i += 1) {
    const c = pool[(i * 7) % pool.length];
    posterior = observeExperiment(posterior, c.experimentId, phiOf(c));
    const direct = covarianceFromPrecision(posterior);
    worst = Math.max(worst, maxAbsDifference(posterior.covariance, direct));
    const health = covarianceHealth(posterior.covariance);
    assert(health.symmetric && health.positiveDefinite, "posterior symmetric PD at step " + (i + 1));
  }
  assert(worst < 1e-9, "Sherman–Morrison matches inversion: max diff " + worst);
  // Stand-alone update equals incremental posterior.
  const single = shermanMorrisonUpdate(createPriorPosterior().covariance, phiOf(pool[0]), 0.1);
  const viaObserve = observeExperiment(createPriorPosterior(), pool[0].experimentId, phiOf(pool[0]));
  assert(maxAbsDifference(single, viaObserve.covariance) < 1e-15, "standalone update matches observe");
  const inv = invertMatrix([[4, 1], [1, 3]]);
  assert(Math.abs(inv[0][0] - 3 / 11) < 1e-12, "inversion sanity");
  return "24 updates; max |Σ_SM − Λ⁻¹| = " + worst.toExponential(3);
});

gate("X3", "Strict trace/log-det monotonicity + information gain identity", () => {
  let posterior = createPriorPosterior();
  let worstIdentity = 0;
  let minTraceDrop = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 30; i += 1) {
    const c = pool[(i * 5 + 3) % pool.length];
    if (posterior.observedExperimentIds.includes(c.experimentId)) continue;
    const before = posterior;
    const ig = mutualInformationGain(before.covariance, phiOf(c), before.sigmaNoise);
    posterior = observeExperiment(before, c.experimentId, phiOf(c));
    assert(posterior.trace < before.trace, "trace strictly decreases at " + c.experimentId);
    assert(posterior.logDet < before.logDet, "log det strictly decreases at " + c.experimentId);
    assert(Math.abs(posterior.logDet - logDeterminant(posterior.covariance)) < 1e-12, "log det consistent");
    assert(Math.abs(posterior.trace - matrixTrace(posterior.covariance)) < 1e-15, "trace consistent");
    worstIdentity = Math.max(worstIdentity, Math.abs(ig - 0.5 * (before.logDet - posterior.logDet)));
    minTraceDrop = Math.min(minTraceDrop, before.trace - posterior.trace);
  }
  assert(worstIdentity < 1e-9, "informationGain == ½ ΔlogDet: " + worstIdentity);
  return "identity max error " + worstIdentity.toExponential(3) + "; min trace drop " + minTraceDrop.toExponential(3);
});

gate("X4", "Net utility decomposition + deterministic learning cost", () => {
  const prior = createPriorPosterior();
  const d = describeExperiment(pool[5]);
  const s = scoreExperiment(prior, d, 2, 0.05);
  assert(Math.abs(s.netUtility - (s.optimizationGain + 0.05 * s.informationGain - s.learningCost)) < 1e-15, "net utility formula");
  assert(s.optimizationGain >= 0 && s.informationGain > 0 && s.learningCost > 0, "component signs");
  const k1 = pool.find((c) => c.scale === "CELL" && c.topology === 1);
  const k8 = pool.find((c) => c.scale === "GLOBAL" && c.topology === 8);
  if (k1 === undefined || k8 === undefined) throw new Error("cost fixtures");
  assert(experimentLearningCost(k8) > experimentLearningCost(k1), "cost grows with chips and scale tier");
  assert(experimentLearningCost(k1) === experimentLearningCost(k1, DEFAULT_LEARNING_COST_MODEL), "deterministic cost");
  const hi = experimentLearningCost(k1, { ...DEFAULT_LEARNING_COST_MODEL, verificationFloor: 1, verificationWeight: 1 });
  assert(hi > experimentLearningCost(k1), "verification floor raises cost");
  return "K1/CELL cost " + experimentLearningCost(k1).toFixed(6) + "; K8/GLOBAL cost " + experimentLearningCost(k8).toFixed(6);
});

const active = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 16 });

gate("X5", "Bounded self() loop: no duplicates, positive utility, budget respected", () => {
  assert(active.acceptedCount === 16 && active.stopReason === "MAX_STEPS_REACHED", "runs to step bound");
  assert(active.noDuplicateSelections, "no duplicate selections");
  assert(active.strictMonotonicity, "strict monotonicity on every accepted experiment");
  let spent = 0;
  for (let i = 0; i < active.steps.length; i += 1) {
    const s = active.steps[i];
    assert(s.step === i + 1, "step index");
    assert(s.netUtility > 0, "positive net utility " + s.experimentId);
    assert(s.incumbentJAfter <= s.incumbentJBefore, "incumbent J never regresses");
    assert(s.traceAfter < s.traceBefore && s.logDetAfter < s.logDetBefore, "posterior shrinks");
    assert(s.covariancePositiveDefinite && s.covarianceSymmetric, "posterior PD + symmetric");
    assert(Math.abs(s.informationGain - s.logDetInformationGain) < 1e-9, "info gain identity in loop");
    spent += s.learningCost;
  }
  assert(Math.abs(spent - active.totalLearningCost) < 1e-12 && spent <= active.options.maxTotalLearningCost, "budget respected");
  assert(active.incumbentSource === "M232_SELF_OPTIMIZER", "incumbent from M232");
  return "16 steps; cumulative info " + active.cumulativeInfoGain.toFixed(4) + " nats; cost " + spent.toFixed(5) +
    "; J " + active.initialIncumbentJ.toFixed(6) + " → " + active.finalIncumbentJ.toFixed(6);
});

gate("X6", "Active selection beats sequential baseline on uncertainty shrinkage", () => {
  const lines: string[] = [];
  for (const maxSteps of [4, 8, 12, 16, 24]) {
    const c = compareActiveVsSequential(pool, { maxSteps });
    assert(c.baseline.acceptedCount === c.active.acceptedCount, "equal experiment count at " + maxSteps);
    assert(c.activeShrinksUncertaintyFaster, "active faster at " + maxSteps);
    assert(c.activeCumulativeInfoGain > c.baselineCumulativeInfoGain, "cumulative info gain advantage");
    assert(c.activeTraceReductionRatio > c.baselineTraceReductionRatio, "trace reduction advantage");
    lines.push(maxSteps + ":" + c.activeCumulativeInfoGain.toFixed(3) + ">" + c.baselineCumulativeInfoGain.toFixed(3));
  }
  const c16 = compareActiveVsSequential(pool, { maxSteps: 16 });
  return "info gain active>baseline " + lines.join(" ") + "; trace ratio " +
    c16.activeTraceReductionRatio.toFixed(4) + ">" + c16.baselineTraceReductionRatio.toFixed(4);
});

gate("X7", "Fail-closed stopping rules", () => {
  const budget = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 64, maxTotalLearningCost: 0.02 });
  assert(budget.stopReason === "BUDGET_EXHAUSTED", "budget stop: " + budget.stopReason);
  assert(budget.totalLearningCost <= 0.02, "budget never exceeded");
  const zeroBudget = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxTotalLearningCost: 0 });
  assert(zeroBudget.stopReason === "BUDGET_EXHAUSTED" && zeroBudget.acceptedCount === 0, "zero budget accepts nothing");
  const utility = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 64, minNetUtilityThreshold: 5 });
  assert(utility.stopReason === "NET_UTILITY_NON_POSITIVE" && utility.acceptedCount === 0, "net utility stop");
  const costly = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", {
    maxSteps: 64,
    maxTotalLearningCost: 1e6,
    learningCostModel: { ...DEFAULT_LEARNING_COST_MODEL, baseCost: 100 },
  });
  assert(costly.stopReason === "NET_UTILITY_NON_POSITIVE" && costly.acceptedCount === 0, "prohibitive cost accepts nothing");
  const info = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 64, minInfoGainThreshold: 1e6 });
  assert(info.stopReason === "INFORMATION_EXHAUSTED" && info.acceptedCount === 0, "information stop");
  const exhausted = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 500, maxTotalLearningCost: 100 });
  assert(exhausted.stopReason === "NET_UTILITY_NON_POSITIVE" || exhausted.stopReason === "CANDIDATE_POOL_EXHAUSTED", "natural halt");
  const full = runExperimentSelectionLoop(pool, "SEQUENTIAL_BASELINE", {
    maxSteps: 500,
    maxTotalLearningCost: 100,
    informationWeight: 1000,
  });
  assert(full.stopReason === "CANDIDATE_POOL_EXHAUSTED" && full.acceptedCount === pool.length, "pool exhausted: " + full.stopReason);
  assert(full.noDuplicateSelections, "baseline no duplicates");
  const steps0 = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: 0 });
  assert(steps0.stopReason === "MAX_STEPS_REACHED" && steps0.acceptedCount === 0, "max steps 0");
  const seqBudget = runExperimentSelectionLoop(pool, "SEQUENTIAL_BASELINE", { maxTotalLearningCost: 0.01 });
  assert(seqBudget.stopReason === "BUDGET_EXHAUSTED", "baseline budget stop");
  return "budget→" + budget.stopReason + "(" + budget.acceptedCount + "); utility→" + utility.stopReason +
    "; info→" + info.stopReason + "; pool→" + full.stopReason + "; natural→" + exhausted.stopReason + "(" + exhausted.acceptedCount + ")";
});

gate("X8", "Fail-closed invalid inputs", () => {
  const c0 = pool[0];
  assert(throws(() => buildExperimentPool([{ workloadId: "bad", state: { ...c0.state, parallelism: 1.5 } }]), "INVALID_WORKLOAD_STATE"), "state out of range");
  assert(throws(() => buildExperimentPool([{ workloadId: "nan", state: { ...c0.state, sparsity: Number.NaN } }]), "INVALID_WORKLOAD_STATE"), "NaN state");
  assert(throws(() => buildExperimentPool([{ workloadId: "d", state: c0.state }, { workloadId: "d", state: c0.state }]), "DUPLICATE_WORKLOAD_ID"), "duplicate workload");
  assert(throws(() => runExperimentSelectionLoop([], "ACTIVE_NET_UTILITY"), "EMPTY_CANDIDATE_POOL"), "empty pool");
  assert(throws(() => runExperimentSelectionLoop([c0, { ...c0 }], "ACTIVE_NET_UTILITY"), "DUPLICATE_EXPERIMENT_ID"), "duplicate experiment id");
  assert(throws(() => runExperimentSelectionLoop([{ ...c0, scale: "PLANET" as ExperimentCandidate["scale"] }], "ACTIVE_NET_UTILITY"), "INVALID_CHIP_SCALE"), "bad scale");
  assert(throws(() => runExperimentSelectionLoop([{ ...c0, topology: 3 as ExperimentCandidate["topology"] }], "ACTIVE_NET_UTILITY"), "INVALID_TETRAHEDRAL_TOPOLOGY"), "bad topology");
  assert(throws(() => runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxSteps: -1 }), "INVALID_MAX_STEPS"), "bad maxSteps");
  assert(throws(() => runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { maxTotalLearningCost: -1 }), "INVALID_LEARNING_COST_BUDGET"), "bad budget");
  assert(throws(() => runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", { informationWeight: -1 }), "INVALID_INFORMATION_WEIGHT"), "bad weight");
  assert(throws(() => createPriorPosterior({ priorPrecision: 0, sigmaNoise: 0.1 }), "INVALID_PRIOR_PRECISION"), "bad prior");
  assert(throws(() => createPriorPosterior({ priorPrecision: 1, sigmaNoise: 0 }), "INVALID_SIGMA_NOISE"), "bad noise");
  const p = observeExperiment(createPriorPosterior(), c0.experimentId, phiOf(c0));
  assert(throws(() => observeExperiment(p, c0.experimentId, phiOf(c0)), "DUPLICATE_EXPERIMENT_ID"), "posterior duplicate observation");
  assert(throws(() => observeExperiment(p, "short", [1, 2]), "INVALID_FEATURE_DIMENSION"), "bad feature length");
  return "14 invalid-input cases rejected fail-closed";
});

gate("X9", "Determinism and SHA-256 digest stability", () => {
  const a = runRecursiveExperimentSelection();
  const b = runRecursiveExperimentSelection();
  assert(a.reportSha256 === b.reportSha256, "engine digest stable");
  assert(JSON.stringify(a) === JSON.stringify(b), "engine output identical");
  const { reportSha256, ...core } = a;
  assert(hashOf(core) === reportSha256, "engine digest recomputes");
  const { reportSha256: rSha, ...rCore } = a.comparison.active;
  assert(hashOf(rCore) === rSha, "loop digest recomputes");
  const { comparisonSha256, ...cCore } = a.comparison;
  assert(hashOf(cCore) === comparisonSha256, "comparison digest recomputes");
  assert(/^[0-9a-f]{64}$/.test(reportSha256), "sha256 hex");
  const other = runRecursiveExperimentSelection({ maxSteps: 8 });
  assert(other.reportSha256 !== reportSha256, "different options change digest");
  return "report " + reportSha256.slice(0, 16) + "…; active loop " + rSha.slice(0, 16) + "…";
});

gate("X10", "Honesty envelope invariants on every payload", () => {
  const a = runRecursiveExperimentSelection();
  const payloads = [a.honesty, a.comparison.honesty, a.comparison.active.honesty, a.comparison.baseline.honesty, EXPERIMENT_SELECTION_HONESTY, createPriorPosterior().honesty];
  for (const h of payloads) {
    assert(h.substrateMode === "SIMULATION_ONLY" && h.evidenceOnly === true, "simulation-only evidence");
    assert(h.cpuSoleLiveCustomerSubstrate === true, "CPU sole live");
    assert(h.measuredHardwareAdvantageClaimed === false && h.measuredHardwareAdvantageEstablished === false, "no hardware advantage claim");
    assert(h.physicalChipStatus === "NOT_ESTABLISHED", "physical chip not established");
    assert(h.physicalBoardStatus === "needs real board", "physical board");
    assert(h.acquisitionGate === "LOCKED (0 of 5)" && h.acquisitionGate === HONEST_BOUNDARIES.acquisitionGate, "acquisition gate locked");
    assert(h.gpuTpu === "NOT_AVAILABLE" && h.scp4d === "STUB_ONLY", "GPU/TPU and 4D-SCP boundaries");
  }
  assert(a.contract === EXPERIMENT_SELECTION_CONTRACT, "contract identity");
  assert(a.workloadStateDimension === 11 && a.scaleTopologyCandidates === 12, "11D × 12 candidates");
  return "honesty envelope verified on " + payloads.length + " payloads; competence " + a.competenceLevel;
});

let failed = 0;
for (const r of results) {
  if (!r.pass) failed += 1;
  console.log((r.pass ? "PASS" : "FAIL") + " " + r.id + " " + r.name + " — " + r.detail);
}
console.log(
  "M236 " + (failed === 0 ? "PASS" : "FAIL") + ": " + (results.length - failed) + "/" + results.length +
    " gates; SIMULATION_ONLY; posterior-model experiment selection only; no measured hardware advantage claimed.",
);
if (failed > 0) process.exit(1);
