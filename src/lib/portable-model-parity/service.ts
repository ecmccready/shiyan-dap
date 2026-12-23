/**
 * M223 - Portable Grok/Hy4 Drop-In Namer Parity & Fail-Closed Calibration Harness Service
 * Contract: aethel.portable-model-parity/1
 *
 * Stages:
 *   1. COMPUTE_SILICON vertical admission, namer subset, threshold and license validation
 *   2. M202 SQL ledger integrity check (409 LEDGER_TAMPER_DETECTED) and prior M223
 *      parity lineage hydration across cold restarts
 *   3. Paired M218 portable Grok/Hy4 ANT runs on CPU_LIVE, one per drop-in namer
 *   4. Parity matrix + verdict (portable ref identity, M172 bit-exact parity, gate invariant)
 *   5. Calibration consistency; fail-closed 409 CALIBRATION_DRIFT_REJECTED before sealing
 *   6. Seal HMAC-SHA256 PortableModelParityCertificate and persist lineage in M202 SQL
 */
import {
  DURABLE_DECISION_RECORD_SCHEMA,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  DURABLE_FEEDBACK_ENTRY_SCHEMA,
  DurableFeedbackDecisionStore,
  canonicalSha256,
  type DurableDecisionPayload,
  type DurableDecisionRecord,
  type DurableFeedbackEntry,
  type DurableFeedbackEntryPayload,
} from "../durable-feedback-decisions";
import type { HfReadOnlyFetch } from "../hf-topological-anchor/service";
import {
  PortableGrokHy4AntError,
  PortableGrokHy4AntService,
  verifyPortableGrokHy4AntCertificate,
} from "../portable-grok-hy4-ant";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  DEFAULT_DESIGN_LICENSE,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSIVE_CYCLES,
  MIN_RECURSIVE_CYCLES,
  PARITY_DEFAULT_NAMERS,
  PARITY_GATE_NON_OVERRIDE_INVARIANT,
  PARITY_LINEAGE_GENESIS_DIGEST,
  PARITY_SCOPE_TAG,
  DEFAULT_MAX_CALIBRATION_SPREAD,
  PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA,
  PORTABLE_MODEL_PARITY_CONTRACT,
  PORTABLE_MODEL_PARITY_MATRIX_SCHEMA,
  VALID_DESIGN_LICENSES,
  canonicalJson,
  canonicalPortableModelRefDigest,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  isPortableModelNamer,
  namerParityRowSealFields,
  parityMatrixSealFields,
  round6,
  timingSafeHexEqual,
  type CalibrationConsistency,
  type CpuFamilyId,
  type FlywheelDesignLicenseId,
  type NamerParityRow,
  type ParityLineage,
  type PortableModelNamer,
  type PortableModelParityCertificate,
  type PortableModelParityCertificatePayload,
  type PortableModelParityMatrix,
  type PortableModelParityMatrixSealFields,
  type PortableModelParityVerdict,
  type PortableModelParityVerificationResult,
} from "./contract";

export type PortableModelParityErrorCode =
  | "VERTICAL_SEPARATION_VIOLATION"
  | "INVALID_REQUEST"
  | "INVALID_NAMER"
  | "INVALID_LICENSE_ID"
  | "INVALID_RESOLUTION_MODE"
  | "INVALID_CYCLE_COUNT"
  | "INVALID_CALIBRATION_THRESHOLD"
  | "CALIBRATION_DRIFT_REJECTED"
  | "PARITY_NOT_VERIFIED"
  | "SIGNING_SECRET_REQUIRED"
  | "UPSTREAM_STAGE_FAILED";

export class PortableModelParityError extends Error {
  readonly code: PortableModelParityErrorCode;
  readonly httpStatus: number;
  readonly detail: Record<string, unknown>;

  constructor(
    code: PortableModelParityErrorCode,
    message: string,
    httpStatus = 400,
    detail: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "PortableModelParityError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.detail = detail;
  }
}

export interface RunPortableModelParityInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly namers?: readonly unknown[];
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly cycles?: number;
  readonly licenseId?: string;
  readonly resolutionMode?: string;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly maxCalibrationSpread?: number;
  readonly simulatedCalibrationSpread?: number;
  readonly expectedPortableModelRefDigest?: string;
  readonly signingSecret: string;
}

export interface RunPortableModelParityOutput {
  readonly certificate: PortableModelParityCertificate;
  readonly markdown: string;
}

export const PARITY_LINEAGE_MARKER = "M223_PORTABLE_MODEL_PARITY:" as const;

interface PersistedParityRunEntry {
  readonly runSeq: number;
  readonly certificateDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly lineageDigest: string;
  readonly prevLineageDigest: string;
  readonly parityMatrixDigest: string;
  readonly portableModelRefDigest: string;
  readonly instanceId: string;
}

function isValidLicenseId(value: string): value is FlywheelDesignLicenseId {
  return (VALID_DESIGN_LICENSES as readonly string[]).includes(value);
}

function mapUpstreamError(err: unknown): unknown {
  if (err instanceof PortableGrokHy4AntError) {
    if (err.httpStatus === 409) {
      return err;
    }
    const code: PortableModelParityErrorCode =
      err.code === "VERTICAL_SEPARATION_VIOLATION"
        ? "VERTICAL_SEPARATION_VIOLATION"
        : err.code === "INVALID_NAMER"
          ? "INVALID_NAMER"
          : err.code === "INVALID_LICENSE_ID"
            ? "INVALID_LICENSE_ID"
            : err.code === "INVALID_RESOLUTION_MODE"
              ? "INVALID_RESOLUTION_MODE"
              : err.code === "INVALID_CYCLE_COUNT"
                ? "INVALID_CYCLE_COUNT"
                : err.code === "SIGNING_SECRET_REQUIRED"
                  ? "SIGNING_SECRET_REQUIRED"
                  : "UPSTREAM_STAGE_FAILED";
    return new PortableModelParityError(code, "M218 portable Grok/Hy4 ANT: " + err.message, err.httpStatus, {
      stage: "M218",
      upstreamCode: err.code,
      ...err.detail,
    });
  }
  return err;
}

function parsePersistedRuns(
  decisionRecords: readonly DurableDecisionRecord[]
): PersistedParityRunEntry[] {
  const entries: PersistedParityRunEntry[] = [];
  for (const rec of decisionRecords) {
    const rationale = rec.payload.rationale;
    if (!rationale.startsWith(PARITY_LINEAGE_MARKER)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rationale.slice(PARITY_LINEAGE_MARKER.length));
    } catch {
      throw new PortableModelParityError(
        "UPSTREAM_STAGE_FAILED",
        "Persisted M223 parity lineage entry is not valid JSON.",
        409,
        { ledgerCode: "LEDGER_TAMPER_DETECTED" }
      );
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.runSeq === "number" &&
      typeof obj.certificateDigest === "string" &&
      typeof obj.prevRunCertificateDigest === "string" &&
      typeof obj.lineageDigest === "string" &&
      typeof obj.prevLineageDigest === "string" &&
      typeof obj.parityMatrixDigest === "string" &&
      typeof obj.portableModelRefDigest === "string" &&
      typeof obj.instanceId === "string"
    ) {
      entries.push({
        runSeq: obj.runSeq,
        certificateDigest: obj.certificateDigest,
        prevRunCertificateDigest: obj.prevRunCertificateDigest,
        lineageDigest: obj.lineageDigest,
        prevLineageDigest: obj.prevLineageDigest,
        parityMatrixDigest: obj.parityMatrixDigest,
        portableModelRefDigest: obj.portableModelRefDigest,
        instanceId: obj.instanceId,
      });
    }
  }
  return entries.sort((a, b) => a.runSeq - b.runSeq);
}

export function parityLineageDigestOf(fields: {
  readonly runSeq: number;
  readonly prevLineageDigest: string;
  readonly prevRunCertificateDigest: string;
  readonly parityMatrixDigest: string;
  readonly portableModelRefDigest: string;
  readonly effectiveCalibrationSpread: number;
}): string {
  return digestOf({
    runSeq: fields.runSeq,
    prevLineageDigest: fields.prevLineageDigest,
    prevRunCertificateDigest: fields.prevRunCertificateDigest,
    parityMatrixDigest: fields.parityMatrixDigest,
    portableModelRefDigest: fields.portableModelRefDigest,
    effectiveCalibrationSpread: fields.effectiveCalibrationSpread,
  });
}

export function buildParityVerdict(
  rows: readonly NamerParityRow[],
  canonicalRef: string
): PortableModelParityVerdict {
  const identicalRef =
    rows.length > 0 &&
    rows.every(
      (r) =>
        timingSafeHexEqual(r.portableModelRefDigest, canonicalRef) &&
        r.portableModelRefMatchesCanonical &&
        r.selectedNamer === r.namer
    );
  const allValid = rows.length > 0 && rows.every((r) => r.m218CertificateValid);
  const allParity =
    rows.length > 0 &&
    rows.every(
      (r) =>
        r.substrate === "CPU_LIVE" &&
        r.allBitExactParity &&
        r.totalPairedTrials > 0 &&
        r.totalTrialsPassingParity === r.totalPairedTrials &&
        r.m172BitExactParityPassRate === 1
    );
  const rates = rows.map((r) => r.m172BitExactParityPassRate);
  const identicalRates = rates.length > 0 && rates.every((v) => v === rates[0]);
  const gate = rows.length > 0 && rows.every((r) => r.gateNonOverrideInvariant === true);
  const intSort = rows.map((r) => r.intSortFinalMedianNetImprovementRatio);
  const intSortOk =
    intSort.length > 0 && intSort.every((v) => v !== null && Number.isFinite(v) && v > 1);
  const minIntSort = intSortOk ? Math.min(...intSort.map((v) => v ?? 0)) : null;
  return {
    namerCount: rows.length,
    identicalPortableModelRefDigest: identicalRef,
    providerVendorLockIn: false,
    dropInPortabilityVerified: identicalRef && allValid,
    allNamerCertificatesValid: allValid,
    allBitExactParityAcrossNamers: allParity,
    minM172BitExactParityPassRate: rates.length === 0 ? 0 : Math.min(...rates),
    identicalM172ParityAcrossNamers: identicalRates,
    gateNonOverrideInvariant: gate,
    gateNonOverrideStatement: PARITY_GATE_NON_OVERRIDE_INVARIANT,
    scopeTag: PARITY_SCOPE_TAG,
    verifiedIntSortNetImprovementAcrossNamers: intSortOk,
    minIntSortNetImprovementRatio: minIntSort,
  };
}

export class PortableModelParityService {
  readonly durableStore: DurableFeedbackDecisionStore;
  readonly defaultInstanceId: string;
  readonly m218Service: PortableGrokHy4AntService;

  constructor(
    durableStore: DurableFeedbackDecisionStore,
    defaultInstanceId = "m223-portable-model-parity-instance",
    fetchImpl?: HfReadOnlyFetch
  ) {
    this.durableStore = durableStore;
    this.defaultInstanceId = defaultInstanceId;
    this.m218Service = new PortableGrokHy4AntService(durableStore, defaultInstanceId, fetchImpl);
  }

  async runPortableModelParity(
    input: RunPortableModelParityInput
  ): Promise<RunPortableModelParityOutput> {
    const tenantId = input.tenantId.trim();
    if (tenantId.length === 0) {
      throw new PortableModelParityError("INVALID_REQUEST", "tenantId is required.", 400);
    }

    const declaredVertical = (input.verticalId ?? input.vertical ?? FRONT_DOOR_VERTICAL).trim();
    if (declaredVertical !== FRONT_DOOR_VERTICAL) {
      throw new PortableModelParityError(
        "VERTICAL_SEPARATION_VIOLATION",
        "M223 portable model parity serves only COMPUTE_SILICON; received vertical '" +
          declaredVertical +
          "'.",
        400,
        { receivedVertical: declaredVertical, requiredVertical: FRONT_DOOR_VERTICAL }
      );
    }

    let namers: PortableModelNamer[];
    if (input.namers === undefined) {
      namers = [...PARITY_DEFAULT_NAMERS];
    } else {
      if (!Array.isArray(input.namers) || input.namers.length === 0) {
        throw new PortableModelParityError(
          "INVALID_NAMER",
          "namers must be a non-empty array drawn from grok_bot, grok_fast, hy4_deep.",
          400,
          { allowedNamers: PARITY_DEFAULT_NAMERS }
        );
      }
      namers = [];
      for (const n of input.namers) {
        if (typeof n !== "string" || !isPortableModelNamer(n)) {
          throw new PortableModelParityError(
            "INVALID_NAMER",
            "Each namer must be one of the portable model family grok_bot, grok_fast, hy4_deep.",
            400,
            { receivedNamer: typeof n === "string" ? n : typeof n, allowedNamers: PARITY_DEFAULT_NAMERS }
          );
        }
        if (namers.includes(n)) {
          throw new PortableModelParityError(
            "INVALID_NAMER",
            "namers must not contain duplicates.",
            400,
            { receivedNamer: n }
          );
        }
        namers.push(n);
      }
    }

    const rawLicense = input.licenseId ?? DEFAULT_DESIGN_LICENSE;
    if (!isValidLicenseId(rawLicense)) {
      throw new PortableModelParityError(
        "INVALID_LICENSE_ID",
        "licenseId must be one of " + VALID_DESIGN_LICENSES.join(", ") + ".",
        400,
        { receivedLicenseId: rawLicense, allowedLicenses: VALID_DESIGN_LICENSES }
      );
    }

    if (input.cycles !== undefined) {
      const c = input.cycles;
      if (!Number.isInteger(c) || c < MIN_RECURSIVE_CYCLES || c > MAX_RECURSIVE_CYCLES) {
        throw new PortableModelParityError(
          "INVALID_CYCLE_COUNT",
          "cycles must be an integer between " + String(MIN_RECURSIVE_CYCLES) + " and " + String(MAX_RECURSIVE_CYCLES) + ".",
          400,
          { receivedCycles: c }
        );
      }
    }

    const maxSpread = input.maxCalibrationSpread ?? DEFAULT_MAX_CALIBRATION_SPREAD;
    if (!Number.isFinite(maxSpread) || maxSpread < 0) {
      throw new PortableModelParityError(
        "INVALID_CALIBRATION_THRESHOLD",
        "maxCalibrationSpread must be a finite number >= 0.",
        400,
        { receivedMaxCalibrationSpread: maxSpread }
      );
    }
    const simulatedSpread = input.simulatedCalibrationSpread ?? 0;
    if (!Number.isFinite(simulatedSpread) || simulatedSpread < 0) {
      throw new PortableModelParityError(
        "INVALID_CALIBRATION_THRESHOLD",
        "simulatedCalibrationSpread must be a finite number >= 0.",
        400,
        { receivedSimulatedCalibrationSpread: simulatedSpread }
      );
    }

    const signingSecret = input.signingSecret.trim();
    if (signingSecret.length === 0) {
      throw new PortableModelParityError(
        "SIGNING_SECRET_REQUIRED",
        "Signing secret is required to seal M223 portable model parity certificates.",
        503
      );
    }

    const instanceId = (input.instanceId ?? this.defaultInstanceId).trim() || this.defaultInstanceId;
    const canonicalRef = canonicalPortableModelRefDigest();

    // Stage 2: M202 integrity + prior M223 lineage.
    const hydratedBefore = await this.durableStore.loadTenantState(tenantId);
    const priorRuns = parsePersistedRuns(hydratedBefore.decisionRecords);
    const runSeq = priorRuns.length + 1;
    const lastPrior = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
    const prevRunCertificateDigest = lastPrior ? lastPrior.certificateDigest : PARITY_LINEAGE_GENESIS_DIGEST;
    const prevLineageDigest = lastPrior ? lastPrior.lineageDigest : PARITY_LINEAGE_GENESIS_DIGEST;

    // Expected-digest admission is fail-closed before any paired execution.
    const expectedRef =
      input.expectedPortableModelRefDigest === undefined
        ? null
        : input.expectedPortableModelRefDigest.trim().toLowerCase();
    const expectedMatches = expectedRef === null || timingSafeHexEqual(expectedRef, canonicalRef);
    if (!expectedMatches) {
      throw new PortableModelParityError(
        "CALIBRATION_DRIFT_REJECTED",
        "expectedPortableModelRefDigest does not match the canonical portable Grok/Hy4 model reference digest.",
        409,
        {
          expectedPortableModelRefDigest: expectedRef,
          canonicalPortableModelRefDigest: canonicalRef,
          reason: "EXPECTED_PORTABLE_MODEL_REF_DIGEST_MISMATCH",
        }
      );
    }

    // Stage 3: paired M218 runs, one per drop-in namer.
    const rows: NamerParityRow[] = [];
    let annex: PortableModelParityCertificatePayload["virtualSiliconAnnex"] = null;
    for (const namer of namers) {
      let out;
      try {
        out = await this.m218Service.runPortableGrokHy4Ant({
          tenantId,
          verticalId: "COMPUTE_SILICON",
          instanceId,
          namer,
          workloadFamilies: input.workloadFamilies,
          trialsPerFamily: input.trialsPerFamily,
          repeatsOverride: input.repeatsOverride,
          seedBase: input.seedBase,
          cycles: input.cycles,
          licenseId: rawLicense,
          resolutionMode: input.resolutionMode,
          includeVirtualSiliconAnnex: input.includeVirtualSiliconAnnex === true,
          signingSecret,
        });
      } catch (err: unknown) {
        throw mapUpstreamError(err);
      }
      const cert = out.certificate;
      const v = this.m218Service.verifyCertificate(cert, signingSecret);
      const cp = cert.payload;
      const a = cp.recursiveSelfAnchor;
      const traj = a.m214Certificate.payload.calibrationTrajectory;
      const passRate =
        a.totalPairedTrials > 0 ? round6(a.totalTrialsPassingParity / a.totalPairedTrials) : 0;
      if (annex === null && cp.virtualSiliconAnnex !== null) annex = cp.virtualSiliconAnnex;
      rows.push({
        namer,
        selectedNamer: cp.portableModelSelection.selectedNamer,
        portableModelRefDigest: cp.portableModelProfile.portableModelRefDigest,
        portableModelRefMatchesCanonical: timingSafeHexEqual(
          cp.portableModelProfile.portableModelRefDigest,
          canonicalRef
        ),
        m218CertificateDigest: cert.payloadDigest,
        m218CertificateValid: v.valid,
        m218RunSeq: cp.lineage.runSeq,
        recursiveSelfRootDigest: a.recursiveSelfRootDigest,
        archiveRootDigest: a.archiveRootDigest,
        antGraphDigest: cp.endogenousAntGraph.antGraphDigest,
        substrate: "CPU_LIVE",
        totalPairedTrials: a.totalPairedTrials,
        totalTrialsPassingParity: a.totalTrialsPassingParity,
        m172BitExactParityPassRate: passRate,
        allBitExactParity: a.allBitExactParity,
        allTrialsFullCostVerified: a.allTrialsFullCostVerified,
        gateNonOverrideInvariant:
          cp.endogenousAntGraph.networkEffect.gateNonOverrideInvariant === true && v.gateNonOverrideValid,
        finalMeanCalibrationError: round6(traj.finalMeanCalibrationError),
        coldStartMeanCalibrationError: round6(traj.coldStartMeanCalibrationError),
        calibrationTrajectoryStatus: traj.status,
        intSortFinalMedianNetImprovementRatio: a.intSortFinalMedianNetImprovementRatio,
        verifiedValueFamilies: a.verifiedValueFamilies,
        m218Certificate: cert,
      });
    }

    // Stage 4: parity matrix + verdict.
    const matrixSeal: PortableModelParityMatrixSealFields = {
      schema: PORTABLE_MODEL_PARITY_MATRIX_SCHEMA,
      canonicalPortableModelRefDigest: canonicalRef,
      namers,
      rows: rows.map((r) => namerParityRowSealFields(r)),
    };
    const parityMatrix: PortableModelParityMatrix = {
      ...matrixSeal,
      parityMatrixDigest: digestOf(parityMatrixSealFields(matrixSeal)),
    };
    const parityVerdict = buildParityVerdict(rows, canonicalRef);
    if (
      !parityVerdict.dropInPortabilityVerified ||
      !parityVerdict.allBitExactParityAcrossNamers ||
      !parityVerdict.identicalM172ParityAcrossNamers ||
      !parityVerdict.gateNonOverrideInvariant
    ) {
      throw new PortableModelParityError(
        "PARITY_NOT_VERIFIED",
        "Paired portable namer runs did not satisfy drop-in reference identity, M172 bit-exact parity, or the gate-non-override invariant.",
        409,
        { parityVerdict: { ...parityVerdict } }
      );
    }

    // Stage 5: calibration consistency, fail-closed.
    const errors = rows.map((r) => r.finalMeanCalibrationError);
    const observedSpread = round6(Math.max(...errors) - Math.min(...errors));
    const effectiveSpread = round6(observedSpread + simulatedSpread);
    const withinThreshold = effectiveSpread <= maxSpread;
    const calibrationConsistency: CalibrationConsistency = {
      perNamerFinalMeanCalibrationError: rows.map((r) => ({
        namer: r.namer,
        error: r.finalMeanCalibrationError,
      })),
      observedCalibrationSpread: observedSpread,
      simulatedCalibrationSpread: simulatedSpread,
      effectiveCalibrationSpread: effectiveSpread,
      maxCalibrationSpread: maxSpread,
      withinThreshold,
      expectedPortableModelRefDigest: expectedRef,
      expectedDigestMatchesCanonical: true,
      failClosed: true,
      rejectionCode: "CALIBRATION_DRIFT_REJECTED",
    };
    if (!withinThreshold) {
      throw new PortableModelParityError(
        "CALIBRATION_DRIFT_REJECTED",
        "Calibration error spread across portable namers exceeds the fail-closed maxCalibrationSpread threshold.",
        409,
        {
          reason: "CALIBRATION_SPREAD_EXCEEDS_THRESHOLD",
          observedCalibrationSpread: observedSpread,
          simulatedCalibrationSpread: simulatedSpread,
          effectiveCalibrationSpread: effectiveSpread,
          maxCalibrationSpread: maxSpread,
        }
      );
    }

    const hydratedMid = await this.durableStore.loadTenantState(tenantId);
    const latestFeedback = hydratedMid.feedbackEntries[hydratedMid.feedbackEntries.length - 1];
    const latestDecision = hydratedMid.decisionRecords[hydratedMid.decisionRecords.length - 1];
    if (!latestFeedback || !latestDecision) {
      throw new PortableModelParityError(
        "INVALID_REQUEST",
        "Paired M218 stages did not persist M202 durable feedback and decision records.",
        500
      );
    }
    const runEpoch = hydratedMid.currentEpoch + 1;
    const issuedAt = new Date().toISOString();

    const lineageDigest = parityLineageDigestOf({
      runSeq,
      prevLineageDigest,
      prevRunCertificateDigest,
      parityMatrixDigest: parityMatrix.parityMatrixDigest,
      portableModelRefDigest: canonicalRef,
      effectiveCalibrationSpread: effectiveSpread,
    });
    const priorInstances = new Set(priorRuns.map((r) => r.instanceId));
    const lineageContinuous =
      priorRuns.length === 0
        ? prevRunCertificateDigest === PARITY_LINEAGE_GENESIS_DIGEST &&
          prevLineageDigest === PARITY_LINEAGE_GENESIS_DIGEST
        : prevRunCertificateDigest === priorRuns[priorRuns.length - 1].certificateDigest &&
          prevLineageDigest === priorRuns[priorRuns.length - 1].lineageDigest &&
          priorRuns.every(
            (r, i) =>
              r.runSeq === i + 1 &&
              r.prevRunCertificateDigest ===
                (i === 0 ? PARITY_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].certificateDigest) &&
              r.prevLineageDigest ===
                (i === 0 ? PARITY_LINEAGE_GENESIS_DIGEST : priorRuns[i - 1].lineageDigest) &&
              r.portableModelRefDigest === canonicalRef
          );

    const lineage: ParityLineage = {
      runSeq,
      prevRunCertificateDigest,
      prevLineageDigest,
      lineageDigest,
      priorRunCount: priorRuns.length,
      priorRunCertificateDigests: priorRuns.map((r) => r.certificateDigest),
      coldRestartHydrated: priorRuns.length > 0 && !priorInstances.has(instanceId),
      lineageContinuous,
      m202EpochBefore: hydratedBefore.currentEpoch,
      m202EpochAfter: runEpoch,
      m202FeedbackHeadDigest: hydratedMid.feedbackHeadDigest,
      m202DecisionHeadDigest: hydratedMid.decisionHeadDigest,
    };

    const payload: PortableModelParityCertificatePayload = {
      schema: PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA,
      contract: PORTABLE_MODEL_PARITY_CONTRACT,
      certificateId:
        "m223-" + tenantId + "-run" + String(runSeq) + "-" + digestOf({ tenantId, runSeq, lineageDigest }).slice(0, 12),
      tenantId,
      verticalId: FRONT_DOOR_VERTICAL,
      instanceId,
      issuedAt,
      portableModelRefDigest: canonicalRef,
      namerRuns: rows,
      parityMatrix,
      parityVerdict,
      calibrationConsistency,
      lineage,
      virtualSiliconAnnex: input.includeVirtualSiliconAnnex === true ? annex : null,
      commercialSafety: {
        billingMutationExecuted: false,
        stripeWritesExecuted: false,
        outboundExecuted: false,
        humanApprovalExecuted: false,
        huggingFaceWritesExecuted: false,
        acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
      },
      honestBoundaries: HONEST_BOUNDARIES,
      boundaryStrip: BOUNDARY_STRIP,
    };
    const payloadDigest = digestOf(payload);
    const signature = hmacSha256Hex(signingSecret, payloadDigest);
    const certificate: PortableModelParityCertificate = deepFreeze({ payload, payloadDigest, signature });

    // Stage 6: persist M223 lineage in M202 SQL.
    const allParity = rows.every((r) => r.allBitExactParity);
    const feedbackPayload: DurableFeedbackEntryPayload = {
      schema: DURABLE_FEEDBACK_ENTRY_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedMid.feedbackEntries.length + 1,
      epoch: runEpoch,
      prevEntryDigest: hydratedMid.feedbackHeadDigest,
      sourceReceiptDigest: payloadDigest,
      substrate: "CPU_LIVE",
      metric: latestFeedback.payload.metric,
      allBitExactParity: allParity,
      totalVerifiedOutcomes: latestFeedback.payload.totalVerifiedOutcomes,
      totalBaselineComputeMs: latestFeedback.payload.totalBaselineComputeMs,
      totalOptimizedComputeMs: latestFeedback.payload.totalOptimizedComputeMs,
      baselineOutcomesPerSec: latestFeedback.payload.baselineOutcomesPerSec,
      optimizedOutcomesPerSec: latestFeedback.payload.optimizedOutcomesPerSec,
      efficiencyRatio: latestFeedback.payload.efficiencyRatio,
      familyMeasurements: latestFeedback.payload.familyMeasurements,
      instanceId,
      recordedAt: issuedAt,
    };
    const feedbackEntry: DurableFeedbackEntry = {
      payload: feedbackPayload,
      entryDigest: canonicalSha256(feedbackPayload),
    };

    const persistedEntry: PersistedParityRunEntry = {
      runSeq,
      certificateDigest: payloadDigest,
      prevRunCertificateDigest,
      lineageDigest,
      prevLineageDigest,
      parityMatrixDigest: parityMatrix.parityMatrixDigest,
      portableModelRefDigest: canonicalRef,
      instanceId,
    };
    const decisionPayload: DurableDecisionPayload = {
      schema: DURABLE_DECISION_RECORD_SCHEMA,
      contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
      tenantId,
      verticalId: "COMPUTE_SILICON",
      seq: hydratedMid.decisionRecords.length + 1,
      epoch: runEpoch,
      prevDecisionDigest: hydratedMid.decisionHeadDigest,
      decisionKind: latestDecision.payload.decisionKind,
      chosenExecutionMode: latestDecision.payload.chosenExecutionMode,
      confidence: latestDecision.payload.confidence,
      minConfidenceThreshold: latestDecision.payload.minConfidenceThreshold,
      minEfficiencyRatioFloor: latestDecision.payload.minEfficiencyRatioFloor,
      observedEfficiencyRatio: latestDecision.payload.observedEfficiencyRatio,
      safetyTriggers: latestDecision.payload.safetyTriggers,
      rationale: PARITY_LINEAGE_MARKER + canonicalJson(persistedEntry),
      linkedFeedbackDigest: feedbackEntry.entryDigest,
      citedFeedbackDigests: [feedbackEntry.entryDigest],
      priorTopFamily: latestDecision.payload.priorTopFamily,
      nextTopFamily: latestDecision.payload.nextTopFamily,
      informedByPriorInstances: latestDecision.payload.informedByPriorInstances,
      rankedPriors: latestDecision.payload.rankedPriors,
      outboundExecuted: false,
      humanApprovalExecuted: false,
      instanceId,
      recordedAt: issuedAt,
    };
    const decisionRecord: DurableDecisionRecord = {
      payload: decisionPayload,
      decisionDigest: canonicalSha256(decisionPayload),
    };
    await this.durableStore.appendFeedbackAndDecision({
      tenantId,
      expectedEpoch: hydratedMid.currentEpoch,
      feedbackEntry,
      decisionRecord,
    });

    return { certificate, markdown: renderPortableModelParityMarkdown(certificate) };
  }

  verifyCertificate(
    certificate: PortableModelParityCertificate,
    signingSecret: string
  ): PortableModelParityVerificationResult {
    return verifyPortableModelParityCertificate(certificate, signingSecret);
  }
}

export function verifyPortableModelParityCertificate(
  certificate: PortableModelParityCertificate,
  signingSecret: string
): PortableModelParityVerificationResult {
  const errors: string[] = [];
  const p = certificate.payload;
  const canonicalRef = canonicalPortableModelRefDigest();

  const payloadDigestMatch = timingSafeHexEqual(digestOf(p), certificate.payloadDigest);
  if (!payloadDigestMatch) errors.push("payloadDigest mismatch (certificate payload tampered).");

  const signatureMatch = timingSafeHexEqual(
    hmacSha256Hex(signingSecret.trim(), certificate.payloadDigest),
    certificate.signature
  );
  if (!signatureMatch) errors.push("HMAC-SHA256 signature mismatch.");

  const m = p.parityMatrix;
  const portableModelRefMatch =
    timingSafeHexEqual(p.portableModelRefDigest, canonicalRef) &&
    timingSafeHexEqual(m.canonicalPortableModelRefDigest, canonicalRef) &&
    m.rows.every((r) => timingSafeHexEqual(r.portableModelRefDigest, canonicalRef));
  if (!portableModelRefMatch) errors.push("Portable Grok/Hy4 model reference mismatch (namer digest tampered).");

  const parityMatrixMatch =
    m.schema === PORTABLE_MODEL_PARITY_MATRIX_SCHEMA &&
    timingSafeHexEqual(digestOf(parityMatrixSealFields(m)), m.parityMatrixDigest) &&
    m.namers.length === m.rows.length &&
    m.namers.every((n, i) => isPortableModelNamer(n) && m.rows[i]?.namer === n) &&
    new Set(m.namers).size === m.namers.length;
  if (!parityMatrixMatch) errors.push("Parity matrix mismatch (matrix digest or structure tampered).");

  // Cross-check embedded M218 certificates against sealed matrix rows.
  const runs = p.namerRuns;
  const namerCertificatesValid =
    runs.length === m.rows.length &&
    runs.every((r, i) => {
      const row = m.rows[i];
      if (!row) return false;
      const c = r.m218Certificate;
      const v = verifyPortableGrokHy4AntCertificate(c, signingSecret);
      const seal = namerParityRowSealFields(r);
      return (
        v.valid &&
        r.m218CertificateValid === true &&
        c.payloadDigest === r.m218CertificateDigest &&
        c.payload.tenantId === p.tenantId &&
        c.payload.portableModelSelection.selectedNamer === r.namer &&
        c.payload.portableModelProfile.portableModelRefDigest === r.portableModelRefDigest &&
        c.payload.recursiveSelfAnchor.recursiveSelfRootDigest === r.recursiveSelfRootDigest &&
        c.payload.endogenousAntGraph.antGraphDigest === r.antGraphDigest &&
        digestOf(seal) === digestOf(row) &&
        r.substrate === "CPU_LIVE"
      );
    });
  if (!namerCertificatesValid) errors.push("Embedded M218 per-namer certificates invalid or inconsistent with the parity matrix.");

  const recomputed = buildParityVerdict(runs, canonicalRef);
  const parityVerdictMatch =
    digestOf(recomputed) === digestOf(p.parityVerdict) &&
    recomputed.dropInPortabilityVerified &&
    recomputed.allBitExactParityAcrossNamers &&
    recomputed.identicalM172ParityAcrossNamers &&
    recomputed.gateNonOverrideInvariant &&
    p.parityVerdict.gateNonOverrideStatement === PARITY_GATE_NON_OVERRIDE_INVARIANT;
  if (!parityVerdictMatch) errors.push("Parity verdict mismatch or drop-in parity not verified.");

  const cc = p.calibrationConsistency;
  const errs = runs.map((r) => r.finalMeanCalibrationError);
  const observed = errs.length > 0 ? round6(Math.max(...errs) - Math.min(...errs)) : 0;
  const calibrationConsistencyValid =
    cc.failClosed === true &&
    cc.withinThreshold === true &&
    cc.observedCalibrationSpread === observed &&
    cc.effectiveCalibrationSpread === round6(cc.observedCalibrationSpread + cc.simulatedCalibrationSpread) &&
    cc.effectiveCalibrationSpread <= cc.maxCalibrationSpread &&
    cc.expectedDigestMatchesCanonical === true &&
    (cc.expectedPortableModelRefDigest === null ||
      timingSafeHexEqual(cc.expectedPortableModelRefDigest, canonicalRef)) &&
    digestOf(cc.perNamerFinalMeanCalibrationError) ===
      digestOf(runs.map((r) => ({ namer: r.namer, error: r.finalMeanCalibrationError })));
  if (!calibrationConsistencyValid) errors.push("Calibration consistency invalid or drift threshold exceeded.");

  const l = p.lineage;
  const lineageMatch =
    l.runSeq >= 1 &&
    l.priorRunCount === l.runSeq - 1 &&
    l.priorRunCertificateDigests.length === l.priorRunCount &&
    (l.runSeq === 1
      ? l.prevRunCertificateDigest === PARITY_LINEAGE_GENESIS_DIGEST &&
        l.prevLineageDigest === PARITY_LINEAGE_GENESIS_DIGEST
      : l.prevRunCertificateDigest === l.priorRunCertificateDigests[l.priorRunCertificateDigests.length - 1]) &&
    l.lineageContinuous === true &&
    l.m202EpochAfter > l.m202EpochBefore &&
    timingSafeHexEqual(
      parityLineageDigestOf({
        runSeq: l.runSeq,
        prevLineageDigest: l.prevLineageDigest,
        prevRunCertificateDigest: l.prevRunCertificateDigest,
        parityMatrixDigest: m.parityMatrixDigest,
        portableModelRefDigest: p.portableModelRefDigest,
        effectiveCalibrationSpread: cc.effectiveCalibrationSpread,
      }),
      l.lineageDigest
    );
  if (!lineageMatch) errors.push("Parity lineage mismatch.");

  let annexIsolationValid = true;
  if (p.virtualSiliconAnnex !== null) {
    const x = p.virtualSiliconAnnex;
    annexIsolationValid =
      x.substrate === "SIMULATION_ONLY" &&
      x.evidenceOnly === true &&
      x.claimScope === "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM" &&
      x.mixedIntoCpuLiveMetrics === false &&
      x.benchmarkClass === "NOT_A_PHYSICAL_CHIP_BENCHMARK" &&
      x.hardwareReadiness === "NOT_ESTABLISHED" &&
      x.physicalBoardStatus === "needs real board" &&
      x.sourceAnnex.substrate === "SIMULATION_ONLY" &&
      x.sourceAnnex.mixedIntoCpuLiveMetrics === false &&
      timingSafeHexEqual(digestOf(x.sourceAnnex), x.annexDigest);
  }
  if (!annexIsolationValid) errors.push("Virtual Silicon annex isolation violated.");

  const s = p.commercialSafety;
  const truthBoundariesValid =
    p.schema === PORTABLE_MODEL_PARITY_CERTIFICATE_SCHEMA &&
    p.contract === PORTABLE_MODEL_PARITY_CONTRACT &&
    p.verticalId === FRONT_DOOR_VERTICAL &&
    s.billingMutationExecuted === false &&
    s.stripeWritesExecuted === false &&
    s.outboundExecuted === false &&
    s.humanApprovalExecuted === false &&
    s.huggingFaceWritesExecuted === false &&
    s.acquisitionGate === ACQUISITION_GATE_LOCKED_LABEL &&
    p.honestBoundaries.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
    p.honestBoundaries.virtualSilicon === "SIMULATION_ONLY" &&
    p.honestBoundaries.physicalBoard === "needs real board" &&
    runs.every((r) => r.m218Certificate.payload.commercialSafety.huggingFaceWritesExecuted === false);
  if (!truthBoundariesValid) errors.push("Truth or commercial safety boundary violated.");

  return deepFreeze({
    valid: errors.length === 0,
    payloadDigestMatch,
    signatureMatch,
    portableModelRefMatch,
    parityMatrixMatch,
    namerCertificatesValid,
    parityVerdictMatch,
    calibrationConsistencyValid,
    lineageMatch,
    annexIsolationValid,
    truthBoundariesValid,
    errors,
  });
}

export function renderPortableModelParityMarkdown(cert: PortableModelParityCertificate): string {
  const p = cert.payload;
  const v = p.parityVerdict;
  const c = p.calibrationConsistency;
  const lines: string[] = [
    "# M223 Portable Grok/Hy4 Drop-In Namer Parity Certificate",
    "",
    "- **Contract:** `" + p.contract + "` | **Certificate:** `" + p.certificateId + "`",
    "- **Tenant:** `" + p.tenantId + "` | **Vertical:** `" + p.verticalId + "` | **Instance:** `" + p.instanceId + "`",
    "- **Portable model ref:** `" + p.portableModelRefDigest + "` | **Namers:** " + p.parityMatrix.namers.join(", "),
    "- **Drop-in portability verified:** " + String(v.dropInPortabilityVerified) + " | **M172 bit-exact parity across namers:** " + String(v.allBitExactParityAcrossNamers),
    "- **Calibration spread:** " + String(c.effectiveCalibrationSpread) + " (threshold " + String(c.maxCalibrationSpread) + ")",
    "- **Parity matrix digest:** `" + p.parityMatrix.parityMatrixDigest + "`",
    "- **Gate invariant:** " + v.gateNonOverrideStatement,
    "",
    "## Lineage",
    "",
    "- **Run seq:** " + String(p.lineage.runSeq) + " | **Lineage digest:** `" + p.lineage.lineageDigest + "` | **M202 epoch:** " + String(p.lineage.m202EpochBefore) + " -> " + String(p.lineage.m202EpochAfter),
    "",
  ];
  if (p.virtualSiliconAnnex !== null) {
    lines.push(
      "## Optional Virtual Silicon Annex (`SIMULATION_ONLY`, `evidenceOnly: true`)",
      "",
      "- **Benchmark Class:** `" + p.virtualSiliconAnnex.benchmarkClass + "` | **Physical Board:** `" + p.virtualSiliconAnnex.physicalBoardStatus + "`",
      ""
    );
  }
  lines.push("## Honest Boundaries", "", "- " + p.boundaryStrip);
  return lines.join("\n");
}
