/**
 * Aethel Node v1.0 — shared types for the customer objective, the agents, the decision engine and the evidence bundle.
 * The four agent roles are proposed roles of this integrated build (software modules), not separate autonomous products.
 * The human stays responsible for customer commitments, spending approvals and production deployment.
 */
import type { FamilyId, LeafSpec, SizeClass, SortDistribution } from "./workloads";
import type { SubstrateId } from "./compute-abstraction";

/** A workload request is a leaf (one kernel) or a composite of requests (recursive composition). */
export type WorkloadRequest =
  | { readonly kind: "leaf"; readonly family: string; readonly size: number; readonly seed: number; readonly distribution?: SortDistribution }
  | { readonly kind: "composite"; readonly label: string; readonly children: readonly WorkloadRequest[] };

export type ObjectiveConstraints = {
  /** Every optimized output must equal the current approach's output bit for bit. */
  readonly correctness: "bit-exact";
  /** Upper bound on CPU wall time the customer allows for this objective (ms). */
  readonly maxCpuMs: number;
  /** Compute target the customer would like to use; unavailable targets fall back to CPU with a structured refusal. */
  readonly preferredTarget: SubstrateId;
  /** Ask Agent D for a Virtual Silicon (software simulation) characterization of dense kernels. */
  readonly hardwareCharacterization: boolean;
};

export type CustomerObjective = {
  readonly objectiveId: string;
  readonly customerRef: string;
  readonly workload: WorkloadRequest;
  /** The customer's current approach: each family's baseline strategy. Its cost is measured, never declared or invented. */
  readonly currentApproach: "family-baseline-strategy";
  readonly currentCostBasis: "measured-at-intake";
  readonly constraints: ObjectiveConstraints;
  readonly desiredOutcome: "lower-cost-same-output";
  /** Pre-registered fault injection used only by the acceptance drive. */
  readonly injection?: "executor-crash" | null;
};

export type PlannedLeaf = { readonly leafId: string; readonly path: readonly number[]; readonly spec: LeafSpec; readonly depth: number };

export type ExecutionPlan = {
  readonly objectiveId: string;
  readonly planHash: string;
  readonly leaves: readonly PlannedLeaf[];
  readonly maxDepth: number;
  readonly composite: boolean;
  readonly capabilities: readonly CapabilityId[];
};

export type CapabilityId =
  | "adaptive-compute"
  | "persistent-verified-memory"
  | "recursive-composition"
  | "cross-environment-transfer"
  | "cost-aware-execution"
  | "prediction-refinement"
  | "correctness-gated-reuse";

export const CAPABILITIES: readonly CapabilityId[] = [
  "adaptive-compute",
  "persistent-verified-memory",
  "recursive-composition",
  "cross-environment-transfer",
  "cost-aware-execution",
  "prediction-refinement",
  "correctness-gated-reuse",
];

export type Characterization = {
  readonly leafId: string;
  readonly family: FamilyId;
  readonly kernelClass: string;
  readonly sizeClass: SizeClass;
  readonly context: string;
  readonly opsEstimate: number;
  readonly bytesEstimate: number;
  readonly arithmeticIntensity: number;
  readonly applicableCapability: CapabilityId;
  readonly transferSource: FamilyId | null;
};

export type DecisionMode = "explore" | "transfer-explore" | "exploit" | "exploit-remeasure";

export type Decision = {
  readonly leafId: string;
  readonly context: string;
  readonly mode: DecisionMode;
  /** Arms run on the real input; the delivered output comes from the chosen arm (or the fastest verified arm when exploring). */
  readonly runArms: readonly string[];
  readonly chosenArm: string;
  readonly reuse: boolean;
  readonly transferFrom: string | null;
  readonly frozenPredictionMs: number | null;
  readonly refinedPredictionMs: number | null;
  readonly refinementFired: boolean;
  /**
   * Cost-aware exploration: when set, the baseline arm is not in runArms and is run only if the best explored arm is
   * slower than BASELINE_SKIP_RATIO × this predicted baseline cost (family baseline rate × this workload's operations).
   */
  readonly conditionalBaselineMs: number | null;
};

export type ArmRun = { readonly arm: string; readonly ms: number; readonly outputHash: string; readonly certificatePass: boolean; readonly certificateMs: number };

export type LeafExecution = {
  readonly leafId: string;
  readonly family: FamilyId;
  readonly size: number;
  readonly sizeClass: SizeClass;
  readonly decision: Decision;
  readonly runs: readonly ArmRun[];
  readonly deliveredArm: string;
  readonly deliveredHash: string;
  readonly deliveredMs: number;
  readonly verified: boolean;
  readonly probeChecks: readonly { readonly arm: string; readonly equivalent: boolean; readonly ms: number }[];
  readonly fallback: { readonly reason: string; readonly from: string; readonly to: string } | null;
  readonly invalidated: readonly string[];
  readonly substrateRequested: SubstrateId;
  readonly substrateExecuted: SubstrateId;
};

export type TraceHop = { readonly hop: number; readonly agent: "A" | "B" | "C" | "D"; readonly action: string; readonly traceId: string; readonly parentTraceId: string | null };
