/**
 * AIR-1 preregistration core (sealed before any measured run) and the immutability pins. Pure functions of the
 * repository files; the check recomputes them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "../hash";
import { MODULE_MAP_AIR1, N_MIN_AIR1, ELIM_MIN_N_AIR1, Z_AIR1, SD_FLOOR_FRAC_AIR1 } from "./modules-air1";
import { COMPUTE_ADAPTER_ID_AIR1, COMPUTE_ADAPTER_VERSION_AIR1, COMPUTE_BOUND_NS_AIR1, COMPUTE_DECLARED_BASELINE_AIR1, COMPUTE_MEMORY_BUDGET_BYTES_AIR1, COMPUTE_PERMISSIONS_AIR1 } from "./compute-adapter-air1";
import {
  AIR1_NAME, ARMS_AIR1, BOOTSTRAP_RESAMPLES_AIR1, BOOTSTRAP_SEED_AIR1, DEV_SPECS_AIR1, FIXED_STRATEGIES_AIR1, HELDOUT_SPECS_AIR1, PROBE_SEED_BASE_AIR1, PROBE_SPEC_AIR1,
  QUESTION_AIR1, RULES_AIR1, SCOPE_AIR1, WARMUP_ROUNDS_AIR1, suiteAIR1,
} from "./protocol-air1";

/** Files sealed by the preregistration (byte-identical from the seal commit to the end of the milestone). */
export const SEALED_FILES_AIR1 = [
  "src/lib/capability/engine/improvement-runtime/contract-air1.ts",
  "src/lib/capability/engine/improvement-runtime/modules-air1.ts",
  "src/lib/capability/engine/improvement-runtime/durable-air1.ts",
  "src/lib/capability/engine/improvement-runtime/compute-adapter-air1.ts",
  "src/lib/capability/engine/improvement-runtime/protocol-air1.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air1.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air1.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air1.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air1.ts",
  "scripts/improvement-runtime-v1.ts",
] as const;

/** Research reference implementations and reused runtime files that AIR-1 imports but must never change (byte-identical pins). */
export const IMMUTABLE_REFERENCES_AIR1 = [
  "src/lib/capability/universal-interfaces.ts",
  "src/lib/capability/engine/system-model.ts",
  "src/lib/capability/engine/counterfactual-engine.ts",
  "src/lib/capability/engine/experiment-planner.ts",
  "src/lib/capability/engine/experience-graph.ts",
  "src/lib/capability/engine/transfer-evaluator-v2.ts",
  "src/lib/capability/transfer-evaluator.ts",
  "src/lib/capability/engine/constants.ts",
  "src/lib/capability/engine/hash.ts",
  "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts",
  "src/lib/capability/engine/agent-runtime/kernels-ar5.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar5.ts",
  "src/lib/capability/engine/agent-runtime/suite-ar5.ts",
  "src/lib/capability/engine/agent-runtime/durable-ar6.ts",
] as const;

export const fileShaAIR1 = (root: string, rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
export const codeHashesAIR1 = (root: string) => Object.fromEntries(SEALED_FILES_AIR1.map((rel) => [rel, fileShaAIR1(root, rel)]));
export const referencePinsAIR1 = (root: string) => Object.fromEntries(IMMUTABLE_REFERENCES_AIR1.map((rel) => [rel, fileShaAIR1(root, rel)]));

export const SMOKE_DISCLOSURE_AIR1 =
  "Pre-seal smoke tests are disclosed in the post-run notes with their times, what they exercised and every change made after them. Smoke runs use the smoke suites (s-* sizes) and 3224 seeds only; no smoke number is a result of this milestone or was used to choose any held-out size, round count or threshold.";

export function preregistrationCoreAIR1(root: string, baseCommit: string) {
  const run = suiteAIR1("run");
  return {
    milestone: "AIR-1",
    name: AIR1_NAME,
    question: QUESTION_AIR1,
    base_commit: baseCommit,
    modules: MODULE_MAP_AIR1,
    adapter: { id: COMPUTE_ADAPTER_ID_AIR1, version: COMPUTE_ADAPTER_VERSION_AIR1, permissions: COMPUTE_PERMISSIONS_AIR1, memory_budget_bytes: COMPUTE_MEMORY_BUDGET_BYTES_AIR1, bound_ns: COMPUTE_BOUND_NS_AIR1, declared_baseline: COMPUTE_DECLARED_BASELINE_AIR1 },
    constants: { N_MIN: N_MIN_AIR1, ELIM_MIN_N: ELIM_MIN_N_AIR1, Z: Z_AIR1, SD_FLOOR_FRAC: SD_FLOOR_FRAC_AIR1 },
    arms: ARMS_AIR1, fixed_strategies: FIXED_STRATEGIES_AIR1,
    development: { specs: DEV_SPECS_AIR1, rounds: run.devRounds, warmup_rounds: WARMUP_ROUNDS_AIR1, seeds_sha256: sha256Text(JSON.stringify(run.dev)), first_seed: run.dev[0], last_seed: run.dev[run.dev.length - 1], seed_count: run.dev.length },
    held_out: { specs: HELDOUT_SPECS_AIR1, rounds: run.heldRounds, warmup_rounds: WARMUP_ROUNDS_AIR1, seeds_sha256: sha256Text(JSON.stringify(run.held)), first_seed: run.held[0], last_seed: run.held[run.held.length - 1], seed_count: run.held.length },
    order_seed: run.orderSeed, bootstrap: { seed: BOOTSTRAP_SEED_AIR1, resamples: BOOTSTRAP_RESAMPLES_AIR1 },
    probe: { spec: PROBE_SPEC_AIR1, seed_base: PROBE_SEED_BASE_AIR1 },
    rules: RULES_AIR1,
    scope: SCOPE_AIR1,
    smoke_disclosure: SMOKE_DISCLOSURE_AIR1,
    sealed_files: codeHashesAIR1(root),
    immutable_references: referencePinsAIR1(root),
    commit_order: "seal -> P1 (development, learning, freeze; committed) -> P2 (fresh process, held-out evaluation, probes; committed) -> page and checks. No calibration phase: the runtime learns its cost knowledge in development; every trial bound is the declared 60 s.",
  };
}
