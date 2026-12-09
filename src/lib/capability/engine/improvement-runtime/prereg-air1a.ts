/**
 * AIR-1A preregistration core (sealed before any measured run) and the immutability pins. Pure functions of the
 * repository files; the check recomputes them. Every AIR-1 file and fixture is pinned byte-identical (AIR-1 is history).
 */
import { sha256Text } from "../hash";
import { MODULE_MAP_AIR1, N_MIN_AIR1, ELIM_MIN_N_AIR1, Z_AIR1, SD_FLOOR_FRAC_AIR1 } from "./modules-air1";
import { COMPUTE_ADAPTER_ID_AIR1, COMPUTE_ADAPTER_VERSION_AIR1, COMPUTE_BOUND_NS_AIR1, COMPUTE_DECLARED_BASELINE_AIR1, COMPUTE_MEMORY_BUDGET_BYTES_AIR1, COMPUTE_PERMISSIONS_AIR1 } from "./compute-adapter-air1";
import { ARMS_AIR1, FIXED_STRATEGIES_AIR1 } from "./protocol-air1";
import { IMMUTABLE_REFERENCES_AIR1, SEALED_FILES_AIR1, fileShaAIR1 } from "./prereg-air1";
import {
  AIR1A_NAME, BOOTSTRAP_RESAMPLES_AIR1A, BOOTSTRAP_SEED_AIR1A, DEV_SPECS_AIR1A, HELDOUT_SPECS_AIR1A, MIN_RELATIVE_MARGIN_AIR1A, PROBE_SEEDS_AIR1A, PROBE_SPEC_AIR1A,
  QUESTION_AIR1A, RULES_AIR1A, SCOPE_AIR1A, UNSEEN_BOOTSTRAP_SEED_AIR1A, WARMUP_ROUNDS_AIR1A, isUnseenSpecAIR1A, suiteAIR1A,
  EXPLORATION_BUDGET_AIR1A, EXPLORATION_CELL_CAP_AIR1A, GENERALIZATION_MARGIN_AIR1A, TRANSFER_MIN_CELLS_AIR1A, TRANSFER_WORK_RANGE_FACTOR_AIR1A, explorationPlanAIR1A,
} from "./protocol-air1a";

export const BASE_COMMIT_AIR1A = "7a61192d42e3459eaa62da56656b8981d89dceb0";

/** Files sealed by the AIR-1A preregistration (byte-identical from the seal commit to the end of the milestone). */
export const SEALED_FILES_AIR1A = [
  "src/lib/capability/engine/improvement-runtime/protocol-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/model-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air1a.ts",
  "scripts/improvement-runtime-v1a.ts",
] as const;

/** AIR-1 (code, launcher, check, paths, page, fixtures) and the research/runtime references: byte-identical pins. */
export const AIR1_HISTORY_FILES_AIR1A = [
  ...SEALED_FILES_AIR1,
  "src/lib/capability/engine/improvement-runtime/view-air1.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air1.ts",
  "scripts/check-improvement-runtime-v1.ts",
  "scripts/improvement-runtime-v1-paths.ts",
  "fixtures/capability/air-1-prereg.json",
  "fixtures/capability/air-1-p1.json",
  "fixtures/capability/air-1-durable-p1.json",
  "fixtures/capability/air-1.json",
  "fixtures/capability/air-1-durable-final.json",
] as const;
export const IMMUTABLE_REFERENCES_AIR1A = [...AIR1_HISTORY_FILES_AIR1A, ...IMMUTABLE_REFERENCES_AIR1, "src/lib/capability/engine/agent-runtime/demo-ar61.ts"] as const;

export const codeHashesAIR1A = (root: string) => Object.fromEntries(SEALED_FILES_AIR1A.map((rel) => [rel, fileShaAIR1(root, rel)]));
export const referencePinsAIR1A = (root: string) => Object.fromEntries(IMMUTABLE_REFERENCES_AIR1A.map((rel) => [rel, fileShaAIR1(root, rel)]));

export const SMOKE_DISCLOSURE_AIR1A =
  "Pre-seal smoke tests are disclosed in the post-run notes with their times, what they exercised and every change made after them. Smoke runs use the smoke suites (s-* sizes) and 3228 seeds only; no smoke number is a result of this milestone or was used to choose any held-out size, round count or threshold. The amendment's design was informed by AIR-1's published held-out results (the global fallback to inline on ABSTAIN/RECOMPUTE lost to w4 on large parallel jobs); AIR-1A's held-out workloads, inputs and seeds are new.";

export function preregistrationCoreAIR1A(root: string) {
  const run = suiteAIR1A("run");
  const exp = explorationPlanAIR1A("run");
  return {
    milestone: "AIR-1A",
    amends: "AIR-1 (PR #107, merged); AIR-1's results, files and fixtures are unchanged history (pinned byte-identical below)",
    name: AIR1A_NAME,
    question: QUESTION_AIR1A,
    base_commit: BASE_COMMIT_AIR1A,
    modules: MODULE_MAP_AIR1,
    adapter: { id: COMPUTE_ADAPTER_ID_AIR1, version: COMPUTE_ADAPTER_VERSION_AIR1, permissions: COMPUTE_PERMISSIONS_AIR1, memory_budget_bytes: COMPUTE_MEMORY_BUDGET_BYTES_AIR1, bound_ns: COMPUTE_BOUND_NS_AIR1, declared_baseline: COMPUTE_DECLARED_BASELINE_AIR1 },
    constants: { N_MIN: N_MIN_AIR1, ELIM_MIN_N: ELIM_MIN_N_AIR1, Z: Z_AIR1, SD_FLOOR_FRAC: SD_FLOOR_FRAC_AIR1, MIN_RELATIVE_MARGIN: MIN_RELATIVE_MARGIN_AIR1A, GENERALIZATION_MARGIN: GENERALIZATION_MARGIN_AIR1A, TRANSFER_MIN_CELLS: TRANSFER_MIN_CELLS_AIR1A, TRANSFER_WORK_RANGE_FACTOR: TRANSFER_WORK_RANGE_FACTOR_AIR1A },
    arms: ARMS_AIR1, fixed_strategies: FIXED_STRATEGIES_AIR1,
    development: { specs: DEV_SPECS_AIR1A, rounds: run.devRounds, warmup_rounds: WARMUP_ROUNDS_AIR1A, seeds_sha256: sha256Text(JSON.stringify(run.dev)), first_seed: run.dev[0], last_seed: run.dev[run.dev.length - 1], seed_count: run.dev.length },
    exploration: { budget: EXPLORATION_BUDGET_AIR1A, cell_cap: EXPLORATION_CELL_CAP_AIR1A, seeds_sha256: sha256Text(JSON.stringify(exp.seeds)), first_seed: exp.seeds[0], last_seed: exp.seeds[exp.seeds.length - 1], seed_count: exp.seeds.length },
    fixed_baseline: "selected on development data only: the fixed strategy with the lowest development J (ties inline, w1, w4, w8), fixed at the P1 freeze",
    held_out: { specs: HELDOUT_SPECS_AIR1A, unseen: HELDOUT_SPECS_AIR1A.filter((s) => isUnseenSpecAIR1A(s.id)).map((s) => ({ id: s.id, kind: s.regime.includes("out-of-distribution") ? "out-of-distribution" : "interpolated" })), rounds: run.heldRounds, warmup_rounds: WARMUP_ROUNDS_AIR1A, seeds_sha256: sha256Text(JSON.stringify(run.held)), first_seed: run.held[0], last_seed: run.held[run.held.length - 1], seed_count: run.held.length },
    order_seed: run.orderSeed, bootstrap: { seed: BOOTSTRAP_SEED_AIR1A, resamples: BOOTSTRAP_RESAMPLES_AIR1A }, unseen_bootstrap: { seed: UNSEEN_BOOTSTRAP_SEED_AIR1A, resamples: BOOTSTRAP_RESAMPLES_AIR1A },
    probe: { spec: PROBE_SPEC_AIR1A, seeds: PROBE_SEEDS_AIR1A },
    rules: RULES_AIR1A,
    scope: SCOPE_AIR1A,
    smoke_disclosure: SMOKE_DISCLOSURE_AIR1A,
    sealed_files: codeHashesAIR1A(root),
    immutable_references: referencePinsAIR1A(root),
    commit_order: "seal -> P1 (development, learning, targeted exploration, freeze, model fit; committed) -> P2 (fresh process, held-out evaluation with the amended Strategist, journal, probes) + P3 (fresh process, reload and reproduce) + evaluation (committed) -> page, checks, notes -> guard edits. No calibration phase: the runtime learns its cost knowledge in development; every trial bound is AIR-1's declared 60 s.",
  };
}
