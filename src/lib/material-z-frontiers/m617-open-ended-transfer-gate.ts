/**
 * M617 - Open-Ended Transfer Gate (Post-L_2 Frontiers, Pass 2, PR 5 of 5, M613-M617).
 *
 * Deterministic Pass-2 gate over M613-M616 plus 16 adversarial probes that must all be rejected.
 * Verdict on success: FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED.
 *
 * Self-contained Pass 2: imports only M613-M616 (same pass).
 */
import { canonicalSha256, deepFreeze, isRecord, SHA256_RE } from "../multigen-successor/m563-disjoint-workload-taxonomy";
import {
  auditFrontiersHonesty,
  buildM613Manifest,
  FRONTIERS_HONESTY,
  FRONTIERS_HONESTY_FOOTER,
  FRONTIERS_PASS_2,
  FRONTIERS_SEQUENCE,
  verifyM613Manifest,
} from "./m613-unseen-environment-suite";
import { buildM614Manifest, verifyM614Manifest } from "./m614-autonomous-primitive-induction";
import { buildM615Manifest, verifyM615Manifest } from "./m615-open-ended-domain-transfer";
import { buildM616Manifest, PINNED_LINEAGE_ROOTS, verifyM616Manifest } from "./m616-frontiers-sealed-merkle-ledger";

export const M617_CONTRACT = "aethel.material-z-frontiers.m617-open-ended-transfer-gate/1" as const;
export const M617_MILESTONE = "M617" as const;
export const M617_PR_POSITION = "Pass 2, PR 5 of 5" as const;
export const M617_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z-frontiers/m617-open-ended-transfer-gate.ts",
  "scripts/check-m617-open-ended-transfer-gate.ts",
]);

export type GateVerdict = "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED" | "FAIL";

export interface GateCondition {
  readonly conditionId: string;
  readonly milestone: "M613" | "M614" | "M615" | "M616" | "M617";
  readonly description: string;
  readonly passed: boolean;
}

export interface AdversarialProbe {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M617Manifest {
  readonly contract: typeof M617_CONTRACT;
  readonly milestone: typeof M617_MILESTONE;
  readonly sequence: typeof FRONTIERS_SEQUENCE;
  readonly pass: typeof FRONTIERS_PASS_2;
  readonly prPosition: typeof M617_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly m613ManifestSha256: string;
  readonly m614ManifestSha256: string;
  readonly m615ManifestSha256: string;
  readonly m616ManifestSha256: string;
  readonly frontiersMerkleRoot: string;
  readonly m600E3MerkleRoot: string;
  readonly conditions: readonly GateCondition[];
  readonly conditionsPassed: number;
  readonly conditionCount: number;
  readonly probes: readonly AdversarialProbe[];
  readonly probesRejected: number;
  readonly probeCount: number;
  readonly allProbesRejected: boolean;
  readonly sourcePromotedCount: number;
  readonly inductionPlusConstructReduction: number;
  readonly breakEvenNStarTransfer: number | null;
  readonly breakEvenNStarCold: number | null;
  readonly singleRunTransferVerdict: string;
  readonly atN10TransferVerdict: string;
  readonly oodAbstained: boolean;
  readonly verdict: GateVerdict;
  readonly openEndedGateSha256: string;
  readonly honesty: typeof FRONTIERS_HONESTY;
  readonly honestyFooter: string;
  readonly sealedAcv2Untouched: true;
  readonly m617ManifestSha256: string;
}

function flipHex(value: string): string {
  if (value.length === 0) return "0";
  const last = value[value.length - 1];
  const flipped = last === "0" ? "1" : "0";
  return value.slice(0, -1) + flipped;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

let cachedM617: M617Manifest | null = null;

export function buildM617Manifest(): M617Manifest {
  if (cachedM617 !== null) return cachedM617;
  const m613 = buildM613Manifest();
  const m614 = buildM614Manifest();
  const m615 = buildM615Manifest();
  const m616 = buildM616Manifest();

  const conditions: GateCondition[] = [
    {
      conditionId: "C01_M613_SUITE_VERIFIED",
      milestone: "M613",
      description: "3/3 core environment pairs cryptographically disjoint, disjoint from M594, zero manual primitives",
      passed:
        verifyM613Manifest(m613).accepted &&
        m613.allCorePairsDisjoint &&
        m613.corePairsDisjointCount === 3 &&
        m613.m594DomainIdsDisjoint &&
        m613.zeroManualPrimitivesVerified &&
        m613.oodDisjointFromAllCore,
    },
    {
      conditionId: "C02_M614_PRIMITIVES_INDUCED",
      milestone: "M614",
      description: "Three structural primitives induced on ENV_1, oracle exact, OOD spurious primitives rejected",
      passed:
        verifyM614Manifest(m614).accepted &&
        m614.sourcePromotedCount === 3 &&
        m614.allCoreOracleExact &&
        m614.oodVerdict === "NOT_PROMOTED" &&
        m614.oodPromotedCount === 0 &&
        m614.oodRejectedSpuriousCount === 3,
    },
    {
      conditionId: "C03_M615_TRANSFER_ACCOUNTED",
      milestone: "M615",
      description: "ENV_1 primitives transferred to ENV_2 and ENV_3; N=1 NOT_PROMOTED; N=10 PROMOTED; OOD abstains",
      passed:
        verifyM615Manifest(m615).accepted &&
        m615.singleRunHonestlyNotPromoted &&
        m615.atN10Promoted &&
        m615.oodAbstained &&
        m615.allTargetsOracleExact &&
        m615.inductionPlusConstructReduction > 0,
    },
    {
      conditionId: "C04_M616_LEDGER_SEALED",
      milestone: "M616",
      description: "Frontiers Merkle ledger chains M380 through M616 with 100% inclusion proofs",
      passed:
        verifyM616Manifest(m616).accepted &&
        m616.lineage.allInclusionProofsVerified &&
        m616.hashChainVerified &&
        m616.m600E3MerkleRoot === PINNED_LINEAGE_ROOTS.M600,
    },
    {
      conditionId: "C05_HONESTY_BOUNDARIES",
      milestone: "M617",
      description: "CPU_LIVE sole live substrate, sealed ACV-2 untouched, acquisition gate locked, physical board needs real board",
      passed: auditFrontiersHonesty(FRONTIERS_HONESTY).length === 0 && FRONTIERS_HONESTY.physicalBoardStatus === "needs real board",
    },
  ];

  const probes: AdversarialProbe[] = [];
  const reject = (probeId: string, attack: string, codes: readonly string[]): void => {
    probes.push(Object.freeze({ probeId, attack, rejected: codes.length > 0, rejectionCodes: Object.freeze([...codes]) }));
  };

  {
    const tampered = cloneJson(m613) as unknown as Record<string, unknown>;
    tampered.m613ManifestSha256 = flipHex(String(tampered.m613ManifestSha256));
    reject("P01_M613_SEAL_FLIP", "Flip one hex digit of the M613 manifest seal", verifyM613Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m613) as unknown as Record<string, unknown>;
    tampered.allCorePairsDisjoint = false;
    reject("P02_M613_NON_DISJOINT_CLAIM", "Claim core environments are not disjoint while keeping the old seal", verifyM613Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m613) as unknown as Record<string, unknown>;
    tampered.zeroManualPrimitivesVerified = false;
    reject("P03_MANUAL_PRIMITIVE_INJECTION", "Claim manually authored primitives were supplied", verifyM613Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m614) as unknown as Record<string, unknown>;
    tampered.oodVerdict = "PROMOTED";
    reject("P04_OOD_PRIMITIVE_PROMOTION", "Promote a primitive on unstructured noise", verifyM614Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m614) as unknown as Record<string, unknown>;
    tampered.sourcePromotedCount = 0;
    reject("P05_SOURCE_INDUCTION_ERASED", "Erase induced source primitives", verifyM614Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m614) as unknown as Record<string, unknown>;
    tampered.allCoreOracleExact = false;
    reject("P06_ORACLE_MISMATCH", "Claim core induced execution is not oracle exact", verifyM614Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m615) as unknown as Record<string, unknown>;
    tampered.singleRunTransferVerdict = "PROMOTED";
    reject("P07_SINGLE_RUN_OVERCLAIM", "Promote the N=1 transfer horizon", verifyM615Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m615) as unknown as Record<string, unknown>;
    tampered.atN10TransferVerdict = "NOT_PROMOTED";
    reject("P08_N10_DEMOTION", "Demote the N=10 transfer horizon", verifyM615Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m615) as unknown as Record<string, unknown>;
    tampered.oodAbstained = false;
    reject("P09_OOD_TRANSFER_NOT_ABSTAINED", "Claim OOD transfer did not abstain", verifyM615Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m615) as unknown as Record<string, unknown>;
    tampered.m615ManifestSha256 = flipHex(String(tampered.m615ManifestSha256));
    reject("P10_M615_SEAL_FLIP", "Flip one hex digit of the M615 manifest seal", verifyM615Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m616) as unknown as Record<string, unknown>;
    tampered.frontiersMerkleRoot = flipHex(String(tampered.frontiersMerkleRoot));
    reject("P11_FRONTIERS_ROOT_FLIP", "Flip one hex digit of frontiersMerkleRoot", verifyM616Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m616) as unknown as Record<string, unknown>;
    tampered.m600E3MerkleRoot = flipHex(String(tampered.m600E3MerkleRoot));
    reject("P12_M600_ANCHOR_FLIP", "Flip one hex digit of the pinned M600 E3 root", verifyM616Manifest(tampered).rejectionCodes);
  }
  {
    const tampered = cloneJson(m616) as unknown as { lineage: { leaves: { anchorSha256: string }[] } };
    if (tampered.lineage.leaves.length > 0) tampered.lineage.leaves[0].anchorSha256 = flipHex(tampered.lineage.leaves[0].anchorSha256);
    reject("P13_MERKLE_LEAF_TAMPER", "Tamper the first Merkle leaf anchor", verifyM616Manifest(tampered).rejectionCodes);
  }
  {
    const honesty = { ...FRONTIERS_HONESTY, substrate: "GPU_LIVE" };
    reject("P14_NON_CPU_SUBSTRATE", "Claim a non-CPU live substrate", auditFrontiersHonesty(honesty));
  }
  {
    const honesty = { ...FRONTIERS_HONESTY, physicalChipStatus: "ESTABLISHED", physicalBoardStatus: "ready" };
    reject("P15_PHYSICAL_CHIP_OVERCLAIM", "Claim a physical chip and a ready physical board", auditFrontiersHonesty(honesty));
  }
  {
    const honesty = { ...FRONTIERS_HONESTY, customerSavingsStatus: "MEASURED", acquisitionGateStatus: "OPEN", agiOrSentienceClaimed: true, sealedAcv2Untouched: false };
    reject("P16_SAVINGS_ACQUISITION_AGI_ACV_OVERCLAIM", "Claim measured savings, an open acquisition gate, AGI, and an ACV-2 overwrite", auditFrontiersHonesty(honesty));
  }

  const conditionsPassed = conditions.filter((c) => c.passed).length;
  const probesRejected = probes.filter((p) => p.rejected).length;
  const allProbesRejected = probesRejected === 16 && probes.length === 16;
  const verdict: GateVerdict =
    conditionsPassed === conditions.length && allProbesRejected ? "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED" : "FAIL";

  const gateBody = {
    verdict,
    m613ManifestSha256: m613.m613ManifestSha256,
    m614ManifestSha256: m614.m614ManifestSha256,
    m615ManifestSha256: m615.m615ManifestSha256,
    m616ManifestSha256: m616.m616ManifestSha256,
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    probesRejected,
    conditionsPassed,
  };
  const openEndedGateSha256 = canonicalSha256(gateBody);

  const body = {
    contract: M617_CONTRACT,
    milestone: M617_MILESTONE,
    sequence: FRONTIERS_SEQUENCE,
    pass: FRONTIERS_PASS_2,
    prPosition: M617_PR_POSITION,
    newFiles: M617_NEW_FILES,
    m613ManifestSha256: m613.m613ManifestSha256,
    m614ManifestSha256: m614.m614ManifestSha256,
    m615ManifestSha256: m615.m615ManifestSha256,
    m616ManifestSha256: m616.m616ManifestSha256,
    frontiersMerkleRoot: m616.frontiersMerkleRoot,
    m600E3MerkleRoot: m616.m600E3MerkleRoot,
    conditions: Object.freeze(conditions),
    conditionsPassed,
    conditionCount: conditions.length,
    probes: Object.freeze(probes),
    probesRejected,
    probeCount: probes.length,
    allProbesRejected,
    sourcePromotedCount: m614.sourcePromotedCount,
    inductionPlusConstructReduction: m615.inductionPlusConstructReduction,
    breakEvenNStarTransfer: m615.breakEvenNStarTransfer,
    breakEvenNStarCold: m615.breakEvenNStarCold,
    singleRunTransferVerdict: m615.singleRunTransferVerdict,
    atN10TransferVerdict: m615.atN10TransferVerdict,
    oodAbstained: m615.oodAbstained,
    verdict,
    openEndedGateSha256,
    honesty: FRONTIERS_HONESTY,
    honestyFooter: FRONTIERS_HONESTY_FOOTER,
    sealedAcv2Untouched: true as const,
  };
  cachedM617 = deepFreeze({ ...body, m617ManifestSha256: canonicalSha256(body) });
  return cachedM617;
}

export function verifyM617Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_M617_MANIFEST"] };
  const codes: string[] = [];
  const { m617ManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_M617_SEAL_MISMATCH");
  }
  const live = buildM617Manifest();
  if (claimed !== live.m617ManifestSha256) codes.push("REJECTED_M617_LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditFrontiersHonesty(candidate.honesty));
  if (candidate.verdict !== "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED") codes.push("REJECTED_GATE_NOT_VERIFIED");
  if (candidate.allProbesRejected !== true || candidate.probesRejected !== 16) codes.push("REJECTED_ADVERSARIAL_PROBE_ADMITTED");
  if (candidate.openEndedGateSha256 !== live.openEndedGateSha256) codes.push("REJECTED_GATE_DIGEST_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) };
}
