/**
 * AETHEL VIRTUAL SILICON — proposed types.
 *
 * PROPOSED and unimplemented.
 * These descriptors sketch a tetrahedral multiscale computational architecture.
 * They are not an implementation. They do not run. They close no milestone.
 * This file has zero imports.
 * Do not import this file from a production route or from src/lib/level4.
 * This is a proposed architecture, not an established performance theorem.
 * NVIDIA Blackwell is an architectural reference for organizational principles only.
 * This is not a physical chip and not a copy of the physical layout.
 * It does not compete with or replace NVIDIA Blackwell or Google's TPU.
 */

/** Proposed vertex. Four of these form V_i. */
export interface TetrahedralVertex {
  readonly kind: "TetrahedralVertex";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
  readonly id: string;
}

/** Proposed edge. Six of these form E_i. */
export interface TetrahedralEdge {
  readonly kind: "TetrahedralEdge";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
  readonly id: string;
  readonly connects: readonly [string, string];
}

/** Proposed face. Four of these form F_i. */
export interface TetrahedralFace {
  readonly kind: "TetrahedralFace";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
  readonly id: string;
  readonly vertices: readonly [string, string, string];
}

/** S_i, the computational state of one proposed cell. */
export interface ComputationalState {
  readonly kind: "ComputationalState";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
}

/**
 * T_i = (V_i, E_i, F_i, S_i).
 * V_i is four vertices, E_i is six edges, F_i is four faces, and S_i is computational state.
 */
export interface TetrahedralCellSpec {
  readonly kind: "TetrahedralCellSpec";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
  readonly formula: "T_i = (V_i, E_i, F_i, S_i)";
  readonly V_i: readonly [
    TetrahedralVertex,
    TetrahedralVertex,
    TetrahedralVertex,
    TetrahedralVertex,
  ];
  readonly E_i: readonly [
    TetrahedralEdge,
    TetrahedralEdge,
    TetrahedralEdge,
    TetrahedralEdge,
    TetrahedralEdge,
    TetrahedralEdge,
  ];
  readonly F_i: readonly [
    TetrahedralFace,
    TetrahedralFace,
    TetrahedralFace,
    TetrahedralFace,
  ];
  readonly S_i: ComputationalState;
}

/**
 * Z_{t+1} = A( ∪_i T_i [ B_i ( C_i(X_t), M_t ) ] ).
 * A proposed system equation. Not an established performance theorem.
 */
export interface VirtualSiliconSystemEquation {
  readonly kind: "VirtualSiliconSystemEquation";
  readonly status: "proposed";
  readonly implementation: "unimplemented";
  readonly formula: "Z_{t+1} = A( ∪_i T_i [ B_i ( C_i(X_t), M_t ) ] )";
  readonly C_i: "4D-SCP processing";
  readonly B_i: "BarrierNode execution and reuse control";
  readonly M_t: "verified experience";
  readonly T_i: "tetrahedral coordination";
  readonly A: "Aethel orchestration";
  readonly X_t: "input at time t";
  readonly Z_next: "verified system outcome";
  readonly framing: "This is a proposed architecture, not an established performance theorem.";
}

export type VirtualSiliconLevelId = 1 | 2 | 3 | 4;

export type VirtualSiliconLevelName =
  | "Tetrahedral processing cell"
  | "Tetrahedral cluster"
  | "Multiscale virtual chip"
  | "Autonomous chip orchestration";

/** One proposed level. Proposed Level 4 names Aethel Node orchestration. It is not the Level 4 plant. */
export interface VirtualSiliconLevel {
  readonly kind: "VirtualSiliconLevel";
  readonly id: VirtualSiliconLevelId;
  readonly name: VirtualSiliconLevelName;
  readonly status: "PROPOSED" | "NOT YET IMPLEMENTED";
  readonly implementation: "not yet implemented";
}

/** The four proposed levels, in order. */
export type VirtualSiliconLevels = readonly [
  VirtualSiliconLevel & { readonly id: 1; readonly name: "Tetrahedral processing cell" },
  VirtualSiliconLevel & { readonly id: 2; readonly name: "Tetrahedral cluster" },
  VirtualSiliconLevel & { readonly id: 3; readonly name: "Multiscale virtual chip" },
  VirtualSiliconLevel & { readonly id: 4; readonly name: "Autonomous chip orchestration" },
];

export type VirtualSiliconMilestoneId = "V0" | "V1" | "V2" | "V3" | "V4";

export type VirtualSiliconMilestoneIntent =
  | "specification and types"
  | "cell and cluster software simulation and pre-registered benchmark"
  | "RTL generation and cycle-accurate verification"
  | "FPGA hardware bring-up and real-board power and timing measurement"
  | "ASIC design handoff and independent signoff";

/** One proposed milestone. Evidence required is a descriptor, not a recorded result. */
export interface VirtualSiliconMilestone {
  readonly kind: "VirtualSiliconMilestone";
  readonly id: VirtualSiliconMilestoneId;
  readonly intent: VirtualSiliconMilestoneIntent;
  readonly status: "PROPOSED" | "NOT YET IMPLEMENTED";
  readonly implementation: "not yet implemented";
  readonly evidenceRequired: string;
}

/** Milestones V0 through V4, in order. */
export type VirtualSiliconMilestones = readonly [
  VirtualSiliconMilestone & { readonly id: "V0"; readonly intent: "specification and types" },
  VirtualSiliconMilestone & {
    readonly id: "V1";
    readonly intent: "cell and cluster software simulation and pre-registered benchmark";
  },
  VirtualSiliconMilestone & {
    readonly id: "V2";
    readonly intent: "RTL generation and cycle-accurate verification";
  },
  VirtualSiliconMilestone & {
    readonly id: "V3";
    readonly intent: "FPGA hardware bring-up and real-board power and timing measurement";
  },
  VirtualSiliconMilestone & {
    readonly id: "V4";
    readonly intent: "ASIC design handoff and independent signoff";
  },
];

export type VirtualSiliconBenchmarkConfigurationId =
  | "baseline-flat-fixed"
  | "4d-scp-processing-alone"
  | "barrier-node-plus-tetrahedral-coordination"
  | "full-proposed-integrated-stack";

/** One proposed benchmark configuration. No run is recorded here. */
export interface VirtualSiliconBenchmarkConfiguration {
  readonly kind: "VirtualSiliconBenchmarkConfiguration";
  readonly id: VirtualSiliconBenchmarkConfigurationId;
  readonly label: string;
  readonly status: "PROPOSED — NOT YET RUN";
  readonly runsExecuted: "zero runs have been executed yet";
}

/**
 * The first benchmark plan.
 * Pre-registration, fresh untouched seeds, full cost accounting, and 100% probe rejection
 * are required before any run. Zero runs have been executed yet.
 */
export interface VirtualSiliconBenchmarkPlan {
  readonly kind: "VirtualSiliconBenchmarkPlan";
  readonly status: "PROPOSED — NOT YET RUN";
  readonly runsExecuted: "zero runs have been executed yet";
  readonly preRegistration: "required before any run";
  readonly freshUntouchedSeeds: "required before any run";
  readonly fullCostAccounting: "required before any run";
  readonly probeRejection: "100% probe rejection is required before any run";
  readonly configurations: readonly [
    VirtualSiliconBenchmarkConfiguration & { readonly id: "baseline-flat-fixed" },
    VirtualSiliconBenchmarkConfiguration & { readonly id: "4d-scp-processing-alone" },
    VirtualSiliconBenchmarkConfiguration & { readonly id: "barrier-node-plus-tetrahedral-coordination" },
    VirtualSiliconBenchmarkConfiguration & { readonly id: "full-proposed-integrated-stack" },
  ];
}
