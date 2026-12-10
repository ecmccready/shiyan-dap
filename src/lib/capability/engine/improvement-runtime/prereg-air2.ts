/**
 * AIR-2 preregistration core (sealed before any measured run) and the immutability pins. Pure functions of the
 * repository files; the check recomputes them. Every AIR-1 and AIR-1A file and fixture is pinned byte-identical
 * (history); Environment A's knowledge source is pinned too.
 */
import { sha256Text } from "../hash";
import { N_MIN_AIR1, ELIM_MIN_N_AIR1, Z_AIR1, SD_FLOOR_FRAC_AIR1 } from "./modules-air1";
import { COMPUTE_ADAPTER_ID_AIR1, COMPUTE_ADAPTER_VERSION_AIR1, COMPUTE_BOUND_NS_AIR1, COMPUTE_MEMORY_BUDGET_BYTES_AIR1, COMPUTE_PERMISSIONS_AIR1 } from "./compute-adapter-air1";
import { fileShaAIR1 } from "./prereg-air1";
import { IMMUTABLE_REFERENCES_AIR1A, SEALED_FILES_AIR1A } from "./prereg-air1a";
import { BACKEND_A_AIR2, BACKEND_B_AIR2 } from "./backend-air2";
import { conditionKeyAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import {
  AIR2_NAME, ARMS_A_AIR2, ARMS_B_AIR2, BOOTSTRAP_RESAMPLES_AIR2, BOOTSTRAP_SEEDS_AIR2, DEV_ARMS_B_AIR2, DEV_SPECS_AIR2, ENV_B_TASKSET_AIR2, FIXED_STRATEGIES_AIR2, HELDOUT_SPECS_AIR2,
  MIN_RELATIVE_MARGIN_AIR2, PROBE_SEEDS_AIR2, PROBE_SPEC_AIR2, QUESTION_AIR2, RULES_AIR2, SCOPE_AIR2, SOURCE_DURABLE_PATH_AIR2, SOURCE_P1_FIXTURE_PATH_AIR2, SOURCE_PREREG_PATH_AIR2,
  WARMUP_ROUNDS_AIR2, isUnseenSpecAIR2, suiteAIR2,
} from "./protocol-air2";

export const BASE_COMMIT_AIR2 = "763dc012504e7835886821a7153758721266e70d";

/** Files sealed by the AIR-2 preregistration (byte-identical from the seal commit to the end of the milestone). */
export const SEALED_FILES_AIR2 = [
  "src/lib/capability/engine/improvement-runtime/protocol-air2.ts",
  "src/lib/capability/engine/improvement-runtime/backend-air2.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air2.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air2.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air2.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air2.ts",
  "scripts/improvement-runtime-air2.ts",
] as const;

/** AIR-1A (code, launcher, check, paths, view, page component and data, fixtures): byte-identical pins (history and Environment A's source). */
export const AIR1A_HISTORY_FILES_AIR2 = [
  ...SEALED_FILES_AIR1A,
  "src/lib/capability/engine/improvement-runtime/view-air1a.ts",
  "src/lib/capability/engine/improvement-runtime/commits-air1a.ts",
  "scripts/check-improvement-runtime-v1a.ts",
  "scripts/improvement-runtime-v1a-paths.ts",
  "scripts/improvement-runtime-v1a-view.ts",
  "src/components/capability/ImprovementRuntimeAmendmentA.tsx",
  "src/components/capability/improvement-runtime-v1a-data.ts",
  "fixtures/capability/air-1a-prereg.json",
  "fixtures/capability/air-1a-p1.json",
  "fixtures/capability/air-1a-durable-p1.json",
  "fixtures/capability/air-1a.json",
  "fixtures/capability/air-1a-durable-final.json",
] as const;
export const IMMUTABLE_REFERENCES_AIR2 = [...new Set([...AIR1A_HISTORY_FILES_AIR2, ...IMMUTABLE_REFERENCES_AIR1A, "src/lib/capability/engine/improvement-runtime/view-air1.ts", "src/lib/capability/engine/improvement-runtime/commits-air1.ts", "src/components/capability/ImprovementRuntimeControlPlane.tsx", "src/components/capability/improvement-runtime-v1-data.ts", "scripts/improvement-runtime-v1-view.ts"])].sort();

export const codeHashesAIR2 = (root: string) => Object.fromEntries(SEALED_FILES_AIR2.map((rel) => [rel, fileShaAIR1(root, rel)]));
export const referencePinsAIR2 = (root: string) => Object.fromEntries(IMMUTABLE_REFERENCES_AIR2.map((rel) => [rel, fileShaAIR1(root, rel)]));

export const SMOKE_DISCLOSURE_AIR2 =
  "Pre-seal smoke tests are disclosed in the post-run notes with their times, what they exercised and every change made after them. Smoke runs use the smoke suites (s-* sizes) and 3232 seeds only; no smoke number is a result of this milestone or was used to choose any held-out size, round count, environment, mapping or threshold. The design (Environment B = a 4-CPU affinity mask; strategies resolved by AR-5's N/2 and N semantics) was fixed from the box's capabilities before any smoke run.";

/** Cell membership of every held-out and development workload (declared and checked at the seal). */
export function cellMembershipAIR2() {
  const key = (p: Parameters<typeof computeAdapterAIR1.conditionsOf>[0]) => conditionKeyAIR1(computeAdapterAIR1.conditionsOf(p));
  return { development: DEV_SPECS_AIR2.map((s) => ({ id: s.id, key: key(s.params) })), heldOut: HELDOUT_SPECS_AIR2.map((s) => ({ id: s.id, key: key(s.params), unseen: isUnseenSpecAIR2(s.id) })) };
}

export function preregistrationCoreAIR2(root: string) {
  const run = suiteAIR2("run");
  return {
    milestone: "AIR-2",
    builds_on: "AIR-1 (PR #107) and AIR-1A (PR #108), both merged; their results, files and fixtures are unchanged history (pinned byte-identical below)",
    name: AIR2_NAME,
    question: QUESTION_AIR2,
    base_commit: BASE_COMMIT_AIR2,
    environments: {
      A: { backend: BACKEND_A_AIR2.id, description: BACKEND_A_AIR2.description, cpus: BACKEND_A_AIR2.cpus, affinity: BACKEND_A_AIR2.affinity, workers: Object.fromEntries(FIXED_STRATEGIES_AIR2.map((s) => [s, BACKEND_A_AIR2.allocationOf(s)!.workers])) },
      B: { backend: BACKEND_B_AIR2.id, description: BACKEND_B_AIR2.description, cpus: BACKEND_B_AIR2.cpus, affinity: BACKEND_B_AIR2.affinity, launch: `taskset -c ${ENV_B_TASKSET_AIR2}`, workers: Object.fromEntries(FIXED_STRATEGIES_AIR2.map((s) => [s, BACKEND_B_AIR2.allocationOf(s)!.workers])) },
    },
    source: { durable: SOURCE_DURABLE_PATH_AIR2, durable_sha256: fileShaAIR1(root, SOURCE_DURABLE_PATH_AIR2), p1_fixture: SOURCE_P1_FIXTURE_PATH_AIR2, preregistration: SOURCE_PREREG_PATH_AIR2 },
    adapter: { id: COMPUTE_ADAPTER_ID_AIR1, version: COMPUTE_ADAPTER_VERSION_AIR1, permissions: COMPUTE_PERMISSIONS_AIR1, memory_budget_bytes: COMPUTE_MEMORY_BUDGET_BYTES_AIR1, bound_ns: COMPUTE_BOUND_NS_AIR1 },
    constants: { N_MIN: N_MIN_AIR1, ELIM_MIN_N: ELIM_MIN_N_AIR1, Z: Z_AIR1, SD_FLOOR_FRAC: SD_FLOOR_FRAC_AIR1, MIN_RELATIVE_MARGIN: MIN_RELATIVE_MARGIN_AIR2 },
    primary_metric: "J (cost per verified outcome, Environment B price proxy) — lower is better; throughput and the core-seconds energy proxy are secondary, no verdict",
    arms: { B: ARMS_B_AIR2, A: ARMS_A_AIR2, development_B: DEV_ARMS_B_AIR2 }, fixed_strategies: FIXED_STRATEGIES_AIR2,
    development: { specs: DEV_SPECS_AIR2, rounds: run.devRounds, warmup_rounds: WARMUP_ROUNDS_AIR2, seeds_sha256: sha256Text(JSON.stringify(run.dev)), first_seed: run.dev[0], last_seed: run.dev[run.dev.length - 1], seed_count: run.dev.length },
    held_out: { specs: HELDOUT_SPECS_AIR2, unseen: HELDOUT_SPECS_AIR2.filter((s) => isUnseenSpecAIR2(s.id)).map((s) => s.id), rounds: run.heldRounds, warmup_rounds: WARMUP_ROUNDS_AIR2, seeds_sha256: sha256Text(JSON.stringify(run.held)), first_seed: run.held[0], last_seed: run.held[run.held.length - 1], seed_count: run.held.length, same_instances_in_both_environments: true },
    cell_membership: cellMembershipAIR2(),
    order_seed: run.orderSeed, bootstrap: { seeds: BOOTSTRAP_SEEDS_AIR2, resamples: BOOTSTRAP_RESAMPLES_AIR2 },
    probe: { spec: PROBE_SPEC_AIR2, seeds: PROBE_SEEDS_AIR2 },
    rules: RULES_AIR2,
    scope: SCOPE_AIR2,
    smoke_disclosure: SMOKE_DISCLOSURE_AIR2,
    sealed_files: codeHashesAIR2(root),
    immutable_references: referencePinsAIR2(root),
    commit_order: "seal -> P1 (Environment B: import, development, freeze; committed) -> P2-B (Environment B held-out, journal, probes) + P2-A (Environment A held-out, same instances) + P3 (reproduce) + evaluation (committed) -> page, checks, notes -> guard edits.",
  };
}
