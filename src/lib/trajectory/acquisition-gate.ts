/**
 * Acquisition gate. The five conditions are the ones published on
 * /workbench/conditions. This module does not add a sixth condition.
 *
 * Committed evidence in this repository does not meet any of them.
 * Synthetic trajectory examples cannot meet Non-synthetic source observations.
 */

export const GATE_NAME_DISCREPANCY =
  "This repository defines five acquisition-gate conditions, on /workbench/conditions. It does not define conditions named Verified Paired Experiment, Non-Synthetic Telemetry, or Cross-Run Recursive Improvement. Non-synthetic source observations is the condition a real telemetry log can satisfy, and synthetic examples never meet it. Reproducible improvement against a declared baseline is the condition a paired look-back versus greedy rollout can feed once the log is real and committed. Cross-run recursive improvement is described as Run 1 influencing Run 2 and is not one of the five conditions. This adapter does not write into the Level 4 plant, so it does not create that influence.";

export type GateCondition = {
  id: number;
  key: string;
  label: string;
  met: boolean;
  satisfiableWithRealTelemetry: boolean;
  telemetryNote: string;
};

export type AcquisitionGateSnapshot = {
  locked: boolean;
  met_count: number;
  condition_count: number;
  status_line: "LOCKED" | "OPEN";
  discrepancy: string;
  conditions: GateCondition[];
};

const DEFINITIONS = [
  {
    id: 1,
    key: "non_synthetic_source_observations",
    label: "Non-synthetic source observations",
    satisfiableWithRealTelemetry: true,
    telemetryNote:
      "Real simulation telemetry ingested through the trajectory adapter can satisfy this once it is committed and non-synthetic. Synthetic examples never meet it. The Isaac Lab high-fidelity fixture is synthetic and does not meet it. The repository does not use the name Non-Synthetic Telemetry for this condition.",
  },
  {
    id: 2,
    key: "reproducible_improvement",
    label: "Reproducible improvement against a declared baseline",
    satisfiableWithRealTelemetry: true,
    telemetryNote:
      "A paired look-back versus greedy rollout can feed this condition once the log is real and committed. The repository does not name this condition Verified Paired Experiment. The synthetic example does not meet it. The Isaac Lab fixture is a paired reproducible run and is fixture-only. This condition requires a real committed log, so the fixture does not meet it.",
  },
  {
    id: 3,
    key: "independent_review",
    label: "Independent review",
    satisfiableWithRealTelemetry: false,
    telemetryNote: "Robot telemetry does not supply an independent review.",
  },
  {
    id: 4,
    key: "measured_customer_outcome",
    label: "Measured customer outcome",
    satisfiableWithRealTelemetry: false,
    telemetryNote: "Robot telemetry is not a measured customer outcome.",
  },
  {
    id: 5,
    key: "owner_authorization",
    label: "Owner authorization",
    satisfiableWithRealTelemetry: false,
    telemetryNote: "Owner authorization is a human decision. Telemetry does not grant it.",
  },
] as const;

export type GateEvidence = {
  nonSyntheticSourceObservations?: boolean;
  reproducibleImprovement?: boolean;
  independentReview?: boolean;
  measuredCustomerOutcome?: boolean;
  ownerAuthorization?: boolean;
  /** When true, non-synthetic source observations are forced unmet. */
  synthetic?: boolean;
};

/**
 * Status from committed evidence. Every flag defaults unmet.
 * Passing synthetic: true cannot mark the non-synthetic condition met.
 */
export function evaluateAcquisitionGate(evidence: GateEvidence = {}): AcquisitionGateSnapshot {
  const requested = [
    evidence.nonSyntheticSourceObservations === true,
    evidence.reproducibleImprovement === true,
    evidence.independentReview === true,
    evidence.measuredCustomerOutcome === true,
    evidence.ownerAuthorization === true,
  ];
  if (evidence.synthetic === true) requested[0] = false;
  const conditions: GateCondition[] = DEFINITIONS.map((item, index) => ({
    id: item.id,
    key: item.key,
    label: item.label,
    met: requested[index] === true,
    satisfiableWithRealTelemetry: item.satisfiableWithRealTelemetry,
    telemetryNote: item.telemetryNote,
  }));
  const met_count = conditions.filter((item) => item.met).length;
  const locked = met_count !== conditions.length;
  return {
    locked,
    met_count,
    condition_count: conditions.length,
    status_line: locked ? "LOCKED" : "OPEN",
    discrepancy: GATE_NAME_DISCREPANCY,
    conditions,
  };
}

/** Synthetic examples never count as non-synthetic telemetry, even if someone marks them committed. */
export function nonSyntheticTelemetryMet(evidence: { synthetic: boolean; committed: boolean }): boolean {
  if (evidence.synthetic) return false;
  return evidence.committed === true;
}
