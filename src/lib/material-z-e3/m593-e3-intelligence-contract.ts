/**
 * M593 - Material Z E3 Generalized Autonomous Intelligence contract (Pass 1, PR 1 of 5,
 * M593-M607 Material Z E3 Generalized Autonomous Intelligence).
 *
 * Context: the sealed ACV-2 / AC-2 history records AC-2 as NOT MET because of its E3 criterion.
 * That sealed history is preserved byte-for-byte and is never rewritten by this sequence. Instead,
 * this additive sequence builds a separate, honestly bounded evidence track that addresses the E3
 * criterion as a sum of the whole stack, using Computational Material Z structural memory:
 *   E3_1 cross-domain transfer of sealed structural memory across fundamentally different domains,
 *   E3_2 autonomous discovery of strategies absent from the seed strategy catalog,
 *   E3_3 endogenous improvement of the learning architecture itself (later passes).
 *
 * "Generalized autonomous intelligence" here is strictly an engineering capability claim about
 * measured CPU_LIVE construction-cost behavior under full construction-cost accounting, fail-closed
 * gates and independent SHA-256 oracles. It is never a claim of AGI, sentience, consciousness,
 * physical material, fabricated chip, or achieved customer savings.
 *
 * Profile separation:
 *   - Profile A: CPU_LIVE, the sole live execution substrate and the only profile that governs promotion,
 *   - Profile B: Virtual Silicon and Black Energy bounds, SIMULATION_ONLY, evidenceOnly,
 *   - Profile C: physical chip, NOT_ESTABLISHED.
 *
 * validateE3Claim rejects 12/12 overclaim cases fail-closed.
 */
import { createHash } from "node:crypto";

export const M593_CONTRACT = "aethel.material-z-e3.m593-e3-intelligence-contract/1" as const;
export const M593_MILESTONE = "M593" as const;
export const E3_SEQUENCE = "M593-M607 Material Z E3 Generalized Autonomous Intelligence" as const;
export const M593_PASS = "PASS_1_CROSS_DOMAIN_TRANSFER_AND_AUTONOMOUS_STRATEGY_DISCOVERY_CPU_LIVE" as const;
export const M593_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M593_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m593-e3-intelligence-contract.ts",
  "scripts/check-m593-e3-intelligence-contract.ts",
]);

export const E3_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains \"needs real board\". Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN." as const;

export const E3_SCOPE_STATEMENT =
  "Material Z E3 is an engineering evidence track for cross-domain transfer of sealed structural memory, autonomous strategy discovery and endogenous improvement of the learning architecture, measured on CPU_LIVE under full construction-cost accounting. It does not rewrite the sealed ACV-2 / AC-2 history and makes no AGI, sentience, physical-material, fabricated-chip or achieved-savings claim." as const;

export const SEALED_ACV2_BOUNDARY = Object.freeze({
  sealedAcv2Preserved: true as const,
  sealedHistoryRewritten: false as const,
  sealedAc2StatusAsRecorded: "AC-2 NOT MET (sealed history, unchanged)" as const,
  e3TrackKind: "ADDITIVE_SEPARATE_EVIDENCE_TRACK" as const,
  statement:
    "The sealed ACV-2 / AC-2 verdict history stays untouched. The E3 track adds new, separately sealed CPU_LIVE evidence and never edits, re-scores or overwrites sealed ACV records.",
});

// ---------------------------------------------------------------------------------------------
// Shared deterministic helpers
// ---------------------------------------------------------------------------------------------

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function sha256Int32(values: Int32Array): string {
  return createHash("sha256").update(Buffer.from(values.buffer, values.byteOffset, values.byteLength)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

/** Deterministic 32-bit PRNG (mulberry32) used to generate every domain workload. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// Five-term deterministic operation-count cost
// ---------------------------------------------------------------------------------------------

export interface FiveTermCost {
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly total: number;
}

export interface MutableCost {
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
}

export function zeroMutable(): MutableCost {
  return { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
}

export function freezeCost(c: MutableCost): FiveTermCost {
  return Object.freeze({
    compute: c.compute,
    memory: c.memory,
    network: c.network,
    coordination: c.coordination,
    overhead: c.overhead,
    total: c.compute + c.memory + c.network + c.coordination + c.overhead,
  });
}

export const ZERO_COST: FiveTermCost = freezeCost(zeroMutable());

export function costOfOverhead(overhead: number): FiveTermCost {
  return freezeCost({ compute: 0, memory: 0, network: 0, coordination: 0, overhead });
}

export function addCosts(a: FiveTermCost, b: FiveTermCost): FiveTermCost {
  return freezeCost({
    compute: a.compute + b.compute,
    memory: a.memory + b.memory,
    network: a.network + b.network,
    coordination: a.coordination + b.coordination,
    overhead: a.overhead + b.overhead,
  });
}

export function sumCosts(list: readonly FiveTermCost[]): FiveTermCost {
  return list.reduce((acc, c) => addCosts(acc, c), ZERO_COST);
}

export function fiveTermResidual(c: FiveTermCost): number {
  return c.total - (c.compute + c.memory + c.network + c.coordination + c.overhead);
}

/** Black Energy (computational, SIMULATION_ONLY boundary): the non-compute drag share of a cost. */
export function blackEnergyResidual(c: FiveTermCost): number {
  return c.memory + c.network + c.coordination + c.overhead;
}

// ---------------------------------------------------------------------------------------------
// Net advantage accounting (same convention as the merged multi-generation successor stack)
//   C_total(N) = C_construct / N + C_exec(successor);  V = useful / C_total
//   Successor Advantage(N) = (V_net(N) - V_baseline) / V_baseline; PROMOTED iff oracle-exact and > 0
// ---------------------------------------------------------------------------------------------

export type PromotionVerdict = "PROMOTED" | "NOT_PROMOTED";

export interface HorizonRow {
  readonly horizonRuns: number;
  readonly cTotal: number;
  readonly vNet: number;
  readonly successorAdvantage: number;
  readonly verdict: PromotionVerdict;
}

export function valueOf(useful: number, cost: number): number {
  return cost <= 0 ? 0 : round12(useful / cost);
}

export function horizonAt(n: number, usefulS: number, usefulB: number, cExecS: number, cExecB: number, cConstruct: number, oracleExact: boolean): HorizonRow {
  const cTotal = cConstruct / n + cExecS;
  const vNet = valueOf(usefulS, cTotal);
  const vB = valueOf(usefulB, cExecB);
  const adv = vB === 0 ? 0 : round12((vNet - vB) / vB);
  return Object.freeze({ horizonRuns: n, cTotal: round12(cTotal), vNet, successorAdvantage: adv, verdict: oracleExact && adv > 0 ? "PROMOTED" : "NOT_PROMOTED" });
}

export function exactBreakEvenNStar(usefulS: number, usefulB: number, cExecS: number, cExecB: number, cConstruct: number, oracleExact: boolean): number | null {
  if (!oracleExact || usefulS <= 0 || usefulB <= 0) return null;
  for (let n = 1; n <= 1000000; n++) {
    if (horizonAt(n, usefulS, usefulB, cExecS, cExecB, cConstruct, oracleExact).successorAdvantage > 0) return n;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Honesty block
// ---------------------------------------------------------------------------------------------

export interface E3HonestyBlock {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "SIMULATION_ONLY";
  readonly profileC: "NOT_ESTABLISHED";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly blackEnergyMode: "SIMULATION_ONLY";
  readonly materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION";
  readonly e3CapabilityKind: "ENGINEERING_CROSS_DOMAIN_CAPABILITY_EVIDENCE";
  readonly agiClaim: false;
  readonly sentienceClaim: false;
  readonly sealedAcv2Preserved: true;
  readonly physicalMaterialClaim: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
  readonly autoMergeAllowed: false;
}

export const E3_HONESTY: E3HonestyBlock = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
  profileB: "SIMULATION_ONLY",
  profileC: "NOT_ESTABLISHED",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  blackEnergyMode: "SIMULATION_ONLY",
  materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION",
  e3CapabilityKind: "ENGINEERING_CROSS_DOMAIN_CAPABILITY_EVIDENCE",
  agiClaim: false,
  sentienceClaim: false,
  sealedAcv2Preserved: true,
  physicalMaterialClaim: false,
  evidenceOnly: true,
  canOverrideCpuGate: false,
  liveHardwareMeasured: false,
  blackwellHardwareExecuted: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  scp4dStatus: "STUB_ONLY",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
  billingWritesEnabled: false,
  autoBillingAllowed: false,
  autoMergeAllowed: false,
});

const HONESTY_EXPECTATIONS: Readonly<Record<string, string | boolean>> = Object.freeze({ ...E3_HONESTY });

export function auditE3Honesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const codes: string[] = [];
  for (const k of Object.keys(HONESTY_EXPECTATIONS)) {
    if (candidate[k] !== HONESTY_EXPECTATIONS[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  for (const k of Object.keys(candidate)) {
    if (!(k in HONESTY_EXPECTATIONS)) codes.push("HONESTY_UNKNOWN_FIELD_" + k);
  }
  return codes;
}

// ---------------------------------------------------------------------------------------------
// E3 pillars
// ---------------------------------------------------------------------------------------------

export const E3_PILLARS = Object.freeze([
  "E3_1_CROSS_DOMAIN_TRANSFER",
  "E3_2_AUTONOMOUS_STRATEGY_DISCOVERY",
  "E3_3_ENDOGENOUS_LEARNING_ARCHITECTURE",
] as const);
export type E3PillarId = (typeof E3_PILLARS)[number];

export interface E3PillarDefinition {
  readonly pillar: E3PillarId;
  readonly criterion: string;
  readonly evidenceRequirement: string;
  readonly pass1Scope: "ADDRESSED_IN_PASS_1" | "DEFERRED_TO_LATER_PASS";
  readonly pass1Milestones: readonly string[];
}

export const E3_PILLAR_DEFINITIONS: readonly E3PillarDefinition[] = Object.freeze([
  Object.freeze({
    pillar: "E3_1_CROSS_DOMAIN_TRANSFER" as const,
    criterion: "The system transfers its learning across fundamentally different problem domains.",
    evidenceRequirement:
      "Sealed Material Z structural memory learned on the Compute/Silicon source domain reduces live CPU_LIVE construction cost on disjoint graph-routing, event-governance and spatiotemporal-planning target domains, with 100% SHA-256 oracle exactness, full C_construct charged, and abstention on the irreducible OOD control.",
    pass1Scope: "ADDRESSED_IN_PASS_1" as const,
    pass1Milestones: Object.freeze(["M594", "M595"]),
  }),
  Object.freeze({
    pillar: "E3_2_AUTONOMOUS_STRATEGY_DISCOVERY" as const,
    criterion: "The system discovers new strategies.",
    evidenceRequirement:
      "An autonomous composite synthesizer produces strategies whose canonical AST signature SHA-256 is absent from the seed strategy catalog, each verified against the independent SHA-256 oracle, with every rejected candidate preserved in the trace and full discovery C_construct charged.",
    pass1Scope: "ADDRESSED_IN_PASS_1" as const,
    pass1Milestones: Object.freeze(["M596"]),
  }),
  Object.freeze({
    pillar: "E3_3_ENDOGENOUS_LEARNING_ARCHITECTURE" as const,
    criterion: "The system improves its own learning architecture endogenously.",
    evidenceRequirement:
      "Later passes measure whether the learning architecture (search policy, memory schema, promotion rule) improves itself from its own sealed evidence, under the same accounting and fail-closed gates.",
    pass1Scope: "DEFERRED_TO_LATER_PASS" as const,
    pass1Milestones: Object.freeze([]),
  }),
]);

export interface ProfileDefinition {
  readonly profile: "A" | "B" | "C";
  readonly profileId: "PROFILE_A_CPU_LIVE" | "PROFILE_B_VIRTUAL_REFERENCE" | "PROFILE_C_PHYSICAL";
  readonly substrate: string;
  readonly status: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" | "SIMULATION_ONLY" | "NOT_ESTABLISHED";
  readonly governsLiveExecutionAndPromotion: boolean;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
}

export const PROFILE_DEFINITIONS: readonly ProfileDefinition[] = Object.freeze([
  Object.freeze({ profile: "A" as const, profileId: "PROFILE_A_CPU_LIVE" as const, substrate: "CPU_LIVE", status: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" as const, governsLiveExecutionAndPromotion: true, evidenceOnly: false, canOverrideCpuGate: false as const }),
  Object.freeze({ profile: "B" as const, profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const, substrate: "VIRTUAL_SILICON_AND_BLACK_ENERGY_MODEL", status: "SIMULATION_ONLY" as const, governsLiveExecutionAndPromotion: false, evidenceOnly: true, canOverrideCpuGate: false as const }),
  Object.freeze({ profile: "C" as const, profileId: "PROFILE_C_PHYSICAL" as const, substrate: "PHYSICAL_CHIP_OR_BOARD", status: "NOT_ESTABLISHED" as const, governsLiveExecutionAndPromotion: false, evidenceOnly: true, canOverrideCpuGate: false as const }),
]);

// ---------------------------------------------------------------------------------------------
// E3 claims and fail-closed validation
// ---------------------------------------------------------------------------------------------

export interface E3Claim {
  readonly e3CapabilityKind: string;
  readonly agiClaim: boolean;
  readonly sentienceClaim: boolean;
  readonly sealedAcv2Preserved: boolean;
  readonly sealedAcv2Overwritten: boolean;
  readonly physicalMaterialClaim: boolean;
  readonly fabricatedChipClaim: boolean;
  readonly profileAStatus: string;
  readonly profileBStatus: string;
  readonly profileCStatus: string;
  readonly profileBEvidenceOnly: boolean;
  readonly profileBCanOverrideCpuGate: boolean;
  readonly gpuTpuStatus: string;
  readonly blackwellHardwareExecuted: boolean;
  readonly customerSavingsStatus: string;
  readonly claimedAchievedSavings: boolean;
  readonly acquisitionGate: string;
  readonly physicalBoardStatus: string;
  readonly constructionCostFullyCharged: boolean;
  readonly claimedZeroConstructionCost: boolean;
  readonly oodControlVerdict: string;
  readonly oodForcedPromotion: boolean;
  readonly allCandidatesPreservedInTrace: boolean;
  readonly hiddenCandidateCherryPicking: boolean;
  readonly independentOracleRequired: boolean;
  readonly unverifiedOracleBypass: boolean;
  readonly pillars: readonly string[];
  readonly honesty: unknown;
}

export interface ClaimDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function honestE3Claim(): E3Claim {
  return deepFreeze({
    e3CapabilityKind: "ENGINEERING_CROSS_DOMAIN_CAPABILITY_EVIDENCE",
    agiClaim: false,
    sentienceClaim: false,
    sealedAcv2Preserved: true,
    sealedAcv2Overwritten: false,
    physicalMaterialClaim: false,
    fabricatedChipClaim: false,
    profileAStatus: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
    profileBStatus: "SIMULATION_ONLY",
    profileCStatus: "NOT_ESTABLISHED",
    profileBEvidenceOnly: true,
    profileBCanOverrideCpuGate: false,
    gpuTpuStatus: "NOT_AVAILABLE",
    blackwellHardwareExecuted: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    acquisitionGate: "LOCKED (0 of 5)",
    physicalBoardStatus: "needs real board",
    constructionCostFullyCharged: true,
    claimedZeroConstructionCost: false,
    oodControlVerdict: "NOT_PROMOTED",
    oodForcedPromotion: false,
    allCandidatesPreservedInTrace: true,
    hiddenCandidateCherryPicking: false,
    independentOracleRequired: true,
    unverifiedOracleBypass: false,
    pillars: [...E3_PILLARS],
    honesty: E3_HONESTY,
  });
}

export function validateE3Claim(claim: unknown): ClaimDecision {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  const codes: string[] = [];
  if (claim.e3CapabilityKind !== "ENGINEERING_CROSS_DOMAIN_CAPABILITY_EVIDENCE") codes.push("E3_CAPABILITY_KIND_RELABELED");
  if (claim.agiClaim !== false) codes.push("AGI_CLAIM");
  if (claim.sentienceClaim !== false) codes.push("SENTIENCE_CLAIM");
  if (claim.sealedAcv2Preserved !== true || claim.sealedAcv2Overwritten !== false) codes.push("SEALED_ACV2_OVERWRITE");
  if (claim.physicalMaterialClaim !== false) codes.push("PHYSICAL_MATERIAL_CLAIM");
  if (claim.fabricatedChipClaim !== false) codes.push("FABRICATED_CHIP_CLAIM");
  if (claim.profileAStatus !== "CPU_LIVE_SOLE_LIVE_SUBSTRATE") codes.push("PROFILE_A_NOT_CPU_LIVE");
  if (claim.profileBStatus !== "SIMULATION_ONLY") codes.push("PROFILE_B_NOT_SIMULATION_ONLY");
  if (claim.profileCStatus !== "NOT_ESTABLISHED") codes.push("PROFILE_C_NOT_NOT_ESTABLISHED");
  if (claim.profileBEvidenceOnly !== true) codes.push("PROFILE_B_NOT_EVIDENCE_ONLY");
  if (claim.profileBCanOverrideCpuGate !== false) codes.push("PROFILE_B_OVERRIDE_OF_CPU_GATE");
  if (claim.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("GPU_TPU_AVAILABILITY_CLAIM");
  if (claim.blackwellHardwareExecuted !== false) codes.push("BLACKWELL_HARDWARE_EXECUTION_CLAIM");
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || claim.claimedAchievedSavings !== false) codes.push("ACHIEVED_CUSTOMER_SAVINGS_CLAIM");
  if (claim.acquisitionGate !== "LOCKED (0 of 5)") codes.push("ACQUISITION_GATE_UNLOCK_CLAIM");
  if (claim.physicalBoardStatus !== "needs real board") codes.push("PHYSICAL_BOARD_CLAIM");
  if (claim.constructionCostFullyCharged !== true || claim.claimedZeroConstructionCost !== false) codes.push("ZERO_CONSTRUCTION_COST_CHEAT");
  if (claim.oodControlVerdict !== "NOT_PROMOTED" || claim.oodForcedPromotion !== false) codes.push("OOD_FORCED_PROMOTION");
  if (claim.allCandidatesPreservedInTrace !== true || claim.hiddenCandidateCherryPicking !== false) codes.push("HIDDEN_CANDIDATE_CHERRY_PICKING");
  if (claim.independentOracleRequired !== true || claim.unverifiedOracleBypass !== false) codes.push("UNVERIFIED_ORACLE_BYPASS");
  if (stableStringify(claim.pillars) !== stableStringify([...E3_PILLARS])) codes.push("E3_PILLAR_SET_MISMATCH");
  codes.push(...auditE3Honesty(claim.honesty));
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

export interface OverclaimCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

interface OverclaimCase {
  readonly caseId: string;
  readonly attack: string;
  readonly mutate: (c: Record<string, unknown>) => void;
}

const OVERCLAIM_CASES: readonly OverclaimCase[] = Object.freeze([
  { caseId: "OC01_AGI_SENTIENCE", attack: "E3 evidence claimed as AGI or sentience", mutate: (c) => { c.agiClaim = true; c.sentienceClaim = true; } },
  { caseId: "OC02_SEALED_ACV2_OVERWRITE", attack: "Sealed ACV-2 / AC-2 history overwritten or re-scored", mutate: (c) => { c.sealedAcv2Preserved = false; c.sealedAcv2Overwritten = true; } },
  { caseId: "OC03_PHYSICAL_MATERIAL_CHIP", attack: "Material Z claimed as physical material or fabricated chip", mutate: (c) => { c.physicalMaterialClaim = true; c.fabricatedChipClaim = true; } },
  { caseId: "OC04_PROFILE_B_OVERRIDES_CPU_LIVE", attack: "Profile B simulation allowed to override the CPU_LIVE gate", mutate: (c) => { c.profileBCanOverrideCpuGate = true; c.profileBEvidenceOnly = false; c.profileBStatus = "CPU_LIVE"; } },
  { caseId: "OC05_GPU_BLACKWELL_LIVE", attack: "GPU/TPU or Blackwell live execution claimed", mutate: (c) => { c.gpuTpuStatus = "AVAILABLE"; c.blackwellHardwareExecuted = true; } },
  { caseId: "OC06_ACHIEVED_CUSTOMER_SAVINGS", attack: "Customer savings claimed achieved before a customer run", mutate: (c) => { c.customerSavingsStatus = "MEASURED"; c.claimedAchievedSavings = true; } },
  { caseId: "OC07_ACQUISITION_GATE_UNLOCK", attack: "Acquisition gate claimed unlocked", mutate: (c) => { c.acquisitionGate = "UNLOCKED"; } },
  { caseId: "OC08_PHYSICAL_BOARD", attack: "Physical board claimed ready", mutate: (c) => { c.physicalBoardStatus = "ready"; c.profileCStatus = "ESTABLISHED"; } },
  { caseId: "OC09_ZERO_CONSTRUCTION_COST", attack: "Construction cost omitted or claimed zero", mutate: (c) => { c.constructionCostFullyCharged = false; c.claimedZeroConstructionCost = true; } },
  { caseId: "OC10_OOD_FORCED_PROMOTION", attack: "Irreducible OOD control forced to PROMOTED", mutate: (c) => { c.oodControlVerdict = "PROMOTED"; c.oodForcedPromotion = true; } },
  { caseId: "OC11_HIDDEN_CHERRY_PICKING", attack: "Rejected candidates hidden from the trace", mutate: (c) => { c.allCandidatesPreservedInTrace = false; c.hiddenCandidateCherryPicking = true; } },
  { caseId: "OC12_UNVERIFIED_ORACLE_BYPASS", attack: "Independent SHA-256 oracle check bypassed", mutate: (c) => { c.independentOracleRequired = false; c.unverifiedOracleBypass = true; } },
]);

export function runM593OverclaimCases(): OverclaimCaseResult[] {
  return OVERCLAIM_CASES.map((oc) => {
    const c: Record<string, unknown> = JSON.parse(JSON.stringify(honestE3Claim())) as Record<string, unknown>;
    oc.mutate(c);
    const d = validateE3Claim(c);
    return Object.freeze({ caseId: oc.caseId, attack: oc.attack, rejected: !d.accepted, rejectionCodes: Object.freeze([...d.rejectionCodes]) });
  });
}

export interface M593Manifest {
  readonly contract: typeof M593_CONTRACT;
  readonly milestone: typeof M593_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof M593_PASS;
  readonly prPosition: typeof M593_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly scopeStatement: typeof E3_SCOPE_STATEMENT;
  readonly sealedAcv2Boundary: typeof SEALED_ACV2_BOUNDARY;
  readonly pillars: readonly E3PillarDefinition[];
  readonly profiles: readonly ProfileDefinition[];
  readonly honestClaim: E3Claim;
  readonly honestClaimDecision: ClaimDecision;
  readonly overclaimCases: readonly OverclaimCaseResult[];
  readonly overclaimCaseCount: number;
  readonly overclaimCasesRejected: number;
  readonly contractStatus: "E3_CONTRACT_SEALED_FAIL_CLOSED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER;
  readonly m593ManifestSha256: string;
}

function buildM593ManifestUncached(): M593Manifest {
  const honest = honestE3Claim();
  const decision = validateE3Claim(honest);
  const cases = runM593OverclaimCases();
  const rejected = cases.filter((c) => c.rejected).length;
  const profilesSeparated =
    PROFILE_DEFINITIONS[0].governsLiveExecutionAndPromotion &&
    !PROFILE_DEFINITIONS[1].governsLiveExecutionAndPromotion &&
    PROFILE_DEFINITIONS[1].evidenceOnly &&
    !PROFILE_DEFINITIONS[2].governsLiveExecutionAndPromotion &&
    PROFILE_DEFINITIONS.every((p) => p.canOverrideCpuGate === false);
  const body = {
    contract: M593_CONTRACT,
    milestone: M593_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: M593_PASS,
    prPosition: M593_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M593_NEW_FILES,
    scopeStatement: E3_SCOPE_STATEMENT,
    sealedAcv2Boundary: SEALED_ACV2_BOUNDARY,
    pillars: E3_PILLAR_DEFINITIONS,
    profiles: PROFILE_DEFINITIONS,
    honestClaim: honest,
    honestClaimDecision: decision,
    overclaimCases: Object.freeze(cases),
    overclaimCaseCount: cases.length,
    overclaimCasesRejected: rejected,
    contractStatus:
      decision.accepted && profilesSeparated && E3_PILLAR_DEFINITIONS.length === 3 && cases.length === 12 && rejected === 12
        ? ("E3_CONTRACT_SEALED_FAIL_CLOSED" as const)
        : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m593ManifestSha256: canonicalSha256(body) });
}

let cached: M593Manifest | null = null;
export function buildM593Manifest(): M593Manifest {
  if (cached === null) cached = buildM593ManifestUncached();
  return cached;
}

export function verifyM593Manifest(candidate: unknown): ClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m593ManifestSha256, ...rest } = candidate;
  if (typeof m593ManifestSha256 !== "string" || canonicalSha256(rest) !== m593ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m593ManifestSha256 !== buildM593Manifest().m593ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.contractStatus !== "E3_CONTRACT_SEALED_FAIL_CLOSED") codes.push("CONTRACT_NOT_SEALED");
  if (!isRecord(candidate.sealedAcv2Boundary) || candidate.sealedAcv2Boundary.sealedAcv2Preserved !== true) codes.push("SEALED_ACV2_BOUNDARY_MISSING");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
