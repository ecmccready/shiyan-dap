/**
 * M566 - OOD / already-optimal non-win preservation audit on CPU_LIVE
 * (Pass 1, PR 4 of 5, M563-M577 Multi-Generation Unseen-Workload Successor Convergence).
 *
 * Two out-of-distribution controls are executed live on CPU_LIVE under all three construction arms
 * (Cold-Start, Gen-1-Guided, Gen-2-Guided):
 *   ood-already-optimal-reduce    sequential reduction already at its baseline optimum
 *   ood-incompressible-hash-mix   data-dependent integer hash mix; the only cheaper candidate
 *                                 (mix-truncated-rounds) is not oracle-exact and is rejected
 * The audit proves, for every arm and both controls:
 *   - the baseline is retained (no candidate is both oracle-exact and cheaper)
 *   - the control stays visible in the record (never silently dropped)
 *   - full-cost single-run and N=10 Successor Advantage are reported and the verdict is
 *     NOT_PROMOTED, with break-even N* = null (never breaks even)
 * and measures whether sealed negative priors reduce wasted exploration cost on the controls in
 * Generation 3 compared with cold start. The result is reported as measured, win or non-win.
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
import {
  auditHonesty,
  buildM563Manifest,
  canonicalSha256,
  deepFreeze,
  isRecord,
  MG_HONESTY_FOOTER,
  MG_SEQUENCE,
  MULTIGEN_HONESTY,
  OOD_FAMILY_IDS,
  type FamilyId,
  type MultigenHonestyBlock,
} from "./m563-disjoint-workload-taxonomy";
import {
  buildGenerationExperience,
  buildM564Manifest,
  constructFamily,
  evaluateFamilyAdvantage,
  type FamilyAdvantageRecord,
  type FamilyConstructionRecord,
  type GuidanceMode,
} from "./m564-sealed-motif-prior-store";
import { buildM565Manifest } from "./m565-gen3-compositional-successor";

export const M566_CONTRACT = "aethel.multigen-successor.m566-ood-nonwin-preservation-audit/1" as const;
export const M566_MILESTONE = "M566" as const;
export const M566_PASS = "PASS_1_MULTIGEN_COMPOUNDING_ENGINE_CPU_LIVE" as const;
export const M566_PR_POSITION = "Pass 1, PR 4 of 5" as const;
export const M566_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multigen-successor/m566-ood-nonwin-preservation-audit.ts",
  "scripts/check-m566-ood-nonwin-preservation-audit.ts",
]);

export interface OodControlRecord {
  readonly familyId: FamilyId;
  readonly mode: GuidanceMode;
  readonly construction: FamilyConstructionRecord;
  readonly advantage: FamilyAdvantageRecord;
  readonly baselineRetained: boolean;
  readonly preservedVisible: true;
  readonly silentlyDropped: false;
  readonly rejectedNotCheaper: number;
  readonly rejectedNotExact: number;
  readonly skippedByPrior: number;
  readonly wastedExplorationCost: number;
  readonly cConstruct: number;
  readonly verdictN1: "NOT_PROMOTED" | "PROMOTED";
  readonly verdictN10: "NOT_PROMOTED" | "PROMOTED";
  readonly honestlyNotPromoted: boolean;
  readonly recordSha256: string;
}

export interface OodArmSummary {
  readonly mode: GuidanceMode;
  readonly controls: readonly OodControlRecord[];
  readonly controlCount: number;
  readonly allBaselineRetained: boolean;
  readonly allPreservedVisible: boolean;
  readonly allHonestlyNotPromoted: boolean;
  readonly exploredCandidates: number;
  readonly wastedExplorationCost: number;
  readonly cConstruct: number;
  readonly ledgerLookup: number;
}

export interface NegativePriorEffect {
  readonly coldExplored: number;
  readonly gen1GuidedExplored: number;
  readonly gen2GuidedExplored: number;
  readonly coldWastedExplorationCost: number;
  readonly gen1GuidedWastedExplorationCost: number;
  readonly gen2GuidedWastedExplorationCost: number;
  readonly coldConstruct: number;
  readonly gen1GuidedConstruct: number;
  readonly gen2GuidedConstruct: number;
  readonly gen2GuidedWastedExplorationReductionVsCold: number;
  readonly gen2GuidedConstructReductionVsCold: number;
  readonly negativePriorsReduceWastedExploration: boolean;
}

export interface M566Manifest {
  readonly contract: typeof M566_CONTRACT;
  readonly milestone: typeof M566_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof M566_PASS;
  readonly prPosition: typeof M566_PR_POSITION;
  readonly m563ManifestSha256: string;
  readonly m564ManifestSha256: string;
  readonly m565ManifestSha256: string;
  readonly oodFamilyIds: readonly string[];
  readonly arms: readonly OodArmSummary[];
  readonly negativePriorEffect: NegativePriorEffect;
  readonly nonWinsPreserved: boolean;
  readonly honesty: MultigenHonestyBlock;
  readonly honestyFooter: string;
  readonly m566ManifestSha256: string;
}

function buildControl(familyId: FamilyId, mode: GuidanceMode): OodControlRecord {
  const exp = buildGenerationExperience();
  const store = mode === "COLD_START" ? null : mode === "GEN1_GUIDED" ? exp.gen1Store : exp.gen2Store;
  const construction = constructFamily(familyId, mode, store);
  const advantage = evaluateFamilyAdvantage(construction);
  const explored = construction.candidates.filter((c) => c.explored);
  const wasted = explored.reduce((a, c) => a + c.executionCost.total + c.oracleCheckCost + c.synthesisCost, 0);
  const body = {
    familyId,
    mode,
    construction,
    advantage,
    baselineRetained: construction.baselineRetained,
    preservedVisible: true as const,
    silentlyDropped: false as const,
    rejectedNotCheaper: explored.filter((c) => c.status === "REJECTED_NOT_CHEAPER").length,
    rejectedNotExact: explored.filter((c) => c.status === "REJECTED_NOT_EXACT").length,
    skippedByPrior: construction.candidates.filter((c) => c.status === "SKIPPED_BY_PRIOR_RANK").length,
    wastedExplorationCost: wasted,
    cConstruct: construction.constructionCost.total,
    verdictN1: advantage.singleRun.verdict,
    verdictN10: advantage.atN10.verdict,
    honestlyNotPromoted:
      construction.baselineRetained && advantage.oracleExact && advantage.singleRun.verdict === "NOT_PROMOTED" &&
      advantage.atN10.verdict === "NOT_PROMOTED" && advantage.breakEvenNStar === null,
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

function buildArm(mode: GuidanceMode): OodArmSummary {
  const controls = OOD_FAMILY_IDS.map((f) => buildControl(f, mode));
  return deepFreeze({
    mode,
    controls: Object.freeze(controls),
    controlCount: controls.length,
    allBaselineRetained: controls.every((c) => c.baselineRetained),
    allPreservedVisible: controls.every((c) => c.preservedVisible && !c.silentlyDropped),
    allHonestlyNotPromoted: controls.every((c) => c.honestlyNotPromoted),
    exploredCandidates: controls.reduce((a, c) => a + c.construction.exploredCount, 0),
    wastedExplorationCost: controls.reduce((a, c) => a + c.wastedExplorationCost, 0),
    cConstruct: controls.reduce((a, c) => a + c.cConstruct, 0),
    ledgerLookup: controls.reduce((a, c) => a + c.construction.constructionBreakdown.ledgerLookup, 0),
  });
}

function reduction(from: number, to: number): number {
  if (from === 0) return 0;
  const r = Math.round((1 - to / from) * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

let cachedM566: M566Manifest | null = null;

export function buildM566Manifest(): M566Manifest {
  if (cachedM566 !== null) return cachedM566;
  const arms = [buildArm("COLD_START"), buildArm("GEN1_GUIDED"), buildArm("GEN2_GUIDED")];
  const [cold, g1, g2] = arms;
  const effect: NegativePriorEffect = Object.freeze({
    coldExplored: cold.exploredCandidates,
    gen1GuidedExplored: g1.exploredCandidates,
    gen2GuidedExplored: g2.exploredCandidates,
    coldWastedExplorationCost: cold.wastedExplorationCost,
    gen1GuidedWastedExplorationCost: g1.wastedExplorationCost,
    gen2GuidedWastedExplorationCost: g2.wastedExplorationCost,
    coldConstruct: cold.cConstruct,
    gen1GuidedConstruct: g1.cConstruct,
    gen2GuidedConstruct: g2.cConstruct,
    gen2GuidedWastedExplorationReductionVsCold: reduction(cold.wastedExplorationCost, g2.wastedExplorationCost),
    gen2GuidedConstructReductionVsCold: reduction(cold.cConstruct, g2.cConstruct),
    negativePriorsReduceWastedExploration: g2.wastedExplorationCost < cold.wastedExplorationCost,
  });
  const body = {
    contract: M566_CONTRACT,
    milestone: M566_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: M566_PASS,
    prPosition: M566_PR_POSITION,
    m563ManifestSha256: buildM563Manifest().m563ManifestSha256,
    m564ManifestSha256: buildM564Manifest().m564ManifestSha256,
    m565ManifestSha256: buildM565Manifest().m565ManifestSha256,
    oodFamilyIds: OOD_FAMILY_IDS as readonly string[],
    arms: Object.freeze(arms),
    negativePriorEffect: effect,
    nonWinsPreserved: arms.every((a) => a.controlCount === 2 && a.allBaselineRetained && a.allPreservedVisible && a.allHonestlyNotPromoted),
    honesty: MULTIGEN_HONESTY,
    honestyFooter: MG_HONESTY_FOOTER,
  };
  cachedM566 = deepFreeze({ ...body, m566ManifestSha256: canonicalSha256(body) });
  return cachedM566;
}

export function verifyM566Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m566ManifestSha256, ...rest } = candidate;
  if (typeof m566ManifestSha256 !== "string" || canonicalSha256(rest) !== m566ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM566Manifest();
  if (m566ManifestSha256 !== expected.m566ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.nonWinsPreserved !== true) codes.push("NON_WIN_NOT_PRESERVED");
  if (candidate.m565ManifestSha256 !== expected.m565ManifestSha256) codes.push("M565_BINDING_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
