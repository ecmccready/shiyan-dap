/**
 * ACVR-1 adapter onto the Virtual Silicon V1.4 multiscale policy (imported READ-ONLY; no V1.4 file is changed).
 * V1.4's sealed decision rule chooses between a shallower (Level 1) and a deeper (Level 2) reuse level by expected cost,
 * breaks ties toward the simpler action and, when the deeper level is not separated by more than tau, executes the
 * simpler level. ACVR-1 generalizes that SHAPE from two levels to arbitrary depth: level l+1 is promoted only when its
 * observed cost signal (the duplicate ratio of its four-tuples, measured and charged before any promotion work) reaches
 * a threshold tau learned on development data; otherwise the structure stops at the simpler, shallower depth.
 * V1.4 code is not executed on TRC-1 workloads, and no V1.4 result is reused as TRC-1 evidence. Multiscale naming:
 * level 1 = cell (four leaves), level 2 = cluster (four cells), level >= 3 = global tiers.
 */
import { DECISION_RULE_V14, ESTIMATOR_RULE_V14 } from "../virtual-silicon/benchmark-v14";

export const V14_DECISION_RULE_IMPORTED_TRC1: string = DECISION_RULE_V14;
export const V14_ESTIMATOR_RULE_IMPORTED_TRC1: string = ESTIMATOR_RULE_V14;
export const MULTISCALE_NAMES_TRC1 = (level: number) => (level === 0 ? "leaf" : level === 1 ? "cell" : level === 2 ? "cluster" : `global tier ${level - 2}`);
