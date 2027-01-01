/**
 * M706 Lever 5 — measured per-job profile (CPU_LIVE).
 * Builds instrumented copies of the openblas, libxsmm and lean shiyan binaries from the same
 * sources and flags as the benchmark binaries, then measures, per job:
 *   startup  = parent pre-spawn CLOCK_MONOTONIC -> child main() entry (dynamic loader + libc/lib init before main)
 *   pre_main = main() entry -> allocation start (argument parsing)
 *   fill     = allocation + input fill
 *   lib_init = openblas_set_num_threads / libxsmm_init + dispatch (0 for lean shiyan)
 *   kernel   = GEMM (+ fused bias/ReLU epilogue)
 *   write    = fwrite of C + checksum
 * Reports medians over measured runs after warmups, pinned to core 2. Diagnostic only: never feeds the verdict.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { deriveWorkloads } from "../src/lib/optimization-intelligence-plane/m691-workloads";
import type { MatrixWorkload } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { M691_BUDGETS } from "../src/lib/optimization-intelligence-plane/m686-protocol";
import { M706_TRAINING_SEEDS } from "../src/lib/optimization-intelligence-plane/m706-protocol";

const ROOT = path.join(process.cwd(), "hw/m686-intelligence-plane");
const OUT = "/tmp/m706-profile";
const WARMUPS = 2;
const RUNS = 9;

function nowMs(): number {
  return Number(process.hrtime.bigint()) / 1e6;
}
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}
function r3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

function build(): void {
  mkdirSync(OUT, { recursive: true });
  const drv = path.join(ROOT, "m706_profile_driver.c");
  execFileSync("cc", ["-O3", "-std=c11", "-march=native", "-DHAVE_OPENBLAS", drv, "-I/usr/include/x86_64-linux-gnu", "-L/usr/lib", "-lopenblas", "-lm", "-o", path.join(OUT, "prof_openblas")]);
  execFileSync("cc", ["-O3", "-std=c11", "-march=native", "-DHAVE_LIBXSMM", drv, "-I/usr/include/x86_64-linux-gnu", "-L/usr/lib", "-lxsmm", "-lopenblas", "-lm", "-o", path.join(OUT, "prof_libxsmm")]);
  execFileSync("cc", ["-O2", "-fno-tree-vectorize", "-std=c11", "-ffp-contract=fast", "-march=native", "-DHAVE_SHIYAN_STRUCT", drv, path.join(ROOT, "shiyan_m706_kernels.c"), "-lm", "-o", path.join(OUT, "prof_shiyan")]);
}

interface Sample {
  startupMs: number;
  preMainMs: number;
  fillMs: number;
  libInitMs: number;
  kernelMs: number;
  writeMs: number;
  totalMs: number;
  checksum: string;
}

function runOnce(bin: string, backend: string, w: MatrixWorkload): Sample {
  const args = ["-c", "2", bin, backend, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), String(M691_BUDGETS.matrixInnerRepeats), path.join(OUT, "out.bin")];
  const t0 = nowMs();
  const res = spawnSync("taskset", args, { encoding: "utf8" });
  const t1 = nowMs();
  if (res.status !== 0) throw new Error("profile run failed: " + bin + " " + backend + " " + res.stderr);
  const get = (k: string): number => {
    const m = new RegExp("STAGE " + k + " ([0-9.]+)").exec(res.stdout);
    if (!m) throw new Error("missing STAGE " + k);
    return Number(m[1]);
  };
  const ck = /CHECKSUM (\S+) N (\d+)/.exec(res.stdout);
  const mainEnter = get("main_enter_ms");
  return {
    startupMs: mainEnter - t0,
    preMainMs: get("pre_main_ms"),
    fillMs: get("fill_ms"),
    libInitMs: get("lib_init_ms"),
    kernelMs: get("kernel_ms"),
    writeMs: get("write_ms"),
    totalMs: t1 - t0,
    checksum: ck ? ck[1]! + " N " + ck[2]! : "none",
  };
}

function summarize(samples: Sample[]) {
  const pick = (f: (s: Sample) => number) => r3(median(samples.map(f)));
  return {
    startupMs: pick((s) => s.startupMs),
    preMainMs: pick((s) => s.preMainMs),
    fillMs: pick((s) => s.fillMs),
    libInitMs: pick((s) => s.libInitMs),
    kernelMs: pick((s) => s.kernelMs),
    writeMs: pick((s) => s.writeMs),
    totalMs: pick((s) => s.totalMs),
    runs: samples.length,
  };
}

function main(): void {
  build();
  const seed = M706_TRAINING_SEEDS[0];
  const shapes = deriveWorkloads(seed, "train").filter((w): w is MatrixWorkload => w.family === "small_matrix_kernel");
  const repeats = M691_BUDGETS.matrixInnerRepeats;
  const results = [];
  for (const w of shapes) {
    const fused = w.kernelFamily === "fused_gemm_bias_relu";
    const arms = [
      { name: "openblas", bin: path.join(OUT, "prof_openblas"), backend: "openblas" },
      { name: "libxsmm", bin: path.join(OUT, "prof_libxsmm"), backend: "libxsmm" },
      { name: "shiyanLean", bin: path.join(OUT, "prof_shiyan"), backend: fused ? "sy_m706_lean_mr4_f" : "sy_m706_lean_mr4_n" },
    ];
    const perArm: Record<string, Sample[]> = { openblas: [], libxsmm: [], shiyanLean: [] };
    // Interleave arms so transient load affects all arms alike.
    for (let i = 0; i < WARMUPS + RUNS; i++) {
      const order = i % 2 === 0 ? arms : [...arms].reverse();
      for (const a of order) {
        const s = runOnce(a.bin, a.backend, w);
        if (i >= WARMUPS) perArm[a.name]!.push(s);
      }
    }
    const checksums = Object.fromEntries(arms.map((a) => [a.name, perArm[a.name]![0]!.checksum]));
    const bitExact = new Set(Object.values(checksums)).size === 1;
    const row = {
      workloadId: w.workloadId,
      kernelFamily: w.kernelFamily,
      shape: w.m + "x" + w.n + "x" + w.k + " b=" + w.batchCount,
      innerRepeats: repeats,
      checksums,
      bitExact,
      openblas: summarize(perArm.openblas!),
      libxsmm: summarize(perArm.libxsmm!),
      shiyanLean: summarize(perArm.shiyanLean!),
    };
    results.push(row);
    console.log(w.workloadId + " " + row.shape + " bitExact=" + bitExact);
    for (const a of arms) {
      const s = (row as Record<string, unknown>)[a.name] as ReturnType<typeof summarize>;
      console.log("  " + a.name.padEnd(10) + " startup=" + s.startupMs + " preMain=" + s.preMainMs + " fill=" + s.fillMs + " libInit=" + s.libInitMs + " kernel=" + s.kernelMs + " write=" + s.writeMs + " total=" + s.totalMs);
    }
  }
  const out = {
    milestone: "M706",
    kind: "M706_MEASURED_PER_JOB_PROFILE",
    evidenceLabel: "CPU_LIVE",
    diagnosticOnly: true,
    feedsVerdict: false,
    measuredAtUtc: new Date().toISOString(),
    trainingSeed: seed,
    corePinned: 2,
    warmups: WARMUPS,
    measuredRuns: RUNS,
    method:
      "Instrumented driver replicating matrix_trial.c flow, compiled with the same flags/libraries as each benchmark binary. startup = parent pre-spawn CLOCK_MONOTONIC to child main() entry. Medians over interleaved runs. Diagnostic only; did not feed the held-out verdict.",
    results,
  };
  const outPath = path.join(process.cwd(), "src/lib/optimization-intelligence-plane/receipts/m706-per-job-profile.json");
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log("Wrote measured profile to " + outPath);
}

main();
