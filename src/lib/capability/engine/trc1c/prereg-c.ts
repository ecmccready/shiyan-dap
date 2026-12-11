/**
 * TRC-1 + ACVR-2 Amendment C preregistration core: every field is recomputed from the code (and #114's head commit) by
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
import { pinnedFilesB, sealedFilesB } from "@/lib/capability/engine/trc1b/prereg-b";
import { NEW_GATES_B } from "@/lib/capability/engine/trc1b/protocol-b";
import { CALIBRATION_REPS_B } from "@/lib/capability/engine/trc1b/workspace/learn-policy-b";
import { TAKEN_NUMBERS_C } from "./taken-c";
import { TAU_BAGGING_RESAMPLES_C } from "./workspace/learn-policy-c";
import { REFINE_WINDOW_C } from "./workspace/oversight-c";
import { ENTERPRISE_MARGIN_C, RESAMPLES_C } from "./workspace/gates-c";
import {
  BASE_COMMIT_C, C3_RULE, C_NAME, CREATE_114, DEV_STREAMS_C, DIRECTORY_MAPPING_C, DISTINCTIONS_C, ENTERPRISE_RULE_C, EVIDENCE_BOUNDARY_C, FRAME_C, MECHANISM_RULE_C, NEW_GATES_C, PRIOR_PREREG_HASH_113_C, PRIOR_PREREG_HASH_114,
  PRIOR_RESULTS_C, S1_HELD_STREAMS_C, S1_UNSEEN_STREAMS_C, S2_HELD_STREAMS_C, S2_UNSEEN_STREAMS_C, SEED_RULE_C, SHORTFALL_ANALYSIS_C, SHORTFALL_TABLE_C, SPLIT_RULE_C, THRESHOLDS_C, VERDICT_RULE_C, ENTERPRISE_JOURNALS_C, suiteC,
} from "./protocol-c";

const SEALED_DIRS_C = ["src/lib/capability/engine/trc1c", "src/workbench/execution-c", "scripts/trc1c"];
export function sealedFilesC(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_C.forEach(walk);
  return out;
}
/** #114's sealed fixtures (frozen history) and the enterprise track's committed input journals. */
export const PINNED_FIXTURES_C = [
  "fixtures/capability/trc1-acvr2b/prereg.json", "fixtures/capability/trc1-acvr2b/p1.json", "fixtures/capability/trc1-acvr2b/result.json",
  "fixtures/capability/trc1-acvr2/prereg.json", "fixtures/capability/trc1-acvr2/result.json",
  ...ENTERPRISE_JOURNALS_C.run.map((j) => j.path), ...ENTERPRISE_JOURNALS_C.smoke.map((j) => j.path),
];
/** Files Amendment C imports read-only and pins byte-identical to #114's head: every #114 sealed and pinned file, #114's evaluator and prereg, and the fixtures above. */
export function pinnedFilesC(root: string): string[] {
  return [...new Set([...sealedFilesB(root), ...pinnedFilesB(root), "src/lib/capability/engine/trc1b/prereg-b.ts", ...PINNED_FIXTURES_C])].sort();
}
export const CARRIED_GATES_RULE_C =
  "A1-A10 are carried forward with IDENTICAL definitions: the texts below are #113's, and the gate values are computed by #113's own evaluator (evaluateACVR2) through #114's evaluateB, both imported read-only and pinned byte-identical; Amendment B's N1-N2 are carried the same way.";

export function preregistrationCoreC(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_C}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: C_NAME, frame: FRAME_C, baseCommit: BASE_COMMIT_C, priorPreregistrationHash113: PRIOR_PREREG_HASH_113_C, priorPreregistrationHash114: PRIOR_PREREG_HASH_114, priorResults: PRIOR_RESULTS_C, shortfallAnalysis: SHORTFALL_ANALYSIS_C,
    shortfallClosureTable: SHORTFALL_TABLE_C, mechanisms: MECHANISM_RULE_C, refinementRule: C3_RULE, enterpriseTrack: ENTERPRISE_RULE_C, enterpriseJournals: ENTERPRISE_JOURNALS_C,
    calibrationReps: CALIBRATION_REPS_B, tauBaggingResamples: TAU_BAGGING_RESAMPLES_C, refineWindow: REFINE_WINDOW_C, bootstrapResamplesNewGates: RESAMPLES_C, enterpriseMargin: ENTERPRISE_MARGIN_C,
    carriedGatesRule: CARRIED_GATES_RULE_C, carriedGates: AMENDMENT_GATES_ACVR2, carriedGatesB: NEW_GATES_B, newGates: NEW_GATES_C, newGateReference: { create114: CREATE_114 }, distinctions: DISTINCTIONS_C,
    verdictRule: VERDICT_RULE_C, thresholds: THRESHOLDS_C,
    originalGatesReevaluation: "TRC-1's G1-G9 stay permanent history; they are re-evaluated on S1 under their original definitions by TRC-1's evaluateTRC1 (through #113's evaluator, unchanged), whole learning charge on S1, and reported as a secondary comparison.",
    carriedRules113Sha256: Object.fromEntries(Object.entries({ w1: W1_RULE_ACVR2, w2: W2_RULE_ACVR2, w3: W3_RULE_ACVR2, w5: W5_RULE_ACVR2, costRule: COST_RULE_ACVR2, phasePlan: PHASE_PLAN_ACVR2, unchangedFromTRC1: UNCHANGED_FROM_TRC1 }).map(([k, v]) => [k, sha256Text(stableJson(v))])),
    carriedRulesNote: "#113's W1, W2, W3, W5, cost rule and phase plan and TRC-1's unchanged rules apply verbatim; they are pinned here by the sha256 of their canonical JSON (the texts live in #113's pinned files).",
    directoryMapping: DIRECTORY_MAPPING_C,
    workloadContract: WORKLOAD_CONTRACT_TRC1, workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    splitRule: SPLIT_RULE_C, seedRule: SEED_RULE_C, evidenceBoundary: EVIDENCE_BOUNDARY_C,
    streams: { development: DEV_STREAMS_C, s1HeldOut: S1_HELD_STREAMS_C, s1Unseen: S1_UNSEEN_STREAMS_C, s2HeldOut: S2_HELD_STREAMS_C, s2Unseen: S2_UNSEEN_STREAMS_C },
    suite: suiteC("run"),
    takenNumbers: { count: TAKEN_NUMBERS_C.length, sha256: sha256Text(TAKEN_NUMBERS_C.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesC(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesC(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
