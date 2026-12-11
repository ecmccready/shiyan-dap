/**
 * TRC-1 + ACVR-2 Amendment E preregistration core: every field is recomputed from the code (and #116's merge commit) by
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
import { pinnedFilesD, sealedFilesD } from "@/lib/capability/engine/trc1d/prereg-d";
import { NEW_GATES_D, SHORTFALL_TABLE_D } from "@/lib/capability/engine/trc1d/protocol-d";
import { TAKEN_NUMBERS_E } from "./taken-e";
import { REFINE_LENGTH_RIDGE_E, REFINE_MEDIAN_SHRINKAGE_E } from "./workspace/oversight-e";
import { FULL_COLLECTION_HEAP_FACTOR_E, FULL_COLLECTION_HEAP_SLACK_E, SWEEP_REPEATS_E } from "@/workbench/execution-e/executor-e";
import {
  BASE_COMMIT_E, DEV_STREAMS_E, DIRECTORY_MAPPING_E, DISTINCTIONS_E, E3_RULE, E_NAME, ENTERPRISE_RULE_E, EVIDENCE_BOUNDARY_E, EXPECTED_PASS_E, FRAME_E, MECHANISM_RULE_E, NEW_GATES_E, PRIOR_PREREG_HASH_113_E, PRIOR_PREREG_HASH_114_E, PRIOR_PREREG_HASH_115_E,
  PRIOR_PREREG_HASH_116, PRIOR_RESULTS_E, S1_HELD_STREAMS_E, S1_UNSEEN_STREAMS_E, S2_HELD_STREAMS_E, S2_UNSEEN_STREAMS_E, S3_HELD_STREAMS_E, S3_UNSEEN_STREAMS_E, SEED_RULE_E, SHORTFALL_ANALYSIS_E, SHORTFALL_ROWS_E, SPLIT_RULE_E, THRESHOLDS_E, VERDICT_RULE_E, suiteE,
} from "./protocol-e";

const SEALED_DIRS_E = ["src/lib/capability/engine/trc1e", "src/workbench/execution-e", "scripts/trc1e"];
export function sealedFilesE(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_E.forEach(walk);
  return out;
}
/** #116's sealed fixtures and journals (frozen history). */
export const PINNED_FIXTURES_E = [
  "fixtures/capability/trc1-acvr2d/prereg.json", "fixtures/capability/trc1-acvr2d/p1.json", "fixtures/capability/trc1-acvr2d/result.json",
  "fixtures/capability/trc1-acvr2d/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2d/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2d/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2d/policy-journal-final.jsonl",
];
/** Files Amendment E imports read-only and pins byte-identical to #116's merge commit: every #116 sealed and pinned file, #116's prereg module, and #116's fixtures. */
export function pinnedFilesE(root: string): string[] {
  return [...new Set([...sealedFilesD(root), ...pinnedFilesD(root), "src/lib/capability/engine/trc1d/prereg-d.ts", ...PINNED_FIXTURES_E])].sort();
}
export const CARRIED_GATES_RULE_E =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (evaluateACVR2) through #114's evaluateB, #115's evaluateC and #116's evaluateD, all imported read-only and pinned byte-identical; N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C) and DP1 (Amendment D, reported only) are carried the same way with their sealed texts.";

export function preregistrationCoreE(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_E}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: E_NAME, frame: FRAME_E, baseCommit: BASE_COMMIT_E, priorPreregistrationHash113: PRIOR_PREREG_HASH_113_E, priorPreregistrationHash114: PRIOR_PREREG_HASH_114_E, priorPreregistrationHash115: PRIOR_PREREG_HASH_115_E, priorPreregistrationHash116: PRIOR_PREREG_HASH_116, priorResults: PRIOR_RESULTS_E, shortfallAnalysis: SHORTFALL_ANALYSIS_E,
    shortfallClosureTable: [...SHORTFALL_TABLE_D, ...SHORTFALL_ROWS_E], mechanisms: MECHANISM_RULE_E, refinementRule: E3_RULE, expectedPassProbabilities: EXPECTED_PASS_E, enterpriseTrack: ENTERPRISE_RULE_E, enterpriseJournals: ENTERPRISE_JOURNALS_C,
    calibrationReps: CALIBRATION_REPS_B, tauBaggingResamples: TAU_BAGGING_RESAMPLES_C, refineMedianShrinkage: REFINE_MEDIAN_SHRINKAGE_E, refineLengthRidge: REFINE_LENGTH_RIDGE_E, fullCollectionHeapFactor: FULL_COLLECTION_HEAP_FACTOR_E, fullCollectionHeapSlackBytes: FULL_COLLECTION_HEAP_SLACK_E, sweepRepeats: SWEEP_REPEATS_E, bootstrapResamplesNewGates: RESAMPLES_C, enterpriseMargin: ENTERPRISE_MARGIN_C,
    carriedGatesRule: CARRIED_GATES_RULE_E, carriedGates: AMENDMENT_GATES_ACVR2, carriedGatesB: NEW_GATES_B, carriedGatesC: NEW_GATES_C, carriedGatesD: NEW_GATES_D, newGates: NEW_GATES_E, carriedGateReference: { create114: CREATE_114 }, distinctions: DISTINCTIONS_E,
    verdictRule: VERDICT_RULE_E, thresholds: THRESHOLDS_E,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_E,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_E, seedRule: SEED_RULE_E, evidenceBoundary: EVIDENCE_BOUNDARY_E,
    streams: { development: DEV_STREAMS_E, s1HeldOut: S1_HELD_STREAMS_E, s1Unseen: S1_UNSEEN_STREAMS_E, s2HeldOut: S2_HELD_STREAMS_E, s2Unseen: S2_UNSEEN_STREAMS_E, s3HeldOutPower: S3_HELD_STREAMS_E, s3UnseenPower: S3_UNSEEN_STREAMS_E },
    suite: suiteE("run"),
    takenNumbers: { count: TAKEN_NUMBERS_E.length, sha256: sha256Text(TAKEN_NUMBERS_E.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesE(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesE(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
