/**
 * M235 verification suite (Q1-Q10): Constrained Multi-Objective Pareto Optimizer.
 *
 *   Q1:  5-objective evaluation across all 12 scale x topology candidates + workload sweeps
 *   Q2:  M232 objective mirror parity, M194 evaluator wiring, tetrahedral-fabric wiring
 *   Q3:  Fail-closed feasibility constraints with machine-readable violation codes
 *   Q4:  Exact non-dominance invariant on the rank-1 front (brute-force re-check)
 *   Q5:  Every rank-(k+1) point is strictly dominated by some rank-k point
 *   Q6:  Non-bypassable verification floor + fail-closed FEASIBLE_FRONT_EMPTY
 *   Q7:  Crowding distance (NSGA-II) + deterministic knee-point + commercial scalarizer
 *   Q8:  Hypervolume proxy monotonicity when adding an improving point
 *   Q9:  Determinism (identical digests across repeated runs; sensitivity to input)
 *   Q10: Honesty envelope on every payload + sealed digest verification
 */
import {
  CANDIDATE_COUNT,
  CHIP_SCALES,
  DEFAULT_PARETO_CONSTRAINTS,
  HYPERVOLUME_NADIR,
  M235_DEFAULT_WORKLOAD,
  M235_SWEEP_WORKLOADS,
  OBJECTIVE_DIMENSION,
  PARETO_HONESTY,
  PARETO_OPTIMIZER_CONTRACT,
  TETRAHEDRAL_TOPOLOGIES,
  VERIFICATION_COVERAGE_HARD_FLOOR,
  VERIFICATION_OVERHEAD_FLOOR,
  checkM232ObjectiveParity,
  crowdingDistance,
  dominates,
  evaluateCandidateObjectives,
  evaluateCandidateSet,
  hypervolumeProxy,
  m232MirrorComponents,
  nonDominatedSort,
  optimizeParetoFront,
  selectKneePoint,
  sweepWorkloads,
  type DominancePoint,
  type MinimizationVector,
  type ParetoConstraintProfile,
} from "../src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer";
import { STATE_AXES, selfOptimizeVirtualChip, type WorkloadState } from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { CORE_VALUE_METRIC, HONEST_BOUNDARIES, SCALE_TIERS, hashOf } from "../src/lib/multiscale-virtual-chip/contract";
import { evaluateScaleModel, workloadStructure, defaultSizeFor } from "../src/lib/multiscale-virtual-chip/evaluator";
import { getTetrahedralTopology } from "../src/lib/tetrahedral-fabric/topology";

let passed = 0;
const failures: string[] = [];

function check(id: string, condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log("  PASS " + id + ": " + message);
  } else {
    failures.push(id + ": " + message);
    console.log("  FAIL " + id + ": " + message);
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

const LOOSE: ParetoConstraintProfile = {
  maxLatency: 100,
  maxEnergyProxy: 100,
  maxComputeCost: 100,
  minThroughput: 0,
  minVerificationCoverage: VERIFICATION_COVERAGE_HARD_FLOOR,
};

const IMPOSSIBLE: ParetoConstraintProfile = {
  maxLatency: 0.01,
  maxEnergyProxy: 0.01,
  maxComputeCost: 0.01,
  minThroughput: 100,
  minVerificationCoverage: 0.99,
};

const honestyKeys: readonly (keyof typeof PARETO_HONESTY)[] = [
  "substrateMode",
  "evidenceOnly",
  "cpuSoleLiveCustomerSubstrate",
  "measuredHardwareAdvantageClaimed",
  "physicalChipStatus",
  "physicalBoardStatus",
  "acquisitionGate",
];

function honestyOk(h: typeof PARETO_HONESTY): boolean {
  return (
    honestyKeys.every((k) => h[k] === PARETO_HONESTY[k]) &&
    h.substrateMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.cpuSoleLiveCustomerSubstrate === true &&
    h.measuredHardwareAdvantageClaimed === false &&
    h.physicalChipStatus === "NOT_ESTABLISHED" &&
    h.physicalBoardStatus === "needs real board" &&
    h.acquisitionGate === "LOCKED (0 of 5)"
  );
}

// Deterministic pseudo-random workload generator (LCG) for sweeps.
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function randomState(rng: () => number): WorkloadState {
  const out = {} as Record<(typeof STATE_AXES)[number], number>;
  for (const axis of STATE_AXES) out[axis] = Math.round(rng() * 1000) / 1000;
  return out;
}

console.log("M235 constrained multi-objective Pareto optimizer verification");

// Q1 ---------------------------------------------------------------------------
{
  let candidatesOk = true;
  let count = 0;
  for (const w of M235_SWEEP_WORKLOADS) {
    const set = evaluateCandidateSet(w.state, LOOSE);
    count += set.length;
    const ids = new Set(set.map((c) => c.candidateId));
    if (set.length !== 12 || ids.size !== 12) candidatesOk = false;
    for (const c of set) {
      const o = c.objectives;
      const vals = [o.latency, o.energyProxy, o.computeCost, o.throughput, o.inverseThroughput, o.verificationOverhead];
      if (!vals.every((v) => Number.isFinite(v) && v > 0)) candidatesOk = false;
      if (c.minimizationVector.length !== OBJECTIVE_DIMENSION) candidatesOk = false;
      if (Math.abs(o.inverseThroughput * o.throughput - 1) > 1e-8) candidatesOk = false;
      if (c.minimizationVector[3] !== o.inverseThroughput) candidatesOk = false;
      if (Math.abs(o.usefulOutcomePerCost - o.throughput / o.computeCost) > 1e-8) candidatesOk = false;
      if (o.verificationOverhead < VERIFICATION_OVERHEAD_FLOOR) candidatesOk = false;
      if (!honestyOk(c.honesty)) candidatesOk = false;
    }
  }
  check("Q1a", CANDIDATE_COUNT === 12 && count === 12 * M235_SWEEP_WORKLOADS.length, "12 scale x topology candidates evaluated for each of " + M235_SWEEP_WORKLOADS.length + " sweep workloads");
  check("Q1b", candidatesOk, "5 objectives finite/positive; inverseThroughput = 1/throughput; verification floor respected; honesty on each candidate");
  check("Q1c", STATE_AXES.length === 11, "eleven-dimensional M232 workload state");
  check(
    "Q1d",
    throws(() => optimizeParetoFront({ ...M235_DEFAULT_WORKLOAD, parallelism: 1.5 }), "INVALID_WORKLOAD_STATE") &&
      throws(() => optimizeParetoFront({ ...M235_DEFAULT_WORKLOAD, sparsity: Number.NaN }), "INVALID_WORKLOAD_STATE"),
    "out-of-domain workload states rejected (fail closed)",
  );
  const sweep = sweepWorkloads(M235_SWEEP_WORKLOADS);
  check("Q1e", sweep.entries.length === M235_SWEEP_WORKLOADS.length && sweep.frontReadyCount >= 1, "workload sweep produced " + sweep.frontReadyCount + " ready fronts and " + sweep.emptyFrontCount + " fail-closed empty fronts");
  for (const e of sweep.entries) {
    console.log("    sweep " + e.workloadId + ": " + e.status + " front=[" + e.paretoFront.join(", ") + "] knee=" + e.kneePointId + " commercial=" + e.commercialSelectionId + " HV=" + e.hypervolume);
  }
}

// Q2 ---------------------------------------------------------------------------
{
  const rng = lcg(235235);
  const states: WorkloadState[] = M235_SWEEP_WORKLOADS.map((w) => w.state);
  for (let i = 0; i < 31; i += 1) states.push(randomState(rng));
  const parity = checkM232ObjectiveParity(states);
  check("Q2a", parity.parity && parity.mismatches === 0, "M232 mirror parity over " + parity.workloadStatesChecked + " states (mismatches=" + parity.mismatches + ")");
  let costAligned = true;
  for (const w of M235_SWEEP_WORKLOADS) {
    for (const c of evaluateCandidateSet(w.state, LOOSE)) {
      if (Math.abs(c.objectives.computeCost - m232MirrorComponents(w.state, c.scale, c.topology).objectiveJ) > 1e-9) costAligned = false;
    }
  }
  check("Q2b", costAligned, "computeCost objective equals M232 unified modeled cost J for every candidate");
  const m232Final = selfOptimizeVirtualChip(M235_DEFAULT_WORKLOAD, 12).finalState;
  const afterSelf = optimizeParetoFront(m232Final);
  check("Q2c", afterSelf.status === "PARETO_FRONT_READY" || afterSelf.status === "FEASIBLE_FRONT_EMPTY", "optimizer accepts the M232 self() final state (status " + afterSelf.status + ")");

  let fabricOk = true;
  let m194Ok = true;
  for (const c of evaluateCandidateSet(M235_DEFAULT_WORKLOAD, LOOSE)) {
    const t = getTetrahedralTopology(c.topology);
    if (c.fabricLinks !== t.links.length || c.fabricDiameterHops !== t.diameterHops || c.fabricTopologySha256 !== t.topologySha256) fabricOk = false;
    if (!SCALE_TIERS.includes(c.scale)) m194Ok = false;
    if (!(c.m194ModeledParallelEfficiency > 0 && c.m194ModeledParallelEfficiency <= 1.0000001)) m194Ok = false;
  }
  check("Q2d", fabricOk && CHIP_SCALES.length === 3 && TETRAHEDRAL_TOPOLOGIES.length === 4, "tetrahedral-fabric wiring: links, hop diameter and topology digest match getTetrahedralTopology");
  const size = defaultSizeFor("int-matmul");
  const m = evaluateScaleModel(workloadStructure("int-matmul", size, size * size), "GLOBAL");
  const g1 = evaluateCandidateObjectives(M235_DEFAULT_WORKLOAD, "GLOBAL", 1);
  check("Q2e", m194Ok && Math.abs(g1.m194ModeledParallelEfficiency - m.modeledParallelEfficiency) < 1e-12, "M194 evaluator wiring: modeled parallel efficiency feeds the throughput objective");
}

// Q3 ---------------------------------------------------------------------------
{
  const set = evaluateCandidateSet(M235_DEFAULT_WORKLOAD, DEFAULT_PARETO_CONSTRAINTS);
  const infeasible = set.filter((c) => !c.feasible);
  const known: readonly string[] = [
    "LATENCY_BOUND_EXCEEDED",
    "ENERGY_PROXY_BOUND_EXCEEDED",
    "COMPUTE_COST_BOUND_EXCEEDED",
    "THROUGHPUT_FLOOR_NOT_MET",
    "VERIFICATION_COVERAGE_FLOOR_NOT_MET",
  ];
  check("Q3a", infeasible.length > 0 && infeasible.every((c) => c.violations.length > 0 && c.violations.every((v) => known.includes(v))), "infeasible candidates carry machine-readable violation codes (" + infeasible.length + " infeasible)");
  check("Q3b", set.filter((c) => c.feasible).every((c) => c.violations.length === 0), "feasible candidates carry no violations");
  const report = optimizeParetoFront(M235_DEFAULT_WORKLOAD);
  const feasibleIds = new Set(set.filter((c) => c.feasible).map((c) => c.candidateId));
  const sortedIds = report.fronts.flatMap((f) => f.members.map((m) => m.candidateId));
  check("Q3c", sortedIds.length === feasibleIds.size && sortedIds.every((id) => feasibleIds.has(id)), "infeasible candidates excluded before dominance sorting");
  check(
    "Q3d",
    throws(() => optimizeParetoFront(M235_DEFAULT_WORKLOAD, { ...DEFAULT_PARETO_CONSTRAINTS, maxLatency: -1 }), "INVALID_CONSTRAINT_PROFILE") &&
      throws(() => optimizeParetoFront(M235_DEFAULT_WORKLOAD, { ...DEFAULT_PARETO_CONSTRAINTS, maxComputeCost: Number.POSITIVE_INFINITY }), "INVALID_CONSTRAINT_PROFILE"),
    "invalid constraint profiles rejected (fail closed)",
  );
  // Tightening a constraint can only shrink the feasible set.
  const tight = evaluateCandidateSet(M235_DEFAULT_WORKLOAD, { ...DEFAULT_PARETO_CONSTRAINTS, maxComputeCost: 2.0 });
  check("Q3e", tight.filter((c) => c.feasible).length <= set.filter((c) => c.feasible).length, "tightening compute-cost bound never grows the feasible set");
}

// Q4 ---------------------------------------------------------------------------
{
  let ok = true;
  let frontsChecked = 0;
  const rng = lcg(4242);
  const states = M235_SWEEP_WORKLOADS.map((w) => w.state);
  for (let i = 0; i < 40; i += 1) states.push(randomState(rng));
  for (const s of states) {
    for (const profile of [DEFAULT_PARETO_CONSTRAINTS, LOOSE]) {
      const r = optimizeParetoFront(s, profile);
      if (r.status !== "PARETO_FRONT_READY") continue;
      frontsChecked += 1;
      const feasible = r.candidates.filter((c) => c.feasible);
      const byId = new Map(feasible.map((c) => [c.candidateId, c.minimizationVector]));
      for (const id of r.paretoFront) {
        const v = byId.get(id);
        if (!v) {
          ok = false;
          continue;
        }
        for (const other of feasible) {
          if (other.candidateId !== id && dominates(other.minimizationVector, v)) ok = false;
        }
      }
      // Completeness: every feasible point not on rank 1 is dominated by a rank-1 point.
      for (const c of feasible) {
        if (r.paretoFront.includes(c.candidateId)) continue;
        if (!r.paretoFront.some((id) => dominates(byId.get(id) as MinimizationVector, c.minimizationVector))) ok = false;
      }
    }
  }
  check("Q4", ok && frontsChecked > 0, "rank-1 fronts contain zero dominated points and dominate all other feasible points (" + frontsChecked + " fronts brute-force checked)");
  check("Q4b", !dominates([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]) && dominates([1, 1, 1, 1, 0.5], [1, 1, 1, 1, 1]), "dominance is strict (no point dominates itself)");
}

// Q5 ---------------------------------------------------------------------------
{
  let ok = true;
  let pairs = 0;
  const rng = lcg(777);
  for (let i = 0; i < 40; i += 1) {
    const s = randomState(rng);
    const feasible = evaluateCandidateSet(s, LOOSE).filter((c) => c.feasible);
    const fronts = nonDominatedSort(feasible.map((c) => ({ id: c.candidateId, vector: c.minimizationVector })));
    const total = fronts.reduce((acc, f) => acc + f.length, 0);
    if (total !== feasible.length) ok = false;
    for (let k = 1; k < fronts.length; k += 1) {
      for (const p of fronts[k]) {
        pairs += 1;
        if (!fronts[k - 1].some((q) => dominates(q.vector, p.vector))) ok = false;
      }
    }
    for (const f of fronts) for (const p of f) for (const q of f) if (p.id !== q.id && dominates(p.vector, q.vector)) ok = false;
  }
  check("Q5", ok && pairs > 0, "every rank-(k+1) point is strictly dominated by some rank-k point and no front contains internal dominance (" + pairs + " cross-rank checks)");
}

// Q6 ---------------------------------------------------------------------------
{
  const zeroVerification: WorkloadState = { ...M235_DEFAULT_WORKLOAD, verificationOverhead: 0, faultTolerance: 0 };
  const set = evaluateCandidateSet(zeroVerification, LOOSE);
  check("Q6a", set.every((c) => c.objectives.verificationOverhead >= VERIFICATION_OVERHEAD_FLOOR), "verification overhead never drops below the floor " + VERIFICATION_OVERHEAD_FLOOR + " even at zero verification state");
  const bypass = optimizeParetoFront(M235_DEFAULT_WORKLOAD, { ...DEFAULT_PARETO_CONSTRAINTS, minVerificationCoverage: 0 });
  check("Q6b", bypass.constraints.minVerificationCoverage === VERIFICATION_COVERAGE_HARD_FLOOR && bypass.constraints.verificationFloorRaised && bypass.failClosedReasons.includes("VERIFICATION_COVERAGE_REQUIREMENT_RAISED_TO_HARD_FLOOR"), "caller cannot lower the verification coverage requirement below the hard floor " + VERIFICATION_COVERAGE_HARD_FLOOR);
  const empty = optimizeParetoFront(M235_DEFAULT_WORKLOAD, IMPOSSIBLE);
  check("Q6c", empty.status === "FEASIBLE_FRONT_EMPTY" && empty.paretoFront.length === 0 && empty.kneePoint === null && empty.commercialSelection === null && empty.failClosedReasons.includes("FEASIBLE_FRONT_EMPTY"), "all-infeasible candidate set returns FEASIBLE_FRONT_EMPTY with null selections");
  check("Q6d", empty.hypervolume.hypervolume === 0 && empty.feasibleCount === 0, "empty front has zero hypervolume");
  const strictVerification = optimizeParetoFront(M235_DEFAULT_WORKLOAD, { ...LOOSE, minVerificationCoverage: 0.999 });
  check("Q6e", strictVerification.candidates.every((c) => c.violations.includes("VERIFICATION_COVERAGE_FLOOR_NOT_MET")) && strictVerification.status === "FEASIBLE_FRONT_EMPTY", "unreachable verification coverage requirement fails closed on every candidate");
  const serial = optimizeParetoFront(M235_SWEEP_WORKLOADS[5].state);
  check("Q6f", serial.status === "FEASIBLE_FRONT_EMPTY" || serial.paretoFront.length > 0, "serial-small sweep workload handled deterministically (" + serial.status + ")");
}

// Q7 ---------------------------------------------------------------------------
{
  const pts: DominancePoint[] = [
    { id: "A", vector: [0.1, 0.9, 0.5, 0.5, 0.5] },
    { id: "B", vector: [0.3, 0.6, 0.5, 0.5, 0.5] },
    { id: "C", vector: [0.6, 0.3, 0.5, 0.5, 0.5] },
    { id: "D", vector: [0.9, 0.1, 0.5, 0.5, 0.5] },
  ];
  const cd = crowdingDistance(pts);
  check("Q7a", cd.get("A") === Number.POSITIVE_INFINITY && cd.get("D") === Number.POSITIVE_INFINITY, "crowding distance is infinite at front boundaries");
  const b = cd.get("B") ?? 0;
  const c = cd.get("C") ?? 0;
  // Objective 0 gaps: B -> (0.6-0.1)/0.8 = 0.625; C -> (0.9-0.3)/0.8 = 0.75. Objective 1 mirrors.
  check("Q7b", Math.abs(b - 1.375) < 1e-9 && Math.abs(c - 1.375) < 1e-9, "interior crowding distances match the NSGA-II formula (B=" + b + ", C=" + c + ")");
  const knee = selectKneePoint(pts);
  check("Q7c", knee !== null && knee.distances.every((d, i, arr) => i === 0 || arr[i - 1].utopiaDistance <= d.utopiaDistance) && knee.candidateId === knee.distances[0].candidateId, "knee point is the minimum normalized utopia distance (" + (knee ? knee.candidateId : "none") + ")");
  const tie = selectKneePoint([
    { id: "Z", vector: [0.2, 0.8, 0.5, 0.5, 0.5] },
    { id: "Y", vector: [0.8, 0.2, 0.5, 0.5, 0.5] },
  ]);
  check("Q7d", tie !== null && tie.candidateId === "Y", "knee-point ties break deterministically by candidate id");
  const report = optimizeParetoFront(M235_DEFAULT_WORKLOAD);
  const sel = report.commercialSelection;
  const feasible = report.candidates.filter((x) => x.feasible);
  const best = Math.max(...feasible.map((x) => x.objectives.usefulOutcomePerCost));
  check("Q7e", sel !== null && sel.metric === CORE_VALUE_METRIC && Math.abs(sel.usefulOutcomePerCost - best) < 1e-12 && sel.modeledProxy === "SIMULATION_ONLY_MODELED_THROUGHPUT_PER_COMPUTE_COST", "commercial scalarizer selects max modeled usefulOutcomePerCost aligned with '" + CORE_VALUE_METRIC + "'");
  check("Q7f", report.kneePoint !== null && report.paretoFront.includes(report.kneePoint.candidateId), "knee point lies on the rank-1 front");
}

// Q8 ---------------------------------------------------------------------------
{
  const base: MinimizationVector[] = [
    [1.2, 1.6, 2.0, 1.3, 0.3],
    [1.4, 1.7, 2.2, 1.1, 0.3],
  ];
  const hv0 = hypervolumeProxy(base).hypervolume;
  const improving: MinimizationVector = [1.1, 1.5, 1.9, 1.0, 0.29];
  const hv1 = hypervolumeProxy([...base, improving]).hypervolume;
  check("Q8a", hv1 > hv0, "hypervolume strictly increases when adding a point that dominates the front (" + hv0 + " -> " + hv1 + ")");
  const dominatedAdd: MinimizationVector = [3.0, 3.0, 3.0, 3.0, 1.5];
  const hv2 = hypervolumeProxy([...base, dominatedAdd]).hypervolume;
  check("Q8b", hv2 >= hv0, "hypervolume never decreases when adding an extra point (" + hv0 + " -> " + hv2 + ")");
  const extension: MinimizationVector = [1.0, 1.9, 2.4, 1.6, 0.3];
  const hv3 = hypervolumeProxy([...base, extension]).hypervolume;
  check("Q8c", hv3 > hv0, "hypervolume strictly increases when extending the front with a trade-off point (" + hv0 + " -> " + hv3 + ")");
  const single = hypervolumeProxy([[2, 2, 2, 2, 1]]).hypervolume;
  const expected = (1 - 2 / 4) * (1 - 2 / 4) * (1 - 2 / 4) * (1 - 2 / 4) * (1 - 1 / 2);
  check("Q8d", Math.abs(single - expected) < 1e-9, "single-point hypervolume equals the normalized dominated box volume (" + single + ")");
  check("Q8e", hypervolumeProxy([[5, 5, 5, 5, 3]]).hypervolume === 0 && HYPERVOLUME_NADIR.length === 5, "points beyond the fixed nadir contribute zero hypervolume");
  let sweepOk = true;
  for (const w of M235_SWEEP_WORKLOADS) {
    const r = optimizeParetoFront(w.state, LOOSE);
    if (r.hypervolume.hypervolume < 0 || r.hypervolume.hypervolume > 1) sweepOk = false;
  }
  check("Q8f", sweepOk, "front hypervolume stays within [0,1] across the sweep");
}

// Q9 ---------------------------------------------------------------------------
{
  const a = optimizeParetoFront(M235_DEFAULT_WORKLOAD);
  const b = optimizeParetoFront(M235_DEFAULT_WORKLOAD);
  const sa = sweepWorkloads(M235_SWEEP_WORKLOADS);
  const sb = sweepWorkloads(M235_SWEEP_WORKLOADS);
  check("Q9a", a.reportSha256 === b.reportSha256 && sa.sweepSha256 === sb.sweepSha256, "identical inputs produce identical SHA-256 digests");
  const c = optimizeParetoFront(M235_SWEEP_WORKLOADS[1].state);
  check("Q9b", c.reportSha256 !== a.reportSha256, "different workload states produce different digests");
  const { reportSha256, ...payload } = a;
  check("Q9c", hashOf(payload) === reportSha256 && /^[0-9a-f]{64}$/.test(reportSha256), "report digest recomputes from the payload");
}

// Q10 --------------------------------------------------------------------------
{
  const reports = [
    optimizeParetoFront(M235_DEFAULT_WORKLOAD),
    optimizeParetoFront(M235_DEFAULT_WORKLOAD, IMPOSSIBLE),
    ...M235_SWEEP_WORKLOADS.map((w) => optimizeParetoFront(w.state)),
  ];
  const sweep = sweepWorkloads(M235_SWEEP_WORKLOADS);
  check("Q10a", reports.every((r) => honestyOk(r.honesty) && r.candidates.every((c) => honestyOk(c.honesty))) && honestyOk(sweep.honesty), "honesty envelope present on every report, candidate and sweep payload");
  check("Q10b", reports.every((r) => r.contract === PARETO_OPTIMIZER_CONTRACT) && HONEST_BOUNDARIES.liveCustomerExecutionSubstrate === "CPU_LIVE", "contract identity and CPU_LIVE sole live customer substrate");
  const serialized = JSON.stringify({ reports, sweep });
  check("Q10c", !/GPU_LIVE|TPU_LIVE|hardware advantage achieved|measured speedup/i.test(serialized), "no measured hardware-advantage claim in outputs");
}

console.log("");
if (failures.length > 0) {
  console.log("M235 FAIL: " + failures.length + " failed, " + passed + " passed");
  for (const f of failures) console.log("  - " + f);
  process.exit(1);
}
const summary = optimizeParetoFront(M235_DEFAULT_WORKLOAD);
console.log(
  "M235 PASS: " + passed + " checks; constrained multi-objective Pareto optimizer; status " + summary.status +
    "; feasible " + summary.feasibleCount + "/12; front [" + summary.paretoFront.join(", ") + "]; knee " +
    (summary.kneePoint ? summary.kneePoint.candidateId : "none") + "; commercial " +
    (summary.commercialSelection ? summary.commercialSelection.candidateId : "none") + "; HV " + summary.hypervolume.hypervolume +
    "; SIMULATION_ONLY; no measured hardware advantage claimed.",
);
