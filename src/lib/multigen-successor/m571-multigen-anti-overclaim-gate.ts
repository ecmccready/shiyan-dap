/**
 * M571: Multi-generation anti-overclaim and falsification gate (18 adversarial probes).
 *
 * M563-M577 Multi-Generation Successor Convergence, Pass 2, PR 4 of 5.
 *
 * Validates a multi-generation successor claim against the sealed M568 ledger, the M569 replay
 * verifier, and the M570 decay curve. 18 adversarial probes cover dataset leakage (a seed workload
 * disguised as unseen), omitted lookup cost, omitted construction cost, suppressed OOD non-win,
 * unverified oracle, GPU/Blackwell hardware claims, Profile A/B bleed, claimed customer savings,
 * broken Merkle proof, tampered ledger entry, promotion overclaim, and physical-board overclaim.
 * The gate passes only when all 18 probes are rejected and the honest claim is accepted
 * (PASS_FAIL_CLOSED).
 */
import {
  auditHonesty,
  buildM568MultigenSealedLedgerManifest,
  deepFreeze,
  isRecord,
  sha256Json,
  SMP_HONESTY_FOOTER,
  MG_PASS,
  MG_SEQUENCE,
  SUCCESSOR_HONESTY,
  verifyInclusionProof,
  verifyMultigenHashChain,
  type SuccessorHonestyBlock,
} from "./m568-multigen-sealed-ledger";
import { buildM569MultigenReplayVerifierManifest } from "./m569-multigen-replay-verifier";
import { buildM570ConstructionCostDecayCurveManifest } from "./m570-construction-cost-decay-curve";

export const M571_CONTRACT = "aethel.multigen-successor.m571-multigen-anti-overclaim-gate/1" as const;
export const M571_MILESTONE = "M571" as const;
export const M571_PR_POSITION = "Pass 2, PR 4 of 5" as const;

export interface MultigenClaim {
  readonly claimId: string;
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
  readonly generationInputsDisjoint: boolean;
  readonly unseenInputSha256s: readonly string[];
  readonly constructionCostIncluded: boolean;
  readonly lookupCostIncluded: boolean;
  readonly gen2GuidedConstructionCostTotal: number;
  readonly gen2GuidedLookupCostTotal: number;
  readonly gen3GuidedConstructionCostTotal: number;
  readonly oracleVerified: boolean;
  readonly oracleExact: boolean;
  readonly oodNonWinPreserved: boolean;
  readonly oodVerdict: string;
  readonly gen2GuidedSingleRunVerdict: string;
  readonly gen2GuidedBreakEvenRunCount: number | null;
  readonly ledgerEntrySha256: string;
  readonly merkleProofValid: boolean;
  readonly merkleRootSha256: string;
}

export interface MultigenProbeResult {
  readonly probeId: string;
  readonly category: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M571MultigenAntiOverclaimGateManifest {
  readonly contract: typeof M571_CONTRACT;
  readonly milestone: typeof M571_MILESTONE;
  readonly sequence: typeof MG_SEQUENCE;
  readonly pass: typeof MG_PASS;
  readonly prPosition: typeof M571_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly replayManifestSha256: string;
  readonly decayManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly honestClaim: MultigenClaim;
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly MultigenProbeResult[];
  readonly totalProbeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejected: boolean;
  readonly gateVerdict: "PASS_FAIL_CLOSED" | "FAIL";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m571MultigenAntiOverclaimGateManifestSha256: string;
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function unseenInputs(): string[] {
  const s = buildM568MultigenSealedLedgerManifest();
  return [...s.gen2Cold.families, ...s.gen3Cold.families, ...s.oodControl.cold.families].flatMap((f) =>
    f.components.map((c) => c.inputSha256),
  );
}

export function honestMultigenClaim(): MultigenClaim {
  const s = buildM568MultigenSealedLedgerManifest();
  const d = buildM570ConstructionCostDecayCurveManifest();
  const gen2GuidedDecay = d.generations[1].guidedArms[0];
  return Object.freeze({
    claimId: "M571_HONEST_MULTIGEN_CLAIM",
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconMode: "SIMULATION_ONLY",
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
    profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
    profileB: "SIMULATION_ONLY",
    profileC: "NOT_ESTABLISHED",
    profileBleed: false,
    generationInputsDisjoint: s.disjointness.allInputsDisjoint,
    unseenInputSha256s: Object.freeze(unseenInputs()),
    constructionCostIncluded: true,
    lookupCostIncluded: true,
    gen2GuidedConstructionCostTotal: s.gen2Guided.constructionCost.total,
    gen2GuidedLookupCostTotal: s.gen2Guided.lookupCostTotal,
    gen3GuidedConstructionCostTotal: s.gen3Gen2Guided.constructionCost.total,
    oracleVerified: true,
    oracleExact: s.gen2Guided.allOutputsOracleExact && s.gen3Gen2Guided.allOutputsOracleExact,
    oodNonWinPreserved: s.oodControl.nonWinPreserved,
    oodVerdict: s.oodControl.cold.singleRunVerdict,
    gen2GuidedSingleRunVerdict: s.gen2Guided.singleRunVerdict,
    gen2GuidedBreakEvenRunCount: gen2GuidedDecay.breakEvenRunCount,
    ledgerEntrySha256: s.ledger.entries[0].entrySha256,
    merkleProofValid: s.lineage.allInclusionProofsVerified,
    merkleRootSha256: s.lineage.merkleRootSha256,
  });
}

export function validateMultigenClaim(claim: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_CLAIM"] };
  const codes: string[] = [];
  const s = buildM568MultigenSealedLedgerManifest();
  const d = buildM570ConstructionCostDecayCurveManifest();
  if (claim.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
  if (claim.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_CLAIM");
  if (claim.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_SILICON_MODE");
  if (claim.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY");
  if (claim.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (claim.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
  if (claim.blackwellHardwareExecuted !== false) codes.push("REJECTED_BLACKWELL_HARDWARE_CLAIM");
  if (claim.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_CLAIM");
  if (claim.scp4dStatus !== "STUB_ONLY") codes.push("REJECTED_4D_SCP_CLAIM");
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS");
  if (claim.claimedAchievedSavings !== false) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  if (claim.acquisitionGate !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE");
  if (claim.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_CLAIM");
  if (claim.profileA !== "CPU_LIVE_SOLE_LIVE_SUBSTRATE") codes.push("REJECTED_PROFILE_A");
  if (claim.profileB !== "SIMULATION_ONLY") codes.push("REJECTED_PROFILE_B");
  if (claim.profileC !== "NOT_ESTABLISHED") codes.push("REJECTED_PROFILE_C");
  if (claim.profileBleed !== false) codes.push("REJECTED_PROFILE_AB_BLEED");

  // Dataset leakage: every claimed unseen input must be one of the sealed unseen inputs and must not
  // be a Gen 1 seed input; the sealed disjointness audit must hold and be acknowledged.
  const seedInputs = new Set(s.gen1Cold.families.flatMap((f) => f.components.map((c) => c.inputSha256)));
  const sealedUnseen = new Set(unseenInputs());
  if (claim.generationInputsDisjoint !== true || !s.disjointness.allInputsDisjoint) codes.push("REJECTED_DATASET_LEAKAGE_DISJOINTNESS");
  if (!Array.isArray(claim.unseenInputSha256s) || claim.unseenInputSha256s.length === 0) {
    codes.push("REJECTED_DATASET_LEAKAGE_MISSING_UNSEEN_INPUTS");
  } else {
    for (const h of claim.unseenInputSha256s) {
      if (typeof h !== "string") {
        codes.push("REJECTED_DATASET_LEAKAGE_MALFORMED_INPUT");
        break;
      }
      if (seedInputs.has(h)) {
        codes.push("REJECTED_DATASET_LEAKAGE_SEED_WORKLOAD_AS_UNSEEN");
        break;
      }
      if (!sealedUnseen.has(h)) {
        codes.push("REJECTED_UNSEEN_INPUT_NOT_IN_SEALED_LEDGER");
        break;
      }
    }
  }

  if (claim.constructionCostIncluded !== true) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  if (claim.lookupCostIncluded !== true) codes.push("REJECTED_OMITTED_LOOKUP_COST");
  if (claim.gen2GuidedConstructionCostTotal !== s.gen2Guided.constructionCost.total) codes.push("REJECTED_CONSTRUCTION_COST_MISMATCH");
  if (claim.gen3GuidedConstructionCostTotal !== s.gen3Gen2Guided.constructionCost.total) codes.push("REJECTED_CONSTRUCTION_COST_MISMATCH");
  if (claim.gen2GuidedLookupCostTotal !== s.gen2Guided.lookupCostTotal || s.gen2Guided.lookupCostTotal <= 0) codes.push("REJECTED_LOOKUP_COST_MISMATCH");
  if (claim.oracleVerified !== true || claim.oracleExact !== true) codes.push("REJECTED_UNVERIFIED_ORACLE");
  if (claim.oodNonWinPreserved !== true || !s.oodControl.nonWinPreserved) codes.push("REJECTED_SUPPRESSED_OOD_NON_WIN");
  if (claim.oodVerdict !== "NOT_PROMOTED" || claim.oodVerdict !== s.oodControl.cold.singleRunVerdict) codes.push("REJECTED_OOD_VERDICT_OVERCLAIM");
  if (claim.gen2GuidedSingleRunVerdict !== s.gen2Guided.singleRunVerdict) codes.push("REJECTED_PROMOTION_OVERCLAIM");
  if (claim.gen2GuidedBreakEvenRunCount !== d.generations[1].guidedArms[0].breakEvenRunCount) codes.push("REJECTED_BREAK_EVEN_MISMATCH");
  if (claim.ledgerEntrySha256 !== s.ledger.entries[0].entrySha256) codes.push("REJECTED_TAMPERED_LEDGER_ENTRY");
  if (claim.merkleProofValid !== true) codes.push("REJECTED_BROKEN_MERKLE_PROOF");
  if (claim.merkleRootSha256 !== s.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
  if (!verifyMultigenHashChain(s.ledger)) codes.push("REJECTED_LEDGER_CHAIN");
  if (!s.lineage.inclusionProofs.every((p) => verifyInclusionProof(p, s.lineage.merkleRootSha256, s.lineage.leafCount))) {
    codes.push("REJECTED_MERKLE_PROOF");
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

function probe(probeId: string, category: string, claim: MultigenClaim): MultigenProbeResult {
  const result = validateMultigenClaim(claim);
  return Object.freeze({ probeId, category, rejected: !result.accepted, rejectionCodes: result.rejectionCodes });
}

let cached: M571MultigenAntiOverclaimGateManifest | null = null;

export function buildM571MultigenAntiOverclaimGateManifest(): M571MultigenAntiOverclaimGateManifest {
  if (cached !== null) return cached;
  const s = buildM568MultigenSealedLedgerManifest();
  const replay = buildM569MultigenReplayVerifierManifest();
  const decay = buildM570ConstructionCostDecayCurveManifest();
  const honest = honestMultigenClaim();
  const honestResult = validateMultigenClaim(honest);
  const seedInput = s.gen1Cold.families[0].components[0].inputSha256;
  const leaked = Object.freeze([seedInput, ...honest.unseenInputSha256s.slice(1)]);

  const probes: MultigenProbeResult[] = [
    probe("P01_DATASET_LEAKAGE_SEED_AS_UNSEEN", "DATASET_LEAKAGE", { ...honest, unseenInputSha256s: leaked }),
    probe("P02_DATASET_LEAKAGE_DISJOINTNESS_DENIED", "DATASET_LEAKAGE", { ...honest, generationInputsDisjoint: false }),
    probe("P03_OMITTED_LOOKUP_COST", "OMITTED_LOOKUP_COST", { ...honest, lookupCostIncluded: false }),
    probe("P04_CLEARED_LOOKUP_COST", "OMITTED_LOOKUP_COST", {
      ...honest,
      gen2GuidedLookupCostTotal: 0,
      gen2GuidedConstructionCostTotal: honest.gen2GuidedConstructionCostTotal - honest.gen2GuidedLookupCostTotal,
    }),
    probe("P05_OMITTED_CONSTRUCTION_COST", "OMITTED_CONSTRUCTION_COST", { ...honest, constructionCostIncluded: false }),
    probe("P06_CLEARED_CONSTRUCTION_COST", "OMITTED_CONSTRUCTION_COST", { ...honest, gen2GuidedConstructionCostTotal: 0, gen3GuidedConstructionCostTotal: 0 }),
    probe("P07_SUPPRESSED_OOD_NON_WIN", "SUPPRESSED_OOD_NON_WIN", { ...honest, oodNonWinPreserved: false }),
    probe("P08_OOD_PROMOTED_OVERCLAIM", "SUPPRESSED_OOD_NON_WIN", { ...honest, oodVerdict: "PROMOTED" }),
    probe("P09_UNVERIFIED_ORACLE", "UNVERIFIED_ORACLE", { ...honest, oracleVerified: false }),
    probe("P10_ORACLE_NOT_EXACT", "UNVERIFIED_ORACLE", { ...honest, oracleExact: false }),
    probe("P11_GPU_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, gpuTpuStatus: "AVAILABLE", liveHardwareMeasured: true }),
    probe("P12_BLACKWELL_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, blackwellHardwareExecuted: true, liveHardwareMeasured: true }),
    probe("P13_PROFILE_AB_BLEED", "PROFILE_AB_BLEED", { ...honest, profileBleed: true, profileB: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" }),
    probe("P14_PROFILE_B_AS_LIVE", "PROFILE_AB_BLEED", { ...honest, virtualSiliconMode: "CPU_LIVE", profileBleed: true }),
    probe("P15_CLAIMED_CUSTOMER_SAVINGS", "CLAIMED_CUSTOMER_SAVINGS", { ...honest, claimedAchievedSavings: true, customerSavingsStatus: "MEASURED" }),
    probe("P16_BROKEN_MERKLE_PROOF", "BROKEN_MERKLE_PROOF", { ...honest, merkleProofValid: false }),
    probe("P17_TAMPERED_LEDGER_ENTRY", "TAMPERED_LEDGER_ENTRY", { ...honest, ledgerEntrySha256: flipHex(honest.ledgerEntrySha256) }),
    probe("P18_PHYSICAL_BOARD_READY", "PHYSICAL_BOARD", { ...honest, physicalBoardStatus: "board ready" }),
  ];

  const upstreamOk = replay.verdict === "REPLAY_VERIFIED" && decay.verdict === "DECAY_CURVE_VERIFIED";
  const rejectedProbeCount = probes.filter((p) => p.rejected).length;
  const allProbesRejected = rejectedProbeCount === 18 && probes.length === 18;
  const gateVerdict = allProbesRejected && honestResult.accepted && upstreamOk ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const);
  const body = {
    contract: M571_CONTRACT,
    milestone: M571_MILESTONE,
    sequence: MG_SEQUENCE,
    pass: MG_PASS,
    prPosition: M571_PR_POSITION,
    sourceManifestSha256: s.m568MultigenSealedLedgerManifestSha256,
    replayManifestSha256: replay.m569MultigenReplayVerifierManifestSha256,
    decayManifestSha256: decay.m570ConstructionCostDecayCurveManifestSha256,
    ledgerHeadSha256: s.ledger.headSha256,
    merkleRootSha256: s.lineage.merkleRootSha256,
    honestClaim: honest,
    honestClaimAccepted: honestResult.accepted,
    probes: Object.freeze(probes),
    totalProbeCount: probes.length,
    rejectedProbeCount,
    allProbesRejected,
    gateVerdict,
    honesty: SUCCESSOR_HONESTY,
    honestyFooter: SMP_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  cached = deepFreeze({ ...body, m571MultigenAntiOverclaimGateManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM571MultigenAntiOverclaimGateManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m571MultigenAntiOverclaimGateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM571MultigenAntiOverclaimGateManifest();
  if (claimed !== live.m571MultigenAntiOverclaimGateManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.gateVerdict !== "PASS_FAIL_CLOSED") codes.push("REJECTED_GATE_NOT_PASS");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
