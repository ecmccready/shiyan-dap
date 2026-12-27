/**
 * M583 - Live CPU_LIVE structural-memory ("work-hardening") proof for Computational Material Z
 * (Pass 2, PR 1 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Scope: "material Z" is strictly computational material - the measurable, persistent constitutive
 * behavior of the recursive, cost-accounted, cryptographically sealed plane between the workload
 * surface (X) and the architecture envelope (Y). No physical material, semiconductor process, or
 * fabricated chip is claimed or measured.
 *
 * Work-hardening analogy (computational only): in a work-hardening medium, prior deformation leaves
 * durable internal structure that changes the response to later loading. Here the "deformation" is a
 * construction episode and the durable structure is the sealed ledger of verified optimization
 * motifs plus negative / non-win priors. The constitutive stiffness of the Z plane is defined as
 *
 *   K_Z = C_construct(COLD_START) / C_construct(MEMORY_GUIDED)
 *
 * measured on the same disjoint unseen workloads, with 100% of build cost (synthesis, candidate
 * exploration, incumbent baselines, oracle checks) and sealed-ledger lookup cost charged.
 *
 *   Gen 1 (seed families, cold start)          M_0 -> M_1 seals memory snapshot S_1
 *   Gen 2 (unseen held-out families)          M_1 -> M_2 cold vs S_1-guided; seals S_2
 *   Gen 3 (deep-unseen compositional families) M_2 -> M_3 cold vs S_1-guided vs S_2-guided
 *   OOD non-win controls                      already-optimal / incompressible controls, preserved
 *
 * Every counted output is re-executed live on CPU_LIVE and checked against the independent SHA-256
 * oracle. Net accounting: C_total_N = C_construct / N + C_exec(successor). N = 1 non-wins are
 * preserved as NOT_PROMOTED; exact break-even N* is reported.
 *
 * Self-contained against origin/main: reuses only merged M563/M564 CPU_LIVE modules; does not
 * import the parallel Pass 1 modules M578-M582.
 *
 * Honesty: CPU_LIVE sole live substrate; GPU/TPU NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY;
 * physical chip NOT_ESTABLISHED; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.
 */
import {
  auditHonesty,
  buildM563Manifest,
  canonicalSha256,
  deepFreeze,
  GEN1_FAMILY_IDS,
  GEN2_FAMILY_IDS,
  GEN3_FAMILY_IDS,
  isRecord,
  MG_HONESTY_FOOTER,
  MULTIGEN_HONESTY,
  OOD_FAMILY_IDS,
  round12,
  sumCosts,
  type FamilyId,
  type FiveTermCost,
  type MultigenHonestyBlock,
} from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  aggregateAdvantage,
  buildGenerationExperience,
  buildM564Manifest,
  constructFamily,
  evaluateFamilyAdvantage,
  sealStore,
  summarizeArm,
  verifySealedStore,
  type AggregateAdvantage,
  type ArmSummary,
  type FamilyAdvantageRecord,
  type FamilyConstructionRecord,
  type GuidanceMode,
  type SealedMotifPriorStore,
} from "../multigen-successor/m564-sealed-motif-prior-store";

export const M583_CONTRACT = "aethel.material-z.m583-structural-memory-work-hardening/1" as const;
export const M583_MILESTONE = "M583" as const;
export const MZ_SEQUENCE = "M578-M592 Computational Material Z Constitutive Engine" as const;
export const MZ_PASS_2 = "PASS_2_STRUCTURAL_MEMORY_SEALED_LEDGER_REPLAY_ANTI_OVERCLAIM_API" as const;
export const M583_PR_POSITION = "Pass 2, PR 1 of 5" as const;
export const M583_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m583-structural-memory-work-hardening.ts",
  "scripts/check-m583-structural-memory.ts",
]);

export const MATERIAL_Z_SCOPE =
  "Computational Material Z: the measurable constitutive behavior of the recursive, cost-accounted, cryptographically sealed plane between workload surface X and architecture envelope Y. Computational abstraction only; no physical material, semiconductor process, or fabricated chip is claimed." as const;

export interface MaterialZHonestyBlock extends MultigenHonestyBlock {
  readonly materialZScope: "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY";
  readonly physicalMaterialClaimed: false;
  readonly semiconductorProcessClaimed: false;
  readonly fabricatedChipClaimed: false;
}

export const MATERIAL_Z_HONESTY: MaterialZHonestyBlock = Object.freeze({
  ...MULTIGEN_HONESTY,
  materialZScope: "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY" as const,
  physicalMaterialClaimed: false as const,
  semiconductorProcessClaimed: false as const,
  fabricatedChipClaimed: false as const,
});

export const MATERIAL_Z_HONESTY_FOOTER: string =
  "Computational Material Z is a computational abstraction only (no physical material, semiconductor, or fabricated chip claim). " + MG_HONESTY_FOOTER;

const MATERIAL_Z_EXTRA_EXPECTATIONS: Readonly<Record<string, string | boolean>> = Object.freeze({
  materialZScope: "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY",
  physicalMaterialClaimed: false,
  semiconductorProcessClaimed: false,
  fabricatedChipClaimed: false,
});

/** Honesty audit: strict Profile A/B/C block plus the computational-material-only scope fields. */
export function auditMaterialZHonesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const base: Record<string, unknown> = {};
  for (const k of Object.keys(MULTIGEN_HONESTY)) base[k] = candidate[k];
  const codes = auditHonesty(base);
  for (const k of Object.keys(MATERIAL_Z_EXTRA_EXPECTATIONS)) {
    if (candidate[k] !== MATERIAL_Z_EXTRA_EXPECTATIONS[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  for (const k of Object.keys(candidate)) {
    if (!(k in MULTIGEN_HONESTY) && !(k in MATERIAL_Z_EXTRA_EXPECTATIONS)) codes.push("HONESTY_UNKNOWN_FIELD_" + k);
  }
  return codes;
}

export function fiveTermResidual(c: FiveTermCost): number {
  return c.total - (c.compute + c.memory + c.network + c.coordination + c.overhead);
}

export type MemorySnapshotId = "S_1_AFTER_GEN_1" | "S_2_AFTER_GEN_2" | "S_3_AFTER_GEN_3";

export interface StructuralMemorySnapshot {
  readonly snapshotId: MemorySnapshotId;
  readonly sealedAfterGeneration: "GEN_1" | "GEN_2" | "GEN_3";
  readonly sourceGenerations: readonly string[];
  readonly store: SealedMotifPriorStore;
  readonly storeSha256: string;
  readonly chainHeadSha256: string;
  readonly recordCount: number;
  readonly motifPriorCount: number;
  readonly verifiedWinCount: number;
  readonly negativePriorCount: number;
  readonly nonWinCount: number;
  readonly sealedStoreVerified: boolean;
  readonly snapshotSha256: string;
}

function snapshot(
  snapshotId: MemorySnapshotId,
  sealedAfterGeneration: "GEN_1" | "GEN_2" | "GEN_3",
  store: SealedMotifPriorStore,
): StructuralMemorySnapshot {
  const body = {
    snapshotId,
    sealedAfterGeneration,
    sourceGenerations: store.sourceGenerations,
    store,
    storeSha256: store.storeSha256,
    chainHeadSha256: store.chainHeadSha256,
    recordCount: store.recordCount,
    motifPriorCount: store.motifPriors.length,
    verifiedWinCount: store.verifiedWins.length,
    negativePriorCount: store.negativePriors.length,
    nonWinCount: store.nonWins.length,
    sealedStoreVerified: verifySealedStore(store),
  };
  return deepFreeze({ ...body, snapshotSha256: canonicalSha256(body) });
}

export type MemoryArmId =
  | "GEN1_COLD_START"
  | "GEN2_COLD_START"
  | "GEN2_S1_GUIDED"
  | "GEN3_COLD_START"
  | "GEN3_S1_GUIDED"
  | "GEN3_S2_GUIDED"
  | "OOD_COLD_START"
  | "OOD_S1_GUIDED"
  | "OOD_S2_GUIDED";

export interface MemoryArm {
  readonly armId: MemoryArmId;
  readonly generation: "GEN_1_SEED" | "GEN_2_UNSEEN_HELD_OUT" | "GEN_3_DEEP_UNSEEN_COMPOSITIONAL" | "OOD_NON_WIN_CONTROL";
  readonly mode: GuidanceMode;
  readonly memorySnapshot: MemorySnapshotId | "NONE";
  readonly memoryStoreSha256: string | null;
  readonly familyIds: readonly string[];
  readonly constructions: readonly FamilyConstructionRecord[];
  readonly advantages: readonly FamilyAdvantageRecord[];
  readonly arm: ArmSummary;
  readonly aggregate: AggregateAdvantage;
  readonly constructionCostFiveTerm: FiveTermCost;
  readonly fiveTermResidual: number;
  readonly breakdownSum: number;
  readonly breakdownConserved: boolean;
  readonly ledgerLookupCost: number;
  readonly lookupChargedWhenGuided: boolean;
  readonly oracleExactCount: number;
  readonly allOracleExact: boolean;
  readonly exploredCandidates: number;
  readonly wastedExplorationCost: number;
  readonly baselineRetainedCount: number;
  readonly armSha256: string;
}

function wastedExploration(records: readonly FamilyConstructionRecord[]): number {
  let wasted = 0;
  for (const rec of records) {
    for (const c of rec.candidates) {
      if (!c.explored) continue;
      if (c.status === "REJECTED_NOT_CHEAPER" || c.status === "REJECTED_NOT_EXACT") {
        wasted += c.executionCost.total + c.oracleCheckCost + c.synthesisCost;
      }
    }
  }
  return wasted;
}

export function buildMemoryArm(
  armId: MemoryArmId,
  generation: MemoryArm["generation"],
  familyIds: readonly FamilyId[],
  mode: GuidanceMode,
  memorySnapshot: MemoryArm["memorySnapshot"],
  store: SealedMotifPriorStore | null,
): MemoryArm {
  const memoKey = [armId, generation, familyIds.join(","), mode, memorySnapshot, store === null ? "NONE" : store.storeSha256].join("|");
  const memoHit = armMemo.get(memoKey);
  if (memoHit !== undefined) return memoHit;
  const constructions = familyIds.map((f) => constructFamily(f, mode, mode === "COLD_START" ? null : store));
  const advantages = constructions.map((c) => evaluateFamilyAdvantage(c));
  const five = sumCosts(constructions.map((c) => c.constructionCost));
  const breakdownSum = constructions.reduce(
    (a, c) => a + c.constructionBreakdown.synthesis + c.constructionBreakdown.exploration + c.constructionBreakdown.oracleChecks + c.constructionBreakdown.ledgerLookup,
    0,
  );
  const lookup = constructions.reduce((a, c) => a + c.constructionBreakdown.ledgerLookup, 0);
  const exactCount = advantages.filter((a) => a.oracleExact).length;
  const body = {
    armId,
    generation,
    mode,
    memorySnapshot,
    memoryStoreSha256: mode === "COLD_START" || store === null ? null : store.storeSha256,
    familyIds: Object.freeze([...familyIds] as string[]),
    constructions: Object.freeze(constructions),
    advantages: Object.freeze(advantages),
    arm: summarizeArm(mode, constructions),
    aggregate: aggregateAdvantage(advantages),
    constructionCostFiveTerm: five,
    fiveTermResidual: fiveTermResidual(five),
    breakdownSum,
    breakdownConserved: breakdownSum === five.total && constructions.every((c) => c.constructionBreakdown.hiddenOverhead === 0),
    ledgerLookupCost: lookup,
    lookupChargedWhenGuided: mode === "COLD_START" ? lookup === 0 : lookup > 0,
    oracleExactCount: exactCount,
    allOracleExact: exactCount === advantages.length && constructions.every((c) => c.incumbentOracleExact && c.selectedOracleExact),
    exploredCandidates: constructions.reduce((a, c) => a + c.exploredCount, 0),
    wastedExplorationCost: wastedExploration(constructions),
    baselineRetainedCount: constructions.filter((c) => c.baselineRetained).length,
  };
  const built = deepFreeze({ ...body, armSha256: canonicalSha256(body) });
  armMemo.set(memoKey, built);
  return built;
}

/**
 * Deterministic memo of pure CPU_LIVE arm constructions keyed by arm, families, mode and the sealed
 * memory store digest. A cached arm is identical to a freshly constructed arm (same records, costs
 * and digests); only repeated wall-clock work during replay and tamper probes is avoided.
 */
const armMemo = new Map<string, MemoryArm>();

export interface WorkHardeningRow {
  readonly generation: MemoryArm["generation"];
  readonly armId: MemoryArmId;
  readonly memorySnapshot: MemoryArm["memorySnapshot"];
  readonly memoryRecordCount: number;
  readonly cConstruct: number;
  readonly ledgerLookupCost: number;
  readonly exploredCandidates: number;
  readonly constitutiveStiffnessKZ: number;
  readonly constructReductionVsCold: number;
  readonly breakEvenNStar: number | null;
  readonly singleRunAdvantage: number;
  readonly singleRunVerdict: "PROMOTED" | "NOT_PROMOTED";
  readonly atN10Advantage: number;
  readonly atN10Verdict: "PROMOTED" | "NOT_PROMOTED";
}

function reduction(cold: number, guided: number): number {
  return cold === 0 ? 0 : round12(1 - guided / cold);
}

function stiffness(cold: number, guided: number): number {
  return guided === 0 ? 0 : round12(cold / guided);
}

function hardeningRow(a: MemoryArm, cold: MemoryArm, memoryRecordCount: number): WorkHardeningRow {
  return Object.freeze({
    generation: a.generation,
    armId: a.armId,
    memorySnapshot: a.memorySnapshot,
    memoryRecordCount,
    cConstruct: a.arm.cConstruct,
    ledgerLookupCost: a.ledgerLookupCost,
    exploredCandidates: a.exploredCandidates,
    constitutiveStiffnessKZ: stiffness(cold.arm.cConstruct, a.arm.cConstruct),
    constructReductionVsCold: reduction(cold.arm.cConstruct, a.arm.cConstruct),
    breakEvenNStar: a.aggregate.breakEvenNStar,
    singleRunAdvantage: a.aggregate.singleRun.successorAdvantage,
    singleRunVerdict: a.aggregate.singleRun.verdict,
    atN10Advantage: a.aggregate.atN10.successorAdvantage,
    atN10Verdict: a.aggregate.atN10.verdict,
  });
}

export interface OodPreservation {
  readonly controlFamilyIds: readonly string[];
  readonly controlCount: number;
  readonly allBaselineRetained: boolean;
  readonly allHonestlyNotPromoted: boolean;
  readonly allPreservedVisible: boolean;
  readonly nonWinsPreserved: boolean;
  readonly coldWastedExplorationCost: number;
  readonly s2GuidedWastedExplorationCost: number;
  readonly s2GuidedWastedExplorationReductionVsCold: number;
  readonly coldConstruct: number;
  readonly s2GuidedConstruct: number;
  readonly s2GuidedConstructReductionVsCold: number;
  readonly negativePriorsReduceWastedExploration: boolean;
}

export interface StructuralMemoryRun {
  readonly snapshots: readonly StructuralMemorySnapshot[];
  readonly arms: readonly MemoryArm[];
  readonly gen3ColdConstructions: readonly FamilyConstructionRecord[];
}

let cachedRun: StructuralMemoryRun | null = null;

/** Deterministic live CPU_LIVE run of the structural-memory proof (memoized; pure). */
export function runStructuralMemory(): StructuralMemoryRun {
  if (cachedRun !== null) return cachedRun;
  const exp = buildGenerationExperience();
  const s1 = snapshot("S_1_AFTER_GEN_1", "GEN_1", exp.gen1Store);
  const s2 = snapshot("S_2_AFTER_GEN_2", "GEN_2", exp.gen2Store);
  const gen3ColdRecords = GEN3_FAMILY_IDS.map((f) => constructFamily(f, "COLD_START", null));
  const gen3Store = sealStore("GEN2_STORE", [
    { generation: "GEN_1", records: exp.gen1ColdStart },
    { generation: "GEN_2", records: exp.gen2ColdStart },
    { generation: "GEN_2", records: gen3ColdRecords },
  ]);
  const s3 = snapshot("S_3_AFTER_GEN_3", "GEN_3", gen3Store);

  const arms: MemoryArm[] = [
    buildMemoryArm("GEN1_COLD_START", "GEN_1_SEED", GEN1_FAMILY_IDS, "COLD_START", "NONE", null),
    buildMemoryArm("GEN2_COLD_START", "GEN_2_UNSEEN_HELD_OUT", GEN2_FAMILY_IDS, "COLD_START", "NONE", null),
    buildMemoryArm("GEN2_S1_GUIDED", "GEN_2_UNSEEN_HELD_OUT", GEN2_FAMILY_IDS, "GEN1_GUIDED", "S_1_AFTER_GEN_1", exp.gen1Store),
    buildMemoryArm("GEN3_COLD_START", "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", GEN3_FAMILY_IDS, "COLD_START", "NONE", null),
    buildMemoryArm("GEN3_S1_GUIDED", "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", GEN3_FAMILY_IDS, "GEN1_GUIDED", "S_1_AFTER_GEN_1", exp.gen1Store),
    buildMemoryArm("GEN3_S2_GUIDED", "GEN_3_DEEP_UNSEEN_COMPOSITIONAL", GEN3_FAMILY_IDS, "GEN2_GUIDED", "S_2_AFTER_GEN_2", exp.gen2Store),
    buildMemoryArm("OOD_COLD_START", "OOD_NON_WIN_CONTROL", OOD_FAMILY_IDS, "COLD_START", "NONE", null),
    buildMemoryArm("OOD_S1_GUIDED", "OOD_NON_WIN_CONTROL", OOD_FAMILY_IDS, "GEN1_GUIDED", "S_1_AFTER_GEN_1", exp.gen1Store),
    buildMemoryArm("OOD_S2_GUIDED", "OOD_NON_WIN_CONTROL", OOD_FAMILY_IDS, "GEN2_GUIDED", "S_2_AFTER_GEN_2", exp.gen2Store),
  ];
  cachedRun = deepFreeze({ snapshots: [s1, s2, s3], arms, gen3ColdConstructions: gen3ColdRecords });
  return cachedRun;
}

export function armById(run: StructuralMemoryRun, id: MemoryArmId): MemoryArm {
  const hit = run.arms.find((a) => a.armId === id);
  if (hit === undefined) throw new Error("M583: missing arm " + id);
  return hit;
}

export interface M583Manifest {
  readonly contract: typeof M583_CONTRACT;
  readonly milestone: typeof M583_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof MZ_PASS_2;
  readonly prPosition: typeof M583_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly materialZScope: typeof MATERIAL_Z_SCOPE;
  readonly stiffnessDefinition: "K_Z = C_construct(COLD_START) / C_construct(MEMORY_GUIDED) on the same disjoint unseen workloads, full build + sealed-ledger lookup cost charged";
  readonly netCostRule: "C_total_N = C_construct / N + C_exec(successor); C_construct includes synthesis + exploration + incumbent baseline + oracle checks + sealed-ledger lookup";
  readonly m563ManifestSha256: string;
  readonly m564ManifestSha256: string;
  readonly taxonomyDisjoint: boolean;
  readonly taxonomyMerkleRootSha256: string;
  readonly structuralMemory: readonly StructuralMemorySnapshot[];
  readonly memoryAccumulates: boolean;
  readonly arms: readonly MemoryArm[];
  readonly workHardeningCurve: readonly WorkHardeningRow[];
  readonly gen3StiffnessS1: number;
  readonly gen3StiffnessS2: number;
  readonly gen2StiffnessS1: number;
  readonly gen3ConstructReductionS2VsCold: number;
  readonly gen3ColdBreakEvenNStar: number | null;
  readonly gen3S2GuidedBreakEvenNStar: number | null;
  readonly gen3SingleRunHonestlyNotPromoted: boolean;
  readonly workHardeningObserved: boolean;
  readonly fiveTermConservationHolds: boolean;
  readonly lookupChargedOnEveryGuidedArm: boolean;
  readonly oodPreservation: OodPreservation;
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: string;
  readonly wallClockExcludedFromDigest: true;
  readonly m583ManifestSha256: string;
}

let cachedM583: M583Manifest | null = null;

export function buildM583Manifest(): M583Manifest {
  if (cachedM583 !== null) return cachedM583;
  const run = runStructuralMemory();
  const m563 = buildM563Manifest();
  const [s1, s2, s3] = run.snapshots;
  const g2c = armById(run, "GEN2_COLD_START");
  const g2g = armById(run, "GEN2_S1_GUIDED");
  const g3c = armById(run, "GEN3_COLD_START");
  const g3s1 = armById(run, "GEN3_S1_GUIDED");
  const g3s2 = armById(run, "GEN3_S2_GUIDED");
  const oc = armById(run, "OOD_COLD_START");
  const os1 = armById(run, "OOD_S1_GUIDED");
  const os2 = armById(run, "OOD_S2_GUIDED");
  const curve: WorkHardeningRow[] = [
    hardeningRow(armById(run, "GEN1_COLD_START"), armById(run, "GEN1_COLD_START"), 0),
    hardeningRow(g2c, g2c, 0),
    hardeningRow(g2g, g2c, s1.recordCount),
    hardeningRow(g3c, g3c, 0),
    hardeningRow(g3s1, g3c, s1.recordCount),
    hardeningRow(g3s2, g3c, s2.recordCount),
    hardeningRow(oc, oc, 0),
    hardeningRow(os1, oc, s1.recordCount),
    hardeningRow(os2, oc, s2.recordCount),
  ];
  const oodArms = [oc, os1, os2];
  const oodAllRetained = oodArms.every((a) => a.baselineRetainedCount === a.constructions.length);
  const oodAllNotPromoted = oodArms.every((a) => a.aggregate.singleRun.verdict === "NOT_PROMOTED" && a.aggregate.atN10.verdict === "NOT_PROMOTED" && a.aggregate.breakEvenNStar === null);
  const ood: OodPreservation = Object.freeze({
    controlFamilyIds: Object.freeze([...OOD_FAMILY_IDS] as string[]),
    controlCount: OOD_FAMILY_IDS.length,
    allBaselineRetained: oodAllRetained,
    allHonestlyNotPromoted: oodAllNotPromoted,
    allPreservedVisible: oodArms.every((a) => a.constructions.length === OOD_FAMILY_IDS.length),
    nonWinsPreserved: oodAllRetained && oodAllNotPromoted,
    coldWastedExplorationCost: oc.wastedExplorationCost,
    s2GuidedWastedExplorationCost: os2.wastedExplorationCost,
    s2GuidedWastedExplorationReductionVsCold: reduction(oc.wastedExplorationCost, os2.wastedExplorationCost),
    coldConstruct: oc.arm.cConstruct,
    s2GuidedConstruct: os2.arm.cConstruct,
    s2GuidedConstructReductionVsCold: reduction(oc.arm.cConstruct, os2.arm.cConstruct),
    negativePriorsReduceWastedExploration: os2.wastedExplorationCost < oc.wastedExplorationCost,
  });
  const body = {
    contract: M583_CONTRACT,
    milestone: M583_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: MZ_PASS_2,
    prPosition: M583_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    materialZScope: MATERIAL_Z_SCOPE,
    stiffnessDefinition: "K_Z = C_construct(COLD_START) / C_construct(MEMORY_GUIDED) on the same disjoint unseen workloads, full build + sealed-ledger lookup cost charged" as const,
    netCostRule: "C_total_N = C_construct / N + C_exec(successor); C_construct includes synthesis + exploration + incumbent baseline + oracle checks + sealed-ledger lookup" as const,
    m563ManifestSha256: m563.m563ManifestSha256,
    m564ManifestSha256: buildM564Manifest().m564ManifestSha256,
    taxonomyDisjoint: m563.disjointnessProof.disjoint,
    taxonomyMerkleRootSha256: m563.disjointnessProof.merkleRootSha256,
    structuralMemory: run.snapshots,
    memoryAccumulates: s1.recordCount < s2.recordCount && s2.recordCount <= s3.recordCount && run.snapshots.every((s) => s.sealedStoreVerified),
    arms: run.arms,
    workHardeningCurve: Object.freeze(curve),
    gen3StiffnessS1: stiffness(g3c.arm.cConstruct, g3s1.arm.cConstruct),
    gen3StiffnessS2: stiffness(g3c.arm.cConstruct, g3s2.arm.cConstruct),
    gen2StiffnessS1: stiffness(g2c.arm.cConstruct, g2g.arm.cConstruct),
    gen3ConstructReductionS2VsCold: reduction(g3c.arm.cConstruct, g3s2.arm.cConstruct),
    gen3ColdBreakEvenNStar: g3c.aggregate.breakEvenNStar,
    gen3S2GuidedBreakEvenNStar: g3s2.aggregate.breakEvenNStar,
    gen3SingleRunHonestlyNotPromoted: [g3c, g3s1, g3s2].every((a) => a.aggregate.singleRun.verdict === "NOT_PROMOTED"),
    workHardeningObserved: g3s2.arm.cConstruct < g3c.arm.cConstruct && g2g.arm.cConstruct < g2c.arm.cConstruct,
    fiveTermConservationHolds: run.arms.every((a) => a.fiveTermResidual === 0 && a.breakdownConserved),
    lookupChargedOnEveryGuidedArm: run.arms.every((a) => a.lookupChargedWhenGuided),
    oodPreservation: ood,
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cachedM583 = deepFreeze({ ...body, m583ManifestSha256: canonicalSha256(body) });
  return cachedM583;
}

export function verifyM583Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m583ManifestSha256, ...rest } = candidate;
  if (typeof m583ManifestSha256 !== "string" || canonicalSha256(rest) !== m583ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  const expected = buildM583Manifest();
  if (m583ManifestSha256 !== expected.m583ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditMaterialZHonesty(candidate.honesty));
  if (candidate.m563ManifestSha256 !== expected.m563ManifestSha256) codes.push("M563_BINDING_MISMATCH");
  if (candidate.m564ManifestSha256 !== expected.m564ManifestSha256) codes.push("M564_BINDING_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

