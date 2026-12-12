/**
 * ACV-2.7-SCP executable contract (a priori).
 *
 * Gates are fixed before a run. The preregistration is docs/acv/acv-2-7-scp-prereg.md.
 * The engine under test is scp4d_hybrid_ff, in stub / software-simulation mode only.
 *
 * Boundaries:
 * - Self-contained. It imports nothing, so it is unwired from Level 4 (src/lib/level4/**) and from app routes.
 * - It does not read or import the sealed ACV-2.7 residual (commit 20f9a8ea).
 * - runAcvScpExec is a stub. It fabricates no measurement; every measurement is null until a sealed future run supplies it.
 * - Hardware: CPU live; GPU/TPU NOT_AVAILABLE; Virtual Silicon software simulation only; 4D-SCP STUB (power needs a real board);
 *   physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5).
 */

export const ACV_SCP_ID = "ACV-2.7-SCP" as const;
export const ACV_SCP_ENGINE_ID = "scp4d_hybrid_ff" as const;

export type GateId = "C1" | "C2" | "E3" | "P4" | "hybridIntegrity";
export type GateStatus = "PASS" | "FAIL" | "NOT_MEASURED";

/** A priori thresholds. Changing these after a run exists invalidates the run. */
export const GATES = {
  C1: {
    minConvergedIterativeRuns: 10,
    maxToleranceViolations: 0,
    maxResidual: 1e-10,
    minBudgetSavedFraction: 0.25,
  },
  C2: {
    minConvergedContexts: 5,
    maxExploreRatioAfterOverBefore: 0.5,
    maxConvergedRegret: 0.1,
  },
  E3: {
    minNetPositiveFamilies: 8,
    totalFamilies: 10,
    maxWorstFamilyRegret: 0.06,
    minLeavesForRegret: 3,
    minObservationsBeforeRepeatCertification: 3,
  },
  P4: {
    maxTscErrors: 0,
    maxEslintErrors: 0,
    requiredNextBuildExitCode: 0,
    maxUnitTestFailures: 0,
  },
  hybridIntegrity: {
    engineId: ACV_SCP_ENGINE_ID,
    fan: 4,
    percent: 8,
    hold: 1,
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

/** A measurement is a number, or null when it has not been measured. */
export type Measured<T> = T | null;

export interface C1Measurements {
  convergedIterativeRuns: Measured<number>;
  toleranceViolations: Measured<number>;
  maxObservedResidual: Measured<number>;
  fullIterationCostExceedsEarlyStopCost: Measured<boolean>;
  budgetSavedFraction: Measured<number>;
}

export interface C2Measurements {
  convergedContexts: Measured<number>;
  exploreRatioAfterOverBefore: Measured<number>;
  convergedRegret: Measured<number>;
}

export interface E3Measurements {
  netPositiveFamilies: Measured<number>;
  familiesMeasured: Measured<number>;
  worstFamilyRegret: Measured<number>;
  fullCostAccountingIntact: Measured<boolean>;
  observationsBeforeRepeatCertification: Measured<number>;
}

export interface P4Measurements {
  tscErrors: Measured<number>;
  eslintErrors: Measured<number>;
  nextBuildExitCode: Measured<number>;
  unitTestFailures: Measured<number>;
}

export interface HybridIntegrityMeasurements {
  engineId: string;
  fan: number;
  percent: number;
  hold: number;
  rtlFileEdited: boolean;
  tokensCompared: Measured<number>;
  bitMismatches: Measured<number>;
  repeatRunHashesIdentical: Measured<boolean>;
  level4Imports: number;
  apiRoutesCallingEngine: number;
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

export type RunMode = "STUB_AWAITING_SEALED_RUN";

export interface AcvScpExecResult {
  id: typeof ACV_SCP_ID;
  engine: typeof ACV_SCP_ENGINE_ID;
  mode: RunMode;
  stub: true;
  note: string;
  sealedResidualConsulted: false;
  measurements: AcvScpMeasurements;
  evaluation: GateEvaluation;
  met: boolean;
}

function show(v: number | boolean | null): string {
  return v === null ? "not measured" : String(v);
}

function atLeast(name: string, value: Measured<number>, min: number): GateCondition {
  if (value === null) return { name, status: "NOT_MEASURED", detail: `needs >= ${min}; not measured` };
  return { name, status: value >= min ? "PASS" : "FAIL", detail: `needs >= ${min}; got ${value}` };
}

function atMost(name: string, value: Measured<number>, max: number): GateCondition {
  if (value === null) return { name, status: "NOT_MEASURED", detail: `needs <= ${max}; not measured` };
  return { name, status: value <= max ? "PASS" : "FAIL", detail: `needs <= ${max}; got ${value}` };
}

function below(name: string, value: Measured<number>, limit: number): GateCondition {
  if (value === null) return { name, status: "NOT_MEASURED", detail: `needs < ${limit}; not measured` };
  return { name, status: value < limit ? "PASS" : "FAIL", detail: `needs < ${limit}; got ${value}` };
}

function isTrue(name: string, value: Measured<boolean>): GateCondition {
  if (value === null) return { name, status: "NOT_MEASURED", detail: "needs true; not measured" };
  return { name, status: value ? "PASS" : "FAIL", detail: `needs true; got ${show(value)}` };
}

function equalsMeasured(name: string, value: Measured<number>, expected: number): GateCondition {
  if (value === null) return { name, status: "NOT_MEASURED", detail: `needs ${expected}; not measured` };
  return { name, status: value === expected ? "PASS" : "FAIL", detail: `needs ${expected}; got ${value}` };
}

function equals<T extends string | number | boolean>(name: string, value: T, expected: T): GateCondition {
  return { name, status: value === expected ? "PASS" : "FAIL", detail: `needs ${String(expected)}; got ${String(value)}` };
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
  const c1 = GATES.C1;
  const c2 = GATES.C2;
  const e3 = GATES.E3;
  const p4 = GATES.P4;
  const hi = GATES.hybridIntegrity;
  const h = m.hybridIntegrity;

  const gates: GateResult[] = [
    gate("C1", [
      atLeast("converged iterative runs", m.C1.convergedIterativeRuns, c1.minConvergedIterativeRuns),
      atMost("tolerance violations", m.C1.toleranceViolations, c1.maxToleranceViolations),
      atMost("max evaluator-recomputed residual", m.C1.maxObservedResidual, c1.maxResidual),
      isTrue("full-iteration cost exceeds early-stop cost", m.C1.fullIterationCostExceedsEarlyStopCost),
      atLeast("iteration budget saved", m.C1.budgetSavedFraction, c1.minBudgetSavedFraction),
    ]),
    gate("C2", [
      atLeast("converged contexts", m.C2.convergedContexts, c2.minConvergedContexts),
      atMost("explore rate after / before", m.C2.exploreRatioAfterOverBefore, c2.maxExploreRatioAfterOverBefore),
      atMost("converged-context regret", m.C2.convergedRegret, c2.maxConvergedRegret),
    ]),
    gate("E3", [
      atLeast("net-positive families", m.E3.netPositiveFamilies, e3.minNetPositiveFamilies),
      equalsMeasured("families measured", m.E3.familiesMeasured, e3.totalFamilies),
      below("worst-family regret", m.E3.worstFamilyRegret, e3.maxWorstFamilyRegret),
      isTrue("full-cost accounting intact", m.E3.fullCostAccountingIntact),
      atLeast("observations before repeat certification", m.E3.observationsBeforeRepeatCertification, e3.minObservationsBeforeRepeatCertification),
    ]),
    gate("P4", [
      atMost("tsc errors", m.P4.tscErrors, p4.maxTscErrors),
      atMost("eslint errors", m.P4.eslintErrors, p4.maxEslintErrors),
      equalsMeasured("next build exit code", m.P4.nextBuildExitCode, p4.requiredNextBuildExitCode),
      atMost("unit test failures", m.P4.unitTestFailures, p4.maxUnitTestFailures),
    ]),
    gate("hybridIntegrity", [
      equals("engine id", h.engineId, hi.engineId),
      equals("FAN", h.fan, hi.fan),
      equals("PERCENT", h.percent, hi.percent),
      equals("HOLD", h.hold, hi.hold),
      equals("RTL file edited", h.rtlFileEdited, false),
      atLeast("tokens compared against direct reference", h.tokensCompared, hi.minTokensCompared),
      atMost("bit mismatches", h.bitMismatches, hi.maxBitMismatches),
      isTrue("repeat-run output hashes identical", h.repeatRunHashesIdentical),
      atMost("imports of or from Level 4", h.level4Imports, hi.maxLevel4Imports),
      equals("API routes calling the engine", h.apiRoutesCallingEngine, 0),
      equals("power measured", h.powerMeasured, false),
      equals("board run claimed", h.boardRunClaimed, false),
      equals("physical chip claimed", h.physicalChipClaimed, false),
      equals("hardware status matches boundary", hardwareMatches(h.hardware), true),
    ]),
  ];

  return { gates, met: gates.every((g) => g.status === "PASS") };
}

/** Measurements for the stub: nothing is measured, and static boundary facts are the declared ones. */
export function emptyMeasurements(): AcvScpMeasurements {
  return {
    C1: {
      convergedIterativeRuns: null,
      toleranceViolations: null,
      maxObservedResidual: null,
      fullIterationCostExceedsEarlyStopCost: null,
      budgetSavedFraction: null,
    },
    C2: { convergedContexts: null, exploreRatioAfterOverBefore: null, convergedRegret: null },
    E3: {
      netPositiveFamilies: null,
      familiesMeasured: null,
      worstFamilyRegret: null,
      fullCostAccountingIntact: null,
      observationsBeforeRepeatCertification: null,
    },
    P4: { tscErrors: null, eslintErrors: null, nextBuildExitCode: null, unitTestFailures: null },
    hybridIntegrity: {
      engineId: ACV_SCP_ENGINE_ID,
      fan: 4,
      percent: 8,
      hold: 1,
      rtlFileEdited: false,
      tokensCompared: null,
      bitMismatches: null,
      repeatRunHashesIdentical: null,
      level4Imports: 0,
      apiRoutesCallingEngine: 0,
      powerMeasured: false,
      boardRunClaimed: false,
      physicalChipClaimed: false,
      hardware: { ...HARDWARE_STATUS },
    },
  };
}

/**
 * Stub execution of ACV-2.7-SCP with scp4d_hybrid_ff.
 * It runs nothing and measures nothing. A sealed future run must supply the measurements.
 * met is computed by evaluateGates, so the stub cannot report MET.
 */
export function runAcvScpExec(): AcvScpExecResult {
  const measurements = emptyMeasurements();
  const evaluation = evaluateGates(measurements);
  return {
    id: ACV_SCP_ID,
    engine: ACV_SCP_ENGINE_ID,
    mode: "STUB_AWAITING_SEALED_RUN",
    stub: true,
    note: "Stub execution. No run has been made and no measurement is fabricated. Awaiting a sealed future run.",
    sealedResidualConsulted: false,
    measurements,
    evaluation,
    met: evaluation.met,
  };
}
