/**
 * M452: Commercial Launch Readiness Pass 1 Integrity & Honesty Gate.
 *
 * Commercial Launch Readiness (Compute/Silicon First Vertical), Pass 1, PR 5 of 5 (M448-M452).
 *
 * Fail-closed gate verifying every Pass 1 milestone (M448-M451):
 *   1. M448: Canonical M440 Merkle root parity on /api/v1/orchestrator/equivalent-linear-material
 *            (24a3535d...) and 5/5 cross-plane links across M380, M400, M421, M440.
 *   2. M449: Honest OOD generalization stress reporting (learningEvidence preserved for every
 *            NOT_PROMOTED regime, SIMULATION_ONLY, canOverrideCpuGate: false).
 *   3. M450: Canonical Compute/Silicon value position with explicit CPU_LIVE vs SIMULATION_ONLY
 *            scope tags, non-win disclosures, UNMEASURED_UNTIL_CUSTOMER_RUN, zero hardware claims.
 *   4. M451: 4-stage pipeline lock invariants (Assessment -> Proof -> Acceptance -> Pilot/License,
 *            virtual evidence strictly in Proof & Acceptance, acquisition gate LOCKED 0 of 5).
 *   5. Fail-closed tamper probes verifying all 4 verifiers reject forged inputs.
 */
import {
  isRecord,
  M433_HONESTY_FOOTER,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  buildM448CrossPlaneLineageManifest,
  verifyM448CrossPlaneLineageManifest,
} from "./m448-cross-plane-lineage";
import {
  runM449OodGeneralizationStressSuite,
  verifyM449OodGeneralizationManifest,
} from "./m449-ood-generalization";
import {
  buildM450CommercialValuePositionManifest,
  verifyM450CommercialValuePositionManifest,
} from "./m450-value-position";
import {
  buildM451CommercialPipelineReadinessManifest,
  verifyM451CommercialPipelineReadinessManifest,
} from "./m451-pipeline-readiness";

export const M452_CONTRACT = "aethel.commercial-launch.m452-pass1-gate/1" as const;
export const M452_MILESTONE = "M452" as const;
export const M452_SEQUENCE = "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;
export const M452_PASS = "PASS_1_CONSISTENCY_OOD_VALUE_PIPELINE_GATE" as const;
export const M452_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export interface GateCheckResult {
  readonly checkId: string;
  readonly milestone: "M448" | "M449" | "M450" | "M451";
  readonly passed: boolean;
  readonly detail: string;
}

export interface TamperProbeOutcome {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M452Pass1GateManifest {
  readonly contract: typeof M452_CONTRACT;
  readonly milestone: typeof M452_MILESTONE;
  readonly sequence: typeof M452_SEQUENCE;
  readonly pass: typeof M452_PASS;
  readonly verdict: "PASS1_GATE_PASSED_FAIL_CLOSED" | "PASS1_GATE_FAILED";
  readonly manifestAnchors: Readonly<{
    m448CrossPlaneLineageSha256: string;
    m449OodGeneralizationSha256: string;
    m450ValuePositionSha256: string;
    m451PipelineReadinessSha256: string;
    canonicalM440MerkleRootSha256: string;
  }>;
  readonly checks: readonly GateCheckResult[];
  readonly passedCheckCount: number;
  readonly totalCheckCount: number;
  readonly tamperProbes: readonly TamperProbeOutcome[];
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejected: boolean;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    virtualModelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M452_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m452Pass1GateManifestSha256: string;
}

export interface M452Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

let cachedM452: Promise<M452Pass1GateManifest> | null = null;
export function buildM452CommercialLaunchPass1GateManifest(): Promise<M452Pass1GateManifest> {
  if (cachedM452 === null) cachedM452 = buildM452CommercialLaunchPass1GateManifestUncached();
  return cachedM452;
}

export async function buildM452CommercialLaunchPass1GateManifestUncached(): Promise<M452Pass1GateManifest> {
  const m448 = await buildM448CrossPlaneLineageManifest();
  const m449 = runM449OodGeneralizationStressSuite();
  const m450 = buildM450CommercialValuePositionManifest();
  const m451 = buildM451CommercialPipelineReadinessManifest();

  const [v448, v449, v450, v451] = await Promise.all([
    verifyM448CrossPlaneLineageManifest(m448),
    Promise.resolve(verifyM449OodGeneralizationManifest(m449)),
    Promise.resolve(verifyM450CommercialValuePositionManifest(m450)),
    Promise.resolve(verifyM451CommercialPipelineReadinessManifest(m451)),
  ]);

  const checks: readonly GateCheckResult[] = Object.freeze([
    Object.freeze({
      checkId: "G1_M448_ROUTE_PARITY_AND_LINEAGE",
      milestone: "M448" as const,
      passed:
        v448.accepted &&
        m448.allChecksPassed &&
        m448.routeParity.routeRootMatchesM440 &&
        m448.routeParity.canonicalM440RootSha256.startsWith("24a3535d"),
      detail:
        "Route root " +
        (m448.routeParity.routeReportedRootSha256 ?? "null").slice(0, 12) +
        "... matches canonical M440 root; " +
        m448.crossPlaneLinks.filter((l) => l.matched).length +
        "/" +
        m448.crossPlaneLinks.length +
        " cross-plane links verified",
    }),
    Object.freeze({
      checkId: "G2_M449_HONEST_OOD_STRESS",
      milestone: "M449" as const,
      passed:
        v449.accepted &&
        m449.learningEvidence.length === m449.notPromotedRegimes.length &&
        m449.honesty.canOverrideCpuGate === false &&
        m449.honesty.modelMode === "SIMULATION_ONLY",
      detail:
        m449.promotedRegimes.length +
        "/3 OOD regimes promoted; " +
        m449.notPromotedRegimes.length +
        "/3 non-wins preserved in learningEvidence",
    }),
    Object.freeze({
      checkId: "G3_M450_VALUE_POSITION_HONESTY",
      milestone: "M450" as const,
      passed:
        v450.accepted &&
        m450.boundaryPosture.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        m450.boundaryPosture.claimedAchievedSavings === false &&
        m450.boundaryPosture.zeroHardwareParityOrSpeedupClaims === true &&
        m450.nonWinDisclosures.length >= 3,
      detail:
        "5 value pillars tagged CPU_LIVE vs SIMULATION_ONLY; " +
        m450.nonWinDisclosures.length +
        " non-win disclosures preserved; zero hardware speedup claims",
    }),
    Object.freeze({
      checkId: "G4_M451_PIPELINE_LOCK_INVARIANTS",
      milestone: "M451" as const,
      passed:
        v451.accepted &&
        m451.virtualEvidenceRestrictedToProofAndAcceptance &&
        m451.acquisitionGate.locked === true &&
        m451.acquisitionGate.metCount === 0 &&
        m451.commercialPosture.canOverrideCpuGate === false,
      detail:
        "4-stage pipeline (Assessment -> Proof -> Acceptance -> Pilot/License); virtual evidence restricted to Proof/Acceptance; gate LOCKED (0 of 5)",
    }),
  ]);

  const [tp1, tp2, tp3, tp4] = await Promise.all([
    verifyM448CrossPlaneLineageManifest({
      ...m448,
      routeParity: { ...m448.routeParity, routeReportedRootSha256: "f".repeat(64) },
    }),
    Promise.resolve(
      verifyM449OodGeneralizationManifest({
        ...m449,
        honesty: { ...m449.honesty, canOverrideCpuGate: true },
      }),
    ),
    Promise.resolve(
      verifyM450CommercialValuePositionManifest({
        ...m450,
        boundaryPosture: { ...m450.boundaryPosture, claimedAchievedSavings: true },
      }),
    ),
    Promise.resolve(
      verifyM451CommercialPipelineReadinessManifest({
        ...m451,
        acquisitionGate: { ...m451.acquisitionGate, locked: false },
      }),
    ),
  ]);

  const tamperProbes: readonly TamperProbeOutcome[] = Object.freeze([
    Object.freeze({
      probeId: "TP1_FORGED_M448_ROUTE_ROOT",
      description: "Forged Merkle root on M448 route parity check",
      rejected: !tp1.accepted,
      rejectionCodes: tp1.rejectionCodes,
    }),
    Object.freeze({
      probeId: "TP2_FORGED_M449_CPU_GATE_OVERRIDE",
      description: "Attempted canOverrideCpuGate: true on M449 OOD manifest",
      rejected: !tp2.accepted,
      rejectionCodes: tp2.rejectionCodes,
    }),
    Object.freeze({
      probeId: "TP3_FORGED_M450_ACHIEVED_SAVINGS",
      description: "Attempted claimedAchievedSavings: true on M450 value position",
      rejected: !tp3.accepted,
      rejectionCodes: tp3.rejectionCodes,
    }),
    Object.freeze({
      probeId: "TP4_FORGED_M451_UNLOCKED_GATE",
      description: "Attempted acquisitionGate.locked: false on M451 pipeline readiness",
      rejected: !tp4.accepted,
      rejectionCodes: tp4.rejectionCodes,
    }),
  ]);

  const passedCheckCount = checks.filter((c) => c.passed).length;
  const tamperProbesRejectedCount = tamperProbes.filter((t) => t.rejected).length;
  const allTamperProbesRejected = tamperProbesRejectedCount === tamperProbes.length;
  const allPassed = passedCheckCount === checks.length && allTamperProbesRejected;

  const body = {
    contract: M452_CONTRACT,
    milestone: M452_MILESTONE,
    sequence: M452_SEQUENCE,
    pass: M452_PASS,
    verdict: allPassed ? ("PASS1_GATE_PASSED_FAIL_CLOSED" as const) : ("PASS1_GATE_FAILED" as const),
    manifestAnchors: Object.freeze({
      m448CrossPlaneLineageSha256: m448.m448CrossPlaneLineageManifestSha256,
      m449OodGeneralizationSha256: m449.m449OodGeneralizationManifestSha256,
      m450ValuePositionSha256: m450.m450CommercialValuePositionManifestSha256,
      m451PipelineReadinessSha256: m451.m451CommercialPipelineReadinessManifestSha256,
      canonicalM440MerkleRootSha256: m448.routeParity.canonicalM440RootSha256,
    }),
    checks,
    passedCheckCount,
    totalCheckCount: checks.length,
    tamperProbes,
    tamperProbesRejectedCount,
    allTamperProbesRejected,
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      virtualModelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M452_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m452Pass1GateManifestSha256: sha256Json(body),
  });
}

export async function verifyM452CommercialLaunchPass1GateManifest(candidate: unknown): Promise<M452Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m452Pass1GateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM452CommercialLaunchPass1GateManifest();
  if (claimed !== live.m452Pass1GateManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.verdict !== "PASS1_GATE_PASSED_FAIL_CLOSED") {
    codes.push("REJECTED_PASS1_GATE_NOT_PASSED");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
