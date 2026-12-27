/**
 * M489: Portable Accumulated-Experience Evaluation Product.
 *
 * Turns the M488 CPU_LIVE A/B algorithm into a standalone evaluator surface:
 * an outside evaluator supplies a validated workload, Arm A runs a cold start
 * with zero accumulated experience, Arm B reloads a sealed experience artifact
 * across a fresh-instance or stateless fresh-evaluator boundary, and the
 * product emits a SHA-256 verifiable receipt with full cost accounting and
 * honest non-win disclosure.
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
import { CPU_FAMILY_IDS, type CpuFamilyId } from "../execution-protocol/contract";
import type { WorkloadInput } from "../aethel-v1/workloads";
import { sha256Int32 } from "../autonomous-optimization-proof/contract";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "./m468-core-protocol";

export const M489_CONTRACT = "aethel.aethel-asset.m489-portable-experience-eval/1" as const;
export const M489_MILESTONE = "M489" as const;
export const M489_SEQUENCE =
  "M489 Portable Accumulated-Experience Evaluation Product (CPU_LIVE A/B)" as const;
export const M489_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains 'needs real board'." as const;
export const M489_RECEIPT_SCHEMA = "m489-portable-experience-eval-receipt-v1" as const;
export const M489_INTAKE_SCHEMA = "m489-portable-workload-intake-v1" as const;

export const M489_MAX_WORKLOADS = 8 as const;
export const M489_MAX_JSON_BYTES = 32768 as const;
export const M489_MIN_REPEATS = 3 as const;
export const M489_MAX_REPEATS = 7 as const;
export const M489_DEFAULT_REPEATS = 5 as const;
export const M489_HTTP_REPEATS = 3 as const;
export const M489_PROMOTION_MARGIN = 0.08 as const;
export const M489_MIN_ABSOLUTE_KERNEL_SAVINGS_MS = 0.5 as const;
export const M489_MAX_SEED = 1_000_000_000 as const;

export const AETHEL_ASSET_NEW_FILES_M489: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m489-portable-experience-eval.ts",
  "src/lib/aethel-asset/m489-experience-evaluation-api.ts",
  "src/app/api/v1/orchestrator/experience-evaluation/route.ts",
  "src/app/eval/page.tsx",
  "src/components/aethel-asset/PortableExperienceEvalStudio.tsx",
  "scripts/eval-m489-portable-experience.ts",
  "scripts/m489-fresh-instance.ts",
  "scripts/check-m489-portable-experience-eval.ts",
  ".github/workflows/ci.yml",
]);

export type M489WorkloadRole = "EXPERIENCE_WIN_CANDIDATE" | "HONEST_NON_WIN_CANDIDATE";
export type M489Verdict =
  | "EXPERIENCE_ADVANTAGE_VERIFIED"
  | "BASELINE_RETAINED_FAIL_CLOSED"
  | "PARITY_BLOCKED_FAIL_CLOSED";
export type M489BoundaryMode =
  | "FRESH_PROCESS_COLD_RESTART"
  | "STATELESS_FRESH_EVALUATOR_BOUNDARY";
export type M489PresetId = "portable-pack" | "m488-pack" | "ood-nonwin-pack" | "custom-win-probe";

export interface M489FamilyBound {
  readonly familyId: CpuFamilyId;
  readonly minSize: number;
  readonly maxSize: number;
}

export const M489_FAMILY_BOUNDS: readonly M489FamilyBound[] = Object.freeze([
  Object.freeze({ familyId: "int-sort" as const, minSize: 64, maxSize: 8192 }),
  Object.freeze({ familyId: "int-matmul" as const, minSize: 16, maxSize: 224 }),
  Object.freeze({ familyId: "int-gram" as const, minSize: 16, maxSize: 224 }),
  Object.freeze({ familyId: "modp-convolution" as const, minSize: 32, maxSize: 1024 }),
  Object.freeze({ familyId: "modp-poly-square" as const, minSize: 32, maxSize: 1024 }),
]);

export interface M489WorkloadSpec {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly role: M489WorkloadRole;
  readonly label: string;
}

export interface M489ValidatedIntake {
  readonly schemaVersion: typeof M489_INTAKE_SCHEMA;
  readonly presetId: M489PresetId | null;
  readonly workloads: readonly M489WorkloadSpec[];
  readonly measuredRepeats: number;
}

export const M489_PORTABLE_PACK: readonly M489WorkloadSpec[] = Object.freeze([
  Object.freeze({
    workloadId: "m489-int-sort-custom",
    familyId: "int-sort" as const,
    size: 8192,
    seed: 48911,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Custom integer sort n=4096 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-int-matmul-custom",
    familyId: "int-matmul" as const,
    size: 160,
    seed: 48912,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Custom integer matmul n=160 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-int-gram-custom",
    familyId: "int-gram" as const,
    size: 160,
    seed: 48913,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Custom integer Gram n=160 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-modp-convolution-custom",
    familyId: "modp-convolution" as const,
    size: 768,
    seed: 48914,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Custom modular convolution n=768 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-int-matmul-ood-nonwin",
    familyId: "int-matmul" as const,
    size: 40,
    seed: 48999,
    role: "HONEST_NON_WIN_CANDIDATE" as const,
    label: "OOD integer matmul n=40 with no accumulated fingerprint (CPU_LIVE)",
  }),
]);

export const M489_M488_PACK: readonly M489WorkloadSpec[] = Object.freeze([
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
  Object.freeze({
    workloadId: "m488-int-matmul-ood-nonwin",
    familyId: "int-matmul" as const,
    size: 48,
    seed: 49901,
    role: "HONEST_NON_WIN_CANDIDATE" as const,
    label: "Integer matmul OOD holdout with no accumulated fingerprint (CPU_LIVE)",
  }),
]);

export const M489_OOD_PACK: readonly M489WorkloadSpec[] = Object.freeze([
  Object.freeze({
    workloadId: "m489-ood-matmul",
    familyId: "int-matmul" as const,
    size: 32,
    seed: 49001,
    role: "HONEST_NON_WIN_CANDIDATE" as const,
    label: "OOD matmul n=32 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-ood-sort",
    familyId: "int-sort" as const,
    size: 96,
    seed: 49002,
    role: "HONEST_NON_WIN_CANDIDATE" as const,
    label: "OOD sort n=96 (CPU_LIVE)",
  }),
]);

export const M489_CUSTOM_WIN_PROBE: readonly M489WorkloadSpec[] = Object.freeze([
  Object.freeze({
    workloadId: "m489-custom-convolution-win-probe",
    familyId: "modp-convolution" as const,
    size: 768,
    seed: 48934,
    role: "EXPERIENCE_WIN_CANDIDATE" as const,
    label: "Outside-evaluator custom convolution n=768 seed=48934 (CPU_LIVE)",
  }),
  Object.freeze({
    workloadId: "m489-custom-ood-nonwin-probe",
    familyId: "int-matmul" as const,
    size: 36,
    seed: 48922,
    role: "HONEST_NON_WIN_CANDIDATE" as const,
    label: "Outside-evaluator OOD matmul n=36 (CPU_LIVE)",
  }),
]);

export const M489_PRESETS: Readonly<Record<M489PresetId, readonly M489WorkloadSpec[]>> = Object.freeze({
  "portable-pack": M489_PORTABLE_PACK,
  "m488-pack": M489_M488_PACK,
  "ood-nonwin-pack": M489_OOD_PACK,
  "custom-win-probe": M489_CUSTOM_WIN_PROBE,
});

export interface M489FiveTermCost {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalDenominatorCost: number;
  readonly conservationResidual: number;
}

export interface M489OverheadBreakdown {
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

export interface M489ArmMeasurement {
  readonly arm: "A_COLD_START" | "B_PERSISTED_EXPERIENCE";
  readonly selectedStrategyId: string;
  readonly predictedCostRatio: number;
  readonly observedCostRatio: number;
  readonly calibrationError: number;
  readonly medianExecutionCpuMs: number;
  readonly operationCost: number;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly bitExactParity: boolean;
  readonly overhead: M489OverheadBreakdown;
  readonly fiveTerm: M489FiveTermCost;
  readonly instancePid: number;
  readonly experienceLoadedFromSeal: boolean;
}

export interface M489CostAccounting {
  readonly baselineExecutionCpuMs: number;
  readonly candidateExecutionCpuMs: number;
  readonly fingerprintCpuMs: number;
  readonly lookupCpuMs: number;
  readonly selectionCpuMs: number;
  readonly reloadCpuMs: number;
  readonly verificationCpuMs: number;
  readonly coordinationCpuMs: number;
  readonly armAFullCostCpuMs: number;
  readonly armBFullCostCpuMs: number;
  readonly netCostDeltaCpuMs: number;
  readonly netCostReductionPct: number;
  readonly speedupRatio: number;
  readonly calibrationErrorDelta: number;
  readonly fiveTermArmA: M489FiveTermCost;
  readonly fiveTermArmB: M489FiveTermCost;
}

export interface M489WorkloadResult {
  readonly workloadId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly role: M489WorkloadRole;
  readonly fingerprintId: string;
  readonly fingerprintMatched: boolean;
  readonly armA: M489ArmMeasurement;
  readonly armB: M489ArmMeasurement;
  readonly costAccounting: M489CostAccounting;
  readonly verdict: M489Verdict;
  readonly baselineRetained: boolean;
  readonly nonWinReason: string | null;
}

export interface M489ExperienceEntry {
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
  readonly observedCostRatio: number;
  readonly outputSha256: string;
  readonly bitExactParity: boolean;
  readonly promoted: boolean;
}

export interface M489ExperienceArtifact {
  readonly contract: typeof M489_CONTRACT;
  readonly milestone: typeof M489_MILESTONE;
  readonly entries: readonly M489ExperienceEntry[];
  readonly accumulationFullCostCpuMs: number;
  readonly artifactSha256: string;
}

export interface M489ReceiptHonesty {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
  readonly autoMergeAllowed: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
}

export const M489_RECEIPT_HONESTY: M489ReceiptHonesty = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconMode: "SIMULATION_ONLY" as const,
  fourDScpStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  canOverrideCpuGate: false as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  billingWritesEnabled: false as const,
  autoBillingAllowed: false as const,
  autoMergeAllowed: false as const,
  acquisitionGateLocked: true as const,
  acquisitionGateLabel: "LOCKED (0 of 5)" as const,
  physicalBoardStatus: "needs real board" as const,
});

export interface M489EvaluationReceipt {
  readonly schemaVersion: typeof M489_RECEIPT_SCHEMA;
  readonly contract: typeof M489_CONTRACT;
  readonly milestone: typeof M489_MILESTONE;
  readonly sequence: typeof M489_SEQUENCE;
  readonly intake: M489ValidatedIntake;
  readonly intakeSha256: string;
  readonly experienceArtifact: M489ExperienceArtifact;
  readonly experienceArtifactSha256: string;
  readonly boundaryMode: M489BoundaryMode;
  readonly boundaryVerified: boolean;
  readonly parentPid: number;
  readonly evaluatorPid: number;
  readonly results: readonly M489WorkloadResult[];
  readonly winCount: number;
  readonly nonWinCount: number;
  readonly allParity: boolean;
  readonly allNonWinsBaselineRetained: boolean;
  readonly nonWinRegistry: readonly string[];
  readonly honesty: M489ReceiptHonesty;
  readonly honestyFooter: typeof M489_HONESTY_FOOTER;
  readonly coreHonesty: AethelCoreHonestyBoundary;
  readonly wallClockExcludedFromDigest: true;
  readonly receiptSha256: string;
}

export interface M489Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M489IntakeRejection {
  readonly ok: false;
  readonly errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED";
  readonly reasons: readonly string[];
}

interface MeasuredKernel {
  readonly strategyId: string;
  readonly medianCpuMs: number;
  readonly operationCost: number;
  readonly output: Int32Array;
  readonly outputSha256: string;
}

const WORKLOAD_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const PRESET_IDS: readonly M489PresetId[] = Object.freeze([
  "portable-pack",
  "m488-pack",
  "ood-nonwin-pack",
  "custom-win-probe",
]);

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
  if (xs.length === 0) throw new Error("M489: median of empty sample");
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const raw = sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return round6(raw);
}

function cpuMsSince(c0: NodeJS.CpuUsage): number {
  const c1 = process.cpuUsage(c0);
  return round6((c1.user + c1.system) / 1000);
}

function fiveTermFromOverhead(o: M489OverheadBreakdown): M489FiveTermCost {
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

export function verifyFiveTermConservation(term: M489FiveTermCost): boolean {
  const sum = round6(term.compute + term.memory + term.network + term.coordination + term.overhead);
  return Math.abs(sum - term.totalDenominatorCost) <= 1e-6 && Math.abs(term.conservationResidual) <= 1e-5;
}

function familyBound(familyId: CpuFamilyId): M489FamilyBound {
  const found = M489_FAMILY_BOUNDS.find((b) => b.familyId === familyId);
  if (!found) throw new Error("M489: missing bound for " + familyId);
  return found;
}

function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (CPU_FAMILY_IDS as readonly string[]).includes(value);
}

function isWorkloadRole(value: unknown): value is M489WorkloadRole {
  return value === "EXPERIENCE_WIN_CANDIDATE" || value === "HONEST_NON_WIN_CANDIDATE";
}

function isPresetId(value: unknown): value is M489PresetId {
  return typeof value === "string" && (PRESET_IDS as readonly string[]).includes(value);
}

function fingerprintOf(spec: M489WorkloadSpec, inputSha256: string): string {
  return sha256Hex(
    ["m489-fingerprint", spec.familyId, String(spec.size), String(spec.seed), inputSha256].join("|"),
  );
}

function baselineStrategyId(familyId: CpuFamilyId): string {
  const found = CPU_STRATEGIES[familyId].find((s) => s.kind === "baseline_scalar");
  if (!found) throw new Error("M489: missing baseline for " + familyId);
  return found.strategyId;
}

function warmJitTiny(): void {
  for (const familyId of CPU_FAMILY_IDS) {
    const size = familyId === "int-sort" ? 256 : 24;
    const input = generateCpuInput(familyId, size, 7);
    for (const strategy of CPU_STRATEGIES[familyId]) strategy.run(input);
    independentCpuOracle(familyId, input);
    const inputSha256 = cpuInputSha256(input);
    fingerprintOf(
      {
        workloadId: "warmup",
        familyId,
        size,
        seed: 7,
        role: "EXPERIENCE_WIN_CANDIDATE",
        label: "warmup",
      },
      inputSha256,
    );
  }
  sha256Json({ warmup: true });
}

function runKernelOnce(familyId: CpuFamilyId, strategyId: string, input: WorkloadInput): MeasuredKernel {
  const spec = cpuStrategy(familyId, strategyId);
  if (!spec) throw new Error("M489: unknown strategy " + strategyId);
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
  if (!last) throw new Error("M489: no kernel sample");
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

function chargedOverhead(o: M489OverheadBreakdown): number {
  return round6(
    o.inputGenerationCpuMs +
      o.fingerprintCpuMs +
      o.experienceReloadCpuMs +
      o.lookupCpuMs +
      o.selectionCpuMs +
      o.executionCpuMs +
      o.verificationCpuMs +
      o.coordinationCpuMs,
  );
}

export function validateWorkloadSpec(candidate: unknown, index: number): {
  readonly spec: M489WorkloadSpec | null;
  readonly reasons: readonly string[];
} {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { spec: null, reasons: ["workload[" + String(index) + "] is not an object"] };
  }
  const allowed = new Set(["workloadId", "familyId", "size", "seed", "role", "label"]);
  for (const key of Object.keys(candidate)) {
    if (!allowed.has(key)) reasons.push("workload[" + String(index) + "] unknown field " + key);
  }
  const workloadId = candidate.workloadId;
  if (typeof workloadId !== "string" || !WORKLOAD_ID_RE.test(workloadId)) {
    reasons.push("workload[" + String(index) + "] workloadId must match " + String(WORKLOAD_ID_RE));
  }
  if (!isCpuFamilyId(candidate.familyId)) {
    reasons.push("workload[" + String(index) + "] familyId is not a supported CPU_LIVE family");
  }
  const size = candidate.size;
  if (typeof size !== "number" || !Number.isInteger(size)) {
    reasons.push("workload[" + String(index) + "] size must be an integer");
  } else if (isCpuFamilyId(candidate.familyId)) {
    const bound = familyBound(candidate.familyId);
    if (size < bound.minSize || size > bound.maxSize) {
      reasons.push(
        "workload[" +
          String(index) +
          "] size " +
          String(size) +
          " outside [" +
          String(bound.minSize) +
          "," +
          String(bound.maxSize) +
          "] for " +
          candidate.familyId,
      );
    }
  }
  const seed = candidate.seed;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1 || seed > M489_MAX_SEED) {
    reasons.push("workload[" + String(index) + "] seed must be an integer in [1," + String(M489_MAX_SEED) + "]");
  }
  if (!isWorkloadRole(candidate.role)) {
    reasons.push("workload[" + String(index) + "] role must be EXPERIENCE_WIN_CANDIDATE or HONEST_NON_WIN_CANDIDATE");
  }
  if (candidate.label !== undefined && (typeof candidate.label !== "string" || candidate.label.length > 160)) {
    reasons.push("workload[" + String(index) + "] label must be a string of at most 160 characters");
  }
  if (reasons.length > 0) return { spec: null, reasons };
  const familyId = candidate.familyId as CpuFamilyId;
  const role = candidate.role as M489WorkloadRole;
  return {
    spec: Object.freeze({
      workloadId: workloadId as string,
      familyId,
      size: size as number,
      seed: seed as number,
      role,
      label:
        typeof candidate.label === "string" && candidate.label.length > 0
          ? candidate.label
          : familyId + " n=" + String(size) + " seed=" + String(seed),
    }),
    reasons: [],
  };
}

export function validateWorkloadIntake(
  candidate: unknown,
  defaultRepeats: number = M489_DEFAULT_REPEATS,
): M489ValidatedIntake | M489IntakeRejection {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { ok: false, errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED", reasons: ["intake is not an object"] };
  }
  const allowed = new Set(["schemaVersion", "presetId", "workloads", "measuredRepeats"]);
  for (const key of Object.keys(candidate)) {
    if (!allowed.has(key)) reasons.push("unknown intake field " + key);
  }
  if (candidate.schemaVersion !== undefined && candidate.schemaVersion !== M489_INTAKE_SCHEMA) {
    reasons.push("schemaVersion mismatch");
  }
  let measuredRepeats = defaultRepeats;
  if (candidate.measuredRepeats !== undefined) {
    if (
      typeof candidate.measuredRepeats !== "number" ||
      !Number.isInteger(candidate.measuredRepeats) ||
      candidate.measuredRepeats < M489_MIN_REPEATS ||
      candidate.measuredRepeats > M489_MAX_REPEATS
    ) {
      reasons.push("measuredRepeats must be an integer in [" + String(M489_MIN_REPEATS) + "," + String(M489_MAX_REPEATS) + "]");
    } else {
      measuredRepeats = candidate.measuredRepeats;
    }
  }
  let presetId: M489PresetId | null = null;
  let workloads: M489WorkloadSpec[] = [];
  if (candidate.presetId !== undefined && candidate.presetId !== null) {
    if (!isPresetId(candidate.presetId)) {
      reasons.push("unknown presetId");
    } else {
      presetId = candidate.presetId;
      workloads = [...M489_PRESETS[presetId]];
    }
  }
  if (candidate.workloads !== undefined) {
    if (!Array.isArray(candidate.workloads)) {
      reasons.push("workloads must be an array");
    } else {
      if (candidate.workloads.length === 0) reasons.push("workloads must not be empty");
      if (candidate.workloads.length > M489_MAX_WORKLOADS) {
        reasons.push("workloads exceed max of " + String(M489_MAX_WORKLOADS));
      }
      const parsed: M489WorkloadSpec[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < candidate.workloads.length; i += 1) {
        const checked = validateWorkloadSpec(candidate.workloads[i], i);
        reasons.push(...checked.reasons);
        if (checked.spec) {
          if (seen.has(checked.spec.workloadId)) reasons.push("duplicate workloadId " + checked.spec.workloadId);
          seen.add(checked.spec.workloadId);
          parsed.push(checked.spec);
        }
      }
      if (parsed.length > 0) {
        workloads = parsed;
        presetId = null;
      }
    }
  }
  if (workloads.length === 0) reasons.push("supply presetId or workloads");
  if (workloads.length > M489_MAX_WORKLOADS) reasons.push("workloads exceed max of " + String(M489_MAX_WORKLOADS));
  if (reasons.length > 0) {
    return { ok: false, errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED", reasons };
  }
  return Object.freeze({
    schemaVersion: M489_INTAKE_SCHEMA,
    presetId,
    workloads: Object.freeze(workloads),
    measuredRepeats,
  });
}

export function isIntakeRejection(value: M489ValidatedIntake | M489IntakeRejection): value is M489IntakeRejection {
  return "ok" in value && value.ok === false;
}

export function sealExperienceArtifact(
  entries: readonly M489ExperienceEntry[],
  accumulationFullCostCpuMs: number,
): M489ExperienceArtifact {
  const body = {
    contract: M489_CONTRACT,
    milestone: M489_MILESTONE,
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
  readonly artifact: M489ExperienceArtifact | null;
} {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { valid: false, reasons: ["REJECTED_MALFORMED_EXPERIENCE"], artifact: null };
  if (candidate.contract !== M489_CONTRACT) reasons.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.milestone !== M489_MILESTONE) reasons.push("REJECTED_MILESTONE_MISMATCH");
  if (!Array.isArray(candidate.entries)) reasons.push("REJECTED_ENTRY_COUNT");
  if (Array.isArray(candidate.entries) && candidate.entries.length > M489_MAX_WORKLOADS) {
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
      if (!isCpuFamilyId(entry.familyId) || !cpuStrategy(entry.familyId, entry.winningStrategyId)) {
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
    artifact: reasons.length === 0 ? (candidate as unknown as M489ExperienceArtifact) : null,
  };
}

export function accumulateVerifiedExperience(
  workloads: readonly M489WorkloadSpec[],
  measuredRepeats: number,
): M489ExperienceArtifact {
  const cAccum = process.cpuUsage();
  const entries: M489ExperienceEntry[] = [];
  warmJitTiny();
  for (const spec of workloads) {
    if (spec.role !== "EXPERIENCE_WIN_CANDIDATE") continue;
    const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
    const inputSha256 = cpuInputSha256(input);
    const baselineId = baselineStrategyId(spec.familyId);
    let best: MeasuredKernel | null = null;
    let baseline: MeasuredKernel | null = null;
    for (const strategy of CPU_STRATEGIES[spec.familyId]) {
      const measured = measureStrategy(spec.familyId, strategy.strategyId, input, measuredRepeats);
      const verified = verifyOutput(spec.familyId, input, measured.output);
      if (!verified.bitExact) {
        throw new Error("M489: accumulation parity failure " + spec.workloadId + " " + strategy.strategyId);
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
    if (!best || !baseline) throw new Error("M489: accumulation missing measurements");
    const promoted =
      best.strategyId !== baselineId &&
      best.medianCpuMs <= baseline.medianCpuMs * (1 - M489_PROMOTION_MARGIN) &&
      baseline.medianCpuMs - best.medianCpuMs >= M489_MIN_ABSOLUTE_KERNEL_SAVINGS_MS;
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
        observedCostRatio: baseline.medianCpuMs === 0 ? 1 : round6(winner.medianCpuMs / baseline.medianCpuMs),
        outputSha256: winner.outputSha256,
        bitExactParity: true,
        promoted,
      }),
    );
  }
  return sealExperienceArtifact(entries, cpuMsSince(cAccum));
}

function measureArmA(spec: M489WorkloadSpec, measuredRepeats: number): M489ArmMeasurement {
  const cGen = process.cpuUsage();
  const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
  const inputGenerationCpuMs = cpuMsSince(cGen);
  const baselineId = baselineStrategyId(spec.familyId);
  const executed = measureStrategy(spec.familyId, baselineId, input, measuredRepeats);
  const verified = verifyOutput(spec.familyId, input, executed.output);
  const coordinationCpuMs = coordinationCost({ spec, arm: "A", output: executed.outputSha256 });
  const totalFullCostCpuMs = round6(
    inputGenerationCpuMs + executed.medianCpuMs + verified.verificationCpuMs + coordinationCpuMs,
  );
  const overhead: M489OverheadBreakdown = Object.freeze({
    inputGenerationCpuMs,
    fingerprintCpuMs: 0,
    experienceReloadCpuMs: 0,
    lookupCpuMs: 0,
    selectionCpuMs: 0,
    executionCpuMs: executed.medianCpuMs,
    verificationCpuMs: verified.verificationCpuMs,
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
    instancePid: process.pid,
    experienceLoadedFromSeal: false,
  });
}

export function runArmBFromSealedExperience(
  sealedJson: string,
  workloads: readonly M489WorkloadSpec[],
  measuredRepeats: number,
  armABaselines: readonly M489ArmMeasurement[],
): readonly M489ArmMeasurement[] {
  warmJitTiny();
  const cReload = process.cpuUsage();
  const parsed: unknown = JSON.parse(sealedJson);
  const experienceReloadCpuMs = cpuMsSince(cReload);
  const verifiedArtifact = verifyExperienceArtifact(parsed);
  if (!verifiedArtifact.valid || !verifiedArtifact.artifact) {
    throw new Error("M489: Arm B rejected experience: " + verifiedArtifact.reasons.join(","));
  }
  const artifact = verifiedArtifact.artifact;
  const byFingerprint = new Map(artifact.entries.map((e) => [e.fingerprintId, e]));
  const measurements: M489ArmMeasurement[] = [];
  const reloadShare = workloads.length === 0 ? 0 : round6(experienceReloadCpuMs / workloads.length);

  for (let i = 0; i < workloads.length; i += 1) {
    const spec = workloads[i]!;
    const cGen = process.cpuUsage();
    const input = generateCpuInput(spec.familyId, spec.size, spec.seed);
    const inputGenerationCpuMs = cpuMsSince(cGen);

    const cFp = process.cpuUsage();
    const inputSha256 = cpuInputSha256(input);
    const fingerprintId = fingerprintOf(spec, inputSha256);
    const fingerprintCpuMs = cpuMsSince(cFp);

    const cLookup = process.cpuUsage();
    const prior = spec.role === "HONEST_NON_WIN_CANDIDATE" ? null : (byFingerprint.get(fingerprintId) ?? null);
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

    const executed = measureStrategy(spec.familyId, selected, input, measuredRepeats);
    const verified = verifyOutput(spec.familyId, input, executed.output);
    let finalExecuted = executed;
    let finalVerified = verified;
    let finalSelected = selected;
    const pairedBaseline = armABaselines[i];
    const candidateCoordinationCpuMs = coordinationCost({
      spec,
      arm: "B-candidate",
      output: executed.outputSha256,
      fingerprintId,
    });
    const candidateFullCostCpuMs = round6(
      inputGenerationCpuMs +
        fingerprintCpuMs +
        reloadShare +
        lookupCpuMs +
        selectionCpuMs +
        executed.medianCpuMs +
        verified.verificationCpuMs +
        candidateCoordinationCpuMs,
    );
    if (
      !verified.bitExact ||
      (selected !== baselineId &&
        pairedBaseline !== undefined &&
        (executed.medianCpuMs >= pairedBaseline.medianExecutionCpuMs ||
          candidateFullCostCpuMs >= pairedBaseline.overhead.totalFullCostCpuMs))
    ) {
      finalSelected = baselineId;
      finalExecuted = measureStrategy(spec.familyId, baselineId, input, measuredRepeats);
      finalVerified = verifyOutput(spec.familyId, input, finalExecuted.output);
      predictedCostRatio = 1;
    }

    const observedCostRatio =
      prior && prior.baselineMedianCpuMs > 0
        ? round6(finalExecuted.medianCpuMs / prior.baselineMedianCpuMs)
        : 1;
    const coordinationCpuMs = round6(
      candidateCoordinationCpuMs +
        coordinationCost({
          spec,
          arm: "B",
          output: finalExecuted.outputSha256,
          fingerprintId,
        }),
    );
    const overhead: M489OverheadBreakdown = Object.freeze({
      inputGenerationCpuMs,
      fingerprintCpuMs,
      experienceReloadCpuMs: reloadShare,
      lookupCpuMs,
      selectionCpuMs,
      executionCpuMs: finalExecuted.medianCpuMs,
      verificationCpuMs: finalVerified.verificationCpuMs,
      coordinationCpuMs,
      totalFullCostCpuMs: round6(
        inputGenerationCpuMs +
          fingerprintCpuMs +
          reloadShare +
          lookupCpuMs +
          selectionCpuMs +
          finalExecuted.medianCpuMs +
          finalVerified.verificationCpuMs +
          coordinationCpuMs,
      ),
    });
    measurements.push(
      Object.freeze({
        arm: "B_PERSISTED_EXPERIENCE" as const,
        selectedStrategyId: finalSelected,
        predictedCostRatio,
        observedCostRatio,
        calibrationError: round6(Math.abs(predictedCostRatio - observedCostRatio)),
        medianExecutionCpuMs: finalExecuted.medianCpuMs,
        operationCost: finalExecuted.operationCost,
        outputSha256: finalExecuted.outputSha256,
        oracleSha256: finalVerified.oracleSha256,
        bitExactParity: finalVerified.bitExact && finalExecuted.outputSha256 === finalVerified.oracleSha256,
        overhead,
        fiveTerm: fiveTermFromOverhead(overhead),
        instancePid: process.pid,
        experienceLoadedFromSeal: true,
      }),
    );
  }
  return Object.freeze(measurements);
}

export function runPairedColdStartAndPersisted(
  sealedJson: string,
  workloads: readonly M489WorkloadSpec[],
  measuredRepeats: number,
): { readonly armA: readonly M489ArmMeasurement[]; readonly armB: readonly M489ArmMeasurement[] } {
  warmJitTiny();
  const armA = Object.freeze(workloads.map((spec) => measureArmA(spec, measuredRepeats)));
  const armB = runArmBFromSealedExperience(sealedJson, workloads, measuredRepeats, armA);
  return Object.freeze({ armA, armB });
}

function classifyVerdict(armA: M489ArmMeasurement, armB: M489ArmMeasurement): M489Verdict {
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

function nonWinReason(
  spec: M489WorkloadSpec,
  fingerprintMatched: boolean,
  armA: M489ArmMeasurement,
  armB: M489ArmMeasurement,
  verdict: M489Verdict,
): string | null {
  if (verdict === "EXPERIENCE_ADVANTAGE_VERIFIED") return null;
  if (verdict === "PARITY_BLOCKED_FAIL_CLOSED") return "PARITY_BLOCKED_FAIL_CLOSED";
  if (spec.role === "HONEST_NON_WIN_CANDIDATE" || !fingerprintMatched) {
    return "NO_MATCHING_ACCUMULATED_FINGERPRINT_BASELINE_RETAINED";
  }
  if (armB.selectedStrategyId === armA.selectedStrategyId) {
    return "EXPERIENCE_DID_NOT_BEAT_BASELINE_AFTER_FULL_COST";
  }
  return "FULL_COST_NOT_STRICTLY_LOWER_BASELINE_RETAINED";
}

function buildCostAccounting(armA: M489ArmMeasurement, armB: M489ArmMeasurement): M489CostAccounting {
  const netCostDeltaCpuMs = round6(armA.overhead.totalFullCostCpuMs - armB.overhead.totalFullCostCpuMs);
  const netCostReductionPct =
    armA.overhead.totalFullCostCpuMs === 0
      ? 0
      : round6((netCostDeltaCpuMs / armA.overhead.totalFullCostCpuMs) * 100);
  const speedupRatio =
    armB.overhead.totalFullCostCpuMs === 0
      ? 0
      : round6(armA.overhead.totalFullCostCpuMs / armB.overhead.totalFullCostCpuMs);
  const coldCalib = Math.abs(
    1 - (armA.medianExecutionCpuMs === 0 ? 1 : armB.medianExecutionCpuMs / armA.medianExecutionCpuMs),
  );
  return Object.freeze({
    baselineExecutionCpuMs: armA.overhead.executionCpuMs,
    candidateExecutionCpuMs: armB.overhead.executionCpuMs,
    fingerprintCpuMs: armB.overhead.fingerprintCpuMs,
    lookupCpuMs: armB.overhead.lookupCpuMs,
    selectionCpuMs: armB.overhead.selectionCpuMs,
    reloadCpuMs: armB.overhead.experienceReloadCpuMs,
    verificationCpuMs: round6(armA.overhead.verificationCpuMs + armB.overhead.verificationCpuMs),
    coordinationCpuMs: round6(armA.overhead.coordinationCpuMs + armB.overhead.coordinationCpuMs),
    armAFullCostCpuMs: armA.overhead.totalFullCostCpuMs,
    armBFullCostCpuMs: armB.overhead.totalFullCostCpuMs,
    netCostDeltaCpuMs,
    netCostReductionPct,
    speedupRatio,
    calibrationErrorDelta: round6(coldCalib - armB.calibrationError),
    fiveTermArmA: armA.fiveTerm,
    fiveTermArmB: armB.fiveTerm,
  });
}

function receiptBody(receipt: Omit<M489EvaluationReceipt, "receiptSha256">): unknown {
  return {
    schemaVersion: receipt.schemaVersion,
    contract: receipt.contract,
    milestone: receipt.milestone,
    sequence: receipt.sequence,
    intake: receipt.intake,
    intakeSha256: receipt.intakeSha256,
    experienceArtifact: receipt.experienceArtifact,
    experienceArtifactSha256: receipt.experienceArtifactSha256,
    boundaryMode: receipt.boundaryMode,
    boundaryVerified: receipt.boundaryVerified,
    parentPid: receipt.parentPid,
    evaluatorPid: receipt.evaluatorPid,
    results: receipt.results,
    winCount: receipt.winCount,
    nonWinCount: receipt.nonWinCount,
    allParity: receipt.allParity,
    allNonWinsBaselineRetained: receipt.allNonWinsBaselineRetained,
    nonWinRegistry: receipt.nonWinRegistry,
    honesty: receipt.honesty,
    honestyFooter: receipt.honestyFooter,
    coreHonesty: receipt.coreHonesty,
    wallClockExcludedFromDigest: receipt.wallClockExcludedFromDigest,
  };
}

export function sealEvaluationReceipt(
  body: Omit<M489EvaluationReceipt, "receiptSha256">,
): M489EvaluationReceipt {
  return Object.freeze({
    ...body,
    receiptSha256: sha256Json(receiptBody(body)),
  });
}

function assembleResults(
  intake: M489ValidatedIntake,
  artifact: M489ExperienceArtifact,
  armA: readonly M489ArmMeasurement[],
  armB: readonly M489ArmMeasurement[],
): readonly M489WorkloadResult[] {
  const fingerprints = new Set(artifact.entries.map((e) => e.fingerprintId));
  const rows: M489WorkloadResult[] = [];
  for (let i = 0; i < intake.workloads.length; i += 1) {
    const spec = intake.workloads[i]!;
    const a = armA[i];
    const b = armB[i];
    if (!a || !b) throw new Error("M489: missing A/B measurement");
    const inputSha256 = cpuInputSha256(generateCpuInput(spec.familyId, spec.size, spec.seed));
    const fingerprintId = fingerprintOf(spec, inputSha256);
    const fingerprintMatched = fingerprints.has(fingerprintId);
    const verdict = classifyVerdict(a, b);
    rows.push(
      Object.freeze({
        workloadId: spec.workloadId,
        familyId: spec.familyId,
        size: spec.size,
        seed: spec.seed,
        role: spec.role,
        fingerprintId,
        fingerprintMatched,
        armA: a,
        armB: b,
        costAccounting: buildCostAccounting(a, b),
        verdict,
        baselineRetained: verdict === "BASELINE_RETAINED_FAIL_CLOSED",
        nonWinReason: nonWinReason(spec, fingerprintMatched, a, b, verdict),
      }),
    );
  }
  return Object.freeze(rows);
}

function buildReceiptFromPaired(
  intake: M489ValidatedIntake,
  artifact: M489ExperienceArtifact,
  paired: { readonly armA: readonly M489ArmMeasurement[]; readonly armB: readonly M489ArmMeasurement[] },
  boundaryMode: M489BoundaryMode,
  parentPid: number,
  evaluatorPid: number,
): M489EvaluationReceipt {
  const results = assembleResults(intake, artifact, paired.armA, paired.armB);
  const winCount = results.filter((r) => r.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED").length;
  const nonWinCount = results.filter((r) => r.verdict !== "EXPERIENCE_ADVANTAGE_VERIFIED").length;
  const nonWinRegistry = results
    .filter((r) => r.verdict !== "EXPERIENCE_ADVANTAGE_VERIFIED")
    .map((r) => r.workloadId + " · " + (r.nonWinReason ?? r.verdict));
  const boundaryVerified =
    boundaryMode === "FRESH_PROCESS_COLD_RESTART" ? evaluatorPid !== parentPid : evaluatorPid === parentPid;
  const body: Omit<M489EvaluationReceipt, "receiptSha256"> = {
    schemaVersion: M489_RECEIPT_SCHEMA,
    contract: M489_CONTRACT,
    milestone: M489_MILESTONE,
    sequence: M489_SEQUENCE,
    intake,
    intakeSha256: sha256Json(intake),
    experienceArtifact: artifact,
    experienceArtifactSha256: artifact.artifactSha256,
    boundaryMode,
    boundaryVerified,
    parentPid,
    evaluatorPid,
    results,
    winCount,
    nonWinCount,
    allParity: results.every((r) => r.armA.bitExactParity && r.armB.bitExactParity),
    allNonWinsBaselineRetained: results
      .filter((r) => r.role === "HONEST_NON_WIN_CANDIDATE")
      .every((r) => r.baselineRetained && r.armB.selectedStrategyId === r.armA.selectedStrategyId),
    nonWinRegistry: Object.freeze(nonWinRegistry),
    honesty: M489_RECEIPT_HONESTY,
    honestyFooter: M489_HONESTY_FOOTER,
    coreHonesty: AETHEL_CORE_HONESTY,
    wallClockExcludedFromDigest: true,
  };
  return sealEvaluationReceipt(body);
}

function spawnFreshInstance(
  repoRoot: string,
  experiencePath: string,
  intakePath: string,
  outPath: string,
): {
  readonly pid: number;
  readonly armA: readonly M489ArmMeasurement[];
  readonly armB: readonly M489ArmMeasurement[];
} {
  const script = path.join(repoRoot, "scripts", "m489-fresh-instance.ts");
  const child = spawnSync(
    "npx",
    ["--yes", "tsx@4", "--tsconfig", path.join(repoRoot, "tsconfig.json"), script, experiencePath, intakePath, outPath],
    { cwd: repoRoot, encoding: "utf8", env: process.env },
  );
  if (child.status !== 0) {
    throw new Error(
      "M489: fresh-instance evaluation failed: " +
        (child.stderr || child.stdout || String(child.error) || "unknown error"),
    );
  }
  const parsed: unknown = JSON.parse(readFileSync(outPath, "utf8"));
  if (!isRecord(parsed) || typeof parsed.pid !== "number" || !Array.isArray(parsed.armA) || !Array.isArray(parsed.armB)) {
    throw new Error("M489: malformed fresh-instance output");
  }
  return {
    pid: parsed.pid,
    armA: parsed.armA as M489ArmMeasurement[],
    armB: parsed.armB as M489ArmMeasurement[],
  };
}

export interface M489RunOptions {
  readonly intake: unknown;
  readonly boundaryMode: M489BoundaryMode;
  readonly repoRoot?: string;
  readonly defaultRepeats?: number;
}

export function runM489PortableEvaluation(options: M489RunOptions): M489EvaluationReceipt {
  const intake = validateWorkloadIntake(options.intake, options.defaultRepeats ?? M489_DEFAULT_REPEATS);
  if (isIntakeRejection(intake)) {
    throw new Error("M489: " + intake.errorCode + " " + intake.reasons.join("; "));
  }
  const artifact = accumulateVerifiedExperience(intake.workloads, intake.measuredRepeats);
  const sealedJson = canonicalJson(artifact);
  const parentPid = process.pid;

  if (options.boundaryMode === "FRESH_PROCESS_COLD_RESTART") {
    const repoRoot = options.repoRoot ?? process.cwd();
    const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m489-"));
    try {
      const experiencePath = path.join(scratch, "experience.json");
      const intakePath = path.join(scratch, "intake.json");
      const outPath = path.join(scratch, "paired.json");
      writeFileSync(experiencePath, sealedJson, "utf8");
      writeFileSync(intakePath, canonicalJson(intake), "utf8");
      const paired = spawnFreshInstance(repoRoot, experiencePath, intakePath, outPath);
      if (paired.pid === parentPid) {
        throw new Error("M489: evaluation did not cross a fresh-process boundary");
      }
      return buildReceiptFromPaired(
        intake,
        artifact,
        paired,
        "FRESH_PROCESS_COLD_RESTART",
        parentPid,
        paired.pid,
      );
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  const reloaded = canonicalJson(JSON.parse(sealedJson) as unknown);
  const paired = runPairedColdStartAndPersisted(reloaded, intake.workloads, intake.measuredRepeats);
  return buildReceiptFromPaired(
    intake,
    artifact,
    paired,
    "STATELESS_FRESH_EVALUATOR_BOUNDARY",
    parentPid,
    process.pid,
  );
}

function overheadConserved(o: unknown): boolean {
  if (!isRecord(o)) return false;
  const fields = [
    "inputGenerationCpuMs",
    "fingerprintCpuMs",
    "experienceReloadCpuMs",
    "lookupCpuMs",
    "selectionCpuMs",
    "executionCpuMs",
    "verificationCpuMs",
    "coordinationCpuMs",
    "totalFullCostCpuMs",
  ];
  for (const field of fields) {
    if (typeof o[field] !== "number") return false;
  }
  const charged =
    (o.inputGenerationCpuMs as number) +
    (o.fingerprintCpuMs as number) +
    (o.experienceReloadCpuMs as number) +
    (o.lookupCpuMs as number) +
    (o.selectionCpuMs as number) +
    (o.executionCpuMs as number) +
    (o.verificationCpuMs as number) +
    (o.coordinationCpuMs as number);
  return Math.abs(charged - (o.totalFullCostCpuMs as number)) <= 1e-5;
}

export function verifyM489EvaluationReceipt(candidate: unknown): M489Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_RECEIPT"] };
  if (candidate.schemaVersion !== M489_RECEIPT_SCHEMA) codes.push("REJECTED_SCHEMA_MISMATCH");
  if (candidate.contract !== M489_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.milestone !== M489_MILESTONE) codes.push("REJECTED_MILESTONE_MISMATCH");
  if (candidate.honestyFooter !== M489_HONESTY_FOOTER) codes.push("REJECTED_HONESTY_FOOTER");
  if (candidate.wallClockExcludedFromDigest !== true) codes.push("REJECTED_WALL_CLOCK_IN_DIGEST");

  const honesty = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.claimedAchievedSavings !== false ||
    honesty.billingWritesEnabled !== false ||
    honesty.autoBillingAllowed !== false ||
    honesty.autoMergeAllowed !== false ||
    honesty.acquisitionGateLabel !== "LOCKED (0 of 5)"
  ) {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }

  const experienceCheck = verifyExperienceArtifact(candidate.experienceArtifact);
  if (!experienceCheck.valid) codes.push(...experienceCheck.reasons);
  if (
    isRecord(candidate.experienceArtifact) &&
    candidate.experienceArtifactSha256 !== candidate.experienceArtifact.artifactSha256
  ) {
    codes.push("REJECTED_EXPERIENCE_SEAL_MISMATCH");
  }

  if (candidate.boundaryMode !== "FRESH_PROCESS_COLD_RESTART" && candidate.boundaryMode !== "STATELESS_FRESH_EVALUATOR_BOUNDARY") {
    codes.push("REJECTED_UNKNOWN_BOUNDARY");
  }
  if (candidate.boundaryVerified !== true) codes.push("REJECTED_BOUNDARY_UNVERIFIED");
  if (candidate.boundaryMode === "FRESH_PROCESS_COLD_RESTART") {
    if (typeof candidate.parentPid !== "number" || typeof candidate.evaluatorPid !== "number") {
      codes.push("REJECTED_FRESH_INSTANCE");
    } else if (candidate.parentPid === candidate.evaluatorPid) {
      codes.push("REJECTED_FRESH_INSTANCE");
    }
  }

  if (!Array.isArray(candidate.results) || candidate.results.length === 0) {
    codes.push("REJECTED_MISSING_RESULTS");
  } else {
    let winCount = 0;
    let nonWinCount = 0;
    for (const row of candidate.results) {
      if (!isRecord(row) || !isRecord(row.armA) || !isRecord(row.armB) || !isRecord(row.costAccounting)) {
        codes.push("REJECTED_MALFORMED_RESULT");
        continue;
      }
      if (row.armA.bitExactParity !== true || row.armB.bitExactParity !== true) {
        codes.push("REJECTED_PARITY_MISMATCH");
      }
      if (row.armA.outputSha256 !== row.armB.outputSha256) codes.push("REJECTED_PARITY_MISMATCH");
      const familyId = row.familyId;
      if (!isCpuFamilyId(familyId)) {
        codes.push("REJECTED_UNKNOWN_STRATEGY");
      } else {
        if (typeof row.armA.selectedStrategyId !== "string" || !cpuStrategy(familyId, row.armA.selectedStrategyId)) {
          codes.push("REJECTED_UNKNOWN_STRATEGY");
        }
        if (typeof row.armB.selectedStrategyId !== "string" || !cpuStrategy(familyId, row.armB.selectedStrategyId)) {
          codes.push("REJECTED_UNKNOWN_STRATEGY");
        }
      }
      if (!overheadConserved(row.armA.overhead) || !overheadConserved(row.armB.overhead)) {
        codes.push("REJECTED_UNCOUNTED_OVERHEAD");
      }
      if (!isRecord(row.armA.fiveTerm) || !isRecord(row.armB.fiveTerm)) {
        codes.push("REJECTED_UNCOUNTED_OVERHEAD");
      } else {
        if (!verifyFiveTermConservation(row.armA.fiveTerm as unknown as M489FiveTermCost)) {
          codes.push("REJECTED_UNCOUNTED_OVERHEAD");
        }
        if (!verifyFiveTermConservation(row.armB.fiveTerm as unknown as M489FiveTermCost)) {
          codes.push("REJECTED_UNCOUNTED_OVERHEAD");
        }
      }
      const armACost = isRecord(row.armA.overhead) ? row.armA.overhead.totalFullCostCpuMs : null;
      const armBCost = isRecord(row.armB.overhead) ? row.armB.overhead.totalFullCostCpuMs : null;
      if (row.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED") {
        winCount += 1;
        if (typeof armACost !== "number" || typeof armBCost !== "number" || !(armBCost < armACost)) {
          codes.push("REJECTED_FABRICATED_SAVINGS");
        }
        if (row.armA.selectedStrategyId === row.armB.selectedStrategyId) {
          codes.push("REJECTED_OVERCLAIM_BASELINE_AS_WIN");
        }
        if (typeof row.costAccounting.netCostReductionPct === "number" && row.costAccounting.netCostReductionPct <= 0) {
          codes.push("REJECTED_FABRICATED_SAVINGS");
        }
      } else {
        nonWinCount += 1;
        if (row.role === "HONEST_NON_WIN_CANDIDATE" && row.armB.selectedStrategyId !== row.armA.selectedStrategyId) {
          codes.push("REJECTED_NONWIN_BASELINE");
        }
      }
      if (
        typeof row.costAccounting.armAFullCostCpuMs === "number" &&
        typeof armACost === "number" &&
        Math.abs(row.costAccounting.armAFullCostCpuMs - armACost) > 1e-5
      ) {
        codes.push("REJECTED_UNCOUNTED_OVERHEAD");
      }
      if (
        typeof row.costAccounting.armBFullCostCpuMs === "number" &&
        typeof armBCost === "number" &&
        Math.abs(row.costAccounting.armBFullCostCpuMs - armBCost) > 1e-5
      ) {
        codes.push("REJECTED_UNCOUNTED_OVERHEAD");
      }
    }
    if (candidate.winCount !== winCount) codes.push("REJECTED_FABRICATED_SAVINGS");
    if (candidate.nonWinCount !== nonWinCount) codes.push("REJECTED_HIDDEN_NONWIN");
    if (candidate.allParity !== true) codes.push("REJECTED_PARITY_MISMATCH");
  }

  const claimed = candidate.receiptSha256;
  const { receiptSha256: _ignored, ...rest } = candidate;
  void _ignored;
  if (typeof claimed !== "string" || claimed !== sha256Json(receiptBody(rest as Omit<M489EvaluationReceipt, "receiptSha256">))) {
    codes.push("REJECTED_RECEIPT_SEAL_MISMATCH");
  }

  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}

export function inspectM489Catalog(): {
  readonly contract: typeof M489_CONTRACT;
  readonly milestone: typeof M489_MILESTONE;
  readonly intakeSchema: typeof M489_INTAKE_SCHEMA;
  readonly receiptSchema: typeof M489_RECEIPT_SCHEMA;
  readonly families: typeof CPU_FAMILY_IDS;
  readonly familyBounds: typeof M489_FAMILY_BOUNDS;
  readonly presets: Readonly<Record<M489PresetId, readonly M489WorkloadSpec[]>>;
  readonly maxWorkloads: typeof M489_MAX_WORKLOADS;
  readonly maxJsonBytes: typeof M489_MAX_JSON_BYTES;
  readonly honesty: M489ReceiptHonesty;
  readonly honestyFooter: typeof M489_HONESTY_FOOTER;
} {
  return Object.freeze({
    contract: M489_CONTRACT,
    milestone: M489_MILESTONE,
    intakeSchema: M489_INTAKE_SCHEMA,
    receiptSchema: M489_RECEIPT_SCHEMA,
    families: CPU_FAMILY_IDS,
    familyBounds: M489_FAMILY_BOUNDS,
    presets: M489_PRESETS,
    maxWorkloads: M489_MAX_WORKLOADS,
    maxJsonBytes: M489_MAX_JSON_BYTES,
    honesty: M489_RECEIPT_HONESTY,
    honestyFooter: M489_HONESTY_FOOTER,
  });
}

export function chargedOverheadTotal(o: M489OverheadBreakdown): number {
  return chargedOverhead(o);
}
