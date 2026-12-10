/**
 * TRC-1 + ACVR-2 preregistration core: every field is recomputed from the code (and TRC-1's head commit) by the seal,
 * the launcher and the check; the sealed preregistration must equal it field for field.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "@/lib/capability/engine/hash";
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1 } from "@/engine/trc1";
import { BASE_COMMIT_TRC1A, ORIGINAL_PREREG_HASH_TRC1A, PINNED_TRC1_FILES_TRC1A } from "@/lib/capability/engine/trc1a/prereg-trc1a";
import { DEV_STREAMS_TRC1A, HELD_STREAMS_TRC1A, MECHANISM_RULE_TRC1A, ORIGINAL_RESULT_TRC1A, SHORTFALL_ANALYSIS_TRC1A, UNCHANGED_FROM_TRC1, UNSEEN_STREAMS_TRC1A } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { TAKEN_NUMBERS_TRC1A } from "@/lib/capability/engine/trc1a/taken-trc1a";
import {
  ACVR2_NAME, AMENDMENT_GATES_ACVR2, AMENDMENT_VERDICT_RULE_ACVR2, DIRECTORY_MAPPING_ACVR2, EVIDENCE_BOUNDARY_ACVR2, HELD_S2_STREAMS_ACVR2, THRESHOLDS_ACVR2, UNSEEN_S2_STREAMS_ACVR2,
  W1_RULE_ACVR2, W2_RULE_ACVR2, W3_RULE_ACVR2, W5_RULE_ACVR2, suiteACVR2,
} from "./protocol-acvr2";
import { PHASE_PLAN_ACVR2 } from "@/workspace/orchestration/plan";

export const STEER_ACVR2 =
  "Owner steer (2026-12-10 15:33 PST, before any seal): expand Amendment A with W1 learning-cost architecture (amortization only over measured reuse; measured break-even), W2 ACVR-2 decision engine, W3 persistent memory, W4 new amendment gates A1..An plus G1-G9 re-evaluated, W5 Workspace / Workbench separation, P7 run recipe. The detached smoke waiter for the earlier draft was stopped before it ran (smoke-1 never ran). M1 / M2 commits 9baa1895, f8262ce1, 622fbd19 stay.";
export const COST_RULE_ACVR2 =
  "Primary cost metric (TRC-1's, unchanged): measured wall-clock of everything an arm does on a workload, priced at the environment backend's single-thread price (Environment A 1 + 1/8, Environment B 1 + 1/4 per second); C = priced cost / correct outcomes. The primary's measured cost per workload includes the Workspace's per-workload policy serving and oversight (coordination). Learning (P1 CREATE entries) is charged once, in full; LOAD entries (both journals at each process start in P2a, P2b, P4) and any REFRESH / INVALIDATE are charged at the workload where they occur. Original-style secondary: TRC-1's evaluateTRC1 on S1 with the whole learning charge on S1. No energy measured; power needs a real board.";
export const SPLIT_RULE_ACVR2 =
  "P1 (Environment A, whole machine, fresh process): cost-model calibration, development A / B, key passes and the induced sweep E″@d, tau and baseline, policy CREATE + APPROVE (policy journal), E″'s development retention pass (unit journal); committed. P2a (Environment B, taskset -c 0-3, fresh process): load + verify both journals, S1 positions 1-2. P2b (NEW process: restart 1): S1 positions 3+, then TRC-1's probes. P4 (NEW process: restart 2): S2 (44 workloads of new independent streams), then the policy-memory probes. P3 (Environment B, fresh process, no restart): S1 then S2 from the P1 journals alone; must reproduce every deterministic output and both final journal heads. Arms A, B, C, D, E″ (as E) and E″@0..L run on every measured workload in a seeded random order, once each.";
export const SEED_RULE_ACVR2 =
  "Seeds (declared): development 3246xxxx from 32460001; S1 held-out 3247xxxx from 32470001 and unseen 3248xxxx from 32480001 (TRC-1 Amendment A's); S2 held-out 3247xxxx from 32475001 and unseen 3248xxxx from 32485001; order / bootstrap / verification / probes / warm-up / calibration (from 32490601) / TDD 3249xxxx; pre-seal smoke 3250xxxx; design-time microbenchmarks 3251xxxx (not evidence); 3252 reserved. Every 3246-3252 number found as an 8-digit window in any revision up to TRC-1's head cc31ddc9 (1458 numbers) is skipped; no S2 seed repeats an S1 seed. Prefixes 1406, 1506, 1853, 2207, 2311, 2419, 3107-3109 and 3204-3245 are never used.";

const SEALED_DIRS_ACVR2 = ["src/engine", "src/workspace", "src/workbench/execution", "src/workbench/workloads", "src/workbench/results", "src/lib/capability/engine/trc1a", "scripts/experiments"];
export function sealedFilesACVR2(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_ACVR2.forEach(walk);
  return out;
}

export function preregistrationCoreACVR2(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_TRC1A}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: ACVR2_NAME, steer: STEER_ACVR2, baseCommit: BASE_COMMIT_TRC1A, originalPreregistrationHash: ORIGINAL_PREREG_HASH_TRC1A,
    originalResult: ORIGINAL_RESULT_TRC1A, shortfallAnalysis: SHORTFALL_ANALYSIS_TRC1A, mechanisms: MECHANISM_RULE_TRC1A,
    w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, amendmentGates: AMENDMENT_GATES_ACVR2, verdictRule: AMENDMENT_VERDICT_RULE_ACVR2, thresholds: THRESHOLDS_ACVR2,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (imported unchanged through src/engine/trc1), whole learning charge on S1, and reported as a secondary comparison.",
    unchangedFromTRC1: UNCHANGED_FROM_TRC1, phasePlan: PHASE_PLAN_ACVR2, directoryMapping: DIRECTORY_MAPPING_ACVR2,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    costRule: COST_RULE_ACVR2, splitRule: SPLIT_RULE_ACVR2, seedRule: SEED_RULE_ACVR2, evidenceBoundary: EVIDENCE_BOUNDARY_ACVR2,
    streams: { development: DEV_STREAMS_TRC1A, s1HeldOut: HELD_STREAMS_TRC1A, s1Unseen: UNSEEN_STREAMS_TRC1A, s2HeldOut: HELD_S2_STREAMS_ACVR2, s2Unseen: UNSEEN_S2_STREAMS_ACVR2 },
    suite: suiteACVR2("run"),
    takenNumbers: { count: TAKEN_NUMBERS_TRC1A.length, sha256: sha256Text(TAKEN_NUMBERS_TRC1A.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesACVR2(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(PINNED_TRC1_FILES_TRC1A.map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
