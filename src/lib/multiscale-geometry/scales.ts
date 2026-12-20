/**
 * aethel.multiscale-geometry/1 — 5-Scale Geometry Operators, Cross-Scale Coupling,
 * Cholesky SPD + Exact Volume-Conserved Projection, and Physical-Board Calibration Guard.
 *
 * Reuses M178's proven Cholesky SPD and bounded volume-conservation math without
 * modifying any M178 file.
 */
import { deepFreeze, hashOf } from "../execution-protocol/contract";
import {
  choleskyPositiveDefiniteCheck,
  computeUpperTriangleVolume,
  projectBoundedVolumeConserving,
  sealMetricTensor,
  warpShapingFunction,
} from "../warp-geometry/metric";
import type { ComputationalMetricTensor } from "../warp-geometry/contract";
import {
  ACTIVE_VIRTUAL_SCALES,
  MULTISCALE_BOARD_STATUS,
  MULTISCALE_CONTRACTION_FLOOR,
  MULTISCALE_DILATION_CEILING,
  MULTISCALE_GEOMETRY_SCHEMA,
  MULTISCALE_PHYSICAL_BOARD_REQUIRED,
  MULTISCALE_PHYSICAL_CHIP_STATUS,
  MULTISCALE_VOLUME_TOLERANCE,
  MultiscaleGeometryError,
  SCALE_NODE_COUNTS,
  round6,
  type ActiveVirtualScaleId,
  type MultiscaleMetricBundle,
  type PhysicalBoardCalibrationBoundary,
  type PhysicalBoardCalibrationIngestionCandidate,
  type ScaleTrafficEdge,
} from "./contract";

/**
 * Builds the baseline static metric g^(s,0)_ij for each active virtual scale.
 *   - operation (4 nodes): 2-node micro-op fusion pairs
 *   - processing_unit (6 nodes): 3-node lane clusters
 *   - interconnect_memory (8 nodes): 4-node memory/NoC banks
 *   - whole_chip (16 nodes): 4x4 tetrahedral/tetrix chip clusters
 */
export function buildScaleBaselineWeights(scaleId: ActiveVirtualScaleId): number[][] {
  const n = SCALE_NODE_COUNTS[scaleId];
  const clusterSize =
    scaleId === "operation"
      ? 2
      : scaleId === "processing_unit"
        ? 3
        : 4;
  const weights: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    const row: number[] = [];
    const ci = Math.floor(i / clusterSize);
    for (let j = 0; j < n; j += 1) {
      if (i === j) {
        row.push(1.0);
      } else {
        const cj = Math.floor(j / clusterSize);
        const diff = Math.abs(ci - cj);
        if (diff === 0) {
          row.push(1.0);
        } else if (diff === 1) {
          row.push(2.0);
        } else {
          row.push(3.0);
        }
      }
    }
    weights.push(row);
  }
  return weights;
}

export function buildScaleBaselineTensor(
  scaleId: ActiveVirtualScaleId,
  phaseIndex: number,
): ComputationalMetricTensor {
  const base = buildScaleBaselineWeights(scaleId);
  const baseVol = computeUpperTriangleVolume(base);
  return sealMetricTensor(phaseIndex, base, baseVol);
}

/**
 * Constructs Scale 5: physical_board_calibrated schema & boundary descriptor.
 * Explicitly marks every hardware slot UNMEASURED_NEEDS_REAL_BOARD with zero
 * fabricated measurements.
 */
export function buildPhysicalBoardCalibrationBoundary(): PhysicalBoardCalibrationBoundary {
  const core = {
    scaleId: "physical_board_calibrated" as const,
    boardStatus: MULTISCALE_BOARD_STATUS,
    liveBoardMeasurementsPresent: false as const,
    physicalBoardRequired: MULTISCALE_PHYSICAL_BOARD_REQUIRED,
    physicalChipStatus: MULTISCALE_PHYSICAL_CHIP_STATUS,
    ingestionMode: "SCHEMA_AND_FAIL_CLOSED_GUARD_ONLY" as const,
    calibrationSlots: [
      {
        slotId: "thermal_envelope" as const,
        unit: "degC",
        status: "UNMEASURED_NEEDS_REAL_BOARD" as const,
        measuredValue: null,
        hardwareAttestationSha256: null,
      },
      {
        slotId: "power_delivery_impedance" as const,
        unit: "mOhm",
        status: "UNMEASURED_NEEDS_REAL_BOARD" as const,
        measuredValue: null,
        hardwareAttestationSha256: null,
      },
      {
        slotId: "off_chip_link_latency" as const,
        unit: "ns",
        status: "UNMEASURED_NEEDS_REAL_BOARD" as const,
        measuredValue: null,
        hardwareAttestationSha256: null,
      },
      {
        slotId: "clock_skew_bounds" as const,
        unit: "ps",
        status: "UNMEASURED_NEEDS_REAL_BOARD" as const,
        measuredValue: null,
        hardwareAttestationSha256: null,
      },
    ] as const,
  };
  return deepFreeze({
    ...core,
    boundarySha256: hashOf(core),
  });
}

/**
 * Fail-closed ingestion validator for Scale 5 (physical_board_calibrated).
 * In Virtual Silicon mode (no physical board present), any candidate claiming
 * live board measurements or supplying numeric board readings is strictly rejected.
 */
export function validatePhysicalBoardCalibrationEnvelope(
  candidate: PhysicalBoardCalibrationIngestionCandidate,
): PhysicalBoardCalibrationBoundary {
  const hasAnyNumericReading =
    candidate.measuredThermalC !== undefined && candidate.measuredThermalC !== null ||
    candidate.measuredImpedanceMohm !== undefined && candidate.measuredImpedanceMohm !== null ||
    candidate.measuredLinkLatencyNs !== undefined && candidate.measuredLinkLatencyNs !== null ||
    candidate.measuredClockSkewPs !== undefined && candidate.measuredClockSkewPs !== null;

  if (
    candidate.boardStatus !== "NEEDS_REAL_BOARD" ||
    candidate.liveBoardMeasurementsPresent ||
    candidate.hardwareAttestationSha256 !== null ||
    hasAnyNumericReading
  ) {
    throw new MultiscaleGeometryError(
      "REJECTED_FABRICATED_PHYSICAL_BOARD_CLAIM",
      "Scale 5 physical_board_calibrated requires a certified physical board; fabricated or unattested board measurements are rejected fail-closed.",
    );
  }
  return buildPhysicalBoardCalibrationBoundary();
}

/**
 * Projects a desired symmetric upper-triangle edge-weight matrix for a single scale
 * onto the bounded Cholesky-SPD volume-conserved manifold.
 */
export function projectScaleMetricTensor(
  scaleId: ActiveVirtualScaleId,
  phaseIndex: number,
  rawEdgeWeights: readonly (readonly number[])[],
): ComputationalMetricTensor {
  const n = SCALE_NODE_COUNTS[scaleId];
  const baseline = buildScaleBaselineWeights(scaleId);
  const baselineVolume = computeUpperTriangleVolume(baseline);

  const upperRaw: number[] = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      upperRaw.push(0.5 * (rawEdgeWeights[i][j] + rawEdgeWeights[j][i]));
    }
  }

  const projectedUpper = projectBoundedVolumeConserving(
    upperRaw,
    baselineVolume,
    MULTISCALE_CONTRACTION_FLOOR,
    MULTISCALE_DILATION_CEILING,
  );

  const matrix: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(1.0));
  let idx = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const val = projectedUpper[idx];
      matrix[i][j] = val;
      matrix[j][i] = val;
      idx += 1;
    }
  }

  const tensor = sealMetricTensor(phaseIndex, matrix, baselineVolume);
  const chol = choleskyPositiveDefiniteCheck(tensor.inducedRiemannianTensor);
  if (!chol.positiveDefinite) {
    throw new MultiscaleGeometryError(
      "REJECTED_METRIC_NOT_POSITIVE_DEFINITE",
      "Scale " + scaleId + " failed Cholesky SPD verification",
    );
  }
  if (tensor.volumeDrift > MULTISCALE_VOLUME_TOLERANCE) {
    throw new MultiscaleGeometryError(
      "REJECTED_METRIC_VOLUME_NOT_CONSERVED",
      "Scale " + scaleId + " volume drift exceeded tolerance: " + String(tensor.volumeDrift),
    );
  }
  return tensor;
}

/**
 * Computes shortest effective computational distance dTau across all pairs
 * using Floyd-Warshall over the scale's metric edge weights g^(s)_ij.
 */
export function computeScaleShortestDistances(
  edgeWeights: readonly (readonly number[])[],
): number[][] {
  const n = edgeWeights.length;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : edgeWeights[i][j])),
  );
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const throughK = dist[i][k] + dist[k][j];
        if (throughK < dist[i][j]) {
          dist[i][j] = throughK;
        }
      }
    }
  }
  return dist;
}

/**
 * Evaluates a scale's traffic edges under a metric tensor, returning weighted
 * effective computational distance dTau and bottleneck congestion delay.
 */
export function evaluateScaleTraffic(
  tensor: ComputationalMetricTensor,
  traffic: readonly ScaleTrafficEdge[],
  bottleneckNodes: readonly number[],
): { readonly effectiveDistance: number; readonly congestionDelay: number } {
  const shortest = computeScaleShortestDistances(tensor.edgeWeights);
  const bottleneckSet = new Set<number>(bottleneckNodes);
  let totalDist = 0;
  let congestionDelay = 0;

  for (const edge of traffic) {
    const dTau = shortest[edge.source][edge.target];
    const weighted = edge.demand * edge.priority * dTau;
    totalDist += weighted;

    // Congestion penalty is high when traffic crosses a bottleneck node whose incident
    // metric edges are still contracted (attracting flow) rather than dilated (rerouting flow).
    const directWeight = tensor.edgeWeights[edge.source][edge.target];
    const touchesBottleneck =
      bottleneckSet.has(edge.source) || bottleneckSet.has(edge.target);
    if (touchesBottleneck) {
      // Dilating bottleneck edges (higher directWeight -> flow reroutes around) lowers congestion
      const rerouteRelief = Math.min(2.8, Math.max(0.4, directWeight));
      congestionDelay += (edge.demand * edge.priority) / rerouteRelief;
    } else if (directWeight > 2.0) {
      // Slight queueing penalty if a high-demand non-bottleneck corridor is left uncontracted
      congestionDelay += 0.12 * edge.demand * (directWeight - 1.5);
    }
  }

  return {
    effectiveDistance: round6(totalDist),
    congestionDelay: round6(congestionDelay),
  };
}

/**
 * Aggregates per-scale demand intensity (normalized scalar pressure) to feed
 * cross-scale coupling between the 4 active virtual scales.
 */
export function computeScalePressureVector(
  scaleTraffic: Readonly<Record<ActiveVirtualScaleId, readonly ScaleTrafficEdge[]>>,
): readonly number[] {
  return ACTIVE_VIRTUAL_SCALES.map((scaleId) => {
    const edges = scaleTraffic[scaleId];
    let sum = 0;
    for (const e of edges) {
      sum += e.demand * e.priority;
    }
    const maxRef = SCALE_NODE_COUNTS[scaleId] * 12;
    return round6(Math.min(1.5, sum / maxRef));
  });
}

/**
 * M178-style reactive hand-designed shaping rule applied independently at a single scale
 * using only the previous phase's observed traffic and bottlenecks (no anticipation,
 * no cross-scale coupling).
 */
export function buildM178ReactiveScaleTensor(
  scaleId: ActiveVirtualScaleId,
  phaseIndex: number,
  observedTraffic: readonly ScaleTrafficEdge[],
  observedBottlenecks: readonly number[],
): ComputationalMetricTensor {
  const n = SCALE_NODE_COUNTS[scaleId];
  const base = buildScaleBaselineWeights(scaleId);
  const bottleneckSet = new Set<number>(observedBottlenecks);

  const demandMatrix: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  let maxDemand = 1e-6;
  for (const e of observedTraffic) {
    const v = e.demand * e.priority;
    demandMatrix[e.source][e.target] += v;
    demandMatrix[e.target][e.source] += v;
    if (demandMatrix[e.source][e.target] > maxDemand) {
      maxDemand = demandMatrix[e.source][e.target];
    }
  }

  const raw: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return 1.0;
      const normDemand = demandMatrix[i][j] / maxDemand;
      const radialDist = (1.0 - normDemand) * 2.2;
      const shape = warpShapingFunction(radialDist);
      let w = base[i][j] * (1.0 - 0.52 * shape) + 0.42 * (1.0 - shape);
      if (bottleneckSet.has(i) || bottleneckSet.has(j)) {
        w += 0.75;
      }
      return w;
    }),
  );

  return projectScaleMetricTensor(scaleId, phaseIndex, raw);
}

/**
 * Seals all 4 active virtual-silicon scale tensors plus Scale 5 (NEEDS_REAL_BOARD)
 * into a single verified MultiscaleMetricBundle.
 */
export function sealMultiscaleMetricBundle(
  phaseIndex: number,
  activeScales: Readonly<Record<ActiveVirtualScaleId, ComputationalMetricTensor>>,
  crossScaleCoupling: readonly (readonly number[])[],
): MultiscaleMetricBundle {
  const physicalBoardBoundary = buildPhysicalBoardCalibrationBoundary();
  let maxDrift = 0;
  let allSpd = true;
  for (const scaleId of ACTIVE_VIRTUAL_SCALES) {
    const tensor = activeScales[scaleId];
    if (tensor.volumeDrift > maxDrift) maxDrift = tensor.volumeDrift;
    if (!tensor.isPositiveDefinite) allSpd = false;
  }

  const core = {
    schema: MULTISCALE_GEOMETRY_SCHEMA,
    phaseIndex,
    activeScales,
    physicalBoardBoundary,
    crossScaleCoupling: crossScaleCoupling.map((row) => row.map((v) => round6(v))),
    maxVolumeDriftAcrossScales: round6(maxDrift),
    allScalesPositiveDefinite: allSpd,
  };
  return deepFreeze({
    ...core,
    bundleSha256: hashOf(core),
  });
}
