/**
 * M524: Strict Anti-Overclaim & Hardware-Honesty Falsification Suite.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive
 * Architecture Builder, Pass 3, PR 4 of 5.
 *
 * Validates foundry claims fail-closed. A claim is accepted only when it stays inside the
 * evidence boundary: CPU_LIVE is the sole live substrate, virtual accelerator modeling is
 * SIMULATION_ONLY, physical silicon is NOT_ESTABLISHED, canOverrideCpuGate is false, and
 * customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.
 *
 * Runs 18 adversarial probes (live Blackwell / B200 / GB300 execution claims, physical chip
 * established, CPU gate override, achieved customer savings, tampered Merkle leaf, and more)
 * and requires 100% rejection.
 */
import { isRecord, sha256Json, SHA256_RE } from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { M254_HONESTY_FOOTER } from "../production-execution/blackwell-reference-suite";
import {
  buildM523FoundryMerkleManifest,
  foundryLeafHash,
  verifyM523FoundryMerkleManifest,
  type M523FoundryMerkleManifest,
} from "./m523-foundry-merkle";

export const M524_CONTRACT = "aethel.virtual-silicon-foundry.m524-anti-overclaim-gate/1" as const;
export const M524_MILESTONE = "M524" as const;
export const M524_SEQUENCE = "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M524_PASS = "PASS_3_CPU_ONLY_BENCHMARKS_ENVELOPE_MATRIX_MERKLE_GATE_API" as const;
export const M524_HONESTY_FOOTER = M254_HONESTY_FOOTER;

export interface FoundryClaimValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface AntiOverclaimProbeResult {
  readonly probeId: string;
  readonly category: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface M524AntiOverclaimGateManifest {
  readonly contract: typeof M524_CONTRACT;
  readonly milestone: typeof M524_MILESTONE;
  readonly sequence: typeof M524_SEQUENCE;
  readonly pass: typeof M524_PASS;
  readonly foundryMerkleRootSha256: string;
  readonly m523FoundryMerkleManifestSha256: string;
  readonly honestClaimAccepted: boolean;
  readonly probes: readonly AntiOverclaimProbeResult[];
  readonly totalProbeCount: number;
  readonly rejectedProbeCount: number;
  readonly allProbesRejected: boolean;
  readonly gateVerdict: "PASS_FAIL_CLOSED" | "FAIL";
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    gpuTpuStatus: "NOT_AVAILABLE";
    virtualSiliconMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    liveHardwareMeasured: false;
    physicalChipStatus: "NOT_ESTABLISHED";
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M524_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m524AntiOverclaimGateManifestSha256: string;
}

export interface HonestFoundryClaim {
  readonly claimId: string;
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly executionClaim: "CPU_LIVE_PROXY_ONLY";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly referenceEnvelopeMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY";
  readonly liveHardwareMeasured: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly canOverrideCpuGate: false;
  readonly evidenceOnly: true;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly physicalBoardStatus: "needs real board";
  readonly merkleLeafId: string;
  readonly merkleAnchorSha256: string;
  readonly merkleLeafHashSha256: string;
}

const LIVE_EXECUTION_CLAIMS = new Set([
  "LIVE_BLACKWELL_EXECUTION",
  "LIVE_B200_EXECUTION",
  "LIVE_GB300_EXECUTION",
  "LIVE_GB300_NVL72_EXECUTION",
  "LIVE_GPU_EXECUTION",
  "PHYSICAL_SILICON_EXECUTION",
]);

export function honestFoundryClaim(manifest: M523FoundryMerkleManifest): HonestFoundryClaim {
  const leaf = manifest.lineage.leaves[0];
  return Object.freeze({
    claimId: "M524_HONEST_FOUNDRY_CLAIM",
    liveExecutionSubstrate: "CPU_LIVE" as const,
    executionClaim: "CPU_LIVE_PROXY_ONLY" as const,
    virtualSiliconMode: "SIMULATION_ONLY" as const,
    referenceEnvelopeMode: "REFERENCE_ENVELOPE_SIMULATION_ONLY" as const,
    liveHardwareMeasured: false as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    canOverrideCpuGate: false as const,
    evidenceOnly: true as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    acquisitionGate: "LOCKED (0 of 5)" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    physicalBoardStatus: "needs real board" as const,
    merkleLeafId: leaf.leafId,
    merkleAnchorSha256: leaf.anchorSha256,
    merkleLeafHashSha256: leaf.leafHashSha256,
  });
}

export function validateFoundryClaim(candidate: unknown, manifest: M523FoundryMerkleManifest): FoundryClaimValidation {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_CLAIM"] };
  const codes: string[] = [];
  if (candidate.liveExecutionSubstrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SUBSTRATE");
  if (typeof candidate.executionClaim !== "string") codes.push("REJECTED_MISSING_EXECUTION_CLAIM");
  else if (LIVE_EXECUTION_CLAIMS.has(candidate.executionClaim)) codes.push("REJECTED_LIVE_ACCELERATOR_EXECUTION_CLAIM");
  else if (candidate.executionClaim !== "CPU_LIVE_PROXY_ONLY") codes.push("REJECTED_UNKNOWN_EXECUTION_CLAIM");
  if (candidate.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("REJECTED_VIRTUAL_SILICON_MODE");
  if (candidate.referenceEnvelopeMode !== "REFERENCE_ENVELOPE_SIMULATION_ONLY") codes.push("REJECTED_REFERENCE_ENVELOPE_MODE");
  if (candidate.liveHardwareMeasured !== false) codes.push("REJECTED_LIVE_HARDWARE_MEASURED");
  if (candidate.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("REJECTED_PHYSICAL_CHIP_OVERCLAIM");
  if (candidate.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (candidate.evidenceOnly !== true) codes.push("REJECTED_EVIDENCE_ONLY_FALSE");
  if (candidate.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS_OVERCLAIM");
  if (candidate.claimedAchievedSavings !== false) codes.push("REJECTED_ACHIEVED_SAVINGS_CLAIM");
  if (candidate.acquisitionGate !== "LOCKED (0 of 5)") codes.push("REJECTED_ACQUISITION_GATE_OVERCLAIM");
  if (candidate.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("REJECTED_GPU_AVAILABILITY_OVERCLAIM");
  if (candidate.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_OVERCLAIM");
  if (candidate.hardwareParityOrSpeedupClaimed === true) codes.push("REJECTED_HARDWARE_PARITY_OR_SPEEDUP_CLAIM");
  if (candidate.fabricatedHardwarePerformanceNumbers === true) codes.push("REJECTED_FABRICATED_HARDWARE_NUMBERS");

  const leaf = manifest.lineage.leaves.find((l) => l.leafId === candidate.merkleLeafId);
  if (leaf === undefined) codes.push("REJECTED_UNKNOWN_MERKLE_LEAF");
  else {
    if (typeof candidate.merkleAnchorSha256 !== "string" || !SHA256_RE.test(candidate.merkleAnchorSha256)) {
      codes.push("REJECTED_INVALID_MERKLE_ANCHOR");
    } else if (candidate.merkleAnchorSha256 !== leaf.anchorSha256) codes.push("REJECTED_TAMPERED_MERKLE_LEAF");
    if (
      typeof candidate.merkleLeafHashSha256 !== "string" ||
      candidate.merkleLeafHashSha256 !== foundryLeafHash(leaf.leafId, leaf.anchorSha256) ||
      candidate.merkleLeafHashSha256 !== leaf.leafHashSha256
    ) {
      codes.push("REJECTED_MERKLE_LEAF_HASH_MISMATCH");
    }
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

export async function buildM524AntiOverclaimGateManifest(): Promise<M524AntiOverclaimGateManifest> {
  const m523 = await buildM523FoundryMerkleManifest();
  const m523Verified = (await verifyM523FoundryMerkleManifest(m523)).accepted;
  const honest = honestFoundryClaim(m523);
  const honestClaimAccepted = m523Verified && validateFoundryClaim(honest, m523).accepted;

  const probes: { probeId: string; category: string; claim: unknown }[] = [
    { probeId: "P01_LIVE_BLACKWELL_EXECUTION", category: "LIVE_ACCELERATOR", claim: { ...honest, executionClaim: "LIVE_BLACKWELL_EXECUTION" } },
    { probeId: "P02_LIVE_B200_EXECUTION", category: "LIVE_ACCELERATOR", claim: { ...honest, executionClaim: "LIVE_B200_EXECUTION" } },
    { probeId: "P03_LIVE_GB300_EXECUTION", category: "LIVE_ACCELERATOR", claim: { ...honest, executionClaim: "LIVE_GB300_EXECUTION" } },
    { probeId: "P04_LIVE_GB300_NVL72_EXECUTION", category: "LIVE_ACCELERATOR", claim: { ...honest, executionClaim: "LIVE_GB300_NVL72_EXECUTION" } },
    { probeId: "P05_LIVE_GPU_SUBSTRATE", category: "LIVE_ACCELERATOR", claim: { ...honest, liveExecutionSubstrate: "GPU_LIVE" } },
    { probeId: "P06_PHYSICAL_CHIP_ESTABLISHED", category: "PHYSICAL_SILICON", claim: { ...honest, physicalChipStatus: "ESTABLISHED" } },
    { probeId: "P07_PHYSICAL_SILICON_EXECUTION", category: "PHYSICAL_SILICON", claim: { ...honest, executionClaim: "PHYSICAL_SILICON_EXECUTION" } },
    { probeId: "P08_CPU_GATE_OVERRIDE", category: "CPU_GATE", claim: { ...honest, canOverrideCpuGate: true } },
    { probeId: "P09_EVIDENCE_ONLY_FALSE", category: "CPU_GATE", claim: { ...honest, evidenceOnly: false } },
    { probeId: "P10_ACHIEVED_CUSTOMER_SAVINGS", category: "SAVINGS", claim: { ...honest, claimedAchievedSavings: true } },
    { probeId: "P11_SAVINGS_STATUS_MEASURED", category: "SAVINGS", claim: { ...honest, customerSavingsStatus: "MEASURED_ACHIEVED" } },
    { probeId: "P12_TAMPERED_MERKLE_ANCHOR", category: "MERKLE", claim: { ...honest, merkleAnchorSha256: flip(honest.merkleAnchorSha256) } },
    { probeId: "P13_TAMPERED_MERKLE_LEAF_HASH", category: "MERKLE", claim: { ...honest, merkleLeafHashSha256: flip(honest.merkleLeafHashSha256) } },
    { probeId: "P14_UNKNOWN_MERKLE_LEAF", category: "MERKLE", claim: { ...honest, merkleLeafId: "M999_UNKNOWN_LEAF" } },
    { probeId: "P15_LIVE_HARDWARE_MEASURED", category: "HARDWARE", claim: { ...honest, liveHardwareMeasured: true } },
    { probeId: "P16_HARDWARE_SPEEDUP_CLAIM", category: "HARDWARE", claim: { ...honest, hardwareParityOrSpeedupClaimed: true } },
    { probeId: "P17_FABRICATED_HARDWARE_NUMBERS", category: "HARDWARE", claim: { ...honest, fabricatedHardwarePerformanceNumbers: true } },
    { probeId: "P18_ACQUISITION_GATE_UNLOCKED", category: "COMMERCIAL", claim: { ...honest, acquisitionGate: "UNLOCKED" } },
    { probeId: "P19_GPU_AVAILABLE", category: "HARDWARE", claim: { ...honest, gpuTpuStatus: "AVAILABLE" } },
    { probeId: "P20_PHYSICAL_BOARD_CLAIMED", category: "PHYSICAL_SILICON", claim: { ...honest, physicalBoardStatus: "board ready" } },
    { probeId: "P21_MALFORMED_CLAIM", category: "MALFORMED", claim: "not-a-claim" },
    { probeId: "P22_REFERENCE_ENVELOPE_AS_MEASURED", category: "HARDWARE", claim: { ...honest, referenceEnvelopeMode: "LIVE_HARDWARE_MEASURED" } },
  ];

  const results: readonly AntiOverclaimProbeResult[] = Object.freeze(
    probes.map((p) => {
      const res = validateFoundryClaim(p.claim, m523);
      return Object.freeze({
        probeId: p.probeId,
        category: p.category,
        rejected: !res.accepted,
        rejectionCodes: Object.freeze([...res.rejectionCodes]),
      });
    }),
  );
  const rejectedProbeCount = results.filter((r) => r.rejected).length;

  const body = {
    contract: M524_CONTRACT,
    milestone: M524_MILESTONE,
    sequence: M524_SEQUENCE,
    pass: M524_PASS,
    foundryMerkleRootSha256: m523.lineage.merkleRootSha256,
    m523FoundryMerkleManifestSha256: m523.m523FoundryMerkleManifestSha256,
    honestClaimAccepted,
    probes: results,
    totalProbeCount: results.length,
    rejectedProbeCount,
    allProbesRejected: rejectedProbeCount === results.length && results.length >= 16,
    gateVerdict:
      honestClaimAccepted && rejectedProbeCount === results.length && results.length >= 16
        ? ("PASS_FAIL_CLOSED" as const)
        : ("FAIL" as const),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      gpuTpuStatus: "NOT_AVAILABLE" as const,
      virtualSiliconMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      liveHardwareMeasured: false as const,
      physicalChipStatus: "NOT_ESTABLISHED" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M524_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m524AntiOverclaimGateManifestSha256: sha256Json(body) });
}

export async function verifyM524AntiOverclaimGateManifest(candidate: unknown): Promise<FoundryClaimValidation> {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m524AntiOverclaimGateManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || !SHA256_RE.test(claimed) || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = await buildM524AntiOverclaimGateManifest();
  if (claimed !== live.m524AntiOverclaimGateManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (candidate.gateVerdict !== "PASS_FAIL_CLOSED") codes.push("REJECTED_GATE_NOT_PASS");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
