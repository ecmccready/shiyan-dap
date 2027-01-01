/**
 * M699 CPU LLM Inference Structural Lever Space, Roofline Pruning, and Pinned Binary/Model Fingerprinting.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CandidateSpec, LlmWorkload } from "./m686-protocol";
import { sha256Canonical, sha256Text } from "./m686-hash";
import { HW_DIR, LLAMA_CACHE } from "./m687-runtime";
import { detectIsa, type LeverSpace, type M695HostProfile, type PruneRecord } from "./m695-levers";
import { M699_BUDGETS } from "./m699-protocol";

export function llamaServerPath(): string {
  return path.join(LLAMA_CACHE, "bin/llama-server");
}

export function llmServerTrialScriptPath(): string {
  return path.join(HW_DIR, "llm_server_trial.py");
}

export function llmServerTrialSourceSha(): string {
  return sha256Text(readFileSync(llmServerTrialScriptPath(), "utf8"));
}

/** Per-slot byte-level upper bound on tokens: BPE tokens never exceed bytes; chat template padding added. */
export function m699CtxPerSlotFit(w: LlmWorkload): number {
  const bytes = new TextEncoder().encode(w.prompt).length;
  const need = bytes + w.maxTokens + M699_BUDGETS.llmCtxTemplatePadTokens;
  return Math.ceil(need / M699_BUDGETS.llmCtxAlign) * M699_BUDGETS.llmCtxAlign;
}

export function m699LlmServerCandidate(
  threads: number,
  np: number,
  kv: "f16" | "q8_0",
  ctxPerSlot: number,
): CandidateSpec {
  const batch = Math.max(256, np * 128);
  const ubatch = Math.max(128, Math.min(256, np * 64));
  return {
    candidateId: `m699_srv_t${threads}_np${np}_${kv}_faon_c${ctxPerSlot}`,
    family: "cpu_llm_inference",
    engineId: "PRIOR",
    payload: {
      mode: "server",
      threads,
      np,
      batch,
      ubatch,
      kv,
      mmap: true,
      flashAttn: "on",
      ctxPerSlot,
      repack: 1,
    },
    simulationOnly: false,
  };
}

export function m699LlmLeverSpace(w: LlmWorkload, host: M695HostProfile): LeverSpace {
  const pruned: PruneRecord[] = [];
  const out: CandidateSpec[] = [];
  const fit = m699CtxPerSlotFit(w);
  let enumerated = 0;

  for (const t of [1, 2, 4, 6, 8]) {
    for (const np of [1, 2, 4, 8]) {
      for (const kv of ["q8_0", "f16"] as const) {
        for (const ctxPerSlot of [fit, 0]) {
          enumerated++;
          const c = m699LlmServerCandidate(t, np, kv, ctxPerSlot);
          if (t > host.trialCores) {
            pruned.push({
              candidateId: c.candidateId,
              rule: `threads ${t} > pinned trial cores ${host.trialCores} (oversubscription)`,
              kind: "HARD_PRUNE",
            });
            continue;
          }
          // np in [1, 2, 4, 8] all retained for continuous-batching roofline coverage
          out.push(c);
        }
      }
    }
  }
  pruned.push({
    candidateId: "kv=q8_0 with fa=auto/off",
    rule: "quantized V cache requires flash attention -> fa=on",
    kind: "HARD_PRUNE",
  });
  pruned.push({
    candidateId: "cache_prompt=true",
    rule: "disabled (cache_prompt=false) to preserve fresh-input per-job semantics",
    kind: "HARD_PRUNE",
  });

  const preferences = [
    "CPU decode is weight-bandwidth bound -> continuous batching (higher np up to 8) amortizes weight reads per job on core_ms (order only)",
    "On core_ms, fewer threads (t=1) avoid cross-core sync & memory-channel contention (order only)",
    `Per-slot KV context ${fit} covers byte-level bound (prompt bytes + maxTokens + ${M699_BUDGETS.llmCtxTemplatePadTokens}); smaller KV footprint preferred (order only)`,
    "q8_0 KV cache halves KV bandwidth vs f16 under flash-attn=on (order only)",
  ];

  // Roofline preference score (lower = preferred first; order only, never prunes survivors).
  const score = (c: CandidateSpec): number => {
    const t = Number(c.payload.threads);
    const np = Number(c.payload.np);
    const ctx = Number(c.payload.ctxPerSlot);
    const kv = String(c.payload.kv);
    return t * 10 + (8 - np) * 2 + (ctx === 0 ? 1 : 0) + (kv === "f16" ? 0.5 : 0);
  };
  const ordered = [...out].sort((a, b) => score(a) - score(b));
  const expertSeed = m699ExpertServerCandidate(host);
  return { candidates: ordered, expertSeed, pruned, preferences, enumerated };
}

/** Fair persistent-server DEFAULTS baseline: documented llama-server defaults (t=trialCores, np=1, b=2048, ub=512, f16, fa=auto, c=0). */
export function m699DefaultServerCandidate(host: M695HostProfile): CandidateSpec {
  const t = Math.max(1, host.trialCores);
  return {
    candidateId: `defaults_srv_t${t}_np1_f16_faauto_c0`,
    family: "cpu_llm_inference",
    engineId: "DEFAULTS",
    payload: {
      mode: "server",
      threads: t,
      np: 1,
      batch: 2048,
      ubatch: 512,
      kv: "f16",
      mmap: true,
      flashAttn: "auto",
      ctxPerSlot: 0,
      repack: 1,
    },
    simulationOnly: false,
  };
}

/** Fair persistent-server EXPERT_SETUP baseline: documented defaults with --cont-batching and np set to trial core count. */
export function m699ExpertServerCandidate(host: M695HostProfile): CandidateSpec {
  const t = Math.max(1, host.trialCores);
  return {
    candidateId: `expert_srv_t${t}_np${t}_f16_faauto_c0`,
    family: "cpu_llm_inference",
    engineId: "EXPERT_SETUP",
    payload: {
      mode: "server",
      threads: t,
      np: t,
      batch: 2048,
      ubatch: 512,
      kv: "f16",
      mmap: true,
      flashAttn: "auto",
      ctxPerSlot: 0,
      repack: 1,
    },
    simulationOnly: false,
  };
}

/** Fair persistent-server baseline search space for RANDOM_SEARCH, OPTUNA, and FREE_PORTFOLIO (all use llama-server + cont-batching). */
export function m699BaselineServerSpace(host: M695HostProfile): readonly CandidateSpec[] {
  const maxT = Math.max(1, host.trialCores);
  const threadsList = [1, 2, 4, maxT].filter((t, idx, arr) => t <= maxT && arr.indexOf(t) === idx);
  const npList = [1, 2, 4, maxT].filter((n, idx, arr) => arr.indexOf(n) === idx);
  const out: CandidateSpec[] = [];
  for (const t of threadsList) {
    for (const np of npList) {
      for (const kv of ["f16", "q8_0"] as const) {
        const fa = kv === "q8_0" ? "on" : "auto";
        out.push({
          candidateId: `base_srv_t${t}_np${np}_${kv}_fa${fa}_c0`,
          family: "cpu_llm_inference",
          engineId: "OPTUNA",
          payload: {
            mode: "server",
            threads: t,
            np,
            batch: Math.max(512, np * 128),
            ubatch: 256,
            kv,
            mmap: true,
            flashAttn: fa,
            ctxPerSlot: 0,
            repack: 1,
          },
          simulationOnly: false,
        });
      }
    }
  }
  return out;
}

export interface M699LiveFingerprint {
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly avx512f: boolean;
  readonly llamaCliVersion: string;
  readonly llamaServerVersion: string;
  readonly llamaPinsSha256: string;
  readonly modelSha256: Record<string, string>;
  readonly llmServerTrialSourceSha256: string;
}

export function liveM699Fingerprint(): M699LiveFingerprint {
  const versionOf = (binName: string): string => {
    try {
      const p = path.join(LLAMA_CACHE, "bin", binName);
      const r = spawnSync(p, ["--version"], { encoding: "utf8" });
      return `${r.stdout ?? ""}${r.stderr ?? ""}`.split("\n").filter((l) => l.startsWith("version:"))[0]?.trim() ?? "UNAVAILABLE";
    } catch {
      return "UNAVAILABLE";
    }
  };
  const pinsPath = path.join(process.cwd(), "hw/llama-cpu-inference-runner/PINS.json");
  const llamaPinsSha256 = existsSync(pinsPath) ? sha256Canonical(JSON.parse(readFileSync(pinsPath, "utf8"))) : "MISSING";
  const modelSha256: Record<string, string> = {};
  const models: Record<string, string> = {
    "smol135-q4": "SmolLM2-135M-Instruct-Q4_K_M.gguf",
    "smol360-q4": "SmolLM2-360M-Instruct-Q4_K_M.gguf",
    "qwen05-q4": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
  };
  for (const [id, file] of Object.entries(models)) {
    const p = path.join(LLAMA_CACHE, "models", file);
    if (!existsSync(p)) {
      modelSha256[id] = "MISSING";
      continue;
    }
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
    llamaCliVersion: versionOf("llama-cli"),
    llamaServerVersion: versionOf("llama-server"),
    llamaPinsSha256,
    modelSha256,
    llmServerTrialSourceSha256: llmServerTrialSourceSha(),
  };
}
