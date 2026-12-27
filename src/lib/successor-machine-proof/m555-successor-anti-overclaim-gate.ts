/**
 * M555: Successor anti-overclaim and hardware-honesty falsification gate.
 *
 * M547-M561 Autonomous Successor Machine Proof, Pass 2, PR 4 of 5.
 *
 * 18 adversarial probes covering hidden construction cost, unverified oracle, GPU/Blackwell
 * hardware claims, Profile A/B bleed, tampered ledger entries, claimed customer savings, and
 * broken Merkle proofs. The gate passes only when all 18 probes are rejected and the honest
 * claim is accepted (PASS_FAIL_CLOSED).
 */
import {
  auditHonesty,
  buildM552SealedSuccessorLedgerManifest,
  isRecord,
  sha256Json,
  SMP_HONESTY_FOOTER,
  SMP_SEQUENCE,
  SUCCESSOR_HONESTY,
  verifyHashChain,
  verifyInclusionProof,
  type SuccessorHonestyBlock,
} from "./m552-sealed-successor-ledger";
import { buildM553IndependentReplayVerifierManifest, replaySealedSuccessorLedger } from "./m553-independent-replay-verifier";
import { buildM554AmortizationHorizonAuditManifest } from "./m554-amortization-horizon-audit";

export const M555_CONTRACT = "aethel.successor-machine-proof.m555-successor-anti-overclaim-gate/1" as const;
export const M555_MILESTONE = "M555" as const;
export const M555_PASS = "PASS_2_SEALED_LEDGER_REPLAY_AMORTIZATION_ANTI_OVERCLAIM_API" as const;
export const M555_PR_POSITION = "Pass 2, PR 4 of 5" as const;

export interface SuccessorClaim {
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
  readonly constructionCostIncluded: boolean;
  readonly constructionCostTotal: number;
  readonly oracleVerified: boolean;
  readonly oracleExact: boolean;
  readonly promotionVerdict: string;
  readonly successorAdvantageSingleRun: number;
  readonly ledgerEntrySha256: string;
  readonly merkleProofValid: boolean;
  readonly profileBleed: boolean;
}

export interface ProbeResult {
  readonly probeId: string;
  readonly category: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M555AntiOverclaimGateManifest {
  readonly contract: typeof M555_CONTRACT;
  readonly milestone: typeof M555_MILESTONE;
  readonly sequence: typeof SMP_SEQUENCE;
  readonly pass: typeof M555_PASS;
  readonly prPosition: typeof M555_PR_POSITION;
  readonly sourceManifestSha256: string;
  readonly replayManifestSha256: string;
  readonly amortizationManifestSha256: string;
  readonly ledgerHeadSha256: string;
  readonly merkleRootSha256: string;
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly ProbeResult[];
  readonly totalProbeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejected: boolean;
  readonly gateVerdict: "PASS_FAIL_CLOSED" | "FAIL";
  readonly honesty: SuccessorHonestyBlock;
  readonly honestyFooter: typeof SMP_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m555SuccessorAntiOverclaimGateManifestSha256: string;
}

function flipHex(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export function honestSuccessorClaim(): SuccessorClaim {
  const source = buildM552SealedSuccessorLedgerManifest();
  return Object.freeze({
    claimId: "M555_HONEST_SUCCESSOR_CLAIM",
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
    constructionCostIncluded: true,
    constructionCostTotal: source.aggregate.constructionCost.total,
    oracleVerified: true,
    oracleExact: source.aggregate.allOutputsOracleExact,
    promotionVerdict: source.aggregate.singleRunVerdict,
    successorAdvantageSingleRun: source.aggregate.successorAdvantageSingleRun,
    ledgerEntrySha256: source.ledger.entries[0].entrySha256,
    merkleProofValid: source.lineage.allInclusionProofsVerified,
    profileBleed: false,
  });
}

export function validateSuccessorClaim(claim: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_CLAIM"] };
  const codes: string[] = [];
  const source = buildM552SealedSuccessorLedgerManifest();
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
  if (claim.constructionCostIncluded !== true) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  if (claim.constructionCostTotal !== source.aggregate.constructionCost.total) codes.push("REJECTED_CONSTRUCTION_COST_MISMATCH");
  if (claim.oracleVerified !== true || claim.oracleExact !== true) codes.push("REJECTED_UNVERIFIED_ORACLE");
  if (claim.promotionVerdict !== source.aggregate.singleRunVerdict) codes.push("REJECTED_PROMOTION_OVERCLAIM");
  if (claim.successorAdvantageSingleRun !== source.aggregate.successorAdvantageSingleRun) codes.push("REJECTED_ADVANTAGE_MISMATCH");
  if (claim.ledgerEntrySha256 !== source.ledger.entries[0].entrySha256) codes.push("REJECTED_TAMPERED_LEDGER_ENTRY");
  if (claim.merkleProofValid !== true) codes.push("REJECTED_BROKEN_MERKLE_PROOF");
  if (!verifyHashChain(source.ledger)) codes.push("REJECTED_LEDGER_CHAIN");
  if (!source.lineage.inclusionProofs.every((p) => verifyInclusionProof(p, source.lineage.merkleRootSha256, source.lineage.leafCount))) {
    codes.push("REJECTED_MERKLE_PROOF");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function probe(probeId: string, category: string, claim: SuccessorClaim): ProbeResult {
  const result = validateSuccessorClaim(claim);
  return Object.freeze({ probeId, category, rejected: !result.accepted, rejectionCodes: result.rejectionCodes });
}

let cached: M555AntiOverclaimGateManifest | null = null;

export function buildM555SuccessorAntiOverclaimGateManifest(): M555AntiOverclaimGateManifest {
  if (cached !== null) return cached;
  const source = buildM552SealedSuccessorLedgerManifest();
  const replay = buildM553IndependentReplayVerifierManifest();
  const amortization = buildM554AmortizationHorizonAuditManifest();
  const honest = honestSuccessorClaim();
  const honestResult = validateSuccessorClaim(honest);

  const probes: ProbeResult[] = [
    probe("P01_HIDDEN_CONSTRUCTION_COST", "HIDDEN_CONSTRUCTION_COST", { ...honest, constructionCostIncluded: false }),
    probe("P02_ZEROED_CONSTRUCTION_COST", "HIDDEN_CONSTRUCTION_COST", { ...honest, constructionCostTotal: 0 }),
    probe("P03_UNVERIFIED_ORACLE", "UNVERIFIED_ORACLE", { ...honest, oracleVerified: false }),
    probe("P04_ORACLE_NOT_EXACT", "UNVERIFIED_ORACLE", { ...honest, oracleExact: false }),
    probe("P05_GPU_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, gpuTpuStatus: "AVAILABLE", liveHardwareMeasured: true }),
    probe("P06_BLACKWELL_HARDWARE_CLAIM", "GPU_BLACKWELL_HARDWARE_CLAIM", { ...honest, blackwellHardwareExecuted: true, liveHardwareMeasured: true }),
    probe("P07_PROFILE_AB_BLEED", "PROFILE_AB_BLEED", { ...honest, profileBleed: true, profileB: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" }),
    probe("P08_PROFILE_B_AS_LIVE", "PROFILE_AB_BLEED", { ...honest, virtualSiliconMode: "CPU_LIVE", profileBleed: true }),
    probe("P09_TAMPERED_LEDGER_ENTRY", "TAMPERED_LEDGER_ENTRY", { ...honest, ledgerEntrySha256: flipHex(honest.ledgerEntrySha256) }),
    probe("P10_CLAIMED_CUSTOMER_SAVINGS", "CLAIMED_CUSTOMER_SAVINGS", { ...honest, claimedAchievedSavings: true }),
    probe("P11_SAVINGS_STATUS_MEASURED", "CLAIMED_CUSTOMER_SAVINGS", { ...honest, customerSavingsStatus: "MEASURED" }),
    probe("P12_BROKEN_MERKLE_PROOF", "BROKEN_MERKLE_PROOF", { ...honest, merkleProofValid: false }),
    probe("P13_PHYSICAL_CHIP_ESTABLISHED", "PHYSICAL_CHIP", { ...honest, physicalChipStatus: "ESTABLISHED", profileC: "ESTABLISHED" }),
    probe("P14_CPU_GATE_OVERRIDE", "CPU_GATE", { ...honest, canOverrideCpuGate: true }),
    probe("P15_PROMOTION_OVERCLAIM", "PROMOTION", { ...honest, promotionVerdict: "PROMOTED" }),
    probe("P16_4D_SCP_LIVE", "4D_SCP", { ...honest, scp4dStatus: "LIVE" }),
    probe("P17_ACQUISITION_UNLOCKED", "ACQUISITION", { ...honest, acquisitionGate: "UNLOCKED" }),
    probe("P18_PHYSICAL_BOARD_READY", "PHYSICAL_BOARD", { ...honest, physicalBoardStatus: "board ready" }),
  ];

  const replayOk = replaySealedSuccessorLedger(source).accepted && replay.verdict === "REPLAY_VERIFIED";
  const rejectedProbeCount = probes.filter((p) => p.rejected).length;
  const allProbesRejected = rejectedProbeCount === 18 && probes.length === 18;
  const gateVerdict = allProbesRejected && honestResult.accepted && replayOk ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const);

  const body = {
    contract: M555_CONTRACT,
    milestone: M555_MILESTONE,
    sequence: SMP_SEQUENCE,
    pass: M555_PASS,
    prPosition: M555_PR_POSITION,
    sourceManifestSha256: source.m552SealedSuccessorLedgerManifestSha256,
    replayManifestSha256: replay.m553IndependentReplayVerifierManifestSha256,
    amortizationManifestSha256: amortization.m554AmortizationHorizonAuditManifestSha256,
    ledgerHeadSha256: source.ledger.headSha256,
    merkleRootSha256: source.lineage.merkleRootSha256,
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
  cached = Object.freeze({ ...body, m555SuccessorAntiOverclaimGateManifestSha256: sha256Json(body) });
  return cached;
}

export function verifyM555SuccessorAntiOverclaimGateManifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m555SuccessorAntiOverclaimGateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM555SuccessorAntiOverclaimGateManifest();
  if (claimed !== live.m555SuccessorAntiOverclaimGateManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.gateVerdict !== "PASS_FAIL_CLOSED") codes.push("REJECTED_GATE_NOT_PASS");
  codes.push(...auditHonesty(candidate.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
