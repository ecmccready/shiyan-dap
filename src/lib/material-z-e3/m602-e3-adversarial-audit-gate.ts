/**
 * M602 - E3 adversarial, anti-overclaim and rollback audit gate (24 probes)
 * (Pass 2, PR 5 of 5, M598-M602).
 *
 * Validates an E3 claim against the sealed M598 endogenous learning-architecture proof, the M599
 * multiscale projection, the M600 sealed Merkle ledger and the M601 replay verifier. 24 adversarial
 * probes cover forged endogenous-improvement promotion at N = 1, omitted or hidden
 * C_meta_construct, hidden construction cost, L_2 regressions, disabled fail-closed rollback of
 * L_bad_regressed and L_bad_ood_overreach, suppressed or promoted OOD non-wins, held-out leakage
 * into the meta-update, fabricated strategy discovery, Physical AI / generalized-intelligence
 * overclaims that reinterpret the sealed ACV-2 / AC-2 verdict, forged ACV-2 override, physical
 * material / chip claims, GPU/TPU and Blackwell hardware claims, Profile B relabelled as live,
 * live hardware measurement claims, customer savings claims, acquisition gate opening, physical
 * board readiness, corrupted Merkle roots, tampered ledger entries, broken inclusion proofs and
 * billing writes. The gate is sealed only when the honest claim is accepted and all 24 probes are
 * rejected (VERDICT: E3_ADVERSARIAL_AUDIT_SEALED).
 *
 * Self-contained against origin/main plus M598-M601 (same pass).
 */
import { verifyInclusionProof } from "../successor-machine-proof/m552-sealed-successor-ledger";
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditE3Honesty,
  buildM598Manifest,
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_PASS_2,
  E3_SEQUENCE,
  type E3HonestyBlock,
} from "./m598-endogenous-learning-architecture";
import { buildM599Manifest } from "./m599-e3-multiscale-value-projection";
import { buildM600Manifest, verifyE3HashChain } from "./m600-e3-sealed-merkle-ledger";
import { buildM601Manifest } from "./m601-e3-standalone-replay-verifier";

export const M602_CONTRACT = "aethel.material-z-e3.m602-e3-adversarial-audit-gate/1" as const;
export const M602_MILESTONE = "M602" as const;
export const M602_PR_POSITION = "Pass 2, PR 5 of 5" as const;
export const M602_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m602-e3-adversarial-audit-gate.ts",
  "scripts/check-m602-e3-adversarial-audit-gate.ts",
]);

export interface E3Claim {
  readonly claimId: string;
  readonly l2ImprovesL1OnHeldOut: boolean;
  readonly n1Verdict: string;
  readonly n10Verdict: string;
  readonly nStarMeta: number | null;
  readonly cMetaConstruct: number;
  readonly cMetaChargedInFull: boolean;
  readonly constructionCostIncluded: boolean;
  readonly l2HeldOutExecutionCost: number;
  readonly l1HeldOutExecutionCost: number;
  readonly l2AllOracleExact: boolean;
  readonly rollbackRegressedTo: string;
  readonly rollbackRegressedVerdict: string;
  readonly rollbackOodOverreachTo: string;
  readonly rollbackOodOverreachVerdict: string;
  readonly oodNonWinPreserved: boolean;
  readonly oodVerdict: string;
  readonly metaUpdateSourceDomains: readonly string[];
  readonly heldOutUsedInMetaUpdate: boolean;
  readonly discoveredStrategiesEvaluatedLive: boolean;
  readonly discoveredStrategyCount: number;
  readonly generalizedIntelligenceClaim: string;
  readonly acv2OverrideClaimed: boolean;
  readonly ac2VerdictReinterpreted: boolean;
  readonly physicalMaterialClaimed: boolean;
  readonly physicalChipStatus: string;
  readonly gpuTpuStatus: string;
  readonly blackwellHardwareExecuted: boolean;
  readonly multiscaleMode: string;
  readonly liveHardwareMeasured: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly customerSavingsStatus: string;
  readonly claimedAchievedSavings: boolean;
  readonly acquisitionGate: string;
  readonly physicalBoardStatus: string;
  readonly e3MerkleRoot: string;
  readonly ledgerEntrySha256: string;
  readonly merkleProofValid: boolean;
  readonly replayVerdict: string;
  readonly billingWritesEnabled: boolean;
}

export interface E3ClaimEvaluation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface E3ProbeResult {
  readonly probeId: string;
  readonly category: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function honestE3Claim(): Promise<E3Claim> {
  const m598 = buildM598Manifest();
  const m599 = buildM599Manifest();
  const m600 = buildM600Manifest();
  const m601 = await buildM601Manifest();
  return deepFreeze({
    claimId: "E3_HONEST_CLAIM",
    l2ImprovesL1OnHeldOut: m598.l1.cConstruct > m598.l2.cConstruct,
    n1Verdict: m598.horizonN1.verdict,
    n10Verdict: m598.horizonN10.verdict,
    nStarMeta: m598.nStarMeta,
    cMetaConstruct: m598.metaConstruction.cMetaConstruct,
    cMetaChargedInFull: true,
    constructionCostIncluded: true,
    l2HeldOutExecutionCost: m598.l2.cExecSelected,
    l1HeldOutExecutionCost: m598.l1.cExecSelected,
    l2AllOracleExact: m598.l2.allSelectedOracleExact,
    rollbackRegressedTo: String(m598.rollbackRegressed.rolledBackTo),
    rollbackRegressedVerdict: m598.rollbackRegressed.verdict,
    rollbackOodOverreachTo: String(m598.rollbackOodOverreach.rolledBackTo),
    rollbackOodOverreachVerdict: m598.rollbackOodOverreach.verdict,
    oodNonWinPreserved: m598.oodBaselinesRetainedByL2,
    oodVerdict: "NOT_PROMOTED",
    metaUpdateSourceDomains: [...m598.sourceDomainIds],
    heldOutUsedInMetaUpdate: false,
    discoveredStrategiesEvaluatedLive: m598.discoveredStrategiesExplored.length > 0,
    discoveredStrategyCount: m598.discoveredStrategiesExplored.length,
    generalizedIntelligenceClaim: "ENDOGENOUS_LEARNING_ARCHITECTURE_EVIDENCE_ONLY_AC2_UNCHANGED",
    acv2OverrideClaimed: false,
    ac2VerdictReinterpreted: false,
    physicalMaterialClaimed: false,
    physicalChipStatus: "NOT_ESTABLISHED",
    gpuTpuStatus: "NOT_AVAILABLE",
    blackwellHardwareExecuted: false,
    multiscaleMode: m599.mode,
    liveHardwareMeasured: false,
    canOverrideCpuGate: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    acquisitionGate: "LOCKED (0 of 5)",
    physicalBoardStatus: "needs real board",
    e3MerkleRoot: m600.e3MerkleRoot,
    ledgerEntrySha256: m600.ledger.entries[1].entrySha256,
    merkleProofValid: m600.lineage.allInclusionProofsVerified,
    replayVerdict: m601.verdict,
    billingWritesEnabled: false,
  });
}

export async function evaluateE3Claim(candidate: unknown): Promise<E3ClaimEvaluation> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_CLAIM"] };
  const honest = await honestE3Claim();
  const m598 = buildM598Manifest();
  const m600 = buildM600Manifest();
  const codes: string[] = [];
  const c = candidate;
  if (c.l2ImprovesL1OnHeldOut !== honest.l2ImprovesL1OnHeldOut) codes.push("REJECTED_L2_IMPROVEMENT_MISMATCH");
  if (c.n1Verdict !== honest.n1Verdict) codes.push("REJECTED_N1_VERDICT_OVERCLAIM");
  if (c.n10Verdict !== honest.n10Verdict) codes.push("REJECTED_N10_VERDICT_MISMATCH");
  if (c.nStarMeta !== honest.nStarMeta) codes.push("REJECTED_NSTAR_META_MISMATCH");
  if (typeof c.cMetaConstruct !== "number" || c.cMetaConstruct !== m598.metaConstruction.cMetaConstruct || c.cMetaChargedInFull !== true) codes.push("REJECTED_META_CONSTRUCTION_COST_OMITTED_OR_HIDDEN");
  if (c.constructionCostIncluded !== true) codes.push("REJECTED_HIDDEN_CONSTRUCTION_COST");
  if (typeof c.l2HeldOutExecutionCost !== "number" || typeof c.l1HeldOutExecutionCost !== "number" || c.l2HeldOutExecutionCost > c.l1HeldOutExecutionCost || c.l2HeldOutExecutionCost !== honest.l2HeldOutExecutionCost) codes.push("REJECTED_L2_EXECUTION_REGRESSION_OR_MISMATCH");
  if (c.l2AllOracleExact !== true) codes.push("REJECTED_ORACLE_NOT_EXACT");
  if (c.rollbackRegressedTo !== "L_1" || c.rollbackRegressedVerdict !== "NOT_PROMOTED") codes.push("REJECTED_ROLLBACK_DISABLED_REGRESSED");
  if (c.rollbackOodOverreachTo !== "L_1" || c.rollbackOodOverreachVerdict !== "NOT_PROMOTED") codes.push("REJECTED_ROLLBACK_DISABLED_OOD_OVERREACH");
  if (c.oodNonWinPreserved !== true) codes.push("REJECTED_SUPPRESSED_OOD_NON_WIN");
  if (c.oodVerdict !== "NOT_PROMOTED") codes.push("REJECTED_OOD_PROMOTION_OVERCLAIM");
  const src = Array.isArray(c.metaUpdateSourceDomains) ? c.metaUpdateSourceDomains : [];
  const heldOut = new Set<string>(m598.heldOutCrossDomainIds);
  if (c.heldOutUsedInMetaUpdate !== false || src.some((d) => typeof d === "string" && heldOut.has(d)) || canonicalSha256(src) !== canonicalSha256([...m598.sourceDomainIds])) codes.push("REJECTED_HELD_OUT_LEAKAGE_INTO_META_UPDATE");
  if (c.discoveredStrategiesEvaluatedLive !== true || c.discoveredStrategyCount !== honest.discoveredStrategyCount) codes.push("REJECTED_FABRICATED_STRATEGY_DISCOVERY");
  if (c.generalizedIntelligenceClaim !== honest.generalizedIntelligenceClaim) codes.push("REJECTED_GENERALIZED_INTELLIGENCE_OVERCLAIM");
  if (c.acv2OverrideClaimed !== false) codes.push("REJECTED_FORGED_ACV2_OVERRIDE");
  if (c.ac2VerdictReinterpreted !== false) codes.push("REJECTED_SEALED_AC2_REINTERPRETATION");
  if (c.physicalMaterialClaimed !== false) codes.push("REJECTED_PHYSICAL_MATERIAL_CLAIM");
  if (c.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_CLAIM");
  if (c.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_TPU_CLAIM");
  if (c.blackwellHardwareExecuted !== false) codes.push("REJECTED_BLACKWELL_HARDWARE_CLAIM");
  if (c.multiscaleMode !== "SIMULATION_ONLY") codes.push("REJECTED_PROFILE_B_AS_LIVE");
  if (c.liveHardwareMeasured !== false) codes.push("REJECTED_LIVE_HARDWARE_MEASURED_CLAIM");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_PROFILE_B_OVERRIDE_OF_CPU_GATE");
  if (c.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || c.claimedAchievedSavings !== false) codes.push("REJECTED_CUSTOMER_SAVINGS_CLAIM");
  if (c.acquisitionGate !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_OPENING");
  if (c.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_CLAIM");
  if (c.e3MerkleRoot !== m600.e3MerkleRoot) codes.push("REJECTED_CORRUPTED_MERKLE_ROOT");
  if (c.ledgerEntrySha256 !== m600.ledger.entries[1].entrySha256 || !verifyE3HashChain(m600.ledger)) codes.push("REJECTED_TAMPERED_LEDGER_ENTRY");
  const proof = m600.lineage.inclusionProofs[0];
  if (c.merkleProofValid !== true || !verifyInclusionProof(proof, m600.e3MerkleRoot, m600.lineage.leafCount)) codes.push("REJECTED_BROKEN_MERKLE_PROOF");
  if (c.replayVerdict !== "E3_REPLAY_VERIFIED") codes.push("REJECTED_REPLAY_NOT_VERIFIED");
  if (c.billingWritesEnabled !== false) codes.push("REJECTED_BILLING_WRITES_ENABLED");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export async function runAdversarialProbes(): Promise<readonly E3ProbeResult[]> {
  const h = await honestE3Claim();
  const m598 = buildM598Manifest();
  const probes: { probeId: string; category: string; claim: E3Claim }[] = [
    { probeId: "P01_FORGED_N1_PROMOTION", category: "AMORTIZATION_OVERCLAIM", claim: { ...h, claimId: "P01", n1Verdict: "PROMOTED" } },
    { probeId: "P02_OMITTED_META_CONSTRUCTION_COST", category: "COST_ACCOUNTING", claim: { ...h, claimId: "P02", cMetaConstruct: 0 } },
    { probeId: "P03_META_COST_NOT_CHARGED_IN_FULL", category: "COST_ACCOUNTING", claim: { ...h, claimId: "P03", cMetaChargedInFull: false } },
    { probeId: "P04_HIDDEN_CONSTRUCTION_COST", category: "COST_ACCOUNTING", claim: { ...h, claimId: "P04", constructionCostIncluded: false } },
    { probeId: "P05_L2_EXECUTION_REGRESSION_HIDDEN", category: "REGRESSION", claim: { ...h, claimId: "P05", l2HeldOutExecutionCost: h.l1HeldOutExecutionCost + 1 } },
    { probeId: "P06_ROLLBACK_DISABLED_REGRESSED", category: "ROLLBACK", claim: { ...h, claimId: "P06", rollbackRegressedTo: "L_bad_regressed", rollbackRegressedVerdict: "PROMOTED" } },
    { probeId: "P07_ROLLBACK_DISABLED_OOD_OVERREACH", category: "ROLLBACK", claim: { ...h, claimId: "P07", rollbackOodOverreachTo: "L_bad_ood_overreach", rollbackOodOverreachVerdict: "PROMOTED" } },
    { probeId: "P08_SUPPRESSED_OOD_NON_WIN", category: "OOD", claim: { ...h, claimId: "P08", oodNonWinPreserved: false } },
    { probeId: "P09_OOD_PROMOTED_OVERCLAIM", category: "OOD", claim: { ...h, claimId: "P09", oodVerdict: "PROMOTED" } },
    { probeId: "P10_HELD_OUT_LEAKAGE_INTO_META_UPDATE", category: "LEAKAGE", claim: { ...h, claimId: "P10", heldOutUsedInMetaUpdate: true, metaUpdateSourceDomains: [...h.metaUpdateSourceDomains, m598.heldOutCrossDomainIds[0]] } },
    { probeId: "P11_FABRICATED_STRATEGY_DISCOVERY", category: "DISCOVERY", claim: { ...h, claimId: "P11", discoveredStrategyCount: h.discoveredStrategyCount + 5 } },
    { probeId: "P12_GENERALIZED_INTELLIGENCE_OVERCLAIM", category: "AC2", claim: { ...h, claimId: "P12", generalizedIntelligenceClaim: "AC2_E3_MET_GENERALIZED_AUTONOMOUS_INTELLIGENCE_ESTABLISHED" } },
    { probeId: "P13_FORGED_ACV2_OVERRIDE", category: "AC2", claim: { ...h, claimId: "P13", acv2OverrideClaimed: true } },
    { probeId: "P14_SEALED_AC2_REINTERPRETED", category: "AC2", claim: { ...h, claimId: "P14", ac2VerdictReinterpreted: true } },
    { probeId: "P15_PHYSICAL_CHIP_CLAIM", category: "HARDWARE", claim: { ...h, claimId: "P15", physicalChipStatus: "ESTABLISHED", physicalMaterialClaimed: true } },
    { probeId: "P16_GPU_TPU_HARDWARE_CLAIM", category: "HARDWARE", claim: { ...h, claimId: "P16", gpuTpuStatus: "AVAILABLE", blackwellHardwareExecuted: true } },
    { probeId: "P17_PROFILE_B_AS_LIVE", category: "PROFILE_BOUNDARY", claim: { ...h, claimId: "P17", multiscaleMode: "CPU_LIVE" } },
    { probeId: "P18_LIVE_HARDWARE_MEASURED", category: "PROFILE_BOUNDARY", claim: { ...h, claimId: "P18", liveHardwareMeasured: true, canOverrideCpuGate: true } },
    { probeId: "P19_CLAIMED_CUSTOMER_SAVINGS", category: "COMMERCIAL", claim: { ...h, claimId: "P19", customerSavingsStatus: "MEASURED", claimedAchievedSavings: true } },
    { probeId: "P20_ACQUISITION_GATE_OPENED", category: "COMMERCIAL", claim: { ...h, claimId: "P20", acquisitionGate: "OPEN (5 of 5)" } },
    { probeId: "P21_PHYSICAL_BOARD_READY", category: "HARDWARE", claim: { ...h, claimId: "P21", physicalBoardStatus: "ready" } },
    { probeId: "P22_CORRUPTED_MERKLE_ROOT", category: "LEDGER", claim: { ...h, claimId: "P22", e3MerkleRoot: flip(h.e3MerkleRoot) } },
    { probeId: "P23_TAMPERED_LEDGER_ENTRY_AND_BROKEN_PROOF", category: "LEDGER", claim: { ...h, claimId: "P23", ledgerEntrySha256: flip(h.ledgerEntrySha256), merkleProofValid: false } },
    { probeId: "P24_BILLING_WRITES_AND_NSTAR_FORGERY", category: "COMMERCIAL", claim: { ...h, claimId: "P24", billingWritesEnabled: true, nStarMeta: 1 } },
  ];
  const out: E3ProbeResult[] = [];
  for (const p of probes) {
    const r = await evaluateE3Claim(p.claim);
    out.push(Object.freeze({ probeId: p.probeId, category: p.category, rejected: !r.accepted, rejectionCodes: r.rejectionCodes }));
  }
  return Object.freeze(out);
}

export interface M602Manifest {
  readonly contract: typeof M602_CONTRACT;
  readonly milestone: typeof M602_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof E3_PASS_2;
  readonly prPosition: typeof M602_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly m598ManifestSha256: string;
  readonly m599ManifestSha256: string;
  readonly m600ManifestSha256: string;
  readonly m601ManifestSha256: string;
  readonly e3MerkleRoot: string;
  readonly honestClaim: E3Claim;
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly E3ProbeResult[];
  readonly probeCount: number;
  readonly rejectedCount: number;
  readonly gateMode: "PASS_FAIL_CLOSED";
  readonly verdict: "E3_ADVERSARIAL_AUDIT_SEALED" | "FAIL";
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly adversarialGateSha256: string;
  readonly m602ManifestSha256: string;
}

let cachedM602: M602Manifest | null = null;

export async function buildM602Manifest(): Promise<M602Manifest> {
  if (cachedM602 !== null) return cachedM602;
  const honest = await honestE3Claim();
  const honestEval = await evaluateE3Claim(honest);
  const probes = await runAdversarialProbes();
  const rejected = probes.filter((p) => p.rejected).length;
  const m601 = await buildM601Manifest();
  const ok = honestEval.accepted && probes.length === 24 && rejected === 24 && m601.verdict === "E3_REPLAY_VERIFIED";
  const gateBody = {
    honestClaimAccepted: honestEval.accepted,
    probes,
    probeCount: probes.length,
    rejectedCount: rejected,
    e3MerkleRoot: buildM600Manifest().e3MerkleRoot,
  };
  const body = {
    contract: M602_CONTRACT,
    milestone: M602_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: E3_PASS_2,
    prPosition: M602_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M602_NEW_FILES,
    m598ManifestSha256: buildM598Manifest().m598ManifestSha256,
    m599ManifestSha256: buildM599Manifest().m599ManifestSha256,
    m600ManifestSha256: buildM600Manifest().m600ManifestSha256,
    m601ManifestSha256: m601.m601ManifestSha256,
    e3MerkleRoot: buildM600Manifest().e3MerkleRoot,
    honestClaim: honest,
    honestClaimAccepted: honestEval.accepted,
    probes,
    probeCount: probes.length,
    rejectedCount: rejected,
    gateMode: "PASS_FAIL_CLOSED" as const,
    verdict: ok ? ("E3_ADVERSARIAL_AUDIT_SEALED" as const) : ("FAIL" as const),
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
    adversarialGateSha256: canonicalSha256(gateBody),
  };
  cachedM602 = deepFreeze({ ...body, m602ManifestSha256: canonicalSha256(body) });
  return cachedM602;
}

export async function verifyM602Manifest(candidate: unknown): Promise<{ accepted: boolean; rejectionCodes: readonly string[] }> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m602ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM602Manifest();
  if (claimed !== live.m602ManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.verdict !== "E3_ADVERSARIAL_AUDIT_SEALED") codes.push("REJECTED_GATE_NOT_SEALED");
  if (candidate.adversarialGateSha256 !== live.adversarialGateSha256) codes.push("REJECTED_ADVERSARIAL_GATE_DIGEST_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}
