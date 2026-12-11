/**
 * TRC-1 + ACVR-2 Amendment B preregistration core: every field is recomputed from the code (and #113's head commit) by
 * the seal, the launcher and the check; the sealed preregistration must equal it field for field.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "@/lib/capability/engine/hash";
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1 } from "@/engine/trc1";
import { PINNED_TRC1_FILES_TRC1A } from "@/lib/capability/engine/trc1a/prereg-trc1a";
import { UNCHANGED_FROM_TRC1 } from "@/lib/capability/engine/trc1a/protocol-trc1a";
import { AMENDMENT_GATES_ACVR2, W1_RULE_ACVR2, W2_RULE_ACVR2, W3_RULE_ACVR2, W5_RULE_ACVR2 } from "@/engine/acvr2/protocol-acvr2";
import { COST_RULE_ACVR2, sealedFilesACVR2 } from "@/engine/acvr2/prereg-acvr2";
import { PHASE_PLAN_ACVR2 } from "@/workspace/orchestration/plan";
import { TAKEN_NUMBERS_B } from "./taken-b";
import { CALIBRATION_REPS_B } from "./workspace/learn-policy-b";
import {
  BASE_COMMIT_B, B_NAME, DEV_STREAMS_B, DIRECTORY_MAPPING_B, EVIDENCE_BOUNDARY_B, LOAD_PER_RECORD_113, MECHANISM_RULE_B, NEW_GATES_B, PRIOR_PREREG_HASH_113, PRIOR_RESULTS_B,
  S1_HELD_STREAMS_B, S1_UNSEEN_STREAMS_B, S2_HELD_STREAMS_B, S2_UNSEEN_STREAMS_B, SEED_RULE_B, SHORTFALL_ANALYSIS_B, SPLIT_RULE_B, THRESHOLDS_B, VERDICT_RULE_B, suiteB,
} from "./protocol-b";

const SEALED_DIRS_B = ["src/lib/capability/engine/trc1b", "src/workbench/execution-b", "scripts/trc1b"];
export function sealedFilesB(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_B.forEach(walk);
  return out;
}
/** Files Amendment B imports read-only and pins byte-identical to #113's head: every #113 sealed file, #113's evaluator inputs, and TRC-1's pinned files. */
export function pinnedFilesB(root: string): string[] {
  return [...new Set([...sealedFilesACVR2(root), "src/engine/acvr2/prereg-acvr2.ts", ...PINNED_TRC1_FILES_TRC1A])].sort();
}
export const CARRIED_GATES_RULE_B =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (src/workspace/oversight/gates-acvr2.ts, evaluateACVR2), imported read-only and pinned byte-identical.";

export function preregistrationCoreB(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_B}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: B_NAME, baseCommit: BASE_COMMIT_B, priorPreregistrationHash113: PRIOR_PREREG_HASH_113, priorResults: PRIOR_RESULTS_B, shortfallAnalysis: SHORTFALL_ANALYSIS_B,
    mechanisms: MECHANISM_RULE_B, calibrationReps: CALIBRATION_REPS_B, carriedGatesRule: CARRIED_GATES_RULE_B, carriedGates: AMENDMENT_GATES_ACVR2, newGates: NEW_GATES_B, newGateReference: LOAD_PER_RECORD_113,
    verdictRule: VERDICT_RULE_B, thresholds: THRESHOLDS_B,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_B,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_B, seedRule: SEED_RULE_B, evidenceBoundary: EVIDENCE_BOUNDARY_B,
    streams: { development: DEV_STREAMS_B, s1HeldOut: S1_HELD_STREAMS_B, s1Unseen: S1_UNSEEN_STREAMS_B, s2HeldOut: S2_HELD_STREAMS_B, s2Unseen: S2_UNSEEN_STREAMS_B },
    suite: suiteB("run"),
    takenNumbers: { count: TAKEN_NUMBERS_B.length, sha256: sha256Text(TAKEN_NUMBERS_B.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesB(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesB(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
