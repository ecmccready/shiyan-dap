import {
  RECURSIVE_CHIP_CONTRACT,
  STATE_AXES,
  selfOptimizeVirtualChip,
  type WorkloadState,
} from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error("M232 assertion failed: " + message);
}

const workload: WorkloadState = {
  arithmeticIntensity: 0.7,
  parallelism: 0.8,
  workingSetPressure: 0.75,
  dependencyDensity: 0.55,
  memoryLocality: 0.35,
  communicationIntensity: 0.65,
  batching: 0.6,
  precisionPressure: 0.4,
  sparsity: 0.25,
  faultTolerance: 0.5,
  verificationOverhead: 0.3,
};

const report = selfOptimizeVirtualChip(workload, 12);
assert(report.contract === RECURSIVE_CHIP_CONTRACT, "contract identity");
assert(report.stateAxes.length === 11 && STATE_AXES.length === 11, "eleven engineering state coordinates");
assert(report.substrate === "SIMULATION_ONLY" && report.evidenceOnly, "simulation-only evidence boundary");
assert(report.referenceArchitecture === "BLACKWELL_CLASS_REFERENCE_ONLY", "Blackwell is reference class only");
assert(report.mTheoryStatus === "MATHEMATICAL_ANALOGY_NOT_IMPLEMENTED_PHYSICS", "M-theory analogy boundary");
assert(report.selected.verified, "selected candidate must pass verification eligibility");
assert(report.selected.modelLabel === "SIMULATION_ONLY_MODEL", "candidate model label");
assert(report.iterations.length > 0 && report.iterations.length <= 12, "bounded recursion");
for (let i = 0; i < report.iterations.length; i += 1) {
  const row = report.iterations[i];
  assert(row.iteration === i + 1, "monotonic iteration index");
  assert(row.afterScore <= row.beforeScore + 1e-8, "self() must never commit a cost regression");
  assert(row.stateSha256.length === 8, "state identity present");
  assert(row.accepted === (row.afterScore < row.beforeScore - 1e-9), "acceptance matches strict improvement");
}
for (const axis of STATE_AXES) {
  assert(report.finalState[axis] >= 0 && report.finalState[axis] <= 1, "bounded state axis " + axis);
}
let rejected = false;
try {
  selfOptimizeVirtualChip({ ...workload, parallelism: 2 });
} catch (error) {
  rejected = error instanceof Error && error.message === "INVALID_WORKLOAD_STATE";
}
assert(rejected, "out-of-domain state rejected");
console.log("M232 PASS: recursive multiscale virtual-chip optimizer; " +
  report.iterations.length + " iterations; selected " + report.selected.scale +
  "/K" + report.selected.topology + "; modeled cost " + report.selected.modeledTotalCost +
  "; SIMULATION_ONLY; no Blackwell or physical-silicon claim.");
