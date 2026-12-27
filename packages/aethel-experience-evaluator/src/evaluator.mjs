/**
 * M490 standalone accumulated-experience evaluator.
 * Cold Start (Arm A) vs Persisted Experience (Arm B) on CPU_LIVE, with
 * bit-exact independent-oracle parity and a SHA-256 sealed receipt.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CPU_FAMILY_IDS,
  CPU_STRATEGIES,
  MOD_P,
  canonicalJson,
  cpuInputSha256,
  cpuStrategy,
  exactInt32Equal,
  generateCpuInput,
  independentCpuOracle,
  inputSize,
  isCpuFamilyId,
  payloadToInput,
  sha256Hex,
  sha256Int32,
  sha256Json,
} from "./kernels.mjs";

export const M490_CONTRACT = "aethel.aethel-asset.m490-standalone-portable-evaluator/1";
export const M490_MILESTONE = "M490";
export const M490_SEQUENCE = "M490 Genuinely Portable Outside-the-Repository Evaluator (CPU_LIVE A/B)";
export const M490_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Acquisition gate LOCKED (0 of 5) · Physical board remains 'needs real board'.";
export const M490_RECEIPT_SCHEMA = "m490-portable-experience-eval-receipt-v1";
export const M490_INTAKE_SCHEMA = "m490-portable-workload-v1";

export const M490_MAX_WORKLOADS = 8;
export const M490_MAX_JSON_BYTES = 2_000_000;
export const M490_MIN_REPEATS = 3;
export const M490_MAX_REPEATS = 7;
export const M490_DEFAULT_REPEATS = 3;
export const M490_PROMOTION_MARGIN = 0.08;
export const M490_MIN_ABSOLUTE_KERNEL_SAVINGS_MS = 0.5;
export const M490_MAX_SEED = 1_000_000_000;
export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

export const M490_FAMILY_BOUNDS = Object.freeze([
  Object.freeze({ familyId: "int-sort", minSize: 64, maxSize: 8192 }),
  Object.freeze({ familyId: "int-matmul", minSize: 16, maxSize: 224 }),
  Object.freeze({ familyId: "int-gram", minSize: 16, maxSize: 224 }),
  Object.freeze({ familyId: "modp-convolution", minSize: 32, maxSize: 1024 }),
  Object.freeze({ familyId: "modp-poly-square", minSize: 32, maxSize: 1024 }),
]);

export const M490_RECEIPT_HONESTY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  billingWritesEnabled: false,
  autoBillingAllowed: false,
  autoMergeAllowed: false,
  acquisitionGateLocked: true,
  acquisitionGateLabel: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
  diligenceFraming: "PRE_SEED_TECHNICAL_DILIGENCE_EVIDENCE",
});

export const M490_CORE_HONESTY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  evidenceOnlyForVirtualModels: true,
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGateLocked: true,
  acquisitionGateLabel: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
});

const WORKLOAD_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function isRecord(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function round6(x) {
  const r = Math.round(x * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

function median(xs) {
  if (xs.length === 0) throw new Error("M490: median of empty sample");
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return round6(raw);
}

function cpuMsSince(c0) {
  const c1 = process.cpuUsage(c0);
  return round6((c1.user + c1.system) / 1000);
}

function familyBound(familyId) {
  const found = M490_FAMILY_BOUNDS.find((b) => b.familyId === familyId);
  if (!found) throw new Error("M490: missing bound for " + familyId);
  return found;
}

function isWorkloadRole(value) {
  return value === "EXPERIENCE_WIN_CANDIDATE" || value === "HONEST_NON_WIN_CANDIDATE";
}

function fiveTermFromOverhead(o) {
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

export function verifyFiveTermConservation(term) {
  const sum = round6(term.compute + term.memory + term.network + term.coordination + term.overhead);
  return Math.abs(sum - term.totalDenominatorCost) <= 1e-6 && Math.abs(term.conservationResidual) <= 1e-5;
}

function fingerprintOf(spec, inputSha256) {
  return sha256Hex(
    ["m490-fingerprint", spec.familyId, String(spec.size), String(spec.seed ?? "raw"), inputSha256].join("|"),
  );
}

function baselineStrategyId(familyId) {
  const found = CPU_STRATEGIES[familyId].find((s) => s.kind === "baseline_scalar");
  if (!found) throw new Error("M490: missing baseline for " + familyId);
  return found.strategyId;
}

function resolveInput(spec) {
  if (spec.input) return spec.input;
  return generateCpuInput(spec.familyId, spec.size, spec.seed);
}

function warmJitTiny() {
  for (const familyId of CPU_FAMILY_IDS) {
    const size = familyId === "int-sort" ? 256 : 24;
    const input = generateCpuInput(familyId, size, 7);
    for (const strategy of CPU_STRATEGIES[familyId]) strategy.run(input);
    independentCpuOracle(familyId, input);
    cpuInputSha256(input);
  }
  sha256Json({ warmup: true });
}

function runKernelOnce(familyId, strategyId, input) {
  const spec = cpuStrategy(familyId, strategyId);
  if (!spec) throw new Error("M490: unknown strategy " + strategyId);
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

function measureStrategy(familyId, strategyId, input, repeats) {
  runKernelOnce(familyId, strategyId, input);
  runKernelOnce(familyId, strategyId, input);
  const samples = [];
  let last = null;
  for (let i = 0; i < repeats; i += 1) {
    last = runKernelOnce(familyId, strategyId, input);
    samples.push(last.medianCpuMs);
  }
  if (!last) throw new Error("M490: no kernel sample");
  return { ...last, medianCpuMs: median(samples) };
}

function verifyOutput(familyId, input, output) {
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

function coordinationCost(payload) {
  const c0 = process.cpuUsage();
  sha256Json(payload);
  return cpuMsSince(c0);
}

function isInt32(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= INT32_MIN && value <= INT32_MAX;
}

function isModpCoeff(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < MOD_P;
}

function validateIntArray(arr, expectedLen, index, field, coeffCheck) {
  const reasons = [];
  if (!Array.isArray(arr)) {
    reasons.push("workload[" + String(index) + "] payload." + field + " must be an integer array");
    return reasons;
  }
  if (arr.length !== expectedLen) {
    reasons.push(
      "workload[" + String(index) + "] payload." + field + " length " + String(arr.length) + " != " + String(expectedLen),
    );
    return reasons;
  }
  for (let i = 0; i < arr.length; i += 1) {
    if (!coeffCheck(arr[i])) {
      reasons.push("workload[" + String(index) + "] payload." + field + "[" + String(i) + "] is out of range");
      break;
    }
  }
  return reasons;
}

function validatePayload(familyId, payload, size, index) {
  const reasons = [];
  if (!isRecord(payload)) {
    return ["workload[" + String(index) + "] payload must be an object"];
  }
  if (familyId === "int-sort") {
    if (payload.kind !== undefined && payload.kind !== "vector") {
      reasons.push("workload[" + String(index) + "] payload.kind must be vector");
    }
    reasons.push(...validateIntArray(payload.data, size, index, "data", isInt32));
  } else if (familyId === "int-matmul") {
    if (payload.kind !== undefined && payload.kind !== "matrix-pair") {
      reasons.push("workload[" + String(index) + "] payload.kind must be matrix-pair");
    }
    if (payload.n !== undefined && payload.n !== size) {
      reasons.push("workload[" + String(index) + "] payload.n must equal size");
    }
    reasons.push(...validateIntArray(payload.a, size * size, index, "a", isInt32));
    reasons.push(...validateIntArray(payload.b, size * size, index, "b", isInt32));
  } else if (familyId === "int-gram") {
    if (payload.kind !== undefined && payload.kind !== "matrix") {
      reasons.push("workload[" + String(index) + "] payload.kind must be matrix");
    }
    if (payload.n !== undefined && payload.n !== size) {
      reasons.push("workload[" + String(index) + "] payload.n must equal size");
    }
    reasons.push(...validateIntArray(payload.a, size * size, index, "a", isInt32));
  } else if (familyId === "modp-convolution") {
    if (payload.kind !== undefined && payload.kind !== "poly-pair") {
      reasons.push("workload[" + String(index) + "] payload.kind must be poly-pair");
    }
    reasons.push(...validateIntArray(payload.a, size, index, "a", isModpCoeff));
    reasons.push(...validateIntArray(payload.b, size, index, "b", isModpCoeff));
  } else if (familyId === "modp-poly-square") {
    if (payload.kind !== undefined && payload.kind !== "poly") {
      reasons.push("workload[" + String(index) + "] payload.kind must be poly");
    }
    reasons.push(...validateIntArray(payload.a, size, index, "a", isModpCoeff));
  }
  return reasons;
}

function deriveSizeFromPayload(familyId, payload) {
  if (!isRecord(payload)) return null;
  if (familyId === "int-sort" && Array.isArray(payload.data)) return payload.data.length;
  if ((familyId === "int-matmul" || familyId === "int-gram") && typeof payload.n === "number") return payload.n;
  if ((familyId === "int-matmul" || familyId === "int-gram") && Array.isArray(payload.a)) {
    const n = Math.round(Math.sqrt(payload.a.length));
    return n * n === payload.a.length ? n : null;
  }
  if ((familyId === "modp-convolution" || familyId === "modp-poly-square") && Array.isArray(payload.a)) {
    return payload.a.length;
  }
  return null;
}

export function validateWorkloadSpec(candidate, index) {
  const reasons = [];
  if (!isRecord(candidate)) {
    return { spec: null, reasons: ["workload[" + String(index) + "] is not an object"] };
  }
  const allowed = new Set(["workloadId", "familyId", "size", "seed", "role", "label", "payload"]);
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
  const hasPayload = candidate.payload !== undefined && candidate.payload !== null;
  const hasSeed = candidate.seed !== undefined && candidate.seed !== null;
  if (!hasPayload && !hasSeed) {
    reasons.push("workload[" + String(index) + "] supply payload (raw data) or seed (parameterized spec)");
  }
  let size = candidate.size;
  if (hasPayload && isCpuFamilyId(candidate.familyId) && (size === undefined || size === null)) {
    size = deriveSizeFromPayload(candidate.familyId, candidate.payload);
  }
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
  if (hasSeed) {
    const seed = candidate.seed;
    if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 1 || seed > M490_MAX_SEED) {
      reasons.push("workload[" + String(index) + "] seed must be an integer in [1," + String(M490_MAX_SEED) + "]");
    }
  }
  if (!isWorkloadRole(candidate.role)) {
    reasons.push("workload[" + String(index) + "] role must be EXPERIENCE_WIN_CANDIDATE or HONEST_NON_WIN_CANDIDATE");
  }
  if (candidate.label !== undefined && (typeof candidate.label !== "string" || candidate.label.length > 160)) {
    reasons.push("workload[" + String(index) + "] label must be a string of at most 160 characters");
  }
  if (hasPayload && isCpuFamilyId(candidate.familyId) && typeof size === "number" && Number.isInteger(size)) {
    reasons.push(...validatePayload(candidate.familyId, candidate.payload, size, index));
  }
  if (reasons.length > 0) return { spec: null, reasons };
  const familyId = candidate.familyId;
  const role = candidate.role;
  const input = hasPayload ? payloadToInput(familyId, candidate.payload) : null;
  if (input && inputSize(familyId, input) !== size) {
    return { spec: null, reasons: ["workload[" + String(index) + "] payload size mismatch"] };
  }
  return {
    spec: Object.freeze({
      workloadId,
      familyId,
      size,
      seed: hasSeed ? candidate.seed : null,
      role,
      source: hasPayload ? "RAW_PAYLOAD" : "PARAMETERIZED_SEED",
      label:
        typeof candidate.label === "string" && candidate.label.length > 0
          ? candidate.label
          : familyId + " n=" + String(size) + (hasPayload ? " raw" : " seed=" + String(candidate.seed)),
      inputSha256: input ? cpuInputSha256(input) : null,
      input,
    }),
    reasons: [],
  };
}

export function validateWorkloadIntake(candidate, defaultRepeats = M490_DEFAULT_REPEATS) {
  const reasons = [];
  if (!isRecord(candidate)) {
    return { ok: false, errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED", reasons: ["intake is not an object"] };
  }
  const allowed = new Set(["schemaVersion", "workloads", "measuredRepeats"]);
  for (const key of Object.keys(candidate)) {
    if (!allowed.has(key)) reasons.push("unknown intake field " + key);
  }
  if (candidate.schemaVersion !== undefined && candidate.schemaVersion !== M490_INTAKE_SCHEMA) {
    reasons.push("schemaVersion mismatch");
  }
  let measuredRepeats = defaultRepeats;
  if (candidate.measuredRepeats !== undefined) {
    if (
      typeof candidate.measuredRepeats !== "number" ||
      !Number.isInteger(candidate.measuredRepeats) ||
      candidate.measuredRepeats < M490_MIN_REPEATS ||
      candidate.measuredRepeats > M490_MAX_REPEATS
    ) {
      reasons.push(
        "measuredRepeats must be an integer in [" + String(M490_MIN_REPEATS) + "," + String(M490_MAX_REPEATS) + "]",
      );
    } else {
      measuredRepeats = candidate.measuredRepeats;
    }
  }
  const workloads = [];
  if (!Array.isArray(candidate.workloads)) {
    reasons.push("workloads must be an array");
  } else {
    if (candidate.workloads.length === 0) reasons.push("workloads must not be empty");
    if (candidate.workloads.length > M490_MAX_WORKLOADS) {
      reasons.push("workloads exceed max of " + String(M490_MAX_WORKLOADS));
    }
    const seen = new Set();
    for (let i = 0; i < candidate.workloads.length; i += 1) {
      const checked = validateWorkloadSpec(candidate.workloads[i], i);
      reasons.push(...checked.reasons);
      if (checked.spec) {
        if (seen.has(checked.spec.workloadId)) reasons.push("duplicate workloadId " + checked.spec.workloadId);
        seen.add(checked.spec.workloadId);
        workloads.push(checked.spec);
      }
    }
  }
  if (reasons.length > 0) {
    return { ok: false, errorCode: "INVALID_WORKLOAD_INTAKE_FAIL_CLOSED", reasons };
  }
  return Object.freeze({
    schemaVersion: M490_INTAKE_SCHEMA,
    workloads: Object.freeze(workloads.map(publicSpec)),
    measuredRepeats,
    resolved: Object.freeze(workloads),
  });
}

function publicSpec(spec) {
  return Object.freeze({
    workloadId: spec.workloadId,
    familyId: spec.familyId,
    size: spec.size,
    seed: spec.seed,
    role: spec.role,
    source: spec.source,
    label: spec.label,
    inputSha256: spec.inputSha256 ?? cpuInputSha256(resolveInput(spec)),
  });
}

export function isIntakeRejection(value) {
  return isRecord(value) && value.ok === false;
}

export function sealExperienceArtifact(entries, accumulationFullCostCpuMs) {
  const body = {
    contract: M490_CONTRACT,
    milestone: M490_MILESTONE,
    entries,
    accumulationFullCostCpuMs,
  };
  return Object.freeze({
    ...body,
    artifactSha256: sha256Json(body),
  });
}

export function verifyExperienceArtifact(candidate) {
  const reasons = [];
  if (!isRecord(candidate)) return { valid: false, reasons: ["REJECTED_MALFORMED_EXPERIENCE"], artifact: null };
  if (candidate.contract !== M490_CONTRACT) reasons.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.milestone !== M490_MILESTONE) reasons.push("REJECTED_MILESTONE_MISMATCH");
  if (!Array.isArray(candidate.entries)) reasons.push("REJECTED_ENTRY_COUNT");
  if (Array.isArray(candidate.entries) && candidate.entries.length > M490_MAX_WORKLOADS) {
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
    artifact: reasons.length === 0 ? candidate : null,
  };
}

export function accumulateVerifiedExperience(workloads, measuredRepeats) {
  const cAccum = process.cpuUsage();
  const entries = [];
  warmJitTiny();
  for (const spec of workloads) {
    if (spec.role !== "EXPERIENCE_WIN_CANDIDATE") continue;
    const input = resolveInput(spec);
    const inputSha256 = cpuInputSha256(input);
    const baselineId = baselineStrategyId(spec.familyId);
    let best = null;
    let baseline = null;
    for (const strategy of CPU_STRATEGIES[spec.familyId]) {
      const measured = measureStrategy(spec.familyId, strategy.strategyId, input, measuredRepeats);
      const verified = verifyOutput(spec.familyId, input, measured.output);
      if (!verified.bitExact) {
        throw new Error("M490: accumulation parity failure " + spec.workloadId + " " + strategy.strategyId);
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
    if (!best || !baseline) throw new Error("M490: accumulation missing measurements");
    const promoted =
      best.strategyId !== baselineId &&
      best.medianCpuMs <= baseline.medianCpuMs * (1 - M490_PROMOTION_MARGIN) &&
      baseline.medianCpuMs - best.medianCpuMs >= M490_MIN_ABSOLUTE_KERNEL_SAVINGS_MS;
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

function measureArmA(spec, measuredRepeats) {
  const cGen = process.cpuUsage();
  const input = resolveInput(spec);
  const inputGenerationCpuMs = cpuMsSince(cGen);
  const baselineId = baselineStrategyId(spec.familyId);
  const executed = measureStrategy(spec.familyId, baselineId, input, measuredRepeats);
  const verified = verifyOutput(spec.familyId, input, executed.output);
  const coordinationCpuMs = coordinationCost({ spec: publicSpec(spec), arm: "A", output: executed.outputSha256 });
  const totalFullCostCpuMs = round6(
    inputGenerationCpuMs + executed.medianCpuMs + verified.verificationCpuMs + coordinationCpuMs,
  );
  const overhead = Object.freeze({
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
    arm: "A_COLD_START",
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

export function runArmBFromSealedExperience(sealedJson, workloads, measuredRepeats, armABaselines) {
  warmJitTiny();
  const cReload = process.cpuUsage();
  const parsed = JSON.parse(sealedJson);
  const experienceReloadCpuMs = cpuMsSince(cReload);
  const verifiedArtifact = verifyExperienceArtifact(parsed);
  if (!verifiedArtifact.valid || !verifiedArtifact.artifact) {
    throw new Error("M490: Arm B rejected experience: " + verifiedArtifact.reasons.join(","));
  }
  const artifact = verifiedArtifact.artifact;
  const byFingerprint = new Map(artifact.entries.map((e) => [e.fingerprintId, e]));
  const measurements = [];
  const reloadShare = workloads.length === 0 ? 0 : round6(experienceReloadCpuMs / workloads.length);

  for (let i = 0; i < workloads.length; i += 1) {
    const spec = workloads[i];
    const cGen = process.cpuUsage();
    const input = resolveInput(spec);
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
      spec: publicSpec(spec),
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
      prior && prior.baselineMedianCpuMs > 0 ? round6(finalExecuted.medianCpuMs / prior.baselineMedianCpuMs) : 1;
    const coordinationCpuMs = round6(
      candidateCoordinationCpuMs +
        coordinationCost({
          spec: publicSpec(spec),
          arm: "B",
          output: finalExecuted.outputSha256,
          fingerprintId,
        }),
    );
    const overhead = Object.freeze({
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
        arm: "B_PERSISTED_EXPERIENCE",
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

export function runPairedColdStartAndPersisted(sealedJson, workloads, measuredRepeats) {
  warmJitTiny();
  const armA = Object.freeze(workloads.map((spec) => measureArmA(spec, measuredRepeats)));
  const armB = runArmBFromSealedExperience(sealedJson, workloads, measuredRepeats, armA);
  return Object.freeze({ armA, armB });
}

function classifyVerdict(armA, armB) {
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

function nonWinReason(spec, fingerprintMatched, armA, armB, verdict) {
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

function buildCostAccounting(armA, armB) {
  const netCostDeltaCpuMs = round6(armA.overhead.totalFullCostCpuMs - armB.overhead.totalFullCostCpuMs);
  const netCostReductionPct =
    armA.overhead.totalFullCostCpuMs === 0 ? 0 : round6((netCostDeltaCpuMs / armA.overhead.totalFullCostCpuMs) * 100);
  const speedupRatio =
    armB.overhead.totalFullCostCpuMs === 0 ? 0 : round6(armA.overhead.totalFullCostCpuMs / armB.overhead.totalFullCostCpuMs);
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

export function receiptBodyWithoutSeal(receipt) {
  const { receiptSha256: _ignored, ...rest } = receipt;
  void _ignored;
  return rest;
}

export function computeCanonicalReceiptSha256(receipt) {
  if (!isRecord(receipt)) throw new Error("receipt must be an object");
  return sha256Json(receiptBodyWithoutSeal(receipt));
}

export function sealEvaluationReceipt(body) {
  return Object.freeze({
    ...body,
    receiptSha256: sha256Json(body),
  });
}

function assembleResults(intake, artifact, armA, armB) {
  const fingerprints = new Set(artifact.entries.map((e) => e.fingerprintId));
  const rows = [];
  for (let i = 0; i < intake.resolved.length; i += 1) {
    const spec = intake.resolved[i];
    const a = armA[i];
    const b = armB[i];
    if (!a || !b) throw new Error("M490: missing A/B measurement");
    const inputSha256 = cpuInputSha256(resolveInput(spec));
    const fingerprintId = fingerprintOf(spec, inputSha256);
    const fingerprintMatched = fingerprints.has(fingerprintId);
    const verdict = classifyVerdict(a, b);
    rows.push(
      Object.freeze({
        workloadId: spec.workloadId,
        familyId: spec.familyId,
        size: spec.size,
        seed: spec.seed,
        source: spec.source,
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

function serializableIntake(intake) {
  return {
    schemaVersion: intake.schemaVersion,
    workloads: intake.workloads,
    measuredRepeats: intake.measuredRepeats,
  };
}

function buildReceiptFromPaired(intake, artifact, paired, boundaryMode, parentPid, evaluatorPid) {
  const results = assembleResults(intake, artifact, paired.armA, paired.armB);
  const winCount = results.filter((r) => r.verdict === "EXPERIENCE_ADVANTAGE_VERIFIED").length;
  const nonWinCount = results.filter((r) => r.verdict !== "EXPERIENCE_ADVANTAGE_VERIFIED").length;
  const nonWinRegistry = results
    .filter((r) => r.verdict !== "EXPERIENCE_ADVANTAGE_VERIFIED")
    .map((r) => r.workloadId + " · " + (r.nonWinReason ?? r.verdict));
  const boundaryVerified =
    boundaryMode === "FRESH_PROCESS_COLD_RESTART" ? evaluatorPid !== parentPid : evaluatorPid === parentPid;
  const publicIntake = serializableIntake(intake);
  const body = {
    schemaVersion: M490_RECEIPT_SCHEMA,
    contract: M490_CONTRACT,
    milestone: M490_MILESTONE,
    sequence: M490_SEQUENCE,
    intake: publicIntake,
    intakeSha256: sha256Json(publicIntake),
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
    honesty: M490_RECEIPT_HONESTY,
    honestyFooter: M490_HONESTY_FOOTER,
    coreHonesty: M490_CORE_HONESTY,
    wallClockExcludedFromDigest: true,
    liveExecutionSubstrate: "CPU_LIVE",
  };
  return sealEvaluationReceipt(body);
}

function spawnFreshInstance(experiencePath, intakePath, outPath) {
  const script = path.join(HERE, "fresh-instance.mjs");
  const child = spawnSync(process.execPath, [script, experiencePath, intakePath, outPath], {
    encoding: "utf8",
    env: { ...process.env, NODE_PATH: "" },
  });
  if (child.status !== 0) {
    throw new Error(
      "M490: fresh-instance evaluation failed: " + (child.stderr || child.stdout || String(child.error) || "unknown error"),
    );
  }
  const parsed = JSON.parse(readFileSync(outPath, "utf8"));
  if (!isRecord(parsed) || typeof parsed.pid !== "number" || !Array.isArray(parsed.armA) || !Array.isArray(parsed.armB)) {
    throw new Error("M490: malformed fresh-instance output");
  }
  return { pid: parsed.pid, armA: parsed.armA, armB: parsed.armB };
}

export function evaluateWorkloads(intakeCandidate, options = {}) {
  const intake = validateWorkloadIntake(intakeCandidate, options.defaultRepeats ?? M490_DEFAULT_REPEATS);
  if (isIntakeRejection(intake)) {
    const err = new Error("M490: " + intake.errorCode + " " + intake.reasons.join("; "));
    err.code = intake.errorCode;
    err.reasons = intake.reasons;
    throw err;
  }
  const artifact = accumulateVerifiedExperience(intake.resolved, intake.measuredRepeats);
  const sealedJson = canonicalJson(artifact);
  const parentPid = process.pid;
  const boundaryMode = options.boundaryMode ?? "FRESH_PROCESS_COLD_RESTART";

  if (boundaryMode === "FRESH_PROCESS_COLD_RESTART") {
    const scratch = mkdtempSync(path.join(tmpdir(), "aethel-m490-"));
    try {
      const experiencePath = path.join(scratch, "experience.json");
      const intakePath = path.join(scratch, "intake.json");
      const outPath = path.join(scratch, "paired.json");
      writeFileSync(experiencePath, sealedJson, "utf8");
      writeFileSync(
        intakePath,
        JSON.stringify({
          schemaVersion: intake.schemaVersion,
          measuredRepeats: intake.measuredRepeats,
          workloads: intake.resolved.map((spec) => {
            const row = {
              workloadId: spec.workloadId,
              familyId: spec.familyId,
              size: spec.size,
              role: spec.role,
              label: spec.label,
            };
            if (spec.seed !== null && spec.seed !== undefined) row.seed = spec.seed;
            if (spec.input) row.payload = payloadFromInput(spec);
            return row;
          }),
        }),
        "utf8",
      );
      const paired = spawnFreshInstance(experiencePath, intakePath, outPath);
      if (paired.pid === parentPid) {
        throw new Error("M490: evaluation did not cross a fresh-process boundary");
      }
      return buildReceiptFromPaired(intake, artifact, paired, "FRESH_PROCESS_COLD_RESTART", parentPid, paired.pid);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }

  const reloaded = canonicalJson(JSON.parse(sealedJson));
  const paired = runPairedColdStartAndPersisted(reloaded, intake.resolved, intake.measuredRepeats);
  return buildReceiptFromPaired(intake, artifact, paired, "STATELESS_FRESH_EVALUATOR_BOUNDARY", parentPid, process.pid);
}

function payloadFromInput(spec) {
  const input = spec.input;
  if (!input) return undefined;
  if (input.kind === "vector") return { kind: "vector", data: Array.from(input.data) };
  if (input.kind === "matrix-pair") return { kind: "matrix-pair", n: input.n, a: Array.from(input.a), b: Array.from(input.b) };
  if (input.kind === "matrix") return { kind: "matrix", n: input.n, a: Array.from(input.a) };
  if (input.kind === "poly-pair") return { kind: "poly-pair", a: Array.from(input.a), b: Array.from(input.b) };
  if (input.kind === "poly") return { kind: "poly", a: Array.from(input.a) };
  return undefined;
}

function overheadConserved(o) {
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
    o.inputGenerationCpuMs +
    o.fingerprintCpuMs +
    o.experienceReloadCpuMs +
    o.lookupCpuMs +
    o.selectionCpuMs +
    o.executionCpuMs +
    o.verificationCpuMs +
    o.coordinationCpuMs;
  return Math.abs(charged - o.totalFullCostCpuMs) <= 1e-5;
}

export function verifyReceipt(candidate) {
  const codes = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_RECEIPT"] };
  if (candidate.schemaVersion !== M490_RECEIPT_SCHEMA) codes.push("REJECTED_SCHEMA_MISMATCH");
  if (candidate.contract !== M490_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  if (candidate.milestone !== M490_MILESTONE) codes.push("REJECTED_MILESTONE_MISMATCH");
  if (candidate.honestyFooter !== M490_HONESTY_FOOTER) codes.push("REJECTED_HONESTY_FOOTER");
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
        if (!verifyFiveTermConservation(row.armA.fiveTerm)) codes.push("REJECTED_UNCOUNTED_OVERHEAD");
        if (!verifyFiveTermConservation(row.armB.fiveTerm)) codes.push("REJECTED_UNCOUNTED_OVERHEAD");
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
  if (typeof claimed !== "string" || claimed !== computeCanonicalReceiptSha256(candidate)) {
    codes.push("REJECTED_RECEIPT_SEAL_MISMATCH");
  }

  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}

export function inspectPack() {
  return Object.freeze({
    name: "aethel-experience-evaluator",
    version: "1.0.0",
    contract: M490_CONTRACT,
    milestone: M490_MILESTONE,
    runtime: "Node.js only",
    runtimeDependencies: Object.freeze([]),
    intakeSchema: M490_INTAKE_SCHEMA,
    receiptSchema: M490_RECEIPT_SCHEMA,
    families: CPU_FAMILY_IDS,
    familyBounds: M490_FAMILY_BOUNDS,
    maxWorkloads: M490_MAX_WORKLOADS,
    maxJsonBytes: M490_MAX_JSON_BYTES,
    honesty: M490_RECEIPT_HONESTY,
    honestyFooter: M490_HONESTY_FOOTER,
    cli: Object.freeze([
      "aethel-eval run --input ./my-workload.json --receipt ./receipt.json",
      "aethel-eval verify ./receipt.json",
      "aethel-eval pack-info",
    ]),
    sdk: Object.freeze(["evaluateWorkloads", "verifyReceipt", "computeCanonicalReceiptSha256"]),
    httpRoute: "/api/v1/orchestrator/experience-evaluation",
  });
}

export { canonicalJson, sha256Json };
