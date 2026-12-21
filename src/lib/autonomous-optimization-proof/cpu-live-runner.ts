/**
 * M180 - Workbench B: real CPU_LIVE execution with measured host CPU time, plus independent verification.
 *
 * Strategies are the real deterministic M172 CPU kernels (read-only import) for the five live customer
 * families. Every execution is timed with process.cpuUsage() (user + system) and process.hrtime.bigint().
 * Verification recomputes the independent M172 reference oracle (a different algorithm) and compares
 * SHA-256 digests of the exact Int32 output. Nothing here is simulated, slept, or hardcoded.
 */
import {
  CPU_STRATEGIES,
  cpuInputSha256,
  exactInt32Equal,
  generateCpuInput,
  independentCpuOracle,
} from "../execution-protocol/cpu-kernels";
import type { WorkloadInput } from "../aethel-v1/workloads";
import { round3, sha256Int32, type CpuFamilyId } from "./contract";

export interface ProofWorkload {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly input: WorkloadInput;
}

export interface MeasuredExecution {
  readonly strategyId: string;
  readonly repeats: number;
  readonly cpuMsSamples: readonly number[];
  readonly medianCpuMs: number;
  readonly totalCpuMs: number;
  readonly totalWallMs: number;
  readonly outputSha256: string;
  readonly output: Int32Array;
}

export interface VerificationResult {
  readonly verifier: "m172-independent-reference-oracle";
  readonly expectedSha256: string;
  readonly actualSha256: string;
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
  readonly verifierCpuMs: number;
}

export function candidateStrategyIds(familyId: CpuFamilyId): readonly string[] {
  return CPU_STRATEGIES[familyId].map((s) => s.strategyId);
}

export function baselineStrategyId(familyId: CpuFamilyId): string {
  const b = CPU_STRATEGIES[familyId].find((s) => s.kind === "baseline_scalar");
  if (!b) throw new Error("no baseline strategy for " + familyId);
  return b.strategyId;
}

export function makeWorkload(familyId: CpuFamilyId, size: number, seed: number, label: string): ProofWorkload {
  const input = generateCpuInput(familyId, size, seed);
  return { workloadId: label + "-" + familyId + "-n" + String(size) + "-s" + String(seed), familyId, size, seed, inputSha256: cpuInputSha256(input), input };
}

function runOnce(familyId: CpuFamilyId, strategyId: string, input: WorkloadInput): { output: Int32Array; cpuMs: number; wallMs: number } {
  const spec = CPU_STRATEGIES[familyId].find((s) => s.strategyId === strategyId);
  if (!spec) throw new Error("unknown strategy " + strategyId + " for " + familyId);
  const c0 = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  const r = spec.run(input);
  const t1 = process.hrtime.bigint();
  const c1 = process.cpuUsage(c0);
  return { output: r.output, cpuMs: (c1.user + c1.system) / 1000, wallMs: Number(t1 - t0) / 1e6 };
}

/** Execute one strategy for the given number of measured runs on the real host CPU. */
export function executeMeasured(w: ProofWorkload, strategyId: string, repeats: number): MeasuredExecution {
  const cpu: number[] = [];
  let wall = 0;
  let output: Int32Array | null = null;
  for (let i = 0; i < repeats; i += 1) {
    const r = runOnce(w.familyId, strategyId, w.input);
    cpu.push(r.cpuMs);
    wall += r.wallMs;
    output = r.output;
  }
  if (!output) throw new Error("no execution");
  const sorted = [...cpu].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const med = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    strategyId,
    repeats,
    cpuMsSamples: cpu.map(round3),
    medianCpuMs: round3(med),
    totalCpuMs: round3(cpu.reduce((a, b) => a + b, 0)),
    totalWallMs: round3(wall),
    outputSha256: sha256Int32(output),
    output,
  };
}

/** Independent reference verification: recompute the oracle output every time and compare exact digest and elements. */
export function verifyIndependently(w: ProofWorkload, output: Int32Array): VerificationResult {
  const c0 = process.cpuUsage();
  const ref = independentCpuOracle(w.familyId, w.input);
  const expected = sha256Int32(ref);
  const actual = sha256Int32(output);
  const bitExact = exactInt32Equal(ref, output);
  const c1 = process.cpuUsage(c0);
  return {
    verifier: "m172-independent-reference-oracle",
    expectedSha256: expected,
    actualSha256: actual,
    bitExact,
    digestMatch: expected === actual,
    verified: bitExact && expected === actual,
    verifierCpuMs: round3((c1.user + c1.system) / 1000),
  };
}

/** Warm up the JIT on tiny inputs before any measured run, so timings reflect steady-state CPU execution. */
export function warmJit(families: readonly CpuFamilyId[]): void {
  for (const f of families) {
    const w = makeWorkload(f, f === "int-sort" ? 512 : 32, 7, "warmup");
    for (const s of candidateStrategyIds(f)) runOnce(f, s, w.input);
    independentCpuOracle(f, w.input);
  }
}
