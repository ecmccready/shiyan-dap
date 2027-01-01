/**
 * M697 host profile (zero compile cost via /proc/cpuinfo + /sys), clean per-backend binary routing,
 * structural AVX-512 lever space, and analytic pruning for small_matrix_kernel workloads.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { maxTrialCoresOnHost } from "./m693-selector";
import { detectIsa, type LeverSpace, type PruneRecord } from "./m695-levers";

export interface M697HostProfile {
  readonly cpuModel: string;
  readonly logicalCpus: number;
  readonly physicalCores: number;
  readonly trialCores: number;
  readonly isa: { readonly avx512f: boolean; readonly avx2: boolean; readonly fma: boolean; readonly amx: boolean };
  readonly vectorWidthDoubles: number;
  readonly vectorRegisters: number;
  readonly l1dKiB: number | null;
  readonly l2KiB: number | null;
  readonly l3KiB: number | null;
  readonly profileCostCoreMs: number;
}

function readCacheKiB(level: number, type: string): number | null {
  const dir = "/sys/devices/system/cpu/cpu0/cache";
  if (!existsSync(dir)) return null;
  for (const idx of readdirSync(dir)) {
    try {
      const lv = Number(readFileSync(path.join(dir, idx, "level"), "utf8").trim());
      const ty = readFileSync(path.join(dir, idx, "type"), "utf8").trim();
      if (lv === level && (ty === type || ty === "Unified")) {
        const raw = readFileSync(path.join(dir, idx, "size"), "utf8").trim();
        const m = /^(\d+)([KMG]?)/.exec(raw);
        if (!m) return null;
        const v = Number(m[1]);
        return m[2] === "M" ? v * 1024 : m[2] === "G" ? v * 1024 * 1024 : v;
      }
    } catch {
      // skip
    }
  }
  return null;
}

function physicalCoreCount(): number {
  try {
    const txt = readFileSync("/proc/cpuinfo", "utf8");
    const ids = new Set<string>();
    let phys = "0";
    for (const line of txt.split("\n")) {
      if (line.startsWith("physical id")) phys = line.split(":")[1]!.trim();
      if (line.startsWith("core id")) ids.add(`${phys}:${line.split(":")[1]!.trim()}`);
    }
    return ids.size > 0 ? ids.size : os.cpus().length;
  } catch {
    return os.cpus().length;
  }
}

export function readM697HostProfile(): M697HostProfile {
  const t0 = performance.now();
  const isa = detectIsa();
  return {
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    logicalCpus: os.cpus().length,
    physicalCores: physicalCoreCount(),
    trialCores: maxTrialCoresOnHost(),
    isa,
    vectorWidthDoubles: isa.avx512f ? 8 : isa.avx2 ? 4 : 2,
    vectorRegisters: isa.avx512f ? 32 : 16,
    l1dKiB: readCacheKiB(1, "Data"),
    l2KiB: readCacheKiB(2, "Unified"),
    l3KiB: readCacheKiB(3, "Unified"),
    profileCostCoreMs: Number((performance.now() - t0).toFixed(3)),
  };
}

export function ensureM697Binaries(): {
  readonly naive: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly shiyan: string;
} {
  mkdirSync(HW_CACHE, { recursive: true });
  const naive = path.join(HW_CACHE, "matrix_trial_naive");
  const openblas = path.join(HW_CACHE, "matrix_trial_openblas");
  const libxsmm = path.join(HW_CACHE, "matrix_trial_libxsmm");
  const shiyan = path.join(HW_CACHE, "matrix_trial_shiyan");
  if (!existsSync(naive) || !existsSync(openblas) || !existsSync(libxsmm) || !existsSync(shiyan)) {
    execFileSync("bash", [path.join(HW_DIR, "build-m697.sh")], { stdio: "pipe" });
  }
  return { naive, openblas, libxsmm, shiyan };
}

export function m697BinaryForBackend(backend: string): string {
  const bins = ensureM697Binaries();
  if (backend === "openblas") return bins.openblas;
  if (backend === "libxsmm") return bins.libxsmm;
  if (backend.startsWith("sy_") || backend.startsWith("probe:")) return bins.shiyan;
  return bins.naive;
}

export function m697KernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m697_kernels.c"), "utf8"));
}

export function m697SizeBucket(w: MatrixWorkload): "small" | "medium" {
  return Math.max(w.m, w.n, w.k) <= 10 ? "small" : "medium";
}

function m697Cand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

export function m697MatrixLeverSpace(w: MatrixWorkload, host: M697HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const fz = fused ? "f" : "n";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;

  for (const mr of [4, 6]) {
    for (const pf of ["pf0", "pf1"]) {
      enumerated++;
      const id = `sy_m697_mr${mr}_${pf}_${fz}`;
      if (!host.isa.avx512f) {
        pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F", kind: "HARD_PRUNE" });
        continue;
      }
      if (nv > 3) {
        pruned.push({ candidateId: id, rule: "n > 24 doubles exceeds NV <= 3 register-tile family", kind: "HARD_PRUNE" });
        continue;
      }
      if (mr * nv + 2 * nv + 2 > host.vectorRegisters) {
        pruned.push({ candidateId: id, rule: "K-unrolled register tile MR*NV+2*NV+2 exceeds 32 ZMM registers", kind: "HARD_PRUNE" });
        continue;
      }
      if (mr > w.m) {
        pruned.push({ candidateId: id, rule: `MR=${mr} exceeds m=${w.m} (tile rows can never be filled)`, kind: "HARD_PRUNE" });
        continue;
      }
      out.push(m697Cand(id));
    }
  }

  pruned.push({
    candidateId: "threads>=2",
    rule: "Amdahl/core-ms dominance: single-job harness startup+fill+fwrite is >65% serial, so core-ms=cores*wallMs strictly increases for threads>=2",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: fused ? "sy_m697_*_s" : "sy_m697_*_f",
    rule: fused ? "in-register bias+ReLU fusion strictly dominates separate epilogue pass over C" : "fusion lever collapses for non-fused batched_gemm",
    kind: "HARD_PRUNE",
  });

  const wsBytes = w.batchCount * (w.m * w.k + w.k * w.n + w.m * w.n) * 8;
  const exceedsL2 = host.l2KiB !== null && wsBytes > host.l2KiB * 1024;
  const isSmall = m697SizeBucket(w) === "small";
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
