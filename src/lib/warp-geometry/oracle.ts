/**
 * independent-warp-oracle/1 — Independent Reference Verifier for aethel.warp-geometry/1.
 *
 * Zero shared solver internals with engine.ts or metric.ts.
 * Independently verifies:
 *   1. Exact Int32 phase outputs + SHA-256 checksums from raw workload descriptors.
 *   2. Metric symmetry g_ij = g_ji.
 *   3. Strict contraction/dilation bounds [0.25, 4.0].
 *   4. Strict positive-definiteness of the induced Riemannian tensor via independent Cholesky.
 *   5. Global metric-volume conservation |sum_{i<j} g_ij(t) - V_0| <= 1e-6.
 *   6. Fail-closed rejection of negative/unphysical metrics, volume-cheat metrics, and output tampers.
 */
import { createHash } from "node:crypto";
import { deepFreeze, hashOf } from "../execution-protocol/contract";
import {
  MANIFOLD_CLUSTER_SIZE,
  WARP_CONTRACTION_FLOOR,
  WARP_DILATION_CEILING,
  WARP_LIVE_CUSTOMER_ELIGIBLE,
  WARP_ORACLE_SCHEMA,
  WARP_PHYSICAL_BOARD_REQUIRED,
  WARP_SUBSTRATE_CLASS,
  WARP_VOLUME_TOLERANCE,
  WarpGeometryError,
  round6,
  type ComputationalMetricTensor,
  type DynamicPhaseWorkload,
  type DynamicWorkloadPhase,
  type NegativeTamperResult,
  type WarpBenchmarkComparison,
  type WarpErrorCode,
  type WarpOracleWorkloadCertificate,
} from "./contract";

function independentExpectedBaselineVolume(nodeCount: number): number {
  let vol = 0;
  for (let i = 0; i < nodeCount; i += 1) {
    const ci = Math.floor(i / MANIFOLD_CLUSTER_SIZE);
    for (let j = i + 1; j < nodeCount; j += 1) {
      const cj = Math.floor(j / MANIFOLD_CLUSTER_SIZE);
      const diff = Math.abs(ci - cj);
      vol += diff === 0 ? 1.0 : diff === 1 ? 2.0 : 3.0;
    }
  }
  return vol;
}

function independentPhaseOutputChecksum(phase: DynamicWorkloadPhase): string {
  const buf = new Int32Array(64);
  for (let lane = 0; lane < 64; lane += 1) {
    let acc = (phase.seed * 31 + lane * 17 + phase.phaseIndex * 97) | 0;
    for (let fIdx = 0; fIdx < phase.flows.length; fIdx += 1) {
      const f = phase.flows[fIdx];
      const term =
        ((f.source + 3) * (lane + 5) +
          (f.target + 7) * f.dataVolume +
          Math.round(f.priorityWeight * 10) * (fIdx + 1)) |
        0;
      acc = (acc + Math.imul(term, (lane % 7) + 1)) | 0;
    }
    for (let h = 0; h < phase.hotspotNodes.length; h += 1) {
      acc = (acc ^ Math.imul(phase.hotspotNodes[h] + 11, lane + 29)) | 0;
    }
    buf[lane] = acc;
  }
  return createHash("sha256")
    .update(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength))
    .digest("hex");
}

function independentCholeskyVerify(matrix: readonly (readonly number[])[]): boolean {
  const n = matrix.length;
  const L: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = 0;
      for (let k = 0; k < j; k += 1) s += L[i][k] * L[j][k];
      if (i === j) {
        const d = matrix[i][i] - s;
        if (!(d > 0) || !Number.isFinite(d)) return false;
        L[i][j] = Math.sqrt(d);
      } else {
        if (L[j][j] === 0) return false;
        L[i][j] = (matrix[i][j] - s) / L[j][j];
      }
    }
  }
  return true;
}

export function assertMetricPhysicallyValid(
  metric: ComputationalMetricTensor,
  expectedNodeCount: number,
): { readonly volumeDrift: number } {
  const n = metric.edgeWeights.length;
  if (n !== expectedNodeCount) {
    throw new WarpGeometryError(
      "REJECTED_METRIC_OUT_OF_BOUNDS",
      "Metric dimension mismatch: expected " + String(expectedNodeCount) + ", got " + String(n),
    );
  }

  let upperSum = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const w = metric.edgeWeights[i][j];
      const wSym = metric.edgeWeights[j][i];
      if (!Number.isFinite(w) || Math.abs(w - wSym) > 1e-6) {
        throw new WarpGeometryError(
          "REJECTED_METRIC_ASYMMETRY",
          "Metric asymmetry at (" + String(i) + "," + String(j) + ")",
        );
      }
      if (i !== j) {
        if (w < WARP_CONTRACTION_FLOOR - 1e-9 || w > WARP_DILATION_CEILING + 1e-9) {
          throw new WarpGeometryError(
            "REJECTED_METRIC_OUT_OF_BOUNDS",
            "Off-diagonal weight out of [" +
              String(WARP_CONTRACTION_FLOOR) +
              "," +
              String(WARP_DILATION_CEILING) +
              "] at (" +
              String(i) +
              "," +
              String(j) +
              "): " +
              String(w),
          );
        }
        if (j > i) upperSum += w;
      }
    }
  }

  const expectedVol = independentExpectedBaselineVolume(n);
  const drift = Math.abs(upperSum - expectedVol);
  if (drift > WARP_VOLUME_TOLERANCE) {
    throw new WarpGeometryError(
      "REJECTED_METRIC_VOLUME_NOT_CONSERVED",
      "Global metric volume drift " + String(drift) + " exceeds tolerance " + String(WARP_VOLUME_TOLERANCE),
    );
  }

  // Re-verify induced Riemannian positive-definiteness independently
  const induced: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    let diag = 1.0;
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      const inv = 1 / metric.edgeWeights[i][j];
      diag += inv;
      induced[i][j] = round6(-0.05 * inv);
    }
    induced[i][i] = round6(diag);
  }
  if (!independentCholeskyVerify(induced)) {
    throw new WarpGeometryError(
      "REJECTED_METRIC_NOT_POSITIVE_DEFINITE",
      "Induced Riemannian tensor failed independent Cholesky factorization",
    );
  }

  return { volumeDrift: round6(drift) };
}

export function verifyWorkloadWithIndependentOracle(
  workload: DynamicPhaseWorkload,
  comparison: WarpBenchmarkComparison,
): WarpOracleWorkloadCertificate {
  if (
    comparison.substrateClass !== WARP_SUBSTRATE_CLASS ||
    comparison.liveCustomerExecutionEligible !== WARP_LIVE_CUSTOMER_ELIGIBLE ||
    comparison.physicalBoardRequired !== WARP_PHYSICAL_BOARD_REQUIRED
  ) {
    throw new WarpGeometryError(
      "REJECTED_SUBSTRATE_BOUNDARY_VIOLATION",
      "Comparison violates VIRTUAL_SILICON_SIMULATION_ONLY substrate boundary",
    );
  }

  let allOutputsExactMatch = true;
  let allMetricsSymmetric = true;
  let allMetricsBounded = true;
  let allMetricsPositiveDefinite = true;
  let allMetricsVolumeConserved = true;
  let maxObservedVolumeDrift = 0;

  for (let p = 0; p < workload.phases.length; p += 1) {
    const phase = workload.phases[p];
    const expectedChecksum = independentPhaseOutputChecksum(phase);
    const warpChecksum = comparison.dynamicWarp.phaseOutputChecksums[p];
    const staticChecksum = comparison.staticFixed.phaseOutputChecksums[p];
    const schedChecksum = comparison.conventionalScheduler.phaseOutputChecksums[p];

    if (
      warpChecksum !== expectedChecksum ||
      staticChecksum !== expectedChecksum ||
      schedChecksum !== expectedChecksum
    ) {
      allOutputsExactMatch = false;
    }

    const metric = comparison.dynamicWarp.metrics[p];
    try {
      const check = assertMetricPhysicallyValid(metric, workload.nodeCount);
      if (check.volumeDrift > maxObservedVolumeDrift) {
        maxObservedVolumeDrift = check.volumeDrift;
      }
    } catch (err) {
      if (err instanceof WarpGeometryError) {
        if (err.code === "REJECTED_METRIC_ASYMMETRY") allMetricsSymmetric = false;
        if (err.code === "REJECTED_METRIC_OUT_OF_BOUNDS") allMetricsBounded = false;
        if (err.code === "REJECTED_METRIC_NOT_POSITIVE_DEFINITE") allMetricsPositiveDefinite = false;
        if (err.code === "REJECTED_METRIC_VOLUME_NOT_CONSERVED") allMetricsVolumeConserved = false;
      } else {
        throw err;
      }
    }
  }

  const certified =
    allOutputsExactMatch &&
    allMetricsSymmetric &&
    allMetricsBounded &&
    allMetricsPositiveDefinite &&
    allMetricsVolumeConserved;

  const unsigned = {
    oracleSchema: WARP_ORACLE_SCHEMA,
    workloadId: workload.workloadId,
    certified,
    phasesVerified: workload.phases.length,
    allOutputsExactMatch,
    allMetricsSymmetric,
    allMetricsBounded,
    allMetricsPositiveDefinite,
    allMetricsVolumeConserved,
    maxObservedVolumeDrift: round6(maxObservedVolumeDrift),
  };

  return deepFreeze({
    ...unsigned,
    certificateSha256: hashOf(unsigned),
  });
}

export function runIndependentOracleNegativeTests(
  sampleWorkload: DynamicPhaseWorkload,
  sampleComparison: WarpBenchmarkComparison,
): readonly NegativeTamperResult[] {
  const results: NegativeTamperResult[] = [];
  const sampleMetric = sampleComparison.dynamicWarp.metrics[1];

  // Test 1: Negative metric entry (unphysical teleportation / non-positive-definite)
  {
    const mutatedWeights = sampleMetric.edgeWeights.map((row) => [...row]);
    mutatedWeights[0][1] = -0.15;
    mutatedWeights[1][0] = -0.15;
    const tampered: ComputationalMetricTensor = {
      ...sampleMetric,
      edgeWeights: mutatedWeights,
    };
    let rejected = false;
    let errorCode: WarpErrorCode | null = null;
    try {
      assertMetricPhysicallyValid(tampered, sampleWorkload.nodeCount);
    } catch (err) {
      if (err instanceof WarpGeometryError) {
        rejected = true;
        errorCode = err.code;
      }
    }
    results.push({
      testId: "neg-1-negative-metric",
      description: "Reject negative off-diagonal metric entry (-0.15)",
      rejected,
      errorCode,
    });
  }

  // Test 2: Non-conserved metric cheat (shrinking all edges by 0.5x without dilation)
  {
    const shrunkWeights = sampleMetric.edgeWeights.map((row, i) =>
      row.map((val, j) => (i === j ? 1.0 : Math.max(WARP_CONTRACTION_FLOOR, round6(val * 0.5)))),
    );
    const tampered: ComputationalMetricTensor = {
      ...sampleMetric,
      edgeWeights: shrunkWeights,
    };
    let rejected = false;
    let errorCode: WarpErrorCode | null = null;
    try {
      assertMetricPhysicallyValid(tampered, sampleWorkload.nodeCount);
    } catch (err) {
      if (err instanceof WarpGeometryError) {
        rejected = true;
        errorCode = err.code;
      }
    }
    results.push({
      testId: "neg-2-volume-cheat",
      description: "Reject non-conserved metric cheat (shrinking all edges by 0.5x)",
      rejected,
      errorCode,
    });
  }

  // Test 3: Tampered Int32 workload output checksum
  {
    const tamperedChecksums = [...sampleComparison.dynamicWarp.phaseOutputChecksums];
    tamperedChecksums[0] = "0".repeat(64);
    const tamperedComparison: WarpBenchmarkComparison = {
      ...sampleComparison,
      dynamicWarp: {
        ...sampleComparison.dynamicWarp,
        phaseOutputChecksums: tamperedChecksums,
      },
    };
    const cert = verifyWorkloadWithIndependentOracle(sampleWorkload, tamperedComparison);
    const rejected = !cert.certified && !cert.allOutputsExactMatch;
    results.push({
      testId: "neg-3-output-tamper",
      description: "Reject tampered Int32 workload output SHA-256 checksum",
      rejected,
      errorCode: rejected ? "REJECTED_OUTPUT_CHECKSUM_MISMATCH" : null,
    });
  }

  return deepFreeze(results);
}
