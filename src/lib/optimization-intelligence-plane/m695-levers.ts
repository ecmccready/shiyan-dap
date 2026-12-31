/**
 * M695 host profile, structural lever spaces, and justified pruning (CPU only; GPU not available).
 * Hard prunes are limited to constraints that are guaranteed; Roofline and decode-bandwidth reasoning only
 * ORDER candidates (preferences), they never delete one.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CandidateSpec, LlmWorkload, MatrixWorkload, PlaneWorkload } from "./m686-protocol";
import { sha256Canonical, sha256Text } from "./m686-hash";
import { detectBaselineLibraries } from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { maxTrialCoresOnHost } from "./m693-selector";
import { M695_BUDGETS } from "./m695-protocol";

export interface M695HostProfile {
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
  readonly peakFp64GflopsSingleCore: number;
  readonly streamTriadGBsSingleCore: number;
  readonly machineBalanceFlopPerByte: number;
  readonly profileCostCoreMs: number;
  readonly note: string;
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
      // skip unreadable index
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

export function detectIsa(): M695HostProfile["isa"] {
  let flags = "";
  try {
    const txt = readFileSync("/proc/cpuinfo", "utf8");
    flags = txt.split("\n").find((l) => l.startsWith("flags")) ?? "";
  } catch {
    flags = "";
  }
  const has = (f: string) => new RegExp(`\\b${f}\\b`).test(flags);
  return { avx512f: has("avx512f"), avx2: has("avx2"), fma: has("fma"), amx: has("amx_tile") };
}

/** Measured once per host; the compile + run cost is returned so the runner can bill it. */
export function measureHostProfile(): M695HostProfile {
  const t0 = performance.now();
  const isa = detectIsa();
  mkdirSync(HW_CACHE, { recursive: true });
  const bin = path.join(HW_CACHE, "host_profile");
  execFileSync("cc", ["-O3", "-std=c11", "-march=native", path.join(HW_DIR, "host_profile.c"), "-o", bin], { stdio: "pipe" });
  const trialCores = maxTrialCoresOnHost();
  const out = execFileSync("taskset", ["-c", "0", bin], { encoding: "utf8" });
  const parsed = JSON.parse(out) as { peakFp64GflopsSingleCore: number; streamTriadGBsSingleCore: number };
  const cost = performance.now() - t0;
  const balance = parsed.peakFp64GflopsSingleCore / Math.max(1e-6, parsed.streamTriadGBsSingleCore);
  return {
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    logicalCpus: os.cpus().length,
    physicalCores: physicalCoreCount(),
    trialCores,
    isa,
    vectorWidthDoubles: isa.avx512f ? 8 : isa.avx2 ? 4 : 2,
    vectorRegisters: isa.avx512f ? 32 : 16,
    l1dKiB: readCacheKiB(1, "Data"),
    l2KiB: readCacheKiB(2, "Unified"),
    l3KiB: readCacheKiB(3, "Unified"),
    peakFp64GflopsSingleCore: parsed.peakFp64GflopsSingleCore,
    streamTriadGBsSingleCore: parsed.streamTriadGBsSingleCore,
    machineBalanceFlopPerByte: Number(balance.toFixed(3)),
    profileCostCoreMs: Number(cost.toFixed(3)),
    note: "Single-core FMA-chain throughput and stream triad bandwidth on a shared VM; used only as Roofline preferences.",
  };
}

export function structuralKernelSourceSha(): string {
  return sha256Text(readFileSync(path.join(HW_DIR, "shiyan_struct_kernels.c"), "utf8"));
}

export interface PruneRecord {
  readonly candidateId: string;
  readonly rule: string;
  readonly kind: "HARD_PRUNE" | "PREFERENCE";
}

export interface LeverSpace {
  readonly candidates: readonly CandidateSpec[];
  readonly expertSeed: CandidateSpec;
  readonly pruned: readonly PruneRecord[];
  readonly preferences: readonly string[];
  readonly enumerated: number;
}

function matrixCand(id: string): CandidateSpec {
  return { candidateId: id, family: "small_matrix_kernel", engineId: "PRIOR", payload: { backend: id }, simulationOnly: false };
}

/** Arithmetic intensity (flop/byte) of one batch item, all operands touched once. */
export function matrixArithmeticIntensity(w: MatrixWorkload): number {
  const flops = 2 * w.m * w.n * w.k;
  const bytes = 8 * (w.m * w.k + w.k * w.n + w.m * w.n);
  return flops / bytes;
}

export function matrixLeverSpace(w: MatrixWorkload, host: M695HostProfile): LeverSpace {
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const nv = Math.ceil(w.n / 8);
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  let enumerated = 0;
  const fuses = fused ? ["f", "s"] : ["n"];
  for (const fz of fuses) {
    for (const layout of ["rm", "pk"]) {
      for (const mr of [1, 2, 4]) {
        enumerated++;
        const id = `sy_reg_${layout}_mr${mr}_${fz}`;
        if (!host.isa.avx512f) {
          pruned.push({ candidateId: id, rule: "512-bit register tiles require AVX-512F (illegal instruction otherwise)", kind: "HARD_PRUNE" });
          continue;
        }
        if (nv > 3) {
          pruned.push({ candidateId: id, rule: "n > 3 vector widths (24 doubles) is outside the register-tile kernels", kind: "HARD_PRUNE" });
          continue;
        }
        if (mr * nv + nv + 1 > host.vectorRegisters) {
          pruned.push({ candidateId: id, rule: "register tile MR*NV+NV+1 exceeds vector registers (guaranteed spill)", kind: "HARD_PRUNE" });
          continue;
        }
        if (mr > w.m) {
          pruned.push({ candidateId: id, rule: "MR exceeds m (tile rows can never be filled)", kind: "HARD_PRUNE" });
          continue;
        }
        out.push(matrixCand(id));
      }
    }
    for (const mr of [2, 4]) {
      enumerated++;
      const id = `sy_vec_pk_mr${mr}_${fz}`;
      if (w.n > 24) {
        pruned.push({ candidateId: id, rule: "vector tile supports n <= 24 only", kind: "HARD_PRUNE" });
        continue;
      }
      out.push(matrixCand(id));
    }
    enumerated++;
    out.push(matrixCand(`sy_ikj_rm_mr1_${fz}`));
  }
  if (!fused) {
    pruned.push({ candidateId: "sy_*_f / sy_*_s", rule: "fusion lever collapses for the non-fused batched_gemm family (identical code path)", kind: "HARD_PRUNE" });
  }
  const ai = matrixArithmeticIntensity(w);
  const bwBound = ai < host.machineBalanceFlopPerByte;
  const prefs = [
    `roofline: AI=${ai.toFixed(3)} flop/byte vs machine balance ${host.machineBalanceFlopPerByte} -> ${bwBound ? "bandwidth/overhead bound: prefer lower-overhead tiles first (order only)" : "compute bound: prefer larger MR first (order only)"}`,
    "fused family: prefer in-register fusion (saves one pass over C) - order only",
  ];
  const score = (c: CandidateSpec): number => {
    const id = c.candidateId;
    let s = 0;
    if (id.startsWith("sy_ikj")) s += 3;
    if (id.startsWith("sy_vec")) s += 2;
    if (id.endsWith("_s")) s += 1;
    const mr = Number(/mr(\d)/.exec(id)?.[1] ?? 1);
    s += bwBound ? (mr === 4 ? 0 : mr === 2 ? 0.2 : 0.4) : (4 - mr) * 0.2;
    if (id.includes("_pk_")) s += 0.1;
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

/** Byte-level upper bound on tokens: BPE tokens never exceed bytes; chat template padding added. */
export function llmCtxFit(w: LlmWorkload): number {
  const bytes = new TextEncoder().encode(w.prompt).length;
  const need = bytes + w.maxTokens + M695_BUDGETS.llmCtxTemplatePadTokens;
  return Math.ceil(need / M695_BUDGETS.llmCtxAlign) * M695_BUDGETS.llmCtxAlign;
}

export function llmCandidate(threads: number, kv: "f16" | "q8_0", ctx: number): CandidateSpec {
  return {
    candidateId: `m695_t${threads}_b256_ub128_${kv}_faon_c${ctx}`,
    family: "cpu_llm_inference",
    engineId: "PRIOR",
    payload: { threads, batch: 256, ubatch: 128, kv, mmap: true, flashAttn: "on", ctx },
    simulationOnly: false,
  };
}

export function llmLeverSpace(w: LlmWorkload, host: M695HostProfile): LeverSpace {
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  const fit = llmCtxFit(w);
  let enumerated = 0;
  for (const t of [1, 2, 4, 6, 8]) {
    for (const kv of ["f16", "q8_0"] as const) {
      for (const ctx of [0, fit]) {
        enumerated++;
        const c = llmCandidate(t, kv, ctx);
        if (t > host.trialCores) {
          pruned.push({ candidateId: c.candidateId, rule: `threads ${t} > pinned trial cores ${host.trialCores} (oversubscription)`, kind: "HARD_PRUNE" });
          continue;
        }
        out.push(c);
      }
    }
  }
  pruned.push({ candidateId: "b!=256 / ub!=128", rule: "prompt byte bound <= ubatch 128 tokens -> a single ubatch; other batch/ubatch values are equivalent for prefill", kind: "HARD_PRUNE" });
  pruned.push({ candidateId: "kv=q8_0 with fa=auto/off", rule: "quantized V cache requires flash attention -> fa=on", kind: "HARD_PRUNE" });
  const prefs = [
    "decode is weight-bandwidth bound on CPU -> on core_ms, fewer threads preferred first (order only)",
    `KV context ${fit} covers byte-level bound (prompt bytes + maxTokens + ${M695_BUDGETS.llmCtxTemplatePadTokens}); smaller KV footprint preferred (order only)`,
    "mmap kept on (warm page cache); no-mmap not explored in this slice (disclosed, not claimed dominated)",
  ];
  const score = (c: CandidateSpec): number =>
    Number(c.payload.threads) * 10 + (c.payload.ctx === 0 ? 1 : 0) + (c.payload.kv === "f16" ? 0.5 : 0);
  const ordered = [...out].sort((a, b) => score(a) - score(b));
  // Expert heuristic threads = physical cores, capped by pinned cores and the repo EXPERT_SETUP cap of 4.
  const seedThreads = Math.min(host.physicalCores, host.trialCores, 4);
  const expertSeed = llmCandidate(seedThreads, "f16", 0);
  return { candidates: ordered, expertSeed, pruned, preferences: prefs, enumerated };
}

export function leverSpaceFor(w: PlaneWorkload, host: M695HostProfile): LeverSpace {
  return w.family === "small_matrix_kernel" ? matrixLeverSpace(w, host) : llmLeverSpace(w, host);
}


/** Live host + library/binary fingerprint used by the experience store invalidation triggers. */
export function liveFingerprint(): import("./m695-experience").LiveFingerprint {
  const libs = detectBaselineLibraries();
  let llamaCliVersion = "UNAVAILABLE";
  try {
    const cli = path.join(process.cwd(), "hw/llama-cpu-inference-runner/.cache/bin/llama-cli");
    const r = spawnSync(cli, ["--version"], { encoding: "utf8" });
    llamaCliVersion = `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").filter((l) => l.startsWith("version:"))[0]?.trim() ?? "UNAVAILABLE";
  } catch {
    llamaCliVersion = "UNAVAILABLE";
  }
  const pinsPath = path.join(process.cwd(), "hw/llama-cpu-inference-runner/PINS.json");
  const llamaPinsSha256 = existsSync(pinsPath) ? sha256Canonical(JSON.parse(readFileSync(pinsPath, "utf8"))) : "MISSING";
  const modelSha256: Record<string, string> = {};
  const models: Record<string, string> = {
    "smol135-q4": "SmolLM2-135M-Instruct-Q4_K_M.gguf",
    "smol360-q4": "SmolLM2-360M-Instruct-Q4_K_M.gguf",
    "qwen05-q4": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
  };
  for (const [id, file] of Object.entries(models)) {
    const p = path.join(process.cwd(), "hw/llama-cpu-inference-runner/.cache/models", file);
    if (!existsSync(p)) {
      modelSha256[id] = "MISSING";
      continue;
    }
    // Size + SHA-256 of the first 8 MiB: cheap model-swap detector (disclosed; not a full-file hash).
    const fd = openSync(p, "r");
    const buf = Buffer.alloc(8 * 1024 * 1024);
    const n = readSync(fd, buf, 0, buf.length, 0);
    closeSync(fd);
    modelSha256[id] = `${statSync(p).size}:${createHash("sha256").update(buf.subarray(0, n)).digest("hex")}`;
  }
  return {
    cpuModel: os.cpus()[0]?.model ?? "unknown",
    cpuCount: os.cpus().length,
    avx512f: detectIsa().avx512f,
    openblas: libs.openblasVersion,
    libxsmm: libs.libxsmmVersion,
    llamaCliVersion,
    llamaPinsSha256,
    modelSha256,
    matrixHarnessSourceSha256: sha256Canonical(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    structuralKernelSourceSha256: structuralKernelSourceSha(),
  };
}
