/**
 * TRC-1 + ACVR-2 Amendment D preregistration core: every field is recomputed from the code (and #115's merge commit) by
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
import { pinnedFilesC, sealedFilesC } from "@/lib/capability/engine/trc1c/prereg-c";
import { CREATE_114, ENTERPRISE_JOURNALS_C, NEW_GATES_C } from "@/lib/capability/engine/trc1c/protocol-c";
import { TAU_BAGGING_RESAMPLES_C } from "@/lib/capability/engine/trc1c/workspace/learn-policy-c";
import { ENTERPRISE_MARGIN_C, RESAMPLES_C } from "@/lib/capability/engine/trc1c/workspace/gates-c";
import { TAKEN_NUMBERS_D } from "./taken-d";
import { REFINE_SHRINKAGE_D } from "./workspace/oversight-d";
import {
  BASE_COMMIT_D, D3_RULE, D_NAME, DEV_STREAMS_D, DIRECTORY_MAPPING_D, DISTINCTIONS_D, ENTERPRISE_RULE_D, EVIDENCE_BOUNDARY_D, FRAME_D, MECHANISM_RULE_D, NEW_GATES_D, PRIOR_PREREG_HASH_113_D, PRIOR_PREREG_HASH_114_D, PRIOR_PREREG_HASH_115,
  PRIOR_RESULTS_D, S1_HELD_STREAMS_D, S1_UNSEEN_STREAMS_D, S2_HELD_STREAMS_D, S2_UNSEEN_STREAMS_D, S3_HELD_STREAMS_D, S3_UNSEEN_STREAMS_D, SEED_RULE_D, SHORTFALL_ANALYSIS_D, SHORTFALL_TABLE_D, SPLIT_RULE_D, THRESHOLDS_D, VERDICT_RULE_D, suiteD,
} from "./protocol-d";

const SEALED_DIRS_D = ["src/lib/capability/engine/trc1d", "src/workbench/execution-d", "scripts/trc1d"];
export function sealedFilesD(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_D.forEach(walk);
  return out;
}
/** #115's sealed fixtures and journals (frozen history), plus #114's and #113's sealed fixtures and the enterprise inputs. */
export const PINNED_FIXTURES_D = [
  "fixtures/capability/trc1-acvr2c/prereg.json", "fixtures/capability/trc1-acvr2c/p1.json", "fixtures/capability/trc1-acvr2c/result.json",
  "fixtures/capability/trc1-acvr2c/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2c/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2c/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2c/policy-journal-final.jsonl",
  "fixtures/capability/trc1-acvr2b/prereg.json", "fixtures/capability/trc1-acvr2b/p1.json", "fixtures/capability/trc1-acvr2b/result.json",
  "fixtures/capability/trc1-acvr2/prereg.json", "fixtures/capability/trc1-acvr2/result.json",
  ...ENTERPRISE_JOURNALS_C.run.map((j) => j.path), ...ENTERPRISE_JOURNALS_C.smoke.map((j) => j.path),
];
/** Files Amendment D imports read-only and pins byte-identical to #115's merge commit: every #115 sealed and pinned file, #115's prereg, and the fixtures above. */
export function pinnedFilesD(root: string): string[] {
  return [...new Set([...sealedFilesC(root), ...pinnedFilesC(root), "src/lib/capability/engine/trc1c/prereg-c.ts", ...PINNED_FIXTURES_D])].sort();
}
export const CARRIED_GATES_RULE_D =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (evaluateACVR2) through #114's evaluateB and #115's evaluateC, all imported read-only and pinned byte-identical; N1-N2 (Amendment B), NC1-NC5 and EW1-EW3 (Amendment C) are carried the same way with their sealed texts.";

export function preregistrationCoreD(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_D}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: D_NAME, frame: FRAME_D, baseCommit: BASE_COMMIT_D, priorPreregistrationHash113: PRIOR_PREREG_HASH_113_D, priorPreregistrationHash114: PRIOR_PREREG_HASH_114_D, priorPreregistrationHash115: PRIOR_PREREG_HASH_115, priorResults: PRIOR_RESULTS_D, shortfallAnalysis: SHORTFALL_ANALYSIS_D,
    shortfallClosureTable: SHORTFALL_TABLE_D, mechanisms: MECHANISM_RULE_D, refinementRule: D3_RULE, enterpriseTrack: ENTERPRISE_RULE_D, enterpriseJournals: ENTERPRISE_JOURNALS_C,
    calibrationReps: CALIBRATION_REPS_B, tauBaggingResamples: TAU_BAGGING_RESAMPLES_C, refineShrinkage: REFINE_SHRINKAGE_D, bootstrapResamplesNewGates: RESAMPLES_C, enterpriseMargin: ENTERPRISE_MARGIN_C,
    carriedGatesRule: CARRIED_GATES_RULE_D, carriedGates: AMENDMENT_GATES_ACVR2, carriedGatesB: NEW_GATES_B, carriedGatesC: NEW_GATES_C, newGates: NEW_GATES_D, carriedGateReference: { create114: CREATE_114 }, distinctions: DISTINCTIONS_D,
    verdictRule: VERDICT_RULE_D, thresholds: THRESHOLDS_D,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_D,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_D, seedRule: SEED_RULE_D, evidenceBoundary: EVIDENCE_BOUNDARY_D,
    streams: { development: DEV_STREAMS_D, s1HeldOut: S1_HELD_STREAMS_D, s1Unseen: S1_UNSEEN_STREAMS_D, s2HeldOut: S2_HELD_STREAMS_D, s2Unseen: S2_UNSEEN_STREAMS_D, s3HeldOutPower: S3_HELD_STREAMS_D, s3UnseenPower: S3_UNSEEN_STREAMS_D },
    suite: suiteD("run"),
    takenNumbers: { count: TAKEN_NUMBERS_D.length, sha256: sha256Text(TAKEN_NUMBERS_D.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesD(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesD(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
