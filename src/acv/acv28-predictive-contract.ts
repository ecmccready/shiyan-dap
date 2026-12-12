/**
 * ACV-2.8 Predictive Selection executable contract (a priori, frozen before a measurement).
 *
 * Owner turn t177u. Preregistration: docs/acv/acv-2-8-predictive-prereg.md. Driver: scripts/acv-2-8-predictive-drive.ts.
 * The executable is a testbench-only predictive selector (hw/scp4d/tb/scp4d_acv28_predictive_tb.v) around the untouched
 * engine pair of scp4d_hybrid_ff (scp4d_ede_coh K1 + scp4d_fsd_n_coh N=4), in Icarus Verilog software simulation.
 *
 * Boundaries:
 * - Pure and self-contained. It imports nothing, so it is unwired from Level 4 (src/lib/level4/**) and from app routes.
 * - It does not read the sealed ACV-2.7 residual (20f9a8ea) or the sealed ACV-2.7-SCP residual (7fd9f779...).
 * - It fabricates no measurement. A null measurement is NOT_MEASURED and can never PASS.
 * - Hardware: CPU live; GPU/TPU NOT_AVAILABLE; Virtual Silicon software simulation only; 4D-SCP STUB (physical board:
 *   needs real board); physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5).
 */

export const ACV28_ID = "ACV-2.8" as const;
export const ACV28_ENGINE_ID = "scp4d_hybrid_ff" as const;
export const ACV28_SELECTOR_ID = "acv28-predictive-tb-selector" as const;

/** Frozen mechanism constants (derived from RTL cycle analysis before a measurement). */
export const MECHANISMS = {
  /** Lookahead: a frame that ends with at most this many events is replayed into K1 (6e+2 < e+66 for e <= 12). */
  kReplay: 12,
  /** Lookahead buffer depth in beats. */
  lookaheadDepth: 16,
  /** Prediction: a frame is dense in the history when it has at least this many events (K1 5e+2 vs N=4 e+66). */
  denseEvents: 16,
  /** Prediction: periods 1..maxPeriod are tested over the class history. */
  maxPeriod: 8,
  /** Fallback: in K1-direct, a frame that reaches this many events is closed in K1 and finished in N=4. */
  escapeEvents: 16,
} as const;

export type GateId = "C1" | "C2" | "E3" | "P4" | "hybridIntegrity";
export type GateStatus = "PASS" | "FAIL" | "NOT_MEASURED";

/** A priori thresholds, identical to the sealed ACV-2.7-SCP attempt (t177u: not relaxed). */
export const GATES = {
  C1: { minEarlyStops: 1 },
  C2: { maxWorstFamilyRegret: 0.1 },
  E3: { minFamiliesPositive: 7, totalFamilies: 10 },
  P4: { maxForbiddenPathMutations: 0, maxTscErrors: 0, maxEslintErrors: 0, maxWordingHits: 0 },
  hybridIntegrity: {
    engineId: ACV28_ENGINE_ID,
    selectorId: ACV28_SELECTOR_ID,
    fan: 4,
    baselinePercent: 8,
    baselineHold: 1,
    minPredictiveRuns: 1,
    minTokensCompared: 1,
    maxBitMismatches: 0,
    maxLevel4Imports: 0,
    maxContractImports: 0,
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

export type Measured<T> = T | null;

export interface Acv28Measurements {
  /** Frames finished on K1 (lookahead replay or K1-direct) with fewer events than D: no full D scan. */
  C1: { earlyStops: Measured<number> };
  /** Max over families of (predictive clocks - per-instance best fixed engine clocks) / that sum. */
  C2: { worstFamilyRegret: Measured<number> };
  /** Families whose predictive full cost is strictly below pure N=4 full scan. */
  E3: { familiesPositive: Measured<number>; familiesMeasured: Measured<number>; fullCostAccountingIntact: Measured<boolean> };
  P4: {
    forbiddenPathMutations: Measured<number>;
    boundaryCheckPass: Measured<boolean>;
    tscErrors: Measured<number>;
    eslintErrors: Measured<number>;
    wordingHits: Measured<number>;
  };
  hybridIntegrity: {
    engineId: string;
    selectorId: string;
    fan: number;
    realExecution: Measured<boolean>;
    predictiveRuns: Measured<number>;
    rtlUnchanged: Measured<boolean>;
    tokensCompared: Measured<number>;
    bitMismatches: Measured<number>;
    selectorMatchesModel: Measured<boolean>;
    repeatDigestIdentical: Measured<boolean>;
    level4Imports: Measured<number>;
    contractImports: Measured<number>;
    apiRoutesCallingEngine: Measured<number>;
    powerMeasured: boolean;
    boardRunClaimed: boolean;
    physicalChipClaimed: boolean;
    hardware: HardwareStatus;
  };
}

export interface GateCondition { name: string; status: GateStatus; detail: string }
export interface GateResult { id: GateId; status: GateStatus; conditions: GateCondition[] }
export interface GateEvaluation { gates: GateResult[]; met: boolean }

export type RunMode = "STUB_AWAITING_RUN" | "WIRED_PREDICTIVE_RUN";

export interface Acv28ExecResult {
  id: typeof ACV28_ID;
  engine: typeof ACV28_ENGINE_ID;
  selector: typeof ACV28_SELECTOR_ID;
  mode: RunMode;
  stub: boolean;
  note: string;
  sealedResidualsConsulted: false;
  measurements: Acv28Measurements;
  evaluation: GateEvaluation;
  met: boolean;
}

function cond(name: string, status: GateStatus, detail: string): GateCondition {
  return { name, status, detail };
}
function atLeast(name: string, value: Measured<number>, min: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", "needs >= " + min + "; not measured");
  return cond(name, value >= min ? "PASS" : "FAIL", "needs >= " + min + "; got " + value);
}
function atMost(name: string, value: Measured<number>, max: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", "needs <= " + max + "; not measured");
  return cond(name, value <= max ? "PASS" : "FAIL", "needs <= " + max + "; got " + value);
}
function isTrue(name: string, value: Measured<boolean>): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", "needs true; not measured");
  return cond(name, value ? "PASS" : "FAIL", "needs true; got " + String(value));
}
function equalsMeasured(name: string, value: Measured<number>, expected: number): GateCondition {
  if (value === null) return cond(name, "NOT_MEASURED", "needs " + expected + "; not measured");
  return cond(name, value === expected ? "PASS" : "FAIL", "needs " + expected + "; got " + value);
}
function equals<T extends string | number | boolean>(name: string, value: T, expected: T): GateCondition {
  return cond(name, value === expected ? "PASS" : "FAIL", "needs " + String(expected) + "; got " + String(value));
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

/** Scores measurements against the frozen gates. met is true only when all five gates are PASS. */
export function evaluateGates(m: Acv28Measurements): GateEvaluation {
  const hi = GATES.hybridIntegrity;
  const h = m.hybridIntegrity;
  const gates: GateResult[] = [
    gate("C1", [atLeast("early stops on the predictive path", m.C1.earlyStops, GATES.C1.minEarlyStops)]),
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
      equals("selector id", h.selectorId, hi.selectorId),
      equals("FAN", h.fan, hi.fan),
      isTrue("real Icarus execution of the untouched RTL (not a stub)", h.realExecution),
      atLeast("predictive runs", h.predictiveRuns, hi.minPredictiveRuns),
      isTrue("RTL files unchanged from origin/main", h.rtlUnchanged),
      atLeast("tokens compared against direct reference", h.tokensCompared, hi.minTokensCompared),
      atMost("bit mismatches", h.bitMismatches, hi.maxBitMismatches),
      isTrue("RTL selector choices match the software selector model", h.selectorMatchesModel),
      isTrue("repeat-run digest identical", h.repeatDigestIdentical),
      atMost("Level 4 imports in the ACV-2.8 surface", h.level4Imports, hi.maxLevel4Imports),
      atMost("contract imports", h.contractImports, hi.maxContractImports),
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
export function emptyMeasurements(): Acv28Measurements {
  return {
    C1: { earlyStops: null },
    C2: { worstFamilyRegret: null },
    E3: { familiesPositive: null, familiesMeasured: null, fullCostAccountingIntact: null },
    P4: { forbiddenPathMutations: null, boundaryCheckPass: null, tscErrors: null, eslintErrors: null, wordingHits: null },
    hybridIntegrity: {
      engineId: ACV28_ENGINE_ID,
      selectorId: ACV28_SELECTOR_ID,
      fan: 4,
      realExecution: null,
      predictiveRuns: null,
      rtlUnchanged: null,
      tokensCompared: null,
      bitMismatches: null,
      selectorMatchesModel: null,
      repeatDigestIdentical: null,
      level4Imports: null,
      contractImports: null,
      apiRoutesCallingEngine: null,
      powerMeasured: false,
      boardRunClaimed: false,
      physicalChipClaimed: false,
      hardware: { ...HARDWARE_STATUS },
    },
  };
}

/** Scores ACV-2.8. With no measurements it is a stub and cannot report MET. */
export function runAcv28Exec(measurements: Acv28Measurements | null = null): Acv28ExecResult {
  const m = measurements ?? emptyMeasurements();
  const evaluation = evaluateGates(m);
  const wired = measurements !== null;
  return {
    id: ACV28_ID,
    engine: ACV28_ENGINE_ID,
    selector: ACV28_SELECTOR_ID,
    mode: wired ? "WIRED_PREDICTIVE_RUN" : "STUB_AWAITING_RUN",
    stub: !wired,
    note: wired
      ? "Scored from measurements of the predictive selector run (Icarus software simulation)."
      : "Stub execution. No run has been made and no measurement is fabricated.",
    sealedResidualsConsulted: false,
    measurements: m,
    evaluation,
    met: evaluation.met,
  };
}
