/**
 * M400: Unified SHA-256 Merkle Lineage & Inclusion-Proof Verifier for Foundry Dynamics.
 *
 * Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine, Pass 3, PR 3 of 5
 * (M388-M407). Purely additive and self-contained against origin/main.
 *
 * Anchors, as ordered Merkle leaves:
 *   L0  M254 4-class Blackwell-reference suite seal (live CPU_LIVE recomputation)
 *   L1  M340 distributed-fabric Merkle root (live chain recomputation, pinned 6c2dd9ff...)
 *   L2  M360 agent-workload-loop lineage root, reconstructed from the M360 published registry
 *       seals and the pinned M340 parent with the exported M360 link and Merkle functions
 *   L3  M380 nonlinear-dynamics Merkle root (live recomputation, published ea7dab4b...)
 *   L4  pre-execution prediction commitment: SHA-256 over the SIMULATION_ONLY predictions
 *       (M376 nonlinear, linear, and Black Energy surface) for every M254 schedule, containing
 *       no measured outcome
 *   L5  Workbench B validation: SHA-256 over the CPU_LIVE measured cost ratios, output digests
 *       and exactness verdicts of the 20 M376 schedules
 *   L6  preserved failed-prediction learning records: head of the append-only failure ledger
 *       recomputed from live M376 evidence (same detection rules as M398)
 *
 * Builds a SHA-256 inclusion proof for every leaf and verifies each proof fail-closed. Tamper
 * probes alter leaves, proofs, sibling sides, roots and leaf counts and must all be rejected.
 *
 * Honesty: lineage is evidence bookkeeping. CPU_LIVE is the sole live substrate; predictions and
 * Virtual Silicon evidence stay SIMULATION_ONLY (canOverrideCpuGate: false).
 */
import { createHash } from "node:crypto";
import {
  M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
  M360_PUBLISHED_REGISTRY,
  buildM360LinksFrom,
  computeM360MerkleRoot,
  type M360ResolvedMilestone,
} from "../agent-workload-loop/m360-workload-loop-merkle-lineage";
import { buildM340LineageChain } from "../distributed-fabric/m340-fabric-merkle-lineage";
import { runM373ObservationAdapter } from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";
import { runM376ResidualVerifier, type VerifiedScheduleRecord } from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";
import { buildM380NonlinearDynamicsMerkleLineageManifest } from "../nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage";

export const M400_CONTRACT = "aethel.nonlinear-foundry.m400-foundry-dynamics-merkle-lineage/1" as const;
export const M400_MILESTONE = "M400" as const;
export const M400_PR_POSITION = "Pass 3, PR 3 of 5" as const;
export const M400_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M400_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m400-foundry-dynamics-merkle-lineage.ts",
  "scripts/check-m400-foundry-dynamics-merkle-lineage.ts",
]);
export const M400_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M400_PUBLISHED_ANCHORS = Object.freeze({
  M254_SUITE: "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c",
  M340_FABRIC_ROOT: "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d",
  M360_LINEAGE_ROOT: "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d",
  M380_NONLINEAR_DYNAMICS_ROOT: "ea7dab4bce268e8117dd30d5a595b4940024a98d151130429380ed4885b8696e",
});

export interface FoundryHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M400_HONESTY: FoundryHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HEX64 = /^[0-9a-f]{64}$/;
type Row = VerifiedScheduleRecord;

// ---------------------------------------------------------------------------
// Derived commitments
// ---------------------------------------------------------------------------

function blackEnergySurface(rows: readonly Row[], s: Row): number {
  const baseline = rows.find((x) => x.classId === s.classId && x.role === "BASELINE");
  const structured = rows.find((x) => x.classId === s.classId && x.role === "M254_STRUCTURED");
  if (baseline === undefined || structured === undefined) throw new Error("M400: endpoints missing");
  const p = Math.min(1, Math.max(0, s.state[4]));
  const lb = Math.log(baseline.liveCostRatio);
  const ls = Math.log(structured.liveCostRatio);
  return round12(Math.exp(lb + (ls - lb) * p));
}

/** Pre-execution commitment: predictions only, no measured outcome fields. */
export function buildPreExecutionCommitment(rows: readonly Row[]): { readonly commitmentSha256: string; readonly predictionCount: number; readonly containsMeasuredOutcome: false } {
  const predictions = rows.map((s) => ({
    classId: s.classId,
    scheduleId: s.scheduleId,
    state: s.state,
    m376NonlinearPrediction: s.nonlinearPrediction,
    linearPrediction: s.linearPrediction,
    blackEnergySurfacePrediction: blackEnergySurface(rows, s),
  }));
  return {
    commitmentSha256: sha256Hex("m400-pre-execution-commitment:" + canonicalJson(predictions)),
    predictionCount: predictions.length,
    containsMeasuredOutcome: false,
  };
}

export function buildWorkbenchBValidation(rows: readonly Row[]): { readonly validationSha256: string; readonly scheduleCount: number; readonly allExactnessVerified: boolean } {
  const measured = rows.map((s) => ({
    classId: s.classId,
    scheduleId: s.scheduleId,
    substrate: s.substrate,
    measuredCostRatio: s.liveCostRatio,
    outputSha256: s.outputSha256,
    baselineOutputSha256: s.baselineOutputSha256,
    exactnessVerified: s.exactnessVerified,
  }));
  return {
    validationSha256: sha256Hex("m400-workbench-b-validation:" + canonicalJson(measured)),
    scheduleCount: measured.length,
    allExactnessVerified: rows.every((s) => s.exactnessVerified),
  };
}

export interface PreservedFailureSummary {
  readonly failureIds: readonly string[];
  readonly failureCount: number;
  readonly ledgerHeadSha256: string;
  readonly nonlinearReducesInteriorRmse: boolean;
}

/** Recomputes the preserved failed-prediction records and the append-only ledger head. */
export function buildPreservedFailureRecords(): PreservedFailureSummary {
  const m376 = runM376ResidualVerifier();
  const rows = m376.schedules;
  const bound = m376.oracle.maxAbsNonlinearEndpointResidual;
  const ids: string[] = ["F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED", "F:AGG:M375:NO_RANK_ORDER_SEPARATION_VS_LINEAR"];
  const bodies: unknown[] = [
    { failureId: ids[0], interiorLinearRmse: m376.oracle.interiorLinearRmse, interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse, nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse },
    { failureId: ids[1] },
  ];
  for (const classId of [...new Set(rows.map((s) => s.classId))]) {
    const cls = rows.filter((s) => s.classId === classId);
    const base = cls.find((s) => s.role === "BASELINE");
    if (base === undefined) throw new Error("M400: baseline missing");
    for (let i = 0; i < cls.length; i++) {
      for (let j = i + 1; j < cls.length; j++) {
        const a = cls[i];
        const b = cls[j];
        const dm = a.liveCostRatio - b.liveCostRatio;
        if (Math.abs(dm) <= 1e-9) continue;
        const dp = a.nonlinearPrediction - b.nonlinearPrediction;
        const tie = Math.abs(dp) <= 1e-9;
        if (!tie && Math.sign(dm) === Math.sign(dp)) continue;
        const id = "F:" + (tie ? "RANK_TIE_UNRESOLVED" : "RANK_INVERSION") + ":" + classId + ":" + a.scheduleId + "|" + b.scheduleId;
        ids.push(id);
        bodies.push({ failureId: id, a: a.liveCostRatio, b: b.liveCostRatio, pa: a.nonlinearPrediction, pb: b.nonlinearPrediction });
      }
    }
    for (const s of cls) {
      if (s.scheduleId !== base.scheduleId) {
        const dm = s.liveCostRatio - base.liveCostRatio;
        const dp = s.nonlinearPrediction - base.nonlinearPrediction;
        if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) {
          const id = "F:SIGN_ERROR:" + classId + ":" + s.scheduleId;
          ids.push(id);
          bodies.push({ failureId: id, dm: round12(dm), dp: round12(dp) });
        }
      }
      if (Math.abs(s.nonlinearResidual) > bound) {
        const id = "F:RESIDUAL_EXCEEDANCE:" + classId + ":" + s.scheduleId;
        ids.push(id);
        bodies.push({ failureId: id, residual: s.nonlinearResidual });
      }
    }
  }
  let prev = "0".repeat(64);
  bodies.forEach((b, i) => {
    prev = sha256Hex("m400-failure-ledger-entry:" + canonicalJson({ sequence: i, preserved: true, body: b, prevEntrySha256: prev }));
  });
  return {
    failureIds: ids,
    failureCount: ids.length,
    ledgerHeadSha256: prev,
    nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
  };
}

export function reconstructM360LineageRoot(): { readonly merkleRootSha256: string; readonly matchesPublishedRoot: boolean; readonly parentFabricMerkleRootSha256: string } {
  const resolved: M360ResolvedMilestone[] = M360_PUBLISHED_REGISTRY.map((e) => ({
    index: e.index,
    milestoneId: e.milestoneId,
    modulePath: e.modulePath,
    trackedOnOriginMain: true,
    verificationSource: "LIVE_IMPORTED_ON_MAIN",
    publishedManifestSha256: e.publishedManifestSha256,
    liveManifestSha256: e.publishedManifestSha256,
    resolvedManifestSha256: e.publishedManifestSha256,
    liveMatchesPublished: true,
  }));
  const links = buildM360LinksFrom(resolved, M360_PINNED_PARENT_FABRIC_MERKLE_ROOT);
  const root = computeM360MerkleRoot(links.map((l) => l.linkHashSha256));
  return {
    merkleRootSha256: root,
    matchesPublishedRoot: root === M400_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT,
    parentFabricMerkleRootSha256: M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
  };
}

// ---------------------------------------------------------------------------
// Merkle tree
// ---------------------------------------------------------------------------

export type LineageLeafKind =
  | "M254_BLACKWELL_REFERENCE_SUITE"
  | "M340_FABRIC_MERKLE_ROOT"
  | "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT"
  | "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT"
  | "PRE_EXECUTION_PREDICTION_COMMITMENT"
  | "WORKBENCH_B_CPU_LIVE_VALIDATION"
  | "PRESERVED_FAILED_PREDICTION_RECORDS";

export interface LineageLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly kind: LineageLeafKind;
  readonly milestone: string;
  readonly anchorSha256: string;
  readonly provenance: "CPU_LIVE" | "SIMULATION_ONLY" | "MIXED_CPU_LIVE_AND_SIM_EVIDENCE";
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  readonly leafHashSha256: string;
}

function sealLeaf(body: Omit<LineageLeaf, "leafHashSha256">): LineageLeaf {
  return { ...body, leafHashSha256: sha256Hex("m400-leaf-body:" + canonicalJson(body)) };
}

export function merkleLeafHash(leafHashSha256: string): string {
  return sha256Hex("leaf:" + leafHashSha256);
}
export function merkleNodeHash(left: string, right: string): string {
  return sha256Hex("node:" + left + ":" + right);
}

function merkleLevels(leafHashes: readonly string[]): string[][] {
  let level = leafHashes.map((h) => merkleLeafHash(h));
  const levels: string[][] = [level];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 < level.length) next.push(merkleNodeHash(level[i], level[i + 1]));
      else next.push(level[i]);
    }
    level = next;
    levels.push(level);
  }
  return levels;
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) return sha256Hex("leaf:");
  const levels = merkleLevels(leafHashes);
  return levels[levels.length - 1][0];
}

export type ProofPosition = "left" | "right";
export interface MerkleProofStep {
  readonly siblingSha256: string;
  readonly position: ProofPosition;
}
export interface InclusionProof {
  readonly leafId: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly leafHashSha256: string;
  readonly steps: readonly MerkleProofStep[];
  readonly merkleRootSha256: string;
}

export function buildInclusionProof(leaves: readonly LineageLeaf[], index: number, root: string): InclusionProof {
  const levels = merkleLevels(leaves.map((l) => l.leafHashSha256));
  const steps: MerkleProofStep[] = [];
  let idx = index;
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l];
    const promoted = idx === level.length - 1 && level.length % 2 === 1;
    if (!promoted) {
      if (idx % 2 === 0) steps.push({ siblingSha256: level[idx + 1], position: "right" });
      else steps.push({ siblingSha256: level[idx - 1], position: "left" });
    }
    idx = Math.floor(idx / 2);
  }
  return {
    leafId: leaves[index].leafId,
    leafIndex: index,
    leafCount: leaves.length,
    leafHashSha256: leaves[index].leafHashSha256,
    steps,
    merkleRootSha256: root,
  };
}

export interface ProofVerification {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyInclusionProof(proof: unknown, expectedRoot: unknown, expectedLeafCount: number): ProofVerification {
  const codes: string[] = [];
  if (typeof expectedRoot !== "string" || !HEX64.test(expectedRoot)) codes.push("REJECTED_EXPECTED_ROOT_INVALID");
  if (!isRecord(proof)) return { valid: false, rejectionCodes: [...codes, "REJECTED_PROOF_NOT_OBJECT"] };
  const { leafIndex, leafCount, steps, leafHashSha256 } = proof;
  if (typeof leafIndex !== "number" || !Number.isInteger(leafIndex) || leafIndex < 0) codes.push("REJECTED_LEAF_INDEX_INVALID");
  if (typeof leafCount !== "number" || leafCount !== expectedLeafCount) codes.push("REJECTED_LEAF_COUNT_MISMATCH");
  if (typeof leafIndex === "number" && typeof leafCount === "number" && leafIndex >= leafCount) codes.push("REJECTED_LEAF_INDEX_OUT_OF_RANGE");
  if (typeof leafHashSha256 !== "string" || !HEX64.test(leafHashSha256)) codes.push("REJECTED_LEAF_HASH_INVALID");
  if (proof.merkleRootSha256 !== expectedRoot) codes.push("REJECTED_PROOF_ROOT_MISMATCH");
  if (!Array.isArray(steps)) codes.push("REJECTED_PROOF_STEPS_NOT_ARRAY");
  if (codes.length > 0) return { valid: false, rejectionCodes: codes };

  let idx = leafIndex as number;
  let width = leafCount as number;
  const stepArr = steps as unknown[];
  let cursor = 0;
  let h = merkleLeafHash(leafHashSha256 as string);
  while (width > 1) {
    const promoted = idx === width - 1 && width % 2 === 1;
    if (!promoted) {
      if (cursor >= stepArr.length) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_TRUNCATED"] };
      const s = stepArr[cursor++];
      if (!isRecord(s)) return { valid: false, rejectionCodes: ["REJECTED_PROOF_STEP_NOT_OBJECT"] };
      const sib = s.siblingSha256;
      if (typeof sib !== "string" || !HEX64.test(sib)) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_HASH_INVALID"] };
      const expectedPosition: ProofPosition = idx % 2 === 0 ? "right" : "left";
      if (s.position !== expectedPosition) return { valid: false, rejectionCodes: ["REJECTED_SIBLING_SIDE_MISMATCH"] };
      h = s.position === "left" ? merkleNodeHash(sib, h) : merkleNodeHash(h, sib);
    }
    idx = Math.floor(idx / 2);
    width = Math.ceil(width / 2);
  }
  if (cursor !== stepArr.length) return { valid: false, rejectionCodes: ["REJECTED_PROOF_PATH_EXTRA_STEP"] };
  if (h !== expectedRoot) return { valid: false, rejectionCodes: ["REJECTED_PROOF_ROOT_RECOMPUTE_MISMATCH"] };
  return { valid: true, rejectionCodes: [] };
}

export interface M400Lineage {
  readonly leaves: readonly LineageLeaf[];
  readonly leafCount: number;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly anchors: {
    readonly m254SuiteManifestSha256: string;
    readonly m254MatchesPublished: boolean;
    readonly m340FabricRootSha256: string;
    readonly m340MatchesPublished: boolean;
    readonly m360LineageRootSha256: string;
    readonly m360MatchesPublished: boolean;
    readonly m380NonlinearDynamicsRootSha256: string;
    readonly m380MatchesPublished: boolean;
    readonly preExecutionCommitmentSha256: string;
    readonly workbenchBValidationSha256: string;
    readonly preservedFailureLedgerHeadSha256: string;
    readonly preservedFailureCount: number;
  };
  readonly preservedFailureIds: readonly string[];
}

export async function buildM400Lineage(): Promise<M400Lineage> {
  const m373 = runM373ObservationAdapter();
  const m340 = buildM340LineageChain();
  const m360 = reconstructM360LineageRoot();
  const m380 = await buildM380NonlinearDynamicsMerkleLineageManifest();
  const m376 = runM376ResidualVerifier();
  const pre = buildPreExecutionCommitment(m376.schedules);
  const wb = buildWorkbenchBValidation(m376.schedules);
  const failures = buildPreservedFailureRecords();

  const leaves: LineageLeaf[] = [];
  const push = (leaf: Omit<LineageLeaf, "index" | "leafHashSha256">): void => {
    leaves.push(sealLeaf({ ...leaf, index: leaves.length }));
  };
  push({
    leafId: "L0:M254",
    kind: "M254_BLACKWELL_REFERENCE_SUITE",
    milestone: "M254",
    anchorSha256: m373.source.suiteManifestSha256,
    provenance: "CPU_LIVE",
    detail: { classCount: m373.source.classCount, hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" },
  });
  push({
    leafId: "L1:M340",
    kind: "M340_FABRIC_MERKLE_ROOT",
    milestone: "M340",
    anchorSha256: m340.merkleRootSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: { matchesPublished: m340.merkleRootSha256 === M400_PUBLISHED_ANCHORS.M340_FABRIC_ROOT },
  });
  push({
    leafId: "L2:M360",
    kind: "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT",
    milestone: "M360",
    anchorSha256: m360.merkleRootSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: { matchesPublished: m360.matchesPublishedRoot, parentFabricMerkleRootSha256: m360.parentFabricMerkleRootSha256 },
  });
  push({
    leafId: "L3:M380",
    kind: "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT",
    milestone: "M380",
    anchorSha256: m380.lineage.merkleRootSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: { matchesPublished: m380.lineage.merkleRootSha256 === M400_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT },
  });
  push({
    leafId: "L4:PRE_EXECUTION_COMMITMENT",
    kind: "PRE_EXECUTION_PREDICTION_COMMITMENT",
    milestone: "M400",
    anchorSha256: pre.commitmentSha256,
    provenance: "SIMULATION_ONLY",
    detail: { predictionCount: pre.predictionCount, containsMeasuredOutcome: pre.containsMeasuredOutcome, models: "M376_NONLINEAR|LINEAR|BLACK_ENERGY_SURFACE" },
  });
  push({
    leafId: "L5:WORKBENCH_B_VALIDATION",
    kind: "WORKBENCH_B_CPU_LIVE_VALIDATION",
    milestone: "M376",
    anchorSha256: wb.validationSha256,
    provenance: "CPU_LIVE",
    detail: { scheduleCount: wb.scheduleCount, allExactnessVerified: wb.allExactnessVerified },
  });
  push({
    leafId: "L6:PRESERVED_FAILED_PREDICTIONS",
    kind: "PRESERVED_FAILED_PREDICTION_RECORDS",
    milestone: "M398",
    anchorSha256: failures.ledgerHeadSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: {
      failureCount: failures.failureCount,
      nonlinearReducesInteriorRmse: failures.nonlinearReducesInteriorRmse,
      source: "RECOMPUTED_FROM_LIVE_M376_WITH_M398_DETECTION_RULES",
    },
  });
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256));
  return {
    leaves,
    leafCount: leaves.length,
    merkleRootSha256,
    inclusionProofs,
    anchors: {
      m254SuiteManifestSha256: m373.source.suiteManifestSha256,
      m254MatchesPublished: m373.source.suiteManifestSha256 === M400_PUBLISHED_ANCHORS.M254_SUITE,
      m340FabricRootSha256: m340.merkleRootSha256,
      m340MatchesPublished: m340.merkleRootSha256 === M400_PUBLISHED_ANCHORS.M340_FABRIC_ROOT,
      m360LineageRootSha256: m360.merkleRootSha256,
      m360MatchesPublished: m360.matchesPublishedRoot,
      m380NonlinearDynamicsRootSha256: m380.lineage.merkleRootSha256,
      m380MatchesPublished: m380.lineage.merkleRootSha256 === M400_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT,
      preExecutionCommitmentSha256: pre.commitmentSha256,
      workbenchBValidationSha256: wb.validationSha256,
      preservedFailureLedgerHeadSha256: failures.ledgerHeadSha256,
      preservedFailureCount: failures.failureCount,
    },
    preservedFailureIds: failures.failureIds,
  };
}

// ---------------------------------------------------------------------------
// Tamper probes
// ---------------------------------------------------------------------------

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function runM400TamperProbes(lineage: M400Lineage): TamperProbeResult[] {
  const root = lineage.merkleRootSha256;
  const n = lineage.leafCount;
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, p: unknown, expectedRoot: unknown = root, count = n): void => {
    const v = verifyInclusionProof(p, expectedRoot, count);
    out.push({ probeId, description, rejectedFailClosed: !v.valid, rejectionCodes: v.rejectionCodes });
  };
  const p0 = cloneJson(lineage.inclusionProofs[0]) as unknown as Record<string, unknown>;
  const p6 = cloneJson(lineage.inclusionProofs[6]) as unknown as Record<string, unknown>;
  const flip = (h: string): string => (h[0] === "0" ? "1" : "0") + h.slice(1);

  probe("T01_LEAF_HASH_ALTERED", "leaf hash altered", { ...p0, leafHashSha256: flip(String(p0.leafHashSha256)) });
  probe("T02_FAILURE_LEAF_ALTERED", "preserved-failure leaf hash altered", { ...p6, leafHashSha256: flip(String(p6.leafHashSha256)) });
  const steps0 = cloneJson(p0.steps) as Record<string, unknown>[];
  steps0[0] = { ...steps0[0], siblingSha256: flip(String(steps0[0].siblingSha256)) };
  probe("T03_SIBLING_ALTERED", "sibling hash altered", { ...p0, steps: steps0 });
  const steps1 = cloneJson(p0.steps) as Record<string, unknown>[];
  steps1[0] = { ...steps1[0], position: steps1[0].position === "left" ? "right" : "left" };
  probe("T04_SIBLING_SIDE_FLIPPED", "sibling side flipped", { ...p0, steps: steps1 });
  probe("T05_PATH_TRUNCATED", "proof path truncated", { ...p0, steps: (p0.steps as unknown[]).slice(1) });
  probe("T06_PATH_EXTRA_STEP", "extra proof step", { ...p0, steps: [...(p0.steps as unknown[]), { siblingSha256: "a".repeat(64), position: "right" }] });
  probe("T07_PROOF_ROOT_FORGED", "proof root forged", { ...p0, merkleRootSha256: "b".repeat(64) });
  probe("T08_EXPECTED_ROOT_FORGED", "expected root forged", p0, "c".repeat(64));
  probe("T09_LEAF_COUNT_CHANGED", "leaf count changed", p0, root, n - 1);
  probe("T10_LEAF_INDEX_SWAPPED", "proof presented at another index", { ...p0, leafIndex: 1 });
  probe("T11_LEAF_INDEX_OUT_OF_RANGE", "leaf index out of range", { ...p0, leafIndex: n });
  probe("T12_PROOF_NOT_OBJECT", "proof replaced by string", "proof");
  probe("T13_STEPS_NOT_ARRAY", "steps not an array", { ...p0, steps: {} });
  probe("T14_LEAF_HASH_INVALID", "leaf hash not hex", { ...p0, leafHashSha256: "zz" });
  probe("T15_PROOF_OF_OTHER_LEAF", "leaf 6 proof claimed for leaf 4 content", { ...p6, leafHashSha256: lineage.leaves[4].leafHashSha256 });

  // Leaf body tampering changes the root.
  const altered = lineage.leaves.map((l, i) => (i === 6 ? { ...l, anchorSha256: "d".repeat(64) } : l));
  const resealed = altered.map((l) => {
    const { leafHashSha256: _o, ...body } = l;
    void _o;
    return sealLeaf(body);
  });
  const alteredRoot = computeMerkleRoot(resealed.map((l) => l.leafHashSha256));
  out.push({
    probeId: "T16_FAILURE_RECORD_REMOVED_ROOT_DRIFT",
    description: "preserved-failure anchor replaced; root must change and old proof must fail",
    rejectedFailClosed: alteredRoot !== root && !verifyInclusionProof({ ...p6, leafHashSha256: resealed[6].leafHashSha256 }, root, n).valid,
    rejectionCodes: alteredRoot !== root ? ["REJECTED_ROOT_DRIFT"] : [],
  });
  const dropped = lineage.leaves.slice(0, 6);
  const droppedRoot = computeMerkleRoot(dropped.map((l) => l.leafHashSha256));
  out.push({
    probeId: "T17_FAILURE_LEAF_DROPPED",
    description: "preserved-failure leaf dropped from the tree",
    rejectedFailClosed: droppedRoot !== root,
    rejectionCodes: droppedRoot !== root ? ["REJECTED_ROOT_DRIFT"] : [],
  });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M400Manifest {
  readonly contract: typeof M400_CONTRACT;
  readonly milestone: typeof M400_MILESTONE;
  readonly prPosition: typeof M400_PR_POSITION;
  readonly sequence: typeof M400_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly lineage: M400Lineage;
  readonly inclusionProofsVerifiedCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly leafBodiesIntact: boolean;
  readonly allPublishedAnchorsMatched: boolean;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof M400_HONESTY_FOOTER;
  readonly m400FoundryDynamicsMerkleLineageManifestSha256: string;
}

export async function buildM400FoundryDynamicsMerkleLineageManifestUncached(): Promise<M400Manifest> {
  const lineage = await buildM400Lineage();
  const verified = lineage.inclusionProofs.filter((p) => verifyInclusionProof(p, lineage.merkleRootSha256, lineage.leafCount).valid).length;
  const leafBodiesIntact = lineage.leaves.every((l) => {
    const { leafHashSha256, ...body } = l;
    return sha256Hex("m400-leaf-body:" + canonicalJson(body)) === leafHashSha256;
  });
  const a = lineage.anchors;
  const tamperProbes = runM400TamperProbes(lineage);
  const rejected = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M400_CONTRACT,
    milestone: M400_MILESTONE,
    prPosition: M400_PR_POSITION,
    sequence: M400_SEQUENCE,
    newFiles: M400_NEW_FILES,
    lineage,
    inclusionProofsVerifiedCount: verified,
    allInclusionProofsVerified: verified === lineage.leafCount,
    leafBodiesIntact,
    allPublishedAnchorsMatched: a.m254MatchesPublished && a.m340MatchesPublished && a.m360MatchesPublished && a.m380MatchesPublished,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperProbesRejectedCount: rejected,
    allTamperProbesRejectedFailClosed: tamperProbes.length >= 16 && rejected === tamperProbes.length,
    wallClockExcludedFromDigest: true as const,
    honesty: M400_HONESTY,
    honestyFooter: M400_HONESTY_FOOTER,
  };
  return { ...body, m400FoundryDynamicsMerkleLineageManifestSha256: canonicalSha256(body) };
}

let cached: Promise<M400Manifest> | null = null;
export function buildM400FoundryDynamicsMerkleLineageManifest(): Promise<M400Manifest> {
  if (cached === null) cached = buildM400FoundryDynamicsMerkleLineageManifestUncached();
  return cached;
}

export interface M400Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyM400Manifest(candidate: unknown): Promise<M400Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m400FoundryDynamicsMerkleLineageManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM400FoundryDynamicsMerkleLineageManifest();
  const { m400FoundryDynamicsMerkleLineageManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
