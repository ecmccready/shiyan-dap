/**
 * TEST ONLY. The feature-selected robotics fixture stays replayable and unwired.
 * Run: npm run check:transfer-feature-selected
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha256Text } from "../src/lib/capability/engine/hash";
import {
  CHECK_COMMAND,
  FAMILY,
  FIXTURE_PATH,
  FRESH_SEEDS,
  HYPOTHESIS_SHA256,
  PLAN_COMMIT,
  PLAN_SHA256,
  SUPPLEMENT_COMMIT,
  SUPPLEMENT_PATH,
} from "../src/lib/capability/transfer-feature-selected";
import { buildFeatureFixture, logPath } from "./transfer-feature-selected";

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

function firstAdd(rel: string): string | null {
  const out = git(["log", "--diff-filter=A", "--format=%H", "--", rel]).stdout.trim();
  const lines = out.split("\n").filter((line) => line.length > 0);
  return lines[lines.length - 1] ?? null;
}

function isAncestor(earlier: string, later: string): boolean {
  return git(["merge-base", "--is-ancestor", earlier, later]).status === 0;
}

const planText = read("fixtures/capability/improvement-engine-plan-example.json");
const plan = JSON.parse(planText) as { plan_sha256?: string; hypothesis?: string; executed?: boolean };
check("frozen plan hash matches the locked value", plan.plan_sha256 === PLAN_SHA256);
const planAtCommit = git(["show", `${PLAN_COMMIT}:fixtures/capability/improvement-engine-plan-example.json`]).stdout;
check("frozen plan file is unmodified since the locked commit", planAtCommit === planText);
check("plan hypothesis hash matches", sha256Text(plan.hypothesis ?? "") === HYPOTHESIS_SHA256);

const supplementText = read(SUPPLEMENT_PATH);
const supplement = JSON.parse(supplementText) as { locked_before_results?: boolean; results_forbidden_in_this_file?: boolean; verdict?: unknown };
check("supplement stays locked and contains no verdict", supplement.locked_before_results === true && supplement.results_forbidden_in_this_file === true && supplement.verdict === undefined);
const supplementCommit = git(["log", "-1", "--format=%H", "--", SUPPLEMENT_PATH]).stdout.trim();
check("supplement commit is the freeze commit", supplementCommit === SUPPLEMENT_COMMIT);

const built = buildFeatureFixture();
const onDisk = read(FIXTURE_PATH);
check("replay matches the committed fixture", built.text === onDisk);
const report = JSON.parse(onDisk) as {
  verdict: "RETAINED" | "REJECTED";
  hypothesis_sha256: string;
  plan_sha256: string;
  plan_commit: string;
  supplement_sha256: string;
  supplement_commit: string;
  fixture_sha256: string;
  promote: string;
  label: string;
  live_isaac_lab_run: boolean;
  synthetic: boolean;
  degenerate: boolean;
  settles: string;
  does_not_settle: string;
  page_statement: string;
  conditions: Record<"C" | "P" | "R" | "G", { pass: boolean; reason: string }>;
  seeds: {
    seed: number;
    disturbance_profile: string;
    better_baseline: string;
    mapping: { degenerate: boolean; same_policy_everywhere: boolean; ties_always_greedy: boolean; ties_always_look_back: boolean };
    effect_pass: boolean;
    log_sha256: string;
  }[];
  replay: { command: string; check: string };
};
check("fixture hash field matches the body", report.fixture_sha256 === built.fixture_sha256);
check("fixture records the plan and the supplement",
  report.plan_sha256 === PLAN_SHA256
  && report.plan_commit === PLAN_COMMIT
  && report.supplement_sha256 === sha256Text(supplementText)
  && report.supplement_commit === SUPPLEMENT_COMMIT
  && report.hypothesis_sha256 === HYPOTHESIS_SHA256);
check("verdict matches C and P and R and G",
  (report.verdict === "RETAINED") === (report.conditions.C.pass && report.conditions.P.pass && report.conditions.R.pass && report.conditions.G.pass));
check("a degenerate seed fails P", report.seeds.every((seed) => !seed.mapping.degenerate || report.conditions.P.pass === false));
check("seeds and profile are the declared fresh set",
  report.seeds.map((seed) => seed.seed).join(",") === FRESH_SEEDS.join(",")
  && report.seeds.every((seed) => seed.disturbance_profile === `seed-${seed.seed}.${FAMILY}`));
check("page states what this settles and what it does not",
  report.settles.includes("settles the transfer question")
  && report.does_not_settle.includes("general cross-domain transfer")
  && report.does_not_settle.includes("live Isaac Lab")
  && report.does_not_settle.includes("physical hardware")
  && report.page_statement.includes(report.settles)
  && report.label === "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run."
  && report.live_isaac_lab_run === false
  && report.synthetic === true);
check("replay command is wired", report.replay.command === "npm run transfer:feature-selected" && report.replay.check === CHECK_COMMAND && report.promote === "C ∧ P ∧ R ∧ G");

for (const seed of FRESH_SEEDS) {
  const rel = logPath(seed);
  check(`log ${rel} matches the fixture hash`, sha256Text(read(rel)) === report.seeds.find((row) => row.seed === seed)?.log_sha256);
}

const resultsCommit = firstAdd(FIXTURE_PATH);
const supplementAdd = firstAdd(SUPPLEMENT_PATH);
check("supplement commit precedes the results commit",
  supplementAdd === SUPPLEMENT_COMMIT && resultsCommit !== null && isAncestor(supplementAdd, resultsCommit));
check("plan commit precedes the results commit", resultsCommit !== null && isAncestor(PLAN_COMMIT, resultsCommit));
const supplementTreeHasResult = git(["ls-tree", "-r", "--name-only", SUPPLEMENT_COMMIT, "--", FIXTURE_PATH]).stdout.trim();
check("supplement commit does not contain the result", supplementTreeHasResult.length === 0);

const selector = read("src/lib/capability/engine/feature-selector.ts");
const forbidden = ["quiet-prefix", "burst-hold", "modest-hold", "sustained-hold", "start_step", "end_step", "disturbance_profile", "impulse_slot", "extra_holds"];
const selectorHits = forbidden.filter((token) => selector.includes(token));
check("selector does not read ground-truth window labels", selectorHits.length === 0, selectorHits.join(", "));
check("selector does not import the plant or the supplement", !selector.includes("isaaclab") && !selector.includes(SUPPLEMENT_PATH) && !selector.includes("transfer-evaluator-v2"));
const runner = read("scripts/transfer-feature-selected.ts");
check("runner chooses recovery through SystemModel", runner.includes("selectRecoveryFromMeasuredFeatures") && runner.includes("completed.length !== frame"));
check("runner does not call the v2 window map", !runner.includes("chooseRecovery"));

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
const importPattern = /from\s+["'][^"']*transfer-feature-selected["']|import\s*\(\s*["'][^"']*transfer-feature-selected["']/;
const importers: string[] = [];
for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
  if (!/\.(ts|tsx|js|jsx)$/.test(rel)) continue;
  if (importPattern.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the scorer", importers.length === 0, importers.join(", "));
const level4Diff = git(["diff", "--name-only", PLAN_COMMIT, "--", "src/lib/level4"]).stdout.trim();
check("Level 4 is unchanged since the locked plan commit", level4Diff.length === 0, level4Diff);

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/feature-selector.ts",
  "src/lib/capability/transfer-feature-selected.ts",
  "src/components/FeatureSelectedTransfer.tsx",
  "scripts/transfer-feature-selected.ts",
  "scripts/check-transfer-feature-selected.ts",
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  FIXTURE_PATH,
  SUPPLEMENT_PATH,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("transfer:feature-selected is wired", pkg.scripts?.["transfer:feature-selected"]?.includes("scripts/transfer-feature-selected.ts") === true);
check("check:transfer-feature-selected is wired", pkg.scripts?.["check:transfer-feature-selected"]?.includes("scripts/check-transfer-feature-selected.ts") === true);

if (failed) process.exit(1);
console.log(`PASS check-transfer-feature-selected (${n} checks)`);
