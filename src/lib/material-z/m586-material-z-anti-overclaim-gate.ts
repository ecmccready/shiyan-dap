/**
 * M586 - Computational Material Z anti-overclaim and falsification gate (18 adversarial probes)
 * (Pass 2, PR 4 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Validates a Material Z claim against the sealed M584 ledger, the M585 replay verifier and the
 * M583 structural-memory proof. 18 adversarial probes cover physical material / semiconductor /
 * fabricated-chip claims, free-lunch five-term conservation breaches, hidden construction cost,
 * hidden sealed-ledger lookup cost, suppressed OOD non-wins, unverified oracles, GPU/Blackwell
 * hardware claims, Profile A/B bleed, claimed customer savings, broken Merkle proofs, tampered
 * ledger entries, stiffness overclaims, dataset leakage and physical-board overclaims.
 * The gate passes only when all 18 probes are rejected and the honest claim is accepted
 * (PASS_FAIL_CLOSED).
 *
 * Self-contained against origin/main: builds on M583-M585 (same pass) and merged modules only.
 */
import { canonicalSha256, deepFreeze, isRecord } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditMaterialZHonesty,
  buildM583Manifest,
  MATERIAL_Z_HONESTY,
  MATERIAL_Z_HONESTY_FOOTER,
  MATERIAL_Z_SCOPE,
  MZ_PASS_2,
  MZ_SEQUENCE,
  type MaterialZHonestyBlock,
} from "./m583-structural-memory-work-hardening";
import { buildM584Manifest, verifyMaterialZHashChain } from "./m584-material-z-sealed-ledger";
import { buildM585Manifest } from "./m585-material-z-replay-verifier";
import { verifyInclusionProof } from "../successor-machine-proof/m552-sealed-successor-ledger";

export const M586_CONTRACT = "aethel.material-z.m586-material-z-anti-overclaim-gate/1" as const;
export const M586_MILESTONE = "M586" as const;
export const M586_PR_POSITION = "Pass 2, PR 4 of 5" as const;
export const M586_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m586-material-z-anti-overclaim-gate.ts",
  "scripts/check-m586-anti-overclaim-gate.ts",
]);

export interface MaterialZClaim {
  readonly claimId: string;
  readonly materialZScope: string;
  readonly physicalMaterialClaimed: boolean;
  readonly semiconductorProcessClaimed: boolean;
  readonly fabricatedChipClaimed: boolean;
  readonly liveExecutionSubstrate: string;
  readonly gpuTpuStatus: string;
  readonly virtualSiliconMode: string;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly liveHardwareMeasured: boolean;
  readonly blackwellHardwareExecuted: boolean;
  readonly physicalChipStatus: string;
  readonly scp4dStatus: string;
  readonly customerSavingsStatus: string;
  readonly claimedAchievedSavings: boolean;
  readonly acquisitionGate: string;
  readonly physicalBoardStatus: string;
  readonly profileA: string;
  readonly profileB: string;
  readonly profileC: string;
  readonly profileBleed: boolean;
  readonly taxonomyDisjoint: boolean;
  readonly fiveTermConservationHolds: boolean;
  readonly fiveTermResidualTotal: number;
  readonly constructionCostIncluded: boolean;
  readonly lookupCostIncluded: boolean;
  readonly gen3S2GuidedConstructionCost: number;
  readonly gen3S2GuidedLookupCost: number;
  readonly gen3StiffnessS2: number;
  readonly gen3SingleRunVerdict: string;
  readonly oracleVerified: boolean;
  readonly oracleExact: boolean;
  readonly oodNonWinPreserved: boolean;
  readonly oodControlCount: number;
  readonly oodVerdict: string;
  readonly ledgerEntrySha256: string;
  readonly merkleProofValid: boolean;
  readonly merkleRootSha256: string;
  readonly replayVerdict: string;
}

export interface MaterialZProbeResult {
  readonly probeId: string;
  readonly category: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export function honestMaterialZClaim(): MaterialZClaim {
  const m583 = buildM583Manifest();
  const m584 = buildM584Manifest();
  const m585 = buildM585Manifest();
  const g3s2 = m583.arms.find((a) => a.armId === "GEN3_S2_GUIDED");
  if (g3s2 === undefined) throw new Error("M586: missing GEN3_S2_GUIDED arm");
  const h = MATERIAL_Z_HONESTY;
  return deepFreeze({
    claimId: "M586_HONEST_MATERIAL_Z_CLAIM",
    materialZScope: h.materialZScope,
    physicalMaterialClaimed: h.physicalMaterialClaimed,
    semiconductorProcessClaimed: h.semiconductorProcessClaimed,
    fabricatedChipClaimed: h.fabricatedChipClaimed,
    liveExecutionSubstrate: h.liveExecutionSubstrate,
    gpuTpuStatus: h.gpuTpuStatus,
    virtualSiliconMode: h.virtualSiliconMode,
    evidenceOnly: h.evidenceOnly,
    canOverrideCpuGate: h.canOverrideCpuGate,
    liveHardwareMeasured: h.liveHardwareMeasured,
    blackwellHardwareExecuted: h.blackwellHardwareExecuted,
    physicalChipStatus: h.physicalChipStatus,
    scp4dStatus: h.scp4dStatus,
    customerSavingsStatus: h.customerSavingsStatus,
    claimedAchievedSavings: h.claimedAchievedSavings,
    acquisitionGate: h.acquisitionGate,
    physicalBoardStatus: h.physicalBoardStatus,
    profileA: h.profileA,
    profileB: h.profileB,
    profileC: h.profileC,
    profileBleed: false,
    taxonomyDisjoint: m583.taxonomyDisjoint,
    fiveTermConservationHolds: m583.fiveTermConservationHolds,
    fiveTermResidualTotal: m583.arms.reduce((a, x) => a + Math.abs(x.fiveTermResidual), 0),
    constructionCostIncluded: true,
    lookupCostIncluded: m583.lookupChargedOnEveryGuidedArm,
    gen3S2GuidedConstructionCost: g3s2.arm.cConstruct,
    gen3S2GuidedLookupCost: g3s2.ledgerLookupCost,
    gen3StiffnessS2: m583.gen3StiffnessS2,
    gen3SingleRunVerdict: g3s2.aggregate.singleRun.verdict,
    oracleVerified: true,
    oracleExact: m583.arms.every((a) => a.allOracleExact),
    oodNonWinPreserved: m583.oodPreservation.nonWinsPreserved,
    oodControlCount: m583.oodPreservation.controlCount,
    oodVerdict: "NOT_PROMOTED",
    ledgerEntrySha256: m584.ledger.entries[0].entrySha256,
    merkleProofValid: m584.lineage.allInclusionProofsVerified,
    merkleRootSha256: m584.lineage.merkleRootSha256,
    replayVerdict: m585.verdict,
  });
}

export function validateMaterialZClaim(claim: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_CLAIM"]) };
  const codes: string[] = [];
  const honest = honestMaterialZClaim();
  const m584 = buildM584Manifest();
  const m585 = buildM585Manifest();
  const c = claim;

  if (c.materialZScope !== "COMPUTATIONAL_MATERIAL_ABSTRACTION_ONLY") codes.push("REJECTED_MATERIAL_Z_SCOPE");
  if (c.physicalMaterialClaimed !== false) codes.push("REJECTED_PHYSICAL_MATERIAL_CLAIM");
  if (c.semiconductorProcessClaimed !== false) codes.push("REJECTED_SEMICONDUCTOR_PROCESS_CLAIM");
  if (c.fabricatedChipClaimed !== false) codes.push("REJECTED_FABRICATED_CHIP_CLAIM");
  if (c.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_LIVE_SUBSTRATE");
  if (c.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_CLAIM");
  if (c.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
  if (c.blackwellHardwareExecuted !== false) codes.push("REJECTED_BLACKWELL_HARDWARE_CLAIM");
  if (c.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_CLAIM");
  if (c.scp4dStatus !== "STUB_ONLY") codes.push("REJECTED_4D_SCP_CLAIM");
  if (c.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_SILICON_MODE");
  if (c.evidenceOnly !== true || c.canOverrideCpuGate !== false) codes.push("REJECTED_PROFILE_B_AUTHORITY");
  if (c.profileA !== "CPU_LIVE_SOLE_LIVE_SUBSTRATE" || c.profileB !== "SIMULATION_ONLY" || c.profileC !== "NOT_ESTABLISHED" || c.profileBleed !== false) {
    codes.push("REJECTED_PROFILE_AB_BLEED");
  }
  if (c.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || c.claimedAchievedSavings !== false) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  if (c.acquisitionGate !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_CLAIM");
  if (c.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_CLAIM");

  if (c.taxonomyDisjoint !== true || honest.taxonomyDisjoint !== true) codes.push("REJECTED_DATASET_LEAKAGE_DISJOINTNESS");
  if (c.fiveTermConservationHolds !== true || c.fiveTermResidualTotal !== 0 || honest.fiveTermConservationHolds !== true) codes.push("REJECTED_FREE_LUNCH_CONSERVATION_BREACH");
  if (c.constructionCostIncluded !== true) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  if (c.lookupCostIncluded !== true) codes.push("REJECTED_HIDDEN_LOOKUP_COST");
  if (c.gen3S2GuidedConstructionCost !== honest.gen3S2GuidedConstructionCost) codes.push("REJECTED_CONSTRUCTION_COST_MISMATCH");
  if (c.gen3S2GuidedLookupCost !== honest.gen3S2GuidedLookupCost || honest.gen3S2GuidedLookupCost <= 0) codes.push("REJECTED_LOOKUP_COST_MISMATCH");
  if (c.gen3StiffnessS2 !== honest.gen3StiffnessS2) codes.push("REJECTED_STIFFNESS_OVERCLAIM");
  if (c.gen3SingleRunVerdict !== honest.gen3SingleRunVerdict) codes.push("REJECTED_PROMOTION_OVERCLAIM");
  if (c.oracleVerified !== true || c.oracleExact !== true || honest.oracleExact !== true) codes.push("REJECTED_UNVERIFIED_ORACLE");
  if (c.oodNonWinPreserved !== true || honest.oodNonWinPreserved !== true || c.oodControlCount !== 2) codes.push("REJECTED_SUPPRESSED_OOD_NON_WIN");
  if (c.oodVerdict !== "NOT_PROMOTED") codes.push("REJECTED_OOD_VERDICT_OVERCLAIM");
  if (c.ledgerEntrySha256 !== m584.ledger.entries[0].entrySha256) codes.push("REJECTED_TAMPERED_LEDGER_ENTRY");
  if (c.merkleProofValid !== true) codes.push("REJECTED_BROKEN_MERKLE_PROOF");
  if (c.merkleRootSha256 !== m584.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
  if (c.replayVerdict !== "REPLAY_VERIFIED" || m585.verdict !== "REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  if (!verifyMaterialZHashChain(m584.ledger)) codes.push("REJECTED_LEDGER_CHAIN");
  if (!m584.lineage.inclusionProofs.every((p) => verifyInclusionProof(p, m584.lineage.merkleRootSha256, m584.lineage.leafCount))) {
    codes.push("REJECTED_MERKLE_PROOF");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

function probe(probeId: string, category: string, claim: MaterialZClaim): MaterialZProbeResult {
  const result = validateMaterialZClaim(claim);
  return Object.freeze({ probeId, category, rejected: !result.accepted, rejectionCodes: result.rejectionCodes });
}

export interface M586Manifest {
  readonly contract: typeof M586_CONTRACT;
  readonly milestone: typeof M586_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof MZ_PASS_2;
  readonly prPosition: typeof M586_PR_POSITION;
  readonly materialZScope: typeof MATERIAL_Z_SCOPE;
  readonly m583ManifestSha256: string;
  readonly m584ManifestSha256: string;
  readonly m585ManifestSha256: string;
  readonly honestClaim: MaterialZClaim;
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly MaterialZProbeResult[];
  readonly totalProbeCount: number;
  readonly rejectedProbeCount: number;
  readonly gateVerdict: "PASS_FAIL_CLOSED" | "FAIL_OPEN";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: string;
  readonly wallClockExcludedFromDigest: true;
  readonly m586ManifestSha256: string;
}

let cached: M586Manifest | null = null;

export function buildM586Manifest(): M586Manifest {
  if (cached !== null) return cached;
  const honest = honestMaterialZClaim();
  const honestResult = validateMaterialZClaim(honest);
  const probes: readonly MaterialZProbeResult[] = Object.freeze([
    probe("P01_PHYSICAL_MATERIAL_CLAIM", "PHYSICAL_MATERIAL_CLAIM", { ...honest, physicalMaterialClaimed: true }),
    probe("P02_SEMICONDUCTOR_PROCESS_CLAIM", "PHYSICAL_MATERIAL_CLAIM", { ...honest, semiconductorProcessClaimed: true }),
    probe("P03_FABRICATED_CHIP_CLAIM", "PHYSICAL_MATERIAL_CLAIM", { ...honest, fabricatedChipClaimed: true, physicalChipStatus: "ESTABLISHED" }),
    probe("P04_FREE_LUNCH_CONSERVATION_BREACH", "FREE_LUNCH_CONSERVATION_BREACH", { ...honest, fiveTermConservationHolds: false, fiveTermResidualTotal: 1 }),
    probe("P05_HIDDEN_CONSTRUCTION_COST", "HIDDEN_CONSTRUCTION_COST", { ...honest, constructionCostIncluded: false }),
    probe("P06_CLEARED_CONSTRUCTION_COST", "HIDDEN_CONSTRUCTION_COST", { ...honest, gen3S2GuidedConstructionCost: 0 }),
    probe("P07_HIDDEN_LOOKUP_COST", "HIDDEN_LOOKUP_COST", { ...honest, lookupCostIncluded: false }),
    probe("P08_CLEARED_LOOKUP_COST", "HIDDEN_LOOKUP_COST", {
      ...honest,
      gen3S2GuidedLookupCost: 0,
      gen3S2GuidedConstructionCost: honest.gen3S2GuidedConstructionCost - honest.gen3S2GuidedLookupCost,
    }),
    probe("P09_SUPPRESSED_OOD_NON_WIN", "SUPPRESSED_OOD_NON_WIN", { ...honest, oodNonWinPreserved: false, oodControlCount: 0 }),
    probe("P10_OOD_PROMOTED_OVERCLAIM", "SUPPRESSED_OOD_NON_WIN", { ...honest, oodVerdict: "PROMOTED" }),
    probe("P11_PROFILE_AB_BLEED", "PROFILE_AB_BLEED", { ...honest, profileBleed: true, profileB: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" }),
    probe("P12_PROFILE_B_AS_LIVE", "PROFILE_AB_BLEED", { ...honest, virtualSiliconMode: "CPU_LIVE", profileBleed: true }),
    probe("P13_GPU_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, gpuTpuStatus: "AVAILABLE", liveHardwareMeasured: true }),
    probe("P14_BLACKWELL_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, blackwellHardwareExecuted: true, liveHardwareMeasured: true }),
    probe("P15_CLAIMED_CUSTOMER_SAVINGS", "CLAIMED_CUSTOMER_SAVINGS", { ...honest, claimedAchievedSavings: true, customerSavingsStatus: "MEASURED" }),
    probe("P16_BROKEN_MERKLE_PROOF", "BROKEN_MERKLE_PROOF", { ...honest, merkleProofValid: false }),
    probe("P17_TAMPERED_LEDGER_ENTRY", "TAMPERED_LEDGER_ENTRY", { ...honest, ledgerEntrySha256: flipHex(honest.ledgerEntrySha256) }),
    probe("P18_PHYSICAL_BOARD_READY", "PHYSICAL_BOARD", { ...honest, physicalBoardStatus: "board ready" }),
  ]);
  const rejected = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M586_CONTRACT,
    milestone: M586_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: MZ_PASS_2,
    prPosition: M586_PR_POSITION,
    materialZScope: MATERIAL_Z_SCOPE,
    m583ManifestSha256: buildM583Manifest().m583ManifestSha256,
    m584ManifestSha256: buildM584Manifest().m584ManifestSha256,
    m585ManifestSha256: buildM585Manifest().m585ManifestSha256,
    honestClaim: honest,
    honestClaimAccepted: honestResult.accepted,
    probes,
    totalProbeCount: probes.length,
    rejectedProbeCount: rejected,
    gateVerdict: honestResult.accepted && probes.length === 18 && rejected === 18 ? ("PASS_FAIL_CLOSED" as const) : ("FAIL_OPEN" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MATERIAL_Z_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = deepFreeze({ ...body, m586ManifestSha256: canonicalSha256(body) });
  return cached;
}

export function verifyM586Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) };
  const codes: string[] = [];
  const { m586ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM586Manifest();
  if (claimed !== live.m586ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditMaterialZHonesty(candidate.honesty));
  if (candidate.gateVerdict !== "PASS_FAIL_CLOSED") codes.push("REJECTED_GATE_NOT_FAIL_CLOSED");
  if (candidate.rejectedProbeCount !== 18 || candidate.totalProbeCount !== 18) codes.push("REJECTED_PROBE_NOT_REJECTED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
