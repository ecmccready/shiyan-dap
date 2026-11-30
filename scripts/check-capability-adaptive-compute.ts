/** TEST ONLY. The adaptive-compute fixture matches the controller, and the gate rejects a tie.
 * Run: npm run check:capability-adaptive-compute
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CHECK_COMMAND,
  FIXTURE_PATH,
  REPLAY_COMMAND,
  RUN_MODE,
  adaptiveComputeGate,
  buildAdaptiveComputeFixture,
  buildPrediction,
  readPrior,
  sha256Text,
  verdictFor,
  wallUs,
  round6,
} from "../src/lib/capability/adaptive-compute-controller";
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

function hasInt(text: string, value: number): boolean {
  return new RegExp(`(?<![0-9])${value}(?![0-9])`).test(text);
}

const built = buildAdaptiveComputeFixture(root);
const again = buildAdaptiveComputeFixture(root);
const committed = read(FIXTURE_PATH);
check("fixture matches the controller byte for byte", built.text === committed, "run npm run capability:adaptive-compute");
check("a second build is byte-identical", built.text === again.text);

const report = built.report;
const prior = readPrior(root);
const prediction = buildPrediction(prior);
const predictionDoc = canonicalJson(prediction);
check("prediction hash matches the canonical prediction", sha256Text(predictionDoc) === report.prediction_sha256 && report.prediction_sha256 === sha256Text(canonicalJson(report.prediction)));
check("run mode is evaluated from committed fixture", report.run_mode === RUN_MODE && report.processor_rewritten === false);
check("gate rejects this report", adaptiveComputeGate.kind === "ImprovementGate" && adaptiveComputeGate.retain(report) === false && report.verdict === "REJECTED" && report.gate.retain === false);
check("suite ties the best fixed baseline",
  report.suite.beats_best_fixed === false
  && report.suite.improvement_us === 0
  && report.suite.best_fixed.strategy === "hybrid"
  && report.suite.adaptive_wall_us === report.suite.best_fixed.wall_us
  && report.suite.held_out_only.beats_best_fixed === false
  && report.suite.held_out_only.best_fixed_strategy === "hybrid");
check("every evaluation workload was predicted hybrid",
  report.prediction.workloads.length === 3
  && report.prediction.workloads.every((item) => item.strategy === "hybrid" && item.used_for_prediction === false)
  && report.cells.every((cell) => cell.predicted_strategy === "hybrid" && cell.measured_best === "hybrid"));
check("unseen synthetic workload reproduces the selection and is labeled synthetic",
  report.unseen.workload === "synthetic-paired-addr8"
  && report.unseen.synthetic === true
  && report.unseen.reproduced === true
  && report.unseen.predicted_strategy === "hybrid"
  && report.unseen.measured_best === "hybrid");
check("correctness passes on the predicted strategy", report.correctness.pass && report.cells.every((cell) => cell.selected_bit_exact));
check("six held-out cells plus one synthetic cell", report.cells.length === 7 && report.suite.held_out_cells === 6 && report.suite.synthetic_cells === 1);
check("wall time is cycles divided by that strategy median Fmax",
  report.cells.every((cell) => (["event-driven", "n4-full-scan", "hybrid"] as const).every((id) => {
    const item = cell.strategies[id];
    return item.wall_us === wallUs(item.cycles, item.fmax_mhz) && item.wall_us_6 === round6(item.wall_us);
  })));
check("self-improvement cross-check passes", report.cross_check.pass && report.cross_check.fixture === "fixtures/capability/self-improvement-v1.json");
check("Versa median is not a wall-time denominator",
  report.not_used_for_wall_time.source === "fixtures/scp/versa-bitstream/summary.json"
  && report.cells.every((cell) => (["event-driven", "n4-full-scan", "hybrid"] as const).every((id) => cell.strategies[id].fmax_mhz !== report.not_used_for_wall_time.fmax_mhz_median)));
check("seeds 9 and 13 are not prior measurement seeds",
  report.prediction.tuned_on_seeds[0] === 31
  && report.prediction.tuned_on_seeds[1] === 35
  && report.prediction.not_used_for_tuning[0] === 9
  && report.prediction.not_used_for_tuning[1] === 13
  && report.prediction.prior_cells.every((cell) => cell.seed === 31 || cell.seed === 35)
  && report.held_out.used_to_fit === false);
check("v0.1.30 selector stays percent 8 hold 1", report.prediction.percent === 8 && report.prediction.hold === 1 && report.prior_agreement.freeze_reason_names_that_sum === true);

const held = JSON.parse(read("fixtures/scp/v0130-heldout.json")) as { rows: { workload: string; addr_w: number; cycles: number }[] };
const ledger = JSON.parse(read("fixtures/virtual-chip/ledger.json")) as { entries: { id: string; baselines: { k1: { original: Record<string, number>; high: Record<string, number> }; n4: { original: Record<string, number>; high: Record<string, number> } } }[] };
const entry = ledger.entries.find((item) => item.id === "v0.1.30");
const heldOutCycles = [
  ...held.rows.map((row) => row.cycles),
  ...Object.values(entry?.baselines.k1.original ?? {}),
  ...Object.values(entry?.baselines.k1.high ?? {}),
  ...Object.values(entry?.baselines.n4.original ?? {}),
  ...Object.values(entry?.baselines.n4.high ?? {}),
];
check("frozen prediction does not contain held-out cycle counts", heldOutCycles.every((value) => !hasInt(predictionDoc, value)), String(heldOutCycles.find((value) => hasInt(predictionDoc, value)) ?? ""));

const prereg = JSON.parse(read("fixtures/scp/v0130-prereg.json")) as {
  baselines_already_measured: {
    pipelined_k1: { wall_us_original: Record<string, number>; wall_us_high: Record<string, number> };
    n4_full_scan: { wall_us_original: Record<string, number>; wall_us_high: Record<string, number> };
  };
};
const preregWalls = [
  ...Object.values(prereg.baselines_already_measured.pipelined_k1.wall_us_original),
  ...Object.values(prereg.baselines_already_measured.pipelined_k1.wall_us_high),
  ...Object.values(prereg.baselines_already_measured.n4_full_scan.wall_us_original),
  ...Object.values(prereg.baselines_already_measured.n4_full_scan.wall_us_high),
];
check("frozen prediction does not contain pre-registered held-out wall times", preregWalls.every((value) => !predictionDoc.includes(String(value))));

const synthetic = report.cells.find((cell) => cell.workload === "synthetic-paired-addr8");
const original8 = held.rows.find((row) => row.workload === "original" && row.addr_w === 8);
const high8 = held.rows.find((row) => row.workload === "high" && row.addr_w === 8);
check("synthetic hybrid cycles are the sum of the committed ADDR_W 8 rows",
  synthetic !== undefined
  && original8 !== undefined
  && high8 !== undefined
  && synthetic.strategies.hybrid.cycles === original8.cycles + high8.cycles
  && synthetic.strategies["event-driven"].cycles === (entry?.baselines.k1.original["8"] ?? 0) + (entry?.baselines.k1.high["8"] ?? 0)
  && synthetic.strategies["n4-full-scan"].cycles === (entry?.baselines.n4.original["8"] ?? 0) + (entry?.baselines.n4.high["8"] ?? 0)
  && synthetic.synthetic === true);

const kept = { heldOutUntouched: true, predictionHashMatches: true, wallsMatchFormula: true, crossCheckPass: true, correctnessPass: true, beatsBestFixed: true, unseenReproduced: true };
check("gate retains only when every fact passes", verdictFor(kept).verdict === "RETAINED" && adaptiveComputeGate.retain({ verdict: "RETAINED" }) === true);
check("gate rejects a tie with the best fixed baseline", verdictFor({ ...kept, beatsBestFixed: false }).verdict === "REJECTED");
check("gate rejects an unseen workload that does not reproduce", verdictFor({ ...kept, unseenReproduced: false }).verdict === "REJECTED");
check("gate rejects a prediction hash mismatch", verdictFor({ ...kept, predictionHashMatches: false }).verdict === "REJECTED");
check("gate rejects a correctness failure", verdictFor({ ...kept, correctnessPass: false }).verdict === "REJECTED");

const source = read("src/lib/capability/adaptive-compute-controller.ts");
const hashAt = source.indexOf("const predictionSha = sha256Text(predictionDocument);");
const evalAt = source.indexOf("const evaluation = readEvaluation(root);");
check("hash assignment is before the held-out read", hashAt > 0 && evalAt > hashAt);

const statuses = report.criteria.map((item) => `${item.id}:${item.status}`).join(",");
check("criterion statuses stay separate", statuses === "1:met,2:met,3:met,4:met,5:not met,6:met,7:not met");
check("criterion 7 stays needs real board", report.criteria[6]?.status === "not met" && report.criteria[6].detail.includes("Not yet physically validated") && report.power === "needs real board" && report.physical_validation === "not yet physically validated");

const readme = read("README.md");
check("README has the v0.2 section", readme.includes("### 4D-SCP v0.2 — Adaptive Compute Intelligence"));
for (const item of report.criteria) {
  check(`README states criterion ${item.id}`, readme.includes(item.readme));
}

const page = read("src/app/workbench/compute-proof/page.tsx");
const standard = read("src/app/workbench/capability-standard/page.tsx");
const component = read("src/components/AdaptiveComputeProof.tsx");
check("compute-proof renders the adaptive section", page.includes("<AdaptiveComputeProof"));
check("capability standard renders the adaptive section", standard.includes('<AdaptiveComputeProof variant="short"'));
check("component reads the committed fixture and the required labels",
  component.includes("fixtures/capability/adaptive-compute-v02.json")
  && component.includes("simulation / place-and-route evidence only")
  && component.includes("Power: needs real board")
  && component.includes("not yet physically validated")
  && component.includes("{report.prediction_sha256}")
  && component.includes("{report.verdict}")
  && component.includes("{report.reason}")
  && component.includes("report.cells.map")
  && component.includes("{report.replay.command}")
  && component.includes("{report.replay.fixture}"));
check("pages do not import the controller or a 4D-SCP module",
  !/adaptive-compute-controller/.test(page)
  && !/adaptive-compute-controller/.test(standard)
  && !/adaptive-compute-controller/.test(component)
  && !page.includes("hw/scp4d")
  && !page.includes("@/scp")
  && !component.includes("hw/scp4d")
  && !component.includes("@/scp"));
check("replay commands are the npm scripts", report.replay.command === REPLAY_COMMAND && report.replay.check === CHECK_COMMAND && report.replay.fixture === FIXTURE_PATH);

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package.json wires both scripts",
  pkg.scripts?.["capability:adaptive-compute"]?.includes("scripts/capability-adaptive-compute.ts") === true
  && pkg.scripts?.["check:capability-adaptive-compute"]?.includes("scripts/check-capability-adaptive-compute.ts") === true);

if (failed) process.exit(1);
console.log(`PASS check-capability-adaptive-compute (${n} checks)`);
