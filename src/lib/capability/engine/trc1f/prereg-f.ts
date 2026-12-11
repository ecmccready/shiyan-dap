/**
 * TRC-1 + ACVR-2 Amendment F preregistration core: every field is recomputed from the code (and #117's merge commit) by
 * the seal, the launcher and the check; the sealed preregistration must equal it field for field.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "@/lib/capability/engine/hash";
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1 } from "@/engine/trc1";
import { UNCHANGED_FROM_TRC1 } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { AMENDMENT_GATES_ACVR2, W1_RULE_ACVR2, W2_RULE_ACVR2, W3_RULE_ACVR2, W5_RULE_ACVR2 } from "@/engine/acvr2/protocol-acvr2";
import { COST_RULE_ACVR2 } from "@/engine/acvr2/prereg-acvr2";
import { PHASE_PLAN_ACVR2 } from "@/workspace/orchestration/plan";
import { NEW_GATES_B } from "@/lib/capability/engine/trc1b/protocol-b";
import { CALIBRATION_REPS_B } from "@/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { CREATE_114, ENTERPRISE_JOURNALS_C, NEW_GATES_C } from "@/lib/capability/engine/trc1c/protocol-c";
import { TAU_BAGGING_RESAMPLES_C } from "@/lib/capability/engine/trc1c/workspace/learn-policy-c";
import { ENTERPRISE_MARGIN_C, RESAMPLES_C } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { NEW_GATES_D, SHORTFALL_TABLE_D } from "@/lib/capability/engine/trc1d/protocol-d";
import { pinnedFilesE, sealedFilesE } from "@/lib/capability/engine/trc1e/prereg-e";
import { E3_RULE, NEW_GATES_E, SHORTFALL_ROWS_E } from "@/lib/capability/engine/trc1e/protocol-e";
import { FULL_COLLECTION_HEAP_FACTOR_E, FULL_COLLECTION_HEAP_SLACK_E, SWEEP_REPEATS_E } from "@/workbench/execution-e/executor-e";
import { REFINE_LENGTH_RIDGE_F, REFINE_MEDIAN_SHRINKAGE_F } from "./workspace/oversight-f";
import { REMEASURE_BOUNDARY_REGRET_F, REMEASURE_SPIKE_FACTOR_F } from "./workspace/learn-policy-f";
import { TAKEN_NUMBERS_F } from "./taken-f";
import {
  BASE_COMMIT_F, DEV_STREAMS_F, DIRECTORY_MAPPING_F, DISTINCTIONS_F, E3_FROZEN_RULE_F, F2_RULE, F_NAME, ENTERPRISE_RULE_F, EVIDENCE_BOUNDARY_F, EXPECTED_PASS_F, FRAME_F, MECHANISM_RULE_F, NEW_GATES_F, PRIOR_PREREG_HASH_113_F, PRIOR_PREREG_HASH_114_F, PRIOR_PREREG_HASH_115_F,
  PRIOR_PREREG_HASH_116_F, PRIOR_PREREG_HASH_117, PRIOR_RESULTS_F, REPLICATION_RULE_F, R_HELD_STREAMS_F, R_UNSEEN_STREAMS_F, S1_HELD_STREAMS_F, S1_UNSEEN_STREAMS_F, S2_HELD_STREAMS_F, S2_UNSEEN_STREAMS_F, S3_HELD_STREAMS_F, S3_UNSEEN_STREAMS_F, SEED_RULE_F, SHORTFALL_ANALYSIS_F, SHORTFALL_ROWS_F, SPLIT_RULE_F, THRESHOLDS_F, VERDICT_RULE_F, suiteF,
} from "./protocol-f";

const SEALED_DIRS_F = ["src/lib/capability/engine/trc1f", "src/workbench/execution-f", "scripts/trc1f"];
export function sealedFilesF(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_F.forEach(walk);
  return out;
}
/** #117's sealed fixtures and journals (frozen history). */
export const PINNED_FIXTURES_F = [
  "fixtures/capability/trc1-acvr2e/prereg.json", "fixtures/capability/trc1-acvr2e/p1.json", "fixtures/capability/trc1-acvr2e/result.json",
  "fixtures/capability/trc1-acvr2e/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2e/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2e/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2e/policy-journal-final.jsonl",
];
/** Files Amendment F imports read-only and pins byte-identical to #117's merge commit: every #117 sealed and pinned file, #117's prereg module, and #117's fixtures. */
export function pinnedFilesF(root: string): string[] {
  return [...new Set([...sealedFilesE(root), ...pinnedFilesE(root), "src/lib/capability/engine/trc1e/prereg-e.ts", ...PINNED_FIXTURES_F])].sort();
}
export const CARRIED_GATES_RULE_F =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (evaluateACVR2) through #114's evaluateB, #115's evaluateC, #116's evaluateD and #117's evaluateE, all imported read-only and pinned byte-identical; N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C), DP1 (Amendment D, reported) and EP1 and EP2 (Amendment E, reported) are carried the same way with their sealed texts.";

export function preregistrationCoreF(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_F}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: F_NAME, frame: FRAME_F, baseCommit: BASE_COMMIT_F, priorPreregistrationHash113: PRIOR_PREREG_HASH_113_F, priorPreregistrationHash114: PRIOR_PREREG_HASH_114_F, priorPreregistrationHash115: PRIOR_PREREG_HASH_115_F, priorPreregistrationHash116: PRIOR_PREREG_HASH_116_F, priorPreregistrationHash117: PRIOR_PREREG_HASH_117,
    priorResults: PRIOR_RESULTS_F, shortfallAnalysis: SHORTFALL_ANALYSIS_F,
    shortfallClosureTable: [...SHORTFALL_TABLE_D, ...SHORTFALL_ROWS_E, ...SHORTFALL_ROWS_F], mechanisms: MECHANISM_RULE_F, remeasurementRule: F2_RULE, refinementRule: E3_FROZEN_RULE_F, refinementRuleAsSealedIn117: E3_RULE, replicationRule: REPLICATION_RULE_F, expectedPassProbabilities: EXPECTED_PASS_F, enterpriseTrack: ENTERPRISE_RULE_F, enterpriseJournals: ENTERPRISE_JOURNALS_C,
    calibrationReps: CALIBRATION_REPS_B, tauBaggingResamples: TAU_BAGGING_RESAMPLES_C, refineMedianShrinkage: REFINE_MEDIAN_SHRINKAGE_F, refineLengthRidge: REFINE_LENGTH_RIDGE_F, fullCollectionHeapFactor: FULL_COLLECTION_HEAP_FACTOR_E, fullCollectionHeapSlackBytes: FULL_COLLECTION_HEAP_SLACK_E, referenceSweepRepeats: SWEEP_REPEATS_E,
    remeasureSpikeFactor: REMEASURE_SPIKE_FACTOR_F, remeasureBoundaryRegret: REMEASURE_BOUNDARY_REGRET_F, bootstrapResamplesNewGates: RESAMPLES_C, enterpriseMargin: ENTERPRISE_MARGIN_C,
    carriedGatesRule: CARRIED_GATES_RULE_F, carriedGates: AMENDMENT_GATES_ACVR2, carriedGatesB: NEW_GATES_B, carriedGatesC: NEW_GATES_C, carriedGatesD: NEW_GATES_D, carriedGatesE: NEW_GATES_E, newGates: NEW_GATES_F, carriedGateReference: { create114: CREATE_114 }, distinctions: DISTINCTIONS_F,
    verdictRule: VERDICT_RULE_F, thresholds: THRESHOLDS_F,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_F,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_F, seedRule: SEED_RULE_F, evidenceBoundary: EVIDENCE_BOUNDARY_F,
    streams: { development: DEV_STREAMS_F, s1HeldOut: S1_HELD_STREAMS_F, s1Unseen: S1_UNSEEN_STREAMS_F, s2HeldOut: S2_HELD_STREAMS_F, s2Unseen: S2_UNSEEN_STREAMS_F, s3HeldOutPower: S3_HELD_STREAMS_F, s3UnseenPower: S3_UNSEEN_STREAMS_F, rHeldOutReplication: R_HELD_STREAMS_F, rUnseenReplication: R_UNSEEN_STREAMS_F },
    suite: suiteF("run"),
    takenNumbers: { count: TAKEN_NUMBERS_F.length, sha256: sha256Text(TAKEN_NUMBERS_F.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesF(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesF(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
