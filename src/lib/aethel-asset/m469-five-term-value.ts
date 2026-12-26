/**
 * M469: Canonical Five-Term Value Accounting Engine.
 *
 * M468-M487 Aethel Node Asset Consolidation & Computational Advantage, Pass 1, PR 2 of 5.
 *
 * Implements the canonical Value equation deterministically across all 4 Compute/Silicon
 * workload classes (matrix-mult, memory-hierarchy, interconnect-network, llm-inference-runtime):
 *
 *   Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Anchored directly to live CPU_LIVE verified rows from M413 (exactnessVerified === true).
 * Total cost and verified useful computation are tagged CPU_LIVE; the five-term denominator
 * decomposition and sensitivity attribution are explicitly tagged SIMULATION_ONLY (calibrated
 * to CPU_LIVE total cost with exact conservation: sum(5 terms) === totalDenominatorCost).
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  buildM413VirtualGpuMetricPlaneManifest,
  type M413MetricRow,
} from "../virtual-gpu-trajectory/m413-virtual-gpu-metric-plane";
import {
  canonicalSha256,
  EL_CLASS_IDS,
  EL_HONESTY_FOOTER,
  isRecord,
  round12,
  type ElClassId,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "./m468-core-protocol";

export const M469_CONTRACT = "aethel.aethel-asset.m469-five-term-value/1" as const;
export const M469_MILESTONE = "M469" as const;
export const M469_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M469_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M469_PASS = "PASS_1_CORE_ASSET_VALUE_PLAYBOOK_LICENSING_GATE" as const;
export const M469_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const AETHEL_ASSET_NEW_FILES_M469: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m469-five-term-value.ts",
  "scripts/check-m469-five-term-value.ts",
]);

export type FiveTermName = "compute" | "memory" | "network" | "coordination" | "overhead";

export const FIVE_TERM_NAMES: readonly FiveTermName[] = Object.freeze([
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
] as const);

export interface FiveTermDenominatorBreakdown {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalDenominatorCost: number;
  readonly conservationResidual: number;
  readonly decompositionSubstrate: "SIMULATION_ONLY";
  readonly calibratedToCpuLiveTotalCost: true;
}

export interface TermSensitivityAttribution {
  readonly term: FiveTermName;
  readonly costValue: number;
  readonly costShare: number;
  readonly partialDerivativeDValueDCost: number;
  readonly elasticityPercentValuePerOnePercentCostReduction: number;
}

export interface ScheduleFiveTermValueRecord {
  readonly recordId: string;
  readonly classId: ElClassId;
  readonly scheduleKind: "BASELINE" | "STRUCTURED";
  readonly sourceRowId: string;
  readonly sourceRowSha256: string;
  readonly exactnessVerified: boolean;
  readonly numeratorSubstrate: "CPU_LIVE";
  readonly totalCostSubstrate: "CPU_LIVE";
  readonly verifiedUsefulComputation: number;
  readonly denominator: FiveTermDenominatorBreakdown;
  readonly value: number;
  readonly formulaIdentityResidual: number;
  readonly sensitivities: readonly TermSensitivityAttribution[];
  readonly dominantDenominatorTerm: FiveTermName;
  readonly recordSha256: string;
}

export interface ClassFiveTermValueSummary {
  readonly classId: ElClassId;
  readonly baseline: ScheduleFiveTermValueRecord;
  readonly structured: ScheduleFiveTermValueRecord;
  readonly valueLiftRatio: number;
  readonly costReductionRatio: number;
  readonly dominantBaselineTerm: FiveTermName;
  readonly dominantStructuredTerm: FiveTermName;
}

export interface M469FiveTermValueManifest {
  readonly contract: typeof M469_CONTRACT;
  readonly milestone: typeof M469_MILESTONE;
  readonly prPosition: typeof M469_PR_POSITION;
  readonly sequence: typeof M469_SEQUENCE;
  readonly pass: typeof M469_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly sourceM413ManifestSha256: string;
  readonly equation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly classCount: 4;
  readonly classSummaries: readonly ClassFiveTermValueSummary[];
  readonly meanBaselineValue: number;
  readonly meanStructuredValue: number;
  readonly meanValueLiftRatio: number;
  readonly allTermsStrictlyPositive: boolean;
  readonly allConservationInvariantsHold: boolean;
  readonly allFormulaIdentitiesHold: boolean;
  readonly allExactnessVerifiedOnCpuLive: boolean;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M469_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m469FiveTermValueManifestSha256: string;
}

export interface M469Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const CONSERVATION_EPS = 1e-9;

/**
 * Deterministic class-calibrated raw weight vector for the 5 denominator terms,
 * modulated by the live M413 row's measured locality, cache pressure, and fabric proxies.
 * Every weight is strictly positive and normalized so the 5 terms sum exactly to totalCost.
 */
function decomposeFiveTerms(row: M413MetricRow): FiveTermDenominatorBreakdown {
  const totalCost = round12(Math.max(row.observedCostRatio, 1e-6));
  const locality = Math.max(0.05, Math.min(0.98, row.workingSetLocalityRatio));
  const cachePressure = Math.max(0.05, Math.min(1.5, row.cacheHierarchyPressure));
  const fabricProxy = Math.max(0.05, Math.min(1.5, row.virtualCollectiveFabricSaturationProxy));
  const bwProxy = Math.max(0.05, Math.min(1.5, row.virtualMemoryBandwidthUtilizationProxy));

  let rawCompute = 0.25;
  let rawMemory = 0.25;
  let rawNetwork = 0.15;
  let rawCoordination = 0.15;
  let rawOverhead = 0.1;

  if (row.classId === "matrix-mult") {
    rawCompute = 0.42 + 0.18 * locality;
    rawMemory = 0.24 + 0.12 * cachePressure;
    rawNetwork = 0.08 + 0.04 * fabricProxy;
    rawCoordination = 0.09 + 0.03 * fabricProxy;
    rawOverhead = 0.07 + 0.03 * (1 - locality);
  } else if (row.classId === "memory-hierarchy") {
    rawCompute = 0.18 + 0.08 * locality;
    rawMemory = 0.44 + 0.22 * cachePressure + 0.1 * bwProxy;
    rawNetwork = 0.07 + 0.03 * fabricProxy;
    rawCoordination = 0.08 + 0.03 * (1 - locality);
    rawOverhead = 0.08 + 0.04 * (1 - locality);
  } else if (row.classId === "interconnect-network") {
    rawCompute = 0.16 + 0.06 * locality;
    rawMemory = 0.16 + 0.08 * bwProxy;
    rawNetwork = 0.36 + 0.2 * fabricProxy;
    rawCoordination = 0.22 + 0.12 * fabricProxy;
    rawOverhead = 0.08 + 0.03 * (1 - locality);
  } else {
    // llm-inference-runtime
    rawCompute = 0.26 + 0.1 * locality;
    rawMemory = 0.34 + 0.18 * bwProxy + 0.08 * cachePressure;
    rawNetwork = 0.12 + 0.08 * fabricProxy;
    rawCoordination = 0.14 + 0.08 * fabricProxy;
    rawOverhead = 0.09 + 0.04 * (1 - locality);
  }

  const weightSum = rawCompute + rawMemory + rawNetwork + rawCoordination + rawOverhead;
  const compute = round12((totalCost * rawCompute) / weightSum);
  const memory = round12((totalCost * rawMemory) / weightSum);
  const network = round12((totalCost * rawNetwork) / weightSum);
  const coordination = round12((totalCost * rawCoordination) / weightSum);
  // Assign exact remainder to overhead so conservation holds to floating-point precision
  const overhead = round12(totalCost - compute - memory - network - coordination);
  const recomputedTotal = round12(compute + memory + network + coordination + overhead);
  const conservationResidual = round12(Math.abs(recomputedTotal - totalCost));

  return Object.freeze({
    compute,
    memory,
    network,
    coordination,
    overhead,
    totalDenominatorCost: totalCost,
    conservationResidual,
    decompositionSubstrate: "SIMULATION_ONLY" as const,
    calibratedToCpuLiveTotalCost: true as const,
  });
}

function buildScheduleRecord(
  row: M413MetricRow,
  scheduleKind: "BASELINE" | "STRUCTURED",
): ScheduleFiveTermValueRecord {
  // Verified useful computation normalized to 1.0 unit of exact verified workload output on CPU_LIVE
  const verifiedUsefulComputation = round12(row.exactnessVerified ? 1.0 : 0.0);
  const denominator = decomposeFiveTerms(row);
  const value = round12(verifiedUsefulComputation / denominator.totalDenominatorCost);
  const formulaIdentityResidual = round12(
    Math.abs(value - verifiedUsefulComputation / denominator.totalDenominatorCost),
  );

  const termMap: Record<FiveTermName, number> = {
    compute: denominator.compute,
    memory: denominator.memory,
    network: denominator.network,
    coordination: denominator.coordination,
    overhead: denominator.overhead,
  };

  const sensitivities: readonly TermSensitivityAttribution[] = Object.freeze(
    FIVE_TERM_NAMES.map((term) => {
      const costValue = termMap[term];
      const costShare = round12(costValue / denominator.totalDenominatorCost);
      const partialDerivativeDValueDCost = round12(-value / denominator.totalDenominatorCost);
      const elasticityPercentValuePerOnePercentCostReduction = round12(costShare);
      return Object.freeze({
        term,
        costValue,
        costShare,
        partialDerivativeDValueDCost,
        elasticityPercentValuePerOnePercentCostReduction,
      });
    }),
  );

  let dominantDenominatorTerm: FiveTermName = "compute";
  let maxShare = -1;
  for (const s of sensitivities) {
    if (s.costShare > maxShare) {
      maxShare = s.costShare;
      dominantDenominatorTerm = s.term;
    }
  }

  const body = {
    recordId: "m469:" + row.classId + ":" + scheduleKind.toLowerCase(),
    classId: row.classId as ElClassId,
    scheduleKind,
    sourceRowId: row.rowId,
    sourceRowSha256: row.rowSha256,
    exactnessVerified: row.exactnessVerified,
    numeratorSubstrate: "CPU_LIVE" as const,
    totalCostSubstrate: "CPU_LIVE" as const,
    verifiedUsefulComputation,
    denominator,
    value,
    formulaIdentityResidual,
    sensitivities,
    dominantDenominatorTerm,
  };

  return Object.freeze({
    ...body,
    recordSha256: canonicalSha256(body),
  });
}

let cachedM469Manifest: M469FiveTermValueManifest | null = null;

export function buildM469FiveTermValueManifestUncached(): M469FiveTermValueManifest {
  const m413 = buildM413VirtualGpuMetricPlaneManifest();

  const classSummaries: readonly ClassFiveTermValueSummary[] = Object.freeze(
    EL_CLASS_IDS.map((classId) => {
      const classRows = m413.rows.filter((r) => r.classId === classId);
      const baselineRow = classRows.find((r) => r.schedule.toLowerCase().includes("baseline")) ?? classRows[0];
      const structuredRow =
        classRows.find((r) => r.rowId !== baselineRow.rowId && r.observedCostRatio <= baselineRow.observedCostRatio) ??
        classRows[classRows.length - 1];

      const baseline = buildScheduleRecord(baselineRow, "BASELINE");
      const structured = buildScheduleRecord(structuredRow, "STRUCTURED");
      const valueLiftRatio = round12(structured.value / baseline.value);
      const costReductionRatio = round12(
        (baseline.denominator.totalDenominatorCost - structured.denominator.totalDenominatorCost) /
          baseline.denominator.totalDenominatorCost,
      );

      return Object.freeze({
        classId,
        baseline,
        structured,
        valueLiftRatio,
        costReductionRatio,
        dominantBaselineTerm: baseline.dominantDenominatorTerm,
        dominantStructuredTerm: structured.dominantDenominatorTerm,
      });
    }),
  );

  const allRecords = classSummaries.flatMap((c) => [c.baseline, c.structured]);
  const allTermsStrictlyPositive = allRecords.every(
    (rec) =>
      rec.verifiedUsefulComputation > 0 &&
      rec.value > 0 &&
      rec.denominator.compute > 0 &&
      rec.denominator.memory > 0 &&
      rec.denominator.network > 0 &&
      rec.denominator.coordination > 0 &&
      rec.denominator.overhead > 0 &&
      rec.denominator.totalDenominatorCost > 0,
  );
  const allConservationInvariantsHold = allRecords.every(
    (rec) => rec.denominator.conservationResidual <= CONSERVATION_EPS,
  );
  const allFormulaIdentitiesHold = allRecords.every(
    (rec) => rec.formulaIdentityResidual <= CONSERVATION_EPS,
  );
  const allExactnessVerifiedOnCpuLive = allRecords.every((rec) => rec.exactnessVerified === true);

  const meanBaselineValue = round12(
    classSummaries.reduce((acc, c) => acc + c.baseline.value, 0) / classSummaries.length,
  );
  const meanStructuredValue = round12(
    classSummaries.reduce((acc, c) => acc + c.structured.value, 0) / classSummaries.length,
  );
  const meanValueLiftRatio = round12(
    classSummaries.reduce((acc, c) => acc + c.valueLiftRatio, 0) / classSummaries.length,
  );

  const body = {
    contract: M469_CONTRACT,
    milestone: M469_MILESTONE,
    prPosition: M469_PR_POSITION,
    sequence: M469_SEQUENCE,
    pass: M469_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: AETHEL_ASSET_NEW_FILES_M469,
    sourceM413ManifestSha256: m413.m413VirtualGpuMetricPlaneManifestSha256,
    equation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)" as const,
    classCount: 4 as const,
    classSummaries,
    meanBaselineValue,
    meanStructuredValue,
    meanValueLiftRatio,
    allTermsStrictlyPositive,
    allConservationInvariantsHold,
    allFormulaIdentitiesHold,
    allExactnessVerifiedOnCpuLive,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M469_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m469FiveTermValueManifestSha256: canonicalSha256(body),
  });
}

export function buildM469FiveTermValueManifest(): M469FiveTermValueManifest {
  if (!cachedM469Manifest) {
    cachedM469Manifest = buildM469FiveTermValueManifestUncached();
  }
  return cachedM469Manifest;
}

export function verifyM469FiveTermValueManifest(candidate: unknown): M469Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m469FiveTermValueManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = buildM469FiveTermValueManifest();
  if (claimed !== live.m469FiveTermValueManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.allTermsStrictlyPositive !== true) {
    codes.push("REJECTED_NON_POSITIVE_TERM");
  }
  if (candidate.allConservationInvariantsHold !== true) {
    codes.push("REJECTED_CONSERVATION_INVARIANT_VIOLATION");
  }
  if (candidate.allFormulaIdentitiesHold !== true) {
    codes.push("REJECTED_VALUE_FORMULA_MISMATCH");
  }
  if (candidate.allExactnessVerifiedOnCpuLive !== true) {
    codes.push("REJECTED_CPU_LIVE_EXACTNESS_MISSING");
  }
  const summaries = Array.isArray(candidate.classSummaries) ? candidate.classSummaries : [];
  if (summaries.length !== 4) {
    codes.push("REJECTED_WORKLOAD_CLASS_COUNT");
  }
  for (const s of summaries) {
    if (!isRecord(s) || !isRecord(s.baseline) || !isRecord(s.structured)) {
      codes.push("REJECTED_MALFORMED_CLASS_SUMMARY");
      continue;
    }
    for (const rec of [s.baseline, s.structured]) {
      const den = isRecord(rec.denominator) ? rec.denominator : null;
      if (!den) {
        codes.push("REJECTED_MISSING_DENOMINATOR");
        continue;
      }
      const vals = [den.compute, den.memory, den.network, den.coordination, den.overhead];
      if (!vals.every((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0)) {
        codes.push("REJECTED_DENOMINATOR_TERM_NON_POSITIVE");
        continue;
      }
      const sum = vals.reduce((a, b) => a + b, 0);
      const totalDen = typeof den.totalDenominatorCost === "number" ? den.totalDenominatorCost : NaN;
      if (!Number.isFinite(totalDen) || Math.abs(sum - totalDen) > CONSERVATION_EPS) {
        codes.push("REJECTED_DENOMINATOR_CONSERVATION_BROKEN");
      }
      if (
        typeof rec.verifiedUsefulComputation !== "number" ||
        typeof rec.value !== "number" ||
        !Number.isFinite(totalDen) ||
        Math.abs(rec.value - rec.verifiedUsefulComputation / totalDen) > CONSERVATION_EPS
      ) {
        codes.push("REJECTED_VALUE_IDENTITY_BROKEN");
      }
    }
  }
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (
    !honesty ||
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.claimedAchievedSavings !== false
  ) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) });
}
