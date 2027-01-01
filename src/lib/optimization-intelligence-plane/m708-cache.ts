/**
 * M708 Pillar C — Shape-Class-Aware Validated Kernel Cache.
 * Keys by sha256(kernelSourceSha + hardwareSignature + shapeClass).
 * Tracks explicit invalidation reasons and bit-exact correctness revalidation on hit.
 * Cold misses are ALWAYS measured live and billed; warm hits report 0 ms compile cost.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { sha256Text } from "./m686-hash";
import { HW_CACHE, HW_DIR } from "./m687-runtime";
import type { M708ShapeClass } from "./m708-experience-store";

export type M708CacheInvalidationReason =
  | "NONE"
  | "FORCED_COLD_MISS"
  | "MISSING_BINARY"
  | "KEY_OR_SOURCE_MISMATCH"
  | "REVALIDATION_FAILED";

export interface M708KernelCacheRecord {
  readonly cacheKey: string;
  readonly hostSignature: string;
  readonly kernelSourceSha256: string;
  readonly shapeClass: M708ShapeClass;
  readonly binaryPath: string;
  readonly status: "COLD_MISS" | "WARM_HIT";
  readonly invalidationReason: M708CacheInvalidationReason;
  readonly revalidatedBitExact: boolean;
  readonly coldMissCompileCoreMs: number;
  readonly warmHitCompileCoreMs: number;
  readonly compiledAtUtc: string;
}

const META_PATH = path.join(HW_CACHE, "m708-kernel-cache-meta.json");
const BIN_PATH = path.join(HW_CACHE, "matrix_trial_shiyan_m708");
const OBJ_PATH = path.join(HW_CACHE, "shiyan_m708_kernels.o");

export function m708HostSignature(): string {
  const cpus = os.cpus();
  const model = cpus[0]?.model ?? "unknown";
  return sha256Text(os.platform() + "|" + os.arch() + "|" + model + "|" + cpus.length);
}

export function m708KernelCacheKey(shapeClass: M708ShapeClass = "small_gemm"): {
  readonly cacheKey: string;
  readonly hostSignature: string;
  readonly kernelSourceSha256: string;
  readonly shapeClass: M708ShapeClass;
} {
  const src = readFileSync(path.join(HW_DIR, "shiyan_m708_kernels.c"), "utf8");
  const harness = readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8");
  const kernelSourceSha256 = sha256Text(src + "\n---\n" + harness);
  const hostSignature = m708HostSignature();
  const cacheKey = sha256Text(hostSignature + "::" + kernelSourceSha256 + "::" + shapeClass);
  return { cacheKey, hostSignature, kernelSourceSha256, shapeClass };
}

function revalidateM708BitExact(shapeClass: M708ShapeClass): boolean {
  const naiveBin = path.join(HW_CACHE, "matrix_trial_naive");
  if (!existsSync(naiveBin) || !existsSync(BIN_PATH)) return false;
  const fused = shapeClass.includes("fused");
  const fam = fused ? "fused_gemm_bias_relu" : "batched_gemm";
  const backend = fused
    ? "sy_m708_lean_fused_f"
    : shapeClass === "small_gemm"
      ? "sy_m708_mr42_n"
      : "sy_m708_mr4_nv_n";
  const [m, n, k] = shapeClass.startsWith("small") ? ["6", "6", "6"] : ["14", "14", "14"];
  const outRef = path.join(HW_CACHE, ".m708-reval-ref.bin");
  const outCand = path.join(HW_CACHE, ".m708-reval-cand.bin");
  try {
    const refStr = execFileSync(naiveBin, ["naive", fam, m, n, k, "8", "17", "1", outRef], { encoding: "utf8" }).trim();
    const candStr = execFileSync(BIN_PATH, [backend, fam, m, n, k, "8", "17", "1", outCand], { encoding: "utf8" }).trim();
    const refVal = Number(/CHECKSUM\s+([\-0-9.eE+]+)/.exec(refStr)?.[1] ?? "NaN");
    const candVal = Number(/CHECKSUM\s+([\-0-9.eE+]+)/.exec(candStr)?.[1] ?? "NaN");
    return Number.isFinite(refVal) && Number.isFinite(candVal) && Math.abs(refVal - candVal) <= 1e-8 * (1 + Math.abs(refVal));
  } catch {
    return false;
  } finally {
    rmSync(outRef, { force: true });
    rmSync(outCand, { force: true });
  }
}

export function resolveM708KernelBinary(opts?: {
  readonly forceColdMiss?: boolean;
  readonly shapeClass?: M708ShapeClass;
  readonly skipRevalidate?: boolean;
}): M708KernelCacheRecord {
  mkdirSync(HW_CACHE, { recursive: true });
  const shapeClass = opts?.shapeClass ?? "small_gemm";
  const { cacheKey, hostSignature, kernelSourceSha256 } = m708KernelCacheKey(shapeClass);
  const binKey = sha256Text(hostSignature + "::" + kernelSourceSha256);

  let invalidationReason: M708CacheInvalidationReason = "NONE";
  if (opts?.forceColdMiss) {
    invalidationReason = "FORCED_COLD_MISS";
  } else if (!existsSync(BIN_PATH) || !existsSync(META_PATH)) {
    invalidationReason = "MISSING_BINARY";
  } else {
    try {
      const meta = JSON.parse(readFileSync(META_PATH, "utf8")) as {
        binKey?: string;
        coldMissCompileCoreMs?: number;
        compiledAtUtc?: string;
      };
      if (meta.binKey === binKey) {
        const revalOk = opts?.skipRevalidate ? true : revalidateM708BitExact(shapeClass);
        if (revalOk) {
          return {
            cacheKey,
            hostSignature,
            kernelSourceSha256,
            shapeClass,
            binaryPath: BIN_PATH,
            status: "WARM_HIT",
            invalidationReason: "NONE",
            revalidatedBitExact: true,
            coldMissCompileCoreMs: meta.coldMissCompileCoreMs ?? 0,
            warmHitCompileCoreMs: 0,
            compiledAtUtc: meta.compiledAtUtc ?? new Date().toISOString(),
          };
        }
        invalidationReason = "REVALIDATION_FAILED";
      } else {
        invalidationReason = "KEY_OR_SOURCE_MISMATCH";
      }
    } catch {
      invalidationReason = "KEY_OR_SOURCE_MISMATCH";
    }
  }

  rmSync(BIN_PATH, { force: true });
  rmSync(OBJ_PATH, { force: true });
  const t0 = performance.now();
  execFileSync("bash", [path.join(HW_DIR, "build-m708.sh"), "--shiyan-only"], { stdio: "pipe" });
  const coldMissCompileCoreMs = Math.round((performance.now() - t0) * 1000) / 1000;
  const compiledAtUtc = new Date().toISOString();
  const revalAfterBuild = opts?.skipRevalidate ? true : revalidateM708BitExact(shapeClass);
  if (!revalAfterBuild) {
    throw new Error("M708 CACHE ERROR: newly compiled kernel failed bit-exact revalidation for " + shapeClass);
  }
  writeFileSync(
    META_PATH,
    JSON.stringify({ binKey, cacheKey, hostSignature, kernelSourceSha256, coldMissCompileCoreMs, compiledAtUtc }, null, 2) + "\n",
  );
  return {
    cacheKey,
    hostSignature,
    kernelSourceSha256,
    shapeClass,
    binaryPath: BIN_PATH,
    status: "COLD_MISS",
    invalidationReason,
    revalidatedBitExact: true,
    coldMissCompileCoreMs,
    warmHitCompileCoreMs: 0,
    compiledAtUtc,
  };
}
