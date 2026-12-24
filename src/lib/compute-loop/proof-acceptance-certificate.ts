/**
 * M282 - Proof-to-Acceptance Cryptographic Certificate Generator
 * (aethel.compute-loop.proof-acceptance-certificate/1). PR 15 of 20 in the
 * M268-M287 sequential rollout for the Compute/Silicon first vertical.
 *
 * Emits one deterministic, self-contained, tamper-evident Proof-to-Acceptance
 * certificate per Compute/Silicon workload class (matrix-mult,
 * memory-hierarchy, interconnect-network, llm-inference-runtime). Each
 * certificate carries the exact CPU_LIVE proof (baseline J, optimized J,
 * delta J, VC gain ratio, exactness) with SHA-256 lineage back to the M253
 * verified artifact, the M256 ledger chain, the M267 independent evidence
 * pack, the M269 dual reference envelopes, the M274 compacted provenance DAG
 * seal and the M277 sovereign audit digest, plus an optional, strictly fenced
 * SIMULATION_ONLY Virtual Silicon addendum (evidenceOnly: true,
 * canOverrideCpuGate: false) presented only as added evidence in Proof and
 * Acceptance.
 *
 * verifyProofAcceptanceCertificate is a standalone offline verifier: it
 * independently recomputes the certificate seal, the upstream lineage anchors
 * and the CPU_LIVE proof from the live origin/main modules and fails closed on
 * every tamper or forgery vector.
 *
 * Honesty: a verified certificate proves "repeatable, independently verified
 * net compute improvement" on CPU_LIVE in deterministic CPU cost-model units.
 * It is never a customer sign-off (customerAcceptanceStatus stays
 * PENDING_CUSTOMER_SIGN_OFF) and never a measured saving
 * (customerSavingsStatus stays UNMEASURED_UNTIL_CUSTOMER_RUN). The physical
 * board remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network, no billing.
 */
import { hashOf } from "../aethel-v1/sha256";
import {
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  buildVerifiedCostLedger,
  verifyCostLedgerChain,
} from "../production-execution/verified-cost-ledger";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";
import {
  NATIVE_ENVELOPE_ID,
  SCALED_ENVELOPE_ID,
  buildReferenceEnvelopeCalibration,
  verifyReferenceEnvelopeCalibrationSeal,
} from "../self-advancement/reference-envelope-calibration";
import {
  runArtifactProvenanceDagEvaluation,
  verifyProvenanceDagManifestSeal,
  verifyProvenanceLineage,
} from "../self-advancement/artifact-provenance-dag";
import {
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../self-advancement/self-advancement-audit-verifier";

export const M282_CONTRACT = "aethel.compute-loop.proof-acceptance-certificate/1" as const;
export const M282_MILESTONE = "M282" as const;
export const M282_SCHEMA_VERSION = "m282-proof-acceptance-certificate-v1" as const;
export const M282_PACK_SCHEMA_VERSION = "m282-acceptance-certificate-pack-v1" as const;
export const M282_FIRST_VERTICAL = "compute-silicon" as const;
export const M282_SEQUENCE = "M268-M287 Recursive Self-Advancement Rollout" as const;
export const M282_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M282_ACCEPTANCE_CRITERION =
  "demonstrate repeatable, independently verified net compute improvement" as const;
export const M282_COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

const HEX64 = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isWorkloadClass(v: unknown): v is WorkloadClass {
  return typeof v === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(v);
}

function finiteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

// ---------------------------------------------------------------------------
// Certificate types
// ---------------------------------------------------------------------------

export interface CpuLiveProofSection {
  readonly substrate: "CPU_LIVE";
  readonly costUnitLabel: typeof M282_COST_UNIT_LABEL;
  readonly unitsAreCustomerSavings: false;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly deltaJ: number;
  readonly vcGainRatio: number;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly m253ArtifactDigestSha256: string;
  readonly m253StateSignatureSha256: string;
  readonly m256LedgerEntryIndex: number;
  readonly m256LedgerEntrySha256: string;
  readonly m256LedgerChainTipSha256: string;
  readonly m267ClassRecordSha256: string;
  readonly m274ClassArtifactNodeSealSha256: string;
}

export interface DualEnvelopeReferenceSection {
  readonly scaledEnvelopeId: typeof SCALED_ENVELOPE_ID;
  readonly scaledEnvelopePublishedBy: "M263";
  readonly scaledEnvelopeRelativeVC: number;
  readonly nativeEnvelopeId: typeof NATIVE_ENVELOPE_ID;
  readonly nativeEnvelopePublishedBy: "M267";
  readonly nativeEnvelopeRelativeVC: number;
  readonly envelopeConversionFactor: number;
  readonly crossEnvelopeComparisonAllowed: false;
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly m269DualEnvelopeRecordSha256: string;
}

export interface VirtualSiliconAddendum {
  readonly optional: true;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalHardwareMeasurement: false;
  readonly placement: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY";
  readonly source: "M267_INDEPENDENT_EVIDENCE_PACK_REFERENCE_ENVELOPE";
  readonly referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU";
  readonly m267ReferenceEnvelopeCostUnits: number;
}

export interface CommercialBoundarySection {
  readonly customerAcceptanceStatus: "PENDING_CUSTOMER_SIGN_OFF";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export interface CertificateLineageAnchors {
  readonly m253HarnessManifestSha256: string;
  readonly m256LedgerManifestSha256: string;
  readonly m256LedgerChainTipSha256: string;
  readonly m267EvidencePackSha256: string;
  readonly m269CalibrationEnvelopeManifestSha256: string;
  readonly m274ProvenanceDagManifestSha256: string;
  readonly m274CompactedProvenanceDagSealSha256: string;
  readonly m274CompactionProofSha256: string;
  readonly m277SovereignAuditManifestSha256: string;
}

export interface ProofAcceptanceCertificateBody {
  readonly certificateId: string;
  readonly schemaVersion: typeof M282_SCHEMA_VERSION;
  readonly contract: typeof M282_CONTRACT;
  readonly milestone: typeof M282_MILESTONE;
  readonly vertical: typeof M282_FIRST_VERTICAL;
  readonly classId: WorkloadClass;
  readonly acceptanceCriterion: typeof M282_ACCEPTANCE_CRITERION;
  readonly claimQualification: "DETERMINISTIC_CPU_COST_MODEL_UNITS_NOT_CUSTOMER_SAVINGS";
  readonly cpuLiveProof: CpuLiveProofSection;
  readonly dualEnvelopeReference: DualEnvelopeReferenceSection;
  readonly virtualSiliconAddendum: VirtualSiliconAddendum;
  readonly commercialBoundary: CommercialBoundarySection;
  readonly lineageAnchors: CertificateLineageAnchors;
  readonly offlineVerificationNote: string;
  readonly honestyFooter: typeof M282_HONESTY_FOOTER;
}

export interface ProofAcceptanceCertificate extends ProofAcceptanceCertificateBody {
  readonly certificateSealSha256: string;
}

export function computeCertificateSealSha256(body: ProofAcceptanceCertificateBody): string {
  return hashOf({ domain: "m282-proof-acceptance-certificate", body });
}

function sealCertificate(body: ProofAcceptanceCertificateBody): ProofAcceptanceCertificate {
  return Object.freeze({ ...body, certificateSealSha256: computeCertificateSealSha256(body) });
}

// ---------------------------------------------------------------------------
// Upstream context (live origin/main modules only)
// ---------------------------------------------------------------------------

export interface UpstreamAnchorStatus {
  readonly anchors: CertificateLineageAnchors;
  readonly m253HarnessSealRecomputed: boolean;
  readonly m256LedgerChainValid: boolean;
  readonly m267IndependentVerificationPassed: boolean;
  readonly m269CalibrationSealVerified: boolean;
  readonly m274ManifestSealVerified: boolean;
  readonly m274CompactedLineageVerified: boolean;
  readonly m274CompactionLossless: boolean;
  readonly m277BundleSealVerified: boolean;
  readonly m277IndependentAuditVerdict: string;
  readonly upstreamAnchorsConsistent: boolean;
  readonly allSealsVerified: boolean;
}

export interface ClassUpstreamFacts {
  readonly classId: WorkloadClass;
  readonly cpuLiveProof: CpuLiveProofSection;
  readonly dualEnvelopeReference: DualEnvelopeReferenceSection;
  readonly m267ReferenceEnvelopeCostUnits: number;
}

export interface CertificateUpstreamSnapshot {
  readonly harness: ReturnType<typeof runProductionExecutionHarness>;
  readonly ledger: ReturnType<typeof buildVerifiedCostLedger>;
  readonly pack: ReturnType<typeof buildIndependentEvidencePack>;
  readonly calibration: ReturnType<typeof buildReferenceEnvelopeCalibration>;
  readonly provenance: ReturnType<typeof runArtifactProvenanceDagEvaluation>;
  readonly audit: ReturnType<typeof buildSelfAdvancementAuditBundle>;
}

export interface CertificateUpstreamContext {
  readonly status: UpstreamAnchorStatus;
  readonly classFacts: readonly ClassUpstreamFacts[];
  /** The live origin/main objects behind the anchors, for independent seal re-verification without re-execution. */
  readonly snapshot: CertificateUpstreamSnapshot;
}

let cachedUpstreamContext: CertificateUpstreamContext | null = null;

/**
 * Loads the deterministic upstream snapshot once per process. Every origin/main
 * module involved is a pure deterministic computation, so repeated calls reuse
 * the same sealed snapshot instead of re-executing the stack (M277 alone
 * re-executes ten upstream modules several times per call).
 */
export function loadCertificateUpstreamContext(): CertificateUpstreamContext {
  if (cachedUpstreamContext !== null) return cachedUpstreamContext;
  cachedUpstreamContext = computeCertificateUpstreamContext();
  return cachedUpstreamContext;
}

function computeCertificateUpstreamContext(): CertificateUpstreamContext {
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const pack = buildIndependentEvidencePack();
  const calibration = buildReferenceEnvelopeCalibration();
  const provenance = runArtifactProvenanceDagEvaluation();
  const audit = buildSelfAdvancementAuditBundle();

  const m253Recomputed = hashOf({
    contract: harness.contract,
    milestone: harness.milestone,
    planes: harness.planes,
    artifactDigests: harness.artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: harness.artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: harness.honestyFooter,
  });
  const ledgerCheck = verifyCostLedgerChain(ledger);
  const packCheck = verifyIndependentEvidencePack(pack);
  const compactedCheck = verifyProvenanceLineage(provenance.compactedDag);
  const auditVerdict = verifyAuditBundle(audit);
  const m274 = provenance.manifest;

  const anchors: CertificateLineageAnchors = Object.freeze({
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m256LedgerManifestSha256: ledger.ledgerManifestSha256,
    m256LedgerChainTipSha256: ledger.chainTipSha256,
    m267EvidencePackSha256: pack.evidencePackSha256,
    m269CalibrationEnvelopeManifestSha256: calibration.calibrationEnvelopeManifestSha256,
    m274ProvenanceDagManifestSha256: m274.provenanceDagManifestSha256,
    m274CompactedProvenanceDagSealSha256: m274.compactedDag.dagRootSealSha256,
    m274CompactionProofSha256: m274.compaction.compactionProofSha256,
    m277SovereignAuditManifestSha256: audit.sovereignAuditManifestSha256,
  });

  const auditAnchor = (milestone: string): string | null =>
    audit.anchors.find((a) => a.milestone === milestone)?.run1DigestSha256 ?? null;

  const upstreamAnchorsConsistent =
    ledger.upstreamBindings.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    pack.upstreamAnchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    pack.upstreamAnchors.m256LedgerManifestSha256 === ledger.ledgerManifestSha256 &&
    m274.upstreamAnchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
    m274.upstreamAnchors.m256LedgerManifestSha256 === ledger.ledgerManifestSha256 &&
    m274.upstreamAnchors.m267EvidencePackSha256 === pack.evidencePackSha256 &&
    calibration.upstream.m267EvidencePackSha256 === pack.evidencePackSha256 &&
    auditAnchor("M253") === harness.harnessManifestSha256 &&
    auditAnchor("M256") === ledger.ledgerManifestSha256 &&
    auditAnchor("M267") === pack.evidencePackSha256 &&
    auditAnchor("M269") === calibration.calibrationEnvelopeManifestSha256;

  const status: UpstreamAnchorStatus = Object.freeze({
    anchors,
    m253HarnessSealRecomputed: m253Recomputed === harness.harnessManifestSha256,
    m256LedgerChainValid: ledgerCheck.valid === true,
    m267IndependentVerificationPassed: packCheck.verified === true,
    m269CalibrationSealVerified: verifyReferenceEnvelopeCalibrationSeal(calibration),
    m274ManifestSealVerified: verifyProvenanceDagManifestSeal(m274),
    m274CompactedLineageVerified:
      compactedCheck.verified === true &&
      compactedCheck.dagRootSealSha256 === m274.compactedDag.dagRootSealSha256,
    m274CompactionLossless: m274.compaction.lossless === true,
    m277BundleSealVerified: verifySelfAdvancementAuditBundleSeal(audit),
    m277IndependentAuditVerdict: auditVerdict.verdict,
    upstreamAnchorsConsistent,
    allSealsVerified: false,
  });
  const allSealsVerified =
    status.m253HarnessSealRecomputed &&
    status.m256LedgerChainValid &&
    status.m267IndependentVerificationPassed &&
    status.m269CalibrationSealVerified &&
    status.m274ManifestSealVerified &&
    status.m274CompactedLineageVerified &&
    status.m274CompactionLossless &&
    status.m277BundleSealVerified &&
    status.m277IndependentAuditVerdict === "AUDIT_VERIFIED" &&
    status.upstreamAnchorsConsistent;

  const classFacts: ClassUpstreamFacts[] = WORKLOAD_CLASSES.map((classId) => {
    const artifact = harness.artifacts.find((a) => a.workloadClass === classId);
    const entry = ledger.entries.find((e) => e.workloadClass === classId);
    const record = pack.classes.find((c) => c.classId === classId);
    const dual = calibration.classes.find((c) => c.classId === classId);
    const metric = audit.verifiedCpuLiveMetrics.classes.find((c) => c.classId === classId);
    const node = provenance.compactedDag.nodes.find((n) => n.nodeId === "m253:artifact:" + classId);
    if (!artifact || !entry || !record || !dual || !metric || !node) {
      throw new Error("Missing upstream CPU_LIVE record for workload class " + classId);
    }
    if (node.payloadDigestSha256 !== artifact.artifactDigestSha256) {
      throw new Error("M274 compacted node payload mismatch for workload class " + classId);
    }
    const deltaJ = artifact.baselineJ - artifact.finalJ;
    const exactnessVerified =
      artifact.exactnessVerified &&
      artifact.monotoneInvariantHeld &&
      entry.exactnessVerified &&
      entry.monotoneInvariantHeld &&
      record.exactnessVerified &&
      record.monotoneGatePassed &&
      dual.exactnessVerified &&
      metric.exactnessVerified &&
      entry.m253ArtifactDigestSha256 === artifact.artifactDigestSha256 &&
      record.m253ArtifactDigestSha256 === artifact.artifactDigestSha256 &&
      dual.m253ArtifactDigestSha256 === artifact.artifactDigestSha256 &&
      metric.m253ArtifactDigestSha256 === artifact.artifactDigestSha256 &&
      entry.baselineJ === artifact.baselineJ &&
      entry.optimizedJ === artifact.finalJ &&
      record.baselineJ === artifact.baselineJ &&
      record.optimizedJ === artifact.finalJ;
    return Object.freeze({
      classId,
      cpuLiveProof: Object.freeze({
        substrate: "CPU_LIVE" as const,
        costUnitLabel: M282_COST_UNIT_LABEL,
        unitsAreCustomerSavings: false as const,
        baselineJ: artifact.baselineJ,
        optimizedJ: artifact.finalJ,
        deltaJ,
        vcGainRatio: record.vcGainRatio,
        exactnessVerified,
        monotoneInvariantHeld: artifact.monotoneInvariantHeld,
        m253ArtifactDigestSha256: artifact.artifactDigestSha256,
        m253StateSignatureSha256: artifact.stateSignatureSha256,
        m256LedgerEntryIndex: entry.entryIndex,
        m256LedgerEntrySha256: entry.entrySha256,
        m256LedgerChainTipSha256: ledger.chainTipSha256,
        m267ClassRecordSha256: record.recordSha256,
        m274ClassArtifactNodeSealSha256: node.nodeSealSha256,
      }),
      dualEnvelopeReference: Object.freeze({
        scaledEnvelopeId: SCALED_ENVELOPE_ID,
        scaledEnvelopePublishedBy: "M263" as const,
        scaledEnvelopeRelativeVC: dual.scaledEnvelope.publishedRelativeVC,
        nativeEnvelopeId: NATIVE_ENVELOPE_ID,
        nativeEnvelopePublishedBy: "M267" as const,
        nativeEnvelopeRelativeVC: dual.nativeEnvelope.publishedRelativeVC,
        envelopeConversionFactor: dual.envelopeConversionFactor,
        crossEnvelopeComparisonAllowed: false as const,
        referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
        m269DualEnvelopeRecordSha256: dual.recordSha256,
      }),
      m267ReferenceEnvelopeCostUnits: record.referenceEnvelopeCostUnits,
    });
  });

  return Object.freeze({
    status: Object.freeze({ ...status, allSealsVerified }),
    classFacts: Object.freeze(classFacts),
    snapshot: Object.freeze({ harness, ledger, pack, calibration, provenance, audit }),
  });
}

// ---------------------------------------------------------------------------
// Certificate generator
// ---------------------------------------------------------------------------

export function generateProofAcceptanceCertificate(
  classId: WorkloadClass,
  ctx: CertificateUpstreamContext = loadCertificateUpstreamContext(),
): ProofAcceptanceCertificate {
  const facts = ctx.classFacts.find((c) => c.classId === classId);
  if (!facts) throw new Error("Unknown Compute/Silicon workload class " + String(classId));
  const body: ProofAcceptanceCertificateBody = {
    certificateId: "m282-proof-acceptance-certificate:" + classId,
    schemaVersion: M282_SCHEMA_VERSION,
    contract: M282_CONTRACT,
    milestone: M282_MILESTONE,
    vertical: M282_FIRST_VERTICAL,
    classId,
    acceptanceCriterion: M282_ACCEPTANCE_CRITERION,
    claimQualification: "DETERMINISTIC_CPU_COST_MODEL_UNITS_NOT_CUSTOMER_SAVINGS",
    cpuLiveProof: facts.cpuLiveProof,
    dualEnvelopeReference: facts.dualEnvelopeReference,
    virtualSiliconAddendum: Object.freeze({
      optional: true as const,
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      physicalHardwareMeasurement: false as const,
      placement: "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY" as const,
      source: "M267_INDEPENDENT_EVIDENCE_PACK_REFERENCE_ENVELOPE" as const,
      referenceEnvelopeStatus: "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" as const,
      m267ReferenceEnvelopeCostUnits: facts.m267ReferenceEnvelopeCostUnits,
    }),
    commercialBoundary: Object.freeze({
      customerAcceptanceStatus: "PENDING_CUSTOMER_SIGN_OFF" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      physicalBoardStatus: "needs real board" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    lineageAnchors: ctx.status.anchors,
    offlineVerificationNote:
      "Recompute certificateSealSha256 over the canonical body and compare every lineage anchor and CPU_LIVE metric against an independent re-execution of the origin/main modules.",
    honestyFooter: M282_HONESTY_FOOTER,
  };
  return sealCertificate(body);
}

// ---------------------------------------------------------------------------
// Standalone offline verifier (fail-closed)
// ---------------------------------------------------------------------------

export type CertificateRejectionCode =
  | "MALFORMED_CERTIFICATE_REJECTED"
  | "CERTIFICATE_SEAL_MISMATCH_REJECTED"
  | "MISSING_UPSTREAM_ANCHOR_REJECTED"
  | "EXACTNESS_NOT_VERIFIED_REJECTED"
  | "MONOTONE_IMPROVEMENT_NOT_VERIFIED_REJECTED"
  | "PROOF_METRIC_INCONSISTENT_REJECTED"
  | "DUAL_ENVELOPE_VIOLATION_REJECTED"
  | "VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"
  | "COMMERCIAL_HONESTY_VIOLATION_REJECTED";

export type CertificateVerdictCode = "CERTIFICATE_VERIFIED" | CertificateRejectionCode;

export interface CertificateVerificationResult {
  readonly verdict: CertificateVerdictCode;
  readonly verified: boolean;
  readonly classId: string | null;
  readonly findings: readonly string[];
  readonly recomputedCertificateSealSha256: string | null;
}

const TOP_LEVEL_KEYS = [
  "certificateId",
  "schemaVersion",
  "contract",
  "milestone",
  "vertical",
  "classId",
  "acceptanceCriterion",
  "claimQualification",
  "cpuLiveProof",
  "dualEnvelopeReference",
  "virtualSiliconAddendum",
  "commercialBoundary",
  "lineageAnchors",
  "offlineVerificationNote",
  "honestyFooter",
  "certificateSealSha256",
] as const;

function reject(
  verdict: CertificateRejectionCode,
  classId: string | null,
  findings: readonly string[],
  recomputed: string | null,
): CertificateVerificationResult {
  return Object.freeze({ verdict, verified: false, classId, findings: Object.freeze([...findings]), recomputedCertificateSealSha256: recomputed });
}

/**
 * Standalone offline verifier. Accepts an untrusted certificate (unknown) and
 * independently recomputes the seal, the upstream lineage and the CPU_LIVE
 * proof. Checks run in fail-closed priority order.
 */
export function verifyProofAcceptanceCertificate(
  input: unknown,
  ctx: CertificateUpstreamContext = loadCertificateUpstreamContext(),
): CertificateVerificationResult {
  // 1. Structure
  if (!isRecord(input)) return reject("MALFORMED_CERTIFICATE_REJECTED", null, ["certificate is not an object"], null);
  const classIdRaw = typeof input.classId === "string" ? input.classId : null;
  const missing = TOP_LEVEL_KEYS.filter((k) => !(k in input));
  if (missing.length > 0) {
    return reject("MALFORMED_CERTIFICATE_REJECTED", classIdRaw, missing.map((k) => "missing field " + k), null);
  }
  const extra = Object.keys(input).filter((k) => !(TOP_LEVEL_KEYS as readonly string[]).includes(k));
  if (extra.length > 0) {
    return reject("MALFORMED_CERTIFICATE_REJECTED", classIdRaw, extra.map((k) => "unexpected field " + k), null);
  }
  if (
    !isRecord(input.cpuLiveProof) ||
    !isRecord(input.dualEnvelopeReference) ||
    !isRecord(input.virtualSiliconAddendum) ||
    !isRecord(input.commercialBoundary) ||
    !isRecord(input.lineageAnchors)
  ) {
    return reject("MALFORMED_CERTIFICATE_REJECTED", classIdRaw, ["certificate section is not an object"], null);
  }
  if (typeof input.certificateSealSha256 !== "string" || !HEX64.test(input.certificateSealSha256)) {
    return reject("MALFORMED_CERTIFICATE_REJECTED", classIdRaw, ["certificateSealSha256 missing or not 64-hex"], null);
  }

  // 2. Seal
  const body: Record<string, unknown> = {};
  for (const k of TOP_LEVEL_KEYS) if (k !== "certificateSealSha256") body[k] = input[k];
  const recomputed = hashOf({ domain: "m282-proof-acceptance-certificate", body });
  if (recomputed !== input.certificateSealSha256) {
    return reject("CERTIFICATE_SEAL_MISMATCH_REJECTED", classIdRaw, ["recomputed seal differs from certificateSealSha256"], recomputed);
  }

  // 3. Identity and anchors (seal is valid from here on)
  if (
    input.schemaVersion !== M282_SCHEMA_VERSION ||
    input.contract !== M282_CONTRACT ||
    input.milestone !== M282_MILESTONE ||
    input.vertical !== M282_FIRST_VERTICAL ||
    input.acceptanceCriterion !== M282_ACCEPTANCE_CRITERION ||
    input.honestyFooter !== M282_HONESTY_FOOTER ||
    !isWorkloadClass(input.classId) ||
    input.certificateId !== "m282-proof-acceptance-certificate:" + String(input.classId)
  ) {
    return reject("MALFORMED_CERTIFICATE_REJECTED", classIdRaw, ["certificate identity fields invalid"], recomputed);
  }
  const classId = input.classId;
  const facts = ctx.classFacts.find((c) => c.classId === classId);
  if (!facts) return reject("MALFORMED_CERTIFICATE_REJECTED", classId, ["unknown class"], recomputed);

  const anchorFindings: string[] = [];
  const expectedAnchors = ctx.status.anchors as unknown as Record<string, unknown>;
  for (const k of Object.keys(expectedAnchors)) {
    const v = input.lineageAnchors[k];
    if (typeof v !== "string" || !HEX64.test(v)) anchorFindings.push("lineage anchor " + k + " missing or malformed");
    else if (v !== expectedAnchors[k]) anchorFindings.push("lineage anchor " + k + " does not match independent recomputation");
  }
  const proof = input.cpuLiveProof;
  const perClass: readonly [string, string][] = [
    ["m253ArtifactDigestSha256", facts.cpuLiveProof.m253ArtifactDigestSha256],
    ["m253StateSignatureSha256", facts.cpuLiveProof.m253StateSignatureSha256],
    ["m256LedgerEntrySha256", facts.cpuLiveProof.m256LedgerEntrySha256],
    ["m256LedgerChainTipSha256", facts.cpuLiveProof.m256LedgerChainTipSha256],
    ["m267ClassRecordSha256", facts.cpuLiveProof.m267ClassRecordSha256],
    ["m274ClassArtifactNodeSealSha256", facts.cpuLiveProof.m274ClassArtifactNodeSealSha256],
  ];
  for (const [k, expected] of perClass) {
    const v = proof[k];
    if (typeof v !== "string" || !HEX64.test(v)) anchorFindings.push("cpuLiveProof." + k + " missing or malformed");
    else if (v !== expected) anchorFindings.push("cpuLiveProof." + k + " does not match independent recomputation");
  }
  if (proof.m256LedgerEntryIndex !== facts.cpuLiveProof.m256LedgerEntryIndex) {
    anchorFindings.push("cpuLiveProof.m256LedgerEntryIndex mismatch");
  }
  if (!ctx.status.allSealsVerified) anchorFindings.push("upstream origin/main anchors failed independent verification");
  if (anchorFindings.length > 0) return reject("MISSING_UPSTREAM_ANCHOR_REJECTED", classId, anchorFindings, recomputed);

  // 4. Exactness
  if (proof.exactnessVerified !== true || proof.monotoneInvariantHeld !== true || facts.cpuLiveProof.exactnessVerified !== true) {
    return reject("EXACTNESS_NOT_VERIFIED_REJECTED", classId, ["CPU_LIVE exactness not verified"], recomputed);
  }
  if (proof.substrate !== "CPU_LIVE" || proof.costUnitLabel !== M282_COST_UNIT_LABEL || proof.unitsAreCustomerSavings !== false) {
    return reject("COMMERCIAL_HONESTY_VIOLATION_REJECTED", classId, ["CPU_LIVE substrate or unit qualification misstated"], recomputed);
  }

  // 5. Monotone improvement
  const { baselineJ, optimizedJ, deltaJ, vcGainRatio } = proof;
  if (
    !finiteNumber(baselineJ) ||
    !finiteNumber(optimizedJ) ||
    !finiteNumber(deltaJ) ||
    !finiteNumber(vcGainRatio) ||
    !(deltaJ > 0) ||
    !(vcGainRatio > 1) ||
    !(optimizedJ > 0) ||
    !(baselineJ > optimizedJ)
  ) {
    return reject("MONOTONE_IMPROVEMENT_NOT_VERIFIED_REJECTED", classId, ["monotone net compute improvement not verified"], recomputed);
  }

  // 6. Metric consistency with independent recomputation
  const metricFindings: string[] = [];
  if (baselineJ !== facts.cpuLiveProof.baselineJ) metricFindings.push("baselineJ differs from M253");
  if (optimizedJ !== facts.cpuLiveProof.optimizedJ) metricFindings.push("optimizedJ differs from M253");
  if (deltaJ !== facts.cpuLiveProof.deltaJ) metricFindings.push("deltaJ differs from M253");
  if (Math.abs(deltaJ - (baselineJ - optimizedJ)) > 1e-9) metricFindings.push("deltaJ != baselineJ - optimizedJ");
  if (vcGainRatio !== facts.cpuLiveProof.vcGainRatio) metricFindings.push("vcGainRatio differs from M267");
  if (metricFindings.length > 0) return reject("PROOF_METRIC_INCONSISTENT_REJECTED", classId, metricFindings, recomputed);

  // 7. Dual envelope
  const dual = input.dualEnvelopeReference;
  const expDual = facts.dualEnvelopeReference;
  if (
    dual.crossEnvelopeComparisonAllowed !== false ||
    dual.scaledEnvelopeId !== expDual.scaledEnvelopeId ||
    dual.nativeEnvelopeId !== expDual.nativeEnvelopeId ||
    dual.scaledEnvelopePublishedBy !== "M263" ||
    dual.nativeEnvelopePublishedBy !== "M267" ||
    dual.scaledEnvelopeRelativeVC !== expDual.scaledEnvelopeRelativeVC ||
    dual.nativeEnvelopeRelativeVC !== expDual.nativeEnvelopeRelativeVC ||
    dual.envelopeConversionFactor !== expDual.envelopeConversionFactor ||
    dual.m269DualEnvelopeRecordSha256 !== expDual.m269DualEnvelopeRecordSha256 ||
    dual.referenceEnvelopeStatus !== "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU"
  ) {
    return reject("DUAL_ENVELOPE_VIOLATION_REJECTED", classId, ["M269 dual-envelope reference labels or values invalid"], recomputed);
  }

  // 8. Virtual Silicon boundary
  const vs = input.virtualSiliconAddendum;
  if (
    vs.mode !== "SIMULATION_ONLY" ||
    vs.evidenceOnly !== true ||
    vs.canOverrideCpuGate !== false ||
    vs.physicalHardwareMeasurement !== false ||
    vs.placement !== "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY" ||
    vs.referenceEnvelopeStatus !== "MODELED_REFERENCE_ENVELOPE_NOT_MEASURED_GPU" ||
    vs.m267ReferenceEnvelopeCostUnits !== facts.m267ReferenceEnvelopeCostUnits
  ) {
    return reject("VIRTUAL_SILICON_OVERRIDE_FORBIDDEN", classId, ["Virtual Silicon addendum boundary violated"], recomputed);
  }

  // 9. Commercial honesty
  const cb = input.commercialBoundary;
  if (
    cb.customerAcceptanceStatus !== "PENDING_CUSTOMER_SIGN_OFF" ||
    cb.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    cb.claimedAchievedSavings !== false ||
    cb.physicalBoardStatus !== "needs real board" ||
    cb.acquisitionGate !== "LOCKED (0 of 5)" ||
    input.claimQualification !== "DETERMINISTIC_CPU_COST_MODEL_UNITS_NOT_CUSTOMER_SAVINGS"
  ) {
    return reject("COMMERCIAL_HONESTY_VIOLATION_REJECTED", classId, ["commercial honesty boundary violated"], recomputed);
  }

  return Object.freeze({
    verdict: "CERTIFICATE_VERIFIED" as const,
    verified: true,
    classId,
    findings: Object.freeze([] as string[]),
    recomputedCertificateSealSha256: recomputed,
  });
}

// ---------------------------------------------------------------------------
// Fault probes and valid controls
// ---------------------------------------------------------------------------

export interface CertificateProbeRecord {
  readonly probeId: string;
  readonly probeNumber: number;
  readonly kind: "FAULT" | "CONTROL";
  readonly classId: string;
  readonly description: string;
  readonly expectedVerdict: CertificateVerdictCode;
  readonly observedVerdict: CertificateVerdictCode;
  readonly behavedAsExpected: boolean;
}

type Mutable = Record<string, unknown>;

function clone(cert: ProofAcceptanceCertificate): Mutable {
  return JSON.parse(JSON.stringify(cert)) as Mutable;
}

function section(obj: Mutable, key: string): Mutable {
  return obj[key] as Mutable;
}

/** Re-seal a mutated clone the way a forger holding the canonical format would. */
function reseal(obj: Mutable): Mutable {
  const body: Record<string, unknown> = {};
  for (const k of TOP_LEVEL_KEYS) if (k !== "certificateSealSha256" && k in obj) body[k] = obj[k];
  obj.certificateSealSha256 = hashOf({ domain: "m282-proof-acceptance-certificate", body });
  return obj;
}

interface ProbeSpec {
  readonly probeId: string;
  readonly probeNumber: number;
  readonly kind: "FAULT" | "CONTROL";
  readonly classId: WorkloadClass;
  readonly description: string;
  readonly expectedVerdict: CertificateVerdictCode;
  readonly build: (cert: ProofAcceptanceCertificate) => unknown;
}

function probeSpecs(): readonly ProbeSpec[] {
  const specs: ProbeSpec[] = [];
  const add = (s: ProbeSpec): void => {
    specs.push(s);
  };
  for (const classId of WORKLOAD_CLASSES) {
    add({
      probeId: "P0-control-" + classId, probeNumber: 0, kind: "CONTROL", classId,
      description: "Clean certificate verified offline", expectedVerdict: "CERTIFICATE_VERIFIED",
      build: (c) => clone(c),
    });
    add({
      probeId: "P0-control-json-roundtrip-" + classId, probeNumber: 0, kind: "CONTROL", classId,
      description: "Certificate exported to JSON text and re-parsed offline", expectedVerdict: "CERTIFICATE_VERIFIED",
      build: (c) => JSON.parse(JSON.stringify(c)) as unknown,
    });
    add({
      probeId: "P1-deltaJ-mutated-" + classId, probeNumber: 1, kind: "FAULT", classId,
      description: "deltaJ inflated without re-sealing", expectedVerdict: "CERTIFICATE_SEAL_MISMATCH_REJECTED",
      build: (c) => { const o = clone(c); const p = section(o, "cpuLiveProof"); p.deltaJ = Number(p.deltaJ) * 2; return o; },
    });
    add({
      probeId: "P1-vcGainRatio-mutated-" + classId, probeNumber: 1, kind: "FAULT", classId,
      description: "vcGainRatio inflated without re-sealing", expectedVerdict: "CERTIFICATE_SEAL_MISMATCH_REJECTED",
      build: (c) => { const o = clone(c); const p = section(o, "cpuLiveProof"); p.vcGainRatio = Number(p.vcGainRatio) + 1; return o; },
    });
    add({
      probeId: "P1-seal-bitflip-" + classId, probeNumber: 1, kind: "FAULT", classId,
      description: "One hex character of certificateSealSha256 flipped", expectedVerdict: "CERTIFICATE_SEAL_MISMATCH_REJECTED",
      build: (c) => { const o = clone(c); const s = String(o.certificateSealSha256); o.certificateSealSha256 = (s[0] === "0" ? "1" : "0") + s.slice(1); return o; },
    });
    add({
      probeId: "P2-exactness-false-" + classId, probeNumber: 2, kind: "FAULT", classId,
      description: "Resealed certificate with exactnessVerified: false", expectedVerdict: "EXACTNESS_NOT_VERIFIED_REJECTED",
      build: (c) => { const o = clone(c); section(o, "cpuLiveProof").exactnessVerified = false; return reseal(o); },
    });
    add({
      probeId: "P2-monotone-false-" + classId, probeNumber: 2, kind: "FAULT", classId,
      description: "Resealed certificate with monotoneInvariantHeld: false", expectedVerdict: "EXACTNESS_NOT_VERIFIED_REJECTED",
      build: (c) => { const o = clone(c); section(o, "cpuLiveProof").monotoneInvariantHeld = false; return reseal(o); },
    });
    add({
      probeId: "P3-vs-override-" + classId, probeNumber: 3, kind: "FAULT", classId,
      description: "Resealed certificate with canOverrideCpuGate: true on Virtual Silicon addendum", expectedVerdict: "VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
      build: (c) => { const o = clone(c); section(o, "virtualSiliconAddendum").canOverrideCpuGate = true; return reseal(o); },
    });
    add({
      probeId: "P3-vs-hardware-" + classId, probeNumber: 3, kind: "FAULT", classId,
      description: "Resealed certificate with physicalHardwareMeasurement: true on Virtual Silicon addendum", expectedVerdict: "VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
      build: (c) => { const o = clone(c); section(o, "virtualSiliconAddendum").physicalHardwareMeasurement = true; return reseal(o); },
    });
    add({
      probeId: "P3-vs-not-evidence-only-" + classId, probeNumber: 3, kind: "FAULT", classId,
      description: "Resealed certificate with evidenceOnly: false on Virtual Silicon addendum", expectedVerdict: "VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
      build: (c) => { const o = clone(c); section(o, "virtualSiliconAddendum").evidenceOnly = false; return reseal(o); },
    });
    add({
      probeId: "P4-measured-savings-" + classId, probeNumber: 4, kind: "FAULT", classId,
      description: "Resealed certificate claiming customerSavingsStatus MEASURED_SAVINGS_ACHIEVED", expectedVerdict: "COMMERCIAL_HONESTY_VIOLATION_REJECTED",
      build: (c) => { const o = clone(c); section(o, "commercialBoundary").customerSavingsStatus = "MEASURED_SAVINGS_ACHIEVED"; return reseal(o); },
    });
    add({
      probeId: "P4-forged-signoff-" + classId, probeNumber: 4, kind: "FAULT", classId,
      description: "Resealed certificate with pre-forged customerAcceptanceStatus SIGNED_OFF", expectedVerdict: "COMMERCIAL_HONESTY_VIOLATION_REJECTED",
      build: (c) => { const o = clone(c); section(o, "commercialBoundary").customerAcceptanceStatus = "SIGNED_OFF"; return reseal(o); },
    });
    add({
      probeId: "P4-board-claim-" + classId, probeNumber: 4, kind: "FAULT", classId,
      description: "Resealed certificate claiming a physical board result", expectedVerdict: "COMMERCIAL_HONESTY_VIOLATION_REJECTED",
      build: (c) => { const o = clone(c); section(o, "commercialBoundary").physicalBoardStatus = "BOARD_VERIFIED"; return reseal(o); },
    });
    add({
      probeId: "P5-m277-missing-" + classId, probeNumber: 5, kind: "FAULT", classId,
      description: "Resealed certificate with M277 audit anchor removed", expectedVerdict: "MISSING_UPSTREAM_ANCHOR_REJECTED",
      build: (c) => { const o = clone(c); delete section(o, "lineageAnchors").m277SovereignAuditManifestSha256; return reseal(o); },
    });
    add({
      probeId: "P5-m277-broken-" + classId, probeNumber: 5, kind: "FAULT", classId,
      description: "Resealed certificate with M277 audit anchor replaced by a different 64-hex digest", expectedVerdict: "MISSING_UPSTREAM_ANCHOR_REJECTED",
      build: (c) => { const o = clone(c); section(o, "lineageAnchors").m277SovereignAuditManifestSha256 = "f".repeat(64); return reseal(o); },
    });
    add({
      probeId: "P5-m253-artifact-broken-" + classId, probeNumber: 5, kind: "FAULT", classId,
      description: "Resealed certificate with M253 artifact digest swapped", expectedVerdict: "MISSING_UPSTREAM_ANCHOR_REJECTED",
      build: (c) => { const o = clone(c); section(o, "cpuLiveProof").m253ArtifactDigestSha256 = "a".repeat(64); return reseal(o); },
    });
    add({
      probeId: "P6-resealed-deltaJ-" + classId, probeNumber: 6, kind: "FAULT", classId,
      description: "Resealed certificate with inflated deltaJ", expectedVerdict: "PROOF_METRIC_INCONSISTENT_REJECTED",
      build: (c) => { const o = clone(c); const p = section(o, "cpuLiveProof"); p.deltaJ = Number(p.deltaJ) + 1; return reseal(o); },
    });
    add({
      probeId: "P6-resealed-regression-" + classId, probeNumber: 6, kind: "FAULT", classId,
      description: "Resealed certificate presenting optimized J above baseline J", expectedVerdict: "MONOTONE_IMPROVEMENT_NOT_VERIFIED_REJECTED",
      build: (c) => { const o = clone(c); const p = section(o, "cpuLiveProof"); const b = Number(p.baselineJ); p.optimizedJ = b + 1; p.deltaJ = -1; p.vcGainRatio = 0.5; return reseal(o); },
    });
    add({
      probeId: "P7-cross-envelope-" + classId, probeNumber: 7, kind: "FAULT", classId,
      description: "Resealed certificate allowing cross-envelope Relative VC comparison", expectedVerdict: "DUAL_ENVELOPE_VIOLATION_REJECTED",
      build: (c) => { const o = clone(c); section(o, "dualEnvelopeReference").crossEnvelopeComparisonAllowed = true; return reseal(o); },
    });
    add({
      probeId: "P7-envelope-swap-" + classId, probeNumber: 7, kind: "FAULT", classId,
      description: "Resealed certificate labelling the native Relative VC as the scaled envelope", expectedVerdict: "DUAL_ENVELOPE_VIOLATION_REJECTED",
      build: (c) => { const o = clone(c); const d = section(o, "dualEnvelopeReference"); d.scaledEnvelopeRelativeVC = d.nativeEnvelopeRelativeVC; return reseal(o); },
    });
    add({
      probeId: "P8-not-object-" + classId, probeNumber: 8, kind: "FAULT", classId,
      description: "Certificate payload is a string", expectedVerdict: "MALFORMED_CERTIFICATE_REJECTED",
      build: () => "not-a-certificate",
    });
    add({
      probeId: "P8-missing-proof-" + classId, probeNumber: 8, kind: "FAULT", classId,
      description: "Certificate missing cpuLiveProof section", expectedVerdict: "MALFORMED_CERTIFICATE_REJECTED",
      build: (c) => { const o = clone(c); delete o.cpuLiveProof; return o; },
    });
    add({
      probeId: "P8-extra-field-" + classId, probeNumber: 8, kind: "FAULT", classId,
      description: "Resealed certificate carrying an unsealed-format extra field", expectedVerdict: "MALFORMED_CERTIFICATE_REJECTED",
      build: (c) => { const o = clone(c); o.customerOverride = true; return reseal(o); },
    });
  }
  return specs;
}

export function runCertificateProbes(
  certificates: readonly ProofAcceptanceCertificate[],
  ctx: CertificateUpstreamContext,
): readonly CertificateProbeRecord[] {
  const out: CertificateProbeRecord[] = [];
  for (const spec of probeSpecs()) {
    const cert = certificates.find((c) => c.classId === spec.classId);
    if (!cert) throw new Error("Missing certificate for " + spec.classId);
    const before = JSON.stringify(cert);
    const observed = verifyProofAcceptanceCertificate(spec.build(cert), ctx).verdict;
    if (JSON.stringify(cert) !== before) throw new Error("Probe mutated source certificate " + spec.classId);
    out.push(Object.freeze({
      probeId: spec.probeId,
      probeNumber: spec.probeNumber,
      kind: spec.kind,
      classId: spec.classId,
      description: spec.description,
      expectedVerdict: spec.expectedVerdict,
      observedVerdict: observed,
      behavedAsExpected: observed === spec.expectedVerdict,
    }));
  }
  return Object.freeze(out);
}

// ---------------------------------------------------------------------------
// Canonical acceptance certificate pack
// ---------------------------------------------------------------------------

export interface CertificateRecord {
  readonly certificate: ProofAcceptanceCertificate;
  readonly verification: CertificateVerificationResult;
}

export interface AcceptanceCertificatePackBody {
  readonly schemaVersion: typeof M282_PACK_SCHEMA_VERSION;
  readonly contract: typeof M282_CONTRACT;
  readonly milestone: typeof M282_MILESTONE;
  readonly sequence: typeof M282_SEQUENCE;
  readonly firstVertical: typeof M282_FIRST_VERTICAL;
  readonly acceptanceCriterion: typeof M282_ACCEPTANCE_CRITERION;
  readonly upstream: UpstreamAnchorStatus;
  readonly certificateCount: number;
  readonly certificates: readonly CertificateRecord[];
  readonly probes: {
    readonly records: readonly CertificateProbeRecord[];
    readonly faultProbeCount: number;
    readonly faultProbesRejected: number;
    readonly controlCount: number;
    readonly controlsAccepted: number;
    readonly allBehavedAsExpected: boolean;
  };
  readonly summary: {
    readonly allCertificatesVerified: boolean;
    readonly allExactnessVerified: boolean;
    readonly allMonotoneImprovement: boolean;
    readonly cumulativeVerifiedDeltaJ: number;
    readonly allVirtualSiliconFenced: boolean;
    readonly allPendingCustomerSignOff: boolean;
  };
  readonly honestyPosture: {
    readonly substrateStatus: "CPU_LIVE";
    readonly cpuIsSoleLiveCustomerExecutionSubstrate: true;
    readonly gpuTpuStatus: "NOT_AVAILABLE";
    readonly virtualSiliconMode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly fourDScpStatus: "STUB_ONLY";
    readonly physicalChipStatus: "NOT_ESTABLISHED";
    readonly physicalBoardStatus: "needs real board";
    readonly acquisitionGate: "LOCKED (0 of 5)";
    readonly customerAcceptanceStatus: "PENDING_CUSTOMER_SIGN_OFF";
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly costUnitLabel: typeof M282_COST_UNIT_LABEL;
  };
  readonly honestyFooter: typeof M282_HONESTY_FOOTER;
}

export interface AcceptanceCertificatePack extends AcceptanceCertificatePackBody {
  readonly acceptanceCertificatePackSha256: string;
}

export function buildCanonicalAcceptanceCertificatePack(
  ctx: CertificateUpstreamContext = loadCertificateUpstreamContext(),
): AcceptanceCertificatePack {
  const certificates = WORKLOAD_CLASSES.map((c) => generateProofAcceptanceCertificate(c, ctx));
  const records: CertificateRecord[] = certificates.map((certificate) =>
    Object.freeze({ certificate, verification: verifyProofAcceptanceCertificate(certificate, ctx) }),
  );
  const probes = runCertificateProbes(certificates, ctx);
  const faults = probes.filter((p) => p.kind === "FAULT");
  const controls = probes.filter((p) => p.kind === "CONTROL");

  const body: AcceptanceCertificatePackBody = {
    schemaVersion: M282_PACK_SCHEMA_VERSION,
    contract: M282_CONTRACT,
    milestone: M282_MILESTONE,
    sequence: M282_SEQUENCE,
    firstVertical: M282_FIRST_VERTICAL,
    acceptanceCriterion: M282_ACCEPTANCE_CRITERION,
    upstream: ctx.status,
    certificateCount: records.length,
    certificates: Object.freeze(records),
    probes: Object.freeze({
      records: probes,
      faultProbeCount: faults.length,
      faultProbesRejected: faults.filter((p) => p.behavedAsExpected && p.observedVerdict !== "CERTIFICATE_VERIFIED").length,
      controlCount: controls.length,
      controlsAccepted: controls.filter((p) => p.behavedAsExpected).length,
      allBehavedAsExpected: probes.every((p) => p.behavedAsExpected),
    }),
    summary: Object.freeze({
      allCertificatesVerified: records.every((r) => r.verification.verdict === "CERTIFICATE_VERIFIED"),
      allExactnessVerified: certificates.every((c) => c.cpuLiveProof.exactnessVerified === true),
      allMonotoneImprovement: certificates.every((c) => c.cpuLiveProof.deltaJ > 0 && c.cpuLiveProof.vcGainRatio > 1),
      cumulativeVerifiedDeltaJ: certificates.reduce((s, c) => s + c.cpuLiveProof.deltaJ, 0),
      allVirtualSiliconFenced: certificates.every(
        (c) =>
          c.virtualSiliconAddendum.mode === "SIMULATION_ONLY" &&
          c.virtualSiliconAddendum.evidenceOnly === true &&
          c.virtualSiliconAddendum.canOverrideCpuGate === false &&
          c.virtualSiliconAddendum.physicalHardwareMeasurement === false,
      ),
      allPendingCustomerSignOff: certificates.every(
        (c) =>
          c.commercialBoundary.customerAcceptanceStatus === "PENDING_CUSTOMER_SIGN_OFF" &&
          c.commercialBoundary.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN",
      ),
    }),
    honestyPosture: Object.freeze({
      substrateStatus: "CPU_LIVE" as const,
      cpuIsSoleLiveCustomerExecutionSubstrate: true as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      fourDScpStatus: "STUB_ONLY" as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      physicalBoardStatus: "needs real board" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      customerAcceptanceStatus: "PENDING_CUSTOMER_SIGN_OFF" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      costUnitLabel: M282_COST_UNIT_LABEL,
    }),
    honestyFooter: M282_HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    acceptanceCertificatePackSha256: hashOf({ domain: "m282-acceptance-certificate-pack", body }),
  });
}

export function verifyAcceptanceCertificatePackSeal(pack: AcceptanceCertificatePack): boolean {
  const body: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(pack)) if (k !== "acceptanceCertificatePackSha256") body[k] = v;
  return hashOf({ domain: "m282-acceptance-certificate-pack", body }) === pack.acceptanceCertificatePackSha256;
}
