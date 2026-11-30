/**
 * Isaac Lab fixture, paired measurement, transfer rule, and acquisition gate.
 * Run: npm run check:isaaclab-robotics
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isOutcomeTransition } from "../src/lib/outcomes";
import { evaluateAcquisitionGate } from "../src/lib/trajectory/acquisition-gate";
import {
  ISAAC_EVIDENCE_JSON,
  ISAAC_EVIDENCE_SHA256,
  ISAAC_LEROBOT_JSONL,
  ISAAC_PREREG_TEXT,
} from "../src/lib/trajectory/isaaclab-fixture-text";
import {
  buildIsaacEvidence,
  convertIsaacStyleToLerobot,
  lerobotRecord,
  parseIsaacPrereg,
  sha256Text,
  simulateIsaacFixture,
} from "../src/lib/trajectory/isaaclab";
import { loadIsaacView } from "../src/lib/trajectory/isaaclab-load";
import { ISAACLAB_FIXTURE_LABEL } from "../src/lib/trajectory/labels";
import { renderIsaacDiagnosis } from "../src/lib/trajectory/isaaclab-diagnosis";
import { decideFollowupSeed, parseIsaacFollowupPrereg } from "../src/lib/trajectory/isaaclab-followup";
import { TRANSFER_LABEL, TRANSFER_SOURCE_FILE, TRANSFER_SOURCE_RULE } from "../src/lib/trajectory/isaaclab-rule";
import { ingestJsonl, toOutcomeTransition } from "../src/lib/trajectory/schema";

const root = resolve(join(import.meta.dirname, ".."));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

let n = 0;
let failed = false;
function check(name: string, cond: boolean, detail = ""): void {
  n += 1;
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) failed = true;
}

const preregText = read("fixtures/trajectory/isaaclab-prereg.json");
const prereg = parseIsaacPrereg(JSON.parse(preregText) as unknown);
check("prereg label is the fixture limitation", prereg.label === ISAACLAB_FIXTURE_LABEL);
check("prereg seed is not a held-out seed", prereg.seed !== 9 && prereg.seed !== 13 && prereg.seed === 21);
check("prereg embeds no measured verdict", !Object.prototype.hasOwnProperty.call(JSON.parse(preregText), "verdict"));
check("embedded prereg matches the file", ISAAC_PREREG_TEXT === preregText);

const artifacts = simulateIsaacFixture(prereg);
const built = buildIsaacEvidence(preregText, prereg, artifacts);
check("isaac-style file matches regeneration", artifacts.isaacStyle === read("fixtures/trajectory/isaaclab-isaac-style.jsonl"));
check("lerobot file matches regeneration", artifacts.lerobot === read("fixtures/trajectory/isaaclab-lerobot.jsonl"));
check("lerobot file matches the embedded copy", artifacts.lerobot === ISAAC_LEROBOT_JSONL);
check("converter round-trips the isaac-style log", convertIsaacStyleToLerobot(artifacts.isaacStyle) === artifacts.lerobot);
check("evidence file matches regeneration", built.evidenceText === read("fixtures/trajectory/isaaclab-evidence.json"));
check("evidence sidecar matches regeneration", `${built.evidenceSha256}\n` === read("fixtures/trajectory/isaaclab-evidence.sha256"));
check("embedded evidence matches the file", ISAAC_EVIDENCE_JSON === built.evidenceText && ISAAC_EVIDENCE_SHA256 === built.evidenceSha256);

const evidence = built.evidence;
check("fixture is labeled and is not a live run", evidence.label === ISAACLAB_FIXTURE_LABEL && evidence.live_isaac_lab_run === false && evidence.synthetic === true);
check("both arms have the declared step count", evidence.greedy.step_count === prereg.steps && evidence.look_back.step_count === prereg.steps);
check("policies actually differ", artifacts.samples.filter((row) => row.policy === "greedy").map((row) => JSON.stringify(row.action)).join("|")
  !== artifacts.samples.filter((row) => row.policy === "look-back").map((row) => JSON.stringify(row.action)).join("|"));
check("verdict is the transfer rule", (evidence.transfer.verdict === "RETAINED") === (evidence.transfer.correctness_held && evidence.transfer.end_to_end_beats_baseline));
check("proxy cannot decide retention", evidence.transfer.proxy_retention_check === false);
check("transfer citation", evidence.transfer.label === TRANSFER_LABEL && evidence.transfer.source_file === TRANSFER_SOURCE_FILE && evidence.transfer.source_rule === TRANSFER_SOURCE_RULE);
check("gate stays locked at zero", evidence.gate.locked === true && evidence.gate.status_line === "LOCKED" && evidence.gate.met_count === 0 && evidence.gate.condition_count === 5);
check("default gate is still unmet", evaluateAcquisitionGate().met_count === 0 && evaluateAcquisitionGate().locked === true);

const ingested = ingestJsonl(artifacts.lerobot, "lerobot", true);
check("schema accepts the fixture", ingested.ok === true);
if (ingested.ok) {
  const outcomes = ingested.steps.map((step) => toOutcomeTransition(step, "isaaclab-fixture"));
  check("outcomes keep commercial bits unset", outcomes.every(isOutcomeTransition) && outcomes.every((row) => row.simulated && Object.values(row.delta_y).every((bit) => bit === 0)));
}

const view = loadIsaacView();
check("page loader matches the pack", view.evidence_sha256 === built.evidenceSha256 && view.verdict === evidence.transfer.verdict && view.delta_phi === evidence.paired.delta_phi);
check("loader repeats the limitation", view.label === ISAACLAB_FIXTURE_LABEL && view.verification.includes("trajectory schema"));

const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
check("package script is wired", pkg.scripts?.["check:isaaclab-robotics"]?.includes("scripts/check-isaaclab-robotics.ts") === true);
check("regenerate script is wired", pkg.scripts?.["isaaclab:evidence"]?.includes("scripts/isaaclab-evidence.ts") === true);

const readme = read("README.md");
check("readme names the check and the limitation", readme.includes("npm run check:isaaclab-robotics") && readme.includes(ISAACLAB_FIXTURE_LABEL));
const pages = [
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/robotics/value/page.tsx",
  "src/app/workbench/journey/page.tsx",
  "src/app/workbench/page.tsx",
  "src/app/workbench/conditions/page.tsx",
];
check("pages render the fixture label", pages.every((rel) => read(rel).includes("ISAACLAB_FIXTURE_LABEL")));
check("journey keeps the schema examples", read("src/app/workbench/journey/page.tsx").includes("EXAMPLE_GENERIC_JSONL") && read("src/app/workbench/journey/page.tsx").includes("EvidencePack"));
check("value page still marks the schema example", read("src/app/workbench/robotics/value/page.tsx").includes("AWAITING_REAL_LOGS"));
const shown = pages.map(read).join("\n") + read("src/components/IsaacFixtureCard.tsx");
check("pages do not say the gate is unlocked", !/gate is unlocked/i.test(shown) && !shown.includes("status_line: \"OPEN\""));

const dir = mkdtempSync(join(tmpdir(), "isaaclab-"));
const isaacPath = join(dir, "isaac.jsonl");
writeFileSync(isaacPath, artifacts.isaacStyle);
const py = spawnSync("python3", ["scripts/isaaclab-to-jsonl.py", isaacPath], { cwd: root, encoding: "utf8" });
check("python converter exits 0", py.status === 0, py.stderr);
check("python converter matches the LeRobot file", py.stdout === artifacts.lerobot);

const mujocoPath = join(dir, "mujoco.jsonl");
writeFileSync(mujocoPath, `${JSON.stringify({
  robot0_joint_pos: [0],
  robot0_eef_pos: [0.1, 0.2, 0.3],
  robot0_eef_quat: [0, 0, 0, 1],
  robot0_contact_forces: [0, 0, 1],
  action: [0.5],
  reward: 0.25,
  timestamp: 0,
  done: false,
  intervention_flag: "none",
})}\n`);
const mujoco = spawnSync("python3", ["scripts/isaaclab-to-jsonl.py", "--quat-order", "xyzw", mujocoPath], { cwd: root, encoding: "utf8" });
const expected = lerobotRecord({
  robot0_joint_pos: [0],
  robot0_eef_pos: [0.1, 0.2, 0.3],
  robot0_eef_quat: [0, 0, 0, 1],
  robot0_contact_forces: [0, 0, 1],
  action: [0.5],
  reward: 0.25,
  timestamp: 0,
  done: false,
  intervention_flag: "none",
}, "xyzw");
check("mujoco xyzw mapping matches", mujoco.status === 0 && JSON.stringify(JSON.parse(mujoco.stdout)) === JSON.stringify(sortObj(expected)));
writeFileSync(join(dir, "missing.jsonl"), `${JSON.stringify({ joint_pos: [0], ee_pos: [0, 0, 0], ee_quat_wxyz: [1, 0, 0, 0], action: [0], reward: 0, sim_time: 0 })}\n`);
const missingRun = spawnSync("python3", ["scripts/isaaclab-to-jsonl.py", join(dir, "missing.jsonl")], { cwd: root, encoding: "utf8" });
check("missing contact is rejected", missingRun.status !== 0 && missingRun.stderr.includes("contact_forces"));

const followupText = read("fixtures/trajectory/isaaclab-followup-prereg.json");
const followupHash = sha256Text(followupText);
const followup = parseIsaacFollowupPrereg(JSON.parse(followupText) as unknown, prereg);
check("follow-up prereg locks depth 4 before results", followup.candidate_name === "mean-lookback-depth-4" && followup.lookback_window === 4 && followup.compensation === "mean");
check("follow-up confirmation seed is 34 and is not a held-out seed", followup.confirmation.length === 1 && followup.confirmation[0]!.seed === 34 && followup.confirmation[0]!.seed !== 9 && followup.confirmation[0]!.seed !== 13);
check("follow-up keeps the depth-8 disturbance schedule", JSON.stringify(followup.replication.impulse) === JSON.stringify(prereg.impulse) && JSON.stringify(followup.replication.chirp) === JSON.stringify(prereg.chirp));
check("follow-up prereg embeds no measured verdict", !JSON.stringify(JSON.parse(followupText)).includes("\"verdict\"") && !JSON.stringify(JSON.parse(followupText)).includes("\"delta_phi\""));
const diagnosis = renderIsaacDiagnosis(preregText, followupText);
check("diagnosis document matches regeneration", diagnosis === read("docs/isaaclab-lookback-diagnosis.md"));
check("diagnosis cites the historical pack and the prereg hash", diagnosis.includes(built.evidenceSha256) && diagnosis.includes(followupHash) && diagnosis.includes(ISAACLAB_FIXTURE_LABEL));
check("diagnosis does not report a confirmation measurement", !diagnosis.includes("seed 34 Φ") && diagnosis.includes("does not contain that measurement"));
const passBothZero = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failIncorrect = decideFollowupSeed({ delta_phi: 0.01, look_correct: false, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failNegative = decideFollowupSeed({ delta_phi: -0.01, look_correct: true, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failMoreInterventions = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 2, greedy_interventions: 1, look_mtbi_seconds: 2, greedy_mtbi_seconds: 1 });
const passMtbi = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 1, greedy_interventions: 1, look_mtbi_seconds: 3, greedy_mtbi_seconds: 2 });
const failMtbi = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 1, greedy_interventions: 1, look_mtbi_seconds: 2, greedy_mtbi_seconds: 3 });
check("follow-up rule passes a correct zero-zero tie only with positive ΔΦ", passBothZero.passes && !failIncorrect.passes && !failNegative.passes);
check("follow-up rule requires the intervention ranking", !failMoreInterventions.passes && passMtbi.passes && !failMtbi.passes);

const banned = new RegExp("\\b" + ["l", "a", "y", "e", "r"].join("") + "\\b", "i");
const scanned = [
  "src/lib/trajectory/isaaclab.ts",
  "src/lib/trajectory/isaaclab-rule.ts",
  "src/lib/trajectory/isaaclab-load.ts",
  "src/lib/trajectory/isaaclab-fixture-text.ts",
  "src/lib/trajectory/isaaclab-diagnosis.ts",
  "src/lib/trajectory/isaaclab-followup.ts",
  "src/components/IsaacFixtureCard.tsx",
  "docs/isaaclab-adapter.md",
  "docs/isaaclab-lookback-diagnosis.md",
  "fixtures/trajectory/isaaclab-followup-prereg.json",
  "scripts/isaaclab-to-jsonl.py",
  "scripts/isaaclab-evidence.ts",
  "scripts/isaaclab-diagnosis.ts",
  "scripts/check-isaaclab-robotics.ts",
  ...pages,
];
const bannedHit = scanned.filter((rel) => banned.test(read(rel)));
check("new files avoid the banned product word", bannedHit.length === 0, bannedHit.join(", "));

function git(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}
check("level4 worktree is clean", git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === "");
check("evidence hash is sha256 of the pack", sha256Text(read("fixtures/trajectory/isaaclab-evidence.json")) === built.evidenceSha256);

console.log(`verdict ${evidence.transfer.verdict} delta_phi ${evidence.paired.delta_phi} greedy_interventions ${evidence.greedy.intervention_count} lookback_interventions ${evidence.look_back.intervention_count}`);

if (failed) {
  console.log(`FAIL check-isaaclab-robotics (${n} checks)`);
  process.exit(1);
}
console.log(`PASS check-isaaclab-robotics (${n} checks)`);

function sortObj(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) out[key] = value[key];
  return out;
}
