/**
 * ACV-2.7-SCP executable contract (a priori).
 *
 * Gates are fixed before a run (owner turn t175u). The preregistration is docs/acv/acv-2-7-scp-prereg.md.
 * The executable is scp4d_hybrid_ff (v0.1.30, PERCENT 8, HOLD 1) in Icarus Verilog software simulation,
 * driven by scripts/acv-2-7-scp-drive.ts through hw/scp4d/tb/scp4d_acv27_scp_tb.v.
 *
 * Boundaries:
 * - Pure and self-contained. It imports nothing, so it is unwired from Level 4 (src/lib/level4/**) and from app routes.
 * - It does not read or import the sealed ACV-2.7 residual (commit 20f9a8ea).
 * - It fabricates no measurement. A null measurement is NOT_MEASURED and can never PASS.
 * - Hardware: CPU live; GPU/TPU NOT_AVAILABLE; Virtual Silicon software simulation only; 4D-SCP STUB (power needs a real board);
 *   physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5).
 */

export const ACV_SCP_ID = "ACV-2.7-SCP" as const;
export const ACV_SCP_ENGINE_ID = "scp4d_hybrid_ff" as const;

export type GateId = "C1" | "C2" | "E3" | "P4" | "hybridIntegrity";
export type GateStatus = "PASS" | "FAIL" | "NOT_MEASURED";

/** A priori thresholds (t175u). Changing these after a run exists invalidates the run. */
export const GATES = {
  C1: { minEarlyStops: 1 },
  C2: { maxWorstFamilyRegret: 0.1 },
  E3: { minFamiliesPositive: 7, totalFamilies: 10 },
  P4: {
    maxForbiddenPathMutations: 0,
    maxTscErrors: 0,
    maxEslintErrors: 0,
    maxWordingHits: 0,
  },
  hybridIntegrity: {
    engineId: ACV_SCP_ENGINE_ID,
    fan: 4,
    percent: 8,
    hold: 1,
    minHybridRuns: 1,
    minTokensCompared: 1,
    maxBitMismatches: 0,
    maxLevel4Imports: 0,
  },
} as const;

export interface HardwareStatus {
  cpu: "live";
  gpu: "NOT_AVAILABLE";
  tpu: "NOT_AVAILABLE";
  virtualSilicon: "software simulation only";
  scp4d: "STUB";
  scp4dPower: "needs real board";
  physicalChip: "NOT_ESTABLISHED";
  acquisitionGate: "LOCKED (0 of 5)";
}

export const HARDWARE_STATUS: HardwareStatus = {
  cpu: "live",
  gpu: "NOT_AVAILABLE",
  tpu: "NOT_AVAILABLE",
  virtualSilicon: "software simulation only",
  scp4d: "STUB",
  scp4dPower: "needs real board",
  physicalChip: "NOT_ESTABLISHED",
  acquisitionGate: "LOCKED (0 of 5)",
};

/** A measurement is a value, or null when it has not been measured. */
export type Measured<T> = T | null;

export interface C1Measurements {
  /** Hybrid frames run on the K1 engine with fewer events than D: the frame ends without a full D scan. */
  earlyStops: Measured<number>;
}

export interface C2Measurements {
  /** Max over families of (hybrid cost - per-instance best fixed engine cost) / best fixed engine cost. */
  worstFamilyRegret: Measured<number>;
}

export interface E3Measurements {
  /** Families whose hybrid full cost is below the current approach (pure N=4 full scan). */
  familiesPositive: Measured<number>;
  familiesMeasured: Measured<number>;
  fullCostAccountingIntact: Measured<boolean>;
}

export interface P4Measurements {
  forbiddenPathMutations: Measured<number>;
  boundaryCheckPass: Measured<boolean>;
  tscErrors: Measured<number>;
  eslintErrors: Measured<number>;
  wordingHits: Measured<number>;
}

export interface HybridIntegrityMeasurements {
  engineId: string;
  fan: number;
  percent: number;
  hold: number;
  realExecution: Measured<boolean>;
  hybridRuns: Measured<number>;
  rtlUnchanged: Measured<boolean>;
  tokensCompared: Measured<number>;
  bitMismatches: Measured<number>;
  repeatDigestIdentical: Measured<boolean>;
  level4Imports: Measured<number>;
  apiRoutesCallingEngine: Measured<number>;
  powerMeasured: boolean;
  boardRunClaimed: boolean;
  physicalChipClaimed: boolean;
  hardware: HardwareStatus;
}

export interface AcvScpMeasurements {
  C1: C1Measurements;
  C2: C2Measurements;
  E3: E3Measurements;
  P4: P4Measurements;
  hybridIntegrity: HybridIntegrityMeasurements;
}

export interface GateCondition {
  name: string;
  status: GateStatus;
  detail: string;
}

export interface GateResult {
  id: GateId;
  status: GateStatus;
  conditions: GateCondition[];
}

export interface GateEvaluation {
  gates: GateResult[];
  met: boolean;
}

export type RunMode = "STUB_AWAITING_SEALED_RUN" | "WIRED_HYBRID_FF_RUN";

export interface AcvScpExecResult {
  id: typeof ACV_SCP_ID;
  engine: typeof ACV_SCP_ENGINE_ID;
  mode: RunMode;
  stub: boolean;
  note: string;
  sealedResidualConsulted: false;
  measurements: AcvScpMeasurements;
  evaluation: GateEvaluation;
  met: boolean;
}

function cond(name: string, status: GateStatus, detail: string): GateCondition {
  return { name, status, detail };
}

function atLeast(name: string, value: Measured<number>, min: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", `needs >= ${min}; not measured`);
  return cond(name, value >= min ? "PASS" : "FAIL", `needs >= ${min}; got ${value}`);
}

function atMost(name: string, value: Measured<number>, max: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", `needs <= ${max}; not measured`);
  return cond(name, value <= max ? "PASS" : "FAIL", `needs <= ${max}; got ${value}`);
}

function isTrue(name: string, value: Measured<boolean>): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", "needs true; not measured");
  return cond(name, value ? "PASS" : "FAIL", `needs true; got ${String(value)}`);
}

function equalsMeasured(name: string, value: Measured<number>, expected: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", `needs ${expected}; not measured`);
  return cond(name, value === expected ? "PASS" : "FAIL", `needs ${expected}; got ${value}`);
}

function equals<T extends string | number | boolean>(name: string, value: T, expected: T): GateCondition {
  return cond(name, value === expected ? "PASS" : "FAIL", `needs ${String(expected)}; got ${String(value)}`);
}

/** FAIL beats NOT_MEASURED beats PASS. */
function rollUp(conditions: GateCondition[]): GateStatus {
  if (conditions.some((c) => c.status === "FAIL")) return "FAIL";
  if (conditions.some((c) => c.status === "NOT_MEASURED")) return "NOT_MEASURED";
  return "PASS";
}

function gate(id: GateId, conditions: GateCondition[]): GateResult {
  return { id, status: rollUp(conditions), conditions };
}

function hardwareMatches(h: HardwareStatus): boolean {
  const keys = Object.keys(HARDWARE_STATUS) as (keyof HardwareStatus)[];
  return keys.every((k) => h[k] === HARDWARE_STATUS[k]);
}

/** Scores measurements against the a priori gates. met is true only when all five gates are PASS. */
export function evaluateGates(m: AcvScpMeasurements): GateEvaluation {
  const hi = GATES.hybridIntegrity;
  const h = m.hybridIntegrity;
  const gates: GateResult[] = [
    gate("C1", [atLeast("early stops on the wired hybrid path", m.C1.earlyStops, GATES.C1.minEarlyStops)]),
    gate("C2", [atMost("worst-family regret", m.C2.worstFamilyRegret, GATES.C2.maxWorstFamilyRegret)]),
    gate("E3", [
      atLeast("families positive under full cost", m.E3.familiesPositive, GATES.E3.minFamiliesPositive),
      equalsMeasured("families measured", m.E3.familiesMeasured, GATES.E3.totalFamilies),
      isTrue("full-cost accounting intact", m.E3.fullCostAccountingIntact),
    ]),
    gate("P4", [
      atMost("forbidden path mutations", m.P4.forbiddenPathMutations, GATES.P4.maxForbiddenPathMutations),
      isTrue("check-scp-boundary PASS", m.P4.boundaryCheckPass),
      atMost("tsc errors", m.P4.tscErrors, GATES.P4.maxTscErrors),
      atMost("eslint errors", m.P4.eslintErrors, GATES.P4.maxEslintErrors),
      atMost("P3 wording hits", m.P4.wordingHits, GATES.P4.maxWordingHits),
    ]),
    gate("hybridIntegrity", [
      equals("engine id", h.engineId, hi.engineId),
      equals("FAN", h.fan, hi.fan),
      equals("PERCENT", h.percent, hi.percent),
      equals("HOLD", h.hold, hi.hold),
      isTrue("real scp4d_hybrid_ff execution (not a stub)", h.realExecution),
      atLeast("hybrid runs", h.hybridRuns, hi.minHybridRuns),
      isTrue("RTL file unchanged from origin/main", h.rtlUnchanged),
      atLeast("tokens compared against direct reference", h.tokensCompared, hi.minTokensCompared),
      atMost("bit mismatches", h.bitMismatches, hi.maxBitMismatches),
      isTrue("repeat-run digest identical", h.repeatDigestIdentical),
      atMost("Level 4 imports in the ACV-2.7-SCP surface", h.level4Imports, hi.maxLevel4Imports),
      atMost("API routes calling the engine", h.apiRoutesCallingEngine, 0),
      equals("power measured", h.powerMeasured, false),
      equals("board run claimed", h.boardRunClaimed, false),
      equals("physical chip claimed", h.physicalChipClaimed, false),
      equals("hardware status matches boundary", hardwareMatches(h.hardware), true),
    ]),
  ];
  return { gates, met: gates.every((g) => g.status === "PASS") };
}

/** Nothing measured; static boundary facts are the declared ones. */
export function emptyMeasurements(): AcvScpMeasurements {
  return {
    C1: { earlyStops: null },
    C2: { worstFamilyRegret: null },
    E3: { familiesPositive: null, familiesMeasured: null, fullCostAccountingIntact: null },
    P4: { forbiddenPathMutations: null, boundaryCheckPass: null, tscErrors: null, eslintErrors: null, wordingHits: null },
    hybridIntegrity: {
      engineId: ACV_SCP_ENGINE_ID,
      fan: 4,
      percent: 8,
      hold: 1,
      realExecution: null,
      hybridRuns: null,
      rtlUnchanged: null,
      tokensCompared: null,
      bitMismatches: null,
      repeatDigestIdentical: null,
      level4Imports: null,
      apiRoutesCallingEngine: null,
      powerMeasured: false,
      boardRunClaimed: false,
      physicalChipClaimed: false,
      hardware: { ...HARDWARE_STATUS },
    },
  };
}

/**
 * Scores ACV-2.7-SCP. With no measurements it is a stub and cannot report MET.
 * With measurements from the wired scp4d_hybrid_ff run, met comes only from evaluateGates.
 */
export function runAcvScpExec(measurements: AcvScpMeasurements | null = null): AcvScpExecResult {
  const m = measurements ?? emptyMeasurements();
  const evaluation = evaluateGates(m);
  const wired = measurements !== null;
  return {
    id: ACV_SCP_ID,
    engine: ACV_SCP_ENGINE_ID,
    mode: wired ? "WIRED_HYBRID_FF_RUN" : "STUB_AWAITING_SEALED_RUN",
    stub: !wired,
    note: wired
      ? "Scored from measurements of the wired scp4d_hybrid_ff run (Icarus software simulation)."
      : "Stub execution. No run has been made and no measurement is fabricated.",
    sealedResidualConsulted: false,
    measurements: m,
    evaluation,
    met: evaluation.met,
  };
}
