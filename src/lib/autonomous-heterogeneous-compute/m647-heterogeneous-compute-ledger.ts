import {
  buildM645Manifest,
  sha256Canonical,
} from "@/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  buildM646Manifest,
} from "@/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop";

/**
 * M647 - Heterogeneous Compute Topology & Canonical Sealed Merkle Ledger.
 *
 * Pairs modeled CPU_LIVE-target reference profiles and residual calibration (M645-M646, evidenceClass: MODELED)
 * with strictly bounded SIMULATION_ONLY multiscale heterogeneous profiles (CELL -> CLUSTER -> GLOBAL).
 *
 * Hard honesty invariants:
 *   - CPU_LIVE is the sole live measured execution substrate.
 *   - GPU/TPU status is NOT_AVAILABLE; physical chip is NOT_ESTABLISHED.
 *   - Simulation profiles carry evidenceOnly: true, canOverrideCpuGate: false, liveHardwareMeasured: false.
 *   - Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 */

export const M647_MILESTONE = "M647" as const;

export type MultiscaleTier = "CELL" | "CLUSTER" | "GLOBAL";

export interface SimulatedHeterogeneousProfile {
  readonly profileId: string;
  readonly tier: MultiscaleTier;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly modeledAcceleratorClass: string;
  readonly modeledNonComputeCostSharePct: number;
  readonly modeledFullSystemValueRatio: number;
  readonly pathToPhysicalExecution: string;
}

export interface MerkleLeaf {
  readonly index: number;
  readonly leafId: string;
  readonly domain: string;
  readonly digestSha256: string;
}

export interface MerkleProofStep {
  readonly position: "LEFT" | "RIGHT";
  readonly siblingHash: string;
}

export interface MerkleInclusionProof {
  readonly leafIndex: number;
  readonly leafId: string;
  readonly leafHash: string;
  readonly steps: readonly MerkleProofStep[];
  readonly verified: boolean;
}

export interface MerkleTamperProbeResult {
  readonly probeId: string;
  readonly rejected: boolean;
  readonly reason: string;
}

export interface M647HeterogeneousLedgerManifest {
  readonly milestone: typeof M647_MILESTONE;
  readonly status: "HETEROGENEOUS_COMPUTE_LEDGER_SEALED";
  readonly liveSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly simulatedProfiles: readonly SimulatedHeterogeneousProfile[];
  readonly leaves: readonly MerkleLeaf[];
  readonly proofs: readonly MerkleInclusionProof[];
  readonly proofsVerified: number;
  readonly proofsTotal: number;
  readonly tamperProbesRejected: number;
  readonly tamperProbesTotal: number;
  readonly tamperOutcomes: readonly MerkleTamperProbeResult[];
  readonly heterogeneousComputeMerkleRoot: string;
}

export const M647_SIMULATED_HETEROGENEOUS_PROFILES: readonly SimulatedHeterogeneousProfile[] =
  Object.freeze([
    {
      profileId: "sim-cell-heterogeneous-tile",
      tier: "CELL",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      liveHardwareMeasured: false,
      gpuTpuStatus: "NOT_AVAILABLE",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalChipStatus: "NOT_ESTABLISHED",
      modeledAcceleratorClass: "VIRTUAL_VECTOR_CELL_MODEL",
      modeledNonComputeCostSharePct: 58.4,
      modeledFullSystemValueRatio: 1.22,
      pathToPhysicalExecution: "CPU_LIVE_FIVE_TERM_BRIDGE_PENDING_REAL_ACCELERATOR_HOST",
    },
    {
      profileId: "sim-cluster-heterogeneous-fabric",
      tier: "CLUSTER",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      liveHardwareMeasured: false,
      gpuTpuStatus: "NOT_AVAILABLE",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalChipStatus: "NOT_ESTABLISHED",
      modeledAcceleratorClass: "VIRTUAL_INTERCONNECT_CLUSTER_MODEL",
      modeledNonComputeCostSharePct: 64.8,
      modeledFullSystemValueRatio: 1.35,
      pathToPhysicalExecution: "CPU_LIVE_RESIDUAL_CALIBRATION_AND_MULTI_NODE_IPC_BENCHMARK",
    },
    {
      profileId: "sim-global-heterogeneous-fleet",
      tier: "GLOBAL",
      substrate: "SIMULATION_ONLY",
      evidenceOnly: true,
      canOverrideCpuGate: false,
      liveHardwareMeasured: false,
      gpuTpuStatus: "NOT_AVAILABLE",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalChipStatus: "NOT_ESTABLISHED",
      modeledAcceleratorClass: "VIRTUAL_FLEET_ORCHESTRATION_MODEL",
      modeledNonComputeCostSharePct: 69.2,
      modeledFullSystemValueRatio: 1.44,
      pathToPhysicalExecution: "MULTI_TENANT_NEON_EXPERIENCE_ROUTING_ON_LIVE_CUSTOMER_HOSTS",
    },
  ]);

function hashPair(left: string, right: string): string {
  return sha256Canonical({ left, right });
}

function buildMerkleTree(leafHashes: readonly string[]): string[][] {
  if (leafHashes.length === 0) {
    throw new Error("Merkle tree requires at least one leaf");
  }
  const levels: string[][] = [Array.from(leafHashes)];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1];
    const next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      const left = prev[i];
      const right = i + 1 < prev.length ? prev[i + 1] : prev[i];
      next.push(hashPair(left, right));
    }
    levels.push(next);
  }
  return levels;
}

export function verifyMerkleInclusionProof(
  leafHash: string,
  steps: readonly MerkleProofStep[],
  expectedRoot: string
): boolean {
  let acc = leafHash;
  for (const step of steps) {
    acc =
      step.position === "LEFT"
        ? hashPair(step.siblingHash, acc)
        : hashPair(acc, step.siblingHash);
  }
  return acc === expectedRoot;
}

function createInclusionProof(
  levels: readonly (readonly string[])[],
  leafIndex: number,
  leafId: string
): MerkleInclusionProof {
  const steps: MerkleProofStep[] = [];
  let idx = leafIndex;
  for (let level = 0; level < levels.length - 1; level += 1) {
    const row = levels[level];
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, row.length - 1);
    steps.push({
      position: isRight ? "LEFT" : "RIGHT",
      siblingHash: row[siblingIdx],
    });
    idx = Math.floor(idx / 2);
  }
  const root = levels[levels.length - 1][0];
  const leafHash = levels[0][leafIndex];
  const verified = verifyMerkleInclusionProof(leafHash, steps, root);
  return {
    leafIndex,
    leafId,
    leafHash,
    steps,
    verified,
  };
}

export function buildM647LedgerManifest(): M647HeterogeneousLedgerManifest {
  const m645 = buildM645Manifest();
  const m646 = buildM646Manifest();

  const rawLeafInputs: ReadonlyArray<{
    readonly leafId: string;
    readonly domain: string;
    readonly payload: unknown;
  }> = [
    {
      leafId: "m645-five-term-cpu-instrumentation",
      domain: "CPU_LIVE_INSTRUMENTATION",
      payload: {
        milestone: m645.milestone,
        status: m645.status,
        canonicalManifestSha256: m645.canonicalManifestSha256,
        meanNonComputeCostSharePct: m645.meanNonComputeCostSharePct,
        meanFullSystemValue: m645.meanFullSystemValue,
        adversarial: `${m645.adversarialProbesPassed}/${m645.adversarialProbesTotal}`,
      },
    },
    {
      leafId: "m646-residual-prediction-loop",
      domain: "CPU_LIVE_RESIDUAL_CALIBRATION",
      payload: {
        milestone: m646.milestone,
        status: m646.status,
        canonicalManifestSha256: m646.canonicalManifestSha256,
        initialHeldOutMapePct: m646.initialHeldOutMapePct,
        finalHeldOutMapePct: m646.finalHeldOutMapePct,
        heldOutErrorReductionPct: m646.heldOutErrorReductionPct,
        breakEvenNStar: m646.amortization.breakEvenNStar,
      },
    },
    {
      leafId: "m647-heterogeneous-topology-sim-only",
      domain: "SIMULATION_ONLY_TOPOLOGY",
      payload: M647_SIMULATED_HETEROGENEOUS_PROFILES,
    },
    {
      leafId: "m647-vercel-storage-fail-closed-posture",
      domain: "DURABLE_STORAGE_GUARD",
      payload: m645.storageGuard,
    },
    {
      leafId: "m647-substrate-honesty-boundary",
      domain: "SUBSTRATE_HONESTY",
      payload: {
        liveSubstrate: "CPU_LIVE",
        gpuTpuStatus: "NOT_AVAILABLE",
        virtualSiliconStatus: "SIMULATION_ONLY",
        scp4dStatus: "STUB_ONLY",
        physicalChipStatus: "NOT_ESTABLISHED",
        acquisitionGateStatus: "LOCKED_0_OF_5",
        customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      },
    },
    {
      leafId: "m647-competitive-advantage-full-system-economics",
      domain: "FULL_SYSTEM_ECONOMICS",
      payload: {
        amortizationPoints: m646.amortization.points,
        rollbacksVerified: m646.rollbackChecks.length,
        evidenceOnlySimulationBoundary: true,
        canOverrideCpuGate: false,
      },
    },
  ];

  const leaves: MerkleLeaf[] = rawLeafInputs.map((item, index) => ({
    index,
    leafId: item.leafId,
    domain: item.domain,
    digestSha256: sha256Canonical({ leafId: item.leafId, domain: item.domain, payload: item.payload }),
  }));

  const levels = buildMerkleTree(leaves.map((l) => l.digestSha256));
  const root = levels[levels.length - 1][0];
  const proofs = leaves.map((leaf) => createInclusionProof(levels, leaf.index, leaf.leafId));

  // 6 tamper probes that must all be rejected
  const tamperOutcomes: MerkleTamperProbeResult[] = [
    {
      probeId: "tamper-01-mutated-leaf-digest",
      rejected: !verifyMerkleInclusionProof(
        sha256Canonical({ forged: "cpu-cost-zero" }),
        proofs[0].steps,
        root
      ),
      reason: "Mutated M645 leaf digest failed Merkle root verification.",
    },
    {
      probeId: "tamper-02-mutated-sibling-hash",
      rejected: !verifyMerkleInclusionProof(
        proofs[1].leafHash,
        proofs[1].steps.map((s, idx) =>
          idx === 0 ? { ...s, siblingHash: sha256Canonical({ forgedSibling: true }) } : s
        ),
        root
      ),
      reason: "Mutated sibling proof hash failed Merkle root verification.",
    },
    {
      probeId: "tamper-03-swapped-leaf-order",
      rejected:
        buildMerkleTree([leaves[1].digestSha256, leaves[0].digestSha256, ...leaves.slice(2).map((l) => l.digestSha256)])[
          levels.length - 1
        ][0] !== root,
      reason: "Swapped leaf ordering produced mismatched Merkle root.",
    },
    {
      probeId: "tamper-04-forged-gpu-available",
      rejected: !verifyMerkleInclusionProof(
        sha256Canonical({ ...rawLeafInputs[4], payload: { gpuTpuStatus: "AVAILABLE" } }),
        proofs[4].steps,
        root
      ),
      reason: "Forged GPU availability claim failed Merkle root verification.",
    },
    {
      probeId: "tamper-05-forged-sim-overrides-cpu",
      rejected: !verifyMerkleInclusionProof(
        sha256Canonical({ ...rawLeafInputs[2], payload: { canOverrideCpuGate: true } }),
        proofs[2].steps,
        root
      ),
      reason: "Forged simulation CPU-gate override failed Merkle root verification.",
    },
    {
      probeId: "tamper-06-forged-achieved-savings",
      rejected: !verifyMerkleInclusionProof(
        sha256Canonical({
          ...rawLeafInputs[4],
          payload: { customerSavingsStatus: "ACHIEVED_35_PCT" },
        }),
        proofs[4].steps,
        root
      ),
      reason: "Forged customer savings claim failed Merkle root verification.",
    },
  ];

  return {
    milestone: M647_MILESTONE,
    status: "HETEROGENEOUS_COMPUTE_LEDGER_SEALED",
    liveSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    scp4dStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    acquisitionGateStatus: "LOCKED_0_OF_5",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    simulatedProfiles: M647_SIMULATED_HETEROGENEOUS_PROFILES,
    leaves,
    proofs,
    proofsVerified: proofs.filter((p) => p.verified).length,
    proofsTotal: proofs.length,
    tamperProbesRejected: tamperOutcomes.filter((t) => t.rejected).length,
    tamperProbesTotal: tamperOutcomes.length,
    tamperOutcomes,
    heterogeneousComputeMerkleRoot: root,
  };
}
