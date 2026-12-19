/**
 * Independent Reference Oracles for M175 (aethel.generalization-v2/1).
 *
 * STRICT INDEPENDENCE BOUNDARY:
 *   - Imports ZERO code from workloads.ts, transfer.ts, or calibration.ts.
 *   - Implements minimal, textbook, brute-force reference algorithms directly from raw input arrays.
 *   - Verifies every held-out zero-shot execution bit-for-bit on Int32Array outputs and SHA-256 digests.
 */
import { sha256Typed } from "../aethel-v1/sha256";
import {
  deepFreeze,
  type GeneralizationFamilyId,
  type IndependentOracleVerdict,
  type StrategyArchetype,
} from "./contract";

export interface SparseMatvecInput {
  readonly kind: "sparse-matvec";
  readonly n: number;
  readonly denseMatrix: Int32Array;
  readonly vector: Int32Array;
}

export interface DenseStencil1DInput {
  readonly kind: "dense-stencil-1d";
  readonly length: number;
  readonly signal: Int32Array;
  readonly radius: number;
  readonly passes: number;
}

export interface KeyAggregateInput {
  readonly kind: "key-aggregate";
  readonly count: number;
  readonly bucketCount: number;
  readonly keys: Int32Array;
  readonly values: Int32Array;
}

export interface SparseReachWeightsInput {
  readonly kind: "sparse-reach-weights";
  readonly n: number;
  readonly denseAdj: Int32Array;
  readonly nodeWeights: Int32Array;
}

export interface BandedSpmvInput {
  readonly kind: "banded-spmv";
  readonly n: number;
  readonly denseMatrix: Int32Array;
  readonly vector: Int32Array;
}

export interface Separable2DFilterInput {
  readonly kind: "separable-2d-filter";
  readonly width: number;
  readonly height: number;
  readonly grid: Int32Array;
  readonly radius: number;
}

export interface MultiKeyWindowJoinInput {
  readonly kind: "multikey-window-join";
  readonly leftCount: number;
  readonly rightCount: number;
  readonly keyCardinality: number;
  readonly leftKeys: Int32Array;
  readonly leftValues: Int32Array;
  readonly rightKeys: Int32Array;
  readonly rightWeights: Int32Array;
}

export interface DagCriticalPathInput {
  readonly kind: "dag-critical-path";
  readonly n: number;
  readonly denseWeights: Int32Array;
  readonly baseNodeCost: Int32Array;
}

export type OracleWorkloadInput =
  | SparseMatvecInput
  | DenseStencil1DInput
  | KeyAggregateInput
  | SparseReachWeightsInput
  | BandedSpmvInput
  | Separable2DFilterInput
  | MultiKeyWindowJoinInput
  | DagCriticalPathInput;

/** Independent textbook brute-force reference oracle for every workload kind. */
export function runIndependentReferenceOracle(input: OracleWorkloadInput): Int32Array {
  switch (input.kind) {
    case "sparse-matvec":
    case "banded-spmv": {
      const { n, denseMatrix, vector } = input;
      const out = new Int32Array(n);
      for (let i = 0; i < n; i += 1) {
        let acc = 0;
        const rowOff = i * n;
        for (let j = 0; j < n; j += 1) {
          acc = (acc + Math.imul(denseMatrix[rowOff + j], vector[j])) | 0;
        }
        out[i] = acc;
      }
      return out;
    }

    case "dense-stencil-1d": {
      const { length, signal, radius, passes } = input;
      let cur = new Int32Array(signal);
      let next = new Int32Array(length);
      for (let p = 0; p < passes; p += 1) {
        for (let i = 0; i < length; i += 1) {
          let sum = 0;
          for (let d = -radius; d <= radius; d += 1) {
            const idx = i + d < 0 ? 0 : i + d >= length ? length - 1 : i + d;
            sum = (sum + cur[idx]) | 0;
          }
          next[i] = sum;
        }
        const swap = cur;
        cur = next;
        next = swap;
      }
      return cur;
    }

    case "key-aggregate": {
      const { count, bucketCount, keys, values } = input;
      const out = new Int32Array(bucketCount);
      for (let b = 0; b < bucketCount; b += 1) {
        let sum = 0;
        for (let i = 0; i < count; i += 1) {
          if (keys[i] === b) {
            sum = (sum + values[i]) | 0;
          }
        }
        out[b] = sum;
      }
      return out;
    }

    case "sparse-reach-weights": {
      const { n, denseAdj, nodeWeights } = input;
      const out = new Int32Array(n);
      for (let u = 0; u < n; u += 1) {
        let acc = nodeWeights[u];
        const rowOff = u * n;
        for (let v = 0; v < n; v += 1) {
          const w = denseAdj[rowOff + v];
          if (w !== 0) {
            acc = (acc + Math.imul(w, nodeWeights[v])) | 0;
          }
        }
        out[u] = acc;
      }
      return out;
    }

    case "separable-2d-filter": {
      const { width, height, grid, radius } = input;
      const out = new Int32Array(width * height);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          let sum = 0;
          for (let dy = -radius; dy <= radius; dy += 1) {
            const yy = y + dy < 0 ? 0 : y + dy >= height ? height - 1 : y + dy;
            const rowOff = yy * width;
            for (let dx = -radius; dx <= radius; dx += 1) {
              const xx = x + dx < 0 ? 0 : x + dx >= width ? width - 1 : x + dx;
              sum = (sum + grid[rowOff + xx]) | 0;
            }
          }
          out[y * width + x] = sum;
        }
      }
      return out;
    }

    case "multikey-window-join": {
      const { leftCount, rightCount, keyCardinality, leftKeys, leftValues, rightKeys, rightWeights } = input;
      const out = new Int32Array(keyCardinality);
      for (let i = 0; i < leftCount; i += 1) {
        const lk = leftKeys[i];
        const lv = leftValues[i];
        let matchedWeight = 0;
        for (let j = 0; j < rightCount; j += 1) {
          if (rightKeys[j] === lk) {
            matchedWeight = (matchedWeight + rightWeights[j]) | 0;
          }
        }
        out[lk] = (out[lk] + Math.imul(lv, matchedWeight)) | 0;
      }
      return out;
    }

    case "dag-critical-path": {
      // Strictly topological DAG: edges only go from u -> v with u < v, weights > 0.
      const { n, denseWeights, baseNodeCost } = input;
      const dist = new Int32Array(n);
      for (let i = 0; i < n; i += 1) {
        dist[i] = baseNodeCost[i];
      }
      for (let u = 0; u < n; u += 1) {
        const du = dist[u];
        const rowOff = u * n;
        for (let v = u + 1; v < n; v += 1) {
          const w = denseWeights[rowOff + v];
          if (w > 0) {
            const cand = (du + w + baseNodeCost[v]) | 0;
            if (cand > dist[v]) {
              dist[v] = cand;
            }
          }
        }
      }
      return dist;
    }
  }
}

export function verifyAgainstIndependentOracle(args: {
  readonly instanceId: string;
  readonly familyId: GeneralizationFamilyId;
  readonly strategy: StrategyArchetype;
  readonly oracleInput: OracleWorkloadInput;
  readonly candidateOutput: Int32Array;
  readonly candidateOutputSha256: string;
}): IndependentOracleVerdict {
  const expected = runIndependentReferenceOracle(args.oracleInput);
  const expectedOutputSha256 = sha256Typed(expected);
  let mismatchCount = 0;
  if (expected.length !== args.candidateOutput.length) {
    mismatchCount = Math.max(expected.length, args.candidateOutput.length);
  } else {
    for (let i = 0; i < expected.length; i += 1) {
      if (expected[i] !== args.candidateOutput[i]) {
        mismatchCount += 1;
      }
    }
  }
  const passed =
    mismatchCount === 0 &&
    expectedOutputSha256 === args.candidateOutputSha256 &&
    expectedOutputSha256 === sha256Typed(args.candidateOutput);

  return deepFreeze({
    instanceId: args.instanceId,
    familyId: args.familyId,
    strategy: args.strategy,
    passed,
    expectedOutputSha256,
    actualOutputSha256: args.candidateOutputSha256,
    elementCount: expected.length,
    mismatchCount,
    oracleSource: "independent-reference-oracle/1",
  });
}
