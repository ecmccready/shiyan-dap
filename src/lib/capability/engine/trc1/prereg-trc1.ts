/**
 * TRC-1 + ACVR-1 preregistration core: every field is recomputed from the code (and the base commit's imported files) by
 * the seal, the launcher and the check; the sealed preregistration must equal it field for field.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text } from "../hash";
import {
  ARMS_RULE_TRC1, ARM_LABELS_TRC1, BASELINE_CANDIDATES_TRC1, BOOTSTRAP_RESAMPLES_TRC1, COST_RULE_TRC1, DEPTH_REGRET_MAX_TRC1, DEPTH_RULE_TRC1, DEV_STREAMS_TRC1, EVIDENCE_BOUNDARY_TRC1,
  GATES_RULE_TRC1, HELD_STREAMS_TRC1, MIN_RELATIVE_MARGIN_TRC1, NOISE_MAX_MAX_TRC1, NOISE_MEAN_MAX_TRC1, NOISE_RULE_TRC1, OPERATOR_INTERPRETATION_TRC1, P2A_POSITIONS_TRC1, PRIMARY_ARM_TRC1,
  SEED_RULE_TRC1, SPLIT_RULE_TRC1, TAU_GRID_TRC1, TRC1_NAME, UNSEEN_STREAMS_TRC1, VERDICT_RULE_TRC1, WARMUP_WORKLOADS_TRC1, WORKLOAD_RULE_TRC1, suiteTRC1,
} from "./protocol-trc1";
import { TAKEN_NUMBERS_TRC1 } from "./taken-trc1";
import { WORKLOAD_CONTRACT_TRC1, contractIdTRC1 } from "./contract-trc1";
import { SCP4D_INTERFACE_FINDING_TRC1 } from "./scp4d-interface-trc1";
import { V14_DECISION_RULE_IMPORTED_TRC1 } from "./v14-adapter-trc1";

/** The main commit TRC-1 + ACVR-1 is built on (PR #111 merged: AIR-2A in main). */
export const BASE_COMMIT_TRC1 = "8a01885e7d26004a9d29975ba4b8f9d71598717f";

/** Files sealed at the seal commit (must stay byte-identical afterwards). */
export const SEALED_FILES_TRC1: readonly string[] = [
  "src/lib/capability/engine/trc1/algebra-trc1.ts",
  "src/lib/capability/engine/trc1/tetra-trc1.ts",
  "src/lib/capability/engine/trc1/compress-trc1.ts",
  "src/lib/capability/engine/trc1/self-trc1.ts",
  "src/lib/capability/engine/trc1/contract-trc1.ts",
  "src/lib/capability/engine/trc1/acvr-trc1.ts",
  "src/lib/capability/engine/trc1/air2a-adapter-trc1.ts",
  "src/lib/capability/engine/trc1/v14-adapter-trc1.ts",
  "src/lib/capability/engine/trc1/scp4d-interface-trc1.ts",
  "src/lib/capability/engine/trc1/workloads-trc1.ts",
  "src/lib/capability/engine/trc1/taken-trc1.ts",
  "src/lib/capability/engine/trc1/protocol-trc1.ts",
  "src/lib/capability/engine/trc1/arms-trc1.ts",
  "src/lib/capability/engine/trc1/evaluate-trc1.ts",
  "src/lib/capability/engine/trc1/probes-trc1.ts",
  "src/lib/capability/engine/trc1/prereg-trc1.ts",
  "scripts/trc1-acvr1.ts",
  "scripts/check-trc1-acvr1-tdd.ts",
];

/** Earlier-milestone files TRC-1 imports read-only (pinned byte-identical to the base commit). */
export const IMPORTED_READ_ONLY_TRC1: readonly string[] = [
  "src/lib/capability/engine/improvement-runtime/backend-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/backend-air2.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2a.ts",
  "src/lib/capability/engine/improvement-runtime/transfer-air2.ts",
  "src/lib/capability/engine/improvement-runtime/protocol-air2a.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v14.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v14.ts",
  "src/lib/capability/engine/virtual-silicon/scp-stub.ts",
  "src/lib/capability/engine/agent-runtime/dispatch-ar5.ts",
  "src/lib/capability/engine/hash.ts",
];

export function preregistrationCoreTRC1(root: string) {
  const fileSha = (rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));
  const baseSha = (rel: string) => sha256Text(execFileSync("git", ["show", `${BASE_COMMIT_TRC1}:${rel}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  const run = suiteTRC1("run");
  return {
    experiment: TRC1_NAME,
    baseCommit: BASE_COMMIT_TRC1,
    operatorInterpretation: OPERATOR_INTERPRETATION_TRC1,
    workloadRule: WORKLOAD_RULE_TRC1,
    workloadContract: WORKLOAD_CONTRACT_TRC1,
    workloadContractId: contractIdTRC1(WORKLOAD_CONTRACT_TRC1),
    costRule: COST_RULE_TRC1,
    armsRule: ARMS_RULE_TRC1,
    armLabels: ARM_LABELS_TRC1,
    primaryArm: PRIMARY_ARM_TRC1,
    baselineCandidates: BASELINE_CANDIDATES_TRC1,
    depthRule: DEPTH_RULE_TRC1,
    tauGrid: TAU_GRID_TRC1,
    splitRule: SPLIT_RULE_TRC1,
    noiseRule: NOISE_RULE_TRC1,
    gates: GATES_RULE_TRC1,
    verdictRule: VERDICT_RULE_TRC1,
    seedRule: SEED_RULE_TRC1,
    evidenceBoundary: EVIDENCE_BOUNDARY_TRC1,
    constants: { minRelativeMargin: MIN_RELATIVE_MARGIN_TRC1, bootstrapResamples: BOOTSTRAP_RESAMPLES_TRC1, noiseMeanMax: NOISE_MEAN_MAX_TRC1, noiseMaxMax: NOISE_MAX_MAX_TRC1, depthRegretMax: DEPTH_REGRET_MAX_TRC1, p2aPositions: P2A_POSITIONS_TRC1, warmupWorkloads: WARMUP_WORKLOADS_TRC1 },
    streams: { development: DEV_STREAMS_TRC1, heldOut: HELD_STREAMS_TRC1, unseen: UNSEEN_STREAMS_TRC1 },
    suite: run,
    takenNumbers: { count: TAKEN_NUMBERS_TRC1.length, sha256: sha256Text(TAKEN_NUMBERS_TRC1.join(",")) },
    v14DecisionRuleImported: V14_DECISION_RULE_IMPORTED_TRC1,
    scp4dInterfaceFinding: SCP4D_INTERFACE_FINDING_TRC1,
    sealedFiles: Object.fromEntries(SEALED_FILES_TRC1.map((rel) => [rel, fileSha(rel)])),
    importedReadOnly: Object.fromEntries(IMPORTED_READ_ONLY_TRC1.map((rel) => [rel, { sha256: fileSha(rel), identicalToBase: fileSha(rel) === baseSha(rel) }])),
  };
}
