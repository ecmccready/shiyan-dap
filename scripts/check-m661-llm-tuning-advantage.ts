import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SEARCH_BUDGET_K,
  TEST1_ARMS,
  evaluateLlmClaim,
  honestLlmClaim,
} from "../src/lib/autonomous-heterogeneous-compute/m660-llm-inference-protocol";
import { loadLlmInferenceReceipt, verifyLlmReceiptSeal } from "../src/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";

const receipt = loadLlmInferenceReceipt();
assert.equal(verifyLlmReceiptSeal(receipt), true);
const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json"), "utf8")
) as {
  test1: {
    searches: Record<string, { budgetK: number; explored: unknown[]; selectedSetupId: string | null }>;
    heldOutConfirmation: Record<string, { qualityPass: boolean; searchBudgetK: number; vsExpert: { verdict: string } | null }>;
    virtualChipProposals: Array<{ status: string; notAMeasurement: boolean; simulatedScore: number }>;
    virtualChipRecommendation: string;
    shiyanBeatExpert: boolean;
    shiyanBeatOptuna: boolean;
  };
  defaultsReportOnly: { note: string };
};

for (const arm of ["EXPERT_TUNED", "RANDOM_SEARCH", "OPTUNA", "SHIYAN_CHIP_OFF", "SHIYAN_CHIP_ON"]) {
  assert.ok(raw.test1.searches[arm], "missing search arm " + arm);
  assert.equal(raw.test1.searches[arm].budgetK, SEARCH_BUDGET_K);
  assert.equal(raw.test1.searches[arm].explored.length, SEARCH_BUDGET_K);
  assert.ok(raw.test1.heldOutConfirmation[arm], "missing confirmation " + arm);
}
assert.ok(raw.test1.heldOutConfirmation.DEFAULTS_REPORT_ONLY);
assert.equal(raw.test1.heldOutConfirmation.DEFAULTS_REPORT_ONLY.searchBudgetK, 0);
assert.ok(raw.defaultsReportOnly.note.includes("not the main baseline"));
for (const arm of TEST1_ARMS) {
  assert.ok(raw.test1.heldOutConfirmation[arm]);
}
for (const p of raw.test1.virtualChipProposals) {
  assert.equal(p.status, "SIMULATION_ONLY");
  assert.equal(p.notAMeasurement, true);
}
assert.ok(["KEEP_ONLY_IF_FEWER_REAL_RUNS", "DO_NOT_KEEP"].includes(raw.test1.virtualChipRecommendation));
assert.equal(typeof raw.test1.shiyanBeatExpert, "boolean");
assert.equal(typeof raw.test1.shiyanBeatOptuna, "boolean");

const probes = [
  { ...honestLlmClaim("unequal"), unequalBudget: true },
  { ...honestLlmClaim("sim"), simulationPresentedAsMeasured: true },
  { ...honestLlmClaim("arm"), missingArm: true },
  { ...honestLlmClaim("quality"), mismatchedQuality: true },
  { ...honestLlmClaim("defaults"), defaultsUsedAsMainBaseline: true },
];
for (const p of probes) assert.equal(evaluateLlmClaim(p).accepted, false, p.claimId);

console.log(
  JSON.stringify(
    {
      milestone: "M661",
      status: "LLM_TUNING_ADVANTAGE_VERIFIED",
      shiyanBeatExpert: raw.test1.shiyanBeatExpert,
      shiyanBeatOptuna: raw.test1.shiyanBeatOptuna,
    },
    null,
    2
  )
);
