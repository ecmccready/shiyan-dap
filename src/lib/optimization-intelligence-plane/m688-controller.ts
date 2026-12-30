import { mkdirSync } from "node:fs";
import {
  ENGINE_IDS,
  M682_REFERENCE_PRIOR_NOTE,
  type CandidateSpec,
  type DecisionRecord,
  type EngineId,
  type PlaneWorkload,
} from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { materializeMatrixCandidate, runEngine } from "./m687-engines";
import {
  defaultCandidate,
  expertCandidate,
  libxsmmCandidate,
  llmSearchSpace,
  measureCandidate,
  openblasCandidate,
  randomMatrixCandidate,
} from "./m687-runtime";
import { lookupPrior } from "./m689-experience";

export interface MeasuredCandidate {
  readonly candidate: CandidateSpec;
  readonly wallMs: number;
  readonly answerPassed: boolean;
  readonly disturbed: boolean;
  readonly costMs: number;
}

export interface ControllerOptions {
  readonly workload: PlaneWorkload;
  readonly budget: number;
  readonly seed: number;
  readonly experience: "none" | "verified" | "scrambled";
  readonly virtualSilicon: "on" | "off";
  readonly workDir: string;
}

export interface ControllerResult {
  readonly chosen: MeasuredCandidate;
  readonly freeIncumbent: MeasuredCandidate;
  readonly decisions: readonly DecisionRecord[];
  readonly measured: readonly MeasuredCandidate[];
  readonly searchCostMs: number;
  readonly lookupMs: number;
  readonly engineNotes: readonly string[];
}

function applicableEngines(workload: PlaneWorkload, vs: "on" | "off"): EngineId[] {
  const engines: EngineId[] = ["OPTUNA"];
  if (workload.family === "small_matrix_kernel") {
    engines.push("LIBXSMM", "KERNEL_SEARCH");
  }
  if (vs === "on") engines.push("VIRTUAL_SILICON");
  return engines;
}

async function measureOne(
  workload: PlaneWorkload,
  candidate: CandidateSpec,
  workDir: string,
): Promise<MeasuredCandidate> {
  let ready = candidate;
  if (workload.family === "small_matrix_kernel") {
    ready = materializeMatrixCandidate(workload, candidate);
    const compileCoreMs = typeof ready.payload.compileMs === "number" ? ready.payload.compileMs : 0;
    if (ready.payload.compileFailed === true) {
      return {
        candidate: ready,
        wallMs: Number.POSITIVE_INFINITY,
        answerPassed: false,
        disturbed: false,
        costMs: compileCoreMs,
      };
    }
    const measured = await measureCandidate(workload, ready, workDir);
    return {
      candidate: ready,
      wallMs: measured.trial.wallMs,
      answerPassed: measured.answerPassed,
      disturbed: measured.trial.interference.disturbed,
      costMs: measured.trial.totalCostCoreMs + compileCoreMs,
    };
  }
  const measured = await measureCandidate(workload, ready, workDir);
  return {
    candidate: ready,
    wallMs: measured.trial.wallMs,
    answerPassed: measured.answerPassed,
    disturbed: measured.trial.interference.disturbed,
    costMs: measured.trial.totalCostCoreMs,
  };
}

function better(a: MeasuredCandidate, b: MeasuredCandidate): boolean {
  if (a.answerPassed && !b.answerPassed) return true;
  if (!a.answerPassed) return false;
  return a.wallMs < b.wallMs;
}

export async function runWorkspaceController(options: ControllerOptions): Promise<ControllerResult> {
  mkdirSync(options.workDir, { recursive: true });
  const decisions: DecisionRecord[] = [];
  const measured: MeasuredCandidate[] = [];
  const engineNotes: string[] = [];
  let step = 0;
  let remaining = options.budget;
  let searchCostMs = 0;
  const log = (action: string, reason: string, evidence: string, engineId: DecisionRecord["engineId"]) => {
    step += 1;
    decisions.push({ step, action, reason, evidence, engineId, budgetRemaining: remaining });
  };

  log("START", "Declare objective total cost per correct result.", M682_REFERENCE_PRIOR_NOTE, "CONTROLLER");

  const defaults = await measureOne(options.workload, defaultCandidate(options.workload), options.workDir);
  measured.push(defaults);
  searchCostMs += defaults.costMs;
  remaining = Math.max(0, remaining - 1);
  log("MEASURE_DEFAULTS", "Establish the free default setup as the first reference.", `wallMs=${defaults.wallMs}; answer=${defaults.answerPassed}`, "BASELINE");

  const expert = await measureOne(options.workload, expertCandidate(options.workload), options.workDir);
  measured.push(expert);
  searchCostMs += expert.costMs;
  remaining = Math.max(0, remaining - 1);
  log("MEASURE_EXPERT", "Measure the expert free setup.", `wallMs=${expert.wallMs}; answer=${expert.answerPassed}`, "BASELINE");

  let incumbent = better(expert, defaults) ? expert : defaults;

  const xsmm = libxsmmCandidate(options.workload);
  if (xsmm) {
    const row = await measureOne(options.workload, xsmm, options.workDir);
    measured.push(row);
    searchCostMs += row.costMs;
    if (better(row, incumbent)) incumbent = row;
    log("MEASURE_LIBXSMM", "LIBXSMM is a free library on this matrix workload.", `wallMs=${row.wallMs}; answer=${row.answerPassed}`, "LIBXSMM");
  } else {
    log("SKIP_LIBXSMM", "LIBXSMM does not fit this workload or is unavailable.", "NOT_APPLICABLE", "LIBXSMM");
  }

  const openblas = openblasCandidate(options.workload);
  if (openblas) {
    const row = await measureOne(options.workload, openblas, options.workDir);
    measured.push(row);
    searchCostMs += row.costMs;
    if (better(row, incumbent)) incumbent = row;
    log("MEASURE_OPENBLAS", "OpenBLAS is a free library on this matrix workload.", `wallMs=${row.wallMs}; answer=${row.answerPassed}`, "BASELINE");
  }

  const freeIncumbent = incumbent;
  log("REFERENCE_PRIOR", "Keep the best free setup as the incumbent before searching for improvements.", `incumbent=${incumbent.candidate.candidateId}; wallMs=${incumbent.wallMs}`, "CONTROLLER");

  let lookupMs = 0;
  if (options.experience !== "none") {
    const kind = options.experience === "scrambled" ? "scrambled" : "verified";
    const looked = lookupPrior(options.workload, kind);
    lookupMs = looked.lookupMs;
    if (looked.prior && looked.prior.verified && looked.prior.answerPassed) {
      remaining = Math.max(0, remaining - 1);
      const row = await measureOne(options.workload, { ...looked.prior.candidate, engineId: "PRIOR" }, options.workDir);
      measured.push(row);
      searchCostMs += row.costMs + lookupMs;
      if (better(row, incumbent) && !row.candidate.simulationOnly) incumbent = row;
      log("REUSE_PRIOR", `Reuse a ${kind} prior only after live remeasurement.`, `prior=${looked.prior.priorId}; wallMs=${row.wallMs}; answer=${row.answerPassed}`, "CONTROLLER");
    } else {
      log("NO_PRIOR", "No verified prior matched this workload.", `lookupMs=${lookupMs}`, "CONTROLLER");
    }
  } else {
    log("EXPERIENCE_OFF", "This arm does not read stored experience.", "experience=none", "CONTROLLER");
  }

  const engines = applicableEngines(options.workload, options.virtualSilicon);
  if (options.virtualSilicon === "off") {
    log("VS_ZERO_BUDGET", "Controller assigned Virtual Silicon zero budget.", "virtualSilicon=off", "VIRTUAL_SILICON");
  }
  const unused = ENGINE_IDS.filter((id) => !engines.includes(id));
  for (const id of unused) {
    if (id === "VIRTUAL_SILICON") continue;
    log("ENGINE_NOT_APPLICABLE", `${id} does not fit this workload.`, "NOT_APPLICABLE", id);
  }

  for (const engineId of engines) {
    const enginesLeft = engines.slice(engines.indexOf(engineId)).length;
    const give = engineId === "LIBXSMM"
      ? Math.min(1, remaining)
      : Math.min(Math.max(1, Math.floor(remaining / Math.max(1, enginesLeft))), remaining);
    if (give <= 0) {
      log("ZERO_BUDGET", `No remaining budget for ${engineId}.`, `remaining=${remaining}`, engineId);
      continue;
    }
    log("ALLOCATE", `Allocate ${give} evaluations to ${engineId}.`, `remaining=${remaining}`, engineId);
    const history = measured
      .filter((m) => m.answerPassed)
      .map((m) => ({ id: m.candidate.candidateId, cost: m.wallMs }));
    const report = runEngine(engineId, {
      workload: options.workload,
      seed: options.seed,
      budget: give,
      history,
    });
    engineNotes.push(`${engineId}:${report.status}:${report.note}`);
    searchCostMs += report.chargedCostMs;
    remaining = Math.max(0, remaining - give);
    if (report.status === "NOT_APPLICABLE") {
      log("ENGINE_REPORT", report.note, "NOT_APPLICABLE", engineId);
      continue;
    }
    for (const candidate of report.candidates) {
      const row = await measureOne(options.workload, candidate, options.workDir);
      measured.push(row);
      searchCostMs += row.costMs;
      const improves = better(row, incumbent) && row.answerPassed && !candidate.simulationOnly;
      if (improves) {
        incumbent = row;
        log("ACCEPT_IMPROVEMENT", "Live measurement beat the free incumbent.", `candidate=${candidate.candidateId}; wallMs=${row.wallMs}`, engineId);
      } else {
        log(
          "DISCARD",
          candidate.simulationOnly
            ? "Virtual Silicon output is not evidence; live remeasurement did not replace the incumbent unless the live result won, and simulation itself never counts."
            : "Candidate did not beat the free incumbent.",
          `candidate=${candidate.candidateId}; wallMs=${row.wallMs}; answer=${row.answerPassed}; simulationOnly=${candidate.simulationOnly}`,
          engineId,
        );
        if (candidate.simulationOnly && row.answerPassed && row.wallMs < incumbent.wallMs) {
          // Live remeasurement of a VS-proposed setup may still win; the simulation score does not.
          incumbent = row;
          log("VS_LIVE_REMEASURE_WIN", "A Virtual Silicon proposal won only after live CPU measurement.", `wallMs=${row.wallMs}`, engineId);
        }
      }
    }
  }

  if (remaining <= 0) {
    log("STOP", "Budget exhausted.", `remaining=${remaining}`, "CONTROLLER");
  } else {
    log("STOP", "No remaining applicable engine work.", `remaining=${remaining}`, "CONTROLLER");
  }

  log("SELECT", "Select the live incumbent for independent verification.", `chosen=${incumbent.candidate.candidateId}`, "CONTROLLER");
  return {
    chosen: incumbent,
    freeIncumbent,
    decisions,
    measured,
    searchCostMs,
    lookupMs,
    engineNotes,
  };
}

export async function runBaselineArm(input: {
  readonly arm: "DEFAULTS" | "EXPERT_SETUP" | "OPTUNA" | "LIBXSMM_OR_OPENBLAS" | "RANDOM_SEARCH" | "FREE_PORTFOLIO";
  readonly workload: PlaneWorkload;
  readonly budget: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<{ chosen: MeasuredCandidate; measured: MeasuredCandidate[]; searchCostMs: number }> {
  mkdirSync(input.workDir, { recursive: true });
  const measured: MeasuredCandidate[] = [];
  let searchCostMs = 0;
  const take = async (c: CandidateSpec) => {
    const row = await measureOne(input.workload, c, input.workDir);
    measured.push(row);
    searchCostMs += row.costMs;
    return row;
  };

  if (input.arm === "DEFAULTS") {
    const row = await take(defaultCandidate(input.workload));
    return { chosen: row, measured, searchCostMs };
  }
  if (input.arm === "EXPERT_SETUP") {
    const row = await take(expertCandidate(input.workload));
    return { chosen: row, measured, searchCostMs };
  }
  if (input.arm === "LIBXSMM_OR_OPENBLAS") {
    const xsmm = libxsmmCandidate(input.workload);
    const openblas = openblasCandidate(input.workload);
    const rows: MeasuredCandidate[] = [];
    if (xsmm) rows.push(await take(xsmm));
    if (openblas) rows.push(await take(openblas));
    if (rows.length === 0) {
      const row = await take(expertCandidate(input.workload));
      return { chosen: row, measured, searchCostMs };
    }
    const chosen = rows.reduce((a, b) => (better(a, b) ? a : b));
    return { chosen, measured, searchCostMs };
  }

  const consider = async (candidates: CandidateSpec[]) => {
    let best = await take(defaultCandidate(input.workload));
    for (const c of candidates) {
      const row = await take(c);
      if (better(row, best)) best = row;
    }
    return best;
  };

  if (input.arm === "OPTUNA") {
    const report = runEngine("OPTUNA", { workload: input.workload, seed: input.seed, budget: input.budget, history: [] });
    searchCostMs += report.chargedCostMs;
    const chosen = await consider([...report.candidates]);
    return { chosen, measured, searchCostMs };
  }
  if (input.arm === "RANDOM_SEARCH") {
    const rng = mulberry32(input.seed);
    const candidates: CandidateSpec[] = [];
    if (input.workload.family === "small_matrix_kernel") {
      for (let i = 0; i < input.budget; i++) candidates.push(randomMatrixCandidate(input.workload, rng, "RANDOM_SEARCH"));
    } else {
      const space = llmSearchSpace();
      for (let i = 0; i < input.budget; i++) candidates.push(space[Math.floor(rng() * space.length)]!);
    }
    const chosen = await consider(candidates);
    return { chosen, measured, searchCostMs };
  }

  // FREE_PORTFOLIO: split the same budget across free tools and keep the best live result.
  const parts: CandidateSpec[] = [expertCandidate(input.workload)];
  const xsmm = libxsmmCandidate(input.workload);
  const openblas = openblasCandidate(input.workload);
  if (xsmm) parts.push(xsmm);
  if (openblas) parts.push(openblas);
  const optunaBudget = Math.max(1, Math.floor(input.budget / 3));
  const randomBudget = Math.max(1, Math.floor(input.budget / 3));
  const kernelBudget = Math.max(0, input.budget - optunaBudget - randomBudget);
  const optuna = runEngine("OPTUNA", { workload: input.workload, seed: input.seed, budget: optunaBudget, history: [] });
  searchCostMs += optuna.chargedCostMs;
  parts.push(...optuna.candidates);
  const rng = mulberry32(input.seed ^ 0x1111);
  if (input.workload.family === "small_matrix_kernel") {
    for (let i = 0; i < randomBudget; i++) parts.push(randomMatrixCandidate(input.workload, rng, "RANDOM_SEARCH"));
    if (kernelBudget > 0) {
      const kernel = runEngine("KERNEL_SEARCH", { workload: input.workload, seed: input.seed, budget: kernelBudget, history: [] });
      searchCostMs += kernel.chargedCostMs;
      parts.push(...kernel.candidates);
    }
  } else {
    const space = llmSearchSpace();
    for (let i = 0; i < randomBudget + kernelBudget; i++) parts.push(space[Math.floor(rng() * space.length)]!);
  }
  const chosen = await consider(parts);
  return { chosen, measured, searchCostMs };
}
