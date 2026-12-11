/**
 * TRC-1 Amendment A preregistration core: every field is recomputed from the code (and TRC-1's head commit) by the seal,
 * the launcher and the check; the sealed preregistration must equal it field for field.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "../hash";
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1 } from "../trc1/contract-trc1";
import { IMPORTED_READ_ONLY_TRC1, SEALED_FILES_TRC1 } from "../trc1/prereg-trc1";
import {
  COST_RULE_TRC1A, DEV_STREAMS_TRC1A, EVIDENCE_BOUNDARY_TRC1A, HELD_STREAMS_TRC1A, MECHANISM_RULE_TRC1A, ORIGINAL_RESULT_TRC1A, SEED_RULE_TRC1A, SHORTFALL_ANALYSIS_TRC1A, SPLIT_RULE_TRC1A,
  TRC1A_NAME, UNCHANGED_FROM_TRC1, UNSEEN_STREAMS_TRC1A, suiteTRC1A,
} from "./protocol-trc1a";
import { TAKEN_NUMBERS_TRC1A } from "./taken-trc1a";

/** TRC-1's head commit (PR #112) the amendment is built on. */
export const BASE_COMMIT_TRC1A = "cc31ddc9315d9e4264479e72eae3a44079fc42c3";
/** TRC-1's sealed preregistration hash (the original result's identity; unchanged). */
export const ORIGINAL_PREREG_HASH_TRC1A = "e401f48cb4ad9f8c224f1f617531cd51b5341e7d79774ee1b9e1064d40523096";

/** Amendment files sealed at the seal commit (must stay byte-identical afterwards). */
export const SEALED_FILES_TRC1A: readonly string[] = [
  "src/lib/capability/engine/trc1a/self-trc1a.ts",
  "src/lib/capability/engine/trc1a/arms-trc1a.ts",
  "src/lib/capability/engine/trc1a/learn-trc1a.ts",
  "src/lib/capability/engine/trc1a/probes-trc1a.ts",
  "src/lib/capability/engine/trc1a/protocol-trc1a.ts",
  "src/lib/capability/engine/trc1a/taken-trc1a.ts",
  "src/lib/capability/engine/trc1a/smoke-trc1a.ts",
  "src/lib/capability/engine/trc1a/prereg-trc1a.ts",
  "scripts/trc1a-cost-amendment.ts",
  "scripts/check-trc1a-tdd.ts",
];

/** TRC-1's files and TRC-1's own read-only imports, pinned byte-identical to TRC-1's head (the amendment imports them read-only). */
export const PINNED_TRC1_FILES_TRC1A: readonly string[] = [
  ...SEALED_FILES_TRC1,
  ...IMPORTED_READ_ONLY_TRC1,
  "fixtures/capability/trc1-acvr1-prereg.json",
  "fixtures/capability/trc1-acvr1-p1.json",
  "fixtures/capability/trc1-acvr1.json",
  "fixtures/capability/trc1-acvr1-journal-p1.jsonl",
  "fixtures/capability/trc1-acvr1-journal-final.jsonl",
];

export function preregistrationCoreTRC1A(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_TRC1A}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  return {
    experiment: TRC1A_NAME,
    baseCommit: BASE_COMMIT_TRC1A,
    originalPreregistrationHash: ORIGINAL_PREREG_HASH_TRC1A,
    originalResult: ORIGINAL_RESULT_TRC1A,
    shortfallAnalysis: SHORTFALL_ANALYSIS_TRC1A,
    mechanisms: MECHANISM_RULE_TRC1A,
    unchangedFromTRC1: UNCHANGED_FROM_TRC1,
    evaluation: "TRC-1's evaluateTRC1 (src/lib/capability/engine/trc1/evaluate-trc1.ts), imported unchanged, computes every number, CI, gate and the verdict from the raw P1/P2a/P2b/P3 outputs.",
    workloadContract: WORKLOAD_CONTRACT_TRC1,
    workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    costRule: COST_RULE_TRC1A,
    splitRule: SPLIT_RULE_TRC1A,
    seedRule: SEED_RULE_TRC1A,
    evidenceBoundary: EVIDENCE_BOUNDARY_TRC1A,
    streams: { development: DEV_STREAMS_TRC1A, heldOut: HELD_STREAMS_TRC1A, unseen: UNSEEN_STREAMS_TRC1A },
    suite: suiteTRC1A("run"),
    takenNumbers: { count: TAKEN_NUMBERS_TRC1A.length, sha256: sha256Text(TAKEN_NUMBERS_TRC1A.join(",")) },
    sealedFiles: Object.fromEntries(SEALED_FILES_TRC1A.map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(PINNED_TRC1_FILES_TRC1A.map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
