/**
 * Server loader for the torque-aware damping controller run.
 * Re-simulates the scored seeds and the undisturbed plant from the prereg.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { canonicalFromLerobot, sha256Text } from "./isaaclab";
import {
  ISAAC_CONTROLLER_EVIDENCE_JSON,
  ISAAC_CONTROLLER_EVIDENCE_SHA256,
  ISAAC_CONTROLLER_PREREG_TEXT,
} from "./isaaclab-controller-text";
import { ISAAC_PREREG_TEXT } from "./isaaclab-fixture-text";
import {
  buildIsaacController,
  type ControllerEvidence,
  type ControllerSeedRecord,
} from "./isaaclab-controller";
import { ISAACLAB_FIXTURE_LABEL } from "./labels";
import type { IsaacView } from "./isaaclab-rule";
import { TRANSFER_LABEL, TRANSFER_SOURCE_FILE, TRANSFER_SOURCE_RULE } from "./isaaclab-rule";

export type IsaacControllerSeedView = ControllerSeedRecord & { view: IsaacView };

export type IsaacControllerPage = Omit<ControllerEvidence, "seeds"> & {
  evidence_sha256: string;
  seeds: IsaacControllerSeedView[];
};

export function loadIsaacController(): IsaacControllerPage {
  if (sha256Text(ISAAC_CONTROLLER_EVIDENCE_JSON) !== ISAAC_CONTROLLER_EVIDENCE_SHA256) {
    throw new Error("Embedded controller evidence does not match its SHA-256");
  }
  const built = buildIsaacController(ISAAC_CONTROLLER_PREREG_TEXT, ISAAC_PREREG_TEXT);
  if (built.evidenceText !== ISAAC_CONTROLLER_EVIDENCE_JSON || built.evidenceSha256 !== ISAAC_CONTROLLER_EVIDENCE_SHA256) {
    throw new Error("Controller regeneration does not match the committed pack");
  }
  if (built.evidence.label !== ISAACLAB_FIXTURE_LABEL || built.evidence.gate.met_count !== 0 || built.evidence.gate.status_line !== "LOCKED") {
    throw new Error("Controller pack left the fixture limitation or the gate");
  }
  const scored = built.logs.filter((log) => log.role !== "undisturbed");
  return {
    ...built.evidence,
    evidence_sha256: built.evidenceSha256,
    seeds: built.evidence.seeds.map((seed, index) => ({
      ...seed,
      view: toView(seed, scored[index]!.lerobot, built.evidence, built.evidenceSha256),
    })),
  };
}

function toView(seed: ControllerSeedRecord, lerobot: string, pack: ControllerEvidence, evidenceSha: string): IsaacView {
  const steps = seed.look_back.step_count + seed.greedy.step_count;
  return {
    label: ISAACLAB_FIXTURE_LABEL,
    seed: seed.seed,
    disturbance_profile: seed.disturbance_profile,
    verdict: seed.decision.passes ? "RETAINED" : "REJECTED",
    transfer_label: TRANSFER_LABEL,
    transfer_source_file: TRANSFER_SOURCE_FILE,
    transfer_source_rule: TRANSFER_SOURCE_RULE,
    correctness_held: seed.decision.correctness_held,
    end_to_end_beats_baseline: seed.decision.end_to_end_beats_baseline,
    proxy_worse: seed.look_back.cumulative_reward < seed.greedy.cumulative_reward,
    proxy_metric: "cumulative_reward_or_subgoal_progress",
    lookback_phi: seed.paired.lookback_phi,
    greedy_phi: seed.paired.greedy_phi,
    delta_phi: seed.paired.delta_phi,
    failure_state_delta_phi: seed.paired.failure_state_delta_phi,
    delta_note: seed.paired.note,
    lookback_mtbi_report: seed.look_back.mtbi_report,
    greedy_mtbi_report: seed.greedy.mtbi_report,
    lookback_interventions: seed.look_back.intervention_count,
    greedy_interventions: seed.greedy.intervention_count,
    lookback_steps: seed.look_back.step_count,
    greedy_steps: seed.greedy.step_count,
    lookback_mtbi_seconds: seed.look_back.mtbi_seconds,
    greedy_mtbi_seconds: seed.greedy.mtbi_seconds,
    lookback_cumulative_reward: seed.look_back.cumulative_reward,
    greedy_cumulative_reward: seed.greedy.cumulative_reward,
    lookback_final_distance_m: seed.look_back.final_distance_m,
    greedy_final_distance_m: seed.greedy.final_distance_m,
    lookback_correct: seed.look_back.correct,
    greedy_correct: seed.greedy.correct,
    evidence_sha256: evidenceSha,
    root_sha256: seed.root_sha256,
    prereg_sha256: pack.hashes.prereg_sha256,
    schema_steps: steps,
    verification: `Independent verification re-parsed ${steps} steps against the trajectory schema and recomputed the evidence-pack hashes.`,
    gate_status: "LOCKED",
    gate_met_count: pack.gate.met_count,
    gate_condition_count: pack.gate.condition_count,
    canonical: canonicalFromLerobot(lerobot),
    hashes: {
      observation_sequence: seed.observation_sequence_sha256,
      policy_actions: seed.policy_actions_sha256,
      intervention_events: seed.intervention_events_sha256,
      root: seed.root_sha256,
    },
  };
}
