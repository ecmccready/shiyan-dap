/**
 * Regenerate the torque-aware damping fixture and evidence pack.
 * The prereg is an input. This script does not edit it.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run isaaclab:controller
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildIsaacController, controllerModuleSource, renderIsaacControllerResult } from "../src/lib/trajectory/isaaclab-controller";

const root = resolve(join(import.meta.dirname, ".."));
const originalText = readFileSync(join(root, "fixtures/trajectory/isaaclab-prereg.json"), "utf8");
const controllerText = readFileSync(join(root, "fixtures/trajectory/isaaclab-controller-prereg.json"), "utf8");
const built = buildIsaacController(controllerText, originalText);

for (const log of built.logs) {
  const stem = log.role === "undisturbed"
    ? "isaaclab-controller-undisturbed"
    : `isaaclab-controller-seed${log.seed}`;
  writeFileSync(join(root, `fixtures/trajectory/${stem}.lerobot.jsonl`), log.lerobot);
  writeFileSync(join(root, `fixtures/trajectory/${stem}.isaac.jsonl`), log.isaacStyle);
}
writeFileSync(join(root, "fixtures/trajectory/isaaclab-controller-evidence.json"), built.evidenceText);
writeFileSync(join(root, "fixtures/trajectory/isaaclab-controller-evidence.sha256"), `${built.evidenceSha256}\n`);
writeFileSync(
  join(root, "src/lib/trajectory/isaaclab-controller-text.ts"),
  controllerModuleSource(controllerText, built.evidenceText, built.evidenceSha256),
);
writeFileSync(
  join(root, "docs/isaaclab-controller-result.md"),
  renderIsaacControllerResult(controllerText, originalText),
);

console.log(JSON.stringify({
  label: built.evidence.label,
  verdict: built.evidence.verdict,
  reasons: built.evidence.reasons,
  evidence_sha256: built.evidenceSha256,
  prereg_sha256: built.evidence.hashes.prereg_sha256,
  mtbi_note: built.evidence.mtbi_note,
  gate: `${built.evidence.gate.status_line} ${built.evidence.gate.met_count} of ${built.evidence.gate.condition_count}`,
  undisturbed: {
    look_final_distance_m: built.evidence.undisturbed.look_back.final_distance_m,
    greedy_final_distance_m: built.evidence.undisturbed.greedy.final_distance_m,
    reached: built.evidence.undisturbed.reached,
    look_correct: built.evidence.undisturbed.look_back.correct,
    greedy_correct: built.evidence.undisturbed.greedy.correct,
  },
  seeds: built.evidence.seeds.map((seed) => ({
    seed: seed.seed,
    role: seed.role,
    look_phi: seed.look_back.phi,
    greedy_phi: seed.greedy.phi,
    delta_phi: seed.paired.delta_phi,
    failure_state_delta_phi: seed.paired.failure_state_delta_phi,
    look_interventions: seed.look_back.intervention_count,
    greedy_interventions: seed.greedy.intervention_count,
    look_mtbi_seconds: seed.look_back.mtbi_seconds,
    greedy_mtbi_seconds: seed.greedy.mtbi_seconds,
    look_final_distance_m: seed.look_back.final_distance_m,
    greedy_final_distance_m: seed.greedy.final_distance_m,
    look_correct: seed.look_back.correct,
    greedy_correct: seed.greedy.correct,
    passes: seed.decision.passes,
    reasons: seed.decision.reasons,
    look_rail_steps: seed.look_back_tail.saturated_joint1_steps,
    greedy_rail_steps: seed.greedy_tail.saturated_joint1_steps,
    look_tail: seed.look_back_tail.tail_signs,
    greedy_tail: seed.greedy_tail.tail_signs,
  })),
}, null, 2));
