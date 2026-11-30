/**
 * Causal recovery choice for the feature-selected robotics arm.
 * The class cut uses the previous step's torque residual and the length of
 * the full-activity run already completed. It does not read a schedule.
 * This module does not write into Level 4.
 */
export const LATENCY_STEPS = 1 as const;

export const DRIVING_SIGNALS = ["residual_peak_nm", "full_run_steps"] as const;

export const EXTRACTED_NOT_DRIVING = [
  "contact_force_n",
  "action_abs_mean_nm",
  "reward",
  "tracking_error_m",
  "intervention_flag",
] as const;

export type CausalFeature = {
  readonly residual_peak_nm: number;
  readonly contact_force_n: number;
  readonly action_abs_mean_nm: number;
  readonly reward: number;
  readonly tracking_error_m: number;
  readonly intervention_flag: string;
};

export type FeatureThresholds = {
  readonly full_activity_nm: number;
  readonly sparse_modest_cut: number;
  readonly modest_full_cut: number;
  readonly duration_tie_steps: number;
};

export type SiliconClass = "sparse" | "modest" | "burst" | "sustained";

export type Selection = {
  readonly policy: "greedy" | "look-back";
  readonly silicon_class: SiliconClass;
  readonly silicon_strategy: "hybrid" | "n4-full-scan";
  readonly fraction_hat: number;
  readonly full_run_steps: number;
  readonly latency_steps: typeof LATENCY_STEPS;
};

function assertFeature(row: CausalFeature, index: number): void {
  const numbers = {
    residual_peak_nm: row.residual_peak_nm,
    contact_force_n: row.contact_force_n,
    action_abs_mean_nm: row.action_abs_mean_nm,
    reward: row.reward,
    tracking_error_m: row.tracking_error_m,
  };
  for (const [key, value] of Object.entries(numbers)) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`completed step ${index} ${key} is not finite`);
    }
  }
  if (typeof row.intervention_flag !== "string" || row.intervention_flag.length === 0) {
    throw new Error(`completed step ${index} intervention_flag is missing`);
  }
}

function fractionOf(row: CausalFeature, fullActivityNm: number): number {
  return row.residual_peak_nm / fullActivityNm;
}

function isFull(fraction: number, cut: number): boolean {
  return fraction >= cut;
}

export function selectRecoveryFromMeasuredFeatures(
  history: readonly CausalFeature[],
  thresholds: FeatureThresholds,
): Selection {
  if (!(thresholds.full_activity_nm > 0)) throw new Error("full_activity_nm must be positive");
  if (!(thresholds.duration_tie_steps >= 0)) throw new Error("duration_tie_steps must be non-negative");
  history.forEach(assertFeature);
  if (history.length === 0) {
    return {
      policy: "greedy",
      silicon_class: "sparse",
      silicon_strategy: "hybrid",
      fraction_hat: 0,
      full_run_steps: 0,
      latency_steps: LATENCY_STEPS,
    };
  }
  const last = history[history.length - 1]!;
  const fraction_hat = fractionOf(last, thresholds.full_activity_nm);
  const full = isFull(fraction_hat, thresholds.modest_full_cut);
  let full_run_steps = 0;
  if (full) {
    for (let index = history.length - 1; index >= 0; index -= 1) {
      const fraction = fractionOf(history[index]!, thresholds.full_activity_nm);
      if (!isFull(fraction, thresholds.modest_full_cut)) break;
      full_run_steps += 1;
    }
  }
  if (!full) {
    const silicon_class: SiliconClass = fraction_hat < thresholds.sparse_modest_cut ? "sparse" : "modest";
    return {
      policy: "greedy",
      silicon_class,
      silicon_strategy: "hybrid",
      fraction_hat,
      full_run_steps: 0,
      latency_steps: LATENCY_STEPS,
    };
  }
  if (full_run_steps <= thresholds.duration_tie_steps) {
    return {
      policy: "look-back",
      silicon_class: "burst",
      silicon_strategy: "n4-full-scan",
      fraction_hat,
      full_run_steps,
      latency_steps: LATENCY_STEPS,
    };
  }
  return {
    policy: "greedy",
    silicon_class: "sustained",
    silicon_strategy: "hybrid",
    fraction_hat,
    full_run_steps,
    latency_steps: LATENCY_STEPS,
  };
}
