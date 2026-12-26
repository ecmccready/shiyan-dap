/**
 * M470: Consolidated Verified Playbook & Regime Catalog.
 *
 * M468-M487 Aethel Node Asset Consolidation & Computational Advantage, Pass 1, PR 3 of 5.
 *
 * Unifies M419 (Expanded Virtual GPU Playbook Registry) and M439 (Equivalent-Linear &
 * Tangent-Modulus Playbook + Warm-Start Transfer Table) into one deterministic, deduplicated,
 * regime-indexed catalog with SHA-256 root and preserved non-win/rollback disclosures from M454.
 *
 * Strict evidence boundaries: CPU_LIVE sole live customer execution substrate,
 * SIMULATION_ONLY models remain evidenceOnly: true and canOverrideCpuGate: false,
 * negative evidence and rollbacks preserved verbatim. Zero mutations, zero secrets, wall clock excluded.
 */
import { buildM419ExpandedVerifiedPlaybookRegistryManifest } from "../virtual-gpu-trajectory/m419-expanded-verified-playbook-registry";
import { buildM439EquivalentLinearPlaybookManifest } from "../equivalent-linear-material/m439-equivalent-linear-playbook";
import { buildM454HonestDisclosureLedgerManifestUncached } from "../commercial-launch/m454-honest-disclosure-ledger";
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "./m468-core-protocol";

export const M470_CONTRACT = "aethel.aethel-asset.m470-consolidated-playbook/1" as const;
export const M470_MILESTONE = "M470" as const;
export const M470_PR_POSITION = "Pass 1, PR 3 of 5" as const;
export const M470_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M470_PASS = "PASS_1_CORE_ASSET_VALUE_PLAYBOOK_LICENSING_GATE" as const;
export const M470_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const AETHEL_ASSET_NEW_FILES_M470: readonly string[] = Object.freeze([
  "src/lib/aethel-asset/m470-consolidated-playbook.ts",
  "scripts/check-m470-consolidated-playbook.ts",
]);

export type PlaybookSourcePlane = "M419_VGPU_PLAYBOOK" | "M439_EQUIVALENT_LINEAR_PLAYBOOK";

export interface ConsolidatedRegimeEntry {
  readonly catalogKey: string;
  readonly sourcePlane: PlaybookSourcePlane;
  readonly sourceEntryId: string;
  readonly regimeScope: string;
  readonly evidenceSubstrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly verificationStatus: string;
  readonly promotedOverBaselines: boolean;
  readonly sourceDigestSha256: string;
  readonly entrySha256: string;
}

export interface ConsolidatedWarmStartRecord {
  readonly transferKey: string;
  readonly sourceClassId: string;
  readonly targetClassId: string;
  readonly warmStartMode: string;
  readonly targetNativeMode: string;
  readonly cpuLiveReverificationRequired: true;
  readonly warmStartBeatsPureLinear: boolean;
  readonly warmStartBeatsGlobalNonlinear: boolean;
  readonly decision: string;
  readonly sourceTransferSha256: string;
}

export interface PreservedNonWinDisclosure {
  readonly disclosureId: string;
  readonly sourceMilestone: string;
  readonly category: string;
  readonly title: string;
  readonly detail: string;
  readonly preservedForLearning: true;
}

export interface M470ConsolidatedPlaybookManifest {
  readonly contract: typeof M470_CONTRACT;
  readonly milestone: typeof M470_MILESTONE;
  readonly prPosition: typeof M470_PR_POSITION;
  readonly sequence: typeof M470_SEQUENCE;
  readonly pass: typeof M470_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly sources: Readonly<{
    m419ManifestSha256: string;
    m419ExpandedRegistryRootSha256: string;
    m439ManifestSha256: string;
    m439PlaybookRootSha256: string;
    m454DisclosureLedgerManifestSha256: string;
  }>;
  readonly regimeEntries: readonly ConsolidatedRegimeEntry[];
  readonly regimeEntryCount: number;
  readonly deduplicatedUniqueKeyCount: number;
  readonly m419EntryCount: number;
  readonly m439EntryCount: number;
  readonly warmStartTransfers: readonly ConsolidatedWarmStartRecord[];
  readonly warmStartTotalCount: number;
  readonly crossClassTransferCount: number;
  readonly warmStartPromotedCount: number;
  readonly warmStartNotPromotedCount: number;
  readonly nonWinDisclosures: readonly PreservedNonWinDisclosure[];
  readonly nonWinDisclosureCount: number;
  readonly consolidatedPlaybookRootSha256: string;
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M470_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m470ConsolidatedPlaybookManifestSha256: string;
}

export interface M470Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

let cachedM470Manifest: M470ConsolidatedPlaybookManifest | null = null;

export async function buildM470ConsolidatedPlaybookManifestUncached(): Promise<M470ConsolidatedPlaybookManifest> {
  const m419 = await buildM419ExpandedVerifiedPlaybookRegistryManifest();
  const m439 = buildM439EquivalentLinearPlaybookManifest();
  const m454 = buildM454HonestDisclosureLedgerManifestUncached();

  const rawEntries: ConsolidatedRegimeEntry[] = [];

  for (const p of m419.expandedPlaybooks) {
    const body = {
      catalogKey: "m419:" + p.playbookId,
      sourcePlane: "M419_VGPU_PLAYBOOK" as const,
      sourceEntryId: p.playbookId,
      regimeScope: p.kind,
      evidenceSubstrate: p.evidenceSubstrate,
      verificationStatus: p.verificationVerdict,
      promotedOverBaselines: p.evidenceSubstrate === "CPU_LIVE",
      sourceDigestSha256: p.entryDigestSha256,
    };
    rawEntries.push(
      Object.freeze({
        ...body,
        entrySha256: canonicalSha256(body),
      }),
    );
  }

  for (const e of m439.entries) {
    const body = {
      catalogKey: "m439:" + e.classId + ":" + e.entryId,
      sourcePlane: "M439_EQUIVALENT_LINEAR_PLAYBOOK" as const,
      sourceEntryId: e.entryId,
      regimeScope: e.classId + " (" + e.piecewiseMode + ")",
      evidenceSubstrate: "CPU_LIVE" as const,
      verificationStatus: e.status,
      promotedOverBaselines: e.status === "VERIFIED_PROMOTED_OVER_LINEAR_AND_NONLINEAR",
      sourceDigestSha256: e.entrySha256,
    };
    rawEntries.push(
      Object.freeze({
        ...body,
        entrySha256: canonicalSha256(body),
      }),
    );
  }

  // Deterministic deduplication and lexicographic sort by catalogKey
  const dedupMap = new Map<string, ConsolidatedRegimeEntry>();
  for (const entry of rawEntries) {
    if (!dedupMap.has(entry.catalogKey)) {
      dedupMap.set(entry.catalogKey, entry);
    }
  }
  const regimeEntries: readonly ConsolidatedRegimeEntry[] = Object.freeze(
    Array.from(dedupMap.values()).sort((a, b) => a.catalogKey.localeCompare(b.catalogKey)),
  );

  const warmStartTransfers: readonly ConsolidatedWarmStartRecord[] = Object.freeze(
    m439.warmStartTransfers
      .map((t) =>
        Object.freeze({
          transferKey: t.sourceClassId + "->" + t.targetClassId,
          sourceClassId: t.sourceClassId,
          targetClassId: t.targetClassId,
          warmStartMode: t.warmStartMode,
          targetNativeMode: t.targetNativeMode,
          cpuLiveReverificationRequired: true as const,
          warmStartBeatsPureLinear: t.warmStartBeatsPureLinear,
          warmStartBeatsGlobalNonlinear: t.warmStartBeatsGlobalNonlinear,
          decision: t.decision,
          sourceTransferSha256: t.transferSha256,
        }),
      )
      .sort((a, b) => a.transferKey.localeCompare(b.transferKey)),
  );

  const nonWinDisclosures: readonly PreservedNonWinDisclosure[] = Object.freeze(
    m454.entries.map((d) =>
      Object.freeze({
        disclosureId: d.entryId,
        sourceMilestone: d.sourceMilestone,
        category: d.category,
        title: d.title,
        detail: d.measuredDetail,
        preservedForLearning: true as const,
      }),
    ),
  );

  const consolidatedPlaybookRootSha256 = canonicalSha256({
    contract: M470_CONTRACT,
    m419ExpandedRegistryRootSha256: m419.expandedRegistryRootSha256,
    m439PlaybookRootSha256: m439.playbookRootSha256,
    entryDigests: regimeEntries.map((e) => e.entrySha256),
    transferDigests: warmStartTransfers.map((t) => t.sourceTransferSha256),
    disclosureIds: nonWinDisclosures.map((d) => d.disclosureId),
  });

  const body = {
    contract: M470_CONTRACT,
    milestone: M470_MILESTONE,
    prPosition: M470_PR_POSITION,
    sequence: M470_SEQUENCE,
    pass: M470_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: AETHEL_ASSET_NEW_FILES_M470,
    sources: Object.freeze({
      m419ManifestSha256: m419.m419ExpandedVerifiedPlaybookRegistryManifestSha256,
      m419ExpandedRegistryRootSha256: m419.expandedRegistryRootSha256,
      m439ManifestSha256: m439.m439EquivalentLinearPlaybookManifestSha256,
      m439PlaybookRootSha256: m439.playbookRootSha256,
      m454DisclosureLedgerManifestSha256: m454.m454HonestDisclosureLedgerManifestSha256,
    }),
    regimeEntries,
    regimeEntryCount: regimeEntries.length,
    deduplicatedUniqueKeyCount: dedupMap.size,
    m419EntryCount: m419.expandedPlaybookCount,
    m439EntryCount: m439.entryCount,
    warmStartTransfers,
    warmStartTotalCount: warmStartTransfers.length,
    crossClassTransferCount: m439.crossClassTransferCount,
    warmStartPromotedCount: m439.crossClassPromotedCount,
    warmStartNotPromotedCount: m439.crossClassNotPromotedCount,
    nonWinDisclosures,
    nonWinDisclosureCount: nonWinDisclosures.length,
    consolidatedPlaybookRootSha256,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M470_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m470ConsolidatedPlaybookManifestSha256: canonicalSha256(body),
  });
}

export async function buildM470ConsolidatedPlaybookManifest(): Promise<M470ConsolidatedPlaybookManifest> {
  if (!cachedM470Manifest) {
    cachedM470Manifest = await buildM470ConsolidatedPlaybookManifestUncached();
  }
  return cachedM470Manifest;
}

export async function verifyM470ConsolidatedPlaybookManifest(candidate: unknown): Promise<M470Verification> {
  if (!isRecord(candidate)) {
    return Object.freeze({ accepted: false, rejectionCodes: Object.freeze(["REJECTED_MALFORMED_MANIFEST"]) });
  }
  const codes: string[] = [];
  const { m470ConsolidatedPlaybookManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_HEX_RE.test(claimed) || claimed !== canonicalSha256(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM470ConsolidatedPlaybookManifest();
  if (claimed !== live.m470ConsolidatedPlaybookManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  if (candidate.consolidatedPlaybookRootSha256 !== live.consolidatedPlaybookRootSha256) {
    codes.push("REJECTED_PLAYBOOK_ROOT_MISMATCH");
  }
  const disclosures = Array.isArray(candidate.nonWinDisclosures) ? candidate.nonWinDisclosures : [];
  if (disclosures.length < live.nonWinDisclosureCount || disclosures.length === 0) {
    codes.push("REJECTED_NON_WIN_DISCLOSURES_DROPPED");
  }
  const entries = Array.isArray(candidate.regimeEntries) ? candidate.regimeEntries : [];
  if (entries.length !== live.regimeEntryCount) {
    codes.push("REJECTED_REGIME_ENTRY_COUNT_MISMATCH");
  }
  const honesty = isRecord(candidate.honesty) ? candidate.honesty : null;
  if (
    !honesty ||
    honesty.liveExecutionSubstrate !== "CPU_LIVE" ||
    honesty.canOverrideCpuGate !== false ||
    honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
    honesty.claimedAchievedSavings !== false
  ) {
    codes.push("REJECTED_HONESTY_BOUNDARY_VIOLATION");
  }
  return Object.freeze({ accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) });
}
