/**
 * TRC-1 + ACVR-2 Amendment H preregistration core: every field is recomputed from the code (and #119's head commit) by
 * the seal, the launcher and the check; the sealed preregistration must equal it field for field. #119's sealed
 * preregistration core (every carried rule text and parameter) is embedded unchanged as `carriedFromG`, recomputed by
 * #119's own preregistrationCoreG (imported read-only).
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "@/lib/capability/engine/hash";
import { pinnedFilesG, preregistrationCoreG, sealedFilesG } from "@/lib/capability/engine/trc1g/prereg-g";
import { G4_RULE } from "@/lib/capability/engine/trc1g/protocol-g";
import { H1_GLOBAL_SHRINKAGE, H1_PROCESS_SHRINKAGE } from "./workspace/oversight-h";
import { TAKEN_NUMBERS_H } from "./taken-h";
import {
  ASSESSMENT_T158U, BASE_COMMIT_H, DEV_STREAMS_H, DIRECTORY_MAPPING_H, ENTERPRISE_UNSEEN_JOURNALS_H, EVIDENCE_BOUNDARY_H, EXPECTED_PASS_H, FRAME_H, H1_RULE, H_NAME, MECHANISM_RULE_H, PRIOR_PREREG_HASH_119, PRIOR_RESULTS_H,
  REPLICATION_RULE_H, R_HELD_STREAMS_H, R_UNSEEN_STREAMS_H, S1_HELD_STREAMS_H, S1_UNSEEN_STREAMS_H, S2_HELD_STREAMS_H, S2_UNSEEN_STREAMS_H, S3_HELD_STREAMS_H, S3_UNSEEN_STREAMS_H, SEED_RULE_H, SHORTFALL_ANALYSIS_H, SHORTFALL_ROWS_H,
  SPLIT_RULE_H, THRESHOLDS_H, VERDICT_RULE_H, suiteH,
} from "./protocol-h";

const SEALED_DIRS_H = ["src/lib/capability/engine/trc1h", "scripts/trc1h"];
export function sealedFilesH(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => { for (const f of readdirSync(join(root, rel)).sort()) { const r = `${rel}/${f}`; if (statSync(join(root, r)).isDirectory()) walk(r); else if (/\.tsx?$/.test(f)) out.push(r); } };
  SEALED_DIRS_H.forEach(walk);
  return out;
}
/** #119's sealed fixtures and journals (frozen history). */
export const PINNED_FIXTURES_H = [
  "fixtures/capability/trc1-acvr2g/prereg.json", "fixtures/capability/trc1-acvr2g/p1.json", "fixtures/capability/trc1-acvr2g/result.json",
  "fixtures/capability/trc1-acvr2g/unit-journal-p1.jsonl", "fixtures/capability/trc1-acvr2g/unit-journal-final.jsonl", "fixtures/capability/trc1-acvr2g/policy-journal-p1.jsonl", "fixtures/capability/trc1-acvr2g/policy-journal-final.jsonl",
];
/** Files Amendment H imports read-only and pins byte-identical to #119's head commit: every #119 sealed and pinned file, #119's prereg module, #119's fixtures and EW4's enterprise journals. */
export function pinnedFilesH(root: string): string[] {
  return [...new Set([...sealedFilesG(root), ...pinnedFilesG(root), "src/lib/capability/engine/trc1g/prereg-g.ts", ...PINNED_FIXTURES_H, ...ENTERPRISE_UNSEEN_JOURNALS_H.run.map((j) => j.path), ...ENTERPRISE_UNSEEN_JOURNALS_H.smoke.map((j) => j.path)])].sort();
}
export const CARRIED_GATES_RULE_H =
  "Every carried gate, rule text and parameter is #119's: `carriedFromG` is #119's preregistration core recomputed by #119's own preregistrationCoreG (imported read-only) and must equal #119's sealed preregistration field for field except its own sealedFiles / importedReadOnly maps, which are re-hashed here; the gate values are computed by #119's evaluateG (imported unchanged), which runs #113's evaluator through #114-#118's evaluators.";

/** #119's core fields that are specific to #119's own run (its streams, seeds, taken list and file hashes) and therefore not carried. */
export const NOT_CARRIED_KEYS: readonly string[] = ["suite", "streams", "sealedFiles", "importedReadOnly", "takenNumbers"];
export function preregistrationCoreH(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_H}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  const g = preregistrationCoreG(root) as Record<string, unknown>;
  const carriedFromG = Object.fromEntries(Object.entries(g).filter(([k]) => !NOT_CARRIED_KEYS.includes(k)));
  return {
    experiment: H_NAME, frame: FRAME_H, baseCommit: BASE_COMMIT_H, priorPreregistrationHash119: PRIOR_PREREG_HASH_119,
    priorResults: PRIOR_RESULTS_H, assessmentT158u: ASSESSMENT_T158U, shortfallAnalysis: SHORTFALL_ANALYSIS_H,
    shortfallClosureRowsNew: SHORTFALL_ROWS_H, mechanisms: MECHANISM_RULE_H, h1Rule: H1_RULE, h1GlobalShrinkage: H1_GLOBAL_SHRINKAGE, h1ProcessShrinkage: H1_PROCESS_SHRINKAGE, g4RuleAsSealedIn119NotApplied: G4_RULE,
    replicationRule: REPLICATION_RULE_H, expectedPassProbabilities: EXPECTED_PASS_H, enterpriseUnseenJournals: ENTERPRISE_UNSEEN_JOURNALS_H,
    carriedGatesRule: CARRIED_GATES_RULE_H, carriedFromG, verdictRule: VERDICT_RULE_H, thresholds: THRESHOLDS_H,
    directoryMapping: DIRECTORY_MAPPING_H, splitRule: SPLIT_RULE_H, seedRule: SEED_RULE_H, evidenceBoundary: EVIDENCE_BOUNDARY_H,
    streams: { development: DEV_STREAMS_H, s1HeldOut: S1_HELD_STREAMS_H, s1Unseen: S1_UNSEEN_STREAMS_H, s2HeldOut: S2_HELD_STREAMS_H, s2Unseen: S2_UNSEEN_STREAMS_H, s3HeldOutPower: S3_HELD_STREAMS_H, s3UnseenPower: S3_UNSEEN_STREAMS_H, rHeldOutReplication: R_HELD_STREAMS_H, rUnseenReplication: R_UNSEEN_STREAMS_H },
    suite: suiteH("run"),
    takenNumbers: { count: TAKEN_NUMBERS_H.length, sha256: sha256Text(TAKEN_NUMBERS_H.join(",")) },
    sealedFiles: Object.fromEntries(sealedFilesH(root).map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(pinnedFilesH(root).map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
