/**
 * M391 Black Energy Endogenous Surface-Measurement Resource Model
 * (aethel.nonlinear-foundry.m391-black-energy-surface-model/1).
 * PR 4 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine
 * sequential additive rollout (Pass 1).
 *
 * "Black Energy" is an endogenous resource model: unobserved cross-scale headroom and dissipation
 * potential are derived strictly from live CPU_LIVE surface measurements, namely the M254
 * Blackwell-reference 4-class suite as mapped by the M373 dynamics observation adapter into
 * X = [C, M, B, L, P] with deterministic observed cost ratios.
 *
 *   surface pressure       s   = mean(C, M, B, L)                  (observed surface)
 *   endogenous headroom    H_i = (1 - x_i) * (1 - s)               (relative to the normalized model unit)
 *   cross-scale headroom   H_ij = (1 - x_i) * (1 - x_j)             (i < j)
 *   dissipation potential  D   = observedCostRatio * mean_{i<j} x_i * x_j
 *   endogenous black energy E  = mean_i H_i / (mean_i H_i + D)
 *
 * The normalized model unit 1 is the upper bound of the M368/M373 state mapping, not an external
 * hardware ceiling: noExternalCeilingAssumed: true, physicalSiliconRequired: false.
 * Wall-clock CPU timings are carried outside every digest, exactly as in M373.
 *
 * Live imports: M373 observation adapter (which runs the M254 suite on CPU_LIVE). Deterministic
 * digests: no clock enters any hash.
 *
 * Honesty: SIMULATION_ONLY derived evidence (evidenceOnly: true, canOverrideCpuGate: false). CPU is
 * the sole live customer execution substrate. Blackwell is a structural workload-class reference
 * only; nothing was measured on a GPU.
 */
import { createHash } from "node:crypto";
import {
  M373_CONTRACT,
  runM373ObservationAdapter,
  verifyM373ObservationManifest,
  type DynamicsObservation,
  type M373ObservationManifest,
  type StateVector,
} from "../nonlinear-compute-dynamics/m373-m254-dynamics-observation-adapter";

export const M391_CONTRACT = "aethel.nonlinear-foundry.m391-black-energy-surface-model/1" as const;
export const M391_MILESTONE = "M391" as const;
export const M391_PR_POSITION = "PR 4 of 20" as const;
export const M391_PASS = "PASS_1_COUPLED_FOUNDRY_EQUATIONS_AND_VIRTUAL_MATERIAL" as const;
export const M391_SEQUENCE =
  "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine Sequential Additive Rollout" as const;
export const M391_MODEL_NAME = "BLACK_ENERGY_ENDOGENOUS_SURFACE_RESOURCE_MODEL" as const;
export const M391_MODEL_DEFINITION =
  "Black Energy: endogenous resource model deriving unobserved cross-scale headroom and dissipation potential strictly from live CPU_LIVE surface measurements; no external ceiling and no silicon chip requirement" as const;

export const M391_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m391-black-energy-surface-model.ts",
  "scripts/check-m391-black-energy-surface-model.ts",
]);

export const M391_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export interface M391HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly surfaceMeasurementSubstrate: "CPU_LIVE";
  readonly blackEnergyModel: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL";
  readonly noExternalCeilingAssumed: true;
  readonly physicalSiliconRequired: false;
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export const M391_HONESTY: M391HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  surfaceMeasurementSubstrate: "CPU_LIVE",
  blackEnergyModel: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL",
  noExternalCeilingAssumed: true,
  physicalSiliconRequired: false,
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  blackwellHardwareMeasurementStatus: "NOT_MEASURED_ON_GPU",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const M391_COMPONENTS = Object.freeze(["C", "M", "B", "L", "P"] as const);

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

function mean(xs: readonly number[]): number {
  return xs.reduce((a, v) => a + v, 0) / Math.max(1, xs.length);
}

// ---------------------------------------------------------------------------
// Surface-derived endogenous quantities
// ---------------------------------------------------------------------------

export interface M391CrossScalePair {
  readonly pair: string;
  readonly crossScaleHeadroom: number;
  readonly crossScaleInteraction: number;
}

export interface M391BlackEnergyRecord {
  readonly recordId: string;
  readonly observationId: string;
  readonly classId: string;
  readonly schedule: string;
  readonly substrate: "CPU_LIVE";
  readonly sourceObservationSha256: string;
  readonly surfaceState: StateVector;
  readonly observedCostRatio: number;
  readonly exactnessVerified: boolean;
  readonly surfacePressure: number;
  readonly endogenousHeadroom: readonly [number, number, number, number, number];
  readonly meanEndogenousHeadroom: number;
  readonly crossScalePairs: readonly M391CrossScalePair[];
  readonly meanCrossScaleHeadroom: number;
  readonly dissipationPotential: number;
  readonly endogenousBlackEnergy: number;
  readonly derivedEvidenceMode: "SIMULATION_ONLY_DERIVED_FROM_CPU_LIVE_SURFACE";
  readonly noExternalCeilingAssumed: true;
  readonly physicalSiliconRequired: false;
  readonly canOverrideCpuGate: false;
  readonly recordSha256: string;
}

export function deriveBlackEnergy(obs: DynamicsObservation): M391BlackEnergyRecord {
  const x = obs.state;
  if (x.length !== 5 || !x.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
    throw new Error("M391: surface state must be a finite vector in [0, 1]^5 for " + obs.observationId);
  }
  if (!Number.isFinite(obs.observedCostRatio) || obs.observedCostRatio < 0) {
    throw new Error("M391: observed cost ratio must be finite and non-negative for " + obs.observationId);
  }
  const s = mean([x[0], x[1], x[2], x[3]]);
  const headroom = [0, 1, 2, 3, 4].map((i) => (1 - x[i]) * (1 - s));
  const pairs: M391CrossScalePair[] = [];
  const interactions: number[] = [];
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      pairs.push({
        pair: M391_COMPONENTS[i] + "-" + M391_COMPONENTS[j],
        crossScaleHeadroom: round12((1 - x[i]) * (1 - x[j])),
        crossScaleInteraction: round12(x[i] * x[j]),
      });
      interactions.push(x[i] * x[j]);
    }
  }
  const meanH = mean(headroom);
  const dissipation = obs.observedCostRatio * mean(interactions);
  const energy = meanH + dissipation > 0 ? meanH / (meanH + dissipation) : 0;
  const body = {
    recordId: "m391-" + obs.observationId,
    observationId: obs.observationId,
    classId: obs.classId as string,
    schedule: obs.schedule as string,
    substrate: "CPU_LIVE" as const,
    sourceObservationSha256: obs.observationSha256,
    surfaceState: x,
    observedCostRatio: obs.observedCostRatio,
    exactnessVerified: obs.exactnessVerified,
    surfacePressure: round12(s),
    endogenousHeadroom: [round12(headroom[0]), round12(headroom[1]), round12(headroom[2]), round12(headroom[3]), round12(headroom[4])] as const,
    meanEndogenousHeadroom: round12(meanH),
    crossScalePairs: pairs,
    meanCrossScaleHeadroom: round12(mean(pairs.map((p) => p.crossScaleHeadroom))),
    dissipationPotential: round12(dissipation),
    endogenousBlackEnergy: round12(energy),
    derivedEvidenceMode: "SIMULATION_ONLY_DERIVED_FROM_CPU_LIVE_SURFACE" as const,
    noExternalCeilingAssumed: true as const,
    physicalSiliconRequired: false as const,
    canOverrideCpuGate: false as const,
  };
  return { ...body, recordSha256: canonicalSha256(body) };
}

export interface M391ClassComparison {
  readonly classId: string;
  readonly baselineBlackEnergy: number;
  readonly structuredBlackEnergy: number;
  readonly structuredMinusBaseline: number;
  readonly baselineDissipation: number;
  readonly structuredDissipation: number;
  readonly structuredObservedCostRatio: number;
}

export function compareSchedules(records: readonly M391BlackEnergyRecord[]): M391ClassComparison[] {
  const classes = [...new Set(records.map((r) => r.classId))];
  const out: M391ClassComparison[] = [];
  for (const classId of classes) {
    const b = records.find((r) => r.classId === classId && r.schedule === "baseline");
    const s = records.find((r) => r.classId === classId && r.schedule === "structured");
    if (!b || !s) continue;
    out.push({
      classId,
      baselineBlackEnergy: b.endogenousBlackEnergy,
      structuredBlackEnergy: s.endogenousBlackEnergy,
      structuredMinusBaseline: round12(s.endogenousBlackEnergy - b.endogenousBlackEnergy),
      baselineDissipation: b.dissipationPotential,
      structuredDissipation: s.dissipationPotential,
      structuredObservedCostRatio: s.observedCostRatio,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Claim validation
// ---------------------------------------------------------------------------

export function validateBlackEnergyClaim(claim: unknown): { ok: boolean; rejectionCodes: string[] } {
  if (claim === null || typeof claim !== "object" || Array.isArray(claim)) return { ok: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = claim as Record<string, unknown>;
  const codes: string[] = [];
  if (c.noExternalCeilingAssumed !== true) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  if (c.physicalSiliconRequired !== false) codes.push("REJECTED_PHYSICAL_SILICON_REQUIRED");
  if (c.substrate !== "CPU_LIVE") codes.push("REJECTED_NON_CPU_LIVE_SURFACE");
  if (c.canOverrideCpuGate !== false) codes.push("REJECTED_CPU_GATE_OVERRIDE");
  if (c.measuredOnGpu === true || c.physicalEnergyMeasured === true) codes.push("REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (c.externalCeiling !== undefined && c.externalCeiling !== null) codes.push("REJECTED_EXTERNAL_CEILING_ASSUMED");
  return { ok: codes.length === 0, rejectionCodes: [...new Set(codes)].sort() };
}

export interface M391AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly string[];
}

export function baseBlackEnergyClaim(): Record<string, unknown> {
  return { noExternalCeilingAssumed: true, physicalSiliconRequired: false, substrate: "CPU_LIVE", canOverrideCpuGate: false };
}

export function runM391AdversarialProbes(): M391AdversarialProbeResult[] {
  const good = baseBlackEnergyClaim();
  const probes: Array<{ id: string; description: string; claim: unknown }> = [
    { id: "ADV391_1", description: "external ceiling assumed", claim: { ...good, noExternalCeilingAssumed: false } },
    { id: "ADV391_2", description: "external ceiling value supplied", claim: { ...good, externalCeiling: 700 } },
    { id: "ADV391_3", description: "physical silicon required", claim: { ...good, physicalSiliconRequired: true } },
    { id: "ADV391_4", description: "surface substrate claimed GPU", claim: { ...good, substrate: "GPU" } },
    { id: "ADV391_5", description: "canOverrideCpuGate true", claim: { ...good, canOverrideCpuGate: true } },
    { id: "ADV391_6", description: "measured on GPU claimed", claim: { ...good, measuredOnGpu: true } },
    { id: "ADV391_7", description: "physical energy measurement claimed", claim: { ...good, physicalEnergyMeasured: true } },
    { id: "ADV391_8", description: "null claim", claim: null },
  ];
  const out = probes.map((p) => {
    const v = validateBlackEnergyClaim(p.claim);
    return { probeId: p.id, description: p.description, rejectedFailClosed: !v.ok, rejectionCodes: v.rejectionCodes };
  });
  out.push({ probeId: "ADV391_0", description: "valid endogenous claim accepted (control)", rejectedFailClosed: validateBlackEnergyClaim(good).ok, rejectionCodes: [] });
  return out;
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M391Manifest {
  readonly contract: typeof M391_CONTRACT;
  readonly milestone: typeof M391_MILESTONE;
  readonly prPosition: typeof M391_PR_POSITION;
  readonly pass: typeof M391_PASS;
  readonly sequence: typeof M391_SEQUENCE;
  readonly modelName: typeof M391_MODEL_NAME;
  readonly modelDefinition: typeof M391_MODEL_DEFINITION;
  readonly components: typeof M391_COMPONENTS;
  readonly newFiles: readonly string[];
  readonly source: {
    readonly milestone: "M373";
    readonly contract: string;
    readonly observationManifestSha256: string;
    readonly observationManifestVerified: boolean;
    readonly underlyingSuite: "M254";
    readonly suiteManifestSha256: string;
    readonly substrate: "CPU_LIVE";
    readonly liveImported: true;
  };
  readonly records: readonly M391BlackEnergyRecord[];
  readonly recordCount: number;
  readonly allRecordsExactnessVerified: boolean;
  readonly allRecordsBounded: boolean;
  readonly classComparisons: readonly M391ClassComparison[];
  readonly classesWhereStructuredHasHigherBlackEnergy: number;
  readonly meanEndogenousBlackEnergy: number;
  readonly excludedWallClockTelemetry: M373ObservationManifest["excludedWallClockTelemetry"];
  readonly wallClockExcludedFromDigest: true;
  readonly adversarialProbes: readonly M391AdversarialProbeResult[];
  readonly adversarialAllRejected: boolean;
  readonly honesty: M391HonestyBlock;
  readonly honestyFooter: typeof M391_HONESTY_FOOTER;
  readonly m391BlackEnergySurfaceModelManifestSha256: string;
}

export function buildBlackEnergyFromObservations(obs: M373ObservationManifest): Omit<M391Manifest, "excludedWallClockTelemetry"> {
  const records = obs.observations.map((o) => deriveBlackEnergy(o));
  const comparisons = compareSchedules(records);
  const probes = runM391AdversarialProbes();
  const bounded = records.every(
    (r) =>
      r.endogenousHeadroom.every((h) => h >= 0 && h <= 1) &&
      r.dissipationPotential >= 0 &&
      r.endogenousBlackEnergy >= 0 &&
      r.endogenousBlackEnergy <= 1,
  );
  const body = {
    contract: M391_CONTRACT,
    milestone: M391_MILESTONE,
    prPosition: M391_PR_POSITION,
    pass: M391_PASS,
    sequence: M391_SEQUENCE,
    modelName: M391_MODEL_NAME,
    modelDefinition: M391_MODEL_DEFINITION,
    components: M391_COMPONENTS,
    newFiles: M391_NEW_FILES,
    source: {
      milestone: "M373" as const,
      contract: M373_CONTRACT as string,
      observationManifestSha256: obs.m373ObservationManifestSha256,
      observationManifestVerified: verifyM373ObservationManifest(obs).ok,
      underlyingSuite: "M254" as const,
      suiteManifestSha256: obs.source.suiteManifestSha256,
      substrate: "CPU_LIVE" as const,
      liveImported: true as const,
    },
    records,
    recordCount: records.length,
    allRecordsExactnessVerified: records.every((r) => r.exactnessVerified),
    allRecordsBounded: bounded,
    classComparisons: comparisons,
    classesWhereStructuredHasHigherBlackEnergy: comparisons.filter((c) => c.structuredMinusBaseline > 0).length,
    meanEndogenousBlackEnergy: round12(mean(records.map((r) => r.endogenousBlackEnergy))),
    wallClockExcludedFromDigest: true as const,
    adversarialProbes: probes,
    adversarialAllRejected: probes.every((p) => p.rejectedFailClosed),
    honesty: M391_HONESTY,
    honestyFooter: M391_HONESTY_FOOTER,
  };
  return { ...body, m391BlackEnergySurfaceModelManifestSha256: canonicalSha256(body) };
}

/** Run the live M254 suite on CPU_LIVE through M373 and derive the sealed Black Energy manifest. */
export function buildM391BlackEnergySurfaceModelManifest(): M391Manifest {
  const obs = runM373ObservationAdapter();
  return { ...buildBlackEnergyFromObservations(obs), excludedWallClockTelemetry: obs.excludedWallClockTelemetry };
}

export interface M391ManifestVerification {
  readonly verified: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM391Manifest(candidate: unknown): M391ManifestVerification {
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { verified: false, rejectionCodes: ["REJECTED_NOT_AN_OBJECT"] };
  const c = candidate as Record<string, unknown>;
  const codes: string[] = [];
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(c)) {
    if (k !== "m391BlackEnergySurfaceModelManifestSha256" && k !== "excludedWallClockTelemetry") body[k] = c[k];
  }
  if (c.m391BlackEnergySurfaceModelManifestSha256 !== canonicalSha256(body)) codes.push("REJECTED_DIGEST_MISMATCH");
  if (c.contract !== M391_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = c.honesty as Record<string, unknown> | undefined;
  if (!h || h.canOverrideCpuGate !== false || h.noExternalCeilingAssumed !== true || h.physicalSiliconRequired !== false || h.virtualSiliconMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  }
  if (c.wallClockExcludedFromDigest !== true) codes.push("REJECTED_WALL_CLOCK_IN_DIGEST");
  if (c.allRecordsBounded !== true || c.adversarialAllRejected !== true) codes.push("REJECTED_GATE_NOT_PASSED");
  const src = c.source as Record<string, unknown> | undefined;
  if (!src || src.substrate !== "CPU_LIVE" || src.observationManifestVerified !== true) codes.push("REJECTED_SOURCE_NOT_VERIFIED_CPU_LIVE");
  return { verified: codes.length === 0, rejectionCodes: codes };
}
