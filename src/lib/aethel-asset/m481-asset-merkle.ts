/**
 * M481: Aethel Asset Merkle Lineage & Fail-Closed Verifier.
 *
 * Aethel Node Asset Consolidation & Computational Advantage (M468-M487), Pass 3, PR 4 of 5 (M478-M482).
 *
 * Anchors the consolidated Pass 3 computational advantage artifacts (M478 4-way compounding proof,
 * M479 bounded extrapolation guard, M480 computational advantage scoreboard) alongside the
 * canonical upstream plane roots:
 *   - M421 Virtual GPU Trajectory Merkle root (231a053e...)
 *   - M440 Equivalent-Linear Material Merkle root (24a3535d...)
 *   - M449 OOD Generalization Stress Suite manifest digest
 *
 * Generates and verifies Merkle inclusion proofs for all 6 leaves and executes 8 fail-closed
 * tamper & overclaim rejection probes (100% rejection required).
 */
import { createHash } from "node:crypto";
import {
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  SHA256_RE,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM440EquivalentLinearMerkleLineageManifest } from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { buildM421VgpuTrajectoryMerkleLineageManifest } from "../virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { runM478FourWayCompoundingProof } from "./m478-four-way-compounding";
import { runM479ExtrapolationGuardBenchmark } from "./m479-extrapolation-guard";
import { buildM480AdvantageScoreboardManifest } from "./m480-advantage-scoreboard";

export const M481_CONTRACT = "aethel.aethel-asset.m481-aethel-asset-merkle-lineage/1" as const;
export const M481_MILESTONE = "M481" as const;
export const M481_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M481_PASS = "PASS_3_COMPOUNDING_EXTRAPOLATION_SCOREBOARD_MERKLE_API" as const;
export const M481_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export const CANONICAL_M421_ROOT_PREFIX = "231a053e" as const;
export const CANONICAL_M440_ROOT_PREFIX = "24a3535d" as const;

export interface AethelAssetMerkleLeaf {
  readonly leafId: string;
  readonly milestone: string;
  readonly kind: "ARTIFACT_MANIFEST" | "UPSTREAM_PLANE_ROOT";
  readonly anchorSha256: string;
  readonly leafHashSha256: string;
}

export interface AethelAssetProofStep {
  readonly direction: "LEFT" | "RIGHT";
  readonly siblingSha256: string;
}

export interface AethelAssetInclusionProof {
  readonly leafId: string;
  readonly leafIndex: number;
  readonly leafCount: number;
  readonly leafHashSha256: string;
  readonly steps: readonly AethelAssetProofStep[];
  readonly expectedRootSha256: string;
}

export interface AethelAssetTamperProbeResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M481AssetMerkleManifest {
  readonly contract: typeof M481_CONTRACT;
  readonly milestone: typeof M481_MILESTONE;
  readonly sequence: typeof M481_SEQUENCE;
  readonly pass: typeof M481_PASS;
  readonly canonicalUpstreamRoots: Readonly<{
    m421VgpuMerkleRootSha256: string;
    m421PrefixMatched: boolean;
    m440EquivalentLinearMerkleRootSha256: string;
    m440PrefixMatched: boolean;
  }>;
  readonly lineage: Readonly<{
    merkleRootSha256: string;
    leafCount: number;
    leaves: readonly AethelAssetMerkleLeaf[];
    inclusionProofs: readonly AethelAssetInclusionProof[];
    verifiedInclusionProofCount: number;
    allInclusionProofsVerified: boolean;
  }>;
  readonly tamperGate: Readonly<{
    totalProbeCount: number;
    rejectedProbeCount: number;
    allTamperProbesRejected: boolean;
    probes: readonly AethelAssetTamperProbeResult[];
  }>;
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
    zeroHardwareParityOrSpeedupClaim: true;
  }>;
  readonly honestyFooter: typeof M481_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m481AssetMerkleManifestSha256: string;
}

export interface M481Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function aethelAssetLeafHash(leafId: string, anchorSha256: string): string {
  return sha256Text("aethel-asset-merkle-leaf:" + leafId + ":" + anchorSha256);
}

export function aethelAssetNodeHash(left: string, right: string): string {
  return sha256Text("aethel-asset-merkle-node:" + left + ":" + right);
}

export function computeAethelAssetMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) throw new Error("M481: cannot compute Merkle root over 0 leaves");
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(aethelAssetNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildAethelAssetInclusionProof(
  leaves: readonly AethelAssetMerkleLeaf[],
  leafIndex: number,
  expectedRootSha256: string,
): AethelAssetInclusionProof {
  if (leafIndex < 0 || leafIndex >= leaves.length) {
    throw new Error("M481: leaf index out of bounds " + String(leafIndex));
  }
  const steps: AethelAssetProofStep[] = [];
  let idx = leafIndex;
  let level = leaves.map((l) => l.leafHashSha256);
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < level.length ? idx + 1 : idx;
    steps.push(
      Object.freeze({
        direction: isRight ? ("LEFT" as const) : ("RIGHT" as const),
        siblingSha256: level[siblingIdx],
      }),
    );
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(aethelAssetNodeHash(left, right));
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

export function verifyAethelAssetInclusionProof(
  proof: unknown,
  expectedRootSha256: string,
  expectedLeafCount: number,
): M481Verification {
  if (!isRecord(proof)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_PROOF"] };
  const codes: string[] = [];
  if (proof.leafCount !== expectedLeafCount) codes.push("REJECTED_LEAF_COUNT_MISMATCH");
  if (proof.expectedRootSha256 !== expectedRootSha256) codes.push("REJECTED_EXPECTED_ROOT_MISMATCH");
  if (typeof proof.leafHashSha256 !== "string" || !SHA256_RE.test(proof.leafHashSha256)) {
    codes.push("REJECTED_INVALID_LEAF_HASH");
  }
  if (!Array.isArray(proof.steps)) {
    codes.push("REJECTED_MISSING_STEPS");
    return { accepted: false, rejectionCodes: codes };
  }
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
    current =
      step.direction === "LEFT"
        ? aethelAssetNodeHash(step.siblingSha256, current)
        : aethelAssetNodeHash(current, step.siblingSha256);
  }
  if (current !== expectedRootSha256) {
    codes.push("REJECTED_COMPUTED_ROOT_MISMATCH");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function validateHonestyPosture(candidate: unknown): M481Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_HONESTY"] };
  const codes: string[] = [];
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_INVALID_SUBSTRATE");
  if (candidate.modelMode !== "SIMULATION_ONLY") codes.push("REJECTED_INVALID_MODEL_MODE");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_FALSE");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (candidate.zeroHardwareParityOrSpeedupClaim !== true) {
    codes.push("REJECTED_HARDWARE_OVERCLAIM");
  }
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    codes.push("REJECTED_SAVINGS_OVERCLAIM");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export async function buildM481AethelAssetMerkleLineageManifest(): Promise<M481AssetMerkleManifest> {
  const m478 = runM478FourWayCompoundingProof();
  const m479 = runM479ExtrapolationGuardBenchmark();
  const m480 = buildM480AdvantageScoreboardManifest();
  const m449 = runM449OodGeneralizationStressSuite();
  const [m421, m440] = await Promise.all([
    buildM421VgpuTrajectoryMerkleLineageManifest(),
    buildM440EquivalentLinearMerkleLineageManifest(),
  ]);

  const m421Root = m421.lineage.merkleRootSha256;
  const m440Root = m440.lineage.merkleRootSha256;
  const m421PrefixMatched = m421Root.startsWith(CANONICAL_M421_ROOT_PREFIX);
  const m440PrefixMatched = m440Root.startsWith(CANONICAL_M440_ROOT_PREFIX);

  const rawLeaves: readonly {
    leafId: string;
    milestone: string;
    kind: "ARTIFACT_MANIFEST" | "UPSTREAM_PLANE_ROOT";
    anchorSha256: string;
  }[] = [
    {
      leafId: "M478_FOUR_WAY_COMPOUNDING",
      milestone: "M478",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m478.m478FourWayCompoundingManifestSha256,
    },
    {
      leafId: "M479_EXTRAPOLATION_GUARD",
      milestone: "M479",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m479.m479ExtrapolationGuardManifestSha256,
    },
    {
      leafId: "M480_ADVANTAGE_SCOREBOARD",
      milestone: "M480",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m480.m480AdvantageScoreboardManifestSha256,
    },
    {
      leafId: "M421_VGPU_TRAJECTORY_ROOT",
      milestone: "M421",
      kind: "UPSTREAM_PLANE_ROOT",
      anchorSha256: m421Root,
    },
    {
      leafId: "M440_EQUIVALENT_LINEAR_ROOT",
      milestone: "M440",
      kind: "UPSTREAM_PLANE_ROOT",
      anchorSha256: m440Root,
    },
    {
      leafId: "M449_OOD_GENERALIZATION",
      milestone: "M449",
      kind: "ARTIFACT_MANIFEST",
      anchorSha256: m449.m449OodGeneralizationManifestSha256,
    },
  ];

  const leaves: readonly AethelAssetMerkleLeaf[] = Object.freeze(
    rawLeaves.map((l) =>
      Object.freeze({
        ...l,
        leafHashSha256: aethelAssetLeafHash(l.leafId, l.anchorSha256),
      }),
    ),
  );

  const merkleRootSha256 = computeAethelAssetMerkleRoot(leaves.map((l) => l.leafHashSha256));
  const inclusionProofs: readonly AethelAssetInclusionProof[] = Object.freeze(
    leaves.map((_, idx) => buildAethelAssetInclusionProof(leaves, idx, merkleRootSha256)),
  );
  const verifiedInclusionProofCount = inclusionProofs.filter(
    (p) => verifyAethelAssetInclusionProof(p, merkleRootSha256, leaves.length).accepted,
  ).length;

  const baseHonesty = Object.freeze({
    liveExecutionSubstrate: "CPU_LIVE" as const,
    modelMode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
    acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
    physicalBoardStatus: "needs real board" as const,
    zeroHardwareParityOrSpeedupClaim: true as const,
  });

  // 8 Fail-Closed Tamper & Overclaim Probes
  const p0 = inclusionProofs[0];
  const flippedHash = (p0.leafHashSha256.startsWith("0") ? "1" : "0") + p0.leafHashSha256.slice(1);
  const flippedSibling =
    (p0.steps[0].siblingSha256.startsWith("0") ? "1" : "0") + p0.steps[0].siblingSha256.slice(1);
  const wrongRoot = (merkleRootSha256.startsWith("0") ? "1" : "0") + merkleRootSha256.slice(1);

  const probeChecks: readonly { probeId: string; res: M481Verification }[] = [
    {
      probeId: "TAMPER_MUTATED_LEAF_HASH",
      res: verifyAethelAssetInclusionProof({ ...p0, leafHashSha256: flippedHash }, merkleRootSha256, leaves.length),
    },
    {
      probeId: "TAMPER_MUTATED_SIBLING_STEP",
      res: verifyAethelAssetInclusionProof(
        {
          ...p0,
          steps: [{ ...p0.steps[0], siblingSha256: flippedSibling }, ...p0.steps.slice(1)],
        },
        merkleRootSha256,
        leaves.length,
      ),
    },
    {
      probeId: "TAMPER_WRONG_MERKLE_ROOT",
      res: verifyAethelAssetInclusionProof(p0, wrongRoot, leaves.length),
    },
    {
      probeId: "TAMPER_FORGED_LEAF_COUNT",
      res: verifyAethelAssetInclusionProof({ ...p0, leafCount: leaves.length + 1 }, merkleRootSha256, leaves.length),
    },
    {
      probeId: "OVERCLAIM_CPU_GATE_OVERRIDE",
      res: validateHonestyPosture({ ...baseHonesty, canOverrideCpuGate: true }),
    },
    {
      probeId: "OVERCLAIM_MODEL_MODE_CPU_LIVE",
      res: validateHonestyPosture({ ...baseHonesty, modelMode: "CPU_LIVE" }),
    },
    {
      probeId: "OVERCLAIM_HARDWARE_PARITY",
      res: validateHonestyPosture({ ...baseHonesty, zeroHardwareParityOrSpeedupClaim: false }),
    },
    {
      probeId: "OVERCLAIM_ACHIEVED_SAVINGS",
      res: validateHonestyPosture({ ...baseHonesty, customerSavingsStatus: "ACHIEVED" }),
    },
  ];

  const probes: readonly AethelAssetTamperProbeResult[] = Object.freeze(
    probeChecks.map((pc) =>
      Object.freeze({
        probeId: pc.probeId,
        rejected: !pc.res.accepted,
        rejectionCodes: pc.res.rejectionCodes,
      }),
    ),
  );
  const rejectedProbeCount = probes.filter((p) => p.rejected).length;

  const body = {
    contract: M481_CONTRACT,
    milestone: M481_MILESTONE,
    sequence: M481_SEQUENCE,
    pass: M481_PASS,
    canonicalUpstreamRoots: Object.freeze({
      m421VgpuMerkleRootSha256: m421Root,
      m421PrefixMatched,
      m440EquivalentLinearMerkleRootSha256: m440Root,
      m440PrefixMatched,
    }),
    lineage: Object.freeze({
      merkleRootSha256,
      leafCount: leaves.length,
      leaves,
      inclusionProofs,
      verifiedInclusionProofCount,
      allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    }),
    tamperGate: Object.freeze({
      totalProbeCount: probes.length,
      rejectedProbeCount,
      allTamperProbesRejected: rejectedProbeCount === probes.length,
      probes,
    }),
    honesty: baseHonesty,
    honestyFooter: M481_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m481AssetMerkleManifestSha256: sha256Json(body),
  });
}

export async function verifyM481AethelAssetMerkleLineageManifest(
  candidate: unknown,
): Promise<M481Verification> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m481AssetMerkleManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM481AethelAssetMerkleLineageManifest();
  if (claimed !== live.m481AssetMerkleManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const hv = validateHonestyPosture(candidate.honesty);
  if (!hv.accepted) codes.push(...hv.rejectionCodes);
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
