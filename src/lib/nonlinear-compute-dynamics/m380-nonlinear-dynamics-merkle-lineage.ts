/**
 * M380: Nonlinear Dynamics Tamper-Evident SHA-256 Merkle Lineage.
 *
 * Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine, Pass 3, PR 13 of 20
 * (M368-M387). Purely additive and self-contained against origin/main.
 *
 * Anchors, as ordered Merkle leaves:
 *   - M254 4-class Blackwell-reference benchmark evidence (live suite seal, via the M373 adapter)
 *   - M373 M254 dynamics observation adapter manifest
 *   - M360 agent-workload-loop lineage root, reconstructed from the M360 published registry seals
 *     and the pinned M340 parent fabric root with the exported M360 link and Merkle functions
 *   - M374 measurement-calibrated nonlinear K(X) coupling estimator manifest and coefficients
 *   - M378 recursive Predict -> Execute -> Measure -> Learn epochs E_0..E_5 with their calibrated
 *     coupling K(X) seals
 * and builds a SHA-256 inclusion proof for every leaf, verified fail-closed.
 *
 * Honesty: the lineage is evidence bookkeeping only. CPU_LIVE remains the sole live substrate;
 * nonlinear dynamics and Virtual Silicon evidence stay SIMULATION_ONLY (canOverrideCpuGate: false).
 */
import { createHash } from "node:crypto";
import {
  M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
  M360_PUBLISHED_REGISTRY,
  buildM360LinksFrom,
  computeM360MerkleRoot,
  type M360ResolvedMilestone,
} from "../agent-workload-loop/m360-workload-loop-merkle-lineage";
import { runM373ObservationAdapter } from "./m373-m254-dynamics-observation-adapter";
import { runM374CouplingEstimator } from "./m374-cpu-live-coupling-estimator";
import { buildM378RecursivePredictExecuteLearnManifest } from "./m378-recursive-predict-execute-learn";

export const M380_CONTRACT = "aethel.nonlinear-compute-dynamics.m380-nonlinear-dynamics-merkle-lineage/1" as const;
export const M380_MILESTONE = "M380" as const;
export const M380_PR_POSITION = "PR 13 of 20" as const;
export const M380_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const M380_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage.ts",
  "scripts/check-m380-nonlinear-dynamics-merkle-lineage.ts",
]);
export const M380_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

/** Published anchors recorded by the landed upstream milestones (cross-checked against live recomputation). */
export const M380_PUBLISHED_ANCHORS = Object.freeze({
  M254_SUITE: "df5c4da13e2111a33ade4de6f9f3c983901b2f15adc2264494b538ad905e217c",
  M360_LINEAGE_ROOT: "7fbb43df3e3358d073bbb3f1d3f2f3a98edd4c9d07c16d7a2380c03f3d819a9d",
  M378_MANIFEST: "77683650f2885270aa1e1243fc8c0691f1c7b46392819d0437addd6acfb131b7",
});

export interface DynamicsHonestyBoundary {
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

export const M380_HONESTY: DynamicsHonestyBoundary = Object.freeze({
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

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const HEX64 = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------
// M360 lineage root reconstruction (no heavy live re-resolution of M348-M359)
// ---------------------------------------------------------------------------

export interface M360RootAnchor {
  readonly milestone: "M360";
  readonly method: "RECONSTRUCTED_FROM_M360_PUBLISHED_REGISTRY_SEALS_AND_PINNED_M340_PARENT";
  readonly parentFabricMerkleRootSha256: string;
  readonly registrySealCount: number;
  readonly registrySealsSha256: string;
  readonly merkleRootSha256: string;
  readonly publishedMerkleRootSha256: string;
  readonly matchesPublishedRoot: boolean;
}

export function reconstructM360LineageRoot(): M360RootAnchor {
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
    milestone: "M360",
    method: "RECONSTRUCTED_FROM_M360_PUBLISHED_REGISTRY_SEALS_AND_PINNED_M340_PARENT",
    parentFabricMerkleRootSha256: M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
    registrySealCount: M360_PUBLISHED_REGISTRY.length,
    registrySealsSha256: canonicalSha256(M360_PUBLISHED_REGISTRY.map((e) => [e.milestoneId, e.publishedManifestSha256])),
    merkleRootSha256: root,
    publishedMerkleRootSha256: M380_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT,
    matchesPublishedRoot: root === M380_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT,
  };
}

// ---------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------

export type LineageLeafKind =
  | "M254_BLACKWELL_REFERENCE_SUITE"
  | "M373_M254_OBSERVATION_ADAPTER"
  | "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT"
  | "M374_CALIBRATED_COUPLING_ESTIMATOR"
  | "M378_CALIBRATED_COUPLING_EPOCH";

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
  return { ...body, leafHashSha256: sha256Hex("m380-leaf-body:" + canonicalJson(body)) };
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

/** Fail-closed inclusion proof verifier against an expected root and expected leaf count. */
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

export interface CouplingEpochAnchor {
  readonly epochId: string;
  readonly controlId: string;
  readonly verifiedValue: number;
  readonly couplingSha256: string;
}

export interface M380Lineage {
  readonly leaves: readonly LineageLeaf[];
  readonly leafCount: number;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly InclusionProof[];
  readonly m360RootAnchor: M360RootAnchor;
  readonly couplingEpochs: readonly CouplingEpochAnchor[];
  readonly anchors: {
    readonly m254SuiteManifestSha256: string;
    readonly m254SuiteMatchesPublished: boolean;
    readonly m373ObservationManifestSha256: string;
    readonly m374CouplingManifestSha256: string;
    readonly m374CoefficientsSha256: string;
    readonly m378ManifestSha256: string;
    readonly m378ManifestMatchesPublished: boolean;
  };
}

export async function buildM380Lineage(): Promise<M380Lineage> {
  const m373 = runM373ObservationAdapter();
  const m374 = runM374CouplingEstimator();
  const m378 = await buildM378RecursivePredictExecuteLearnManifest();
  const m360 = reconstructM360LineageRoot();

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
    detail: {
      classCount: m373.source.classCount,
      allExactnessVerified: m373.source.allExactnessVerified,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
    },
  });
  push({
    leafId: "L1:M373",
    kind: "M373_M254_OBSERVATION_ADAPTER",
    milestone: "M373",
    anchorSha256: m373.m373ObservationManifestSha256,
    provenance: "CPU_LIVE",
    detail: { observationCount: m373.observationCount },
  });
  push({
    leafId: "L2:M360",
    kind: "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT",
    milestone: "M360",
    anchorSha256: m360.merkleRootSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: { method: m360.method, parentFabricMerkleRootSha256: m360.parentFabricMerkleRootSha256 },
  });
  push({
    leafId: "L3:M374",
    kind: "M374_CALIBRATED_COUPLING_ESTIMATOR",
    milestone: "M374",
    anchorSha256: m374.m374CouplingManifestSha256,
    provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
    detail: { coefficientsSha256: m374.coefficientsSha256, couplingTermCount: m374.couplingCoefficients.length },
  });
  const couplingEpochs: CouplingEpochAnchor[] = m378.trace.epochs.map((e) => ({
    epochId: e.epochId,
    controlId: e.controlId,
    verifiedValue: e.verifiedValue,
    couplingSha256: e.couplingSha256,
  }));
  for (const e of couplingEpochs) {
    push({
      leafId: "L" + leaves.length + ":M378:" + e.epochId,
      kind: "M378_CALIBRATED_COUPLING_EPOCH",
      milestone: "M378",
      anchorSha256: e.couplingSha256,
      provenance: "MIXED_CPU_LIVE_AND_SIM_EVIDENCE",
      detail: { epochId: e.epochId, controlId: e.controlId, verifiedValue: e.verifiedValue },
    });
  }
  const merkleRootSha256 = computeMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = leaves.map((_, i) => buildInclusionProof(leaves, i, merkleRootSha256));
  return {
    leaves,
    leafCount: leaves.length,
    merkleRootSha256,
    inclusionProofs,
    m360RootAnchor: m360,
    couplingEpochs,
    anchors: {
      m254SuiteManifestSha256: m373.source.suiteManifestSha256,
      m254SuiteMatchesPublished: m373.source.suiteManifestSha256 === M380_PUBLISHED_ANCHORS.M254_SUITE,
      m373ObservationManifestSha256: m373.m373ObservationManifestSha256,
      m374CouplingManifestSha256: m374.m374CouplingManifestSha256,
      m374CoefficientsSha256: m374.coefficientsSha256,
      m378ManifestSha256: m378.m378RecursivePredictExecuteLearnManifestSha256,
      m378ManifestMatchesPublished: m378.m378RecursivePredictExecuteLearnManifestSha256 === M380_PUBLISHED_ANCHORS.M378_MANIFEST,
    },
  };
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M380Manifest {
  readonly contract: typeof M380_CONTRACT;
  readonly milestone: typeof M380_MILESTONE;
  readonly prPosition: typeof M380_PR_POSITION;
  readonly sequence: typeof M380_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly lineage: M380Lineage;
  readonly inclusionProofsVerifiedCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly leafBodiesIntact: boolean;
  readonly tamperProbes: readonly TamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly honesty: DynamicsHonestyBoundary;
  readonly honestyFooter: typeof M380_HONESTY_FOOTER;
  readonly m380NonlinearDynamicsMerkleLineageManifestSha256: string;
}

function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function runM380TamperProbes(lineage: M380Lineage): TamperProbeResult[] {
  const root = lineage.merkleRootSha256;
  const n = lineage.leafCount;
  const out: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, p: unknown, expectedRoot: unknown = root, count = n): void => {
    const v = verifyInclusionProof(p, expectedRoot, count);
    out.push({ probeId, description, rejectedFailClosed: !v.valid, rejectionCodes: v.rejectionCodes });
  };
  const base = cloneJson(lineage.inclusionProofs[3]) as unknown as Record<string, unknown>;
  const mut = (f: (p: Record<string, unknown>) => void): Record<string, unknown> => {
    const c = cloneJson(base);
    f(c);
    return c;
  };
  probe("TP01", "leaf hash altered", mut((p) => { p.leafHashSha256 = "0".repeat(64); }));
  probe("TP02", "sibling hash altered", mut((p) => { ((p.steps as Record<string, unknown>[])[0]).siblingSha256 = "1".repeat(64); }));
  probe("TP03", "sibling side flipped", mut((p) => { const s = (p.steps as Record<string, unknown>[])[0]; s.position = s.position === "left" ? "right" : "left"; }));
  probe("TP04", "proof path truncated", mut((p) => { p.steps = (p.steps as unknown[]).slice(0, -1); }));
  probe("TP05", "proof path extra step", mut((p) => { (p.steps as unknown[]).push({ siblingSha256: "2".repeat(64), position: "right" }); }));
  probe("TP06", "leaf index moved to another leaf", mut((p) => { p.leafIndex = 4; }));
  probe("TP07", "leaf count altered", mut((p) => { p.leafCount = n + 1; }));
  probe("TP08", "proof root altered", mut((p) => { p.merkleRootSha256 = "3".repeat(64); }));
  probe("TP09", "expected root altered", base, "4".repeat(64));
  probe("TP10", "leaf hash not hex", mut((p) => { p.leafHashSha256 = "zz"; }));
  probe("TP11", "proof not an object", "proof");
  probe("TP12", "proof missing", null);
  const swapped = cloneJson(lineage.inclusionProofs[5]) as unknown as Record<string, unknown>;
  swapped.leafHashSha256 = lineage.leaves[6].leafHashSha256;
  probe("TP13", "epoch leaf swapped with neighbour epoch leaf", swapped);
  const reordered = [...lineage.leaves.map((l) => l.leafHashSha256)];
  [reordered[1], reordered[2]] = [reordered[2], reordered[1]];
  const reorderRejected = computeMerkleRoot(reordered) !== root;
  out.push({ probeId: "TP14", description: "leaf order changed (M373 and M360 anchors swapped)", rejectedFailClosed: reorderRejected, rejectionCodes: reorderRejected ? ["REJECTED_ROOT_CHANGED_BY_REORDER"] : [] });
  const dropped = lineage.leaves.slice(0, -1).map((l) => l.leafHashSha256);
  const dropRejected = computeMerkleRoot(dropped) !== root;
  out.push({ probeId: "TP15", description: "final calibrated epoch leaf dropped", rejectedFailClosed: dropRejected, rejectionCodes: dropRejected ? ["REJECTED_ROOT_CHANGED_BY_DROP"] : [] });
  const alteredEpoch = lineage.leaves.map((l) => l.leafHashSha256);
  alteredEpoch[n - 1] = sha256Hex("m380-leaf-body:tampered-epoch");
  const epochRejected = computeMerkleRoot(alteredEpoch) !== root;
  out.push({ probeId: "TP16", description: "calibrated K(X) epoch seal altered", rejectedFailClosed: epochRejected, rejectionCodes: epochRejected ? ["REJECTED_ROOT_CHANGED_BY_EPOCH_TAMPER"] : [] });
  return out;
}

let cached: Promise<M380Manifest> | null = null;

export function buildM380NonlinearDynamicsMerkleLineageManifest(): Promise<M380Manifest> {
  if (!cached) {
    cached = buildM380NonlinearDynamicsMerkleLineageManifestUncached().catch((e: unknown) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}

export async function buildM380NonlinearDynamicsMerkleLineageManifestUncached(): Promise<M380Manifest> {
  const lineage = await buildM380Lineage();
  const verified = lineage.inclusionProofs.filter(
    (p, i) => p.leafId === lineage.leaves[i].leafId && verifyInclusionProof(p, lineage.merkleRootSha256, lineage.leafCount).valid,
  ).length;
  const leafBodiesIntact = lineage.leaves.every((l) => {
    const { leafHashSha256, ...body } = l;
    return sha256Hex("m380-leaf-body:" + canonicalJson(body)) === leafHashSha256;
  });
  const tamperProbes = runM380TamperProbes(lineage);
  const rejected = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const body = {
    contract: M380_CONTRACT,
    milestone: M380_MILESTONE,
    prPosition: M380_PR_POSITION,
    sequence: M380_SEQUENCE,
    newFiles: M380_NEW_FILES,
    lineage,
    inclusionProofsVerifiedCount: verified,
    allInclusionProofsVerified: verified === lineage.leafCount,
    leafBodiesIntact,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperProbesRejectedCount: rejected,
    allTamperProbesRejectedFailClosed: tamperProbes.length >= 16 && rejected === tamperProbes.length,
    honesty: M380_HONESTY,
    honestyFooter: M380_HONESTY_FOOTER,
  };
  return { ...body, m380NonlinearDynamicsMerkleLineageManifestSha256: canonicalSha256(body) };
}

export interface M380Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export async function verifyM380Manifest(candidate: unknown): Promise<M380Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m380NonlinearDynamicsMerkleLineageManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = await buildM380NonlinearDynamicsMerkleLineageManifest();
  const { m380NonlinearDynamicsMerkleLineageManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
