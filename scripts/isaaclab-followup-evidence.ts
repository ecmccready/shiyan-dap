/**
 * Regenerate the depth-4 follow-up fixture and evidence pack.
 * The prereg is an input. This script does not edit it.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run isaaclab:followup
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderIsaacDiagnosis } from "../src/lib/trajectory/isaaclab-diagnosis";
import { buildIsaacFollowup, followupModuleSource } from "../src/lib/trajectory/isaaclab-followup";

const root = resolve(join(import.meta.dirname, ".."));
const originalText = readFileSync(join(root, "fixtures/trajectory/isaaclab-prereg.json"), "utf8");
const followupText = readFileSync(join(root, "fixtures/trajectory/isaaclab-followup-prereg.json"), "utf8");
const built = buildIsaacFollowup(followupText, originalText);

for (const log of built.logs) {
  writeFileSync(join(root, `fixtures/trajectory/isaaclab-followup-seed${log.seed}.lerobot.jsonl`), log.lerobot);
  writeFileSync(join(root, `fixtures/trajectory/isaaclab-followup-seed${log.seed}.isaac.jsonl`), log.isaacStyle);
}
writeFileSync(join(root, "fixtures/trajectory/isaaclab-followup-evidence.json"), built.evidenceText);
writeFileSync(join(root, "fixtures/trajectory/isaaclab-followup-evidence.sha256"), `${built.evidenceSha256}\n`);
writeFileSync(
  join(root, "src/lib/trajectory/isaaclab-followup-text.ts"),
  followupModuleSource(followupText, built.evidenceText, built.evidenceSha256),
);
writeFileSync(
  join(root, "docs/isaaclab-lookback-diagnosis.md"),
  renderIsaacDiagnosis(originalText, followupText, built.evidenceText),
);

console.log(JSON.stringify({
  label: built.evidence.label,
  verdict: built.evidence.verdict,
  evidence_sha256: built.evidenceSha256,
  prereg_sha256: built.evidence.hashes.prereg_sha256,
  gate: `${built.evidence.gate.status_line} ${built.evidence.gate.met_count} of ${built.evidence.gate.condition_count}`,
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
    look_reward: seed.look_back.cumulative_reward,
    greedy_reward: seed.greedy.cumulative_reward,
    passes: seed.decision.passes,
    reasons: seed.decision.reasons,
  })),
}, null, 2));
