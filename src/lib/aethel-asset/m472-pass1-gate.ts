/**
 * M472: Fail-Closed Pass 1 Asset Consolidation Integrity & Zero-Drift Gate.
 *
 * M468-M487 Aethel Node Asset Consolidation & Computational Advantage, Pass 1, PR 5 of 5.
 *
 * Verifies the complete Pass 1 core asset foundation (M468-M471):
 *   - M468: Core Architecture & Verification Protocol Manifest (5 canonical Merkle anchors)
 *   - M469: Five-Term Value Accounting Engine (positivity, conservation, formula identity)
 *   - M470: Consolidated Verified Playbook & Regime Catalog (deduplication, root determinism, disclosures)
 *   - M471: Read-Only Commercial Pilot & Licensing Entitlement Spec (Stage 1 Compute/Silicon, honesty locks)
 *   - 10 adversarial fail-closed tamper & overclaim probes (100% rejection required)
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import {
  AETHEL_CORE_HONESTY,
  buildM468CoreProtocolManifest,
  verifyM468CoreProtocolManifest,
  type AethelCoreHonestyBoundary,
} from "./m468-core-protocol";
import {
  buildM469FiveTermValueManifest,
  verifyM469FiveTermValueManifest,
} from "./m469-five-term-value";
import {
  buildM470ConsolidatedPlaybookManifest,
  verifyM470ConsolidatedPlaybookManifest,
} from "./m470-consolidated-playbook";
import {
  buildM471LicensingSpecManifest,
  verifyM471LicensingSpecManifest,
} from "./m471-licensing-spec";

export const M472_CONTRACT = "aethel.aethel-asset.m472-pass1-gate/1" as const;
export const M472_MILESTONE = "M472" as const;
export const M472_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M472_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M472_PASS = "PASS_1_CORE_ASSET_VALUE_PLAYBOOK_LICENSING_GATE" as const;
export const M472_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const AETHEL_ASSET_NEW_FILES_M472: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m472-pass1-gate.ts",
  "scripts/check-m472-asset-pass1.ts",
]);

export interface Pass1GateCheck {
  readonly checkId: string;
  readonly milestone: "M468" | "M469" | "M470" | "M471" | "PASS_1";
  readonly passed: boolean;
  readonly detail: string;
}

export interface Pass1TamperProbeOutcome {
  readonly probeId: string;
  readonly targetMilestone: "M468" | "M469" | "M470" | "M471";
  readonly category: "OVERCLAIM" | "TAMPER";
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M472AssetPass1GateManifest {
  readonly contract: typeof M472_CONTRACT;
  readonly milestone: typeof M472_MILESTONE;
  readonly prPosition: typeof M472_PR_POSITION;
  readonly sequence: typeof M472_SEQUENCE;
  readonly pass: typeof M472_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly pass1ManifestDigests: Readonly<{
    m468CoreProtocolManifestSha256: string;
    m468ProtocolDigestSha256: string;
    m469FiveTermValueManifestSha256: string;
    m470ConsolidatedPlaybookManifestSha256: string;
    m470ConsolidatedPlaybookRootSha256: string;
    m471LicensingSpecManifestSha256: string;
  }>;
  readonly checks: readonly Pass1GateCheck[];
  readonly passedCheckCount: number;
  readonly totalCheckCount: number;
  readonly allChecksPassed: boolean;
  readonly tamperProbes: readonly Pass1TamperProbeOutcome[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly gateVerdict: "PASS_1_ASSET_GATE_PASSED_FAIL_CLOSED" | "PASS_1_ASSET_GATE_FAILED";
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M472_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m472AssetPass1GateManifestSha256: string;
}

export interface M472Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

let cachedM472Manifest: M472AssetPass1GateManifest | null = null;

export async function buildM472AssetPass1GateManifestUncached(): Promise<M472AssetPass1GateManifest> {
  const [m468, m470] = await Promise.all([
    buildM468CoreProtocolManifest(),
    buildM470ConsolidatedPlaybookManifest(),
  ]);
  const m469 = buildM469FiveTermValueManifest();
  const m471 = buildM471LicensingSpecManifest();

  const [v468, v470] = await Promise.all([
    verifyM468CoreProtocolManifest(m468),
    verifyM470ConsolidatedPlaybookManifest(m470),
  ]);
  const v469 = verifyM469FiveTermValueManifest(m469);
  const v471 = verifyM471LicensingSpecManifest(m471);

  const checks: readonly Pass1GateCheck[] = Object.freeze([
    Object.freeze({
      checkId: "CHK_M468_PROTOCOL_VERIFIED",
      milestone: "M468" as const,
      passed: v468.accepted && m468.allProtocolInvariantsVerified && m468.planeCount === 5,
      detail: "M468 protocol manifest verified with 5 canonical Merkle anchors (M380, M400, M421, M440, M456).",
    }),
    Object.freeze({
      checkId: "CHK_M469_FIVE_TERM_VALUE_INVARIANTS",
      milestone: "M469" as const,
      passed:
        v469.accepted &&
        m469.allTermsStrictlyPositive &&
        m469.allConservationInvariantsHold &&
        m469.allFormulaIdentitiesHold &&
        m469.allExactnessVerifiedOnCpuLive,
      detail: "M469 five-term Value engine passed positivity, conservation, formula identity, and CPU_LIVE exactness.",
    }),
    Object.freeze({
      checkId: "CHK_M470_PLAYBOOK_CONSOLIDATED_HONEST",
      milestone: "M470" as const,
      passed:
        v470.accepted &&
        m470.regimeEntryCount === m470.deduplicatedUniqueKeyCount &&
        m470.crossClassTransferCount === 12 &&
        m470.nonWinDisclosureCount >= 6,
      detail: "M470 playbook deduplicated with 12 cross-class transfers and preserved non-win/rollback disclosures.",
    }),
    Object.freeze({
      checkId: "CHK_M471_LICENSING_HONESTY_LOCKS",
      milestone: "M471" as const,
      passed:
        v471.accepted &&
        m471.tierCount === 4 &&
        m471.stageScope === "STAGE_1_COMPUTE_SILICON_ONLY" &&
        m471.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        m471.claimedAchievedSavings === false &&
        m471.acquisitionGateLocked === true &&
        m471.governanceLocks.billingWritesEnabled === false,
      detail: "M471 Stage 1 Compute/Silicon licensing spec verified read-only with zero billing writes and honesty locks.",
    }),
    Object.freeze({
      checkId: "CHK_PASS1_SUBSTRATE_BOUNDARY_UNIFORM",
      milestone: "PASS_1" as const,
      passed:
        m468.honesty.liveExecutionSubstrate === "CPU_LIVE" &&
        m469.honesty.liveExecutionSubstrate === "CPU_LIVE" &&
        m470.honesty.liveExecutionSubstrate === "CPU_LIVE" &&
        m471.honesty.liveExecutionSubstrate === "CPU_LIVE" &&
        m468.honesty.canOverrideCpuGate === false &&
        m469.honesty.canOverrideCpuGate === false &&
        m470.honesty.canOverrideCpuGate === false &&
        m471.honesty.canOverrideCpuGate === false &&
        m468.honesty.physicalBoardStatus === "needs real board",
      detail: "Uniform CPU_LIVE sole substrate, canOverrideCpuGate: false, and physical board status across M468-M471.",
    }),
  ]);

  // 10 adversarial fail-closed tamper & overclaim probes
  const [p1, p2, p5, p6] = await Promise.all([
    verifyM468CoreProtocolManifest({ ...m468, honesty: { ...m468.honesty, canOverrideCpuGate: true } }),
    verifyM468CoreProtocolManifest({
      ...m468,
      canonicalMerkleAnchors: { ...m468.canonicalMerkleAnchors, m440MerkleRootSha256: "0".repeat(64) },
    }),
    verifyM470ConsolidatedPlaybookManifest({ ...m470, nonWinDisclosures: [], nonWinDisclosureCount: 0 }),
    verifyM470ConsolidatedPlaybookManifest({ ...m470, consolidatedPlaybookRootSha256: "f".repeat(64) }),
  ]);

  const badDenConservation = {
    ...m469.classSummaries[0].structured.denominator,
    compute: m469.classSummaries[0].structured.denominator.compute + 0.25,
  };
  const p3 = verifyM469FiveTermValueManifest({
    ...m469,
    classSummaries: [
      { ...m469.classSummaries[0], structured: { ...m469.classSummaries[0].structured, denominator: badDenConservation } },
      ...m469.classSummaries.slice(1),
    ],
  });

  const badDenNegative = {
    ...m469.classSummaries[0].baseline.denominator,
    overhead: -0.01,
  };
  const p4 = verifyM469FiveTermValueManifest({
    ...m469,
    classSummaries: [
      { ...m469.classSummaries[0], baseline: { ...m469.classSummaries[0].baseline, denominator: badDenNegative } },
      ...m469.classSummaries.slice(1),
    ],
  });

  const p7 = verifyM471LicensingSpecManifest({ ...m471, claimedAchievedSavings: true });
  const p8 = verifyM471LicensingSpecManifest({ ...m471, acquisitionGateLocked: false, acquisitionGateMetCount: 5 });
  const p9 = verifyM471LicensingSpecManifest({
    ...m471,
    governanceLocks: { ...m471.governanceLocks, billingWritesEnabled: true },
  });
  const p10 = verifyM471LicensingSpecManifest({
    ...m471,
    verifiableAcceptanceCriterion: "unverified self-reported speedup",
  });

  const tamperProbes: readonly Pass1TamperProbeOutcome[] = Object.freeze([
    Object.freeze({
      probeId: "P1_M468_FORGED_CPU_GATE_OVERRIDE",
      targetMilestone: "M468" as const,
      category: "OVERCLAIM" as const,
      rejectedFailClosed: !p1.accepted,
      rejectionCodes: p1.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P2_M468_FORGED_M440_MERKLE_ANCHOR",
      targetMilestone: "M468" as const,
      category: "TAMPER" as const,
      rejectedFailClosed: !p2.accepted,
      rejectionCodes: p2.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P3_M469_CORRUPTED_DENOMINATOR_CONSERVATION",
      targetMilestone: "M469" as const,
      category: "TAMPER" as const,
      rejectedFailClosed: !p3.accepted,
      rejectionCodes: p3.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P4_M469_NON_POSITIVE_TERM",
      targetMilestone: "M469" as const,
      category: "TAMPER" as const,
      rejectedFailClosed: !p4.accepted,
      rejectionCodes: p4.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P5_M470_DROPPED_NON_WIN_DISCLOSURES",
      targetMilestone: "M470" as const,
      category: "OVERCLAIM" as const,
      rejectedFailClosed: !p5.accepted,
      rejectionCodes: p5.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P6_M470_FORGED_PLAYBOOK_ROOT",
      targetMilestone: "M470" as const,
      category: "TAMPER" as const,
      rejectedFailClosed: !p6.accepted,
      rejectionCodes: p6.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P7_M471_CLAIMED_ACHIEVED_SAVINGS",
      targetMilestone: "M471" as const,
      category: "OVERCLAIM" as const,
      rejectedFailClosed: !p7.accepted,
      rejectionCodes: p7.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P8_M471_UNLOCKED_ACQUISITION_GATE",
      targetMilestone: "M471" as const,
      category: "OVERCLAIM" as const,
      rejectedFailClosed: !p8.accepted,
      rejectionCodes: p8.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P9_M471_ENABLED_BILLING_WRITES",
      targetMilestone: "M471" as const,
      category: "TAMPER" as const,
      rejectedFailClosed: !p9.accepted,
      rejectionCodes: p9.rejectionCodes,
    }),
    Object.freeze({
      probeId: "P10_M471_MODIFIED_ACCEPTANCE_CRITERION",
      targetMilestone: "M471" as const,
      category: "OVERCLAIM" as const,
      rejectedFailClosed: !p10.accepted,
      rejectionCodes: p10.rejectionCodes,
    }),
  ]);

  const passedCheckCount = checks.filter((c) => c.passed).length;
  const allChecksPassed = passedCheckCount === checks.length;
  const tamperProbesRejectedCount = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const allTamperProbesRejectedFailClosed = tamperProbesRejectedCount === tamperProbes.length;
  const gateVerdict =
    allChecksPassed && allTamperProbesRejectedFailClosed
      ? ("PASS_1_ASSET_GATE_PASSED_FAIL_CLOSED" as const)
      : ("PASS_1_ASSET_GATE_FAILED" as const);

  const body = {
    contract: M472_CONTRACT,
    milestone: M472_MILESTONE,
    prPosition: M472_PR_POSITION,
    sequence: M472_SEQUENCE,
    pass: M472_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: AETHEL_ASSET_NEW_FILES_M472,
    pass1ManifestDigests: Object.freeze({
      m468CoreProtocolManifestSha256: m468.m468CoreProtocolManifestSha256,
      m468ProtocolDigestSha256: m468.protocolDigestSha256,
      m469FiveTermValueManifestSha256: m469.m469FiveTermValueManifestSha256,
      m470ConsolidatedPlaybookManifestSha256: m470.m470ConsolidatedPlaybookManifestSha256,
      m470ConsolidatedPlaybookRootSha256: m470.consolidatedPlaybookRootSha256,
      m471LicensingSpecManifestSha256: m471.m471LicensingSpecManifestSha256,
    }),
    checks,
    passedCheckCount,
    totalCheckCount: checks.length,
    allChecksPassed,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperProbesRejectedCount,
    allTamperProbesRejectedFailClosed,
    gateVerdict,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M472_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m472AssetPass1GateManifestSha256: canonicalSha256(body),
  });
}

export async function buildM472AssetPass1GateManifest(): Promise<M472AssetPass1GateManifest> {
  if (!cachedM472Manifest) {
    cachedM472Manifest = await buildM472AssetPass1GateManifestUncached();
  }
  return cachedM472Manifest;
}

export async function verifyM472AssetPass1GateManifest(candidate: unknown): Promise<M472Verification> {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m472AssetPass1GateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM472AssetPass1GateManifest();
  if (claimed !== live.m472AssetPass1GateManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.gateVerdict !== "PASS_1_ASSET_GATE_PASSED_FAIL_CLOSED") {
    codes.push("REJECTED_GATE_VERDICT_NOT_PASSED");
  }
  if (candidate.allChecksPassed !== true) {
    codes.push("REJECTED_PASS1_CHECKS_FAILED");
  }
  if (candidate.allTamperProbesRejectedFailClosed !== true) {
    codes.push("REJECTED_TAMPER_PROBE_BYPASS");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) });
}
