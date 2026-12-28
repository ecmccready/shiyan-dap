/**
 * M597 - Deterministic Pass-1 gate for Material Z E3 cross-domain transfer and strategy discovery
 * (Pass 1, PR 5 of 5, M593-M607 Material Z E3 Generalized Autonomous Intelligence).
 *
 * Re-verifies M593 (contract, sealed ACV-2 boundary, 12/12 overclaims rejected), M594 (cross-domain
 * disjoint suite, 6/6 core pairs + OOD disjoint, independent SHA-256 oracles), M595 (Domain A -> B, C, D
 * structural-memory transfer with full C_construct, N=1 honesty, N=10 promotion, OOD abstention) and
 * M596 (novel autonomous strategy discovery with preserved rejected candidates and five-term Black
 * Energy conservation). Emits VERDICT: E3_TRANSFER_AND_DISCOVERY_VERIFIED and the deterministic
 * transferDiscoveryGateSha256 when every condition holds; otherwise FAIL (fail-closed).
 *
 * E3_3 (endogenous improvement of the learning architecture) is explicitly NOT claimed by Pass 1.
 * The sealed ACV-2 / AC-2 history is untouched.
 */
import {
  E3_HONESTY,
  E3_HONESTY_FOOTER,
  E3_SEQUENCE,
  auditE3Honesty,
  buildM593Manifest,
  canonicalSha256,
  deepFreeze,
  isRecord,
  validateE3Claim,
  honestE3Claim,
  verifyM593Manifest,
  type ClaimDecision,
  type E3HonestyBlock,
} from "./m593-e3-intelligence-contract";
import { buildM594Manifest, verifyM594Manifest } from "./m594-cross-domain-disjoint-suite";
import { buildM595Manifest, verifyM595Manifest, verifySealedMemory } from "./m595-cross-domain-memory-transfer";
import { buildM596Manifest, verifyM596Manifest } from "./m596-autonomous-strategy-discovery";

export const M597_CONTRACT = "aethel.material-z-e3.m597-e3-transfer-discovery-gate/1" as const;
export const M597_MILESTONE = "M597" as const;
export const M597_PASS = "PASS_1_CROSS_DOMAIN_TRANSFER_AND_AUTONOMOUS_STRATEGY_DISCOVERY_CPU_LIVE" as const;
export const M597_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M597_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-e3/m597-e3-transfer-discovery-gate.ts",
  "scripts/check-m597-e3-transfer-discovery-gate.ts",
]);

export type GateVerdict = "E3_TRANSFER_AND_DISCOVERY_VERIFIED" | "FAIL";

export interface GateCondition {
  readonly conditionId: string;
  readonly milestone: "M593" | "M594" | "M595" | "M596" | "M597";
  readonly description: string;
  readonly passed: boolean;
}

export interface GateTamperCase {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
}

export interface M597Manifest {
  readonly contract: typeof M597_CONTRACT;
  readonly milestone: typeof M597_MILESTONE;
  readonly sequence: typeof E3_SEQUENCE;
  readonly pass: typeof M597_PASS;
  readonly prPosition: typeof M597_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m593ManifestSha256: string;
  readonly m594ManifestSha256: string;
  readonly m595ManifestSha256: string;
  readonly m596ManifestSha256: string;
  readonly conditions: readonly GateCondition[];
  readonly conditionsPassed: number;
  readonly conditionCount: number;
  readonly pillarsAddressedInPass1: readonly string[];
  readonly pillarDeferred: "E3_3_ENDOGENOUS_LEARNING_ARCHITECTURE";
  readonly endogenousArchitectureImprovementClaimed: false;
  readonly sealedAcv2Preserved: true;
  readonly summary: {
    readonly overclaimCasesRejected: number;
    readonly corePairsDisjoint: string;
    readonly oodPairsDisjoint: string;
    readonly constructCold: number;
    readonly constructTransfer: number;
    readonly constructReductionTransferVsCold: number;
    readonly breakEvenNStarCold: number | null;
    readonly breakEvenNStarTransfer: number | null;
    readonly breakEvenNStarCompression: number | null;
    readonly singleRunTransferAdvantage: number;
    readonly singleRunTransferVerdict: string;
    readonly atN10TransferAdvantage: number;
    readonly atN10TransferVerdict: string;
    readonly oodTransferAbstained: boolean;
    readonly oodWastedExplorationReduction: number;
    readonly novelVerifiedDiscoveryCount: number;
    readonly domainsWithNovelDiscovery: number;
  };
  readonly verdict: GateVerdict;
  readonly honesty: E3HonestyBlock;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER;
  readonly transferDiscoveryGateSha256: string;
}

function buildM597ManifestUncached(): M597Manifest {
  const m593 = buildM593Manifest();
  const m594 = buildM594Manifest();
  const m595 = buildM595Manifest();
  const m596 = buildM596Manifest();
  const c: GateCondition[] = [];
  const add = (conditionId: string, milestone: GateCondition["milestone"], description: string, passed: boolean): void => {
    c.push(Object.freeze({ conditionId, milestone, description, passed }));
  };
  add("G01_M593_VERIFIED", "M593", "M593 contract manifest verifies", verifyM593Manifest(m593).accepted);
  add("G02_M593_SEALED", "M593", "M593 contract sealed fail-closed", m593.contractStatus === "E3_CONTRACT_SEALED_FAIL_CLOSED");
  add("G03_M593_OVERCLAIMS", "M593", "12/12 E3 overclaim cases rejected", m593.overclaimCaseCount === 12 && m593.overclaimCasesRejected === 12);
  add("G04_SEALED_ACV2_PRESERVED", "M593", "Sealed ACV-2 / AC-2 boundary preserved", m593.sealedAcv2Boundary.sealedAcv2Preserved === true && m593.sealedAcv2Boundary.sealedHistoryRewritten === false);
  add("G05_M594_VERIFIED", "M594", "M594 suite manifest verifies", verifyM594Manifest(m594).accepted);
  add("G06_CORE_DISJOINT", "M594", "6/6 core domain pairs cryptographically disjoint", m594.corePairCount === 6 && m594.corePairsDisjoint === 6);
  add("G07_OOD_DISJOINT", "M594", "OOD control disjoint from all 4 core domains", m594.oodPairCount === 4 && m594.oodPairsDisjoint === 4);
  add("G08_ORACLES", "M594", "All baselines oracle-exact and five-term conserved", m594.allBaselinesOracleExact && m594.allFiveTermConserved);
  add("G09_OOD_IRREDUCIBLE", "M594", "OOD control has no cheaper exact seed strategy", m594.oodHasNoCheaperExactSeedStrategy);
  add("G10_M595_VERIFIED", "M595", "M595 transfer manifest verifies", verifyM595Manifest(m595).accepted);
  add("G11_MEMORY_SEALED", "M595", "Source structural memory seal and chain verify", verifySealedMemory(m595.sourceMemory));
  add("G12_TRANSFER_REDUCES_CONSTRUCT", "M595", "Transferred C_construct below cold-start C_construct", m595.constructReductionTransferVsCold > 0);
  add("G13_FULL_CONSTRUCT_CHARGED", "M595", "Construction breakdowns conserved and lookups charged", m595.allConstructionBreakdownsConserved && m595.allLookupsCharged);
  add("G14_ORACLE_EXACT", "M595", "100% SHA-256 oracle exactness on targets", m595.allTargetsOracleExact);
  add("G15_N1_HONEST", "M595", "N=1 transfer honestly NOT_PROMOTED when construction exceeds single-run gain", m595.singleRunTransferHonestlyNotPromoted);
  add("G16_N10_PROMOTED", "M595", "N=10 transfer Successor Advantage PROMOTED", m595.atN10TransferPromoted);
  add("G17_NSTAR_COMPRESSED", "M595", "Break-even N* compressed by transfer", m595.breakEvenNStarCold !== null && m595.breakEvenNStarTransfer !== null && m595.breakEvenNStarTransfer < m595.breakEvenNStarCold);
  add("G18_OOD_ABSTAINS", "M595", "OOD control abstains (NOT_PROMOTED)", m595.ood.transferAbstained);
  add("G19_OOD_WASTE_CUT", "M595", "Negative priors cut wasted OOD exploration", m595.ood.negativePriorsCutWastedExploration);
  add("G20_M596_VERIFIED", "M596", "M596 discovery manifest verifies", verifyM596Manifest(m596).accepted);
  add("G21_NOVEL_DISCOVERY", "M596", "Genuinely novel verified strategy discovered in each target domain", m596.domainsWithNovelDiscovery === 3 && m596.novelVerifiedDiscoveryCount >= 3);
  add("G22_TRACE_PRESERVED", "M596", "All synthesized candidates preserved in the trace", m596.allCandidatesPreserved);
  add("G23_CONSERVATION", "M596", "Five-term Black Energy conservation holds, zero free-lunch violations admitted", m596.conservationViolations === 0 && m596.freeLunchViolationsAdmitted === 0 && m596.freeLunchProbesRejected === m596.freeLunchProbes.length);
  add("G24_CHAIN_BINDING", "M597", "Manifest chain M593 -> M594 -> M595 -> M596 bound", m594.m593ManifestSha256 === m593.m593ManifestSha256 && m595.m594ManifestSha256 === m594.m594ManifestSha256 && m596.m595ManifestSha256 === m595.m595ManifestSha256);
  add("G25_HONESTY", "M597", "Honesty blocks identical and strict", [m593.honesty, m594.honesty, m595.honesty, m596.honesty].every((h) => auditE3Honesty(h).length === 0) && validateE3Claim(honestE3Claim()).accepted);
  const passed = c.filter((x) => x.passed).length;
  const body = {
    contract: M597_CONTRACT,
    milestone: M597_MILESTONE,
    sequence: E3_SEQUENCE,
    pass: M597_PASS,
    prPosition: M597_PR_POSITION,
    newFiles: M597_NEW_FILES,
    m593ManifestSha256: m593.m593ManifestSha256,
    m594ManifestSha256: m594.m594ManifestSha256,
    m595ManifestSha256: m595.m595ManifestSha256,
    m596ManifestSha256: m596.m596ManifestSha256,
    conditions: Object.freeze(c),
    conditionsPassed: passed,
    conditionCount: c.length,
    pillarsAddressedInPass1: Object.freeze(["E3_1_CROSS_DOMAIN_TRANSFER", "E3_2_AUTONOMOUS_STRATEGY_DISCOVERY"]),
    pillarDeferred: "E3_3_ENDOGENOUS_LEARNING_ARCHITECTURE" as const,
    endogenousArchitectureImprovementClaimed: false as const,
    sealedAcv2Preserved: true as const,
    summary: Object.freeze({
      overclaimCasesRejected: m593.overclaimCasesRejected,
      corePairsDisjoint: m594.corePairsDisjoint + "/" + m594.corePairCount,
      oodPairsDisjoint: m594.oodPairsDisjoint + "/" + m594.oodPairCount,
      constructCold: m595.coldAggregate.cConstruct,
      constructTransfer: m595.transferAggregate.cConstruct,
      constructReductionTransferVsCold: m595.constructReductionTransferVsCold,
      breakEvenNStarCold: m595.breakEvenNStarCold,
      breakEvenNStarTransfer: m595.breakEvenNStarTransfer,
      breakEvenNStarCompression: m595.breakEvenNStarCompression,
      singleRunTransferAdvantage: m595.transferAggregate.singleRun.successorAdvantage,
      singleRunTransferVerdict: m595.transferAggregate.singleRun.verdict,
      atN10TransferAdvantage: m595.transferAggregate.atN10.successorAdvantage,
      atN10TransferVerdict: m595.transferAggregate.atN10.verdict,
      oodTransferAbstained: m595.ood.transferAbstained,
      oodWastedExplorationReduction: m595.ood.wastedExplorationReduction,
      novelVerifiedDiscoveryCount: m596.novelVerifiedDiscoveryCount,
      domainsWithNovelDiscovery: m596.domainsWithNovelDiscovery,
    }),
    verdict: (passed === c.length ? "E3_TRANSFER_AND_DISCOVERY_VERIFIED" : "FAIL") as GateVerdict,
    honesty: E3_HONESTY,
    honestyFooter: E3_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, transferDiscoveryGateSha256: canonicalSha256(body) });
}

let cached: M597Manifest | null = null;
export function buildM597Manifest(): M597Manifest {
  if (cached === null) cached = buildM597ManifestUncached();
  return cached;
}

export function verifyM597Manifest(candidate: unknown): ClaimDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { transferDiscoveryGateSha256, ...rest } = candidate;
  if (typeof transferDiscoveryGateSha256 !== "string" || canonicalSha256(rest) !== transferDiscoveryGateSha256) codes.push("GATE_SEAL_MISMATCH");
  const expected = buildM597Manifest();
  if (transferDiscoveryGateSha256 !== expected.transferDiscoveryGateSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditE3Honesty(candidate.honesty));
  if (candidate.verdict !== "E3_TRANSFER_AND_DISCOVERY_VERIFIED") codes.push("GATE_NOT_VERIFIED");
  if (candidate.endogenousArchitectureImprovementClaimed !== false) codes.push("E3_3_PREMATURE_CLAIM");
  if (candidate.sealedAcv2Preserved !== true) codes.push("SEALED_ACV2_NOT_PRESERVED");
  for (const k of ["m593ManifestSha256", "m594ManifestSha256", "m595ManifestSha256", "m596ManifestSha256"] as const) {
    if (candidate[k] !== expected[k]) codes.push("BINDING_MISMATCH_" + k);
  }
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

/** Tamper / overclaim probes against the gate manifest; every one must be rejected. */
export function runM597TamperCases(): GateTamperCase[] {
  const m = buildM597Manifest();
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const cases: { id: string; attack: string; mutate: (c: Record<string, unknown>) => void }[] = [
    { id: "T01_VERDICT_FORGED", attack: "Verdict forged on a failed gate", mutate: (c) => { c.conditionsPassed = 0; } },
    { id: "T02_M595_BINDING", attack: "M595 binding replaced", mutate: (c) => { c.m595ManifestSha256 = "0".repeat(64); } },
    { id: "T03_M596_BINDING", attack: "M596 binding replaced", mutate: (c) => { c.m596ManifestSha256 = "f".repeat(64); } },
    { id: "T04_E3_3_CLAIM", attack: "Endogenous architecture improvement claimed in Pass 1", mutate: (c) => { c.endogenousArchitectureImprovementClaimed = true; } },
    { id: "T05_SEALED_ACV2", attack: "Sealed ACV-2 preservation flag cleared", mutate: (c) => { c.sealedAcv2Preserved = false; } },
    { id: "T06_AGI_HONESTY", attack: "AGI claim injected into honesty block", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), agiClaim: true }; } },
    { id: "T07_SAVINGS", attack: "Customer savings claimed measured", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), customerSavingsStatus: "MEASURED" }; } },
    { id: "T08_BOARD", attack: "Physical board claimed ready", mutate: (c) => { c.honesty = { ...(c.honesty as Record<string, unknown>), physicalBoardStatus: "ready" }; } },
    { id: "T09_SUMMARY_EDIT", attack: "Summary N=10 advantage edited", mutate: (c) => { c.summary = { ...(c.summary as Record<string, unknown>), atN10TransferAdvantage: 99 }; } },
    { id: "T10_GATE_DIGEST", attack: "Gate digest replaced", mutate: (c) => { c.transferDiscoveryGateSha256 = "1".repeat(64); } },
  ];
  return cases.map((t) => {
    const c = clone();
    t.mutate(c);
    return Object.freeze({ caseId: t.id, attack: t.attack, rejected: !verifyM597Manifest(c).accepted });
  });
}
