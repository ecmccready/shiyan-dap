/**
 * Disjoint Training and Held-Out CPU Workload Families for M175 (aethel.generalization-v2/1).
 *
 * Every workload family implements all four StrategyArchetypes as real, non-trivial integer CPU
 * computations executing on the host CPU. Every strategy produces bit-for-bit identical Int32Array
 * outputs verified against independent reference oracles in oracles.ts.
 *
 * Training families (4) and Held-Out families (4) are strictly disjoint in both family IDs and
 * workload shapes/sizes.
 */
import { sha256Typed } from "../aethel-v1/sha256";
import { round6 } from "../execution-protocol/contract";
import {
  deepFreeze,
  type HeldOutFamilySpec,
  type StrategyArchetype,
  type StrategyExecutionOutcome,
  type TrainFamilySpec,
  type WorkloadInstance,
  type WorkloadStructuralSignature,
} from "./contract";
import type { OracleWorkloadInput } from "./oracles";

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function workingSetScaleOf(bytes: number): "small" | "medium" | "large" {
  if (bytes < 65_536) return "small";
  if (bytes < 524_288) return "medium";
  return "large";
}

export const TRAIN_FAMILY_SPECS: readonly TrainFamilySpec[] = deepFreeze([
  {
    familyId: "train-sparse-matvec",
    split: "TRAIN",
    providerClass: "CPU_LIVE",
    description: "Sparse N x N integer matrix-vector reduction with ~86% structural zeros.",
    shapes: [
      { shapeTag: "matvec-160x160", primaryDimension: 160, secondaryDimension: 160 },
      { shapeTag: "matvec-224x224", primaryDimension: 224, secondaryDimension: 224 },
    ],
  },
  {
    familyId: "train-dense-stencil-1d",
    split: "TRAIN",
    providerClass: "CPU_LIVE",
    description: "Dense 1D multi-pass symmetric 13-tap spatial stencil over integer signal.",
    shapes: [
      { shapeTag: "stencil1d-1600x6", primaryDimension: 1600, secondaryDimension: 6 },
      { shapeTag: "stencil1d-2400x6", primaryDimension: 2400, secondaryDimension: 6 },
    ],
  },
  {
    familyId: "train-key-aggregate",
    split: "TRAIN",
    providerClass: "CPU_LIVE",
    description: "Associative key-value bucket aggregation over integer record streams.",
    shapes: [
      { shapeTag: "keyagg-3000x64", primaryDimension: 3000, secondaryDimension: 64 },
      { shapeTag: "keyagg-4500x64", primaryDimension: 4500, secondaryDimension: 64 },
    ],
  },
  {
    familyId: "train-sparse-reach-weights",
    split: "TRAIN",
    providerClass: "CPU_LIVE",
    description: "Sparse directed weighted graph out-edge reach score accumulation.",
    shapes: [
      { shapeTag: "reach-180x180", primaryDimension: 180, secondaryDimension: 180 },
      { shapeTag: "reach-240x240", primaryDimension: 240, secondaryDimension: 240 },
    ],
  },
]);

export const HELD_OUT_FAMILY_SPECS: readonly HeldOutFamilySpec[] = deepFreeze([
  {
    familyId: "heldout-banded-spmv",
    split: "HELD_OUT",
    providerClass: "CPU_LIVE",
    description: "Unseen banded pentadiagonal + sparse off-band SpMV kernel on larger unseen dimensions.",
    shapes: [
      { shapeTag: "banded-spmv-320x320", primaryDimension: 320, secondaryDimension: 320 },
      { shapeTag: "banded-spmv-420x420", primaryDimension: 420, secondaryDimension: 420 },
    ],
  },
  {
    familyId: "heldout-2d-separable-filter",
    split: "HELD_OUT",
    providerClass: "CPU_LIVE",
    description: "Unseen 2D separable 9x9 spatial box filter on 2D integer grids.",
    shapes: [
      { shapeTag: "filter2d-56x56", primaryDimension: 56, secondaryDimension: 56 },
      { shapeTag: "filter2d-72x72", primaryDimension: 72, secondaryDimension: 72 },
    ],
  },
  {
    familyId: "heldout-multikey-window-join",
    split: "HELD_OUT",
    providerClass: "CPU_LIVE",
    description: "Unseen multi-key windowed relational join and grouped weighted sum.",
    shapes: [
      { shapeTag: "winjoin-1400x700", primaryDimension: 1400, secondaryDimension: 700 },
      { shapeTag: "winjoin-1900x950", primaryDimension: 1900, secondaryDimension: 950 },
    ],
  },
  {
    familyId: "heldout-dag-critical-path",
    split: "HELD_OUT",
    providerClass: "CPU_LIVE",
    description: "Unseen sparse DAG topological weighted critical-path relaxation.",
    shapes: [
      { shapeTag: "dagcp-340x340", primaryDimension: 340, secondaryDimension: 340 },
      { shapeTag: "dagcp-440x440", primaryDimension: 440, secondaryDimension: 440 },
    ],
  },
]);

export interface MaterializedWorkload {
  readonly instance: WorkloadInstance;
  readonly oracleInput: OracleWorkloadInput;
  readonly csrRowPtr?: Int32Array;
  readonly csrColIdx?: Int32Array;
  readonly csrValues?: Int32Array;
}

function buildCsrFromDense(n: number, dense: Int32Array, upperTriangleOnly: boolean): {
  readonly rowPtr: Int32Array;
  readonly colIdx: Int32Array;
  readonly values: Int32Array;
  readonly nnz: number;
} {
  let nnz = 0;
  for (let i = 0; i < n; i += 1) {
    const startJ = upperTriangleOnly ? i + 1 : 0;
    const rowOff = i * n;
    for (let j = startJ; j < n; j += 1) {
      if (dense[rowOff + j] !== 0) nnz += 1;
    }
  }
  const rowPtr = new Int32Array(n + 1);
  const colIdx = new Int32Array(nnz);
  const values = new Int32Array(nnz);
  let cursor = 0;
  for (let i = 0; i < n; i += 1) {
    rowPtr[i] = cursor;
    const startJ = upperTriangleOnly ? i + 1 : 0;
    const rowOff = i * n;
    for (let j = startJ; j < n; j += 1) {
      const v = dense[rowOff + j];
      if (v !== 0) {
        colIdx[cursor] = j;
        values[cursor] = v;
        cursor += 1;
      }
    }
  }
  rowPtr[n] = cursor;
  return { rowPtr, colIdx, values, nnz };
}

export function materializeWorkload(
  familyId: WorkloadInstance["familyId"],
  split: "TRAIN" | "HELD_OUT",
  shapeTag: string,
  primaryDimension: number,
  secondaryDimension: number,
  seed: number,
): MaterializedWorkload {
  const rng = makePrng(seed);
  const instanceId = familyId + ":" + shapeTag + ":s" + String(seed);

  switch (familyId) {
    case "train-sparse-matvec": {
      const n = primaryDimension;
      const denseMatrix = new Int32Array(n * n);
      const vector = new Int32Array(n);
      for (let i = 0; i < n; i += 1) {
        vector[i] = ((rng() * 19) | 0) - 9;
        const rowOff = i * n;
        for (let j = 0; j < n; j += 1) {
          if (rng() < 0.14) {
            denseMatrix[rowOff + j] = ((rng() * 11) | 0) - 5 || 1;
          }
        }
      }
      const csr = buildCsrFromDense(n, denseMatrix, false);
      const sparsityRatio = round6(1 - csr.nnz / (n * n));
      const workingSetBytes = denseMatrix.byteLength + vector.byteLength + n * 4;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "sparse",
        sparsityRatio,
        localityScore: 0.25,
        couplingStructure: "linear_reduction",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.28,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "sparse-matvec", n, denseMatrix, vector },
        csrRowPtr: csr.rowPtr,
        csrColIdx: csr.colIdx,
        csrValues: csr.values,
      };
    }

    case "train-dense-stencil-1d": {
      const length = primaryDimension;
      const radius = secondaryDimension;
      const passes = 12;
      const signal = new Int32Array(length);
      for (let i = 0; i < length; i += 1) {
        signal[i] = ((rng() * 21) | 0) - 10;
      }
      const workingSetBytes = signal.byteLength * 2;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "dense",
        sparsityRatio: 0.04,
        localityScore: 0.91,
        couplingStructure: "spatial_stencil",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.08,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "dense-stencil-1d", length, signal, radius, passes },
      };
    }

    case "train-key-aggregate": {
      const count = primaryDimension;
      const bucketCount = secondaryDimension;
      const keys = new Int32Array(count);
      const values = new Int32Array(count);
      for (let i = 0; i < count; i += 1) {
        keys[i] = (rng() * bucketCount) | 0;
        values[i] = ((rng() * 31) | 0) - 15;
      }
      const workingSetBytes = keys.byteLength + values.byteLength + bucketCount * 4;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "relational",
        sparsityRatio: 0.12,
        localityScore: 0.48,
        couplingStructure: "associative_key",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.56,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "key-aggregate", count, bucketCount, keys, values },
      };
    }

    case "train-sparse-reach-weights": {
      const n = primaryDimension;
      const denseAdj = new Int32Array(n * n);
      const nodeWeights = new Int32Array(n);
      for (let i = 0; i < n; i += 1) {
        nodeWeights[i] = ((rng() * 17) | 0) + 1;
        const rowOff = i * n;
        for (let j = 0; j < n; j += 1) {
          if (i !== j && rng() < 0.15) {
            denseAdj[rowOff + j] = ((rng() * 9) | 0) + 1;
          }
        }
      }
      const csr = buildCsrFromDense(n, denseAdj, false);
      const sparsityRatio = round6(1 - csr.nnz / (n * n));
      const workingSetBytes = denseAdj.byteLength + nodeWeights.byteLength + n * 4;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "sparse",
        sparsityRatio,
        localityScore: 0.22,
        couplingStructure: "graph_frontier",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.34,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "sparse-reach-weights", n, denseAdj, nodeWeights },
        csrRowPtr: csr.rowPtr,
        csrColIdx: csr.colIdx,
        csrValues: csr.values,
      };
    }

    case "heldout-banded-spmv": {
      const n = primaryDimension;
      const denseMatrix = new Int32Array(n * n);
      const vector = new Int32Array(n);
      for (let i = 0; i < n; i += 1) {
        vector[i] = ((rng() * 23) | 0) - 11;
        const rowOff = i * n;
        for (let j = 0; j < n; j += 1) {
          const dist = Math.abs(i - j);
          if (dist <= 2 || rng() < 0.08) {
            denseMatrix[rowOff + j] = ((rng() * 13) | 0) - 6 || 2;
          }
        }
      }
      const csr = buildCsrFromDense(n, denseMatrix, false);
      const sparsityRatio = round6(1 - csr.nnz / (n * n));
      const workingSetBytes = denseMatrix.byteLength + vector.byteLength + n * 4;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "sparse",
        sparsityRatio,
        localityScore: 0.31,
        couplingStructure: "linear_reduction",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.24,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "banded-spmv", n, denseMatrix, vector },
        csrRowPtr: csr.rowPtr,
        csrColIdx: csr.colIdx,
        csrValues: csr.values,
      };
    }

    case "heldout-2d-separable-filter": {
      const width = primaryDimension;
      const height = secondaryDimension;
      const radius = 4;
      const grid = new Int32Array(width * height);
      for (let i = 0; i < grid.length; i += 1) {
        grid[i] = ((rng() * 29) | 0) - 14;
      }
      const workingSetBytes = grid.byteLength * 3;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "dense",
        sparsityRatio: 0.03,
        localityScore: 0.93,
        couplingStructure: "spatial_stencil",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.06,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "separable-2d-filter", width, height, grid, radius },
      };
    }

    case "heldout-multikey-window-join": {
      const leftCount = primaryDimension;
      const rightCount = secondaryDimension;
      const keyCardinality = 96;
      const leftKeys = new Int32Array(leftCount);
      const leftValues = new Int32Array(leftCount);
      const rightKeys = new Int32Array(rightCount);
      const rightWeights = new Int32Array(rightCount);
      for (let i = 0; i < leftCount; i += 1) {
        leftKeys[i] = (rng() * keyCardinality) | 0;
        leftValues[i] = ((rng() * 19) | 0) - 9;
      }
      for (let j = 0; j < rightCount; j += 1) {
        rightKeys[j] = (rng() * keyCardinality) | 0;
        rightWeights[j] = ((rng() * 11) | 0) - 5;
      }
      const workingSetBytes =
        leftKeys.byteLength + leftValues.byteLength + rightKeys.byteLength + rightWeights.byteLength + keyCardinality * 8;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "relational",
        sparsityRatio: 0.1,
        localityScore: 0.45,
        couplingStructure: "associative_key",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.61,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: {
          kind: "multikey-window-join",
          leftCount,
          rightCount,
          keyCardinality,
          leftKeys,
          leftValues,
          rightKeys,
          rightWeights,
        },
      };
    }

    case "heldout-dag-critical-path": {
      const n = primaryDimension;
      const denseWeights = new Int32Array(n * n);
      const baseNodeCost = new Int32Array(n);
      for (let u = 0; u < n; u += 1) {
        baseNodeCost[u] = ((rng() * 15) | 0) + 1;
        const rowOff = u * n;
        for (let v = u + 1; v < n; v += 1) {
          if (rng() < 0.14) {
            denseWeights[rowOff + v] = ((rng() * 12) | 0) + 1;
          }
        }
      }
      const csr = buildCsrFromDense(n, denseWeights, true);
      const upperEntries = (n * (n - 1)) / 2;
      const sparsityRatio = round6(1 - csr.nnz / Math.max(1, upperEntries));
      const workingSetBytes = denseWeights.byteLength + baseNodeCost.byteLength + n * 4;
      const structuralSignature: WorkloadStructuralSignature = deepFreeze({
        densityClass: "sparse",
        sparsityRatio,
        localityScore: 0.24,
        couplingStructure: "graph_frontier",
        workingSetScale: workingSetScaleOf(workingSetBytes),
        branchIrregularity: 0.36,
        workingSetBytes,
      });
      return {
        instance: deepFreeze({
          instanceId,
          familyId,
          split,
          providerClass: "CPU_LIVE",
          shape: { shapeTag, primaryDimension, secondaryDimension },
          determinismSeed: seed,
          structuralSignature,
        }),
        oracleInput: { kind: "dag-critical-path", n, denseWeights, baseNodeCost },
        csrRowPtr: csr.rowPtr,
        csrColIdx: csr.colIdx,
        csrValues: csr.values,
      };
    }
  }
}

export function buildTrainingWorkloads(): readonly MaterializedWorkload[] {
  const list: MaterializedWorkload[] = [];
  let seedCounter = 17501;
  for (const spec of TRAIN_FAMILY_SPECS) {
    for (const shape of spec.shapes) {
      list.push(
        materializeWorkload(
          spec.familyId,
          "TRAIN",
          shape.shapeTag,
          shape.primaryDimension,
          shape.secondaryDimension,
          seedCounter,
        ),
      );
      seedCounter += 17;
    }
  }
  return Object.freeze(list);
}

export function buildHeldOutWorkloads(): readonly MaterializedWorkload[] {
  const list: MaterializedWorkload[] = [];
  let seedCounter = 27503;
  for (const spec of HELD_OUT_FAMILY_SPECS) {
    for (const shape of spec.shapes) {
      list.push(
        materializeWorkload(
          spec.familyId,
          "HELD_OUT",
          shape.shapeTag,
          shape.primaryDimension,
          shape.secondaryDimension,
          seedCounter,
        ),
      );
      seedCounter += 23;
    }
  }
  return Object.freeze(list);
}

function runSparseMatvecStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "sparse-matvec" && inp.kind !== "banded-spmv") {
    throw new Error("Invalid input kind for sparse matvec");
  }
  const { n, denseMatrix, vector } = inp;
  const out = new Int32Array(n);

  if (strategy === "sparse_compressed_index" && w.csrRowPtr && w.csrColIdx && w.csrValues) {
    const rowPtr = w.csrRowPtr;
    const colIdx = w.csrColIdx;
    const vals = w.csrValues;
    let ops = 0;
    for (let i = 0; i < n; i += 1) {
      let acc = 0;
      const start = rowPtr[i];
      const end = rowPtr[i + 1];
      for (let k = start; k < end; k += 1) {
        acc = (acc + Math.imul(vals[k], vector[colIdx[k]])) | 0;
      }
      out[i] = acc;
      ops += (end - start) * 2 + 2;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "cache_tiled_blocked") {
    const tile = 32;
    let ops = 0;
    for (let ii = 0; ii < n; ii += tile) {
      const iEnd = Math.min(n, ii + tile);
      for (let jj = 0; jj < n; jj += tile) {
        const jEnd = Math.min(n, jj + tile);
        for (let i = ii; i < iEnd; i += 1) {
          let acc = out[i];
          const rowOff = i * n;
          for (let j = jj; j < jEnd; j += 1) {
            acc = (acc + Math.imul(denseMatrix[rowOff + j], vector[j])) | 0;
          }
          out[i] = acc;
          ops += (jEnd - jj) * 2 + 2;
        }
      }
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "partitioned_streaming_chunk") {
    const chunk = 64;
    let ops = 0;
    for (let i = 0; i < n; i += 1) {
      let acc = 0;
      const rowOff = i * n;
      for (let j0 = 0; j0 < n; j0 += chunk) {
        const jEnd = Math.min(n, j0 + chunk);
        let partial = 0;
        for (let j = j0; j < jEnd; j += 1) {
          partial = (partial + Math.imul(denseMatrix[rowOff + j], vector[j])) | 0;
        }
        acc = (acc + partial) | 0;
        ops += (jEnd - j0) * 2 + 3;
      }
      out[i] = acc;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  let ops = 0;
  for (let i = 0; i < n; i += 1) {
    let acc = 0;
    const rowOff = i * n;
    for (let j = 0; j < n; j += 1) {
      acc = (acc + Math.imul(denseMatrix[rowOff + j], vector[j])) | 0;
    }
    out[i] = acc;
    ops += n * 2 + 4;
  }
  return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
}

function runDenseStencil1DStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "dense-stencil-1d") throw new Error("Invalid input kind for dense-stencil-1d");
  const { length, signal, radius, passes } = inp;
  let cur = new Int32Array(signal);
  let next = new Int32Array(length);

  if (strategy === "cache_tiled_blocked") {
    let ops = 0;
    for (let p = 0; p < passes; p += 1) {
      let win = 0;
      for (let d = -radius; d <= radius; d += 1) {
        const idx = d < 0 ? 0 : d >= length ? length - 1 : d;
        win = (win + cur[idx]) | 0;
      }
      next[0] = win;
      ops += radius * 2 + 1;
      for (let i = 1; i < length; i += 1) {
        const outIdx = i - 1 - radius < 0 ? 0 : i - 1 - radius;
        const inIdx = i + radius >= length ? length - 1 : i + radius;
        win = (win - cur[outIdx] + cur[inIdx]) | 0;
        next[i] = win;
      }
      ops += (length - 1) * 3;
      const swap = cur;
      cur = next;
      next = swap;
    }
    return { output: cur, deterministicOps: ops, verifiedUsefulOutcomes: length };
  }

  if (strategy === "sparse_compressed_index") {
    let ops = 0;
    const nzIdx = new Int32Array(length);
    for (let p = 0; p < passes; p += 1) {
      let nzCount = 0;
      for (let i = 0; i < length; i += 1) {
        if (cur[i] !== 0) {
          nzIdx[nzCount] = i;
          nzCount += 1;
        }
      }
      next.fill(0);
      for (let i = 0; i < length; i += 1) {
        let sum = 0;
        for (let d = -radius; d <= radius; d += 1) {
          const idx = i + d < 0 ? 0 : i + d >= length ? length - 1 : i + d;
          sum = (sum + cur[idx]) | 0;
        }
        next[i] = sum;
      }
      ops += length * (radius * 2 + 4) + nzCount;
      const swap = cur;
      cur = next;
      next = swap;
    }
    return { output: cur, deterministicOps: ops, verifiedUsefulOutcomes: length };
  }

  if (strategy === "partitioned_streaming_chunk") {
    const chunk = 128;
    let ops = 0;
    for (let p = 0; p < passes; p += 1) {
      for (let c0 = 0; c0 < length; c0 += chunk) {
        const cEnd = Math.min(length, c0 + chunk);
        for (let i = c0; i < cEnd; i += 1) {
          let sum = 0;
          for (let d = -radius; d <= radius; d += 1) {
            const idx = i + d < 0 ? 0 : i + d >= length ? length - 1 : i + d;
            sum = (sum + cur[idx]) | 0;
          }
          next[i] = sum;
        }
      }
      ops += length * (radius * 2 + 3);
      const swap = cur;
      cur = next;
      next = swap;
    }
    return { output: cur, deterministicOps: ops, verifiedUsefulOutcomes: length };
  }

  let ops = 0;
  for (let p = 0; p < passes; p += 1) {
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      for (let d = -radius; d <= radius; d += 1) {
        const idx = i + d < 0 ? 0 : i + d >= length ? length - 1 : i + d;
        sum = (sum + cur[idx]) | 0;
      }
      next[i] = sum;
    }
    ops += length * (radius * 2 + 3);
    const swap = cur;
    cur = next;
    next = swap;
  }
  return { output: cur, deterministicOps: ops, verifiedUsefulOutcomes: length };
}

function runKeyAggregateStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "key-aggregate") throw new Error("Invalid input kind for key-aggregate");
  const { count, bucketCount, keys, values } = inp;
  const out = new Int32Array(bucketCount);

  if (strategy === "partitioned_streaming_chunk") {
    for (let i = 0; i < count; i += 1) {
      const k = keys[i];
      out[k] = (out[k] + values[i]) | 0;
    }
    return { output: out, deterministicOps: count * 2 + bucketCount, verifiedUsefulOutcomes: bucketCount };
  }

  if (strategy === "cache_tiled_blocked") {
    const bTile = 8;
    let ops = 0;
    for (let b0 = 0; b0 < bucketCount; b0 += bTile) {
      const bEnd = Math.min(bucketCount, b0 + bTile);
      for (let i = 0; i < count; i += 1) {
        const k = keys[i];
        if (k >= b0 && k < bEnd) {
          out[k] = (out[k] + values[i]) | 0;
        }
        ops += 3;
      }
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: bucketCount };
  }

  if (strategy === "sparse_compressed_index") {
    let ops = 0;
    for (let b = 0; b < bucketCount; b += 1) {
      let sum = 0;
      for (let i = 0; i < count; i += 1) {
        const v = values[i];
        if (v !== 0 && keys[i] === b) {
          sum = (sum + v) | 0;
        }
      }
      out[b] = sum;
      ops += count * 3;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: bucketCount };
  }

  let ops = 0;
  for (let b = 0; b < bucketCount; b += 1) {
    let sum = 0;
    for (let i = 0; i < count; i += 1) {
      if (keys[i] === b) {
        sum = (sum + values[i]) | 0;
      }
    }
    out[b] = sum;
    ops += count * 2 + 2;
  }
  return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: bucketCount };
}

function runSparseReachWeightsStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "sparse-reach-weights") throw new Error("Invalid input kind for sparse-reach-weights");
  const { n, denseAdj, nodeWeights } = inp;
  const out = new Int32Array(n);

  if (strategy === "sparse_compressed_index" && w.csrRowPtr && w.csrColIdx && w.csrValues) {
    const rowPtr = w.csrRowPtr;
    const colIdx = w.csrColIdx;
    const vals = w.csrValues;
    let ops = 0;
    for (let u = 0; u < n; u += 1) {
      let acc = nodeWeights[u];
      const start = rowPtr[u];
      const end = rowPtr[u + 1];
      for (let k = start; k < end; k += 1) {
        acc = (acc + Math.imul(vals[k], nodeWeights[colIdx[k]])) | 0;
      }
      out[u] = acc;
      ops += (end - start) * 2 + 2;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "cache_tiled_blocked") {
    const tile = 32;
    for (let u = 0; u < n; u += 1) out[u] = nodeWeights[u];
    let ops = n;
    for (let u0 = 0; u0 < n; u0 += tile) {
      const uEnd = Math.min(n, u0 + tile);
      for (let v0 = 0; v0 < n; v0 += tile) {
        const vEnd = Math.min(n, v0 + tile);
        for (let u = u0; u < uEnd; u += 1) {
          let acc = out[u];
          const rowOff = u * n;
          for (let v = v0; v < vEnd; v += 1) {
            const weight = denseAdj[rowOff + v];
            if (weight !== 0) acc = (acc + Math.imul(weight, nodeWeights[v])) | 0;
          }
          out[u] = acc;
          ops += (vEnd - v0) * 2 + 2;
        }
      }
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "partitioned_streaming_chunk") {
    const chunk = 64;
    let ops = 0;
    for (let u = 0; u < n; u += 1) {
      let acc = nodeWeights[u];
      const rowOff = u * n;
      for (let v0 = 0; v0 < n; v0 += chunk) {
        const vEnd = Math.min(n, v0 + chunk);
        for (let v = v0; v < vEnd; v += 1) {
          const weight = denseAdj[rowOff + v];
          if (weight !== 0) acc = (acc + Math.imul(weight, nodeWeights[v])) | 0;
        }
        ops += (vEnd - v0) * 2 + 2;
      }
      out[u] = acc;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  let ops = 0;
  for (let u = 0; u < n; u += 1) {
    let acc = nodeWeights[u];
    const rowOff = u * n;
    for (let v = 0; v < n; v += 1) {
      const weight = denseAdj[rowOff + v];
      if (weight !== 0) {
        acc = (acc + Math.imul(weight, nodeWeights[v])) | 0;
      }
    }
    out[u] = acc;
    ops += n * 2 + 4;
  }
  return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: n };
}

function runSeparable2DFilterStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "separable-2d-filter") throw new Error("Invalid input kind for separable-2d-filter");
  const { width, height, grid, radius } = inp;
  const totalPixels = width * height;
  const out = new Int32Array(totalPixels);

  if (strategy === "cache_tiled_blocked") {
    const horiz = new Int32Array(totalPixels);
    let ops = 0;
    for (let y = 0; y < height; y += 1) {
      const rowOff = y * width;
      let win = 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const xx = dx < 0 ? 0 : dx >= width ? width - 1 : dx;
        win = (win + grid[rowOff + xx]) | 0;
      }
      horiz[rowOff] = win;
      ops += radius * 2 + 1;
      for (let x = 1; x < width; x += 1) {
        const outX = x - 1 - radius < 0 ? 0 : x - 1 - radius;
        const inX = x + radius >= width ? width - 1 : x + radius;
        win = (win - grid[rowOff + outX] + grid[rowOff + inX]) | 0;
        horiz[rowOff + x] = win;
      }
      ops += (width - 1) * 3;
    }

    const strip = 16;
    for (let x0 = 0; x0 < width; x0 += strip) {
      const xEnd = Math.min(width, x0 + strip);
      for (let x = x0; x < xEnd; x += 1) {
        let win = 0;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const yy = dy < 0 ? 0 : dy >= height ? height - 1 : dy;
          win = (win + horiz[yy * width + x]) | 0;
        }
        out[x] = win;
        ops += radius * 2 + 1;
        for (let y = 1; y < height; y += 1) {
          const outY = y - 1 - radius < 0 ? 0 : y - 1 - radius;
          const inY = y + radius >= height ? height - 1 : y + radius;
          win = (win - horiz[outY * width + x] + horiz[inY * width + x]) | 0;
          out[y * width + x] = win;
        }
        ops += (height - 1) * 3;
      }
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: totalPixels };
  }

  if (strategy === "partitioned_streaming_chunk") {
    const rowChunk = 8;
    const taps = (radius * 2 + 1) * (radius * 2 + 1);
    let ops = 0;
    for (let y0 = 0; y0 < height; y0 += rowChunk) {
      const yEnd = Math.min(height, y0 + rowChunk);
      for (let y = y0; y < yEnd; y += 1) {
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
      ops += (yEnd - y0) * width * (taps + 2);
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: totalPixels };
  }

  if (strategy === "sparse_compressed_index") {
    const taps = (radius * 2 + 1) * (radius * 2 + 1);
    let ops = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sum = 0;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const yy = y + dy < 0 ? 0 : y + dy >= height ? height - 1 : y + dy;
          const rowOff = yy * width;
          for (let dx = -radius; dx <= radius; dx += 1) {
            const xx = x + dx < 0 ? 0 : x + dx >= width ? width - 1 : x + dx;
            const val = grid[rowOff + xx];
            if (val !== 0) sum = (sum + val) | 0;
          }
        }
        out[y * width + x] = sum;
      }
      ops += width * (taps * 2);
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: totalPixels };
  }

  const taps = (radius * 2 + 1) * (radius * 2 + 1);
  let ops = 0;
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
    ops += width * (taps + 3);
  }
  return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: totalPixels };
}

function runMultiKeyWindowJoinStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "multikey-window-join") throw new Error("Invalid input kind for multikey-window-join");
  const { leftCount, rightCount, keyCardinality, leftKeys, leftValues, rightKeys, rightWeights } = inp;
  const out = new Int32Array(keyCardinality);

  if (strategy === "partitioned_streaming_chunk") {
    const rightAgg = new Int32Array(keyCardinality);
    for (let j = 0; j < rightCount; j += 1) {
      const rk = rightKeys[j];
      rightAgg[rk] = (rightAgg[rk] + rightWeights[j]) | 0;
    }
    for (let i = 0; i < leftCount; i += 1) {
      const lk = leftKeys[i];
      out[lk] = (out[lk] + Math.imul(leftValues[i], rightAgg[lk])) | 0;
    }
    return {
      output: out,
      deterministicOps: (rightCount + leftCount) * 3 + keyCardinality,
      verifiedUsefulOutcomes: keyCardinality,
    };
  }

  if (strategy === "cache_tiled_blocked") {
    const tile = 64;
    let ops = 0;
    for (let i0 = 0; i0 < leftCount; i0 += tile) {
      const iEnd = Math.min(leftCount, i0 + tile);
      for (let i = i0; i < iEnd; i += 1) {
        const lk = leftKeys[i];
        const lv = leftValues[i];
        let matched = 0;
        for (let j = 0; j < rightCount; j += 1) {
          if (rightKeys[j] === lk) matched = (matched + rightWeights[j]) | 0;
        }
        out[lk] = (out[lk] + Math.imul(lv, matched)) | 0;
        ops += rightCount * 2 + 2;
      }
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: keyCardinality };
  }

  if (strategy === "sparse_compressed_index") {
    let ops = 0;
    for (let i = 0; i < leftCount; i += 1) {
      const lv = leftValues[i];
      if (lv === 0) {
        ops += 2;
        continue;
      }
      const lk = leftKeys[i];
      let matched = 0;
      for (let j = 0; j < rightCount; j += 1) {
        if (rightKeys[j] === lk) matched = (matched + rightWeights[j]) | 0;
      }
      out[lk] = (out[lk] + Math.imul(lv, matched)) | 0;
      ops += rightCount * 2 + 3;
    }
    return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: keyCardinality };
  }

  let ops = 0;
  for (let i = 0; i < leftCount; i += 1) {
    const lk = leftKeys[i];
    const lv = leftValues[i];
    let matched = 0;
    for (let j = 0; j < rightCount; j += 1) {
      if (rightKeys[j] === lk) {
        matched = (matched + rightWeights[j]) | 0;
      }
    }
    out[lk] = (out[lk] + Math.imul(lv, matched)) | 0;
    ops += rightCount * 2 + 4;
  }
  return { output: out, deterministicOps: ops, verifiedUsefulOutcomes: keyCardinality };
}

function runDagCriticalPathStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number } {
  const inp = w.oracleInput;
  if (inp.kind !== "dag-critical-path") throw new Error("Invalid input kind for dag-critical-path");
  const { n, denseWeights, baseNodeCost } = inp;
  const dist = new Int32Array(n);
  for (let i = 0; i < n; i += 1) dist[i] = baseNodeCost[i];

  if (strategy === "sparse_compressed_index" && w.csrRowPtr && w.csrColIdx && w.csrValues) {
    const rowPtr = w.csrRowPtr;
    const colIdx = w.csrColIdx;
    const vals = w.csrValues;
    let ops = n;
    for (let u = 0; u < n; u += 1) {
      const du = dist[u];
      const start = rowPtr[u];
      const end = rowPtr[u + 1];
      for (let k = start; k < end; k += 1) {
        const v = colIdx[k];
        const cand = (du + vals[k] + baseNodeCost[v]) | 0;
        if (cand > dist[v]) dist[v] = cand;
      }
      ops += (end - start) * 3 + 2;
    }
    return { output: dist, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "cache_tiled_blocked") {
    const tile = 32;
    let ops = n;
    for (let u = 0; u < n; u += 1) {
      const du = dist[u];
      const rowOff = u * n;
      for (let v0 = u + 1; v0 < n; v0 += tile) {
        const vEnd = Math.min(n, v0 + tile);
        for (let v = v0; v < vEnd; v += 1) {
          const weight = denseWeights[rowOff + v];
          if (weight > 0) {
            const cand = (du + weight + baseNodeCost[v]) | 0;
            if (cand > dist[v]) dist[v] = cand;
          }
        }
        ops += (vEnd - v0) * 2 + 2;
      }
    }
    return { output: dist, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  if (strategy === "partitioned_streaming_chunk") {
    const chunk = 64;
    let ops = n;
    for (let u = 0; u < n; u += 1) {
      const du = dist[u];
      const rowOff = u * n;
      for (let v0 = u + 1; v0 < n; v0 += chunk) {
        const vEnd = Math.min(n, v0 + chunk);
        for (let v = v0; v < vEnd; v += 1) {
          const weight = denseWeights[rowOff + v];
          if (weight > 0) {
            const cand = (du + weight + baseNodeCost[v]) | 0;
            if (cand > dist[v]) dist[v] = cand;
          }
        }
        ops += (vEnd - v0) * 2 + 2;
      }
    }
    return { output: dist, deterministicOps: ops, verifiedUsefulOutcomes: n };
  }

  let ops = n;
  for (let u = 0; u < n; u += 1) {
    const du = dist[u];
    const rowOff = u * n;
    for (let v = u + 1; v < n; v += 1) {
      const weight = denseWeights[rowOff + v];
      if (weight > 0) {
        const cand = (du + weight + baseNodeCost[v]) | 0;
        if (cand > dist[v]) dist[v] = cand;
      }
    }
    ops += (n - u - 1) * 2 + 4;
  }
  return { output: dist, deterministicOps: ops, verifiedUsefulOutcomes: n };
}

export function executeWorkloadStrategy(
  w: MaterializedWorkload,
  strategy: StrategyArchetype,
): StrategyExecutionOutcome {
  let raw: { readonly output: Int32Array; readonly deterministicOps: number; readonly verifiedUsefulOutcomes: number };
  switch (w.instance.familyId) {
    case "train-sparse-matvec":
    case "heldout-banded-spmv":
      raw = runSparseMatvecStrategy(w, strategy);
      break;
    case "train-dense-stencil-1d":
      raw = runDenseStencil1DStrategy(w, strategy);
      break;
    case "train-key-aggregate":
      raw = runKeyAggregateStrategy(w, strategy);
      break;
    case "train-sparse-reach-weights":
      raw = runSparseReachWeightsStrategy(w, strategy);
      break;
    case "heldout-2d-separable-filter":
      raw = runSeparable2DFilterStrategy(w, strategy);
      break;
    case "heldout-multikey-window-join":
      raw = runMultiKeyWindowJoinStrategy(w, strategy);
      break;
    case "heldout-dag-critical-path":
      raw = runDagCriticalPathStrategy(w, strategy);
      break;
  }

  const totalComputeCost = Math.max(1, raw.deterministicOps);
  const outcomesPerComputeCost = round6((raw.verifiedUsefulOutcomes * 1000) / totalComputeCost);
  const outputSha256 = sha256Typed(raw.output);

  return {
    strategy,
    output: raw.output,
    outputSha256,
    verifiedUsefulOutcomes: raw.verifiedUsefulOutcomes,
    totalComputeCost,
    outcomesPerComputeCost,
  };
}
