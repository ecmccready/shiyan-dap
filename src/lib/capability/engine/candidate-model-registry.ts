/**
 * CandidateModel registry. One record per domain model.
 * The model hash is the hash frozen before held-out evaluation.
 * This module does not write into Level 4.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runDiscovery } from "./adaptive-model-discovery";
import { buildCounterfactuals } from "./counterfactual-engine";
import { loadEvidence, type DiscoveryCell } from "./evidence";
import { buildExperienceGraph } from "./experience-graph";
import { seal, sha256Text } from "./hash";
import { buildSystemModel } from "./system-model";

export const REGISTRY_PATH = "fixtures/capability/candidate-model-registry.json";

export type RegistryVerdict = "PROMOTED" | "REJECTED" | "INSUFFICIENT_EVIDENCE";

type ConditionRow = { readonly id: "C" | "P" | "R" | "G"; readonly pass: boolean | null; readonly reason: string };

function conditionsOf(rootReason: { conditions: readonly { id: "C" | "P" | "R" | "G"; pass: boolean | null; reason: string }[] } | undefined): ConditionRow[] {
  if (!rootReason) throw new Error("registry is missing a result node");
  return rootReason.conditions.map((item) => ({ id: item.id, pass: item.pass, reason: item.reason }));
}

function roboticsComparison(cells: readonly DiscoveryCell[]) {
  return cells.map((cell) => ({
    id: `seed-${cell.seed}-${cell.family}`,
    channel: "measured" as const,
    baseline: "always-look-back",
    delta_phi_vs_look_back: cell.delta_phi_vs_look_back,
    delta_phi_vs_greedy: cell.delta_phi_vs_greedy,
    pointer_vs_look_back: `cells.${cell.index}.learned_selector.delta_phi_vs_look_back`,
    pointer_vs_greedy: `cells.${cell.index}.learned_selector.delta_phi_vs_greedy`,
  }));
}

export function buildRegistryBody(root: string): Record<string, unknown> {
  const evidence = loadEvidence(root);
  const model = buildSystemModel(evidence);
  const run = runDiscovery(root, evidence, model);
  if (!evidence.discovery.present || !evidence.discovery.model_sha256 || !evidence.discovery.plan_sha256 || !evidence.discovery.sha256) {
    throw new Error("the robotics milestone fixture is required before the registry is sealed");
  }
  if (run.robotics.model_sha256 !== evidence.discovery.model_sha256) {
    throw new Error("refit robotics model hash does not match the frozen milestone");
  }
  const planText = readFileSync(join(root, "fixtures/capability/adaptive-model-discovery-v1-plan.json"), "utf8");
  const plan = JSON.parse(planText) as { model_sha256?: string; plan_sha256?: string };
  if (plan.model_sha256 !== run.robotics.model_sha256) throw new Error("plan model hash does not match the refit");
  const planHash = sha256Text(planText);
  const rows = buildCounterfactuals(evidence);
  const graph = buildExperienceGraph(evidence, rows);
  const siliconNode = graph.results.find((item) => item.id === "silicon-v03");
  const roboticsNode = graph.results.find((item) => item.id === "adaptive-model-discovery");
  if (!siliconNode || siliconNode.disposition !== "RETAINED") throw new Error("v0.3 must stay a retained result");
  if (!roboticsNode) throw new Error("robotics discovery result is missing from the graph");
  const siliconVerdict: RegistryVerdict = run.retained.silicon;
  const roboticsVerdict: RegistryVerdict = run.retained.robotics;
  if (siliconVerdict !== "PROMOTED") throw new Error("the chip candidate lost the retained v0.3 result");
  if (roboticsVerdict !== roboticsNode.disposition && !(roboticsVerdict === "INSUFFICIENT_EVIDENCE" && roboticsNode.disposition === "INSUFFICIENT_EVIDENCE")) {
    throw new Error("registry verdict drifted from the graph");
  }
  return {
    format: "candidate-model-registry-v1",
    state_contract: "S_t = (x_t, u_t, y_t, c_t, e_t)",
    state_note: run.observed.note,
    steps: run.steps,
    domains_are_not_interchangeable: true,
    models: [
      {
        id: run.silicon.id,
        version: run.silicon.version,
        domain: "silicon",
        applicable_conditions: run.silicon.applicable_conditions,
        input_features: run.silicon.input_features,
        provenance: run.silicon.provenance,
        predicted_outcome: {
          channel: "predicted",
          numeric: null,
          action: run.predicted.silicon.action,
        },
        uncertainty: run.predicted.silicon.uncertainty,
        candidate_action_or_policy: run.silicon.predicted_action,
        training_ids: run.silicon.training_ids,
        held_out_ids: run.silicon.held_out_ids,
        strongest_baseline: run.silicon.strongest_baseline,
        comparison: {
          channel: "measured",
          baseline: "always-hybrid",
          metric: "microseconds",
          value: run.silicon.measured_improvement_us_6,
          pointer: run.silicon.measured_pointer,
          source_path: run.silicon.provenance[0]!.path,
          note: "Measured suite delta from the committed v0.3 fixture. The predicted channel has no numeric held-out delta.",
        },
        c_p_r_g: conditionsOf(siliconNode),
        verdict: siliconVerdict,
        model_hash: run.silicon.model_hash,
        model_hash_note: "SHA-256 of the frozen v0.3 prediction file. That file was sealed before the held-out measurement.",
        relationships: run.silicon.relationships,
        label: run.silicon.label,
      },
      {
        id: "robotics-residual-bin-v1",
        version: "v1",
        domain: "robotics",
        applicable_conditions: "Torque-aware plant, look-back depth 8, torque limit 25 Nm. Training seeds are the committed transfer and feature-selected arms. Held-out seeds are the fresh rollout.",
        input_features: run.robotics.parameters.signals,
        provenance: run.robotics.provenance,
        predicted_outcome: {
          channel: "predicted",
          numeric: null,
          action: run.predicted.robotics.action,
        },
        uncertainty: run.predicted.robotics.uncertainty,
        candidate_action_or_policy: "Residual median split. High residual uses look-back when the intervention-rate gap is at least 0.05. Low residual abstains to look-back.",
        training_ids: run.robotics.parameters.training_seeds.map((seed) => `robotics-train-seed-${seed}`),
        held_out_ids: evidence.discovery.cells.map((cell) => `robotics-held-out-seed-${cell.seed}-${cell.family}`),
        strongest_baseline: "always-look-back",
        comparison: roboticsComparison(evidence.discovery.cells),
        c_p_r_g: conditionsOf(roboticsNode),
        verdict: roboticsVerdict,
        model_hash: run.robotics.model_sha256,
        model_hash_note: "SHA-256 of the residual-bin parameters. The plan commit sealed this hash before the fresh-seed rollout.",
        plan_sha256: plan.plan_sha256 ?? evidence.discovery.plan_sha256,
        plan_file_sha256: planHash,
        plan_commit: evidence.discovery.plan_commit,
        relationships: run.robotics.relationships,
        label: "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.",
        abstain_fallback: "look-back",
      },
    ],
    boundaries: {
      level4_writes: false,
      production_wiring: false,
      phi: false,
      clinical_claims: false,
      clinical_note: "Clinical validation and privacy safeguards are essential.",
      power: "needs real board",
      physical_validation: "not yet physically validated",
      acquisition_gate: "LOCKED",
      acquisition_met_count: 0,
      acquisition_condition_count: 5,
      single_score: false,
    },
  };
}

export function buildRegistry(root: string): { text: string; registry_sha256: string } {
  const sealed = seal(buildRegistryBody(root), "registry_sha256");
  return { text: sealed.text, registry_sha256: sealed.hash };
}
