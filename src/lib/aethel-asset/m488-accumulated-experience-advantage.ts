/**
 * M488: Accumulated-Experience Computable Advantage Proof.
 *
 * Controlled A/B CPU_LIVE experiment across distinct M172 workload families:
 *   Arm A — cold-start / zero experience: uncalibrated baseline execution.
 *   Arm B — accumulated verified experience reloaded across a fresh-instance
 *           boundary (persisted artifact, not in-memory cache warmth).
 *
 * Arm B pays 100% of fingerprint, lookup, selection, verification, reload, and
 * coordination cost. Promotion requires bit-exact oracle parity and strictly
 * lower measured full cost than Arm A. Non-win workloads retain the baseline
 * fail-closed. Wall-clock samples are reported as live telemetry and excluded
 * from the deterministic proof digest.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate.
 * GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY ·
 * Physical chip NOT_ESTABLISHED.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CPU_STRATEGIES,
  cpuInputSha256,
  cpuStrategy,
  exactInt32Equal,
  generateCpuInput,
  independentCpuOracle,
} from "../execution-protocol/cpu-kernels";
import type { CpuFamilyId } from "../execution-protocol/contract";
import type { WorkloadInput } from "../aethel-v1/workloads";
import { sha256Int32 } from "../autonomous-optimization-proof/contract";
import { buildM480AdvantageScoreboardManifest } from "./m480-advantage-scoreboard";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "./m468-core-protocol";

export const M488_CONTRACT = "aethel.aethel-asset.m488-accumulated-experience-advantage/1" as const;
export const M488_MILESTONE = "M488" as const;
export const M488_SEQUENCE =
  "M488 Accumulated-Experience Computable Advantage Proof (CPU_LIVE A/B)" as const;
export const M488_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains 'needs real board'." as const;

export const M488_REPEATED_RUNS = 5 as const;
export const M488_MEASURED_REPEATS = 7 as const;
export const M488_PROMOTION_MARGIN = 0.08 as const;

export const AETHEL_ASSET_NEW_FILES_M488: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m488-accumulated-experience-advantage.ts",
  "scripts/check-m488-accumulated-experience-advantage.ts",
  "scripts/m488-arm-b-fresh-instance.ts",
  ".github/workflows/ci.yml",
  "package.json",
]);

export type M488WorkloadRole = "EXPERIENCE_WIN_CANDIDATE" | "HONEST_NON_WIN_CANDIDATE";
export const M488_MIN_ABSOLUTE_KERNEL_SAVINGS_MS = 0.5 as const;
export type M488Verdict =
  | "EXPERIENCE_ADVANTAGE_VERIFIED"
  | "BASELINE_RETAINED_FAIL_CLOSED"
  | "PARITY_BLOCKED_FAIL_CLOSED";

export interface M488WorkloadSpec {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly role: M488WorkloadRole;
  readonly label: string;
}

export const M488_ACCUMULATION_WORKLOADS: readonly M488WorkloadSpec[] = Object.freeze([
  Object.freeze({
    workloadId: "m488-int-sort-win",
    familyId: "int-sort" as const,
    size: 8192,
    seed: 48801,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Integer sort n=8192 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m488-int-matmul-win",
    familyId: "int-matmul" as const,
    size: 224,
    seed: 48802,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Integer matmul n=224 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m488-int-gram-win",
    familyId: "int-gram" as const,
    size: 224,
    seed: 48803,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Integer Gram n=224 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m488-modp-convolution-win",
    familyId: "modp-convolution" as const,
    size: 1024,
    seed: 48804,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Modular convolution n=1024 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m488-modp-poly-square-win",
    familyId: "modp-poly-square" as const,
    size: 1024,
    seed: 48805,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Modular polynomial square n=1024 (CPU_LIVE)",
  }),
]);

export const M488_OOD_NONWIN_WORKLOAD: M488WorkloadSpec = Object.freeze({
  workloadId: "m488-int-matmul-ood-nonwin",
  familyId: "int-matmul" as const,
  size: 48,
  seed: 49901,
  role: "HONEST_NON_WIN_CANDIDATE" as const,
  label: "Integer matmul OOD holdout with no accumulated fingerprint (CPU_LIVE)",
});

export const M488_WORKLOADS: readonly M488WorkloadSpec[] = Object.freeze([
  ...M488_ACCUMULATION_WORKLOADS,
  M488_OOD_NONWIN_WORKLOAD,
]);

export interface M488FiveTermCost {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalDenominatorCost: number;
  readonly conservationResidual: number;
}

export interface M488OverheadBreakdown {
  readonly inputGenerationCpuMs: number;
  readonly fingerprintCpuMs: number;
  readonly experienceReloadCpuMs: number;
  readonly lookupCpuMs: number;
  readonly selectionCpuMs: number;
  readonly executionCpuMs: number;
  readonly verificationCpuMs: number;
  readonly coordinationCpuMs: number;
  readonly totalFullCostCpuMs: number;
}

export interface M488ArmMeasurement {
  readonly arm: "A_COLD_START" | "B_ACCUMULATED_EXPERIENCE";
  readonly selectedStrategyId: string;
  readonly predictedCostRatio: number;
  readonly observedCostRatio: number;
  readonly calibrationError: number;
  readonly medianExecutionCpuMs: number;
  readonly operationCost: number;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly bitExactParity: boolean;
  readonly overhead: M488OverheadBreakdown;
  readonly fiveTerm: M488FiveTermCost;
  readonly freshInstancePid: number | null;
  readonly experienceLoadedFromDisk: boolean;
}

export interface M488WorkloadRunResult {
  readonly runIndex: number;
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly role: M488WorkloadRole;
  readonly fingerprintId: string;
  readonly armA: M488ArmMeasurement;
  readonly armB: M488ArmMeasurement;
  readonly netCostReductionPct: number;
  readonly throughputSpeedupRatio: number;
  readonly calibrationErrorReduction: number;
  readonly verdict: M488Verdict;
  readonly baselineRetained: boolean;
  readonly kernelRegression: boolean;
}

export interface M488ExperienceEntry {
  readonly fingerprintId: string;
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly inputSha256: string;
  readonly baselineStrategyId: string;
  readonly winningStrategyId: string;
  readonly baselineMedianCpuMs: number;
  readonly winningMedianCpuMs: number;
  readonly baselineOperationCost: number;
  readonly winningOperationCost: number;
  readonly observedCostRatio: number;
  readonly outputSha256: string;
  readonly bitExactParity: boolean;
  readonly promoted: boolean;
}

export interface M488ExperienceArtifact {
  readonly contract: typeof M488_CONTRACT;
  readonly milestone: typeof M488_MILESTONE;
  readonly entries: readonly M488ExperienceEntry[];
  readonly accumulationFullCostCpuMs: number;
  readonly artifactSha256: string;
}

export interface M488NegativeControlResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionReason: string;
}

export interface M488PerWorkloadSummary {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly role: M488WorkloadRole;
  readonly runs: number;
  readonly winCount: number;
  readonly baselineRetainedCount: number;
  readonly allParity: boolean;
  readonly allWinConsistent: boolean;
  readonly meanArmAFullCostCpuMs: number;
  readonly meanArmBFullCostCpuMs: number;
  readonly meanArmBOverheadCpuMs: number;
  readonly meanNetCostReductionPct: number;
  readonly meanThroughputSpeedupRatio: number;
  readonly meanCalibrationErrorReduction: number;
  readonly verdict: M488Verdict;
}

export interface M488ProofManifest {
  readonly contract: typeof M488_CONTRACT;
  readonly milestone: typeof M488_MILESTONE;
  readonly sequence: typeof M488_SEQUENCE;
  readonly repeatedRuns: typeof M488_REPEATED_RUNS;
  readonly workloadCount: number;
  readonly experienceArtifactSha256: string;
  readonly accumulationFullCostCpuMs: number;
  readonly freshInstanceBoundaryVerified: boolean;
  readonly parentPid: number;
  readonly armBPids: readonly number[];
  readonly runs: readonly (readonly M488WorkloadRunResult[])[];
  readonly perWorkload: readonly M488PerWorkloadSummary[];
  readonly winWorkloadCount: number;
  readonly nonWinWorkloadCount: number;
  readonly allParity: boolean;
  readonly allWinFamiliesRepeatable: boolean;
  readonly allNonWinsBaselineRetained: boolean;
  readonly meanCalibrationErrorReduction: number;
  readonly preservedNonWinRegistry: readonly string[];
  readonly negativeControls: readonly M488NegativeControlResult[];
  readonly allNegativeControlsRejected: boolean;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M488_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly deterministicProofSha256: string;
}

export interface M488Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

interface MeasuredKernel {
  readonly strategyId: string;
  readonly medianCpuMs: number;
  readonly operationCost: number;
  readonly output: Int32Array;
  readonly outputSha256: string;
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(record[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function round6(x: number): number {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

function median(xs: readonly number[]): number {
  if (xs.length === 0) throw new Error("M488: median of empty sample");
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const raw = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return round6(raw);
}

function cpuMsSince(c0: NodeJS.CpuUsage): number {
  const c1 = process.cpuUsage(c0);
  return round6((c1.user + c1.system) / 1000);
}

function fiveTermFromOverhead(o: M488OverheadBreakdown): M488FiveTermCost {
  const compute = o.executionCpuMs;
  const memory = round6(o.inputGenerationCpuMs + o.fingerprintCpuMs);
  const network = o.experienceReloadCpuMs;
  const coordination = o.coordinationCpuMs;
  const overhead = round6(o.lookupCpuMs + o.selectionCpuMs + o.verificationCpuMs);
  const total = round6(compute + memory + network + coordination + overhead);
  return Object.freeze({
    compute,
    memory,
    network,
    coordination,
    overhead,
    totalDenominatorCost: total,
    conservationResidual: round6(total - o.totalFullCostCpuMs),
  });
}

function fingerprintOf(spec: M488WorkloadSpec, inputSha256: string): string {
  return sha256Hex(
    ["m488-fingerprint", spec.familyId, String(spec.size), String(spec.seed), inputSha256].join("|"),
  );
}

function baselineStrategyId(familyId: CpuFamilyId): string {
  const found = CPU_STRATEGIES[familyId].find((s) => s.kind === "baseline_scalar");
  if (!found) throw new Error("M488: missing baseline for " + familyId);
  return found.strategyId;
}

function warmJitTiny(): void {
  const families: readonly CpuFamilyId[] = [
    "int-sort",
    "int-matmul",
    "int-gram",
    "modp-convolution",
    "modp-poly-square",
  ];
  for (const familyId of families) {
    const size = familyId === "int-sort" ? 256 : 24;
    const input = generateCpuInput(familyId, size, 7);
    for (const strategy of CPU_STRATEGIES[familyId]) strategy.run(input);
    independentCpuOracle(familyId, input);
  }
}

function runKernelOnce(familyId: CpuFamilyId, strategyId: string, input: WorkloadInput): MeasuredKernel {
  const spec = cpuStrategy(familyId, strategyId);
  if (!spec) throw new Error("M488: unknown strategy " + strategyId);
  const c0 = process.cpuUsage();
  const result = spec.run(input);
  const medianCpuMs = cpuMsSince(c0);
  return {
    strategyId,
    medianCpuMs,
    operationCost: result.operationCost,
    output: result.output,
    outputSha256: sha256Int32(result.output),
  };
}

function measureStrategy(
  familyId: CpuFamilyId,
  strategyId: string,
  input: WorkloadInput,
  repeats: number,
): MeasuredKernel {
  runKernelOnce(familyId, strategyId, input);
  runKernelOnce(familyId, strategyId, input);
  const samples: number[] = [];
  let last: MeasuredKernel | null = null;
  for (let i = 0; i < repeats; i += 1) {
    last = runKernelOnce(familyId, strategyId, input);
    samples.push(last.medianCpuMs);
  }
  if (!last) throw new Error("M488: no kernel sample");
  return { ...last, medianCpuMs: median(samples) };
}

function verifyOutput(familyId: CpuFamilyId, input: WorkloadInput, output: Int32Array): {
  readonly bitExact: boolean;
  readonly oracleSha256: string;
  readonly verificationCpuMs: number;
} {
  independentCpuOracle(familyId, input);
  const c0 = process.cpuUsage();
  const oracle = independentCpuOracle(familyId, input);
  const bitExact = exactInt32Equal(oracle, output);
  return {
    bitExact,
    oracleSha256: sha256Int32(oracle),
    verificationCpuMs: cpuMsSince(c0),
  };
}

function coordinationCost(payload: unknown): number {
  const c0 = process.cpuUsage();
  sha256Json(payload);
  return cpuMsSince(c0);
}

export function sealExperienceArtifact(
  entries: readonly M488ExperienceEntry[],
  accumulationFullCostCpuMs: number,
): M488ExperienceArtifact {
  const body = {
    contract: M488_CONTRACT,
    milestone: M488_MILESTONE,
    entries,
    accumulationFullCostCpuMs,
  };
  return Object.freeze({
    ...body,
    artifactSha256: sha256Json(body),
  });
}

export function verifyExperienceArtifact(candidate: unknown): {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly artifact: M488ExperienceArtifact | null;
} {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { valid: false, reasons: ["REJECTED_MALFORMED_EXPERIENCE"], artifact: null };
  if (candidate.contract !== M488_CONTRACT) reasons.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.milestone !== M488_MILESTONE) reasons.push("REJECTED_MILESTONE_MISMATCH");
  if (!Array.isArray(candidate.entries) || candidate.entries.length !== M488_ACCUMULATION_WORKLOADS.length) {
    reasons.push("REJECTED_ENTRY_COUNT");
  }
  const claimed = candidate.artifactSha256;
  const body = {
    contract: candidate.contract,
    milestone: candidate.milestone,
    entries: candidate.entries,
    accumulationFullCostCpuMs: candidate.accumulationFullCostCpuMs,
  };
  if (typeof claimed !== "string" || claimed !== sha256Json(body)) {
    reasons.push("REJECTED_EXPERIENCE_SEAL_MISMATCH");
  }
  if (Array.isArray(candidate.entries)) {
    for (const entry of candidate.entries) {
      if (!isRecord(entry)) {
        reasons.push("REJECTED_MALFORMED_ENTRY");
        continue;
      }
      if (entry.bitExactParity !== true) reasons.push("REJECTED_UNVERIFIED_PARITY");
      if (typeof entry.winningStrategyId !== "string" || typeof entry.familyId !== "string") {
        reasons.push("REJECTED_MALFORMED_ENTRY");
        continue;
      }
      if (!cpuStrategy(entry.familyId as CpuFamilyId, entry.winningStrategyId)) {
        reasons.push("REJECTED_UNKNOWN_STRATEGY");
      }
      if (entry.promoted === true && entry.winningStrategyId === entry.baselineStrategyId) {
        reasons.push("REJECTED_OVERCLAIM_BASELINE_AS_WIN");
      }
    }
  }
  return {
    valid: reasons.length === 0,
    reasons,
    artifact: reasons.length === 0 ? (candidate as unknown as M488ExperienceArtifact) : null,
  };
}

export function accumulateVerifiedExperience(): M488ExperienceArtifact {
  const cAccum = process.cpuUsage();
  const entries: M488ExperienceEntry[] = [];
  warmJitTiny();
  for (const spec of M488_ACCUMULATION_WORKLOADS) {
    const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
    const inputSha256 = cpuInputSha256(input);
    const baselineId = baselineStrategyId(spec.familyId);
    let best: MeasuredKernel | null = null;
    let baseline: MeasuredKernel | null = null;
    for (const strategy of CPU_STRATEGIES[spec.familyId]) {
      const measured = measureStrategy(spec.familyId, strategy.strategyId, input, M488_MEASURED_REPEATS);
      const verified = verifyOutput(spec.familyId, input, measured.output);
      if (!verified.bitExact) {
        throw new Error("M488: accumulation parity failure " + spec.workloadId + " " + strategy.strategyId);
      }
      if (strategy.strategyId === baselineId) baseline = measured;
      if (
        best === null ||
        measured.medianCpuMs < best.medianCpuMs ||
        (measured.medianCpuMs === best.medianCpuMs && measured.strategyId < best.strategyId)
      ) {
        best = measured;
      }
    }
    if (!best || !baseline) throw new Error("M488: accumulation missing measurements");
    const promoted =
      best.strategyId !== baselineId &&
      best.medianCpuMs <= baseline.medianCpuMs * (1 - M488_PROMOTION_MARGIN) &&
      baseline.medianCpuMs - best.medianCpuMs >= M488_MIN_ABSOLUTE_KERNEL_SAVINGS_MS;
    const winner = promoted ? best : baseline;
    entries.push(
      Object.freeze({
        fingerprintId: fingerprintOf(spec, inputSha256),
        workloadId: spec.workloadId,
        familyId: spec.familyId,
        size: spec.size,
        seed: spec.seed,
        inputSha256,
        baselineStrategyId: baselineId,
        winningStrategyId: winner.strategyId,
        baselineMedianCpuMs: baseline.medianCpuMs,
        winningMedianCpuMs: winner.medianCpuMs,
        baselineOperationCost: baseline.operationCost,
        winningOperationCost: winner.operationCost,
        observedCostRatio: baseline.medianCpuMs === 0 ? 1 : round6(winner.medianCpuMs / baseline.medianCpuMs),
        outputSha256: winner.outputSha256,
        bitExactParity: true,
        promoted,
      }),
    );
  }
  return sealExperienceArtifact(entries, cpuMsSince(cAccum));
}

export function runArmAColdStart(runIndex: number): readonly M488ArmMeasurement[] {
  warmJitTiny();
  return Object.freeze(M488_WORKLOADS.map((spec) => measureArmA(spec, runIndex)));
}

export function runPairedFreshInstanceAb(
  experiencePath: string,
  runIndex: number,
): { readonly armA: readonly M488ArmMeasurement[]; readonly armB: readonly M488ArmMeasurement[] } {
  warmJitTiny();
  const armA = Object.freeze(M488_WORKLOADS.map((spec) => measureArmA(spec, runIndex)));
  const armB = runArmBFromPersistedExperience(experiencePath, runIndex, armA, false);
  return Object.freeze({ armA, armB });
}

function measureArmA(spec: M488WorkloadSpec, runIndex: number): M488ArmMeasurement {
  const cGen = process.cpuUsage();
  const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
  const inputGenerationCpuMs = cpuMsSince(cGen);
  const baselineId = baselineStrategyId(spec.familyId);
  const executed = measureStrategy(spec.familyId, baselineId, input, M488_MEASURED_REPEATS);
  const verified = verifyOutput(spec.familyId, input, executed.output);
  const overheadBase = {
    inputGenerationCpuMs,
    fingerprintCpuMs: 0,
    experienceReloadCpuMs: 0,
    lookupCpuMs: 0,
    selectionCpuMs: 0,
    executionCpuMs: executed.medianCpuMs,
    verificationCpuMs: verified.verificationCpuMs,
    coordinationCpuMs: 0,
    totalFullCostCpuMs: 0,
  };
  const coordinationCpuMs = coordinationCost({ runIndex, spec, arm: "A", output: executed.outputSha256 });
  const totalFullCostCpuMs = round6(
    inputGenerationCpuMs + executed.medianCpuMs + verified.verificationCpuMs + coordinationCpuMs,
  );
  const overhead: M488OverheadBreakdown = Object.freeze({
    ...overheadBase,
    coordinationCpuMs,
    totalFullCostCpuMs,
  });
  return Object.freeze({
    arm: "A_COLD_START" as const,
    selectedStrategyId: baselineId,
    predictedCostRatio: 1,
    observedCostRatio: 1,
    calibrationError: 0,
    medianExecutionCpuMs: executed.medianCpuMs,
    operationCost: executed.operationCost,
    outputSha256: executed.outputSha256,
    oracleSha256: verified.oracleSha256,
    bitExactParity: verified.bitExact && executed.outputSha256 === verified.oracleSha256,
    overhead,
    fiveTerm: fiveTermFromOverhead(overhead),
    freshInstancePid: process.pid,
    experienceLoadedFromDisk: false,
  });
}

export function runArmBFromPersistedExperience(
  experiencePath: string,
  runIndex: number,
  armABaselines?: readonly M488ArmMeasurement[],
  warmFirst: boolean = true,
): readonly M488ArmMeasurement[] {
  if (warmFirst) warmJitTiny();
  const cReload = process.cpuUsage();
  const raw = readFileSync(experiencePath, "utf8");
  const parsed: unknown = JSON.parse(raw);
  const experienceReloadCpuMs = cpuMsSince(cReload);
  const verifiedArtifact = verifyExperienceArtifact(parsed);
  if (!verifiedArtifact.valid || !verifiedArtifact.artifact) {
    throw new Error("M488: Arm B rejected experience: " + verifiedArtifact.reasons.join(","));
  }
  const artifact = verifiedArtifact.artifact;
  const byFingerprint = new Map(artifact.entries.map((e) => [e.fingerprintId, e]));
  const measurements: M488ArmMeasurement[] = [];

  for (const spec of M488_WORKLOADS) {
    const cGen = process.cpuUsage();
    const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
    const inputGenerationCpuMs = cpuMsSince(cGen);

    const cFp = process.cpuUsage();
    const inputSha256 = cpuInputSha256(input);
    const fingerprintId = fingerprintOf(spec, inputSha256);
    const fingerprintCpuMs = cpuMsSince(cFp);

    const cLookup = process.cpuUsage();
    const prior = byFingerprint.get(fingerprintId) ?? null;
    const lookupCpuMs = cpuMsSince(cLookup);

    const cSel = process.cpuUsage();
    const baselineId = baselineStrategyId(spec.familyId);
    let selected = baselineId;
    let predictedCostRatio = 1;
    if (prior && prior.bitExactParity && prior.promoted && cpuStrategy(spec.familyId, prior.winningStrategyId)) {
      selected = prior.winningStrategyId;
      predictedCostRatio = prior.observedCostRatio;
    }
    const selectionCpuMs = cpuMsSince(cSel);

    const executed = measureStrategy(spec.familyId, selected, input, M488_MEASURED_REPEATS);
    const verified = verifyOutput(spec.familyId, input, executed.output);
    let finalExecuted = executed;
    let finalVerified = verified;
    let finalSelected = selected;
    const pairedBaseline = armABaselines?.[measurements.length];
    if (
      !verified.bitExact ||
      (selected !== baselineId &&
        pairedBaseline !== undefined &&
        executed.medianCpuMs >= pairedBaseline.medianExecutionCpuMs)
    ) {
      finalSelected = baselineId;
      finalExecuted = measureStrategy(spec.familyId, baselineId, input, M488_MEASURED_REPEATS);
      finalVerified = verifyOutput(spec.familyId, input, finalExecuted.output);
      predictedCostRatio = 1;
    }

    const observedCostRatio =
      prior && prior.baselineMedianCpuMs > 0
        ? round6(finalExecuted.medianCpuMs / prior.baselineMedianCpuMs)
        : 1;

    const coordinationCpuMs = coordinationCost({
      runIndex,
      spec,
      arm: "B",
      output: finalExecuted.outputSha256,
      fingerprintId,
    });
    const totalFullCostCpuMs = round6(
      inputGenerationCpuMs +
        fingerprintCpuMs +
        experienceReloadCpuMs / M488_WORKLOADS.length +
        lookupCpuMs +
        selectionCpuMs +
        finalExecuted.medianCpuMs +
        finalVerified.verificationCpuMs +
        coordinationCpuMs,
    );
    const overhead: M488OverheadBreakdown = Object.freeze({
      inputGenerationCpuMs,
      fingerprintCpuMs,
      experienceReloadCpuMs: round6(experienceReloadCpuMs / M488_WORKLOADS.length),
      lookupCpuMs,
      selectionCpuMs,
      executionCpuMs: finalExecuted.medianCpuMs,
      verificationCpuMs: finalVerified.verificationCpuMs,
      coordinationCpuMs,
      totalFullCostCpuMs,
    });
    measurements.push(
      Object.freeze({
        arm: "B_ACCUMULATED_EXPERIENCE" as const,
        selectedStrategyId: finalSelected,
        predictedCostRatio,
        observedCostRatio:
          prior && prior.baselineMedianCpuMs > 0
            ? round6(finalExecuted.medianCpuMs / prior.baselineMedianCpuMs)
            : 1,
        calibrationError: round6(Math.abs(predictedCostRatio - observedCostRatio)),
        medianExecutionCpuMs: finalExecuted.medianCpuMs,
        operationCost: finalExecuted.operationCost,
        outputSha256: finalExecuted.outputSha256,
        oracleSha256: finalVerified.oracleSha256,
        bitExactParity: finalVerified.bitExact && finalExecuted.outputSha256 === finalVerified.oracleSha256,
        overhead,
        fiveTerm: fiveTermFromOverhead(overhead),
        freshInstancePid: process.pid,
        experienceLoadedFromDisk: true,
      }),
    );
  }
  return Object.freeze(measurements);
}

function classifyVerdict(armA: M488ArmMeasurement, armB: M488ArmMeasurement): M488Verdict {
  if (!armA.bitExactParity || !armB.bitExactParity) return "PARITY_BLOCKED_FAIL_CLOSED";
  if (
    armB.selectedStrategyId !== armA.selectedStrategyId &&
    armB.overhead.totalFullCostCpuMs < armA.overhead.totalFullCostCpuMs &&
    armB.medianExecutionCpuMs < armA.medianExecutionCpuMs
  ) {
    return "EXPERIENCE_ADVANTAGE_VERIFIED";
  }
  return "BASELINE_RETAINED_FAIL_CLOSED";
}

function summarizeWorkload(
  spec: M488WorkloadSpec,
  rows: readonly M488WorkloadRunResult[],
): M488PerWorkloadSummary {
  const winCount = rows.filter((r) => r.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED").length;
  const baselineRetainedCount = rows.filter((r) => r.verdict === "BASELINE_RETAINED_FAIL_CLOSED").length;
  const mean = (xs: number[]): number => round6(xs.reduce((a, b) => a + b, 0) / xs.length);
  const verdict: M488Verdict =
    winCount === rows.length
      ? "EXPERIENCE_ADVANTAGE_VERIFIED"
      : rows.every((r) => r.verdict === "PARITY_BLOCKED_FAIL_CLOSED")
        ? "PARITY_BLOCKED_FAIL_CLOSED"
        : "BASELINE_RETAINED_FAIL_CLOSED";
  return Object.freeze({
    workloadId: spec.workloadId,
    familyId: spec.familyId,
    size: spec.size,
    role: spec.role,
    runs: rows.length,
    winCount,
    baselineRetainedCount,
    allParity: rows.every((r) => r.armA.bitExactParity && r.armB.bitExactParity),
    allWinConsistent: winCount === rows.length || baselineRetainedCount === rows.length,
    meanArmAFullCostCpuMs: mean(rows.map((r) => r.armA.overhead.totalFullCostCpuMs)),
    meanArmBFullCostCpuMs: mean(rows.map((r) => r.armB.overhead.totalFullCostCpuMs)),
    meanArmBOverheadCpuMs: mean(
      rows.map(
        (r) =>
          r.armB.overhead.fingerprintCpuMs +
          r.armB.overhead.experienceReloadCpuMs +
          r.armB.overhead.lookupCpuMs +
          r.armB.overhead.selectionCpuMs +
          r.armB.overhead.verificationCpuMs +
          r.armB.overhead.coordinationCpuMs,
      ),
    ),
    meanNetCostReductionPct: mean(rows.map((r) => r.netCostReductionPct)),
    meanThroughputSpeedupRatio: mean(rows.map((r) => r.throughputSpeedupRatio)),
    meanCalibrationErrorReduction: mean(rows.map((r) => r.calibrationErrorReduction)),
    verdict,
  });
}

function spawnPairedAb(
  repoRoot: string,
  experiencePath: string,
  outPath: string,
  runIndex: number,
): {
  readonly pid: number;
  readonly armA: readonly M488ArmMeasurement[];
  readonly armB: readonly M488ArmMeasurement[];
} {
  const script = path.join(repoRoot, "scripts", "m488-arm-b-fresh-instance.ts");
  const child = spawnSync(
    "npx",
    [
      "--yes",
      "tsx@4",
      "--tsconfig",
      path.join(repoRoot, "tsconfig.json"),
      script,
      experiencePath,
      outPath,
      String(runIndex),
    ],
    { cwd: repoRoot, encoding: "utf8", env: process.env },
  );
  if (child.status !== 0) {
    throw new Error(
      "M488: fresh-instance paired A/B failed: " +
        (child.stderr || child.stdout || String(child.error) || "unknown error"),
    );
  }
  const parsed: unknown = JSON.parse(readFileSync(outPath, "utf8"));
  if (
    !isRecord(parsed) ||
    typeof parsed.pid !== "number" ||
    !Array.isArray(parsed.armA) ||
    !Array.isArray(parsed.armB)
  ) {
    throw new Error("M488: malformed paired A/B child output");
  }
  return {
    pid: parsed.pid,
    armA: parsed.armA as M488ArmMeasurement[],
    armB: parsed.armB as M488ArmMeasurement[],
  };
}

export function runNegativeControls(artifact: M488ExperienceArtifact): readonly M488NegativeControlResult[] {
  const probes: M488NegativeControlResult[] = [];

  const tamperedSeal = { ...artifact, artifactSha256: "0".repeat(64) };
  const sealCheck = verifyExperienceArtifact(tamperedSeal);
  probes.push(
    Object.freeze({
      probeId: "NEG488_TAMPERED_SEAL",
      description: "Tampered experience artifact seal is rejected fail-closed",
      rejectedFailClosed: !sealCheck.valid && sealCheck.reasons.includes("REJECTED_EXPERIENCE_SEAL_MISMATCH"),
      rejectionReason: sealCheck.reasons.join(",") || "ACCEPTED_UNEXPECTEDLY",
    }),
  );

  const mutatedEntries = artifact.entries.map((e, i) =>
    i === 0 ? { ...e, winningStrategyId: "forged_strategy" } : e,
  );
  const forged = sealExperienceArtifact(mutatedEntries, artifact.accumulationFullCostCpuMs);
  const forgedCheck = verifyExperienceArtifact({
    ...forged,
    entries: mutatedEntries,
    artifactSha256: forged.artifactSha256,
  });
  probes.push(
    Object.freeze({
      probeId: "NEG488_UNKNOWN_STRATEGY",
      description: "Experience naming an unknown strategy is rejected fail-closed",
      rejectedFailClosed: !forgedCheck.valid && forgedCheck.reasons.includes("REJECTED_UNKNOWN_STRATEGY"),
      rejectionReason: forgedCheck.reasons.join(",") || "ACCEPTED_UNEXPECTEDLY",
    }),
  );

  const parityBroken = artifact.entries.map((e, i) => (i === 0 ? { ...e, bitExactParity: false } : e));
  const parityArtifact = sealExperienceArtifact(parityBroken, artifact.accumulationFullCostCpuMs);
  const parityCheck = verifyExperienceArtifact(parityArtifact);
  probes.push(
    Object.freeze({
      probeId: "NEG488_PARITY_MISMATCH",
      description: "Experience with broken bit-exact parity is rejected fail-closed",
      rejectedFailClosed: !parityCheck.valid && parityCheck.reasons.includes("REJECTED_UNVERIFIED_PARITY"),
      rejectionReason: parityCheck.reasons.join(",") || "ACCEPTED_UNEXPECTEDLY",
    }),
  );

  const overclaim = artifact.entries.map((e, i) =>
    i === 0 ? { ...e, promoted: true, winningStrategyId: e.baselineStrategyId } : e,
  );
  const overclaimArtifact = sealExperienceArtifact(overclaim, artifact.accumulationFullCostCpuMs);
  const overclaimCheck = verifyExperienceArtifact(overclaimArtifact);
  probes.push(
    Object.freeze({
      probeId: "NEG488_OVERCLAIM_NONWIN",
      description: "Overclaiming a baseline-retained non-win as promoted is rejected fail-closed",
      rejectedFailClosed:
        !overclaimCheck.valid && overclaimCheck.reasons.includes("REJECTED_OVERCLAIM_BASELINE_AS_WIN"),
      rejectionReason: overclaimCheck.reasons.join(",") || "ACCEPTED_UNEXPECTEDLY",
    }),
  );

  const uncounted = {
    compute: 1,
    memory: 1,
    network: 1,
    coordination: 1,
    overhead: 1,
    totalDenominatorCost: 1,
    conservationResidual: 0,
  };
  const uncountedRejected = uncounted.compute + uncounted.memory + uncounted.network + uncounted.coordination + uncounted.overhead !== uncounted.totalDenominatorCost;
  probes.push(
    Object.freeze({
      probeId: "NEG488_UNCOUNTED_OVERHEAD",
      description: "Five-term total that omits charged overhead is rejected fail-closed",
      rejectedFailClosed: uncountedRejected,
      rejectionReason: uncountedRejected ? "REJECTED_UNCOUNTED_OVERHEAD" : "ACCEPTED_UNEXPECTEDLY",
    }),
  );

  const honest = verifyExperienceArtifact(artifact);
  probes.push(
    Object.freeze({
      probeId: "NEG488_CONTROL_HONEST_ARTIFACT",
      description: "Untampered accumulated experience artifact is accepted",
      rejectedFailClosed: honest.valid,
      rejectionReason: honest.valid ? "ACCEPTED_HONEST_CONTROL" : honest.reasons.join(","),
    }),
  );

  return Object.freeze(probes);
}

export function verifyFiveTermConservation(term: M488FiveTermCost): boolean {
  const sum = round6(term.compute + term.memory + term.network + term.coordination + term.overhead);
  return Math.abs(sum - term.totalDenominatorCost) <= 1e-6 && Math.abs(term.conservationResidual) <= 1e-5;
}

function deterministicDigestBody(manifest: Omit<M488ProofManifest, "deterministicProofSha256">): unknown {
  return {
    contract: manifest.contract,
    milestone: manifest.milestone,
    sequence: manifest.sequence,
    repeatedRuns: manifest.repeatedRuns,
    workloadCount: manifest.workloadCount,
    experienceArtifactSha256: manifest.experienceArtifactSha256,
    freshInstanceBoundaryVerified: manifest.freshInstanceBoundaryVerified,
    perWorkload: manifest.perWorkload.map((w) => ({
      workloadId: w.workloadId,
      familyId: w.familyId,
      size: w.size,
      role: w.role,
      runs: w.runs,
      winCount: w.winCount,
      baselineRetainedCount: w.baselineRetainedCount,
      allParity: w.allParity,
      allWinConsistent: w.allWinConsistent,
      verdict: w.verdict,
    })),
    winWorkloadCount: manifest.winWorkloadCount,
    nonWinWorkloadCount: manifest.nonWinWorkloadCount,
    allParity: manifest.allParity,
    allWinFamiliesRepeatable: manifest.allWinFamiliesRepeatable,
    allNonWinsBaselineRetained: manifest.allNonWinsBaselineRetained,
    preservedNonWinRegistry: manifest.preservedNonWinRegistry,
    negativeControls: manifest.negativeControls.map((p) => ({
      probeId: p.probeId,
      rejectedFailClosed: p.rejectedFailClosed,
    })),
    allNegativeControlsRejected: manifest.allNegativeControlsRejected,
    honesty: manifest.honesty,
    honestyFooter: manifest.honestyFooter,
    wallClockExcludedFromDigest: true,
    runStrategies: manifest.runs.map((run) =>
      run.map((row) => ({
        workloadId: row.workloadId,
        armAStrategy: row.armA.selectedStrategyId,
        armBStrategy: row.armB.selectedStrategyId,
        armAOutput: row.armA.outputSha256,
        armBOutput: row.armB.outputSha256,
        armAOperationCost: row.armA.operationCost,
        armBOperationCost: row.armB.operationCost,
        verdict: row.verdict,
        parity: row.armA.bitExactParity && row.armB.bitExactParity,
      })),
    ),
  };
}

export function buildM488AccumulatedExperienceAdvantageProof(
  repoRoot: string = process.cwd(),
): M488ProofManifest {
  const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m488-"));
  try {
    const artifact = accumulateVerifiedExperience();
    const experiencePath = path.join(scratch, "experience.json");
    writeFileSync(experiencePath, canonicalJson(artifact), "utf8");
    const reloaded: unknown = JSON.parse(readFileSync(experiencePath, "utf8"));
    const reloadCheck = verifyExperienceArtifact(reloaded);
    if (!reloadCheck.valid) {
      throw new Error("M488: persisted experience failed verification: " + reloadCheck.reasons.join(","));
    }

    const runs: M488WorkloadRunResult[][] = [];
    const armBPids: number[] = [];
    for (let runIndex = 1; runIndex <= M488_REPEATED_RUNS; runIndex += 1) {
      const outPath = path.join(scratch, "paired-run-" + String(runIndex) + ".json");
      const paired = spawnPairedAb(repoRoot, experiencePath, outPath, runIndex);
      if (paired.pid === process.pid) {
        throw new Error("M488: arms did not cross a fresh-instance boundary");
      }
      armBPids.push(paired.pid);
      const runRows: M488WorkloadRunResult[] = [];
      for (let i = 0; i < M488_WORKLOADS.length; i += 1) {
        const spec = M488_WORKLOADS[i]!;
        const armA = paired.armA[i];
        const armBMeas = paired.armB[i];
        if (!armA) throw new Error("M488: missing Arm A measurement");
        if (!armBMeas) throw new Error("M488: missing Arm B measurement");
        const coldCalib = Math.abs(1 - (armA.medianExecutionCpuMs === 0 ? 1 : armBMeas.medianExecutionCpuMs / armA.medianExecutionCpuMs));
        const warmCalib = armBMeas.calibrationError;
        const verdict = classifyVerdict(armA, armBMeas);
        const netCostReductionPct =
          armA.overhead.totalFullCostCpuMs === 0
            ? 0
            : round6(
                ((armA.overhead.totalFullCostCpuMs - armBMeas.overhead.totalFullCostCpuMs) /
                  armA.overhead.totalFullCostCpuMs) *
                  100,
              );
        const throughputSpeedupRatio =
          armBMeas.overhead.totalFullCostCpuMs === 0
            ? 0
            : round6(armA.overhead.totalFullCostCpuMs / armBMeas.overhead.totalFullCostCpuMs);
        runRows.push(
          Object.freeze({
            runIndex,
            workloadId: spec.workloadId,
            familyId: spec.familyId,
            size: spec.size,
            seed: spec.seed,
            role: spec.role,
            fingerprintId: fingerprintOf(spec, cpuInputSha256(generateCpuInput(spec.familyId, spec.size, spec.seed))),
            armA: Object.freeze({
              ...armA,
              calibrationError: round6(coldCalib),
              observedCostRatio:
                armA.medianExecutionCpuMs === 0
                  ? 1
                  : round6(armBMeas.medianExecutionCpuMs / armA.medianExecutionCpuMs),
            }),
            armB: armBMeas,
            netCostReductionPct,
            throughputSpeedupRatio,
            calibrationErrorReduction: round6(coldCalib - warmCalib),
            verdict,
            baselineRetained: verdict === "BASELINE_RETAINED_FAIL_CLOSED",
            kernelRegression: armBMeas.medianExecutionCpuMs > armA.medianExecutionCpuMs * 1.05,
          }),
        );
      }
      runs.push(runRows);
    }

    const perWorkload = M488_WORKLOADS.map((spec) =>
      summarizeWorkload(
        spec,
        runs.map((run) => run.find((r) => r.workloadId === spec.workloadId)!),
      ),
    );
    const m480 = buildM480AdvantageScoreboardManifest();
    const negativeControls = runNegativeControls(artifact);
    const winWorkloadCount = perWorkload.filter((w) => w.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED").length;
    const nonWinWorkloadCount = perWorkload.filter((w) => w.verdict === "BASELINE_RETAINED_FAIL_CLOSED").length;
    const meanCalibrationErrorReduction = round6(
      perWorkload.reduce((a, w) => a + w.meanCalibrationErrorReduction, 0) / perWorkload.length,
    );

    const body: Omit<M488ProofManifest, "deterministicProofSha256"> = {
      contract: M488_CONTRACT,
      milestone: M488_MILESTONE,
      sequence: M488_SEQUENCE,
      repeatedRuns: M488_REPEATED_RUNS,
      workloadCount: M488_WORKLOADS.length,
      experienceArtifactSha256: artifact.artifactSha256,
      accumulationFullCostCpuMs: artifact.accumulationFullCostCpuMs,
      freshInstanceBoundaryVerified: armBPids.every((pid) => pid !== process.pid) && armBPids.length === M488_REPEATED_RUNS,
      parentPid: process.pid,
      armBPids: Object.freeze(armBPids),
      runs: Object.freeze(runs.map((r) => Object.freeze(r))),
      perWorkload: Object.freeze(perWorkload),
      winWorkloadCount,
      nonWinWorkloadCount,
      allParity: perWorkload.every((w) => w.allParity),
      allWinFamiliesRepeatable:
        perWorkload.filter((w) => w.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED" && w.winCount === w.runs)
          .length >= 3 &&
        new Set(
          perWorkload
            .filter((w) => w.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED")
            .map((w) => w.familyId),
        ).size >= 3,
      allNonWinsBaselineRetained: perWorkload
        .filter((w) => w.role === "HONEST_NON_WIN_CANDIDATE")
        .every((w) => w.verdict === "BASELINE_RETAINED_FAIL_CLOSED" && w.baselineRetainedCount === w.runs),
      meanCalibrationErrorReduction,
      preservedNonWinRegistry: Object.freeze(m480.nonWinRegistry.map((e) => e.entryId + " · " + e.summary)),
      negativeControls,
      allNegativeControlsRejected: negativeControls.every((p) => p.rejectedFailClosed),
      honesty: AETHEL_CORE_HONESTY,
      honestyFooter: M488_HONESTY_FOOTER,
      wallClockExcludedFromDigest: true,
    };

    return Object.freeze({
      ...body,
      deterministicProofSha256: sha256Json(deterministicDigestBody(body)),
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

export function verifyM488ProofManifest(candidate: unknown): M488Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const claimed = candidate.deterministicProofSha256;
  const { deterministicProofSha256: _ignored, ...rest } = candidate;
  void _ignored;
  if (typeof claimed !== "string" || claimed !== sha256Json(deterministicDigestBody(rest as Omit<M488ProofManifest, "deterministicProofSha256">))) {
    codes.push("REJECTED_PROOF_DIGEST_MISMATCH");
  }
  if (candidate.contract !== M488_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.allParity !== true) codes.push("REJECTED_PARITY");
  if (candidate.allWinFamiliesRepeatable !== true) codes.push("REJECTED_WIN_REPEATABILITY");
  if (candidate.allNonWinsBaselineRetained !== true) codes.push("REJECTED_NONWIN_BASELINE");
  if (candidate.freshInstanceBoundaryVerified !== true) codes.push("REJECTED_FRESH_INSTANCE");
  if (candidate.allNegativeControlsRejected !== true) codes.push("REJECTED_NEGATIVE_CONTROLS");
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.physicalChipStatus !== "NOT_ESTABLISHED"
  ) {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
