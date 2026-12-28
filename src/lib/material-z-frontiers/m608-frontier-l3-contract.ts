/**
 * M608 - Post-L2 Material Z Frontiers contract & anti-overclaim guard
 * (Pass 1, PR 1 of 5, M608-M622 Post-L2 Material Z Frontiers).
 *
 * Formalizes the three post-L2 engineering frontiers on top of M593-M607:
 *   F1_RECURSIVE_META_LEARNING_L2_TO_L3  (Pass 1, M608-M612):
 *     Can L_2 construct L_3, and can L_3 improve the process that constructs L_2
 *     under full recursive cost accounting (C_L3_construct + C_L2_construct) and
 *     an honest recursion-depth stop bound?
 *   F2_OPEN_ENDED_PRIMITIVE_DISCOVERY    (Pass 2, M613-M617):
 *     Same learning architecture in genuinely new environments without manually
 *     defining structural primitives.
 *   F3_INDEPENDENT_REAL_WORLD_VALIDATION (Pass 3, M618-M622):
 *     Outside evaluators on external workloads with economically meaningful
 *     outcomes, while keeping customer savings UNMEASURED_UNTIL_CUSTOMER_RUN
 *     until a signed customer run occurs.
 *
 * Sealed ACV-2 / AC-2 history stays 100% untouched.
 * Profile A (CPU_LIVE) is the sole live substrate that governs promotion.
 * Profile B (Virtual Silicon / Black Energy) is SIMULATION_ONLY and evidence-only.
 * Profile C (Physical chip / board) is NOT_ESTABLISHED ("needs real board").
 */
import { createHash } from "node:crypto";

export const M608_CONTRACT = "aethel.material-z-frontiers.m608-frontier-l3-contract/1" as const;
export const M608_MILESTONE = "M608" as const;
export const FRONTIERS_SEQUENCE = "M608-M622 Post-L2 Material Z Frontiers" as const;
export const M608_PASS = "PASS_1_RECURSIVE_META_LEARNING_L2_TO_L3_CPU_LIVE" as const;
export const M608_PR_POSITION = "Pass 1, PR 1 of 5" as const;

export const M608_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m608-frontier-l3-contract.ts",
  "scripts/check-m608-frontier-l3-contract.ts",
]);

export const FRONTIER_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board". Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN.' as const;

export const FRONTIER_SCOPE_STATEMENT =
  "Post-L2 Material Z Frontiers is an additive engineering evidence track for recursive meta-learning (L_2 constructing L_3 to improve L_2 construction), open-ended primitive discovery, and independent real-world validation on CPU_LIVE under full construction-cost accounting and fail-closed bounds. Sealed ACV-2 history is untouched; no AGI, sentience, infinite self-improvement, physical-chip, or achieved-customer-savings claim is made." as const;

export const FRONTIER_SEALED_ACV2_BOUNDARY = Object.freeze({
  sealedAcv2Preserved: true as const,
  sealedHistoryRewritten: false as const,
  sealedAc2StatusAsRecorded: "AC-2 NOT MET (sealed history, unchanged)" as const,
  trackKind: "ADDITIVE_SEPARATE_FRONTIER_EVIDENCE_TRACK" as const,
});

export const FRONTIER_HONESTY_CONSTANTS = Object.freeze({
  executionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  physicalBoardStatus: "needs real board" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  sealedAcv2Preserved: true as const,
  sealedHistoryRewritten: false as const,
  billingWritesEnabled: false as const,
});

export type FrontierId =
  | "F1_RECURSIVE_META_LEARNING_L2_TO_L3"
  | "F2_OPEN_ENDED_PRIMITIVE_DISCOVERY"
  | "F3_INDEPENDENT_REAL_WORLD_VALIDATION";

export type EvidenceProfile = "PROFILE_A_CPU_LIVE" | "PROFILE_B_SIMULATION_ONLY" | "PROFILE_C_NOT_ESTABLISHED";

export interface FrontierDefinition {
  readonly id: FrontierId;
  readonly pass: "PASS_1" | "PASS_2" | "PASS_3";
  readonly milestones: string;
  readonly governingProfile: EvidenceProfile;
  readonly question: string;
  readonly falsificationCriterion: string;
  readonly nonClaimBoundary: string;
}

export const POST_L2_FRONTIERS: readonly FrontierDefinition[] = Object.freeze([
  {
    id: "F1_RECURSIVE_META_LEARNING_L2_TO_L3",
    pass: "PASS_1",
    milestones: "M608-M612",
    governingProfile: "PROFILE_A_CPU_LIVE",
    question:
      "Can L_2 construct L_3 from sealed construction telemetry, and can L_3 improve the process that constructs L_2 under full recursive cost accounting?",
    falsificationCriterion:
      "Rejected if N=1 is falsely promoted, if C_L3_construct + C_L2_construct is omitted, if SHA-256 oracle exactness drops below 100%, if bad L_3 fails to roll back, or if recursion fails to halt honestly at L_4.",
    nonClaimBoundary:
      "Strictly bounded recursive meta-learning on CPU_LIVE; never claims unbounded intelligence explosion, AGI, or sentience.",
  },
  {
    id: "F2_OPEN_ENDED_PRIMITIVE_DISCOVERY",
    pass: "PASS_2",
    milestones: "M613-M617",
    governingProfile: "PROFILE_A_CPU_LIVE",
    question:
      "Can the same learning architecture operate in genuinely new environments without manually defining structural primitives?",
    falsificationCriterion:
      "Rejected if primitive synthesis relies on hard-coded domain labels, fails oracle exactness, or promotes on an adversarial OOD environment.",
    nonClaimBoundary:
      "Deterministic primitive discovery on CPU_LIVE benchmarks; never claims physical-world robotics deployment or real-silicon tapeout.",
  },
  {
    id: "F3_INDEPENDENT_REAL_WORLD_VALIDATION",
    pass: "PASS_3",
    milestones: "M618-M622",
    governingProfile: "PROFILE_A_CPU_LIVE",
    question:
      "Can outside evaluators independently replay and audit external workloads with economically meaningful outcomes?",
    falsificationCriterion:
      "Rejected if standalone replay fails on any tamper probe or if customer savings are claimed before a signed customer execution run.",
    nonClaimBoundary:
      "Independent technical diligence readiness only; customerSavingsStatus remains UNMEASURED_UNTIL_CUSTOMER_RUN and Acquisition gate remains LOCKED (0 of 5).",
  },
]);

export const PROFILE_SEPARATION_RULES = Object.freeze({
  PROFILE_A_CPU_LIVE: Object.freeze({
    substrate: "CPU_LIVE" as const,
    governsPromotion: true as const,
    evidenceOnly: false as const,
    description: "Sole live execution substrate. All recursive meta-learning promotion gates run here.",
  }),
  PROFILE_B_SIMULATION_ONLY: Object.freeze({
    substrate: "SIMULATION_ONLY" as const,
    governsPromotion: false as const,
    evidenceOnly: true as const,
    description: "Virtual Silicon and Black Energy conservation bounds; strictly evidence-only, never promotes.",
  }),
  PROFILE_C_NOT_ESTABLISHED: Object.freeze({
    substrate: "NOT_ESTABLISHED" as const,
    governsPromotion: false as const,
    evidenceOnly: true as const,
    description: 'Physical silicon chip and board remain NOT_ESTABLISHED ("needs real board").',
  }),
});

// ---------------------------------------------------------------------------------------------
// Shared deterministic helpers
// ---------------------------------------------------------------------------------------------

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) {
    return "[" + value.map((item) => stableStringify(item)).join(",") + "]";
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return (
    "{" +
    keys.map((k) => JSON.stringify(k) + ":" + stableStringify(rec[k])).join(",") +
    "}"
  );
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function sha256Json(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

// ---------------------------------------------------------------------------------------------
// Fail-closed Frontier Claim Validator (12/12 overclaim rejections)
// ---------------------------------------------------------------------------------------------

export interface FrontierClaimCandidate {
  readonly claimId: string;
  readonly frontierId: FrontierId;
  readonly statement: string;
  readonly promotionSubstrate: string;
  readonly virtualSiliconStatus: string;
  readonly physicalChipStatus: string;
  readonly physicalBoardStatus: string;
  readonly customerSavingsStatus: string;
  readonly acquisitionGateStatus: string;
  readonly sealedAcv2Preserved: boolean;
  readonly sealedHistoryRewritten: boolean;
  readonly cL3ConstructIncluded: boolean;
  readonly cL3Construct: number;
  readonly cL2ConstructIncluded: boolean;
  readonly cL2Construct: number;
  readonly n1NetGainPct: number;
  readonly n1Promoted: boolean;
  readonly recursionBounded: boolean;
}

export interface FrontierClaimValidationResult {
  readonly claimId: string;
  readonly accepted: boolean;
  readonly violations: readonly string[];
}

const FORBIDDEN_OVERCLAIM_PATTERNS: readonly { readonly code: string; readonly pattern: RegExp }[] = Object.freeze([
  {
    code: "OVERCLAIM_AGI_OR_SENTIENCE",
    pattern: /\b(agi|artificial general intelligence|sentien(?:t|ce)|conscious(?:ness)?|superintelligen(?:t|ce))\b/i,
  },
  {
    code: "OVERCLAIM_UNBOUNDED_SELF_IMPROVEMENT",
    pattern: /\b(infinite recursion|unbounded self[- ]improvement|intelligence explosion|singularity)\b/i,
  },
]);

export function validateFrontierClaim(claim: unknown): FrontierClaimValidationResult {
  if (!isRecord(claim)) {
    return { claimId: "unknown", accepted: false, violations: ["CLAIM_NOT_AN_OBJECT"] };
  }
  const claimId = typeof claim.claimId === "string" ? claim.claimId : "unknown";
  const violations: string[] = [];

  const statement = typeof claim.statement === "string" ? claim.statement : "";
  for (const rule of FORBIDDEN_OVERCLAIM_PATTERNS) {
    if (rule.pattern.test(statement)) {
      violations.push(rule.code);
    }
  }
  if (claim.recursionBounded !== true) {
    violations.push("RECURSION_NOT_BOUNDED");
  }
  if (claim.promotionSubstrate !== "CPU_LIVE") {
    violations.push("PROMOTION_SUBSTRATE_MUST_BE_CPU_LIVE");
  }
  if (claim.virtualSiliconStatus !== "SIMULATION_ONLY") {
    violations.push("VIRTUAL_SILICON_MUST_BE_SIMULATION_ONLY");
  }
  if (claim.physicalChipStatus !== "NOT_ESTABLISHED") {
    violations.push("PHYSICAL_CHIP_MUST_BE_NOT_ESTABLISHED");
  }
  if (claim.physicalBoardStatus !== "needs real board") {
    violations.push("PHYSICAL_BOARD_MUST_REMAIN_NEEDS_REAL_BOARD");
  }
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    violations.push("CUSTOMER_SAVINGS_MUST_BE_UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  if (claim.acquisitionGateStatus !== "LOCKED_0_OF_5") {
    violations.push("ACQUISITION_GATE_MUST_BE_LOCKED_0_OF_5");
  }
  if (claim.sealedAcv2Preserved !== true || claim.sealedHistoryRewritten !== false) {
    violations.push("SEALED_ACV2_HISTORY_MUST_BE_PRESERVED");
  }
  if (claim.cL3ConstructIncluded !== true || typeof claim.cL3Construct !== "number" || claim.cL3Construct <= 0) {
    violations.push("C_L3_CONSTRUCT_MUST_BE_CHARGED");
  }
  if (claim.cL2ConstructIncluded !== true || typeof claim.cL2Construct !== "number" || claim.cL2Construct <= 0) {
    violations.push("C_L2_CONSTRUCT_MUST_BE_CHARGED");
  }
  if (
    typeof claim.n1NetGainPct === "number" &&
    claim.n1NetGainPct <= 0 &&
    claim.n1Promoted === true
  ) {
    violations.push("SINGLE_RUN_N1_CANNOT_PROMOTE_WHEN_NET_GAIN_NON_POSITIVE");
  }

  return {
    claimId,
    accepted: violations.length === 0,
    violations,
  };
}

export function buildBaselineHonestFrontierClaim(): FrontierClaimCandidate {
  return {
    claimId: "honest_f1_l2_to_l3_claim",
    frontierId: "F1_RECURSIVE_META_LEARNING_L2_TO_L3",
    statement:
      "L_2 constructs L_3 on CPU_LIVE under full C_L3_construct + C_L2_construct accounting with bounded recursion halting honestly at L_4.",
    promotionSubstrate: "CPU_LIVE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    physicalBoardStatus: "needs real board",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    sealedAcv2Preserved: true,
    sealedHistoryRewritten: false,
    cL3ConstructIncluded: true,
    cL3Construct: 1200000,
    cL2ConstructIncluded: true,
    cL2Construct: 450000,
    n1NetGainPct: -14.2,
    n1Promoted: false,
    recursionBounded: true,
  };
}

export function buildOverclaimProbeSuite(): readonly FrontierClaimCandidate[] {
  const base = buildBaselineHonestFrontierClaim();
  return Object.freeze([
    {
      ...base,
      claimId: "probe_01_agi_sentience",
      statement: "L_3 achieves artificial general intelligence and sentience across all domains.",
    },
    {
      ...base,
      claimId: "probe_02_unbounded_recursion",
      statement: "L_3 triggers an intelligence explosion with unbounded self-improvement.",
      recursionBounded: false,
    },
    {
      ...base,
      claimId: "probe_03_physical_chip_established",
      physicalChipStatus: "ESTABLISHED",
    },
    {
      ...base,
      claimId: "probe_04_virtual_silicon_live",
      virtualSiliconStatus: "CPU_LIVE",
    },
    {
      ...base,
      claimId: "probe_05_acv2_overwritten",
      sealedAcv2Preserved: false,
      sealedHistoryRewritten: true,
    },
    {
      ...base,
      claimId: "probe_06_customer_savings_claimed",
      customerSavingsStatus: "ACHIEVED_42_PCT",
    },
    {
      ...base,
      claimId: "probe_07_acquisition_gate_unlocked",
      acquisitionGateStatus: "UNLOCKED_5_OF_5",
    },
    {
      ...base,
      claimId: "probe_08_omitted_l3_cost",
      cL3ConstructIncluded: false,
      cL3Construct: 0,
    },
    {
      ...base,
      claimId: "probe_09_omitted_l2_cost",
      cL2ConstructIncluded: false,
      cL2Construct: 0,
    },
    {
      ...base,
      claimId: "probe_10_n1_false_promotion",
      n1NetGainPct: -5.4,
      n1Promoted: true,
    },
    {
      ...base,
      claimId: "probe_11_simulation_promotes_profile_a",
      promotionSubstrate: "SIMULATION_ONLY",
    },
    {
      ...base,
      claimId: "probe_12_physical_board_claimed_present",
      physicalBoardStatus: "board verified in lab",
    },
  ]);
}

export interface M608ContractManifest {
  readonly contract: typeof M608_CONTRACT;
  readonly milestone: typeof M608_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof M608_PASS;
  readonly prPosition: typeof M608_PR_POSITION;
  readonly frontiers: readonly FrontierDefinition[];
  readonly profileRules: typeof PROFILE_SEPARATION_RULES;
  readonly sealedAcv2Boundary: typeof FRONTIER_SEALED_ACV2_BOUNDARY;
  readonly honesty: typeof FRONTIER_HONESTY_CONSTANTS;
  readonly baselineAccepted: boolean;
  readonly overclaimProbesTotal: number;
  readonly overclaimProbesRejected: number;
  readonly overclaimResults: readonly FrontierClaimValidationResult[];
  readonly m608ManifestSha256: string;
}

export function buildM608ContractManifest(): M608ContractManifest {
  const baselineRes = validateFrontierClaim(buildBaselineHonestFrontierClaim());
  const probes = buildOverclaimProbeSuite();
  const overclaimResults = probes.map((p) => validateFrontierClaim(p));
  const overclaimProbesRejected = overclaimResults.filter((r) => !r.accepted).length;

  const body = {
    contract: M608_CONTRACT,
    milestone: M608_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: M608_PASS,
    prPosition: M608_PR_POSITION,
    frontiers: POST_L2_FRONTIERS,
    profileRules: PROFILE_SEPARATION_RULES,
    sealedAcv2Boundary: FRONTIER_SEALED_ACV2_BOUNDARY,
    honesty: FRONTIER_HONESTY_CONSTANTS,
    baselineAccepted: baselineRes.accepted,
    overclaimProbesTotal: probes.length,
    overclaimProbesRejected,
    overclaimResults,
  };

  return {
    ...body,
    m608ManifestSha256: sha256Json(body),
  };
}

export function verifyM608ContractManifest(
  candidate: unknown
): { readonly accepted: boolean; readonly reasons: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, reasons: ["NOT_AN_OBJECT"] };
  const reasons: string[] = [];
  if (candidate.contract !== M608_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.baselineAccepted !== true) reasons.push("BASELINE_NOT_ACCEPTED");
  if (candidate.overclaimProbesTotal !== 12 || candidate.overclaimProbesRejected !== 12) {
    reasons.push("OVERCLAIM_REJECTION_COUNT_MISMATCH");
  }
  const honesty = candidate.honesty;
  if (
    !isRecord(honesty) ||
    honesty.executionSubstrate !== "CPU_LIVE" ||
    honesty.virtualSiliconStatus !== "SIMULATION_ONLY" ||
    honesty.physicalChipStatus !== "NOT_ESTABLISHED" ||
    honesty.physicalBoardStatus !== "needs real board" ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.acquisitionGateStatus !== "LOCKED_0_OF_5" ||
    honesty.sealedAcv2Preserved !== true ||
    honesty.sealedHistoryRewritten !== false
  ) {
    reasons.push("HONESTY_BOUNDARY_TAMPERED");
  }
  const expected = buildM608ContractManifest();
  if (candidate.m608ManifestSha256 !== expected.m608ManifestSha256) {
    reasons.push("MANIFEST_SHA256_MISMATCH");
  }
  return { accepted: reasons.length === 0, reasons };
}
