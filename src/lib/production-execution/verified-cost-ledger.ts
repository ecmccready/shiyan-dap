/**
 * M256 - Verified Cost-Reduction Ledger & Acceptance Proof.
 *
 * Tamper-evident SHA-256 hash-chained proof ledger binding the M253 production execution
 * harness artifacts and the M254 Blackwell-reference 4-class benchmark results for the
 * core metric "Verified useful outcomes / Total compute cost".
 *
 * Honesty boundaries:
 * - CPU_LIVE is the sole live execution substrate.
 * - All cost figures are deterministic CPU model units, not commercial savings.
 * - Blackwell reference slots stay NOT_MEASURED_ON_GPU with measuredBlackwellMetrics null.
 * - Virtual Silicon is SIMULATION_ONLY, evidence only, and can never override the CPU gate.
 * - Live host wall-clock timings are reported separately and never enter a hashed digest.
 */
import { createHash } from "node:crypto";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type WorkloadClass,
} from "./recursive-cost-harness";
import { runBlackwellReferenceSuite } from "./blackwell-reference-suite";

export const M256_SCHEMA_VERSION = "m256-verified-cost-ledger-v1" as const;
export const M256_MILESTONE = "M256" as const;
export const M256_PLANE = "OPTIMIZER_PLANE" as const;
export const M256_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M256_CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const M256_UNIT_QUALIFICATION = "DETERMINISTIC_CPU_MODEL_UNITS_NOT_COMMERCIAL_SAVINGS" as const;
export const M256_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const M256_LEDGER_WORKLOAD_CLASSES: readonly WorkloadClass[] = WORKLOAD_CLASSES;

// ---------------------------------------------------------------------------
// Canonical hashing helpers (key-sorted JSON, SHA-256)
// ---------------------------------------------------------------------------

export function m256StableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => m256StableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + m256StableStringify(obj[k])).join(",") + "}";
}

export function m256Sha256Json(value: unknown): string {
  return createHash("sha256").update(m256StableStringify(value)).digest("hex");
}

function round9(x: number): number {
  return Math.round(x * 1e9) / 1e9;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CanonicalAnchors {
  readonly archiveRootDigest: string;
  readonly portableModelRefDigest: string;
}

export interface GenesisInput {
  readonly schemaVersion: typeof M256_SCHEMA_VERSION;
  readonly canonicalAnchors: CanonicalAnchors;
  readonly m253HarnessManifestSha256: string;
  readonly m254SuiteManifestSha256: string;
}

export interface VerifiedCostLedgerEntryBody {
  readonly entryIndex: number;
  readonly prevEntrySha256: string;
  readonly workloadClass: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly m253ArtifactDigestSha256: string;
  readonly m254BenchmarkDigestSha256: string;
  readonly baselineJ: number;
  readonly optimizedJ: number;
  readonly deterministicJReductionRatio: number;
  readonly m254BaselineUnits: number;
  readonly m254StructuredUnits: number;
  readonly m254UnitReductionRatio: number;
  readonly unitQualification: typeof M256_UNIT_QUALIFICATION;
  readonly exactnessVerified: boolean;
  readonly monotoneInvariantHeld: boolean;
  readonly acceptanceEligibleForModelProof: boolean;
}

export interface VerifiedCostLedgerEntry extends VerifiedCostLedgerEntryBody {
  readonly entrySha256: string;
}

export interface LiveCpuSummaryMs {
  readonly substrate: "CPU_LIVE";
  readonly includedInDigest: false;
  readonly m253HarnessMs: number;
  readonly m254SuiteMs: number;
  readonly totalMs: number;
  readonly note: string;
}

export interface VerifiedCostLedgerManifest {
  readonly schemaVersion: typeof M256_SCHEMA_VERSION;
  readonly milestone: typeof M256_MILESTONE;
  readonly firstVertical: typeof M256_FIRST_VERTICAL;
  readonly plane: typeof M256_PLANE;
  readonly substrate: "CPU_LIVE";
  readonly canonicalAnchors: CanonicalAnchors;
  readonly upstreamBindings: {
    readonly m253HarnessManifestSha256: string;
    readonly m254SuiteManifestSha256: string;
  };
  readonly genesisSha256: string;
  readonly entries: readonly VerifiedCostLedgerEntry[];
  readonly entryCount: number;
  readonly chainTipSha256: string;
  readonly allEntriesExact: boolean;
  readonly allEntriesMonotone: boolean;
  readonly acceptancePosture: {
    readonly coreMetric: typeof M256_CORE_COMMERCIAL_METRIC;
    readonly repeatableIndependentlyVerifiedRequired: true;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  };
  readonly blackwellReferencePosture: {
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly measuredBlackwellMetrics: null;
    readonly fabricatedHardwareNumbers: false;
  };
  readonly honestyFooter: string;
  readonly ledgerManifestSha256: string;
  readonly liveCpuSummaryMs: LiveCpuSummaryMs;
}

export interface CostLedgerVerificationResult {
  readonly valid: boolean;
  readonly brokenAtIndex: number | null;
  readonly failureReason: string | null;
}

export interface CostLedgerVerificationOptions {
  /**
   * When true (default) the verifier re-runs the M253 harness and M254 suite and requires the
   * ledger's upstream bindings and per-class upstream digests to match the live upstream output.
   */
  readonly recomputeUpstream?: boolean;
}

// ---------------------------------------------------------------------------
// Hash construction
// ---------------------------------------------------------------------------

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function computeGenesisSha256(input: GenesisInput): string {
  return m256Sha256Json({
    schemaVersion: input.schemaVersion,
    canonicalAnchors: {
      archiveRootDigest: input.canonicalAnchors.archiveRootDigest,
      portableModelRefDigest: input.canonicalAnchors.portableModelRefDigest,
    },
    m253HarnessManifestSha256: input.m253HarnessManifestSha256,
    m254SuiteManifestSha256: input.m254SuiteManifestSha256,
  });
}

export function computeEntrySha256(body: VerifiedCostLedgerEntryBody): string {
  return m256Sha256Json({
    entryIndex: body.entryIndex,
    prevEntrySha256: body.prevEntrySha256,
    workloadClass: body.workloadClass,
    stateSignatureSha256: body.stateSignatureSha256,
    m253ArtifactDigestSha256: body.m253ArtifactDigestSha256,
    m254BenchmarkDigestSha256: body.m254BenchmarkDigestSha256,
    baselineJ: body.baselineJ,
    optimizedJ: body.optimizedJ,
    deterministicJReductionRatio: body.deterministicJReductionRatio,
    m254BaselineUnits: body.m254BaselineUnits,
    m254StructuredUnits: body.m254StructuredUnits,
    m254UnitReductionRatio: body.m254UnitReductionRatio,
    unitQualification: body.unitQualification,
    exactnessVerified: body.exactnessVerified,
    monotoneInvariantHeld: body.monotoneInvariantHeld,
    acceptanceEligibleForModelProof: body.acceptanceEligibleForModelProof,
  });
}

type ManifestSealBody = Omit<VerifiedCostLedgerManifest, "ledgerManifestSha256" | "liveCpuSummaryMs">;

export function computeLedgerManifestSha256(body: ManifestSealBody): string {
  return m256Sha256Json({
    schemaVersion: body.schemaVersion,
    milestone: body.milestone,
    firstVertical: body.firstVertical,
    plane: body.plane,
    substrate: body.substrate,
    canonicalAnchors: body.canonicalAnchors,
    upstreamBindings: body.upstreamBindings,
    genesisSha256: body.genesisSha256,
    entries: body.entries,
    entryCount: body.entryCount,
    chainTipSha256: body.chainTipSha256,
    allEntriesExact: body.allEntriesExact,
    allEntriesMonotone: body.allEntriesMonotone,
    acceptancePosture: body.acceptancePosture,
    virtualSiliconEvidence: body.virtualSiliconEvidence,
    blackwellReferencePosture: body.blackwellReferencePosture,
    honestyFooter: body.honestyFooter,
  });
}

const CANONICAL_ANCHORS: CanonicalAnchors = Object.freeze({
  archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
  portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
});

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

/** Run M253 + M254 on CPU_LIVE and build the SHA-256 hash-chained verified cost ledger. */
export function buildVerifiedCostLedger(): VerifiedCostLedgerManifest {
  const t0 = performance.now();
  const harness = runProductionExecutionHarness();
  const t1 = performance.now();
  const suite = runBlackwellReferenceSuite();
  const t2 = performance.now();

  const upstreamBindings = {
    m253HarnessManifestSha256: harness.harnessManifestSha256,
    m254SuiteManifestSha256: suite.suiteManifestSha256,
  };
  const genesisSha256 = computeGenesisSha256({
    schemaVersion: M256_SCHEMA_VERSION,
    canonicalAnchors: CANONICAL_ANCHORS,
    ...upstreamBindings,
  });

  const entries: VerifiedCostLedgerEntry[] = [];
  let prev = genesisSha256;
  M256_LEDGER_WORKLOAD_CLASSES.forEach((cls, i) => {
    const artifact = harness.artifacts.find((a) => a.workloadClass === cls);
    const bench = suite.classes.find((c) => c.classId === cls);
    if (!artifact || !bench) {
      throw new Error("M256 upstream result missing for workload class " + cls);
    }
    const exactnessVerified = artifact.exactnessVerified === true && bench.exactness.exactnessVerified === true;
    const monotoneInvariantHeld = artifact.monotoneInvariantHeld === true && artifact.finalJ <= artifact.baselineJ;
    const units = bench.deterministicBenchmarkUnits;
    const body: VerifiedCostLedgerEntryBody = {
      entryIndex: i,
      prevEntrySha256: prev,
      workloadClass: cls,
      stateSignatureSha256: artifact.stateSignatureSha256,
      m253ArtifactDigestSha256: artifact.artifactDigestSha256,
      m254BenchmarkDigestSha256: bench.benchmarkDigestSha256,
      baselineJ: artifact.baselineJ,
      optimizedJ: artifact.finalJ,
      deterministicJReductionRatio: artifact.deterministicCostReductionRatio,
      m254BaselineUnits: units.baselineUnits,
      m254StructuredUnits: units.structuredUnits,
      m254UnitReductionRatio: units.deterministicUnitReductionRatio,
      unitQualification: M256_UNIT_QUALIFICATION,
      exactnessVerified,
      monotoneInvariantHeld,
      acceptanceEligibleForModelProof:
        exactnessVerified && monotoneInvariantHeld && artifact.finalJ < artifact.baselineJ && units.structuredUnits < units.baselineUnits,
    };
    const entry: VerifiedCostLedgerEntry = Object.freeze({ ...body, entrySha256: computeEntrySha256(body) });
    entries.push(entry);
    prev = entry.entrySha256;
  });

  const chainTipSha256 = entries.length > 0 ? entries[entries.length - 1].entrySha256 : genesisSha256;
  const sealBody: ManifestSealBody = {
    schemaVersion: M256_SCHEMA_VERSION,
    milestone: M256_MILESTONE,
    firstVertical: M256_FIRST_VERTICAL,
    plane: M256_PLANE,
    substrate: "CPU_LIVE",
    canonicalAnchors: CANONICAL_ANCHORS,
    upstreamBindings: Object.freeze(upstreamBindings),
    genesisSha256,
    entries: Object.freeze(entries),
    entryCount: entries.length,
    chainTipSha256,
    allEntriesExact: entries.every((e) => e.exactnessVerified),
    allEntriesMonotone: entries.every((e) => e.monotoneInvariantHeld),
    acceptancePosture: Object.freeze({
      coreMetric: M256_CORE_COMMERCIAL_METRIC,
      repeatableIndependentlyVerifiedRequired: true as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    blackwellReferencePosture: Object.freeze({
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      measuredBlackwellMetrics: null,
      fabricatedHardwareNumbers: false as const,
    }),
    honestyFooter: M256_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...sealBody,
    ledgerManifestSha256: computeLedgerManifestSha256(sealBody),
    liveCpuSummaryMs: Object.freeze({
      substrate: "CPU_LIVE" as const,
      includedInDigest: false as const,
      m253HarnessMs: round9(t1 - t0),
      m254SuiteMs: round9(t2 - t1),
      totalMs: round9(t2 - t0),
      note: "Live host CPU wall-clock telemetry; excluded from genesisSha256, entrySha256, chainTipSha256 and ledgerManifestSha256.",
    }),
  });
}

// ---------------------------------------------------------------------------
// Tamper-evident chain verifier (fail-closed)
// ---------------------------------------------------------------------------

function fail(brokenAtIndex: number | null, failureReason: string): CostLedgerVerificationResult {
  return { valid: false, brokenAtIndex, failureReason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Verify the ledger chain end-to-end. Fails closed on a tampered, reordered or missing entry. */
export function verifyCostLedgerChain(
  ledgerInput: unknown,
  options: CostLedgerVerificationOptions = {},
): CostLedgerVerificationResult {
  try {
    if (!isRecord(ledgerInput)) return fail(null, "LEDGER_NOT_OBJECT");
    const ledger = ledgerInput as unknown as VerifiedCostLedgerManifest;
    if (ledger.schemaVersion !== M256_SCHEMA_VERSION) return fail(null, "SCHEMA_VERSION_MISMATCH");
    if (ledger.plane !== M256_PLANE || ledger.substrate !== "CPU_LIVE") return fail(null, "PLANE_OR_SUBSTRATE_MISMATCH");
    if (
      !isRecord(ledger.canonicalAnchors) ||
      ledger.canonicalAnchors.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
      ledger.canonicalAnchors.portableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST
    ) {
      return fail(null, "CANONICAL_ANCHOR_MISMATCH");
    }
    if (
      !isRecord(ledger.upstreamBindings) ||
      !SHA256_HEX.test(String(ledger.upstreamBindings.m253HarnessManifestSha256)) ||
      !SHA256_HEX.test(String(ledger.upstreamBindings.m254SuiteManifestSha256))
    ) {
      return fail(null, "UPSTREAM_BINDING_MALFORMED");
    }
    const expectedGenesis = computeGenesisSha256({
      schemaVersion: M256_SCHEMA_VERSION,
      canonicalAnchors: CANONICAL_ANCHORS,
      m253HarnessManifestSha256: ledger.upstreamBindings.m253HarnessManifestSha256,
      m254SuiteManifestSha256: ledger.upstreamBindings.m254SuiteManifestSha256,
    });
    if (ledger.genesisSha256 !== expectedGenesis) return fail(null, "GENESIS_MISMATCH");

    if (!Array.isArray(ledger.entries)) return fail(null, "ENTRIES_NOT_ARRAY");
    const entries = ledger.entries as readonly VerifiedCostLedgerEntry[];
    if (entries.length !== M256_LEDGER_WORKLOAD_CLASSES.length || ledger.entryCount !== entries.length) {
      return fail(entries.length < M256_LEDGER_WORKLOAD_CLASSES.length ? entries.length : null, "ENTRY_COUNT_MISMATCH");
    }

    let prev = expectedGenesis;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!isRecord(e)) return fail(i, "ENTRY_NOT_OBJECT");
      if (e.entryIndex !== i) return fail(i, "ENTRY_INDEX_MISMATCH");
      if (e.workloadClass !== M256_LEDGER_WORKLOAD_CLASSES[i]) return fail(i, "WORKLOAD_CLASS_ORDER_MISMATCH");
      if (e.prevEntrySha256 !== prev) return fail(i, "PREV_LINK_MISMATCH");
      if (e.unitQualification !== M256_UNIT_QUALIFICATION) return fail(i, "UNIT_QUALIFICATION_MISMATCH");
      const nums = [e.baselineJ, e.optimizedJ, e.deterministicJReductionRatio, e.m254BaselineUnits, e.m254StructuredUnits, e.m254UnitReductionRatio];
      if (!nums.every((n) => typeof n === "number" && Number.isFinite(n))) return fail(i, "NON_FINITE_COST_FIELD");
      if (computeEntrySha256(e) !== e.entrySha256) return fail(i, "ENTRY_DIGEST_MISMATCH");
      if (e.exactnessVerified !== true) return fail(i, "EXACTNESS_NOT_VERIFIED");
      if (e.monotoneInvariantHeld !== true) return fail(i, "MONOTONE_INVARIANT_BROKEN");
      if (!(e.optimizedJ <= e.baselineJ)) return fail(i, "OPTIMIZED_J_EXCEEDS_BASELINE");
      if (!(e.m254StructuredUnits < e.m254BaselineUnits)) return fail(i, "M254_UNITS_NOT_REDUCED");
      prev = e.entrySha256;
    }

    if (ledger.chainTipSha256 !== prev) return fail(entries.length - 1, "CHAIN_TIP_MISMATCH");
    if (ledger.allEntriesExact !== true || ledger.allEntriesMonotone !== true) return fail(null, "AGGREGATE_FLAG_MISMATCH");

    const ap = ledger.acceptancePosture;
    if (
      !isRecord(ap) ||
      ap.coreMetric !== M256_CORE_COMMERCIAL_METRIC ||
      ap.repeatableIndependentlyVerifiedRequired !== true ||
      ap.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
      ap.claimedAchievedSavings !== false ||
      ap.acquisitionGate !== "LOCKED (0 of 5)"
    ) {
      return fail(null, "ACCEPTANCE_POSTURE_MISMATCH");
    }
    const vs = ledger.virtualSiliconEvidence;
    if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) {
      return fail(null, "VIRTUAL_SILICON_POSTURE_MISMATCH");
    }
    const bp = ledger.blackwellReferencePosture;
    if (
      !isRecord(bp) ||
      bp.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU" ||
      bp.gpuAvailability !== "NOT_AVAILABLE" ||
      bp.measuredBlackwellMetrics !== null ||
      bp.fabricatedHardwareNumbers !== false
    ) {
      return fail(null, "BLACKWELL_POSTURE_MISMATCH");
    }
    if (ledger.honestyFooter !== M256_HONESTY_FOOTER) return fail(null, "HONESTY_FOOTER_MISMATCH");
    if (computeLedgerManifestSha256(ledger) !== ledger.ledgerManifestSha256) return fail(null, "LEDGER_MANIFEST_DIGEST_MISMATCH");

    if (options.recomputeUpstream !== false) {
      const harness = runProductionExecutionHarness();
      const suite = runBlackwellReferenceSuite();
      if (harness.harnessManifestSha256 !== ledger.upstreamBindings.m253HarnessManifestSha256) {
        return fail(null, "M253_UPSTREAM_BINDING_MISMATCH");
      }
      if (suite.suiteManifestSha256 !== ledger.upstreamBindings.m254SuiteManifestSha256) {
        return fail(null, "M254_UPSTREAM_BINDING_MISMATCH");
      }
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const artifact = harness.artifacts.find((a) => a.workloadClass === e.workloadClass);
        const bench = suite.classes.find((c) => c.classId === e.workloadClass);
        if (!artifact || !bench) return fail(i, "UPSTREAM_CLASS_MISSING");
        if (
          artifact.artifactDigestSha256 !== e.m253ArtifactDigestSha256 ||
          artifact.stateSignatureSha256 !== e.stateSignatureSha256 ||
          artifact.baselineJ !== e.baselineJ ||
          artifact.finalJ !== e.optimizedJ
        ) {
          return fail(i, "M253_UPSTREAM_ENTRY_MISMATCH");
        }
        if (
          bench.benchmarkDigestSha256 !== e.m254BenchmarkDigestSha256 ||
          bench.deterministicBenchmarkUnits.baselineUnits !== e.m254BaselineUnits ||
          bench.deterministicBenchmarkUnits.structuredUnits !== e.m254StructuredUnits
        ) {
          return fail(i, "M254_UPSTREAM_ENTRY_MISMATCH");
        }
      }
    }
    return { valid: true, brokenAtIndex: null, failureReason: null };
  } catch (err) {
    return fail(null, "VERIFIER_EXCEPTION: " + (err instanceof Error ? err.message : String(err)));
  }
}
