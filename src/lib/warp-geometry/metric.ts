/**
 * aethel.warp-geometry/1 — Computational Metric Tensor Math & Alcubierre Shaping Field.
 *
 * Implements:
 *   1. Smooth bounded Alcubierre-style warp shaping function f(r_s; sigma, R) in [0, 1].
 *   2. Baseline 16-node tetrahedral/tetrix static metric g^(0)_ij.
 *   3. Volume-conserving dynamic metric update g_ij(x, t) via bounded simplex projection.
 *   4. Induced symmetric positive-definite Riemannian tensor + Cholesky pivot verification.
 *   5. Effective computational distance dTau and shortest-effective-path routing.
 */
import { deepFreeze, hashOf } from "../execution-protocol/contract";
import {
  MANIFOLD_CLUSTER_SIZE,
  MANIFOLD_NODE_COUNT,
  WARP_CONTRACTION_FLOOR,
  WARP_DILATION_CEILING,
  WARP_SHAPING_RADIUS,
  WARP_SHAPING_SIGMA,
  WARP_VOLUME_TOLERANCE,
  round6,
  type ComputationalMetricTensor,
  type DynamicWorkloadPhase,
} from "./contract";

/**
 * Alcubierre-inspired smooth top-hat warp shaping function:
 *   f(r_s) = (tanh(sigma * (r_s + R)) - tanh(sigma * (r_s - R))) / (2 * tanh(sigma * R))
 * Returns a smooth value in [0, 1], peaking at 1.0 when r_s = 0 (center of the warp bubble).
 */
export function warpShapingFunction(
  radialDistance: number,
  sigma: number = WARP_SHAPING_SIGMA,
  radius: number = WARP_SHAPING_RADIUS,
): number {
  const r = Math.max(0, radialDistance);
  const denom = 2 * Math.tanh(sigma * radius);
  if (denom <= 0) return 0;
  const raw = (Math.tanh(sigma * (r + radius)) - Math.tanh(sigma * (r - radius))) / denom;
  return Math.max(0, Math.min(1, raw));
}

export function buildBaselineEdgeWeights(nodeCount: number = MANIFOLD_NODE_COUNT): number[][] {
  const weights: number[][] = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const row: number[] = [];
    const ci = Math.floor(i / MANIFOLD_CLUSTER_SIZE);
    for (let j = 0; j < nodeCount; j += 1) {
      if (i === j) {
        row.push(1.0);
      } else {
        const cj = Math.floor(j / MANIFOLD_CLUSTER_SIZE);
        const clusterDiff = Math.abs(ci - cj);
        if (clusterDiff === 0) {
          row.push(1.0);
        } else if (clusterDiff === 1) {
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

export function computeUpperTriangleVolume(weights: readonly (readonly number[])[]): number {
  const n = weights.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      sum += weights[i][j];
    }
  }
  return sum;
}

/**
 * Constructs the induced N x N symmetric positive-definite Riemannian tensor M(t)
 * from pairwise metric edge weights g_ij(t):
 *   M_ii = 1.0 + sum_{j != i} (1 / g_ij)
 *   M_ij = -0.05 / g_ij   (i != j)
 * Strict diagonal dominance guarantees M(t) > 0 whenever g_ij > 0.
 */
export function buildInducedRiemannianTensor(
  edgeWeights: readonly (readonly number[])[],
): number[][] {
  const n = edgeWeights.length;
  const tensor: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    let diag = 1.0;
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      const w = edgeWeights[i][j];
      const inv = w > 0 ? 1 / w : 0;
      diag += inv;
      tensor[i][j] = round6(-0.05 * inv);
    }
    tensor[i][i] = round6(diag);
  }
  return tensor;
}

/**
 * Performs Cholesky decomposition A = L L^T to certify strict positive-definiteness.
 * Returns { positiveDefinite, minPivot }.
 */
export function choleskyPositiveDefiniteCheck(
  matrix: readonly (readonly number[])[],
): { readonly positiveDefinite: boolean; readonly minPivot: number } {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  let minPivot = Number.POSITIVE_INFINITY;

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let sum = 0;
      for (let k = 0; k < j; k += 1) {
        sum += L[i][k] * L[j][k];
      }
      if (i === j) {
        const val = matrix[i][i] - sum;
        if (!(val > 0) || !Number.isFinite(val)) {
          return { positiveDefinite: false, minPivot: 0 };
        }
        const pivot = Math.sqrt(val);
        L[i][j] = pivot;
        if (pivot < minPivot) minPivot = pivot;
      } else {
        if (L[j][j] === 0) return { positiveDefinite: false, minPivot: 0 };
        L[i][j] = (matrix[i][j] - sum) / L[j][j];
      }
    }
  }
  return {
    positiveDefinite: Number.isFinite(minPivot) && minPivot > 0,
    minPivot: round6(minPivot),
  };
}

/**
 * Projects an array of desired upper-triangle edge weights onto the box-constrained
 * hyperplane { x_k in [lo, hi] : sum_k x_k = targetSum } using exact deterministic
 * bisection on the Lagrange multiplier lambda: x_k(lambda) = clamp(raw_k + lambda, lo, hi).
 */
export function projectBoundedVolumeConserving(
  rawEdges: readonly number[],
  targetSum: number,
  lo: number = WARP_CONTRACTION_FLOOR,
  hi: number = WARP_DILATION_CEILING,
): number[] {
  let lowLambda = -10.0;
  let highLambda = 10.0;
  const evalSum = (lam: number): number => {
    let s = 0;
    for (let k = 0; k < rawEdges.length; k += 1) {
      const v = rawEdges[k] + lam;
      s += v < lo ? lo : v > hi ? hi : v;
    }
    return s;
  };

  for (let iter = 0; iter < 80; iter += 1) {
    const mid = 0.5 * (lowLambda + highLambda);
    if (evalSum(mid) < targetSum) {
      lowLambda = mid;
    } else {
      highLambda = mid;
    }
  }

  const lam = 0.5 * (lowLambda + highLambda);
  const projected = rawEdges.map((v) => {
    const c = v + lam;
    return c < lo ? lo : c > hi ? hi : c;
  });

  // Final deterministic micro-correction on the interior slack element so drift < 1e-12
  let sum = 0;
  for (let k = 0; k < projected.length; k += 1) sum += projected[k];
  const residual = targetSum - sum;
  if (Math.abs(residual) > 0) {
    for (let k = 0; k < projected.length; k += 1) {
      const candidate = projected[k] + residual;
      if (candidate >= lo && candidate <= hi) {
        projected[k] = candidate;
        break;
      }
    }
  }
  return projected;
}

export function sealMetricTensor(
  phaseIndex: number,
  edgeWeights: readonly (readonly number[])[],
  baselineVolume: number,
): ComputationalMetricTensor {
  const n = edgeWeights.length;
  let symmetric = true;
  let minW = Number.POSITIVE_INFINITY;
  let maxW = Number.NEGATIVE_INFINITY;

  const roundedWeights: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => round6(edgeWeights[i][j])),
  );

  // Enforce exact upper-triangle conservation after 6-decimal rounding
  const roundedVol = computeUpperTriangleVolume(roundedWeights);
  const roundingResidual = round6(baselineVolume - roundedVol);
  if (Math.abs(roundingResidual) > 0 && Math.abs(roundingResidual) < 0.01) {
    outer: for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const adj = round6(roundedWeights[i][j] + roundingResidual);
        if (adj >= WARP_CONTRACTION_FLOOR && adj <= WARP_DILATION_CEILING) {
          roundedWeights[i][j] = adj;
          roundedWeights[j][i] = adj;
          break outer;
        }
      }
    }
  }

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const w = roundedWeights[i][j];
      if (Math.abs(w - roundedWeights[j][i]) > 1e-9) symmetric = false;
      if (i !== j) {
        if (w < minW) minW = w;
        if (w > maxW) maxW = w;
      }
    }
  }

  const totalMetricVolume = round6(computeUpperTriangleVolume(roundedWeights));
  const volumeDrift = round6(Math.abs(totalMetricVolume - baselineVolume));
  const induced = buildInducedRiemannianTensor(roundedWeights);
  const chol = choleskyPositiveDefiniteCheck(induced);

  const unsigned = {
    nodeCount: n,
    phaseIndex,
    edgeWeights: roundedWeights,
    inducedRiemannianTensor: induced,
    minEdgeWeight: round6(minW),
    maxEdgeWeight: round6(maxW),
    minCholeskyPivot: chol.minPivot,
    isSymmetric: symmetric,
    isPositiveDefinite: chol.positiveDefinite,
    totalMetricVolume,
    baselineMetricVolume: round6(baselineVolume),
    volumeDrift,
  };

  return deepFreeze({
    ...unsigned,
    metricSha256: hashOf(unsigned),
  });
}

export function buildBaselineMetricTensor(
  phaseIndex: number = 0,
  nodeCount: number = MANIFOLD_NODE_COUNT,
): ComputationalMetricTensor {
  const baseWeights = buildBaselineEdgeWeights(nodeCount);
  const baseVol = computeUpperTriangleVolume(baseWeights);
  return sealMetricTensor(phaseIndex, baseWeights, baseVol);
}

/**
 * Updates the computational metric g_ij(x, t) for a phase using:
 *   - Active phase traffic demand & priority
 *   - Parallel region co-locality grouping
 *   - Prior-phase bottleneck feedback (dilating congested links, contracting bypass corridors)
 *   - Alcubierre shaping envelope f(r_s; sigma, R)
 *   - Exact global metric-volume conservation via bounded simplex projection.
 */
export function updateComputationalMetric(
  prevMetric: ComputationalMetricTensor,
  phase: DynamicWorkloadPhase,
  bottleneckFeedback: readonly number[],
): ComputationalMetricTensor {
  const n = prevMetric.nodeCount;
  const baseWeights = buildBaselineEdgeWeights(n);
  const targetVolume = computeUpperTriangleVolume(baseWeights);

  // Build symmetric pairwise demand intensity from Workspace A phase flows
  const demand: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  let maxDemand = 1;
  for (const f of phase.flows) {
    const score = f.dataVolume * f.priorityWeight;
    demand[f.source][f.target] += score;
    demand[f.target][f.source] += score;
    if (demand[f.source][f.target] > maxDemand) maxDemand = demand[f.source][f.target];
  }

  // Parallel region membership lookup
  const sameParallelRegion = (u: number, v: number): boolean => {
    for (const region of phase.parallelRegions) {
      if (region.includes(u) && region.includes(v)) return true;
    }
    return false;
  };

  const hotspotSet = new Set<number>(phase.hotspotNodes);
  const rawUpper: number[] = [];

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const baseW = baseWeights[i][j];
      const prevW = prevMetric.edgeWeights[i][j];
      const normDemand = demand[i][j] / maxDemand;
      const inParallel = sameParallelRegion(i, j);
      const bothHotspot = hotspotSet.has(i) && hotspotSet.has(j);
      const bottleneckPressure = (bottleneckFeedback[i] ?? 0) + (bottleneckFeedback[j] ?? 0);

      // Compute radial coordinate r_s relative to active computational bubble center
      let r_s = 2.6;
      if (normDemand > 0) {
        r_s = Math.max(0, 1.4 - 1.35 * normDemand);
      }
      if (inParallel) {
        r_s = Math.max(0, r_s - 0.55);
      }
      if (bothHotspot) {
        r_s = Math.max(0, r_s - 0.35);
      }

      const shaping = warpShapingFunction(r_s, WARP_SHAPING_SIGMA, WARP_SHAPING_RADIUS);

      // Active high-demand / parallel / non-congested corridors contract;
      // bottleneck-congested or cold corridors dilate to conserve global metric volume.
      let desired: number;
      if (bottleneckPressure > 0.65) {
        // Dilate congested bottleneck incident links so shortest-effective-path routes bypass them
        const dilation = 1.0 + Math.min(1.6, 0.85 * bottleneckPressure);
        desired = baseW * dilation;
      } else if (shaping > 0.35) {
        // Contract high-locality warp bubble corridors (bounded above WARP_CONTRACTION_FLOOR)
        const contractionFactor = 1.0 - 0.78 * shaping;
        desired = Math.max(WARP_CONTRACTION_FLOOR, baseW * contractionFactor);
      } else {
        // Gently relax cold corridors toward slightly dilated compensation
        desired = 0.7 * (baseW * 1.25) + 0.3 * prevW;
      }

      rawUpper.push(desired);
    }
  }

  const conservedUpper = projectBoundedVolumeConserving(
    rawUpper,
    targetVolume,
    WARP_CONTRACTION_FLOOR,
    WARP_DILATION_CEILING,
  );

  const nextWeights: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(1.0));
  let idx = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const w = conservedUpper[idx];
      nextWeights[i][j] = w;
      nextWeights[j][i] = w;
      idx += 1;
    }
  }

  const sealed = sealMetricTensor(phase.phaseIndex, nextWeights, targetVolume);
  if (sealed.volumeDrift > WARP_VOLUME_TOLERANCE) {
    throw new Error("Metric volume drift exceeded tolerance: " + String(sealed.volumeDrift));
  }
  return sealed;
}

/**
 * Computes shortest effective computational path dTau between source and target
 * over edgeWeights (where edge cost = sqrt(g_ij) * nodeCongestionMultiplier).
 */
export function shortestEffectivePath(
  edgeWeights: readonly (readonly number[])[],
  source: number,
  target: number,
  nodeCongestionPenalty: readonly number[],
): { readonly effectiveDistance: number; readonly path: readonly number[] } {
  const n = edgeWeights.length;
  const dist = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  dist[source] = 0;

  for (let step = 0; step < n; step += 1) {
    let u = -1;
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i += 1) {
      if (!visited[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === target) break;
    visited[u] = true;

    for (let v = 0; v < n; v += 1) {
      if (visited[v] || u === v) continue;
      // dTau along edge (u, v): sqrt(g_uv) * congestion factor on destination/transit node
      const dTau = Math.sqrt(edgeWeights[u][v]);
      const transitPenalty = v === target ? 1.0 : 1.0 + 0.35 * (nodeCongestionPenalty[v] ?? 0);
      const cand = dist[u] + dTau * transitPenalty;
      if (cand < dist[v]) {
        dist[v] = cand;
        prev[v] = u;
      }
    }
  }

  const path: number[] = [];
  let cur = target;
  while (cur !== -1) {
    path.push(cur);
    if (cur === source) break;
    cur = prev[cur];
  }
  path.reverse();
  return {
    effectiveDistance: dist[target],
    path,
  };
}
