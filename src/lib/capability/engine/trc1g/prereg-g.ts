/**
 * TRC-1 + ACVR-2 Amendment G preregistration core: every field is recomputed from the code (and #118's merge commit) by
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
import { E3_RULE, NEW_GATES_E, SHORTFALL_ROWS_E } from "@/lib/capability/engine/trc1e/protocol-e";
import { FULL_COLLECTION_HEAP_FACTOR_E, FULL_COLLECTION_HEAP_SLACK_E, SWEEP_REPEATS_E } from "@/workbench/execution-e/executor-e";
import { pinnedFilesF, sealedFilesF } from "@/lib/capability/engine/trc1f/prereg-f";
import { E3_FROZEN_RULE_F, F2_RULE, NEW_GATES_F, SHORTFALL_ROWS_F, REPLICATION_RULE_F } from "@/lib/capability/engine/trc1f/protocol-f";
import { REFINE_LENGTH_RIDGE_G, REFINE_MEDIAN_SHRINKAGE_G, G4_MIN_ABS_LOG_FACTOR } from "./workspace/oversight-g";
import { REMEASURE_BOUNDARY_REGRET_G, REMEASURE_SPIKE_FACTOR_G, G3_RHO } from "./workspace/learn-policy-g";
import { G1_MIN_RESIDUAL } from "./engine-g";
import { TAKEN_NUMBERS_G } from "./taken-g";
import {
  BASE_COMMIT_G, DEV_STREAMS_G, DIRECTORY_MAPPING_G, DISTINCTIONS_G, ENTERPRISE_RULE_G, ENTERPRISE_UNSEEN_JOURNALS_G, EVIDENCE_BOUNDARY_G, EW4_RULE, EXPECTED_PASS_G, FRAME_G, G1_RULE, G2_RULE, G3_RULE, G4_RULE, G_NAME, MECHANISM_RULE_G, NEW_GATES_G,
  PRIOR_PREREG_HASH_113_G, PRIOR_PREREG_HASH_114_G, PRIOR_PREREG_HASH_115_G, PRIOR_PREREG_HASH_116_G, PRIOR_PREREG_HASH_117_G, PRIOR_PREREG_HASH_118, PRIOR_RESULTS_G, REPLICATION_RULE_G, R_HELD_STREAMS_G, R_UNSEEN_STREAMS_G,
  S1_HELD_STREAMS_G, S1_UNSEEN_STREAMS_G, S2_HELD_STREAMS_G, S2_UNSEEN_STREAMS_G, S3_HELD_STREAMS_G, S3_UNSEEN_STREAMS_G, SEED_RULE_G, SHORTFALL_ANALYSIS_G, SHORTFALL_ROWS_G, SPLIT_RULE_G, THRESHOLDS_G, VERDICT_RULE_G, suiteG,
} from "./protocol-g";

const SEALED_DIRS_G = ["src/lib/capability/engine/trc1g", "src/workbench/execution-g", "scripts/trc1g"];
export function sealedFilesG(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_G.forEach(walk);
  return out;
}
/** #118's sealed fixtures and journals (frozen history). */
export const PINNED_FIXTURES_G = [
  "fixtures/capability/trc1-acvr2f/prereg.json", "fixtures/capability/trc1-acvr2f/p1.json", "fixtures/capability/trc1-acvr2f/result.json",
  "fixtures/capability/trc1-acvr2f/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2f/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2f/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2f/policy-journal-final.jsonl",
];
/** Files Amendment G imports read-only and pins byte-identical to #118's merge commit: every #118 sealed and pinned file, #118's prereg module, #118's fixtures and EW4's unseen enterprise journals. */
export function pinnedFilesG(root: string): string[] {
  return [...new Set([...sealedFilesF(root), ...pinnedFilesF(root), "src/lib/capability/engine/trc1f/prereg-f.ts", ...PINNED_FIXTURES_G, ...ENTERPRISE_UNSEEN_JOURNALS_G.run.map((j) => j.path), ...ENTERPRISE_UNSEEN_JOURNALS_G.smoke.map((j) => j.path)])].sort();
}
export const CARRIED_GATES_RULE_G =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (evaluateACVR2) through #114's evaluateB, #115's evaluateC, #116's evaluateD, #117's evaluateE and #118's evaluateF, all imported read-only and pinned byte-identical; N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C), DP1 (Amendment D, reported), EP1 and EP2 (Amendment E, reported) and R3, R4, R6, R9, RNC2 (Amendment F, reported) are carried the same way with their sealed texts.";

export function preregistrationCoreG(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_G}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: G_NAME, frame: FRAME_G, baseCommit: BASE_COMMIT_G, priorPreregistrationHash113: PRIOR_PREREG_HASH_113_G, priorPreregistrationHash114: PRIOR_PREREG_HASH_114_G, priorPreregistrationHash115: PRIOR_PREREG_HASH_115_G, priorPreregistrationHash116: PRIOR_PREREG_HASH_116_G, priorPreregistrationHash117: PRIOR_PREREG_HASH_117_G, priorPreregistrationHash118: PRIOR_PREREG_HASH_118,
    priorResults: PRIOR_RESULTS_G, shortfallAnalysis: SHORTFALL_ANALYSIS_G,
    shortfallClosureTable: [...SHORTFALL_TABLE_D, ...SHORTFALL_ROWS_E, ...SHORTFALL_ROWS_F, ...SHORTFALL_ROWS_G], mechanisms: MECHANISM_RULE_G, g1Rule: G1_RULE, g2Rule: G2_RULE, g3Rule: G3_RULE, g4Rule: G4_RULE, ew4Rule: EW4_RULE,
    remeasurementRuleAsSealedIn118: F2_RULE, refinementRuleAsSealedIn117: E3_RULE, refinementRuleAsCarriedIn118: E3_FROZEN_RULE_F, replicationRule: REPLICATION_RULE_G, replicationRuleAsSealedIn118: REPLICATION_RULE_F, expectedPassProbabilities: EXPECTED_PASS_G,
    enterpriseTrack: ENTERPRISE_RULE_G, enterpriseJournals: ENTERPRISE_JOURNALS_C, enterpriseUnseenJournals: ENTERPRISE_UNSEEN_JOURNALS_G,
    calibrationReps: CALIBRATION_REPS_B, tauBaggingResamples: TAU_BAGGING_RESAMPLES_C, refineMedianShrinkage: REFINE_MEDIAN_SHRINKAGE_G, refineLengthRidge: REFINE_LENGTH_RIDGE_G, refineMinAbsLogFactor: G4_MIN_ABS_LOG_FACTOR, fullCollectionHeapFactor: FULL_COLLECTION_HEAP_FACTOR_E, fullCollectionHeapSlackBytes: FULL_COLLECTION_HEAP_SLACK_E, referenceSweepRepeats: SWEEP_REPEATS_E,
    remeasureSpikeFactor: REMEASURE_SPIKE_FACTOR_G, remeasureBoundaryRegret: REMEASURE_BOUNDARY_REGRET_G, voiRho: G3_RHO, residualCloseMin: G1_MIN_RESIDUAL, bootstrapResamplesNewGates: RESAMPLES_C, enterpriseMargin: ENTERPRISE_MARGIN_C,
    carriedGatesRule: CARRIED_GATES_RULE_G, carriedGates: AMENDMENT_GATES_ACVR2, carriedGatesB: NEW_GATES_B, carriedGatesC: NEW_GATES_C, carriedGatesD: NEW_GATES_D, carriedGatesE: NEW_GATES_E, carriedGatesF: NEW_GATES_F, newGates: NEW_GATES_G, carriedGateReference: { create114: CREATE_114 }, distinctions: DISTINCTIONS_G,
    verdictRule: VERDICT_RULE_G, thresholds: THRESHOLDS_G,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_G,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_G, seedRule: SEED_RULE_G, evidenceBoundary: EVIDENCE_BOUNDARY_G,
    streams: { development: DEV_STREAMS_G, s1HeldOut: S1_HELD_STREAMS_G, s1Unseen: S1_UNSEEN_STREAMS_G, s2HeldOut: S2_HELD_STREAMS_G, s2Unseen: S2_UNSEEN_STREAMS_G, s3HeldOutPower: S3_HELD_STREAMS_G, s3UnseenPower: S3_UNSEEN_STREAMS_G, rHeldOutReplication: R_HELD_STREAMS_G, rUnseenReplication: R_UNSEEN_STREAMS_G },
    suite: suiteG("run"),
    takenNumbers: { count: TAKEN_NUMBERS_G.length, sha256: sha256Text(TAKEN_NUMBERS_G.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesG(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesG(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
