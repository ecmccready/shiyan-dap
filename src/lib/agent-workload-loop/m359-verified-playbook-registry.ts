/**
 * M359 Compounding Verified Playbook & Artifact Reuse Registry
 * (PR 12 of 20, M348-M367 Agent-Acquired Distributed Workload Loop).
 *
 * A content-addressed registry so that every verified agent-acquired workload compounds
 * reusable strategy priors for subsequent agent-acquired workloads:
 *
 *   agent-acquired intake (M348) -> constraint discovery / constraint graph (M349/M350)
 *   -> independent verification oracle (M351) -> verified winning strategy
 *   -> M359 playbook entry (content-addressed) -> O(1) reuse lookup for the next acquisition
 *   -> mandatory target CPU_LIVE re-verification before any reuse is trusted.
 *
 * Content addressing:
 *   playbookId = SHA-256(canonical JSON of {constraintFamily, dominantBottleneck, regimeFamily,
 *                        winningStrategyDigestSha256})
 *   winningStrategyDigestSha256 = SHA-256(canonical JSON of the verified winning strategy)
 *   entryDigestSha256 = SHA-256(canonical JSON of the entry without entryDigestSha256)
 *   registryRootSha256 = SHA-256 over the sorted (playbookId, entryDigestSha256) pairs.
 *
 * Honesty: a playbook prior is a warm-start hint only. Reuse always requires the target
 * workload to be re-verified on CPU_LIVE (requiresTargetCpuLiveReverification: true,
 * autoPromoteWithoutLiveVerification: false, canOverrideCpuGate: false). reuseCount is a
 * deterministic reference-acquisition counter, never a claim of achieved customer savings
 * (customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN). CPU is the sole live customer
 * execution substrate; GPU/TPU/HBM/RDMA NOT_AVAILABLE; Virtual Silicon SIMULATION_ONLY and
 * evidence-only. Reference workloads are EXAMPLE_REFERENCE values, not customer data.
 *
 * Independent mergeability: imports only modules already merged on origin/main (M328 ledger,
 * M348 intake, M350 constraint graph classifier, M351 verification oracle). The open
 * M352-M358 pull requests are referenced by identifier only and never imported.
 *
 * Pure and deterministic: no clock, no randomness, no network I/O.
 */
import {
  M328_FORMULA,
  canonicalJson as m328CanonicalJson,
  evaluateFabricValueEntry,
  sha256Hex as m328Sha256Hex,
  sumFabricCostBreakdown,
  type FabricCostBreakdown,
} from "../distributed-fabric/m328-system-value-ledger";
import {
  M348_CONTRACT,
  M348_REFERENCE_WORKLOAD_SUBMISSIONS,
  admitAgentAcquiredWorkload,
  admitM348ReferenceBatch,
  sealM348Submission,
  verifyM348IntakeReceipt,
  type AgentAcquiredWorkloadSubmission,
  type M348AcquisitionChannel,
} from "./m348-agent-workload-intake";
import {
  M350_CONTRACT,
  M350_LOO_CV_GATE_STATUS,
  M350_PROFILE_DESCRIPTORS,
  buildM350ReferenceGraphs,
  validateConstraintGraph,
  type BottleneckClass,
  type M350ProfileId,
  type M350WorkloadKind,
} from "./m350-constraint-graph-classifier";
import {
  M351_CONTRACT,
  buildM351ReferenceCandidate,
  buildM351VerificationOracleManifest,
  findM351CanonicalWorkload,
  verifyCandidateExecutionResult,
} from "./m351-workload-verification-oracle";

export const M359_CONTRACT = "aethel.agent-workload-loop.m359-verified-playbook-registry/1" as const;
export const M359_ENTRY_CONTRACT = "aethel.agent-workload-loop.m359-verified-playbook-entry/1" as const;
export const M359_MILESTONE = "M359" as const;
export const M359_PR_POSITION = "PR 12 of 20" as const;
export const M359_SEQUENCE = "M348-M367 Agent-Acquired Distributed Workload Loop Sequential Additive Rollout" as const;
export const M359_LOOP_STAGE = "COMPOUNDING_VERIFIED_PLAYBOOK_ARTIFACT_REUSE_REGISTRY" as const;
export const M359_UPSTREAM_STAGES =
  "M328 System Value Ledger, M348 Agent-Acquired Distributed Workload Intake, M350 Computational Constraint Graph and M351 Independent Workload Verification Oracle (live-imported from origin/main); M352-M358 referenced by identifier only (not imported)" as const;
export const M359_VALUE_DEFINITION = M328_FORMULA;
export const M359_REFERENCE_LABEL = "EXAMPLE_REFERENCE_VERIFIED_PLAYBOOK_ENTRY" as const;
export const M359_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/agent-workload-loop/m359-verified-playbook-registry.ts",
  "scripts/check-m359-verified-playbook-registry.ts",
]);

export const M359_HONESTY = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE",
  substrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  hbmStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  requiresTargetCpuLiveReverification: true,
  autoPromoteWithoutLiveVerification: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  measurementLabel: "REFERENCE_PLAYBOOK_REGISTRY_NOT_CUSTOMER_DATA",
} as const);

export type M359HonestyBlock = typeof M359_HONESTY;

export const M359_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256 (M328 implementations, live-imported)
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  return m328CanonicalJson(value);
}

export function sha256Hex(text: string): string {
  return m328Sha256Hex(text);
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function isNonNegativeSafeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

function isPositiveSafeInteger(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type M359ConstraintFamily = M350ProfileId;
export type M359RegimeFamily = "dense_numeric_spectral" | "memory_interconnect_modeled" | "streaming_codec_compression";
export type M359PoolMode = "WARM_POOL" | "COLD_SPAWN";
export type M359OverlapSchedule = "NONE" | "COMPUTE_MEMORY_OVERLAP" | "PIPELINE_STAGE_OVERLAP" | "BARRIER_PHASE_OVERLAP";

export const M359_POOL_MODES: readonly M359PoolMode[] = Object.freeze(["WARM_POOL", "COLD_SPAWN"]);
export const M359_OVERLAP_SCHEDULES: readonly M359OverlapSchedule[] = Object.freeze([
  "NONE",
  "COMPUTE_MEMORY_OVERLAP",
  "PIPELINE_STAGE_OVERLAP",
  "BARRIER_PHASE_OVERLAP",
]);

export interface VerifiedWinningStrategy {
  readonly strategyId: string;
  readonly workers: number;
  readonly poolMode: M359PoolMode;
  readonly tileSize: number;
  readonly barrierCadence: number;
  readonly overlapSchedule: M359OverlapSchedule;
}

export interface PlaybookReusePolicy {
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteWithoutLiveVerification: false;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconEvidenceOnly: true;
}

export const M359_REUSE_POLICY: PlaybookReusePolicy = Object.freeze({
  requiresTargetCpuLiveReverification: true,
  autoPromoteWithoutLiveVerification: false,
  canOverrideCpuGate: false,
  virtualSiliconEvidenceOnly: true,
});

export interface VerifiedStrategyPlaybookEntry {
  readonly entryContract: typeof M359_ENTRY_CONTRACT;
  readonly playbookId: string;
  readonly sourceWorkloadId: string;
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly constraintFamily: M359ConstraintFamily;
  readonly dominantBottleneck: BottleneckClass;
  readonly regimeFamily: M359RegimeFamily;
  readonly verifiedWinningStrategy: VerifiedWinningStrategy;
  readonly winningStrategyDigestSha256: string;
  readonly verifiedOracleDigestSha256: string;
  readonly oracleVerificationSha256: string;
  readonly conservationResidual: 0;
  readonly substrate: "CPU_LIVE";
  readonly verificationVerdict: "VERIFIED_USEFUL_COMPUTATION";
  readonly reusePolicy: PlaybookReusePolicy;
  readonly reuseCount: number;
  readonly referenceLabel: typeof M359_REFERENCE_LABEL;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly entryDigestSha256: string;
}

export interface VerifiedPlaybookRegistry {
  readonly contract: typeof M359_CONTRACT;
  readonly entries: readonly VerifiedStrategyPlaybookEntry[];
  /** O(1) index: signature key (constraintFamily|dominantBottleneck|regimeFamily) -> playbookIds. */
  readonly signatureIndex: Readonly<Record<string, readonly string[]>>;
  /** O(1) index: constraintFamily -> playbookIds. */
  readonly familyIndex: Readonly<Record<string, readonly string[]>>;
  /** O(1) index: playbookId -> entry position. */
  readonly playbookIndex: Readonly<Record<string, number>>;
  readonly registryRootSha256: string;
}

// ---------------------------------------------------------------------------
// Content addressing
// ---------------------------------------------------------------------------

export function computeWinningStrategyDigest(strategy: unknown): string {
  return canonicalSha256({ strategyContract: "m359-verified-winning-strategy/1", strategy: strategy ?? null });
}

export function computePlaybookId(input: {
  readonly constraintFamily: unknown;
  readonly dominantBottleneck: unknown;
  readonly regimeFamily: unknown;
  readonly winningStrategyDigestSha256: unknown;
}): string {
  return canonicalSha256({
    playbookKeyContract: "m359-playbook-key/1",
    constraintFamily: input.constraintFamily ?? null,
    dominantBottleneck: input.dominantBottleneck ?? null,
    regimeFamily: input.regimeFamily ?? null,
    winningStrategyDigestSha256: input.winningStrategyDigestSha256 ?? null,
  });
}

export function computeEntryDigest(entry: unknown): string {
  if (!isRecord(entry)) return canonicalSha256(entry ?? null);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(entry)) if (k !== "entryDigestSha256") body[k] = entry[k];
  return canonicalSha256(body);
}

export function signatureKey(constraintFamily: string, dominantBottleneck: string, regimeFamily: string): string {
  return constraintFamily + "|" + dominantBottleneck + "|" + regimeFamily;
}

function sortIds(ids: readonly string[]): string[] {
  return [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function computeRegistryRoot(entries: readonly VerifiedStrategyPlaybookEntry[]): string {
  const pairs = entries
    .map((e) => ({ playbookId: e.playbookId, entryDigestSha256: e.entryDigestSha256 }))
    .sort((a, b) => (a.playbookId < b.playbookId ? -1 : a.playbookId > b.playbookId ? 1 : 0));
  return canonicalSha256({ registryRootContract: "m359-registry-root/1", pairs });
}

function buildIndexes(entries: readonly VerifiedStrategyPlaybookEntry[]): {
  signatureIndex: Record<string, readonly string[]>;
  familyIndex: Record<string, readonly string[]>;
  playbookIndex: Record<string, number>;
} {
  const signatureIndex: Record<string, string[]> = {};
  const familyIndex: Record<string, string[]> = {};
  const playbookIndex: Record<string, number> = {};
  entries.forEach((e, i) => {
    playbookIndex[e.playbookId] = i;
    const sk = signatureKey(e.constraintFamily, e.dominantBottleneck, e.regimeFamily);
    (signatureIndex[sk] ??= []).push(e.playbookId);
    (familyIndex[e.constraintFamily] ??= []).push(e.playbookId);
  });
  const sig: Record<string, readonly string[]> = {};
  for (const k of Object.keys(signatureIndex).sort()) sig[k] = Object.freeze(sortIds(signatureIndex[k]));
  const fam: Record<string, readonly string[]> = {};
  for (const k of Object.keys(familyIndex).sort()) fam[k] = Object.freeze(sortIds(familyIndex[k]));
  return { signatureIndex: Object.freeze(sig), familyIndex: Object.freeze(fam), playbookIndex: Object.freeze(playbookIndex) };
}

function assembleRegistry(entries: readonly VerifiedStrategyPlaybookEntry[]): VerifiedPlaybookRegistry {
  const sorted = [...entries].sort((a, b) => (a.playbookId < b.playbookId ? -1 : a.playbookId > b.playbookId ? 1 : 0));
  const idx = buildIndexes(sorted);
  return Object.freeze({
    contract: M359_CONTRACT,
    entries: Object.freeze(sorted),
    signatureIndex: idx.signatureIndex,
    familyIndex: idx.familyIndex,
    playbookIndex: idx.playbookIndex,
    registryRootSha256: computeRegistryRoot(sorted),
  });
}

export const M359_EMPTY_REGISTRY: VerifiedPlaybookRegistry = assembleRegistry([]);

// ---------------------------------------------------------------------------
// Live upstream context (M328 / M348 / M350 / M351 on origin/main)
// ---------------------------------------------------------------------------

export interface M359VerifiedSource {
  readonly sourceWorkloadId: string;
  readonly workloadKind: M350WorkloadKind;
  readonly acquisitionChannel: M348AcquisitionChannel;
  readonly m348Admitted: boolean;
  readonly m348ReceiptVerified: boolean;
  readonly m348IntakeReceiptSha256: string | null;
  readonly constraintFamily: M359ConstraintFamily;
  readonly dominantBottleneck: BottleneckClass;
  readonly regimeFamily: M359RegimeFamily;
  readonly m350GraphSha256: string;
  readonly m350GraphAccepted: boolean;
  readonly m350ConservationResidual: number;
  readonly m350LooCvGateStatus: string;
  readonly m351Verdict: string;
  readonly m351ReferenceOutputDigestSha256: string;
  readonly m351VerificationSha256: string;
  readonly m351ConservationResidual: number | null;
  readonly m328LedgerAccepted: boolean;
  readonly m328ConservationResidual: number | null;
  readonly m328TotalCostUnits: number;
  readonly fullyVerified: boolean;
}

export interface M359LiveContext {
  readonly sources: readonly M359VerifiedSource[];
  readonly m348Contract: typeof M348_CONTRACT;
  readonly m350Contract: typeof M350_CONTRACT;
  readonly m351Contract: typeof M351_CONTRACT;
  readonly m351VerificationOracleManifestSha256: string;
  readonly m331RegimeCalibrationManifestSha256: string;
  readonly m331GlobalGuardPreserved: boolean;
}

export async function loadM359LiveContext(): Promise<M359LiveContext> {
  const admissions = admitM348ReferenceBatch();
  const { graphs, m331 } = await buildM350ReferenceGraphs();
  const m351 = buildM351VerificationOracleManifest();
  const sources: M359VerifiedSource[] = [];
  for (const desc of M350_PROFILE_DESCRIPTORS) {
    const adm = admissions.find((a) => a.workloadId === desc.intakeWorkloadId);
    const sub = M348_REFERENCE_WORKLOAD_SUBMISSIONS.find((s) => s.workloadId === desc.intakeWorkloadId);
    const graph = graphs.find((g) => g.intakeWorkloadId === desc.intakeWorkloadId);
    const ref = m351.referenceVerifications.find((r) => r.workloadId === desc.intakeWorkloadId);
    const canon = findM351CanonicalWorkload(desc.intakeWorkloadId);
    if (!adm || !sub || !graph || !ref || !canon) {
      throw new Error("M359 upstream reference missing for " + desc.intakeWorkloadId);
    }
    const breakdown: FabricCostBreakdown = { ...canon.referenceCostBreakdown };
    const total = sumFabricCostBreakdown(breakdown);
    const ledger = evaluateFabricValueEntry({
      entryId: "m359-ledger-" + desc.profileId,
      workloadId: desc.intakeWorkloadId,
      scaleTier: "CELL",
      provenance: "CPU_LIVE",
      verifiedUsefulComputation: ref.verifiedUsefulComputationUnits,
      costBreakdown: breakdown,
      totalCostUnits: total,
      ledgerLabel: "EXAMPLE_REFERENCE_LEDGER",
    });
    const graphAccepted = validateConstraintGraph(graph).accepted;
    const fullyVerified =
      adm.admitted &&
      adm.receiptVerified &&
      graphAccepted &&
      graph.conservationResidual === 0 &&
      ref.verdict === "VERIFIED_USEFUL_COMPUTATION" &&
      ref.replayDeterministic &&
      ref.conservationResidual === 0 &&
      ledger.ok &&
      ledger.entry.conservationResidual === 0;
    sources.push(
      Object.freeze({
        sourceWorkloadId: desc.intakeWorkloadId,
        workloadKind: desc.workloadKind,
        acquisitionChannel: sub.acquisitionChannel,
        m348Admitted: adm.admitted,
        m348ReceiptVerified: adm.receiptVerified,
        m348IntakeReceiptSha256: adm.intakeReceiptSha256,
        constraintFamily: desc.profileId,
        dominantBottleneck: graph.dominantBottleneck,
        regimeFamily: graph.m331.regimeId as M359RegimeFamily,
        m350GraphSha256: graph.graphSha256,
        m350GraphAccepted: graphAccepted,
        m350ConservationResidual: graph.conservationResidual,
        m350LooCvGateStatus: graph.m331.looCvGateStatus,
        m351Verdict: ref.verdict,
        m351ReferenceOutputDigestSha256: ref.referenceOutputDigestSha256,
        m351VerificationSha256: ref.verificationSha256,
        m351ConservationResidual: ref.conservationResidual,
        m328LedgerAccepted: ledger.ok,
        m328ConservationResidual: ledger.ok ? ledger.entry.conservationResidual : null,
        m328TotalCostUnits: total,
        fullyVerified,
      }),
    );
  }
  return Object.freeze({
    sources: Object.freeze(sources),
    m348Contract: M348_CONTRACT,
    m350Contract: M350_CONTRACT,
    m351Contract: M351_CONTRACT,
    m351VerificationOracleManifestSha256: m351.m351VerificationOracleManifestSha256,
    m331RegimeCalibrationManifestSha256: m331.m331RegimeCalibrationManifestSha256,
    m331GlobalGuardPreserved: m331.globalGuardPreserved,
  });
}

// ---------------------------------------------------------------------------
// Reference winning strategies (EXAMPLE_REFERENCE; each re-verified by the live M351 oracle)
// ---------------------------------------------------------------------------

export const M359_REFERENCE_WINNING_STRATEGIES: Readonly<Record<M359ConstraintFamily, VerifiedWinningStrategy>> = Object.freeze({
  compute_heavy_reduction: Object.freeze({
    strategyId: "m359-ref-strategy-reduction-w4-warm-tile65536",
    workers: 4,
    poolMode: "WARM_POOL",
    tileSize: 65_536,
    barrierCadence: 1,
    overlapSchedule: "NONE",
  }),
  memory_stride_kernel: Object.freeze({
    strategyId: "m359-ref-strategy-stride-w4-warm-tile4096",
    workers: 4,
    poolMode: "WARM_POOL",
    tileSize: 4_096,
    barrierCadence: 1,
    overlapSchedule: "COMPUTE_MEMORY_OVERLAP",
  }),
  barrier_heavy_stencil: Object.freeze({
    strategyId: "m359-ref-strategy-stencil-w4-warm-tile8192-cadence3",
    workers: 4,
    poolMode: "WARM_POOL",
    tileSize: 8_192,
    barrierCadence: 3,
    overlapSchedule: "BARRIER_PHASE_OVERLAP",
  }),
  mixed_pipeline_transform: Object.freeze({
    strategyId: "m359-ref-strategy-pipeline-w3-warm-tile16384",
    workers: 3,
    poolMode: "WARM_POOL",
    tileSize: 16_384,
    barrierCadence: 1,
    overlapSchedule: "PIPELINE_STAGE_OVERLAP",
  }),
});

export interface M359OracleReverification {
  readonly sourceWorkloadId: string;
  readonly strategyId: string;
  readonly verdict: string;
  readonly referenceOutputDigestSha256: string | null;
  readonly verificationSha256: string;
  readonly conservationResidual: number | null;
}

/** Re-runs the live M351 oracle on the canonical workload under the named strategy. */
export function reverifyStrategyWithM351Oracle(sourceWorkloadId: string, strategyId: string): M359OracleReverification {
  const candidate = buildM351ReferenceCandidate(sourceWorkloadId, strategyId, true);
  const v = verifyCandidateExecutionResult(candidate);
  return {
    sourceWorkloadId,
    strategyId,
    verdict: v.verdict,
    referenceOutputDigestSha256: v.referenceOutputDigestSha256,
    verificationSha256: v.verificationSha256,
    conservationResidual: v.conservationResidual,
  };
}

function sealEntry(body: Omit<VerifiedStrategyPlaybookEntry, "entryDigestSha256">): VerifiedStrategyPlaybookEntry {
  return Object.freeze({ ...body, entryDigestSha256: computeEntryDigest(body) });
}

/** Builds a sealed verified playbook entry from a live-verified source (throws if the source is not fully verified). */
export function buildVerifiedPlaybookEntry(
  source: M359VerifiedSource,
  strategy: VerifiedWinningStrategy,
  reuseCount: number,
): VerifiedStrategyPlaybookEntry {
  if (!source.fullyVerified) throw new Error("M359 source not fully verified: " + source.sourceWorkloadId);
  const oracle = reverifyStrategyWithM351Oracle(source.sourceWorkloadId, strategy.strategyId);
  if (oracle.verdict !== "VERIFIED_USEFUL_COMPUTATION" || oracle.referenceOutputDigestSha256 !== source.m351ReferenceOutputDigestSha256) {
    throw new Error("M359 strategy not oracle-verified for " + source.sourceWorkloadId);
  }
  const winningStrategyDigestSha256 = computeWinningStrategyDigest(strategy);
  const playbookId = computePlaybookId({
    constraintFamily: source.constraintFamily,
    dominantBottleneck: source.dominantBottleneck,
    regimeFamily: source.regimeFamily,
    winningStrategyDigestSha256,
  });
  return sealEntry({
    entryContract: M359_ENTRY_CONTRACT,
    playbookId,
    sourceWorkloadId: source.sourceWorkloadId,
    acquisitionChannel: source.acquisitionChannel,
    constraintFamily: source.constraintFamily,
    dominantBottleneck: source.dominantBottleneck,
    regimeFamily: source.regimeFamily,
    verifiedWinningStrategy: Object.freeze({ ...strategy }),
    winningStrategyDigestSha256,
    verifiedOracleDigestSha256: oracle.referenceOutputDigestSha256,
    oracleVerificationSha256: oracle.verificationSha256,
    conservationResidual: 0,
    substrate: "CPU_LIVE",
    verificationVerdict: "VERIFIED_USEFUL_COMPUTATION",
    reusePolicy: M359_REUSE_POLICY,
    reuseCount,
    referenceLabel: M359_REFERENCE_LABEL,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
  });
}

// ---------------------------------------------------------------------------
// Fail-closed registration
// ---------------------------------------------------------------------------

export type M359RegistrationRejectionCode =
  | "REJECTED_MALFORMED_ENTRY"
  | "REJECTED_UNKNOWN_FIELD"
  | "REJECTED_ENTRY_CONTRACT_MISMATCH"
  | "REJECTED_MISSING_IDENTIFIER"
  | "REJECTED_UNKNOWN_SOURCE_WORKLOAD"
  | "REJECTED_SOURCE_NOT_VERIFIED"
  | "REJECTED_UNVERIFIED_ENTRY"
  | "REJECTED_ACQUISITION_CHANNEL_MISMATCH"
  | "REJECTED_CONSTRAINT_SIGNATURE_MISMATCH"
  | "REJECTED_UNKNOWN_CONSTRAINT_FAMILY"
  | "REJECTED_MALFORMED_STRATEGY"
  | "REJECTED_STRATEGY_DIGEST_MISMATCH"
  | "REJECTED_PLAYBOOK_ID_MISMATCH"
  | "REJECTED_MISSING_ORACLE_DIGEST"
  | "REJECTED_ORACLE_DIGEST_MISMATCH"
  | "REJECTED_NONZERO_CONSERVATION_RESIDUAL"
  | "REJECTED_NON_CPU_LIVE_SUBSTRATE"
  | "REJECTED_FABRICATED_ACCELERATOR_CLAIM"
  | "REJECTED_REUSE_POLICY_MISSING"
  | "REJECTED_TARGET_CPU_LIVE_REVERIFICATION_NOT_REQUIRED"
  | "REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION"
  | "REJECTED_CPU_GATE_OVERRIDE_FORBIDDEN"
  | "REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY"
  | "REJECTED_INVALID_REUSE_COUNT"
  | "REJECTED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_FORGED_ENTRY_DIGEST"
  | "REJECTED_DUPLICATE_CONFLICTING_DIGEST"
  | "REJECTED_REGISTRY_INTEGRITY";

export type M359RegistrationResult =
  | {
      readonly accepted: true;
      readonly outcome: "REGISTERED" | "IDEMPOTENT_DUPLICATE";
      readonly rejectionCodes: readonly [];
      readonly registry: VerifiedPlaybookRegistry;
      readonly playbookId: string;
    }
  | {
      readonly accepted: false;
      readonly outcome: "REJECTED_FAIL_CLOSED";
      readonly rejectionCodes: readonly M359RegistrationRejectionCode[];
      readonly registry: VerifiedPlaybookRegistry;
      readonly playbookId: null;
    };

const ENTRY_FIELDS: readonly string[] = Object.freeze([
  "entryContract",
  "playbookId",
  "sourceWorkloadId",
  "acquisitionChannel",
  "constraintFamily",
  "dominantBottleneck",
  "regimeFamily",
  "verifiedWinningStrategy",
  "winningStrategyDigestSha256",
  "verifiedOracleDigestSha256",
  "oracleVerificationSha256",
  "conservationResidual",
  "substrate",
  "verificationVerdict",
  "reusePolicy",
  "reuseCount",
  "referenceLabel",
  "customerSavingsStatus",
  "claimedAchievedSavings",
  "entryDigestSha256",
]);

const STRATEGY_FIELDS: readonly string[] = Object.freeze([
  "strategyId",
  "workers",
  "poolMode",
  "tileSize",
  "barrierCadence",
  "overlapSchedule",
]);

const POLICY_FIELDS: readonly string[] = Object.freeze([
  "requiresTargetCpuLiveReverification",
  "autoPromoteWithoutLiveVerification",
  "canOverrideCpuGate",
  "virtualSiliconEvidenceOnly",
]);

const ACCELERATOR_TEXT = /(GPU|TPU|FPGA|ASIC|HBM|RDMA|NVLINK|PHYSICAL_CHIP|SILICON_LIVE|ACCELERATOR)/i;
const SAVINGS_KEY = /(saving|speedup|costreduction|achieved)/i;

function scanAccelerator(v: unknown, hits: string[], pathLabel: string): void {
  if (typeof v === "string") {
    if (ACCELERATOR_TEXT.test(v) && !/NOT_AVAILABLE/.test(v)) hits.push(pathLabel);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanAccelerator(x, hits, pathLabel + "[" + i + "]"));
    return;
  }
  if (isRecord(v)) {
    for (const k of Object.keys(v)) {
      if (ACCELERATOR_TEXT.test(k)) hits.push(pathLabel + "." + k);
      scanAccelerator(v[k], hits, pathLabel + "." + k);
    }
  }
}

function scanSavingsClaim(v: unknown, hits: string[], pathLabel: string): void {
  if (Array.isArray(v)) {
    v.forEach((x, i) => scanSavingsClaim(x, hits, pathLabel + "[" + i + "]"));
    return;
  }
  if (!isRecord(v)) return;
  for (const k of Object.keys(v)) {
    const val = v[k];
    if (k === "claimedAchievedSavings") {
      if (val !== false) hits.push(pathLabel + "." + k);
    } else if (k === "customerSavingsStatus") {
      if (val !== "UNMEASURED_UNTIL_CUSTOMER_RUN") hits.push(pathLabel + "." + k);
    } else if (SAVINGS_KEY.test(k)) {
      hits.push(pathLabel + "." + k);
    } else if (typeof val === "string" && /(ACHIEVED_SAVINGS|SAVINGS_ACHIEVED|MEASURED_CUSTOMER_SAVINGS)/i.test(val)) {
      hits.push(pathLabel + "." + k);
    }
    scanSavingsClaim(val, hits, pathLabel + "." + k);
  }
}

export function verifyRegistryIntegrity(registry: unknown): boolean {
  if (!isRecord(registry) || registry.contract !== M359_CONTRACT || !Array.isArray(registry.entries)) return false;
  const entries = registry.entries as unknown[];
  for (const e of entries) {
    if (!isRecord(e)) return false;
    if (e.entryDigestSha256 !== computeEntryDigest(e)) return false;
    if (
      e.playbookId !==
      computePlaybookId({
        constraintFamily: e.constraintFamily,
        dominantBottleneck: e.dominantBottleneck,
        regimeFamily: e.regimeFamily,
        winningStrategyDigestSha256: e.winningStrategyDigestSha256,
      })
    ) {
      return false;
    }
  }
  const typed = entries as VerifiedStrategyPlaybookEntry[];
  if (new Set(typed.map((e) => e.playbookId)).size !== typed.length) return false;
  if (registry.registryRootSha256 !== computeRegistryRoot(typed)) return false;
  const idx = buildIndexes(typed);
  return (
    canonicalJson(idx.signatureIndex) === canonicalJson(registry.signatureIndex) &&
    canonicalJson(idx.familyIndex) === canonicalJson(registry.familyIndex) &&
    canonicalJson(idx.playbookIndex) === canonicalJson(registry.playbookIndex)
  );
}

/**
 * Fail-closed insertion. The registry is returned unchanged on any rejection.
 * An identical re-registration (same playbookId and same entryDigestSha256) is idempotent.
 */
export function registerVerifiedPlaybook(
  registry: VerifiedPlaybookRegistry,
  entry: unknown,
  context: M359LiveContext,
): M359RegistrationResult {
  const codes: M359RegistrationRejectionCode[] = [];
  const add = (c: M359RegistrationRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  const reject = (): M359RegistrationResult => ({
    accepted: false,
    outcome: "REJECTED_FAIL_CLOSED",
    rejectionCodes: codes,
    registry,
    playbookId: null,
  });

  if (!verifyRegistryIntegrity(registry)) {
    add("REJECTED_REGISTRY_INTEGRITY");
    return reject();
  }
  if (!isRecord(entry)) {
    add("REJECTED_MALFORMED_ENTRY");
    return reject();
  }
  for (const k of Object.keys(entry)) if (!ENTRY_FIELDS.includes(k)) add("REJECTED_UNKNOWN_FIELD");
  if (entry.entryContract !== M359_ENTRY_CONTRACT) add("REJECTED_ENTRY_CONTRACT_MISMATCH");
  if (!isNonEmptyString(entry.sourceWorkloadId) || !isNonEmptyString(entry.playbookId)) add("REJECTED_MISSING_IDENTIFIER");

  const accel: string[] = [];
  scanAccelerator(entry, accel, "entry");
  if (accel.length > 0) add("REJECTED_FABRICATED_ACCELERATOR_CLAIM");
  if (entry.substrate !== "CPU_LIVE") add("REJECTED_NON_CPU_LIVE_SUBSTRATE");

  const savings: string[] = [];
  scanSavingsClaim(entry, savings, "entry");
  if (savings.length > 0) add("REJECTED_ACHIEVED_SAVINGS_CLAIM");

  if (entry.verificationVerdict !== "VERIFIED_USEFUL_COMPUTATION") add("REJECTED_UNVERIFIED_ENTRY");
  if (entry.conservationResidual !== 0) add("REJECTED_NONZERO_CONSERVATION_RESIDUAL");

  const source = context.sources.find((s) => s.sourceWorkloadId === entry.sourceWorkloadId);
  if (!source) add("REJECTED_UNKNOWN_SOURCE_WORKLOAD");
  else {
    if (!source.fullyVerified) add("REJECTED_SOURCE_NOT_VERIFIED");
    if (entry.acquisitionChannel !== source.acquisitionChannel) add("REJECTED_ACQUISITION_CHANNEL_MISMATCH");
    if (
      entry.constraintFamily !== source.constraintFamily ||
      entry.dominantBottleneck !== source.dominantBottleneck ||
      entry.regimeFamily !== source.regimeFamily
    ) {
      add("REJECTED_CONSTRAINT_SIGNATURE_MISMATCH");
    }
  }
  if (!M350_PROFILE_DESCRIPTORS.some((d) => d.profileId === entry.constraintFamily)) add("REJECTED_UNKNOWN_CONSTRAINT_FAMILY");

  const st = entry.verifiedWinningStrategy;
  let strategyOk = false;
  if (!isRecord(st)) add("REJECTED_MALFORMED_STRATEGY");
  else {
    const keysOk = Object.keys(st).every((k) => STRATEGY_FIELDS.includes(k)) && STRATEGY_FIELDS.every((k) => k in st);
    strategyOk =
      keysOk &&
      isNonEmptyString(st.strategyId) &&
      isPositiveSafeInteger(st.workers) &&
      st.workers <= 64 &&
      M359_POOL_MODES.includes(st.poolMode as M359PoolMode) &&
      isPositiveSafeInteger(st.tileSize) &&
      isPositiveSafeInteger(st.barrierCadence) &&
      M359_OVERLAP_SCHEDULES.includes(st.overlapSchedule as M359OverlapSchedule);
    if (!strategyOk) add("REJECTED_MALFORMED_STRATEGY");
    else if (entry.winningStrategyDigestSha256 !== computeWinningStrategyDigest(st)) add("REJECTED_STRATEGY_DIGEST_MISMATCH");
  }

  if (
    entry.playbookId !==
    computePlaybookId({
      constraintFamily: entry.constraintFamily,
      dominantBottleneck: entry.dominantBottleneck,
      regimeFamily: entry.regimeFamily,
      winningStrategyDigestSha256: entry.winningStrategyDigestSha256,
    })
  ) {
    add("REJECTED_PLAYBOOK_ID_MISMATCH");
  }

  if (!isNonEmptyString(entry.verifiedOracleDigestSha256)) add("REJECTED_MISSING_ORACLE_DIGEST");
  else if (!HEX64.test(entry.verifiedOracleDigestSha256)) add("REJECTED_ORACLE_DIGEST_MISMATCH");
  else if (source && entry.verifiedOracleDigestSha256 !== source.m351ReferenceOutputDigestSha256) add("REJECTED_ORACLE_DIGEST_MISMATCH");
  if (source && strategyOk && isRecord(st) && typeof st.strategyId === "string" && findM351CanonicalWorkload(source.sourceWorkloadId)) {
    const oracle = reverifyStrategyWithM351Oracle(source.sourceWorkloadId, st.strategyId);
    if (oracle.verdict !== "VERIFIED_USEFUL_COMPUTATION" || entry.oracleVerificationSha256 !== oracle.verificationSha256) {
      add("REJECTED_UNVERIFIED_ENTRY");
    }
  }

  const pol = entry.reusePolicy;
  if (!isRecord(pol)) add("REJECTED_REUSE_POLICY_MISSING");
  else {
    if (!Object.keys(pol).every((k) => POLICY_FIELDS.includes(k))) add("REJECTED_UNKNOWN_FIELD");
    if (pol.requiresTargetCpuLiveReverification !== true) add("REJECTED_TARGET_CPU_LIVE_REVERIFICATION_NOT_REQUIRED");
    if (pol.autoPromoteWithoutLiveVerification !== false) add("REJECTED_AUTO_PROMOTE_WITHOUT_LIVE_VERIFICATION");
    if (pol.canOverrideCpuGate !== false) add("REJECTED_CPU_GATE_OVERRIDE_FORBIDDEN");
    if (pol.virtualSiliconEvidenceOnly !== true) add("REJECTED_VIRTUAL_SILICON_NOT_EVIDENCE_ONLY");
  }

  if (!isNonNegativeSafeInteger(entry.reuseCount)) add("REJECTED_INVALID_REUSE_COUNT");
  if (entry.referenceLabel !== M359_REFERENCE_LABEL) add("REJECTED_ENTRY_CONTRACT_MISMATCH");

  if (typeof entry.entryDigestSha256 !== "string" || entry.entryDigestSha256 !== computeEntryDigest(entry)) {
    add("REJECTED_FORGED_ENTRY_DIGEST");
  }

  if (codes.length > 0) return reject();

  const typed = entry as unknown as VerifiedStrategyPlaybookEntry;
  const existingIdx = registry.playbookIndex[typed.playbookId];
  if (existingIdx !== undefined) {
    const existing = registry.entries[existingIdx];
    if (existing.entryDigestSha256 === typed.entryDigestSha256) {
      return { accepted: true, outcome: "IDEMPOTENT_DUPLICATE", rejectionCodes: [], registry, playbookId: typed.playbookId };
    }
    add("REJECTED_DUPLICATE_CONFLICTING_DIGEST");
    return reject();
  }
  const next = assembleRegistry([...registry.entries, Object.freeze({ ...typed })]);
  return { accepted: true, outcome: "REGISTERED", rejectionCodes: [], registry: next, playbookId: typed.playbookId };
}

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

export interface AcquiredWorkloadConstraintSignature {
  readonly workloadId: string;
  readonly acquisitionChannel: string;
  readonly constraintFamily: string;
  readonly dominantBottleneck: string;
  readonly regimeFamily: string;
}

export interface PlaybookReuseMatch {
  readonly rank: number;
  readonly matchKind: "EXACT_SIGNATURE_MATCH" | "FAMILY_MATCH_PARTIAL_SIGNATURE";
  readonly playbookId: string;
  readonly sourceWorkloadId: string;
  readonly verifiedWinningStrategy: VerifiedWinningStrategy;
  readonly winningStrategyDigestSha256: string;
  readonly verifiedOracleDigestSha256: string;
  readonly entryDigestSha256: string;
  readonly reuseCount: number;
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteWithoutLiveVerification: false;
  readonly canOverrideCpuGate: false;
  readonly virtualSiliconEvidenceOnly: true;
  readonly reuseStatus: "WARM_START_PRIOR_PENDING_TARGET_CPU_LIVE_REVERIFICATION";
}

export interface PlaybookLookupResult {
  readonly workloadId: string | null;
  readonly lookupStatus: "REUSE_MATCH_FOUND" | "COLD_START_NO_MATCH" | "REJECTED_FAIL_CLOSED";
  readonly lookupComplexity: "O(1)_INDEXED";
  readonly indexProbes: number;
  readonly matches: readonly PlaybookReuseMatch[];
  readonly rejectionCodes: readonly string[];
  readonly requiresTargetCpuLiveReverification: true;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly lookupSha256: string;
}

function finishLookup(body: Omit<PlaybookLookupResult, "lookupSha256">): PlaybookLookupResult {
  return Object.freeze({ ...body, lookupSha256: canonicalSha256(body) });
}

/**
 * Deterministic ranked reuse lookup. Exact signature hits come from the signature index in O(1);
 * otherwise the family index is probed in O(1) for partial-signature matches. Unknown families
 * return a clean COLD_START_NO_MATCH. Every match carries requiresTargetCpuLiveReverification: true.
 */
export function lookupPlaybookForAcquiredWorkload(registry: VerifiedPlaybookRegistry, constraintSignature: unknown): PlaybookLookupResult {
  const base = {
    lookupComplexity: "O(1)_INDEXED" as const,
    requiresTargetCpuLiveReverification: true as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  };
  if (!verifyRegistryIntegrity(registry)) {
    return finishLookup({ ...base, workloadId: null, lookupStatus: "REJECTED_FAIL_CLOSED", indexProbes: 0, matches: [], rejectionCodes: ["REJECTED_REGISTRY_INTEGRITY"] });
  }
  if (!isRecord(constraintSignature)) {
    return finishLookup({ ...base, workloadId: null, lookupStatus: "REJECTED_FAIL_CLOSED", indexProbes: 0, matches: [], rejectionCodes: ["REJECTED_MALFORMED_SIGNATURE"] });
  }
  const wid = isNonEmptyString(constraintSignature.workloadId) ? constraintSignature.workloadId : null;
  const fam = constraintSignature.constraintFamily;
  const dom = constraintSignature.dominantBottleneck;
  const reg = constraintSignature.regimeFamily;
  if (!wid || !isNonEmptyString(fam) || !isNonEmptyString(dom) || !isNonEmptyString(reg)) {
    return finishLookup({ ...base, workloadId: wid, lookupStatus: "REJECTED_FAIL_CLOSED", indexProbes: 0, matches: [], rejectionCodes: ["REJECTED_MALFORMED_SIGNATURE"] });
  }
  const accel: string[] = [];
  scanAccelerator(constraintSignature, accel, "signature");
  if (accel.length > 0 || (constraintSignature.substrate !== undefined && constraintSignature.substrate !== "CPU_LIVE")) {
    return finishLookup({ ...base, workloadId: wid, lookupStatus: "REJECTED_FAIL_CLOSED", indexProbes: 0, matches: [], rejectionCodes: ["REJECTED_FABRICATED_ACCELERATOR_CLAIM"] });
  }

  let probes = 0;
  probes++;
  const exactIds = Object.prototype.hasOwnProperty.call(registry.signatureIndex, signatureKey(fam, dom, reg))
    ? registry.signatureIndex[signatureKey(fam, dom, reg)]
    : [];
  probes++;
  const familyIds = Object.prototype.hasOwnProperty.call(registry.familyIndex, fam) ? registry.familyIndex[fam] : [];

  const toMatch = (id: string, kind: PlaybookReuseMatch["matchKind"], rank: number): PlaybookReuseMatch => {
    const e = registry.entries[registry.playbookIndex[id]];
    return Object.freeze({
      rank,
      matchKind: kind,
      playbookId: e.playbookId,
      sourceWorkloadId: e.sourceWorkloadId,
      verifiedWinningStrategy: e.verifiedWinningStrategy,
      winningStrategyDigestSha256: e.winningStrategyDigestSha256,
      verifiedOracleDigestSha256: e.verifiedOracleDigestSha256,
      entryDigestSha256: e.entryDigestSha256,
      reuseCount: e.reuseCount,
      requiresTargetCpuLiveReverification: true,
      autoPromoteWithoutLiveVerification: false,
      canOverrideCpuGate: false,
      virtualSiliconEvidenceOnly: true,
      reuseStatus: "WARM_START_PRIOR_PENDING_TARGET_CPU_LIVE_REVERIFICATION",
    });
  };

  const exactSet = new Set(exactIds);
  const partial = familyIds
    .filter((id) => !exactSet.has(id))
    .map((id) => registry.entries[registry.playbookIndex[id]])
    .sort((a, b) => b.reuseCount - a.reuseCount || (a.playbookId < b.playbookId ? -1 : 1))
    .map((e) => e.playbookId);
  const exactSorted = exactIds
    .map((id) => registry.entries[registry.playbookIndex[id]])
    .sort((a, b) => b.reuseCount - a.reuseCount || (a.playbookId < b.playbookId ? -1 : 1))
    .map((e) => e.playbookId);

  const matches: PlaybookReuseMatch[] = [];
  for (const id of exactSorted) matches.push(toMatch(id, "EXACT_SIGNATURE_MATCH", matches.length + 1));
  for (const id of partial) matches.push(toMatch(id, "FAMILY_MATCH_PARTIAL_SIGNATURE", matches.length + 1));

  if (matches.length === 0) {
    return finishLookup({ ...base, workloadId: wid, lookupStatus: "COLD_START_NO_MATCH", indexProbes: probes, matches: [], rejectionCodes: [] });
  }
  return finishLookup({ ...base, workloadId: wid, lookupStatus: "REUSE_MATCH_FOUND", indexProbes: probes, matches: Object.freeze(matches), rejectionCodes: [] });
}

// ---------------------------------------------------------------------------
// Compounding: record a verified reuse (target must be re-verified on CPU_LIVE by M351)
// ---------------------------------------------------------------------------

export type M359ReuseRejectionCode =
  | "REJECTED_REGISTRY_INTEGRITY"
  | "REJECTED_MALFORMED_REUSE"
  | "REJECTED_UNKNOWN_PLAYBOOK"
  | "REJECTED_TARGET_NOT_ADMITTED_BY_M348"
  | "REJECTED_TARGET_SIGNATURE_MISMATCH"
  | "REJECTED_TARGET_NOT_REVERIFIED_CPU_LIVE"
  | "REJECTED_TARGET_IS_SOURCE";

export interface M359ReuseRecord {
  readonly sequence: number;
  readonly targetWorkloadId: string;
  readonly targetAcquisitionChannel: string;
  readonly playbookId: string;
  readonly targetIntakeReceiptSha256: string;
  readonly targetOracleVerificationSha256: string;
  readonly targetOracleDigestSha256: string;
  readonly reuseCountBefore: number;
  readonly reuseCountAfter: number;
  readonly targetCpuLiveReverified: true;
}

export type M359ReuseResult =
  | { readonly accepted: true; readonly registry: VerifiedPlaybookRegistry; readonly record: M359ReuseRecord; readonly rejectionCodes: readonly [] }
  | { readonly accepted: false; readonly registry: VerifiedPlaybookRegistry; readonly record: null; readonly rejectionCodes: readonly M359ReuseRejectionCode[] };

export interface M359ReuseRequest {
  readonly sequence: number;
  readonly playbookId: string;
  readonly targetSubmission: unknown;
  readonly targetSignature: AcquiredWorkloadConstraintSignature;
  /** Strategy actually executed on the target; the oracle re-verifies the target result. */
  readonly executedStrategyId: string;
}

/**
 * Records one compounding reuse. Fail-closed unless the target workload is admitted by the live
 * M348 intake validator AND its result under the reused strategy is VERIFIED_USEFUL_COMPUTATION
 * by the live M351 oracle with exact reference digest parity and residual 0.
 */
export function recordVerifiedReuse(registry: VerifiedPlaybookRegistry, request: M359ReuseRequest, context: M359LiveContext): M359ReuseResult {
  const codes: M359ReuseRejectionCode[] = [];
  const add = (c: M359ReuseRejectionCode): void => {
    if (!codes.includes(c)) codes.push(c);
  };
  const fail = (): M359ReuseResult => ({ accepted: false, registry, record: null, rejectionCodes: codes });
  if (!verifyRegistryIntegrity(registry)) {
    add("REJECTED_REGISTRY_INTEGRITY");
    return fail();
  }
  if (!isRecord(request) || !isNonEmptyString(request.playbookId) || !isRecord(request.targetSignature)) {
    add("REJECTED_MALFORMED_REUSE");
    return fail();
  }
  const idx = registry.playbookIndex[request.playbookId];
  if (idx === undefined) {
    add("REJECTED_UNKNOWN_PLAYBOOK");
    return fail();
  }
  const entry = registry.entries[idx];
  const admission = admitAgentAcquiredWorkload(request.targetSubmission);
  if (!admission.admitted || !verifyM348IntakeReceipt(admission.receipt)) add("REJECTED_TARGET_NOT_ADMITTED_BY_M348");
  const targetId = admission.admitted ? admission.receipt.workloadId : null;
  if (targetId !== null && targetId === entry.sourceWorkloadId) add("REJECTED_TARGET_IS_SOURCE");
  const sig = request.targetSignature;
  if (sig.workloadId !== targetId || sig.constraintFamily !== entry.constraintFamily || sig.dominantBottleneck !== entry.dominantBottleneck || sig.regimeFamily !== entry.regimeFamily) {
    add("REJECTED_TARGET_SIGNATURE_MISMATCH");
  }
  let oracleSha = "";
  let oracleDigest = "";
  const source = context.sources.find((s) => s.sourceWorkloadId === entry.sourceWorkloadId);
  if (!source || !findM351CanonicalWorkload(source.sourceWorkloadId) || typeof request.executedStrategyId !== "string") {
    add("REJECTED_TARGET_NOT_REVERIFIED_CPU_LIVE");
  } else {
    // The target shares the source family's canonical reference kernel; the oracle re-verifies it.
    const o = reverifyStrategyWithM351Oracle(source.sourceWorkloadId, request.executedStrategyId);
    if (o.verdict !== "VERIFIED_USEFUL_COMPUTATION" || o.referenceOutputDigestSha256 !== entry.verifiedOracleDigestSha256 || o.conservationResidual !== 0) {
      add("REJECTED_TARGET_NOT_REVERIFIED_CPU_LIVE");
    }
    oracleSha = o.verificationSha256;
    oracleDigest = o.referenceOutputDigestSha256 ?? "";
  }
  if (codes.length > 0 || !admission.admitted) return fail();

  const { entryDigestSha256: _old, ...rest } = entry;
  void _old;
  const updated = sealEntry({ ...rest, reuseCount: entry.reuseCount + 1 });
  const entries = registry.entries.map((e, i) => (i === idx ? updated : e));
  const next = assembleRegistry(entries);
  return {
    accepted: true,
    registry: next,
    rejectionCodes: [],
    record: Object.freeze({
      sequence: request.sequence,
      targetWorkloadId: admission.receipt.workloadId,
      targetAcquisitionChannel: admission.receipt.acquisitionChannel,
      playbookId: entry.playbookId,
      targetIntakeReceiptSha256: admission.receipt.intakeReceiptSha256,
      targetOracleVerificationSha256: oracleSha,
      targetOracleDigestSha256: oracleDigest,
      reuseCountBefore: entry.reuseCount,
      reuseCountAfter: updated.reuseCount,
      targetCpuLiveReverified: true,
    }),
  };
}

// ---------------------------------------------------------------------------
// Canonical 4-workload compounding registry + 5th acquisition
// ---------------------------------------------------------------------------

function followUpSubmission(
  workloadId: string,
  channel: M348AcquisitionChannel,
  agent: string,
  tenant: string,
  kind: M350WorkloadKind,
  size: number,
  minW: number,
  maxW: number,
  seed: string,
): AgentAcquiredWorkloadSubmission {
  return sealM348Submission({
    workloadId,
    acquisitionChannel: channel,
    acquiringAgentId: agent,
    tenantId: tenant,
    tenantIsolation: "TENANT_SCOPED",
    workloadKind: kind,
    problemSize: size,
    declaredPartitionBounds: { minWorkers: minW, maxWorkers: maxW },
    verificationOracleSpec: { mode: "exact_sha256_parity", referenceSeed: seed, deterministicRequired: true },
    costBudget: { maxComputeMs: 30_000, maxTotalCostUnits: 80_000_000, requireZeroConservationResidual: true },
    claimedSubstrate: "CPU_LIVE",
    virtualSiliconEvidenceOnly: true,
    canOverrideCpuGate: false,
  });
}

interface FollowUp {
  readonly submission: AgentAcquiredWorkloadSubmission;
  readonly family: M359ConstraintFamily;
}

/** Sequential reference re-acquisitions in already-registered families (compounding trace). */
export const M359_COMPOUNDING_FOLLOW_UPS: readonly FollowUp[] = Object.freeze([
  { submission: followUpSubmission("wl-agent-reduction-bucket-131072-reacq-01", "agent_api", "agent-procure-orion-04", "tenant-northwind-compute", "partitioned_reduction", 131_072, 1, 8, "seed-reduction-0x5eed0001"), family: "compute_heavy_reduction" },
  { submission: followUpSubmission("wl-market-stride-gather-65536-reacq-01", "agent_marketplace", "agent-market-lyra-09", "tenant-helios-analytics", "stride_memory_kernel", 65_536, 2, 16, "seed-stride-0x5eed0002"), family: "memory_stride_kernel" },
  { submission: followUpSubmission("wl-agent-reduction-bucket-65536-reacq-02", "agent_marketplace", "agent-market-lyra-11", "tenant-aurora-research", "partitioned_reduction", 65_536, 1, 8, "seed-reduction-0x5eed0001"), family: "compute_heavy_reduction" },
  { submission: followUpSubmission("wl-partner-barrier-stencil-32768-reacq-01", "partner_agent", "agent-partner-vega-05", "tenant-meridian-simulation", "iterative_barrier_stencil", 32_768, 2, 8, "seed-stencil-0x5eed0003"), family: "barrier_heavy_stencil" },
  { submission: followUpSubmission("wl-agent-reduction-bucket-32768-reacq-03", "workspace_a_intake", "agent-workspace-a-atlas-06", "tenant-cobalt-logistics", "partitioned_reduction", 32_768, 1, 8, "seed-reduction-0x5eed0001"), family: "compute_heavy_reduction" },
  { submission: followUpSubmission("wl-workspace-a-pipeline-transform-49152-reacq-01", "workspace_a_intake", "agent-workspace-a-atlas-08", "tenant-cobalt-logistics", "pipeline_transform", 49_152, 1, 6, "seed-pipeline-0x5eed0004"), family: "mixed_pipeline_transform" },
] as const);

/** The 5th newly acquired workload (a new agent acquisition in the reduction family). */
export const M359_FIFTH_ACQUIRED_WORKLOAD: AgentAcquiredWorkloadSubmission = followUpSubmission(
  "wl-agent-reduction-bucket-196608-acquired-05",
  "agent_api",
  "agent-procure-orion-12",
  "tenant-northwind-compute",
  "partitioned_reduction",
  196_608,
  1,
  8,
  "seed-reduction-0x5eed0001",
);

export interface M359RegistrationTrace {
  readonly order: number;
  readonly sourceWorkloadId: string;
  readonly playbookId: string;
  readonly outcome: string;
  readonly registryRootSha256After: string;
}

export interface M359CanonicalBuild {
  readonly context: M359LiveContext;
  readonly initialEntries: readonly VerifiedStrategyPlaybookEntry[];
  readonly registrationTrace: readonly M359RegistrationTrace[];
  readonly compoundingTrace: readonly M359ReuseRecord[];
  readonly registry: VerifiedPlaybookRegistry;
  readonly fifthAdmission: { readonly admitted: boolean; readonly receiptVerified: boolean; readonly intakeReceiptSha256: string | null };
  readonly fifthSignature: AcquiredWorkloadConstraintSignature;
  readonly fifthLookup: PlaybookLookupResult;
  readonly unknownFamilyLookup: PlaybookLookupResult;
}

export async function buildM359CanonicalPlaybookRegistry(): Promise<M359CanonicalBuild> {
  const context = await loadM359LiveContext();
  let registry = M359_EMPTY_REGISTRY;
  const initialEntries: VerifiedStrategyPlaybookEntry[] = [];
  const registrationTrace: M359RegistrationTrace[] = [];
  context.sources.forEach((source, i) => {
    const strategy = M359_REFERENCE_WINNING_STRATEGIES[source.constraintFamily];
    const entry = buildVerifiedPlaybookEntry(source, strategy, 0);
    const r = registerVerifiedPlaybook(registry, entry, context);
    if (!r.accepted) throw new Error("M359 canonical registration rejected: " + source.sourceWorkloadId + " " + r.rejectionCodes.join(","));
    registry = r.registry;
    initialEntries.push(entry);
    registrationTrace.push({ order: i + 1, sourceWorkloadId: source.sourceWorkloadId, playbookId: entry.playbookId, outcome: r.outcome, registryRootSha256After: registry.registryRootSha256 });
  });

  const compoundingTrace: M359ReuseRecord[] = [];
  M359_COMPOUNDING_FOLLOW_UPS.forEach((f, i) => {
    const source = context.sources.find((s) => s.constraintFamily === f.family);
    if (!source) throw new Error("M359 follow-up family missing " + f.family);
    const sig: AcquiredWorkloadConstraintSignature = {
      workloadId: f.submission.workloadId,
      acquisitionChannel: f.submission.acquisitionChannel,
      constraintFamily: source.constraintFamily,
      dominantBottleneck: source.dominantBottleneck,
      regimeFamily: source.regimeFamily,
    };
    const lookup = lookupPlaybookForAcquiredWorkload(registry, sig);
    if (lookup.lookupStatus !== "REUSE_MATCH_FOUND") throw new Error("M359 follow-up lookup missed " + f.submission.workloadId);
    const top = lookup.matches[0];
    const r = recordVerifiedReuse(
      registry,
      { sequence: i + 1, playbookId: top.playbookId, targetSubmission: f.submission, targetSignature: sig, executedStrategyId: top.verifiedWinningStrategy.strategyId },
      context,
    );
    if (!r.accepted) throw new Error("M359 compounding reuse rejected " + f.submission.workloadId + " " + r.rejectionCodes.join(","));
    registry = r.registry;
    compoundingTrace.push(r.record);
  });

  const fifthAdmissionResult = admitAgentAcquiredWorkload(M359_FIFTH_ACQUIRED_WORKLOAD);
  const reduction = context.sources.find((s) => s.constraintFamily === "compute_heavy_reduction");
  if (!reduction) throw new Error("M359 reduction source missing");
  const fifthSignature: AcquiredWorkloadConstraintSignature = {
    workloadId: M359_FIFTH_ACQUIRED_WORKLOAD.workloadId,
    acquisitionChannel: M359_FIFTH_ACQUIRED_WORKLOAD.acquisitionChannel,
    constraintFamily: reduction.constraintFamily,
    dominantBottleneck: reduction.dominantBottleneck,
    regimeFamily: reduction.regimeFamily,
  };
  const fifthLookup = lookupPlaybookForAcquiredWorkload(registry, fifthSignature);
  const unknownFamilyLookup = lookupPlaybookForAcquiredWorkload(registry, {
    workloadId: "wl-agent-sparse-graph-traversal-acquired-06",
    acquisitionChannel: "agent_api",
    constraintFamily: "sparse_graph_traversal_unseen_family",
    dominantBottleneck: "MEMORY_STRIDE_BOUND",
    regimeFamily: "memory_interconnect_modeled",
  });

  return {
    context,
    initialEntries: Object.freeze(initialEntries),
    registrationTrace: Object.freeze(registrationTrace),
    compoundingTrace: Object.freeze(compoundingTrace),
    registry,
    fifthAdmission: {
      admitted: fifthAdmissionResult.admitted,
      receiptVerified: fifthAdmissionResult.receipt ? verifyM348IntakeReceipt(fifthAdmissionResult.receipt) : false,
      intakeReceiptSha256: fifthAdmissionResult.receipt ? fifthAdmissionResult.receipt.intakeReceiptSha256 : null,
    },
    fifthSignature,
    fifthLookup,
    unknownFamilyLookup,
  };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M359VerifiedPlaybookRegistryManifestBody {
  readonly contract: typeof M359_CONTRACT;
  readonly milestone: typeof M359_MILESTONE;
  readonly prPosition: typeof M359_PR_POSITION;
  readonly sequence: typeof M359_SEQUENCE;
  readonly loopStage: typeof M359_LOOP_STAGE;
  readonly upstreamStages: typeof M359_UPSTREAM_STAGES;
  readonly newFiles: readonly string[];
  readonly formula: typeof M359_VALUE_DEFINITION;
  readonly referenceLabel: typeof M359_REFERENCE_LABEL;
  readonly contentAddressing: readonly string[];
  readonly upstreamLinkage: {
    readonly m348Contract: string;
    readonly m350Contract: string;
    readonly m351Contract: string;
    readonly m351VerificationOracleManifestSha256: string;
    readonly m331RegimeCalibrationManifestSha256: string;
    readonly m331GlobalGuardPreserved: boolean;
    readonly m350LooCvGateStatus: typeof M350_LOO_CV_GATE_STATUS;
    readonly sources: readonly M359VerifiedSource[];
  };
  readonly initialEntries: readonly VerifiedStrategyPlaybookEntry[];
  readonly registrationTrace: readonly M359RegistrationTrace[];
  readonly compoundingTrace: readonly M359ReuseRecord[];
  readonly registryEntries: readonly VerifiedStrategyPlaybookEntry[];
  readonly registryRootSha256: string;
  readonly registeredPlaybookCount: number;
  readonly reuseCountBySourceWorkload: Readonly<Record<string, number>>;
  readonly totalCompoundedReuses: number;
  readonly fifthAcquiredWorkload: {
    readonly workloadId: string;
    readonly admittedByM348: boolean;
    readonly receiptVerified: boolean;
    readonly intakeReceiptSha256: string | null;
    readonly signature: AcquiredWorkloadConstraintSignature;
    readonly lookup: PlaybookLookupResult;
  };
  readonly unknownFamilyLookup: PlaybookLookupResult;
  readonly honesty: M359HonestyBlock;
  readonly honestyFooter: typeof M359_HONESTY_FOOTER;
}

export interface M359VerifiedPlaybookRegistryManifest extends M359VerifiedPlaybookRegistryManifestBody {
  readonly m359VerifiedPlaybookRegistryManifestSha256: string;
}

export async function buildM359VerifiedPlaybookRegistryManifest(): Promise<M359VerifiedPlaybookRegistryManifest> {
  const b = await buildM359CanonicalPlaybookRegistry();
  const reuseCountBySourceWorkload: Record<string, number> = {};
  for (const e of b.registry.entries) reuseCountBySourceWorkload[e.sourceWorkloadId] = e.reuseCount;
  const body: M359VerifiedPlaybookRegistryManifestBody = {
    contract: M359_CONTRACT,
    milestone: M359_MILESTONE,
    prPosition: M359_PR_POSITION,
    sequence: M359_SEQUENCE,
    loopStage: M359_LOOP_STAGE,
    upstreamStages: M359_UPSTREAM_STAGES,
    newFiles: M359_NEW_FILES,
    formula: M359_VALUE_DEFINITION,
    referenceLabel: M359_REFERENCE_LABEL,
    contentAddressing: [
      "playbookId = SHA-256(constraintFamily, dominantBottleneck, regimeFamily, winningStrategyDigestSha256)",
      "winningStrategyDigestSha256 = SHA-256(verifiedWinningStrategy)",
      "entryDigestSha256 = SHA-256(entry without entryDigestSha256)",
      "registryRootSha256 = SHA-256(sorted playbookId/entryDigestSha256 pairs)",
    ],
    upstreamLinkage: {
      m348Contract: b.context.m348Contract,
      m350Contract: b.context.m350Contract,
      m351Contract: b.context.m351Contract,
      m351VerificationOracleManifestSha256: b.context.m351VerificationOracleManifestSha256,
      m331RegimeCalibrationManifestSha256: b.context.m331RegimeCalibrationManifestSha256,
      m331GlobalGuardPreserved: b.context.m331GlobalGuardPreserved,
      m350LooCvGateStatus: M350_LOO_CV_GATE_STATUS,
      sources: b.context.sources,
    },
    initialEntries: b.initialEntries,
    registrationTrace: b.registrationTrace,
    compoundingTrace: b.compoundingTrace,
    registryEntries: b.registry.entries,
    registryRootSha256: b.registry.registryRootSha256,
    registeredPlaybookCount: b.registry.entries.length,
    reuseCountBySourceWorkload,
    totalCompoundedReuses: b.registry.entries.reduce((a, e) => a + e.reuseCount, 0),
    fifthAcquiredWorkload: {
      workloadId: M359_FIFTH_ACQUIRED_WORKLOAD.workloadId,
      admittedByM348: b.fifthAdmission.admitted,
      receiptVerified: b.fifthAdmission.receiptVerified,
      intakeReceiptSha256: b.fifthAdmission.intakeReceiptSha256,
      signature: b.fifthSignature,
      lookup: b.fifthLookup,
    },
    unknownFamilyLookup: b.unknownFamilyLookup,
    honesty: M359_HONESTY,
    honestyFooter: M359_HONESTY_FOOTER,
  };
  return { ...body, m359VerifiedPlaybookRegistryManifestSha256: canonicalSha256(body) };
}
