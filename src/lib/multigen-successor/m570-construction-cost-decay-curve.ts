/**
 * M570: Exact construction-cost decay curve and break-even N* compression across generations.
 *
 * M563-M577 Multi-Generation Successor Convergence, Pass 2, PR 3 of 5.
 *
 * Reads the sealed M568 multi-generation ledger and reports, on CPU_LIVE:
 *   - C_construct for COLD_START vs EXPERIENCE_GUIDED across Gen 1 -> Gen 2 -> Gen 3
 *     (Gen 1 is the cold-start seed generation; guided arms charge sealed-prior lookup cost),
 *   - net Successor Advantage at horizons N = 1, 5, 10, 50 with C_total_N = C_construct / N + C_exec,
 *   - break-even run-count N* per arm and the N* compression from cold start to guided,
 *   - the OOD non-win control, preserved as NOT_PROMOTED with N* = never.
 * Non-wins are preserved as measured; nothing is promoted on execution-only advantage.
 */
import {
  advantageAtHorizon,
  auditHonesty,
  breakEvenRunCount,
  buildM568MultigenSealedLedgerManifest,
  deepFreeze,
  isRecord,
  round12,
  sha256Json,
  SMP_HONESTY_FOOTER,
  MG_PASS,
  MG_SEQUENCE,
  SUCCESSOR_HONESTY,
  type ArmAggregate,
  type ArmId,
  type GenerationId,
  type PriorSource,
  type PromotionVerdict,
  type SuccessorHonestyBlock,
} from "./m568-multigen-sealed-ledger";

export const M570_CONTRACT = "aethel.multigen-successor.m570-construction-cost-decay-curve/1" as const;
export const M570_MILESTONE = "M570" as const;
export const M570_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const DECAY_HORIZONS = Object.freeze([1, 5, 10, 50] as const);

export interface DecayHorizonRow {
  readonly horizonRuns: number;
  readonly netCost: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
  readonly constructionAndLookupCostIncluded: true;
}

export interface DecayArmRow {
  readonly generation: GenerationId;
  readonly arm: ArmId;
  readonly priorSource: PriorSource;
  readonly constructionCostTotal: number;
  readonly lookupCostTotal: number;
  readonly evaluatedCandidateCount: number;
  readonly baselineExecutionCostTotal: number;
  readonly successorExecutionCostTotal: number;
  readonly constructionCostRatioVsColdStart: number;
  readonly constructionCostReductionVsColdStart: number;
  readonly breakEvenRunCount: number | null;
  readonly breakEvenStatus: "FINITE" | "NEVER_BREAKS_EVEN";
  readonly horizons: readonly DecayHorizonRow[];
  readonly singleRunVerdict: PromotionVerdict;
  readonly allOutputsOracleExact: boolean;
}

export interface GenerationDecayRow {
  readonly generation: GenerationId;
  readonly coldStart: DecayArmRow;
  readonly guidedArms: readonly DecayArmRow[];
  readonly bestGuidedConstructionCostTotal: number | null;
  readonly constructionCostDecayVsColdStart: number | null;
  readonly coldStartBreakEvenRunCount: number | null;
  readonly bestGuidedBreakEvenRunCount: number | null;
  readonly breakEvenCompressionRuns: number | null;
}

export interface M570ConstructionCostDecayCurveManifest {
  readonly contract: typeof M570_CONTRACT;
  readonly milestone: typeof M570_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof MG_PASS;
  readonly prPosition: typeof M570_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly horizons: typeof DECAY_HORIZONS;
  readonly netCostRule: "C_total_N = C_construct / N + C_exec(successor), C_construct includes sealed-prior lookup";
  readonly generations: readonly GenerationDecayRow[];
  readonly oodControl: DecayArmRow;
  readonly oodNonWinPreserved: boolean;
  readonly curve: readonly Readonly<{
    generation: GenerationId;
    coldStartConstructionCost: number;
    guidedConstructionCost: number | null;
    coldStartBreakEvenRunCount: number | null;
    guidedBreakEvenRunCount: number | null;
  }>[];
  readonly guidedConstructionCheaperInEveryUnseenGeneration: boolean;
  readonly guidedBreakEvenCompressedInEveryUnseenGeneration: boolean;
  readonly verdict: "DECAY_CURVE_VERIFIED" | "DECAY_CURVE_REJECTED";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m570ConstructionCostDecayCurveManifestSha256: string;
}

function armRow(a: ArmAggregate, coldConstruct: number): DecayArmRow {
  const exact = a.allOutputsOracleExact;
  const horizons = DECAY_HORIZONS.map((n) => {
    const adv = advantageAtHorizon(
      a.verifiedUsefulSuccessor,
      a.verifiedUsefulBaseline,
      a.baselineExecutionCostTotal,
      a.selectedExecutionCostTotal,
      a.constructionCost.total,
      n,
    );
    return Object.freeze({
      horizonRuns: n,
      netCost: round12(a.constructionCost.total / n + a.selectedExecutionCostTotal),
      successorAdvantage: adv,
      verdict: (exact && adv > 0 ? "PROMOTED" : "NOT_PROMOTED") as PromotionVerdict,
      constructionAndLookupCostIncluded: true as const,
    });
  });
  const nStar = breakEvenRunCount(
    a.verifiedUsefulSuccessor,
    a.verifiedUsefulBaseline,
    a.baselineExecutionCostTotal,
    a.selectedExecutionCostTotal,
    a.constructionCost.total,
    exact,
  );
  const ratio = coldConstruct <= 0 ? 0 : round12(a.constructionCost.total / coldConstruct);
  return Object.freeze({
    generation: a.generation,
    arm: a.arm,
    priorSource: a.priorSource,
    constructionCostTotal: a.constructionCost.total,
    lookupCostTotal: a.lookupCostTotal,
    evaluatedCandidateCount: a.evaluatedCandidateCount,
    baselineExecutionCostTotal: a.baselineExecutionCostTotal,
    successorExecutionCostTotal: a.selectedExecutionCostTotal,
    constructionCostRatioVsColdStart: ratio,
    constructionCostReductionVsColdStart: round12(1 - ratio),
    breakEvenRunCount: nStar,
    breakEvenStatus: nStar === null ? ("NEVER_BREAKS_EVEN" as const) : ("FINITE" as const),
    horizons: Object.freeze(horizons),
    singleRunVerdict: a.singleRunVerdict,
    allOutputsOracleExact: exact,
  });
}

function generationRow(generation: GenerationId, cold: ArmAggregate, guided: readonly ArmAggregate[]): GenerationDecayRow {
  const coldRow = armRow(cold, cold.constructionCost.total);
  const guidedRows = guided.map((g) => armRow(g, cold.constructionCost.total));
  let best: DecayArmRow | null = null;
  for (const g of guidedRows) if (best === null || g.constructionCostTotal < best.constructionCostTotal) best = g;
  let bestN: number | null = null;
  for (const g of guidedRows) {
    if (g.breakEvenRunCount !== null && (bestN === null || g.breakEvenRunCount < bestN)) bestN = g.breakEvenRunCount;
  }
  return Object.freeze({
    generation,
    coldStart: coldRow,
    guidedArms: Object.freeze(guidedRows),
    bestGuidedConstructionCostTotal: best === null ? null : best.constructionCostTotal,
    constructionCostDecayVsColdStart: best === null ? null : best.constructionCostReductionVsColdStart,
    coldStartBreakEvenRunCount: coldRow.breakEvenRunCount,
    bestGuidedBreakEvenRunCount: guidedRows.length === 0 ? null : bestN,
    breakEvenCompressionRuns:
      guidedRows.length === 0 || bestN === null || coldRow.breakEvenRunCount === null ? null : coldRow.breakEvenRunCount - bestN,
  });
}

let cached: M570ConstructionCostDecayCurveManifest | null = null;

export function buildM570ConstructionCostDecayCurveManifest(): M570ConstructionCostDecayCurveManifest {
  if (cached !== null) return cached;
  const source = buildM568MultigenSealedLedgerManifest();
  const generations = Object.freeze([
    generationRow("GEN_1_SEED", source.gen1Cold, []),
    generationRow("GEN_2_UNSEEN", source.gen2Cold, [source.gen2Guided]),
    generationRow("GEN_3_COMPOSITIONAL", source.gen3Cold, [source.gen3Gen1Guided, source.gen3Gen2Guided]),
  ]);
  const oodControl = armRow(source.oodControl.cold, source.oodControl.cold.constructionCost.total);
  const unseen = generations.filter((g) => g.guidedArms.length > 0);
  const cheaper = unseen.every((g) => g.bestGuidedConstructionCostTotal !== null && g.bestGuidedConstructionCostTotal < g.coldStart.constructionCostTotal);
  const compressed = unseen.every((g) => g.breakEvenCompressionRuns !== null && g.breakEvenCompressionRuns > 0);
  const horizonsConsistent = [...generations.flatMap((g) => [g.coldStart, ...g.guidedArms]), oodControl].every((row) =>
    row.horizons.every((h) => (h.verdict === "PROMOTED") === (row.allOutputsOracleExact && h.successorAdvantage > 0)),
  );
  const oodPreserved = oodControl.singleRunVerdict === "NOT_PROMOTED" && oodControl.breakEvenRunCount === null && source.oodControl.nonWinPreserved;
  const lookupCharged = unseen.every((g) => g.guidedArms.every((a) => a.lookupCostTotal > 0));
  const body = {
    contract: M570_CONTRACT,
    milestone: M570_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: MG_PASS,
    prPosition: M570_PR_POSITION,
    sourceManifestSha256: source.m568MultigenSealedLedgerManifestSha256,
    ledgerHeadSha256: source.ledger.headSha256,
    merkleRootSha256: source.lineage.merkleRootSha256,
    horizons: DECAY_HORIZONS,
    netCostRule: "C_total_N = C_construct / N + C_exec(successor), C_construct includes sealed-prior lookup" as const,
    generations,
    oodControl,
    oodNonWinPreserved: oodPreserved,
    curve: Object.freeze(
      generations.map((g) =>
        Object.freeze({
          generation: g.generation,
          coldStartConstructionCost: g.coldStart.constructionCostTotal,
          guidedConstructionCost: g.bestGuidedConstructionCostTotal,
          coldStartBreakEvenRunCount: g.coldStartBreakEvenRunCount,
          guidedBreakEvenRunCount: g.bestGuidedBreakEvenRunCount,
        }),
      ),
    ),
    guidedConstructionCheaperInEveryUnseenGeneration: cheaper,
    guidedBreakEvenCompressedInEveryUnseenGeneration: compressed,
    verdict:
      cheaper && compressed && oodPreserved && lookupCharged && horizonsConsistent ? ("DECAY_CURVE_VERIFIED" as const) : ("DECAY_CURVE_REJECTED" as const),
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = deepFreeze({ ...body, m570ConstructionCostDecayCurveManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM570ConstructionCostDecayCurveManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m570ConstructionCostDecayCurveManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM570ConstructionCostDecayCurveManifest();
  if (claimed !== live.m570ConstructionCostDecayCurveManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.verdict !== "DECAY_CURVE_VERIFIED") codes.push("REJECTED_DECAY_CURVE_NOT_VERIFIED");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
