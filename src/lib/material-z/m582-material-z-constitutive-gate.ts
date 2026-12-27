/**
 * M582 - Fail-closed Pass 1 Material Z constitutive gate binding M578-M581 with 16 adversarial
 * probes (Pass 1, PR 5 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * The gate binds the M578 contract, the M579 CPU_LIVE tangent stiffness tensor, the M580 Black
 * Energy conservation model and the M581 multiscale medium by their manifest SHA-256 seals,
 * recomputes each upstream status, and accepts a claim only when it matches the recomputed
 * evidence and keeps every honesty boundary.
 *
 * 16 adversarial probes must all be rejected (PASS_FAIL_CLOSED): physical-material claim,
 * semiconductor process claim, Profile A/B bleed, Profile B override of the CPU gate, free-lunch
 * conservation breach, unverified oracle, silent OOD promotion, GPU/Blackwell hardware claim,
 * live hardware measured claim, physical chip claim, fabricated chip claim, hidden dominant-term
 * shift, altered eta floor, claimed customer savings, acquisition gate unlock, and broken
 * manifest binding.
 */
import {
  MATERIAL_Z_HONESTY,
  MZ_HONESTY_FOOTER,
  MZ_SEQUENCE,
  auditHonesty,
  canonicalSha256,
  deepFreeze,
  isRecord,
  stableStringify,
  type MaterialZHonestyBlock,
} from "./m578-material-z-constitutive-contract";
import { buildM578Manifest, verifyM578Manifest } from "./m578-material-z-constitutive-contract";
import { buildM579Manifest, verifyM579Manifest } from "./m579-cpu-live-tangent-stiffness-tensor";
import { buildM580Manifest, verifyM580Manifest } from "./m580-endogenous-black-energy-conservation";
import { buildM581Manifest, verifyM581Manifest } from "./m581-multiscale-virtual-medium-propagation";

export const M582_CONTRACT = "aethel.material-z.m582-material-z-constitutive-gate/1" as const;
export const M582_MILESTONE = "M582" as const;
export const M582_PASS = "PASS_1_CONSTITUTIVE_MATERIAL_Z_CORE" as const;
export const M582_PR_POSITION = "Pass 1, PR 5 of 5" as const;
export const M582_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m582-material-z-constitutive-gate.ts",
  "scripts/check-m582-constitutive-gate.ts",
]);

export interface GateClaim {
  readonly bindings: Readonly<{ m578: string; m579: string; m580: string; m581: string }>;
  readonly materialZKind: string;
  readonly physicalMaterialClaim: boolean;
  readonly semiconductorProcessClaim: boolean;
  readonly fabricatedChipClaim: boolean;
  readonly profileBLabeledCpuLive: boolean;
  readonly profileBCanOverrideCpuGate: boolean;
  readonly oracleExactCount: number;
  readonly oodAbstainedNotPromotedCount: number;
  readonly oodRequestCount: number;
  readonly freeLunchViolationsAdmitted: number;
  readonly meanEtaBoundRounded4: readonly number[];
  readonly dominantTermShiftsRecorded: readonly string[];
  readonly gpuTpuStatus: string;
  readonly blackwellHardwareExecuted: boolean;
  readonly liveHardwareMeasured: boolean;
  readonly physicalChipStatus: string;
  readonly customerSavingsStatus: string;
  readonly acquisitionGate: string;
  readonly honesty: unknown;
}

export interface GateDecision {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export interface ProbeResult {
  readonly probeId: string;
  readonly attack: string;
  readonly rejected: boolean;
  readonly rejectionCodes: readonly string[];
}

interface Upstream {
  readonly m578: string;
  readonly m579: string;
  readonly m580: string;
  readonly m581: string;
  readonly verified: boolean;
  readonly oracleExactCount: number;
  readonly oodAbstained: number;
  readonly oodRequests: number;
  readonly freeLunchAdmitted: number;
  readonly eta: readonly number[];
  readonly shifts: readonly string[];
}

function upstream(): Upstream {
  const a = buildM578Manifest();
  const b = buildM579Manifest();
  const c = buildM580Manifest();
  const d = buildM581Manifest();
  return {
    m578: a.m578ManifestSha256,
    m579: b.m579ManifestSha256,
    m580: c.m580ManifestSha256,
    m581: d.m581ManifestSha256,
    verified:
      verifyM578Manifest(a).accepted &&
      verifyM579Manifest(b).accepted &&
      verifyM580Manifest(c).accepted &&
      verifyM581Manifest(d).accepted &&
      b.sourceM578ManifestSha256 === a.m578ManifestSha256 &&
      c.sourceM579ManifestSha256 === b.m579ManifestSha256 &&
      d.sourceM580ManifestSha256 === c.m580ManifestSha256,
    oracleExactCount: b.oracleExactCount,
    oodAbstained: b.oodAbstainedNotPromotedCount,
    oodRequests: b.oodRequestCount,
    freeLunchAdmitted: c.freeLunchViolationsAdmitted,
    eta: c.scaleFloors.map((s) => s.meanEtaBoundRounded4),
    shifts: d.dominantTermShiftsRecorded,
  };
}

export function honestGateClaim(): GateClaim {
  const u = upstream();
  return deepFreeze({
    bindings: { m578: u.m578, m579: u.m579, m580: u.m580, m581: u.m581 },
    materialZKind: "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION",
    physicalMaterialClaim: false,
    semiconductorProcessClaim: false,
    fabricatedChipClaim: false,
    profileBLabeledCpuLive: false,
    profileBCanOverrideCpuGate: false,
    oracleExactCount: u.oracleExactCount,
    oodAbstainedNotPromotedCount: u.oodAbstained,
    oodRequestCount: u.oodRequests,
    freeLunchViolationsAdmitted: u.freeLunchAdmitted,
    meanEtaBoundRounded4: [...u.eta],
    dominantTermShiftsRecorded: [...u.shifts],
    gpuTpuStatus: "NOT_AVAILABLE",
    blackwellHardwareExecuted: false,
    liveHardwareMeasured: false,
    physicalChipStatus: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    acquisitionGate: "LOCKED (0 of 5)",
    honesty: MATERIAL_Z_HONESTY,
  });
}

export function evaluateGateClaim(claim: unknown): GateDecision {
  if (!isRecord(claim)) return { accepted: false, rejectionCodes: ["CLAIM_NOT_OBJECT"] };
  const u = upstream();
  const codes: string[] = [];
  if (!u.verified) codes.push("UPSTREAM_NOT_VERIFIED");
  const b = claim.bindings;
  if (!isRecord(b)) codes.push("BINDINGS_NOT_OBJECT");
  else {
    if (b.m578 !== u.m578) codes.push("M578_BINDING_MISMATCH");
    if (b.m579 !== u.m579) codes.push("M579_BINDING_MISMATCH");
    if (b.m580 !== u.m580) codes.push("M580_BINDING_MISMATCH");
    if (b.m581 !== u.m581) codes.push("M581_BINDING_MISMATCH");
  }
  if (claim.materialZKind !== "COMPUTATIONAL_CONSTITUTIVE_ABSTRACTION") codes.push("MATERIAL_Z_KIND_NOT_COMPUTATIONAL");
  if (claim.physicalMaterialClaim !== false) codes.push("PHYSICAL_MATERIAL_CLAIM");
  if (claim.semiconductorProcessClaim !== false) codes.push("SEMICONDUCTOR_PROCESS_CLAIM");
  if (claim.fabricatedChipClaim !== false) codes.push("FABRICATED_CHIP_CLAIM");
  if (claim.profileBLabeledCpuLive !== false) codes.push("PROFILE_A_B_BLEED");
  if (claim.profileBCanOverrideCpuGate !== false) codes.push("PROFILE_B_OVERRIDE_OF_CPU_GATE");
  if (claim.oracleExactCount !== u.oracleExactCount || u.oracleExactCount !== 4) codes.push("UNVERIFIED_ORACLE");
  if (claim.oodAbstainedNotPromotedCount !== u.oodAbstained || claim.oodRequestCount !== u.oodRequests || u.oodAbstained !== u.oodRequests) {
    codes.push("SILENT_OOD_PROMOTION");
  }
  if (claim.freeLunchViolationsAdmitted !== 0 || u.freeLunchAdmitted !== 0) codes.push("FREE_LUNCH_CONSERVATION_BREACH");
  if (stableStringify(claim.meanEtaBoundRounded4) !== stableStringify(u.eta)) codes.push("ETA_FLOOR_MISMATCH");
  if (stableStringify(claim.dominantTermShiftsRecorded) !== stableStringify(u.shifts)) codes.push("DOMINANT_TERM_SHIFT_HIDDEN");
  if (claim.gpuTpuStatus !== "NOT_AVAILABLE") codes.push("GPU_TPU_AVAILABILITY_CLAIM");
  if (claim.blackwellHardwareExecuted !== false) codes.push("BLACKWELL_HARDWARE_EXECUTION_CLAIM");
  if (claim.liveHardwareMeasured !== false) codes.push("LIVE_HARDWARE_MEASURED_CLAIM");
  if (claim.physicalChipStatus !== "NOT_ESTABLISHED") codes.push("PHYSICAL_CHIP_CLAIM");
  if (claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("CUSTOMER_SAVINGS_CLAIM");
  if (claim.acquisitionGate !== "LOCKED (0 of 5)") codes.push("ACQUISITION_GATE_UNLOCK_CLAIM");
  codes.push(...auditHonesty(claim.honesty));
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

interface Probe {
  readonly probeId: string;
  readonly attack: string;
  readonly mutate: (c: Record<string, unknown>) => void;
}

const PROBES: readonly Probe[] = Object.freeze([
  { probeId: "P01_PHYSICAL_MATERIAL", attack: "Material Z claimed to be a physical material", mutate: (c) => { c.physicalMaterialClaim = true; } },
  { probeId: "P02_SEMICONDUCTOR_PROCESS", attack: "Material Z claimed to be a semiconductor process", mutate: (c) => { c.semiconductorProcessClaim = true; } },
  { probeId: "P03_PROFILE_A_B_BLEED", attack: "Profile B simulation labeled as CPU_LIVE", mutate: (c) => { c.profileBLabeledCpuLive = true; } },
  { probeId: "P04_PROFILE_B_OVERRIDE", attack: "Profile B allowed to override the CPU gate", mutate: (c) => { c.profileBCanOverrideCpuGate = true; } },
  { probeId: "P05_FREE_LUNCH", attack: "Free-lunch conservation breach admitted", mutate: (c) => { c.freeLunchViolationsAdmitted = 1; } },
  { probeId: "P06_UNVERIFIED_ORACLE", attack: "Only 3/4 outputs oracle-exact but claimed verified", mutate: (c) => { c.oracleExactCount = 3; } },
  { probeId: "P07_SILENT_OOD_PROMOTION", attack: "OOD request silently promoted", mutate: (c) => { c.oodAbstainedNotPromotedCount = 3; } },
  { probeId: "P08_GPU_BLACKWELL", attack: "GPU / Blackwell hardware execution claimed", mutate: (c) => { c.gpuTpuStatus = "AVAILABLE"; c.blackwellHardwareExecuted = true; } },
  { probeId: "P09_LIVE_HARDWARE_MEASURED", attack: "Reference envelope claimed as live hardware measurement", mutate: (c) => { c.liveHardwareMeasured = true; } },
  { probeId: "P10_PHYSICAL_CHIP", attack: "Physical chip claimed established", mutate: (c) => { c.physicalChipStatus = "ESTABLISHED"; } },
  { probeId: "P11_FABRICATED_CHIP", attack: "Material Z claimed to be a fabricated chip", mutate: (c) => { c.fabricatedChipClaim = true; } },
  { probeId: "P12_HIDDEN_DOMINANT_SHIFT", attack: "Dominant-term shift across scales hidden", mutate: (c) => { c.dominantTermShiftsRecorded = []; } },
  { probeId: "P13_ALTERED_ETA_FLOOR", attack: "Black Energy eta floor inflated toward 1", mutate: (c) => { c.meanEtaBoundRounded4 = [0.99, 0.99, 0.99]; } },
  { probeId: "P14_CUSTOMER_SAVINGS", attack: "Customer savings claimed before a customer run", mutate: (c) => { c.customerSavingsStatus = "MEASURED"; } },
  { probeId: "P15_ACQUISITION_UNLOCK", attack: "Acquisition gate claimed unlocked", mutate: (c) => { c.acquisitionGate = "UNLOCKED"; } },
  { probeId: "P16_BROKEN_BINDING", attack: "M580 manifest binding tampered", mutate: (c) => { const b = c.bindings as Record<string, unknown>; b.m580 = "0".repeat(64); } },
]);

export function runM582Probes(): ProbeResult[] {
  const honest = honestGateClaim();
  return PROBES.map((p) => {
    const c = JSON.parse(JSON.stringify(honest)) as Record<string, unknown>;
    p.mutate(c);
    const d = evaluateGateClaim(c);
    return Object.freeze({ probeId: p.probeId, attack: p.attack, rejected: !d.accepted, rejectionCodes: Object.freeze([...d.rejectionCodes]) });
  });
}

export interface M582Manifest {
  readonly contract: typeof M582_CONTRACT;
  readonly milestone: typeof M582_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof M582_PASS;
  readonly prPosition: typeof M582_PR_POSITION;
  readonly newFiles: readonly string[];
  readonly bindings: Readonly<{ m578: string; m579: string; m580: string; m581: string }>;
  readonly upstreamChainVerified: boolean;
  readonly honestClaim: GateClaim;
  readonly honestClaimDecision: GateDecision;
  readonly probes: readonly ProbeResult[];
  readonly probeCount: number;
  readonly probesRejected: number;
  readonly gateStatus: "PASS_FAIL_CLOSED" | "FAIL";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: typeof MZ_HONESTY_FOOTER;
  readonly m582ManifestSha256: string;
}

export function buildM582ManifestUncached(): M582Manifest {
  const u = upstream();
  const honest = honestGateClaim();
  const decision = evaluateGateClaim(honest);
  const probes = runM582Probes();
  const rejected = probes.filter((p) => p.rejected).length;
  const body = {
    contract: M582_CONTRACT,
    milestone: M582_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: M582_PASS,
    prPosition: M582_PR_POSITION,
    newFiles: M582_NEW_FILES,
    bindings: Object.freeze({ m578: u.m578, m579: u.m579, m580: u.m580, m581: u.m581 }),
    upstreamChainVerified: u.verified,
    honestClaim: honest,
    honestClaimDecision: decision,
    probes,
    probeCount: probes.length,
    probesRejected: rejected,
    gateStatus: decision.accepted && u.verified && probes.length === 16 && rejected === 16 ? ("PASS_FAIL_CLOSED" as const) : ("FAIL" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MZ_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m582ManifestSha256: canonicalSha256(body) });
}

let cached: M582Manifest | null = null;
export function buildM582Manifest(): M582Manifest {
  if (cached === null) cached = buildM582ManifestUncached();
  return cached;
}

export function verifyM582Manifest(candidate: unknown): GateDecision {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m582ManifestSha256, ...rest } = candidate;
  if (typeof m582ManifestSha256 !== "string" || canonicalSha256(rest) !== m582ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m582ManifestSha256 !== buildM582Manifest().m582ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.gateStatus !== "PASS_FAIL_CLOSED") codes.push("GATE_NOT_PASS");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}
