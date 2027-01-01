/**
 * M708 Three-Workload Convergence Lever Space:
 *  - gemm-a (small batched_gemm):  sy_m708_mr42_n
 *  - gemm-b (medium batched_gemm): sy_m708_mr4_nv_n
 *  - fused-a & fused-b:            sy_m708_lean_fused_f
 *  - Mandatory fallback:           expert_openblas
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";
import { readM697HostProfile, type M697HostProfile } from "./m697-levers";
import { resolveM708KernelBinary } from "./m708-cache";

export type M708HostProfile = M697HostProfile;
export const readM708HostProfile = readM697HostProfile;

export function ensureM708Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m708.sh")], { stdio: "pipe" });
  }
  const cached = resolveM708KernelBinary();
  return { naive, openblas, libxsmm, shiyan: cached.binaryPath };
}

export function m708BinaryForBackend(backend: string): string {
  const bins = ensureM708Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m708ExecutionKey(cand: CandidateSpec): string {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m708BinaryForBackend(backend);
  return bin + "::" + backend;
}

export function m708KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m708_kernels.c"), "utf8"));
}

export function m708SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

export function m708WorkloadFlops(w: { readonly m: number; readonly n: number; readonly k: number; readonly batchCount: number }): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m708Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id, leanBinaryNoOpenBlas: true }, simulationOnly: false };
}

export function m708MatrixLeverSpace(w: MatrixWorkload, host: M708HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const bucket = m708SizeBucket(w);
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  enumerated++;
  const id = fused
    ? "sy_m708_lean_fused_f"
    : bucket === "small"
      ? "sy_m708_mr42_n"
      : "sy_m708_mr4_nv_n";
  if (!host.isa.avx512f) {
    pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
  } else if (nv > 3) {
    pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
  } else {
    out.push(m708Cand(id));
  }
  enumerated++;
  pruned.push({
    candidateId: "threads>=2",
    rule: "Single-job harness startup+fill+fwrite is >65% serial; core-ms strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });

  const expertSeed: CandidateSpec = {
    candidateId: "expert_openblas",
    family: "small_matrix_kernel",
    engineId: "EXPERT_SETUP",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
  return {
    candidates: out,
    expertSeed,
    pruned,
    preferences: ["M708 route " + w.kernelFamily + ":" + bucket + " -> " + out.map((c) => c.candidateId).join(",")],
    enumerated,
  };
}
