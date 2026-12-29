import { createHash } from "node:crypto";
import {
  buildM640Manifest,
  sha256Canonical,
} from "@/lib/frontier-redefinition/m640-frontier-delta-engine";
import {
  buildM641Manifest,
} from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";

/**
 * M642 - Frontier Redefinition Canonical Merkle Ledger.
 *
 * Seals the deterministic M640 (Frontier Delta Engine & Standing Rules) and
 * M641 (Full-System Economics & Competitive-Advantage Challenge) outputs,
 * paired with honest durability posture and substrate boundaries, into a
 * binary Merkle tree with inclusion proofs and 100% tamper rejection.
 */

export const M642_MILESTONE = "M642" as const;

export interface MerkleProofStep {
  readonly position: "LEFT" | "RIGHT";
  readonly siblingHash: string;
}

export interface FrontierLedgerLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly milestone: string;
  readonly payloadSha256: string;
  readonly leafHash: string;
  readonly proof: readonly MerkleProofStep[];
  readonly verified: boolean;
}

export interface DurabilityPostureRecord {
  readonly tenantApiRoutesPath: "NEON_POSTGRES_FAIL_CLOSED_503_ON_VERCEL_PRODUCTION";
  readonly m624ToM628ContractStatus: "VERIFIED_OFFLINE_ZERO_TMP";
  readonly legacyDirectHfMemoryStatus: "CLOSED_BY_M639_BRIDGE_WITHOUT_TOUCHING_FROZEN_SRC_CORE";
  readonly frozenSrcCoreTouched: false;
  readonly liveDatabaseUrlPresentOnBuildHost: false;
}

export interface SubstrateHonestyRecord {
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly physicalBoard: "NEEDS_REAL_BOARD";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export interface TamperProbeResult {
  readonly id: string;
  readonly rejected: boolean;
}

export interface M642LedgerManifest {
  readonly milestone: typeof M642_MILESTONE;
  readonly status: "FRONTIER_REDEFINITION_LEDGER_SEALED" | "FRONTIER_REDEFINITION_LEDGER_FAILED";
  readonly leafCount: number;
  readonly allProofsVerified: boolean;
  readonly frontierRedefinitionMerkleRoot: string;
  readonly supersededMerkleRoot: "f6f3b16243efd6c0db73346594e5e8db566b94025ede00daa35f075a19dd4dd8";
  readonly supersededReason: string;
  readonly m640ManifestSha256: string;
  readonly m641ManifestSha256: string;
  readonly durabilityPosture: DurabilityPostureRecord;
  readonly substrateHonesty: SubstrateHonestyRecord;
  readonly leaves: readonly FrontierLedgerLeaf[];
  readonly tamperSuite: {
    readonly totalProbes: number;
    readonly rejectedCount: number;
    readonly allRejected: boolean;
    readonly results: readonly TamperProbeResult[];
  };
  readonly ledgerSha256: string;
}

function hashPair(left: string, right: string): string {
  return createHash("sha256")
    .update("M642_MERKLE_NODE:" + left + ":" + right)
    .digest("hex");
}

function hashLeaf(leafId: string, payloadSha256: string): string {
  return createHash("sha256")
    .update("M642_MERKLE_LEAF:" + leafId + ":" + payloadSha256)
    .digest("hex");
}

function buildMerkleTree(leafHashes: readonly string[]): {
  readonly root: string;
  readonly tiers: readonly (readonly string[])[];
} {
  if (leafHashes.length === 0) {
    throw new Error("Cannot build Merkle tree with zero leaves");
  }
  const tiers: string[][] = [[...leafHashes]];
  while (tiers[tiers.length - 1].length > 1) {
    const prev = tiers[tiers.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i];
      next.push(hashPair(left, right));
    }
    tiers.push(next);
  }
  return {
    root: tiers[tiers.length - 1][0],
    tiers,
  };
}

function extractProof(
  tiers: readonly (readonly string[])[],
  leafIndex: number,
): readonly MerkleProofStep[] {
  const proof: MerkleProofStep[] = [];
  let idx = leafIndex;
  for (let tierIdx = 0; tierIdx < tiers.length - 1; tierIdx++) {
    const tier = tiers[tierIdx];
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < tier.length ? idx + 1 : idx;
    proof.push({
      position: isRight ? "LEFT" : "RIGHT",
      siblingHash: tier[siblingIdx],
    });
    idx = Math.floor(idx / 2);
  }
  return Object.freeze(proof);
}

export function verifyMerkleInclusionProof(
  leafHash: string,
  proof: readonly MerkleProofStep[],
  expectedRoot: string,
): boolean {
  let acc = leafHash;
  for (const step of proof) {
    acc =
      step.position === "LEFT"
        ? hashPair(step.siblingHash, acc)
        : hashPair(acc, step.siblingHash);
  }
  return acc === expectedRoot;
}

export const DURABILITY_POSTURE: DurabilityPostureRecord = Object.freeze({
  tenantApiRoutesPath: "NEON_POSTGRES_FAIL_CLOSED_503_ON_VERCEL_PRODUCTION",
  m624ToM628ContractStatus: "VERIFIED_OFFLINE_ZERO_TMP",
  legacyDirectHfMemoryStatus: "CLOSED_BY_M639_BRIDGE_WITHOUT_TOUCHING_FROZEN_SRC_CORE",
  frozenSrcCoreTouched: false,
  liveDatabaseUrlPresentOnBuildHost: false,
});

export const SUBSTRATE_HONESTY: SubstrateHonestyRecord = Object.freeze({
  liveCustomerSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  physicalBoard: "NEEDS_REAL_BOARD",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
});

function flipFirstHexChar(hex: string): string {
  return (hex[0] === "0" ? "1" : "0") + hex.slice(1);
}

export function buildM642LedgerManifest(): M642LedgerManifest {
  const m640 = buildM640Manifest();
  const m641 = buildM641Manifest();

  const rawLeaves: readonly {
    readonly leafId: string;
    readonly milestone: string;
    readonly payload: unknown;
  }[] = [
    {
      leafId: "M640_FRONTIER_DELTA_MANIFEST",
      milestone: "M640",
      payload: {
        status: m640.status,
        referenceAcceptedCount: m640.referenceAcceptedCount,
        adversarialRejectedCount: m640.adversarialSuite.rejectedCount,
        manifestSha256: m640.manifestSha256,
      },
    },
    {
      leafId: "M640_STANDING_RULES_AND_TRAJECTORY",
      milestone: "M640",
      payload: {
        equation: m640.equation,
        trajectory: m640.trajectory,
        standingRules: m640.standingRules,
        firstVertical: m640.firstVertical,
        agiSciPosture: m640.agiSciPosture,
      },
    },
    {
      leafId: "M641_MODELED_AMORTIZATION_REPORT",
      milestone: "M641",
      payload: m641.cpuAmortization,
    },
    {
      leafId: "M641_MULTISCALE_FULL_SYSTEM_VALUE",
      milestone: "M641",
      payload: {
        positioning: m641.positioning,
        fullSystemValueFormula: m641.fullSystemValueFormula,
        multiscaleEnvelope: m641.multiscaleEnvelope,
        evidenceOnly: m641.evidenceOnly,
        canOverrideCpuGate: m641.canOverrideCpuGate,
        liveHardwareMeasured: m641.liveHardwareMeasured,
        customerSavingsStatus: m641.customerSavingsStatus,
      },
    },
    {
      leafId: "DURABILITY_POSTURE_VERIFICATION",
      milestone: "M642",
      payload: DURABILITY_POSTURE,
    },
    {
      leafId: "SUBSTRATE_HONESTY_BOUNDARIES",
      milestone: "M642",
      payload: SUBSTRATE_HONESTY,
    },
  ];

  const hashed = rawLeaves.map((item) => {
    const payloadSha256 = sha256Canonical(item.payload);
    const leafHash = hashLeaf(item.leafId, payloadSha256);
    return { ...item, payloadSha256, leafHash };
  });

  const tree = buildMerkleTree(hashed.map((h) => h.leafHash));

  const leaves: FrontierLedgerLeaf[] = hashed.map((item, index) => {
    const proof = extractProof(tree.tiers, index);
    const verified = verifyMerkleInclusionProof(item.leafHash, proof, tree.root);
    return {
      index,
      leafId: item.leafId,
      milestone: item.milestone,
      payloadSha256: item.payloadSha256,
      leafHash: item.leafHash,
      proof,
      verified,
    };
  });

  const firstLeaf = leaves[0];
  const tamperProbes: TamperProbeResult[] = [
    {
      id: "TAMPER_01_ALTERED_LEAF_PAYLOAD",
      rejected: !verifyMerkleInclusionProof(
        hashLeaf(firstLeaf.leafId, sha256Canonical({ tampered: true })),
        firstLeaf.proof,
        tree.root,
      ),
    },
    {
      id: "TAMPER_02_ALTERED_LEAF_HASH",
      rejected: !verifyMerkleInclusionProof(
        flipFirstHexChar(firstLeaf.leafHash),
        firstLeaf.proof,
        tree.root,
      ),
    },
    {
      id: "TAMPER_03_FLIPPED_PROOF_SIBLING",
      rejected: !verifyMerkleInclusionProof(
        firstLeaf.leafHash,
        firstLeaf.proof.map((s, idx) =>
          idx === 0 ? { ...s, siblingHash: flipFirstHexChar(s.siblingHash) } : s,
        ),
        tree.root,
      ),
    },
    {
      id: "TAMPER_04_SWAPPED_PROOF_DIRECTION",
      rejected: !verifyMerkleInclusionProof(
        firstLeaf.leafHash,
        firstLeaf.proof.map((s, idx) =>
          idx === 0 ? { ...s, position: s.position === "LEFT" ? "RIGHT" : "LEFT" } : s,
        ),
        tree.root,
      ),
    },
    {
      id: "TAMPER_05_TRUNCATED_PROOF_PATH",
      rejected: !verifyMerkleInclusionProof(
        firstLeaf.leafHash,
        firstLeaf.proof.slice(0, -1),
        tree.root,
      ),
    },
    {
      id: "TAMPER_06_FORGED_MERKLE_ROOT",
      rejected: !verifyMerkleInclusionProof(
        firstLeaf.leafHash,
        firstLeaf.proof,
        flipFirstHexChar(tree.root),
      ),
    },
  ];

  const allProofsVerified = leaves.every((l) => l.verified);
  const rejectedCount = tamperProbes.filter((t) => t.rejected).length;
  const allRejected = rejectedCount === tamperProbes.length;
  const sealed =
    m640.status === "M640_FRONTIER_DELTA_ENGINE_VERIFIED" &&
    m641.status === "M641_FULL_SYSTEM_ECONOMICS_VERIFIED" &&
    allProofsVerified &&
    allRejected;

  const body = {
    milestone: M642_MILESTONE,
    status: sealed
      ? ("FRONTIER_REDEFINITION_LEDGER_SEALED" as const)
      : ("FRONTIER_REDEFINITION_LEDGER_FAILED" as const),
    leafCount: leaves.length,
    allProofsVerified,
    frontierRedefinitionMerkleRoot: tree.root,
    supersededMerkleRoot: "f6f3b16243efd6c0db73346594e5e8db566b94025ede00daa35f075a19dd4dd8" as const,
    supersededReason:
      "M665 relabeled M641 modeled reference amortization from CPU_LIVE/PROMOTED to MODELED/UNPROVEN (liveHardwareMeasured: false)",
    m640ManifestSha256: m640.manifestSha256,
    m641ManifestSha256: m641.manifestSha256,
    durabilityPosture: DURABILITY_POSTURE,
    substrateHonesty: SUBSTRATE_HONESTY,
    leaves: Object.freeze(leaves),
    tamperSuite: {
      totalProbes: tamperProbes.length,
      rejectedCount,
      allRejected,
      results: Object.freeze(tamperProbes),
    },
  };

  return {
    ...body,
    ledgerSha256: sha256Canonical(body),
  };
}
