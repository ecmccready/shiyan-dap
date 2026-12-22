/**
 * M194 - MultiscaleVirtualChipWorkbench (aethel.multiscale-virtual-chip/1).
 *
 * For each of the five CPU_LIVE workload families:
 *   1. run the real deterministic M180 CPU_LIVE baseline kernel and verify it bit-exactly against
 *      the independent M172 reference oracle (measured host CPU time);
 *   2. compute a deterministic, bit-reproducible CELL -> CLUSTER -> GLOBAL architectural
 *      differentiation profile from explicit operation-count and memory-footprint formulas plus the
 *      declared topology constants (zero random numbers, zero wall-clock inputs).
 *
 * Every architectural number is SIMULATION_ONLY, evidenceOnly: true, SIMULATION_ONLY_MODEL and
 * NOT_A_PHYSICAL_CHIP_BENCHMARK, and is paired with the real CPU_LIVE baseline reference.
 * Simulation outputs are never counted as CPU_LIVE outcomes.
 */
import {
  baselineStrategyId,
  executeMeasured,
  makeWorkload,
  verifyIndependently,
  warmJit,
  type ProofWorkload,
} from "../autonomous-optimization-proof/cpu-live-runner";
import { DEFAULT_PROOF_FAMILIES } from "../autonomous-optimization-proof/proof";
import {
  BYTES_PER_ELEMENT,
  CORE_VALUE_METRIC,
  CPU_LIVE_BASELINE_SCHEMA,
  FIXED_EVALUATION_SEED,
  HARDWARE_PATHWAY_REQUIREMENTS,
  HONEST_BOUNDARIES,
  MULTISCALE_ANNEX_SCHEMA,
  MULTISCALE_EVALUATION_SCHEMA,
  MULTISCALE_FAMILY_PROFILE_SCHEMA,
  MULTISCALE_REPORT_SCHEMA,
  MULTISCALE_TOPOLOGY,
  MULTISCALE_VIRTUAL_CHIP_CONTRACT,
  MultiscaleError,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
  canonicalJson,
  deepFreeze,
  hashOf,
  isCpuFamilyId,
  isSha256Hex,
  nominalParallelCapacity,
  round3,
  round6,
  sealAnnex,
  sealFamilyProfile,
  sealReport,
  sealScaleEvaluation,
  type AnnexBindingInput,
  type BottleneckClassification,
  type CpuFamilyId,
  type CpuLiveBaselineReference,
  type CpuLivePortfolioBaseline,
  type ModeledCostBreakdown,
  type MultiscaleDifferentiationReport,
  type MultiscaleDifferentiationReportPayload,
  type MultiscaleFamilyProfile,
  type MultiscaleTopologySpec,
  type ProofAcceptanceAnnex,
  type ScaleEvaluationRecord,
  type ScaleTier,
  type WorkloadStructureProfile,
} from "./contract";

const BASELINE_REPEATS = 3;

let jitWarmed = false;
function ensureJitWarmed(): void {
  if (jitWarmed) return;
  warmJit(VALID_CPU_FAMILIES);
  jitWarmed = true;
}

export function defaultSizeFor(familyId: CpuFamilyId): number {
  return DEFAULT_PROOF_FAMILIES.find((f) => f.familyId === familyId)?.size ?? 128;
}

const TENANT_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function requireTenantId(tenantId: unknown): string {
  if (typeof tenantId !== "string" || !TENANT_RE.test(tenantId.trim())) {
    throw new MultiscaleError("INVALID_TENANT", "tenantId must be a non-empty identifier.", 422);
  }
  return tenantId.trim();
}

function inputElementCount(w: ProofWorkload): number {
  const i = w.input;
  switch (i.kind) {
    case "matrix-pair":
      return i.a.length + i.b.length;
    case "matrix":
      return i.a.length;
    case "vector":
      return i.data.length;
    case "poly-pair":
      return i.a.length + i.b.length;
    case "poly":
      return i.a.length;
  }
}

/** Deterministic workload structure from explicit operation and memory-footprint formulas. */
export function workloadStructure(familyId: CpuFamilyId, size: number, inputElements: number): WorkloadStructureProfile {
  const n = size;
  const B = BYTES_PER_ELEMENT;
  let ops = 0;
  let outElements = 0;
  let operationFormula = "";
  let memoryFootprintFormula = "";
  let structureClass: WorkloadStructureProfile["structureClass"] = "COMPUTE_DENSE";
  let communicationPattern: WorkloadStructureProfile["communicationPattern"] = "TILED_2D_HALO_EXCHANGE";
  let crossPartitionDependency = 0;
  switch (familyId) {
    case "int-matmul":
      ops = n * n * n;
      outElements = n * n;
      operationFormula = "n^3 multiply-accumulate operations";
      memoryFootprintFormula = "4 * (2*n^2 inputs + n^2 output) bytes";
      structureClass = "COMPUTE_DENSE";
      communicationPattern = "TILED_2D_HALO_EXCHANGE";
      crossPartitionDependency = 0.25;
      break;
    case "int-gram":
      ops = n * n * n;
      outElements = n * n;
      operationFormula = "n^3 multiply-accumulate operations (A^T A)";
      memoryFootprintFormula = "4 * (n^2 input + n^2 output) bytes";
      structureClass = "COMPUTE_DENSE";
      communicationPattern = "GRAM_SYMMETRIC_REDUCTION";
      crossPartitionDependency = 0.3;
      break;
    case "int-sort":
      ops = n * Math.ceil(Math.log2(n));
      outElements = n;
      operationFormula = "n * ceil(log2 n) compare operations";
      memoryFootprintFormula = "4 * (n input + n output) bytes";
      structureClass = "COMPARISON_MEMORY";
      communicationPattern = "DISTRIBUTED_SORT_ALL_TO_ALL";
      crossPartitionDependency = 0.9;
      break;
    case "modp-convolution":
      ops = n * n;
      outElements = 2 * n - 1;
      operationFormula = "n^2 modular multiply-accumulate operations";
      memoryFootprintFormula = "4 * (2*n inputs + (2*n - 1) output) bytes";
      structureClass = "MODULAR_POLYNOMIAL";
      communicationPattern = "POLYNOMIAL_COEFFICIENT_EXCHANGE";
      crossPartitionDependency = 0.45;
      break;
    case "modp-poly-square":
      ops = (n * (n + 1)) / 2;
      outElements = 2 * n - 1;
      operationFormula = "n*(n+1)/2 modular multiply-accumulate operations (symmetric)";
      memoryFootprintFormula = "4 * (n input + (2*n - 1) output) bytes";
      structureClass = "MODULAR_POLYNOMIAL";
      communicationPattern = "POLYNOMIAL_COEFFICIENT_EXCHANGE";
      crossPartitionDependency = 0.4;
      break;
  }
  const memoryFootprintBytes = B * (inputElements + outElements);
  return deepFreeze({
    workloadFamily: familyId,
    size: n,
    structureClass,
    communicationPattern,
    operationFormula,
    modeledOperationCount: ops,
    memoryFootprintFormula,
    memoryFootprintBytes,
    arithmeticIntensityOpsPerByte: round6(ops / memoryFootprintBytes),
    crossPartitionDependency,
    modelLabel: "SIMULATION_ONLY_MODEL",
  });
}

function topologyFor(tier: ScaleTier): MultiscaleTopologySpec {
  return MULTISCALE_TOPOLOGY[tier];
}

function classify(compute: number, memory: number, interconnectAndSync: number): BottleneckClassification {
  if (interconnectAndSync > compute && interconnectAndSync >= memory) return "INTERCONNECT_BOUND";
  if (memory > compute) return "MEMORY_LOCALITY_BOUND";
  return "COMPUTE_BOUND";
}

/**
 * Deterministic analytical multiscale model.
 *
 * Shares are normalized so that the CELL total modeled cost is 1:
 *   compute share       = nominalParallelCapacity^-1 (ideal parallel split)
 *   local memory share  = (1 - locality) * (bytes / ops) * CELL cycle-model intensity
 *   interconnect share  = hop/bisection penalties * cross-partition dependency * exchange volume ratio
 *   sync share          = synchronization / coordination overhead * log2(partitions)
 * modeledRelativeScalingFactor = 1 / total normalized cost.
 */
interface RawTierModel {
  readonly total: number;
  readonly computeShare: number;
  readonly memoryShare: number;
  readonly interconnectShare: number;
  readonly syncShare: number;
  readonly locality: number;
  readonly capacity: number;
}

function rawTierModel(structure: WorkloadStructureProfile, tier: ScaleTier): RawTierModel {
  const cell = MULTISCALE_TOPOLOGY.CELL;
  const cluster = MULTISCALE_TOPOLOGY.CLUSTER;
  const global = MULTISCALE_TOPOLOGY.GLOBAL;
  const capacity = nominalParallelCapacity(tier);
  const bytesPerOp = structure.memoryFootprintBytes / structure.modeledOperationCount;
  const dep = structure.crossPartitionDependency;
  const footprint = structure.memoryFootprintBytes;

  let locality = 0;
  let interconnect = 0;
  let sync = 0;
  if (tier === "CELL") {
    const fit = Math.min(1, cell.localSramBytes / footprint);
    locality = cell.localityFactor * fit + (1 - cell.localityFactor) * fit * fit;
  } else if (tier === "CLUSTER") {
    const fit = Math.min(1, cell.localSramBytes / Math.max(footprint / cluster.cellCount, 1));
    const aggregateFit = Math.min(1, cluster.sharedScratchpadBytes / footprint);
    locality = cell.localityFactor * fit * aggregateFit + (1 - cell.localityFactor) * fit * fit;
    const meanMeshHops = (2 * cluster.meshSide) / 3;
    const exchangeVolumeRatio = Math.min(1, (footprint * dep) / cluster.sharedScratchpadBytes) + dep;
    interconnect = cluster.interCellHopPenalty * meanMeshHops * exchangeVolumeRatio;
    sync = cluster.synchronizationOverhead * Math.log2(cluster.cellCount);
  } else {
    const partitions = cluster.cellCount * global.clusterCount;
    const fit = Math.min(1, cell.localSramBytes / Math.max(footprint / partitions, 1));
    const aggregateFit = Math.min(1, (cluster.sharedScratchpadBytes * global.clusterCount) / footprint);
    locality = cell.localityFactor * fit * aggregateFit + (1 - cell.localityFactor) * fit * fit;
    const meanMeshHops = (2 * cluster.meshSide) / 3;
    const exchangeVolumeRatio = Math.min(1, (footprint * dep) / cluster.sharedScratchpadBytes) + dep;
    const intraCluster = cluster.interCellHopPenalty * meanMeshHops * exchangeVolumeRatio;
    const crossCluster = dep * (1 - global.fabricBisectionFactor) * Math.log2(global.clusterCount) * 0.1;
    interconnect = intraCluster + crossCluster;
    sync =
      cluster.synchronizationOverhead * Math.log2(cluster.cellCount) +
      global.globalCoordinationOverhead * Math.log2(global.clusterCount);
  }
  locality = Math.max(0, Math.min(1, locality));
  const computeShare = 1 / capacity;
  const memoryShare = (1 - locality) * bytesPerOp * cell.cycleModelArithmeticIntensityOpsPerByte;
  return {
    total: computeShare + memoryShare + interconnect + sync,
    computeShare,
    memoryShare,
    interconnectShare: interconnect,
    syncShare: sync,
    locality,
    capacity,
  };
}

/**
 * Deterministic analytical multiscale model, normalized so that the same workload on one CELL
 * has modeledRelativeScalingFactor = 1.0:
 *   compute share       = 1 / nominalParallelCapacity (ideal parallel split)
 *   local memory share  = (1 - locality) * (bytes / ops) * CELL cycle-model intensity
 *   interconnect share  = hop / bisection penalties * cross-partition dependency * exchange volume ratio
 *   sync share          = synchronization / coordination overhead * log2(partitions)
 * modeledRelativeScalingFactor(tier) = totalCost(CELL) / totalCost(tier).
 * All shares in the breakdown are expressed relative to the CELL total cost.
 */
export function evaluateScaleModel(
  structure: WorkloadStructureProfile,
  tier: ScaleTier
): {
  readonly modeledRelativeScalingFactor: number;
  readonly modeledParallelEfficiency: number;
  readonly modeledMemoryLocalityRatio: number;
  readonly modeledInterconnectOverheadRatio: number;
  readonly breakdown: ModeledCostBreakdown;
  readonly bottleneck: BottleneckClassification;
} {
  const cellTotal = rawTierModel(structure, "CELL").total;
  const m = rawTierModel(structure, tier);
  const factor = cellTotal / m.total;
  const norm = (x: number): number => round6(x / cellTotal);
  return {
    modeledRelativeScalingFactor: tier === "CELL" ? 1 : round6(factor),
    modeledParallelEfficiency: tier === "CELL" ? 1 : round6(factor / m.capacity),
    modeledMemoryLocalityRatio: round6(m.locality),
    modeledInterconnectOverheadRatio: round6((m.interconnectShare + m.syncShare) / m.total),
    breakdown: {
      nominalParallelCapacity: m.capacity,
      modeledComputeShare: norm(m.computeShare),
      modeledLocalMemoryShare: norm(m.memoryShare),
      modeledInterconnectShare: norm(m.interconnectShare),
      modeledSynchronizationShare: norm(m.syncShare),
      modeledTotalNormalizedCost: norm(m.total),
    },
    bottleneck: classify(m.computeShare, m.memoryShare, m.interconnectShare + m.syncShare),
  };
}

function runCpuLiveBaseline(familyId: CpuFamilyId, size: number, seed: number): CpuLiveBaselineReference {
  ensureJitWarmed();
  const w = makeWorkload(familyId, size, seed, "m194");
  const strategyId = baselineStrategyId(familyId);
  const exec = executeMeasured(w, strategyId, BASELINE_REPEATS);
  const ver = verifyIndependently(w, exec.output);
  const verifiedOutcomes = ver.verified ? BASELINE_REPEATS : 0;
  const totalComputeCostCpuMs = exec.totalCpuMs;
  const outcomesPerSec = totalComputeCostCpuMs > 0 ? round6((verifiedOutcomes / totalComputeCostCpuMs) * 1000) : 0;
  const sealFields = {
    schema: CPU_LIVE_BASELINE_SCHEMA,
    substrate: "CPU_LIVE" as const,
    workloadFamily: familyId,
    size,
    seed,
    inputSha256: w.inputSha256,
    strategyId,
    repeats: BASELINE_REPEATS,
    verifier: ver.verifier,
    bitExact: ver.bitExact,
    digestMatch: ver.digestMatch,
    verified: ver.verified,
    expectedSha256: ver.expectedSha256,
    actualSha256: ver.actualSha256,
    verifiedOutcomes,
  };
  return deepFreeze({
    ...sealFields,
    totalComputeCostCpuMs,
    medianCpuMs: exec.medianCpuMs,
    outcomesPerSec,
    coreValueMetric: CORE_VALUE_METRIC,
    cpuLiveBaselineSha256: hashOf(sealFields),
  });
}

export interface EvaluateFamilyInput {
  readonly tenantId: string;
  readonly workloadFamily: unknown;
  readonly includeCpuBaseline?: boolean;
  readonly size?: number;
  readonly seed?: number;
}

export interface IntegrityResult {
  readonly ok: boolean;
  readonly code: "OK" | "MULTISCALE_REPORT_TAMPER";
  readonly expectedReportSha256: string;
  readonly actualReportSha256: string;
  readonly detail: string;
}

export class MultiscaleVirtualChipWorkbench {
  /** Evaluate one family: real CPU_LIVE baseline + deterministic CELL -> CLUSTER -> GLOBAL profile. */
  evaluateFamily(input: EvaluateFamilyInput): MultiscaleFamilyProfile {
    const tenantId = requireTenantId(input.tenantId);
    if (!isCpuFamilyId(input.workloadFamily)) {
      throw new MultiscaleError(
        "INVALID_FAMILY",
        "workloadFamily must be one of " + VALID_CPU_FAMILIES.join(", ") + ".",
        422,
        { workloadFamily: typeof input.workloadFamily === "string" ? input.workloadFamily : null }
      );
    }
    if (input.includeCpuBaseline === false) {
      throw new MultiscaleError(
        "CPU_LIVE_BASELINE_REQUIRED",
        "Every multiscale SIMULATION_ONLY profile must be paired with a real CPU_LIVE baseline; includeCpuBaseline: false is rejected.",
        422
      );
    }
    const familyId = input.workloadFamily;
    const size = input.size ?? defaultSizeFor(familyId);
    const seed = input.seed ?? FIXED_EVALUATION_SEED;
    if (!Number.isInteger(size) || size < 2 || size > 20000) {
      throw new MultiscaleError("INVALID_REQUEST", "size must be an integer in [2, 20000].", 422);
    }
    if (!Number.isInteger(seed) || seed < 0) {
      throw new MultiscaleError("INVALID_REQUEST", "seed must be a non-negative integer.", 422);
    }
    const baseline = runCpuLiveBaseline(familyId, size, seed);
    if (!baseline.verified) {
      throw new MultiscaleError("CPU_LIVE_BASELINE_NOT_VERIFIED", "CPU_LIVE baseline failed independent bit-exact verification for " + familyId + ".", 422);
    }
    const w = makeWorkload(familyId, size, seed, "m194-structure");
    const structure = workloadStructure(familyId, size, inputElementCount(w));

    const scales: ScaleEvaluationRecord[] = SCALE_TIERS.map((tier) => {
      const m = evaluateScaleModel(structure, tier);
      return sealScaleEvaluation({
        schema: MULTISCALE_EVALUATION_SCHEMA,
        workloadFamily: familyId,
        scaleTier: tier,
        substrate: "SIMULATION_ONLY",
        evidenceOnly: true,
        hardwareReadiness: "NOT_ESTABLISHED",
        benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
        modelLabel: "SIMULATION_ONLY_MODEL",
        topology: topologyFor(tier),
        modeledRelativeScalingFactor: m.modeledRelativeScalingFactor,
        modeledParallelEfficiency: m.modeledParallelEfficiency,
        modeledScalingVsCellNominalCapacityRatio: round6(m.modeledRelativeScalingFactor / m.breakdown.nominalParallelCapacity),
        modeledMemoryLocalityRatio: m.modeledMemoryLocalityRatio,
        modeledInterconnectOverheadRatio: m.modeledInterconnectOverheadRatio,
        modeledCostBreakdown: m.breakdown,
        bottleneckClassification: m.bottleneck,
        hardwarePathwayRequirements: HARDWARE_PATHWAY_REQUIREMENTS,
        pairedCpuLiveBaselineSha256: baseline.cpuLiveBaselineSha256,
        pairedCpuLiveOutcomesPerSec: baseline.outcomesPerSec,
        pairingNote:
          "SIMULATION_ONLY_MODEL architectural differentiation paired with the real bit-exact CPU_LIVE baseline (" +
          String(baseline.outcomesPerSec) +
          " outcomes/s, CPU_LIVE). Not a physical chip benchmark; no hardware performance or savings claim.",
      });
    });
    const cellF = scales[0].modeledRelativeScalingFactor;
    const clusterF = scales[1].modeledRelativeScalingFactor;
    const globalF = scales[2].modeledRelativeScalingFactor;
    return sealFamilyProfile({
      schema: MULTISCALE_FAMILY_PROFILE_SCHEMA,
      tenantId,
      workloadFamily: familyId,
      workloadStructure: structure,
      cpuLiveBaseline: baseline,
      scales,
      differentiation: {
        clusterOverCellModeledFactor: round6(clusterF / cellF),
        globalOverClusterModeledFactor: round6(globalF / clusterF),
        globalOverCellModeledFactor: round6(globalF / cellF),
        clusterSubLinear: clusterF < cellF * MULTISCALE_TOPOLOGY.CLUSTER.cellCount,
        globalSubLinear: globalF < clusterF * MULTISCALE_TOPOLOGY.GLOBAL.clusterCount,
        bottleneckByTier: {
          CELL: scales[0].bottleneckClassification,
          CLUSTER: scales[1].bottleneckClassification,
          GLOBAL: scales[2].bottleneckClassification,
        },
      },
    });
  }

  /** Evaluate all 5 families across all 3 tiers (15 SIMULATION_ONLY profiles) and seal the report. */
  evaluatePortfolio(tenantIdInput: string): MultiscaleDifferentiationReport {
    const tenantId = requireTenantId(tenantIdInput);
    const families = VALID_CPU_FAMILIES.map((f) => this.evaluateFamily({ tenantId, workloadFamily: f, includeCpuBaseline: true }));
    let verifiedOutcomes = 0;
    let totalComputeCostCpuMs = 0;
    let verifiedFamilies = 0;
    for (const f of families) {
      verifiedOutcomes += f.cpuLiveBaseline.verifiedOutcomes;
      totalComputeCostCpuMs += f.cpuLiveBaseline.totalComputeCostCpuMs;
      if (f.cpuLiveBaseline.verified) verifiedFamilies += 1;
    }
    totalComputeCostCpuMs = round3(totalComputeCostCpuMs);
    const cpuLivePortfolioBaseline: CpuLivePortfolioBaseline = {
      substrate: "CPU_LIVE",
      familiesEvaluated: families.length,
      verifiedFamilies,
      verifiedOutcomes,
      totalComputeCostCpuMs,
      reconciledOutcomesPerSec: totalComputeCostCpuMs > 0 ? round6((verifiedOutcomes / totalComputeCostCpuMs) * 1000) : 0,
      coreValueMetric: CORE_VALUE_METRIC,
      unverifiedAdmissions: 0,
      note: "Real measured CPU_LIVE baseline reconciled separately from SIMULATION_ONLY architectural scaling models.",
    };
    const multiscaleProfileCount = families.reduce((a, f) => a + f.scales.length, 0);
    const payload: MultiscaleDifferentiationReportPayload = {
      schema: MULTISCALE_REPORT_SCHEMA,
      contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
      reportId: "m194-" + hashOf({ tenantId, profiles: families.map((f) => f.profileSha256) }).slice(0, 16),
      tenantId,
      vertical: "COMPUTE_SILICON",
      topology: MULTISCALE_TOPOLOGY,
      families,
      multiscaleProfileCount,
      cpuLivePortfolioBaseline,
      simulationModelSeparation: {
        cpuLiveOutcomesCountedInSimulation: 0,
        simulationOutcomesCountedInCpuLive: 0,
        note: "CPU_LIVE verified outcomes / compute cost and SIMULATION_ONLY modeled scaling factors are reported separately and never combined.",
      },
      hardwarePathwayRequirements: HARDWARE_PATHWAY_REQUIREMENTS,
      honestBoundaries: HONEST_BOUNDARIES,
      externalActionsExecuted: 0,
    };
    return sealReport(payload);
  }

  /**
   * Export an M191-compatible SIMULATION_ONLY (evidenceOnly: true) annex strictly bound to a
   * verified CPU_LIVE proof SHA-256.
   */
  toProofAcceptanceAnnex(report: MultiscaleDifferentiationReport, binding: AnnexBindingInput): ProofAcceptanceAnnex {
    const integrity = this.verifyReportIntegrity(report);
    if (!integrity.ok) {
      throw new MultiscaleError("MULTISCALE_REPORT_TAMPER", "Multiscale report failed integrity verification: " + integrity.detail, 422);
    }
    if (!report.families.every((f) => f.cpuLiveBaseline.verified && f.cpuLiveBaseline.substrate === "CPU_LIVE")) {
      throw new MultiscaleError("CPU_LIVE_BASELINE_NOT_VERIFIED", "Annex requires every family to carry a verified CPU_LIVE baseline.", 422);
    }
    if (binding.substrate !== undefined && binding.substrate !== "SIMULATION_ONLY") {
      throw new MultiscaleError("VIRTUAL_SILICON_ANNEX_REJECTED", "Annex substrate must be SIMULATION_ONLY; CPU_LIVE or hardware spoofing is rejected.", 422, {
        substrate: typeof binding.substrate === "string" ? binding.substrate : null,
      });
    }
    if (binding.evidenceOnly !== undefined && binding.evidenceOnly !== true) {
      throw new MultiscaleError("VIRTUAL_SILICON_ANNEX_REJECTED", "Annex must declare evidenceOnly: true.", 422);
    }
    if (binding.cpuLiveProofVerified !== undefined && binding.cpuLiveProofVerified !== true) {
      throw new MultiscaleError("CPU_LIVE_BASELINE_NOT_VERIFIED", "Annex requires a verified CPU_LIVE proof.", 422);
    }
    if (binding.cpuLiveProofSubstrate !== undefined && binding.cpuLiveProofSubstrate !== "CPU_LIVE") {
      throw new MultiscaleError("CPU_LIVE_BASELINE_REQUIRED", "Annex must bind to a CPU_LIVE proof.", 422);
    }
    if (!isSha256Hex(binding.cpuLiveProofSha256)) {
      throw new MultiscaleError("CPU_LIVE_BASELINE_REQUIRED", "Annex requires a valid CPU_LIVE proof SHA-256 to bind to.", 422);
    }
    const bound = binding.cpuLiveProofSha256;
    return sealAnnex({
      schema: MULTISCALE_ANNEX_SCHEMA,
      contract: MULTISCALE_VIRTUAL_CHIP_CONTRACT,
      annexId: "m194-annex-" + hashOf({ report: report.reportSha256, bound }).slice(0, 16),
      tenantId: report.tenantId,
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      sourceRef: "internal://multiscale-virtual-chip/" + report.reportSha256,
      advisoryNote:
        "SIMULATION_ONLY multiscale (CELL -> CLUSTER -> GLOBAL) architectural differentiation, evidenceOnly; added evidence only, never substitutes for CPU_LIVE proof or customer acceptance. NOT_A_PHYSICAL_CHIP_BENCHMARK; Physical chip NOT_ESTABLISHED; needs real board.",
      boundCpuLiveProofSha256: bound,
      boundCpuLiveBaselineSha256s: report.families.map((f) => f.cpuLiveBaseline.cpuLiveBaselineSha256),
      multiscaleReportSha256: report.reportSha256,
      substitutesForCpuLiveProof: false,
      substitutesForCustomerAcceptance: false,
      benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK",
      hardwareReadiness: "NOT_ESTABLISHED",
      honestBoundaries: HONEST_BOUNDARIES,
    });
  }

  /** Recompute the canonical SHA-256 over the report payload and reject any tampering. */
  verifyReportIntegrity(report: MultiscaleDifferentiationReport): IntegrityResult {
    const candidate = report as unknown as Record<string, unknown>;
    const actual = typeof candidate.reportSha256 === "string" ? candidate.reportSha256 : "";
    const { reportSha256: _ignored, ...payload } = candidate;
    void _ignored;
    const expected = hashOf(payload);
    let detail = "OK";
    if (expected !== actual) detail = "reportSha256 mismatch";
    else if (candidate.schema !== MULTISCALE_REPORT_SCHEMA) detail = "schema mismatch";
    else {
      const families = Array.isArray(candidate.families) ? (candidate.families as readonly MultiscaleFamilyProfile[]) : [];
      outer: for (const f of families) {
        const { profileSha256, ...fp } = f;
        if (hashOf(fp) !== profileSha256) {
          detail = "family profile seal mismatch: " + String(f.workloadFamily);
          break;
        }
        for (const s of f.scales) {
          const { evaluationSha256, ...sp } = s;
          if (hashOf(sp) !== evaluationSha256) {
            detail = "scale evaluation seal mismatch: " + String(f.workloadFamily) + "/" + String(s.scaleTier);
            break outer;
          }
          if (s.substrate !== "SIMULATION_ONLY" || s.evidenceOnly !== true) {
            detail = "scale evaluation honesty flags altered: " + String(f.workloadFamily) + "/" + String(s.scaleTier);
            break outer;
          }
        }
      }
    }
    const ok = detail === "OK";
    return { ok, code: ok ? "OK" : "MULTISCALE_REPORT_TAMPER", expectedReportSha256: expected, actualReportSha256: actual, detail };
  }
}

/** Canonical deterministic projection of the SIMULATION_ONLY model fields (excludes CPU_LIVE timing). */
export function deterministicModelProjection(report: MultiscaleDifferentiationReport): string {
  return canonicalJson(
    report.families.map((f) => ({
      workloadFamily: f.workloadFamily,
      workloadStructure: f.workloadStructure,
      cpuLiveBaselineSha256: f.cpuLiveBaseline.cpuLiveBaselineSha256,
      scales: f.scales.map((s) => ({
        scaleTier: s.scaleTier,
        topology: s.topology,
        modeledRelativeScalingFactor: s.modeledRelativeScalingFactor,
        modeledParallelEfficiency: s.modeledParallelEfficiency,
        modeledMemoryLocalityRatio: s.modeledMemoryLocalityRatio,
        modeledInterconnectOverheadRatio: s.modeledInterconnectOverheadRatio,
        modeledCostBreakdown: s.modeledCostBreakdown,
        bottleneckClassification: s.bottleneckClassification,
      })),
    }))
  );
}

export const multiscaleVirtualChipWorkbench = new MultiscaleVirtualChipWorkbench();
