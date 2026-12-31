import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  compileAndVerifyKernel,
  detectHostIsa,
  emitKernelFunctionC,
  genomeHash,
  type KernelGenome,
  type KernelWorkloadShape,
} from "@/lib/autonomous-heterogeneous-compute/m666-kernel-generator";
import { detectBaselineLibraries, sampleRandomGenome } from "@/lib/autonomous-heterogeneous-compute/m667-measured-kernel-search";
import {
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
  type TrialMetrics,
} from "@/lib/autonomous-heterogeneous-compute/m675-measurement-integrity";
import { M691_BUDGETS, type CandidateSpec, type LlmWorkload, type MatrixWorkload, type PlaneWorkload } from "./m686-protocol";
import { sha256Text } from "./m686-hash";

export const PLANE_ROOT = process.cwd();
export const HW_DIR = path.join(PLANE_ROOT, "hw/m686-intelligence-plane");
export const HW_CACHE = path.join(HW_DIR, ".cache");
export const LLAMA_ROOT = path.join(PLANE_ROOT, "hw/llama-cpu-inference-runner");
export const LLAMA_CACHE = path.join(LLAMA_ROOT, ".cache");

export function ensureMatrixBinary(): string {
  mkdirSync(HW_CACHE, { recursive: true });
  const bin = path.join(HW_CACHE, "matrix_trial");
  if (!existsSync(bin)) {
    execFileSync("bash", [path.join(HW_DIR, "build.sh")], { stdio: "pipe" });
  }
  return bin;
}

export function llamaCliPath(): string {
  return path.join(LLAMA_CACHE, "bin/llama-cli");
}

export function llamaModelPath(modelId: LlmWorkload["modelId"]): string {
  const files: Record<LlmWorkload["modelId"], string> = {
    "smol135-q4": "SmolLM2-135M-Instruct-Q4_K_M.gguf",
    "smol360-q4": "SmolLM2-360M-Instruct-Q4_K_M.gguf",
    "qwen05-q4": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
  };
  return path.join(LLAMA_CACHE, "models", files[modelId]);
}

export function hostFingerprint(): {
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly platform: string;
  readonly openblas: string;
  readonly libxsmm: string;
  readonly optuna: string;
} {
  const libs = detectBaselineLibraries();
  let optuna = "UNAVAILABLE";
  try {
    optuna = execFileSync("python3", ["-c", "import optuna; print(optuna.__version__)"], { encoding: "utf8" }).trim();
  } catch {
    optuna = "UNAVAILABLE";
  }
  const cpu = os.cpus()[0]?.model ?? "unknown";
  return {
    cpuModel: cpu,
    cpuCount: os.cpus().length,
    platform: `${os.platform()} ${os.release()}`,
    openblas: libs.openblasVersion,
    libxsmm: libs.libxsmmVersion,
    optuna,
  };
}

export function workloadFingerprint(workload: PlaneWorkload): string {
  // Family-level fingerprint so a verified training prior can be reused on a different unseen workload.
  // Workload ids and seeds are intentionally excluded.
  if (workload.family === "small_matrix_kernel") {
    return sha256Text(JSON.stringify({ family: workload.family, kernelFamily: workload.kernelFamily }));
  }
  return sha256Text(JSON.stringify({ family: workload.family, modelId: workload.modelId }));
}

function matrixShape(workload: MatrixWorkload): KernelWorkloadShape {
  return {
    workloadId: workload.workloadId,
    family: workload.kernelFamily,
    m: workload.m,
    n: workload.n,
    k: workload.k,
    batchCount: workload.batchCount,
  };
}

export function compileKernelCandidate(workload: MatrixWorkload, genome: KernelGenome): {
  readonly ok: boolean;
  readonly binaryPath: string | null;
  readonly compileMs: number;
  readonly oraclePassed: boolean;
  readonly genomeSha256: string;
} {
  const t0 = Date.now();
  const artifact = compileAndVerifyKernel(genome, matrixShape(workload));
  if (!artifact.compileOk || !artifact.oraclePassed) {
    return {
      ok: false,
      binaryPath: null,
      compileMs: Date.now() - t0,
      oraclePassed: artifact.oraclePassed,
      genomeSha256: artifact.genomeSha256,
    };
  }
  mkdirSync(HW_CACHE, { recursive: true });
  const gHash = genomeHash(genome);
  const srcPath = path.join(HW_CACHE, `kernel_${gHash}.c`);
  const binPath = path.join(HW_CACHE, `kernel_${gHash}_${workload.m}x${workload.n}x${workload.k}`);
  const kernelFn = emitKernelFunctionC(genome, matrixShape(workload), false);
  const driver = `#include <stddef.h>\n#include <stdio.h>\n${kernelFn}\n`;
  writeFileSync(srcPath, driver, "utf8");
  const trialSrc = path.join(HW_DIR, "matrix_trial.c");
  try {
    execFileSync(
      "gcc",
      [
        "-O3", "-std=c11", "-march=native", "-DHAVE_OPENBLAS", "-DHAVE_LIBXSMM",
        trialSrc, srcPath,
        "-I/usr/include/x86_64-linux-gnu", "-L/usr/lib",
        "-lopenblas", "-lxsmm", "-lm", "-o", binPath,
      ],
      { stdio: "pipe" },
    );
    return {
      ok: true,
      binaryPath: binPath,
      compileMs: Date.now() - t0,
      oraclePassed: true,
      genomeSha256: gHash,
    };
  } catch {
    return {
      ok: false,
      binaryPath: null,
      compileMs: Date.now() - t0,
      oraclePassed: false,
      genomeSha256: gHash,
    };
  }
}

export function matrixCommand(workload: MatrixWorkload, candidate: CandidateSpec, outPath: string): {
  readonly command: string;
  readonly args: string[];
} {
  const backend = String(candidate.payload.backend ?? "naive");
  const bin = candidate.payload.binaryPath ? String(candidate.payload.binaryPath) : ensureMatrixBinary();
  return {
    command: bin,
    args: [
      backend,
      workload.kernelFamily,
      String(workload.m),
      String(workload.n),
      String(workload.k),
      String(workload.batchCount),
      String(workload.inputSeed),
      String(M691_BUDGETS.matrixInnerRepeats),
      outPath,
    ],
  };
}

export function llmCommand(workload: LlmWorkload, candidate: CandidateSpec, outPath?: string): {
  readonly command: string;
  readonly args: string[];
} {
  const args = [
    path.join(HW_DIR, "llm_trial.py"),
    "--cli", llamaCliPath(),
    "--model", llamaModelPath(workload.modelId),
    "--prompt", workload.prompt,
    "--max-tokens", String(workload.maxTokens),
  ];
  if (outPath) args.push("--out", outPath);
  if (candidate.payload.useDefaults === true) {
    args.push("--defaults");
  } else {
    args.push("--threads", String(candidate.payload.threads ?? 1));
    args.push("--batch", String(candidate.payload.batch ?? 256));
    args.push("--ubatch", String(candidate.payload.ubatch ?? 128));
    args.push("--kv", String(candidate.payload.kv ?? "f16"));
    args.push("--mmap", candidate.payload.mmap === false ? "0" : "1");
    args.push("--flash-attn", String(candidate.payload.flashAttn ?? "auto"));
    // M695 structural lever (KV context size); absent for every pre-M695 candidate.
    if (typeof candidate.payload.ctx === "number" && candidate.payload.ctx > 0) {
      args.push("--ctx", String(candidate.payload.ctx));
    }
  }
  return { command: "python3", args };
}

export async function measureCandidate(
  workload: PlaneWorkload,
  candidate: CandidateSpec,
  workDir: string,
): Promise<{
  readonly trial: TrialMetrics;
  readonly answerPassed: boolean;
  readonly outputPath: string | null;
  readonly stdout: string;
}> {
  mkdirSync(workDir, { recursive: true });
  const plan = planCoreReservation(os.cpus().length);
  pinCurrentHarnessToCores(plan);

  if (workload.family === "small_matrix_kernel") {
    const outPath = path.join(workDir, `${candidate.candidateId}.bin`);
    const cmd = matrixCommand(workload, candidate, outPath);
    const trial = await runArbitraryCommandTrial(
      {
        id: candidate.candidateId,
        command: cmd.command,
        args: cmd.args,
        allocatedCores: 1,
        cacheState: "NEW_INPUT",
        lifecyclePhase: "STEADY_STATE",
        timeoutMs: 30000,
        outputChecker: { type: "stdout_contains", substrings: ["CHECKSUM"] },
      },
      { corePlan: plan, waitForQuiet: true },
    );
    let answerPassed = false;
    if (trial.exitCode === 0 && existsSync(outPath)) {
      const oracle = spawnSync(
        "python3",
        [
          path.join(HW_DIR, "oracle.py"),
          "--family", workload.kernelFamily,
          "--m", String(workload.m),
          "--n", String(workload.n),
          "--k", String(workload.k),
          "--batch", String(workload.batchCount),
          "--seed", String(workload.inputSeed),
          "--out", outPath,
        ],
        { encoding: "utf8" },
      );
      answerPassed = oracle.status === 0;
    }
    return { trial, answerPassed, outputPath: outPath, stdout: "" };
  }

  const outPath = path.join(workDir, `${candidate.candidateId}.json`);
  const cmd = llmCommand(workload, candidate, outPath);
  const trial = await runArbitraryCommandTrial(
    {
      id: candidate.candidateId,
      command: cmd.command,
      args: cmd.args,
      allocatedCores: Math.min(4, os.cpus().length),
      cacheState: "NEW_INPUT",
      lifecyclePhase: "STEADY_STATE",
      timeoutMs: 120000,
      outputChecker: { type: "exit_zero" },
    },
    { corePlan: plan, waitForQuiet: true },
  );
  let answerPassed = false;
  let stdout = "";
  if (existsSync(outPath)) {
    stdout = execFileSync("cat", [outPath], { encoding: "utf8" });
    try {
      const parsed = JSON.parse(stdout) as { combined?: string; stdout?: string };
      const raw = `${parsed.stdout ?? ""}`;
      const reply = raw.includes(workload.prompt) ? raw.slice(raw.indexOf(workload.prompt) + workload.prompt.length) : raw;
      const text = reply.toLowerCase();
      answerPassed = workload.requiredSubstrings.every((s) => text.includes(s.toLowerCase()));
    } catch {
      answerPassed = false;
    }
  }
  return { trial, answerPassed, outputPath: outPath, stdout };
}

export function defaultCandidate(workload: PlaneWorkload): CandidateSpec {
  if (workload.family === "small_matrix_kernel") {
    return {
      candidateId: "defaults_naive",
      family: workload.family,
      engineId: "DEFAULTS",
      payload: { backend: "naive" },
      simulationOnly: false,
    };
  }
  return {
    candidateId: "defaults_llama",
    family: workload.family,
    engineId: "DEFAULTS",
    payload: { useDefaults: true },
    simulationOnly: false,
  };
}

export function expertCandidate(workload: PlaneWorkload): CandidateSpec {
  if (workload.family === "small_matrix_kernel") {
    const libs = detectBaselineLibraries();
    return {
      candidateId: libs.openblasAvailable ? "expert_openblas" : "expert_naive_o3",
      family: workload.family,
      engineId: "EXPERT_SETUP",
      payload: { backend: libs.openblasAvailable ? "openblas" : "expert" },
      simulationOnly: false,
    };
  }
  return {
    candidateId: "expert_t4_b256_ub128_f16",
    family: workload.family,
    engineId: "EXPERT_SETUP",
    payload: { threads: Math.min(4, os.cpus().length), batch: 256, ubatch: 128, kv: "f16", mmap: true, flashAttn: "auto" },
    simulationOnly: false,
  };
}

export function libxsmmCandidate(workload: PlaneWorkload): CandidateSpec | null {
  if (workload.family !== "small_matrix_kernel") return null;
  const libs = detectBaselineLibraries();
  if (!libs.libxsmmAvailable) return null;
  return {
    candidateId: "libxsmm_jit",
    family: workload.family,
    engineId: "LIBXSMM",
    payload: { backend: "libxsmm" },
    simulationOnly: false,
  };
}

export function openblasCandidate(workload: PlaneWorkload): CandidateSpec | null {
  if (workload.family !== "small_matrix_kernel") return null;
  const libs = detectBaselineLibraries();
  if (!libs.openblasAvailable) return null;
  return {
    candidateId: "openblas_dgemm",
    family: workload.family,
    engineId: "OPENBLAS",
    payload: { backend: "openblas" },
    simulationOnly: false,
  };
}

export function llmSearchSpace(): CandidateSpec[] {
  const threads = [1, 2, 4];
  const batches = [128, 256, 512];
  const ubatches = [64, 128, 256];
  const kvs = ["f16", "q8_0"];
  const mmaps = [true, false];
  const flashes = ["auto", "on"];
  const out: CandidateSpec[] = [];
  for (const t of threads) {
    for (const b of batches) {
      for (const ub of ubatches) {
        if (ub > b) continue;
        for (const kv of kvs) {
          for (const mmap of mmaps) {
            for (const flashAttn of flashes) {
              const id = `t${t}_b${b}_ub${ub}_${kv}_${mmap ? "mmap" : "nommap"}_fa${flashAttn}`;
              out.push({
                candidateId: id,
                family: "cpu_llm_inference",
                engineId: "OPTUNA",
                payload: { threads: t, batch: b, ubatch: ub, kv, mmap, flashAttn },
                simulationOnly: false,
              });
            }
          }
        }
      }
    }
  }
  return out;
}

export function randomMatrixCandidate(workload: MatrixWorkload, rng: () => number, engineId: CandidateSpec["engineId"]): CandidateSpec {
  const genome = sampleRandomGenome(workload.kernelFamily, rng);
  return {
    candidateId: `genome_${genomeHash(genome).slice(0, 12)}`,
    family: "small_matrix_kernel",
    engineId,
    payload: {
      backend: "kernel",
      genomeJson: JSON.stringify(genome),
    },
    simulationOnly: false,
  };
}

export function parseGenome(candidate: CandidateSpec): KernelGenome | null {
  const raw = candidate.payload.genomeJson;
  if (typeof raw !== "string") return null;
  return JSON.parse(raw) as KernelGenome;
}

export { detectHostIsa, detectBaselineLibraries, sampleRandomGenome };
