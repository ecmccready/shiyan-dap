/**
 * Replay the frozen feature-selected robotics test.
 * The plan and the supplement are inputs. This script does not edit them and does not retune after the rollouts.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run transfer:feature-selected
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256Text } from "../src/lib/capability/engine/hash";
import { selectRecoveryFromMeasuredFeatures, type CausalFeature, type Selection } from "../src/lib/capability/engine/system-model";
import {
  CHECK_COMMAND,
  FAMILY,
  FIXTURE_PATH,
  FRESH_SEEDS,
  SUPPLEMENT_COMMIT,
  SUPPLEMENT_PATH,
  hashMeasurement,
  loadFrozenSupplement,
  scoreFeatureSelected,
  sealFeatureFixture,
  type ArmRun,
  type ClassSteps,
  type GovernanceFacts,
  type SeedRun,
} from "../src/lib/capability/transfer-feature-selected";
import { torqueAwareLaw } from "../src/lib/trajectory/isaaclab-controller";
import {
  isaacStyleLog,
  parseIsaacPrereg,
  simulateChosenPolicy,
  type ConstantHold,
  type IsaacPrereg,
  type MeasuredStep,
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

const importPattern = /from\s+["'][^"']*transfer-feature-selected["']|import\s*\(\s*["'][^"']*transfer-feature-selected["']|require\s*\(\s*["'][^"']*transfer-feature-selected["']/;

function governanceFacts(): GovernanceFacts {
  const listed = git(["ls-tree", "-r", "--name-only", SUPPLEMENT_COMMIT, "--", FIXTURE_PATH]).stdout.trim();
  const level4_clean = git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === ""
    && git(["diff", "--name-only", SUPPLEMENT_COMMIT, "--", "src/lib/level4"]).stdout.trim() === "";
  const importers: string[] = [];
  for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
    if (!/\.(ts|tsx|js|jsx)$/.test(rel)) continue;
    if (importPattern.test(read(rel))) importers.push(rel);
  }
  return {
    level4_clean,
    production_unwired: importers.length === 0,
    supplement_commit_contains_result: listed.length > 0,
  };
}

function toCausal(step: MeasuredStep): CausalFeature {
  return {
    residual_peak_nm: step.residual_peak_nm,
    contact_force_n: step.contact_force_n,
    action_abs_mean_nm: step.action_abs_mean_nm,
    reward: step.reward,
    tracking_error_m: step.tracking_error_m,
    intervention_flag: step.intervention_flag,
  };
}

function project(seed: number, loaded: ReturnType<typeof loadFrozenSupplement>): IsaacPrereg {
  const text = JSON.parse(read("fixtures/trajectory/isaaclab-prereg.json")) as Record<string, unknown>;
  const plant = loaded.supplement;
  text.seed = seed;
  text.disturbance_profile = `seed-${seed}.${plant.family}`;
  text.noise_scale_quiet_nm = plant.noise_scale_nm;
  text.noise_scale_chirp_nm = plant.noise_scale_nm;
  text.impulse = { ...plant.impulse };
  text.chirp = {
    start_step: plant.chirp.start_step,
    end_step: plant.chirp.end_step,
    joint: plant.chirp.joint,
    amplitude_nm: plant.chirp.amplitude_nm,
    f0_hz: plant.chirp.f0_hz,
    f_slope_hz_per_step: plant.chirp.f_slope_hz_per_step,
  };
  const parsed = parseIsaacPrereg(text);
  if (parsed.seed !== seed || parsed.tau_max_nm !== 25 || parsed.steps !== 200) throw new Error("projected plant drifted");
  return parsed;
}

function holdsOf(loaded: ReturnType<typeof loadFrozenSupplement>): ConstantHold[] {
  return loaded.supplement.holds.map((hold) => ({ ...hold }));
}

function toArm(report: ReturnType<typeof simulateChosenPolicy>["report"]): ArmRun {
  return { ...report };
}

function classSteps(selections: readonly Selection[]): ClassSteps {
  const counts: ClassSteps = { sparse: 0, modest: 0, burst: 0, sustained: 0 };
  for (const selection of selections) counts[selection.silicon_class] += 1;
  return counts;
}

function combineLog(prereg: IsaacPrereg, greedy: ReturnType<typeof simulateChosenPolicy>, look: ReturnType<typeof simulateChosenPolicy>, selected: ReturnType<typeof simulateChosenPolicy>): string {
  const greedyLines = isaacStyleLog(prereg, greedy.samples, "greedy").trim().split("\n");
  const lookLines = isaacStyleLog(prereg, look.samples, "look-back").trim().split("\n").slice(1);
  const selectedLines = isaacStyleLog(prereg, selected.samples, "feature-selected").trim().split("\n").slice(1);
  return `${[...greedyLines, ...lookLines, ...selectedLines].join("\n")}\n`;
}

export function logPath(seed: number): string {
  return `fixtures/trajectory/feature-selected-seed${seed}.isaac.jsonl`;
}

function measureOnce(loaded: ReturnType<typeof loadFrozenSupplement>, law: ReturnType<typeof torqueAwareLaw>, holds: ConstantHold[]): { runs: SeedRun[]; logs: { path: string; text: string }[] } {
  const thresholds = loaded.supplement.thresholds;
  const logs: { path: string; text: string }[] = [];
  const runs = loaded.supplement.fresh.map((seed) => {
    const prereg = project(seed, loaded);
    const selections: Selection[] = [];
    const choose = (frame: number, completed: readonly MeasuredStep[]) => {
      if (completed.length !== frame) throw new Error(`step ${frame} saw ${completed.length} completed steps`);
      const selection = selectRecoveryFromMeasuredFeatures(completed.map(toCausal), thresholds);
      selections.push(selection);
      return selection.policy;
    };
    const greedy = simulateChosenPolicy(prereg, "greedy", law, holds);
    const look = simulateChosenPolicy(prereg, "look-back", law, holds);
    const selected = simulateChosenPolicy(prereg, choose, law, holds);
    if (selections.length !== prereg.steps) throw new Error(`seed ${seed} did not record one selection per step`);
    for (let index = 0; index < selections.length; index += 1) {
      if (selected.samples[index]?.policy !== selections[index]?.policy) {
        throw new Error(`seed ${seed} step ${index} recovery does not match SystemModel`);
      }
    }
    const constant = simulateChosenPolicy(prereg, () => "greedy", law, holds);
    if (constant.report.action_sha256 !== greedy.report.action_sha256) {
      throw new Error(`function policy diverged from the string greedy policy on seed ${seed}`);
    }
    const text = combineLog(prereg, greedy, look, selected);
    logs.push({ path: logPath(seed), text });
    return {
      seed,
      disturbance_profile: prereg.disturbance_profile,
      selector: toArm(selected.report),
      greedy: toArm(greedy.report),
      look_back: toArm(look.report),
      class_steps: classSteps(selections),
      log_sha256: sha256Text(text),
    };
  });
  return { runs, logs };
}

export function buildFeatureFixture(): { text: string; fixture_sha256: string; verdict: string; logs: { path: string; text: string }[] } {
  const loaded = loadFrozenSupplement(root);
  if (loaded.supplement.fresh.join(",") !== FRESH_SEEDS.join(",")) throw new Error("fresh seeds drifted");
  if (loaded.supplement.family !== FAMILY) throw new Error("family drifted");
  const holds = holdsOf(loaded);
  const law = torqueAwareLaw();
  if (law.mode !== "torque-aware-damping" || law.kp_applied !== 20 || law.kd_applied !== 1.5) {
    throw new Error("scored law must be the torque-aware controller");
  }
  const first = measureOnce(loaded, law, holds);
  const second = measureOnce(loaded, law, holds);
  const measurement_sha256 = hashMeasurement(first.runs);
  const replay_match = measurement_sha256 === hashMeasurement(second.runs)
    && first.logs.every((log, index) => log.text === second.logs[index]?.text);
  if (!replay_match) throw new Error("two measurement builds diverged");
  const report = scoreFeatureSelected({
    hypothesis: loaded.hypothesis,
    supplement_sha256: loaded.supplement_sha256,
    input_hashes: loaded.input_hashes,
    runs: first.runs,
    measurement_sha256,
    replay_match,
    governance: governanceFacts(),
  });
  const sealed = sealFeatureFixture(report);
  const verdict = typeof report.verdict === "string" ? report.verdict : "";
  return { text: sealed.text, fixture_sha256: sealed.fixture_sha256, verdict, logs: first.logs };
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replaceAll("\\", "/") ?? "";
  return entry.endsWith("/scripts/transfer-feature-selected.ts");
}

if (isDirectRun()) {
  const built = buildFeatureFixture();
  for (const log of built.logs) writeFileSync(join(root, log.path), log.text);
  writeFileSync(join(root, FIXTURE_PATH), built.text);
  const parsed = JSON.parse(built.text) as {
    verdict: string;
    fixture_sha256: string;
    plan_sha256: string;
    plan_commit: string;
    supplement_sha256: string;
    supplement_commit: string;
    measurement_sha256: string;
    conditions: Record<string, { pass: boolean; reason: string }>;
    settles: string;
    does_not_settle: string;
    degenerate: boolean;
  };
  console.log(JSON.stringify({
    wrote: FIXTURE_PATH,
    logs: built.logs.map((log) => log.path),
    verdict: parsed.verdict,
    degenerate: parsed.degenerate,
    fixture_sha256: parsed.fixture_sha256,
    plan_sha256: parsed.plan_sha256,
    plan_commit: parsed.plan_commit,
    supplement_sha256: parsed.supplement_sha256,
    supplement_commit: parsed.supplement_commit,
    measurement_sha256: parsed.measurement_sha256,
    conditions: parsed.conditions,
    settles: parsed.settles,
    does_not_settle: parsed.does_not_settle,
    check: CHECK_COMMAND,
  }, null, 2));
}
