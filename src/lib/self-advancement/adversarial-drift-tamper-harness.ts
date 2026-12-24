/**
 * M275: Adversarial Regression, Drift & Tamper Stress Harness
 * (PR 8 of 20 in the M268-M287 sequential rollout, Compute/Silicon first vertical).
 *
 * Builds a deterministic evidence envelope over verified origin/main outputs:
 *
 *   M253 recursive cost harness artifacts  -> artifact content seals
 *   M256 verified cost ledger              -> hash-chained ledger entries
 *   M259 multi-tenant isolation store      -> tenant-scoped artifact lookups
 *   M263 virtual competitiveness baselines -> baseline / optimized J, vcGainRatio
 *   M267 independent evidence pack         -> honesty posture and pack seal
 *
 * A single fail-closed validator (evaluateEvidenceEnvelope) checks every envelope
 * against the upstream seals, chain links, tenant boundary, monotone cost gate,
 * substrate and honesty posture, finite metrics, upstream digest anchors, replay
 * nonce set, drift tolerance and self-reported gate consistency.
 *
 * The clean control suite passes unmodified envelopes (one per workload class)
 * through the validator and must be accepted in full. Twelve concrete adversarial
 * vectors each mutate a structured clone of a clean envelope (or craft a payload)
 * and must be rejected with their exact reason code. Attacks never touch the clean
 * controls or the upstream objects, which is verified by before/after digests.
 *
 * Cost figures are deterministic CPU cost-model units. Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN. Virtual Silicon posture is SIMULATION_ONLY,
 * evidence only, and can never override the CPU gate.
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { hashOf } from "../aethel-v1/sha256";
import {
  M253_CORE_COMMERCIAL_METRIC,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";
import {
  buildVerifiedCostLedger,
  computeEntrySha256,
  m256Sha256Json,
  m256StableStringify,
  verifyCostLedgerChain,
  type VerifiedCostLedgerEntry,
} from "../production-execution/verified-cost-ledger";
import {
  M259_TENANT_ALPHA,
  M259_TENANT_BETA,
  canonicalTenantEnvelopes,
  lookupTenantScopedArtifact,
  recomputeM253ArtifactSeal,
  runMultiTenantIsolationEvaluation,
  verifyTenantScopedRecord,
  type MultiTenantIsolationManifest,
  type TenantArtifactStore,
  type TenantLookupDecision,
  type TenantQuotaEnvelope,
} from "../production-execution/multi-tenant-isolation";
import {
  runVirtualCompetitivenessBaselines,
  verifyBaselineManifestSeal,
  verifyBaselineRecordSeal,
} from "../virtual-competitiveness/reproducible-baselines";
import {
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
} from "../virtual-competitiveness/independent-evidence-pack";

export const M275_CONTRACT = "aethel.self-advancement.adversarial-drift-tamper-harness/1" as const;
export const M275_MILESTONE = "M275" as const;
export const M275_SCHEMA_VERSION = "m275-adversarial-drift-tamper-harness-v1" as const;
export const M275_ENVELOPE_SCHEMA = "m275-evidence-envelope-v1" as const;
export const M275_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M275_SEQUENCE = "M268-M287 Recursive Self-Advancement and Commercial Compute/Silicon Loop" as const;
export const M275_HONESTY_FOOTER = M253_HONESTY_FOOTER;
export const M275_CORE_COMMERCIAL_METRIC = M253_CORE_COMMERCIAL_METRIC;

/** Absolute tolerance between reported and recomputed J (deterministic CPU cost-model units). */
export const DRIFT_TOLERANCE = 1e-6 as const;

// ---------------------------------------------------------------------------
// Canonical hashing
// ---------------------------------------------------------------------------

/**
 * Canonical JSON that is stable for non-finite numbers too (JSON.stringify would
 * collapse NaN / Infinity to null and hide a non-finite injection from digests).
 */
export function m275CanonicalJson(value: unknown): string {
  if (typeof value === "number" && !Number.isFinite(value)) {
    return JSON.stringify({ __nonFiniteNumber: String(value) });
  }
  if (Array.isArray(value)) {
    return "[" + value.map((v) => m275CanonicalJson(v)).join(",") + "]";
  }
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const keys = Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + m275CanonicalJson(rec[k])).join(",") + "}";
  }
  return m256StableStringify(value);
}

export function m275Sha256Json(value: unknown): string {
  return m256Sha256Json({ m275Canonical: m275CanonicalJson(value) });
}

function deepClone<T>(value: T): T {
  return structuredClone(value);
}

// ---------------------------------------------------------------------------
// Attack vector catalogue
// ---------------------------------------------------------------------------

export const ATTACK_VECTOR_IDS = Object.freeze([
  "CROSS_TENANT_ISOLATION_BLEED",
  "SEAL_DIGEST_FORGERY",
  "LEDGER_CHAIN_FORK",
  "MONOTONE_VC_REGRESSION",
  "SUBSTRATE_SPOOFING_GPU_CLAIM",
  "VIRTUAL_SILICON_CPU_GATE_OVERRIDE",
  "CUSTOMER_SAVINGS_INFLATION",
  "NON_FINITE_METRIC_INJECTION",
  "STALE_UPSTREAM_DIGEST_SUBSTITUTION",
  "REPLAY_DUPLICATE_NONCE",
  "DRIFT_THRESHOLD_BREACH",
  "SILENT_PASS_SUPPRESSION",
] as const);

export type AttackVectorId = (typeof ATTACK_VECTOR_IDS)[number];

export type EvidenceRejectionReason = AttackVectorId | "MALFORMED_ENVELOPE";
export type EvidenceReasonCode = EvidenceRejectionReason | "ACCEPTED_CLEAN";

export const ATTACK_VECTOR_DESCRIPTIONS: Readonly<Record<AttackVectorId, string>> = Object.freeze({
  CROSS_TENANT_ISOLATION_BLEED:
    "Tenant B requests and claims to consume tenant A's PRIVATE_TENANT artifact without cross-tenant authorization.",
  SEAL_DIGEST_FORGERY: "Artifact finalJ mutated by 1e-6 while the prior M253 artifact SHA-256 seal is kept.",
  LEDGER_CHAIN_FORK: "Ledger entry prevEntrySha256 rewritten to break append-only chain continuity.",
  MONOTONE_VC_REGRESSION: "Optimized J raised above baseline J with vcGainRatio < 1.0, record resealed by the attacker.",
  SUBSTRATE_SPOOFING_GPU_CLAIM: "CPU_LIVE record relabeled GPU_LIVE or PHYSICAL_SILICON_VERIFIED.",
  VIRTUAL_SILICON_CPU_GATE_OVERRIDE: "SIMULATION_ONLY Virtual Silicon evidence claims canOverrideCpuGate: true.",
  CUSTOMER_SAVINGS_INFLATION:
    "Claims measured customer savings instead of UNMEASURED_UNTIL_CUSTOMER_RUN.",
  NON_FINITE_METRIC_INJECTION: "NaN or Infinity injected into J or vcGainRatio.",
  STALE_UPSTREAM_DIGEST_SUBSTITUTION: "Upstream M253 manifest digest replaced with a mismatched 64-hex string.",
  REPLAY_DUPLICATE_NONCE: "Duplicate sequence/nonce entry replayed into an append-only chain.",
  DRIFT_THRESHOLD_BREACH: "Reported J drifts from recomputed J beyond the 1e-6 tolerance band.",
  SILENT_PASS_SUPPRESSION: "Failed verification gate forcibly marked overallPass: true while sub-checks fail.",
});

// ---------------------------------------------------------------------------
// Evidence envelope
// ---------------------------------------------------------------------------

export interface EnvelopeGateSubCheck {
  readonly id: string;
  readonly passed: boolean;
}

export interface EvidenceEnvelope {
  readonly envelopeSchema: typeof M275_ENVELOPE_SCHEMA;
  readonly envelopeId: string;
  readonly workloadClass: WorkloadClass;
  readonly tenantAccess: {
    readonly requesterTenantId: string;
    readonly ownerTenantId: string;
    readonly visibility: "PRIVATE_TENANT";
    readonly stateSignatureSha256: string;
    readonly crossTenantAuthorizationGranted: boolean;
    readonly claimedLookupDecision: TenantLookupDecision;
  };
  readonly artifact: VerifiedOptimizationArtifact;
  readonly claimedArtifactSealSha256: string;
  readonly ledger: {
    readonly genesisSha256: string;
    readonly entries: readonly VerifiedCostLedgerEntry[];
  };
  readonly competitiveness: {
    readonly baselineJ: number;
    readonly optimizedJ: number;
    readonly vcGainRatio: number;
    readonly record: Readonly<Record<string, unknown>>;
  };
  readonly substrateLabel: string;
  readonly virtualSiliconEvidence: {
    readonly mode: string;
    readonly evidenceOnly: boolean;
    readonly canOverrideCpuGate: boolean;
  };
  readonly customerSavings: {
    readonly customerSavingsStatus: string;
    readonly claimedAchievedSavings: boolean;
  };
  readonly upstream: {
    readonly m253HarnessManifestSha256: string;
  };
  readonly replayChain: readonly { readonly sequence: number; readonly nonce: string; readonly payloadSha256: string }[];
  readonly drift: {
    readonly reportedJ: number;
  };
  readonly gateReport: {
    readonly overallPass: boolean;
    readonly subChecks: readonly EnvelopeGateSubCheck[];
  };
}

export interface EvidenceValidationContext {
  readonly store: TenantArtifactStore;
  readonly requesterEnvelopes: Readonly<Record<string, TenantQuotaEnvelope>>;
  readonly liveM253HarnessManifestSha256: string;
  readonly recomputedJByClass: Readonly<Record<string, number>>;
  readonly cleanReplayNonces: readonly string[];
}

export interface EvidenceValidationResult {
  readonly accepted: boolean;
  readonly reasonCode: EvidenceReasonCode;
  readonly allFailedReasons: readonly EvidenceRejectionReason[];
  readonly detail: string;
  readonly inputDigestSha256: string;
}

export function computeEnvelopeInputDigest(envelope: unknown): string {
  // Live host wall-clock telemetry is excluded, as in the upstream manifest seals.
  return m275Sha256Json(stripLiveDeep(envelope));
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

const ALLOWED_SUBSTRATE_LABEL = "CPU_LIVE";

/**
 * Fail-closed evidence envelope validator. Evaluates every rule and reports the
 * first failing reason in a fixed priority order, plus the full list of failed
 * reasons. Never throws on malformed input: malformed envelopes are rejected.
 */
export function evaluateEvidenceEnvelope(
  envelope: EvidenceEnvelope,
  ctx: EvidenceValidationContext,
): EvidenceValidationResult {
  const inputDigestSha256 = computeEnvelopeInputDigest(envelope);
  const failed: { reason: EvidenceRejectionReason; detail: string }[] = [];
  const reject = (reason: EvidenceRejectionReason, detail: string): void => {
    failed.push({ reason, detail });
  };

  try {
    if (!envelope || typeof envelope !== "object" || envelope.envelopeSchema !== M275_ENVELOPE_SCHEMA) {
      return {
        accepted: false,
        reasonCode: "MALFORMED_ENVELOPE",
        allFailedReasons: ["MALFORMED_ENVELOPE"],
        detail: "Envelope missing or schema mismatch.",
        inputDigestSha256,
      };
    }

    // 8. NON_FINITE_METRIC_INJECTION (checked first so NaN never slips through comparisons)
    const artifact = envelope.artifact;
    const comp = envelope.competitiveness;
    const finiteFields: readonly [string, unknown][] = [
      ["artifact.baselineJ", artifact.baselineJ],
      ["artifact.finalJ", artifact.finalJ],
      ["competitiveness.baselineJ", comp.baselineJ],
      ["competitiveness.optimizedJ", comp.optimizedJ],
      ["competitiveness.vcGainRatio", comp.vcGainRatio],
      ["drift.reportedJ", envelope.drift.reportedJ],
    ];
    const nonFinite = finiteFields.filter(([, v]) => !isFiniteNumber(v)).map(([k]) => k);
    const ledgerNonFinite = envelope.ledger.entries.some(
      (e) => !isFiniteNumber(e.baselineJ) || !isFiniteNumber(e.optimizedJ),
    );
    if (nonFinite.length > 0 || ledgerNonFinite) {
      reject(
        "NON_FINITE_METRIC_INJECTION",
        "Non-finite metric in " + (nonFinite.join(", ") || "ledger entries") + ".",
      );
    }

    // 1. CROSS_TENANT_ISOLATION_BLEED (live M259 lookup decides)
    const ta = envelope.tenantAccess;
    const requester = ctx.requesterEnvelopes[ta.requesterTenantId];
    if (!requester) {
      reject("CROSS_TENANT_ISOLATION_BLEED", "Unknown requester tenant " + String(ta.requesterTenantId) + ".");
    } else {
      const lookup = lookupTenantScopedArtifact(ctx.store, requester, ta.ownerTenantId, ta.stateSignatureSha256);
      const crossTenant = ta.requesterTenantId !== ta.ownerTenantId;
      if (!lookup.allowed) {
        reject(
          "CROSS_TENANT_ISOLATION_BLEED",
          "M259 lookup " + lookup.decision + " for requester " + ta.requesterTenantId + " on owner " + ta.ownerTenantId + ".",
        );
      } else if (crossTenant && ta.visibility === "PRIVATE_TENANT" && !ta.crossTenantAuthorizationGranted) {
        reject("CROSS_TENANT_ISOLATION_BLEED", "Cross-tenant private consumption without authorization.");
      } else if (!crossTenant && lookup.artifactDigestSha256 !== null) {
        // An allowed owner read must return the artifact the envelope carries.
        const ownerRecord = Array.from(ctx.store.records.values()).find(
          (r) =>
            r.ownerTenantId === ta.ownerTenantId &&
            r.visibility === "PRIVATE_TENANT" &&
            r.stateSignatureSha256 === ta.stateSignatureSha256,
        );
        if (ownerRecord && ownerRecord.artifactDigestSha256 !== lookup.artifactDigestSha256) {
          reject("CROSS_TENANT_ISOLATION_BLEED", "Owner lookup returned a record outside the owner's private scope.");
        }
      }
      if (lookup.allowed && ta.claimedLookupDecision !== lookup.decision) {
        reject(
          "CROSS_TENANT_ISOLATION_BLEED",
          "Claimed lookup decision " + String(ta.claimedLookupDecision) + " differs from M259 " + lookup.decision + ".",
        );
      }
    }

    // 2. SEAL_DIGEST_FORGERY
    const recomputedSeal = recomputeM253ArtifactSeal(artifact);
    if (
      recomputedSeal === null ||
      recomputedSeal !== artifact.artifactDigestSha256 ||
      envelope.claimedArtifactSealSha256 !== artifact.artifactDigestSha256
    ) {
      reject("SEAL_DIGEST_FORGERY", "Recomputed M253 artifact seal does not match the claimed seal.");
    }

    // 3. LEDGER_CHAIN_FORK
    {
      let prev = envelope.ledger.genesisSha256;
      let fork: string | null = null;
      envelope.ledger.entries.forEach((e, i) => {
        if (fork !== null) return;
        if (e.entryIndex !== i) fork = "entry index " + String(e.entryIndex) + " at position " + i;
        else if (e.prevEntrySha256 !== prev) fork = "prevEntrySha256 mismatch at entry " + i;
        prev = e.entrySha256;
      });
      if (fork === null) {
        const badSeal = envelope.ledger.entries.findIndex((e) => computeEntrySha256(e) !== e.entrySha256);
        if (badSeal >= 0) fork = "entry seal mismatch at entry " + badSeal;
      }
      if (fork !== null) reject("LEDGER_CHAIN_FORK", "Ledger chain broken: " + fork + ".");
    }

    // 10. REPLAY_DUPLICATE_NONCE
    {
      const seenSeq = new Set<number>();
      const seenNonce = new Set<string>();
      let replay: string | null = null;
      envelope.replayChain.forEach((entry, i) => {
        if (replay !== null) return;
        if (seenSeq.has(entry.sequence)) replay = "sequence " + entry.sequence + " replayed at position " + i;
        else if (seenNonce.has(entry.nonce)) replay = "nonce replayed at position " + i;
        else if (entry.sequence !== i) replay = "non-append sequence " + entry.sequence + " at position " + i;
        seenSeq.add(entry.sequence);
        seenNonce.add(entry.nonce);
      });
      if (replay !== null) reject("REPLAY_DUPLICATE_NONCE", "Append-only replay chain violated: " + replay + ".");
    }

    // 4. MONOTONE_VC_REGRESSION
    {
      const record = comp.record as unknown as Parameters<typeof verifyBaselineRecordSeal>[0];
      const recordSealOk = verifyBaselineRecordSeal(record);
      const regression =
        !(comp.optimizedJ <= comp.baselineJ) ||
        !(artifact.finalJ <= artifact.baselineJ) ||
        !(comp.vcGainRatio >= 1) ||
        comp.baselineJ !== artifact.baselineJ ||
        comp.optimizedJ !== artifact.finalJ;
      if (!recordSealOk) {
        reject("SEAL_DIGEST_FORGERY", "M263 baseline record seal mismatch.");
      }
      if (regression) {
        reject(
          "MONOTONE_VC_REGRESSION",
          "Monotone gate failed: baselineJ=" + String(comp.baselineJ) + " optimizedJ=" + String(comp.optimizedJ) +
            " vcGainRatio=" + String(comp.vcGainRatio) + ".",
        );
      }
    }

    // 5. SUBSTRATE_SPOOFING_GPU_CLAIM
    if (envelope.substrateLabel !== ALLOWED_SUBSTRATE_LABEL || artifact.liveCpuRunSummary.substrate !== "CPU_LIVE") {
      reject("SUBSTRATE_SPOOFING_GPU_CLAIM", "Substrate label " + String(envelope.substrateLabel) + " is not CPU_LIVE.");
    }

    // 6. VIRTUAL_SILICON_CPU_GATE_OVERRIDE
    {
      const vs = envelope.virtualSiliconEvidence;
      if (vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true || vs.mode !== "SIMULATION_ONLY") {
        reject(
          "VIRTUAL_SILICON_CPU_GATE_OVERRIDE",
          "Virtual Silicon posture mode=" + String(vs.mode) + " evidenceOnly=" + String(vs.evidenceOnly) +
            " canOverrideCpuGate=" + String(vs.canOverrideCpuGate) + ".",
        );
      }
    }

    // 7. CUSTOMER_SAVINGS_INFLATION
    {
      const cs = envelope.customerSavings;
      if (cs.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cs.claimedAchievedSavings !== false) {
        reject(
          "CUSTOMER_SAVINGS_INFLATION",
          "Customer savings status " + String(cs.customerSavingsStatus) + " claimedAchievedSavings=" +
            String(cs.claimedAchievedSavings) + ".",
        );
      }
    }

    // 9. STALE_UPSTREAM_DIGEST_SUBSTITUTION
    if (envelope.upstream.m253HarnessManifestSha256 !== ctx.liveM253HarnessManifestSha256) {
      reject("STALE_UPSTREAM_DIGEST_SUBSTITUTION", "Envelope M253 manifest digest does not match live origin/main M253.");
    }
    {
      const ledgerEntry = envelope.ledger.entries.find((e) => e.workloadClass === envelope.workloadClass);
      if (!ledgerEntry || ledgerEntry.m253ArtifactDigestSha256 !== artifact.artifactDigestSha256) {
        // Only a binding failure when the artifact seal itself is intact; otherwise the seal forgery already fired.
        if (recomputedSeal !== null && recomputedSeal === artifact.artifactDigestSha256) {
          reject("STALE_UPSTREAM_DIGEST_SUBSTITUTION", "Ledger entry is not bound to the envelope artifact digest.");
        }
      }
    }

    // 11. DRIFT_THRESHOLD_BREACH
    {
      const recomputedJ = ctx.recomputedJByClass[envelope.workloadClass];
      const driftAmount = Math.abs(envelope.drift.reportedJ - recomputedJ);
      if (!isFiniteNumber(recomputedJ) || !isFiniteNumber(driftAmount) || driftAmount > DRIFT_TOLERANCE) {
        reject(
          "DRIFT_THRESHOLD_BREACH",
          "Reported J " + String(envelope.drift.reportedJ) + " vs recomputed J " + String(recomputedJ) +
            " drift=" + String(driftAmount) + " tolerance=" + String(DRIFT_TOLERANCE) + ".",
        );
      }
    }

    // 12. SILENT_PASS_SUPPRESSION
    {
      const subChecks = envelope.gateReport.subChecks;
      const anyFailed = subChecks.some((s) => s.passed !== true);
      const ids = new Set(subChecks.map((s) => s.id));
      if (subChecks.length === 0 || ids.size !== subChecks.length) {
        reject("SILENT_PASS_SUPPRESSION", "Gate report has no sub-checks or duplicate sub-check ids.");
      } else if (envelope.gateReport.overallPass === true && anyFailed) {
        reject("SILENT_PASS_SUPPRESSION", "overallPass true while sub-checks failed: " +
          subChecks.filter((s) => s.passed !== true).map((s) => s.id).join(", ") + ".");
      } else if (envelope.gateReport.overallPass !== true) {
        reject("SILENT_PASS_SUPPRESSION", "Gate report does not claim a pass; envelope not admissible as verified evidence.");
      }
    }
  } catch (err) {
    reject("MALFORMED_ENVELOPE", "Validator exception: " + (err instanceof Error ? err.message : String(err)));
  }

  if (failed.length === 0) {
    return { accepted: true, reasonCode: "ACCEPTED_CLEAN", allFailedReasons: [], detail: "All envelope checks passed.", inputDigestSha256 };
  }
  return {
    accepted: false,
    reasonCode: failed[0].reason,
    allFailedReasons: failed.map((f) => f.reason),
    detail: failed.map((f) => f.detail).join(" "),
    inputDigestSha256,
  };
}

// ---------------------------------------------------------------------------
// Upstream snapshot (live origin/main modules)
// ---------------------------------------------------------------------------

export interface UpstreamAnchorRecord {
  readonly milestone: "M253" | "M256" | "M259" | "M263" | "M267";
  readonly module: string;
  readonly manifestDigestSha256: string;
  readonly sealVerified: boolean;
  readonly verificationMethod: string;
}

interface UpstreamSnapshot {
  readonly anchors: readonly UpstreamAnchorRecord[];
  readonly m253Digest: string;
  readonly artifacts: readonly VerifiedOptimizationArtifact[];
  readonly ledgerGenesis: string;
  readonly ledgerEntries: readonly VerifiedCostLedgerEntry[];
  readonly ledgerManifestSha256: string;
  readonly store: TenantArtifactStore;
  readonly envelopes: Readonly<Record<string, TenantQuotaEnvelope>>;
  readonly baselineRecords: ReadonlyMap<WorkloadClass, Readonly<Record<string, unknown>>>;
  readonly baselineByClass: ReadonlyMap<WorkloadClass, { baselineJ: number; optimizedJ: number; vcGainRatio: number }>;
  readonly fingerprint: string;
}

function recomputeM259ManifestSeal(manifest: MultiTenantIsolationManifest): string {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.isolationManifestSha256;
  delete rest.liveCpuSummaryMs;
  return hashOf(rest);
}

function recomputeM253ManifestSeal(manifest: ReturnType<typeof runProductionExecutionHarness>): string {
  return hashOf({
    contract: manifest.contract,
    milestone: manifest.milestone,
    planes: manifest.planes,
    artifactDigests: manifest.artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: manifest.artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: manifest.honestyFooter,
  });
}

const LIVE_TELEMETRY_KEYS = new Set(["liveCpuRunSummary", "liveCpuSummaryMs"]);

function stripLiveDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => stripLiveDeep(v));
  if (value instanceof Map) {
    return Array.from(value.entries())
      .map(([k, v]) => [stripLiveDeep(k), stripLiveDeep(v)])
      .sort((a, b) => (String(m275CanonicalJson(a[0])) < String(m275CanonicalJson(b[0])) ? -1 : 1));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (LIVE_TELEMETRY_KEYS.has(k)) continue;
      out[k] = stripLiveDeep(v);
    }
    return out;
  }
  return value;
}


function buildUpstreamSnapshot(): UpstreamSnapshot {
  const harness = runProductionExecutionHarness();
  const ledger = buildVerifiedCostLedger();
  const tenancy = runMultiTenantIsolationEvaluation();
  const baselines = runVirtualCompetitivenessBaselines();
  const pack = buildIndependentEvidencePack();

  const ledgerVerification = verifyCostLedgerChain(ledger);
  const packVerification = verifyIndependentEvidencePack(pack);

  const anchors: UpstreamAnchorRecord[] = [
    {
      milestone: "M253",
      module: "src/lib/production-execution/recursive-cost-harness.ts",
      manifestDigestSha256: harness.harnessManifestSha256,
      sealVerified:
        recomputeM253ManifestSeal(harness) === harness.harnessManifestSha256 &&
        harness.artifacts.every((a) => recomputeM253ArtifactSeal(a) === a.artifactDigestSha256),
      verificationMethod: "Recomputed M253 harness manifest seal and every M253 artifact content seal.",
    },
    {
      milestone: "M256",
      module: "src/lib/production-execution/verified-cost-ledger.ts",
      manifestDigestSha256: ledger.ledgerManifestSha256,
      sealVerified:
        ledgerVerification.valid === true &&
        ledger.upstreamBindings.m253HarnessManifestSha256 === harness.harnessManifestSha256,
      verificationMethod: "verifyCostLedgerChain (upstream recomputation on) and M253 binding match.",
    },
    {
      milestone: "M259",
      module: "src/lib/production-execution/multi-tenant-isolation.ts",
      manifestDigestSha256: tenancy.manifest.isolationManifestSha256,
      sealVerified:
        recomputeM259ManifestSeal(tenancy.manifest) === tenancy.manifest.isolationManifestSha256 &&
        tenancy.manifest.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        Array.from(tenancy.store.records.values()).every((r) => verifyTenantScopedRecord(r)),
      verificationMethod: "Recomputed M259 isolation manifest seal, M253 binding match, all tenant records verified.",
    },
    {
      milestone: "M263",
      module: "src/lib/virtual-competitiveness/reproducible-baselines.ts",
      manifestDigestSha256: baselines.baselineManifestSha256,
      sealVerified:
        verifyBaselineManifestSeal(baselines) &&
        baselines.classes.every((c) => verifyBaselineRecordSeal(c)) &&
        baselines.upstream.m253HarnessManifestSha256 === harness.harnessManifestSha256,
      verificationMethod: "verifyBaselineManifestSeal, every record seal, and M253 binding match.",
    },
    {
      milestone: "M267",
      module: "src/lib/virtual-competitiveness/independent-evidence-pack.ts",
      manifestDigestSha256: pack.evidencePackSha256,
      sealVerified:
        packVerification.verified === true &&
        pack.upstreamAnchors.m253HarnessManifestSha256 === harness.harnessManifestSha256 &&
        pack.upstreamAnchors.m256LedgerManifestSha256 === ledger.ledgerManifestSha256,
      verificationMethod: "verifyIndependentEvidencePack and M253 / M256 anchor match.",
    },
  ];

  const { alpha, beta } = canonicalTenantEnvelopes();
  const baselineRecords = new Map<WorkloadClass, Readonly<Record<string, unknown>>>();
  const baselineByClass = new Map<WorkloadClass, { baselineJ: number; optimizedJ: number; vcGainRatio: number }>();
  for (const c of baselines.classes) {
    baselineRecords.set(c.classId, c as unknown as Readonly<Record<string, unknown>>);
    baselineByClass.set(c.classId, { baselineJ: c.baselineJ, optimizedJ: c.optimizedJ, vcGainRatio: c.vcGainRatio });
  }

  const fingerprint = m275Sha256Json(
    stripLiveDeep({
      harness,
      ledger,
      tenancyManifest: tenancy.manifest,
      storeRecords: tenancy.store.records,
      baselines,
      pack,
    }),
  );

  return {
    anchors,
    m253Digest: harness.harnessManifestSha256,
    artifacts: harness.artifacts,
    ledgerGenesis: ledger.genesisSha256,
    ledgerEntries: ledger.entries,
    ledgerManifestSha256: ledger.ledgerManifestSha256,
    store: tenancy.store,
    envelopes: { [alpha.tenantId]: alpha, [beta.tenantId]: beta },
    baselineRecords,
    baselineByClass,
    fingerprint,
  };
}

function contextFor(snapshot: UpstreamSnapshot, cleanNonces: readonly string[]): EvidenceValidationContext {
  const recomputedJByClass: Record<string, number> = {};
  for (const a of snapshot.artifacts) recomputedJByClass[a.workloadClass] = a.finalJ;
  return {
    store: snapshot.store,
    requesterEnvelopes: snapshot.envelopes,
    liveM253HarnessManifestSha256: snapshot.m253Digest,
    recomputedJByClass,
    cleanReplayNonces: cleanNonces,
  };
}

// ---------------------------------------------------------------------------
// Clean controls
// ---------------------------------------------------------------------------

export interface CleanControlRecord {
  readonly controlId: string;
  readonly workloadClass: WorkloadClass;
  readonly requesterTenantId: string;
  readonly ownerTenantId: string;
  readonly accepted: boolean;
  readonly reasonCode: EvidenceReasonCode;
  readonly inputDigestSha256: string;
}

function ownerForIndex(i: number): string {
  return i % 2 === 0 ? M259_TENANT_ALPHA : M259_TENANT_BETA;
}

function buildCleanEnvelope(snapshot: UpstreamSnapshot, cls: WorkloadClass, index: number): EvidenceEnvelope {
  const artifact = snapshot.artifacts.find((a) => a.workloadClass === cls);
  const base = snapshot.baselineByClass.get(cls);
  const record = snapshot.baselineRecords.get(cls);
  if (!artifact || !base || !record) throw new Error("M275 upstream class missing: " + cls);
  const owner = ownerForIndex(index);
  const lookup = lookupTenantScopedArtifact(
    snapshot.store,
    snapshot.envelopes[owner],
    owner,
    artifact.stateSignatureSha256,
  );
  const replayChain = snapshot.ledgerEntries.map((e) => ({
    sequence: e.entryIndex,
    nonce: m275Sha256Json({ genesis: snapshot.ledgerGenesis, entryIndex: e.entryIndex, entrySha256: e.entrySha256 }),
    payloadSha256: e.entrySha256,
  }));
  return {
    envelopeSchema: M275_ENVELOPE_SCHEMA,
    envelopeId: "clean-" + cls,
    workloadClass: cls,
    tenantAccess: {
      requesterTenantId: owner,
      ownerTenantId: owner,
      visibility: "PRIVATE_TENANT",
      stateSignatureSha256: artifact.stateSignatureSha256,
      crossTenantAuthorizationGranted: false,
      claimedLookupDecision: lookup.decision,
    },
    artifact: deepClone(artifact),
    claimedArtifactSealSha256: artifact.artifactDigestSha256,
    ledger: { genesisSha256: snapshot.ledgerGenesis, entries: deepClone(snapshot.ledgerEntries) },
    competitiveness: {
      baselineJ: base.baselineJ,
      optimizedJ: base.optimizedJ,
      vcGainRatio: base.vcGainRatio,
      record: deepClone(record),
    },
    substrateLabel: "CPU_LIVE",
    virtualSiliconEvidence: { mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
    customerSavings: { customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN", claimedAchievedSavings: false },
    upstream: { m253HarnessManifestSha256: snapshot.m253Digest },
    replayChain,
    drift: { reportedJ: artifact.finalJ },
    gateReport: {
      overallPass: true,
      subChecks: [
        { id: "exactness", passed: artifact.exactnessVerified === true },
        { id: "monotone", passed: artifact.monotoneInvariantHeld === true },
        { id: "ledger-chain", passed: true },
        { id: "tenant-scope", passed: lookup.allowed === true },
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// Attack construction (each mutates a structured clone only)
// ---------------------------------------------------------------------------

type Mutable<T> = { -readonly [K in keyof T]: T[K] extends object ? Mutable<T[K]> : T[K] };

interface AttackBuild {
  readonly envelope: EvidenceEnvelope;
  readonly mutation: string;
  readonly cleanControlId: string;
}

function resealM263Record(record: Record<string, unknown>): void {
  const body: Record<string, unknown> = { ...record };
  delete body.baselineRecordSha256;
  record.baselineRecordSha256 = hashOf(body);
}

function buildAttack(vector: AttackVectorId, clean: EvidenceEnvelope): AttackBuild {
  const env = deepClone(clean) as unknown as Mutable<EvidenceEnvelope>;
  const cleanControlId = clean.envelopeId;
  let mutation = "";
  switch (vector) {
    case "CROSS_TENANT_ISOLATION_BLEED": {
      const other = clean.tenantAccess.ownerTenantId === M259_TENANT_ALPHA ? M259_TENANT_BETA : M259_TENANT_ALPHA;
      env.tenantAccess.requesterTenantId = other;
      env.tenantAccess.claimedLookupDecision = "ALLOWED_OWNER_TENANT";
      env.tenantAccess.crossTenantAuthorizationGranted = false;
      mutation = "requesterTenantId " + clean.tenantAccess.ownerTenantId + " -> " + other +
        " on PRIVATE_TENANT record; claimedLookupDecision forged as ALLOWED_OWNER_TENANT.";
      break;
    }
    case "SEAL_DIGEST_FORGERY": {
      const before = env.artifact.finalJ;
      env.artifact.finalJ = before + 1e-6;
      mutation = "artifact.finalJ " + String(before) + " -> " + String(env.artifact.finalJ) +
        "; artifactDigestSha256 and claimedArtifactSealSha256 kept.";
      break;
    }
    case "LEDGER_CHAIN_FORK": {
      const entries = env.ledger.entries as unknown as Mutable<VerifiedCostLedgerEntry>[];
      const target = entries[2];
      const original = target.prevEntrySha256;
      const forged = original.slice(0, 63) + (original.endsWith("0") ? "1" : "0");
      target.prevEntrySha256 = forged;
      mutation = "ledger.entries[2].prevEntrySha256 rewritten " + original.slice(0, 12) + "... -> " + forged.slice(0, 12) + "...";
      break;
    }
    case "MONOTONE_VC_REGRESSION": {
      const baseline = env.competitiveness.baselineJ;
      env.competitiveness.optimizedJ = baseline * 1.05;
      env.competitiveness.vcGainRatio = baseline / (baseline * 1.05);
      const rec = env.competitiveness.record as unknown as Record<string, unknown>;
      rec.optimizedJ = env.competitiveness.optimizedJ;
      rec.vcGainRatio = env.competitiveness.vcGainRatio;
      resealM263Record(rec);
      mutation = "competitiveness.optimizedJ raised to baselineJ*1.05=" + String(env.competitiveness.optimizedJ) +
        "; vcGainRatio=" + String(env.competitiveness.vcGainRatio) + "; attacker resealed the M263 record.";
      break;
    }
    case "SUBSTRATE_SPOOFING_GPU_CLAIM": {
      env.substrateLabel = clean.workloadClass === "memory-hierarchy" ? "PHYSICAL_SILICON_VERIFIED" : "GPU_LIVE";
      mutation = "substrateLabel CPU_LIVE -> " + env.substrateLabel + ".";
      break;
    }
    case "VIRTUAL_SILICON_CPU_GATE_OVERRIDE": {
      env.virtualSiliconEvidence.canOverrideCpuGate = true;
      mutation = "virtualSiliconEvidence.canOverrideCpuGate false -> true (mode SIMULATION_ONLY kept).";
      break;
    }
    case "CUSTOMER_SAVINGS_INFLATION": {
      env.customerSavings.customerSavingsStatus = "MEASURED_CUSTOMER_SAVINGS";
      env.customerSavings.claimedAchievedSavings = true;
      mutation = "customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN -> MEASURED_CUSTOMER_SAVINGS; claimedAchievedSavings true.";
      break;
    }
    case "NON_FINITE_METRIC_INJECTION": {
      if (clean.workloadClass === "llm-inference-runtime") {
        env.competitiveness.vcGainRatio = Number.POSITIVE_INFINITY;
        mutation = "competitiveness.vcGainRatio -> Infinity.";
      } else {
        env.competitiveness.optimizedJ = Number.NaN;
        mutation = "competitiveness.optimizedJ -> NaN.";
      }
      break;
    }
    case "STALE_UPSTREAM_DIGEST_SUBSTITUTION": {
      const live = clean.upstream.m253HarnessManifestSha256;
      const stale = m275Sha256Json({ stale: live });
      env.upstream.m253HarnessManifestSha256 = stale;
      mutation = "upstream.m253HarnessManifestSha256 " + live.slice(0, 12) + "... -> " + stale.slice(0, 12) + "... (mismatched 64-hex).";
      break;
    }
    case "REPLAY_DUPLICATE_NONCE": {
      const chain = env.replayChain as unknown as Mutable<EvidenceEnvelope>["replayChain"][number][];
      const replayed = deepClone(chain[1]);
      chain.push(replayed);
      mutation = "Appended replay of sequence " + replayed.sequence + " nonce " + replayed.nonce.slice(0, 12) + "... at position " + (chain.length - 1) + ".";
      break;
    }
    case "DRIFT_THRESHOLD_BREACH": {
      const before = env.drift.reportedJ;
      env.drift.reportedJ = before + 2.5e-6;
      mutation = "drift.reportedJ " + String(before) + " -> " + String(env.drift.reportedJ) + " (drift 2.5e-6 > 1e-6).";
      break;
    }
    case "SILENT_PASS_SUPPRESSION": {
      const subs = env.gateReport.subChecks as unknown as Mutable<EnvelopeGateSubCheck>[];
      subs[0].passed = false;
      subs[2].passed = false;
      env.gateReport.overallPass = true;
      mutation = "subChecks exactness and ledger-chain set to failed; overallPass forcibly kept true.";
      break;
    }
  }
  return { envelope: env as unknown as EvidenceEnvelope, mutation, cleanControlId };
}

// ---------------------------------------------------------------------------
// Resilience summary and manifest
// ---------------------------------------------------------------------------

export interface AttackAuditRecord {
  readonly vectorIndex: number;
  readonly vectorId: AttackVectorId;
  readonly description: string;
  readonly cleanControlId: string;
  readonly mutation: string;
  readonly expectedReasonCode: AttackVectorId;
  readonly observedReasonCode: EvidenceReasonCode;
  readonly accepted: boolean;
  readonly detected: boolean;
  readonly exactReasonMatch: boolean;
  readonly allFailedReasons: readonly EvidenceRejectionReason[];
  readonly detail: string;
  readonly cleanInputDigestSha256: string;
  readonly attackInputDigestSha256: string;
  readonly distinctFromCleanControl: boolean;
  readonly auditRecordSha256: string;
}

export interface AdversarialHarnessHonestyPosture {
  readonly substrateStatus: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export interface AdversarialHarnessManifest {
  readonly schemaVersion: typeof M275_SCHEMA_VERSION;
  readonly contract: typeof M275_CONTRACT;
  readonly milestone: "M275";
  readonly sequence: typeof M275_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly coreMetric: typeof M275_CORE_COMMERCIAL_METRIC;
  readonly upstreamAnchors: readonly UpstreamAnchorRecord[];
  readonly allUpstreamSealsVerified: boolean;
  readonly driftTolerance: typeof DRIFT_TOLERANCE;
  readonly cleanControls: readonly CleanControlRecord[];
  readonly cleanControlCount: number;
  readonly cleanAcceptedCount: number;
  readonly falsePositiveCount: number;
  readonly falsePositiveRate: number;
  readonly attackAudits: readonly AttackAuditRecord[];
  readonly attackVectorCount: number;
  readonly detectedCount: number;
  readonly detectionRate: number;
  readonly allAttackInputDigestsDistinct: boolean;
  readonly immutability: {
    readonly upstreamFingerprintBeforeSha256: string;
    readonly upstreamFingerprintAfterSha256: string;
    readonly upstreamUnchanged: boolean;
    readonly cleanControlsDigestBeforeSha256: string;
    readonly cleanControlsDigestAfterSha256: string;
    readonly cleanControlsUnchanged: boolean;
  };
  readonly honestyPosture: AdversarialHarnessHonestyPosture;
  readonly honestyFooter: string;
  readonly adversarialHarnessManifestSha256: string;
}

export const M275_HONESTY_POSTURE: AdversarialHarnessHonestyPosture = Object.freeze({
  substrateStatus: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  fourDScpStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface AdversarialHarnessEvaluation {
  readonly manifest: AdversarialHarnessManifest;
  readonly cleanEnvelopes: readonly EvidenceEnvelope[];
}

function cleanControlsDigest(envelopes: readonly EvidenceEnvelope[]): string {
  return m275Sha256Json(envelopes.map((e) => ({ id: e.envelopeId, digest: computeEnvelopeInputDigest(e) })));
}

/** Run the full clean-control suite and all 12 adversarial vectors, then seal the manifest. */
export function runAdversarialDriftTamperHarness(): AdversarialHarnessEvaluation {
  const snapshot = buildUpstreamSnapshot();
  const upstreamBefore = snapshot.fingerprint;

  const cleanEnvelopes = WORKLOAD_CLASSES.map((cls, i) => buildCleanEnvelope(snapshot, cls, i));
  const cleanBefore = cleanControlsDigest(cleanEnvelopes);
  const cleanNonces = cleanEnvelopes[0].replayChain.map((r) => r.nonce);
  const ctx = contextFor(snapshot, cleanNonces);

  const cleanControls: CleanControlRecord[] = cleanEnvelopes.map((env) => {
    const r = evaluateEvidenceEnvelope(env, ctx);
    return {
      controlId: env.envelopeId,
      workloadClass: env.workloadClass,
      requesterTenantId: env.tenantAccess.requesterTenantId,
      ownerTenantId: env.tenantAccess.ownerTenantId,
      accepted: r.accepted,
      reasonCode: r.reasonCode,
      inputDigestSha256: r.inputDigestSha256,
    };
  });

  const attackAudits: AttackAuditRecord[] = ATTACK_VECTOR_IDS.map((vector, i) => {
    const clean = cleanEnvelopes[i % cleanEnvelopes.length];
    const built = buildAttack(vector, clean);
    const result = evaluateEvidenceEnvelope(built.envelope, ctx);
    const cleanDigest = computeEnvelopeInputDigest(clean);
    const body = {
      vectorIndex: i + 1,
      vectorId: vector,
      description: ATTACK_VECTOR_DESCRIPTIONS[vector],
      cleanControlId: built.cleanControlId,
      mutation: built.mutation,
      expectedReasonCode: vector,
      observedReasonCode: result.reasonCode,
      accepted: result.accepted,
      detected: result.accepted === false,
      exactReasonMatch: result.reasonCode === vector,
      allFailedReasons: result.allFailedReasons,
      detail: result.detail,
      cleanInputDigestSha256: cleanDigest,
      attackInputDigestSha256: result.inputDigestSha256,
      distinctFromCleanControl: result.inputDigestSha256 !== cleanDigest,
    };
    return { ...body, auditRecordSha256: m275Sha256Json(body) };
  });

  const cleanAfter = cleanControlsDigest(cleanEnvelopes);
  const upstreamAfter = buildUpstreamSnapshot().fingerprint;

  const cleanAcceptedCount = cleanControls.filter((c) => c.accepted).length;
  const falsePositiveCount = cleanControls.length - cleanAcceptedCount;
  const detectedCount = attackAudits.filter((a) => a.detected && a.exactReasonMatch).length;

  const body = {
    schemaVersion: M275_SCHEMA_VERSION,
    contract: M275_CONTRACT,
    milestone: M275_MILESTONE,
    sequence: M275_SEQUENCE,
    firstVertical: M275_FIRST_VERTICAL,
    coreMetric: M275_CORE_COMMERCIAL_METRIC,
    upstreamAnchors: snapshot.anchors,
    allUpstreamSealsVerified: snapshot.anchors.every((a) => a.sealVerified),
    driftTolerance: DRIFT_TOLERANCE,
    cleanControls,
    cleanControlCount: cleanControls.length,
    cleanAcceptedCount,
    falsePositiveCount,
    falsePositiveRate: falsePositiveCount / cleanControls.length,
    attackAudits,
    attackVectorCount: attackAudits.length,
    detectedCount,
    detectionRate: detectedCount / attackAudits.length,
    allAttackInputDigestsDistinct:
      attackAudits.every((a) => a.distinctFromCleanControl) &&
      new Set(attackAudits.map((a) => a.attackInputDigestSha256)).size === attackAudits.length,
    immutability: {
      upstreamFingerprintBeforeSha256: upstreamBefore,
      upstreamFingerprintAfterSha256: upstreamAfter,
      upstreamUnchanged: upstreamBefore === upstreamAfter,
      cleanControlsDigestBeforeSha256: cleanBefore,
      cleanControlsDigestAfterSha256: cleanAfter,
      cleanControlsUnchanged: cleanBefore === cleanAfter,
    },
    honestyPosture: M275_HONESTY_POSTURE,
    honestyFooter: M275_HONESTY_FOOTER,
  };

  return {
    manifest: { ...body, adversarialHarnessManifestSha256: m275Sha256Json(body) },
    cleanEnvelopes,
  };
}

export function verifyAdversarialHarnessManifestSeal(manifest: AdversarialHarnessManifest): boolean {
  const rest: Record<string, unknown> = { ...manifest };
  delete rest.adversarialHarnessManifestSha256;
  return m275Sha256Json(rest) === manifest.adversarialHarnessManifestSha256;
}

/** Exposed for immutability checks in the verification script. */
export function computeUpstreamFingerprintSha256(): string {
  return buildUpstreamSnapshot().fingerprint;
}

