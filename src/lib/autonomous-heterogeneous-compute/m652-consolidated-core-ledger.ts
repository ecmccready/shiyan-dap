import {
  sha256Canonical,
  type CustomerSavingsStatus,
  type GpuTpuStatus,
} from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  buildM647LedgerManifest,
  type MerkleInclusionProof,
  type MerkleLeaf,
  type MerkleProofStep,
  type MerkleTamperProbeResult,
} from "@/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import {
  buildM650CoreOptimizationManifest,
} from "@/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop";
import {
  buildM651GeneralizationManifest,
} from "@/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility";

/**
 * M652 - Consolidated Core Optimization Merkle Ledger.
 *
 * Chains M647's heterogeneousComputeMerkleRoot (47445c6b...) together with
 * M650 modeled reference-profile experience records and M651 modeled
 * held-out generalization tables & SIMULATION_ONLY Blackwell-bottleneck proofs into
 * one deterministic 8-leaf binary Merkle root (consolidatedCoreMerkleRoot).
 */

export const M652_MILESTONE = "M652" as const;

export interface M652ConsolidatedCoreLedgerManifest {
  readonly milestone: typeof M652_MILESTONE;
  readonly status: "CONSOLIDATED_CORE_LEDGER_SEALED";
  readonly liveSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: GpuTpuStatus;
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: CustomerSavingsStatus;
  readonly physicalBoardStatus: "NEEDS_REAL_BOARD";
  readonly parentM647MerkleRoot: string;
  readonly m650ExperienceChainHeadSha256: string;
  readonly m651ManifestSha256: string;
  readonly leaves: readonly MerkleLeaf[];
  readonly proofs: readonly MerkleInclusionProof[];
  readonly proofsVerified: number;
  readonly proofsTotal: number;
  readonly tamperProbesRejected: number;
  readonly tamperProbesTotal: number;
  readonly tamperOutcomes: readonly MerkleTamperProbeResult[];
  readonly consolidatedCoreMerkleRoot: string;
}

function hashLeaf(leaf: MerkleLeaf): string {
  return sha256Canonical({
    tag: "SHIYAN_M652_CONSOLIDATED_LEAF",
    index: leaf.index,
    leafId: leaf.leafId,
    domain: leaf.domain,
    digestSha256: leaf.digestSha256,
  });
}

function hashNode(left: string, right: string): string {
  return sha256Canonical({
    tag: "SHIYAN_M652_CONSOLIDATED_NODE",
    left,
    right,
  });
}

function buildTreeLevels(leafHashes: readonly string[]): string[][] {
  if (leafHashes.length === 0) {
    throw new Error("Cannot build Merkle tree with zero leaves");
  }
  const levels: string[][] = [[...leafHashes]];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i];
      next.push(hashNode(left, right));
    }
    levels.push(next);
  }
  return levels;
}

export function verifyConsolidatedMerkleProof(
  leafHash: string,
  steps: readonly MerkleProofStep[],
  expectedRoot: string
): boolean {
  let current = leafHash;
  for (const step of steps) {
    current =
      step.position === "LEFT"
        ? hashNode(step.siblingHash, current)
        : hashNode(current, step.siblingHash);
  }
  return current === expectedRoot;
}

export function buildM652ConsolidatedLedgerManifest(): M652ConsolidatedCoreLedgerManifest {
  const m647 = buildM647LedgerManifest();
  const m650 = buildM650CoreOptimizationManifest();
  const m651 = buildM651GeneralizationManifest();

  const rawLeaves: Array<{ leafId: string; domain: string; digestSha256: string }> = [
    {
      leafId: "leaf-00-m647-parent-merkle-root",
      domain: "M647_HETEROGENEOUS_LEDGER_CHAIN",
      digestSha256: m647.heterogeneousComputeMerkleRoot,
    },
    {
      leafId: "leaf-01-m650-core-loop-manifest",
      domain: "M650_CORE_OPTIMIZATION_LOOP",
      digestSha256: m650.canonicalManifestSha256,
    },
    {
      leafId: "leaf-02-m650-experience-chain-head",
      domain: "M650_SEALED_EXPERIENCE_CHAIN",
      digestSha256: m650.experienceChainHeadSha256,
    },
    {
      leafId: "leaf-03-m650-amortization-and-rollbacks",
      domain: "M650_FULL_COST_AMORTIZATION",
      digestSha256: sha256Canonical({
        amortization: m650.amortization,
        rollbackChecks: m650.rollbackChecks,
      }),
    },
    {
      leafId: "leaf-04-m651-heldout-generalization",
      domain: "M651_HELDOUT_ASSET_UTILITY",
      digestSha256: sha256Canonical({
        heldOutEvaluations: m651.heldOutEvaluations,
        meanValueCompoundingLiftPct: m651.meanValueCompoundingLiftPct,
        meanWastedExplorationReductionPct: m651.meanWastedExplorationReductionPct,
      }),
    },
    {
      leafId: "leaf-05-m651-ood-abstention-controls",
      domain: "M651_OOD_FAIL_CLOSED_CONTROLS",
      digestSha256: sha256Canonical(m651.oodControlEvaluations),
    },
    {
      leafId: "leaf-06-m651-blackwell-sim-only-boundary",
      domain: "M651_SIMULATION_ONLY_BLACKWELL_FRAMING",
      digestSha256: sha256Canonical(m651.blackwellComparison),
    },
    {
      leafId: "leaf-07-consolidated-honesty-envelope",
      domain: "CONSOLIDATED_CORE_HONESTY_ENVELOPE",
      digestSha256: sha256Canonical({
        liveSubstrate: "CPU_LIVE",
        gpuTpuStatus: "NOT_AVAILABLE",
        virtualSiliconStatus: "SIMULATION_ONLY",
        scp4dStatus: "STUB_ONLY",
        physicalChipStatus: "NOT_ESTABLISHED",
        acquisitionGateStatus: "LOCKED_0_OF_5",
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
        physicalBoardStatus: "NEEDS_REAL_BOARD",
        m650Adversarial: `${m650.adversarialProbesPassed}/${m650.adversarialProbesTotal}`,
        m651Adversarial: `${m651.adversarialProbesPassed}/${m651.adversarialProbesTotal}`,
      }),
    },
  ];

  const leaves: MerkleLeaf[] = rawLeaves.map((l, index) => ({
    index,
    leafId: l.leafId,
    domain: l.domain,
    digestSha256: l.digestSha256,
  }));

  const leafHashes = leaves.map(hashLeaf);
  const levels = buildTreeLevels(leafHashes);
  const consolidatedCoreMerkleRoot = levels[levels.length - 1][0];

  const proofs: MerkleInclusionProof[] = leaves.map((leaf, leafIndex) => {
    const steps: MerkleProofStep[] = [];
    let idx = leafIndex;
    for (let lvl = 0; lvl < levels.length - 1; lvl += 1) {
      const nodes = levels[lvl];
      const isRight = idx % 2 === 1;
      const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, nodes.length - 1);
      steps.push({
        position: isRight ? "LEFT" : "RIGHT",
        siblingHash: nodes[siblingIdx],
      });
      idx = Math.floor(idx / 2);
    }
    const lh = leafHashes[leafIndex];
    const verified = verifyConsolidatedMerkleProof(lh, steps, consolidatedCoreMerkleRoot);
    return {
      leafIndex,
      leafId: leaf.leafId,
      leafHash: lh,
      steps,
      verified,
    };
  });

  const tamperOutcomes: MerkleTamperProbeResult[] = [
    {
      probeId: "tamper-01-mutated-m647-parent-root",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[0], digestSha256: "0".repeat(64) }),
        proofs[0].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "M647_PARENT_ROOT_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-02-mutated-m650-manifest",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[1], digestSha256: "1".repeat(64) }),
        proofs[1].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "M650_MANIFEST_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-03-mutated-experience-chain-head",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[2], digestSha256: "2".repeat(64) }),
        proofs[2].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "EXPERIENCE_CHAIN_HEAD_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-04-forged-n1-amortization",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[3], digestSha256: "3".repeat(64) }),
        proofs[3].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "AMORTIZATION_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-05-forged-heldout-lift",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[4], digestSha256: "4".repeat(64) }),
        proofs[4].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "HELDOUT_GENERALIZATION_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-06-spoofed-ood-promotion",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[5], digestSha256: "5".repeat(64) }),
        proofs[5].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "OOD_CONTROL_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-07-blackwell-sim-boundary-tamper",
      rejected: !verifyConsolidatedMerkleProof(
        hashLeaf({ ...leaves[6], digestSha256: "6".repeat(64) }),
        proofs[6].steps,
        consolidatedCoreMerkleRoot
      ),
      reason: "BLACKWELL_SIMULATION_BOUNDARY_TAMPER_REJECTED",
    },
    {
      probeId: "tamper-08-sibling-direction-swap",
      rejected: !verifyConsolidatedMerkleProof(
        proofs[7].leafHash,
        proofs[7].steps.map((s, i) =>
          i === 0 ? { ...s, position: s.position === "LEFT" ? "RIGHT" : "LEFT" } : s
        ),
        consolidatedCoreMerkleRoot
      ),
      reason: "MERKLE_PROOF_DIRECTION_SWAP_REJECTED",
    },
  ];

  return {
    milestone: M652_MILESTONE,
    status: "CONSOLIDATED_CORE_LEDGER_SEALED",
    liveSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    physicalBoardStatus: "NEEDS_REAL_BOARD",
    parentM647MerkleRoot: m647.heterogeneousComputeMerkleRoot,
    m650ExperienceChainHeadSha256: m650.experienceChainHeadSha256,
    m651ManifestSha256: m651.canonicalManifestSha256,
    leaves,
    proofs,
    proofsVerified: proofs.filter((p) => p.verified).length,
    proofsTotal: proofs.length,
    tamperProbesRejected: tamperOutcomes.filter((t) => t.rejected).length,
    tamperProbesTotal: tamperOutcomes.length,
    tamperOutcomes,
    consolidatedCoreMerkleRoot,
  };
}
