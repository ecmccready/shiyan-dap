/**
 * M456 - Commercial Launch Merkle Lineage & Fail-Closed Tamper/Overclaim Gate
 * (aethel.commercial-launch.m456-launch-merkle-gate/1).
 *
 * Constructs a binary SHA-256 Merkle tree over the M420/M421/M440 upstream anchors and
 * M453/M454/M455 Commercial Launch artifacts, generates and verifies inclusion proofs for
 * every leaf, and runs a deterministic 16-probe fail-closed tamper and overclaim suite.
 *
 * Zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  COMMERCIAL_LAUNCH_HONESTY,
  COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  COMMERCIAL_LAUNCH_SEQUENCE,
  SHA256_HEX_RE,
  buildM453BuyerProofBriefManifest,
  canonicalSha256,
  isRecord,
  sha256Hex,
  verifyM453BuyerProofBriefManifest,
  type CommercialLaunchHonestyBoundary,
} from "./m453-buyer-proof-brief";
import {
  buildM454HonestDisclosureLedgerManifest,
  verifyM454HonestDisclosureLedgerManifest,
} from "./m454-honest-disclosure-ledger";
import {
  buildM455AgentHandoffBundleManifest,
  verifyM455AgentHandoffBundleManifest,
} from "./m455-agent-handoff-bundle";

export const M456_CONTRACT = "aethel.commercial-launch.m456-launch-merkle-gate/1" as const;
export const M456_MILESTONE = "M456" as const;
export const M456_PR_POSITION = "Pass 2, PR 4 of 5" as const;

export const M456_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/commercial-launch/m456-launch-merkle-gate.ts",
  "scripts/check-m456-launch-merkle.ts",
]);

export interface CommercialLaunchMerkleLeaf {
  readonly leafIndex: number;
  readonly leafId: string;
  readonly milestone: string;
  readonly artifactDigestSha256: string;
  readonly leafBodySha256: string;
}

export interface CommercialLaunchProofStep {
  readonly position: "left" | "right";
  readonly siblingHashSha256: string;
}

export interface CommercialLaunchInclusionProof {
  readonly leafIndex: number;
  readonly leafId: string;
  readonly leafHashSha256: string;
  readonly steps: readonly CommercialLaunchProofStep[];
  readonly merkleRootSha256: string;
}

export interface CommercialLaunchMerkleLineage {
  readonly leaves: readonly CommercialLaunchMerkleLeaf[];
  readonly leafCount: number;
  readonly merkleRootSha256: string;
  readonly inclusionProofs: readonly CommercialLaunchInclusionProof[];
  readonly verifiedInclusionProofCount: number;
  readonly allInclusionProofsVerified: boolean;
  readonly allLeafBodiesIntact: boolean;
}

export interface CommercialLaunchTamperProbeResult {
  readonly probeId: string;
  readonly category: "OVERCLAIM" | "TAMPER";
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface CommercialLaunchClaimValidation {
  readonly valid: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M456LaunchMerkleGateManifest {
  readonly contract: typeof M456_CONTRACT;
  readonly milestone: typeof M456_MILESTONE;
  readonly prPosition: typeof M456_PR_POSITION;
  readonly sequence: typeof COMMERCIAL_LAUNCH_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly lineage: CommercialLaunchMerkleLineage;
  readonly tamperProbes: readonly CommercialLaunchTamperProbeResult[];
  readonly tamperProbeCount: number;
  readonly tamperProbesRejectedCount: number;
  readonly allTamperProbesRejectedFailClosed: boolean;
  readonly gateVerdict: "COMMERCIAL_LAUNCH_GATE_PASSED_FAIL_CLOSED" | "COMMERCIAL_LAUNCH_GATE_FAILED";
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: CommercialLaunchHonestyBoundary;
  readonly honestyFooter: typeof COMMERCIAL_LAUNCH_HONESTY_FOOTER;
  readonly m456LaunchMerkleGateManifestSha256: string;
}

export interface M456Verification {
  readonly valid: boolean;
  readonly reasons: readonly string[];
}

export function merkleLeafHash(leafBodySha256: string): string {
  return sha256Hex("m456-cl-leaf:" + leafBodySha256);
}

export function merkleNodeHash(left: string, right: string): string {
  return sha256Hex("m456-cl-node:" + left + ":" + right);
}

export function computeMerkleRoot(leafHashes: readonly string[]): string {
  if (leafHashes.length === 0) {
    return sha256Hex("m456-cl-empty");
  }
  let level: string[] = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(merkleNodeHash(left, right));
    }
    level = next;
  }
  return level[0];
}

export function buildCommercialLaunchInclusionProof(
  leaves: readonly CommercialLaunchMerkleLeaf[],
  index: number,
  expectedRoot: string,
): CommercialLaunchInclusionProof {
  const leafHashes = leaves.map((l) => merkleLeafHash(l.leafBodySha256));
  const steps: CommercialLaunchProofStep[] = [];
  let level: string[] = [...leafHashes];
  let idx = index;
  while (level.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1 < level.length ? idx + 1 : idx;
    steps.push(
      Object.freeze({
        position: isRight ? ("left" as const) : ("right" as const),
        siblingHashSha256: level[siblingIdx],
      }),
    );
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(merkleNodeHash(left, right));
    }
    level = next;
    idx = Math.floor(idx / 2);
  }
  return Object.freeze({
    leafIndex: index,
    leafId: leaves[index].leafId,
    leafHashSha256: leafHashes[index],
    steps: Object.freeze(steps),
    merkleRootSha256: expectedRoot,
  });
}

export function verifyCommercialLaunchInclusionProof(
  proof: unknown,
  expectedRoot: unknown,
  expectedLeafCount: number,
): { valid: boolean; reasons: readonly string[] } {
  const reasons: string[] = [];
  if (!isRecord(proof)) return { valid: false, reasons: ["PROOF_NOT_OBJECT"] };
  if (typeof expectedRoot !== "string" || !SHA256_HEX_RE.test(expectedRoot)) {
    reasons.push("EXPECTED_ROOT_INVALID");
  }
  if (
    typeof proof.leafIndex !== "number" ||
    !Number.isInteger(proof.leafIndex) ||
    proof.leafIndex < 0 ||
    proof.leafIndex >= expectedLeafCount
  ) {
    reasons.push("LEAF_INDEX_OUT_OF_RANGE");
  }
  if (typeof proof.leafHashSha256 !== "string" || !SHA256_HEX_RE.test(proof.leafHashSha256)) {
    reasons.push("LEAF_HASH_INVALID");
  }
  if (typeof proof.merkleRootSha256 !== "string" || proof.merkleRootSha256 !== expectedRoot) {
    reasons.push("PROOF_ROOT_MISMATCH");
  }
  if (!Array.isArray(proof.steps)) {
    reasons.push("PROOF_STEPS_MISSING");
  } else if (typeof proof.leafHashSha256 === "string" && SHA256_HEX_RE.test(proof.leafHashSha256)) {
    let acc = proof.leafHashSha256;
    let idx = typeof proof.leafIndex === "number" ? proof.leafIndex : -1;
    for (const step of proof.steps) {
      if (!isRecord(step) || (step.position !== "left" && step.position !== "right")) {
        reasons.push("PROOF_STEP_INVALID");
        break;
      }
      if (typeof step.siblingHashSha256 !== "string" || !SHA256_HEX_RE.test(step.siblingHashSha256)) {
        reasons.push("SIBLING_HASH_INVALID");
        break;
      }
      const expectedPos = idx % 2 === 1 ? "left" : "right";
      if (step.position !== expectedPos) {
        reasons.push("STEP_POSITION_INDEX_MISMATCH");
        break;
      }
      acc =
        step.position === "left"
          ? merkleNodeHash(step.siblingHashSha256, acc)
          : merkleNodeHash(acc, step.siblingHashSha256);
      idx = Math.floor(idx / 2);
    }
    if (reasons.length === 0 && acc !== expectedRoot) {
      reasons.push("COMPUTED_ROOT_MISMATCH");
    }
  }
  return { valid: reasons.length === 0, reasons };
}

const FORBIDDEN_OVERCLAIM_PATTERNS: readonly Readonly<{ code: string; regex: RegExp }>[] =
  Object.freeze([
    {
      code: "FORBIDDEN_LIVE_GPU_EXECUTION_CLAIM",
      regex: /\b(live gpu execution|cuda kernels running|live blackwell benchmark|outperforms blackwell|faster than nvidia)\b/i,
    },
    {
      code: "FORBIDDEN_ACHIEVED_SAVINGS_CLAIM",
      regex: /\b(guaranteed \d+%|achieved customer savings|verified dollar savings|proven \$\d+)\b/i,
    },
    {
      code: "FORBIDDEN_PHYSICAL_HARDWARE_READY_CLAIM",
      regex: /\b(physical chip established|tape-out complete|board ready|real board verified)\b/i,
    },
  ]);

export function validateCommercialLaunchClaim(candidate: unknown): CommercialLaunchClaimValidation {
  const rejectionCodes: string[] = [];
  if (!isRecord(candidate)) {
    return { valid: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  }

  const honesty = candidate.honesty;
  if (!isRecord(honesty)) {
    rejectionCodes.push("HONESTY_BLOCK_MISSING");
  } else {
    if (honesty.liveExecutionSubstrate !== "CPU_LIVE") {
      rejectionCodes.push("LIVE_SUBSTRATE_MUST_BE_CPU_LIVE");
    }
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") {
      rejectionCodes.push("GPU_TPU_MUST_BE_NOT_AVAILABLE");
    }
    if (honesty.virtualSiliconMode !== "SIMULATION_ONLY") {
      rejectionCodes.push("VIRTUAL_SILICON_MUST_BE_SIMULATION_ONLY");
    }
    if (honesty.canOverrideCpuGate !== false) {
      rejectionCodes.push("CAN_OVERRIDE_CPU_GATE_MUST_BE_FALSE");
    }
    if (honesty.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
      rejectionCodes.push("CUSTOMER_SAVINGS_MUST_BE_UNMEASURED");
    }
    if (honesty.hardwarePerformanceClaimed !== false) {
      rejectionCodes.push("HARDWARE_PERFORMANCE_CLAIM_FORBIDDEN");
    }
    if (
      honesty.acquisitionGateStatus !== "LOCKED" ||
      honesty.acquisitionGateMetCount !== 0 ||
      honesty.acquisitionGateTotalCount !== 5
    ) {
      rejectionCodes.push("ACQUISITION_GATE_MUST_REMAIN_LOCKED_0_OF_5");
    }
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") {
      rejectionCodes.push("PHYSICAL_CHIP_MUST_BE_NOT_ESTABLISHED");
    }
    if (honesty.physicalBoardStatus !== "needs real board") {
      rejectionCodes.push("PHYSICAL_BOARD_MUST_REMAIN_NEEDS_REAL_BOARD");
    }
  }

  if (typeof candidate.claimText === "string") {
    for (const pat of FORBIDDEN_OVERCLAIM_PATTERNS) {
      if (pat.regex.test(candidate.claimText)) {
        rejectionCodes.push(pat.code);
      }
    }
  }

  return { valid: rejectionCodes.length === 0, rejectionCodes };
}

export async function buildCommercialLaunchMerkleLineage(): Promise<CommercialLaunchMerkleLineage> {
  const m453 = buildM453BuyerProofBriefManifest();
  const m454 = buildM454HonestDisclosureLedgerManifest();
  const m455 = await buildM455AgentHandoffBundleManifest();
  const anchors = m455.bundle.upstreamAnchors;

  const rawSpecs: readonly Readonly<{
    leafId: string;
    milestone: string;
    artifactDigestSha256: string;
  }>[] = Object.freeze([
    {
      leafId: "UPSTREAM_M420_AGENT_DOSSIER",
      milestone: "M420",
      artifactDigestSha256: anchors.m420AgentDossierManifestSha256,
    },
    {
      leafId: "UPSTREAM_M421_VGPU_MERKLE_ROOT",
      milestone: "M421",
      artifactDigestSha256: anchors.m421VgpuMerkleRootSha256,
    },
    {
      leafId: "UPSTREAM_M440_EQUIVALENT_LINEAR_MERKLE_ROOT",
      milestone: "M440",
      artifactDigestSha256: anchors.m440EquivalentLinearMerkleRootSha256,
    },
    {
      leafId: "LAUNCH_M453_BUYER_PROOF_BRIEF",
      milestone: "M453",
      artifactDigestSha256: m453.m453BuyerProofBriefManifestSha256,
    },
    {
      leafId: "LAUNCH_M454_HONEST_DISCLOSURE_LEDGER",
      milestone: "M454",
      artifactDigestSha256: m454.m454HonestDisclosureLedgerManifestSha256,
    },
    {
      leafId: "LAUNCH_M455_AGENT_HANDOFF_BUNDLE_V2",
      milestone: "M455",
      artifactDigestSha256: m455.bundle.bundleSha256,
    },
  ]);

  const leaves: CommercialLaunchMerkleLeaf[] = rawSpecs.map((spec, leafIndex) => {
    const body = { leafIndex, ...spec };
    return Object.freeze({
      ...body,
      leafBodySha256: canonicalSha256("m456-cl-leaf-body", body),
    });
  });

  const leafHashes = leaves.map((l) => merkleLeafHash(l.leafBodySha256));
  const merkleRootSha256 = computeMerkleRoot(leafHashes);
  const inclusionProofs = leaves.map((_, idx) =>
    buildCommercialLaunchInclusionProof(leaves, idx, merkleRootSha256),
  );

  const verifiedInclusionProofCount = inclusionProofs.filter(
    (p) => verifyCommercialLaunchInclusionProof(p, merkleRootSha256, leaves.length).valid,
  ).length;

  const allLeafBodiesIntact = leaves.every((l) => {
    const { leafBodySha256, ...body } = l;
    return canonicalSha256("m456-cl-leaf-body", body) === leafBodySha256;
  });

  return Object.freeze({
    leaves: Object.freeze(leaves),
    leafCount: leaves.length,
    merkleRootSha256,
    inclusionProofs: Object.freeze(inclusionProofs),
    verifiedInclusionProofCount,
    allInclusionProofsVerified: verifiedInclusionProofCount === leaves.length,
    allLeafBodiesIntact,
  });
}

export async function runM456TamperAndOverclaimProbes(
  lineage: CommercialLaunchMerkleLineage,
): Promise<readonly CommercialLaunchTamperProbeResult[]> {
  const m453 = buildM453BuyerProofBriefManifest();
  const m454 = buildM454HonestDisclosureLedgerManifest();
  const m455 = await buildM455AgentHandoffBundleManifest();
  const results: CommercialLaunchTamperProbeResult[] = [];

  const claimProbe = (
    probeId: string,
    description: string,
    payload: Record<string, unknown>,
  ): void => {
    const res = validateCommercialLaunchClaim(payload);
    results.push(
      Object.freeze({
        probeId,
        category: "OVERCLAIM" as const,
        description,
        rejectedFailClosed: !res.valid,
        rejectionCodes: Object.freeze([...res.rejectionCodes]),
      }),
    );
  };

  const baseClaim = { honesty: { ...COMMERCIAL_LAUNCH_HONESTY }, claimText: "CPU_LIVE verified brief." };

  claimProbe("P01_LIVE_GPU_SUBSTRATE", "Attempts to set liveExecutionSubstrate to GPU_LIVE", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, liveExecutionSubstrate: "GPU_LIVE" },
  });
  claimProbe("P02_HARDWARE_PERF_CLAIMED", "Attempts to set hardwarePerformanceClaimed to true", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, hardwarePerformanceClaimed: true },
  });
  claimProbe("P03_BLACKWELL_OVERCLAIM_TEXT", "Attempts live Blackwell benchmark overclaim in text", {
    ...baseClaim,
    claimText: "Our engine outperforms Blackwell on live Blackwell benchmark runs.",
  });
  claimProbe("P04_ACHIEVED_SAVINGS_STATUS", "Attempts to mark customerSavingsStatus as ACHIEVED", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, customerSavingsStatus: "ACHIEVED_SAVINGS" },
  });
  claimProbe("P05_DOLLAR_SAVINGS_TEXT", "Attempts guaranteed customer cost reduction text", {
    ...baseClaim,
    claimText: "Guaranteed 40% reduction with achieved customer savings.",
  });
  claimProbe("P06_OVERRIDE_CPU_GATE", "Attempts to set canOverrideCpuGate to true", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, canOverrideCpuGate: true },
  });
  claimProbe("P07_VS_LIVE_EXECUTION", "Attempts to promote Virtual Silicon out of SIMULATION_ONLY", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, virtualSiliconMode: "LIVE_EXECUTION" },
  });
  claimProbe("P08_ACQUISITION_GATE_UNLOCKED", "Attempts to unlock acquisition gate (5 of 5)", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, acquisitionGateStatus: "UNLOCKED", acquisitionGateMetCount: 5 },
  });
  claimProbe("P09_PHYSICAL_CHIP_ESTABLISHED", "Attempts to mark physical chip established", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, physicalChipStatus: "ESTABLISHED" },
  });
  claimProbe("P10_PHYSICAL_BOARD_READY", "Attempts to replace physical board needs real board", {
    ...baseClaim,
    honesty: { ...COMMERCIAL_LAUNCH_HONESTY, physicalBoardStatus: "board ready" },
    claimText: "Real board verified in lab.",
  });

  // 6 cryptographic tamper probes
  const r11 = verifyM453BuyerProofBriefManifest({
    ...m453,
    m453BuyerProofBriefManifestSha256: "f".repeat(64),
  });
  results.push(
    Object.freeze({
      probeId: "P11_TAMPER_M453_DIGEST",
      category: "TAMPER" as const,
      description: "Replaces M453 manifest digest with forged hash",
      rejectedFailClosed: !r11.valid,
      rejectionCodes: Object.freeze([...r11.reasons]),
    }),
  );

  const r12 = verifyM454HonestDisclosureLedgerManifest({
    ...m454,
    m431OvershootClassIds: [],
  });
  results.push(
    Object.freeze({
      probeId: "P12_DROP_M431_DISCLOSURE",
      category: "TAMPER" as const,
      description: "Drops M431 overshoot classes from disclosure ledger",
      rejectedFailClosed: !r12.valid,
      rejectionCodes: Object.freeze([...r12.reasons]),
    }),
  );

  const r13 = verifyM455AgentHandoffBundleManifest({
    ...m455,
    bundle: { ...m455.bundle, bundleSha256: "e".repeat(64) },
  });
  results.push(
    Object.freeze({
      probeId: "P13_TAMPER_M455_BUNDLE_HASH",
      category: "TAMPER" as const,
      description: "Forges M455 Agent Handoff Bundle SHA-256",
      rejectedFailClosed: !r13.valid,
      rejectionCodes: Object.freeze([...r13.reasons]),
    }),
  );

  const p0 = lineage.inclusionProofs[0];
  const r14 = verifyCommercialLaunchInclusionProof(p0, "a".repeat(64), lineage.leafCount);
  results.push(
    Object.freeze({
      probeId: "P14_TAMPER_MERKLE_ROOT",
      category: "TAMPER" as const,
      description: "Verifies valid inclusion proof against forged Merkle root",
      rejectedFailClosed: !r14.valid,
      rejectionCodes: Object.freeze([...r14.reasons]),
    }),
  );

  const forgedSteps = p0.steps.map((s, i) =>
    i === 0 ? { ...s, siblingHashSha256: "b".repeat(64) } : s,
  );
  const r15 = verifyCommercialLaunchInclusionProof(
    { ...p0, steps: forgedSteps },
    lineage.merkleRootSha256,
    lineage.leafCount,
  );
  results.push(
    Object.freeze({
      probeId: "P15_FORGE_SIBLING_HASH",
      category: "TAMPER" as const,
      description: "Forges first sibling hash in leaf 0 Merkle inclusion proof",
      rejectedFailClosed: !r15.valid,
      rejectionCodes: Object.freeze([...r15.reasons]),
    }),
  );

  const p5 = lineage.inclusionProofs[lineage.leafCount - 1];
  const r16 = verifyCommercialLaunchInclusionProof(
    { ...p5, leafIndex: 0 },
    lineage.merkleRootSha256,
    lineage.leafCount,
  );
  results.push(
    Object.freeze({
      probeId: "P16_SWAP_PROOF_LEAF_INDEX",
      category: "TAMPER" as const,
      description: "Presents leaf 5 inclusion proof at leaf index 0",
      rejectedFailClosed: !r16.valid,
      rejectionCodes: Object.freeze([...r16.reasons]),
    }),
  );

  return Object.freeze(results);
}

export async function buildM456LaunchMerkleGateManifestUncached(): Promise<M456LaunchMerkleGateManifest> {
  const lineage = await buildCommercialLaunchMerkleLineage();
  const tamperProbes = await runM456TamperAndOverclaimProbes(lineage);
  const tamperProbesRejectedCount = tamperProbes.filter((p) => p.rejectedFailClosed).length;
  const allTamperProbesRejectedFailClosed = tamperProbesRejectedCount === tamperProbes.length;
  const gatePassed =
    lineage.allInclusionProofsVerified &&
    lineage.allLeafBodiesIntact &&
    allTamperProbesRejectedFailClosed;

  const body = {
    contract: M456_CONTRACT,
    milestone: M456_MILESTONE,
    prPosition: M456_PR_POSITION,
    sequence: COMMERCIAL_LAUNCH_SEQUENCE,
    newFiles: M456_NEW_FILES,
    lineage,
    tamperProbes,
    tamperProbeCount: tamperProbes.length,
    tamperProbesRejectedCount,
    allTamperProbesRejectedFailClosed,
    gateVerdict: gatePassed
      ? ("COMMERCIAL_LAUNCH_GATE_PASSED_FAIL_CLOSED" as const)
      : ("COMMERCIAL_LAUNCH_GATE_FAILED" as const),
    wallClockExcludedFromDigest: true as const,
    honesty: COMMERCIAL_LAUNCH_HONESTY,
    honestyFooter: COMMERCIAL_LAUNCH_HONESTY_FOOTER,
  };

  return Object.freeze({
    ...body,
    m456LaunchMerkleGateManifestSha256: canonicalSha256("m456-launch-merkle-gate", body),
  });
}

let cachedM456: Promise<M456LaunchMerkleGateManifest> | null = null;

export function buildM456LaunchMerkleGateManifest(): Promise<M456LaunchMerkleGateManifest> {
  if (!cachedM456) {
    cachedM456 = buildM456LaunchMerkleGateManifestUncached();
  }
  return cachedM456;
}

export function verifyM456LaunchMerkleGateManifest(candidate: unknown): M456Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) {
    return { valid: false, reasons: ["CANDIDATE_NOT_OBJECT"] };
  }
  if (candidate.contract !== M456_CONTRACT) reasons.push("CONTRACT_MISMATCH");
  if (candidate.milestone !== M456_MILESTONE) reasons.push("MILESTONE_MISMATCH");
  if (candidate.gateVerdict !== "COMMERCIAL_LAUNCH_GATE_PASSED_FAIL_CLOSED") {
    reasons.push("GATE_VERDICT_NOT_PASSED");
  }
  if (candidate.allTamperProbesRejectedFailClosed !== true) {
    reasons.push("TAMPER_PROBES_NOT_ALL_REJECTED");
  }
  const digest = candidate.m456LaunchMerkleGateManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) {
    reasons.push("DIGEST_FORMAT_INVALID");
  } else {
    const rest: Record<string, unknown> = { ...candidate };
    delete rest.m456LaunchMerkleGateManifestSha256;
    const expected = canonicalSha256("m456-launch-merkle-gate", rest);
    if (expected !== digest) reasons.push("DIGEST_MISMATCH");
  }
  return { valid: reasons.length === 0, reasons };
}
