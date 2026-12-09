/**
 * AR-6.1a Addendum 1: the declared content of the sealed addendum (fixtures/capability/ar-6.1a-addendum-1.json). It
 * references the original Amendment A preregistration (unchanged) and redoes P0 -> P1 -> P2 on the current machine with
 * fresh 3220 seeds. No sealed file is edited: the redo calls the sealed demo-ar61a.ts / depth-chooser-ar61a.ts /
 * suite-ar61a.ts code unchanged, through a new launcher (scripts/agent-runtime-ar61a-r1.ts) that differs from the sealed
 * launcher only in its seeds, artifact paths, run-data directory and the preregistration hash it hands the children (the
 * addendum hash, which binds the original hash).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "../hash";
import { machineFingerprintAR6 } from "./durable-ar6";
import { AR61A_CALIBRATION_PATH, AR61A_DURABLE_SNAPSHOT_PATHS, AR61A_P1_PATH, AR61A_PREREG_PATH, REUSED_FILES_AR61A, SEALED_FILES_AR61A } from "./demo-ar61a";
import { LEVEL4_IMPORTED_AR6 } from "./demo-ar6";
import {
  BOOTSTRAP_SEEDS_AR61A_R1, CALIBRATION_JOBS_AR61A_R1, CALIBRATION_SEEDS_AR61A_R1, CALIBRATION_SEED_BASE_AR61A_R1, CALIBRATION_SEED_STEP_AR61A_R1, DEV_SEEDS_AR61A_R1, DEV_SEED_BASE_AR61A_R1,
  EVAL_SEEDS_AR61A_R1, EVAL_SEED_BASE_AR61A_R1, ORDER_SEED_AR61A_R1, SEED_PREFIX_AR61A_R1, TAKEN_NUMBERS_AR61A_R1, TASK_SEED_STEP_AR61A_R1,
} from "./suite-ar61a-r1";

export const AR61A_ORIGINAL_PREREG_HASH = "33b781b137e8f01831af30aa38b5ddf30fb4e6067d49ab677807d0a24530e70c";
export const AR61A_SUPERSEDED_CALIBRATION_COMMIT = "7bfb453b886a56aec35f8da5be7875d2d6547a65";
export const AR61A_SUPERSEDED_P1_COMMIT = "1aa7b14f8b3e69d6bb3bb856cc5f2fee9abe1b65";
export const AR61A_R1_ADDENDUM_PATH = "fixtures/capability/ar-6.1a-addendum-1.json";
export const AR61A_R1_CALIBRATION_PATH = "fixtures/capability/ar-6.1a-r1-calibration.json";
export const AR61A_R1_P1_PATH = "fixtures/capability/ar-6.1a-r1-p1.json";
export const AR61A_R1_DURABLE_SNAPSHOT_PATHS = {
  "memory-only": "fixtures/capability/ar-6.1a-r1-durable-memory-only.json",
  current: "fixtures/capability/ar-6.1a-r1-durable-current.json",
  adaptive: "fixtures/capability/ar-6.1a-r1-durable-adaptive.json",
} as const;
export const AR61A_R1_FIXTURE_PATH = "fixtures/capability/ar-6.1a.json";
export const AR61A_R1_DIR = "/workspace/ar61a-r1-run-data";
export const NEW_FILES_AR61A_R1 = [
  "src/lib/capability/engine/agent-runtime/suite-ar61a-r1.ts",
  "src/lib/capability/engine/agent-runtime/addendum-ar61a-r1.ts",
  "scripts/agent-runtime-ar61a-r1.ts",
] as const;

export const REASON_AR61A_R1 =
  "The first-run P2 (attempt 1) was killed at E2 round 78 of 88 by a box VM restart at about 15:27 PT on 2026-12-08. The restart was also a box update: Node changed from v24.22.1 to v24.22.3 and the kernel from 6.18.66 to 6.18.67 (cpu model, logical cores, machine-id and hostname unchanged; RAM total reported differently). The sealed durable loader binds every durable file to the machine fingerprint (cpu, cores, RAM, OS/kernel, Node, V8, machine-id, hostname), so the P1 snapshots written under the old fingerprint were refused on load (attempt 2, 15:44 PT, killed during the fallback recalibration before any trial). The loader worked as designed. The user chose to redo P0 -> P1 -> P2 on the current machine with fresh seeds under this sealed addendum.";
export const UNCHANGED_AR61A_R1 =
  "Unchanged (the sealed Amendment A preregistration 33b781b1... and its sealed code): the five conditions, the adaptive chooser code (depth-chooser-ar61a.ts) and its N_EXPLORE / SD floor / unseen-cell confidence, the frozen-evaluation rule, the oracle rule, the cost rule (every cost counted), the calibration criterion (Brier, ECE <= 0.10 over 10 bins, high-confidence (>= 0.8) wrong rate <= 0.10), the shallow / deep rule (stay-shallow and go-deeper recall >= 0.7, balance <= 0.2, deeper bias <= 0.2; an always- or mostly-deeper bias is NOT MET even if cheaper), the statistics rule (stratified paired bootstrap, 10000 resamples), the success and verdict rules, the probes, the noise rule (mean <= 1.0 and max <= 2.0 foreign cores over every measured round of both processes), the budgets and round counts (24 development rounds, 88 E1 + 88 E2 evaluation rounds, 1 warmup per process), the task sizes and the development / evaluation split, the AR-6.1 anchors, the A1/A2/A3 mapping and every boundary. Only the input seeds (development, evaluation, calibration, order and bootstrap) are fresh.";
export const SUPERSEDED_AR61A_R1 =
  "The first-run P0 (calibration commit 7bfb453b, fixtures/capability/ar-6.1a-calibration.json) and P1 (commit 1aa7b14f, fixtures/capability/ar-6.1a-p1.json and the three ar-6.1a-durable-*.json snapshots) stay in history and in the tree, byte-identical, marked SUPERSEDED. They are not used for the verdict. Their outcomes were seen only as log lines while P1 ran (rounds, foreign load, record counts, the frozen policy's cell count and sha256); nothing in this addendum depends on them except the seed prefix choice, which avoids their blocks.";
export const RETRY_RULE_AR61A_R1 =
  "The sealed preregistration had no retry rule. This single redo is user-approved (2026-12-08 15:53 PT). If this redo is also interrupted, it stops and is reported; no further retry without the user.";
export const ATTEMPTS_AR61A_R1 = [
  { id: "attempt 1", started: "2026-12-08 15:09:17 PT", pids: { parent: 838660, child: 838757 }, outcome: "killed at E2 round 78 of 88 by the box VM restart (~15:27 PT); no raw output, probes or fixture written", seen: "per-round log lines only: round / segment / index, preparation seconds, trial wall seconds, foreign cores (0.16-0.69), persisted record counts (current / memory-only) and 'adaptive frozen true'; no costs, picks, outcomes, gaps or verdict" },
  { id: "attempt 2", started: "2026-12-08 15:44:42 PT", outcome: "the sealed loader refused the P1 snapshots (another machine fingerprint); the process began the charged fallback recalibration and was killed by me before any trial; no raw output written", seen: "two log lines (spawn; 'memory-only: durable calibration not accepted: recalibrates (charged)')" },
] as const;
export const SMOKE_AR61A_R1 =
  "One smoke chain of the new launcher (--smoke) ran BEFORE the addendum was sealed, on the sealed AR-6.1a smoke suite (AR-5 smoke sizes, 3219 smoke seeds, SMOKE_ORDER_SEED 32199907; never evaluation seeds) under /workspace/ar61a-r1-run-data/smoke, to exercise the copied launcher end to end. It is mechanics only and not a result.";

export function codeHashesAR61A_R1(root: string): Record<string, string> {
  return Object.fromEntries([...NEW_FILES_AR61A_R1, ...SEALED_FILES_AR61A, ...REUSED_FILES_AR61A, ...LEVEL4_IMPORTED_AR6].map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function addendumCoreAR61A_R1(root: string) {
  const originalText = readFileSync(join(root, AR61A_PREREG_PATH), "utf8");
  const original = JSON.parse(originalText) as { preregistrationHash: string };
  if (original.preregistrationHash !== AR61A_ORIGINAL_PREREG_HASH) throw new Error("the original AR-6.1a preregistration hash changed");
  const firstCal = JSON.parse(readFileSync(join(root, AR61A_CALIBRATION_PATH), "utf8")) as { inventory: { fingerprint: { sha256: string; fields: Record<string, unknown> } } };
  const evalSet = new Set(EVAL_SEEDS_AR61A_R1);
  const all = [...EVAL_SEEDS_AR61A_R1, ...DEV_SEEDS_AR61A_R1, ...CALIBRATION_SEEDS_AR61A_R1, ORDER_SEED_AR61A_R1, ...Object.values(BOOTSTRAP_SEEDS_AR61A_R1)];
  if (new Set(all).size !== all.length || DEV_SEEDS_AR61A_R1.some((s) => evalSet.has(s))) throw new Error("addendum seed sets overlap");
  return {
    milestone: "AR-6.1a", artifact: "Addendum 1 to the AR-6.1 Amendment A preregistration: redo P0 -> P1 -> P2 on the current machine with fresh 3220 seeds",
    original_preregistration: { path: AR61A_PREREG_PATH, preregistrationHash: original.preregistrationHash, file_sha256: sha256Text(originalText), unchanged: true },
    reason: REASON_AR61A_R1,
    machine: { first_run_fingerprint: firstCal.inventory.fingerprint, current_fingerprint: machineFingerprintAR6() },
    unchanged: UNCHANGED_AR61A_R1,
    superseded: { rule: SUPERSEDED_AR61A_R1, calibration_commit: AR61A_SUPERSEDED_CALIBRATION_COMMIT, p1_commit: AR61A_SUPERSEDED_P1_COMMIT, files: [AR61A_CALIBRATION_PATH, AR61A_P1_PATH, ...Object.values(AR61A_DURABLE_SNAPSHOT_PATHS)] },
    retry_rule: RETRY_RULE_AR61A_R1, attempts: ATTEMPTS_AR61A_R1, pre_seal_smoke: SMOKE_AR61A_R1,
    seeds: {
      prefix: SEED_PREFIX_AR61A_R1, avoided_prefixes: "1406, 1506, 1853, 2207, 2311, 2419, 3107-3109, 3204-3207, 3208-3211 (AR-6), 3212-3215 (AR-6.1, incl. 3213), 3216-3219 (AR-6.1a first run, incl. 3218)",
      eval_base: EVAL_SEED_BASE_AR61A_R1, dev_base: DEV_SEED_BASE_AR61A_R1, task_step: TASK_SEED_STEP_AR61A_R1, calibration_base: CALIBRATION_SEED_BASE_AR61A_R1, calibration_step: CALIBRATION_SEED_STEP_AR61A_R1,
      rule: "evaluation = odd, development = even (disjoint by parity); sequence = base + step x i skipping every taken number; two seeds per job per task-set index (the sealed jobsFor layout)",
      eval: EVAL_SEEDS_AR61A_R1, dev: DEV_SEEDS_AR61A_R1, calibration: CALIBRATION_SEEDS_AR61A_R1, calibration_jobs: CALIBRATION_JOBS_AR61A_R1.map((j) => ({ id: j.id, seeds: j.seeds })), order_seed: ORDER_SEED_AR61A_R1, bootstrap: BOOTSTRAP_SEEDS_AR61A_R1,
      taken: TAKEN_NUMBERS_AR61A_R1,
    },
    paths: { addendum: AR61A_R1_ADDENDUM_PATH, calibration: AR61A_R1_CALIBRATION_PATH, p1: AR61A_R1_P1_PATH, snapshots: AR61A_R1_DURABLE_SNAPSHOT_PATHS, fixture: AR61A_R1_FIXTURE_PATH, run_data: AR61A_R1_DIR },
    preregistration_hash_for_the_redo: "the children and every durable file carry THIS addendum's hash (which binds the original preregistration hash); a file of the first run or of another preregistration is refused",
    interruption_rule: "If this redo is interrupted, stop and report; no further retry without the user.",
    commit_order: "addendum commit (this file, the new launcher and seed module) -> r1 calibration commit (ar-6.1a-r1-calibration.json; P0) -> r1 P1 commit (ar-6.1a-r1-p1.json + three ar-6.1a-r1-durable-*.json) -> run commit (ar-6.1a.json; P2 + evaluation) -> page / checks commit",
    runtime: { code_sha256: codeHashesAR61A_R1(root) },
    results_of_the_redo_forbidden_in_this_file: true,
  };
}
