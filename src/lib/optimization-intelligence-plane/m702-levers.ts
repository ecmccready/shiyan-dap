/**
 * M702 host profile, clean per-backend binary routing, compact single-function MR=8+4+2+1
 * AVX-512 lever space, and analytic pruning for small_matrix_kernel workloads.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";
import { readM697HostProfile, type M697HostProfile } from "./m697-levers";

export type M702HostProfile = M697HostProfile;
export const readM702HostProfile = readM697HostProfile;

export function ensureM702Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  const shiyan = path.join(HW_CACHE, "matrix_trial_shiyan_m702");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm) || !existsSync(shiyan)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m702.sh")], { stdio: "pipe" });
  }
  return { naive, openblas, libxsmm, shiyan };
}

export function m702BinaryForBackend(backend: string): string {
  const bins = ensureM702Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m702ExecutionKey(cand: CandidateSpec): string {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m702BinaryForBackend(backend);
  return `${bin}::${backend}`;
}

export function m702KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m702_kernels.c"), "utf8"));
}

export function m702SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

export function m702WorkloadFlops(w: { readonly m: number; readonly n: number; readonly k: number; readonly batchCount: number }): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m702Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

export function m702MatrixLeverSpace(w: MatrixWorkload, host: M702HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  enumerated++;
  const id = `sy_m702_mr6_pf0_${fz}`;
  if (!host.isa.avx512f) {
    pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
  } else if (nv > 3) {
    pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
  } else {
    out.push(m702Cand(id));
  }

  pruned.push({
    candidateId: `sy_m702_mr6_pf1_${fz}`,
    rule: "Software batch prefetching adds load/store-queue pressure on L2-resident small-matrix streams; hardware stride prefetcher dominates",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: "sy_m702_mr4_only_*",
    rule: "Inner-NV MR=6 (NV=1,2) / MR=4 (NV=3) cascade keeps A broadcast once across all NV columns and dominates standalone MR=4",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: "threads>=2",
    rule: "Amdahl/core-ms dominance: single-job harness startup+fill+fwrite is >65% serial, so core-ms=cores*wallMs strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: fused ? "sy_m702_*_s" : "sy_m702_*_f",
    rule: fused ? "in-register bias-preload + ReLU fusion strictly dominates separate epilogue pass over C" : "fusion lever collapses for non-fused batched_gemm",
    kind: "HARD_PRUNE",
  });

  const prefs = [
    `inner-NV=${nv} tile=MR${nv <= 2 ? 6 : 4}+4+2+1 + 2x K-unroll + accumulator bias preload + pf0`,
  ];
  const ordered = [...out];
  const expertSeed: CandidateSpec = {
    candidateId: "expert_openblas",
    family: "small_matrix_kernel",
    engineId: "EXPERT_SETUP",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
  return { candidates: ordered, expertSeed, pruned, preferences: prefs, enumerated };
}
