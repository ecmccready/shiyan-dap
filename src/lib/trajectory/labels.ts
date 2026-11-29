/** Exact label required on the synthetic schema examples. */
export const SYNTHETIC_FIXTURE_LABEL = "SYNTHETIC SCHEMA EXAMPLES, NOT REAL SIMULATOR LOGS";

/** High-fidelity Isaac-style fixture. Not a live Isaac Lab run. */
export const ISAACLAB_FIXTURE_LABEL = "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.";

/** Shown wherever a figure is computed without a committed real simulator log. */
export const AWAITING_REAL_LOGS = "schema ready, awaiting real simulator logs";

/** MTBI when the intervention count is zero. Never the string Infinity. */
export const MTBI_NO_INTERVENTION = ">= observed duration, no interventions";

export const TRAJECTORY_SCHEMA = "aethel.trajectory.step.v1";
export const EVIDENCE_SCHEMA = "aethel.trajectory.evidence.v1";
export const MTBI_SCHEMA = "aethel.trajectory.mtbi.v1";
export const DELTA_PHI_SCHEMA = "aethel.trajectory.delta-phi.v1";
