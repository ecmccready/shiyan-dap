/**
 * Replay the frozen silicon-to-robotics transfer test.
 * The prereg is an input. This script does not edit it.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run transfer:silicon-robotics
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CHECK_COMMAND,
  FIXTURE_PATH,
  PREREG_PATH,
  chooseRecovery,
  hashMeasurement,
  loadFrozenInputs,
  scoreTransfer,
  sealFixture,
  type ArmRun,
  type GovernanceFacts,
  type PlantFacts,
  type SeedRun,
} from "../src/lib/capability/transfer-evaluator";
import { torqueAwareLaw } from "../src/lib/trajectory/isaaclab-controller";
import {
  measureChosenPolicy,
  measureIsaacLerobot,
  parseIsaacPrereg,
  simulateIsaacFixture,
  type IsaacPrereg,
} from "../src/lib/trajectory/isaaclab";

const root = resolve(join(import.meta.dirname, ".."));

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function git(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const importPattern = /from\s+["'][^"']*transfer-evaluator["']|import\s*\(\s*["'][^"']*transfer-evaluator["']|require\s*\(\s*["'][^"']*transfer-evaluator["']/;

function governanceFacts(): GovernanceFacts {
  const prereg_commit = git(["log", "-1", "--format=%H", "--", PREREG_PATH]).stdout.trim();
  const listed = git(["ls-tree", "-r", "--name-only", prereg_commit, "--", FIXTURE_PATH]).stdout.trim();
  const level4_clean = git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === ""
    && git(["diff", "--name-only", prereg_commit, "--", "src/lib/level4"]).stdout.trim() === "";
  const importers: string[] = [];
  for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
    if (!/\.(ts|tsx|js|jsx)$/.test(rel)) continue;
    if (importPattern.test(read(rel))) importers.push(rel);
  }
  return {
    level4_clean,
    production_unwired: importers.length === 0,
    prereg_commit,
    prereg_commit_contains_result: listed.length > 0,
  };
}

function project(original: IsaacPrereg, seed: number): IsaacPrereg {
  const text = JSON.parse(read("fixtures/trajectory/isaaclab-prereg.json")) as Record<string, unknown>;
  text.seed = seed;
  text.disturbance_profile = `seed-${seed}.lateral-impulse-then-chirp`;
  const parsed = parseIsaacPrereg(text);
  if (parsed.seed !== seed) throw new Error("projected seed mismatch");
  if (parsed.tau_max_nm !== original.tau_max_nm || parsed.lookback_window !== original.lookback_window) {
    throw new Error("projected plant drifted");
  }
  return parsed;
}

function plantFacts(original: IsaacPrereg): PlantFacts {
  return {
    steps: original.steps,
    tau_max_nm: original.tau_max_nm,
    lookback_window: original.lookback_window,
    correctness_max_distance_m: original.correctness_max_distance_m,
    impulse_start: original.impulse.start_step,
    impulse_end: original.impulse.end_step,
    impulse_amplitude_nm: original.impulse.amplitude_nm,
    chirp_start: original.chirp.start_step,
    chirp_end: original.chirp.end_step,
    chirp_amplitude_nm: original.chirp.amplitude_nm,
  };
}

function toArm(report: ReturnType<typeof measureChosenPolicy>): ArmRun {
  return {
    final_distance_m: report.final_distance_m,
    phi: report.phi,
    cumulative_reward: report.cumulative_reward,
    intervention_count: report.intervention_count,
    safety_stop_count: report.safety_stop_count,
    active_seconds: report.active_seconds,
    mtbi_seconds: report.mtbi_seconds,
    finite: report.finite,
    distance_correct: report.distance_correct,
    action_sha256: report.action_sha256,
    lookback_steps: report.lookback_steps,
    greedy_steps: report.greedy_steps,
  };
}

function assertMatchesExisting(prereg: IsaacPrereg, law: ReturnType<typeof torqueAwareLaw>, arm: ArmRun, name: "greedy" | "look-back"): void {
  const artifacts = simulateIsaacFixture(prereg, { mode: "mean" }, law);
  const measured = measureIsaacLerobot(prereg, artifacts.lerobot, {
    prereg_sha256: "",
    isaac_style_jsonl_sha256: "",
    lerobot_jsonl_sha256: "",
    observation_sequence_sha256: "",
    policy_actions_sha256: "",
    intervention_events_sha256: "",
    root_sha256: "",
  });
  const existing = name === "greedy" ? measured.greedy : measured.look_back;
  const same = existing.phi === arm.phi
    && existing.final_distance_m === arm.final_distance_m
    && existing.intervention_count === arm.intervention_count
    && existing.mtbi_seconds === arm.mtbi_seconds
    && existing.cumulative_reward === arm.cumulative_reward
    && existing.correct === arm.distance_correct;
  if (!same) {
    throw new Error(`constant ${name} on seed ${prereg.seed} diverged from measureIsaacLerobot: ${JSON.stringify({ arm, existing })}`);
  }
}

function measureOnce(original: IsaacPrereg, law: ReturnType<typeof torqueAwareLaw>, preregWindows: Parameters<typeof chooseRecovery>[0]): SeedRun[] {
  const loaded = loadFrozenInputs(root);
  return loaded.prereg.seeds.fresh.map((seed) => {
    const prereg = project(original, seed);
    const greedy = toArm(measureChosenPolicy(prereg, "greedy", law));
    const look = toArm(measureChosenPolicy(prereg, "look-back", law));
    const selector = toArm(measureChosenPolicy(prereg, (frame) => chooseRecovery(preregWindows, frame), law));
    assertMatchesExisting(prereg, law, greedy, "greedy");
    assertMatchesExisting(prereg, law, look, "look-back");
    const constant = toArm(measureChosenPolicy(prereg, () => "greedy", law));
    if (constant.action_sha256 !== greedy.action_sha256 || constant.phi !== greedy.phi) {
      throw new Error(`function policy diverged from the string greedy policy on seed ${seed}`);
    }
    return {
      seed,
      disturbance_profile: prereg.disturbance_profile,
      selector,
      greedy,
      look_back: look,
    };
  });
}

export function buildTransferFixture(): { text: string; fixture_sha256: string; verdict: string } {
  const loaded = loadFrozenInputs(root);
  const original = parseIsaacPrereg(JSON.parse(read("fixtures/trajectory/isaaclab-prereg.json")) as unknown);
  const law = torqueAwareLaw();
  if (law.mode !== "torque-aware-damping") throw new Error("scored law must be the torque-aware controller");
  const first = measureOnce(original, law, loaded.prereg);
  const second = measureOnce(original, law, loaded.prereg);
  const measurement_sha256 = hashMeasurement(first);
  const replay_match = measurement_sha256 === hashMeasurement(second);
  if (!replay_match) throw new Error("two measurement builds diverged");
  const facts = governanceFacts();
  const report = scoreTransfer({
    prereg: loaded.prereg,
    prereg_sha256: loaded.prereg_sha256,
    hypothesis_sha256: loaded.hypothesis_sha256,
    prereg_commit: facts.prereg_commit,
    silicon: loaded.silicon,
    input_hashes: loaded.input_hashes,
    plant: plantFacts(original),
    runs: first,
    measurement_sha256,
    replay_match,
    governance: facts,
    law: { kp_applied: law.kp_applied, kd_applied: law.kd_applied, tau_max_nm: original.tau_max_nm },
  });
  const sealed = sealFixture(report);
  const verdict = typeof report.verdict === "string" ? report.verdict : "";
  return { text: sealed.text, fixture_sha256: sealed.fixture_sha256, verdict };
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replaceAll("\\", "/") ?? "";
  return entry.endsWith("/scripts/transfer-silicon-robotics.ts");
}

if (isDirectRun()) {
  const built = buildTransferFixture();
  writeFileSync(join(root, FIXTURE_PATH), built.text);
  const parsed = JSON.parse(built.text) as { verdict: string; conditions: Record<string, { pass: boolean; reason: string }>; mapping_summary: { note: string } };
  console.log(JSON.stringify({
    wrote: FIXTURE_PATH,
    verdict: built.verdict,
    fixture_sha256: built.fixture_sha256,
    conditions: parsed.conditions,
    mapping: parsed.mapping_summary,
    check: CHECK_COMMAND,
  }, null, 2));
}
