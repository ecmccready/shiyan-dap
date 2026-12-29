import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * M666 - Composable C Kernel Generator, ISA Detector & Independent Oracle Verifier.
 *
 * Emits NEW C kernels from a structured composable genome (register blocking,
 * K-unrolling, loop ordering, B-panel packing, vector width, FMA, prefetching,
 * pointer restrict, and epilogue fusion) rather than picking from a fixed catalog.
 *
 * Targets problem families where general-purpose BLAS libraries plausibly leave room:
 *   1. batched_gemm: batched small fixed-size float64 GEMM (n in [3..24])
 *   2. fused_gemm_bias_relu: batched small fixed-size GEMM + bias + ReLU epilogue
 */

export const M666_MILESTONE = "M666" as const;

export type KernelFamily = "batched_gemm" | "fused_gemm_bias_relu";
export type LoopOrder = "ikj" | "ijk" | "kij" | "jik";
export type VectorWidth = "scalar" | "avx2_256" | "avx512_512";
export type CompileFlagsMode = "o3_native" | "o3_native_unroll";

export interface KernelGenome {
  readonly family: KernelFamily;
  readonly regBlockM: 1 | 2 | 4 | 6 | 8;
  readonly regBlockN: 2 | 4 | 8 | 16;
  readonly kUnroll: 1 | 2 | 4 | 8;
  readonly loopOrder: LoopOrder;
  readonly packB: boolean;
  readonly vectorWidth: VectorWidth;
  readonly useFma: boolean;
  readonly prefetchDist: 0 | 1 | 2 | 4;
  readonly fuseEpilogue: boolean;
  readonly restrictPtrs: boolean;
  readonly compileMode: CompileFlagsMode;
}

export interface KernelWorkloadShape {
  readonly workloadId: string;
  readonly family: KernelFamily;
  readonly m: number;
  readonly n: number;
  readonly k: number;
  readonly batchCount: number;
}

export interface HostIsaInfo {
  readonly arch: string;
  readonly cpuModel: string;
  readonly gccVersion: string;
  readonly hasAvx2: boolean;
  readonly hasAvx512f: boolean;
  readonly hasFma: boolean;
  readonly flagsSample: readonly string[];
}

export interface CompiledKernelArtifact {
  readonly genomeSha256: string;
  readonly sourceSha256: string;
  readonly binarySha256: string | null;
  readonly compileOk: boolean;
  readonly compileMs: number;
  readonly compileFlags: readonly string[];
  readonly compileStderr: string;
  readonly oraclePassed: boolean;
  readonly oracleMaxAbsError: number | null;
  readonly oracleCasesChecked: number;
  readonly rejectionReason: string | null;
}

export const GENOME_SPACE = Object.freeze({
  regBlockM: [1, 2, 4, 6, 8] as const,
  regBlockN: [2, 4, 8, 16] as const,
  kUnroll: [1, 2, 4, 8] as const,
  loopOrder: ["ikj", "ijk", "kij", "jik"] as const,
  packB: [false, true] as const,
  vectorWidth: ["scalar", "avx2_256", "avx512_512"] as const,
  useFma: [false, true] as const,
  prefetchDist: [0, 1, 2, 4] as const,
  fuseEpilogue: [false, true] as const,
  restrictPtrs: [false, true] as const,
  compileMode: ["o3_native", "o3_native_unroll"] as const,
});

export function genomeSpaceSize(): number {
  return (
    GENOME_SPACE.regBlockM.length *
    GENOME_SPACE.regBlockN.length *
    GENOME_SPACE.kUnroll.length *
    GENOME_SPACE.loopOrder.length *
    GENOME_SPACE.packB.length *
    GENOME_SPACE.vectorWidth.length *
    GENOME_SPACE.useFma.length *
    GENOME_SPACE.prefetchDist.length *
    GENOME_SPACE.fuseEpilogue.length *
    GENOME_SPACE.restrictPtrs.length *
    GENOME_SPACE.compileMode.length
  );
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function sha256Buffer(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export function genomeHash(genome: KernelGenome): string {
  const ordered = {
    compileMode: genome.compileMode,
    family: genome.family,
    fuseEpilogue: genome.fuseEpilogue,
    kUnroll: genome.kUnroll,
    loopOrder: genome.loopOrder,
    packB: genome.packB,
    prefetchDist: genome.prefetchDist,
    regBlockM: genome.regBlockM,
    regBlockN: genome.regBlockN,
    restrictPtrs: genome.restrictPtrs,
    useFma: genome.useFma,
    vectorWidth: genome.vectorWidth,
  };
  return sha256Text(JSON.stringify(ordered));
}

export function detectHostIsa(): HostIsaInfo {
  let cpuModel = "unknown";
  let flags: string[] = [];
  try {
    const cpuinfo = readFileSync("/proc/cpuinfo", "utf8");
    const modelMatch = cpuinfo.match(/^model name\s*:\s*(.+)$/m);
    if (modelMatch) cpuModel = modelMatch[1].trim();
    const flagsMatch = cpuinfo.match(/^flags\s*:\s*(.+)$/m);
    if (flagsMatch) flags = flagsMatch[1].trim().split(/\s+/);
  } catch {
    // Non-Linux fallback
  }
  let gccVersion = "unavailable";
  try {
    gccVersion = execFileSync("gcc", ["--version"], { encoding: "utf8" }).split("\n")[0].trim();
  } catch {
    // gcc unavailable
  }
  const flagSet = new Set(flags);
  const interest = ["avx2", "fma", "avx512f", "avx512dq", "avx512bw", "avx512vl", "avx512_fp16"];
  return {
    arch: process.arch,
    cpuModel,
    gccVersion,
    hasAvx2: flagSet.has("avx2"),
    hasAvx512f: flagSet.has("avx512f"),
    hasFma: flagSet.has("fma"),
    flagsSample: interest.filter((f) => flagSet.has(f)),
  };
}

export function compilerFlagsForGenome(genome: KernelGenome, isa: HostIsaInfo): string[] {
  const flags: string[] = ["-O3", "-std=c11", "-march=native"];
  if (genome.compileMode === "o3_native_unroll") {
    flags.push("-funroll-loops", "-fno-math-errno", "-fno-trapping-math");
  }
  if (genome.vectorWidth === "scalar") {
    flags.push("-fno-tree-vectorize");
  } else if (genome.vectorWidth === "avx2_256" && isa.hasAvx2) {
    flags.push("-mprefer-vector-width=256");
  } else if (genome.vectorWidth === "avx512_512" && isa.hasAvx512f) {
    flags.push("-mprefer-vector-width=512");
  }
  if (!genome.useFma) {
    flags.push("-mno-fma");
  }
  flags.push("-Wall", "-Wextra", "-Wno-unused-parameter");
  return flags;
}

export function emitKernelFunctionC(
  genome: KernelGenome,
  shape: KernelWorkloadShape,
  injectBugForTest = false,
): string {
  const { m: M, n: N, k: K } = shape;
  const mr = Math.min(genome.regBlockM, M);
  const nr = Math.min(genome.regBlockN, N);
  const ku = Math.min(genome.kUnroll, K);
  const rKw = genome.restrictPtrs ? " restrict" : "";
  const isFused = genome.family === "fused_gemm_bias_relu";
  const fuseInReg = isFused && genome.fuseEpilogue;

  const lines: string[] = [];
  lines.push(`/* Generated by Shiyan M666 Composable C Kernel Generator */`);
  lines.push(`/* genomeSha256=${genomeHash(genome)} shape=${M}x${N}x${K} family=${genome.family} */`);
  lines.push(`#define KM ${M}`);
  lines.push(`#define KN ${N}`);
  lines.push(`#define KK ${K}`);
  lines.push("");

  lines.push(
    `static inline void micro_tile_${mr}x${nr}(const double *${rKw} A, const double *${rKw} B, double *${rKw} C, const double *${rKw} bias, int i0, int j0) {`
  );
  for (let r = 0; r < mr; r += 1) {
    const decls: string[] = [];
    for (let c = 0; c < nr; c += 1) {
      decls.push(fuseInReg ? `c${r}_${c} = bias[j0 + ${c}]` : `c${r}_${c} = 0.0`);
    }
    lines.push(`  double ${decls.join(", ")};`);
  }

  const kMain = Math.floor(K / ku) * ku;
  const emitKStep = (kExpr: string, tag: string, indent: string) => {
    for (let c = 0; c < nr; c += 1) {
      lines.push(`${indent}const double b${c}_${tag} = B[(${kExpr}) * KN + (j0 + ${c})];`);
    }
    for (let r = 0; r < mr; r += 1) {
      lines.push(`${indent}const double a${r}_${tag} = A[(i0 + ${r}) * KK + (${kExpr})];`);
      for (let c = 0; c < nr; c += 1) {
        lines.push(`${indent}c${r}_${c} += a${r}_${tag} * b${c}_${tag};`);
      }
    }
  };

  if (kMain > 0) {
    lines.push(`  for (int k = 0; k < ${kMain}; k += ${ku}) {`);
    for (let u = 0; u < ku; u += 1) {
      emitKStep(u === 0 ? "k" : `k + ${u}`, `u${u}`, "    ");
    }
    lines.push("  }");
  }
  if (kMain < K) {
    lines.push(`  for (int k = ${kMain}; k < KK; ++k) {`);
    emitKStep("k", "t", "    ");
    lines.push("  }");
  }

  for (let r = 0; r < mr; r += 1) {
    for (let c = 0; c < nr; c += 1) {
      const val = fuseInReg ? `(c${r}_${c} > 0.0 ? c${r}_${c} : 0.0)` : `c${r}_${c}`;
      const bugTerm = injectBugForTest && r === 0 && c === 0 ? " + 1.0" : "";
      lines.push(`  C[(i0 + ${r}) * KN + (j0 + ${c})] = ${val}${bugTerm};`);
    }
  }
  lines.push("}");
  lines.push("");

  lines.push(
    `static inline void tail_gemm_region(const double *${rKw} A, const double *${rKw} B, double *${rKw} C, const double *${rKw} bias, int iStart, int iEnd, int jStart, int jEnd) {`
  );
  if (genome.loopOrder === "ikj" || genome.loopOrder === "kij") {
    lines.push("  for (int i = iStart; i < iEnd; ++i) {");
    lines.push("    for (int j = jStart; j < jEnd; ++j) {");
    lines.push(fuseInReg ? "      C[i * KN + j] = bias[j];" : "      C[i * KN + j] = 0.0;");
    lines.push("    }");
    lines.push("  }");
    if (genome.loopOrder === "ikj") {
      lines.push("  for (int i = iStart; i < iEnd; ++i) {");
      lines.push("    for (int k = 0; k < KK; ++k) {");
      lines.push("      const double aik = A[i * KK + k];");
      lines.push("      for (int j = jStart; j < jEnd; ++j) {");
      lines.push("        C[i * KN + j] += aik * B[k * KN + j];");
      lines.push("      }");
      lines.push("    }");
      lines.push("  }");
    } else {
      lines.push("  for (int k = 0; k < KK; ++k) {");
      lines.push("    for (int i = iStart; i < iEnd; ++i) {");
      lines.push("      const double aik = A[i * KK + k];");
      lines.push("      for (int j = jStart; j < jEnd; ++j) {");
      lines.push("        C[i * KN + j] += aik * B[k * KN + j];");
      lines.push("      }");
      lines.push("    }");
      lines.push("  }");
    }
    if (fuseInReg) {
      lines.push("  for (int i = iStart; i < iEnd; ++i) {");
      lines.push("    for (int j = jStart; j < jEnd; ++j) {");
      lines.push("      double v = C[i * KN + j];");
      lines.push("      C[i * KN + j] = v > 0.0 ? v : 0.0;");
      lines.push("    }");
      lines.push("  }");
    }
  } else if (genome.loopOrder === "jik") {
    lines.push("  for (int j = jStart; j < jEnd; ++j) {");
    lines.push("    for (int i = iStart; i < iEnd; ++i) {");
    lines.push(fuseInReg ? "      double sum = bias[j];" : "      double sum = 0.0;");
    lines.push("      for (int k = 0; k < KK; ++k) {");
    lines.push("        sum += A[i * KK + k] * B[k * KN + j];");
    lines.push("      }");
    lines.push(fuseInReg ? "      C[i * KN + j] = sum > 0.0 ? sum : 0.0;" : "      C[i * KN + j] = sum;");
    lines.push("    }");
    lines.push("  }");
  } else {
    lines.push("  for (int i = iStart; i < iEnd; ++i) {");
    lines.push("    for (int j = jStart; j < jEnd; ++j) {");
    lines.push(fuseInReg ? "      double sum = bias[j];" : "      double sum = 0.0;");
    lines.push("      for (int k = 0; k < KK; ++k) {");
    lines.push("        sum += A[i * KK + k] * B[k * KN + j];");
    lines.push("      }");
    lines.push(fuseInReg ? "      C[i * KN + j] = sum > 0.0 ? sum : 0.0;" : "      C[i * KN + j] = sum;");
    lines.push("    }");
    lines.push("  }");
  }
  lines.push("}");
  lines.push("");

  lines.push(
    `void shiyan_generated_kernel(const double *${rKw} A_all, const double *${rKw} B_all, double *${rKw} C_all, const double *${rKw} bias, int batch_count) {`
  );
  lines.push("  const int strideA = KM * KK;");
  lines.push("  const int strideB = KK * KN;");
  lines.push("  const int strideC = KM * KN;");
  if (genome.packB) {
    lines.push("  double B_pack[KK * KN] __attribute__((aligned(64)));");
  }
  lines.push("  for (int b = 0; b < batch_count; ++b) {");
  if (genome.prefetchDist > 0) {
    lines.push(`    if (b + ${genome.prefetchDist} < batch_count) {`);
    lines.push(`      __builtin_prefetch(A_all + (size_t)(b + ${genome.prefetchDist}) * strideA, 0, 3);`);
    lines.push(`      __builtin_prefetch(B_all + (size_t)(b + ${genome.prefetchDist}) * strideB, 0, 3);`);
    lines.push("    }");
  }
  lines.push("    const double *A = A_all + (size_t)b * strideA;");
  lines.push("    const double *B_src = B_all + (size_t)b * strideB;");
  lines.push("    double *C = C_all + (size_t)b * strideC;");
  if (genome.packB) {
    lines.push("    for (int idx = 0; idx < KK * KN; ++idx) { B_pack[idx] = B_src[idx]; }");
    lines.push("    const double *B = B_pack;");
  } else {
    lines.push("    const double *B = B_src;");
  }

  const mMain = Math.floor(M / mr) * mr;
  const nMain = Math.floor(N / nr) * nr;
  if (mMain > 0 && nMain > 0) {
    if (genome.loopOrder === "jik") {
      lines.push(`    for (int j = 0; j < ${nMain}; j += ${nr}) {`);
      lines.push(`      for (int i = 0; i < ${mMain}; i += ${mr}) {`);
      lines.push(`        micro_tile_${mr}x${nr}(A, B, C, bias, i, j);`);
      lines.push("      }");
      lines.push("    }");
    } else {
      lines.push(`    for (int i = 0; i < ${mMain}; i += ${mr}) {`);
      lines.push(`      for (int j = 0; j < ${nMain}; j += ${nr}) {`);
      lines.push(`        micro_tile_${mr}x${nr}(A, B, C, bias, i, j);`);
      lines.push("      }");
      lines.push("    }");
    }
  }
  if (nMain < N && mMain > 0) {
    lines.push(`    tail_gemm_region(A, B, C, bias, 0, ${mMain}, ${nMain}, KN);`);
  }
  if (mMain < M) {
    lines.push(`    tail_gemm_region(A, B, C, bias, ${mMain}, KM, 0, KN);`);
  }
  if (isFused && !fuseInReg) {
    lines.push("    for (int i = 0; i < KM; ++i) {");
    lines.push("      for (int j = 0; j < KN; ++j) {");
    lines.push("        double v = C[i * KN + j] + bias[j];");
    lines.push("        C[i * KN + j] = v > 0.0 ? v : 0.0;");
    lines.push("      }");
    lines.push("    }");
  }
  lines.push("  }");
  lines.push("}");
  return lines.join("\n") + "\n";
}

export function emitVerifierHarnessC(
  genome: KernelGenome,
  shape: KernelWorkloadShape,
  injectBugForTest = false,
): string {
  const kernelFn = emitKernelFunctionC(genome, shape, injectBugForTest);
  return `#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

${kernelFn}

int main(int argc, char **argv) {
  if (argc < 4) {
    fprintf(stderr, "usage: %s <in.bin> <out.bin> <batch_count>\\n", argv[0]);
    return 2;
  }
  int batch = atoi(argv[3]);
  size_t nA = (size_t)batch * KM * KK;
  size_t nB = (size_t)batch * KK * KN;
  size_t nBias = (size_t)KN;
  size_t nC = (size_t)batch * KM * KN;

  double *A = (double *)aligned_alloc(64, ((nA * sizeof(double) + 63) / 64) * 64);
  double *B = (double *)aligned_alloc(64, ((nB * sizeof(double) + 63) / 64) * 64);
  double *bias = (double *)aligned_alloc(64, ((nBias * sizeof(double) + 63) / 64) * 64);
  double *C = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);
  if (!A || !B || !bias || !C) return 3;

  FILE *fi = fopen(argv[1], "rb");
  if (!fi) return 4;
  if (fread(A, sizeof(double), nA, fi) != nA) return 5;
  if (fread(B, sizeof(double), nB, fi) != nB) return 6;
  if (fread(bias, sizeof(double), nBias, fi) != nBias) return 7;
  fclose(fi);

  shiyan_generated_kernel(A, B, C, bias, batch);

  FILE *fo = fopen(argv[2], "wb");
  if (!fo) return 8;
  if (fwrite(C, sizeof(double), nC, fo) != nC) return 9;
  fclose(fo);

  free(A); free(B); free(bias); free(C);
  return 0;
}
`;
}

const ORACLE_PY = `
import json, subprocess, sys, os
import numpy as np

bin_path = sys.argv[1]
family = sys.argv[2]
M = int(sys.argv[3])
N = int(sys.argv[4])
K = int(sys.argv[5])
tmp_dir = sys.argv[6]

rng = np.random.default_rng(20261229)

cases = [
  ("random_mixed", 8, rng.standard_normal((8, M, K)), rng.standard_normal((8, K, N)), rng.standard_normal((N,))),
  ("all_zeros", 4, np.zeros((4, M, K)), np.zeros((4, K, N)), np.zeros((N,))),
  ("all_negative_relu_edge", 4, -np.abs(rng.standard_normal((4, M, K))), np.abs(rng.standard_normal((4, K, N))), -np.abs(rng.standard_normal((N,)))),
  ("high_dynamic_range", 4, rng.uniform(-1e3, 1e3, (4, M, K)), rng.uniform(-1e-3, 1e-1, (4, K, N)), rng.uniform(-50.0, 50.0, (N,))),
]

max_abs = 0.0
for name, batch, A, B, bias in cases:
  A = np.ascontiguousarray(A, dtype=np.float64)
  B = np.ascontiguousarray(B, dtype=np.float64)
  bias = np.ascontiguousarray(bias, dtype=np.float64)
  in_p = os.path.join(tmp_dir, f"{name}.in")
  out_p = os.path.join(tmp_dir, f"{name}.out")
  with open(in_p, "wb") as f:
    f.write(A.tobytes())
    f.write(B.tobytes())
    f.write(bias.tobytes())
  subprocess.run([bin_path, in_p, out_p, str(batch)], check=True)
  got = np.fromfile(out_p, dtype=np.float64).reshape((batch, M, N))
  ref = np.matmul(A, B)
  if family == "fused_gemm_bias_relu":
    ref = np.maximum(ref + bias[None, None, :], 0.0)
  err = float(np.max(np.abs(got - ref)))
  if err > max_abs:
    max_abs = err
  if not np.allclose(got, ref, rtol=1e-11, atol=1e-10):
    print(json.dumps({"passed": False, "failedCase": name, "maxAbsError": err, "casesChecked": len(cases)}))
    sys.exit(0)

print(json.dumps({"passed": True, "maxAbsError": max_abs, "casesChecked": len(cases)}))
`;

export function compileAndVerifyKernel(
  genome: KernelGenome,
  shape: KernelWorkloadShape,
  injectBugForTest = false,
): CompiledKernelArtifact {
  const isa = detectHostIsa();
  const flags = compilerFlagsForGenome(genome, isa);
  const gHash = genomeHash(genome);
  const src = emitVerifierHarnessC(genome, shape, injectBugForTest);
  const sHash = sha256Text(src);
  const workDir = mkdtempSync(path.join(tmpdir(), "shiyan-m666-"));

  try {
    const srcPath = path.join(workDir, "kernel.c");
    const binPath = path.join(workDir, "kernel_verify");
    writeFileSync(srcPath, src, "utf8");

    const t0 = performance.now();
    try {
      execFileSync("gcc", [...flags, srcPath, "-o", binPath, "-lm"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      const compileMs = Number((performance.now() - t0).toFixed(3));
      const stderr = err instanceof Error ? err.message : String(err);
      return {
        genomeSha256: gHash,
        sourceSha256: sHash,
        binarySha256: null,
        compileOk: false,
        compileMs,
        compileFlags: flags,
        compileStderr: stderr.slice(0, 500),
        oraclePassed: false,
        oracleMaxAbsError: null,
        oracleCasesChecked: 0,
        rejectionReason: "COMPILE_FAILED",
      };
    }
    const compileMs = Number((performance.now() - t0).toFixed(3));
    const binHash = sha256Buffer(readFileSync(binPath));

    const pyPath = path.join(workDir, "oracle.py");
    writeFileSync(pyPath, ORACLE_PY, "utf8");
    const out = execFileSync(
      "python3",
      [pyPath, binPath, shape.family, String(shape.m), String(shape.n), String(shape.k), workDir],
      { encoding: "utf8" },
    );
    const parsed = JSON.parse(out.trim()) as {
      passed: boolean;
      failedCase?: string;
      maxAbsError: number;
      casesChecked: number;
    };

    return {
      genomeSha256: gHash,
      sourceSha256: sHash,
      binarySha256: binHash,
      compileOk: true,
      compileMs,
      compileFlags: flags,
      compileStderr: "",
      oraclePassed: parsed.passed,
      oracleMaxAbsError: parsed.maxAbsError,
      oracleCasesChecked: parsed.casesChecked,
      rejectionReason: parsed.passed ? null : `ORACLE_MISMATCH:${parsed.failedCase ?? "unknown"}`,
    };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}
