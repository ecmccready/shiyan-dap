/**
 * M257 — Persistent Verified Optimization Artifact Registry.
 *
 * Reusable verified optimization artifacts produced by the M253 production execution and recursive
 * cost-reduction harness, indexed by the 11D workload state signature (stateSignatureSha256) with
 * secondary lookup by workloadClass and artifactDigestSha256.
 *
 * - Fail-closed admission: only exact, monotone, non-regressive, correctly sealed CPU_LIVE artifacts enter.
 * - Idempotent deduplication on (stateSignatureSha256, artifactDigestSha256); regressive replacements
 *   (candidate.finalJ > incumbent.finalJ) are rejected without mutating the registry.
 * - Deterministic snapshot persistence with snapshotDigestSha256; hydration re-validates every entry.
 * - No wall-clock timings enter any hashed payload (M253 liveCpuRunSummary is excluded).
 *
 * CPU_LIVE is the sole live substrate. Virtual Silicon is SIMULATION_ONLY added evidence only.
 */
import { readFile, writeFile } from "node:fs/promises";
import { hashOf } from "../aethel-v1/sha256";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  M253_ARTIFACT_SCHEMA,
  M253_HONESTY_FOOTER,
  WORKLOAD_CLASSES,
  runProductionExecutionHarness,
  type CommercialPosture,
  type VerifiedOptimizationArtifact,
  type WorkloadClass,
} from "./recursive-cost-harness";

export const M257_CONTRACT = "aethel.production-execution.artifact-registry/1" as const;
export const M257_MILESTONE = "M257" as const;
export const M257_RECORD_SCHEMA = "m257-artifact-registry-record-v1" as const;
export const M257_SNAPSHOT_SCHEMA = "m257-artifact-registry-snapshot-v1" as const;
export const M257_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M257_HONESTY_FOOTER = M253_HONESTY_FOOTER;

export const M257_COMMERCIAL_POSTURE: CommercialPosture = Object.freeze({
  coreMetric: "Verified useful outcomes / Total compute cost",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  substrate: "CPU_LIVE",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface VirtualSiliconEvidencePosture {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
}

export const M257_VIRTUAL_SILICON_EVIDENCE: VirtualSiliconEvidencePosture = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
});

export const M257_CANONICAL_ANCHORS = Object.freeze({
  archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
  portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
});

/** M253 artifact with the unhashed live wall-clock summary removed, as stored in the registry. */
export type StoredOptimizationArtifact = Omit<VerifiedOptimizationArtifact, "liveCpuRunSummary">;

export interface ArtifactRegistryRecord {
  readonly schemaVersion: typeof M257_RECORD_SCHEMA;
  readonly stateSignatureSha256: string;
  readonly workloadClass: WorkloadClass;
  readonly artifactDigestSha256: string;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deterministicCostReductionRatio: number;
  readonly exactnessVerified: true;
  readonly monotoneInvariantHeld: true;
  readonly sourceMilestone: "M253";
  readonly sourceSchemaVersion: typeof M253_ARTIFACT_SCHEMA;
  readonly substrate: "CPU_LIVE";
  readonly artifact: StoredOptimizationArtifact;
  readonly recordSealSha256: string;
}

export interface ArtifactRegistrySnapshot {
  readonly schemaVersion: typeof M257_SNAPSHOT_SCHEMA;
  readonly contract: typeof M257_CONTRACT;
  readonly milestone: "M257";
  readonly plane: "ARTIFACT_REGISTRY_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly entryCount: number;
  readonly entries: readonly ArtifactRegistryRecord[];
  readonly honestyFooter: string;
  readonly snapshotDigestSha256: string;
}

export interface ArtifactRegistry {
  readonly schemaVersion: typeof M257_SNAPSHOT_SCHEMA;
  readonly records: readonly ArtifactRegistryRecord[];
}

export type AdmissionRejectionReason =
  | "MALFORMED_ARTIFACT"
  | "SCHEMA_MISMATCH"
  | "UNKNOWN_WORKLOAD_CLASS"
  | "INVALID_STATE_SIGNATURE"
  | "EXACTNESS_NOT_VERIFIED"
  | "MONOTONE_INVARIANT_NOT_HELD"
  | "INVALID_COST_VALUES"
  | "COST_REGRESSION"
  | "INVALID_ARTIFACT_DIGEST"
  | "ARTIFACT_DIGEST_MISMATCH"
  | "COMMERCIAL_POSTURE_VIOLATION"
  | "SUBSTRATE_NOT_CPU_LIVE"
  | "ANCHOR_MISMATCH"
  | "HONESTY_FOOTER_MISMATCH"
  | "REGRESSIVE_REPLACEMENT"
  | "NON_IMPROVING_CONFLICT"
  | "CLASS_SIGNATURE_CONFLICT";

export interface AdmissionDecision {
  readonly admissible: boolean;
  readonly reason: AdmissionRejectionReason | null;
  readonly recomputedArtifactDigestSha256: string | null;
}

export type RegistrationOutcome =
  | "REGISTERED_NEW"
  | "DEDUPLICATED_IDEMPOTENT"
  | "REPLACED_WITH_IMPROVEMENT"
  | "REJECTED";

export interface RegistrationResult {
  readonly registry: ArtifactRegistry;
  readonly outcome: RegistrationOutcome;
  readonly accepted: boolean;
  readonly reason: AdmissionRejectionReason | null;
  readonly stateSignatureSha256: string | null;
  readonly artifactDigestSha256: string | null;
}

export class ArtifactRegistryHydrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArtifactRegistryHydrationError";
  }
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isWorkloadClass(value: unknown): value is WorkloadClass {
  return typeof value === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Recomputes the M253 artifact content seal: hashOf over every deterministic artifact field,
 * excluding artifactDigestSha256 itself and the unhashed liveCpuRunSummary wall-clock telemetry.
 */
export function recomputeArtifactContentSeal(artifact: unknown): string | null {
  if (!isRecord(artifact)) return null;
  const payload: Record<string, unknown> = {};
  for (const key of Object.keys(artifact)) {
    if (key === "artifactDigestSha256" || key === "liveCpuRunSummary") continue;
    payload[key] = artifact[key];
  }
  try {
    return hashOf(payload);
  } catch {
    return null;
  }
}

function reject(reason: AdmissionRejectionReason, recomputed: string | null = null): AdmissionDecision {
  return { admissible: false, reason, recomputedArtifactDigestSha256: recomputed };
}

/** Fail-closed admission gate for a candidate verified optimization artifact. */
export function validateArtifactForRegistry(artifact: unknown): AdmissionDecision {
  if (!isRecord(artifact)) return reject("MALFORMED_ARTIFACT");
  if (artifact.schemaVersion !== M253_ARTIFACT_SCHEMA || artifact.milestone !== "M253") return reject("SCHEMA_MISMATCH");
  if (!isWorkloadClass(artifact.workloadClass)) return reject("UNKNOWN_WORKLOAD_CLASS");
  if (typeof artifact.stateSignatureSha256 !== "string" || !SHA256_HEX.test(artifact.stateSignatureSha256)) {
    return reject("INVALID_STATE_SIGNATURE");
  }
  if (artifact.exactnessVerified !== true) return reject("EXACTNESS_NOT_VERIFIED");
  if (artifact.monotoneInvariantHeld !== true) return reject("MONOTONE_INVARIANT_NOT_HELD");
  if (!isFiniteNonNegative(artifact.baselineJ) || !isFiniteNonNegative(artifact.finalJ)) return reject("INVALID_COST_VALUES");
  if (artifact.finalJ > artifact.baselineJ) return reject("COST_REGRESSION");

  const posture = artifact.commercialPosture;
  if (!isRecord(posture) || posture.claimedAchievedSavings !== false) return reject("COMMERCIAL_POSTURE_VIOLATION");
  if (posture.substrate !== "CPU_LIVE") return reject("SUBSTRATE_NOT_CPU_LIVE");
  if (posture.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") return reject("COMMERCIAL_POSTURE_VIOLATION");

  const anchors = artifact.canonicalAnchors;
  if (
    !isRecord(anchors) ||
    anchors.archiveRootDigest !== CANONICAL_ARCHIVE_ROOT_DIGEST ||
    anchors.portableModelRefDigest !== CANONICAL_PORTABLE_MODEL_REF_DIGEST
  ) {
    return reject("ANCHOR_MISMATCH");
  }
  if (artifact.honestyFooter !== M257_HONESTY_FOOTER) return reject("HONESTY_FOOTER_MISMATCH");

  const digest = artifact.artifactDigestSha256;
  if (typeof digest !== "string" || !SHA256_HEX.test(digest)) return reject("INVALID_ARTIFACT_DIGEST");
  const recomputed = recomputeArtifactContentSeal(artifact);
  if (recomputed === null) return reject("MALFORMED_ARTIFACT");
  if (recomputed !== digest) return reject("ARTIFACT_DIGEST_MISMATCH", recomputed);
  return { admissible: true, reason: null, recomputedArtifactDigestSha256: recomputed };
}

function recordSealPayload(record: Omit<ArtifactRegistryRecord, "recordSealSha256">): unknown {
  return record;
}

function sealRecord(stored: StoredOptimizationArtifact): ArtifactRegistryRecord {
  const base = {
    schemaVersion: M257_RECORD_SCHEMA,
    stateSignatureSha256: stored.stateSignatureSha256,
    workloadClass: stored.workloadClass,
    artifactDigestSha256: stored.artifactDigestSha256,
    baselineJ: stored.baselineJ,
    finalJ: stored.finalJ,
    deterministicCostReductionRatio: stored.deterministicCostReductionRatio,
    exactnessVerified: true as const,
    monotoneInvariantHeld: true as const,
    sourceMilestone: "M253" as const,
    sourceSchemaVersion: M253_ARTIFACT_SCHEMA,
    substrate: "CPU_LIVE" as const,
    artifact: stored,
  };
  return deepFreeze({ ...base, recordSealSha256: hashOf(recordSealPayload(base)) });
}

function stripLiveSummary(artifact: VerifiedOptimizationArtifact): StoredOptimizationArtifact {
  const copy = cloneJson(artifact) as unknown as Record<string, unknown>;
  delete copy.liveCpuRunSummary;
  return copy as unknown as StoredOptimizationArtifact;
}

function sortRecords(records: readonly ArtifactRegistryRecord[]): ArtifactRegistryRecord[] {
  return [...records].sort((a, b) =>
    a.stateSignatureSha256 < b.stateSignatureSha256 ? -1 : a.stateSignatureSha256 > b.stateSignatureSha256 ? 1 : 0,
  );
}

function makeRegistry(records: readonly ArtifactRegistryRecord[]): ArtifactRegistry {
  return Object.freeze({ schemaVersion: M257_SNAPSHOT_SCHEMA, records: Object.freeze(sortRecords(records)) });
}

export function createEmptyArtifactRegistry(): ArtifactRegistry {
  return makeRegistry([]);
}

export function registryEntryCount(registry: ArtifactRegistry): number {
  return registry.records.length;
}

/** Registers a verified artifact; returns the (possibly unchanged) registry plus the outcome. */
export function registerVerifiedArtifact(registry: ArtifactRegistry, artifact: unknown): RegistrationResult {
  const decision = validateArtifactForRegistry(artifact);
  const candidate = isRecord(artifact) ? artifact : null;
  const sig = candidate && typeof candidate.stateSignatureSha256 === "string" ? candidate.stateSignatureSha256 : null;
  const dig = candidate && typeof candidate.artifactDigestSha256 === "string" ? candidate.artifactDigestSha256 : null;
  if (!decision.admissible) {
    return { registry, outcome: "REJECTED", accepted: false, reason: decision.reason, stateSignatureSha256: sig, artifactDigestSha256: dig };
  }
  const verified = artifact as VerifiedOptimizationArtifact;
  const stored = stripLiveSummary(verified);
  const record = sealRecord(stored);
  const base = { stateSignatureSha256: record.stateSignatureSha256, artifactDigestSha256: record.artifactDigestSha256 };

  const classConflict = registry.records.find(
    (r) => r.workloadClass === record.workloadClass && r.stateSignatureSha256 !== record.stateSignatureSha256,
  );
  const incumbent = registry.records.find((r) => r.stateSignatureSha256 === record.stateSignatureSha256);

  if (incumbent) {
    if (incumbent.artifactDigestSha256 === record.artifactDigestSha256) {
      return { registry, outcome: "DEDUPLICATED_IDEMPOTENT", accepted: true, reason: null, ...base };
    }
    if (record.finalJ > incumbent.finalJ) {
      return { registry, outcome: "REJECTED", accepted: false, reason: "REGRESSIVE_REPLACEMENT", ...base };
    }
    if (record.finalJ === incumbent.finalJ) {
      return { registry, outcome: "REJECTED", accepted: false, reason: "NON_IMPROVING_CONFLICT", ...base };
    }
    if (classConflict) {
      return { registry, outcome: "REJECTED", accepted: false, reason: "CLASS_SIGNATURE_CONFLICT", ...base };
    }
    const next = registry.records.filter((r) => r.stateSignatureSha256 !== record.stateSignatureSha256);
    return { registry: makeRegistry([...next, record]), outcome: "REPLACED_WITH_IMPROVEMENT", accepted: true, reason: null, ...base };
  }
  if (classConflict) {
    return { registry, outcome: "REJECTED", accepted: false, reason: "CLASS_SIGNATURE_CONFLICT", ...base };
  }
  return { registry: makeRegistry([...registry.records, record]), outcome: "REGISTERED_NEW", accepted: true, reason: null, ...base };
}

export function lookupByStateSignature(registry: ArtifactRegistry, stateSignatureSha256: string): ArtifactRegistryRecord | null {
  return registry.records.find((r) => r.stateSignatureSha256 === stateSignatureSha256) ?? null;
}

export function lookupByArtifactDigest(registry: ArtifactRegistry, artifactDigestSha256: string): ArtifactRegistryRecord | null {
  return registry.records.find((r) => r.artifactDigestSha256 === artifactDigestSha256) ?? null;
}

export function lookupByWorkloadClass(registry: ArtifactRegistry, workloadClass: WorkloadClass): readonly ArtifactRegistryRecord[] {
  return registry.records.filter((r) => r.workloadClass === workloadClass);
}

function snapshotPayload(entries: readonly ArtifactRegistryRecord[]) {
  return {
    schemaVersion: M257_SNAPSHOT_SCHEMA,
    contract: M257_CONTRACT,
    milestone: M257_MILESTONE,
    plane: "ARTIFACT_REGISTRY_PLANE" as const,
    substrate: "CPU_LIVE" as const,
    entryCount: entries.length,
    entries,
    honestyFooter: M257_HONESTY_FOOTER,
  };
}

export function createRegistrySnapshot(registry: ArtifactRegistry): ArtifactRegistrySnapshot {
  const entries = sortRecords(registry.records).map((r) => cloneJson(r));
  const payload = snapshotPayload(entries);
  return deepFreeze({ ...payload, snapshotDigestSha256: hashOf(payload) });
}

/** Canonical (sorted-key, entries sorted by stateSignatureSha256) JSON serialization. */
export function serializeRegistrySnapshot(snapshot: ArtifactRegistrySnapshot): string {
  const entries = sortRecords(snapshot.entries);
  const payload = snapshotPayload(entries);
  return JSON.stringify({ ...payload, snapshotDigestSha256: snapshot.snapshotDigestSha256 }, sortedReplacerKeys(), 2) + "\n";
}

function sortedReplacerKeys(): (this: unknown, key: string, value: unknown) => unknown {
  return function replacer(_key: string, value: unknown): unknown {
    if (isRecord(value)) {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(value).sort()) out[k] = value[k];
      return out;
    }
    return value;
  };
}

function validateStoredRecord(entry: unknown, index: number): ArtifactRegistryRecord {
  if (!isRecord(entry)) throw new ArtifactRegistryHydrationError("entry " + String(index) + " is not an object");
  if (entry.schemaVersion !== M257_RECORD_SCHEMA) throw new ArtifactRegistryHydrationError("entry " + String(index) + " schema mismatch");
  const artifactCheck = validateArtifactForRegistry(entry.artifact);
  if (!artifactCheck.admissible) {
    throw new ArtifactRegistryHydrationError("entry " + String(index) + " artifact rejected: " + String(artifactCheck.reason));
  }
  if (isRecord(entry.artifact) && "liveCpuRunSummary" in entry.artifact) {
    throw new ArtifactRegistryHydrationError("entry " + String(index) + " stores unhashed live telemetry");
  }
  const artifact = entry.artifact as StoredOptimizationArtifact;
  const bindingsOk =
    entry.stateSignatureSha256 === artifact.stateSignatureSha256 &&
    entry.workloadClass === artifact.workloadClass &&
    entry.artifactDigestSha256 === artifact.artifactDigestSha256 &&
    entry.baselineJ === artifact.baselineJ &&
    entry.finalJ === artifact.finalJ &&
    entry.deterministicCostReductionRatio === artifact.deterministicCostReductionRatio &&
    entry.exactnessVerified === true &&
    entry.monotoneInvariantHeld === true &&
    entry.sourceMilestone === "M253" &&
    entry.sourceSchemaVersion === M253_ARTIFACT_SCHEMA &&
    entry.substrate === "CPU_LIVE";
  if (!bindingsOk) throw new ArtifactRegistryHydrationError("entry " + String(index) + " record fields do not bind its artifact");
  const { recordSealSha256, ...rest } = entry;
  if (typeof recordSealSha256 !== "string" || hashOf(rest) !== recordSealSha256) {
    throw new ArtifactRegistryHydrationError("entry " + String(index) + " recordSealSha256 mismatch");
  }
  return deepFreeze(cloneJson(entry) as unknown as ArtifactRegistryRecord);
}

/** Parses and re-validates every entry plus snapshotDigestSha256; throws fail-closed on any problem. */
export function hydrateRegistrySnapshot(json: string): { registry: ArtifactRegistry; snapshot: ArtifactRegistrySnapshot } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new ArtifactRegistryHydrationError("malformed JSON");
  }
  if (!isRecord(parsed)) throw new ArtifactRegistryHydrationError("snapshot is not an object");
  if (
    parsed.schemaVersion !== M257_SNAPSHOT_SCHEMA ||
    parsed.contract !== M257_CONTRACT ||
    parsed.milestone !== M257_MILESTONE ||
    parsed.plane !== "ARTIFACT_REGISTRY_PLANE" ||
    parsed.substrate !== "CPU_LIVE" ||
    parsed.honestyFooter !== M257_HONESTY_FOOTER
  ) {
    throw new ArtifactRegistryHydrationError("snapshot header mismatch");
  }
  if (!Array.isArray(parsed.entries)) throw new ArtifactRegistryHydrationError("snapshot entries missing");
  const entries = parsed.entries.map((e, i) => validateStoredRecord(e, i));
  if (parsed.entryCount !== entries.length) throw new ArtifactRegistryHydrationError("entryCount mismatch");
  const sigs = new Set(entries.map((e) => e.stateSignatureSha256));
  if (sigs.size !== entries.length) throw new ArtifactRegistryHydrationError("duplicate stateSignatureSha256 in snapshot");
  const classes = new Set(entries.map((e) => e.workloadClass));
  if (classes.size !== entries.length) throw new ArtifactRegistryHydrationError("duplicate workloadClass in snapshot");
  const sorted = sortRecords(entries);
  if (sorted.some((e, i) => e.stateSignatureSha256 !== entries[i].stateSignatureSha256)) {
    throw new ArtifactRegistryHydrationError("entries not in canonical order");
  }
  const recomputed = hashOf(snapshotPayload(entries));
  if (parsed.snapshotDigestSha256 !== recomputed) throw new ArtifactRegistryHydrationError("snapshotDigestSha256 mismatch");
  const snapshot = deepFreeze({ ...snapshotPayload(entries), snapshotDigestSha256: recomputed });
  return { registry: makeRegistry(entries), snapshot };
}

export async function saveRegistrySnapshotToFile(path: string, snapshot: ArtifactRegistrySnapshot): Promise<void> {
  await writeFile(path, serializeRegistrySnapshot(snapshot), "utf8");
}

export async function loadRegistrySnapshotFromFile(
  path: string,
): Promise<{ registry: ArtifactRegistry; snapshot: ArtifactRegistrySnapshot }> {
  const text = await readFile(path, "utf8");
  return hydrateRegistrySnapshot(text);
}

export interface ArtifactRegistryManifestEntry {
  readonly workloadClass: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly artifactDigestSha256: string;
  readonly recordSealSha256: string;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly deterministicCostReductionRatio: number;
}

export interface ArtifactRegistryManifest {
  readonly contract: typeof M257_CONTRACT;
  readonly milestone: "M257";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly plane: "ARTIFACT_REGISTRY_PLANE";
  readonly substrate: "CPU_LIVE";
  readonly entryCount: number;
  readonly upstream: { readonly m253HarnessManifestSha256: string };
  readonly entries: readonly ArtifactRegistryManifestEntry[];
  readonly snapshotDigestSha256: string;
  readonly virtualSiliconEvidence: VirtualSiliconEvidencePosture;
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: typeof M257_CANONICAL_ANCHORS;
  readonly honestyFooter: string;
  readonly registryManifestSha256: string;
}

export interface CanonicalArtifactRegistryBuild {
  readonly registry: ArtifactRegistry;
  readonly snapshot: ArtifactRegistrySnapshot;
  readonly manifest: ArtifactRegistryManifest;
}

/** Runs the M253 harness across all 4 workload classes and registers every verified artifact. */
export function buildCanonicalArtifactRegistry(): CanonicalArtifactRegistryBuild {
  const harness = runProductionExecutionHarness();
  let registry = createEmptyArtifactRegistry();
  for (const artifact of harness.artifacts) {
    const result = registerVerifiedArtifact(registry, artifact);
    if (!result.accepted) {
      throw new Error("canonical artifact rejected for " + artifact.workloadClass + ": " + String(result.reason));
    }
    registry = result.registry;
  }
  const snapshot = createRegistrySnapshot(registry);
  const entries: ArtifactRegistryManifestEntry[] = snapshot.entries.map((r) => ({
    workloadClass: r.workloadClass,
    stateSignatureSha256: r.stateSignatureSha256,
    artifactDigestSha256: r.artifactDigestSha256,
    recordSealSha256: r.recordSealSha256,
    baselineJ: r.baselineJ,
    finalJ: r.finalJ,
    deterministicCostReductionRatio: r.deterministicCostReductionRatio,
  }));
  const manifestPayload = {
    contract: M257_CONTRACT,
    milestone: M257_MILESTONE,
    firstVertical: M257_FIRST_VERTICAL,
    plane: "ARTIFACT_REGISTRY_PLANE" as const,
    substrate: "CPU_LIVE" as const,
    entryCount: entries.length,
    upstream: { m253HarnessManifestSha256: harness.harnessManifestSha256 },
    entries,
    snapshotDigestSha256: snapshot.snapshotDigestSha256,
    virtualSiliconEvidence: M257_VIRTUAL_SILICON_EVIDENCE,
    commercialPosture: M257_COMMERCIAL_POSTURE,
    canonicalAnchors: M257_CANONICAL_ANCHORS,
    honestyFooter: M257_HONESTY_FOOTER,
  };
  const manifest = deepFreeze({ ...manifestPayload, registryManifestSha256: hashOf(manifestPayload) });
  return { registry, snapshot, manifest };
}
