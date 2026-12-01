/**
 * Diagnosis of the depth-8 seed-21 rejection.
 *
 * Every figure is recomputed from the committed prereg and the fixture plant.
 * Seed 34 is not rolled out here. Seeds 9 and 13 are not used.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { lookbackPayoff } from "../level4/roe-lookback";
import { parseIsaacFollowupPrereg, type FollowupEvidence } from "./isaaclab-followup";
import {
  buildIsaacEvidence,
  measureIsaacLerobot,
  parseIsaacPrereg,
  sha256Text,
  simulateIsaacFixture,
  traceIsaacFixture,
  type IsaacPrereg,
  type IsaacStepTrace,
  type LookbackCompensation,
} from "./isaaclab";
import { ISAACLAB_FIXTURE_LABEL } from "./labels";
import { failureStateReduction, policyPaths } from "./metrics";
import { trajectoryLookback } from "./roe-adapter";
import { ingestJsonl } from "./schema";

const r6 = (n: number) => Number(n.toFixed(6));
const show = (n: number | null) => JSON.stringify(n);

const BLANK_HASHES = {
  prereg_sha256: "",
  isaac_style_jsonl_sha256: "",
  lerobot_jsonl_sha256: "",
  observation_sequence_sha256: "",
  policy_actions_sha256: "",
  intervention_events_sha256: "",
  root_sha256: "",
};

type ProbeRow = {
  kind: string;
  lookback_window: number;
  range_max_nm: number | null;
  delta_phi: number | null;
  look_phi: number | null;
  greedy_phi: number | null;
  look_dist: number;
  greedy_dist: number;
  look_reward: number;
  greedy_reward: number;
  look_correct: boolean;
  look_interventions: number;
  greedy_interventions: number;
  step198_look: number;
  step199_look: number;
  step198_greedy: number;
  step199_greedy: number;
};

function vary(
  prereg: IsaacPrereg,
  patch: Omit<Partial<IsaacPrereg>, "impulse" | "chirp"> & {
    impulse?: Partial<IsaacPrereg["impulse"]>;
    chirp?: Partial<IsaacPrereg["chirp"]>;
  },
): IsaacPrereg {
  return {
    ...prereg,
    ...patch,
    impulse: { ...prereg.impulse, ...patch.impulse },
    chirp: { ...prereg.chirp, ...patch.chirp },
    q0_rad: prereg.q0_rad.slice(),
    q_goal_rad: prereg.q_goal_rad.slice(),
    q_min_rad: prereg.q_min_rad.slice(),
    q_max_rad: prereg.q_max_rad.slice(),
    dh: prereg.dh.map((row) => ({ ...row })),
    held_out_seeds_not_used: [9, 13],
    policies: { baseline: "greedy", candidate: "look-back" },
    transfer: { ...prereg.transfer },
  };
}

function probe(prereg: IsaacPrereg, kind: string, compensation: LookbackCompensation, range: number | null): ProbeRow {
  if (prereg.seed !== 21) throw new Error("diagnosis probe is seed 21 only");
  const artifacts = simulateIsaacFixture(prereg, compensation);
  const evidence = measureIsaacLerobot(prereg, artifacts.lerobot, BLANK_HASHES);
  const traced = traceIsaacFixture(prereg, compensation);
  const at = (policy: IsaacStepTrace["policy"], frame: number) => {
    const row = traced.traces.find((item) => item.policy === policy && item.frame === frame);
    if (!row) throw new Error(`missing ${policy} frame ${frame}`);
    return r6(row.distance_m);
  };
  return {
    kind,
    lookback_window: prereg.lookback_window,
    range_max_nm: range,
    delta_phi: evidence.paired.delta_phi,
    look_phi: evidence.look_back.phi,
    greedy_phi: evidence.greedy.phi,
    look_dist: evidence.look_back.final_distance_m,
    greedy_dist: evidence.greedy.final_distance_m,
    look_reward: evidence.look_back.cumulative_reward,
    greedy_reward: evidence.greedy.cumulative_reward,
    look_correct: evidence.look_back.correct,
    look_interventions: evidence.look_back.intervention_count,
    greedy_interventions: evidence.greedy.intervention_count,
    step198_look: at("look-back", 198),
    step199_look: at("look-back", 199),
    step198_greedy: at("greedy", 198),
    step199_greedy: at("greedy", 199),
  };
}

function meanAbsJoint1(rows: IsaacStepTrace[], from: number, to: number): number {
  const slice = rows.filter((row) => row.frame >= from && row.frame <= to);
  if (!slice.length) throw new Error("empty torque window");
  const mean = slice.reduce((sum, row) => sum + Math.abs(row.dist_hat[1]! - row.tau_dist[1]!), 0) / slice.length;
  return r6(mean);
}

function largestProgressFrame(rewards: number[]): { frame: number; gain: number } {
  const errors = rewards.map((reward) => Number((-reward).toFixed(4)));
  let prev = errors[0] ?? 0;
  let best = 0;
  let frame = 0;
  for (let i = 0; i < errors.length; i++) {
    const gain = prev - errors[i]!;
    if (gain > best) {
      best = gain;
      frame = i;
    }
    prev = errors[i]!;
  }
  return { frame, gain: Number(Math.max(0, best).toFixed(4)) };
}

function rowLine(row: ProbeRow): string {
  const range = row.range_max_nm === null ? "mean" : `hybrid range ${show(row.range_max_nm)} Nm`;
  return `| ${row.lookback_window} | ${range} | ${show(row.delta_phi ?? null)} | ${show(row.look_dist)} | ${show(row.greedy_dist)} | ${show(row.step198_look)} | ${show(row.step199_look)} | ${row.look_correct ? "yes" : "no"} | ${row.look_interventions}/${row.greedy_interventions} |`;
}

export function renderIsaacDiagnosis(depth8Text: string, followupText: string, followupEvidenceText?: string): string {
  const prereg = parseIsaacPrereg(JSON.parse(depth8Text) as unknown);
  if (prereg.seed !== 21 || prereg.lookback_window !== 8) throw new Error("diagnosis expects the depth-8 seed-21 prereg");
  const followup = parseIsaacFollowupPrereg(JSON.parse(followupText) as unknown, prereg);
  if (followup.confirmation.length !== 1 || followup.confirmation[0]!.seed !== 34) {
    throw new Error("confirmation seed must stay 34 and must not be simulated here");
  }
  const followupHash = sha256Text(followupText);
  const artifacts = simulateIsaacFixture(prereg);
  const built = buildIsaacEvidence(depth8Text, prereg, artifacts);
  const evidence = built.evidence;
  const ingested = ingestJsonl(artifacts.lerobot, "lerobot", true);
  if (!ingested.ok) throw new Error("official log failed ingest");
  const compared = trajectoryLookback(ingested.steps);
  const payoff = lookbackPayoff(compared);
  const paths = policyPaths(ingested.steps);
  const greedyPath = paths.find((path) => path.policy === "greedy");
  const lookPath = paths.find((path) => path.policy === "look-back");
  if (!greedyPath || !lookPath) throw new Error("paired paths missing");
  const greedyPeak = largestProgressFrame(greedyPath.rewards);
  const lookPeak = largestProgressFrame(lookPath.rewards);
  const greedyCompared = compared.paths.find((path) => path.run_id === "greedy-ep0");
  const lookCompared = compared.paths.find((path) => path.run_id === "look-back-ep0");
  if (!greedyCompared || !lookCompared) throw new Error("adapter paths missing");
  if (greedyPeak.gain !== greedyCompared.max_step_i || lookPeak.gain !== lookCompared.max_step_i) {
    throw new Error("adapter max step magnitude was not reproduced");
  }
  const traced = traceIsaacFixture(prereg);
  const greedy = traced.traces.filter((row) => row.policy === "greedy");
  const look = traced.traces.filter((row) => row.policy === "look-back");
  const at = (rows: IsaacStepTrace[], frame: number) => {
    const row = rows.find((item) => item.frame === frame);
    if (!row) throw new Error(`missing frame ${frame}`);
    return row;
  };
  if (r6(at(greedy, 199).distance_m) !== evidence.greedy.final_distance_m) throw new Error("greedy final distance drifted");
  if (r6(at(look, 199).distance_m) !== evidence.look_back.final_distance_m) throw new Error("look-back final distance drifted");
  let lookCloser = 0;
  let greedyCloser = 0;
  let tied = 0;
  let gapSum = 0;
  let bestAdv = { frame: 0, gap: -Infinity };
  let worstAdv = { frame: 0, gap: Infinity };
  let maxDist = 0;
  let maxForce = 0;
  for (let frame = 0; frame < greedy.length; frame++) {
    const gap = greedy[frame]!.distance_m - look[frame]!.distance_m;
    gapSum += gap;
    if (gap > 1e-12) lookCloser += 1;
    else if (gap < -1e-12) greedyCloser += 1;
    else tied += 1;
    if (gap > bestAdv.gap) bestAdv = { frame, gap };
    if (gap < worstAdv.gap) worstAdv = { frame, gap };
    maxDist = Math.max(maxDist, greedy[frame]!.distance_m, look[frame]!.distance_m);
    maxForce = Math.max(maxForce, Math.abs(greedy[frame]!.contact_force[2]!), Math.abs(look[frame]!.contact_force[2]!));
  }
  const inside = (rows: IsaacStepTrace[]) => rows.filter((row) => row.distance_m <= prereg.correctness_max_distance_m).length;
  const saturated = (rows: IsaacStepTrace[]) => rows.filter((row) => Math.abs(Math.abs(row.tau_cmd[1]!) - prereg.tau_max_nm) < 1e-9).length;
  let recoveryCmdGap = { frame: 70, gap: -1 };
  for (let frame = prereg.impulse.end_step; frame < prereg.impulse.end_step + prereg.lookback_window; frame++) {
    const gap = Math.abs(at(look, frame).tau_cmd[1]! - at(greedy, frame).tau_cmd[1]!);
    if (gap > recoveryCmdGap.gap) recoveryCmdGap = { frame, gap };
  }
  const quiet = vary(prereg, {
    noise_scale_quiet_nm: 0,
    noise_scale_chirp_nm: 0,
    impulse: { amplitude_nm: 0 },
    chirp: { amplitude_nm: 0 },
  });
  const quietRow = probe(quiet, "undisturbed", { mode: "mean" }, null);
  const impulseOnly = probe(vary(prereg, {
    noise_scale_quiet_nm: 0,
    noise_scale_chirp_nm: 0,
    chirp: { amplitude_nm: 0 },
  }), "impulse-only", { mode: "mean" }, null);
  const chirpOnly = probe(vary(prereg, {
    noise_scale_quiet_nm: 0,
    noise_scale_chirp_nm: 0,
    impulse: { amplitude_nm: 0 },
  }), "chirp-only", { mode: "mean" }, null);
  const windows = [1, 2, 4, 8, 16, 32, 64].map((lookback_window) => probe(vary(prereg, { lookback_window }), "mean", { mode: "mean" }, null));
  const hybrids = [0.25, 0.5, 1, 2, 4].flatMap((range) => [4, 8].map((lookback_window) =>
    probe(vary(prereg, { lookback_window }), "hybrid-constant", { mode: "hybrid-constant", range_max_nm: range }, range)));
  const window8 = windows.find((row) => row.lookback_window === 8);
  if (!window8 || window8.delta_phi !== evidence.paired.delta_phi) throw new Error("window 8 probe does not match the pack");
  const bestMean = windows.reduce((best, row) => ((row.delta_phi ?? -Infinity) > (best.delta_phi ?? -Infinity) ? row : best));
  const probed = [...windows, ...hybrids];
  const poseGap = r6(Math.max(...probed.map((row) => Math.abs(row.step199_look - row.look_dist))));
  const farHalves = probed.map((row) => row.step199_look);
  const nearestFar = r6(Math.min(...farHalves));
  const anyCorrect = [...windows, ...hybrids].some((row) => row.look_correct);
  const lagSteps = (prereg.lookback_window + 1) / 2;
  const lagSeconds = lagSteps * prereg.dt_s;
  const chirpLast = prereg.chirp.end_step - 1;
  const fEnd = prereg.chirp.f0_hz + prereg.chirp.f_slope_hz_per_step * (chirpLast - prereg.chirp.start_step);
  const phaseEnd = lagSeconds * fEnd * 360;
  const phaseStart = lagSeconds * prereg.chirp.f0_hz * 360;
  const deltaQd = prereg.tau_max_nm / prereg.inertia_kg_m2 * prereg.dt_s;
  const snap = (frame: number) => {
    const g = at(greedy, frame);
    const l = at(look, frame);
    return `| ${frame} | ${show(r6(g.distance_m))} | ${show(r6(l.distance_m))} | ${show(r6(l.dist_hat[1]!))} | ${show(r6(l.tau_dist[1]!))} | ${show(r6(l.dist_hat[1]! - l.tau_dist[1]!))} | ${show(r6(g.tau_cmd[1]!))} | ${show(r6(l.tau_cmd[1]!))} | ${l.window_depth} |`;
  };
  let greedyTailAlternates = true;
  for (let frame = 180; frame <= 199; frame++) {
    const expected = frame % 2 === 0 ? -prereg.tau_max_nm : prereg.tau_max_nm;
    if (Math.abs(at(greedy, frame).tau_cmd[1]! - expected) > 1e-6) greedyTailAlternates = false;
  }
  const frames = [0, 1, 39, 40, 48, 68, 69, 70, recoveryCmdGap.frame, 77, 78, 90, 179, 180, 198, 199];
  const uniqueFrames = [...new Set(frames)].sort((a, b) => a - b);
  const g0 = greedyPath.rewards[0]!;
  const gFinal = greedyPath.rewards[greedyPath.rewards.length - 1]!;
  const lFinal = lookPath.rewards[lookPath.rewards.length - 1]!;
  const rewardGap = r6(evidence.look_back.cumulative_reward - evidence.greedy.cumulative_reward);
  const distanceGap = r6(evidence.look_back.final_distance_m - evidence.greedy.final_distance_m);
  const takeover = r6(traced.d0 + prereg.takeover_margin_m);
  const lines: string[] = [];
  lines.push("# Look-back on lateral-impulse-then-chirp");
  lines.push("");
  lines.push("Generated by `scripts/isaaclab-diagnosis.ts`. Do not edit.");
  lines.push("");
  lines.push(ISAACLAB_FIXTURE_LABEL);
  lines.push("");
  lines.push("## Verdict");
  lines.push("");
  lines.push(`The depth-8 look-back candidate is REJECTED on seed 21, profile \`${prereg.disturbance_profile}\`. Look-back Φ is ${show(evidence.look_back.phi ?? null)}, greedy Φ is ${show(evidence.greedy.phi ?? null)}, and ΔΦ is ${show(evidence.paired.delta_phi ?? null)}. Failure-state ΔΦ is the same number, ${show(evidence.paired.failure_state_delta_phi ?? null)}. Final distance is ${show(evidence.greedy.final_distance_m)} m for greedy and ${show(evidence.look_back.final_distance_m)} m for look-back. The correctness threshold is ${show(prereg.correctness_max_distance_m)} m, and neither arm meets it. Interventions are ${evidence.look_back.intervention_count}/${evidence.greedy.intervention_count}, so MTBI is null on both arms (${evidence.look_back.mtbi_report}). Active time is ${show(evidence.greedy.active_seconds ?? null)} seconds on each arm. Cumulative reward, the proxy, is higher for look-back (${show(evidence.look_back.cumulative_reward)} versus ${show(evidence.greedy.cumulative_reward)}). The proxy is not a retention check. The acquisition gate stays LOCKED, 0 of 5. Evidence pack SHA-256 \`${built.evidenceSha256}\`.`);
  lines.push("");
  lines.push("Look-back lost the scored sample because that sample is the far half of a period-2 orbit in which joint 1 torque sits on the ±25 Nm rails. The impulse estimate itself works once the window is full. A shorter depth and a constant-disturbance hybrid both improve ΔΦ on this seed and still leave the far half outside 0.05 m. The undisturbed plant does too. Holding the final sample inside 0.05 m requires the shared IK-plus-PD loop to stop saturating. That change is outside look-back depth, the recovery window, and hybrid selection.");
  lines.push("");
  lines.push("## Depth, recovery window, and the disturbance clock");
  lines.push("");
  lines.push(`Look-back depth is \`lookback_window\` ${prereg.lookback_window} steps, ${show(r6(prereg.lookback_window * prereg.dt_s))} seconds at dt ${show(prereg.dt_s)} s. The command at step t subtracts the mean unexplained torque of the previous steps only. The mean is zero at step 0. Unexplained torque equals the applied disturbance plus contact torque. Contact force on this run is ${show(r6(maxForce))} N, so the estimate is the disturbance. The center of a full window of the previous ${prereg.lookback_window} samples is ${show(lagSteps)} steps, ${show(r6(lagSeconds))} seconds, before the step being commanded.`);
  lines.push("");
  lines.push(`The impulse is +${show(prereg.impulse.amplitude_nm)} Nm on joint ${prereg.impulse.joint} for steps ${prereg.impulse.start_step} through ${prereg.impulse.end_step - 1}. The chirp is ${show(prereg.chirp.amplitude_nm)} Nm on the same joint for steps ${prereg.chirp.start_step} through ${chirpLast}, frequency ${show(prereg.chirp.f0_hz)} Hz plus ${show(prereg.chirp.f_slope_hz_per_step)} Hz per step. At step ${chirpLast} the frequency is ${show(r6(fEnd))} Hz. The window-center lag is ${show(r6(phaseStart))} degrees at the start of the chirp and ${show(r6(phaseEnd))} degrees at step ${chirpLast}.`);
  lines.push("");
  lines.push(`The control recovery window is steps ${prereg.impulse.end_step} through ${prereg.impulse.end_step + prereg.lookback_window - 1}. Those are the ${prereg.lookback_window} steps after the impulse in which the mean still contains impulse samples. Mean absolute joint-1 estimate error is ${show(meanAbsJoint1(look, 48, 69))} Nm on steps 48–69 (the impulse, after the window has filled), ${show(meanAbsJoint1(look, 70, 77))} Nm on steps 70–77 (the recovery window), and ${show(meanAbsJoint1(look, 90, 179))} Nm on steps 90–179 (the chirp).`);
  lines.push("");
  lines.push("Distances are metres after the step. Torques are Nm on joint 1. The estimate and the disturbance are the values used to form that step's command. The estimate is compared with the disturbance at the same step, which is the lag.");
  lines.push("");
  lines.push("| Step | Greedy distance | Look-back distance | Estimate | Disturbance | Estimate error | Greedy command | Look-back command | Depth used |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const frame of uniqueFrames) lines.push(snap(frame));
  lines.push("");
  const err = (frame: number) => r6(at(look, frame).dist_hat[1]! - at(look, frame).tau_dist[1]!);
  lines.push(`Step 0 uses depth 0, so the commands match and both arms log the same progress. Step 1 is the first command that differs: look-back subtracts the single unexplained sample from step 0. Step 40 is the first impulse sample. The estimate error is ${show(err(40))} Nm, and both commands are on the −${show(prereg.tau_max_nm)} Nm rail. Step 48 is the first step whose full depth-8 window is impulse samples. The estimate error there is ${show(err(48))} Nm, and both commands are still −${show(prereg.tau_max_nm)} Nm, so the matched estimate is clipped by the torque limit on that step. Step ${bestAdv.frame} is the largest look-back distance advantage, ${show(r6(bestAdv.gap))} m (greedy farther). Step 69 is the last impulse sample, and the commands differ there (${show(r6(at(greedy, 69).tau_cmd[1]!))} Nm greedy, ${show(r6(at(look, 69).tau_cmd[1]!))} Nm look-back), so the estimate is not clipped. Step 70 is the first recovery step. The estimate error is ${show(err(70))} Nm. The largest joint-1 command gap inside steps 70–77 is ${show(r6(recoveryCmdGap.gap))} Nm at step ${recoveryCmdGap.frame}. Step 78 is the first step whose window no longer contains the impulse. The estimate error is ${show(err(78))} Nm. Step 90 is the first chirp sample. The estimate error is ${show(err(90))} Nm. Step 179 is the last chirp sample. The estimate error is ${show(err(179))} Nm, the wrong sign at ${show(r6(fEnd))} Hz. Step 180 is the first quiet step after the chirp, and it is the near half of the orbit. Step 199 is the scored sample, and it is the far half.`);
  lines.push("");
  lines.push("## Why the higher proxy is not progress");
  lines.push("");
  lines.push(`Reward at a step is \`1 - distance / d0\`, with d0 ${show(r6(traced.d0))} m. Φ is the logged reward at step 199 minus the logged reward at step 0. Both arms log ${show(g0)} at step 0. Greedy logs ${show(gFinal)} at step 199, so Φ is ${show(evidence.greedy.phi ?? null)}. Look-back logs ${show(lFinal)}, so Φ is ${show(evidence.look_back.phi ?? null)}. ΔΦ is ${show(evidence.paired.delta_phi ?? null)}. The raw final-distance gap is ${show(distanceGap)} m. The proxy is the sum of the 200 logged rewards. Look-back's sum is higher by ${show(rewardGap)}.`);
  lines.push("");
  lines.push(`Look-back is closer on ${lookCloser} steps, greedy is closer on ${greedyCloser} steps, and ${tied} ${tied === 1 ? "step ties" : "steps tie"}. The mean distance gap, greedy minus look-back, is ${show(r6(gapSum / greedy.length))} m. The impulse interval produces the sum: at step ${bestAdv.frame} look-back is ${show(r6(bestAdv.gap))} m closer. The largest look-back deficit is ${show(r6(worstAdv.gap))} m, at step ${worstAdv.frame}, during the chirp. The sum therefore prefers look-back. Φ never sees that sum. It subtracts step 0 from step 199, and step 199 is where look-back is ${show(distanceGap)} m farther.`);
  lines.push("");
  lines.push(`Removing the chirp and the noise, and keeping the impulse, makes the same depth-8 mean help the terminal sample: ΔΦ ${show(impulseOnly.delta_phi ?? null)}, final distance ${show(impulseOnly.look_dist)} m versus greedy ${show(impulseOnly.greedy_dist)} m. Removing the impulse and the noise, and keeping the chirp, makes it hurt: ΔΦ ${show(chirpOnly.delta_phi ?? null)}, final distance ${show(chirpOnly.look_dist)} m versus greedy ${show(chirpOnly.greedy_dist)} m. These two rollouts are counterfactuals on the seed-21 plant. They are not a new disturbance profile and they are not the locked candidate.`);
  lines.push("");
  lines.push("## The Level 4 adapter");
  lines.push("");
  lines.push("The Level 4 look-back adapter is not the torque estimate. `trajectoryToExperienceEntries` sets the error of each step to the negation of that step's progress, rounded to 4 decimals, and `scoreSealedPaths` then scores sealed paths. Cumulative Δe is e0 minus e_final. That is the terminal progress change after the rounding, not the sum of rewards. The greedy selector picks the path with the largest single-step drop in error. The look-back selector picks the path with the largest cumulative Δe. A recovery payoff is reported only when those two selectors choose different paths.");
  lines.push("");
  const roundingGap = r6(Math.abs((evidence.greedy.phi ?? 0) - greedyCompared.cumulative_delta_e));
  lines.push(`Greedy progress ${show(g0)} becomes error ${show(greedyCompared.e0)}, and final progress ${show(gFinal)} becomes error ${show(greedyCompared.e_final)}. Cumulative Δe is ${show(greedyCompared.cumulative_delta_e)}. Look-back's final error is ${show(lookCompared.e_final)} and its cumulative Δe is ${show(lookCompared.cumulative_delta_e)}. Φ rounds the unrounded reward difference first, so greedy Φ is ${show(evidence.greedy.phi ?? null)} while the adapter's cumulative Δe is ${show(greedyCompared.cumulative_delta_e)}. The gap is ${show(roundingGap)}. That is the rounding order.`);
  lines.push("");
  lines.push(`The largest single-step progress increase is ${show(greedyCompared.max_step_i)} at frame ${greedyPeak.frame} for greedy, and ${show(lookCompared.max_step_i)} at frame ${lookPeak.frame} for look-back. Both selectors therefore pick \`${compared.greedy?.run_id}\`. The recorded winner is \`${compared.winner}\` with Δe gain ${show(compared.delta_e_gain)}. \`lookbackPayoff\` returns ${payoff === null ? "null" : "a payoff"}. The Level 4 recovery window does not open, because the selector named look-back chooses the greedy path. The adapter never scores the reward sum that makes the proxy prefer the look-back policy.`);
  lines.push("");
  lines.push("## Failure-state ΔΦ");
  lines.push("");
  lines.push(`The first progress drop is frame ${greedyPath.rewards.findIndex((reward, index) => index > 0 && reward < greedyPath.rewards[index - 1]!)} for greedy and frame ${lookPath.rewards.findIndex((reward, index) => index > 0 && reward < lookPath.rewards[index - 1]!)} for look-back. Distance goes from ${show(r6(at(greedy, 0).distance_m))} m to ${show(r6(at(greedy, 1).distance_m))} m on greedy, and from ${show(r6(at(look, 0).distance_m))} m to ${show(r6(at(look, 1).distance_m))} m on look-back. The failure-state reduction uses the progress just before that drop. That progress is the step-0 reward, so each arm's failure-state reduction equals its Φ, and the failure-state ΔΦ equals ΔΦ. Greedy failure-state reduction is ${show(failureStateReduction(greedyPath.rewards, greedyPath.flags) ?? null)}. Look-back's is ${show(failureStateReduction(lookPath.rewards, lookPath.flags) ?? null)}.`);
  lines.push("");
  lines.push("## Interventions");
  lines.push("");
  lines.push(`An intervention is a joint-limit hit, a contact force above ${show(prereg.contact_force_limit_n)} N, or a distance above d0 plus ${show(prereg.takeover_margin_m)} m, which is ${show(takeover)} m. Neither arm hits a joint limit. The peak contact force is ${show(r6(maxForce))} N. The peak distance is ${show(r6(maxDist))} m, below the takeover line. All ${greedy.length + look.length} logged flags are \`none\`. MTBI is null because the count is zero. Under the depth-8 rule a zero-zero tie does not beat the baseline, so the end-to-end test fails even before correctness is considered. Correctness also fails. The transfer verdict is ${evidence.transfer.verdict}. End-to-end beats baseline: ${evidence.transfer.end_to_end_beats_baseline ? "yes" : "no"}. Correctness held: ${evidence.transfer.correctness_held ? "yes" : "no"}. Proxy worse: ${evidence.transfer.proxy_worse ? "yes" : "no"}.`);
  lines.push("");
  lines.push("## The scored sample is one half of a saturated orbit");
  lines.push("");
  const greedyOrbitGap = r6(at(greedy, 199).distance_m - at(greedy, 198).distance_m);
  lines.push(`A saturated ${show(prereg.tau_max_nm)} Nm step on the ${show(prereg.inertia_kg_m2)} kg·m² inertia over ${show(prereg.dt_s)} s changes joint velocity by ${show(r6(deltaQd))} rad/s. Joint 1 is on that rail for ${saturated(greedy)} of 200 greedy steps and ${saturated(look)} of 200 look-back steps. ${greedyTailAlternates ? `On the greedy arm, every even step from 180 through 198 commands −${show(prereg.tau_max_nm)} Nm and every odd step from 181 through 199 commands +${show(prereg.tau_max_nm)} Nm.` : "The greedy tail does not alternate rail to rail."} Step 198 is ${show(r6(at(greedy, 198).distance_m))} m greedy and ${show(r6(at(look, 198).distance_m))} m look-back. Step 199, the sample correctness reads, is ${show(evidence.greedy.final_distance_m)} m and ${show(evidence.look_back.final_distance_m)} m. The greedy far half is ${show(greedyOrbitGap)} m farther than its near half. Greedy spends ${inside(greedy)} steps at or inside 0.05 m. Look-back spends ${inside(look)}. The final step is not one of them.`);
  lines.push("");
  lines.push(`With the impulse, the chirp, and the noise removed, the same gains park on the same kind of orbit. Step 198 is ${show(quietRow.step198_greedy)} m and step 199 is ${show(quietRow.step199_greedy)} m for both policies, ΔΦ ${show(quietRow.delta_phi ?? null)}. The nearer half is already outside 0.05 m. No disturbance observer can land the final sample inside a ball that the undisturbed loop does not hold.`);
  lines.push("");
  lines.push("## Seed-21 probe of depth and hybrid selection");
  lines.push("");
  lines.push("This table is a diagnosis on seed 21. It is not a pre-registered result, and it does not use seed 34, seed 9, or seed 13. Mean compensation is the committed look-back rule at the listed depth. Hybrid-constant subtracts the window mean only on joints whose range inside the window is at most the listed torque. Both are outside Level 4. The disturbance amplitudes are the depth-8 schedule.");
  lines.push("");
  lines.push("| Depth | Compensation | ΔΦ | Look-back final m | Greedy final m | Look-back step 198 | Look-back step 199 | Correct | Interventions look/greedy |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const row of windows) lines.push(rowLine(row));
  for (const row of hybrids) lines.push(rowLine(row));
  lines.push("");
  lines.push(`Step 199 in this table is the integrator distance before the logged pose is rounded to 6 decimals. The final-distance column is recomputed from that logged pose. The largest absolute difference between those two columns in this table is ${show(poseGap)} m.`);
  lines.push("");
  const depthClaim = bestMean.lookback_window === followup.lookback_window
    ? `The mean-compensation row with the largest ΔΦ is depth ${bestMean.lookback_window} (ΔΦ ${show(bestMean.delta_phi)}). The follow-up prereg names that same depth. The prereg was written after this probe, so seed 21 is not a blind test of depth ${bestMean.lookback_window}. Seed ${followup.confirmation[0]!.seed} was not used in the probe.`
    : `The mean-compensation row with the largest ΔΦ is depth ${bestMean.lookback_window} (ΔΦ ${show(bestMean.delta_phi)}). The follow-up prereg names depth ${followup.lookback_window}.`;
  lines.push(`Every row has zero interventions. ${anyCorrect ? "A row meets the 0.05 m final-distance rule." : "No row meets the 0.05 m final-distance rule."} The nearest look-back step 199 in the table is ${show(nearestFar)} m. ${depthClaim} Selecting the near half after the fact would be a different scoring rule. The pre-registered correctness rule reads the final sample.`);
  lines.push("");
  lines.push("## What would have to change");
  lines.push("");
  lines.push(`A retained result on this profile needs the final sample, step 199, at or inside ${show(prereg.correctness_max_distance_m)} m, a positive ΔΦ, and an intervention comparison that is not a manufactured disturbance. Look-back depth, the 8-step recovery window, and hybrid-constant selection do not shrink the far half of the orbit to that threshold. The undisturbed far half is ${show(quietRow.step199_greedy)} m and the undisturbed near half is ${show(quietRow.step198_greedy)} m. The required change is in the shared torque loop: the proportional and damping gains, or the ${show(prereg.tau_max_nm)} Nm limit, have to stop joint 1 from reversing by ${show(r6(deltaQd))} rad/s every step, so both halves of the orbit sit inside 0.05 m. That is a different controller, not a fix that can be claimed for depth 8 on \`seed-21.lateral-impulse-then-chirp\`. Tightening the impulse or the chirp would be a different experiment.`);
  lines.push("");
  lines.push("## Pre-registered follow-up");
  lines.push("");
  lines.push(`\`fixtures/trajectory/isaaclab-followup-prereg.json\` names candidate \`${followup.candidate_name}\`, mean compensation, depth ${followup.lookback_window}, on the same impulse and chirp schedule. Replication seed ${followup.replication.seed}. Confirmation seed ${followup.confirmation[0]!.seed}, named before any rollout of this candidate on that seed. Held-out seeds 9 and 13 are not used. SHA-256 of that prereg file: \`${followupHash}\`.`);
  lines.push("");
  lines.push("The locked rule keeps the 0.05 m final-distance test. It also replaces the vacuous half of the depth-8 intervention rule: a zero-zero tie is not a win and is not a loss, and a positive ΔΦ has to carry it. Retention still requires correctness and an end-to-end win on seed 21 and on the confirmation seed. The proxy remains recorded with retention_check false. The depth-8 rejection above stays the historical record.");
  lines.push("");
  if (followupEvidenceText) lines.push(...followupMeasurementLines(followupEvidenceText, followupHash));
  else lines.push("This document does not contain that measurement.");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function followupMeasurementLines(evidenceText: string, followupHash: string): string[] {
  const evidence = JSON.parse(evidenceText) as FollowupEvidence;
  if (evidence.hashes.prereg_sha256 !== followupHash) throw new Error("follow-up evidence prereg hash does not match the prereg file");
  if (evidence.label !== ISAACLAB_FIXTURE_LABEL || evidence.live_isaac_lab_run !== false || evidence.synthetic !== true) {
    throw new Error("follow-up evidence dropped the fixture limitation");
  }
  if (evidence.gate.met_count !== 0 || evidence.gate.status_line !== "LOCKED" || evidence.gate.condition_count !== 5) {
    throw new Error("follow-up evidence must leave the gate locked");
  }
  const lines: string[] = [];
  lines.push("## Locked measurement");
  lines.push("");
  lines.push(`${ISAACLAB_FIXTURE_LABEL} Candidate \`${evidence.candidate_name}\`, mean compensation, depth ${evidence.lookback_window}. Verdict ${evidence.verdict}. Retention requires every seed. Evidence pack SHA-256 \`${sha256Text(evidenceText)}\`. The acquisition gate is ${evidence.gate.status_line}, ${evidence.gate.met_count} of ${evidence.gate.condition_count}.`);
  lines.push("");
  lines.push("| Seed | Role | Profile | Look-back Φ | Greedy Φ | ΔΦ | Failure-state ΔΦ | Look-back interventions | Greedy interventions | Look-back MTBI s | Greedy MTBI s | Look-back final m | Greedy final m | Look-back correct | Decision |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const seed of evidence.seeds) {
    const mtbi = (value: number | null) => value === null ? "null" : show(value);
    lines.push(`| ${seed.seed} | ${seed.role} | \`${seed.disturbance_profile}\` | ${show(seed.look_back.phi)} | ${show(seed.greedy.phi)} | ${show(seed.paired.delta_phi)} | ${show(seed.paired.failure_state_delta_phi)} | ${seed.look_back.intervention_count} | ${seed.greedy.intervention_count} | ${mtbi(seed.look_back.mtbi_seconds)} | ${mtbi(seed.greedy.mtbi_seconds)} | ${show(seed.look_back.final_distance_m)} | ${show(seed.greedy.final_distance_m)} | ${seed.look_back.correct ? "yes" : "no"} | ${seed.decision.passes ? "pass" : "fail"} |`);
  }
  lines.push("");
  for (const seed of evidence.seeds) {
    if (!seed.decision.passes) lines.push(`Seed ${seed.seed} fails because ${seed.decision.reasons.join("; ")}.`);
  }
  lines.push("");
  lines.push(`Proxy rewards are recorded and do not decide retention. ${evidence.seeds.map((seed) => `Seed ${seed.seed} cumulative reward is ${show(seed.look_back.cumulative_reward)} for look-back and ${show(seed.greedy.cumulative_reward)} for greedy.`).join(" ")}`);
  lines.push("");
  return lines;
}
