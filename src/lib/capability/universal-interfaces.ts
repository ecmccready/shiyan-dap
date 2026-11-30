/**
 * Universal Improvement Engine.
 * Minimal read-only research implementations of these five modules live in
 * src/lib/capability/engine/. They read committed fixtures.
 * No runtime wiring into production routes or Level 4.
 * This file stays types and interfaces only. No functions. No classes.
 * The status literal on each interface stays "proposed" so existing assignments
 * remain valid. That literal is not a claim that the research modules are absent.
 * This file does not write into Level 4.
 * It does not change M1–M5 and it does not integrate 4D-SCP into a production route.
 */

/**
 * S_t = (x_t, u_t, y_t, c_t, e_t).
 * x_t is the observed state, u_t is the action or intervention, y_t is the measured outcome,
 * c_t is the constraints, and e_t is the evidence and uncertainty.
 */
export type StateTuple = {
  readonly x_t: unknown;
  readonly u_t: unknown;
  readonly y_t: unknown;
  readonly c_t: unknown;
  readonly e_t: unknown;
};

/** Minimal read-only research implementation in src/lib/capability/engine/system-model.ts. Converts domain-specific observations into StateTuple. */
export interface SystemModel {
  readonly kind: "SystemModel";
  readonly status: "proposed";
}

/** Minimal read-only research implementation in src/lib/capability/engine/counterfactual-engine.ts. Compares interventions by ΔV_i = V(intervention_i) − V(baseline). */
export interface CounterfactualEngine {
  readonly kind: "CounterfactualEngine";
  readonly status: "proposed";
}

/** Minimal read-only research implementation in src/lib/capability/engine/experiment-planner.ts. Selects a next experiment from expected information gain, cost, and risk. */
export interface ExperimentPlanner {
  readonly kind: "ExperimentPlanner";
  readonly status: "proposed";
}

/** Minimal read-only research implementation in src/lib/capability/engine/experience-graph.ts. Connects verified outcomes, failed hypotheses, and transferable principles. */
export interface ExperienceGraph {
  readonly kind: "ExperienceGraph";
  readonly status: "proposed";
}

/** Minimal read-only research implementation. v1 is src/lib/capability/transfer-evaluator.ts. v2 is src/lib/capability/engine/transfer-evaluator-v2.ts. Tests whether an improvement from one domain works in another. */
export interface TransferEvaluator {
  readonly kind: "TransferEvaluator";
  readonly status: "proposed";
}

/**
 * Promote(r) = C ∧ P ∧ R ∧ G.
 * C: correctness holds. P: performance improvement demonstrated.
 * R: reproducibility met. G: governance and safety pass.
 * A result is promoted only when every condition holds.
 */
export type PromotionRule = {
  readonly C: boolean;
  readonly P: boolean;
  readonly R: boolean;
  readonly G: boolean;
};
