/**
 * aethel.warp-geometry/1 — Dynamic Computational Geometry (Warp-Metric Virtual Silicon Engine).
 *
 * Adapts the Alcubierre warp shaping formalism to a discrete virtual-chip computational metric:
 *   dTau^2 = g_ij(x, t) dx^i dx^j
 * where g_ij(x, t) is a dynamically reshaped symmetric positive-definite computational metric
 * over a 16-node tetrahedral/tetrix manifold, subject to strict global metric-volume conservation.
 *
 * Substrate & Truth Boundary:
 *   VIRTUAL_SILICON_SIMULATION_ONLY · liveCustomerExecutionEligible: false
 *   physicalBoardRequired: false · physicalChipStatus: NOT_ESTABLISHED
 */
import { deepFreeze, hashOf } from "../execution-protocol/contract";

export const WARP_GEOMETRY_SCHEMA = "aethel.warp-geometry/1" as const;
export const WARP_ORACLE_SCHEMA = "independent-warp-oracle/1" as const;
export const WARP_CERTIFICATION_SCHEMA = "aethel.warp-geometry-certification/1" as const;

export const WARP_SUBSTRATE_CLASS = "VIRTUAL_SILICON_SIMULATION_ONLY" as const;
export const WARP_LIVE_CUSTOMER_ELIGIBLE = false as const;
export const WARP_PHYSICAL_BOARD_REQUIRED = false as const;
export const WARP_PHYSICAL_CHIP_STATUS = "NOT_ESTABLISHED" as const;

export const WARP_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const WARP_CORE_METRIC_NAME = "Verified useful outcomes / Total compute cost" as const;

export const MANIFOLD_NODE_COUNT = 16 as const;
export const MANIFOLD_CLUSTER_SIZE = 4 as const;
export const WARP_CONTRACTION_FLOOR = 0.25 as const;
export const WARP_DILATION_CEILING = 4.0 as const;
export const WARP_VOLUME_TOLERANCE = 1e-6 as const;
export const WARP_SHAPING_SIGMA = 2.4 as const;
export const WARP_SHAPING_RADIUS = 1.65 as const;

export type WarpVertical =
  | "compute_silicon"
  | "physical_ai_robotics"
  | "telematics_governance";

export type WarpStrategyId =
  | "static_fixed_geometry"
  | "conventional_static_scheduler"
  | "dynamic_warp_geometry";

export type WarpWorkloadKind =
  | "sparse_dense_burst"
  | "relational_hotspot"
  | "parallel_cluster_wave"
  | "robotics_sensor_fusion_shift"
  | "telematics_fleet_surge";

export type WarpErrorCode =
  | "REJECTED_METRIC_ASYMMETRY"
  | "REJECTED_METRIC_OUT_OF_BOUNDS"
  | "REJECTED_METRIC_NOT_POSITIVE_DEFINITE"
  | "REJECTED_METRIC_VOLUME_NOT_CONSERVED"
  | "REJECTED_OUTPUT_CHECKSUM_MISMATCH"
  | "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION";

export class WarpGeometryError extends Error {
  readonly code: WarpErrorCode;
  readonly detail: string;
  constructor(code: WarpErrorCode, detail: string) {
    super(code + ": " + detail);
    this.code = code;
    this.detail = detail;
    this.name = "WarpGeometryError";
  }
}

export interface ComputationalMetricTensor {
  readonly nodeCount: number;
  readonly phaseIndex: number;
  readonly edgeWeights: readonly (readonly number[])[];
  readonly inducedRiemannianTensor: readonly (readonly number[])[];
  readonly minEdgeWeight: number;
  readonly maxEdgeWeight: number;
  readonly minCholeskyPivot: number;
  readonly isSymmetric: boolean;
  readonly isPositiveDefinite: boolean;
  readonly totalMetricVolume: number;
  readonly baselineMetricVolume: number;
  readonly volumeDrift: number;
  readonly metricSha256: string;
}

export interface TrafficFlowEdge {
  readonly source: number;
  readonly target: number;
  readonly dataVolume: number;
  readonly priorityWeight: number;
}

export interface DynamicWorkloadPhase {
  readonly phaseIndex: number;
  readonly label: string;
  readonly hotspotNodes: readonly number[];
  readonly parallelRegions: readonly (readonly number[])[];
  readonly injectedBottleneckNodes: readonly number[];
  readonly bottleneckPenaltyFactor: number;
  readonly flows: readonly TrafficFlowEdge[];
  readonly usefulOutcomeUnits: number;
  readonly seed: number;
}

export interface DynamicPhaseWorkload {
  readonly workloadId: string;
  readonly title: string;
  readonly vertical: WarpVertical;
  readonly kind: WarpWorkloadKind;
  readonly nodeCount: number;
  readonly phases: readonly DynamicWorkloadPhase[];
  readonly substrateClass: typeof WARP_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof WARP_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof WARP_PHYSICAL_BOARD_REQUIRED;
  readonly physicalChipStatus: typeof WARP_PHYSICAL_CHIP_STATUS;
}

export interface WarpClosedLoopStep {
  readonly phaseIndex: number;
  readonly phaseLabel: string;
  readonly stage1ObjectiveHotspots: readonly number[];
  readonly stage2PlannerDemandTotal: number;
  readonly stage2DetectedBottlenecks: readonly number[];
  readonly stage3MetricSha256: string;
  readonly stage3MetricVolumeDrift: number;
  readonly stage3MinEdgeWeight: number;
  readonly stage3MaxEdgeWeight: number;
  readonly stage3MinCholeskyPivot: number;
  readonly stage4EffectiveDistanceSum: number;
  readonly stage4DataMovementCost: number;
  readonly stage4BottleneckQueueDelay: number;
  readonly stage4TotalComputeCost: number;
  readonly stage4VerifiedUsefulOutcomes: number;
  readonly stage4OutputChecksumSha256: string;
  readonly stage5FeedbackMaxBottleneckLoad: number;
  readonly stage5RecalculationTriggered: boolean;
}

export interface StrategyExecutionSummary {
  readonly strategy: WarpStrategyId;
  readonly totalEffectiveDistance: number;
  readonly totalDataMovementCost: number;
  readonly totalBottleneckQueueDelay: number;
  readonly postBottleneckQueueDelay: number;
  readonly totalComputeCost: number;
  readonly totalVerifiedUsefulOutcomes: number;
  readonly outcomesPerComputeCost: number;
  readonly phaseOutputChecksums: readonly string[];
  readonly steps: readonly WarpClosedLoopStep[];
  readonly metrics: readonly ComputationalMetricTensor[];
}

export interface WarpBenchmarkComparison {
  readonly workloadId: string;
  readonly title: string;
  readonly vertical: WarpVertical;
  readonly kind: WarpWorkloadKind;
  readonly substrateClass: typeof WARP_SUBSTRATE_CLASS;
  readonly liveCustomerExecutionEligible: typeof WARP_LIVE_CUSTOMER_ELIGIBLE;
  readonly physicalBoardRequired: typeof WARP_PHYSICAL_BOARD_REQUIRED;
  readonly staticFixed: StrategyExecutionSummary;
  readonly conventionalScheduler: StrategyExecutionSummary;
  readonly dynamicWarp: StrategyExecutionSummary;
  readonly effectiveDistanceReductionVsStatic: number;
  readonly effectiveDistanceReductionVsScheduler: number;
  readonly dataMovementReductionVsStatic: number;
  readonly dataMovementReductionVsScheduler: number;
  readonly postBottleneckDelayReductionVsStatic: number;
  readonly postBottleneckDelayReductionVsScheduler: number;
  readonly warpGainVsStatic: number;
  readonly warpGainVsScheduler: number;
  readonly feedbackRecalculations: number;
  readonly outputExactMatchAcrossStrategies: boolean;
  readonly comparisonSha256: string;
}

export interface WarpOracleWorkloadCertificate {
  readonly oracleSchema: typeof WARP_ORACLE_SCHEMA;
  readonly workloadId: string;
  readonly certified: boolean;
  readonly phasesVerified: number;
  readonly allOutputsExactMatch: boolean;
  readonly allMetricsSymmetric: boolean;
  readonly allMetricsBounded: boolean;
  readonly allMetricsPositiveDefinite: boolean;
  readonly allMetricsVolumeConserved: boolean;
  readonly maxObservedVolumeDrift: number;
  readonly certificateSha256: string;
}

export interface NegativeTamperResult {
  readonly testId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly errorCode: WarpErrorCode | null;
}

export interface WarpGateResult {
  readonly id: "W1" | "W2" | "W3" | "W4" | "W5" | "W6" | "W7" | "W8";
  readonly title: string;
  readonly passed: boolean;
  readonly detail: string;
}

export function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function sealWithHash<T extends Record<string, unknown>>(
  unsigned: T,
): Readonly<T & { readonly sha256: string }> {
  return deepFreeze({
    ...unsigned,
    sha256: hashOf(unsigned),
  });
}

export function buildCanonicalWarpWorkloads(): readonly DynamicPhaseWorkload[] {
  const workloads: DynamicPhaseWorkload[] = [
    {
      workloadId: "warp-compute-sparse-dense-burst-v1",
      title: "Phase-Shifting Sparse-to-Dense Tensor Burst",
      vertical: "compute_silicon",
      kind: "sparse_dense_burst",
      nodeCount: MANIFOLD_NODE_COUNT,
      substrateClass: WARP_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: WARP_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: WARP_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: WARP_PHYSICAL_CHIP_STATUS,
      phases: [
        {
          phaseIndex: 0,
          label: "sparse-ingest-cluster-0-to-3",
          hotspotNodes: [0, 1, 12, 13],
          parallelRegions: [[0, 1, 12, 13], [2, 3, 14, 15]],
          injectedBottleneckNodes: [],
          bottleneckPenaltyFactor: 1.0,
          flows: [
            { source: 0, target: 12, dataVolume: 24, priorityWeight: 2.0 },
            { source: 1, target: 13, dataVolume: 22, priorityWeight: 1.9 },
            { source: 0, target: 13, dataVolume: 18, priorityWeight: 1.7 },
            { source: 2, target: 14, dataVolume: 16, priorityWeight: 1.5 },
            { source: 3, target: 15, dataVolume: 14, priorityWeight: 1.4 },
            { source: 4, target: 8, dataVolume: 6, priorityWeight: 1.0 },
          ],
          usefulOutcomeUnits: 1200,
          seed: 17801,
        },
        {
          phaseIndex: 1,
          label: "dense-contraction-bottleneck-injection",
          hotspotNodes: [4, 5, 10, 11],
          parallelRegions: [[4, 5, 10, 11], [6, 7, 8, 9]],
          injectedBottleneckNodes: [5, 10],
          bottleneckPenaltyFactor: 3.4,
          flows: [
            { source: 4, target: 10, dataVolume: 28, priorityWeight: 2.2 },
            { source: 5, target: 11, dataVolume: 26, priorityWeight: 2.1 },
            { source: 4, target: 11, dataVolume: 20, priorityWeight: 1.8 },
            { source: 6, target: 9, dataVolume: 18, priorityWeight: 1.6 },
            { source: 7, target: 8, dataVolume: 16, priorityWeight: 1.5 },
            { source: 0, target: 12, dataVolume: 8, priorityWeight: 1.0 },
          ],
          usefulOutcomeUnits: 1450,
          seed: 17802,
        },
        {
          phaseIndex: 2,
          label: "post-bottleneck-warp-bypass-recovery",
          hotspotNodes: [4, 6, 9, 11],
          parallelRegions: [[4, 6, 9, 11], [7, 8, 14, 15]],
          injectedBottleneckNodes: [5, 10],
          bottleneckPenaltyFactor: 3.2,
          flows: [
            { source: 4, target: 11, dataVolume: 30, priorityWeight: 2.3 },
            { source: 6, target: 9, dataVolume: 26, priorityWeight: 2.1 },
            { source: 4, target: 10, dataVolume: 18, priorityWeight: 1.6 },
            { source: 5, target: 11, dataVolume: 18, priorityWeight: 1.6 },
            { source: 7, target: 14, dataVolume: 16, priorityWeight: 1.5 },
            { source: 8, target: 15, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1600,
          seed: 17803,
        },
        {
          phaseIndex: 3,
          label: "cross-manifold-reduction-drain",
          hotspotNodes: [1, 7, 9, 15],
          parallelRegions: [[1, 7, 9, 15], [0, 6, 8, 14]],
          injectedBottleneckNodes: [5, 10],
          bottleneckPenaltyFactor: 2.8,
          flows: [
            { source: 1, target: 15, dataVolume: 28, priorityWeight: 2.2 },
            { source: 7, target: 9, dataVolume: 24, priorityWeight: 2.0 },
            { source: 0, target: 14, dataVolume: 22, priorityWeight: 1.9 },
            { source: 6, target: 8, dataVolume: 18, priorityWeight: 1.7 },
            { source: 5, target: 10, dataVolume: 10, priorityWeight: 1.2 },
            { source: 2, target: 12, dataVolume: 12, priorityWeight: 1.3 },
          ],
          usefulOutcomeUnits: 1550,
          seed: 17804,
        },
      ],
    },
    {
      workloadId: "warp-compute-relational-hotspot-v1",
      title: "Migrating Relational Join & Scatter-Gather",
      vertical: "compute_silicon",
      kind: "relational_hotspot",
      nodeCount: MANIFOLD_NODE_COUNT,
      substrateClass: WARP_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: WARP_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: WARP_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: WARP_PHYSICAL_CHIP_STATUS,
      phases: [
        {
          phaseIndex: 0,
          label: "hash-partition-scatter",
          hotspotNodes: [0, 4, 8, 12],
          parallelRegions: [[0, 4, 8, 12], [1, 5, 9, 13]],
          injectedBottleneckNodes: [],
          bottleneckPenaltyFactor: 1.0,
          flows: [
            { source: 0, target: 8, dataVolume: 26, priorityWeight: 2.0 },
            { source: 4, target: 12, dataVolume: 24, priorityWeight: 2.0 },
            { source: 0, target: 12, dataVolume: 20, priorityWeight: 1.8 },
            { source: 1, target: 9, dataVolume: 18, priorityWeight: 1.6 },
            { source: 5, target: 13, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1100,
          seed: 17811,
        },
        {
          phaseIndex: 1,
          label: "skewed-join-hub-bottleneck",
          hotspotNodes: [2, 6, 10, 14],
          parallelRegions: [[2, 6, 10, 14], [3, 7, 11, 15]],
          injectedBottleneckNodes: [6, 14],
          bottleneckPenaltyFactor: 3.6,
          flows: [
            { source: 2, target: 14, dataVolume: 30, priorityWeight: 2.3 },
            { source: 6, target: 10, dataVolume: 28, priorityWeight: 2.2 },
            { source: 2, target: 10, dataVolume: 22, priorityWeight: 1.9 },
            { source: 3, target: 15, dataVolume: 20, priorityWeight: 1.7 },
            { source: 7, target: 11, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1380,
          seed: 17812,
        },
        {
          phaseIndex: 2,
          label: "skew-bypass-rebalanced-join",
          hotspotNodes: [2, 7, 10, 15],
          parallelRegions: [[2, 7, 10, 15], [3, 8, 11, 12]],
          injectedBottleneckNodes: [6, 14],
          bottleneckPenaltyFactor: 3.3,
          flows: [
            { source: 2, target: 15, dataVolume: 28, priorityWeight: 2.2 },
            { source: 7, target: 10, dataVolume: 26, priorityWeight: 2.1 },
            { source: 3, target: 12, dataVolume: 22, priorityWeight: 1.9 },
            { source: 2, target: 14, dataVolume: 16, priorityWeight: 1.5 },
            { source: 6, target: 11, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1520,
          seed: 17813,
        },
        {
          phaseIndex: 3,
          label: "final-aggregate-gather",
          hotspotNodes: [3, 8, 11, 13],
          parallelRegions: [[3, 8, 11, 13], [0, 5, 9, 12]],
          injectedBottleneckNodes: [6, 14],
          bottleneckPenaltyFactor: 2.9,
          flows: [
            { source: 3, target: 13, dataVolume: 26, priorityWeight: 2.1 },
            { source: 8, target: 11, dataVolume: 24, priorityWeight: 2.0 },
            { source: 0, target: 12, dataVolume: 20, priorityWeight: 1.8 },
            { source: 5, target: 9, dataVolume: 18, priorityWeight: 1.6 },
            { source: 6, target: 14, dataVolume: 10, priorityWeight: 1.1 },
          ],
          usefulOutcomeUnits: 1460,
          seed: 17814,
        },
      ],
    },
    {
      workloadId: "warp-compute-parallel-cluster-wave-v1",
      title: "Parallel Fork-Join Regions with Mid-Run Congestion",
      vertical: "compute_silicon",
      kind: "parallel_cluster_wave",
      nodeCount: MANIFOLD_NODE_COUNT,
      substrateClass: WARP_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: WARP_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: WARP_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: WARP_PHYSICAL_CHIP_STATUS,
      phases: [
        {
          phaseIndex: 0,
          label: "fork-four-quadrant-waves",
          hotspotNodes: [0, 5, 10, 15],
          parallelRegions: [[0, 5, 10, 15], [3, 6, 9, 12]],
          injectedBottleneckNodes: [],
          bottleneckPenaltyFactor: 1.0,
          flows: [
            { source: 0, target: 15, dataVolume: 26, priorityWeight: 2.1 },
            { source: 5, target: 10, dataVolume: 24, priorityWeight: 2.0 },
            { source: 3, target: 12, dataVolume: 22, priorityWeight: 1.9 },
            { source: 6, target: 9, dataVolume: 20, priorityWeight: 1.8 },
            { source: 1, target: 14, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1320,
          seed: 17821,
        },
        {
          phaseIndex: 1,
          label: "diagonal-cross-traffic-bottleneck",
          hotspotNodes: [1, 6, 11, 12],
          parallelRegions: [[1, 6, 11, 12], [2, 7, 8, 13]],
          injectedBottleneckNodes: [1, 11],
          bottleneckPenaltyFactor: 3.5,
          flows: [
            { source: 1, target: 11, dataVolume: 30, priorityWeight: 2.3 },
            { source: 6, target: 12, dataVolume: 26, priorityWeight: 2.1 },
            { source: 2, target: 13, dataVolume: 22, priorityWeight: 1.9 },
            { source: 7, target: 8, dataVolume: 20, priorityWeight: 1.8 },
            { source: 1, target: 12, dataVolume: 18, priorityWeight: 1.6 },
          ],
          usefulOutcomeUnits: 1490,
          seed: 17822,
        },
        {
          phaseIndex: 2,
          label: "warp-regrouped-parallel-regions",
          hotspotNodes: [2, 6, 8, 12],
          parallelRegions: [[2, 6, 8, 12], [3, 7, 9, 13]],
          injectedBottleneckNodes: [1, 11],
          bottleneckPenaltyFactor: 3.2,
          flows: [
            { source: 2, target: 12, dataVolume: 28, priorityWeight: 2.2 },
            { source: 6, target: 8, dataVolume: 26, priorityWeight: 2.1 },
            { source: 3, target: 13, dataVolume: 24, priorityWeight: 2.0 },
            { source: 7, target: 9, dataVolume: 20, priorityWeight: 1.8 },
            { source: 1, target: 11, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1640,
          seed: 17823,
        },
        {
          phaseIndex: 3,
          label: "barrier-join-consolidation",
          hotspotNodes: [0, 4, 9, 14],
          parallelRegions: [[0, 4, 9, 14], [2, 7, 10, 15]],
          injectedBottleneckNodes: [1, 11],
          bottleneckPenaltyFactor: 2.7,
          flows: [
            { source: 0, target: 14, dataVolume: 26, priorityWeight: 2.1 },
            { source: 4, target: 9, dataVolume: 24, priorityWeight: 2.0 },
            { source: 2, target: 15, dataVolume: 22, priorityWeight: 1.9 },
            { source: 7, target: 10, dataVolume: 18, priorityWeight: 1.7 },
            { source: 1, target: 13, dataVolume: 12, priorityWeight: 1.3 },
          ],
          usefulOutcomeUnits: 1580,
          seed: 17824,
        },
      ],
    },
    {
      workloadId: "warp-robotics-sensor-fusion-shift-v1",
      title: "Shifting Perception-to-Control Sensor Fusion Pipeline",
      vertical: "physical_ai_robotics",
      kind: "robotics_sensor_fusion_shift",
      nodeCount: MANIFOLD_NODE_COUNT,
      substrateClass: WARP_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: WARP_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: WARP_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: WARP_PHYSICAL_CHIP_STATUS,
      phases: [
        {
          phaseIndex: 0,
          label: "lidar-vision-ingest-burst",
          hotspotNodes: [0, 3, 12, 15],
          parallelRegions: [[0, 3, 12, 15], [1, 2, 13, 14]],
          injectedBottleneckNodes: [],
          bottleneckPenaltyFactor: 1.0,
          flows: [
            { source: 0, target: 15, dataVolume: 24, priorityWeight: 2.0 },
            { source: 3, target: 12, dataVolume: 22, priorityWeight: 1.9 },
            { source: 1, target: 14, dataVolume: 18, priorityWeight: 1.7 },
            { source: 2, target: 13, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1050,
          seed: 17831,
        },
        {
          phaseIndex: 1,
          label: "obstacle-evasion-control-bottleneck",
          hotspotNodes: [4, 7, 8, 11],
          parallelRegions: [[4, 7, 8, 11], [5, 6, 9, 10]],
          injectedBottleneckNodes: [4, 8],
          bottleneckPenaltyFactor: 3.4,
          flows: [
            { source: 4, target: 11, dataVolume: 28, priorityWeight: 2.3 },
            { source: 7, target: 8, dataVolume: 26, priorityWeight: 2.1 },
            { source: 5, target: 10, dataVolume: 20, priorityWeight: 1.8 },
            { source: 6, target: 9, dataVolume: 18, priorityWeight: 1.6 },
          ],
          usefulOutcomeUnits: 1260,
          seed: 17832,
        },
        {
          phaseIndex: 2,
          label: "warp-realigned-actuator-loop",
          hotspotNodes: [5, 7, 9, 11],
          parallelRegions: [[5, 7, 9, 11], [6, 10, 14, 15]],
          injectedBottleneckNodes: [4, 8],
          bottleneckPenaltyFactor: 3.1,
          flows: [
            { source: 5, target: 11, dataVolume: 28, priorityWeight: 2.2 },
            { source: 7, target: 9, dataVolume: 24, priorityWeight: 2.0 },
            { source: 6, target: 15, dataVolume: 20, priorityWeight: 1.8 },
            { source: 4, target: 8, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1390,
          seed: 17833,
        },
        {
          phaseIndex: 3,
          label: "stabilized-trajectory-commit",
          hotspotNodes: [2, 6, 10, 14],
          parallelRegions: [[2, 6, 10, 14], [3, 7, 11, 15]],
          injectedBottleneckNodes: [4, 8],
          bottleneckPenaltyFactor: 2.6,
          flows: [
            { source: 2, target: 14, dataVolume: 24, priorityWeight: 2.0 },
            { source: 6, target: 10, dataVolume: 22, priorityWeight: 1.9 },
            { source: 3, target: 15, dataVolume: 18, priorityWeight: 1.7 },
            { source: 7, target: 11, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1340,
          seed: 17834,
        },
      ],
    },
    {
      workloadId: "warp-telematics-fleet-surge-v1",
      title: "Regional Fleet Surge & Policy-Aggregation Shift",
      vertical: "telematics_governance",
      kind: "telematics_fleet_surge",
      nodeCount: MANIFOLD_NODE_COUNT,
      substrateClass: WARP_SUBSTRATE_CLASS,
      liveCustomerExecutionEligible: WARP_LIVE_CUSTOMER_ELIGIBLE,
      physicalBoardRequired: WARP_PHYSICAL_BOARD_REQUIRED,
      physicalChipStatus: WARP_PHYSICAL_CHIP_STATUS,
      phases: [
        {
          phaseIndex: 0,
          label: "west-corridor-telemetry-ingest",
          hotspotNodes: [0, 2, 8, 10],
          parallelRegions: [[0, 2, 8, 10], [1, 3, 9, 11]],
          injectedBottleneckNodes: [],
          bottleneckPenaltyFactor: 1.0,
          flows: [
            { source: 0, target: 10, dataVolume: 24, priorityWeight: 2.0 },
            { source: 2, target: 8, dataVolume: 22, priorityWeight: 1.9 },
            { source: 1, target: 11, dataVolume: 18, priorityWeight: 1.6 },
            { source: 3, target: 9, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1080,
          seed: 17841,
        },
        {
          phaseIndex: 1,
          label: "governance-audit-bottleneck-surge",
          hotspotNodes: [3, 7, 12, 15],
          parallelRegions: [[3, 7, 12, 15], [2, 6, 13, 14]],
          injectedBottleneckNodes: [7, 12],
          bottleneckPenaltyFactor: 3.5,
          flows: [
            { source: 3, target: 12, dataVolume: 30, priorityWeight: 2.3 },
            { source: 7, target: 15, dataVolume: 26, priorityWeight: 2.1 },
            { source: 2, target: 14, dataVolume: 20, priorityWeight: 1.8 },
            { source: 6, target: 13, dataVolume: 18, priorityWeight: 1.6 },
          ],
          usefulOutcomeUnits: 1310,
          seed: 17842,
        },
        {
          phaseIndex: 2,
          label: "warp-routed-policy-aggregation",
          hotspotNodes: [2, 6, 13, 15],
          parallelRegions: [[2, 6, 13, 15], [0, 5, 11, 14]],
          injectedBottleneckNodes: [7, 12],
          bottleneckPenaltyFactor: 3.1,
          flows: [
            { source: 2, target: 15, dataVolume: 28, priorityWeight: 2.2 },
            { source: 6, target: 13, dataVolume: 24, priorityWeight: 2.0 },
            { source: 0, target: 14, dataVolume: 20, priorityWeight: 1.8 },
            { source: 3, target: 12, dataVolume: 14, priorityWeight: 1.4 },
          ],
          usefulOutcomeUnits: 1440,
          seed: 17843,
        },
        {
          phaseIndex: 3,
          label: "tamper-evident-receipt-commit",
          hotspotNodes: [1, 5, 9, 13],
          parallelRegions: [[1, 5, 9, 13], [0, 4, 8, 12]],
          injectedBottleneckNodes: [7, 12],
          bottleneckPenaltyFactor: 2.7,
          flows: [
            { source: 1, target: 13, dataVolume: 26, priorityWeight: 2.1 },
            { source: 5, target: 9, dataVolume: 22, priorityWeight: 1.9 },
            { source: 0, target: 14, dataVolume: 18, priorityWeight: 1.7 },
            { source: 4, target: 10, dataVolume: 16, priorityWeight: 1.5 },
          ],
          usefulOutcomeUnits: 1400,
          seed: 17844,
        },
      ],
    },
  ];
  return deepFreeze(workloads);
}
