/**
 * M707 Roadmap A — Host + Source-Hash Kernel Cache.
 * Compiles once per (host CPU model, AVX-512F, kernel source sha, matrix_trial sha, flags),
 * reuses across compatible workloads in the round, reports cold-miss and warm-hit costs separately,
 * and NEVER hides cold-miss compile cost.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import { readM697HostProfile } from "./m697-levers";

export const M707_COMPILE_FLAGS = "-O2 -std=c11 -ffp-contract=fast -march=native -DHAVE_SHIYAN_STRUCT -lm" as const;

export interface M707KernelCacheLookup {
  readonly cacheKey: string;
  readonly binaryPath: string;
  readonly status: "COLD_MISS" | "WARM_HIT";
  readonly coldMissCompileCoreMs: number;
  readonly warmHitCompileCoreMs: number;
  readonly hostCpuModel: string;
  readonly kernelSourceSha256: string;
  readonly matrixHarnessSha256: string;
}

export function computeM707CacheKey(): {
  readonly cacheKey: string;
  readonly hostCpuModel: string;
  readonly kernelSourceSha256: string;
  readonly matrixHarnessSha256: string;
} {
  const host = readM697HostProfile();
  const kernelSourceSha256 = sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m707_kernels.c"), "utf8"));
  const matrixHarnessSha256 = sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8"));
  const cacheKey = sha256Text(
    [host.cpuModel, String(host.isa.avx512f), kernelSourceSha256, matrixHarnessSha256, M707_COMPILE_FLAGS].join("|"),
  );
  return { cacheKey, hostCpuModel: host.cpuModel, kernelSourceSha256, matrixHarnessSha256 };
}

export function resolveM707KernelBinary(opts: { readonly forceColdMiss?: boolean } = {}): M707KernelCacheLookup {
  mkdirSync(HW_CACHE, { recursive: true });
  const info = computeM707CacheKey();
  const binaryPath = path.join(HW_CACHE, "matrix_trial_shiyan_m707_" + info.cacheKey.slice(0, 16));
  const metaPath = binaryPath + ".json";

  if (!opts.forceColdMiss && existsSync(binaryPath) && existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, "utf8")) as { coldMissCompileCoreMs: number };
    return {
      cacheKey: info.cacheKey,
      binaryPath,
      status: "WARM_HIT",
      coldMissCompileCoreMs: meta.coldMissCompileCoreMs,
      warmHitCompileCoreMs: 0,
      hostCpuModel: info.hostCpuModel,
      kernelSourceSha256: info.kernelSourceSha256,
      matrixHarnessSha256: info.matrixHarnessSha256,
    };
  }

  const t0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m707.sh"), "--shiyan-only", binaryPath], {
    stdio: "pipe",
    timeout: 120_000,
  });
  const coldMissCompileCoreMs = Math.round((performance.now() - t0) * 1000) / 1000;
  writeFileSync(
    metaPath,
    JSON.stringify({ ...info, binaryPath, coldMissCompileCoreMs, compiledAtUtc: new Date().toISOString() }, null, 2) + "\n",
    "utf8",
  );
  return {
    cacheKey: info.cacheKey,
    binaryPath,
    status: "COLD_MISS",
    coldMissCompileCoreMs,
    warmHitCompileCoreMs: 0,
    hostCpuModel: info.hostCpuModel,
    kernelSourceSha256: info.kernelSourceSha256,
    matrixHarnessSha256: info.matrixHarnessSha256,
  };
}
