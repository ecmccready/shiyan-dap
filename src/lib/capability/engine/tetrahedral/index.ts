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
} from "./benchmark";
