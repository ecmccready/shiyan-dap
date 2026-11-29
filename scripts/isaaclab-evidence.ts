/**
 * Regenerate the Isaac Lab fixture, the LeRobot JSONL, and the evidence pack.
 * The prereg is an input. This script does not edit it.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run isaaclab:evidence
 */
import { writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  buildIsaacEvidence,
  fixtureModuleSource,
  parseIsaacPrereg,
  simulateIsaacFixture,
} from "../src/lib/trajectory/isaaclab";

const root = resolve(join(import.meta.dirname, ".."));
const preregPath = join(root, "fixtures/trajectory/isaaclab-prereg.json");
const preregText = readFileSync(preregPath, "utf8");
const prereg = parseIsaacPrereg(JSON.parse(preregText) as unknown);
const artifacts = simulateIsaacFixture(prereg);
const built = buildIsaacEvidence(preregText, prereg, artifacts);
const moduleText = fixtureModuleSource(preregText, artifacts.lerobot, built.evidenceText, built.evidenceSha256);

writeFileSync(join(root, "fixtures/trajectory/isaaclab-isaac-style.jsonl"), artifacts.isaacStyle);
writeFileSync(join(root, "fixtures/trajectory/isaaclab-lerobot.jsonl"), artifacts.lerobot);
writeFileSync(join(root, "fixtures/trajectory/isaaclab-evidence.json"), built.evidenceText);
writeFileSync(join(root, "fixtures/trajectory/isaaclab-evidence.sha256"), `${built.evidenceSha256}\n`);
writeFileSync(join(root, "src/lib/trajectory/isaaclab-fixture-text.ts"), moduleText);

const e = built.evidence;
console.log(JSON.stringify({
  label: e.label,
  seed: e.seed,
  disturbance_profile: e.disturbance_profile,
  evidence_sha256: built.evidenceSha256,
  root_sha256: e.hashes.root_sha256,
  greedy: {
    interventions: e.greedy.intervention_count,
    mtbi_seconds: e.greedy.mtbi_seconds,
    mtbi_report: e.greedy.mtbi_report,
    phi: e.greedy.phi,
    cumulative_reward: e.greedy.cumulative_reward,
    final_distance_m: e.greedy.final_distance_m,
    correct: e.greedy.correct,
  },
  look_back: {
    interventions: e.look_back.intervention_count,
    mtbi_seconds: e.look_back.mtbi_seconds,
    mtbi_report: e.look_back.mtbi_report,
    phi: e.look_back.phi,
    cumulative_reward: e.look_back.cumulative_reward,
    final_distance_m: e.look_back.final_distance_m,
    correct: e.look_back.correct,
  },
  delta_phi: e.paired.delta_phi,
  failure_state_delta_phi: e.paired.failure_state_delta_phi,
  verdict: e.transfer.verdict,
  correctness_held: e.transfer.correctness_held,
  end_to_end_beats_baseline: e.transfer.end_to_end_beats_baseline,
  proxy_worse: e.transfer.proxy_worse,
  gate: `${e.gate.status_line} ${e.gate.met_count} of ${e.gate.condition_count}`,
}, null, 2));
