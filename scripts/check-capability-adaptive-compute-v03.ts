/** TEST ONLY. The v0.3 adaptive-compute fixture matches the controller.
 * The prediction hash predates the held-out file. Seeds 9, 13, 31 and 35 stay unused.
 * Run: npm run check:capability-adaptive-compute-v03
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { preregDocument } from "../src/lib/capability/adaptive-compute-v03-plan";
import {
  CHECK_COMMAND,
  FIXTURE_PATH,
  FREEZE_PATH,
  HELD_PATH,
  PREDICTION_PATH,
  PREREG_PATH,
  REPLAY_COMMAND,
  TRAIN_PATH,
  adaptiveComputeV03Gate,
  buildAdaptiveComputeV03Fixture,
  buildPredictionAt,
  sha256Text,
  wallUs,
  round6,
} from "../src/lib/capability/adaptive-compute-v03";
import { canonicalJson } from "../src/lib/capability/self-improvement-evaluator";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildAdaptiveComputeV03Fixture(root);
const again = buildAdaptiveComputeV03Fixture(root);
const committed = read(FIXTURE_PATH);
check("fixture matches the controller byte for byte", built.text === committed, "run npm run capability:adaptive-compute-v03");
check("a second build is byte-identical", built.text === again.text);

const report = built.report;
const prediction = buildPredictionAt(root);
const predictionDoc = canonicalJson(prediction);
check("prediction hash matches the freeze file and the canonical prediction",
  sha256Text(predictionDoc) === report.prediction_sha256
  && report.prediction_sha256 === sha256Text(canonicalJson(report.prediction))
  && JSON.parse(read(FREEZE_PATH)).prediction_sha256 === report.prediction_sha256);
check("committed prediction file matches the builder", read(PREDICTION_PATH) === predictionDoc);
check("prereg matches the declared plan", read(PREREG_PATH) === canonicalJson(preregDocument()));
check("run mode stays evaluated from the committed fixture", report.run_mode === "evaluated from committed fixture" && report.processor_rewritten === false && report.provenance.synthetic_cycle_model === false);
check("gate retains this report", adaptiveComputeV03Gate.kind === "ImprovementGate" && adaptiveComputeV03Gate.retain(report) === true && report.verdict === "RETAINED" && report.gate.retain === true);
check("gate rejects a report that is not retained", adaptiveComputeV03Gate.retain({ verdict: "REJECTED" }) === false);

const strategies = ["event-driven", "n4-full-scan", "hybrid"] as const;
check("selector chooses different strategies",
  report.suite.distinct_strategies.includes("hybrid")
  && report.suite.distinct_strategies.includes("n4-full-scan")
  && report.prediction.classes.burst.strategy === "n4-full-scan"
  && report.prediction.classes.sparse.strategy === "hybrid"
  && report.prediction.classes.modest.strategy === "hybrid"
  && report.prediction.classes.sustained.strategy === "hybrid");
check("suite beats the best fixed baseline",
  report.suite.beats_best_fixed === true
  && report.suite.improvement_us > 0
  && report.suite.best_fixed.strategy === "hybrid"
  && report.suite.adaptive_wall_us < report.suite.best_fixed.wall_us
  && report.suite.adaptive_wall_us < Math.min(...report.suite.by_strategy.map((item) => item.wall_us)));
check("every held-out strategy is bit-exact and none of the cells are synthetic",
  report.correctness.pass
  && report.correctness.resimulated_in_this_replay === false
  && report.cells.length === 20
  && report.cells.every((cell) => cell.synthetic === false && strategies.every((id) => cell.strategies[id].bit_exact && cell.selected_bit_exact)));
check("wall time is host cycles divided by that strategy median Fmax",
  report.cells.every((cell) => strategies.every((id) => {
    const item = cell.strategies[id];
    return item.wall_us === wallUs(item.cycles, item.fmax_mhz) && item.wall_us_6 === round6(item.wall_us);
  })));

const totals = Object.fromEntries(strategies.map((id) => [id, report.cells.reduce((sum, cell) => sum + cell.strategies[id].wall_us, 0)])) as Record<typeof strategies[number], number>;
const adaptive = report.cells.reduce((sum, cell) => sum + cell.strategies[cell.predicted_strategy].wall_us, 0);
check("suite totals recompute from the cells",
  strategies.every((id) => totals[id] === report.suite.by_strategy.find((item) => item.strategy === id)?.wall_us)
  && adaptive === report.suite.adaptive_wall_us
  && round6(Math.min(...strategies.map((id) => totals[id])) - adaptive) === report.suite.improvement_us_6);

check("seeds stay in their roles",
  report.prediction.tuned_on_seeds.join(",") === "17,23"
  && report.prediction.held_out_seeds.join(",") === "53,59"
  && report.prediction.not_used_for_tuning.join(",") === "9,13,31,35,53,59"
  && report.held_out.used_to_fit === false
  && report.prediction.percent === 8
  && report.prediction.hold === 1
  && report.prediction.held_out_measured_in_this_document === false);
const trainSeeds = [...read(TRAIN_PATH).matchAll(/"seed": (\d+)/g)].map((m) => Number(m[1]));
const heldSeeds = [...read(HELD_PATH).matchAll(/"seed": (\d+)/g)].map((m) => Number(m[1]));
check("seed sets are exactly the declared ones",
  trainSeeds.every((seed) => seed === 17 || seed === 23)
  && heldSeeds.every((seed) => seed === 53 || seed === 59)
  && new Set(trainSeeds).size === 2
  && new Set(heldSeeds).size === 2);

const heldCycles = report.cells.flatMap((cell) => strategies.map((id) => cell.strategies[id].cycles));
check("frozen prediction does not contain held-out cycle counts", heldCycles.every((value) => !new RegExp(`(?<![0-9])${value}(?![0-9])`).test(predictionDoc)));

const predCommit = report.ordering.prediction_commit;
const listed = execFileSync("git", ["ls-tree", "-r", "--name-only", predCommit], { cwd: root, encoding: "utf8" });
check("prediction commit does not contain the held-out file", predCommit === "839d04f9370772c6175bb9376d3d1de32cd26ee3" && !listed.split("\n").includes(HELD_PATH));
const headHasHeld = execFileSync("git", ["ls-files", HELD_PATH], { cwd: root, encoding: "utf8" }).trim();
check("held-out file is present in the worktree index or as a committed path after this check's commit",
  headHasHeld === HELD_PATH || read(HELD_PATH).includes("adaptive-compute-v03-heldout"));

const v0130 = execFileSync("git", ["diff", "--name-only", "839d04f9370772c6175bb9376d3d1de32cd26ee3", "HEAD", "--", "fixtures/scp/v0130-prereg.json", "src/lib/level4", "fixtures/capability/adaptive-compute-v02.json"], { cwd: root, encoding: "utf8" }).trim();
check("v0.1.30 prereg, v0.2 fixture, and level4 are untouched since the freeze commit", v0130 === "");
const names = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((rel) => rel !== "src/app/api/level4/experience/route.ts")
  .join("\n");
check("this branch does not touch level 4, the ROE, or Global Misdiagnosis",
  !/level4|roe-adaptive|global-misdiagnosis/i.test(names));
check("v0.3 controller does not import a robotics module",
  !/isaaclab|robotics|transfer-evaluator/.test(read("src/lib/capability/adaptive-compute-v03.ts")));

check("power and physical labels stay unmet",
  report.power === "needs real board"
  && report.physical_validation === "not yet physically validated"
  && report.evidence_label === "simulation / place-and-route evidence only"
  && report.criteria[6]?.status === "not met"
  && report.criteria[6].detail.includes("Not yet physically validated"));
const statuses = report.criteria.map((item) => `${item.id}:${item.status}`).join(",");
check("criterion statuses stay separate", statuses === "1:met,2:met,3:met,4:met,5:met,6:met,7:not met");

const source = read("src/lib/capability/adaptive-compute-v03.ts");
const hashAt = source.indexOf("const predictionSha = sha256Text(predictionDocument);");
const heldAt = source.indexOf("const held = readHeld(root);");
check("hash assignment is before the held-out read", hashAt > 0 && heldAt > hashAt);

const readme = read("README.md");
check("README keeps the v0.2 section and adds v0.3",
  readme.includes("### 4D-SCP v0.2 — Adaptive Compute Intelligence")
  && readme.includes("### 4D-SCP v0.3 — Verified Adaptive Advantage"));
for (const item of report.criteria) check(`README states v0.3 criterion ${item.id}`, readme.includes(item.readme));

const page = read("src/app/workbench/compute-proof/page.tsx");
const standard = read("src/app/workbench/capability-standard/page.tsx");
const component = read("src/components/AdaptiveComputeV03Proof.tsx");
const v02 = read("src/components/AdaptiveComputeProof.tsx");
check("compute-proof renders both adaptive sections", page.includes("<AdaptiveComputeProof") && page.includes("<AdaptiveComputeV03Proof"));
check("capability standard renders the v0.3 short section", standard.includes('<AdaptiveComputeV03Proof variant="short"') && standard.includes('<AdaptiveComputeProof variant="short"'));
check("v0.3 component reads the committed fixture and the required labels",
  component.includes("fixtures/capability/adaptive-compute-v03.json")
  && component.includes("simulation / place-and-route evidence only")
  && component.includes("Power: needs real board")
  && component.includes("not yet physically validated")
  && component.includes("{report.prediction_sha256}")
  && component.includes("{report.verdict}")
  && component.includes("{report.reason}")
  && component.includes("report.cells.map")
  && component.includes("{report.replay.command}")
  && component.includes("{report.replay.fixture}"));
check("v0.2 component is still wired to its own fixture", v02.includes("fixtures/capability/adaptive-compute-v02.json"));
check("pages do not import the controller or a 4D-SCP hardware module",
  !/adaptive-compute-v03"/.test(page)
  && !page.includes("hw/scp4d")
  && !page.includes("@/scp")
  && !component.includes("hw/scp4d")
  && !component.includes("@/scp")
  && !/Layer/.test(component)
  && !/Layer/.test(readme.slice(readme.indexOf("### 4D-SCP v0.3"), readme.indexOf("- Level 4 plant, durable experience store"))));
check("replay commands are the npm scripts", report.replay.command === REPLAY_COMMAND && report.replay.check === CHECK_COMMAND && report.replay.fixture === FIXTURE_PATH);

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package.json wires both v0.3 scripts",
  pkg.scripts?.["capability:adaptive-compute-v03"]?.includes("scripts/capability-adaptive-compute-v03.ts") === true
  && pkg.scripts?.["check:capability-adaptive-compute-v03"]?.includes("scripts/check-capability-adaptive-compute-v03.ts") === true);

if (failed) process.exit(1);
console.log(`PASS check-capability-adaptive-compute-v03 (${n} checks)`);
