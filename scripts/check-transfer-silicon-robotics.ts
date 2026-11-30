/** TEST ONLY. One silicon-to-robotics transfer fixture stays replayable and unwired.
 * Run: npm run check:transfer-silicon-robotics
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildTransferFixture } from "./transfer-silicon-robotics";
import {
  CHECK_COMMAND,
  FIXTURE_PATH,
  FORBIDDEN_SEEDS,
  FRESH_SEEDS,
  HYPOTHESIS,
  PREREG_PATH,
  REPLAY_COMMAND,
  EXPECTED_PREDICTION_SHA256,
  sha256Text,
  stableJson,
} from "../src/lib/capability/transfer-evaluator";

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
  silicon: { verdict: string; prediction_sha256: string; classes: Record<string, string> };
  conditions: Record<"C" | "P" | "R" | "G", { pass: boolean; reason: string }>;
  seeds: { seed: number; better_baseline: string; selector: { final_distance_m: number; safety_stop_count: number; delta_phi_vs_greedy: number; delta_phi_vs_look_back: number }; greedy: { safety_stop_count: number }; look_back: { safety_stop_count: number } }[];
  gate: { locked: boolean; status_line: string; met_count: number; condition_count: number };
  law: { tau_max_nm: number; tau_max_status: string };
  mapping_summary: { same_policy_everywhere: boolean; ties_a_fixed_baseline: boolean; note: string };
  replay: { command: string; check: string };
};
const prereg = JSON.parse(read(PREREG_PATH)) as { statements: Record<string, string>; proof_notes: Record<string, string> };

check("replay writes the committed fixture", built.text === onDisk, `built ${built.fixture_sha256}`);
check("fixture hash matches the document without that field", (() => {
  const parsed = JSON.parse(onDisk) as Record<string, unknown>;
  const recorded = parsed.fixture_sha256;
  delete parsed.fixture_sha256;
  return recorded === report.fixture_sha256 && sha256Text(stableJson(parsed)) === report.fixture_sha256;
})());
check("hypothesis text and hash", report.hypothesis === HYPOTHESIS && report.hypothesis_sha256 === sha256Text(HYPOTHESIS));
check("prereg hash", report.prereg_sha256 === sha256Text(read(PREREG_PATH)));
check("silicon prediction hash and class rule",
  report.silicon.prediction_sha256 === EXPECTED_PREDICTION_SHA256
  && report.silicon.verdict === "RETAINED"
  && report.silicon.classes.burst === "n4-full-scan"
  && report.silicon.classes.sparse === "hybrid"
  && report.silicon.classes.modest === "hybrid"
  && report.silicon.classes.sustained === "hybrid");
check("fresh seeds are 71 and 89", report.seeds.map((seed) => seed.seed).join(",") === FRESH_SEEDS.join(","));
check("forbidden seeds are absent", report.seeds.every((seed) => !FORBIDDEN_SEEDS.includes(seed.seed as (typeof FORBIDDEN_SEEDS)[number])));
const promote = report.conditions.C.pass && report.conditions.P.pass && report.conditions.R.pass && report.conditions.G.pass;
check("verdict matches C and P and R and G", (report.verdict === "RETAINED") === promote && report.promote === "C ∧ P ∧ R ∧ G");
for (const key of ["C", "P", "R", "G"] as const) {
  check(`${key} has a pass bit and a reason`, typeof report.conditions[key].pass === "boolean" && report.conditions[key].reason.length > 0);
}
check("statement and proof note are the frozen pair",
  report.page_statement === prereg.statements[report.verdict] && report.proof_note === prereg.proof_notes[report.verdict]);
check("label is the fixture limitation", report.label === "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run." && report.live_isaac_lab_run === false && report.synthetic === true);
check("gate stays locked at zero", report.gate.locked === true && report.gate.status_line === "LOCKED" && report.gate.met_count === 0 && report.gate.condition_count === 5);
check("torque limit stays 25 Nm", report.law.tau_max_nm === 25 && report.law.tau_max_status === "unchanged");
check("each seed records both fixed baselines", report.seeds.every((seed) => Number.isFinite(seed.selector.final_distance_m) && Number.isFinite(seed.selector.delta_phi_vs_greedy) && Number.isFinite(seed.selector.delta_phi_vs_look_back) && (seed.better_baseline === "greedy" || seed.better_baseline === "look-back")));
check("mapping note is present", report.mapping_summary.note.length > 0);
check("replay commands", report.replay.command === REPLAY_COMMAND && report.replay.check === CHECK_COMMAND);

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package scripts are wired",
  pkg.scripts?.["transfer:silicon-robotics"]?.includes("scripts/transfer-silicon-robotics.ts") === true
  && pkg.scripts?.["check:transfer-silicon-robotics"]?.includes("scripts/check-transfer-silicon-robotics.ts") === true);

const preregCommit = git(["log", "-1", "--format=%H", "--", PREREG_PATH]).stdout.trim();
const evidenceCommit = git(["log", "-1", "--format=%H", "--", FIXTURE_PATH]).stdout.trim();
check("prereg commit is recorded", preregCommit === report.prereg_commit && /^[0-9a-f]{40}$/.test(preregCommit));
check("prereg commit does not contain the result", git(["ls-tree", "-r", "--name-only", preregCommit, "--", FIXTURE_PATH]).stdout.trim() === "");
check(
  "prereg commit precedes the result commit",
  evidenceCommit.length === 40 && evidenceCommit !== preregCommit && git(["merge-base", "--is-ancestor", preregCommit, evidenceCommit]).status === 0,
  `prereg ${preregCommit} result ${evidenceCommit}`,
);
check("level4 is untouched since the prereg commit", git(["diff", "--name-only", preregCommit, "--", "src/lib/level4"]).stdout.trim() === "" && git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === "");

const importPattern = /from\s+["'][^"']*transfer-evaluator["']|import\s*\(\s*["'][^"']*transfer-evaluator["']|require\s*\(\s*["'][^"']*transfer-evaluator["']/;
const evaluator = read("src/lib/capability/transfer-evaluator.ts");
check("evaluator does not import the plant or the simulator", !/from\s+["'][^"']*(level4|isaaclab)["']/.test(evaluator) && !/writeFileSync|appendFileSync/.test(evaluator));
check("evaluator reads fixtures", evaluator.includes("readFileSync") && evaluator.includes(PREREG_PATH));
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
check("three workbench pages render the result", pages.every((rel) => read(rel).includes("SiliconRoboticsTransfer")));
const component = read("src/components/SiliconRoboticsTransfer.tsx");
check("component renders the frozen statement, the note, and the comparison",
  component.includes("{report.page_statement}")
  && component.includes("{report.proof_note}")
  && component.includes("delta_phi_vs_greedy")
  && component.includes("delta_phi_vs_look_back")
  && component.includes("safety_stop_count")
  && component.includes("data-silicon-robotics-transfer"));
check("component is a server component", !component.includes("use client"));

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/transfer-evaluator.ts",
  "src/components/SiliconRoboticsTransfer.tsx",
  "scripts/transfer-silicon-robotics.ts",
  "scripts/check-transfer-silicon-robotics.ts",
  FIXTURE_PATH,
  PREREG_PATH,
  ...pages,
  "src/app/page.tsx",
  "README.md",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent", tierHits.length === 0, tierHits.join(", "));

if (failed) {
  console.log(`FAIL check-transfer-silicon-robotics (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-transfer-silicon-robotics (${n} checks)`);
