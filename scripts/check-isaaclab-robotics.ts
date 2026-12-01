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
import { buildIsaacFollowup, decideFollowupSeed, followupModuleSource, parseIsaacFollowupPrereg } from "../src/lib/trajectory/isaaclab-followup";
import {
  buildIsaacController,
  controllerModuleSource,
  decideControllerSeed,
  parseIsaacControllerPrereg,
  renderIsaacControllerResult,
} from "../src/lib/trajectory/isaaclab-controller";
import {
  ISAAC_CONTROLLER_EVIDENCE_JSON,
  ISAAC_CONTROLLER_EVIDENCE_SHA256,
  ISAAC_CONTROLLER_PREREG_TEXT,
} from "../src/lib/trajectory/isaaclab-controller-text";
import {
  ISAAC_FOLLOWUP_EVIDENCE_JSON,
  ISAAC_FOLLOWUP_EVIDENCE_SHA256,
  ISAAC_FOLLOWUP_PREREG_TEXT,
} from "../src/lib/trajectory/isaaclab-followup-text";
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
check("follow-up regenerate script is wired", pkg.scripts?.["isaaclab:followup"]?.includes("scripts/isaaclab-followup-evidence.ts") === true);
check("controller regenerate script is wired", pkg.scripts?.["isaaclab:controller"]?.includes("scripts/isaaclab-controller-evidence.ts") === true);

const readme = read("README.md");
check("readme names the check and the limitation", readme.includes("npm run check:isaaclab-robotics") && readme.includes(ISAACLAB_FIXTURE_LABEL));
check("readme names the controller regeneration", readme.includes("npm run isaaclab:controller") && readme.includes("docs/isaaclab-controller-result.md"));
const pages = [
  "src/app/workbench/robotics/page.tsx",
  "src/app/workbench/robotics/value/page.tsx",
  "src/app/workbench/journey/page.tsx",
  "src/app/workbench/page.tsx",
  "src/app/workbench/conditions/page.tsx",
];
check("pages render the fixture label", pages.every((rel) => read(rel).includes("ISAACLAB_FIXTURE_LABEL")));
check("journey keeps the schema examples", read("src/app/workbench/journey/page.tsx").includes("EXAMPLE_GENERIC_JSONL") && read("src/app/workbench/journey/page.tsx").includes("EvidencePack"));
check("robotics and journey keep the depth-8 history and show the follow-up", ["src/app/workbench/robotics/page.tsx", "src/app/workbench/journey/page.tsx"].every((rel) => read(rel).includes("Depth-8 history") && read(rel).includes("IsaacFollowupSection") && read(rel).includes("ISAACLAB_FIXTURE_LABEL")));
check("robotics and journey show the controller result", ["src/app/workbench/robotics/page.tsx", "src/app/workbench/journey/page.tsx"].every((rel) => read(rel).includes("IsaacControllerSection") && read(rel).includes("ISAACLAB_FIXTURE_LABEL")));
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
const confirmationSeed = Number(followup.confirmation[0]!.seed);
check("follow-up confirmation seed is 34 and is not a held-out seed", followup.confirmation.length === 1 && confirmationSeed !== 9 && confirmationSeed !== 13 && confirmationSeed === 34);
check("follow-up keeps the depth-8 disturbance schedule", JSON.stringify(followup.replication.impulse) === JSON.stringify(prereg.impulse) && JSON.stringify(followup.replication.chirp) === JSON.stringify(prereg.chirp));
check("follow-up prereg embeds no measured verdict", !JSON.stringify(JSON.parse(followupText)).includes("\"verdict\"") && !JSON.stringify(JSON.parse(followupText)).includes("\"delta_phi\""));
const followupBuilt = buildIsaacFollowup(followupText, preregText);
check("follow-up evidence matches regeneration", followupBuilt.evidenceText === read("fixtures/trajectory/isaaclab-followup-evidence.json"));
check("follow-up sidecar matches regeneration", `${followupBuilt.evidenceSha256}\n` === read("fixtures/trajectory/isaaclab-followup-evidence.sha256"));
check("follow-up prereg hash is inside the evidence before the pack is hashed", followupBuilt.evidence.hashes.prereg_sha256 === followupHash && followupBuilt.evidenceText.includes(followupHash) && sha256Text(followupBuilt.evidenceText) === followupBuilt.evidenceSha256);
check("embedded follow-up pack matches the files", ISAAC_FOLLOWUP_PREREG_TEXT === followupText && ISAAC_FOLLOWUP_EVIDENCE_JSON === followupBuilt.evidenceText && ISAAC_FOLLOWUP_EVIDENCE_SHA256 === followupBuilt.evidenceSha256);
check("follow-up module source matches", followupModuleSource(followupText, followupBuilt.evidenceText, followupBuilt.evidenceSha256) === read("src/lib/trajectory/isaaclab-followup-text.ts"));
for (const log of followupBuilt.logs) {
  check(`follow-up seed ${log.seed} lerobot matches`, log.lerobot === read(`fixtures/trajectory/isaaclab-followup-seed${log.seed}.lerobot.jsonl`));
  check(`follow-up seed ${log.seed} isaac-style matches`, log.isaacStyle === read(`fixtures/trajectory/isaaclab-followup-seed${log.seed}.isaac.jsonl`));
}
const confirmation = followupBuilt.evidence.seeds.find((seed) => seed.role === "confirmation");
const replication = followupBuilt.evidence.seeds.find((seed) => seed.role === "replication");
check("confirmation seed is 34 and replication is 21", confirmation?.seed === 34 && replication?.seed === 21 && confirmation.disturbance_profile === "seed-34.lateral-impulse-then-chirp");
check("confirmation seed was not a tuning seed", confirmation?.seed !== 21 && confirmation?.seed !== 9 && confirmation?.seed !== 13);
check("follow-up gate stays locked at zero", followupBuilt.evidence.gate.locked === true && followupBuilt.evidence.gate.status_line === "LOCKED" && followupBuilt.evidence.gate.met_count === 0 && followupBuilt.evidence.gate.condition_count === 5);
check("follow-up verdict matches every-seed retention", (followupBuilt.evidence.verdict === "RETAINED") === followupBuilt.evidence.seeds.every((seed) => seed.decision.passes));
check("follow-up label is the fixture limitation", followupBuilt.evidence.label === ISAACLAB_FIXTURE_LABEL && followupBuilt.evidence.live_isaac_lab_run === false && followupBuilt.evidence.synthetic === true);
const diagnosis = renderIsaacDiagnosis(preregText, followupText, followupBuilt.evidenceText);
check("diagnosis document matches regeneration", diagnosis === read("docs/isaaclab-lookback-diagnosis.md"));
check("diagnosis cites the historical pack, the prereg hash, and the confirmation seed", diagnosis.includes(built.evidenceSha256) && diagnosis.includes(followupHash) && diagnosis.includes(followupBuilt.evidenceSha256) && diagnosis.includes("Seed 34") && diagnosis.includes(ISAACLAB_FIXTURE_LABEL));
const preregCommit = git(["log", "-1", "--format=%H", "--", "fixtures/trajectory/isaaclab-followup-prereg.json"]).stdout.trim();
const evidenceCommit = git(["log", "-1", "--format=%H", "--", "fixtures/trajectory/isaaclab-followup-evidence.json"]).stdout.trim();
check(
  "prereg commit precedes the evidence commit",
  preregCommit.length === 40 && evidenceCommit.length === 40 && preregCommit !== evidenceCommit && git(["merge-base", "--is-ancestor", preregCommit, evidenceCommit]).status === 0,
  `prereg ${preregCommit} evidence ${evidenceCommit}`,
);
const passBothZero = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failIncorrect = decideFollowupSeed({ delta_phi: 0.01, look_correct: false, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failNegative = decideFollowupSeed({ delta_phi: -0.01, look_correct: true, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const failMoreInterventions = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 2, greedy_interventions: 1, look_mtbi_seconds: 2, greedy_mtbi_seconds: 1 });
const passMtbi = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 1, greedy_interventions: 1, look_mtbi_seconds: 3, greedy_mtbi_seconds: 2 });
const failMtbi = decideFollowupSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 1, greedy_interventions: 1, look_mtbi_seconds: 2, greedy_mtbi_seconds: 3 });
check("follow-up rule passes a correct zero-zero tie only with positive ΔΦ", passBothZero.passes && !failIncorrect.passes && !failNegative.passes);
check("follow-up rule requires the intervention ranking", !failMoreInterventions.passes && passMtbi.passes && !failMtbi.passes);

const legacyExplicit = simulateIsaacFixture(prereg, { mode: "mean" }, { mode: "legacy-pd" });
check("explicit legacy law matches the default rollout", legacyExplicit.lerobot === artifacts.lerobot && legacyExplicit.isaacStyle === artifacts.isaacStyle);
const controllerText = read("fixtures/trajectory/isaaclab-controller-prereg.json");
const controllerHash = sha256Text(controllerText);
const controllerParsed = parseIsaacControllerPrereg(JSON.parse(controllerText) as unknown, prereg);
check("controller prereg locks torque-aware damping before results", controllerParsed.candidate_name === "torque-aware-damping-critical" && controllerParsed.replication.lookback_window === 8 && controllerParsed.replication.tau_max_nm === 25 && controllerParsed.replication.kp === 50 && controllerParsed.replication.kd === 5);
check("controller confirmation seed is 55 and is not a used or held-out seed", controllerParsed.confirmation.length === 1 && controllerParsed.confirmation[0]!.seed === 55 && ![9, 13, 21, 34].includes(controllerParsed.confirmation[0]!.seed));
check("controller keeps the depth-8 disturbance schedule and the 25 Nm limit", JSON.stringify(controllerParsed.replication.impulse) === JSON.stringify(prereg.impulse) && JSON.stringify(controllerParsed.replication.chirp) === JSON.stringify(prereg.chirp) && controllerParsed.replication.tau_max_nm === prereg.tau_max_nm);
check("controller prereg embeds no measured verdict", !JSON.stringify(JSON.parse(controllerText)).includes("\"verdict\"") && !JSON.stringify(JSON.parse(controllerText)).includes("\"delta_phi\""));
const controllerBuilt = buildIsaacController(controllerText, preregText);
check("controller evidence matches regeneration", controllerBuilt.evidenceText === read("fixtures/trajectory/isaaclab-controller-evidence.json"));
check("controller sidecar matches regeneration", `${controllerBuilt.evidenceSha256}\n` === read("fixtures/trajectory/isaaclab-controller-evidence.sha256"));
check("controller prereg hash is inside the evidence before the pack is hashed", controllerBuilt.evidence.hashes.prereg_sha256 === controllerHash && controllerBuilt.evidenceText.includes(controllerHash) && sha256Text(controllerBuilt.evidenceText) === controllerBuilt.evidenceSha256);
check("embedded controller pack matches the files", ISAAC_CONTROLLER_PREREG_TEXT === controllerText && ISAAC_CONTROLLER_EVIDENCE_JSON === controllerBuilt.evidenceText && ISAAC_CONTROLLER_EVIDENCE_SHA256 === controllerBuilt.evidenceSha256);
check("controller module source matches", controllerModuleSource(controllerText, controllerBuilt.evidenceText, controllerBuilt.evidenceSha256) === read("src/lib/trajectory/isaaclab-controller-text.ts"));
for (const log of controllerBuilt.logs) {
  const stem = log.role === "undisturbed" ? "isaaclab-controller-undisturbed" : `isaaclab-controller-seed${log.seed}`;
  check(`controller ${log.role} ${log.seed} lerobot matches`, log.lerobot === read(`fixtures/trajectory/${stem}.lerobot.jsonl`));
  check(`controller ${log.role} ${log.seed} isaac-style matches`, log.isaacStyle === read(`fixtures/trajectory/${stem}.isaac.jsonl`));
}
const controllerConfirmation = controllerBuilt.evidence.seeds.find((seed) => seed.role === "confirmation");
const controllerReplication = controllerBuilt.evidence.seeds.find((seed) => seed.role === "replication");
check("controller confirmation seed is 55 and replication is 21", controllerConfirmation?.seed === 55 && controllerReplication?.seed === 21 && controllerConfirmation.disturbance_profile === "seed-55.lateral-impulse-then-chirp");
check("controller gate stays locked at zero", controllerBuilt.evidence.gate.locked === true && controllerBuilt.evidence.gate.status_line === "LOCKED" && controllerBuilt.evidence.gate.met_count === 0 && controllerBuilt.evidence.gate.condition_count === 5);
check("controller verdict matches the locked reasons", (controllerBuilt.evidence.verdict === "RETAINED") === (controllerBuilt.evidence.reasons.length === 0) && controllerBuilt.evidence.retention_requires_every_seed === true);
check("controller label is the fixture limitation", controllerBuilt.evidence.label === ISAACLAB_FIXTURE_LABEL && controllerBuilt.evidence.live_isaac_lab_run === false && controllerBuilt.evidence.synthetic === true);
check("controller torque limit stays 25 Nm", controllerBuilt.evidence.controller.tau_max_nm === 25 && controllerBuilt.evidence.controller.tau_max_status === "unchanged" && controllerBuilt.evidence.controller.kp_applied === 20 && controllerBuilt.evidence.controller.kd_applied === 1.5);
check("controller result document matches regeneration", renderIsaacControllerResult(controllerText, preregText) === read("docs/isaaclab-controller-result.md"));
const controllerPreregCommit = git(["log", "-1", "--format=%H", "--", "fixtures/trajectory/isaaclab-controller-prereg.json"]).stdout.trim();
const controllerEvidenceCommit = git(["log", "-1", "--format=%H", "--", "fixtures/trajectory/isaaclab-controller-evidence.json"]).stdout.trim();
check(
  "controller prereg commit precedes the controller evidence commit",
  controllerPreregCommit.length === 40 && controllerEvidenceCommit.length === 40 && controllerPreregCommit !== controllerEvidenceCommit && git(["merge-base", "--is-ancestor", controllerPreregCommit, controllerEvidenceCommit]).status === 0,
  `prereg ${controllerPreregCommit} evidence ${controllerEvidenceCommit}`,
);
const controllerPass = decideControllerSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 0, greedy_interventions: 0, look_mtbi_seconds: null, greedy_mtbi_seconds: null });
const controllerNegative = decideControllerSeed({ delta_phi: -0.01, look_correct: true, look_interventions: 0, greedy_interventions: 1, look_mtbi_seconds: null, greedy_mtbi_seconds: 1 });
const controllerStrict = decideControllerSeed({ delta_phi: 0.01, look_correct: true, look_interventions: 0, greedy_interventions: 1, look_mtbi_seconds: null, greedy_mtbi_seconds: 1 });
check("controller rule requires positive ΔΦ even after an intervention win", controllerPass.passes && !controllerNegative.passes && controllerNegative.end_to_end_beats_baseline && controllerStrict.passes);

const banned = new RegExp("\\b" + ["l", "a", "y", "e", "r"].join("") + "\\b", "i");
const scanned = [
  "src/lib/trajectory/isaaclab.ts",
  "src/lib/trajectory/isaaclab-rule.ts",
  "src/lib/trajectory/isaaclab-load.ts",
  "src/lib/trajectory/isaaclab-fixture-text.ts",
  "src/lib/trajectory/isaaclab-diagnosis.ts",
  "src/lib/trajectory/isaaclab-followup.ts",
  "src/lib/trajectory/isaaclab-followup-load.ts",
  "src/lib/trajectory/isaaclab-controller.ts",
  "src/lib/trajectory/isaaclab-controller-load.ts",
  "src/lib/trajectory/isaaclab-controller-text.ts",
  "src/components/IsaacFixtureCard.tsx",
  "src/components/IsaacFollowupSection.tsx",
  "src/components/IsaacControllerSection.tsx",
  "docs/isaaclab-adapter.md",
  "docs/isaaclab-lookback-diagnosis.md",
  "docs/isaaclab-controller-result.md",
  "fixtures/trajectory/isaaclab-followup-prereg.json",
  "fixtures/trajectory/isaaclab-controller-prereg.json",
  "scripts/isaaclab-to-jsonl.py",
  "scripts/isaaclab-evidence.ts",
  "scripts/isaaclab-diagnosis.ts",
  "scripts/isaaclab-followup-evidence.ts",
  "scripts/isaaclab-controller-evidence.ts",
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
