/**
 * M516 - Typed, Immutable, SHA-256-Hashed Virtual Silicon Architecture Genome A_n
 * (Pass 2, PR 1 of 5, M511-M530 Shiyan Virtual Silicon Foundry - Blackwell
 * Reference Architecture & Recursive Architecture Builder).
 *
 * An architecture genome A_n is a five-parameter description of a virtual
 * accelerator configuration:
 *   tileComputeShare      share of the virtual tile/compute budget   -> matrix-mult surface
 *   cacheHierarchyShare   share of the virtual cache-hierarchy budget -> memory-hierarchy surface
 *   kvCacheBudgetShare    share of the virtual KV-cache budget        -> llm-inference-runtime surface
 *   fabricTopologyWeight  share of the virtual fabric budget          -> interconnect-network surface
 *   schedulerBatchPolicy  scheduler batching policy in [0, 1]
 *
 * The four resource shares form a strict simplex (each within
 * [SHARE_MIN, SHARE_MAX], summing to exactly 1 within SIMPLEX_TOLERANCE);
 * schedulerBatchPolicy is independently bounded to [0, 1]. Every genome is
 * deeply frozen and sealed with a canonical SHA-256 over its parameters,
 * generation index and parent genome hash, so any mutation is detectable.
 *
 * Honesty: genomes are PROFILE_B_VIRTUAL_REFERENCE descriptions evaluated only
 * by SIMULATION_ONLY models calibrated from CPU_LIVE measurements. They are not
 * physical silicon designs, nothing is measured on a GPU, and
 * canOverrideCpuGate is false. Profile A (CPU_LIVE) remains the sole live
 * customer execution substrate; Profile C (physical silicon) is NOT_ESTABLISHED.
 */
import { createHash } from "node:crypto";

export const M516_CONTRACT = "aethel.virtual-silicon-foundry.m516-architecture-genome/1" as const;
export const M516_MILESTONE = "M516" as const;
export const M516_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M516_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M516_PASS = "PASS_2_RECURSIVE_ARCHITECTURE_BUILDER" as const;
export const M516_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m516-architecture-genome.ts",
  "scripts/check-m516-architecture-genome.ts",
]);

export const M516_HONESTY_FOOTER: string =
  "CPU is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY (evidenceOnly=true, canOverrideCpuGate=false); 4D-SCP STUB_ONLY; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5); customer savings UNMEASURED_UNTIL_CUSTOMER_RUN; physical board \"needs real board\".";

export interface FoundryHonestyBlock {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly profileC: "NOT_ESTABLISHED";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly gpuAvailability: "NOT_AVAILABLE";
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly physicalSiliconClaimed: false;
  readonly liveAcceleratorPerformanceClaimed: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
}

export const FOUNDRY_HONESTY: FoundryHonestyBlock = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
  profileB: "PROFILE_B_VIRTUAL_REFERENCE",
  profileC: "NOT_ESTABLISHED",
  predictionMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  gpuAvailability: "NOT_AVAILABLE",
  hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  physicalSiliconClaimed: false,
  liveAcceleratorPerformanceClaimed: false,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
});

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

export const GENOME_PARAMETERS = Object.freeze([
  "tileComputeShare",
  "cacheHierarchyShare",
  "kvCacheBudgetShare",
  "fabricTopologyWeight",
  "schedulerBatchPolicy",
] as const);
export type GenomeParameter = (typeof GENOME_PARAMETERS)[number];

export const RESOURCE_SHARES = Object.freeze([
  "tileComputeShare",
  "cacheHierarchyShare",
  "kvCacheBudgetShare",
  "fabricTopologyWeight",
] as const);
export type ResourceShare = (typeof RESOURCE_SHARES)[number];

export const SHARE_MIN = 0.05 as const;
export const SHARE_MAX = 0.7 as const;
export const POLICY_MIN = 0 as const;
export const POLICY_MAX = 1 as const;
export const SIMPLEX_TOLERANCE = 1e-9 as const;

/** Surface coordinate per unit resource share (maps shares onto the CPU_LIVE-calibrated M393/M433 surface axes). */
export const SURFACE_SCALE: Readonly<Record<ResourceShare, number>> = Object.freeze({
  tileComputeShare: 2,
  cacheHierarchyShare: 1.2,
  kvCacheBudgetShare: 1.2,
  fabricTopologyWeight: 2,
});

export interface GenomeParameters {
  readonly tileComputeShare: number;
  readonly cacheHierarchyShare: number;
  readonly kvCacheBudgetShare: number;
  readonly fabricTopologyWeight: number;
  readonly schedulerBatchPolicy: number;
}

export interface ArchitectureGenome {
  readonly contract: typeof M516_CONTRACT;
  readonly genomeId: string;
  readonly generation: number;
  readonly profile: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly parameters: GenomeParameters;
  readonly parentGenomeSha256: string | null;
  readonly genomeSha256: string;
}

export interface GenomeValidation {
  readonly ok: boolean;
  readonly rejectionCodes: readonly string[];
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export function resourceShareSum(p: GenomeParameters): number {
  return p.tileComputeShare + p.cacheHierarchyShare + p.kvCacheBudgetShare + p.fabricTopologyWeight;
}

export function validateGenomeParameters(candidate: unknown): GenomeValidation {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { ok: false, rejectionCodes: ["PARAMETERS_NOT_OBJECT"] };
  for (const k of GENOME_PARAMETERS) {
    const v = candidate[k];
    if (typeof v !== "number" || !Number.isFinite(v)) codes.push("NON_FINITE_" + k);
  }
  for (const k of Object.keys(candidate)) if (!(GENOME_PARAMETERS as readonly string[]).includes(k)) codes.push("UNKNOWN_PARAMETER_" + k);
  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  const p = candidate as unknown as GenomeParameters;
  for (const k of RESOURCE_SHARES) {
    if (p[k] < SHARE_MIN - SIMPLEX_TOLERANCE) codes.push("SHARE_BELOW_MIN_" + k);
    if (p[k] > SHARE_MAX + SIMPLEX_TOLERANCE) codes.push("SHARE_ABOVE_MAX_" + k);
  }
  if (Math.abs(resourceShareSum(p) - 1) > SIMPLEX_TOLERANCE) codes.push("SIMPLEX_SUM_VIOLATION");
  if (p.schedulerBatchPolicy < POLICY_MIN || p.schedulerBatchPolicy > POLICY_MAX) codes.push("POLICY_OUT_OF_BOUNDS");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

function genomeBody(generation: number, parameters: GenomeParameters, parentGenomeSha256: string | null): Record<string, unknown> {
  return {
    contract: M516_CONTRACT,
    generation,
    profile: "PROFILE_B_VIRTUAL_REFERENCE",
    predictionMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    parameters: {
      tileComputeShare: parameters.tileComputeShare,
      cacheHierarchyShare: parameters.cacheHierarchyShare,
      kvCacheBudgetShare: parameters.kvCacheBudgetShare,
      fabricTopologyWeight: parameters.fabricTopologyWeight,
      schedulerBatchPolicy: parameters.schedulerBatchPolicy,
    },
    parentGenomeSha256,
  };
}

export class GenomeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenomeValidationError";
  }
}

export function createGenome(generation: number, raw: GenomeParameters, parentGenomeSha256: string | null): ArchitectureGenome {
  if (!Number.isInteger(generation) || generation < 0) throw new GenomeValidationError("invalid generation");
  if (parentGenomeSha256 !== null && !SHA256_RE.test(parentGenomeSha256)) throw new GenomeValidationError("invalid parent hash");
  if (generation === 0 && parentGenomeSha256 !== null) throw new GenomeValidationError("genesis genome must have null parent");
  if (generation > 0 && parentGenomeSha256 === null) throw new GenomeValidationError("non-genesis genome requires parent hash");
  const parameters: GenomeParameters = {
    tileComputeShare: round12(raw.tileComputeShare),
    cacheHierarchyShare: round12(raw.cacheHierarchyShare),
    kvCacheBudgetShare: round12(raw.kvCacheBudgetShare),
    fabricTopologyWeight: round12(raw.fabricTopologyWeight),
    schedulerBatchPolicy: round12(raw.schedulerBatchPolicy),
  };
  const v = validateGenomeParameters(parameters);
  if (!v.ok) throw new GenomeValidationError("invalid genome parameters: " + v.rejectionCodes.join(","));
  const body = genomeBody(generation, parameters, parentGenomeSha256);
  const genomeSha256 = canonicalSha256(body);
  return deepFreeze({
    ...(body as unknown as Omit<ArchitectureGenome, "genomeId" | "genomeSha256">),
    genomeId: "A" + String(generation) + "-" + genomeSha256.slice(0, 12),
    genomeSha256,
  });
}

/** Recomputes the seal and re-checks every structural, simplex, bounds and honesty invariant. */
export function verifyGenome(candidate: unknown): GenomeValidation {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { ok: false, rejectionCodes: ["GENOME_NOT_OBJECT"] };
  if (candidate.contract !== M516_CONTRACT) codes.push("CONTRACT_MISMATCH");
  if (candidate.profile !== "PROFILE_B_VIRTUAL_REFERENCE") codes.push("PROFILE_NOT_B_VIRTUAL_REFERENCE");
  if (candidate.predictionMode !== "SIMULATION_ONLY") codes.push("PREDICTION_MODE_NOT_SIMULATION_ONLY");
  if (candidate.evidenceOnly !== true) codes.push("EVIDENCE_ONLY_NOT_TRUE");
  if (candidate.canOverrideCpuGate !== false) codes.push("CAN_OVERRIDE_CPU_GATE_NOT_FALSE");
  const generation = candidate.generation;
  if (typeof generation !== "number" || !Number.isInteger(generation) || generation < 0) codes.push("INVALID_GENERATION");
  const parent = candidate.parentGenomeSha256;
  if (!(parent === null || (typeof parent === "string" && SHA256_RE.test(parent)))) codes.push("INVALID_PARENT_HASH");
  if (generation === 0 && parent !== null) codes.push("GENESIS_PARENT_NOT_NULL");
  if (typeof generation === "number" && generation > 0 && parent === null) codes.push("MISSING_PARENT_HASH");
  const pv = validateGenomeParameters(candidate.parameters);
  for (const c of pv.rejectionCodes) codes.push(c);
  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  const body = genomeBody(generation as number, candidate.parameters as unknown as GenomeParameters, parent as string | null);
  const expected = canonicalSha256(body);
  if (candidate.genomeSha256 !== expected) codes.push("GENOME_SEAL_MISMATCH");
  if (candidate.genomeId !== "A" + String(generation) + "-" + expected.slice(0, 12)) codes.push("GENOME_ID_MISMATCH");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

/** Genesis architecture A_0: balanced resource simplex with a neutral scheduler policy. */
export const A0_PARAMETERS: GenomeParameters = Object.freeze({
  tileComputeShare: 0.25,
  cacheHierarchyShare: 0.25,
  kvCacheBudgetShare: 0.25,
  fabricTopologyWeight: 0.25,
  schedulerBatchPolicy: 0.3,
});

export function buildGenesisGenome(): ArchitectureGenome {
  return createGenome(0, A0_PARAMETERS, null);
}

export interface M516Manifest {
  readonly contract: typeof M516_CONTRACT;
  readonly milestone: typeof M516_MILESTONE;
  readonly sequence: typeof M516_SEQUENCE;
  readonly pass: typeof M516_PASS;
  readonly prPosition: typeof M516_PR_POSITION;
  readonly genomeParameters: typeof GENOME_PARAMETERS;
  readonly constraints: Readonly<{
    resourceShares: typeof RESOURCE_SHARES;
    shareMin: number;
    shareMax: number;
    simplexSum: 1;
    simplexTolerance: number;
    policyMin: number;
    policyMax: number;
    surfaceScale: typeof SURFACE_SCALE;
  }>;
  readonly genesisGenome: ArchitectureGenome;
  readonly genesisVerified: boolean;
  readonly structuralRejectionProbes: readonly Readonly<{ probeId: string; rejected: boolean; rejectionCodes: readonly string[] }>[];
  readonly structuralRejectionCount: number;
  readonly structuralProbeCount: number;
  readonly allStructuralProbesRejected: boolean;
  readonly honesty: FoundryHonestyBlock;
  readonly honestyFooter: string;
  readonly m516ManifestSha256: string;
}

export function runM516StructuralProbes(): { probeId: string; rejected: boolean; rejectionCodes: readonly string[] }[] {
  const g = buildGenesisGenome();
  const probes: [string, unknown][] = [
    ["simplex-sum-above-one", { ...A0_PARAMETERS, tileComputeShare: 0.3 }],
    ["simplex-sum-below-one", { ...A0_PARAMETERS, cacheHierarchyShare: 0.2 }],
    ["share-below-min", { ...A0_PARAMETERS, kvCacheBudgetShare: 0.01, fabricTopologyWeight: 0.49 }],
    ["share-above-max", { ...A0_PARAMETERS, fabricTopologyWeight: 0.75, tileComputeShare: 0.05, cacheHierarchyShare: 0.1, kvCacheBudgetShare: 0.1 }],
    ["policy-above-one", { ...A0_PARAMETERS, schedulerBatchPolicy: 1.2 }],
    ["policy-negative", { ...A0_PARAMETERS, schedulerBatchPolicy: -0.1 }],
    ["non-finite-share", { ...A0_PARAMETERS, tileComputeShare: Number.NaN }],
    ["unknown-parameter", { ...A0_PARAMETERS, extraKnob: 0.1 }],
    ["mutated-parameter-seal", { ...g, parameters: { ...g.parameters, schedulerBatchPolicy: 0.31 } }],
    ["can-override-cpu-gate-true", { ...g, canOverrideCpuGate: true }],
    ["profile-a-claim", { ...g, profile: "PROFILE_A_CPU_LIVE" }],
    ["live-prediction-mode", { ...g, predictionMode: "LIVE_HARDWARE" }],
  ];
  return probes.map(([probeId, candidate]) => {
    const isParams = probeId !== "mutated-parameter-seal" && !probeId.startsWith("can-") && !probeId.startsWith("profile-") && !probeId.startsWith("live-");
    const v = isParams ? validateGenomeParameters(candidate) : verifyGenome(candidate);
    return { probeId, rejected: !v.ok, rejectionCodes: v.rejectionCodes };
  });
}

let cached: M516Manifest | null = null;

export function buildM516ManifestUncached(): M516Manifest {
  const genesisGenome = buildGenesisGenome();
  const probes = runM516StructuralProbes();
  const rejected = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M516_CONTRACT,
    milestone: M516_MILESTONE,
    sequence: M516_SEQUENCE,
    pass: M516_PASS,
    prPosition: M516_PR_POSITION,
    genomeParameters: GENOME_PARAMETERS,
    constraints: {
      resourceShares: RESOURCE_SHARES,
      shareMin: SHARE_MIN,
      shareMax: SHARE_MAX,
      simplexSum: 1 as const,
      simplexTolerance: SIMPLEX_TOLERANCE,
      policyMin: POLICY_MIN,
      policyMax: POLICY_MAX,
      surfaceScale: SURFACE_SCALE,
    },
    genesisGenome,
    genesisVerified: verifyGenome(genesisGenome).ok,
    structuralRejectionProbes: probes,
    structuralRejectionCount: rejected,
    structuralProbeCount: probes.length,
    allStructuralProbesRejected: rejected === probes.length,
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M516_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m516ManifestSha256: canonicalSha256(body) });
}

export function buildM516Manifest(): M516Manifest {
  if (cached === null) cached = buildM516ManifestUncached();
  return cached;
}

export function verifyM516Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const expected = buildM516Manifest();
  const { m516ManifestSha256, ...rest } = candidate;
  const codes: string[] = [];
  if (canonicalSha256(rest) !== m516ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const { m516ManifestSha256: expectedSeal, ...expectedRest } = expected;
  if (expectedSeal !== expected.m516ManifestSha256) codes.push("EXPECTED_SEAL_INCONSISTENT");
  if (canonicalSha256(rest) !== canonicalSha256(expectedRest)) codes.push("MANIFEST_CONTENT_MISMATCH");
  if (candidate.allStructuralProbesRejected !== true) codes.push("STRUCTURAL_PROBES_NOT_ALL_REJECTED");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
