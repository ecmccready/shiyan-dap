/**
 * AR-6: the thin ROE adapter. ROE (Reciprocal Optimization Engine, src/lib/level4/roe.ts) is imported READ-ONLY and called
 * as-is. The adapter only builds ROE's inputs, the gates and delta_e, from a measured AR-5a dispatch outcome. ROE's own
 * function `gatedImprovement` computes I_t = 1[G_t] x max(0, delta_e_t). Its header calls ROE "informational only". AR-6
 * uses it as the comparison gate that decides retain or reject, through this adapter. No file under src/lib/level4 is
 * edited. check:agent-runtime-ar6 verifies that every such file is byte-identical to the base commit.
 */
import { gatedImprovement, type RoeGates } from "../../../level4/roe";

export const ROE_SOURCE_AR6 = "src/lib/level4/roe.ts";
export const ROE_DISCLOSURE_AR6 =
  "ROE's own header says it is \"Informational only: not used by eligibility, next-action selection, the autonomous loop, the 26 verify checks or the anchor.\" AR-6 does not change that file or any other Level 4 file. It imports `gatedImprovement` read-only and uses it, through a thin adapter outside Level 4, as the comparison gate that decides whether a measured outcome is retained in durable .self() memory.";
export const ROE_MAPPING_AR6 =
  "ROE adapter (declared). For each measured outcome of the integrated system on job j at allocation a: prior = Workspace A's expected cost for (j, a) before dispatch, i.e. decideAR5's predicted cost for the chosen allocation (the median of the admitted remembered costs if any, else the calibrated prediction). posterior = the median of the admitted remembered costs for (j, a) plus this measured cost. e0 = |prior - measured| and e = |posterior - measured|, Workspace A's cost-prediction error before and after retaining the outcome (cost units). delta_e = e0 - e. Gates: safety = A3's verification (the delivered output's SHA-256 equals the independent reference); budget = the trial completed on its first attempt inside its declared bound (no killed attempt); idempotency = no record with the same record id is already held; tensor = null (no tensor). I_t = gatedImprovement(gates, delta_e).I (ROE's function, unchanged). Retain if and only if A3's verification passed AND I_t > 0; otherwise reject. A rejected outcome is never written to .self() memory or to the durable file. Why delta_e is the reduction in prediction error and not a saving against an expected cost: a saving-against-expectation delta_e would admit only outcomes cheaper than expected (lucky draws). That would bias the remembered medians downward and lock jobs into allocations. This choice was made before any run.";

export type RoeDecisionAR6 = {
  readonly gates: RoeGates;
  readonly prior: number;
  readonly posterior: number;
  readonly measured: number;
  readonly e0: number;
  readonly e: number;
  readonly delta_e: number;
  readonly G: boolean;
  readonly I: number | null;
  readonly retain: boolean;
};

const medianOf = (values: readonly number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Build ROE's gates and delta_e from a measured outcome, call ROE's gatedImprovement unchanged, and apply the declared retain rule. */
export function roeCompareAR6(input: { prior: number; remembered: readonly number[]; measured: number; verified: boolean; firstAttemptWithinBound: boolean; duplicate: boolean }): RoeDecisionAR6 {
  const posterior = medianOf([...input.remembered, input.measured]);
  const e0 = Math.abs(input.prior - input.measured);
  const e = Math.abs(posterior - input.measured);
  const delta_e = e0 - e;
  const gates: RoeGates = { safety: input.verified, budget: input.firstAttemptWithinBound, idempotency: !input.duplicate, tensor: null };
  const { G, I } = gatedImprovement(gates, delta_e);
  return { gates, prior: input.prior, posterior, measured: input.measured, e0, e, delta_e, G, I, retain: input.verified && I !== null && I > 0 };
}

/** Re-derive a stored ROE decision with ROE's own function (used at durable load and by the check). */
export function roeRecheckAR6(d: Pick<RoeDecisionAR6, "gates" | "delta_e" | "G" | "I" | "retain">): boolean {
  const { G, I } = gatedImprovement(d.gates, d.delta_e);
  return G === d.G && I === d.I && d.retain === (d.gates.safety && I !== null && I > 0);
}
