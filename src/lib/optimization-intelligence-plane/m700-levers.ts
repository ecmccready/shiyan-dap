/**
 * M700 host profile, clean per-backend binary routing, FMA-enabled structural AVX-512 lever space,
 * and analytic pruning for small_matrix_kernel workloads.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";
import { readM697HostProfile, type M697HostProfile } from "./m697-levers";

export type M700HostProfile = M697HostProfile;
export const readM700HostProfile = readM697HostProfile;

export function ensureM700Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  const shiyan = path.join(HW_CACHE, "matrix_trial_shiyan_m700");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm) || !existsSync(shiyan)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m700.sh")], { stdio: "pipe" });
  }
  return { naive, openblas, libxsmm, shiyan };
}

export function m700BinaryForBackend(backend: string): string {
  const bins = ensureM700Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m700KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m700_kernels.c"), "utf8"));
}

export function m700SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

export function m700WorkloadFlops(w: { readonly m: number; readonly n: number; readonly k: number; readonly batchCount: number }): number {
  return 2 * w.m * w.n * w.k * w.batchCount;
}

function m700Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

export function m700MatrixLeverSpace(w: MatrixWorkload, host: M700HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  for (const mr of [4, 6]) {
    for (const pf of ["pf0", "pf1"]) {
      enumerated++;
      const id = `sy_m700_mr${mr}_${pf}_${fz}`;
      if (!host.isa.avx512f) {
        pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
        continue;
      }
      if (nv > 3) {
        pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
        continue;
      }
      if (mr * nv + nv + 2 > host.vectorRegisters) {
        pruned.push({ candidateId: id, rule: "register tile MR*NV+NV+2 exceeds 32 ZMM registers", kind: "HARD_PRUNE" });
        continue;
      }
      if (mr > w.m) {
        pruned.push({ candidateId: id, rule: `MR=${mr} exceeds m=${w.m} (tile rows can never be filled)`, kind: "HARD_PRUNE" });
        continue;
      }
      out.push(m700Cand(id));
    }
  }

  pruned.push({
    candidateId: "threads>=2",
    rule: "Amdahl/core-ms dominance: single-job harness startup+fill+fwrite is >65% serial, so core-ms=cores*wallMs strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: fused ? "sy_m700_*_s" : "sy_m700_*_f",
    rule: fused ? "in-register bias+ReLU fusion strictly dominates separate epilogue pass over C" : "fusion lever collapses for non-fused batched_gemm",
    kind: "HARD_PRUNE",
  });

  const wsBytes = w.batchCount * (w.m * w.k + w.k * w.n + w.m * w.n) * 8;
  const exceedsL2 = host.l2KiB !== null && wsBytes > host.l2KiB * 1024;
  const isSmall = m700SizeBucket(w) === "small";
  const prefs = [
    `workingSet=${(wsBytes / (1024 * 1024)).toFixed(2)} MiB vs L2=${host.l2KiB ?? "?"} KiB -> ${exceedsL2 ? "prefer pf1 (L1 batch prefetch)" : "prefer pf0"}`,
    `shape bucket=${isSmall ? "small (m<=10): prefer mr4" : "medium (m>10): prefer mr6 then mr4"}`,
  ];

  const score = (c: CandidateSpec): number => {
    let s = 0;
    const isMr4 = c.candidateId.includes("_mr4_");
    const isPf1 = c.candidateId.includes("_pf1_");
    if (isSmall ? !isMr4 : isMr4) s += 0.2;
    if (exceedsL2 ? !isPf1 : isPf1) s += 0.1;
    return s;
  };
  const ordered = [...out].sort((a, b) => score(a) - score(b));
  const expertSeed: CandidateSpec = {
    candidateId: "expert_openblas",
    family: "small_matrix_kernel",
    engineId: "EXPERT_SETUP",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
  return { candidates: ordered, expertSeed, pruned, preferences: prefs, enumerated };
}
