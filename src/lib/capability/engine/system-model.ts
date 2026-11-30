/**
 * SystemModel. Converts committed silicon and robotics observations into
 * S_t = (x_t, u_t, y_t, c_t, e_t). Read-only. No Level 4 writes.
 * The interface literal stays status "proposed" so existing assignments stay valid.
 */
import type { SystemModel } from "../universal-interfaces";
import { FORBIDDEN_NEW_SEEDS, ROBOTICS_LABEL, SILICON_LABEL } from "./constants";
import type { Evidence, StrategyCell, TrajectoryLog, TrajectoryStep, V02Cell, V03Cell } from "./evidence";
import { hasOnlyChannel } from "./schema";
import { logExtract, type NumberTrace } from "./traces";

export { selectRecoveryFromMeasuredFeatures } from "./feature-selector";
export type { CausalFeature, FeatureThresholds, Selection, SiliconClass } from "./feature-selector";

export const systemModel: SystemModel = {
  kind: "SystemModel",
  status: "proposed",
};

export type Provenance = {
  readonly source_path: string;
  readonly source_sha256: string;
  readonly pointer: string;
};

export type SiliconObserved = {
  readonly domain: "silicon";
  readonly workload_class: string;
  readonly fraction: number | null;
  readonly frames: number | null;
  readonly addr_w: number | null;
  readonly seed: number | null;
  readonly events: number | null;
  readonly derived_class: string | null;
  readonly role: "held-out-cell" | "evaluation-cell" | "class-definition";
  readonly historical_seed_excluded_from_new_work: boolean;
};

export type SiliconAction = {
  readonly domain: "silicon";
  readonly strategy: string;
};

export type SiliconOutcome = {
  readonly domain: "silicon";
  readonly wall_us: number | null;
  readonly cycles: number | null;
  readonly bit_exact: boolean | null;
  readonly fmax_mhz: number | null;
  readonly outcome_present: boolean;
};

export type RoboticsObserved = {
  readonly domain: "robotics";
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly step_count: number | null;
  readonly contact_force_peak_n: number | null;
  readonly dominant_joint: number | null;
  readonly quartile_abs_action_mean: readonly number[] | null;
  readonly feature_source: "evidence-arm" | "trajectory-log" | "transfer-arm";
};

export type RoboticsAction = {
  readonly domain: "robotics";
  readonly policy: string;
};

export type RoboticsOutcome = {
  readonly domain: "robotics";
  readonly phi: number | null;
  readonly final_distance_m: number | null;
  readonly intervention_count: number | null;
  readonly safety_stop_count: number | null;
  readonly mtbi_seconds: number | null;
  readonly reward_first: number | null;
  readonly reward_last: number | null;
  readonly outcome_present: boolean;
};

export type Constraints = {
  readonly synthetic: boolean;
  readonly live: false;
  readonly origin: "fixture";
  readonly power: "needs real board";
  readonly physical_validation: "not yet physically validated";
  readonly level4_writes: false;
  readonly tau_max_nm: number | null;
};

export type EvidenceMeta = {
  readonly measured_or_predicted: "measured" | "predicted";
  readonly fixture_or_live: "fixture";
  readonly uncertainty: string;
};

export type StateRecord = {
  readonly id: string;
  readonly domain: "silicon" | "robotics";
  readonly evidence_kind: "measured" | "predicted";
  readonly origin: "fixture";
  readonly origin_label: string;
  readonly provenance: Provenance;
  readonly x_t: SiliconObserved | RoboticsObserved;
  readonly u_t: SiliconAction | RoboticsAction;
  readonly y_t: SiliconOutcome | RoboticsOutcome;
  readonly c_t: Constraints;
  readonly e_t: EvidenceMeta;
  readonly traces: readonly NumberTrace[];
};

export type TrajectoryFeatures = {
  readonly id: string;
  readonly path: string;
  readonly sha256: string;
  readonly experiment: string;
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly policy: "greedy" | "look-back" | "feature-selected";
  readonly step_count: number;
  readonly contact_force_peak_n: number;
  readonly intervention_count: number;
  readonly dominant_joint: number;
  readonly quartile_abs_action_mean: readonly [number, number, number, number];
  readonly reward_first: number;
  readonly reward_last: number;
  readonly phi: number;
  readonly traces: readonly NumberTrace[];
};

export type SystemModelResult = {
  readonly records: readonly StateRecord[];
  readonly features: readonly TrajectoryFeatures[];
  readonly counts: {
    readonly silicon_measured: number;
    readonly silicon_predicted: number;
    readonly robotics_measured: number;
    readonly robotics_predicted: number;
  };
};

function siliconConstraints(): Constraints {
  return {
    synthetic: true,
    live: false,
    origin: "fixture",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    level4_writes: false,
    tau_max_nm: null,
  };
}

function deriveClass(evidence: Evidence, fraction: number, frames: number): string | null {
  const matches = evidence.v03.classes.filter((item) => item.fraction === fraction && item.frames === frames);
  if (matches.length !== 1) return null;
  return matches[0]!.name;
}

function excluded(seed: number | null): boolean {
  return seed !== null && FORBIDDEN_NEW_SEEDS.includes(seed as (typeof FORBIDDEN_NEW_SEEDS)[number]);
}

function siliconRecord(input: {
  id: string;
  kind: "measured" | "predicted";
  path: string;
  sha256: string;
  pointer: string;
  observed: SiliconObserved;
  strategy: string;
  outcome: SiliconOutcome;
  uncertainty: string;
  traces: NumberTrace[];
}): StateRecord {
  hasOnlyChannel(input.kind, input.id);
  return {
    id: input.id,
    domain: "silicon",
    evidence_kind: input.kind,
    origin: "fixture",
    origin_label: SILICON_LABEL,
    provenance: { source_path: input.path, source_sha256: input.sha256, pointer: input.pointer },
    x_t: input.observed,
    u_t: { domain: "silicon", strategy: input.strategy },
    y_t: input.outcome,
    c_t: siliconConstraints(),
    e_t: { measured_or_predicted: input.kind, fixture_or_live: "fixture", uncertainty: input.uncertainty },
    traces: input.traces,
  };
}

function measuredStrategy(evidence: Evidence, cell: V03Cell | V02Cell, strategy: StrategyCell, path: string, sha256: string, prefix: string, role: SiliconObserved["role"]): StateRecord {
  const seed = "seed" in cell ? cell.seed : null;
  const fraction = "fraction" in cell ? cell.fraction : null;
  const frames = "frames" in cell ? cell.frames : null;
  const events = "events" in cell ? cell.events : null;
  const workload = "workload" in cell ? cell.workload : "unknown";
  const derived = fraction !== null && frames !== null ? deriveClass(evidence, fraction, frames) : null;
  const pointer = `${prefix}.strategies.${strategy.strategy}.wall_us`;
  return siliconRecord({
    id: `silicon/${path.includes("v03") ? "v03" : "v02"}/${cell.index}/${strategy.strategy}`,
    kind: "measured",
    path,
    sha256,
    pointer,
    observed: {
      domain: "silicon",
      workload_class: workload,
      fraction,
      frames,
      addr_w: cell.addr_w,
      seed,
      events,
      derived_class: derived,
      role,
      historical_seed_excluded_from_new_work: excluded(seed),
    },
    strategy: strategy.strategy,
    outcome: {
      domain: "silicon",
      wall_us: strategy.wall_us,
      cycles: strategy.cycles,
      bit_exact: strategy.bit_exact,
      fmax_mhz: strategy.fmax_mhz,
      outcome_present: true,
    },
    uncertainty: "Wall time is the committed host-cycle count divided by the committed median Fmax. This replay does not re-simulate.",
    traces: [],
  });
}

function contactPeak(steps: readonly TrajectoryStep[]): number {
  let peak = 0;
  for (const step of steps) {
    let sum = 0;
    for (const force of step.contact_forces) sum += force * force;
    const norm = Math.sqrt(sum);
    if (norm > peak) peak = norm;
  }
  return peak;
}

function dominantJoint(steps: readonly TrajectoryStep[]): number {
  const width = steps[0]?.action.length ?? 0;
  let best = 0;
  let bestMean = -1;
  for (let joint = 0; joint < width; joint += 1) {
    let total = 0;
    for (const step of steps) total += Math.abs(step.action[joint] ?? 0);
    const mean = total / steps.length;
    if (mean > bestMean) {
      bestMean = mean;
      best = joint;
    }
  }
  return best;
}

function quartileMeans(steps: readonly TrajectoryStep[], joint: number): [number, number, number, number] {
  const ordered = [...steps].sort((a, b) => a.frame_index - b.frame_index || a.policy.localeCompare(b.policy));
  const means: [number, number, number, number] = [0, 0, 0, 0];
  const n = ordered.length;
  for (let q = 0; q < 4; q += 1) {
    const start = Math.floor((q * n) / 4);
    const end = Math.floor(((q + 1) * n) / 4);
    let total = 0;
    for (let i = start; i < end; i += 1) total += Math.abs(ordered[i]!.action[joint] ?? 0);
    means[q] = end === start ? 0 : total / (end - start);
  }
  return means;
}

function featuresFor(log: TrajectoryLog): TrajectoryFeatures[] {
  const policies = ["greedy", "look-back", "feature-selected"] as const;
  return policies.flatMap((policy) => {
    const steps = log.steps.filter((step) => step.policy === policy).sort((a, b) => a.frame_index - b.frame_index);
    if (steps.length === 0) {
      if (policy === "feature-selected") return [];
      throw new Error(`${log.path} has no ${policy} steps`);
    }
    const joint = dominantJoint(steps);
    const quartiles = quartileMeans(steps, joint);
    const first = steps[0]!.reward;
    const last = steps[steps.length - 1]!.reward;
    const peak = contactPeak(steps);
    const interventions = steps.filter((step) => step.intervention_flag !== "none").length;
    const base = { path: log.path, sha256: log.sha256 };
    const traces = [
      logExtract(base.path, base.sha256, peak, "N", "Peak contact-force norm recomputed from the committed log."),
      logExtract(base.path, base.sha256, interventions, "count", "Intervention flags other than none, counted from the committed log."),
      logExtract(base.path, base.sha256, first, "reward", "First logged reward for this policy."),
      logExtract(base.path, base.sha256, last, "reward", "Last logged reward for this policy."),
      logExtract(base.path, base.sha256, last - first, "phi", "Last reward minus first reward. This is a recomputation from the log, not a new rollout."),
      ...quartiles.map((value) => logExtract(base.path, base.sha256, value, "Nm", "Mean absolute action on the dominant joint inside one quartile of the log. The quartile cut is equal frame bins, not a declared impulse schedule.")),
    ];
    return {
      id: `robotics/features/${log.experiment}/seed${log.seed}/${policy}`,
      path: log.path,
      sha256: log.sha256,
      experiment: log.experiment,
      seed: log.seed,
      disturbance_profile: log.disturbance_profile,
      policy,
      step_count: steps.length,
      contact_force_peak_n: peak,
      intervention_count: interventions,
      dominant_joint: joint,
      quartile_abs_action_mean: quartiles,
      reward_first: first,
      reward_last: last,
      phi: last - first,
      traces,
    };
  });
}

export function buildSystemModel(evidence: Evidence): SystemModelResult {
  const records: StateRecord[] = [];
  for (const cell of evidence.v03.cells) {
    const derived = deriveClass(evidence, cell.fraction, cell.frames);
    if (derived !== cell.workload) {
      throw new Error(`cell ${cell.index} fraction ${cell.fraction} and frames ${cell.frames} derive ${String(derived)}, fixture workload is ${cell.workload}`);
    }
    for (const strategy of [cell.strategies["event-driven"], cell.strategies["n4-full-scan"], cell.strategies.hybrid]) {
      records.push(measuredStrategy(evidence, cell, strategy, evidence.v03.path, evidence.v03.sha256, `cells.${cell.index}`, "held-out-cell"));
    }
  }
  for (const item of evidence.v03.classes) {
    records.push(siliconRecord({
      id: `silicon/v03/prediction/${item.name}`,
      kind: "predicted",
      path: evidence.v03.path,
      sha256: evidence.v03.sha256,
      pointer: `prediction.classes.${item.name}.strategy`,
      observed: {
        domain: "silicon",
        workload_class: item.name,
        fraction: item.fraction,
        frames: item.frames,
        addr_w: null,
        seed: null,
        events: null,
        derived_class: item.name,
        role: "class-definition",
        historical_seed_excluded_from_new_work: false,
      },
      strategy: item.strategy,
      outcome: { domain: "silicon", wall_us: null, cycles: null, bit_exact: null, fmax_mhz: null, outcome_present: false },
      uncertainty: "The frozen selector names a strategy. It does not state a held-out wall-time prediction. Training prior walls are measured costs and are not copied here as a prediction.",
      traces: [],
    }));
  }
  for (const cell of evidence.v02.cells) {
    for (const strategy of [cell.strategies["event-driven"], cell.strategies["n4-full-scan"], cell.strategies.hybrid]) {
      records.push(measuredStrategy(evidence, cell, strategy, evidence.v02.path, evidence.v02.sha256, `cells.${cell.index}`, "evaluation-cell"));
    }
  }
  for (const item of evidence.v02.classes) {
    records.push(siliconRecord({
      id: `silicon/v02/prediction/${item.name}`,
      kind: "predicted",
      path: evidence.v02.path,
      sha256: evidence.v02.sha256,
      pointer: `prediction.classes.${item.name}.strategy`,
      observed: {
        domain: "silicon",
        workload_class: item.name,
        fraction: null,
        frames: null,
        addr_w: null,
        seed: null,
        events: null,
        derived_class: null,
        role: "class-definition",
        historical_seed_excluded_from_new_work: false,
      },
      strategy: item.strategy,
      outcome: { domain: "silicon", wall_us: null, cycles: null, bit_exact: null, fmax_mhz: null, outcome_present: false },
      uncertainty: "v0.2 names hybrid for this class. The fixture does not contain a predicted held-out delta.",
      traces: [],
    }));
  }

  const roboticsConstraints = (tau: number | null): Constraints => ({
    synthetic: true,
    live: false,
    origin: "fixture",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    level4_writes: false,
    tau_max_nm: tau,
  });

  for (const pack of evidence.packs) {
    const tau = pack.pr === 48 ? evidence.tau_max_nm.depth8 : pack.pr === 49 ? evidence.tau_max_nm.followup : evidence.tau_max_nm.controller;
    for (const seed of pack.seeds) {
      for (const [policy, arm] of [["greedy", seed.greedy], ["look-back", seed.look_back]] as const) {
        const pointer = seed.pointer === pack.path ? policy : `${seed.pointer}.${policy === "look-back" ? "look_back" : "greedy"}`;
        records.push({
          id: `robotics/${pack.id}/seed${seed.seed}/${policy}`,
          domain: "robotics",
          evidence_kind: "measured",
          origin: "fixture",
          origin_label: ROBOTICS_LABEL,
          provenance: { source_path: pack.path, source_sha256: pack.sha256, pointer: `${pointer}.phi` },
          x_t: {
            domain: "robotics",
            seed: seed.seed,
            disturbance_profile: seed.disturbance_profile,
            step_count: null,
            contact_force_peak_n: null,
            dominant_joint: null,
            quartile_abs_action_mean: null,
            feature_source: "evidence-arm",
          },
          u_t: { domain: "robotics", policy },
          y_t: {
            domain: "robotics",
            phi: arm.phi,
            final_distance_m: arm.final_distance_m,
            intervention_count: arm.intervention_count,
            safety_stop_count: arm.safety_stop_count,
            mtbi_seconds: arm.mtbi_seconds,
            reward_first: null,
            reward_last: null,
            outcome_present: true,
          },
          c_t: roboticsConstraints(tau),
          e_t: {
            measured_or_predicted: "measured",
            fixture_or_live: "fixture",
            uncertainty: "Committed fixture arm. Not a live Isaac Lab run. No predicted delta is attached to this record.",
          },
          traces: [],
        });
      }
    }
  }

  for (const seed of evidence.transferV1.seeds) {
    for (const [policy, arm, field] of [
      ["selector", seed.selector, "selector"],
      ["greedy", seed.greedy, "greedy"],
      ["look-back", seed.look_back, "look_back"],
    ] as const) {
      records.push({
        id: `robotics/transfer-v1/seed${seed.seed}/${policy}`,
        domain: "robotics",
        evidence_kind: "measured",
        origin: "fixture",
        origin_label: ROBOTICS_LABEL,
        provenance: { source_path: evidence.transferV1.path, source_sha256: evidence.transferV1.sha256, pointer: `seeds.${evidence.transferV1.seeds.indexOf(seed)}.${field}.phi` },
        x_t: {
          domain: "robotics",
          seed: seed.seed,
          disturbance_profile: seed.disturbance_profile,
          step_count: null,
          contact_force_peak_n: null,
          dominant_joint: null,
          quartile_abs_action_mean: null,
          feature_source: "transfer-arm",
        },
        u_t: { domain: "robotics", policy },
        y_t: {
          domain: "robotics",
          phi: arm.phi,
          final_distance_m: arm.final_distance_m,
          intervention_count: arm.intervention_count,
          safety_stop_count: arm.safety_stop_count,
          mtbi_seconds: arm.mtbi_seconds,
          reward_first: null,
          reward_last: null,
          outcome_present: true,
        },
        c_t: roboticsConstraints(evidence.transferV1.tau_max_nm),
        e_t: {
          measured_or_predicted: "measured",
          fixture_or_live: "fixture",
          uncertainty: "v1 transfer arm. The per-step log for this seed is not in the repository, so disturbance features are not derived here.",
        },
        traces: [],
      });
    }
  }

  if (evidence.v2.present && evidence.v2.sha256 && evidence.v2.tau_max_nm !== null) {
    for (const seed of evidence.v2.seeds) {
      const arms = [
        ["selector", seed.selector, "selector"],
        ["greedy", seed.greedy, "always_greedy"],
        ["look-back", seed.look_back, "always_look_back"],
      ] as const;
      for (const [policy, arm, field] of arms) {
        records.push({
          id: `robotics/transfer-v2/seed${seed.seed}/${policy}`,
          domain: "robotics",
          evidence_kind: "measured",
          origin: "fixture",
          origin_label: ROBOTICS_LABEL,
          provenance: { source_path: evidence.v2.path, source_sha256: evidence.v2.sha256, pointer: `seeds.${seed.index}.${field}.phi` },
          x_t: {
            domain: "robotics",
            seed: seed.seed,
            disturbance_profile: seed.disturbance_profile,
            step_count: null,
            contact_force_peak_n: null,
            dominant_joint: null,
            quartile_abs_action_mean: null,
            feature_source: "transfer-arm",
          },
          u_t: { domain: "robotics", policy },
          y_t: {
            domain: "robotics",
            phi: arm.phi,
            final_distance_m: arm.final_error_m,
            intervention_count: arm.interventions,
            safety_stop_count: arm.safety_stops,
            mtbi_seconds: arm.mtbi_seconds,
            reward_first: null,
            reward_last: null,
            outcome_present: true,
          },
          c_t: roboticsConstraints(evidence.v2.tau_max_nm),
          e_t: {
            measured_or_predicted: "measured",
            fixture_or_live: "fixture",
            uncertainty: "v2 transfer arm from the committed fixture. Seeds 101, 103, and 107 are already used. This record is not a new rollout.",
          },
          traces: [],
        });
      }
    }
  }

  const features = evidence.trajectories.flatMap(featuresFor);
  for (const feature of features) {
    records.push({
      id: feature.id,
      domain: "robotics",
      evidence_kind: "measured",
      origin: "fixture",
      origin_label: ROBOTICS_LABEL,
      provenance: { source_path: feature.path, source_sha256: feature.sha256, pointer: "log" },
      x_t: {
        domain: "robotics",
        seed: feature.seed,
        disturbance_profile: feature.disturbance_profile,
        step_count: feature.step_count,
        contact_force_peak_n: feature.contact_force_peak_n,
        dominant_joint: feature.dominant_joint,
        quartile_abs_action_mean: feature.quartile_abs_action_mean,
        feature_source: "trajectory-log",
      },
      u_t: { domain: "robotics", policy: feature.policy },
      y_t: {
        domain: "robotics",
        phi: feature.phi,
        final_distance_m: null,
        intervention_count: feature.intervention_count,
        safety_stop_count: null,
        mtbi_seconds: null,
        reward_first: feature.reward_first,
        reward_last: feature.reward_last,
        outcome_present: true,
      },
      c_t: roboticsConstraints(null),
      e_t: {
        measured_or_predicted: "measured",
        fixture_or_live: "fixture",
        uncertainty: "Features are recomputed from logged actions, contact forces, rewards, and intervention flags. They are not a hand-written impulse schedule.",
      },
      traces: feature.traces,
    });
  }

  for (const record of records) hasOnlyChannel(record.evidence_kind, record.id);
  const count = (domain: "silicon" | "robotics", kind: "measured" | "predicted") =>
    records.filter((record) => record.domain === domain && record.evidence_kind === kind).length;
  return {
    records,
    features,
    counts: {
      silicon_measured: count("silicon", "measured"),
      silicon_predicted: count("silicon", "predicted"),
      robotics_measured: count("robotics", "measured"),
      robotics_predicted: count("robotics", "predicted"),
    },
  };
}
