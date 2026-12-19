/**
 * aethel.v15-virtual-sufficiency/1 — Formal contract, acceptance policy,
 * declared virtual performance targets, and explicit physical-testing boundaries.
 *
 * Core thesis:
 *   Virtual chip replaces physical board as execution and validation environment
 *   when it proves equivalent functional behavior against an independently defined
 *   computational contract. Physical hardware is explicitly excluded from V1.5
 *   acceptance criteria and remains an optional external comparator.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED;
 * physical board status remains "needs real board".
 */

export const V15_CONTRACT_VERSION = "aethel.v15-virtual-sufficiency/1" as const;
export const V15_COMPONENT_STATUS = "VIRTUAL_SUFFICIENCY_PROOF" as const;
export const V15_PRIMARY_SUBSTRATE = "VIRTUAL_ENVIRONMENT_PRIMARY" as const;
export const V15_PHYSICAL_COMPARATOR_STATUS = "OPTIONAL_EXTERNAL_COMPARATOR" as const;
export const V15_PHYSICAL_ACCEPTANCE_POLICY = "NOT_REQUIRED_FOR_ACCEPTANCE" as const;
export const V15_PHYSICAL_SILICON_STATUS = "NOT_ESTABLISHED" as const;
export const V15_PHYSICAL_BOARD_STATUS = "needs real board" as const;

export type V15GateId = "G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "G7";
export type V15GateStatus = "PASS" | "FAIL" | "SKIPPED";

export type V15PillarId =
  | "P1_EXECUTION"
  | "P2_STATE"
  | "P3_INPUT_OUTPUT"
  | "P4_FEEDBACK"
  | "P5_PERSISTENCE"
  | "P6_VERIFICATION";

export type V15AcceptanceCriterionId =
  | "AC1_CONTRACT_EQUIVALENCE"
  | "AC2_ZERO_BOARD_DEPENDENCY"
  | "AC3_CLEAN_ENV_REPEATABILITY"
  | "AC4_FAULT_INJECTION_RECOVERY"
  | "AC5_MEASURED_PERFORMANCE_RESOURCES"
  | "AC6_PHYSICAL_TESTING_BOUNDARIES";

export type V15CoverageClassId =
  | "engine_fsd"
  | "engine_ede"
  | "mode_temporal"
  | "mode_relations"
  | "sparse_workload"
  | "medium_workload"
  | "dense_workload"
  | "empty_frame_transition"
  | "full_active_transition"
  | "threshold_int32_boundary"
  | "oob_error_latch"
  | "feedback_perturbation"
  | "checkpoint_serialize_resume"
  | "fault_recovery_transition";

export const V15_REQUIRED_COVERAGE_CLASSES: readonly V15CoverageClassId[] = Object.freeze([
  "engine_fsd",
  "engine_ede",
  "mode_temporal",
  "mode_relations",
  "sparse_workload",
  "medium_workload",
  "dense_workload",
  "empty_frame_transition",
  "full_active_transition",
  "threshold_int32_boundary",
  "oob_error_latch",
  "feedback_perturbation",
  "checkpoint_serialize_resume",
  "fault_recovery_transition",
]);

export interface V15AcceptancePolicy {
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly referenceAuthority: "INDEPENDENT_COMPUTATIONAL_CONTRACT";
  readonly primaryExecutionPlane: "REFERENCE_MODEL_AND_RTL_SIMULATION";
  readonly physicalComparatorRole: "OPTIONAL_EXTERNAL_VALIDATION_ONLY";
  readonly workloadClass: "4D_SCP_FSD_AND_EDE_DECISION_STREAMS";
  readonly physicalBoardStatus: typeof V15_PHYSICAL_BOARD_STATUS;
}

export interface V15PhysicalBoundaryItem {
  readonly id: string;
  readonly domain: string;
  readonly whyVirtualIsInsufficient: string;
  readonly requiredPhysicalArtifact: string;
}

export interface V15PhysicalTestingBoundaries {
  readonly physicalBoardStatus: typeof V15_PHYSICAL_BOARD_STATUS;
  readonly physicalHardwareExcludedFromAcceptance: true;
  readonly provenVirtually: readonly string[];
  readonly stillRequiresPhysicalTesting: readonly V15PhysicalBoundaryItem[];
}

export interface V15PerformanceTargets {
  readonly maxFullSuiteWallClockMs: number;
  readonly minThroughputFramesPerSec: number;
  readonly minThroughputDecisionsPerSec: number;
  readonly maxHeapDeltaMb: number;
  readonly maxEdeSparseCycleRatioOverFsd: number;
  readonly requiredCycleBoundComplianceRate: number;
}

export interface V15SynthesisEstimateEntry {
  readonly rtlModule: "scp4d_fsd" | "scp4d_ede";
  readonly targetFamily: string;
  readonly estimateTag: "SYNTHESIS_ESTIMATE_ONLY";
  readonly lut4Estimate: number;
  readonly ffEstimate: number;
  readonly bramBlocksEstimate: number;
  readonly note: string;
}

export interface V15RtlVectorResult {
  readonly vectorId: string;
  readonly design: "FSD" | "EDE";
  readonly done: boolean;
  readonly err: boolean;
  readonly errCode: number;
  readonly evals: number;
  readonly cycles: number;
  readonly framesCompleted: number;
  readonly decisionsDigest: string;
  readonly matchesContractOracle: boolean;
  readonly matchesSoftwareModel: boolean;
  readonly monitorViolations: number;
}

export interface V15RtlCoSimReport {
  readonly status: V15GateStatus;
  readonly simulator: string;
  readonly simulatorVersion: string;
  readonly rtlSources: readonly string[];
  readonly vectorsRun: number;
  readonly vectorsMatched: number;
  readonly vectorResults: readonly V15RtlVectorResult[];
  readonly detail: string;
}

export interface V15IndependenceAuditReport {
  readonly status: V15GateStatus;
  readonly filesAudited: number;
  readonly forbiddenPatternsChecked: readonly string[];
  readonly violations: readonly string[];
  readonly runtimeHardwareEnvVarsRequired: number;
  readonly physicalBoardIoDependencies: number;
  readonly detail: string;
}

export interface V15CleanEnvReproReport {
  readonly status: V15GateStatus;
  readonly isolationMode: "FRESH_CHILD_PROCESS_MINIMAL_ENV" | "NOT_EXECUTED";
  readonly primaryDeterministicSha256: string;
  readonly cleanEnvDeterministicSha256: string;
  readonly exactMatch: boolean;
  readonly detail: string;
}

export interface V15HostTelemetry {
  readonly measured: boolean;
  readonly fullSuiteWallClockMs: number;
  readonly framesExecuted: number;
  readonly decisionsEvaluated: number;
  readonly throughputFramesPerSec: number;
  readonly throughputDecisionsPerSec: number;
  readonly heapDeltaMb: number;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export const V15_ACCEPTANCE_POLICY: V15AcceptancePolicy = deepFreeze({
  physicalHardwareExcludedFromAcceptance: true,
  referenceAuthority: "INDEPENDENT_COMPUTATIONAL_CONTRACT",
  primaryExecutionPlane: "REFERENCE_MODEL_AND_RTL_SIMULATION",
  physicalComparatorRole: "OPTIONAL_EXTERNAL_VALIDATION_ONLY",
  workloadClass: "4D_SCP_FSD_AND_EDE_DECISION_STREAMS",
  physicalBoardStatus: V15_PHYSICAL_BOARD_STATUS,
});

export const V15_PERFORMANCE_TARGETS: V15PerformanceTargets = deepFreeze({
  maxFullSuiteWallClockMs: 5000,
  minThroughputFramesPerSec: 100,
  minThroughputDecisionsPerSec: 500,
  maxHeapDeltaMb: 128,
  maxEdeSparseCycleRatioOverFsd: 0.75,
  requiredCycleBoundComplianceRate: 1.0,
});

export const V15_SYNTHESIS_ESTIMATES: readonly V15SynthesisEstimateEntry[] = deepFreeze([
  {
    rtlModule: "scp4d_fsd",
    targetFamily: "Lattice ECP5-85F (reference synthesis estimate)",
    estimateTag: "SYNTHESIS_ESTIMATE_ONLY",
    lut4Estimate: 190,
    ffEstimate: 148,
    bramBlocksEstimate: 2,
    note: "Non-acceptance informational synthesis estimate; no physical silicon or board claim.",
  },
  {
    rtlModule: "scp4d_ede",
    targetFamily: "Lattice ECP5-85F (reference synthesis estimate)",
    estimateTag: "SYNTHESIS_ESTIMATE_ONLY",
    lut4Estimate: 410,
    ffEstimate: 295,
    bramBlocksEstimate: 5,
    note: "Non-acceptance informational synthesis estimate; no physical silicon or board claim.",
  },
]);

export const V15_PHYSICAL_TESTING_BOUNDARIES: V15PhysicalTestingBoundaries = deepFreeze({
  physicalBoardStatus: V15_PHYSICAL_BOARD_STATUS,
  physicalHardwareExcludedFromAcceptance: true,
  provenVirtually: [
    "Functional correctness of scp4d_fsd and scp4d_ede against an independently specified computational contract",
    "Observable, bit-exact internal state transitions (codes, decisions, active flags, error latches, cycle/eval counters)",
    "Deterministic input-to-output equivalence across independent contract oracle, software processor, virtual chip, and live RTL simulation",
    "Measurable, deterministic feedback sensitivity when internal state or relational configuration is perturbed",
    "State persistence across serialized SHA-256-sealed checkpoints, cold restarts, and tamper rejection",
    "Deterministic fault detection, containment, and bit-exact recovery under injected crashes, dropped shards, and corrupted decision bits",
    "Cycle-model bounds, EDE-vs-FSD sparse efficiency, and virtual host execution latency/throughput/memory envelopes",
  ],
  stillRequiresPhysicalTesting: [
    {
      id: "electrical_power_thermal",
      domain: "Electrical power draw, IR drop, and thermal dissipation",
      whyVirtualIsInsufficient:
        "Functional and RTL simulations do not measure real switching currents, voltage rail droop, or heatsink thermal equilibrium.",
      requiredPhysicalArtifact: "Instrumented real board with power-rail telemetry and thermal chamber logs",
    },
    {
      id: "clock_jitter_metastability",
      domain: "Physical clock-tree jitter, metastability MTBF, and PVT corners",
      whyVirtualIsInsufficient:
        "Cycle-accurate simulation assumes ideal clock edges and cannot measure analog synchronizer metastability across process-voltage-temperature corners.",
      requiredPhysicalArtifact: "Physical silicon or target FPGA bring-up under clock/voltage/temperature margin sweeps",
    },
    {
      id: "physical_io_serdes_timing",
      domain: "Pad/pin drive strength, SerDes eye margins, and board-level setup/hold timing",
      whyVirtualIsInsufficient:
        "Real PCB trace capacitance, connector reflections, and I/O buffer skew exist only on physical hardware.",
      requiredPhysicalArtifact: "Oscilloscope eye-diagram and logic-analyzer timing captures on a physical board",
    },
    {
      id: "emi_signal_integrity",
      domain: "PCB trace crosstalk, ground bounce, and EMI/EMC compliance",
      whyVirtualIsInsufficient:
        "Electromagnetic emissions and simultaneous switching noise require physical enclosure and board measurements.",
      requiredPhysicalArtifact: "Anechoic chamber EMI/EMC compliance report on assembled hardware",
    },
    {
      id: "silicon_yield_aging",
      domain: "Manufacturing yield, soft-error rate, and silicon aging/reliability",
      whyVirtualIsInsufficient:
        "Wafer defects, radiation-induced single-event upsets, and electromigration cannot be certified by virtual simulation.",
      requiredPhysicalArtifact: "Physical lot qualification, burn-in, and reliability testing on fabricated parts",
    },
  ],
});
