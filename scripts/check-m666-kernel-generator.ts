import assert from "node:assert/strict";
import {
  compileAndVerifyKernel,
  detectHostIsa,
  emitKernelFunctionC,
  genomeHash,
  genomeSpaceSize,
  type KernelGenome,
  type KernelWorkloadShape,
} from "@/lib/autonomous-heterogeneous-compute/m666-kernel-generator";

const isa = detectHostIsa();
assert.ok(isa.arch.length > 0, "arch must be detected");
assert.ok(genomeSpaceSize() > 50000, "composable design space must be rich, not a tiny catalog");

const samples: Array<{ genome: KernelGenome; shape: KernelWorkloadShape }> = [
  {
    genome: {
      family: "batched_gemm",
      regBlockM: 4,
      regBlockN: 4,
      kUnroll: 2,
      loopOrder: "ikj",
      packB: false,
      vectorWidth: "avx512_512",
      useFma: true,
      prefetchDist: 2,
      fuseEpilogue: false,
      restrictPtrs: true,
      compileMode: "o3_native_unroll",
    },
    shape: { workloadId: "smoke-gemm-7x5x9", family: "batched_gemm", m: 7, n: 5, k: 9, batchCount: 8 },
  },
  {
    genome: {
      family: "fused_gemm_bias_relu",
      regBlockM: 4,
      regBlockN: 8,
      kUnroll: 4,
      loopOrder: "ijk",
      packB: true,
      vectorWidth: "avx2_256",
      useFma: true,
      prefetchDist: 1,
      fuseEpilogue: true,
      restrictPtrs: true,
      compileMode: "o3_native",
    },
    shape: { workloadId: "smoke-fused-13x11x7", family: "fused_gemm_bias_relu", m: 13, n: 11, k: 7, batchCount: 8 },
  },
];

// Deterministic source emission
const srcA = emitKernelFunctionC(samples[0].genome, samples[0].shape);
const srcB = emitKernelFunctionC(samples[0].genome, samples[0].shape);
assert.equal(srcA, srcB, "kernel emission must be deterministic");
assert.notEqual(genomeHash(samples[0].genome), genomeHash(samples[1].genome));

const results = samples.map(({ genome, shape }) => {
  const art = compileAndVerifyKernel(genome, shape, false);
  assert.equal(art.compileOk, true, `compile failed for ${shape.workloadId}: ${art.compileStderr}`);
  assert.equal(art.oraclePassed, true, `oracle failed for ${shape.workloadId}: ${art.rejectionReason}`);
  assert.ok(art.sourceSha256.length === 64);
  assert.ok(art.binarySha256 && art.binarySha256.length === 64);
  assert.equal(art.oracleCasesChecked, 4);
  return {
    workloadId: shape.workloadId,
    genomeSha256: art.genomeSha256.slice(0, 12),
    sourceSha256: art.sourceSha256.slice(0, 12),
    binarySha256: art.binarySha256.slice(0, 12),
    compileMs: art.compileMs,
    oracleMaxAbsError: art.oracleMaxAbsError,
  };
});

// Verify independent oracle rejects a deliberately mutated kernel
const buggy = compileAndVerifyKernel(samples[0].genome, samples[0].shape, true);
assert.equal(buggy.compileOk, true);
assert.equal(buggy.oraclePassed, false, "oracle must reject incorrect kernel");
assert.ok(buggy.rejectionReason?.startsWith("ORACLE_MISMATCH:"));

console.log(
  JSON.stringify(
    {
      milestone: "M666",
      status: "M666_KERNEL_GENERATOR_VERIFIED",
      designSpaceSize: genomeSpaceSize(),
      isa,
      verifiedSamples: results,
      buggyKernelRejected: buggy.rejectionReason,
    },
    null,
    2,
  ),
);
