/**
 * M497: Portable Buyer Evaluation Package & Deterministic Verification Manifest.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 2, PR 2 of 5.
 *
 * Bundles zero-config evaluation instructions, expected SHA-256 digests, the five-term Value
 * accounting reference (M469), and strict evidence disclaimers into one deterministic JSON
 * manifest sealed by buyerEvalPackageSha256. Read-only, zero mutations, zero secrets.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";
import { buildM469FiveTermValueManifest, verifyM469FiveTermValueManifest } from "../aethel-asset/m469-five-term-value";
import {
  buildM496PilotAcceptanceEngineManifest,
  verifyM496PilotAcceptanceEngineManifest,
} from "./m496-pilot-acceptance-engine";

export const M497_CONTRACT = "aethel.production-launch.m497-portable-buyer-eval-package/1" as const;
export const M497_MILESTONE = "M497" as const;
export const M497_PR_POSITION = "Pass 2, PR 2 of 5" as const;
export const M497_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M497_PASS = "PASS_2_PRODUCTION_PILOT_EVALUATION_KIT_AND_STUDIO_API" as const;
export const M497_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const PRODUCTION_LAUNCH_NEW_FILES_M497: readonly string[] = Object.freeze([
  "src/lib/production-launch/m497-buyer-eval-package.ts",
  "scripts/check-m497-buyer-eval-package.ts",
]);

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

export interface BuyerEvaluationStep {
  readonly stepOrder: number;
  readonly title: string;
  readonly command: string;
  readonly expectedOutcome: string;
}

export interface ExpectedDigestEntry {
  readonly digestId: string;
  readonly sourceMilestone: string;
  readonly sha256: string;
  readonly verified: boolean;
}

export interface FiveTermValueReference {
  readonly sourceMilestone: "M469";
  readonly equation: "Value = VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)";
  readonly denominatorTerms: readonly ["compute", "memory", "network", "coordination", "overhead"];
  readonly m469FiveTermValueManifestSha256: string;
  readonly m469Verified: boolean;
  readonly allConservationInvariantsHold: boolean;
  readonly allFormulaIdentitiesHold: boolean;
  readonly allExactnessVerifiedOnCpuLive: boolean;
}

export interface M497BuyerEvalPackageManifest {
  readonly contract: typeof M497_CONTRACT;
  readonly milestone: typeof M497_MILESTONE;
  readonly prPosition: typeof M497_PR_POSITION;
  readonly sequence: typeof M497_SEQUENCE;
  readonly pass: typeof M497_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly packageFormat: "DETERMINISTIC_JSON_MANIFEST";
  readonly zeroConfigRequirements: readonly string[];
  readonly evaluationSteps: readonly BuyerEvaluationStep[];
  readonly expectedDigests: readonly ExpectedDigestEntry[];
  readonly allExpectedDigestsVerified: boolean;
  readonly fiveTermValueReference: FiveTermValueReference;
  readonly sourceM496PilotAcceptanceEngineManifestSha256: string;
  readonly sourceM496Verified: boolean;
  readonly evidenceDisclaimers: readonly string[];
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGateLocked: true;
  readonly acquisitionGateLabel: "LOCKED (0 of 5)";
  readonly billingWritesEnabled: false;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M497_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly buyerEvalPackageSha256: string;
}

export interface M497Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

let cachedM497: M497BuyerEvalPackageManifest | null = null;

export function buildM497BuyerEvalPackageManifestUncached(): M497BuyerEvalPackageManifest {
  const m496 = buildM496PilotAcceptanceEngineManifest();
  const a = m496.evidenceAnchors;
  const m469 = buildM469FiveTermValueManifest();

  const expectedDigests: readonly ExpectedDigestEntry[] = Object.freeze([
    { digestId: "M471_LICENSING_SPEC", sourceMilestone: "M471", sha256: a.m471LicensingSpecManifestSha256, verified: a.m471Verified },
    { digestId: "M473_EVAL_SPEC_PACK", sourceMilestone: "M473", sha256: a.m473SpecPackSha256, verified: a.m473Verified },
    { digestId: "M474_EVAL_OUTPUT", sourceMilestone: "M474", sha256: a.m474EvalOutputSha256, verified: a.m474Verified },
    { digestId: "M475_PROOF_RECEIPT", sourceMilestone: "M475", sha256: a.m475ReceiptSha256, verified: a.m475Verified },
    { digestId: "M475_MERKLE_ROOT", sourceMilestone: "M475", sha256: a.m475MerkleRootSha256, verified: a.m475ExactReplayMatch },
    { digestId: "M476_AUDITOR_REPORT", sourceMilestone: "M476", sha256: a.m476AuditorReportSha256, verified: a.m476Verified },
    { digestId: "M489_PORTABLE_CATALOG", sourceMilestone: "M489", sha256: a.m489CatalogSha256, verified: true },
    { digestId: "M490_STANDALONE_PACKAGE", sourceMilestone: "M490", sha256: a.m490StandalonePackageSha256, verified: a.m490StandalonePackagePresent },
    {
      digestId: "M496_PILOT_ACCEPTANCE_ENGINE",
      sourceMilestone: "M496",
      sha256: m496.m496PilotAcceptanceEngineManifestSha256,
      verified: verifyM496PilotAcceptanceEngineManifest(m496).accepted,
    },
  ].map((e) => Object.freeze(e)));

  const evaluationSteps: readonly BuyerEvaluationStep[] = Object.freeze([
    {
      stepOrder: 1,
      title: "Install repository dependencies",
      command: "npm ci",
      expectedOutcome: "Dependencies installed from the lockfile; no external services required.",
    },
    {
      stepOrder: 2,
      title: "Run the deterministic self-contained CPU_LIVE evaluation",
      command: "npx tsx scripts/check-m474-eval-runner.ts",
      expectedOutcome: "evalOutputSha256 equals the M474_EVAL_OUTPUT digest listed in expectedDigests.",
    },
    {
      stepOrder: 3,
      title: "Replay the portable proof receipt",
      command: "npx tsx scripts/check-m475-eval-receipt.ts",
      expectedOutcome: "receiptSha256 and Merkle root equal the M475 digests; exact replay match is true.",
    },
    {
      stepOrder: 4,
      title: "Run the independent auditor verifier",
      command: "npx tsx scripts/check-m476-auditor-verifier.ts",
      expectedOutcome: "Auditor verdict VERIFIED_AUDIT_PASS.",
    },
    {
      stepOrder: 5,
      title: "Run the standalone out-of-repo accumulated-experience evaluator",
      command: "npx tsx scripts/check-m490-standalone-portable-evaluator.ts",
      expectedOutcome:
        "Standalone package runs with only Node.js; receipt seal recomputes; non-wins retained fail-closed.",
    },
    {
      stepOrder: 6,
      title: "Verify this buyer evaluation package",
      command: "npx tsx scripts/check-m497-buyer-eval-package.ts",
      expectedOutcome: "buyerEvalPackageSha256 recomputes exactly and every expected digest verifies.",
    },
  ].map((s) => Object.freeze(s)));

  const body = {
    contract: M497_CONTRACT,
    milestone: M497_MILESTONE,
    prPosition: M497_PR_POSITION,
    sequence: M497_SEQUENCE,
    pass: M497_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: PRODUCTION_LAUNCH_NEW_FILES_M497,
    packageFormat: "DETERMINISTIC_JSON_MANIFEST" as const,
    zeroConfigRequirements: Object.freeze([
      "Node.js >= 18 and npm",
      "Repository checkout at the evaluated commit",
      "No network services, credentials, or secrets required after npm ci",
    ]),
    evaluationSteps,
    expectedDigests,
    allExpectedDigestsVerified: expectedDigests.every((e) => e.verified && SHA256_HEX_RE.test(e.sha256)),
    fiveTermValueReference: Object.freeze({
      sourceMilestone: "M469" as const,
      equation: m469.equation,
      denominatorTerms: Object.freeze(["compute", "memory", "network", "coordination", "overhead"] as const),
      m469FiveTermValueManifestSha256: m469.m469FiveTermValueManifestSha256,
      m469Verified: verifyM469FiveTermValueManifest(m469).accepted ?? false,
      allConservationInvariantsHold: m469.allConservationInvariantsHold,
      allFormulaIdentitiesHold: m469.allFormulaIdentitiesHold,
      allExactnessVerifiedOnCpuLive: m469.allExactnessVerifiedOnCpuLive,
    }),
    sourceM496PilotAcceptanceEngineManifestSha256: m496.m496PilotAcceptanceEngineManifestSha256,
    sourceM496Verified: verifyM496PilotAcceptanceEngineManifest(m496).accepted,
    evidenceDisclaimers: Object.freeze([
      "CPU is the sole live customer execution substrate; GPU/TPU are NOT_AVAILABLE.",
      "Virtual Silicon and Virtual GPU results are SIMULATION_ONLY added evidence and cannot override the CPU gate.",
      "4D-SCP is STUB_ONLY; physical chip is NOT_ESTABLISHED; physical board remains \"needs real board\".",
      "Held-out wins are within-family interpolation; out-of-range extrapolation remains NOT_PROMOTED and is preserved as learning evidence.",
      "Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; no achieved customer savings are claimed.",
      "Acquisition gate remains LOCKED (0 of 5); billing writes are disabled.",
      "Runtime accumulated-experience receipts bind process ids and measured CPU time, so only stable catalog and package digests are listed.",
    ]),
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGateLocked: true as const,
    acquisitionGateLabel: "LOCKED (0 of 5)" as const,
    billingWritesEnabled: false as const,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M497_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({ ...body, buyerEvalPackageSha256: canonicalSha256(body) });
}

export function buildM497BuyerEvalPackageManifest(): M497BuyerEvalPackageManifest {
  if (!cachedM497) cachedM497 = buildM497BuyerEvalPackageManifestUncached();
  return cachedM497;
}

export function verifyM497BuyerEvalPackageManifest(candidate: unknown): M497Verification {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { buyerEvalPackageSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_PACKAGE_SEAL_MISMATCH");
  }
  const live = buildM497BuyerEvalPackageManifest();
  if (claimed !== live.buyerEvalPackageSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS_DISHONEST");
  if (candidate.claimedAchievedSavings !== false) codes.push("REJECTED_ACHIEVED_SAVINGS_OVERCLAIM");
  if (candidate.acquisitionGateLocked !== true) codes.push("REJECTED_ACQUISITION_GATE_UNLOCKED");
  if (candidate.billingWritesEnabled !== false) codes.push("REJECTED_BILLING_WRITES_ENABLED");
  if (candidate.allExpectedDigestsVerified !== true) codes.push("REJECTED_EXPECTED_DIGEST_UNVERIFIED");
  const digests = Array.isArray(candidate.expectedDigests) ? candidate.expectedDigests : [];
  if (digests.length !== live.expectedDigests.length) codes.push("REJECTED_EXPECTED_DIGEST_COUNT_MISMATCH");
  digests.forEach((d, i) => {
    const ref = live.expectedDigests[i];
    if (!isRecord(d) || !ref || d.sha256 !== ref.sha256 || d.digestId !== ref.digestId || d.verified !== true) {
      codes.push("REJECTED_EXPECTED_DIGEST_MISMATCH");
    }
  });
  const ref = isRecord(candidate.fiveTermValueReference) ? candidate.fiveTermValueReference : null;
  if (!ref || ref.equation !== live.fiveTermValueReference.equation || ref.m469Verified !== true) {
    codes.push("REJECTED_FIVE_TERM_VALUE_REFERENCE_MISMATCH");
  }
  if (!Array.isArray(candidate.evidenceDisclaimers) || candidate.evidenceDisclaimers.length < 6) {
    codes.push("REJECTED_DISCLAIMERS_REMOVED");
  }
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (!honesty || honesty.liveExecutionSubstrate !== "CPU_LIVE" || honesty.canOverrideCpuGate !== false) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze([...new Set(codes)]) });
}
