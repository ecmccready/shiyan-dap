/** TEST ONLY. The Self-improvement evaluator matches its committed fixture and rejects a worse candidate.
 * Run: npm run check:capability-self-improvement
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CHECK_COMMAND,
  FIXTURE_PATH,
  NEGATIVE_FIXTURE_PATH,
  REPLAY_COMMAND,
  RUN_MODE,
  buildSelfImprovementFixtures,
  selfImprovementEvaluator,
  selfImprovementGate,
} from "../src/lib/capability/self-improvement-evaluator";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const built = buildSelfImprovementFixtures(root);
const committedReal = read(FIXTURE_PATH);
const committedNegative = read(NEGATIVE_FIXTURE_PATH);
check("real fixture matches the evaluator byte for byte", built.real === committedReal, "run npm run capability:self-improvement");
check("negative fixture matches the evaluator byte for byte", built.negative === committedNegative, "run npm run capability:self-improvement");

const real = built.realReport;
check("evaluator object is the CapabilityEvaluator", selfImprovementEvaluator.kind === "CapabilityEvaluator" && selfImprovementEvaluator.capability === "Self-improvement");
check("gate retains only a RETAINED report", selfImprovementGate.kind === "ImprovementGate" && selfImprovementGate.retain(real) === true && real.verdict === "RETAINED");
check("run mode is evaluated from committed fixture", real.run_mode === RUN_MODE && real.synthetic === false);
check("six held-out rows are bit-exact and strictly under both baselines",
  real.rows.length === 6 && real.rows.every((row) => row.bit_exact && row.strictly_under_both && row.both_engines));
check("correctness and regression both pass", real.correctness.pass && real.regression.pass);
check("routed-seed check passes and per-LUT stays a non-retention check",
  real.other_checks.some((item) => item.name === "five 45F seeds routed" && item.pass && item.retention_check)
  && real.other_checks.some((item) => item.name === "decisions per second per LUT" && item.retention_check === false));
check("ledger is not appended and stays pending physical measurement",
  real.ledger.appended === false
  && real.ledger.existing_record_id === "v0.1.30"
  && real.ledger.promotion_rule.includes("physically_measured")
  && (real.ledger.reference_status ?? "").includes("physical verification pending"));
check("Versa median is not the wall-time denominator",
  real.not_used_for_wall_time.source === "fixtures/scp/versa-bitstream/summary.json"
  && real.not_used_for_wall_time.fmax_mhz_median !== real.candidate.fmax_mhz_median);
check("candidate cycles match the held-out fixture", (() => {
  const held = JSON.parse(read("fixtures/scp/v0130-heldout.json")) as { rows: { workload: string; addr_w: number; cycles: number }[] };
  return held.rows.every((row) => real.rows.some((got) => got.workload === row.workload && got.addr_w === row.addr_w && got.candidate_cycles === row.cycles));
})());
check("replay commands are the npm scripts", real.replay.command === REPLAY_COMMAND && real.replay.check === CHECK_COMMAND && real.replay.fixture === FIXTURE_PATH);

const worse = built.negativeReports.find((report) => report.candidate.strategy === "synthetic worse-wall-time");
const inexact = built.negativeReports.find((report) => report.candidate.strategy === "synthetic not-bit-exact");
check("worse synthetic candidate is rejected",
  worse !== undefined && worse.verdict === "REJECTED" && selfImprovementGate.retain(worse) === false
  && worse.reason.includes("not strictly under both baselines")
  && worse.synthetic === true);
check("non-bit-exact synthetic candidate is rejected",
  inexact !== undefined && inexact.verdict === "REJECTED" && selfImprovementGate.retain(inexact) === false
  && inexact.reason.includes("not bit-exact")
  && inexact.synthetic === true);

const page = read("src/app/workbench/compute-proof/page.tsx");
check("compute-proof imports the committed fixture", page.includes("fixtures/capability/self-improvement-v1.json"));
check("compute-proof does not import the evaluator or a 4D-SCP module",
  !/from\s+["'][^"']*self-improvement-evaluator["']/.test(page)
  && !page.includes("hw/scp4d")
  && !page.includes("@/scp")
  && !/from\s+["'][^"']*src\/scp/.test(page));
check("compute-proof section is headed Self-improvement evaluator",
  page.includes("Self-improvement evaluator")
  && page.includes('id="self-improvement-evaluator"')
  && page.includes("simulation / place-and-route evidence only")
  && page.includes("Power: needs real board")
  && page.includes("Not yet physically validated"));
check("compute-proof renders the fixture fields",
  page.includes("{selfImprovement.run_mode}")
  && page.includes("{selfImprovement.verdict}")
  && page.includes("{selfImprovement.reason}")
  && page.includes("selfImprovement.rows.map")
  && page.includes("{selfImprovement.replay.command}")
  && page.includes("{selfImprovement.replay.fixture}"));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package.json wires both scripts",
  pkg.scripts?.["capability:self-improvement"]?.includes("scripts/capability-self-improvement.ts") === true
  && pkg.scripts?.["check:capability-self-improvement"]?.includes("scripts/check-capability-self-improvement.ts") === true);

const standard = read("src/lib/capability/standard.ts");
check("capability standard says the silicon evaluator is operational",
  standard.includes("operational for the silicon track")
  && standard.includes("/workbench/compute-proof#self-improvement-evaluator"));

if (failed) process.exit(1);
console.log(`PASS check-capability-self-improvement (${n} checks)`);
