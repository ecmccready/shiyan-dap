/**
 * Robotics domain adapter for adaptive model discovery.
 * Fits a residual-bin table from measured robotics fixtures only.
 * The dual-step plant schedule is read from disturbance_profiles.schedule.
 * This file does not read a class table and does not write into Level 4.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROBOTICS_LABEL } from "../constants";
import type { Evidence } from "../evidence";
import { rankPlannerEstimates, type RankedEstimate } from "../experiment-planner";
import { seal, sha256Text, stableJson } from "../hash";
import type { SystemModelResult } from "../system-model";
import { torqueAwareLaw } from "../../../trajectory/isaaclab-controller";
import {
  parseIsaacPrereg,
  simulateChosenPolicy,
  type ChosenPolicyReport,
  type ConstantHold,
  type IsaacPrereg,
  type IsaacStepTrace,
} from "../../../trajectory/isaaclab";

export const PLAN_PATH = "fixtures/capability/adaptive-model-discovery-v1-plan.json";
export const FIXTURE_PATH = "fixtures/capability/adaptive-model-discovery-v1.json";
export const REPLAY_COMMAND = "npm run discovery:robotics";
export const CHECK_COMMAND = "npm run check:adaptive-model-discovery";
export const MIN_BIN_SAMPLES = 40;
export const PHI_EFFECT_MIN = 0.005;
export const PHI_NONINFERIORITY_MARGIN = 0.002;
export const COMPUTE_REDUCTION_MIN = 0.25;
export const INTERVENTION_RATE_GAP = 0.05;
export const LOOKBACK_DEPTH = 8;
export const CORRECTNESS_MAX_M = 0.05;
export const TAU_MAX_NM = 25;

const PLANT_PREREG = "fixtures/trajectory/isaaclab-prereg.json";
const DUAL_STEP_PREREG = "fixtures/capability/transfer-silicon-to-robotics-v2-prereg.json";
const CONTROLLER_PREREG = "fixtures/trajectory/isaaclab-controller-prereg.json";

const CONFIDENCE_FORMULA =
  "sample = min(n) / (min(n) + 40). On abstain, confidence = sample * width / (width + overlap + |reward-delta gap|). On a reward-delta choice, confidence = min(1, sample + |reward-delta gap| / (|reward-delta gap| + width)). On an intervention-rate choice, confidence = min(1, sample + |rate gap|). width is the wider 10th-to-90th reward-delta interval. overlap is the shared length of those two intervals.";

export type Family = "lateral-impulse-then-chirp" | "lateral-dual-step";

export type ObservedStep = {
  readonly residual_peak_nm: number;
  readonly contact_force_n: number;
  readonly tracking_error_m: number;
  readonly action_abs_mean_nm: number;
  readonly reward: number;
  readonly intervention_flag: string;
};

export type BinId = "low" | "high";
export type BinChoice = "greedy" | "look-back" | "abstain";

export type ResidualBin = {
  readonly id: BinId;
  readonly residual_rule: string;
  readonly n_greedy: number;
  readonly n_look_back: number;
  readonly step_share: number;
  readonly greedy_reward_delta_mean: number;
  readonly look_back_reward_delta_mean: number;
  readonly greedy_reward_delta_p10: number;
  readonly greedy_reward_delta_p90: number;
  readonly look_back_reward_delta_p10: number;
  readonly look_back_reward_delta_p90: number;
  readonly greedy_intervention_rate: number;
  readonly look_back_intervention_rate: number;
  readonly greedy_safety_stop_rate: number;
  readonly look_back_safety_stop_rate: number;
  readonly previous_contact_mean_n: number;
  readonly previous_tracking_error_mean_m: number;
  readonly previous_action_abs_mean_nm: number;
  readonly intervals_overlap: boolean;
  readonly intervention_rate_gap: number;
  readonly decision_basis: "abstain" | "reward-delta" | "intervention-rate";
  readonly decision: BinChoice;
  readonly confidence: number;
};

export type TrainingEpisode = {
  readonly seed: number;
  readonly family: Family;
  readonly disturbance_profile: string;
  readonly source_path: string;
  readonly source_sha256: string;
  readonly system_model_ids: readonly string[];
  readonly steps_per_policy: number;
  readonly greedy_phi: number;
  readonly look_back_phi: number;
  readonly delta_phi_look_back_minus_greedy: number;
  readonly greedy_interventions: number;
  readonly look_back_interventions: number;
  readonly greedy_safety_stops: number;
  readonly look_back_safety_stops: number;
  readonly greedy_final_error_m: number;
  readonly look_back_final_error_m: number;
  readonly replay_matches_fixture: true;
};

export type ModelParameters = {
  readonly format: "adaptive-model-discovery-parameters-v1";
  readonly min_samples_per_policy: typeof MIN_BIN_SAMPLES;
  readonly residual_median_nm: number;
  readonly low_rule: "previous residual_peak_nm < residual_median_nm";
  readonly high_rule: "previous residual_peak_nm >= residual_median_nm";
  readonly latency_steps: 1;
  readonly signals: readonly ["residual_peak_nm", "contact_force_n", "tracking_error_m", "action_abs_mean_nm", "reward", "intervention_flag"];
  readonly decision_signal: "residual_peak_nm of the previous completed step";
  readonly confidence_formula: typeof CONFIDENCE_FORMULA;
  readonly abstain_fallback: "look-back";
  readonly bins: readonly ResidualBin[];
  readonly training_seeds: readonly number[];
  readonly training_step_rows: number;
  readonly episodes: readonly TrainingEpisode[];
};

export type FittedModel = {
  readonly parameters: ModelParameters;
  readonly model_sha256: string;
  readonly relationships: readonly string[];
  readonly provenance: readonly { readonly path: string; readonly sha256: string }[];
  readonly ranked: readonly RankedEstimate[];
  readonly targeted_id: string;
  readonly targeted_summary: string;
};

export type StepDecision = {
  readonly policy: "greedy" | "look-back";
  readonly abstain: boolean;
  readonly confidence: number;
  readonly bin_id: BinId | "no-history";
  readonly reason: string;
  readonly fallback: "look-back";
};

type ArmFacts = {
  readonly phi: number;
  readonly final_m: number;
  readonly interventions: number;
  readonly safety_stops: number;
};

type EpisodeRef = {
  readonly seed: number;
  readonly family: Family;
  readonly disturbance_profile: string;
  readonly source_path: string;
  readonly greedy: ArmFacts;
  readonly look_back: ArmFacts;
};

const r4 = (n: number) => Number(n.toFixed(4));
const r6 = (n: number) => Number(n.toFixed(6));

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) throw new Error("percentile of an empty sample");
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index]!;
}

function lowerMedian(sorted: readonly number[]): number {
  if (sorted.length === 0) throw new Error("median of an empty sample");
  return sorted[Math.floor((sorted.length - 1) / 2)]!;
}

function familyOf(profile: string): Family {
  if (profile.endsWith(".lateral-impulse-then-chirp") || profile.endsWith("lateral-impulse-then-chirp")) return "lateral-impulse-then-chirp";
  if (profile.endsWith(".lateral-dual-step") || profile.endsWith("lateral-dual-step")) return "lateral-dual-step";
  throw new Error(`profile ${profile} is outside the two measured robotics families used for fitting`);
}

function rate(flags: readonly boolean[]): number {
  if (flags.length === 0) return 0;
  return r6(flags.filter(Boolean).length / flags.length);
}

function fileHash(root: string, rel: string, evidence: Evidence): string {
  const text = readFileSync(join(root, rel), "utf8");
  const hash = sha256Text(text);
  const known = evidence.files[rel];
  if (known !== undefined && known !== hash) throw new Error(`hash drifted for ${rel}`);
  return hash;
}

function loadDualSchedule(root: string): { noise: number; impulse: ConstantHold; holds: ConstantHold[]; chirp: IsaacPrereg["chirp"] } {
  const value = JSON.parse(readFileSync(join(root, DUAL_STEP_PREREG), "utf8")) as {
    disturbance_profiles?: {
      schedule?: {
        noise_scale_nm?: number;
        holds?: { start_step: number; end_step: number; amplitude_nm: number; waveform: string; joint?: number }[];
        chirp?: { amplitude_nm?: number; parser_window?: { start_step: number; end_step: number; joint: number; f0_hz: number; f_slope_hz_per_step: number } };
      };
    };
  };
  const schedule = value.disturbance_profiles?.schedule;
  if (!schedule || !Array.isArray(schedule.holds) || !schedule.chirp?.parser_window) {
    throw new Error("dual-step plant schedule is missing from the committed prereg");
  }
  for (const key of ["mapping", "class_assignment", "strategy_map", "classes"]) {
    if (Object.prototype.hasOwnProperty.call(schedule, key)) throw new Error("plant loader refused a class field");
  }
  const constants = schedule.holds.filter((hold) => hold.waveform === "constant");
  const large = constants.filter((hold) => hold.amplitude_nm >= 1).sort((a, b) => a.start_step - b.start_step);
  const first = large[0];
  if (!first) throw new Error("dual-step schedule has no constant hold");
  const impulse: ConstantHold = {
    start_step: first.start_step,
    end_step: first.end_step,
    joint: first.joint ?? 1,
    amplitude_nm: first.amplitude_nm,
  };
  const holds = constants
    .filter((hold) => hold !== first)
    .map((hold) => ({
      start_step: hold.start_step,
      end_step: hold.end_step,
      joint: hold.joint ?? 1,
      amplitude_nm: hold.amplitude_nm,
    }));
  const window = schedule.chirp.parser_window;
  return {
    noise: Number(schedule.noise_scale_nm),
    impulse,
    holds,
    chirp: {
      start_step: window.start_step,
      end_step: window.end_step,
      joint: window.joint,
      amplitude_nm: Number(schedule.chirp.amplitude_nm),
      f0_hz: window.f0_hz,
      f_slope_hz_per_step: window.f_slope_hz_per_step,
    },
  };
}

export function projectPlant(root: string, seed: number, family: Family): { prereg: IsaacPrereg; holds: ConstantHold[] } {
  const text = JSON.parse(readFileSync(join(root, PLANT_PREREG), "utf8")) as Record<string, unknown>;
  text.seed = seed;
  text.disturbance_profile = `seed-${seed}.${family}`;
  if (family === "lateral-dual-step") {
    const dual = loadDualSchedule(root);
    text.noise_scale_quiet_nm = dual.noise;
    text.noise_scale_chirp_nm = dual.noise;
    text.impulse = { ...dual.impulse };
    text.chirp = { ...(text.chirp as object), ...dual.chirp };
    const parsed = parseIsaacPrereg(text);
    if (parsed.chirp.amplitude_nm !== 0 || parsed.impulse.amplitude_nm !== 7) throw new Error("dual-step plant projection drifted");
    return { prereg: parsed, holds: dual.holds };
  }
  const parsed = parseIsaacPrereg(text);
  if (parsed.impulse.amplitude_nm !== 7 || parsed.chirp.amplitude_nm !== 2.5) throw new Error("impulse-chirp plant projection drifted");
  return { prereg: parsed, holds: [] };
}

function trainingEpisodes(evidence: Evidence): EpisodeRef[] {
  const rows: EpisodeRef[] = [];
  for (const seed of evidence.transferV1.seeds) {
    rows.push({
      seed: seed.seed,
      family: familyOf(seed.disturbance_profile),
      disturbance_profile: seed.disturbance_profile,
      source_path: evidence.transferV1.path,
      greedy: { phi: seed.greedy.phi, final_m: seed.greedy.final_distance_m, interventions: seed.greedy.intervention_count, safety_stops: seed.greedy.safety_stop_count ?? 0 },
      look_back: { phi: seed.look_back.phi, final_m: seed.look_back.final_distance_m, interventions: seed.look_back.intervention_count, safety_stops: seed.look_back.safety_stop_count ?? 0 },
    });
  }
  for (const seed of evidence.v2.seeds) {
    rows.push({
      seed: seed.seed,
      family: familyOf(seed.disturbance_profile),
      disturbance_profile: seed.disturbance_profile,
      source_path: evidence.v2.path,
      greedy: { phi: seed.greedy.phi, final_m: seed.greedy.final_error_m, interventions: seed.greedy.interventions, safety_stops: seed.greedy.safety_stops },
      look_back: { phi: seed.look_back.phi, final_m: seed.look_back.final_error_m, interventions: seed.look_back.interventions, safety_stops: seed.look_back.safety_stops },
    });
  }
  for (const seed of evidence.featureSelected.seeds) {
    rows.push({
      seed: seed.seed,
      family: familyOf(seed.disturbance_profile),
      disturbance_profile: seed.disturbance_profile,
      source_path: evidence.featureSelected.path,
      greedy: { phi: seed.greedy.phi, final_m: seed.greedy.final_error_m, interventions: seed.greedy.interventions, safety_stops: seed.greedy.safety_stops },
      look_back: { phi: seed.look_back.phi, final_m: seed.look_back.final_error_m, interventions: seed.look_back.interventions, safety_stops: seed.look_back.safety_stops },
    });
  }
  if (!evidence.v2.present || !evidence.featureSelected.present) throw new Error("fitting requires the committed v2 and feature-selected fixtures");
  if (rows.length < 3) throw new Error("fitting requires the measured robotics arms");
  for (const row of rows) {
    if (row.seed === 9 || row.seed === 13) throw new Error("training must not touch seeds 9 or 13");
  }
  return rows;
}

function modelIds(model: SystemModelResult, seed: number, phi: number, policy: "greedy" | "look-back"): string[] {
  const ids: string[] = [];
  for (const record of model.records) {
    if (record.domain !== "robotics" || record.x_t.domain !== "robotics" || record.u_t.domain !== "robotics" || record.y_t.domain !== "robotics") continue;
    if (record.x_t.seed !== seed || record.u_t.policy !== policy || record.y_t.phi === null) continue;
    if (Number(record.y_t.phi.toFixed(4)) === phi) ids.push(record.id);
  }
  for (const feature of model.features) {
    if (feature.seed === seed && feature.policy === policy && Number(feature.phi.toFixed(4)) === phi) ids.push(feature.id);
  }
  return ids;
}

function assertReplay(report: ChosenPolicyReport, arm: ArmFacts, label: string): void {
  const same = report.phi === arm.phi
    && report.final_distance_m === arm.final_m
    && report.intervention_count === arm.interventions
    && report.safety_stop_count === arm.safety_stops;
  if (!same) {
    throw new Error(`${label} replay does not match the committed fixture: ${JSON.stringify({ replay: report, fixture: arm })}`);
  }
}

type StepRow = {
  readonly policy: "greedy" | "look-back";
  readonly residual_peak_nm: number;
  readonly contact_force_n: number;
  readonly tracking_error_m: number;
  readonly action_abs_mean_nm: number;
  readonly reward_delta: number;
  readonly intervened: boolean;
  readonly safety_stop: boolean;
};

function residualPeak(values: readonly number[]): number {
  let peak = 0;
  for (const value of values) peak = Math.max(peak, Math.abs(value));
  return peak;
}

function rowsFromTraces(traces: readonly IsaacStepTrace[], policy: "greedy" | "look-back", contactLimit: number): StepRow[] {
  const rows: StepRow[] = [];
  for (let index = 1; index < traces.length; index += 1) {
    const previous = traces[index - 1]!;
    const current = traces[index]!;
    if (previous.policy !== policy || current.policy !== policy) throw new Error("trace policy drifted");
    let action = 0;
    for (const value of previous.tau_cmd) action += Math.abs(value);
    const contact = Math.hypot(previous.contact_force[0] ?? 0, previous.contact_force[1] ?? 0, previous.contact_force[2] ?? 0);
    rows.push({
      policy,
      residual_peak_nm: residualPeak(previous.unexplained),
      contact_force_n: contact,
      tracking_error_m: previous.distance_m,
      action_abs_mean_nm: action / previous.tau_cmd.length,
      reward_delta: current.reward - previous.reward,
      intervened: current.intervention_flag !== "none",
      safety_stop: Math.hypot(current.contact_force[0] ?? 0, current.contact_force[1] ?? 0, current.contact_force[2] ?? 0) > contactLimit,
    });
  }
  return rows;
}

type BinDraft = {
  readonly reward: number[];
  readonly intervened: boolean[];
  readonly safety: boolean[];
  readonly contact: number[];
  readonly tracking: number[];
  readonly action: number[];
};

function emptyDraft(): BinDraft {
  return { reward: [], intervened: [], safety: [], contact: [], tracking: [], action: [] };
}

function finishBin(id: BinId, rule: string, greedy: BinDraft, look: BinDraft, total: number): ResidualBin {
  const gReward = [...greedy.reward].sort((a, b) => a - b);
  const lReward = [...look.reward].sort((a, b) => a - b);
  const nG = gReward.length;
  const nL = lReward.length;
  const gMean = r6(mean(gReward));
  const lMean = r6(mean(lReward));
  const gP10 = nG === 0 ? 0 : r6(percentile(gReward, 10));
  const gP90 = nG === 0 ? 0 : r6(percentile(gReward, 90));
  const lP10 = nL === 0 ? 0 : r6(percentile(lReward, 10));
  const lP90 = nL === 0 ? 0 : r6(percentile(lReward, 90));
  const overlap = nG > 0 && nL > 0 && gP10 <= lP90 && lP10 <= gP90;
  const gRate = rate(greedy.intervened);
  const lRate = rate(look.intervened);
  const rateGap = r6(Math.abs(gRate - lRate));
  const enough = nG >= MIN_BIN_SAMPLES && nL >= MIN_BIN_SAMPLES;
  const rewardSeparated = enough && !overlap;
  const interventionSeparated = enough && rateGap >= INTERVENTION_RATE_GAP;
  let decision: BinChoice = "abstain";
  let decision_basis: ResidualBin["decision_basis"] = "abstain";
  if (interventionSeparated && gRate > lRate) {
    decision = "look-back";
    decision_basis = "intervention-rate";
  } else if (interventionSeparated && lRate > gRate && rewardSeparated && gMean > lMean) {
    decision = "greedy";
    decision_basis = "reward-delta";
  } else if (rewardSeparated && gMean > lMean && gRate <= lRate) {
    decision = "greedy";
    decision_basis = "reward-delta";
  } else if (rewardSeparated && lMean > gMean && lRate <= gRate) {
    decision = "look-back";
    decision_basis = "reward-delta";
  }
  const nStar = Math.min(nG, nL);
  const sample = nStar / (nStar + MIN_BIN_SAMPLES);
  const width = Math.max(gP90 - gP10, lP90 - lP10, 1e-12);
  const gap = Math.abs(gMean - lMean);
  const overlapWidth = Math.max(0, Math.min(gP90, lP90) - Math.max(gP10, lP10));
  const confidence = decision === "abstain"
    ? r6(sample * width / (width + overlapWidth + gap))
    : decision_basis === "intervention-rate"
      ? r6(Math.min(1, sample + rateGap))
      : r6(Math.min(1, sample + gap / (gap + width)));
  const covariates = [...greedy.contact, ...look.contact];
  return {
    id,
    residual_rule: rule,
    n_greedy: nG,
    n_look_back: nL,
    step_share: r6((nG + nL) / total),
    greedy_reward_delta_mean: gMean,
    look_back_reward_delta_mean: lMean,
    greedy_reward_delta_p10: gP10,
    greedy_reward_delta_p90: gP90,
    look_back_reward_delta_p10: lP10,
    look_back_reward_delta_p90: lP90,
    greedy_intervention_rate: gRate,
    look_back_intervention_rate: lRate,
    greedy_safety_stop_rate: rate(greedy.safety),
    look_back_safety_stop_rate: rate(look.safety),
    previous_contact_mean_n: r6(mean(covariates)),
    previous_tracking_error_mean_m: r6(mean([...greedy.tracking, ...look.tracking])),
    previous_action_abs_mean_nm: r6(mean([...greedy.action, ...look.action])),
    intervals_overlap: overlap,
    intervention_rate_gap: rateGap,
    decision_basis,
    decision,
    confidence,
  };
}

function relationshipsOf(parameters: ModelParameters): string[] {
  const lines: string[] = [];
  const byFamily = (family: Family) => parameters.episodes.filter((episode) => episode.family === family);
  for (const family of ["lateral-dual-step", "lateral-impulse-then-chirp"] as const) {
    const rows = byFamily(family);
    const look = r4(mean(rows.map((row) => row.look_back_phi)));
    const greedy = r4(mean(rows.map((row) => row.greedy_phi)));
    const lookInt = r4(mean(rows.map((row) => row.look_back_interventions)));
    const greedyInt = r4(mean(rows.map((row) => row.greedy_interventions)));
    lines.push(
      `${family}: ${rows.length} committed seeds, mean Φ look-back ${look}, mean Φ greedy ${greedy}, mean interventions look-back ${lookInt}, mean interventions greedy ${greedyInt}.`,
    );
  }
  lines.push(`Residual median used as the bin cut: ${parameters.residual_median_nm} Nm. The cut is the lower median of previous-step residual peaks on the training replays.`);
  for (const bin of parameters.bins) {
    lines.push(
      `${bin.id} residual (${bin.residual_rule}): n greedy ${bin.n_greedy}, n look-back ${bin.n_look_back}, step share ${bin.step_share}. Mean reward delta greedy ${bin.greedy_reward_delta_mean}, look-back ${bin.look_back_reward_delta_mean}. 10th–90th greedy [${bin.greedy_reward_delta_p10}, ${bin.greedy_reward_delta_p90}], look-back [${bin.look_back_reward_delta_p10}, ${bin.look_back_reward_delta_p90}]. Reward-delta intervals overlap: ${String(bin.intervals_overlap)}. Intervention rate greedy ${bin.greedy_intervention_rate}, look-back ${bin.look_back_intervention_rate}, gap ${bin.intervention_rate_gap}. Previous-step mean contact ${bin.previous_contact_mean_n} N, tracking error ${bin.previous_tracking_error_mean_m} m, |action| ${bin.previous_action_abs_mean_nm} Nm. Decision ${bin.decision} on ${bin.decision_basis}, confidence ${bin.confidence}.`,
    );
  }
  return lines;
}

function estimatesFor(bins: readonly ResidualBin[]): RankedEstimate[] {
  const estimates = bins.map((bin) => {
    const information_gain = bin.decision === "abstain"
      ? r6(0.35 + 0.55 * (0.5 + 0.5 * bin.step_share))
      : r6(0.25 + 0.2 * bin.step_share);
    const uncertainty = bin.decision === "abstain" ? 0.8 : 0.3;
    return {
      id: `residual-${bin.id}-recovery`,
      information_gain,
      execution_cost: 0.45,
      risk: 0.22,
      uncertainty,
      summary: bin.decision === "abstain"
        ? `Can greedy replace look-back in the ${bin.id} residual region without a Φ or correctness loss, and with fewer depth-8 look-back evaluations? Training reward-delta intervals overlap there (n ${bin.n_greedy}/${bin.n_look_back}, step share ${bin.step_share}, intervention rates ${bin.greedy_intervention_rate} and ${bin.look_back_intervention_rate}). The selector abstains and uses look-back until a fresh measurement separates that region.`
        : `Training assigns ${bin.decision} in the ${bin.id} residual bin on ${bin.decision_basis} (step share ${bin.step_share}, intervention-rate gap ${bin.intervention_rate_gap}). The open question is whether that assignment holds on fresh seeds of both measured profiles.`,
    };
  });
  return rankPlannerEstimates(estimates);
}

export function fitAdaptiveModel(root: string, evidence: Evidence, model: SystemModelResult): FittedModel {
  const law = torqueAwareLaw();
  if (law.mode !== "torque-aware-damping" || law.kp_applied !== 20 || law.kd_applied !== 1.5) {
    throw new Error("fitting uses the committed torque-aware law");
  }
  const episodes: TrainingEpisode[] = [];
  const samples: StepRow[] = [];
  for (const episode of trainingEpisodes(evidence)) {
    const projected = projectPlant(root, episode.seed, episode.family);
    if (projected.prereg.tau_max_nm !== TAU_MAX_NM || projected.prereg.lookback_window !== LOOKBACK_DEPTH) {
      throw new Error("plant torque limit or look-back depth drifted");
    }
    const greedy = simulateChosenPolicy(projected.prereg, "greedy", law, projected.holds);
    const look = simulateChosenPolicy(projected.prereg, "look-back", law, projected.holds);
    assertReplay(greedy.report, episode.greedy, `seed ${episode.seed} greedy`);
    assertReplay(look.report, episode.look_back, `seed ${episode.seed} look-back`);
    const ids = [
      ...modelIds(model, episode.seed, episode.greedy.phi, "greedy"),
      ...modelIds(model, episode.seed, episode.look_back.phi, "look-back"),
    ];
    if (ids.length < 2) throw new Error(`SystemModel is missing measured arms for seed ${episode.seed}`);
    const source_sha256 = evidence.files[episode.source_path];
    if (!source_sha256) throw new Error(`no fixture hash for ${episode.source_path}`);
    episodes.push({
      seed: episode.seed,
      family: episode.family,
      disturbance_profile: episode.disturbance_profile,
      source_path: episode.source_path,
      source_sha256,
      system_model_ids: ids,
      steps_per_policy: projected.prereg.steps,
      greedy_phi: episode.greedy.phi,
      look_back_phi: episode.look_back.phi,
      delta_phi_look_back_minus_greedy: r4(episode.look_back.phi - episode.greedy.phi),
      greedy_interventions: episode.greedy.interventions,
      look_back_interventions: episode.look_back.interventions,
      greedy_safety_stops: episode.greedy.safety_stops,
      look_back_safety_stops: episode.look_back.safety_stops,
      greedy_final_error_m: episode.greedy.final_m,
      look_back_final_error_m: episode.look_back.final_m,
      replay_matches_fixture: true,
    });
    samples.push(...rowsFromTraces(greedy.traces, "greedy", projected.prereg.contact_force_limit_n));
    samples.push(...rowsFromTraces(look.traces, "look-back", projected.prereg.contact_force_limit_n));
  }
  const residuals = samples.map((row) => row.residual_peak_nm).sort((a, b) => a - b);
  const median = r6(lowerMedian(residuals));
  const buckets = {
    low: { greedy: emptyDraft(), look: emptyDraft() },
    high: { greedy: emptyDraft(), look: emptyDraft() },
  };
  for (const row of samples) {
    const id: BinId = row.residual_peak_nm < median ? "low" : "high";
    const draft = row.policy === "greedy" ? buckets[id].greedy : buckets[id].look;
    draft.reward.push(row.reward_delta);
    draft.intervened.push(row.intervened);
    draft.safety.push(row.safety_stop);
    draft.contact.push(row.contact_force_n);
    draft.tracking.push(row.tracking_error_m);
    draft.action.push(row.action_abs_mean_nm);
  }
  const bins = [
    finishBin("low", `previous residual_peak_nm < ${median}`, buckets.low.greedy, buckets.low.look, samples.length),
    finishBin("high", `previous residual_peak_nm >= ${median}`, buckets.high.greedy, buckets.high.look, samples.length),
  ];
  const provenancePaths = [
    PLANT_PREREG,
    DUAL_STEP_PREREG,
    CONTROLLER_PREREG,
    evidence.transferV1.path,
    evidence.v2.path,
    evidence.featureSelected.path,
  ];
  const provenance = provenancePaths.map((path) => ({ path, sha256: fileHash(root, path, evidence) }));
  const parameters: ModelParameters = {
    format: "adaptive-model-discovery-parameters-v1",
    min_samples_per_policy: MIN_BIN_SAMPLES,
    residual_median_nm: median,
    low_rule: "previous residual_peak_nm < residual_median_nm",
    high_rule: "previous residual_peak_nm >= residual_median_nm",
    latency_steps: 1,
    signals: ["residual_peak_nm", "contact_force_n", "tracking_error_m", "action_abs_mean_nm", "reward", "intervention_flag"],
    decision_signal: "residual_peak_nm of the previous completed step",
    confidence_formula: CONFIDENCE_FORMULA,
    abstain_fallback: "look-back",
    bins,
    training_seeds: episodes.map((episode) => episode.seed),
    training_step_rows: samples.length,
    episodes,
  };
  const ranked = estimatesFor(bins);
  const chosen = ranked[0];
  if (!chosen) throw new Error("planner returned no candidate");
  return {
    parameters,
    model_sha256: sha256Text(stableJson(parameters)),
    relationships: relationshipsOf(parameters),
    provenance,
    ranked,
    targeted_id: chosen.id,
    targeted_summary: chosen.summary,
  };
}

export function selectAdaptiveRecovery(parameters: ModelParameters, history: readonly ObservedStep[]): StepDecision {
  if (parameters.abstain_fallback !== "look-back") throw new Error("abstain fallback drifted");
  if (history.length === 0) {
    return {
      policy: "look-back",
      abstain: true,
      confidence: 0,
      bin_id: "no-history",
      reason: "No completed step yet, so the residual bin is unknown. Abstain and use look-back.",
      fallback: "look-back",
    };
  }
  const previous = history[history.length - 1]!;
  if (!Number.isFinite(previous.residual_peak_nm)) throw new Error("previous residual is not finite");
  const id: BinId = previous.residual_peak_nm < parameters.residual_median_nm ? "low" : "high";
  const bin = parameters.bins.find((item) => item.id === id);
  if (!bin) throw new Error(`missing residual bin ${id}`);
  if (bin.decision === "abstain") {
    return {
      policy: "look-back",
      abstain: true,
      confidence: bin.confidence,
      bin_id: id,
      reason: `The ${id} residual bin does not separate the two policies. Abstain and use look-back.`,
      fallback: "look-back",
    };
  }
  return {
    policy: bin.decision,
    abstain: false,
    confidence: bin.confidence,
    bin_id: id,
    reason: `The ${id} residual bin assigns ${bin.decision} from the frozen training table.`,
    fallback: "look-back",
  };
}

export function countLookbackCompute(traces: readonly IsaacStepTrace[], depth = LOOKBACK_DEPTH): {
  lookback_steps: number;
  greedy_steps: number;
  lookback_depth8_evaluations: number;
  lookback_joint_additions: number;
} {
  let lookback_steps = 0;
  let greedy_steps = 0;
  let lookback_depth8_evaluations = 0;
  let lookback_joint_additions = 0;
  for (const step of traces) {
    if (step.policy === "look-back") {
      lookback_steps += 1;
      if (step.window_depth === depth) lookback_depth8_evaluations += 1;
      if (step.window_depth > 0) lookback_joint_additions += step.window_depth * 7;
    } else if (step.policy === "greedy") {
      greedy_steps += 1;
    } else {
      throw new Error(`unexpected recovery ${step.policy}`);
    }
  }
  return { lookback_steps, greedy_steps, lookback_depth8_evaluations, lookback_joint_additions };
}

export function reductionFraction(baseline: number, candidate: number): number {
  if (!(baseline > 0)) return 0;
  return r6((baseline - candidate) / baseline);
}

export const LABEL = ROBOTICS_LABEL;

export function hashParameters(parameters: ModelParameters): string {
  return sha256Text(stableJson(parameters));
}

export function sealFixture(body: Record<string, unknown>): { text: string; fixture_sha256: string } {
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, fixture_sha256: sealed.hash };
}
