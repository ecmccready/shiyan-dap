/**
 * M565 - Generation 3 (M_2 -> M_3) live CPU_LIVE execution across the 4 deep-unseen compositional
 * families, comparing Cold-Start vs Gen-1-Guided vs Gen-2-Guided construction
 * (Pass 1, PR 3 of 5, M563-M577 Multi-Generation Unseen-Workload Successor Convergence).
 *
 * M_2 is the Generation 2 machine: for each deep-unseen compositional family it starts from the
 * unoptimized baseline composition. Each arm constructs M_3 = M_2 + delta-A_verified:
 *   COLD_START    explores the whole compositional catalog, no experience
 *   GEN1_GUIDED   reads the sealed GEN1_STORE (seed experience only), pays metered lookup cost
 *   GEN2_GUIDED   reads the sealed GEN2_STORE (seed + held-out experience, including negative
 *                 priors and the heldout-transpose non-win), pays metered lookup cost
 * The compositional families are disjoint from every Gen-1 and Gen-2 family (M563 proof).
 *
 * Every counted output is re-executed live and checked against the independent SHA-256 oracle.
 * Full construction cost is charged: C_total_N(M_3) = C_construct / N + C_exec(M_3), including
 * synthesis, candidate exploration, incumbent baselines, oracle checks and ledger lookup.
 * Successor Advantage = (V(M_3) - V(M_2)) / V(M_2) is reported at N=1 and N=10 with exact N*.
 * Non-wins are preserved as NOT_PROMOTED.
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
import {
  auditHonesty,
  buildM563Manifest,
  canonicalSha256,
  deepFreeze,
  GEN3_FAMILY_IDS,
  isRecord,
  MG_HONESTY_FOOTER,
  MG_SEQUENCE,
  MULTIGEN_HONESTY,
  type MultigenHonestyBlock,
} from "./m563-disjoint-workload-taxonomy";
import {
  aggregateAdvantage,
  buildGenerationExperience,
  buildM564Manifest,
  constructFamily,
  evaluateFamilyAdvantage,
  summarizeArm,
  type AggregateAdvantage,
  type ArmSummary,
  type FamilyAdvantageRecord,
  type FamilyConstructionRecord,
  type GuidanceMode,
} from "./m564-sealed-motif-prior-store";

export const M565_CONTRACT = "aethel.multigen-successor.m565-gen3-compositional-successor/1" as const;
export const M565_MILESTONE = "M565" as const;
export const M565_PASS = "PASS_1_MULTIGEN_COMPOUNDING_ENGINE_CPU_LIVE" as const;
export const M565_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M565_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multigen-successor/m565-gen3-compositional-successor.ts",
  "scripts/check-m565-gen3-compositional-successor.ts",
]);

export interface Gen3Arm {
  readonly mode: GuidanceMode;
  readonly experienceSource: "NONE" | "GEN1_STORE" | "GEN2_STORE";
  readonly storeSha256: string | null;
  readonly constructions: readonly FamilyConstructionRecord[];
  readonly advantages: readonly FamilyAdvantageRecord[];
  readonly arm: ArmSummary;
  readonly aggregate: AggregateAdvantage;
  readonly oracleExactCount: number;
  readonly armSha256: string;
}

export interface CompoundingComparison {
  readonly coldConstruct: number;
  readonly gen1GuidedConstruct: number;
  readonly gen2GuidedConstruct: number;
  readonly gen1GuidedConstructReductionVsCold: number;
  readonly gen2GuidedConstructReductionVsCold: number;
  readonly gen2GuidedConstructReductionVsGen1Guided: number;
  readonly coldBreakEvenNStar: number | null;
  readonly gen1GuidedBreakEvenNStar: number | null;
  readonly gen2GuidedBreakEvenNStar: number | null;
  readonly gen2GuidedNStarNotWorseThanCold: boolean;
  readonly verifiedHitsCold: number;
  readonly verifiedHitsGen1Guided: number;
  readonly verifiedHitsGen2Guided: number;
  readonly compoundingObserved: boolean;
}

export interface M565Manifest {
  readonly contract: typeof M565_CONTRACT;
  readonly milestone: typeof M565_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof M565_PASS;
  readonly prPosition: typeof M565_PR_POSITION;
  readonly transition: "M_2 -> M_3";
  readonly generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL";
  readonly m563ManifestSha256: string;
  readonly m564ManifestSha256: string;
  readonly taxonomyDisjoint: boolean;
  readonly gen3FamilyIds: readonly string[];
  readonly arms: readonly Gen3Arm[];
  readonly comparison: CompoundingComparison;
  readonly successorEquation: "Successor Advantage = (V(M_3) - V(M_2)) / V(M_2)";
  readonly fullCostEquation: "C_total_N(M_3) = C_construct / N + C_exec(M_3)";
  readonly honesty: MultigenHonestyBlock;
  readonly honestyFooter: string;
  readonly m565ManifestSha256: string;
}

function buildArm(mode: GuidanceMode): Gen3Arm {
  const exp = buildGenerationExperience();
  const store = mode === "COLD_START" ? null : mode === "GEN1_GUIDED" ? exp.gen1Store : exp.gen2Store;
  const constructions = GEN3_FAMILY_IDS.map((f) => constructFamily(f, mode, store));
  const advantages = constructions.map((c) => evaluateFamilyAdvantage(c));
  const body = {
    mode,
    experienceSource: mode === "COLD_START" ? ("NONE" as const) : mode === "GEN1_GUIDED" ? ("GEN1_STORE" as const) : ("GEN2_STORE" as const),
    storeSha256: store === null ? null : store.storeSha256,
    constructions: Object.freeze(constructions),
    advantages: Object.freeze(advantages),
    arm: summarizeArm(mode, constructions),
    aggregate: aggregateAdvantage(advantages),
    oracleExactCount: advantages.filter((a) => a.oracleExact).length,
  };
  return deepFreeze({ ...body, armSha256: canonicalSha256(body) });
}

let cachedArms: readonly Gen3Arm[] | null = null;

export function buildGen3Arms(): readonly Gen3Arm[] {
  if (cachedArms === null) cachedArms = Object.freeze([buildArm("COLD_START"), buildArm("GEN1_GUIDED"), buildArm("GEN2_GUIDED")]);
  return cachedArms;
}

function reduction(from: number, to: number): number {
  if (from === 0) return 0;
  const r = Math.round((1 - to / from) * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

function nstarNotWorse(a: number | null, b: number | null): boolean {
  if (a === null) return b === null;
  if (b === null) return true;
  return a <= b;
}

let cachedM565: M565Manifest | null = null;

export function buildM565Manifest(): M565Manifest {
  if (cachedM565 !== null) return cachedM565;
  const m563 = buildM563Manifest();
  const m564 = buildM564Manifest();
  const arms = buildGen3Arms();
  const cold = arms[0];
  const g1 = arms[1];
  const g2 = arms[2];
  const comparison: CompoundingComparison = Object.freeze({
    coldConstruct: cold.arm.cConstruct,
    gen1GuidedConstruct: g1.arm.cConstruct,
    gen2GuidedConstruct: g2.arm.cConstruct,
    gen1GuidedConstructReductionVsCold: reduction(cold.arm.cConstruct, g1.arm.cConstruct),
    gen2GuidedConstructReductionVsCold: reduction(cold.arm.cConstruct, g2.arm.cConstruct),
    gen2GuidedConstructReductionVsGen1Guided: reduction(g1.arm.cConstruct, g2.arm.cConstruct),
    coldBreakEvenNStar: cold.aggregate.breakEvenNStar,
    gen1GuidedBreakEvenNStar: g1.aggregate.breakEvenNStar,
    gen2GuidedBreakEvenNStar: g2.aggregate.breakEvenNStar,
    gen2GuidedNStarNotWorseThanCold: nstarNotWorse(g2.aggregate.breakEvenNStar, cold.aggregate.breakEvenNStar),
    verifiedHitsCold: cold.arm.verifiedHits,
    verifiedHitsGen1Guided: g1.arm.verifiedHits,
    verifiedHitsGen2Guided: g2.arm.verifiedHits,
    compoundingObserved:
      g2.arm.cConstruct < cold.arm.cConstruct && g2.arm.verifiedHits >= cold.arm.verifiedHits && nstarNotWorse(g2.aggregate.breakEvenNStar, cold.aggregate.breakEvenNStar),
  });
  const body = {
    contract: M565_CONTRACT,
    milestone: M565_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: M565_PASS,
    prPosition: M565_PR_POSITION,
    transition: "M_2 -> M_3" as const,
    generation: "GEN_3_DEEP_UNSEEN_COMPOSITIONAL" as const,
    m563ManifestSha256: m563.m563ManifestSha256,
    m564ManifestSha256: m564.m564ManifestSha256,
    taxonomyDisjoint: m563.disjointnessProof.disjoint,
    gen3FamilyIds: GEN3_FAMILY_IDS as readonly string[],
    arms,
    comparison,
    successorEquation: "Successor Advantage = (V(M_3) - V(M_2)) / V(M_2)" as const,
    fullCostEquation: "C_total_N(M_3) = C_construct / N + C_exec(M_3)" as const,
    honesty: MULTIGEN_HONESTY,
    honestyFooter: MG_HONESTY_FOOTER,
  };
  cachedM565 = deepFreeze({ ...body, m565ManifestSha256: canonicalSha256(body) });
  return cachedM565;
}

export function verifyM565Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m565ManifestSha256, ...rest } = candidate;
  if (typeof m565ManifestSha256 !== "string" || canonicalSha256(rest) !== m565ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM565Manifest();
  if (m565ManifestSha256 !== expected.m565ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.m564ManifestSha256 !== expected.m564ManifestSha256) codes.push("M564_BINDING_MISMATCH");
  if (candidate.m563ManifestSha256 !== expected.m563ManifestSha256) codes.push("M563_BINDING_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
