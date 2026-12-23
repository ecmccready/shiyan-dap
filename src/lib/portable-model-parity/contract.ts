/**
 * M223 - Portable Grok/Hy4 Drop-In Namer Parity & Fail-Closed Calibration Harness
 * Contract: aethel.portable-model-parity/1
 *
 * Runs paired portable namer executions across the M218 drop-in model family
 * (grok_bot, grok_fast, hy4_deep) on CPU_LIVE and verifies:
 *   - identical canonical portableModelRefDigest across every namer
 *     (providerVendorLockIn: false, dropInPortabilityVerified: true)
 *   - identical M172 bit-exact parity (100% pass rate on every namer) and
 *     gateNonOverrideInvariant: true
 *   - calibration error consistency under a fail-closed drift threshold
 *     (409 CALIBRATION_DRIFT_REJECTED on injected spread or expected-digest mismatch)
 *   - deterministic parityMatrixDigest sealed inside an HMAC-SHA256
 *     PortableModelParityCertificate, persisted to M202 SQL for cold-restart lineage.
 *
 * "ANT and portable namers inform A; they never override M172 bit-exact parity
 * or fail-closed acceptance gates."
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound,
 * or Hugging Face write mutations.
 */
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_PORTABLE_NAMER,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  round6,
  timingSafeHexEqual,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type PortableGrokHy4AntCertificate,
  type PortableModelNamer,
  type RecursiveSelfVirtualSiliconAnnex,
} from "../portable-grok-hy4-ant/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  ANT_GATE_NON_OVERRIDE_INVARIANT,
  ANT_SCOPE_TAG,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_PORTABLE_NAMER,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PORTABLE_GROK_HY4_ANT_CONTRACT,
  PORTABLE_MODEL_FAMILY,
  PORTABLE_NAMER_CONVENTION,
  RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT,
  VALID_DESIGN_LICENSES,
  buildPortableModelProfile,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  round6,
  timingSafeHexEqual,
};
export type {
  CpuFamilyId,
  FlywheelDesignLicenseId,
  PortableGrokHy4AntCertificate,
  PortableModelNamer,
  RecursiveSelfVirtualSiliconAnnex,
};

export const PORTABLE_MODEL_PARITY_CONTRACT = "aethel.portable-model-parity/1" as const;

export const PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA =
  "aethel.portable-model-parity.certificate/1" as const;

export const PORTABLE_MODEL_PARITY_MATRIX_SCHEMA =
  "aethel.portable-model-parity.matrix/1" as const;

export const PARITY_LINEAGE_GENESIS_DIGEST = "0".repeat(64);

/** Paired drop-in namer order used by default. */
export const PARITY_DEFAULT_NAMERS: readonly PortableModelNamer[] = Object.freeze([
  "grok_bot",
  "grok_fast",
  "hy4_deep",
] as const);

export const PARITY_GATE_NON_OVERRIDE_INVARIANT =
  "ANT and portable namers inform A; they never override M172 bit-exact parity or fail-closed acceptance gates" as const;

export const PARITY_SCOPE_TAG =
  "DROP_IN_NAMER_PARITY_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" as const;

/** Default fail-closed calibration drift threshold (absolute spread of final mean calibration error). */
/**
 * Default fail-closed ceiling on the absolute spread of per-namer final mean
 * calibration error. Calibration error is derived from real host CPU_LIVE
 * timings, so paired runs carry host measurement variance; callers may tighten
 * this via maxCalibrationSpread. Injected simulatedCalibrationSpread is added
 * to the observed spread before the comparison.
 */
export const DEFAULT_MAX_CALIBRATION_SPREAD = 10 as const;

export interface NamerParityRow {
  readonly namer: PortableModelNamer;
  readonly selectedNamer: PortableModelNamer;
  readonly portableModelRefDigest: string;
  readonly portableModelRefMatchesCanonical: boolean;
  readonly m218CertificateDigest: string;
  readonly m218CertificateValid: boolean;
  readonly m218RunSeq: number;
  readonly recursiveSelfRootDigest: string;
  readonly archiveRootDigest: string;
  readonly antGraphDigest: string;
  readonly substrate: "CPU_LIVE";
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly m172BitExactParityPassRate: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly gateNonOverrideInvariant: boolean;
  readonly finalMeanCalibrationError: number;
  readonly coldStartMeanCalibrationError: number;
  readonly calibrationTrajectoryStatus: string;
  readonly intSortFinalMedianNetImprovementRatio: number | null;
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly m218Certificate: PortableGrokHy4AntCertificate;
}

export interface PortableModelParityMatrixSealFields {
  readonly schema: typeof PORTABLE_MODEL_PARITY_MATRIX_SCHEMA;
  readonly canonicalPortableModelRefDigest: string;
  readonly namers: readonly PortableModelNamer[];
  readonly rows: readonly NamerParityRowSealFields[];
}

export interface NamerParityRowSealFields {
  readonly namer: PortableModelNamer;
  readonly selectedNamer: PortableModelNamer;
  readonly portableModelRefDigest: string;
  readonly m218CertificateDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly antGraphDigest: string;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly m172BitExactParityPassRate: number;
  readonly allBitExactParity: boolean;
  readonly gateNonOverrideInvariant: boolean;
  readonly finalMeanCalibrationError: number;
  readonly intSortFinalMedianNetImprovementRatio: number | null;
}

export interface PortableModelParityMatrix extends PortableModelParityMatrixSealFields {
  readonly parityMatrixDigest: string;
}

export interface PortableModelParityVerdict {
  readonly namerCount: number;
  readonly identicalPortableModelRefDigest: boolean;
  readonly providerVendorLockIn: false;
  readonly dropInPortabilityVerified: boolean;
  readonly allNamerCertificatesValid: boolean;
  readonly allBitExactParityAcrossNamers: boolean;
  readonly minM172BitExactParityPassRate: number;
  readonly identicalM172ParityAcrossNamers: boolean;
  readonly gateNonOverrideInvariant: boolean;
  readonly gateNonOverrideStatement: typeof PARITY_GATE_NON_OVERRIDE_INVARIANT;
  readonly scopeTag: typeof PARITY_SCOPE_TAG;
  readonly verifiedIntSortNetImprovementAcrossNamers: boolean;
  readonly minIntSortNetImprovementRatio: number | null;
}

export interface CalibrationConsistency {
  readonly perNamerFinalMeanCalibrationError: readonly { readonly namer: PortableModelNamer; readonly error: number }[];
  readonly observedCalibrationSpread: number;
  readonly simulatedCalibrationSpread: number;
  readonly effectiveCalibrationSpread: number;
  readonly maxCalibrationSpread: number;
  readonly withinThreshold: boolean;
  readonly expectedPortableModelRefDigest: string | null;
  readonly expectedDigestMatchesCanonical: boolean;
  readonly failClosed: true;
  readonly rejectionCode: "CALIBRATION_DRIFT_REJECTED";
}

export interface ParityLineage {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly prevLineageDigest: string;
  readonly lineageDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
}

export interface ParityCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface PortableModelParityCertificatePayload {
  readonly schema: typeof PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA;
  readonly contract: typeof PORTABLE_MODEL_PARITY_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly issuedAt: string;
  readonly portableModelRefDigest: string;
  readonly namerRuns: readonly NamerParityRow[];
  readonly parityMatrix: PortableModelParityMatrix;
  readonly parityVerdict: PortableModelParityVerdict;
  readonly calibrationConsistency: CalibrationConsistency;
  readonly lineage: ParityLineage;
  readonly virtualSiliconAnnex: RecursiveSelfVirtualSiliconAnnex | null;
  readonly commercialSafety: ParityCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface PortableModelParityCertificate {
  readonly payload: PortableModelParityCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface PortableModelParityVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly portableModelRefMatch: boolean;
  readonly parityMatrixMatch: boolean;
  readonly namerCertificatesValid: boolean;
  readonly parityVerdictMatch: boolean;
  readonly calibrationConsistencyValid: boolean;
  readonly lineageMatch: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const PORTABLE_MODEL_PARITY_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "grok_bot, grok_fast and hy4_deep are drop-in namers of y inside Control A; parity is verified against one canonical portable model reference and never changes the M172 bit-exact oracle.",
  "ANT and portable namers inform A; they never override M172 bit-exact parity or fail-closed acceptance gates.",
  "Calibration drift beyond the configured spread threshold, or an expected portable model reference digest mismatch, is rejected fail-closed (409 CALIBRATION_DRIFT_REJECTED).",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only through M218/M214; zero writes to the Hub are performed.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function namerParityRowSealFields(r: NamerParityRow): NamerParityRowSealFields {
  return {
    namer: r.namer,
    selectedNamer: r.selectedNamer,
    portableModelRefDigest: r.portableModelRefDigest,
    m218CertificateDigest: r.m218CertificateDigest,
    recursiveSelfRootDigest: r.recursiveSelfRootDigest,
    antGraphDigest: r.antGraphDigest,
    totalPairedTrials: r.totalPairedTrials,
    totalTrialsPassingParity: r.totalTrialsPassingParity,
    m172BitExactParityPassRate: r.m172BitExactParityPassRate,
    allBitExactParity: r.allBitExactParity,
    gateNonOverrideInvariant: r.gateNonOverrideInvariant,
    finalMeanCalibrationError: r.finalMeanCalibrationError,
    intSortFinalMedianNetImprovementRatio: r.intSortFinalMedianNetImprovementRatio,
  };
}

export function parityMatrixSealFields(
  m: PortableModelParityMatrixSealFields
): PortableModelParityMatrixSealFields {
  return {
    schema: m.schema,
    canonicalPortableModelRefDigest: m.canonicalPortableModelRefDigest,
    namers: m.namers,
    rows: m.rows.map((r) => ({
      namer: r.namer,
      selectedNamer: r.selectedNamer,
      portableModelRefDigest: r.portableModelRefDigest,
      m218CertificateDigest: r.m218CertificateDigest,
      recursiveSelfRootDigest: r.recursiveSelfRootDigest,
      antGraphDigest: r.antGraphDigest,
      totalPairedTrials: r.totalPairedTrials,
      totalTrialsPassingParity: r.totalTrialsPassingParity,
      m172BitExactParityPassRate: r.m172BitExactParityPassRate,
      allBitExactParity: r.allBitExactParity,
      gateNonOverrideInvariant: r.gateNonOverrideInvariant,
      finalMeanCalibrationError: r.finalMeanCalibrationError,
      intSortFinalMedianNetImprovementRatio: r.intSortFinalMedianNetImprovementRatio,
    })),
  };
}

export function canonicalPortableModelRefDigest(): string {
  return buildPortableModelProfile().portableModelRefDigest;
}
