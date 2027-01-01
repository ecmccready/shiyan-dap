/**
 * M704 Matrix-Win Lever Space & Shape-Family Classifier (CPU_LIVE).
 *
 * Simultaneous outer-batch NV={1,2,3} AVX-512 microkernels:
 *   - sy_m704_mr4_pf0_{n,f}: MR=4+1 with simultaneous NV=1,2,3 register blocking
 *   - sy_m704_mr6_pf0_{n,f}: MR=6+4+1 with simultaneous NV=1,2 register blocking
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";

export interface M704HostProfile {
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly isa: { readonly avx2: boolean; readonly fma: boolean; readonly avx512f: boolean };
}

export type M704TileClass = "m_lt_6" | "m_mod6_clean" | "m_mod4_clean" | "medium";

export function readM704HostProfile(): M704HostProfile {
  const cpuinfo = existsSync("/proc/cpuinfo") ? readFileSync("/proc/cpuinfo", "utf8") : "";
  const flagsLine = cpuinfo.split("\n").find((l) => l.startsWith("flags")) ?? "";
  const flags = new Set(flagsLine.split(":")[1]?.trim().split(/\s+/) ?? []);
  return {
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    cpuCount: os.cpus().length,
    isa: { avx2: flags.has("avx2"), fma: flags.has("fma"), avx512f: flags.has("avx512f") },
  };
}

export function m704KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m704_kernels.c"), "utf8"));
}

export function ensureM704Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  const bins = {
    naive: path.join(HW_CACHE, "matrix_trial_naive"),
    openblas: path.join(HW_CACHE, "matrix_trial_openblas"),
    libxsmm: path.join(HW_CACHE, "matrix_trial_libxsmm"),
    shiyan: path.join(HW_CACHE, "matrix_trial_shiyan_m704"),
  };
  if (!Object.values(bins).every((p) => existsSync(p))) {
    execFileSync("bash", [path.join(HW_DIR, "build-m704.sh")], { stdio: "pipe" });
  }
  return bins;
}

export function m704BinaryForBackend(backend: string): string {
  const bins = ensureM704Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m704ExecutionKey(cand: CandidateSpec): string {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m704BinaryForBackend(backend);
  return `${bin}::${backend}`;
}

export function m704SizeBucket(w: Pick<MatrixWorkload, "m" | "n">): "small" | "medium" {
  return w.m <= 10 && w.n <= 10 ? "small" : "medium";
}

export function m704TileClass(m: number): M704TileClass {
  if (m < 6) return "m_lt_6";
  if (m >= 12) return "medium";
  if ((m % 6 === 0 || m % 6 === 1) && m % 4 !== 0) return "m_mod6_clean";
  return "m_mod4_clean";
}

export function m704ShapeKey(w: Pick<MatrixWorkload, "kernelFamily" | "m" | "n">): string {
  const nv = Math.ceil(w.n / 8);
  return `${w.kernelFamily}:${m704TileClass(w.m)}:nv${nv}`;
}

export function m704CrossFamilyShapeKey(w: Pick<MatrixWorkload, "m" | "n">): string {
  const nv = Math.ceil(w.n / 8);
  return `${m704TileClass(w.m)}:nv${nv}`;
}

export function m704WorkloadFlops(w: Pick<MatrixWorkload, "m" | "n" | "k" | "batchCount">): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m704Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

export function m704MatrixLeverSpace(w: MatrixWorkload, host: M704HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  for (const mr of ["mr4", "mr6"] as const) {
    enumerated++;
    const id = `sy_m704_${mr}_pf0_${fz}`;
    if (!host.isa.avx512f) {
      pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
      continue;
    }
    if (nv > 3) {
      pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
      continue;
    }
    if (mr === "mr6" && nv === 3) {
      pruned.push({ candidateId: id, rule: "MR=6 with NV=3 (18 accumulators + B/A regs) causes register pressure on n>16; MR=4 simultaneous NV=3 dominates", kind: "HARD_PRUNE" });
      continue;
    }
    if (mr === "mr6" && w.m < 6) {
      pruned.push({ candidateId: id, rule: "m < 6 never enters MR=6 main loop (i0 + 6 <= m is false); MR=4 strictly dominates", kind: "HARD_PRUNE" });
      continue;
    }
    out.push(m704Cand(id));
  }

  pruned.push({
    candidateId: `sy_m704_*_pf1_${fz}`,
    rule: "Software batch prefetching adds load/store-queue pressure on L2-resident small-matrix streams; hardware stride prefetcher dominates",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: "threads>=2",
    rule: "Amdahl/core-ms dominance: single-job harness startup+fill+fwrite is >65% serial, so core-ms=cores*wallMs strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: fused ? "sy_m704_*_s" : "sy_m704_*_f",
    rule: fused ? "in-register bias-preload + ReLU fusion strictly dominates separate epilogue pass over C" : "fusion lever collapses for non-fused batched_gemm",
    kind: "HARD_PRUNE",
  });

  const prefs = [
    `outer-batch simultaneous NV=${nv} tileClass=${m704TileClass(w.m)} candidates=[${out.map((c) => c.candidateId).join(",")}] + 2x K-unroll + bias preload`,
  ];

  const expertSeed: CandidateSpec = {
    candidateId: "expert_openblas",
    family: "small_matrix_kernel",
    engineId: "EXPERT_SETUP",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
  return { candidates: out, expertSeed, pruned, preferences: prefs, enumerated: enumerated + 3 };
}
