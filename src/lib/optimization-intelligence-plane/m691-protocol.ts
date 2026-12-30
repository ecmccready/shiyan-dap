import {
  ALL_ARMS,
  BASELINE_ARMS,
  M682_REFERENCE_PRIOR_NOTE,
  M691_BUDGETS,
  M691_STOPPING_RULES,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  SHIYAN_ARMS,
} from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";

export const M691_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-heldout-protocol.json" as const;
export const M691_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-heldout-receipt.json" as const;

export const M691_PROTOCOL_BODY = {
  milestone: "M691",
  planeMilestones: ["M686", "M687", "M688", "M689", "M690", "M691"],
  reservedMilestones: ["M677", "M678"],
  absorbedUnbuiltIdea: "M682",
  referencePriorNote: M682_REFERENCE_PRIOR_NOTE,
  droppedIdeasNotRepackaged: [
    "M671 adaptive stopping",
    "M672 cost-surface prediction",
    "M673 adaptive allocation",
    "M674 cross-model transfer",
    "Material Z memory compounding",
  ],
  governingQuestion:
    "Can Shiyan consistently find an economically better solution than the best free tool, prove it independently, and remember how to achieve that result next time?",
  substrate: PLANE_BOUNDARY.substrate,
  gpuTpuStatus: PLANE_BOUNDARY.gpuTpuStatus,
  virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
  customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
  billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
  autoBillingAllowed: PLANE_BOUNDARY.autoBillingAllowed,
  autoMergeAllowed: PLANE_BOUNDARY.autoMergeAllowed,
  honestyFooter: PLANE_HONESTY_FOOTER,
  singleHostDisclosure: "This test runs on one machine. A separate verifier process is not an outside party.",
  measurementCore: "M675",
  arms: ALL_ARMS,
  baselineArms: BASELINE_ARMS,
  shiyanArms: SHIYAN_ARMS,
  vsOffAliasDisclosure:
    "PLANE_VS_OFF uses the same configuration as PLANE_NO_EXPERIENCE (experience off, Virtual Silicon budget zero). The held-out runner executes that configuration once and reports it under both labels.",
  families: ["small_matrix_kernel", "cpu_llm_inference"],
  budgets: M691_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  winRule:
    "A win needs at least 3% and more than the measured A/A noise, disjoint 95% intervals plus a confirmation run, better on at least 70% of held-out workloads, zero answer-check failures, and all costs counted.",
  matchingSoonerRule:
    "Tuning effort needed to match the best free or expert result is reported separately. Matching sooner is never scored as a speed win.",
  noisyRule: "Noisy cases are reported as INCONCLUSIVE and are not dropped silently.",
  reproduceCommand: "bash hw/m686-intelligence-plane/run-m691.sh",
  ciNeverRunsBenchmarks: true,
} as const;

export const M691_PROTOCOL_SHA256 = sha256Canonical(M691_PROTOCOL_BODY);
