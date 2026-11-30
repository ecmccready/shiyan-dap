/**
 * Read-only research implementations of the five Universal Improvement Engine modules.
 * No production route imports this barrel. Nothing here writes into Level 4.
 */
export { RESEARCH_BADGE, RESEARCH_STATUS, SILICON_LABEL, ROBOTICS_LABEL, PLAN_PATH, SNAPSHOT_PATH, V2_FIXTURE_PATH, MISSING_LOG_ID } from "./constants";
export { loadEvidence } from "./evidence";
export { systemModel, buildSystemModel } from "./system-model";
export { counterfactualEngine, buildCounterfactuals } from "./counterfactual-engine";
export { experimentPlanner, buildPlanBody, freezePlan, readFrozenPlan, verifyFreezeBeforeResults } from "./experiment-planner";
export { experienceGraph, buildExperienceGraph } from "./experience-graph";
export { transferEvaluatorV2, evaluateTransferV2 } from "./transfer-evaluator-v2";
export { buildSnapshot, bareNumbersOutsideTraces } from "./snapshot";
export { discoverSilicon } from "./adapters/silicon-adapter";
export { runDiscovery, observe, discover, predict, experiment, retainOrReject } from "./adaptive-model-discovery";
export { REGISTRY_PATH, buildRegistry } from "./candidate-model-registry";
