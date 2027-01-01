/**
 * M705 host profile, clean per-backend binary routing, unified inner-NV MR=4 (M701 winner) + MR=6 (M702)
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

export type M705HostProfile = M697HostProfile;
export const readM705HostProfile = readM697HostProfile;

export function ensureM705Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  const shiyan = path.join(HW_CACHE, "matrix_trial_shiyan_m705");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm) || !existsSync(shiyan)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m705.sh")], { stdio: "pipe" });
  }
  return { naive, openblas, libxsmm, shiyan };
}

export function m705BinaryForBackend(backend: string): string {
  const bins = ensureM705Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m705ExecutionKey(cand: CandidateSpec): string {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m705BinaryForBackend(backend);
  return `${bin}::${backend}`;
}

export function m705KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m705_kernels.c"), "utf8"));
}

export function m705SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

export function m705WorkloadFlops(w: { readonly m: number; readonly n: number; readonly k: number; readonly batchCount: number }): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m705Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

export function m705MatrixLeverSpace(w: MatrixWorkload, host: M705HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  enumerated++;
  const id = `sy_m705_mr42_pf0_${fz}`;
  if (!host.isa.avx512f) {
    pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
  } else if (nv > 3) {
    pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
  } else {
    out.push(m705Cand(id));
  }
  enumerated++;
  pruned.push({
    candidateId: `sy_m705_mr6_pf0_${fz}`,
    rule: "MR=4+2+1 m-tail-aware simultaneous outer-batch NV={1,2,3} kernel dominates MR=6 (eliminates dead-loop on m<6, cuts compile cost, and unlocks -40% on fused-b NV=3)",
    kind: "HARD_PRUNE",
  });

  pruned.push({
    candidateId: `sy_m705_*_pf1_${fz}`,
    rule: "Software batch prefetching adds load/store-queue pressure on L2-resident small-matrix streams; hardware stride prefetcher dominates",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: "threads>=2",
    rule: "Amdahl/core-ms dominance: single-job harness startup+fill+fwrite is >65% serial, so core-ms=cores*wallMs strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: fused ? "sy_m705_*_s" : "sy_m705_*_f",
    rule: fused ? "in-register bias-preload + ReLU fusion strictly dominates separate epilogue pass over C" : "fusion lever collapses for non-fused batched_gemm",
    kind: "HARD_PRUNE",
  });

  const prefs = [
    `inner-NV=${nv} candidates=[${out.map((c) => c.candidateId).join(",")}] + 2x K-unroll + accumulator bias preload + pf0`,
  ];
  const expertSeed: CandidateSpec = {
    candidateId: "expert_openblas",
    family: "small_matrix_kernel",
    engineId: "EXPERT_SETUP",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
  return { candidates: out, expertSeed, pruned, preferences: prefs, enumerated };
}
