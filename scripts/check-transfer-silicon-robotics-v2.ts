/** TEST ONLY. The second silicon-to-robotics transfer fixture stays replayable and unwired.
 * Run: npm run check:transfer-silicon-robotics-v2
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildTransferFixture } from "./transfer-silicon-robotics-v2";
import {
  CHECK_COMMAND,
  FAMILY,
  FIXTURE_PATH,
  FORBIDDEN_SEEDS,
  FRESH_SEEDS,
  HYPOTHESIS,
  HYPOTHESIS_SHA256,
  PHI_EFFECT_MIN,
  PHI_NOT_WORSE_TOLERANCE,
  PREREG_PATH,
  REPLAY_COMMAND,
  EXPECTED_PREDICTION_SHA256,
  sha256Text,
  stableJson,
} from "../src/lib/capability/transfer-evaluator-v2";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

function git(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

const r4 = (value: number) => Number(value.toFixed(4));

const built = buildTransferFixture();
const onDisk = read(FIXTURE_PATH);
const report = JSON.parse(onDisk) as {
  verdict: "RETAINED" | "REJECTED";
  hypothesis: string;
  hypothesis_sha256: string;
  prereg_sha256: string;
  prereg_commit: string;
  fixture_sha256: string;
  measurement_sha256: string;
  label: string;
  live_isaac_lab_run: boolean;
  synthetic: boolean;
  page_statement: string;
  proof_note: string;
  promote: string;
  v1_evidence_relation: "STRENGTHENS" | "WEAKENS" | "LEAVES UNCHANGED";
  v1_evidence_relation_reason: string;
  silicon: { verdict: string; prediction_sha256: string; classes: Record<string, string> };
  thresholds: { phi_effect_min: number; phi_not_worse_tolerance: number; correctness_tolerance_m: number };
  profile: { family: string };
  conditions: Record<"C" | "P" | "R" | "G", { pass: boolean; reason: string }>;
  seeds: {
    seed: number;
    disturbance_profile: string;
    better_baseline: string;
    performance_pass: boolean;
    correctness_pass: boolean;
    safety_stop_not_increased: boolean;
    selector: {
      final_error_m: number;
      phi: number;
      safety_stops: number;
      interventions: number;
      delta_phi_vs_greedy: number;
      delta_phi_vs_look_back: number;
      delta_phi_vs_baseline: number;
      lookback_steps: number;
      greedy_steps: number;
      finite: boolean;
    };
    always_greedy: { phi: number; final_error_m: number; interventions: number; safety_stops: number; mtbi_seconds: number | null };
    always_look_back: { phi: number; final_error_m: number; interventions: number; safety_stops: number; mtbi_seconds: number | null };
    mapping: { lookback_steps: number; greedy_steps: number; same_policy_everywhere: boolean; ties_always_greedy: boolean; ties_always_look_back: boolean };
  }[];
  gate: { locked: boolean; status_line: string; met_count: number; condition_count: number };
  law: { tau_max_nm: number; tau_max_status: string };
  mapping_summary: { note: string; meaningful: boolean };
  replay: { command: string; check: string };
};
const prereg = JSON.parse(read(PREREG_PATH)) as {
  hypothesis: string;
  hypothesis_sha256: string;
  thresholds: { phi_effect_min: number; phi_not_worse_tolerance: number };
  seeds: { fresh: number[]; forbidden_already_used: number[] };
  disturbance_profiles: { family: string };
  statements: Record<string, string>;
  proof_notes: Record<string, string>;
  evidence_relation_text: Record<string, string>;
  locked_before_results: boolean;
  results_forbidden_in_this_file: boolean;
};

check("replay writes the committed fixture", built.text === onDisk, `built ${built.fixture_sha256}`);
check("fixture hash matches the document without that field", (() => {
  const parsed = JSON.parse(onDisk) as Record<string, unknown>;
  const recorded = parsed.fixture_sha256;
  delete parsed.fixture_sha256;
  return recorded === report.fixture_sha256 && sha256Text(stableJson(parsed)) === report.fixture_sha256;
})());
check("hypothesis text and hash", report.hypothesis === HYPOTHESIS && report.hypothesis_sha256 === HYPOTHESIS_SHA256 && sha256Text(HYPOTHESIS) === HYPOTHESIS_SHA256);
check("prereg hash and locked hypothesis", report.prereg_sha256 === sha256Text(read(PREREG_PATH)) && prereg.hypothesis === HYPOTHESIS && prereg.hypothesis_sha256 === HYPOTHESIS_SHA256 && prereg.locked_before_results === true && prereg.results_forbidden_in_this_file === true);
check("effect size is the declared floor",
  prereg.thresholds.phi_effect_min === PHI_EFFECT_MIN
  && prereg.thresholds.phi_not_worse_tolerance === PHI_NOT_WORSE_TOLERANCE
  && report.thresholds.phi_effect_min === 0.005
  && report.thresholds.phi_not_worse_tolerance === 0
  && report.thresholds.correctness_tolerance_m === 0.05);
check("silicon prediction hash and class rule",
  report.silicon.prediction_sha256 === EXPECTED_PREDICTION_SHA256
  && report.silicon.verdict === "RETAINED"
  && report.silicon.classes.burst === "n4-full-scan"
  && report.silicon.classes.sparse === "hybrid"
  && report.silicon.classes.modest === "hybrid"
  && report.silicon.classes.sustained === "hybrid");
check("fresh seeds are 101, 103, and 107", report.seeds.map((seed) => seed.seed).join(",") === FRESH_SEEDS.join(",") && prereg.seeds.fresh.join(",") === FRESH_SEEDS.join(","));
check("forbidden seeds are absent", report.seeds.every((seed) => !FORBIDDEN_SEEDS.includes(seed.seed as (typeof FORBIDDEN_SEEDS)[number])) && prereg.seeds.forbidden_already_used.join(",") === FORBIDDEN_SEEDS.join(","));
check("profile is lateral-dual-step", report.profile.family === FAMILY && prereg.disturbance_profiles.family === FAMILY && report.seeds.every((seed) => seed.disturbance_profile === `seed-${seed.seed}.${FAMILY}`));

let derivedPass = true;
for (const seed of report.seeds) {
  const deltaGreedy = r4(seed.selector.phi - seed.always_greedy.phi);
  const deltaLook = r4(seed.selector.phi - seed.always_look_back.phi);
  const better = seed.always_greedy.phi > seed.always_look_back.phi
    ? "greedy"
    : seed.always_look_back.phi > seed.always_greedy.phi
      ? "look-back"
      : seed.always_greedy.interventions < seed.always_look_back.interventions
        ? "greedy"
        : seed.always_look_back.interventions < seed.always_greedy.interventions
          ? "look-back"
          : seed.always_greedy.safety_stops <= seed.always_look_back.safety_stops
            ? "greedy"
            : "look-back";
  const deltaBetter = better === "greedy" ? deltaGreedy : deltaLook;
  const progress = deltaGreedy >= 0.005 && deltaLook >= 0.005;
  const economy = seed.selector.interventions < seed.always_greedy.interventions
    && seed.selector.interventions < seed.always_look_back.interventions
    && seed.selector.safety_stops < seed.always_greedy.safety_stops
    && seed.selector.safety_stops < seed.always_look_back.safety_stops
    && deltaGreedy >= 0
    && deltaLook >= 0;
  const armNotWorse = (armDistance: number) => armDistance <= 0.05 ? seed.selector.final_error_m <= 0.05 : seed.selector.final_error_m <= armDistance;
  const correctnessNotWorse = armNotWorse(seed.always_greedy.final_error_m) && armNotWorse(seed.always_look_back.final_error_m);
  const safetyNotWorse = seed.selector.interventions <= seed.always_greedy.interventions
    && seed.selector.interventions <= seed.always_look_back.interventions
    && seed.selector.safety_stops <= seed.always_greedy.safety_stops
    && seed.selector.safety_stops <= seed.always_look_back.safety_stops;
  const performance = correctnessNotWorse && safetyNotWorse && (progress || economy);
  const correctness = seed.selector.finite && seed.selector.final_error_m <= 0.05 && seed.selector.safety_stops === 0;
  if (deltaGreedy !== seed.selector.delta_phi_vs_greedy || deltaLook !== seed.selector.delta_phi_vs_look_back || deltaBetter !== seed.selector.delta_phi_vs_baseline) derivedPass = false;
  if (better !== seed.better_baseline || performance !== seed.performance_pass || correctness !== seed.correctness_pass) derivedPass = false;
  if (seed.mapping.lookback_steps !== 16 || seed.mapping.greedy_steps !== 184) derivedPass = false;
  if (!Number.isFinite(seed.always_greedy.phi) || !Number.isFinite(seed.always_look_back.phi)) derivedPass = false;
}
check("stored comparisons match the frozen rule", derivedPass);
const safetyIncreased = report.seeds.some((seed) => seed.selector.safety_stops > seed.always_greedy.safety_stops || seed.selector.safety_stops > seed.always_look_back.safety_stops);
const promote = report.conditions.C.pass && report.conditions.P.pass && report.conditions.R.pass && report.conditions.G.pass;
const expectedRelation = report.verdict === "RETAINED"
  ? "STRENGTHENS"
  : !report.conditions.C.pass || !report.conditions.P.pass || safetyIncreased
    ? "WEAKENS"
    : "LEAVES UNCHANGED";
check("verdict matches C and P and R and G", (report.verdict === "RETAINED") === promote && report.promote === "C ∧ P ∧ R ∧ G");
check("v1 evidence relation follows the frozen rule", report.v1_evidence_relation === expectedRelation && report.v1_evidence_relation_reason === prereg.evidence_relation_text[expectedRelation] && report.v1_evidence_relation_reason.includes(expectedRelation));
for (const key of ["C", "P", "R", "G"] as const) {
  check(`${key} has a pass bit and a reason`, typeof report.conditions[key].pass === "boolean" && report.conditions[key].reason.length > 0);
}
check("statement and proof note are the frozen pair",
  report.page_statement === prereg.statements[report.verdict] && report.proof_note === prereg.proof_notes[report.verdict]);
check("rejected result says transfer was not demonstrated", report.verdict !== "REJECTED" || report.page_statement.includes("was not demonstrated"));
check("label is the fixture limitation", report.label === "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run." && report.live_isaac_lab_run === false && report.synthetic === true);
check("gate stays locked at zero", report.gate.locked === true && report.gate.status_line === "LOCKED" && report.gate.met_count === 0 && report.gate.condition_count === 5);
check("torque limit stays 25 Nm", report.law.tau_max_nm === 25 && report.law.tau_max_status === "unchanged");
check("each seed records both fixed baselines", report.seeds.every((seed) => Number.isFinite(seed.selector.final_error_m) && Number.isFinite(seed.selector.delta_phi_vs_greedy) && Number.isFinite(seed.selector.delta_phi_vs_look_back) && (seed.better_baseline === "greedy" || seed.better_baseline === "look-back")));
check("mapping note is present and the map is not a single policy", report.mapping_summary.note.length > 0 && report.seeds.every((seed) => seed.mapping.same_policy_everywhere === false));
check("replay commands", report.replay.command === REPLAY_COMMAND && report.replay.check === CHECK_COMMAND);

const v1 = JSON.parse(read("fixtures/capability/transfer-silicon-to-robotics-v1.json")) as { fixture_sha256: string; verdict: string };
check("v1 fixture is untouched", v1.fixture_sha256 === "e2e29af62088353417417f750d9c7093af51544b9d7427163061c6499368d923" && v1.verdict === "RETAINED");

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["transfer:silicon-robotics-v2"]?.includes("scripts/transfer-silicon-robotics-v2.ts") === true
  && pkg.scripts?.["check:transfer-silicon-robotics-v2"]?.includes("scripts/check-transfer-silicon-robotics-v2.ts") === true
  && pkg.scripts?.["transfer:silicon-robotics"]?.includes("scripts/transfer-silicon-robotics.ts") === true
  && pkg.scripts?.["check:transfer-silicon-robotics"]?.includes("scripts/check-transfer-silicon-robotics.ts") === true);

const preregCommit = git(["log", "-1", "--format=%H", "--", PREREG_PATH]).stdout.trim();
const evidenceCommit = git(["log", "-1", "--format=%H", "--", FIXTURE_PATH]).stdout.trim();
const preregFiles = git(["diff-tree", "--no-commit-id", "--name-only", "-r", preregCommit]).stdout.trim().split("\n").filter(Boolean);
check("prereg commit is recorded", preregCommit === report.prereg_commit && preregCommit === "891ae3e1060b9a665db27a78803b329718718f7d");
check("prereg commit contains only the prereg file", preregFiles.length === 1 && preregFiles[0] === PREREG_PATH);
check("prereg commit does not contain the result", git(["ls-tree", "-r", "--name-only", preregCommit, "--", FIXTURE_PATH]).stdout.trim() === "");
check(
  "prereg commit precedes the result commit",
  evidenceCommit.length === 40 && evidenceCommit !== preregCommit && git(["merge-base", "--is-ancestor", preregCommit, evidenceCommit]).status === 0,
  `prereg ${preregCommit} result ${evidenceCommit}`,
);
check("level4 is untouched since the prereg commit", git(["diff", "--name-only", preregCommit, "--", "src/lib/level4"]).stdout.trim() === "" && git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === "");

const importPattern = /from\s+["'][^"']*transfer-evaluator(?:-v2)?["']|import\s*\(\s*["'][^"']*transfer-evaluator(?:-v2)?["']|require\s*\(\s*["'][^"']*transfer-evaluator(?:-v2)?["']/;
const evaluator = read("src/lib/capability/transfer-evaluator-v2.ts");
check("evaluator does not import the plant or the simulator", !/from\s+["'][^"']*(level4|isaaclab)["']/.test(evaluator) && !/writeFileSync|appendFileSync/.test(evaluator));
check("evaluator reads the v2 prereg", evaluator.includes("readFileSync") && evaluator.includes(PREREG_PATH));
const productionHits: string[] = [];
function walkHits(rel: string): void {
  const abs = join(root, rel);
  if (!statSync(abs).isDirectory()) {
    if (/\.(ts|tsx|js|jsx)$/.test(rel) && importPattern.test(read(rel))) productionHits.push(rel);
    return;
  }
  for (const name of readdirSync(abs)) walkHits(`${rel}/${name}`);
}
walkHits("src/app");
walkHits("src/lib/level4");
check("no production route or Level 4 file imports the evaluator", productionHits.length === 0, productionHits.join(", "));

const pages = [
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
];
check("three workbench pages render v1 and v2", pages.every((rel) => read(rel).includes("SiliconRoboticsTransfer") && read(rel).includes("SiliconRoboticsTransferV2")));
const component = read("src/components/SiliconRoboticsTransferV2.tsx");
check("component renders the frozen statement, the relation, and both baselines",
  component.includes("{report.page_statement}")
  && component.includes("{report.v1_evidence_relation_reason}")
  && component.includes("{report.proof_note}")
  && component.includes("delta_phi_vs_greedy")
  && component.includes("delta_phi_vs_look_back")
  && component.includes("safety_stops")
  && component.includes("data-silicon-robotics-transfer-v2")
  && component.includes("data-v1-evidence-relation"));
check("component is a server component", !component.includes("use client"));
check("v1 component remains", read("src/components/SiliconRoboticsTransfer.tsx").includes("data-silicon-robotics-transfer"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/transfer-evaluator-v2.ts",
  "src/components/SiliconRoboticsTransferV2.tsx",
  "scripts/transfer-silicon-robotics-v2.ts",
  "scripts/check-transfer-silicon-robotics-v2.ts",
  FIXTURE_PATH,
  PREREG_PATH,
  ...pages,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent", tierHits.length === 0, tierHits.join(", "));

if (failed) {
  console.log(`FAIL check-transfer-silicon-robotics-v2 (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-transfer-silicon-robotics-v2 (${n} checks)`);
