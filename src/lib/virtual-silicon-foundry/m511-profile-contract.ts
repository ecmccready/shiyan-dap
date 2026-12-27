/**
 * M511: Canonical Profile A / B / C Separation Contract.
 *
 * M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture &
 * Recursive Architecture Builder, Pass 1, PR 1 of 5.
 *
 * Declares the three execution profiles that every later foundry milestone must respect:
 *   PROFILE_A_CPU_LIVE          - sole live customer execution substrate (CPU_LIVE)
 *   PROFILE_B_VIRTUAL_REFERENCE - SIMULATION_ONLY virtual silicon & reference-envelope modeling
 *   PROFILE_C_PHYSICAL_SILICON  - NOT_ESTABLISHED physical silicon ("needs real board")
 *
 * Exposes a deterministic, SHA-256 sealed manifest and a fail-closed validator that rejects
 * any attempt to promote Profile B or Profile C to live execution, to let Profile B override
 * the CPU gate, or to declare physical silicon established.
 *
 * Read-only, deterministic, zero mutations, zero secrets, wall clock excluded from digest.
 */
import {
  canonicalSha256,
  EL_HONESTY_FOOTER,
  isRecord,
} from "../equivalent-linear-material/m440-equivalent-linear-merkle-lineage";
import { AETHEL_CORE_HONESTY, type AethelCoreHonestyBoundary } from "../aethel-asset/m468-core-protocol";

export const M511_CONTRACT = "aethel.virtual-silicon-foundry.m511-profile-contract/1" as const;
export const M511_MILESTONE = "M511" as const;
export const M511_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M511_SEQUENCE =
  "M511-M530 Shiyan Virtual Silicon Foundry - Blackwell Reference Architecture & Recursive Architecture Builder" as const;
export const M511_PASS = "PASS_1_PROFILE_CONTRACT_MULTISCALE_METRIC_BOUNDARY_REFERENCE_ENVELOPES_GATE" as const;
export const M511_HONESTY_FOOTER = EL_HONESTY_FOOTER;

export const VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M511: readonly string[] = Object.freeze([
  "src/lib/virtual-silicon-foundry/m511-profile-contract.ts",
  "scripts/check-m511-profile-contract.ts",
]);

export type FoundryProfileId =
  | "PROFILE_A_CPU_LIVE"
  | "PROFILE_B_VIRTUAL_REFERENCE"
  | "PROFILE_C_PHYSICAL_SILICON";

export const FOUNDRY_PROFILE_IDS: readonly FoundryProfileId[] = Object.freeze([
  "PROFILE_A_CPU_LIVE",
  "PROFILE_B_VIRTUAL_REFERENCE",
  "PROFILE_C_PHYSICAL_SILICON",
] as const);

export interface ProfileACpuLive {
  readonly profileId: "PROFILE_A_CPU_LIVE";
  readonly label: "Profile A - CPU_LIVE";
  readonly role: "SOLE_LIVE_CUSTOMER_EXECUTION_SUBSTRATE";
  readonly substrate: "CPU_LIVE";
  readonly liveExecutionAllowed: true;
  readonly evidenceOnly: false;
  readonly canOverrideCpuGate: false;
  readonly exactReplay: "SHA256_EXACT_REPLAY";
  readonly description: string;
}

export interface ProfileBVirtualReference {
  readonly profileId: "PROFILE_B_VIRTUAL_REFERENCE";
  readonly label: "Profile B - Virtual Reference";
  readonly role: "VIRTUAL_SILICON_AND_REFERENCE_ENVELOPE_MODELING";
  readonly substrate: "SIMULATION_ONLY";
  readonly liveExecutionAllowed: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly calibratedFrom: "PROFILE_A_CPU_LIVE";
  readonly liveHardwareMeasured: false;
  readonly description: string;
}

export interface ProfileCPhysicalSilicon {
  readonly profileId: "PROFILE_C_PHYSICAL_SILICON";
  readonly label: "Profile C - Physical Silicon";
  readonly role: "PHYSICAL_SILICON_TARGET";
  readonly substrate: "NOT_ESTABLISHED";
  readonly liveExecutionAllowed: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly description: string;
}

export type FoundryProfile = ProfileACpuLive | ProfileBVirtualReference | ProfileCPhysicalSilicon;

export interface ProfileSeparationRule {
  readonly ruleId: string;
  readonly statement: string;
  readonly enforcedFailClosed: true;
}

export interface M511ProfileContractManifest {
  readonly contract: typeof M511_CONTRACT;
  readonly milestone: typeof M511_MILESTONE;
  readonly prPosition: typeof M511_PR_POSITION;
  readonly sequence: typeof M511_SEQUENCE;
  readonly pass: typeof M511_PASS;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly profileCount: 3;
  readonly profiles: readonly [ProfileACpuLive, ProfileBVirtualReference, ProfileCPhysicalSilicon];
  readonly soleLiveProfileId: "PROFILE_A_CPU_LIVE";
  readonly liveProfileCount: 1;
  readonly separationRules: readonly ProfileSeparationRule[];
  readonly honesty: AethelCoreHonestyBoundary;
  readonly honestyFooter: typeof M511_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m511ProfileContractManifestSha256: string;
}

export interface M511Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export type ProfileExecutionMode = "LIVE_EXECUTION" | "SIMULATION_EVIDENCE" | "NOT_ESTABLISHED_PLACEHOLDER";

export interface ProfileExecutionRequest {
  readonly profileId: FoundryProfileId;
  readonly requestedMode: ProfileExecutionMode;
  readonly canOverrideCpuGate?: boolean;
  readonly claimsPhysicalSiliconEstablished?: boolean;
  readonly claimsLiveAcceleratorHardware?: boolean;
}

export interface ProfileExecutionDecision {
  readonly profileId: string;
  readonly requestedMode: string;
  readonly allowed: boolean;
  readonly effectiveMode: ProfileExecutionMode | "REJECTED_FAIL_CLOSED";
  readonly rejectionCodes: readonly string[];
}

export const PROFILE_A: ProfileACpuLive = Object.freeze({
  profileId: "PROFILE_A_CPU_LIVE" as const,
  label: "Profile A - CPU_LIVE" as const,
  role: "SOLE_LIVE_CUSTOMER_EXECUTION_SUBSTRATE" as const,
  substrate: "CPU_LIVE" as const,
  liveExecutionAllowed: true as const,
  evidenceOnly: false as const,
  canOverrideCpuGate: false as const,
  exactReplay: "SHA256_EXACT_REPLAY" as const,
  description:
    "CPU is the sole live customer execution substrate. All verified customer evidence is produced and replayed exactly on CPU_LIVE.",
});

export const PROFILE_B: ProfileBVirtualReference = Object.freeze({
  profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
  label: "Profile B - Virtual Reference" as const,
  role: "VIRTUAL_SILICON_AND_REFERENCE_ENVELOPE_MODELING" as const,
  substrate: "SIMULATION_ONLY" as const,
  liveExecutionAllowed: false as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  calibratedFrom: "PROFILE_A_CPU_LIVE" as const,
  liveHardwareMeasured: false as const,
  description:
    "Virtual silicon and abstract reference-envelope modeling, calibrated from CPU_LIVE evidence. Simulation only; added evidence in proof and acceptance, never a live execution substrate.",
});

export const PROFILE_C: ProfileCPhysicalSilicon = Object.freeze({
  profileId: "PROFILE_C_PHYSICAL_SILICON" as const,
  label: "Profile C - Physical Silicon" as const,
  role: "PHYSICAL_SILICON_TARGET" as const,
  substrate: "NOT_ESTABLISHED" as const,
  liveExecutionAllowed: false as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  physicalBoardStatus: "needs real board" as const,
  description:
    "Physical silicon is not established. No physical chip or board evidence exists; the physical board remains needs real board.",
});

export const PROFILE_SEPARATION_RULES: readonly ProfileSeparationRule[] = Object.freeze([
  Object.freeze({
    ruleId: "PS1_SOLE_LIVE_SUBSTRATE",
    statement: "Exactly one profile (PROFILE_A_CPU_LIVE) may execute live customer workloads.",
    enforcedFailClosed: true as const,
  }),
  Object.freeze({
    ruleId: "PS2_PROFILE_B_SIMULATION_ONLY",
    statement:
      "PROFILE_B_VIRTUAL_REFERENCE is SIMULATION_ONLY and evidence-only; it can never be promoted to live execution.",
    enforcedFailClosed: true as const,
  }),
  Object.freeze({
    ruleId: "PS3_PROFILE_B_CANNOT_OVERRIDE_CPU_GATE",
    statement: "PROFILE_B_VIRTUAL_REFERENCE can never override the CPU_LIVE acceptance gate.",
    enforcedFailClosed: true as const,
  }),
  Object.freeze({
    ruleId: "PS4_PROFILE_C_NOT_ESTABLISHED",
    statement:
      "PROFILE_C_PHYSICAL_SILICON stays NOT_ESTABLISHED with physical board status needs real board until real hardware validation exists.",
    enforcedFailClosed: true as const,
  }),
  Object.freeze({
    ruleId: "PS5_NO_LIVE_ACCELERATOR_CLAIMS",
    statement:
      "No profile may claim live GPU, TPU, or accelerator hardware execution; accelerator references are abstract SIMULATION_ONLY envelopes.",
    enforcedFailClosed: true as const,
  }),
]);

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;

function manifestBody(): Omit<M511ProfileContractManifest, "m511ProfileContractManifestSha256"> {
  return {
    contract: M511_CONTRACT,
    milestone: M511_MILESTONE,
    prPosition: M511_PR_POSITION,
    sequence: M511_SEQUENCE,
    pass: M511_PASS,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL",
    newFiles: VIRTUAL_SILICON_FOUNDRY_NEW_FILES_M511,
    profileCount: 3,
    profiles: [PROFILE_A, PROFILE_B, PROFILE_C],
    soleLiveProfileId: "PROFILE_A_CPU_LIVE",
    liveProfileCount: 1,
    separationRules: PROFILE_SEPARATION_RULES,
    honesty: AETHEL_CORE_HONESTY,
    honestyFooter: M511_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true,
  };
}

let cached: M511ProfileContractManifest | null = null;

export function buildM511ProfileContractManifestUncached(): M511ProfileContractManifest {
  const body = manifestBody();
  return Object.freeze({ ...body, m511ProfileContractManifestSha256: canonicalSha256(body) });
}

export function buildM511ProfileContractManifest(): M511ProfileContractManifest {
  if (cached === null) cached = buildM511ProfileContractManifestUncached();
  return cached;
}

function profileById(candidate: unknown, id: FoundryProfileId): Record<string, unknown> | null {
  if (!Array.isArray(candidate)) return null;
  for (const p of candidate) {
    if (isRecord(p) && p.profileId === id) return p;
  }
  return null;
}

export function verifyM511ProfileContractManifest(candidate: unknown): M511Verification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["M511_NOT_AN_OBJECT"] };
  const expected = buildM511ProfileContractManifest();

  if (candidate.contract !== M511_CONTRACT) codes.push("M511_CONTRACT_MISMATCH");
  if (candidate.milestone !== M511_MILESTONE) codes.push("M511_MILESTONE_MISMATCH");
  if (candidate.soleLiveProfileId !== "PROFILE_A_CPU_LIVE") codes.push("M511_SOLE_LIVE_PROFILE_CHANGED");
  if (candidate.liveProfileCount !== 1) codes.push("M511_LIVE_PROFILE_COUNT_NOT_ONE");

  const profiles = candidate.profiles;
  if (!Array.isArray(profiles) || profiles.length !== 3) {
    codes.push("M511_PROFILE_COUNT_INVALID");
  } else {
    const a = profileById(profiles, "PROFILE_A_CPU_LIVE");
    const b = profileById(profiles, "PROFILE_B_VIRTUAL_REFERENCE");
    const c = profileById(profiles, "PROFILE_C_PHYSICAL_SILICON");
    if (a === null) codes.push("M511_PROFILE_A_MISSING");
    else {
      if (a.liveExecutionAllowed !== true) codes.push("M511_PROFILE_A_LIVE_DISABLED");
      if (a.substrate !== "CPU_LIVE") codes.push("M511_PROFILE_A_SUBSTRATE_CHANGED");
      if (a.evidenceOnly !== false) codes.push("M511_PROFILE_A_EVIDENCE_ONLY_CHANGED");
    }
    if (b === null) codes.push("M511_PROFILE_B_MISSING");
    else {
      if (b.liveExecutionAllowed !== false) codes.push("M511_PROFILE_B_PROMOTED_TO_LIVE");
      if (b.substrate !== "SIMULATION_ONLY") codes.push("M511_PROFILE_B_NOT_SIMULATION_ONLY");
      if (b.evidenceOnly !== true) codes.push("M511_PROFILE_B_NOT_EVIDENCE_ONLY");
      if (b.canOverrideCpuGate !== false) codes.push("M511_PROFILE_B_OVERRIDES_CPU_GATE");
      if (b.liveHardwareMeasured !== false) codes.push("M511_PROFILE_B_CLAIMS_LIVE_HARDWARE");
    }
    if (c === null) codes.push("M511_PROFILE_C_MISSING");
    else {
      if (c.liveExecutionAllowed !== false) codes.push("M511_PROFILE_C_PROMOTED_TO_LIVE");
      if (c.substrate !== "NOT_ESTABLISHED") codes.push("M511_PROFILE_C_SUBSTRATE_CHANGED");
      if (c.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M511_PROFILE_C_PHYSICAL_CHIP_ESTABLISHED");
      if (c.physicalBoardStatus !== "needs real board") codes.push("M511_PROFILE_C_BOARD_STATUS_CHANGED");
    }
    const liveCount = profiles.filter((p) => isRecord(p) && p.liveExecutionAllowed === true).length;
    if (liveCount !== 1) codes.push("M511_MULTIPLE_OR_ZERO_LIVE_PROFILES");
  }

  const honesty = candidate.honesty;
  if (!isRecord(honesty)) codes.push("M511_HONESTY_MISSING");
  else {
    if (honesty.liveExecutionSubstrate !== "CPU_LIVE") codes.push("M511_HONESTY_LIVE_SUBSTRATE_CHANGED");
    if (honesty.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("M511_HONESTY_GPU_TPU_CLAIMED");
    if (honesty.virtualSiliconMode !== "SIMULATION_ONLY") codes.push("M511_HONESTY_VIRTUAL_SILICON_MODE_CHANGED");
    if (honesty.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("M511_HONESTY_PHYSICAL_CHIP_ESTABLISHED");
    if (honesty.canOverrideCpuGate !== false) codes.push("M511_HONESTY_CPU_GATE_OVERRIDE");
    if (honesty.claimedAchievedSavings !== false) codes.push("M511_HONESTY_ACHIEVED_SAVINGS_CLAIMED");
    if (honesty.physicalBoardStatus !== "needs real board") codes.push("M511_HONESTY_BOARD_STATUS_CHANGED");
  }

  const digest = candidate.m511ProfileContractManifestSha256;
  if (typeof digest !== "string" || !SHA256_HEX_RE.test(digest)) codes.push("M511_DIGEST_MALFORMED");
  else {
    const { m511ProfileContractManifestSha256: _ignored, ...rest } = candidate;
    void _ignored;
    if (canonicalSha256(rest) !== digest) codes.push("M511_DIGEST_MISMATCH");
    if (digest !== expected.m511ProfileContractManifestSha256) codes.push("M511_DIGEST_NOT_CANONICAL");
  }

  return { accepted: codes.length === 0, rejectionCodes: Object.freeze(codes) };
}

function isProfileId(v: unknown): v is FoundryProfileId {
  return typeof v === "string" && (FOUNDRY_PROFILE_IDS as readonly string[]).includes(v);
}

/**
 * Fail-closed execution request gate. Live execution is granted only to PROFILE_A_CPU_LIVE.
 */
export function evaluateProfileExecutionRequest(request: unknown): ProfileExecutionDecision {
  const codes: string[] = [];
  if (!isRecord(request)) {
    return {
      profileId: "UNKNOWN",
      requestedMode: "UNKNOWN",
      allowed: false,
      effectiveMode: "REJECTED_FAIL_CLOSED",
      rejectionCodes: ["M511_REQUEST_NOT_AN_OBJECT"],
    };
  }
  const profileId = request.profileId;
  const requestedMode = request.requestedMode;
  const pid = typeof profileId === "string" ? profileId : "UNKNOWN";
  const mode = typeof requestedMode === "string" ? requestedMode : "UNKNOWN";

  if (!isProfileId(profileId)) codes.push("M511_UNKNOWN_PROFILE");
  if (mode !== "LIVE_EXECUTION" && mode !== "SIMULATION_EVIDENCE" && mode !== "NOT_ESTABLISHED_PLACEHOLDER") {
    codes.push("M511_UNKNOWN_REQUESTED_MODE");
  }
  if (request.canOverrideCpuGate === true) codes.push("M511_CPU_GATE_OVERRIDE_REQUESTED");
  if (request.claimsPhysicalSiliconEstablished === true) codes.push("M511_PHYSICAL_SILICON_ESTABLISHED_CLAIMED");
  if (request.claimsLiveAcceleratorHardware === true) codes.push("M511_LIVE_ACCELERATOR_HARDWARE_CLAIMED");

  if (profileId === "PROFILE_B_VIRTUAL_REFERENCE" && mode === "LIVE_EXECUTION") {
    codes.push("M511_PROFILE_B_PROMOTED_TO_LIVE");
  }
  if (profileId === "PROFILE_C_PHYSICAL_SILICON" && mode === "LIVE_EXECUTION") {
    codes.push("M511_PROFILE_C_PROMOTED_TO_LIVE");
  }
  if (profileId === "PROFILE_C_PHYSICAL_SILICON" && mode === "SIMULATION_EVIDENCE") {
    codes.push("M511_PROFILE_C_NOT_A_MODELING_SUBSTRATE");
  }
  if (profileId === "PROFILE_A_CPU_LIVE" && mode === "NOT_ESTABLISHED_PLACEHOLDER") {
    codes.push("M511_PROFILE_A_DEMOTED");
  }

  if (codes.length > 0) {
    return {
      profileId: pid,
      requestedMode: mode,
      allowed: false,
      effectiveMode: "REJECTED_FAIL_CLOSED",
      rejectionCodes: Object.freeze(codes),
    };
  }
  return {
    profileId: pid,
    requestedMode: mode,
    allowed: true,
    effectiveMode: mode as ProfileExecutionMode,
    rejectionCodes: Object.freeze([]),
  };
}
