/**
 * Replay the frozen second silicon-to-robotics transfer test.
 * The prereg is an input. This script does not edit it and does not retune after the rollouts.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run transfer:silicon-robotics-v2
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CHECK_COMMAND,
  FAMILY,
  FIXTURE_PATH,
  PREREG_PATH,
  chooseRecovery,
  constantHolds,
  hashMeasurement,
  loadFrozenInputs,
  scoreTransfer,
  sealTransferFixture,
  type ArmRun,
  type GovernanceFacts,
  type SeedRun,
} from "../src/lib/capability/transfer-evaluator-v2";
import { torqueAwareLaw } from "../src/lib/trajectory/isaaclab-controller";
import {
  buildDisturbanceTable,
  measureChosenPolicy,
  parseIsaacPrereg,
  type ConstantHold,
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

const importPattern = /from\s+["'][^"']*transfer-evaluator(?:-v2)?["']|import\s*\(\s*["'][^"']*transfer-evaluator(?:-v2)?["']|require\s*\(\s*["'][^"']*transfer-evaluator(?:-v2)?["']/;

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

function project(seed: number, noise: number): IsaacPrereg {
  const text = JSON.parse(read("fixtures/trajectory/isaaclab-prereg.json")) as Record<string, unknown>;
  const chirp = text.chirp as Record<string, unknown>;
  text.seed = seed;
  text.disturbance_profile = `seed-${seed}.${FAMILY}`;
  text.noise_scale_quiet_nm = noise;
  text.noise_scale_chirp_nm = noise;
  text.impulse = { start_step: 56, end_step: 72, joint: 1, amplitude_nm: 7 };
  text.chirp = { ...chirp, start_step: 90, end_step: 180, joint: 1, amplitude_nm: 0, f0_hz: 0.4, f_slope_hz_per_step: 0.015 };
  const parsed = parseIsaacPrereg(text);
  if (parsed.seed !== seed) throw new Error("projected seed mismatch");
  if (parsed.tau_max_nm !== 25 || parsed.lookback_window !== 8 || parsed.kp !== 50 || parsed.kd !== 5) {
    throw new Error("projected plant drifted");
  }
  if (parsed.steps !== 200 || parsed.dt_s !== 0.02) throw new Error("projected horizon drifted");
  if (parsed.impulse.amplitude_nm !== 7 || parsed.chirp.amplitude_nm !== 0) throw new Error("projected disturbance drifted");
  return parsed;
}

function assertSchedule(holds: ConstantHold[], windows: { start_step: number; end_step: number; deterministic_amplitude_nm: number; joint: number }[]): void {
  const silent = project(101, 0);
  const table = buildDisturbanceTable(silent, holds);
  if (table.length !== 200) throw new Error("disturbance table length drifted");
  for (let step = 0; step < table.length; step++) {
    const window = windows.find((row) => step >= row.start_step && step < row.end_step);
    if (!window) throw new Error(`step ${step} has no declared window`);
    const row = table[step];
    if (!row) throw new Error(`step ${step} missing`);
    for (let joint = 0; joint < 7; joint++) {
      const expected = joint === window.joint ? window.deterministic_amplitude_nm : 0;
      if (row[joint] !== expected) {
        throw new Error(`noise-free torque at step ${step} joint ${joint} is ${row[joint]}, expected ${expected}`);
      }
    }
  }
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

function measureOnce(law: ReturnType<typeof torqueAwareLaw>, windows: Parameters<typeof chooseRecovery>[0], holds: ConstantHold[]): SeedRun[] {
  const loaded = loadFrozenInputs(root);
  return loaded.prereg.seeds.fresh.map((seed) => {
    const prereg = project(seed, 0.04);
    const choose = (frame: number) => chooseRecovery(windows, frame);
    const greedy = toArm(measureChosenPolicy(prereg, "greedy", law, holds));
    const look = toArm(measureChosenPolicy(prereg, "look-back", law, holds));
    const selector = toArm(measureChosenPolicy(prereg, choose, law, holds));
    const constant = toArm(measureChosenPolicy(prereg, () => "greedy", law, holds));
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
  const holds = constantHolds(loaded.prereg);
  if (holds.length !== 2 || holds[0]?.amplitude_nm !== 0.35 || holds[1]?.amplitude_nm !== 7) {
    throw new Error("constant holds are not the modest hold and the sustained hold");
  }
  assertSchedule(holds, loaded.prereg.windows);
  const law = torqueAwareLaw();
  if (law.mode !== "torque-aware-damping" || law.kp_applied !== 20 || law.kd_applied !== 1.5) {
    throw new Error("scored law must be the torque-aware controller");
  }
  const first = measureOnce(law, loaded.prereg, holds);
  const second = measureOnce(law, loaded.prereg, holds);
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
    runs: first,
    measurement_sha256,
    replay_match,
    governance: facts,
    law: { kp_applied: law.kp_applied, kd_applied: law.kd_applied, tau_max_nm: 25 },
  });
  const sealed = sealTransferFixture(report);
  const verdict = typeof report.verdict === "string" ? report.verdict : "";
  return { text: sealed.text, fixture_sha256: sealed.fixture_sha256, verdict };
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replaceAll("\\", "/") ?? "";
  return entry.endsWith("/scripts/transfer-silicon-robotics-v2.ts");
}

if (isDirectRun()) {
  const built = buildTransferFixture();
  writeFileSync(join(root, FIXTURE_PATH), built.text);
  const parsed = JSON.parse(built.text) as {
    verdict: string;
    v1_evidence_relation: string;
    conditions: Record<string, { pass: boolean; reason: string }>;
    mapping_summary: { note: string };
    prereg_commit: string;
    prereg_sha256: string;
    hypothesis_sha256: string;
  };
  console.log(JSON.stringify({
    wrote: FIXTURE_PATH,
    verdict: built.verdict,
    v1_evidence_relation: parsed.v1_evidence_relation,
    fixture_sha256: built.fixture_sha256,
    prereg_commit: parsed.prereg_commit,
    prereg_sha256: parsed.prereg_sha256,
    hypothesis_sha256: parsed.hypothesis_sha256,
    conditions: parsed.conditions,
    mapping: parsed.mapping_summary,
    check: CHECK_COMMAND,
  }, null, 2));
}
