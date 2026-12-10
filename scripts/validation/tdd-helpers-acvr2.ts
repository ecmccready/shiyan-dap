/** TDD helpers for check:trc1-acvr2-tdd (re-export of the calibration and a candidate-ordering check). */
import { chooseACVR2 } from "../../src/engine/acvr2/engine-acvr2";
import type { CostModelACVR2 } from "../../src/engine/memory/policy-memory";
export { calibrateCostModelACVR2 } from "../../src/engine/acvr2/cost-model";
/** Under a model where admission costs more than computing a leaf, the engine computes the leaf instead of reusing it. */
export const chooseFeasibleCheck = (m: CostModelACVR2) => chooseACVR2({ ...m, admitNs: m.leafComputeNs * 2 }, ["REUSE", "COMPUTE"]) === "COMPUTE";
