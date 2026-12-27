/**
 * M523: Virtual Silicon Foundry Merkle Lineage & Inclusion-Proof Verifier.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive
 * Architecture Builder, Pass 3, PR 3 of 5.
 *
 * Anchors the Pass 3 foundry artifacts (M521 CPU-only virtual architecture benchmarks,
 * M522 reference-envelope bottleneck matrix) alongside the canonical upstream plane roots
 * M380, M400, M421, M440, M456 and M481 on origin/main. Builds exact Merkle inclusion proofs
 * for all 8 leaves and verifies each proof against the recomputed root.
 *
 * All upstream roots are replay-stable canonical roots. canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";
import { isRecord, sha256Json, SHA256_RE } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { M254_HONESTY_FOOTER } from "../production-execution/blackwell-reference-suite";
import { buildM448CrossPlaneLineageManifest } from "../commercial-launch/m448-cross-plane-lineage";
import { buildM456LaunchMerkleGateManifest } from "../commercial-launch/m456-launch-merkle-gate";
import { buildM481AethelAssetMerkleLineageManifest } from "../aethel-asset/m481-asset-merkle";
import { buildM521CpuArchBenchmarkManifest, verifyM521CpuArchBenchmarkManifest } from "./m521-cpu-arch-benchmarks";
import { buildM522BottleneckMatrixManifest, verifyM522BottleneckMatrixManifest } from "./m522-bottleneck-matrix";

export const M523_CONTRACT = "aethel.virtual-silicon-foundry.m523-foundry-merkle-lineage/1" as const;
export const M523_MILESTONE = "M523" as const;
export const M523_SEQUENCE = "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M523_PASS = "PASS_3_CPU_ONLY_BENCHMARKS_ENVELOPE_MATRIX_MERKLE_GATE_API" as const;
export const M523_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const CANONICAL_ROOT_PREFIXES = Object.freeze({
  M380: "ea7dab4b",
  M400: "ea520c3f",
  M421: "231a053e",
  M440: "24a3535d",
  M456: "499bae63",
  M481: "1db78939",
} as const);

export interface FoundryMerkleLeaf {
  readonly leafId: string;
  readonly milestone: string;
  readonly kind: "ARTIFACT_MANIFEST" | "UPSTREAM_PLANE_ROOT";
  readonly anchorSha256: string;
  readonly canonicalPrefixMatched: boolean;
  readonly leafHashSha256: string;
}

export interface FoundryProofStep {
  readonly direction: "LEFT" | "RIGHT";
  readonly siblingSha256: string;
}

export interface FoundryInclusionProof {
  readonly leafId: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly leafHashSha256: string;
  readonly steps: readonly FoundryProofStep[];
  readonly expectedRootSha256: string;
}

export interface M523Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M523FoundryMerkleManifest {
  readonly contract: typeof M523_CONTRACT;
  readonly milestone: typeof M523_MILESTONE;
  readonly sequence: typeof M523_SEQUENCE;
  readonly pass: typeof M523_PASS;
  readonly canonicalUpstreamRoots: readonly Readonly<{
    milestone: string;
    merkleRootSha256: string;
    canonicalPrefix: string;
    prefixMatched: boolean;
  }>[];
  readonly allCanonicalPrefixesMatched: boolean;
  readonly upstreamArtifactsVerified: boolean;
  readonly lineage: Readonly<{
    merkleRootSha256: string;
    leafCount: number;
    leaves: readonly FoundryMerkleLeaf[];
    inclusionProofs: readonly FoundryInclusionProof[];
    verifiedInclusionProofCount: number;
    allInclusionProofsVerified: boolean;
  }>;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    virtualSiliconMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    liveHardwareMeasured: false;
    physicalChipStatus: "NOT_ESTABLISHED";
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M523_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m523FoundryMerkleManifestSha256: string;
}

function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function foundryLeafHash(leafId: string, anchorSha256: string): string {
  return sha256Text("virtual-silicon-foundry-merkle-leaf:" + leafId + ":" + anchorSha256);
}

export function foundryNodeHash(left: string, right: string): string {
  return sha256Text("virtual-silicon-foundry-merkle-node:" + left + ":" + right);
}

export function computeFoundryMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) throw new Error("M523: cannot compute Merkle root over 0 leaves");
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(foundryNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildFoundryInclusionProof(
  leaves: readonly FoundryMerkleLeaf[],
  leafIndex: number,
  expectedRootSha256: string,
): FoundryInclusionProof {
  if (leafIndex < 0 || leafIndex >= leaves.length) throw new Error("M523: leaf index out of bounds");
  const steps: FoundryProofStep[] = [];
  let idx = leafIndex;
  let level = leaves.map((l) => l.leafHashSha256);
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < level.length ? idx + 1 : idx;
    steps.push(Object.freeze({ direction: isRight ? ("LEFT" as const) : ("RIGHT" as const), siblingSha256: level[siblingIdx] }));
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(foundryNodeHash(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return Object.freeze({
    leafId: leaves[leafIndex].leafId,
    leafIndex,
    leafCount: leaves.length,
    leafHashSha256: leaves[leafIndex].leafHashSha256,
    steps: Object.freeze(steps),
    expectedRootSha256,
  });
}

export function verifyFoundryInclusionProof(proof: unknown, expectedRootSha256: string, expectedLeafCount: number): M523Verification {
  if (!isRecord(proof)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_PROOF"] };
  const codes: string[] = [];
  if (proof.leafCount !== expectedLeafCount) codes.push("REJECTED_LEAF_COUNT_MISMATCH");
  if (proof.expectedRootSha256 !== expectedRootSha256) codes.push("REJECTED_EXPECTED_ROOT_MISMATCH");
  if (typeof proof.leafHashSha256 !== "string" || !SHA256_RE.test(proof.leafHashSha256)) codes.push("REJECTED_INVALID_LEAF_HASH");
  if (!Array.isArray(proof.steps)) return { accepted: false, rejectionCodes: [...codes, "REJECTED_MISSING_STEPS"] };
  if (codes.length > 0) return { accepted: false, rejectionCodes: codes };
  let current = proof.leafHashSha256 as string;
  for (const step of proof.steps) {
    if (
      !isRecord(step) ||
      (step.direction !== "LEFT" && step.direction !== "RIGHT") ||
      typeof step.siblingSha256 !== "string" ||
      !SHA256_RE.test(step.siblingSha256)
    ) {
      return { accepted: false, rejectionCodes: ["REJECTED_INVALID_PROOF_STEP"] };
    }
    current = step.direction === "LEFT" ? foundryNodeHash(step.siblingSha256, current) : foundryNodeHash(current, step.siblingSha256);
  }
  if (current !== expectedRootSha256) codes.push("REJECTED_COMPUTED_ROOT_MISMATCH");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function planeRoot(planes: readonly { readonly milestone: string; readonly merkleRootSha256: string }[], milestone: string): string {
  const hit = planes.find((p) => p.milestone === milestone);
  if (hit === undefined) throw new Error("M523: missing canonical plane root " + milestone);
  return hit.merkleRootSha256;
}

export async function buildM523FoundryMerkleManifest(): Promise<M523FoundryMerkleManifest> {
  const m521 = buildM521CpuArchBenchmarkManifest();
  const m522 = buildM522BottleneckMatrixManifest();
  const [m448, m456, m481] = await Promise.all([
    buildM448CrossPlaneLineageManifest(),
    buildM456LaunchMerkleGateManifest(),
    buildM481AethelAssetMerkleLineageManifest(),
  ]);
  const upstream = [
    { milestone: "M380", root: planeRoot(m448.planes, "M380"), prefix: CANONICAL_ROOT_PREFIXES.M380 },
    { milestone: "M400", root: planeRoot(m448.planes, "M400"), prefix: CANONICAL_ROOT_PREFIXES.M400 },
    { milestone: "M421", root: planeRoot(m448.planes, "M421"), prefix: CANONICAL_ROOT_PREFIXES.M421 },
    { milestone: "M440", root: planeRoot(m448.planes, "M440"), prefix: CANONICAL_ROOT_PREFIXES.M440 },
    { milestone: "M456", root: m456.lineage.merkleRootSha256, prefix: CANONICAL_ROOT_PREFIXES.M456 },
    { milestone: "M481", root: m481.lineage.merkleRootSha256, prefix: CANONICAL_ROOT_PREFIXES.M481 },
  ];
  const canonicalUpstreamRoots = Object.freeze(
    upstream.map((u) =>
      Object.freeze({
        milestone: u.milestone,
        merkleRootSha256: u.root,
        canonicalPrefix: u.prefix,
        prefixMatched: u.root.startsWith(u.prefix),
      }),
    ),
  );

  const rawLeaves: { leafId: string; milestone: string; kind: "ARTIFACT_MANIFEST" | "UPSTREAM_PLANE_ROOT"; anchorSha256: string; canonicalPrefixMatched: boolean }[] = [
    {
      leafId: "M521_CPU_ONLY_VIRTUAL_ARCH_BENCHMARKS",
      milestone: "M521",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m521.m521CpuArchBenchmarkManifestSha256,
      canonicalPrefixMatched: verifyM521CpuArchBenchmarkManifest(m521).accepted,
    },
    {
      leafId: "M522_REFERENCE_ENVELOPE_BOTTLENECK_MATRIX",
      milestone: "M522",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m522.m522BottleneckMatrixManifestSha256,
      canonicalPrefixMatched: verifyM522BottleneckMatrixManifest(m522).accepted,
    },
    ...upstream.map((u) => ({
      leafId: u.milestone + "_CANONICAL_ROOT",
      milestone: u.milestone,
      kind: "UPSTREAM_PLANE_ROOT" as const,
      anchorSha256: u.root,
      canonicalPrefixMatched: u.root.startsWith(u.prefix),
    })),
  ];
  const leaves: readonly FoundryMerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) => Object.freeze({ ...l, leafHashSha256: foundryLeafHash(l.leafId, l.anchorSha256) })),
  );
  const merkleRootSha256 = computeFoundryMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs = Object.freeze(leaves.map((_, i) => buildFoundryInclusionProof(leaves, i, merkleRootSha256)));
  const verifiedInclusionProofCount = inclusionProofs.filter(
    (p) => verifyFoundryInclusionProof(p, merkleRootSha256, leaves.length).accepted,
  ).length;

  const body = {
    contract: M523_CONTRACT,
    milestone: M523_MILESTONE,
    sequence: M523_SEQUENCE,
    pass: M523_PASS,
    canonicalUpstreamRoots,
    allCanonicalPrefixesMatched: canonicalUpstreamRoots.every((r) => r.prefixMatched),
    upstreamArtifactsVerified:
      verifyM521CpuArchBenchmarkManifest(m521).accepted && verifyM522BottleneckMatrixManifest(m522).accepted,
    lineage: Object.freeze({
      merkleRootSha256,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    }),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      liveHardwareMeasured: false as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M523_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m523FoundryMerkleManifestSha256: sha256Json(body) });
}

export async function verifyM523FoundryMerkleManifest(candidate: unknown): Promise<M523Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m523FoundryMerkleManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM523FoundryMerkleManifest();
  if (claimed !== live.m523FoundryMerkleManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const lineage = candidate.lineage;
  if (!isRecord(lineage) || !Array.isArray(lineage.leaves) || !Array.isArray(lineage.inclusionProofs)) {
    codes.push("REJECTED_MALFORMED_LINEAGE");
  } else {
    const root = lineage.merkleRootSha256;
    if (typeof root !== "string" || root !== live.lineage.merkleRootSha256) codes.push("REJECTED_MERKLE_ROOT_MISMATCH");
    for (const proof of lineage.inclusionProofs) {
      if (!verifyFoundryInclusionProof(proof, live.lineage.merkleRootSha256, live.lineage.leafCount).accepted) {
        codes.push("REJECTED_INCLUSION_PROOF");
        break;
      }
    }
    for (const leaf of lineage.leaves) {
      if (!isRecord(leaf) || typeof leaf.leafId !== "string" || typeof leaf.anchorSha256 !== "string") {
        codes.push("REJECTED_MALFORMED_LEAF");
        break;
      }
      if (leaf.leafHashSha256 !== foundryLeafHash(leaf.leafId, leaf.anchorSha256)) {
        codes.push("REJECTED_TAMPERED_MERKLE_LEAF");
        break;
      }
    }
  }
  const h = candidate.honesty;
  if (!isRecord(h)) codes.push("REJECTED_MALFORMED_HONESTY");
  else {
    if (h.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
    if (h.liveHardwareMeasured !== false) codes.push("REJECTED_HARDWARE_OVERCLAIM");
    if (h.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
