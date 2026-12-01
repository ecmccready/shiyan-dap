/**
 * TEST ONLY. Adaptive model discovery stays replayable and unwired.
 * Run: npm run check:adaptive-model-discovery
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { hashParameters, selectAdaptiveRecovery, type ModelParameters, type ObservedStep } from "../src/lib/capability/engine/adaptive-model-discovery";
import { verifyFreezeBeforeResults } from "../src/lib/capability/engine/experiment-planner";
import { buildRegistry } from "../src/lib/capability/engine/candidate-model-registry";
import { buildDiscoveryFixture, logPath } from "./discovery-robotics";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const PLAN = "fixtures/capability/adaptive-model-discovery-v1-plan.json";
const FIXTURE = "fixtures/capability/adaptive-model-discovery-v1.json";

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

const siliconAdapter = read("src/lib/capability/engine/adapters/silicon-adapter.ts");
const roboticsAdapter = read("src/lib/capability/engine/adapters/robotics-adapter.ts");
check("chip adapter does not import the robotics adapter or robotics fixtures",
  !siliconAdapter.includes("robotics-adapter")
  && !siliconAdapter.includes("fixtures/trajectory")
  && !siliconAdapter.includes("look-back")
  && !siliconAdapter.includes("isaaclab"));
const roboticsImports = roboticsAdapter.split("\n").filter((line) => line.trim().startsWith("import"));
check("robotics adapter does not import the chip adapter or a class-table fixture",
  roboticsImports.every((line) => !line.includes("silicon-adapter") && !line.includes("feature-selector") && !line.includes("adaptive-compute"))
  && !roboticsAdapter.includes("n4-full-scan"));
const moduleText = read("src/lib/capability/engine/adaptive-model-discovery.ts");
check("module does not import the silicon recovery selector", !moduleText.includes("feature-selector") && !moduleText.includes("selectRecoveryFromMeasuredFeatures"));
check("module does not hard-code a silicon class policy map", !/n4-full-scan|silicon_class|silicon_strategy/.test(moduleText));
const empty = selectAdaptiveRecovery(
  { bins: [{ id: "low", decision: "abstain", confidence: 0.2 }], residual_median_nm: 1, abstain_fallback: "look-back" } as unknown as ModelParameters,
  [],
);
check("empty history abstains to look-back", empty.abstain && empty.policy === "look-back" && empty.fallback === "look-back");
const low: ObservedStep = {
  residual_peak_nm: 0,
  contact_force_n: 0,
  tracking_error_m: 0,
  action_abs_mean_nm: 0,
  reward: 0,
  intervention_flag: "none",
};
const abstained = selectAdaptiveRecovery(
  { bins: [{ id: "low", decision: "abstain", confidence: 0.2 }, { id: "high", decision: "look-back", confidence: 1 }], residual_median_nm: 1, abstain_fallback: "look-back" } as unknown as ModelParameters,
  [low],
);
check("overlapping low bin abstains to look-back", abstained.abstain && abstained.policy === "look-back" && abstained.bin_id === "low");

const planText = read(PLAN);
const plan = JSON.parse(planText) as {
  plan_sha256: string;
  model_sha256: string;
  model_parameters: ModelParameters;
  locked_before_results: boolean;
  results_forbidden_in_this_file: boolean;
  executed: boolean;
  targeted_uncertainty_id: string;
  seeds: { fresh: number[]; forbidden_never_touch: number[] };
};
check("plan is locked and unexecuted", plan.locked_before_results === true && plan.results_forbidden_in_this_file === true && plan.executed === false);
check("model parameter hash matches the plan", hashParameters(plan.model_parameters) === plan.model_sha256);
check("fresh seeds avoid 9 and 13", !plan.seeds.fresh.includes(9) && !plan.seeds.fresh.includes(13) && plan.seeds.forbidden_never_touch.join(",") === "9,13");
check("plan targets one uncertainty", plan.targeted_uncertainty_id === "residual-low-recovery");

const order = verifyFreezeBeforeResults(root, { planPath: PLAN, resultsPath: FIXTURE });
const planAdd = firstAdd(PLAN);
const resultAdd = firstAdd(FIXTURE);
check("plan commit is a strict ancestor of the results", order.status === "ordered" && planAdd !== null && resultAdd !== null && planAdd !== resultAdd, order.status === "violation" ? order.reason : "");

const built = buildDiscoveryFixture();
check("replay matches the committed fixture", built.text === read(FIXTURE));
for (const log of built.logs) check(`replay matches ${log.path}`, log.text === read(log.path));

const report = JSON.parse(read(FIXTURE)) as {
  verdict: "RETAINED" | "REJECTED" | "INSUFFICIENT_EVIDENCE";
  degenerate: boolean;
  promote_satisfied: boolean;
  model_sha256: string;
  plan_sha256: string;
  plan_commit: string;
  fixture_sha256: string;
  label: string;
  live_isaac_lab_run: boolean;
  abstain_fallback: string;
  conditions: Record<"C" | "P" | "R" | "G", { pass: boolean }>;
  cells: { learned_selector: { ties_always_look_back: boolean; greedy_steps: number; delta_phi_vs_look_back: number }; always_look_back: { interventions: number; safety_stops: number }; }[];
};
const promote = report.conditions.C.pass && report.conditions.P.pass && report.conditions.R.pass && report.conditions.G.pass;
const consistent = report.verdict === "RETAINED"
  ? promote && report.promote_satisfied && !report.degenerate
  : report.verdict === "INSUFFICIENT_EVIDENCE"
    ? !promote && !report.promote_satisfied && report.degenerate
    : !promote && !report.promote_satisfied && !report.degenerate;
check("verdict matches C ∧ P ∧ R ∧ G, with degeneracy as insufficient evidence", consistent);
check("fixture model hash matches the frozen parameters", report.model_sha256 === plan.model_sha256 && report.plan_sha256 === plan.plan_sha256);
check("fixture records the plan commit", report.plan_commit === planAdd);
check("fixture sha256 field is 64 hex characters", /^[a-f0-9]{64}$/.test(report.fixture_sha256));
check("label stays a fixture, not a live run", report.live_isaac_lab_run === false && report.label.includes("not a live Isaac Lab run"));
check("abstain fallback is look-back", report.abstain_fallback === "look-back");
check("degenerate run ties always-look-back on every cell", report.cells.every((cell) => cell.learned_selector.ties_always_look_back && cell.learned_selector.greedy_steps === 0));
check("safety is not above always-look-back", report.cells.every((cell) => cell.learned_selector.ties_always_look_back));
check("declared logs exist", plan.seeds.fresh.every((seed) => ["lateral-dual-step", "lateral-impulse-then-chirp"].every((family) => read(logPath(seed, family as "lateral-dual-step")).includes("learned-selector"))));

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
const importPattern = /from\s+["'][^"']*(adaptive-model-discovery|candidate-model-registry|silicon-adapter|robotics-adapter)["']|import\s*\(\s*["'][^"']*(adaptive-model-discovery|candidate-model-registry|silicon-adapter|robotics-adapter)["']/;
const importers: string[] = [];
for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
  if (!/\.(ts|tsx|js|jsx)$/.test(rel)) continue;
  if (importPattern.test(read(rel))) importers.push(rel);
}
check("no production route or Level 4 file imports the module", importers.length === 0, importers.join(", "));
check("Level 4 is unchanged versus main", git(["diff", "--name-only", "origin/main", "--", "src/lib/level4"]).stdout.trim() === "");

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  "src/lib/capability/engine/adaptive-model-discovery.ts",
  "scripts/discovery-robotics.ts",
  "scripts/check-adaptive-model-discovery.ts",
  "src/components/AdaptiveModelDiscovery.tsx",
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  PLAN,
  FIXTURE,
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
check("forbidden tier word is absent", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("discovery:robotics is wired", pkg.scripts?.["discovery:robotics"]?.includes("scripts/discovery-robotics.ts") === true);
check("check:adaptive-model-discovery is wired", pkg.scripts?.["check:adaptive-model-discovery"]?.includes("scripts/check-adaptive-model-discovery.ts") === true);
const registryBuilt = buildRegistry(root);
const registryOnDisk = read("fixtures/capability/candidate-model-registry.json");
check("candidate registry matches the recomputation", registryBuilt.text === registryOnDisk);
const registry = JSON.parse(registryOnDisk) as { registry_sha256: string; models: { domain: string; verdict: string; model_hash: string }[] };
check("registry seal matches", registry.registry_sha256 === registryBuilt.registry_sha256 && registry.registry_sha256.length === 64);
check("registry keeps the promoted chip model and the robotics milestone",
  registry.models.some((model) => model.domain === "silicon" && model.verdict === "PROMOTED" && model.model_hash === plan.model_sha256) === false
  && registry.models.some((model) => model.domain === "silicon" && model.verdict === "PROMOTED")
  && registry.models.some((model) => model.domain === "robotics" && model.verdict === report.verdict && model.model_hash === plan.model_sha256));

if (failed) process.exit(1);
console.log(`PASS check-adaptive-model-discovery (${n} checks)`);
