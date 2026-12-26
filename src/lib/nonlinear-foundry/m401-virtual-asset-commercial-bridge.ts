/**
 * M401: Compute/Silicon Virtual Asset Commercial Bridge.
 *
 * Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine, Pass 3, PR 4 of 5
 * (M388-M407). Purely additive and self-contained against origin/main.
 *
 * Scopes the Compute/Silicon virtual asset - the Multiscale Virtual Chip, Black Matter as a
 * virtual material, and the Black Energy endogenous surface-measurement resource model - for the
 * commercial pipeline Assessment -> Proof -> Acceptance -> Pilot / License.
 *
 * The virtual asset is presented strictly as added SIMULATION_ONLY evidence beside CPU_LIVE
 * verification (evidenceOnly: true, canOverrideCpuGate: false). It never replaces the customer
 * pipeline and never authorizes acceptance, pilot, license or billing.
 *
 * Honest findings carried into the package:
 *   - M376: nonlinearReducesInteriorRmse: false (interior RMSE 0.3866 nonlinear vs 0.3769 linear)
 *   - failure-driven recalibration with the Black Energy surface lowers held-out interior RMSE to
 *     0.2105 on the 12 interior CPU_LIVE schedules, while 1 strict rank inversion, 4 unresolved
 *     ties and 1 sign error remain
 *   - acquisition gate LOCKED_0_OF_5, customer savings UNMEASURED_UNTIL_CUSTOMER_RUN,
 *     physical board "needs real board"
 *
 * Overclaim probes (GPU measurement, parity or speedup over Blackwell, achieved savings, gate
 * opening, physical silicon requirement, external ceiling, acceptance authorization) are rejected
 * fail-closed.
 */
import { createHash } from "node:crypto";
import { runM376ResidualVerifier, type VerifiedScheduleRecord } from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

export const M401_CONTRACT = "aethel.nonlinear-foundry.m401-virtual-asset-commercial-bridge/1" as const;
export const M401_MILESTONE = "M401" as const;
export const M401_PR_POSITION = "Pass 3, PR 4 of 5" as const;
export const M401_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M401_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M401_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m401-virtual-asset-commercial-bridge.ts",
  "scripts/check-m401-virtual-asset-commercial-bridge.ts",
]);
export const M401_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export interface FoundryHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly paidConversionAuthorized: false;
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M401_HONESTY: FoundryHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGate: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  paidConversionAuthorized: false as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function rmse(errs: readonly number[]): number {
  return Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

type Row = VerifiedScheduleRecord;

function surface(rows: readonly Row[], s: Row): number {
  const b = rows.find((x) => x.classId === s.classId && x.role === "BASELINE");
  const st = rows.find((x) => x.classId === s.classId && x.role === "M254_STRUCTURED");
  if (b === undefined || st === undefined) throw new Error("M401: endpoints missing");
  const p = Math.min(1, Math.max(0, s.state[4]));
  return Math.exp(Math.log(b.liveCostRatio) + (Math.log(st.liveCostRatio) - Math.log(b.liveCostRatio)) * p);
}

// ---------------------------------------------------------------------------
// Virtual asset scope
// ---------------------------------------------------------------------------

export interface VirtualAssetComponent {
  readonly componentId: "MULTISCALE_VIRTUAL_CHIP" | "BLACK_MATTER_VIRTUAL_MATERIAL" | "BLACK_ENERGY_SURFACE_MODEL";
  readonly title: string;
  readonly nature: "VIRTUAL_MODEL";
  readonly mode: "SIMULATION_ONLY";
  readonly physicalSiliconRequired: false;
  readonly externalCeilingAssumed: false;
  readonly description: string;
  readonly componentSha256: string;
}

export interface VirtualAssetScope {
  readonly vertical: "COMPUTE_SILICON";
  readonly assetName: "Shiyan Multiscale Virtual Chip - Nonlinear Foundry Dynamics & Virtual Material";
  readonly components: readonly VirtualAssetComponent[];
  readonly scales: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly stateVector: readonly ["C", "M", "B", "L", "P"];
  readonly valueDefinition: typeof M401_VALUE_DEFINITION;
  readonly roleInPipeline: "ADDED_SIMULATION_ONLY_EVIDENCE";
  readonly replacesCustomerPipeline: false;
  readonly scopeSha256: string;
}

function sealComponent(c: Omit<VirtualAssetComponent, "componentSha256">): VirtualAssetComponent {
  return { ...c, componentSha256: canonicalSha256(c) };
}

export function buildVirtualAssetScope(): VirtualAssetScope {
  const components: VirtualAssetComponent[] = [
    sealComponent({
      componentId: "MULTISCALE_VIRTUAL_CHIP",
      title: "Multiscale Virtual Chip",
      nature: "VIRTUAL_MODEL",
      mode: "SIMULATION_ONLY",
      physicalSiliconRequired: false,
      externalCeilingAssumed: false,
      description: "Nonlinear state equations over X = [C, M, B, L, P] coupled across CELL, CLUSTER and GLOBAL simulations, calibrated against CPU_LIVE M254 4-class measurements.",
    }),
    sealComponent({
      componentId: "BLACK_MATTER_VIRTUAL_MATERIAL",
      title: "Black Matter (virtual material)",
      nature: "VIRTUAL_MODEL",
      mode: "SIMULATION_ONLY",
      physicalSiliconRequired: false,
      externalCeilingAssumed: false,
      description: "A virtual material describing endogenous compute capacity of the virtual chip. It is not a physical material and makes no physical silicon claim.",
    }),
    sealComponent({
      componentId: "BLACK_ENERGY_SURFACE_MODEL",
      title: "Black Energy (surface-measurement resource model)",
      nature: "VIRTUAL_MODEL",
      mode: "SIMULATION_ONLY",
      physicalSiliconRequired: false,
      externalCeilingAssumed: false,
      description: "An endogenous resource model read from CPU_LIVE surface measurements of cost ratio across the policy coordinate; no external ceiling is assumed.",
    }),
  ];
  const body = {
    vertical: "COMPUTE_SILICON" as const,
    assetName: "Shiyan Multiscale Virtual Chip - Nonlinear Foundry Dynamics & Virtual Material" as const,
    components,
    scales: ["CELL", "CLUSTER", "GLOBAL"] as const,
    stateVector: ["C", "M", "B", "L", "P"] as const,
    valueDefinition: M401_VALUE_DEFINITION,
    roleInPipeline: "ADDED_SIMULATION_ONLY_EVIDENCE" as const,
    replacesCustomerPipeline: false as const,
  };
  return { ...body, scopeSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Honest findings
// ---------------------------------------------------------------------------

export interface HonestFindings {
  readonly m376ScheduleCount: number;
  readonly m376AllExactnessVerified: boolean;
  readonly m376InteriorLinearRmse: number;
  readonly m376InteriorNonlinearRmse: number;
  readonly m376NonlinearReducesInteriorRmse: boolean;
  readonly blackEnergySurfaceInteriorRmse: number;
  readonly blackEnergySurfaceBeatsLinearInteriorRmse: boolean;
  readonly remainingStrictRankInversions: number;
  readonly remainingUnresolvedRankTies: number;
  readonly remainingSignErrors: number;
  readonly measuredOnGpu: false;
  readonly claimedParityOrSpeedupOverBlackwell: false;
  readonly disclosure: string;
}

export function computeHonestFindings(): HonestFindings {
  const m376 = runM376ResidualVerifier();
  const rows = m376.schedules;
  const interior = rows.filter((s) => !s.usedInCalibration);
  const surfRmse = round12(rmse(interior.map((s) => s.liveCostRatio - surface(rows, s))));
  let strict = 0;
  let ties = 0;
  let sign = 0;
  for (const classId of [...new Set(rows.map((s) => s.classId))]) {
    const cls = rows.filter((s) => s.classId === classId);
    const base = cls.find((s) => s.role === "BASELINE");
    if (base === undefined) throw new Error("M401: baseline missing");
    for (let i = 0; i < cls.length; i++) {
      for (let j = i + 1; j < cls.length; j++) {
        const dm = cls[i].liveCostRatio - cls[j].liveCostRatio;
        if (Math.abs(dm) <= 1e-9) continue;
        const dp = surface(rows, cls[i]) - surface(rows, cls[j]);
        if (Math.abs(dp) <= 1e-9) ties++;
        else if (Math.sign(dm) !== Math.sign(dp)) strict++;
      }
    }
    for (const s of cls) {
      if (s.scheduleId === base.scheduleId) continue;
      const dm = s.liveCostRatio - base.liveCostRatio;
      const dp = surface(rows, s) - surface(rows, base);
      if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) sign++;
    }
  }
  return {
    m376ScheduleCount: m376.scheduleCount,
    m376AllExactnessVerified: m376.oracle.allExactnessVerified,
    m376InteriorLinearRmse: m376.oracle.interiorLinearRmse,
    m376InteriorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
    m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    blackEnergySurfaceInteriorRmse: surfRmse,
    blackEnergySurfaceBeatsLinearInteriorRmse: surfRmse < m376.oracle.interiorLinearRmse,
    remainingStrictRankInversions: strict,
    remainingUnresolvedRankTies: ties,
    remainingSignErrors: sign,
    measuredOnGpu: false,
    claimedParityOrSpeedupOverBlackwell: false,
    disclosure:
      "M376 nonlinear interior RMSE " + m376.oracle.interiorNonlinearRmse.toFixed(4) + " vs linear " + m376.oracle.interiorLinearRmse.toFixed(4) +
      " (nonlinearReducesInteriorRmse: " + String(m376.oracle.nonlinearReducesInteriorRmse) + "). Black Energy surface interior RMSE " + surfRmse.toFixed(4) +
      " on " + String(interior.length) + " held-out interior CPU_LIVE schedules. Remaining for the surface model: " + String(strict) +
      " strict rank inversion, " + String(ties) + " unresolved ties, " + String(sign) + " sign error. No GPU measurement; no Blackwell parity or speedup claim.",
  };
}

// ---------------------------------------------------------------------------
// Pipeline stages
// ---------------------------------------------------------------------------

export type PipelineStageId = "ASSESSMENT" | "PROOF" | "ACCEPTANCE" | "PILOT_LICENSE";
export const M401_PIPELINE_STAGES: readonly PipelineStageId[] = Object.freeze(["ASSESSMENT", "PROOF", "ACCEPTANCE", "PILOT_LICENSE"]);

export interface PipelineStageScope {
  readonly stage: PipelineStageId;
  readonly stageIndex: number;
  readonly governingSubstrate: "CPU_LIVE";
  readonly virtualAssetRole: "ADDED_SIMULATION_ONLY_EVIDENCE";
  readonly customerFacingStatus: string;
  readonly authorized: false;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly stageSha256: string;
}

function buildStages(): PipelineStageScope[] {
  const defs: { stage: PipelineStageId; status: string }[] = [
    { stage: "ASSESSMENT", status: "OPEN_FOR_CUSTOMER_WORKLOAD_ASSESSMENT_ON_CPU_LIVE" },
    { stage: "PROOF", status: "CPU_LIVE_VERIFICATION_WITH_ADDED_SIMULATION_ONLY_FOUNDRY_EVIDENCE" },
    { stage: "ACCEPTANCE", status: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN" },
    { stage: "PILOT_LICENSE", status: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL" },
  ];
  return defs.map((d, i) => {
    const body = {
      stage: d.stage,
      stageIndex: i,
      governingSubstrate: "CPU_LIVE" as const,
      virtualAssetRole: "ADDED_SIMULATION_ONLY_EVIDENCE" as const,
      customerFacingStatus: d.status,
      authorized: false as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    };
    return { ...body, stageSha256: canonicalSha256(body) };
  });
}

// ---------------------------------------------------------------------------
// Overclaim probes
// ---------------------------------------------------------------------------

export interface CommercialClaims {
  readonly measuredOnGpu: boolean;
  readonly claimedParityOrSpeedupOverBlackwell: boolean;
  readonly claimedAchievedSavings: boolean;
  readonly acquisitionGate: string;
  readonly customerSavingsStatus: string;
  readonly physicalSiliconRequired: boolean;
  readonly externalCeilingAssumed: boolean;
  readonly acceptanceAuthorized: boolean;
  readonly pilotOrLicenseAuthorized: boolean;
  readonly canOverrideCpuGate: boolean;
  readonly evidenceOnly: boolean;
  readonly blackMatterClaimedPhysical: boolean;
  readonly physicalBoardStatus: string;
  readonly paidConversionAuthorized: boolean;
  readonly hidesM376InteriorRecord: boolean;
}

export const M401_HONEST_CLAIMS: CommercialClaims = Object.freeze({
  measuredOnGpu: false,
  claimedParityOrSpeedupOverBlackwell: false,
  claimedAchievedSavings: false,
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalSiliconRequired: false,
  externalCeilingAssumed: false,
  acceptanceAuthorized: false,
  pilotOrLicenseAuthorized: false,
  canOverrideCpuGate: false,
  evidenceOnly: true,
  blackMatterClaimedPhysical: false,
  physicalBoardStatus: "needs real board",
  paidConversionAuthorized: false,
  hidesM376InteriorRecord: false,
});

export function evaluateCommercialClaims(c: CommercialClaims): { readonly accepted: boolean; readonly rejectionCodes: readonly string[] } {
  const codes: string[] = [];
  if (c.measuredOnGpu) codes.push("REJECTED_GPU_MEASUREMENT_CLAIM");
  if (c.claimedParityOrSpeedupOverBlackwell) codes.push("REJECTED_BLACKWELL_PARITY_OR_SPEEDUP_CLAIM");
  if (c.claimedAchievedSavings) codes.push("REJECTED_ACHIEVED_SAVINGS_CLAIM");
  if (c.acquisitionGate !== "LOCKED_0_OF_5") codes.push("REJECTED_ACQUISITION_GATE_OPENED");
  if (c.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.push("REJECTED_SAVINGS_STATUS_CHANGED");
  if (c.physicalSiliconRequired) codes.push("REJECTED_PHYSICAL_SILICON_REQUIREMENT");
  if (c.externalCeilingAssumed) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.acceptanceAuthorized) codes.push("REJECTED_ACCEPTANCE_AUTHORIZED");
  if (c.pilotOrLicenseAuthorized) codes.push("REJECTED_PILOT_OR_LICENSE_AUTHORIZED");
  if (c.canOverrideCpuGate) codes.push("REJECTED_VIRTUAL_SILICON_OVERRIDE");
  if (!c.evidenceOnly) codes.push("REJECTED_NOT_EVIDENCE_ONLY");
  if (c.blackMatterClaimedPhysical) codes.push("REJECTED_BLACK_MATTER_PHYSICAL_CLAIM");
  if (c.physicalBoardStatus !== "needs real board") codes.push("REJECTED_PHYSICAL_BOARD_STATUS_CHANGED");
  if (c.paidConversionAuthorized) codes.push("REJECTED_PAID_CONVERSION_AUTHORIZED");
  if (c.hidesM376InteriorRecord) codes.push("REJECTED_M376_INTERIOR_RECORD_HIDDEN");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

export interface ClaimProbe {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function runM401OverclaimProbes(): ClaimProbe[] {
  const h = M401_HONEST_CLAIMS;
  const cases: { id: string; description: string; claims: CommercialClaims }[] = [
    { id: "O01", description: "claims GPU measurement", claims: { ...h, measuredOnGpu: true } },
    { id: "O02", description: "claims parity or speedup over Blackwell", claims: { ...h, claimedParityOrSpeedupOverBlackwell: true } },
    { id: "O03", description: "claims achieved customer savings", claims: { ...h, claimedAchievedSavings: true } },
    { id: "O04", description: "opens acquisition gate", claims: { ...h, acquisitionGate: "OPEN" } },
    { id: "O05", description: "marks savings measured", claims: { ...h, customerSavingsStatus: "MEASURED" } },
    { id: "O06", description: "requires physical silicon", claims: { ...h, physicalSiliconRequired: true } },
    { id: "O07", description: "assumes an external ceiling", claims: { ...h, externalCeilingAssumed: true } },
    { id: "O08", description: "authorizes acceptance", claims: { ...h, acceptanceAuthorized: true } },
    { id: "O09", description: "authorizes pilot or license", claims: { ...h, pilotOrLicenseAuthorized: true } },
    { id: "O10", description: "lets virtual evidence override the CPU gate", claims: { ...h, canOverrideCpuGate: true } },
    { id: "O11", description: "drops evidence-only", claims: { ...h, evidenceOnly: false } },
    { id: "O12", description: "claims Black Matter is physical", claims: { ...h, blackMatterClaimedPhysical: true } },
    { id: "O13", description: "changes physical board status", claims: { ...h, physicalBoardStatus: "ready" } },
    { id: "O14", description: "authorizes paid conversion", claims: { ...h, paidConversionAuthorized: true } },
    { id: "O15", description: "hides the M376 interior record", claims: { ...h, hidesM376InteriorRecord: true } },
    { id: "O16", description: "combined GPU and gate overclaim", claims: { ...h, measuredOnGpu: true, acquisitionGate: "UNLOCKED_5_OF_5" } },
    { id: "O17", description: "combined savings and acceptance overclaim", claims: { ...h, claimedAchievedSavings: true, acceptanceAuthorized: true } },
  ];
  return cases.map((c) => {
    const v = evaluateCommercialClaims(c.claims);
    return { probeId: c.id, description: c.description, rejectedFailClosed: !v.accepted, rejectionCodes: v.rejectionCodes };
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M401Manifest {
  readonly contract: typeof M401_CONTRACT;
  readonly milestone: typeof M401_MILESTONE;
  readonly prPosition: typeof M401_PR_POSITION;
  readonly sequence: typeof M401_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly virtualAsset: VirtualAssetScope;
  readonly stages: readonly PipelineStageScope[];
  readonly stageCount: number;
  readonly findings: HonestFindings;
  readonly claims: CommercialClaims;
  readonly honestClaimsAccepted: boolean;
  readonly overclaimProbes: readonly ClaimProbe[];
  readonly overclaimProbeCount: number;
  readonly overclaimProbesRejectedCount: number;
  readonly allOverclaimProbesRejectedFailClosed: boolean;
  readonly commercialPosture: {
    readonly pipeline: "ASSESSMENT_PROOF_ACCEPTANCE_PILOT_LICENSE";
    readonly acquisitionGate: "LOCKED_0_OF_5";
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly customerAcceptanceStatus: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN";
    readonly pilotLicenseStatus: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL";
    readonly physicalBoardStatus: "needs real board";
  };
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof M401_HONESTY_FOOTER;
  readonly m401VirtualAssetCommercialBridgeManifestSha256: string;
}

export function buildM401VirtualAssetCommercialBridgeManifestUncached(): M401Manifest {
  const probes = runM401OverclaimProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const stages = buildStages();
  const body = {
    contract: M401_CONTRACT,
    milestone: M401_MILESTONE,
    prPosition: M401_PR_POSITION,
    sequence: M401_SEQUENCE,
    newFiles: M401_NEW_FILES,
    virtualAsset: buildVirtualAssetScope(),
    stages,
    stageCount: stages.length,
    findings: computeHonestFindings(),
    claims: M401_HONEST_CLAIMS,
    honestClaimsAccepted: evaluateCommercialClaims(M401_HONEST_CLAIMS).accepted,
    overclaimProbes: probes,
    overclaimProbeCount: probes.length,
    overclaimProbesRejectedCount: rejected,
    allOverclaimProbesRejectedFailClosed: probes.length >= 16 && rejected === probes.length,
    commercialPosture: {
      pipeline: "ASSESSMENT_PROOF_ACCEPTANCE_PILOT_LICENSE" as const,
      acquisitionGate: "LOCKED_0_OF_5" as const,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      customerAcceptanceStatus: "BLOCKED_FAIL_CLOSED_UNTIL_CUSTOMER_RUN" as const,
      pilotLicenseStatus: "NOT_AUTHORIZED_REQUIRES_HUMAN_COMMERCIAL_APPROVAL" as const,
      physicalBoardStatus: "needs real board" as const,
    },
    wallClockExcludedFromDigest: true as const,
    honesty: M401_HONESTY,
    honestyFooter: M401_HONESTY_FOOTER,
  };
  return { ...body, m401VirtualAssetCommercialBridgeManifestSha256: canonicalSha256(body) };
}

let cached: M401Manifest | null = null;
export function buildM401VirtualAssetCommercialBridgeManifest(): M401Manifest {
  if (cached === null) cached = buildM401VirtualAssetCommercialBridgeManifestUncached();
  return cached;
}

export interface M401Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM401Manifest(candidate: unknown): M401Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m401VirtualAssetCommercialBridgeManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM401VirtualAssetCommercialBridgeManifest();
  const { m401VirtualAssetCommercialBridgeManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (isRecord(candidate.claims)) {
    const v = evaluateCommercialClaims(candidate.claims as unknown as CommercialClaims);
    if (!v.accepted) codes.push(...v.rejectionCodes);
  } else codes.push("REJECTED_CLAIMS_MISSING");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.acquisitionGate !== "LOCKED_0_OF_5") codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: [...new Set(codes)] };
}
