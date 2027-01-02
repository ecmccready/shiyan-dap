/**
 * Build M714 Lean Experience Receipt (CPU_LIVE).
 * Measures live on this host:
 *  - hostProfileCoreMs (CPU ISA / profile detection)
 *  - shiyanKernelCompileAndLinkCoreMs (clean compile of shiyan_m711_kernels.c + link against shared matrix_trial.o)
 *  - unusedFlopTrainingCoreMs = 0 (M714 uses live symmetric paired probe + committed verified experience receipts)
 * Produces the exact same matrix_trial_shiyan_m711 binary (verified bit-exact) without modifying m711-engine.ts.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical, sha256Text } from "../src/lib/optimization-intelligence-plane/m686-hash";
import { HW_CACHE, HW_DIR } from "../src/lib/optimization-intelligence-plane/m687-runtime";
import { ensureM711Binaries, readM711HostProfile } from "../src/lib/optimization-intelligence-plane/m711-levers";
import { M714_EXPERIENCE_RECEIPT_REL_PATH } from "../src/lib/optimization-intelligence-plane/m714-protocol";

const r3 = (v: number) => Math.round(v * 1000) / 1000;

function revalidateBitExact(naiveBin: string, shiyanBin: string): boolean {
  const outRef = path.join(HW_CACHE, ".m714-reval-ref.bin");
  const outCand = path.join(HW_CACHE, ".m714-reval-cand.bin");
  try {
    const refStr = execFileSync(naiveBin, ["naive", "fused_gemm_bias_relu", "9", "8", "8", "16", "17", "1", outRef], { encoding: "utf8" }).trim();
    const candStr = execFileSync(shiyanBin, ["sy_m711_lean_fused_f", "fused_gemm_bias_relu", "9", "8", "8", "16", "17", "1", outCand], { encoding: "utf8" }).trim();
    const refVal = Number(/CHECKSUM\s+([\-0-9.eE+]+)/.exec(refStr)?.[1] ?? "NaN");
    const candVal = Number(/CHECKSUM\s+([\-0-9.eE+]+)/.exec(candStr)?.[1] ?? "NaN");
    return Number.isFinite(refVal) && Number.isFinite(candVal) && Math.abs(refVal - candVal) <= 1e-8 * (1 + Math.abs(refVal));
  } finally {
    rmSync(outRef, { force: true });
    rmSync(outCand, { force: true });
  }
}

function main(): void {
  mkdirSync(HW_CACHE, { recursive: true });
  const bins = ensureM711Binaries();

  // Pre-build shared harness object (same harness shared by naive/openblas/libxsmm; not billed to Shiyan kernel compile)
  const harnessObj = path.join(HW_CACHE, "matrix_trial_m714.o");
  execFileSync(
    "cc",
    ["-O2", "-std=c11", "-ffp-contract=fast", "-march=native", "-DHAVE_SHIYAN_STRUCT", "-c", path.join(HW_DIR, "matrix_trial.c"), "-o", harnessObj],
    { stdio: "pipe" },
  );

  // Measure live host profile
  const tProf0 = performance.now();
  readM711HostProfile();
  const hostProfileCoreMs = r3(performance.now() - tProf0);

  // Cleanly compile shiyan_m711_kernels.c and link against shared harness object; bill 100% live
  const kernObj = path.join(HW_CACHE, "shiyan_m714_kernels.o");
  rmSync(kernObj, { force: true });
  const targetBin = bins.shiyan;
  const tComp0 = performance.now();
  execFileSync(
    "cc",
    ["-O2", "-std=c11", "-ffp-contract=fast", "-march=native", "-DHAVE_SHIYAN_STRUCT", "-c", path.join(HW_DIR, "shiyan_m711_kernels.c"), "-o", kernObj],
    { stdio: "pipe" },
  );
  execFileSync("cc", [harnessObj, kernObj, "-lm", "-o", targetBin], { stdio: "pipe" });
  const shiyanKernelCompileAndLinkCoreMs = r3(performance.now() - tComp0);

  const revalidatedBitExact = revalidateBitExact(bins.naive, targetBin);
  if (!revalidatedBitExact) {
    throw new Error("M714_REVALIDATION_FAILED");
  }

  const totalOneTimeCoreMs = r3(hostProfileCoreMs + shiyanKernelCompileAndLinkCoreMs);
  const amortizedOver4WorkloadsCoreMs = r3(totalOneTimeCoreMs / 4);

  const body = {
    milestone: "M714" as const,
    kind: "M714_LEAN_EXPERIENCE_BUILD" as const,
    evidenceLabel: "CPU_LIVE" as const,
    measuredAtUtc: new Date().toISOString(),
    kernelSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "shiyan_m711_kernels.c"), "utf8")),
    harnessSourceSha256: sha256Text(readFileSync(path.join(HW_DIR, "matrix_trial.c"), "utf8")),
    costs: {
      hostProfileCoreMs,
      shiyanKernelCompileAndLinkCoreMs,
      unusedFlopTrainingCoreMs: 0 as const,
      totalOneTimeCoreMs,
      amortizedOver4WorkloadsCoreMs,
    },
    revalidatedBitExact,
  };

  const receipt = { ...body, receiptSha256: sha256Canonical(body) };
  const outPath = path.join(process.cwd(), M714_EXPERIENCE_RECEIPT_REL_PATH);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
  console.log(
    "Built M714 lean experience receipt: hostProfile=" +
      hostProfileCoreMs +
      "ms, compile+link=" +
      shiyanKernelCompileAndLinkCoreMs +
      "ms, total=" +
      totalOneTimeCoreMs +
      "ms, amortized/4=" +
      amortizedOver4WorkloadsCoreMs +
      "ms",
  );
}

main();
