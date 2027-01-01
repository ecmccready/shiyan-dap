import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";
import { readM697HostProfile, type M697HostProfile } from "./m697-levers";

export type M706HostProfile = M697HostProfile;
export const readM706HostProfile = readM697HostProfile;

export function ensureM706Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  const shiyan = path.join(HW_CACHE, "matrix_trial_shiyan_m706");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm) || !existsSync(shiyan)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m706.sh")], { stdio: "pipe" });
  }
  return { naive, openblas, libxsmm, shiyan };
}

export function m706BinaryForBackend(backend: string): string {
  const bins = ensureM706Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m706ExecutionKey(cand: CandidateSpec): string {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m706BinaryForBackend(backend);
  return bin + "::" + backend;
}

export function m706KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m706_kernels.c"), "utf8"));
}

export function m706SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

export function m706WorkloadFlops(w: { readonly m: number; readonly n: number; readonly k: number; readonly batchCount: number }): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m706Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id, leanBinaryNoOpenBlas: true }, simulationOnly: false };
}

export function m706MatrixLeverSpace(w: MatrixWorkload, host: M706HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  enumerated++;
  const id = "sy_m706_lean_mr4_" + fz;
  if (!host.isa.avx512f) {
    pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
  } else if (nv > 3) {
    pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
  } else {
    out.push(m706Cand(id));
  }
  enumerated++;
  pruned.push({
    candidateId: "sy_m706_mr6_" + fz,
    rule: "Lean MR=4+1 outer-batch NV={1,2,3} kernel dominates MR=6 and keeps single-TU compile <= 281ms live",
    kind: "HARD_PRUNE",
  });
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
    preferences: ["lean(-lm only) NV=" + nv + " candidates=[" + out.map((c) => c.candidateId).join(",") + "]"],
    enumerated,
  };
}
