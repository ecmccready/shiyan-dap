/**
 * Experimental tetrahedral cell. Not exported from the engine barrel.
 * Production routes and the Level 4 plant do not import this module.
 */
export {
  ANGLE_DEGREES,
  NORMALIZED,
  NORMALIZATION_LABEL,
  PAIR_DOT_TARGET,
  RAW,
  TOLERANCE,
  VECTOR_IDS,
  balanceNorm,
  cosine,
  dot,
  norm,
  pairIds,
  projectOnto,
  vectorSha256,
  verifyGeometry,
} from "./geometry";
export type { GeometryReport, Vec3, VectorId } from "./geometry";
export {
  CHANNELS,
  LEARNING_PASSES,
  LAMBDA,
  MU,
  OBJECTIVE_FORMULA,
  OBJECTIVE_UNIT_NOTE,
  SAMPLE_NOTE,
  STRATEGY_ORDER,
  TetrahedralCell,
  verifyEvidenceGate,
} from "./cell";
export type { StrategyId, TaskInput, TetrahedralCentralState } from "./cell";
export { TetrahedralCluster, verifyClusterAssembly } from "./cluster";
export {
  CHECK_COMMAND,
  FIXTURE_PATH,
  REPLAY_COMMAND,
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  buildTetrahedralFixture,
  loadHeldOutSource,
} from "./benchmark";
export type { HeldOutSource } from "./benchmark";
export {
  CELL_SPECS,
  CLUSTER_CHECK_COMMAND,
  CLUSTER_FIXTURE_PATH,
  CLUSTER_REPLAY_COMMAND,
  CRITICAL_PATH_LABEL,
  ROUTE_COORDINATION_OPS,
  buildTetrahedralClusterFixture,
} from "./cluster-benchmark";
export {
  LEVEL3_CELL_SPECS,
  LEVEL3_CLUSTER_SPECS,
  LEVEL3_PARTITION_RULE,
  LEVEL3_RECURSIVE_RULE,
  TetrahedralLevel3Cluster,
  level3Assignment,
  verifyLevel3Assembly,
} from "./level3";
export {
  LEVEL3_CHECK_COMMAND,
  LEVEL3_CRITICAL_PATH_LABEL,
  LEVEL3_FIXTURE_PATH,
  LEVEL3_REPLAY_COMMAND,
  buildTetrahedralLevel3Fixture,
} from "./level3-benchmark";
export {
  ADJUST_RULE,
  BENCHMARK_RESOURCES,
  INPUT_RULE,
  adjustDepth,
  demonstrateRule,
  problemFromTask,
  selectInitialDepth,
} from "./adaptive";
export type { AdaptiveAction, AdaptiveDepth, DepthDecision, ProblemDescription } from "./adaptive";
export {
  ADAPTIVE_CHECK_COMMAND,
  ADAPTIVE_CRITICAL_PATH_LABEL,
  ADAPTIVE_FIXTURE_PATH,
  ADAPTIVE_REPLAY_COMMAND,
  buildTetrahedralAdaptiveFixture,
} from "./adaptive-benchmark";
export {
  ADJUST_RULE_V2,
  COORDINATION_RULE_V2,
  FRESH_SEEDS,
  INPUT_RULE_V2,
  SUCCESS_CONDITION_V2,
  adjustDepthV2,
  demonstrateRuleV2,
  preregistrationBody,
  problemFromTaskV2,
  selectInitialDepthV2,
} from "./adaptive-v2";
export {
  ADAPTIVE_V2_CHECK_COMMAND,
  ADAPTIVE_V2_CRITICAL_PATH_LABEL,
  ADAPTIVE_V2_FIXTURE_PATH,
  ADAPTIVE_V2_REPLAY_COMMAND,
  buildTetrahedralAdaptiveV2Fixture,
} from "./adaptive-v2-benchmark";
export { CoordinationMachine } from "./coordination-machine";
