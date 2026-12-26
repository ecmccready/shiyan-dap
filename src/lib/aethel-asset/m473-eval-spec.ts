import { createHash } from "node:crypto";

export const M473_CONTRACT = "aethel.aethel-asset.m473-self-contained-eval-spec/1" as const;
export const M473_MILESTONE = "M473" as const;
export const M473_SEQUENCE =
  "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M473_PASS = "PASS_2_SELF_CONTAINED_EVALUATION_AND_SIGNED_RECEIPTS" as const;
export const M473_PR_POSITION = "Pass 2, PR 1 of 5" as const;

export const M473_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains 'needs real board'." as const;

export const EVAL_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);

export type EvalClassId = (typeof EVAL_CLASS_IDS)[number];

export interface EvalHonestyMarkers {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly projectionMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly physicalBoardStatus: "NEEDS_REAL_BOARD";
  readonly verticalScope: "COMPUTE_SILICON_FIRST_VERTICAL";
}

export const M473_HONESTY_MARKERS: EvalHonestyMarkers = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  projectionMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  physicalBoardStatus: "NEEDS_REAL_BOARD",
  verticalScope: "COMPUTE_SILICON_FIRST_VERTICAL",
});

export interface EvalClassProbeSpec {
  readonly classId: EvalClassId;
  readonly displayName: string;
  readonly primaryBottleneckDomain: string;
  readonly expectedHeldOutProbeCount: number;
  readonly maxEquivalentLinearRmse: number;
  readonly mustBeatPureLinearRmse: true;
  readonly mustBeatGlobalNonlinearRmse: true;
  readonly fiveTermWeights: Readonly<{
    compute: number;
    memory: number;
    network: number;
    coordination: number;
    overhead: number;
  }>;
}

export interface EvalAcceptanceThresholds {
  readonly maxOverallEquivalentLinearRmse: number;
  readonly minHeldOutKendallTau: number;
  readonly minFullCatalogKendallTau: number;
  readonly requireAllClassesPromoted: true;
  readonly requireAllExactnessVerified: true;
  readonly requireTop1HitOnHeldOut: true;
  readonly requireZeroExternalNetworkDependencies: true;
}

export interface M473EvalSpecPack {
  readonly schemaVersion: "m473-self-contained-eval-spec-v1";
  readonly contract: typeof M473_CONTRACT;
  readonly milestone: typeof M473_MILESTONE;
  readonly sequence: typeof M473_SEQUENCE;
  readonly pass: typeof M473_PASS;
  readonly prPosition: typeof M473_PR_POSITION;
  readonly packId: "aethel-compute-silicon-eval-pack-v1";
  readonly zeroExternalDependencies: true;
  readonly deterministicSeed: "M473_CANONICAL_DETERMINISTIC_CPU_LIVE_SEED_V1";
  readonly classSpecs: readonly EvalClassProbeSpec[];
  readonly totalExpectedHeldOutProbes: number;
  readonly thresholds: EvalAcceptanceThresholds;
  readonly honesty: EvalHonestyMarkers;
  readonly honestyFooter: typeof M473_HONESTY_FOOTER;
  readonly specPackSha256: string;
}

export interface M473Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function round12(value: number): number {
  return Math.round(value * 1e12) / 1e12;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return (
    "{" +
    keys
      .filter((k) => rec[k] !== undefined)
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

const CANONICAL_CLASS_SPECS: readonly EvalClassProbeSpec[] = Object.freeze([
  Object.freeze({
    classId: "matrix-mult",
    displayName: "Dense Matrix Multiplication",
    primaryBottleneckDomain: "COMPUTE_TENSOR_THROUGHPUT",
    expectedHeldOutProbeCount: 5,
    maxEquivalentLinearRmse: 0.01,
    mustBeatPureLinearRmse: true,
    mustBeatGlobalNonlinearRmse: true,
    fiveTermWeights: Object.freeze({
      compute: 0.45,
      memory: 0.25,
      network: 0.1,
      coordination: 0.1,
      overhead: 0.1,
    }),
  }),
  Object.freeze({
    classId: "memory-hierarchy",
    displayName: "Memory Hierarchy & Cache Residency",
    primaryBottleneckDomain: "MEMORY_BANDWIDTH_AND_CACHE_KNEE",
    expectedHeldOutProbeCount: 5,
    maxEquivalentLinearRmse: 0.001,
    mustBeatPureLinearRmse: true,
    mustBeatGlobalNonlinearRmse: true,
    fiveTermWeights: Object.freeze({
      compute: 0.15,
      memory: 0.55,
      network: 0.1,
      coordination: 0.1,
      overhead: 0.1,
    }),
  }),
  Object.freeze({
    classId: "interconnect-network",
    displayName: "Interconnect & Collective Fabric",
    primaryBottleneckDomain: "COLLECTIVE_FABRIC_SATURATION",
    expectedHeldOutProbeCount: 5,
    maxEquivalentLinearRmse: 0.05,
    mustBeatPureLinearRmse: true,
    mustBeatGlobalNonlinearRmse: true,
    fiveTermWeights: Object.freeze({
      compute: 0.15,
      memory: 0.15,
      network: 0.4,
      coordination: 0.2,
      overhead: 0.1,
    }),
  }),
  Object.freeze({
    classId: "llm-inference-runtime",
    displayName: "LLM Inference & Decode Runtime",
    primaryBottleneckDomain: "KV_CACHE_DECODE_PRESSURE",
    expectedHeldOutProbeCount: 5,
    maxEquivalentLinearRmse: 0.025,
    mustBeatPureLinearRmse: true,
    mustBeatGlobalNonlinearRmse: true,
    fiveTermWeights: Object.freeze({
      compute: 0.25,
      memory: 0.35,
      network: 0.15,
      coordination: 0.15,
      overhead: 0.1,
    }),
  }),
]);

const CANONICAL_THRESHOLDS: EvalAcceptanceThresholds = Object.freeze({
  maxOverallEquivalentLinearRmse: 0.02,
  minHeldOutKendallTau: 0.9,
  minFullCatalogKendallTau: 0.9,
  requireAllClassesPromoted: true,
  requireAllExactnessVerified: true,
  requireTop1HitOnHeldOut: true,
  requireZeroExternalNetworkDependencies: true,
});

let cachedPack: M473EvalSpecPack | null = null;

export function buildM473EvalSpecPackUncached(): M473EvalSpecPack {
  const totalExpectedHeldOutProbes = CANONICAL_CLASS_SPECS.reduce(
    (sum, spec) => sum + spec.expectedHeldOutProbeCount,
    0,
  );
  const body = {
    schemaVersion: "m473-self-contained-eval-spec-v1" as const,
    contract: M473_CONTRACT,
    milestone: M473_MILESTONE,
    sequence: M473_SEQUENCE,
    pass: M473_PASS,
    prPosition: M473_PR_POSITION,
    packId: "aethel-compute-silicon-eval-pack-v1" as const,
    zeroExternalDependencies: true as const,
    deterministicSeed: "M473_CANONICAL_DETERMINISTIC_CPU_LIVE_SEED_V1" as const,
    classSpecs: CANONICAL_CLASS_SPECS,
    totalExpectedHeldOutProbes,
    thresholds: CANONICAL_THRESHOLDS,
    honesty: M473_HONESTY_MARKERS,
    honestyFooter: M473_HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    specPackSha256: canonicalSha256(body),
  });
}

export function buildM473EvalSpecPack(): M473EvalSpecPack {
  if (cachedPack === null) {
    cachedPack = buildM473EvalSpecPackUncached();
  }
  return cachedPack;
}

export function verifyHonestyMarkers(candidate: unknown): string[] {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return ["HONESTY_BLOCK_NOT_RECORD"];
  }
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") {
    reasons.push("INVALID_LIVE_SUBSTRATE");
  }
  if (candidate.projectionMode !== "SIMULATION_ONLY") {
    reasons.push("PROJECTION_MODE_NOT_SIMULATION_ONLY");
  }
  if (candidate.evidenceOnly !== true) {
    reasons.push("EVIDENCE_ONLY_FLAG_VIOLATED");
  }
  if (candidate.canOverrideCpuGate !== false) {
    reasons.push("CPU_GATE_OVERRIDE_FORBIDDEN");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    reasons.push("CUSTOMER_SAVINGS_OVERCLAIM");
  }
  if (candidate.acquisitionGateStatus !== "LOCKED_0_OF_5") {
    reasons.push("ACQUISITION_GATE_OVERCLAIM");
  }
  if (candidate.physicalBoardStatus !== "NEEDS_REAL_BOARD") {
    reasons.push("PHYSICAL_BOARD_STATUS_VIOLATED");
  }
  if (candidate.verticalScope !== "COMPUTE_SILICON_FIRST_VERTICAL") {
    reasons.push("VERTICAL_SCOPE_VIOLATED");
  }
  return reasons;
}

export function verifyM473EvalSpecPack(candidate: unknown): M473Verification {
  const reasons: string[] = [];
  if (!isPlainRecord(candidate)) {
    return { valid: false, reasons: ["NOT_A_RECORD"] };
  }
  if (candidate.contract !== M473_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M473_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.zeroExternalDependencies !== true) reasons.push("EXTERNAL_DEPENDENCIES_NOT_ZERO");
  if (candidate.honestyFooter !== M473_HONESTY_FOOTER) reasons.push("HONESTY_FOOTER_MISMATCH");
  reasons.push(...verifyHonestyMarkers(candidate.honesty));

  if (!Array.isArray(candidate.classSpecs) || candidate.classSpecs.length !== EVAL_CLASS_IDS.length) {
    reasons.push("CLASS_SPEC_COUNT_MISMATCH");
  } else {
    const seen = new Set<string>();
    for (const item of candidate.classSpecs) {
      if (!isPlainRecord(item) || typeof item.classId !== "string") {
        reasons.push("INVALID_CLASS_SPEC_ENTRY");
        continue;
      }
      seen.add(item.classId);
      if (!isPlainRecord(item.fiveTermWeights)) {
        reasons.push("MISSING_FIVE_TERM_WEIGHTS:" + item.classId);
      } else {
        const w = item.fiveTermWeights;
        const vals = [w.compute, w.memory, w.network, w.coordination, w.overhead];
        if (!vals.every((v) => typeof v === "number" && v > 0)) {
          reasons.push("INVALID_WEIGHT_VALUES:" + item.classId);
        } else {
          const sum = round12((vals as number[]).reduce((a, b) => a + b, 0));
          if (Math.abs(sum - 1) > 1e-9) {
            reasons.push("WEIGHT_SUM_NOT_ONE:" + item.classId);
          }
        }
      }
    }
    for (const expected of EVAL_CLASS_IDS) {
      if (!seen.has(expected)) reasons.push("MISSING_CLASS_SPEC:" + expected);
    }
  }

  const providedSha = candidate.specPackSha256;
  if (typeof providedSha !== "string" || !SHA256_HEX_RE.test(providedSha)) {
    reasons.push("INVALID_DIGEST_FORMAT");
  } else {
    const body = { ...candidate };
    delete body.specPackSha256;
    const recomputed = canonicalSha256(body);
    if (recomputed !== providedSha) {
      reasons.push("DIGEST_MISMATCH");
    }
  }

  return { valid: reasons.length === 0, reasons };
}
