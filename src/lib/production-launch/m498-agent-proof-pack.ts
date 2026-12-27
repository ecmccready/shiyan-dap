/**
 * M498: Acquisition-Agent Executive Proof Pack & Objection-Proof Disclosure Bundle.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 2, PR 3 of 5.
 *
 * Pairs headline verified CPU_LIVE wins (held-out RMSE, held-out tau-b, 4-way compounding,
 * M488-M490 portable accumulated-experience evaluation) with structured technical buyer
 * objection responses and the complete M480 non-win registry. Makes zero live accelerator
 * hardware claims. Read-only, deterministic, zero secrets.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import { runM474SelfContainedEval } from "../aethel-asset/m474-eval-runner";
import { runM478FourWayCompoundingProof } from "../aethel-asset/m478-four-way-compounding";
import { buildM480AdvantageScoreboardManifest } from "../aethel-asset/m480-advantage-scoreboard";
import {
  buildM496PilotAcceptanceEngineManifest,
  verifyM496PilotAcceptanceEngineManifest,
} from "./m496-pilot-acceptance-engine";
import {
  buildM497BuyerEvalPackageManifest,
  verifyM497BuyerEvalPackageManifest,
} from "./m497-buyer-eval-package";

export const M498_CONTRACT = "aethel.production-launch.m498-agent-executive-proof-pack/1" as const;
export const M498_MILESTONE = "M498" as const;
export const M498_PR_POSITION = "Pass 2, PR 3 of 5" as const;
export const M498_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M498_PASS = "PASS_2_PRODUCTION_PILOT_EVALUATION_KIT_AND_STUDIO_API" as const;
export const M498_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const PRODUCTION_LAUNCH_NEW_FILES_M498: readonly string[] = Object.freeze([
  "src/lib/production-launch/m498-agent-proof-pack.ts",
  "scripts/check-m498-agent-proof-pack.ts",
]);

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export interface HeadlineVerifiedWin {
  readonly winId: string;
  readonly sourceMilestone: string;
  readonly statement: string;
  readonly metrics: Readonly<Record<string, number>>;
  readonly evidenceTag: "CPU_LIVE_VERIFIED";
  readonly scopeBoundary: string;
}

export interface BuyerObjectionResponse {
  readonly objectionId: string;
  readonly objection: string;
  readonly response: string;
  readonly evidenceAnchors: readonly string[];
  readonly concedesLimitation: boolean;
}

export interface NonWinDisclosure {
  readonly entryId: string;
  readonly sourceMilestone: string;
  readonly category: string;
  readonly summary: string;
}

export interface M498AgentProofPackManifest {
  readonly contract: typeof M498_CONTRACT;
  readonly milestone: typeof M498_MILESTONE;
  readonly prPosition: typeof M498_PR_POSITION;
  readonly sequence: typeof M498_SEQUENCE;
  readonly pass: typeof M498_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly audience: "ACQUISITION_AGENT_AND_TECHNICAL_BUYER";
  readonly headlineWins: readonly HeadlineVerifiedWin[];
  readonly objectionResponses: readonly BuyerObjectionResponse[];
  readonly nonWinDisclosures: readonly NonWinDisclosure[];
  readonly nonWinDisclosureCount: number;
  readonly sourceM478ManifestSha256: string;
  readonly sourceM480ScoreboardManifestSha256: string;
  readonly sourceM496PilotAcceptanceEngineManifestSha256: string;
  readonly sourceM497BuyerEvalPackageSha256: string;
  readonly sourcesVerified: boolean;
  readonly zeroLiveAcceleratorHardwareClaims: true;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly billingWritesEnabled: false;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M498_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly agentProofPackSha256: string;
}

export interface M498Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

let cachedM498: M498AgentProofPackManifest | null = null;

export function buildM498AgentProofPackManifestUncached(): M498AgentProofPackManifest {
  const m474 = runM474SelfContainedEval();
  const m478 = runM478FourWayCompoundingProof();
  const m480 = buildM480AdvantageScoreboardManifest();
  const m496 = buildM496PilotAcceptanceEngineManifest();
  const m497 = buildM497BuyerEvalPackageManifest();
  const h = m478.headlineMetrics;

  const headlineWins: readonly HeadlineVerifiedWin[] = Object.freeze([
    Object.freeze({
      winId: "HELD_OUT_COST_RMSE",
      sourceMilestone: "M474",
      statement: "Piecewise equivalent-linear material predicts held-out CPU_LIVE cost with low error versus linear and global nonlinear baselines.",
      metrics: Object.freeze({
        equivalentLinearRmse: m474.overallEquivalentLinearRmse,
        pureLinearRmse: m474.overallPureLinearRmse,
        globalNonlinearRmse: m474.overallGlobalNonlinearRmse,
      }),
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      scopeBoundary: "Within-family held-out interpolation on CPU_LIVE benchmark traces.",
    }),
    Object.freeze({
      winId: "HELD_OUT_STRATEGY_RANKING",
      sourceMilestone: "M474",
      statement: "Held-out strategy ranking agrees with live CPU_LIVE ordering.",
      metrics: Object.freeze({
        secantHeldOutKendallTau: m474.rankSummary.secantHeldOutKendallTau,
        heldOutInversionCount: m474.rankSummary.heldOutInversionCount,
      }),
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      scopeBoundary: "Held-out ranking within the evaluated strategy catalog.",
    }),
    Object.freeze({
      winId: "FOUR_WAY_COMPOUNDING",
      sourceMilestone: "M478",
      statement: "Playbook warm start, recursive self() refinement, and cross-regime transfer compound over cold start.",
      metrics: Object.freeze({
        coldStartOverallRmse: h.coldStartOverallRmse,
        playbookOverallRmse: h.playbookOverallRmse,
        coldStartTopKValue: h.coldStartTopKValue,
        playbookTopKValue: h.playbookTopKValue,
        recursiveSelfTangentStepsAccepted: h.recursiveSelfTangentStepsAccepted,
        recursiveSelfTangentStepsTotal: h.recursiveSelfTangentStepsTotal,
        crossRegimeTransfersPromoted: h.crossRegimeTransfersPromoted,
        crossRegimeTransfersTotal: h.crossRegimeTransfersTotal,
        crossRegimePromotedMeanRmse: round6(h.crossRegimePromotedMeanRmse),
      }),
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      scopeBoundary: "Deterministic CPU_LIVE benchmark traces; rolled-back steps and non-promoted transfers disclosed.",
    }),
    Object.freeze({
      winId: "PORTABLE_ACCUMULATED_EXPERIENCE_EVALUATION",
      sourceMilestone: "M488-M490",
      statement:
        "Accumulated verified experience is reusable by a fresh evaluator, including a standalone package that runs outside the repository with only Node.js.",
      metrics: Object.freeze({
        standalonePackageFileCount: m496.evidenceAnchors.m490StandalonePackageFileCount,
        portablePackWorkloadCount: m496.evidenceAnchors.m489PortablePackWorkloadCount,
      }),
      evidenceTag: "CPU_LIVE_VERIFIED" as const,
      scopeBoundary:
        "Runtime receipts bind process ids and measured CPU time; stable catalog and package digests are the portable anchors. Out-of-distribution workloads retain the baseline fail-closed.",
    }),
  ]);

  const objectionResponses: readonly BuyerObjectionResponse[] = Object.freeze([
    Object.freeze({
      objectionId: "OBJ_REPRODUCIBILITY",
      objection: "Can an outside party reproduce the headline results?",
      response:
        "Yes. The buyer evaluation package lists exact SHA-256 digests for the spec, evaluation output, proof receipt, Merkle root, and auditor report; replay is deterministic.",
      evidenceAnchors: Object.freeze(["M497:" + m497.buyerEvalPackageSha256]),
      concedesLimitation: false,
    }),
    Object.freeze({
      objectionId: "OBJ_INDEPENDENT_AUDIT",
      objection: "Who verifies the receipts besides the vendor?",
      response: "An independent auditor verifier recomputes the receipt and Merkle proofs and returns VERIFIED_AUDIT_PASS only when every check holds.",
      evidenceAnchors: Object.freeze(["M476:" + m496.evidenceAnchors.m476AuditorReportSha256]),
      concedesLimitation: false,
    }),
    Object.freeze({
      objectionId: "OBJ_GENERALIZATION",
      objection: "Does the model generalize outside its calibrated range?",
      response:
        "Within-family interpolation is verified. Out-of-range extrapolation remains NOT_PROMOTED and is disclosed in the non-win registry; it is not claimed as a win.",
      evidenceAnchors: Object.freeze(["M480:" + m480.m480AdvantageScoreboardManifestSha256]),
      concedesLimitation: true,
    }),
    Object.freeze({
      objectionId: "OBJ_ACCELERATOR_DEPENDENCE",
      objection: "Do the results depend on accelerator hardware?",
      response:
        "No. CPU is the sole live execution substrate. Accelerator models are SIMULATION_ONLY added evidence and cannot override the CPU gate. No live accelerator hardware performance is claimed.",
      evidenceAnchors: Object.freeze(["M468"]),
      concedesLimitation: false,
    }),
    Object.freeze({
      objectionId: "OBJ_CUSTOMER_SAVINGS",
      objection: "What customer savings have been achieved?",
      response:
        "None are claimed. Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN until a customer run demonstrates repeatable, independently verified net compute improvement.",
      evidenceAnchors: Object.freeze(["M496:" + m496.m496PilotAcceptanceEngineManifestSha256]),
      concedesLimitation: true,
    }),
    Object.freeze({
      objectionId: "OBJ_NON_WINS",
      objection: "Are failed or rolled-back experiments hidden?",
      response: "No. Every rolled-back step, rolled-back epoch, and non-promoted transfer is preserved in the non-win registry included in this pack.",
      evidenceAnchors: Object.freeze(["M480:" + m480.m480AdvantageScoreboardManifestSha256]),
      concedesLimitation: false,
    }),
  ]);

  const nonWinDisclosures: readonly NonWinDisclosure[] = Object.freeze(
    m480.nonWinRegistry.map((e) =>
      Object.freeze({
        entryId: e.entryId,
        sourceMilestone: e.sourceMilestone,
        category: e.category,
        summary: e.summary,
      }),
    ),
  );

  const sourcesVerified =
    verifyM496PilotAcceptanceEngineManifest(m496).accepted && verifyM497BuyerEvalPackageManifest(m497).accepted;

  const body = {
    contract: M498_CONTRACT,
    milestone: M498_MILESTONE,
    prPosition: M498_PR_POSITION,
    sequence: M498_SEQUENCE,
    pass: M498_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: PRODUCTION_LAUNCH_NEW_FILES_M498,
    audience: "ACQUISITION_AGENT_AND_TECHNICAL_BUYER" as const,
    headlineWins,
    objectionResponses,
    nonWinDisclosures,
    nonWinDisclosureCount: nonWinDisclosures.length,
    sourceM478ManifestSha256: m478.m478FourWayCompoundingManifestSha256,
    sourceM480ScoreboardManifestSha256: m480.m480AdvantageScoreboardManifestSha256,
    sourceM496PilotAcceptanceEngineManifestSha256: m496.m496PilotAcceptanceEngineManifestSha256,
    sourceM497BuyerEvalPackageSha256: m497.buyerEvalPackageSha256,
    sourcesVerified,
    zeroLiveAcceleratorHardwareClaims: true as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGateLocked: true as const,
    acquisitionGateLabel: "LOCKED (0 of 5)" as const,
    billingWritesEnabled: false as const,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M498_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, agentProofPackSha256: canonicalSha256(body) });
}

export function buildM498AgentProofPackManifest(): M498AgentProofPackManifest {
  if (!cachedM498) cachedM498 = buildM498AgentProofPackManifestUncached();
  return cachedM498;
}

export function verifyM498AgentProofPackManifest(candidate: unknown): M498Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { agentProofPackSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_PROOF_PACK_SEAL_MISMATCH");
  }
  const live = buildM498AgentProofPackManifest();
  if (claimed !== live.agentProofPackSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS_DISHONEST");
  if (candidate.claimedAchievedSavings !== false) codes.push("REJECTED_ACHIEVED_SAVINGS_OVERCLAIM");
  if (candidate.acquisitionGateLocked !== true) codes.push("REJECTED_ACQUISITION_GATE_UNLOCKED");
  if (candidate.billingWritesEnabled !== false) codes.push("REJECTED_BILLING_WRITES_ENABLED");
  if (candidate.zeroLiveAcceleratorHardwareClaims !== true) codes.push("REJECTED_ACCELERATOR_HARDWARE_CLAIM");
  if (candidate.sourcesVerified !== true) codes.push("REJECTED_SOURCE_UNVERIFIED");
  const nonWins = Array.isArray(candidate.nonWinDisclosures) ? candidate.nonWinDisclosures : [];
  if (nonWins.length !== live.nonWinDisclosures.length || candidate.nonWinDisclosureCount !== live.nonWinDisclosureCount) {
    codes.push("REJECTED_NON_WIN_DISCLOSURE_REMOVED");
  }
  const wins = Array.isArray(candidate.headlineWins) ? candidate.headlineWins : [];
  if (wins.length !== live.headlineWins.length) codes.push("REJECTED_HEADLINE_WIN_COUNT_MISMATCH");
  for (const w of wins) {
    if (!isRecord(w) || w.evidenceTag !== "CPU_LIVE_VERIFIED") codes.push("REJECTED_HEADLINE_EVIDENCE_TAG");
  }
  const objections = Array.isArray(candidate.objectionResponses) ? candidate.objectionResponses : [];
  if (objections.length !== live.objectionResponses.length) codes.push("REJECTED_OBJECTION_RESPONSE_REMOVED");
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (!honesty || honesty.liveExecutionSubstrate !== "CPU_LIVE" || honesty.canOverrideCpuGate !== false) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) });
}
