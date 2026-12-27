/**
 * M517 - Tangent-Guided Architecture Delta Proposer (Delta A)
 * (Pass 2, PR 2 of 5, M511-M530 Shiyan Virtual Silicon Foundry - Blackwell
 * Reference Architecture & Recursive Architecture Builder).
 *
 * Defines the deterministic CPU_LIVE-calibrated proxy evaluator for a virtual
 * architecture genome A_n and proposes bounded candidate deltas Delta A from
 * local sensitivity gradients of the five-term Value objective:
 *
 *   Value(A) = U(A) / (C(A) + M(A) + N(A) + K(A) + O(A))
 *
 *   C  compute term       = equivalent-linear predicted cost ratio, matrix-mult
 *   M  memory term        = equivalent-linear predicted cost ratio, memory-hierarchy
 *   N  network term       = equivalent-linear predicted cost ratio, interconnect-network
 *   K  coordination term  = equivalent-linear predicted cost ratio, llm-inference-runtime
 *   O  overhead term      = scheduler batching overhead (launch vs. batch-latency trade-off)
 *   U  verified useful computation = 1 - scheduler staleness penalty
 *
 * The four cost terms come from the M433 equivalent-linear model calibrated
 * strictly on CPU_LIVE training probes. Local sensitivities use the M433 local
 * tangent modulus of each class at the genome's surface coordinate (for the
 * LOG_COST_RATIO domain the modulus is d log(cost) / ds, converted to
 * d cost / ds by multiplying by the predicted cost ratio). Resource-share
 * gradients are projected onto the simplex tangent plane (zero-sum), so every
 * proposed delta preserves the simplex; deltas are scaled so the largest
 * component equals the generation trust radius and clipped to the share and
 * policy bounds.
 *
 * Honesty: proposals are SIMULATION_ONLY Profile B virtual-reference
 * candidates. A proposal is never a promotion; only the M518 verifier can
 * promote. Nothing is measured on a GPU and canOverrideCpuGate is false.
 */
import {
  calibrateEquivalentLinear,
  predictEquivalentLinear,
  tangentModulus,
  classCalibration,
  type EquivalentLinearCalibration,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  FOUNDRY_HONESTY,
  GENOME_PARAMETERS,
  M516_HONESTY_FOOTER,
  POLICY_MAX,
  POLICY_MIN,
  RESOURCE_SHARES,
  SHARE_MAX,
  SHARE_MIN,
  SURFACE_SCALE,
  canonicalSha256,
  createGenome,
  deepFreeze,
  isRecord,
  round12,
  validateGenomeParameters,
  verifyGenome,
  type ArchitectureGenome,
  type FoundryHonestyBlock,
  type GenomeParameter,
  type GenomeParameters,
  type ResourceShare,
} from "./m516-architecture-genome";

export const M517_CONTRACT = "aethel.virtual-silicon-foundry.m517-tangent-architecture-delta-proposer/1" as const;
export const M517_MILESTONE = "M517" as const;
export const M517_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M517_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m517-delta-proposer.ts",
  "scripts/check-m517-delta-proposer.ts",
]);

export const VALUE_FORMULA =
  "Value(A) = U(A) / (Compute(A) + Memory(A) + Network(A) + Coordination(A) + Overhead(A))" as const;

export const SHARE_TO_CLASS: Readonly<Record<ResourceShare, BenchmarkClassId>> = Object.freeze({
  tileComputeShare: "matrix-mult",
  cacheHierarchyShare: "memory-hierarchy",
  kvCacheBudgetShare: "llm-inference-runtime",
  fabricTopologyWeight: "interconnect-network",
});

export const OVERHEAD_LAUNCH = 0.12 as const;
export const OVERHEAD_BATCH_LATENCY = 0.1 as const;
export const STALENESS_WEIGHT = 0.05 as const;

export interface ProxyEvaluation {
  readonly genomeSha256: string;
  readonly surfaces: Readonly<Record<ResourceShare, number>>;
  readonly computeTerm: number;
  readonly memoryTerm: number;
  readonly networkTerm: number;
  readonly coordinationTerm: number;
  readonly overheadTerm: number;
  readonly usefulComputation: number;
  readonly totalCost: number;
  readonly fiveTermValue: number;
  readonly evaluator: "CPU_LIVE_CALIBRATED_EQUIVALENT_LINEAR_PROXY";
  readonly predictionMode: "SIMULATION_ONLY";
}

let calibrationCache: EquivalentLinearCalibration | null = null;
export function foundryCalibration(): EquivalentLinearCalibration {
  if (calibrationCache === null) calibrationCache = calibrateEquivalentLinear();
  return calibrationCache;
}

export function surfaceOf(p: GenomeParameters, share: ResourceShare): number {
  return p[share] * SURFACE_SCALE[share];
}

export function overheadTerm(policy: number): number {
  return OVERHEAD_LAUNCH / (1 + 3 * policy) + OVERHEAD_BATCH_LATENCY * policy * policy;
}

export function usefulComputation(policy: number): number {
  return 1 - STALENESS_WEIGHT * policy * policy;
}

export function evaluateGenomeProxy(genome: ArchitectureGenome): ProxyEvaluation {
  const cal = foundryCalibration();
  const p = genome.parameters;
  const surfaces = {
    tileComputeShare: surfaceOf(p, "tileComputeShare"),
    cacheHierarchyShare: surfaceOf(p, "cacheHierarchyShare"),
    kvCacheBudgetShare: surfaceOf(p, "kvCacheBudgetShare"),
    fabricTopologyWeight: surfaceOf(p, "fabricTopologyWeight"),
  };
  const computeTerm = predictEquivalentLinear(cal, "matrix-mult", surfaces.tileComputeShare);
  const memoryTerm = predictEquivalentLinear(cal, "memory-hierarchy", surfaces.cacheHierarchyShare);
  const networkTerm = predictEquivalentLinear(cal, "interconnect-network", surfaces.fabricTopologyWeight);
  const coordinationTerm = predictEquivalentLinear(cal, "llm-inference-runtime", surfaces.kvCacheBudgetShare);
  const overhead = overheadTerm(p.schedulerBatchPolicy);
  const useful = usefulComputation(p.schedulerBatchPolicy);
  const totalCost = computeTerm + memoryTerm + networkTerm + coordinationTerm + overhead;
  return deepFreeze({
    genomeSha256: genome.genomeSha256,
    surfaces: {
      tileComputeShare: round12(surfaces.tileComputeShare),
      cacheHierarchyShare: round12(surfaces.cacheHierarchyShare),
      kvCacheBudgetShare: round12(surfaces.kvCacheBudgetShare),
      fabricTopologyWeight: round12(surfaces.fabricTopologyWeight),
    },
    computeTerm: round12(computeTerm),
    memoryTerm: round12(memoryTerm),
    networkTerm: round12(networkTerm),
    coordinationTerm: round12(coordinationTerm),
    overheadTerm: round12(overhead),
    usefulComputation: round12(useful),
    totalCost: round12(totalCost),
    fiveTermValue: round12(useful / totalCost),
    evaluator: "CPU_LIVE_CALIBRATED_EQUIVALENT_LINEAR_PROXY",
    predictionMode: "SIMULATION_ONLY",
  });
}

/** d(cost ratio)/d(surface) from the local tangent modulus of the equivalent-linear model. */
export function costSurfaceSlope(classId: BenchmarkClassId, surface: number): number {
  const cal = foundryCalibration();
  const modulus = tangentModulus(cal, classId, surface);
  const domain = classCalibration(cal, classId).selectedDomain;
  const predicted = predictEquivalentLinear(cal, classId, surface);
  return domain === "LOG_COST_RATIO" ? predicted * modulus : modulus;
}

export type SensitivityVector = Readonly<Record<GenomeParameter, number>>;

export interface ValueSensitivity {
  readonly genomeSha256: string;
  readonly rawGradient: SensitivityVector;
  readonly simplexProjectedGradient: SensitivityVector;
  readonly tangentModuli: Readonly<Record<ResourceShare, number>>;
  readonly finiteDifferenceMaxAbsError: number;
  readonly sensitivitySource: "M433_EQUIVALENT_LINEAR_LOCAL_TANGENT_MODULUS";
}

function rawValue(p: GenomeParameters): number {
  const cal = foundryCalibration();
  const c = predictEquivalentLinear(cal, "matrix-mult", surfaceOf(p, "tileComputeShare"));
  const m = predictEquivalentLinear(cal, "memory-hierarchy", surfaceOf(p, "cacheHierarchyShare"));
  const n = predictEquivalentLinear(cal, "interconnect-network", surfaceOf(p, "fabricTopologyWeight"));
  const k = predictEquivalentLinear(cal, "llm-inference-runtime", surfaceOf(p, "kvCacheBudgetShare"));
  return usefulComputation(p.schedulerBatchPolicy) / (c + m + n + k + overheadTerm(p.schedulerBatchPolicy));
}

export function valueSensitivity(genome: ArchitectureGenome): ValueSensitivity {
  const cal = foundryCalibration();
  const p = genome.parameters;
  const ev = evaluateGenomeProxy(genome);
  const total = ev.computeTerm + ev.memoryTerm + ev.networkTerm + ev.coordinationTerm + ev.overheadTerm;
  const useful = ev.usefulComputation;
  const moduli = {} as Record<ResourceShare, number>;
  const grad = {} as Record<GenomeParameter, number>;
  for (const share of RESOURCE_SHARES) {
    const classId = SHARE_TO_CLASS[share];
    const s = surfaceOf(p, share);
    moduli[share] = tangentModulus(cal, classId, s);
    const dCostDShare = costSurfaceSlope(classId, s) * SURFACE_SCALE[share];
    // dV/dx = -U * dCost/dx / total^2
    grad[share] = (-useful * dCostDShare) / (total * total);
  }
  const policy = p.schedulerBatchPolicy;
  const dOverhead = (-3 * OVERHEAD_LAUNCH) / ((1 + 3 * policy) * (1 + 3 * policy)) + 2 * OVERHEAD_BATCH_LATENCY * policy;
  const dUseful = -2 * STALENESS_WEIGHT * policy;
  grad.schedulerBatchPolicy = dUseful / total - (useful * dOverhead) / (total * total);

  const mean = RESOURCE_SHARES.reduce((acc, k) => acc + grad[k], 0) / RESOURCE_SHARES.length;
  const projected = {} as Record<GenomeParameter, number>;
  for (const share of RESOURCE_SHARES) projected[share] = grad[share] - mean;
  projected.schedulerBatchPolicy = grad.schedulerBatchPolicy;

  // Cross-check against central finite differences of the proxy Value.
  const h = 1e-6;
  let maxErr = 0;
  for (const key of GENOME_PARAMETERS) {
    // Left one-sided difference: the equivalent-linear tangent modulus is
    // left-continuous at interior knots, and genomes can land exactly on knots.
    const minus = { ...p, [key]: p[key] - h };
    const fd = (rawValue(p) - rawValue(minus)) / h;
    // Finite differences straddle knots are excluded by using a small step; compare raw gradient.
    maxErr = Math.max(maxErr, Math.abs(fd - grad[key]));
  }

  const roundVec = (v: Record<GenomeParameter, number>): SensitivityVector =>
    Object.freeze({
      tileComputeShare: round12(v.tileComputeShare),
      cacheHierarchyShare: round12(v.cacheHierarchyShare),
      kvCacheBudgetShare: round12(v.kvCacheBudgetShare),
      fabricTopologyWeight: round12(v.fabricTopologyWeight),
      schedulerBatchPolicy: round12(v.schedulerBatchPolicy),
    });

  return deepFreeze({
    genomeSha256: genome.genomeSha256,
    rawGradient: roundVec(grad),
    simplexProjectedGradient: roundVec(projected),
    tangentModuli: {
      tileComputeShare: round12(moduli.tileComputeShare),
      cacheHierarchyShare: round12(moduli.cacheHierarchyShare),
      kvCacheBudgetShare: round12(moduli.kvCacheBudgetShare),
      fabricTopologyWeight: round12(moduli.fabricTopologyWeight),
    },
    finiteDifferenceMaxAbsError: round12(maxErr),
    sensitivitySource: "M433_EQUIVALENT_LINEAR_LOCAL_TANGENT_MODULUS",
  });
}

export type DeltaKind = "TANGENT_ASCENT" | "TANGENT_HALF_STEP" | "ANTI_TANGENT_CONTROL" | "POLICY_OVERSHOOT_CONTROL";

export interface ArchitectureDelta {
  readonly contract: typeof M517_CONTRACT;
  readonly deltaId: string;
  readonly kind: DeltaKind;
  readonly parentGenomeSha256: string;
  readonly parentGeneration: number;
  readonly trustRadius: number;
  readonly delta: SensitivityVector;
  readonly candidateParameters: GenomeParameters;
  readonly simplexPreserved: boolean;
  readonly boundsRespected: boolean;
  readonly clippedToBounds: boolean;
  readonly proposalOnly: true;
  readonly promoted: false;
  readonly predictionMode: "SIMULATION_ONLY";
  readonly canOverrideCpuGate: false;
  readonly deltaSha256: string;
}

export const TRUST_RADII: readonly number[] = Object.freeze([0.06, 0.05, 0.04, 0.03, 0.025]);

function buildDelta(
  parent: ArchitectureGenome,
  kind: DeltaKind,
  trustRadius: number,
  direction: Record<GenomeParameter, number>,
  scaleOverride?: number,
): ArchitectureDelta {
  const p = parent.parameters;
  const maxAbs = Math.max(...GENOME_PARAMETERS.map((k) => Math.abs(direction[k])));
  const scale = scaleOverride ?? (maxAbs > 0 ? trustRadius / maxAbs : 0);
  const candidate = {} as Record<GenomeParameter, number>;
  let clipped = false;
  for (const k of GENOME_PARAMETERS) {
    let v = p[k] + direction[k] * scale;
    const lo = k === "schedulerBatchPolicy" ? POLICY_MIN : SHARE_MIN;
    const hi = k === "schedulerBatchPolicy" ? POLICY_MAX : SHARE_MAX;
    if (v < lo) {
      v = lo;
      clipped = true;
    }
    if (v > hi) {
      v = hi;
      clipped = true;
    }
    candidate[k] = v;
  }
  if (clipped) {
    // Re-project resource shares onto the simplex after clipping by distributing the residual
    // across unclipped shares proportionally to their slack.
    const sum = RESOURCE_SHARES.reduce((a, k) => a + candidate[k], 0);
    const residual = 1 - sum;
    if (Math.abs(residual) > 0) {
      const adjustable = RESOURCE_SHARES.filter((k) => candidate[k] > SHARE_MIN + 1e-12 && candidate[k] < SHARE_MAX - 1e-12);
      const slack = adjustable.reduce((a, k) => a + (residual > 0 ? SHARE_MAX - candidate[k] : candidate[k] - SHARE_MIN), 0);
      if (slack > 0) for (const k of adjustable) candidate[k] += residual * ((residual > 0 ? SHARE_MAX - candidate[k] : candidate[k] - SHARE_MIN) / slack);
    }
  }
  const candidateParameters: GenomeParameters = {
    tileComputeShare: round12(candidate.tileComputeShare),
    cacheHierarchyShare: round12(candidate.cacheHierarchyShare),
    kvCacheBudgetShare: round12(candidate.kvCacheBudgetShare),
    fabricTopologyWeight: round12(candidate.fabricTopologyWeight),
    schedulerBatchPolicy: round12(candidate.schedulerBatchPolicy),
  };
  // Correct rounding drift on the simplex with the largest share.
  const drift = round12(1 - (candidateParameters.tileComputeShare + candidateParameters.cacheHierarchyShare + candidateParameters.kvCacheBudgetShare + candidateParameters.fabricTopologyWeight));
  const fixed: GenomeParameters = drift === 0 ? candidateParameters : { ...candidateParameters, tileComputeShare: round12(candidateParameters.tileComputeShare + drift) };
  const delta = {
    tileComputeShare: round12(fixed.tileComputeShare - p.tileComputeShare),
    cacheHierarchyShare: round12(fixed.cacheHierarchyShare - p.cacheHierarchyShare),
    kvCacheBudgetShare: round12(fixed.kvCacheBudgetShare - p.kvCacheBudgetShare),
    fabricTopologyWeight: round12(fixed.fabricTopologyWeight - p.fabricTopologyWeight),
    schedulerBatchPolicy: round12(fixed.schedulerBatchPolicy - p.schedulerBatchPolicy),
  };
  const v = validateGenomeParameters(fixed);
  const body = {
    contract: M517_CONTRACT,
    kind,
    parentGenomeSha256: parent.genomeSha256,
    parentGeneration: parent.generation,
    trustRadius,
    delta,
    candidateParameters: fixed,
    simplexPreserved: v.ok || !v.rejectionCodes.includes("SIMPLEX_SUM_VIOLATION"),
    boundsRespected: v.ok,
    clippedToBounds: clipped,
    proposalOnly: true as const,
    promoted: false as const,
    predictionMode: "SIMULATION_ONLY" as const,
    canOverrideCpuGate: false as const,
  };
  const deltaSha256 = canonicalSha256(body);
  return deepFreeze({ ...body, deltaId: "dA-" + kind + "-" + deltaSha256.slice(0, 10), deltaSha256 });
}

/**
 * Proposes the candidate set for one generation: full and half tangent-ascent
 * steps plus two deliberately non-improving control proposals (anti-tangent and
 * policy overshoot). Controls are real proposals that the verifier must judge;
 * they exist so rollback behaviour is exercised and recorded honestly.
 */
export function proposeArchitectureDeltas(parent: ArchitectureGenome, trustRadius: number): readonly ArchitectureDelta[] {
  if (!verifyGenome(parent).ok) throw new Error("parent genome failed verification");
  const sens = valueSensitivity(parent);
  const g = sens.simplexProjectedGradient;
  const ascent: Record<GenomeParameter, number> = {
    tileComputeShare: g.tileComputeShare,
    cacheHierarchyShare: g.cacheHierarchyShare,
    kvCacheBudgetShare: g.kvCacheBudgetShare,
    fabricTopologyWeight: g.fabricTopologyWeight,
    schedulerBatchPolicy: g.schedulerBatchPolicy,
  };
  const anti: Record<GenomeParameter, number> = {
    tileComputeShare: -ascent.tileComputeShare,
    cacheHierarchyShare: -ascent.cacheHierarchyShare,
    kvCacheBudgetShare: -ascent.kvCacheBudgetShare,
    fabricTopologyWeight: -ascent.fabricTopologyWeight,
    schedulerBatchPolicy: -ascent.schedulerBatchPolicy,
  };
  const overshoot: Record<GenomeParameter, number> = {
    tileComputeShare: 0,
    cacheHierarchyShare: 0,
    kvCacheBudgetShare: 0,
    fabricTopologyWeight: 0,
    schedulerBatchPolicy: 1,
  };
  return Object.freeze([
    buildDelta(parent, "TANGENT_ASCENT", trustRadius, ascent),
    buildDelta(parent, "TANGENT_HALF_STEP", trustRadius / 2, ascent),
    buildDelta(parent, "ANTI_TANGENT_CONTROL", trustRadius, anti),
    buildDelta(parent, "POLICY_OVERSHOOT_CONTROL", trustRadius, overshoot, 0.35),
  ]);
}

export function applyDelta(parent: ArchitectureGenome, delta: ArchitectureDelta): ArchitectureGenome {
  if (delta.parentGenomeSha256 !== parent.genomeSha256) throw new Error("delta parent mismatch");
  return createGenome(parent.generation + 1, delta.candidateParameters, parent.genomeSha256);
}

export function verifyArchitectureDelta(candidate: unknown, parent: ArchitectureGenome): { ok: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { ok: false, rejectionCodes: ["DELTA_NOT_OBJECT"] };
  const codes: string[] = [];
  const { deltaId, deltaSha256, ...body } = candidate;
  if (canonicalSha256(body) !== deltaSha256) codes.push("DELTA_SEAL_MISMATCH");
  if (candidate.parentGenomeSha256 !== parent.genomeSha256) codes.push("DELTA_PARENT_MISMATCH");
  if (candidate.proposalOnly !== true || candidate.promoted !== false) codes.push("DELTA_CLAIMS_PROMOTION");
  if (candidate.canOverrideCpuGate !== false) codes.push("CAN_OVERRIDE_CPU_GATE_NOT_FALSE");
  const v = validateGenomeParameters(candidate.candidateParameters);
  for (const c of v.rejectionCodes) codes.push(c);
  if (typeof deltaId !== "string") codes.push("DELTA_ID_MISSING");
  return { ok: codes.length === 0, rejectionCodes: codes };
}

export interface M517Manifest {
  readonly contract: typeof M517_CONTRACT;
  readonly milestone: typeof M517_MILESTONE;
  readonly prPosition: typeof M517_PR_POSITION;
  readonly valueFormula: typeof VALUE_FORMULA;
  readonly calibrationDigestSha256: string;
  readonly parentGenome: ArchitectureGenome;
  readonly parentEvaluation: ProxyEvaluation;
  readonly sensitivity: ValueSensitivity;
  readonly proposals: readonly Readonly<{ delta: ArchitectureDelta; candidateGenomeSha256: string; candidateFiveTermValue: number; predictedValueDelta: number }>[];
  readonly allProposalsBounded: boolean;
  readonly allProposalsSimplexPreserved: boolean;
  readonly allProposalsUnpromoted: boolean;
  readonly honesty: FoundryHonestyBlock;
  readonly honestyFooter: typeof M516_HONESTY_FOOTER;
  readonly m517ManifestSha256: string;
}

export function buildM517ManifestUncached(parent: ArchitectureGenome): M517Manifest {
  const proposals = proposeArchitectureDeltas(parent, TRUST_RADII[Math.min(parent.generation, TRUST_RADII.length - 1)]);
  const parentEvaluation = evaluateGenomeProxy(parent);
  const rows = proposals.map((delta) => {
    const child = applyDelta(parent, delta);
    const ev = evaluateGenomeProxy(child);
    return {
      delta,
      candidateGenomeSha256: child.genomeSha256,
      candidateFiveTermValue: ev.fiveTermValue,
      predictedValueDelta: round12(ev.fiveTermValue - parentEvaluation.fiveTermValue),
    };
  });
  const body = {
    contract: M517_CONTRACT,
    milestone: M517_MILESTONE,
    prPosition: M517_PR_POSITION,
    valueFormula: VALUE_FORMULA,
    calibrationDigestSha256: foundryCalibration().calibrationDigestSha256,
    parentGenome: parent,
    parentEvaluation,
    sensitivity: valueSensitivity(parent),
    proposals: rows,
    allProposalsBounded: proposals.every((d) => d.boundsRespected),
    allProposalsSimplexPreserved: proposals.every((d) => d.simplexPreserved),
    allProposalsUnpromoted: proposals.every((d) => d.promoted === false && d.proposalOnly === true),
    honesty: FOUNDRY_HONESTY,
    honestyFooter: M516_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m517ManifestSha256: canonicalSha256(body) });
}
