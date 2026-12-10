/**
 * AIR-2A preregistration core (sealed before any measured run) and the immutability pins. Pure functions of the
 * repository files; the check recomputes them. Every AIR-2 sealed file and fixture (AIR-2's NOT MET result is permanent
 * history), every AIR-1A and AIR-1 file and fixture is pinned byte-identical; Environment A's knowledge source too. The
 * shortfall analysis of AIR-2's result is recomputed from AIR-2's committed fixtures.
 */
import { sha256Text } from "../hash";
import { N_MIN_AIR1, ELIM_MIN_N_AIR1, Z_AIR1, SD_FLOOR_FRAC_AIR1 } from "./modules-air1";
import { COMPUTE_ADAPTER_ID_AIR1, COMPUTE_ADAPTER_VERSION_AIR1, COMPUTE_BOUND_NS_AIR1, COMPUTE_MEMORY_BUDGET_BYTES_AIR1, COMPUTE_PERMISSIONS_AIR1 } from "./compute-adapter-air1";
import { fileShaAIR1 } from "./prereg-air1";
import { IMMUTABLE_REFERENCES_AIR1A, SEALED_FILES_AIR1A } from "./prereg-air1a";
import { IMMUTABLE_REFERENCES_AIR2, SEALED_FILES_AIR2 } from "./prereg-air2";
import { shortfallAnalysisAIR2A } from "./shortfall-air2a";
import { BACKEND_A_AIR2A, BACKEND_B_AIR2A } from "./backend-air2a";
import { conditionKeyAIR1 } from "./contract-air1";
import { computeAdapterAIR1 } from "./compute-adapter-air1";
import {
  AIR2A_NAME, ARMS_A_AIR2A, ARMS_B_AIR2A, BOOTSTRAP_RESAMPLES_AIR2A, BOOTSTRAP_SEEDS_AIR2A, DEV_ARMS_B_AIR2A, DEV_SPECS_AIR2A, ENV_B_TASKSET_AIR2A, FIXED_STRATEGIES_AIR2A, HELDOUT_SPECS_AIR2A,
  MIN_RELATIVE_MARGIN_AIR2A, PROBE_SEEDS_AIR2A, PROBE_SPEC_AIR2A, QUESTION_AIR2A, RULES_AIR2A, SCOPE_AIR2A, SOURCE_DURABLE_PATH_AIR2A, SOURCE_P1_FIXTURE_PATH_AIR2A, SOURCE_PREREG_PATH_AIR2A,
  WARMUP_ROUNDS_AIR2A, isUnseenSpecAIR2A, suiteAIR2A,
} from "./protocol-air2a";

/** AIR-2A branches from AIR-2's branch head (AIR-2's page/check commit); AIR-2 itself branched from main 763dc012 (PR #108 merged). */
export const BASE_COMMIT_AIR2A = "f4e5dce27d4312cd57d75e57abc66609f5a24012";
export const AIR2_SEAL_COMMIT_AIR2A = "75754ef4ade995c52d43f2c40978743d10db7822";
export const AIR2_PREREG_HASH_AIR2A = "307e5377c3cb5add03fcd19902bbcbd9607b699295cbe85435a1de60f779b2a2";

/** Files sealed by the AIR-2A preregistration (byte-identical from the seal commit to the end of the milestone). */
export const SEALED_FILES_AIR2A = [
  "src/lib/capability/engine/improvement-runtime/protocol-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/backend-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/runtime-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/probes-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/evaluate-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/shortfall-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/prereg-air2a.ts",
  "scripts/improvement-runtime-air2a.ts",
] as const;

/** AIR-2 (sealed code, launcher and every committed result fixture): byte-identical pins (AIR-2's NOT MET is permanent history). AIR-2's post-run page/check files are pinned by the AIR-2A check against AIR-2's final branch head. */
export const AIR2_HISTORY_FILES_AIR2A = [
  ...SEALED_FILES_AIR2,
  "fixtures/capability/air-2-prereg.json",
  "fixtures/capability/air-2-p1.json",
  "fixtures/capability/air-2-durable-p1.json",
  "fixtures/capability/air-2.json",
  "fixtures/capability/air-2-durable-final.json",
] as const;

/** AIR-1A (code, launcher, check, paths, view, page component and data, fixtures): byte-identical pins (history and Environment A's source). */
export const AIR1A_HISTORY_FILES_AIR2A = [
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
export const IMMUTABLE_REFERENCES_AIR2A = [...new Set([...AIR2_HISTORY_FILES_AIR2A, ...IMMUTABLE_REFERENCES_AIR2, ...AIR1A_HISTORY_FILES_AIR2A, ...IMMUTABLE_REFERENCES_AIR1A, "src/lib/capability/engine/improvement-runtime/view-air1.ts", "src/lib/capability/engine/improvement-runtime/commits-air1.ts", "src/components/capability/ImprovementRuntimeControlPlane.tsx", "src/components/capability/improvement-runtime-v1-data.ts", "scripts/improvement-runtime-v1-view.ts"])].sort();

export const codeHashesAIR2A = (root: string) => Object.fromEntries(SEALED_FILES_AIR2A.map((rel) => [rel, fileShaAIR1(root, rel)]));
export const referencePinsAIR2A = (root: string) => Object.fromEntries(IMMUTABLE_REFERENCES_AIR2A.map((rel) => [rel, fileShaAIR1(root, rel)]));

export const SMOKE_DISCLOSURE_AIR2A =
  "Pre-seal smoke tests are disclosed in the post-run notes with their times, what they exercised and every change made after them. Smoke runs use the smoke suites (t-* sizes) and 3237 seeds only; no smoke number is a result of this milestone or was used to choose any held-out size, round count, environment, mapping or threshold. The mechanism (K) was fixed from the shortfall analysis of AIR-2's committed results (disclosed above) before any smoke run. One smoke run preceded the seal: smoke-1, 2026-12-10 10:34:19-10:34:36 PT (n = 1 round; mechanics, 28 of 28 probes, P3 identical); one change followed it, before the seal: the seal's own freshness guard rejected 7 measured sizes that had already been used by AIR-1, AIR-1A or AIR-2 (my earlier pre-seal check had missed them), so they were moved to the nearest unused size in the same Environment A cell (development matmul 84->86, 432->434, sieve 152000->154000, 36000000->37000000, cell 5200->5300, gather 9000000->8900000 accesses; held-out matmul 236->238). Smoke sizes, seeds, K and every rule were unchanged; the smoke was not re-run (it does not use the measured sizes).";

/** Cell membership of every held-out and development workload (declared and checked at the seal). */
export function cellMembershipAIR2A() {
  const key = (p: Parameters<typeof computeAdapterAIR1.conditionsOf>[0]) => conditionKeyAIR1(computeAdapterAIR1.conditionsOf(p));
  return { development: DEV_SPECS_AIR2A.map((s) => ({ id: s.id, key: key(s.params) })), heldOut: HELDOUT_SPECS_AIR2A.map((s) => ({ id: s.id, key: key(s.params), unseen: isUnseenSpecAIR2A(s.id) })) };
}

export function preregistrationCoreAIR2A(root: string) {
  const run = suiteAIR2A("run");
  return {
    milestone: "AIR-2A",
    amends: { milestone: "AIR-2", preregistration_hash: AIR2_PREREG_HASH_AIR2A, seal_commit: AIR2_SEAL_COMMIT_AIR2A, verdict: "NOT MET", shortfall: "relative improvement 4.50% < the declared 5% margin; 95% CI [0.002303, 0.010194] entirely above zero; G1-G4 MET", status: "permanent history; no AIR-2 file, fixture, threshold or number is changed (pinned byte-identical below)" },
    builds_on: "AIR-2 (branch cursor/air-2-cross-env-transfer), AIR-1 (PR #107) and AIR-1A (PR #108); their results, files and fixtures are unchanged history (pinned byte-identical below)",
    shortfall_analysis: shortfallAnalysisAIR2A(root),
    mechanism_change: { id: "K", name: "capacity calibration of transferred strategies", file: "src/lib/capability/engine/improvement-runtime/transfer-air2a.ts", targets: "analysed cause 1 (label mapping on parallel cells)", unchanged: "AIR-2's import, conditions C1-C5, revocation, refusal of unseen keys, control, J and every charging rule, baseline rule, thresholds, gates G1-G5 (G2 adds K re-derivation and probes K1-K4), noise rule, processes, journals" },
    name: AIR2A_NAME,
    question: QUESTION_AIR2A,
    base_commit: BASE_COMMIT_AIR2A,
    environments: {
      A: { backend: BACKEND_A_AIR2A.id, description: BACKEND_A_AIR2A.description, cpus: BACKEND_A_AIR2A.cpus, affinity: BACKEND_A_AIR2A.affinity, workers: Object.fromEntries(FIXED_STRATEGIES_AIR2A.map((s) => [s, BACKEND_A_AIR2A.allocationOf(s)!.workers])) },
      B: { backend: BACKEND_B_AIR2A.id, description: BACKEND_B_AIR2A.description, cpus: BACKEND_B_AIR2A.cpus, affinity: BACKEND_B_AIR2A.affinity, launch: `taskset -c ${ENV_B_TASKSET_AIR2A}`, workers: Object.fromEntries(FIXED_STRATEGIES_AIR2A.map((s) => [s, BACKEND_B_AIR2A.allocationOf(s)!.workers])) },
    },
    source: { durable: SOURCE_DURABLE_PATH_AIR2A, durable_sha256: fileShaAIR1(root, SOURCE_DURABLE_PATH_AIR2A), p1_fixture: SOURCE_P1_FIXTURE_PATH_AIR2A, preregistration: SOURCE_PREREG_PATH_AIR2A },
    adapter: { id: COMPUTE_ADAPTER_ID_AIR1, version: COMPUTE_ADAPTER_VERSION_AIR1, permissions: COMPUTE_PERMISSIONS_AIR1, memory_budget_bytes: COMPUTE_MEMORY_BUDGET_BYTES_AIR1, bound_ns: COMPUTE_BOUND_NS_AIR1 },
    constants: { N_MIN: N_MIN_AIR1, ELIM_MIN_N: ELIM_MIN_N_AIR1, Z: Z_AIR1, SD_FLOOR_FRAC: SD_FLOOR_FRAC_AIR1, MIN_RELATIVE_MARGIN: MIN_RELATIVE_MARGIN_AIR2A },
    primary_metric: "J (cost per verified outcome, Environment B price proxy) — lower is better; throughput and the core-seconds energy proxy are secondary, no verdict",
    arms: { B: ARMS_B_AIR2A, A: ARMS_A_AIR2A, development_B: DEV_ARMS_B_AIR2A }, fixed_strategies: FIXED_STRATEGIES_AIR2A,
    development: { specs: DEV_SPECS_AIR2A, rounds: run.devRounds, warmup_rounds: WARMUP_ROUNDS_AIR2A, seeds_sha256: sha256Text(JSON.stringify(run.dev)), first_seed: run.dev[0], last_seed: run.dev[run.dev.length - 1], seed_count: run.dev.length },
    held_out: { specs: HELDOUT_SPECS_AIR2A, unseen: HELDOUT_SPECS_AIR2A.filter((s) => isUnseenSpecAIR2A(s.id)).map((s) => s.id), rounds: run.heldRounds, warmup_rounds: WARMUP_ROUNDS_AIR2A, seeds_sha256: sha256Text(JSON.stringify(run.held)), first_seed: run.held[0], last_seed: run.held[run.held.length - 1], seed_count: run.held.length, same_instances_in_both_environments: true },
    cell_membership: cellMembershipAIR2A(),
    order_seed: run.orderSeed, bootstrap: { seeds: BOOTSTRAP_SEEDS_AIR2A, resamples: BOOTSTRAP_RESAMPLES_AIR2A },
    probe: { spec: PROBE_SPEC_AIR2A, seeds: PROBE_SEEDS_AIR2A },
    rules: RULES_AIR2A,
    scope: SCOPE_AIR2A,
    smoke_disclosure: SMOKE_DISCLOSURE_AIR2A,
    sealed_files: codeHashesAIR2A(root),
    immutable_references: referencePinsAIR2A(root),
    commit_order: "seal (AIR-2A) -> P1 (Environment B: import, development, freeze; committed) -> P2-B (Environment B held-out, journal, probes) + P2-A (Environment A held-out, same instances) + P3 (reproduce) + evaluation (committed) -> page, checks, notes -> guard edits.",
  };
}
