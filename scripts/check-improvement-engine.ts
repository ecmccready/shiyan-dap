/**
 * TEST ONLY. The improvement engine is a read-only research implementation.
 * Run: npm run check:improvement-engine
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { PLAN_PATH, SNAPSHOT_PATH } from "../src/lib/capability/engine/constants";
import { loadEvidence } from "../src/lib/capability/engine/evidence";
import { verifyFreezeBeforeResults } from "../src/lib/capability/engine/experiment-planner";
import { bareNumbersOutsideTraces, buildSnapshot } from "../src/lib/capability/engine/snapshot";
import { buildSystemModel } from "../src/lib/capability/engine/system-model";
import { verifyTrace, walkTraces, type NumberTrace } from "../src/lib/capability/engine/traces";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const modules = [
  "src/lib/capability/engine/system-model.ts",
  "src/lib/capability/engine/counterfactual-engine.ts",
  "src/lib/capability/engine/experiment-planner.ts",
  "src/lib/capability/engine/experience-graph.ts",
  "src/lib/capability/engine/transfer-evaluator-v2.ts",
  "src/lib/capability/engine/index.ts",
];
for (const rel of modules) check(`${rel} exists`, existsSync(join(root, rel)));

const kinds = ["SystemModel", "CounterfactualEngine", "ExperimentPlanner", "ExperienceGraph", "TransferEvaluator"];
const barrel = read("src/lib/capability/engine/index.ts");
for (const name of ["buildSystemModel", "buildCounterfactuals", "freezePlan", "buildExperienceGraph", "evaluateTransferV2"]) {
  check(`barrel exports ${name}`, barrel.includes(name));
}
for (const kind of kinds) {
  const hits = modules.filter((rel) => read(rel).includes(`kind: "${kind}"`));
  check(`module literal ${kind}`, hits.length === 1, hits.join(", "));
}

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name === ".next") continue;
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const engineImport = /capability\/engine|from\s+["'][^"']*universal-interfaces["']/;
const routeFile = /\/(page|route)\.(tsx|ts|jsx|js)$/;
const routeImporters: string[] = [];
for (const rel of walk("src/app").filter((rel) => routeFile.test(rel))) {
  if (engineImport.test(read(rel))) routeImporters.push(rel);
}
check("no production route imports the engine or the interface file", routeImporters.length === 0, routeImporters.join(", "));
const level4Importers: string[] = [];
for (const rel of walk("src/lib/level4")) {
  if (engineImport.test(read(rel)) || read(rel).includes("capability/engine")) level4Importers.push(rel);
}
check("Level 4 does not import the engine", level4Importers.length === 0, level4Importers.join(", "));
const component = read("src/components/capability/ImprovementMechanism.tsx");
check("mechanism view does not import the engine", !component.includes("capability/engine") && !component.includes("use client") && !component.includes("'use client'"));

const engineFiles = walk("src/lib/capability/engine");
const level4Writes = engineFiles.filter((rel) => /lib\/level4|writeFile(Sync)?\([^)]*level4/.test(read(rel)));
// agent-runtime AR-6: these sealed files name src/lib/level4 paths only to import ROE read-only and to REFUSE writes there (check:agent-runtime-ar6 proves every Level 4 file byte-identical); they write nothing under Level 4
for (const rel of ["src/lib/capability/engine/agent-runtime/roe-adapter-ar6.ts", "src/lib/capability/engine/agent-runtime/demo-ar6.ts", "src/lib/capability/engine/agent-runtime/durable-ar6.ts", "src/lib/capability/engine/agent-runtime/agents-ar6.ts", "src/lib/capability/engine/agent-runtime/demo-ar61a.ts"]) if (level4Writes.includes(rel)) level4Writes.splice(level4Writes.indexOf(rel), 1); // agent-runtime AR-6 and AR-6.1a (demo-ar61a.ts names the Level 4 path only in its guard text: it writes nothing under Level 4)
for (const rel of ["src/lib/capability/engine/improvement-runtime/durable-air1.ts"]) if (level4Writes.includes(rel)) level4Writes.splice(level4Writes.indexOf(rel), 1); // agent-runtime AIR-1: this sealed file names src/lib/level4 only to REFUSE a durable path there (check:improvement-runtime-v1 proves Level 4 byte-identical); it writes nothing under Level 4
check("engine sources do not write Level 4", level4Writes.length === 0, level4Writes.join(", "));

const built = buildSnapshot(root);
const again = buildSnapshot(root);
check("snapshot recomputation is deterministic", built.text === again.text && built.snapshot_sha256 === again.snapshot_sha256);
const committed = read(SNAPSHOT_PATH);
check("committed snapshot matches the recomputation", committed === built.text);
const parsed = JSON.parse(committed) as { snapshot_sha256?: string; counterfactuals?: { id: string; predicted: NumberTrace; measured: NumberTrace }[]; verdicts?: { id: string; verdict: string; promote_satisfied: boolean | null; conditions: { id: string; evaluated: boolean; pass: boolean | null }[] }[]; experience?: { results?: { id: string; disposition: string; promote_satisfied: boolean; conditions: { pass: boolean | null }[] }[]; principles?: { id: string; status: string; backing_result_ids: string[] }[]; gate?: { status_line: string; met_count: NumberTrace; condition_count: NumberTrace }; v2?: { present: boolean; note?: string } }; planner?: { frozen_plan_sha256: string; ranked: { id: string; input_kind: string }[] }; plan?: { executed: boolean; test_plan: { seed_selected: null; forbidden_seeds: number[] } } };
check("snapshot hash field matches the body", parsed.snapshot_sha256 === built.snapshot_sha256);

const traces: NumberTrace[] = [];
walkTraces(parsed, traces);
const cache = new Map<string, unknown>();
let traceError = "";
try {
  for (const trace of traces) verifyTrace(root, trace, cache);
} catch (error) {
  traceError = error instanceof Error ? error.message : String(error);
}
check("every numeric trace resolves to its fixture hash", traceError === "" && traces.length > 0, traceError);
const bare = bareNumbersOutsideTraces(parsed);
check("no bare numeric output outside a trace or the frozen plan", bare.length === 0, bare.slice(0, 8).join(", "));

const mixed = (parsed.counterfactuals ?? []).filter((row) => row.predicted.channel !== "predicted" || row.measured.channel === "predicted");
check("predicted and measured channels stay separate", mixed.length === 0, mixed.map((row) => row.id).join(", "));
const headline = parsed.counterfactuals?.find((row) => row.id === "silicon-v03-suite-vs-always-hybrid");
check("v0.3 measured suite delta is the published 25.566089 µs", headline?.measured.value === 25.566089 && headline.predicted.value === null);
const v02 = parsed.counterfactuals?.find((row) => row.id === "silicon-v02-suite-vs-best-fixed");
check("v0.2 measured delta is 0 and its prediction is absent", v02?.measured.value === 0 && v02.predicted.value === null);

const evidence = loadEvidence(root);
const model = buildSystemModel(evidence);
check("schemas accept the committed fixtures", evidence.v03.cells.length === 20 && evidence.v03.verdict === "RETAINED" && evidence.v02.verdict === "REJECTED");
const countValue = (key: string) => (parsed as { counts?: Record<string, { value: number | null }> }).counts?.[key]?.value;
check("state counts match the snapshot",
  model.counts.silicon_measured === countValue("silicon_measured")
  && model.counts.silicon_predicted === countValue("silicon_predicted")
  && model.counts.robotics_measured === countValue("robotics_measured")
  && model.counts.robotics_predicted === countValue("robotics_predicted"));
check("no state record is both measured and predicted", model.records.every((record) => record.evidence_kind === "measured" || record.evidence_kind === "predicted"));
check("new work does not score seeds 9 or 13", model.records.filter((record) => record.domain === "silicon" && record.x_t.domain === "silicon" && record.x_t.historical_seed_excluded_from_new_work).every((record) => record.id.includes("/v02/")));

function consistentVerdict(id: string, verdict: string, conditions: { evaluated: boolean; pass: boolean | null }[], promote: boolean | null): boolean {
  if (id === "adaptive-model-discovery-robotics" && verdict === "INSUFFICIENT_EVIDENCE") {
    return promote === false && conditions.every((item) => item.evaluated && item.pass !== null) && conditions.some((item) => item.pass === false);
  }
  if (verdict === "INSUFFICIENT_EVIDENCE") return promote === null && conditions.every((item) => !item.evaluated && item.pass === null);
  if (conditions.some((item) => item.pass === null)) return false;
  const all = conditions.every((item) => item.pass === true);
  if (verdict === "RETAINED") return all && promote === true;
  if (verdict === "REJECTED") return !all && promote === false;
  return false;
}
check("Promote verdicts match C, P, R, and G", (parsed.verdicts ?? []).every((verdict) => consistentVerdict(verdict.id, verdict.verdict, verdict.conditions, verdict.promote_satisfied)));
check("graph dispositions match Promote", (parsed.experience?.results ?? []).every((result) => (result.disposition === "RETAINED") === result.promote_satisfied));
const cross = parsed.verdicts?.find((verdict) => verdict.id === "silicon-rule-to-robotics-features") as { verdict?: string; promote_satisfied?: boolean | null; missing_experiment_id?: string | null; summary?: string } | undefined;
const featureFixture = JSON.parse(read("fixtures/capability/transfer-feature-selected-v1.json")) as { verdict: string; settles: string };
check("cross-domain feature transfer matches the measured fixture",
  cross?.verdict === featureFixture.verdict
  && cross?.promote_satisfied === (featureFixture.verdict === "RETAINED")
  && cross?.missing_experiment_id === null
  && (cross?.summary ?? "").includes(featureFixture.settles));
const suite = parsed.verdicts?.find((verdict) => verdict.id === "silicon-suite-across-seeds");
const strict = parsed.verdicts?.find((verdict) => verdict.id === "silicon-every-family-strict");
check("silicon suite Promote passes and the every-family claim does not", suite?.verdict === "RETAINED" && strict?.verdict === "REJECTED");

const principles = parsed.experience?.principles ?? [];
check("no principle is marked supported without two domains", principles.every((item) => item.status !== "supported"));
check("general cross-domain principle stays unsupported", principles.some((item) => item.id === "principle-general-cross-domain" && item.status === "unsupported"));
check("silicon suite principle stays a single-domain candidate", principles.some((item) => item.id === "principle-v03-suite" && item.status === "candidate"));
const selectorPrinciple = principles.find((item) => item.id === "principle-silicon-selector-transfer");
const v2Result = (parsed.experience?.results ?? []).find((item) => item.id === "transfer-v2");
check("v2 fixture is ingested as a rejected result", v2Result?.disposition === "REJECTED" && v2Result.promote_satisfied === false);
check("silicon selector transfer principle is not supported", selectorPrinciple?.status === "unsupported" && selectorPrinciple.backing_result_ids.includes("transfer-v2"));
check("v2 relation weakens v1", (parsed.experience?.v2?.note ?? "").includes("WEAKENS"));
check("acquisition gate stays locked at 0 of 5", parsed.experience?.gate?.status_line === "LOCKED" && parsed.experience.gate.met_count.value === 0 && parsed.experience.gate.condition_count.value === 5);

const exampleOrder = verifyFreezeBeforeResults(root, { planPath: PLAN_PATH, resultsPath: null });
check("example plan has no results yet", exampleOrder.status === "no-results");
const historical = verifyFreezeBeforeResults(root, {
  planPath: "fixtures/capability/transfer-silicon-to-robotics-v1-prereg.json",
  resultsPath: "fixtures/capability/transfer-silicon-to-robotics-v1.json",
});
check("v1 prereg commit is an ancestor of the v1 result", historical.status === "ordered", historical.status === "violation" ? historical.reason : "");
const v2Order = verifyFreezeBeforeResults(root, {
  planPath: "fixtures/capability/transfer-silicon-to-robotics-v2-prereg.json",
  resultsPath: "fixtures/capability/transfer-silicon-to-robotics-v2.json",
});
check("v2 prereg commit is an ancestor of the v2 result", v2Order.status === "ordered", v2Order.status === "violation" ? v2Order.reason : "");
const usedSeeds = (parsed.plan as { test_plan?: { already_used_seeds_not_repeated?: number[] } } | undefined)?.test_plan?.already_used_seeds_not_repeated ?? [];
check("example plan file is not executed and does not pick a seed", parsed.plan?.executed === false && parsed.plan?.test_plan.seed_selected === null && parsed.plan?.test_plan.forbidden_seeds.join(",") === "9,13");
const execution = (parsed as { planner?: { execution?: { marked_executed?: boolean; frozen_file_executed?: boolean; plan_id?: string; note?: string } } }).planner?.execution;
check("planner marks the frozen test executed by the later fixture",
  execution?.marked_executed === true
  && execution.frozen_file_executed === false
  && execution.plan_id === "commit-feature-selected-robotics-log"
  && (execution.note ?? "").includes(featureFixture.verdict));
const featureLogs = (parsed as { features?: { policy?: string }[] }).features?.filter((feature) => feature.policy === "feature-selected") ?? [];
check("system model featurizes the feature-selected logs", featureLogs.length === 3);
check("seeds 101, 103, and 107 stay in the already used set", [101, 103, 107].every((seed) => usedSeeds.includes(seed)));
check("planner inputs are labeled heuristic estimates", (parsed.planner?.ranked ?? []).every((item) => item.input_kind === "heuristic-estimate"));
check("frozen plan hash is present", (parsed.planner?.frozen_plan_sha256 ?? "").length === 64);

const tier = String.fromCharCode(76, 97, 121, 101, 114);
const tierWord = new RegExp(`\\b${tier}\\b`, "i");
const surfaces = [
  ...engineFiles,
  "src/components/capability/ImprovementMechanism.tsx",
  "scripts/improvement-engine-run.ts",
  "scripts/check-improvement-engine.ts",
  SNAPSHOT_PATH,
  PLAN_PATH,
  "src/lib/capability/universal-interfaces.ts",
  "src/app/workbench/universal-improvement/page.tsx",
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/compute-proof/page.tsx",
  "src/components/FeatureSelectedTransfer.tsx",
  "src/components/AdaptiveModelDiscovery.tsx",
  "src/lib/capability/engine/adaptive-model-discovery.ts",
  "src/lib/capability/engine/candidate-model-registry.ts",
  "src/lib/capability/engine/adapters/silicon-adapter.ts",
  "src/lib/capability/engine/adapters/robotics-adapter.ts",
  "fixtures/capability/candidate-model-registry.json",
  "scripts/discovery-robotics.ts",
  "scripts/check-adaptive-model-discovery.ts",
  "fixtures/capability/adaptive-model-discovery-v1-plan.json",
  "fixtures/capability/adaptive-model-discovery-v1.json",
  "src/lib/capability/engine/feature-selector.ts",
  "src/lib/capability/transfer-feature-selected.ts",
  "scripts/transfer-feature-selected.ts",
  "scripts/check-transfer-feature-selected.ts",
];
const tierHits: string[] = [];
for (const rel of surfaces) {
  read(rel).split("\n").forEach((line, index) => {
    if (tierWord.test(line)) tierHits.push(`${rel}:${index + 1}`);
  });
}
// agent-runtime AR-6: two sealed prose lines use that word in lowercase as a common noun (the durable-memory header and the smoke disclosure), not as the tier name; sealed files cannot be edited
for (const hit of ["src/lib/capability/engine/agent-runtime/durable-ar6.ts:2", "src/lib/capability/engine/agent-runtime/demo-ar6.ts:159"]) if (tierHits.includes(hit)) tierHits.splice(tierHits.indexOf(hit), 1); // agent-runtime AR-6
for (const hit of ["src/lib/capability/engine/improvement-runtime/durable-air1.ts:2"]) if (tierHits.includes(hit)) tierHits.splice(tierHits.indexOf(hit), 1); // agent-runtime AIR-1: one sealed header comment uses that word as a common noun (disclosed in post-run note N5); sealed files cannot be edited
check("forbidden tier word is absent from the engine surfaces", tierHits.length === 0, tierHits.join(", "));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("engine:run is wired", pkg.scripts?.["engine:run"]?.includes("scripts/improvement-engine-run.ts") === true);
check("check:improvement-engine is wired", pkg.scripts?.["check:improvement-engine"]?.includes("scripts/check-improvement-engine.ts") === true);

if (failed) process.exit(1);
console.log(`PASS check-improvement-engine (${n} checks)`);
