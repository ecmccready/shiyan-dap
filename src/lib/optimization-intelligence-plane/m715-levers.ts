/**
 * M715 Gemm-Specialist Lever Space (CPU_LIVE):
 *  - fused_gemm_bias_relu (small & medium): sy_m711_lean_fused_f (BYTE-IDENTICAL behavior to M711/M714)
 *  - small batched_gemm (m,n,k <= 10):      sy_m715_gemm_fullm_zmm (admitted specialist on 715001xx training)
 *  - medium batched_gemm (m,n,k > 10):      sy_m715_gemm_mr8_nv23  (admitted specialist on 715001xx training)
 *  - Mandatory fallback:                    bestFreeCandidate (DEFAULTS / EXPERT_SETUP / LIBXSMM_OR_OPENBLAS)
 * Uses cand.payload.binaryPath so m711-engine.ts stays 100% byte-identical.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { LeverSpace, PruneRecord } from "./m695-levers";
import { ensureM711Binaries, m711SizeBucket, readM711HostProfile, type M711HostProfile } from "./m711-levers";

export const M715_KERNEL_SRC_PATH = path.join(HW_DIR, "shiyan_m715_kernels.c");
export const M715_TRAIN_CANDIDATES_SRC_PATH = path.join(HW_DIR, "shiyan_m715_train_candidates.c");
export const M715_SHIYAN_BIN_PATH = path.join(HW_CACHE, "matrix_trial_shiyan_m715");

export function m715KernelSourceSha(): string {
  return sha256Text(readFileSync(M715_KERNEL_SRC_PATH, "utf8"));
}

export function ensureM715Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyanM711: string;
  readonly shiyanM715: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const baseBins = ensureM711Binaries();
  if (!existsSync(M715_SHIYAN_BIN_PATH)) {
    const hObj = path.join(HW_CACHE, "matrix_trial_m715_o3.o");
    const kObj = path.join(HW_CACHE, "shiyan_m715_kernels.o");
    execFileSync(
      "cc",
      ["-O3", "-std=c11", "-ffp-contract=fast", "-march=native", "-DHAVE_SHIYAN_STRUCT", "-c", path.join(HW_DIR, "matrix_trial.c"), "-o", hObj],
      { stdio: "pipe" },
    );
    execFileSync(
      "cc",
      ["-O2", "-std=c11", "-ffp-contract=fast", "-march=native", "-DHAVE_SHIYAN_STRUCT", "-c", M715_KERNEL_SRC_PATH, "-o", kObj],
      { stdio: "pipe" },
    );
    execFileSync("cc", [hObj, kObj, "-lm", "-o", M715_SHIYAN_BIN_PATH], { stdio: "pipe" });
  }
  return {
    naive: baseBins.naive,
    openblas: baseBins.openblas,
    libxsmm: baseBins.libxsmm,
    shiyanM711: baseBins.shiyan,
    shiyanM715: M715_SHIYAN_BIN_PATH,
  };
}

function m715Cand(id: string, binaryPath: string): CandidateSpec {
  return {
    candidateId: id,
    family: "small_matrix_kernel",
    engineId: "PRIOR",
    payload: { backend: id, binaryPath, leanBinaryNoOpenBlas: true },
    simulationOnly: false,
  };
}

export function m715MatrixLeverSpace(w: MatrixWorkload, host: M711HostProfile = readM711HostProfile()): LeverSpace {
  const bins = ensureM715Binaries();
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const bucket = m711SizeBucket(w);
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  enumerated++;
  if (fused) {
    // Fused path stays byte-identical in behavior to M711/M714
    const id = "sy_m711_lean_fused_f";
    if (!host.isa.avx512f) {
      pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
    } else if (nv > 3) {
      pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
    } else {
      out.push(m715Cand(id, bins.shiyanM715));
    }
  } else {
    const id = bucket === "small" ? "sy_m715_gemm_fullm_zmm" : "sy_m715_gemm_mr8_nv23";
    if (!host.isa.avx512f) {
      pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
    } else if (nv > 3) {
      pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
    } else {
      out.push(m715Cand(id, bins.shiyanM715));
    }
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
    preferences: ["M715 route " + w.kernelFamily + ":" + bucket + " -> " + out.map((c) => c.candidateId).join(",")],
    enumerated,
  };
}
