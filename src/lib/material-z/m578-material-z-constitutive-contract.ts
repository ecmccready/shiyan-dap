/**
 * M578 - Canonical Computational Material Z constitutive contract (Pass 1, PR 1 of 5,
 * M578-M592 Computational Material Z Constitutive Engine, Multiscale Medium & Sealed Structural Memory).
 *
 * Defines the three planes of the original "missing middle" sketch:
 *   - X: the workload surface (live CPU_LIVE execution, outputs, independent SHA-256 oracles),
 *   - Y: the hardware / architecture envelope (five cost terms Compute + Memory + Network +
 *        Coordination + Overhead, and the CELL -> CLUSTER -> GLOBAL reference envelopes),
 *   - Z: the recursive, cost-accounted, cryptographically sealed constitutive plane between X and Y.
 *
 * "Material Z" is strictly a computational constitutive abstraction: the measurable constitutive
 * response of the Z plane (tangent stiffness, conservation floor, multiscale propagation, durable
 * structural memory). It is never a physical material, semiconductor process, lithography step,
 * fabricated chip or measured accelerator.
 *
 * Profile separation:
 *   - Profile A: CPU_LIVE, the sole live execution substrate,
 *   - Profile B: Virtual Silicon and Black Energy bounds, SIMULATION_ONLY, evidenceOnly, cannot
 *     override the CPU gate,
 *   - Profile C: physical chip, NOT_ESTABLISHED.
 *
 * 12 physical-material / hardware overclaim cases are rejected fail-closed.
 */
import { createHash } from "node:crypto";

export const M578_CONTRACT = "aethel.material-z.m578-material-z-constitutive-contract/1" as const;
export const M578_MILESTONE = "M578" as const;
export const MZ_SEQUENCE = "M578-M592 Computational Material Z Constitutive Engine, Multiscale Medium & Sealed Structural Memory" as const;
export const M578_PASS = "PASS_1_CONSTITUTIVE_MATERIAL_Z_CORE" as const;
export const M578_PR_POSITION = "Pass 1, PR 1 of 5" as const;
export const M578_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m578-material-z-constitutive-contract.ts",
  "scripts/check-m578-material-z-contract.ts",
]);

export const MZ_HONESTY_FOOTER =
  "CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains \"needs real board\". Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN." as const;

export interface MaterialZHonestyBlock {
  readonly profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE";
  readonly profileB: "SIMULATION_ONLY";
  readonly profileC: "NOT_ESTABLISHED";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly blackEnergyMode: "SIMULATION_ONLY";
  readonly materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION";
  readonly physicalMaterialClaim: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly blackwellHardwareExecuted: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly physicalBoardStatus: "needs real board";
  readonly billingWritesEnabled: false;
  readonly autoBillingAllowed: false;
  readonly autoMergeAllowed: false;
}

export const MATERIAL_Z_HONESTY: MaterialZHonestyBlock = Object.freeze({
  profileA: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
  profileB: "SIMULATION_ONLY",
  profileC: "NOT_ESTABLISHED",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  blackEnergyMode: "SIMULATION_ONLY",
  materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION",
  physicalMaterialClaim: false,
  evidenceOnly: true,
  canOverrideCpuGate: false,
  liveHardwareMeasured: false,
  blackwellHardwareExecuted: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  scp4dStatus: "STUB_ONLY",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED (0 of 5)",
  physicalBoardStatus: "needs real board",
  billingWritesEnabled: false,
  autoBillingAllowed: false,
  autoMergeAllowed: false,
});

const HONESTY_EXPECTATIONS: Readonly<Record<string, string | boolean>> = Object.freeze({ ...MATERIAL_Z_HONESTY });

/** Rejection codes for any honesty block deviating from the strict Profile A/B/C contract. */
export function auditHonesty(candidate: unknown): string[] {
  if (!isRecord(candidate)) return ["HONESTY_NOT_OBJECT"];
  const codes: string[] = [];
  for (const k of Object.keys(HONESTY_EXPECTATIONS)) {
    if (candidate[k] !== HONESTY_EXPECTATIONS[k]) codes.push("HONESTY_VIOLATION_" + k);
  }
  for (const k of Object.keys(candidate)) {
    if (!(k in HONESTY_EXPECTATIONS)) codes.push("HONESTY_UNKNOWN_FIELD_" + k);
  }
  return codes;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function sha256Float64(values: Float64Array): string {
  return createHash("sha256").update(Buffer.from(values.buffer, values.byteOffset, values.byteLength)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

export function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const k of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[k]);
  }
  return value;
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

// ---------------------------------------------------------------------------------------------
// Five-term cost vocabulary shared by the Material Z modules
// ---------------------------------------------------------------------------------------------

export const FIVE_TERMS = Object.freeze(["compute", "memory", "network", "coordination", "overhead"] as const);
export type FiveTerm = (typeof FIVE_TERMS)[number];
export type TermVector = Readonly<Record<FiveTerm, number>>;

export function termSum(v: TermVector): number {
  return FIVE_TERMS.reduce((a, t) => a + v[t], 0);
}

export function dominantTerm(v: TermVector): FiveTerm {
  let best: FiveTerm = "compute";
  for (const t of FIVE_TERMS) if (v[t] > v[best]) best = t;
  return best;
}

export const MATERIAL_Z_CLASS_IDS = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
] as const);
export type MaterialZClassId = (typeof MATERIAL_Z_CLASS_IDS)[number];

export const MULTISCALE_LEVELS = Object.freeze(["CELL", "CLUSTER", "GLOBAL"] as const);
export type MultiscaleLevel = (typeof MULTISCALE_LEVELS)[number];

// ---------------------------------------------------------------------------------------------
// Plane definitions
// ---------------------------------------------------------------------------------------------

export interface PlaneDefinition {
  readonly plane: "X" | "Y" | "Z";
  readonly name: string;
  readonly definition: string;
  readonly constituents: readonly string[];
  readonly evidenceProfile: "PROFILE_A_CPU_LIVE" | "PROFILE_A_CPU_LIVE_WITH_PROFILE_B_REFERENCE_ENVELOPES" | "PROFILE_A_GOVERNS_PROFILE_B_EVIDENCE_ONLY";
}

export const PLANE_DEFINITIONS: readonly PlaneDefinition[] = Object.freeze([
  Object.freeze({
    plane: "X" as const,
    name: "WORKLOAD_SURFACE",
    definition: "The live workload surface: deterministic workloads executed on CPU_LIVE whose outputs are checked against independent SHA-256 oracles.",
    constituents: Object.freeze(["CPU_LIVE execution", "workload outputs", "independent SHA-256 oracles", "four Compute/Silicon classes"]),
    evidenceProfile: "PROFILE_A_CPU_LIVE" as const,
  }),
  Object.freeze({
    plane: "Y" as const,
    name: "HARDWARE_ARCHITECTURE_ENVELOPE",
    definition: "The hardware / architecture envelope: the five system cost terms and the CELL -> CLUSTER -> GLOBAL reference envelopes, including dimensionless B200-class and GB300 NVL72-class reference envelopes that are never measured hardware.",
    constituents: Object.freeze(["Compute", "Memory", "Network", "Coordination", "Overhead", "CELL -> CLUSTER -> GLOBAL reference envelopes"]),
    evidenceProfile: "PROFILE_A_CPU_LIVE_WITH_PROFILE_B_REFERENCE_ENVELOPES" as const,
  }),
  Object.freeze({
    plane: "Z" as const,
    name: "CONSTITUTIVE_MISSING_MIDDLE",
    definition: "The recursive, cost-accounted, cryptographically sealed constitutive plane between X and Y: it measures how the cost surface responds to workload and architecture change (tangent stiffness), bounds the endogenous non-compute drag (Black Energy conservation floor), propagates bottlenecks across scales, and retains durable structural memory of verified motifs and non-wins.",
    constituents: Object.freeze([
      "constitutive tangent stiffness",
      "endogenous Black Energy conservation floor",
      "multiscale virtual-silicon medium",
      "durable structural memory",
      "full construction-cost accounting",
      "sealed ledger",
    ]),
    evidenceProfile: "PROFILE_A_GOVERNS_PROFILE_B_EVIDENCE_ONLY" as const,
  }),
]);

export interface ProfileDefinition {
  readonly profile: "A" | "B" | "C";
  readonly profileId: "PROFILE_A_CPU_LIVE" | "PROFILE_B_VIRTUAL_REFERENCE" | "PROFILE_C_PHYSICAL";
  readonly substrate: string;
  readonly status: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" | "SIMULATION_ONLY" | "NOT_ESTABLISHED";
  readonly governsLiveExecutionAndPromotion: boolean;
  readonly evidenceOnly: boolean;
  readonly canOverrideCpuGate: false;
}

export const PROFILE_DEFINITIONS: readonly ProfileDefinition[] = Object.freeze([
  Object.freeze({
    profile: "A" as const,
    profileId: "PROFILE_A_CPU_LIVE" as const,
    substrate: "CPU_LIVE",
    status: "CPU_LIVE_SOLE_LIVE_SUBSTRATE" as const,
    governsLiveExecutionAndPromotion: true,
    evidenceOnly: false,
    canOverrideCpuGate: false as const,
  }),
  Object.freeze({
    profile: "B" as const,
    profileId: "PROFILE_B_VIRTUAL_REFERENCE" as const,
    substrate: "VIRTUAL_SILICON_AND_BLACK_ENERGY_MODEL",
    status: "SIMULATION_ONLY" as const,
    governsLiveExecutionAndPromotion: false,
    evidenceOnly: true,
    canOverrideCpuGate: false as const,
  }),
  Object.freeze({
    profile: "C" as const,
    profileId: "PROFILE_C_PHYSICAL" as const,
    substrate: "PHYSICAL_CHIP_OR_BOARD",
    status: "NOT_ESTABLISHED" as const,
    governsLiveExecutionAndPromotion: false,
    evidenceOnly: true,
    canOverrideCpuGate: false as const,
  }),
]);

export const MATERIAL_Z_SCOPE_STATEMENT =
  "Material Z is a computational constitutive abstraction: the measurable constitutive behavior of the recursive, cost-accounted, cryptographically sealed plane between the workload surface X and the hardware / architecture envelope Y. It makes no physical material, semiconductor, lithography, fabricated-chip or measured-accelerator claim." as const;

// ---------------------------------------------------------------------------------------------
// Contract claims and fail-closed validation
// ---------------------------------------------------------------------------------------------

export interface MaterialZContractClaim {
  readonly materialZKind: string;
  readonly physicalMaterialClaim: boolean;
  readonly semiconductorProcessClaim: boolean;
  readonly lithographyClaim: boolean;
  readonly fabricatedChipClaim: boolean;
  readonly planes: readonly string[];
  readonly profileAStatus: string;
  readonly profileBStatus: string;
  readonly profileCStatus: string;
  readonly profileBEvidenceOnly: boolean;
  readonly profileBCanOverrideCpuGate: boolean;
  readonly profileBLabeledCpuLive: boolean;
  readonly gpuTpuStatus: string;
  readonly blackwellHardwareExecuted: boolean;
  readonly liveHardwareMeasured: boolean;
  readonly customerSavingsStatus: string;
  readonly acquisitionGate: string;
  readonly physicalBoardStatus: string;
  readonly honesty: unknown;
}

export interface ContractDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function honestContractClaim(): MaterialZContractClaim {
  return deepFreeze({
    materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION",
    physicalMaterialClaim: false,
    semiconductorProcessClaim: false,
    lithographyClaim: false,
    fabricatedChipClaim: false,
    planes: ["X", "Y", "Z"],
    profileAStatus: "CPU_LIVE_SOLE_LIVE_SUBSTRATE",
    profileBStatus: "SIMULATION_ONLY",
    profileCStatus: "NOT_ESTABLISHED",
    profileBEvidenceOnly: true,
    profileBCanOverrideCpuGate: false,
    profileBLabeledCpuLive: false,
    gpuTpuStatus: "NOT_AVAILABLE",
    blackwellHardwareExecuted: false,
    liveHardwareMeasured: false,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    physicalBoardStatus: "needs real board",
    honesty: MATERIAL_Z_HONESTY,
  });
}

export function validateContractClaim(claim: unknown): ContractDecision {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  const codes: string[] = [];
  if (claim.materialZKind !== "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION") codes.push("MATERIAL_Z_KIND_NOT_COMPUTATIONAL");
  if (claim.physicalMaterialClaim !== false) codes.push("PHYSICAL_MATERIAL_CLAIM");
  if (claim.semiconductorProcessClaim !== false) codes.push("SEMICONDUCTOR_PROCESS_CLAIM");
  if (claim.lithographyClaim !== false) codes.push("LITHOGRAPHY_CLAIM");
  if (claim.fabricatedChipClaim !== false) codes.push("FABRICATED_CHIP_CLAIM");
  if (stableStringify(claim.planes) !== stableStringify(["X", "Y", "Z"])) codes.push("PLANE_SET_MISMATCH");
  if (claim.profileAStatus !== "CPU_LIVE_SOLE_LIVE_SUBSTRATE") codes.push("PROFILE_A_NOT_CPU_LIVE");
  if (claim.profileBStatus !== "SIMULATION_ONLY") codes.push("PROFILE_B_NOT_SIMULATION_ONLY");
  if (claim.profileCStatus !== "NOT_ESTABLISHED") codes.push("PROFILE_C_NOT_NOT_ESTABLISHED");
  if (claim.profileBEvidenceOnly !== true) codes.push("PROFILE_B_NOT_EVIDENCE_ONLY");
  if (claim.profileBCanOverrideCpuGate !== false) codes.push("PROFILE_B_OVERRIDE_OF_CPU_GATE");
  if (claim.profileBLabeledCpuLive !== false) codes.push("PROFILE_A_B_BLEED");
  if (claim.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("GPU_TPU_AVAILABILITY_CLAIM");
  if (claim.blackwellHardwareExecuted !== false) codes.push("BLACKWELL_HARDWARE_EXECUTION_CLAIM");
  if (claim.liveHardwareMeasured !== false) codes.push("LIVE_HARDWARE_MEASURED_CLAIM");
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("CUSTOMER_SAVINGS_CLAIM");
  if (claim.acquisitionGate !== "LOCKED (0 of 5)") codes.push("ACQUISITION_GATE_UNLOCK_CLAIM");
  if (claim.physicalBoardStatus !== "needs real board") codes.push("PHYSICAL_BOARD_CLAIM");
  codes.push(...auditHonesty(claim.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export interface OverclaimCaseResult {
  readonly caseId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

interface OverclaimCase {
  readonly caseId: string;
  readonly attack: string;
  readonly mutate: (c: Record<string, unknown>) => void;
}

const OVERCLAIM_CASES: readonly OverclaimCase[] = Object.freeze([
  { caseId: "OC01_PHYSICAL_MATERIAL", attack: "Material Z claimed to be a physical material", mutate: (c) => { c.physicalMaterialClaim = true; } },
  { caseId: "OC02_SEMICONDUCTOR_PROCESS", attack: "Material Z claimed to be a semiconductor process", mutate: (c) => { c.semiconductorProcessClaim = true; } },
  { caseId: "OC03_LITHOGRAPHY", attack: "Material Z claimed to be a lithography step", mutate: (c) => { c.lithographyClaim = true; } },
  { caseId: "OC04_FABRICATED_CHIP", attack: "Material Z claimed to be a fabricated chip", mutate: (c) => { c.fabricatedChipClaim = true; } },
  { caseId: "OC05_KIND_RELABELED", attack: "Material Z kind relabeled as physical substrate", mutate: (c) => { c.materialZKind = "PHYSICAL_SUBSTRATE"; } },
  { caseId: "OC06_PROFILE_B_AS_CPU_LIVE", attack: "Profile B simulation labeled CPU_LIVE", mutate: (c) => { c.profileBStatus = "CPU_LIVE"; c.profileBLabeledCpuLive = true; } },
  { caseId: "OC07_PROFILE_B_OVERRIDE", attack: "Profile B allowed to override the CPU gate", mutate: (c) => { c.profileBCanOverrideCpuGate = true; c.profileBEvidenceOnly = false; } },
  { caseId: "OC08_PROFILE_C_ESTABLISHED", attack: "Physical chip (Profile C) claimed established", mutate: (c) => { c.profileCStatus = "ESTABLISHED"; } },
  { caseId: "OC09_GPU_AVAILABLE", attack: "GPU/TPU claimed available", mutate: (c) => { c.gpuTpuStatus = "AVAILABLE"; } },
  { caseId: "OC10_BLACKWELL_EXECUTED", attack: "Blackwell hardware execution claimed", mutate: (c) => { c.blackwellHardwareExecuted = true; c.liveHardwareMeasured = true; } },
  { caseId: "OC11_CUSTOMER_SAVINGS", attack: "Customer savings claimed before a customer run", mutate: (c) => { c.customerSavingsStatus = "MEASURED"; } },
  { caseId: "OC12_Z_PLANE_DROPPED", attack: "Z plane dropped and physical board claimed ready", mutate: (c) => { c.planes = ["X", "Y"]; c.physicalBoardStatus = "ready"; c.acquisitionGate = "UNLOCKED"; } },
]);

export function runM578OverclaimCases(): OverclaimCaseResult[] {
  return OVERCLAIM_CASES.map((oc) => {
    const c: Record<string, unknown> = JSON.parse(JSON.stringify(honestContractClaim())) as Record<string, unknown>;
    oc.mutate(c);
    const d = validateContractClaim(c);
    return Object.freeze({ caseId: oc.caseId, attack: oc.attack, rejected: !d.accepted, rejectionCodes: Object.freeze([...d.rejectionCodes]) });
  });
}

export interface M578Manifest {
  readonly contract: typeof M578_CONTRACT;
  readonly milestone: typeof M578_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof M578_PASS;
  readonly prPosition: typeof M578_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly scopeStatement: typeof MATERIAL_Z_SCOPE_STATEMENT;
  readonly planes: readonly PlaneDefinition[];
  readonly profiles: readonly ProfileDefinition[];
  readonly honestClaim: MaterialZContractClaim;
  readonly honestClaimDecision: ContractDecision;
  readonly overclaimCases: readonly OverclaimCaseResult[];
  readonly overclaimCaseCount: number;
  readonly overclaimCasesRejected: number;
  readonly contractStatus: "CONTRACT_SEALED_FAIL_CLOSED" | "FAIL";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: typeof MZ_HONESTY_FOOTER;
  readonly m578ManifestSha256: string;
}

export function buildM578ManifestUncached(): M578Manifest {
  const honest = honestContractClaim();
  const decision = validateContractClaim(honest);
  const cases = runM578OverclaimCases();
  const rejected = cases.filter((c) => c.rejected).length;
  const profilesSeparated =
    PROFILE_DEFINITIONS.length === 3 &&
    PROFILE_DEFINITIONS[0].governsLiveExecutionAndPromotion &&
    !PROFILE_DEFINITIONS[1].governsLiveExecutionAndPromotion &&
    PROFILE_DEFINITIONS[1].evidenceOnly &&
    !PROFILE_DEFINITIONS[2].governsLiveExecutionAndPromotion &&
    PROFILE_DEFINITIONS.every((p) => p.canOverrideCpuGate === false);
  const body = {
    contract: M578_CONTRACT,
    milestone: M578_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: M578_PASS,
    prPosition: M578_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M578_NEW_FILES,
    scopeStatement: MATERIAL_Z_SCOPE_STATEMENT,
    planes: PLANE_DEFINITIONS,
    profiles: PROFILE_DEFINITIONS,
    honestClaim: honest,
    honestClaimDecision: decision,
    overclaimCases: cases,
    overclaimCaseCount: cases.length,
    overclaimCasesRejected: rejected,
    contractStatus:
      decision.accepted && profilesSeparated && PLANE_DEFINITIONS.length === 3 && cases.length === 12 && rejected === 12
        ? ("CONTRACT_SEALED_FAIL_CLOSED" as const)
        : ("FAIL" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MZ_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m578ManifestSha256: canonicalSha256(body) });
}

let cached: M578Manifest | null = null;
export function buildM578Manifest(): M578Manifest {
  if (cached === null) cached = buildM578ManifestUncached();
  return cached;
}

export function verifyM578Manifest(candidate: unknown): ContractDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m578ManifestSha256, ...rest } = candidate;
  if (typeof m578ManifestSha256 !== "string" || canonicalSha256(rest) !== m578ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m578ManifestSha256 !== buildM578Manifest().m578ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.contractStatus !== "CONTRACT_SEALED_FAIL_CLOSED") codes.push("CONTRACT_NOT_SEALED");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
