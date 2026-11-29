/**
 * Trajectory adapter, MTBI / ΔΦ, evidence pack, and the acquisition gate.
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-trajectory-adapter.ts
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { isOutcomeTransition } from "../src/lib/outcomes";
import { validateExperienceRecord } from "../src/core/experience-schema";
import { isSyntheticExperience, selectNextAction } from "../src/core/roe-next-action";
import { evaluateAcquisitionGate, nonSyntheticTelemetryMet } from "../src/lib/trajectory/acquisition-gate";
import { sha256Hex } from "../src/lib/trajectory/hash";
import { AWAITING_REAL_LOGS, MTBI_NO_INTERVENTION, SYNTHETIC_FIXTURE_LABEL } from "../src/lib/trajectory/labels";
import { archiveRecordFor, measureJsonl } from "../src/lib/trajectory/measure";
import { evidencePack } from "../src/lib/trajectory/metrics";
import { ingestJsonl } from "../src/lib/trajectory/schema";
import { EXAMPLE_GENERIC_JSONL, EXAMPLE_LEROBOT_JSONL } from "../src/lib/trajectory/synthetic-examples";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  return readdirSync(abs).flatMap((name) => walk(`${rel}/${name}`));
}

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

check("generic fixture matches the embedded copy", read("fixtures/trajectory/example-generic.jsonl") === EXAMPLE_GENERIC_JSONL);
check("lerobot fixture matches the embedded copy", read("fixtures/trajectory/example-lerobot.jsonl") === EXAMPLE_LEROBOT_JSONL);
check("fixtures carry the synthetic label", EXAMPLE_GENERIC_JSONL.includes(SYNTHETIC_FIXTURE_LABEL) && EXAMPLE_LEROBOT_JSONL.includes(SYNTHETIC_FIXTURE_LABEL));

const generic = measureJsonl(EXAMPLE_GENERIC_JSONL, "generic", { synthetic: true });
const lerobot = measureJsonl(EXAMPLE_LEROBOT_JSONL, "lerobot", { synthetic: true });
check("generic example validates", generic.ok);
check("lerobot example validates", lerobot.ok);
if (!generic.ok || !lerobot.ok) {
  console.log(generic.ok ? "" : JSON.stringify(generic));
  console.log(lerobot.ok ? "" : JSON.stringify(lerobot));
  process.exit(1);
}

check("generic step count", generic.steps.length === 8);
check("lerobot step count", lerobot.steps.length === 3);
check("examples are labeled synthetic on every step",
  generic.steps.every((step) => step.synthetic && step.fixture_label === SYNTHETIC_FIXTURE_LABEL)
  && lerobot.steps.every((step) => step.synthetic && step.fixture_label === SYNTHETIC_FIXTURE_LABEL));
check("status awaits real logs", generic.status === AWAITING_REAL_LOGS && lerobot.status === AWAITING_REAL_LOGS);

check("generic MTBI steps", generic.mtbi.mtbi_steps === 4 && generic.mtbi.intervention_count === 2 && generic.mtbi.step_count === 8);
check("generic MTBI seconds", generic.mtbi.active_seconds === 6 && generic.mtbi.mtbi_seconds === 3);
check("lerobot MTBI has no interventions",
  lerobot.mtbi.intervention_count === 0
  && lerobot.mtbi.mtbi_steps === null
  && lerobot.mtbi.mtbi_seconds === null
  && lerobot.mtbi.active_seconds === 2
  && lerobot.mtbi.report === MTBI_NO_INTERVENTION);
check("MTBI JSON has no Infinity", !JSON.stringify(generic.mtbi).includes("Infinity") && !JSON.stringify(lerobot.mtbi).includes("Infinity"));

check("paired delta phi", generic.delta_phi.paired === true && generic.delta_phi.delta_phi === 0.5);
check("path phi", generic.delta_phi.lookback_phi === 0.625 && generic.delta_phi.greedy_phi === 0.125);
check("failure-state delta phi", generic.delta_phi.failure_state_delta_phi === 0.75);
check("unpaired example reports no delta phi", lerobot.delta_phi.paired === false && lerobot.delta_phi.delta_phi === null);
check("existing look-back comparison",
  generic.lookback.winner === "lookback"
  && generic.lookback.delta_e_gain === 0.5
  && generic.lookback.lookback?.cumulative_delta_e === 0.625
  && generic.lookback.greedy?.cumulative_delta_e === 0.125
  && generic.lookback.paths_considered === 2);

check("outcomes keep the existing shape", generic.outcomes.every(isOutcomeTransition) && lerobot.outcomes.every(isOutcomeTransition));
check("commercial bits stay unset", generic.outcomes.every((row) =>
  row.simulated === true
  && row.transition_class === "no_movement"
  && row.confidence === 0
  && row.causal_confidence === 0
  && Object.values(row.y_before).every((bit) => bit === 0)
  && Object.values(row.y_after).every((bit) => bit === 0)
  && Object.values(row.delta_y).every((bit) => bit === 0)));

const pack = generic.evidence;
const again = evidencePack(generic.steps);
check("evidence hashes are stable", pack.root_sha256 === again.root_sha256 && pack.observation_sequence_sha256 === again.observation_sequence_sha256);
const at = 24;
const ch = pack.observation_sequence[at] === "a" ? "b" : "a";
const oneByte = pack.observation_sequence.slice(0, at) + ch + pack.observation_sequence.slice(at + 1);
check("one byte changes the observation hash", oneByte.length === pack.observation_sequence.length && sha256Hex(oneByte) !== pack.observation_sequence_sha256);
const tweaked = generic.steps.map((step, index) => index === 0
  ? { ...step, joint_positions: [step.joint_positions[0]! + 0.125, ...step.joint_positions.slice(1)] }
  : step);
const tweakedPack = evidencePack(tweaked);
check("an observation change moves the root and leaves the other components",
  tweakedPack.root_sha256 !== pack.root_sha256
  && tweakedPack.observation_sequence_sha256 !== pack.observation_sequence_sha256
  && tweakedPack.policy_actions_sha256 === pack.policy_actions_sha256
  && tweakedPack.intervention_events_sha256 === pack.intervention_events_sha256);

const badFlag = ingestJsonl('{"timestamp":0,"joint_positions":[0],"end_effector_pose":[0],"contact_forces":[0],"action_vector":[0],"reward_or_subgoal_progress":0,"intervention_flag":"panic"}\n', "generic", true);
check("bad intervention flag is rejected", !badFlag.ok && badFlag.issues.some((issue) => issue.path === "intervention_flag"));
const missing = ingestJsonl('{"timestamp":0,"joint_positions":[0],"action_vector":[0],"reward_or_subgoal_progress":0}\n', "generic", true);
check("missing pose and forces are rejected", !missing.ok && missing.issues.some((issue) => /end_effector_pose|contact_forces/.test(issue.path)));
const broken = ingestJsonl("{not json}\n", "generic", true);
check("broken JSON is rejected", !broken.ok && broken.issues.some((issue) => issue.message.startsWith("Invalid JSON")));
const phi = ingestJsonl('{"timestamp":0,"patient_id":"x","joint_positions":[0],"end_effector_pose":[0],"contact_forces":[0],"action_vector":[0],"reward_or_subgoal_progress":0,"intervention_flag":"none"}\n', "generic", true);
check("health-record field is rejected", !phi.ok && phi.issues.some((issue) => /health records/.test(issue.message)));
const reset = ingestJsonl('{"timestamp":1,"joint_positions":[0],"end_effector_pose":[0],"contact_forces":[0],"action_vector":[0],"reward_or_subgoal_progress":0,"intervention_flag":"episode_reset"}\n', "generic", true);
check("episode_reset is accepted", reset.ok && reset.steps[0]?.intervention_flag === "episode_reset");
const clash = ingestJsonl('{"timestamp":1,"joint_positions":[0],"end_effector_pose":[0],"contact_forces":[0],"action_vector":[0],"reward_or_subgoal_progress":0,"synthetic":false}\n', "generic", true);
check("synthetic contradiction is rejected", !clash.ok);

check("synthetic cannot mark non-synthetic telemetry met", nonSyntheticTelemetryMet({ synthetic: true, committed: true }) === false);
const sneaky = evaluateAcquisitionGate({
  synthetic: true,
  nonSyntheticSourceObservations: true,
  reproducibleImprovement: true,
  independentReview: true,
  measuredCustomerOutcome: true,
  ownerAuthorization: true,
});
check("synthetic evidence cannot meet non-synthetic observations", sneaky.conditions[0]?.met === false && sneaky.conditions[0]?.label === "Non-synthetic source observations");
check("gate stays locked when any condition is unmet", sneaky.locked === true && sneaky.status_line === "LOCKED");
const committed = evaluateAcquisitionGate();
check("committed evidence leaves every condition unmet", committed.locked === true && committed.met_count === 0 && committed.condition_count === 5);
check("real telemetry can feed the first two conditions only",
  committed.conditions.filter((item) => item.satisfiableWithRealTelemetry).map((item) => item.id).join(",") === "1,2");
check("discrepancy names the missing labels",
  committed.discrepancy.includes("Verified Paired Experiment")
  && committed.discrepancy.includes("Non-Synthetic Telemetry")
  && committed.discrepancy.includes("Cross-Run Recursive Improvement")
  && committed.discrepancy.includes("five"));

const archive = archiveRecordFor(generic, "tenant-a", "2026-01-01T00:00:00.000Z");
check("archive record matches the existing schema", validateExperienceRecord(archive));
check("archive record is ineligible and synthetic", archive.reuse_eligibility === false && archive.delta_e === 0 && isSyntheticExperience(archive));
check("archive record cannot select a next action", selectNextAction([archive]) === null);

const journey = read("src/app/workbench/journey/page.tsx");
const packUi = read("src/app/workbench/journey/EvidencePack.tsx");
const overview = read("src/app/workbench/page.tsx");
const value = read("src/app/workbench/robotics/value/page.tsx");
check("journey renders both example cards", journey.includes("EXAMPLE_GENERIC_JSONL") && journey.includes("EXAMPLE_LEROBOT_JSONL") && journey.includes("EvidencePack"));
check("evidence pack is marked for the journey", packUi.includes("data-evidence-pack") && packUi.includes("SYNTHETIC_FIXTURE_LABEL"));
check("overview renders the gate", overview.includes("data-acquisition-gate") && overview.includes("evaluateAcquisitionGate") && overview.includes("LOCKED"));
check("overview prints each condition label", overview.includes("condition.label") && overview.includes("satisfiableWithRealTelemetry"));
check("value page consumes the measurement", value.includes("measureJsonl") && value.includes("SYNTHETIC_FIXTURE_LABEL"));
check("shown copy awaits real logs", packUi.includes("AWAITING_REAL_LOGS") && value.includes("AWAITING_REAL_LOGS"));

const banned = new RegExp("\\b" + ["l", "a", "y", "e", "r"].join("") + "\\b", "i");
const scanned = [
  ...walk("src/lib/trajectory"),
  "src/app/api/v1/trajectory/ingest/route.ts",
  "src/app/workbench/journey/EvidencePack.tsx",
  "docs/trajectory-adapter.md",
  "scripts/trajectory-parquet-to-jsonl.py",
];
const bannedHit = scanned.filter((rel) => banned.test(read(rel)));
check("new trajectory files avoid the banned product word", bannedHit.length === 0, bannedHit.join(", "));

function git(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}
const baseRef = git(["rev-parse", "--verify", "origin/main"]).status === 0 ? "origin/main" : "main";
const base = git(["merge-base", "HEAD", baseRef]).stdout.trim();
check("level4 diff against main is empty", git(["diff", "--quiet", base, "--", "src/lib/level4"]).status === 0);
check("level4 worktree is clean", git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === "");
const appDiff = git(["diff", "-U0", base, "--", "src/app"]).stdout;
const addedScp = appDiff.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++") && /from\s+["'][^"']*scp|require\(\s*["'][^"']*scp/.test(line));
check("no 4D-SCP import was added to production routes", addedScp.length === 0, addedScp.join("\n"));
check("ingest route does not import scp", !/from\s+["'][^"']*scp/.test(read("src/app/api/v1/trajectory/ingest/route.ts")));
check("docs state parquet is via conversion", read("docs/trajectory-adapter.md").includes("Parquet is via conversion"));

if (failed) {
  console.log(`FAIL check-trajectory-adapter (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-trajectory-adapter (${n} checks)`);
