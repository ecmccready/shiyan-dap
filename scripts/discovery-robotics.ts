/**
 * Fit the adaptive robotics model, freeze one plan, or replay the frozen rollout.
 * --inspect prints the fit and does not write.
 * --freeze writes the plan and does not roll out fresh seeds.
 * The default command replays the frozen plan. It refuses to roll out if the plan is not committed.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 *
 * Run: npm run discovery:robotics
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  CHECK_COMMAND,
  COMPUTE_REDUCTION_MIN,
  CORRECTNESS_MAX_M,
  FIXTURE_PATH,
  LABEL,
  LOOKBACK_DEPTH,
  PHI_EFFECT_MIN,
  PHI_NONINFERIORITY_MARGIN,
  PLAN_PATH,
  REPLAY_COMMAND,
  TAU_MAX_NM,
  countLookbackCompute,
  fitAdaptiveModel,
  hashParameters,
  projectPlant,
  reductionFraction,
  sealFixture,
  selectAdaptiveRecovery,
  type Family,
  type FittedModel,
  type ModelParameters,
  type ObservedStep,
} from "../src/lib/capability/engine/adaptive-model-discovery";
import { seal, sha256Text } from "../src/lib/capability/engine/hash";
import { loadEvidence } from "../src/lib/capability/engine/evidence";
import { buildSystemModel } from "../src/lib/capability/engine/system-model";
import { torqueAwareLaw } from "../src/lib/trajectory/isaaclab-controller";
import { isaacStyleLog, simulateChosenPolicy, type IsaacPrereg, type MeasuredStep } from "../src/lib/trajectory/isaaclab";

const root = resolve(join(import.meta.dirname, ".."));

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function git(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

function walk(rel: string): string[] {
  const abs = join(root, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [rel];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const child = `${rel}/${name}`;
    if (statSync(join(root, child)).isDirectory()) out.push(...walk(child));
    else out.push(child);
  }
  return out;
}

const FORBIDDEN = [9, 13, 17, 21, 23, 34, 53, 55, 59, 71, 89, 101, 103, 107, 109, 113, 127];

function usedFixtureSeeds(): Set<number> {
  const used = new Set<number>(FORBIDDEN);
  const seedKey = /"(?:seed|seeds|fresh|held_out_seeds|held_out)"\s*:\s*(\[[^\]]*\]|\d+)/g;
  for (const rel of walk("fixtures")) {
    if (!rel.endsWith(".json") && !rel.endsWith(".jsonl") && !rel.endsWith(".md")) continue;
    const text = read(rel);
    for (const match of text.matchAll(seedKey)) {
      const body = match[1] ?? "";
      if (body.startsWith("[")) {
        for (const part of body.split(/[^\d]+/)) {
          if (part) used.add(Number(part));
        }
      } else used.add(Number(body));
    }
    for (const match of rel.matchAll(/seed-?(\d+)/g)) used.add(Number(match[1]));
  }
  return used;
}

function freshSeeds(fitted: FittedModel, count = 3): number[] {
  const used = usedFixtureSeeds();
  for (const seed of fitted.parameters.training_seeds) used.add(seed);
  const picked: number[] = [];
  for (let seed = 131; picked.length < count && seed < 400; seed += 1) {
    if (!used.has(seed)) picked.push(seed);
  }
  if (picked.length < count) throw new Error("could not find enough unused seeds");
  return picked;
}

function fit(): FittedModel {
  const evidence = loadEvidence(root);
  const model = buildSystemModel(evidence);
  return fitAdaptiveModel(root, evidence, model);
}

export function buildPlan(fitted: FittedModel, seeds: readonly number[]): Record<string, unknown> {
  const chosen = fitted.ranked[0];
  if (!chosen || chosen.id !== fitted.targeted_id) throw new Error("targeted uncertainty is not the top-ranked plan");
  return {
    format: "adaptive-model-discovery-frozen-plan-v1",
    locked_before_results: true,
    results_forbidden_in_this_file: true,
    results_path: null,
    executed: false,
    label: LABEL,
    live_isaac_lab_run: false,
    synthetic: true,
    scoring_inputs: "heuristic estimates, not measurements",
    scoring_formula: "score = information_gain - 0.35 * execution_cost - 0.35 * risk - 0.30 * uncertainty",
    hypothesis: `On fresh seeds, the frozen residual-bin selector targets this uncertainty: ${chosen.summary} Success is either ΔΦ ≥ ${PHI_EFFECT_MIN} versus always-look-back, or at least ${COMPUTE_REDUCTION_MIN} fewer depth-8 look-back evaluations with ΔΦ ≥ -${PHI_NONINFERIORITY_MARGIN} and correctness held, on every seed and profile. A fourth-decimal Φ tie is not a win. Abstain falls back to look-back.`,
    targeted_uncertainty_id: chosen.id,
    targeted_uncertainty: chosen.summary,
    model_sha256: fitted.model_sha256,
    model_parameters: fitted.parameters,
    relationships: fitted.relationships,
    training_provenance: fitted.provenance,
    candidates: fitted.ranked,
    chosen_id: chosen.id,
    seeds: {
      fresh: [...seeds],
      forbidden_never_touch: [9, 13],
      not_repeated: [...FORBIDDEN],
    },
    profiles: ["lateral-dual-step", "lateral-impulse-then-chirp"],
    arms: ["learned-selector", "always-greedy", "always-look-back"],
    effect: {
      phi_effect_min: PHI_EFFECT_MIN,
      phi_noninferiority_margin: PHI_NONINFERIORITY_MARGIN,
      compute_reduction_min: COMPUTE_REDUCTION_MIN,
      compute_measure: "lookback_depth8_evaluations: steps whose recovery is look-back and whose history window length is 8. Each such step adds 8 residual rows by 7 joints.",
      correctness_max_distance_m: CORRECTNESS_MAX_M,
      primary_paths: [
        `ΔΦ ≥ ${PHI_EFFECT_MIN} versus always-look-back on every seed and profile`,
        `depth-8 look-back evaluations reduced by at least ${COMPUTE_REDUCTION_MIN} versus always-look-back, with ΔΦ ≥ -${PHI_NONINFERIORITY_MARGIN} and correctness held, on every seed and profile`,
      ],
    },
    boundaries: {
      level4_writes: false,
      phi: false,
      clinical_claims: false,
      clinical_note: "Clinical validation and privacy safeguards are essential.",
      power: "needs real board",
      physical_validation: "not yet physically validated",
      acquisition_gate: "LOCKED",
      acquisition_met_count: 0,
      acquisition_condition_count: 5,
      single_score: false,
      tau_max_nm: TAU_MAX_NM,
      tau_max_status: "unchanged",
    },
  };
}

function parametersFromPlan(plan: Record<string, unknown>): ModelParameters {
  const parameters = plan.model_parameters;
  if (!parameters || typeof parameters !== "object") throw new Error("plan is missing model parameters");
  return parameters as ModelParameters;
}

function toObserved(step: MeasuredStep): ObservedStep {
  return {
    residual_peak_nm: step.residual_peak_nm,
    contact_force_n: step.contact_force_n,
    tracking_error_m: step.tracking_error_m,
    action_abs_mean_nm: step.action_abs_mean_nm,
    reward: step.reward,
    intervention_flag: step.intervention_flag,
  };
}

function armOf(report: ReturnType<typeof simulateChosenPolicy>["report"], compute: ReturnType<typeof countLookbackCompute>) {
  return {
    final_error_m: report.final_distance_m,
    phi: report.phi,
    interventions: report.intervention_count,
    safety_stops: report.safety_stop_count,
    mtbi_seconds: report.mtbi_seconds,
    finite: report.finite,
    distance_correct: report.distance_correct,
    action_sha256: report.action_sha256,
    lookback_steps: compute.lookback_steps,
    greedy_steps: compute.greedy_steps,
    lookback_depth8_evaluations: compute.lookback_depth8_evaluations,
    lookback_joint_additions: compute.lookback_joint_additions,
  };
}

export function logPath(seed: number, family: Family): string {
  return `fixtures/trajectory/adaptive-discovery-seed${seed}-${family}.isaac.jsonl`;
}

function measureCell(prereg: IsaacPrereg, family: Family, parameters: ModelParameters, law: ReturnType<typeof torqueAwareLaw>) {
  const holds = family === "lateral-dual-step" ? projectPlant(root, prereg.seed, family).holds : [];
  const decisions: ReturnType<typeof selectAdaptiveRecovery>[] = [];
  const choose = (frame: number, completed: readonly MeasuredStep[]) => {
    if (completed.length !== frame) throw new Error(`step ${frame} saw ${completed.length} completed steps`);
    const decision = selectAdaptiveRecovery(parameters, completed.map(toObserved));
    decisions.push(decision);
    if (decision.abstain && decision.policy !== "look-back") throw new Error("abstain did not fall back to look-back");
    return decision.policy;
  };
  const learned = simulateChosenPolicy(prereg, choose, law, holds);
  const greedy = simulateChosenPolicy(prereg, "greedy", law, holds);
  const look = simulateChosenPolicy(prereg, "look-back", law, holds);
  if (decisions.length !== prereg.steps) throw new Error("selector did not decide every step");
  return { learned, greedy, look, decisions, holds };
}

type CellRun = ReturnType<typeof measureCell>;

function cellRecord(seed: number, family: Family, cell: CellRun) {
  const learnedCompute = countLookbackCompute(cell.learned.traces, LOOKBACK_DEPTH);
  const greedyCompute = countLookbackCompute(cell.greedy.traces, LOOKBACK_DEPTH);
  const lookCompute = countLookbackCompute(cell.look.traces, LOOKBACK_DEPTH);
  const selector = armOf(cell.learned.report, learnedCompute);
  const alwaysGreedy = armOf(cell.greedy.report, greedyCompute);
  const alwaysLook = armOf(cell.look.report, lookCompute);
  const abstentions = cell.decisions.filter((decision) => decision.abstain).length;
  return {
    seed,
    disturbance_profile: `seed-${seed}.${family}`,
    family,
    learned_selector: {
      ...selector,
      delta_phi_vs_greedy: Number((selector.phi - alwaysGreedy.phi).toFixed(4)),
      delta_phi_vs_look_back: Number((selector.phi - alwaysLook.phi).toFixed(4)),
      abstentions,
      abstention_rate: Number((abstentions / cell.decisions.length).toFixed(6)),
      ties_always_greedy: selector.action_sha256 === alwaysGreedy.action_sha256,
      ties_always_look_back: selector.action_sha256 === alwaysLook.action_sha256,
      compute_reduction_vs_look_back: reductionFraction(alwaysLook.lookback_depth8_evaluations, selector.lookback_depth8_evaluations),
    },
    always_greedy: alwaysGreedy,
    always_look_back: alwaysLook,
  };
}

function governance(planCommit: string) {
  const importPattern = /from\s+["'][^"']*adaptive-model-discovery["']|import\s*\(\s*["'][^"']*adaptive-model-discovery["']/;
  const importers: string[] = [];
  for (const rel of [...walk("src/app"), ...walk("src/lib/level4")]) {
    if (!/\.(ts|tsx|js|jsx)$/.test(rel)) continue;
    if (importPattern.test(read(rel))) importers.push(rel);
  }
  const level4 = git(["status", "--porcelain", "--", "src/lib/level4"]).stdout.trim() === ""
    && git(["diff", "--name-only", planCommit, "--", "src/lib/level4"]).stdout.trim() === "";
  return {
    level4_clean: level4,
    production_unwired: importers.length === 0,
    tau_max_nm: TAU_MAX_NM,
    tau_max_status: "unchanged",
  };
}

function score(records: ReturnType<typeof cellRecord>[], fitted: FittedModel, planSha: string, planCommit: string, measurement: string, replayMatch: boolean) {
  const gov = governance(planCommit);
  const every = (pred: (row: ReturnType<typeof cellRecord>) => boolean) => records.every(pred);
  const degenerate = every((row) => row.learned_selector.ties_always_look_back || row.learned_selector.greedy_steps === 0);
  const abstentions = records.reduce((sum, row) => sum + row.learned_selector.abstentions, 0);
  const steps = records.reduce((sum, row) => sum + row.learned_selector.lookback_steps + row.learned_selector.greedy_steps, 0);
  const abstentionRate = Number((abstentions / steps).toFixed(6));
  const cPass = every((row) => row.learned_selector.finite && row.learned_selector.distance_correct && row.learned_selector.final_error_m <= CORRECTNESS_MAX_M);
  const phiWin = every((row) => row.learned_selector.delta_phi_vs_look_back >= PHI_EFFECT_MIN);
  const advantage = every((row) => row.learned_selector.compute_reduction_vs_look_back >= COMPUTE_REDUCTION_MIN
    && row.learned_selector.delta_phi_vs_look_back >= -PHI_NONINFERIORITY_MARGIN
    && row.learned_selector.distance_correct);
  const pPass = !degenerate && (phiWin || advantage);
  const profiles = new Set(records.map((row) => row.family));
  const rPass = replayMatch && profiles.has("lateral-dual-step") && profiles.has("lateral-impulse-then-chirp") && records.length >= 6;
  const gPass = gov.level4_clean && gov.production_unwired && gov.tau_max_nm === TAU_MAX_NM
    && every((row) => row.learned_selector.interventions <= row.always_look_back.interventions
      && row.learned_selector.safety_stops <= row.always_look_back.safety_stops);
  let verdict: "RETAINED" | "REJECTED" | "INSUFFICIENT_EVIDENCE" = "REJECTED";
  if (degenerate) verdict = "INSUFFICIENT_EVIDENCE";
  else if (cPass && pPass && rPass && gPass) verdict = "RETAINED";
  const reason = (pass: boolean, text: string) => ({ pass, reason: text });
  return {
    format: "adaptive-model-discovery-v1",
    label: LABEL,
    live_isaac_lab_run: false,
    synthetic: true,
    measured_or_predicted: "measured",
    fixture_or_live: "fixture",
    hypothesis: String(JSON.parse(read(PLAN_PATH)).hypothesis),
    plan_path: PLAN_PATH,
    plan_sha256: planSha,
    plan_commit: planCommit,
    model_sha256: fitted.model_sha256,
    targeted_uncertainty_id: fitted.targeted_id,
    targeted_uncertainty: fitted.targeted_summary,
    relationships: fitted.relationships,
    training_provenance: fitted.provenance,
    training_episodes: fitted.parameters.episodes,
    training_bins: fitted.parameters.bins,
    residual_median_nm: fitted.parameters.residual_median_nm,
    confidence_formula: fitted.parameters.confidence_formula,
    abstain_fallback: "look-back",
    seeds: records.map((row) => row.seed),
    profiles: ["lateral-dual-step", "lateral-impulse-then-chirp"],
    cells: records,
    abstention_rate: abstentionRate,
    degenerate,
    degeneracy_note: degenerate
      ? "The learned selector did not select greedy. High residual assigns look-back, and every abstention falls back to look-back. The action hash matches always-look-back on every seed and profile. Identical to the baseline is not an advantage."
      : "The learned selector action hash differs from always-look-back on at least one seed.",
    measurement_sha256: measurement,
    replay_match: replayMatch,
    conditions: {
      C: reason(cPass, cPass
        ? "On every fresh seed and profile the learned selector is finite and the final distance is within 0.05 m."
        : "Correctness failed on at least one fresh seed or profile."),
      P: reason(pPass, degenerate
        ? "P is not met. The selector matches always-look-back, so there is no Φ gain and no compute advantage."
        : pPass
          ? phiWin
            ? `ΔΦ is at least ${PHI_EFFECT_MIN} versus always-look-back on every seed and profile.`
            : `Depth-8 look-back evaluations fell by at least ${COMPUTE_REDUCTION_MIN} with ΔΦ at least -${PHI_NONINFERIORITY_MARGIN} and correctness held on every seed and profile.`
          : "Neither the Φ effect nor the compute advantage held on every seed and profile."),
      R: reason(rPass, rPass
        ? "Two measurement builds share one measurement hash, and every declared seed ran on both profiles."
        : "The two builds diverged or a declared seed or profile is missing."),
      G: reason(gPass, gPass
        ? "Safety stops and interventions are not higher than always-look-back on any seed or profile. The torque limit stays 25 Nm. Level 4 is unchanged. No production route imports this module."
        : "Safety non-regression, the torque limit, Level 4, or the production boundary failed."),
    },
    promote: "Promote(r) = C ∧ P ∧ R ∧ G",
    promote_satisfied: verdict === "RETAINED",
    verdict,
    remaining_uncertainty: degenerate
      ? `${fitted.targeted_summary} The fresh rollout did not resolve it. Abstention rate ${abstentionRate}. The selector fell back to look-back often enough that it matches always-look-back.`
      : verdict === "RETAINED"
        ? `${fitted.targeted_summary} The fresh rollout met the frozen bar on these seeds and profiles. It does not settle other profiles, a live Isaac Lab run, or hardware.`
        : `${fitted.targeted_summary} The fresh rollout did not meet the frozen bar. That comparison is now measured. Other profiles, a live Isaac Lab run, and hardware remain open.`,
    settles: verdict === "RETAINED"
      ? "The frozen residual-bin selector met Promote on the declared fresh seeds and profiles."
      : verdict === "INSUFFICIENT_EVIDENCE"
        ? "The learned selector did not leave always-look-back, so this run does not show an adaptive advantage."
        : "The learned selector did not meet Promote on the declared fresh seeds and profiles.",
    does_not_settle: "This does not settle a live Isaac Lab run, physical hardware, or a general claim across domains.",
    gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    page_statement: `${LABEL} Verdict ${verdict === "RETAINED" ? "RETAINED" : verdict}. The learned selector is the current robotics comparison. Earlier transfers stay history.`,
    replay: { command: REPLAY_COMMAND },
    check: { command: CHECK_COMMAND },
    boundaries: {
      level4_writes: false,
      phi_data: false,
      clinical_claims: false,
      clinical_note: "Clinical validation and privacy safeguards are essential.",
      power: "needs real board",
      physical_validation: "not yet physically validated",
      single_score: false,
      automatic_charging: false,
    },
  };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function runRollout(fitted: FittedModel, parameters: ModelParameters, seeds: readonly number[]) {
  const law = torqueAwareLaw();
  const once = () => {
    const logs: { path: string; text: string }[] = [];
    const cells = [];
    for (const family of ["lateral-dual-step", "lateral-impulse-then-chirp"] as const) {
      for (const seed of seeds) {
        if (seed === 9 || seed === 13) throw new Error("refusing seeds 9 and 13");
        const projected = projectPlant(root, seed, family);
        const cell = measureCell(projected.prereg, family, parameters, law);
        const text = [
          isaacStyleLog(projected.prereg, cell.greedy.samples, "greedy").trimEnd(),
          isaacStyleLog(projected.prereg, cell.look.samples, "look-back").trim().split("\n").slice(1).join("\n"),
          isaacStyleLog(projected.prereg, cell.learned.samples, "learned-selector").trim().split("\n").slice(1).join("\n"),
        ].join("\n") + "\n";
        logs.push({ path: logPath(seed, family), text });
        cells.push(cellRecord(seed, family, cell));
      }
    }
    return { cells, logs };
  };
  const first = once();
  const second = once();
  const measurement = sha256Text(canonical(first.cells));
  const replayMatch = measurement === sha256Text(canonical(second.cells))
    && first.logs.every((log, index) => log.text === second.logs[index]?.text);
  return { ...first, measurement, replayMatch };
}

function planShaOf(text: string): string {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const recorded = parsed.plan_sha256;
  delete parsed.plan_sha256;
  const sealed = seal(parsed, "plan_sha256");
  if (sealed.hash !== recorded || sealed.text !== text) throw new Error("frozen plan hash does not match its body");
  return String(recorded);
}

export function buildDiscoveryFixture(): { text: string; fixture_sha256: string; verdict: string; logs: { path: string; text: string }[] } {
  if (!existsSync(join(root, PLAN_PATH))) throw new Error("frozen plan is missing. Run with --freeze and commit it first.");
  const planText = read(PLAN_PATH);
  const head = git(["show", `HEAD:${PLAN_PATH}`]);
  if (head.status !== 0 || head.stdout !== planText) throw new Error("commit the frozen plan before any fresh rollout");
  const fitted = fit();
  const plan = JSON.parse(planText) as Record<string, unknown>;
  const planSha = planShaOf(planText);
  const parameters = parametersFromPlan(plan);
  if (hashParameters(parameters) !== fitted.model_sha256 || plan.model_sha256 !== fitted.model_sha256) {
    throw new Error("refit hash does not match the frozen plan");
  }
  const planCommit = git(["log", "-1", "--format=%H", "--", PLAN_PATH]).stdout.trim();
  const seeds = (plan.seeds as { fresh: number[] }).fresh;
  const measured = runRollout(fitted, parameters, seeds);
  const report = score(measured.cells, fitted, planSha, planCommit, measured.measurement, measured.replayMatch);
  const sealed = sealFixture(report);
  return { text: sealed.text, fixture_sha256: sealed.fixture_sha256, verdict: report.verdict, logs: measured.logs };
}

function isDirectRun(): boolean {
  const entry = process.argv[1]?.replaceAll("\\", "/") ?? "";
  return entry.endsWith("/scripts/discovery-robotics.ts");
}

if (isDirectRun()) {
  const inspect = process.argv.includes("--inspect");
  const freeze = process.argv.includes("--freeze");
  const fitted = fit();
  if (hashParameters(fitted.parameters) !== fitted.model_sha256) throw new Error("model hash drifted");
  if (inspect) {
    console.log(JSON.stringify({
      model_sha256: fitted.model_sha256,
      targeted_id: fitted.targeted_id,
      targeted_summary: fitted.targeted_summary,
      relationships: fitted.relationships,
      bins: fitted.parameters.bins,
      median: fitted.parameters.residual_median_nm,
      seeds: fitted.parameters.training_seeds,
      rows: fitted.parameters.training_step_rows,
      ranked: fitted.ranked,
      fresh: freshSeeds(fitted),
    }, null, 2));
  } else if (freeze) {
    const head = git(["show", `HEAD:${PLAN_PATH}`]);
    if (head.status === 0) throw new Error("plan is already committed; refusing to rewrite it");
    const seeds = freshSeeds(fitted);
    const body = buildPlan(fitted, seeds);
    const sealed = seal(body, "plan_sha256");
    writeFileSync(join(root, PLAN_PATH), sealed.text);
    console.log(JSON.stringify({ wrote: PLAN_PATH, plan_sha256: sealed.hash, model_sha256: fitted.model_sha256, seeds, targeted_id: fitted.targeted_id }, null, 2));
  } else {
    const built = buildDiscoveryFixture();
    for (const log of built.logs) writeFileSync(join(root, log.path), log.text);
    writeFileSync(join(root, FIXTURE_PATH), built.text);
    const parsed = JSON.parse(built.text) as { verdict: string; degenerate: boolean; abstention_rate: number; fixture_sha256: string; plan_sha256: string; plan_commit: string; model_sha256: string; measurement_sha256: string; conditions: unknown };
    console.log(JSON.stringify({
      wrote: FIXTURE_PATH,
      logs: built.logs.map((log) => log.path),
      verdict: parsed.verdict,
      degenerate: parsed.degenerate,
      abstention_rate: parsed.abstention_rate,
      fixture_sha256: parsed.fixture_sha256,
      plan_sha256: parsed.plan_sha256,
      plan_commit: parsed.plan_commit,
      model_sha256: parsed.model_sha256,
      measurement_sha256: parsed.measurement_sha256,
      conditions: parsed.conditions,
    }, null, 2));
  }
}
