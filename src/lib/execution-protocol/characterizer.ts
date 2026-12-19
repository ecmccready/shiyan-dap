/**
 * aethel.execution/1 — Workload characterization schema (Plane A: DECLARE -> CHARACTERIZE).
 *
 * Normalizes every declared workload, across all 5 live CPU/BYOB families and all 4 virtual-silicon/tetrix
 * regimes (sparse, medium, dense, relational), into one canonical WorkloadProfile.
 */
import { buildTetrixFourRegimeSuite, type TetrixWorkloadSpec } from "../sierpinski-tetrix";
import {
  CPU_FAMILY_IDS,
  deepFreeze,
  hashOf,
  isCpuFamilyId,
  isVirtualFamilyId,
  providerClassOfFamily,
  round6,
  type DeclaredWorkload,
  type DensityBucket,
  type ExecutionFamilyId,
  type ExecutionObjective,
  type ProviderClass,
  type VirtualRegime,
} from "./contract";
import { cpuInputSha256, cpuStructureMeasures, generateCpuInput, cpuDistributionOf,
  registerCpuDistribution,
} from "./cpu-kernels";

export interface WorkloadProfile {
  readonly schema: "aethel.execution-workload-profile/1";
  readonly workloadId: string;
  readonly familyId: ExecutionFamilyId;
  readonly providerClass: ProviderClass;
  readonly objective: ExecutionObjective;
  readonly problemSize: number;
  readonly sparsityRatio: number;
  readonly relationalDensity: number;
  readonly arithmeticClass: string;
  readonly determinismSeed: number;
  readonly inputSha256: string;
  readonly densityBucket: DensityBucket;
  readonly regime: VirtualRegime | null;
  readonly signature: string;
  readonly profileSha256: string;
}

const ARITHMETIC_CLASS: Readonly<Record<ExecutionFamilyId, string>> = Object.freeze({
  "int-matmul": "int32_wrapping_dense_linear_algebra",
  "int-gram": "int32_wrapping_dense_linear_algebra",
  "int-sort": "int32_signed_ordering",
  "modp-convolution": "modp_exact_polynomial",
  "modp-poly-square": "modp_exact_polynomial",
  scp4d_fsd: "int32_4dscp_decision_stream",
  scp4d_ede: "int32_4dscp_decision_stream",
  tetrix_vertex_bridged: "int32_4dscp_decision_stream",
  tetrix_cavity_hubbed: "int32_4dscp_decision_stream",
});

export function tetrixWorkloadForRegime(regime: VirtualRegime): TetrixWorkloadSpec {
  const found = buildTetrixFourRegimeSuite().find((w) => w.regime === regime);
  if (!found) throw new Error("unknown virtual regime: " + regime);
  return found;
}

function cpuDensityBucket(familyId: string, size: number): DensityBucket {
  if (familyId === "int-sort") return size < 20000 ? "sparse" : size < 100000 ? "medium" : "dense";
  if (familyId === "modp-convolution" || familyId === "modp-poly-square") return size < 256 ? "sparse" : size < 1024 ? "medium" : "dense";
  return size < 64 ? "sparse" : size < 128 ? "medium" : "dense";
}

export function signatureOf(familyId: ExecutionFamilyId, objective: ExecutionObjective, bucket: DensityBucket): string {
  return familyId + "|" + objective + "|" + bucket;
}

export function characterizeWorkload(declared: DeclaredWorkload): WorkloadProfile {
  const expectedClass = providerClassOfFamily(declared.familyId);
  let problemSize = declared.problemSize;
  let sparsityRatio = 0;
  let relationalDensity = 0;
  let inputSha256 = "";
  let densityBucket: DensityBucket;
  let regime: VirtualRegime | null = null;

  if (isCpuFamilyId(declared.familyId)) {
    registerCpuDistribution(declared.workloadId, declared.distribution);
    const input = generateCpuInput(declared.familyId, declared.problemSize, declared.determinismSeed, cpuDistributionOf(declared.workloadId));
    const m = cpuStructureMeasures(declared.familyId, input);
    sparsityRatio = m.sparsityRatio;
    relationalDensity = m.relationalDensity;
    inputSha256 = cpuInputSha256(input);
    densityBucket = cpuDensityBucket(declared.familyId, declared.problemSize);
  } else if (isVirtualFamilyId(declared.familyId)) {
    if (!declared.regime) throw new Error("virtual research workload requires a regime");
    regime = declared.regime;
    const w = tetrixWorkloadForRegime(regime);
    problemSize = w.cfgD;
    sparsityRatio = round6(1 - w.expectedChurnFraction);
    const fanTargets = w.fanoutRules.reduce((acc, r) => acc + r.targets.length, 0);
    relationalDensity = w.modeRelations ? round6(Math.min(1, fanTargets / Math.max(1, w.cfgD * 4))) : 0;
    inputSha256 = hashOf({
      id: w.id,
      seed: w.seed,
      cfgD: w.cfgD,
      frames: w.frames,
      threshold: w.threshold,
      modeRelations: w.modeRelations,
      fanoutRules: w.fanoutRules,
      beats: w.beats,
    });
    densityBucket = regime;
  } else {
    throw new Error("unknown family: " + String(declared.familyId));
  }

  const core = {
    schema: "aethel.execution-workload-profile/1" as const,
    workloadId: declared.workloadId,
    familyId: declared.familyId,
    providerClass: expectedClass,
    objective: declared.objective,
    problemSize,
    sparsityRatio,
    relationalDensity,
    arithmeticClass: ARITHMETIC_CLASS[declared.familyId],
    determinismSeed: declared.determinismSeed,
    inputSha256,
    densityBucket,
    regime,
    signature: signatureOf(declared.familyId, declared.objective, densityBucket),
  };
  return deepFreeze({ ...core, profileSha256: hashOf(core) });
}

export const CPU_CHARACTERIZATION_FAMILIES = CPU_FAMILY_IDS;
