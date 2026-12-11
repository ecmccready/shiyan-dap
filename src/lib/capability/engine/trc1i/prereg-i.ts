/**
 * TRC-1 + ACVR-2 Amendment I preregistration core: every field is recomputed from the code (and #120's head commit) by
 * the seal, the launcher and the check; the sealed preregistration must equal it field for field. #120's sealed
 * preregistration core (every carried rule text and parameter, with #119's embedded as its `carriedFromG`) is embedded
 * unchanged as `carriedFromH`, recomputed by #120's own preregistrationCoreH (imported read-only).
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "@/lib/capability/engine/hash";
import { pinnedFilesH, preregistrationCoreH, sealedFilesH } from "@/lib/capability/engine/trc1h/prereg-h";
import { H1_RULE } from "@/lib/capability/engine/trc1h/protocol-h";
import { I1_GAIN_T, I1_GLOBAL_SHRINKAGE, I1_MIN_GAINS } from "./workspace/oversight-i";
import { TAKEN_NUMBERS_I } from "./taken-i";
import {
  ASSESSMENT_T158U, ATTEMPT_I, BASE_COMMIT_I, DEV_STREAMS_I, DIRECTORY_MAPPING_I, ENTERPRISE_UNSEEN_JOURNALS_I, EVIDENCE_BOUNDARY_I, EXPECTED_PASS_I, FRAME_I, I1_RULE, I_NAME, MECHANISM_RULE_I, PRIOR_PREREG_HASH_120, PRIOR_RESULTS_I,
  REPLICATION_RULE_I, R_HELD_STREAMS_I, R_UNSEEN_STREAMS_I, S1_HELD_STREAMS_I, S1_UNSEEN_STREAMS_I, S2_HELD_STREAMS_I, S2_UNSEEN_STREAMS_I, S3_HELD_STREAMS_I, S3_UNSEEN_STREAMS_I, SEED_RULE_I, SHORTFALL_ANALYSIS_I, SHORTFALL_ROWS_I,
  SPLIT_RULE_I, THRESHOLDS_I, VERDICT_RULE_I, suiteI,
} from "./protocol-i";

const SEALED_DIRS_I = ["src/lib/capability/engine/trc1i", "scripts/trc1i"];
export function sealedFilesI(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_I.forEach(walk);
  return out;
}
/** #120's sealed fixtures and journals (frozen history). */
export const PINNED_FIXTURES_I = [
  "fixtures/capability/trc1-acvr2h/prereg.json", "fixtures/capability/trc1-acvr2h/p1.json", "fixtures/capability/trc1-acvr2h/result.json",
  "fixtures/capability/trc1-acvr2h/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2h/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2h/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2h/policy-journal-final.jsonl",
];
/** Files Amendment I imports read-only and pins byte-identical to #120's head commit: every #120 sealed and pinned file, #120's prereg module, #120's fixtures and EW4's enterprise journals. */
export function pinnedFilesI(root: string): string[] {
  return [...new Set([...sealedFilesH(root), ...pinnedFilesH(root), "src/lib/capability/engine/trc1h/prereg-h.ts", ...PINNED_FIXTURES_I, ...ENTERPRISE_UNSEEN_JOURNALS_I.run.map((j) => j.path), ...ENTERPRISE_UNSEEN_JOURNALS_I.smoke.map((j) => j.path)])].sort();
}
export const CARRIED_GATES_RULE_I =
  "Every carried gate, rule text and parameter is #120's (and through it #119's): `carriedFromH` is #120's preregistration core recomputed by #120's own preregistrationCoreH (imported read-only) except its own run-specific fields (suite, streams, sealedFiles, importedReadOnly, takenNumbers); the gate values are computed by #120's evaluateH (imported unchanged), which runs #119's evaluateG and through it #113's evaluator and #114-#118's evaluators.";

/** #120's core fields that are specific to #120's own run (its streams, seeds, taken list and file hashes) and therefore not carried. */
export const NOT_CARRIED_KEYS_I: readonly string[] = ["suite", "streams", "sealedFiles", "importedReadOnly", "takenNumbers"];
export function preregistrationCoreI(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_I}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  const h = preregistrationCoreH(root) as Record<string, unknown>;
  const carriedFromH = Object.fromEntries(Object.entries(h).filter(([k]) => !NOT_CARRIED_KEYS_I.includes(k)));
  return {
    experiment: I_NAME, frame: FRAME_I, baseCommit: BASE_COMMIT_I, priorPreregistrationHash120: PRIOR_PREREG_HASH_120, attempt: ATTEMPT_I,
    priorResults: PRIOR_RESULTS_I, assessmentT158u: ASSESSMENT_T158U, shortfallAnalysis: SHORTFALL_ANALYSIS_I,
    shortfallClosureRowsNew: SHORTFALL_ROWS_I, mechanisms: MECHANISM_RULE_I, i1Rule: I1_RULE, i1GainT: I1_GAIN_T, i1MinGains: I1_MIN_GAINS, i1GlobalShrinkage: I1_GLOBAL_SHRINKAGE, h1RuleAsSealedIn120UsedAsCandidate: H1_RULE,
    replicationRule: REPLICATION_RULE_I, expectedPassProbabilities: EXPECTED_PASS_I, enterpriseUnseenJournals: ENTERPRISE_UNSEEN_JOURNALS_I,
    carriedGatesRule: CARRIED_GATES_RULE_I, carriedFromH, verdictRule: VERDICT_RULE_I, thresholds: THRESHOLDS_I,
    directoryMapping: DIRECTORY_MAPPING_I, splitRule: SPLIT_RULE_I, seedRule: SEED_RULE_I, evidenceBoundary: EVIDENCE_BOUNDARY_I,
    streams: { development: DEV_STREAMS_I, s1HeldOut: S1_HELD_STREAMS_I, s1Unseen: S1_UNSEEN_STREAMS_I, s2HeldOut: S2_HELD_STREAMS_I, s2Unseen: S2_UNSEEN_STREAMS_I, s3HeldOutPower: S3_HELD_STREAMS_I, s3UnseenPower: S3_UNSEEN_STREAMS_I, rHeldOutReplication: R_HELD_STREAMS_I, rUnseenReplication: R_UNSEEN_STREAMS_I },
    suite: suiteI("run"),
    takenNumbers: { count: TAKEN_NUMBERS_I.length, sha256: sha256Text(TAKEN_NUMBERS_I.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesI(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesI(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
