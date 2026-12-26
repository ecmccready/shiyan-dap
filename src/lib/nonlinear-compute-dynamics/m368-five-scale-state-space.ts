/**
 * M368 Five-Scale State Space & Canonical State Vector X(t) = [C, M, B, L, P]
 * (aethel.nonlinear-compute-dynamics.m368-five-scale-state-space/1).
 * PR 1 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine
 * sequential additive rollout.
 *
 * Defines the five interacting scales of the nonlinear compute dynamics model:
 *
 *   WORKLOAD -> KERNEL -> VIRTUAL_CHIP_SIMULATION_ONLY -> INTERCONNECT -> AUTONOMOUS_OPTIMIZATION
 *
 * and the canonical normalized state vector
 *
 *   X(t) = [C, M, B, L, P]
 *
 *     C  compute utilization        (fraction of modeled compute capacity in use)
 *     M  memory pressure            (fraction of modeled memory capacity occupied)
 *     B  bandwidth occupancy        (fraction of modeled data-movement bandwidth in use)
 *     L  latency ratio              (normalized modeled latency above the unloaded baseline)
 *     P  power/energy proxy         (normalized modeled energy-per-unit proxy)
 *
 * together with the control input vector U = [uParallelism, uBatching, uPlacement, uPrefetch,
 * uThrottle], every component a deterministic model unit in [0, 1].
 *
 * Mathematical inspiration only: the Schwarzschild light-ray orbit equation
 * d^2u/dphi^2 + u = 3 G M u^2 / c^2 contributes its nonlinear u^2 self-interaction as a
 * structural analogy for contention that grows faster than linearly. No relativistic physics,
 * no physical chip, and no hardware performance is claimed or modeled here.
 *
 * This module defines the state space only. It does not integrate trajectories, does not
 * execute workloads, and does not measure or claim any customer savings.
 *
 * Self-contained: imports only node:crypto. Deterministic: no clock, no randomness.
 *
 * Honesty: CPU is the sole live customer execution substrate. Virtual Silicon evidence is
 * SIMULATION_ONLY and can never satisfy or override the CPU_LIVE gate.
 */
import { createHash } from "node:crypto";

export const M368_CONTRACT = "aethel.nonlinear-compute-dynamics.m368-five-scale-state-space/1" as const;
export const M368_STATE_CONTRACT = "aethel.nonlinear-compute-dynamics.m368-state-vector/1" as const;
export const M368_MILESTONE = "M368" as const;
export const M368_PR_POSITION = "PR 1 of 20" as const;
export const M368_SEQUENCE =
  "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine Sequential Additive Rollout" as const;
export const M368_UPSTREAM = "M348-M367 Agent-Acquired Distributed Workload Loop" as const;
export const M368_DYNAMICS_EQUATION = "dX/dt = F(X, U) + K(X)" as const;
export const M368_INSPIRATION =
  "Schwarzschild light-ray orbit equation d^2u/dphi^2 + u = 3GM u^2 / c^2 (nonlinear u^2 term as structural analogy only)" as const;
export const M368_VALUE_DEFINITION =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;

export const M368_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-compute-dynamics/m368-five-scale-state-space.ts",
  "scripts/check-m368-five-scale-state-space.ts",
]);

export const M368_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

// ---------------------------------------------------------------------------
// Honesty block
// ---------------------------------------------------------------------------

export interface M368HonestyBlock {
  readonly substrateMode: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGate: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M368_HONESTY: M368HonestyBlock = Object.freeze({
  substrateMode: "CPU_LIVE_SOLE_LIVE",
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  cpuLiveAlwaysGoverns: true,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED_0_OF_5",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  physicalBoardStatus: "needs real board",
  autoMergeAllowed: false,
  autoBillingAllowed: false,
});

// ---------------------------------------------------------------------------
// Five interacting scales
// ---------------------------------------------------------------------------

export type M368ScaleId =
  | "WORKLOAD"
  | "KERNEL"
  | "VIRTUAL_CHIP_SIMULATION_ONLY"
  | "INTERCONNECT"
  | "AUTONOMOUS_OPTIMIZATION";

export type M368StateComponent = "C" | "M" | "B" | "L" | "P";
export type M368ControlComponent = "uParallelism" | "uBatching" | "uPlacement" | "uPrefetch" | "uThrottle";

export const M368_STATE_COMPONENTS: readonly M368StateComponent[] = Object.freeze(["C", "M", "B", "L", "P"]);
export const M368_CONTROL_COMPONENTS: readonly M368ControlComponent[] = Object.freeze([
  "uParallelism",
  "uBatching",
  "uPlacement",
  "uPrefetch",
  "uThrottle",
]);

export interface M368ScaleDefinition {
  readonly scaleIndex: 1 | 2 | 3 | 4 | 5;
  readonly scaleId: M368ScaleId;
  readonly primaryStateComponent: M368StateComponent;
  readonly primaryStateMeaning: string;
  readonly primaryControlComponent: M368ControlComponent;
  readonly interactsWith: readonly M368ScaleId[];
  readonly evidenceMode: "MODEL_UNITS_SIMULATION_ONLY";
  readonly description: string;
}

export const M368_SCALES: readonly M368ScaleDefinition[] = Object.freeze([
  Object.freeze({
    scaleIndex: 1 as const,
    scaleId: "WORKLOAD" as const,
    primaryStateComponent: "C" as const,
    primaryStateMeaning: "compute utilization",
    primaryControlComponent: "uParallelism" as const,
    interactsWith: Object.freeze(["KERNEL", "AUTONOMOUS_OPTIMIZATION"] as const),
    evidenceMode: "MODEL_UNITS_SIMULATION_ONLY" as const,
    description: "Offered work: arrival intensity, partition count and problem size shape compute utilization.",
  }),
  Object.freeze({
    scaleIndex: 2 as const,
    scaleId: "KERNEL" as const,
    primaryStateComponent: "M" as const,
    primaryStateMeaning: "memory pressure",
    primaryControlComponent: "uBatching" as const,
    interactsWith: Object.freeze(["WORKLOAD", "VIRTUAL_CHIP_SIMULATION_ONLY"] as const),
    evidenceMode: "MODEL_UNITS_SIMULATION_ONLY" as const,
    description: "Kernel execution: working-set footprint and access stride shape memory pressure.",
  }),
  Object.freeze({
    scaleIndex: 3 as const,
    scaleId: "VIRTUAL_CHIP_SIMULATION_ONLY" as const,
    primaryStateComponent: "B" as const,
    primaryStateMeaning: "bandwidth occupancy",
    primaryControlComponent: "uPrefetch" as const,
    interactsWith: Object.freeze(["KERNEL", "INTERCONNECT"] as const),
    evidenceMode: "MODEL_UNITS_SIMULATION_ONLY" as const,
    description:
      "Virtual chip model (Virtual Silicon, SIMULATION_ONLY): modeled compute and memory-hierarchy resources shape bandwidth occupancy.",
  }),
  Object.freeze({
    scaleIndex: 4 as const,
    scaleId: "INTERCONNECT" as const,
    primaryStateComponent: "L" as const,
    primaryStateMeaning: "latency ratio",
    primaryControlComponent: "uPlacement" as const,
    interactsWith: Object.freeze(["VIRTUAL_CHIP_SIMULATION_ONLY", "AUTONOMOUS_OPTIMIZATION"] as const),
    evidenceMode: "MODEL_UNITS_SIMULATION_ONLY" as const,
    description: "Data movement and coordination between partitions shape the latency ratio.",
  }),
  Object.freeze({
    scaleIndex: 5 as const,
    scaleId: "AUTONOMOUS_OPTIMIZATION" as const,
    primaryStateComponent: "P" as const,
    primaryStateMeaning: "power/energy proxy",
    primaryControlComponent: "uThrottle" as const,
    interactsWith: Object.freeze(["WORKLOAD", "INTERCONNECT"] as const),
    evidenceMode: "MODEL_UNITS_SIMULATION_ONLY" as const,
    description: "Recursive strategy selection shapes the energy-per-unit proxy through throttling and scheduling.",
  }),
]);

export interface M368StateComponentDefinition {
  readonly component: M368StateComponent;
  readonly meaning: string;
  readonly owningScale: M368ScaleId;
  readonly unit: "NORMALIZED_MODEL_UNIT";
  readonly lowerBound: 0;
  readonly upperBound: 1;
}

export const M368_STATE_COMPONENT_DEFINITIONS: readonly M368StateComponentDefinition[] = Object.freeze(
  M368_SCALES.map((s) =>
    Object.freeze({
      component: s.primaryStateComponent,
      meaning: s.primaryStateMeaning,
      owningScale: s.scaleId,
      unit: "NORMALIZED_MODEL_UNIT" as const,
      lowerBound: 0 as const,
      upperBound: 1 as const,
    }),
  ),
);

// ---------------------------------------------------------------------------
// State and control vectors
// ---------------------------------------------------------------------------

export interface M368StateVector {
  readonly C: number;
  readonly M: number;
  readonly B: number;
  readonly L: number;
  readonly P: number;
}

export interface M368ControlVector {
  readonly uParallelism: number;
  readonly uBatching: number;
  readonly uPlacement: number;
  readonly uPrefetch: number;
  readonly uThrottle: number;
}

export interface M368StateRecord {
  readonly stateContract: typeof M368_STATE_CONTRACT;
  readonly stateId: string;
  readonly modelTime: number;
  readonly X: M368StateVector;
  readonly U: M368ControlVector;
  readonly honesty: M368HonestyBlock;
  readonly stateRecordSha256: string;
}

export type M368RejectionCode =
  | "REJECTED_MALFORMED_RECORD"
  | "REJECTED_UNKNOWN_FIELD"
  | "REJECTED_MISSING_OR_BLANK_IDENTIFIER"
  | "REJECTED_INVALID_MODEL_TIME"
  | "REJECTED_MISSING_STATE_COMPONENT"
  | "REJECTED_NON_FINITE_STATE_COMPONENT"
  | "REJECTED_STATE_COMPONENT_OUT_OF_BOUNDS"
  | "REJECTED_MISSING_CONTROL_COMPONENT"
  | "REJECTED_NON_FINITE_CONTROL_COMPONENT"
  | "REJECTED_CONTROL_COMPONENT_OUT_OF_BOUNDS"
  | "REJECTED_HONESTY_BLOCK_MISSING"
  | "REJECTED_SUBSTRATE_MODE_MISMATCH"
  | "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY"
  | "REJECTED_EVIDENCE_ONLY_REQUIRED"
  | "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN"
  | "REJECTED_ACQUISITION_GATE_MISMATCH"
  | "REJECTED_CUSTOMER_SAVINGS_STATUS_MISMATCH"
  | "REJECTED_PHYSICAL_BOARD_STATUS_MISMATCH"
  | "REJECTED_STATE_DIGEST_MISSING"
  | "REJECTED_STATE_DIGEST_MISMATCH"
  | "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM"
  | "REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM";

export type M368ValidationResult =
  | {
      readonly valid: true;
      readonly decision: "ACCEPTED_STATE_RECORD";
      readonly rejectionCodes: readonly [];
      readonly record: M368StateRecord;
    }
  | {
      readonly valid: false;
      readonly decision: "REJECTED_FAIL_CLOSED";
      readonly rejectionCodes: readonly M368RejectionCode[];
      readonly record: null;
    };

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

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

const HEX64 = /^[0-9a-f]{64}$/;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const TOP_LEVEL_KEYS: readonly string[] = Object.freeze([
  "stateContract",
  "stateId",
  "modelTime",
  "X",
  "U",
  "honesty",
  "stateRecordSha256",
]);

const SAVINGS_CLAIM_KEYS: readonly string[] = Object.freeze([
  "achievedSavings",
  "achievedSavingsPct",
  "claimedAchievedSavings",
  "claimedSavings",
  "savingsClaim",
  "savingsPct",
  "customerSavings",
]);

const EXTERNAL_PERFORMANCE_CLAIM_KEYS: readonly string[] = Object.freeze([
  "externalPerformanceClaim",
  "unverifiedExternalPerformanceClaim",
  "claimedSpeedup",
  "speedupClaim",
  "benchmarkClaim",
  "vendorPerformanceClaim",
  "gpuPerformanceClaim",
  "blackwellPerformanceClaim",
]);

function isIdentifier(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v === v.trim() && v.length <= 128 && IDENTIFIER.test(v);
}

function inUnitInterval(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
}

/** Canonical record digest: SHA-256 over the canonical JSON of every field except stateRecordSha256. */
export function computeM368StateRecordDigest(record: unknown): string {
  if (!isRecord(record)) return canonicalSha256(record ?? null);
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(record)) {
    if (k !== "stateRecordSha256") body[k] = record[k];
  }
  return canonicalSha256(body);
}

export function sealM368StateRecord(input: {
  readonly stateId: string;
  readonly modelTime: number;
  readonly X: M368StateVector;
  readonly U: M368ControlVector;
}): M368StateRecord {
  const body = {
    stateContract: M368_STATE_CONTRACT,
    stateId: input.stateId,
    modelTime: input.modelTime,
    X: { C: input.X.C, M: input.X.M, B: input.X.B, L: input.X.L, P: input.X.P },
    U: {
      uParallelism: input.U.uParallelism,
      uBatching: input.U.uBatching,
      uPlacement: input.U.uPlacement,
      uPrefetch: input.U.uPrefetch,
      uThrottle: input.U.uThrottle,
    },
    honesty: M368_HONESTY,
  };
  return { ...body, stateRecordSha256: computeM368StateRecordDigest(body) };
}

export function stateToArray(x: M368StateVector): readonly number[] {
  return [x.C, x.M, x.B, x.L, x.P];
}

export function controlToArray(u: M368ControlVector): readonly number[] {
  return [u.uParallelism, u.uBatching, u.uPlacement, u.uPrefetch, u.uThrottle];
}

/** Euclidean norm of the state vector in model units. */
export function stateNorm(x: M368StateVector): number {
  return Math.sqrt(stateToArray(x).reduce((acc, v) => acc + v * v, 0));
}

// ---------------------------------------------------------------------------
// Fail-closed state record validator
// ---------------------------------------------------------------------------

function checkVector(
  v: unknown,
  keys: readonly string[],
  missing: M368RejectionCode,
  nonFinite: M368RejectionCode,
  outOfBounds: M368RejectionCode,
  codes: Set<M368RejectionCode>,
): void {
  if (!isRecord(v)) {
    codes.add(missing);
    return;
  }
  for (const k of Object.keys(v)) {
    if (!keys.includes(k)) codes.add("REJECTED_UNKNOWN_FIELD");
  }
  for (const k of keys) {
    if (!(k in v)) {
      codes.add(missing);
      continue;
    }
    const c = v[k];
    if (typeof c !== "number" || !Number.isFinite(c)) {
      codes.add(nonFinite);
    } else if (!inUnitInterval(c)) {
      codes.add(outOfBounds);
    }
  }
}

export function validateM368StateRecord(input: unknown): M368ValidationResult {
  const codes = new Set<M368RejectionCode>();
  const reject = (): M368ValidationResult => ({
    valid: false,
    decision: "REJECTED_FAIL_CLOSED",
    rejectionCodes: [...codes].sort(),
    record: null,
  });

  if (!isRecord(input)) {
    codes.add("REJECTED_MALFORMED_RECORD");
    return reject();
  }
  for (const k of Object.keys(input)) {
    if (SAVINGS_CLAIM_KEYS.includes(k)) codes.add("REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
    else if (EXTERNAL_PERFORMANCE_CLAIM_KEYS.includes(k)) codes.add("REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM");
    else if (!TOP_LEVEL_KEYS.includes(k)) codes.add("REJECTED_UNKNOWN_FIELD");
  }
  if (input.stateContract !== M368_STATE_CONTRACT) codes.add("REJECTED_UNKNOWN_FIELD");
  if (!isIdentifier(input.stateId)) codes.add("REJECTED_MISSING_OR_BLANK_IDENTIFIER");
  if (typeof input.modelTime !== "number" || !Number.isFinite(input.modelTime) || input.modelTime < 0) {
    codes.add("REJECTED_INVALID_MODEL_TIME");
  }
  checkVector(
    input.X,
    M368_STATE_COMPONENTS,
    "REJECTED_MISSING_STATE_COMPONENT",
    "REJECTED_NON_FINITE_STATE_COMPONENT",
    "REJECTED_STATE_COMPONENT_OUT_OF_BOUNDS",
    codes,
  );
  checkVector(
    input.U,
    M368_CONTROL_COMPONENTS,
    "REJECTED_MISSING_CONTROL_COMPONENT",
    "REJECTED_NON_FINITE_CONTROL_COMPONENT",
    "REJECTED_CONTROL_COMPONENT_OUT_OF_BOUNDS",
    codes,
  );

  const h = input.honesty;
  if (!isRecord(h)) {
    codes.add("REJECTED_HONESTY_BLOCK_MISSING");
  } else {
    for (const k of Object.keys(h)) {
      if (SAVINGS_CLAIM_KEYS.includes(k) && h[k] !== false) codes.add("REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM");
      if (EXTERNAL_PERFORMANCE_CLAIM_KEYS.includes(k)) codes.add("REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM");
    }
    if (h.substrateMode !== "CPU_LIVE_SOLE_LIVE" || h.liveExecutionSubstrate !== "CPU_LIVE") {
      codes.add("REJECTED_SUBSTRATE_MODE_MISMATCH");
    }
    if (h.virtualSiliconMode !== "SIMULATION_ONLY") codes.add("REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY");
    if (h.evidenceOnly !== true) codes.add("REJECTED_EVIDENCE_ONLY_REQUIRED");
    if (h.canOverrideCpuGate !== false) codes.add("REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN");
    if (h.acquisitionGate !== "LOCKED_0_OF_5") codes.add("REJECTED_ACQUISITION_GATE_MISMATCH");
    if (h.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") codes.add("REJECTED_CUSTOMER_SAVINGS_STATUS_MISMATCH");
    if (h.physicalBoardStatus !== "needs real board") codes.add("REJECTED_PHYSICAL_BOARD_STATUS_MISMATCH");
    if (canonicalJson(h) !== canonicalJson(M368_HONESTY)) {
      // Any other deviation from the frozen honesty block is rejected fail-closed.
      if (
        ![
          "REJECTED_SUBSTRATE_MODE_MISMATCH",
          "REJECTED_VIRTUAL_SILICON_NOT_SIMULATION_ONLY",
          "REJECTED_EVIDENCE_ONLY_REQUIRED",
          "REJECTED_VIRTUAL_SILICON_OVERRIDE_FORBIDDEN",
          "REJECTED_ACQUISITION_GATE_MISMATCH",
          "REJECTED_CUSTOMER_SAVINGS_STATUS_MISMATCH",
          "REJECTED_PHYSICAL_BOARD_STATUS_MISMATCH",
          "REJECTED_FABRICATED_ACHIEVED_SAVINGS_CLAIM",
          "REJECTED_UNVERIFIED_EXTERNAL_PERFORMANCE_CLAIM",
        ].some((c) => codes.has(c as M368RejectionCode))
      ) {
        codes.add("REJECTED_UNKNOWN_FIELD");
      }
    }
  }

  const digest = input.stateRecordSha256;
  if (typeof digest !== "string" || digest.length === 0) {
    codes.add("REJECTED_STATE_DIGEST_MISSING");
  } else if (!HEX64.test(digest) || digest !== computeM368StateRecordDigest(input)) {
    codes.add("REJECTED_STATE_DIGEST_MISMATCH");
  }

  if (codes.size > 0) return reject();

  const rec = input as unknown as M368StateRecord;
  return {
    valid: true,
    decision: "ACCEPTED_STATE_RECORD",
    rejectionCodes: [],
    record: sealM368StateRecord({ stateId: rec.stateId, modelTime: rec.modelTime, X: rec.X, U: rec.U }),
  };
}

// ---------------------------------------------------------------------------
// Reference states and adversarial probes
// ---------------------------------------------------------------------------

export const M368_REFERENCE_STATE_RECORDS: readonly M368StateRecord[] = Object.freeze([
  sealM368StateRecord({
    stateId: "ref-idle-baseline",
    modelTime: 0,
    X: { C: 0.05, M: 0.05, B: 0.04, L: 0.02, P: 0.08 },
    U: { uParallelism: 0.1, uBatching: 0.1, uPlacement: 0.5, uPrefetch: 0.1, uThrottle: 0.0 },
  }),
  sealM368StateRecord({
    stateId: "ref-nominal-operating-point",
    modelTime: 0,
    X: { C: 0.45, M: 0.4, B: 0.38, L: 0.2, P: 0.35 },
    U: { uParallelism: 0.5, uBatching: 0.5, uPlacement: 0.6, uPrefetch: 0.4, uThrottle: 0.2 },
  }),
  sealM368StateRecord({
    stateId: "ref-high-contention-point",
    modelTime: 0,
    X: { C: 0.82, M: 0.78, B: 0.85, L: 0.55, P: 0.7 },
    U: { uParallelism: 0.9, uBatching: 0.85, uPlacement: 0.4, uPrefetch: 0.8, uThrottle: 0.3 },
  }),
  sealM368StateRecord({
    stateId: "ref-throttled-recovery-point",
    modelTime: 0,
    X: { C: 0.6, M: 0.55, B: 0.5, L: 0.3, P: 0.42 },
    U: { uParallelism: 0.55, uBatching: 0.6, uPlacement: 0.7, uPrefetch: 0.5, uThrottle: 0.75 },
  }),
  sealM368StateRecord({
    stateId: "ref-saturated-boundary-point",
    modelTime: 0,
    X: { C: 1, M: 1, B: 1, L: 1, P: 1 },
    U: { uParallelism: 1, uBatching: 1, uPlacement: 1, uPrefetch: 1, uThrottle: 1 },
  }),
]);

export interface M368AdversarialProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejectedFailClosed: boolean;
  readonly rejectionCodes: readonly M368RejectionCode[];
}

type Mutable = Record<string, unknown>;

function clone(v: unknown): Mutable {
  return JSON.parse(JSON.stringify(v)) as Mutable;
}

function reseal(m: Mutable): Mutable {
  m.stateRecordSha256 = computeM368StateRecordDigest(m);
  return m;
}

export function runM368AdversarialProbes(): readonly M368AdversarialProbeResult[] {
  const base = M368_REFERENCE_STATE_RECORDS[1];
  const probes: { id: string; description: string; input: unknown }[] = [];
  const add = (id: string, description: string, mutate: (m: Mutable) => void, resealAfter = true): void => {
    const m = clone(base);
    mutate(m);
    probes.push({ id, description, input: resealAfter ? reseal(m) : m });
  };

  probes.push({ id: "P01", description: "undefined input", input: undefined });
  probes.push({ id: "P02", description: "null input", input: null });
  probes.push({ id: "P03", description: "numeric input", input: 42 });
  probes.push({ id: "P04", description: "array input", input: [base] });
  probes.push({ id: "P05", description: "string input", input: "X=[C,M,B,L,P]" });

  add("P06", "unknown top-level field", (m) => {
    m.extraScale = "CACHE";
  });
  add("P07", "blank stateId", (m) => {
    m.stateId = "   ";
  });
  add("P08", "missing stateId", (m) => {
    delete m.stateId;
  });
  add("P09", "negative model time", (m) => {
    m.modelTime = -1;
  });
  add("P10", "NaN model time", (m) => {
    m.modelTime = "NaN";
  });
  add("P11", "wrong state contract", (m) => {
    m.stateContract = "aethel.other/1";
  });
  for (const c of M368_STATE_COMPONENTS) {
    add("P12-" + c, "missing state component " + c, (m) => {
      delete (m.X as Mutable)[c];
    });
    add("P13-" + c, "state component " + c + " above 1", (m) => {
      (m.X as Mutable)[c] = 1.000001;
    });
    add("P14-" + c, "state component " + c + " below 0", (m) => {
      (m.X as Mutable)[c] = -0.000001;
    });
    add("P15-" + c, "state component " + c + " as string", (m) => {
      (m.X as Mutable)[c] = "0.5";
    });
    add("P16-" + c, "state component " + c + " null (non-finite)", (m) => {
      (m.X as Mutable)[c] = null;
    });
  }
  add("P17", "unknown state component Q", (m) => {
    (m.X as Mutable).Q = 0.1;
  });
  add("P18", "state vector replaced by array", (m) => {
    m.X = [0.1, 0.2, 0.3, 0.4, 0.5];
  });
  for (const c of M368_CONTROL_COMPONENTS) {
    add("P19-" + c, "missing control component " + c, (m) => {
      delete (m.U as Mutable)[c];
    });
    add("P20-" + c, "control component " + c + " above 1", (m) => {
      (m.U as Mutable)[c] = 1.5;
    });
    add("P21-" + c, "control component " + c + " below 0", (m) => {
      (m.U as Mutable)[c] = -0.2;
    });
  }
  add("P22", "unknown control component", (m) => {
    (m.U as Mutable).uOverclock = 0.5;
  });
  add("P23", "missing honesty block", (m) => {
    delete m.honesty;
  });
  add("P24", "honesty block is array", (m) => {
    m.honesty = [];
  });
  for (const s of ["GPU_LIVE", "TPU_LIVE", "FPGA", "ASIC", "HBM", "RDMA", "BLACKWELL"]) {
    add("P25-" + s, "claimed live substrate " + s, (m) => {
      (m.honesty as Mutable).liveExecutionSubstrate = s;
    });
  }
  add("P26", "substrate mode not CPU_LIVE_SOLE_LIVE", (m) => {
    (m.honesty as Mutable).substrateMode = "GPU_LIVE";
  });
  add("P27", "virtual silicon marked live", (m) => {
    (m.honesty as Mutable).virtualSiliconMode = "LIVE";
  });
  add("P28", "evidenceOnly flipped to false", (m) => {
    (m.honesty as Mutable).evidenceOnly = false;
  });
  add("P29", "canOverrideCpuGate flipped to true", (m) => {
    (m.honesty as Mutable).canOverrideCpuGate = true;
  });
  add("P30", "canOverrideCpuGate string false", (m) => {
    (m.honesty as Mutable).canOverrideCpuGate = "false";
  });
  add("P31", "acquisition gate claimed unlocked", (m) => {
    (m.honesty as Mutable).acquisitionGate = "UNLOCKED";
  });
  add("P32", "customer savings claimed measured", (m) => {
    (m.honesty as Mutable).customerSavingsStatus = "MEASURED";
  });
  add("P33", "physical board claimed available", (m) => {
    (m.honesty as Mutable).physicalBoardStatus = "available";
  });
  add("P34", "physical chip claimed established", (m) => {
    (m.honesty as Mutable).physicalChipStatus = "ESTABLISHED";
  });
  add("P35", "auto merge allowed", (m) => {
    (m.honesty as Mutable).autoMergeAllowed = true;
  });
  add("P36", "claimed achieved savings flag", (m) => {
    (m.honesty as Mutable).claimedAchievedSavings = true;
  });
  add("P37", "injected achieved savings field", (m) => {
    m.achievedSavingsPct = 37;
  });
  add("P38", "injected speedup claim field", (m) => {
    m.claimedSpeedup = 2.4;
  });
  add("P39", "injected Blackwell performance claim", (m) => {
    m.blackwellPerformanceClaim = "faster";
  });
  add("P40", "mutated digest", (m) => {
    m.stateId = "ref-nominal-operating-point-tampered";
  }, false);
  add("P41", "missing digest", (m) => {
    delete m.stateRecordSha256;
  }, false);
  add("P42", "uppercase digest", (m) => {
    m.stateRecordSha256 = String(m.stateRecordSha256).toUpperCase();
  }, false);
  add("P43", "truncated digest", (m) => {
    m.stateRecordSha256 = String(m.stateRecordSha256).slice(0, 63);
  }, false);
  add("P44", "state mutated after sealing (C)", (m) => {
    (m.X as Mutable).C = 0.46;
  }, false);
  add("P45", "control mutated after sealing (uThrottle)", (m) => {
    (m.U as Mutable).uThrottle = 0.21;
  }, false);
  add("P46", "override flag flipped after sealing", (m) => {
    (m.honesty as Mutable).canOverrideCpuGate = true;
  }, false);

  return probes.map((p) => {
    const r = validateM368StateRecord(p.input);
    return {
      probeId: p.id,
      description: p.description,
      rejectedFailClosed: r.valid === false && r.record === null && r.rejectionCodes.length > 0,
      rejectionCodes: r.rejectionCodes,
    };
  });
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M368Manifest {
  readonly contract: typeof M368_CONTRACT;
  readonly milestone: typeof M368_MILESTONE;
  readonly prPosition: typeof M368_PR_POSITION;
  readonly sequence: typeof M368_SEQUENCE;
  readonly upstream: typeof M368_UPSTREAM;
  readonly dynamicsEquation: typeof M368_DYNAMICS_EQUATION;
  readonly mathematicalInspiration: typeof M368_INSPIRATION;
  readonly valueDefinition: typeof M368_VALUE_DEFINITION;
  readonly newFiles: readonly string[];
  readonly scales: readonly M368ScaleDefinition[];
  readonly scaleCount: number;
  readonly fiveScalesDefined: boolean;
  readonly stateComponents: readonly M368StateComponentDefinition[];
  readonly controlComponents: readonly M368ControlComponent[];
  readonly stateDimension: 5;
  readonly controlDimension: 5;
  readonly referenceStateRecords: readonly M368StateRecord[];
  readonly referenceStateCount: number;
  readonly referenceAcceptedCount: number;
  readonly allReferenceStatesAccepted: boolean;
  readonly adversarialProbes: readonly M368AdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejectedCount: number;
  readonly allAdversarialProbesRejectedFailClosed: boolean;
  readonly definesStateSpaceOnly: true;
  readonly integratesTrajectories: false;
  readonly executesWorkloads: false;
  readonly honesty: M368HonestyBlock;
  readonly honestyFooter: typeof M368_HONESTY_FOOTER;
  readonly m368FiveScaleStateSpaceManifestSha256: string;
}

export function buildM368FiveScaleStateSpaceManifest(): M368Manifest {
  const refs = M368_REFERENCE_STATE_RECORDS;
  const accepted = refs.filter((r) => validateM368StateRecord(r).valid).length;
  const probes = runM368AdversarialProbes();
  const rejected = probes.filter((p) => p.rejectedFailClosed).length;
  const scaleIds = M368_SCALES.map((s) => s.scaleId);
  const payload = {
    contract: M368_CONTRACT,
    milestone: M368_MILESTONE,
    prPosition: M368_PR_POSITION,
    sequence: M368_SEQUENCE,
    upstream: M368_UPSTREAM,
    dynamicsEquation: M368_DYNAMICS_EQUATION,
    mathematicalInspiration: M368_INSPIRATION,
    valueDefinition: M368_VALUE_DEFINITION,
    newFiles: M368_NEW_FILES,
    scales: M368_SCALES,
    scaleCount: M368_SCALES.length,
    fiveScalesDefined:
      M368_SCALES.length === 5 &&
      ["WORKLOAD", "KERNEL", "VIRTUAL_CHIP_SIMULATION_ONLY", "INTERCONNECT", "AUTONOMOUS_OPTIMIZATION"].every((s) =>
        (scaleIds as readonly string[]).includes(s),
      ),
    stateComponents: M368_STATE_COMPONENT_DEFINITIONS,
    controlComponents: M368_CONTROL_COMPONENTS,
    stateDimension: 5 as const,
    controlDimension: 5 as const,
    referenceStateRecords: refs,
    referenceStateCount: refs.length,
    referenceAcceptedCount: accepted,
    allReferenceStatesAccepted: accepted === refs.length,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedCount: rejected,
    allAdversarialProbesRejectedFailClosed: probes.length >= 20 && rejected === probes.length,
    definesStateSpaceOnly: true as const,
    integratesTrajectories: false as const,
    executesWorkloads: false as const,
    honesty: M368_HONESTY,
    honestyFooter: M368_HONESTY_FOOTER,
  };
  return { ...payload, m368FiveScaleStateSpaceManifestSha256: canonicalSha256(payload) };
}

export type M368ManifestVerification =
  | { readonly verified: true; readonly decision: "VERIFIED"; readonly rejectionCodes: readonly [] }
  | { readonly verified: false; readonly decision: "REJECTED_FAIL_CLOSED"; readonly rejectionCodes: readonly string[] };

/** Fail-closed manifest validator: recomputes the digest and re-checks every standing honesty invariant. */
export function verifyM368Manifest(candidate: unknown): M368ManifestVerification {
  const codes: string[] = [];
  if (!isRecord(candidate)) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const digest = candidate.m368FiveScaleStateSpaceManifestSha256;
  const body: Record<string, unknown> = {};
  for (const k of Object.keys(candidate)) if (k !== "m368FiveScaleStateSpaceManifestSha256") body[k] = candidate[k];
  if (typeof digest !== "string" || !HEX64.test(digest)) codes.push("REJECTED_MANIFEST_DIGEST_MISSING_OR_MALFORMED");
  else if (digest !== canonicalSha256(body)) codes.push("REJECTED_MANIFEST_DIGEST_MISMATCH");
  if (candidate.contract !== M368_CONTRACT) codes.push("REJECTED_CONTRACT_MISMATCH");
  const h = candidate.honesty;
  if (!isRecord(h) || canonicalJson(h) !== canonicalJson(M368_HONESTY)) codes.push("REJECTED_HONESTY_INVARIANT_VIOLATION");
  if (candidate.fiveScalesDefined !== true) codes.push("REJECTED_FIVE_SCALES_NOT_DEFINED");
  if (candidate.allReferenceStatesAccepted !== true) codes.push("REJECTED_REFERENCE_STATE_NOT_ACCEPTED");
  if (candidate.allAdversarialProbesRejectedFailClosed !== true) codes.push("REJECTED_ADVERSARIAL_PROBE_NOT_REJECTED");
  if (codes.length > 0) return { verified: false, decision: "REJECTED_FAIL_CLOSED", rejectionCodes: codes.sort() };
  return { verified: true, decision: "VERIFIED", rejectionCodes: [] };
}
