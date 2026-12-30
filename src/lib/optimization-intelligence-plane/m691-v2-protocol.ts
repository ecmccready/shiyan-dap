import {
  ALL_ARMS,
  BASELINE_ARMS,
  M682_REFERENCE_PRIOR_NOTE,
  M691_STOPPING_RULES,
  M691_THRESHOLDS,
  PLANE_BOUNDARY,
  PLANE_HONESTY_FOOTER,
  SHIYAN_ARMS,
} from "./m686-protocol";
import { sha256Canonical } from "./m686-hash";
import { M691_COST_UNIT } from "./m691-cost";

export const M691_V2_PROTOCOL_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-v2-protocol.json" as const;
export const M691_V2_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-v2-heldout-receipt.json" as const;
export const M691_V2_PRIORS_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-v2-frozen-priors.json" as const;
export const M691_PILOT_RECEIPT_REL_PATH =
  "src/lib/optimization-intelligence-plane/receipts/m691-pilot-seed-965759568-receipt.json" as const;

export const M691_V2_BUDGETS = {
  costUnit: M691_COST_UNIT,
  searchRepeatsPerWorkload: 8,
  matrixWorkloads: 4,
  llmWorkloads: 3,
  confirmationPairs: 8,
  aaPairs: 8,
  maxPairReruns: 2,
  matrixInnerRepeats: 4,
  matrixBatchSmall: 6000,
  matrixBatchMedium: 1500,
  searchCostBudgetCoreMsMatrix: 20000,
  searchCostBudgetCoreMsLlm: 240000,
  maxMeasuredTrialsPerSearchArm: 8,
  trainingSeed: 424242001,
} as const;

export const M691_V2_PRIMARY = {
  shiyanArm: "PLANE_WITH_EXPERIENCE",
  jobCount: 100,
  secondaryArms: ["PLANE_NO_EXPERIENCE"],
  secondaryJobCounts: [1, 10000],
} as const;

export const M691_V2_PROTOCOL_BODY = {
  milestone: "M691",
  protocolVersion: 2,
  previousPilotSeed: 965759568,
  previousPilotStatus: "PILOT_NOT_DECISION_GRADE",
  previousPilotReasons: [
    "best free arm chosen on search plus one execution",
    "compile and failed attempts undercharged",
    "confirmation costs zeroed",
    "confirmation unused in the win label",
    "mixed core-ms and wall time",
    "commercial flags hardcoded",
    "A/A failure fell back to 3 percent",
    "experience built on held-out workloads before verification",
    "LLM prompts fixed in source",
    "three search seeds and fixed arm order",
    "unequal budgets",
    "one disturbed trial or any baseline answer failure decided the workload",
  ],
  costUnit: M691_COST_UNIT,
  costModel: "total(N) = oneTimeCost + N * perJobCost; best free option chosen per horizon",
  primary: M691_V2_PRIMARY,
  arms: ALL_ARMS,
  baselineArms: BASELINE_ARMS,
  shiyanArms: SHIYAN_ARMS,
  budgets: M691_V2_BUDGETS,
  thresholds: M691_THRESHOLDS,
  stoppingRules: M691_STOPPING_RULES,
  referencePriorNote: M682_REFERENCE_PRIOR_NOTE,
  winRule:
    "Primary win: PLANE_WITH_EXPERIENCE beats the best free option including FREE_PORTFOLIO at 100 jobs by at least 3% and more than A/A noise, with disjoint 95% intervals, confirmation BETTER, at least 70% of held-out workloads, and zero Shiyan answer failures.",
  experienceRule:
    "Priors are built on separate training workloads, admitted only after the independent verifier passes, and frozen before the held-out seed. Held-out workloads are different. Same-workload repeats are reported separately.",
  llmPromptRule: "Held-out LLM prompts and answers are generated from the post-freeze seed.",
  singleHostDisclosure: "This test runs on one machine. A separate verifier process is not an outside party.",
  substrate: PLANE_BOUNDARY.substrate,
  virtualSiliconStatus: PLANE_BOUNDARY.virtualSiliconStatus,
  customerSavingsStatus: PLANE_BOUNDARY.customerSavingsStatus,
  billingWritesEnabled: PLANE_BOUNDARY.billingWritesEnabled,
  honestyFooter: PLANE_HONESTY_FOOTER,
  reproduceCommand: "bash hw/m686-intelligence-plane/run-m691-v2.sh",
  ciNeverRunsBenchmarks: true,
} as const;

export const M691_V2_PROTOCOL_SHA256 = sha256Canonical(M691_V2_PROTOCOL_BODY);
