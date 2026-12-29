import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TEST2_ARMS, TEST2_BUDGET_K, evaluateLlmClaim, honestLlmClaim } from "../src/lib/autonomous-heterogeneous-compute/m660-llm-inference-protocol";
import { loadLlmInferenceReceipt, verifyLlmReceiptSeal } from "../src/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";

const receipt = loadLlmInferenceReceipt();
assert.equal(verifyLlmReceiptSeal(receipt), true);
const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json"), "utf8")
) as {
  jobOrders: string[][];
  test2: {
    orders: Array<{
      jobOrder: string[];
      arms: Record<string, { budgetK: number; lookupMs: number; updateMs: number; jobs: unknown[] }>;
      curves: Record<string, unknown[]>;
    }>;
    compounding: string;
    machineTransfer: string;
    transferUnseenModel: { noMemory: unknown; memory: unknown };
  };
};

assert.equal(raw.jobOrders.length, 3);
assert.equal(raw.test2.orders.length, 3);
for (const block of raw.test2.orders) {
  for (const arm of TEST2_ARMS) {
    assert.ok(block.arms[arm], "missing test2 arm " + arm);
    assert.equal(block.arms[arm].budgetK, TEST2_BUDGET_K);
    assert.equal(block.arms[arm].jobs.length, 5);
    assert.equal(block.curves[arm].length, 5);
  }
  assert.ok(block.arms.MATERIAL_Z.lookupMs >= 0);
  assert.ok(block.arms.MATERIAL_Z.updateMs >= 0);
}
assert.ok(["COMPOUNDING", "NO_COMPOUNDING"].includes(raw.test2.compounding));
assert.equal(raw.test2.machineTransfer, "UNTESTED_SINGLE_HOST");
assert.ok(raw.test2.transferUnseenModel.noMemory);
assert.ok(raw.test2.transferUnseenModel.memory);

const probes = [
  { ...honestLlmClaim("leak"), leakedHeldOut: true },
  { ...honestLlmClaim("uncharged"), unchargedCost: true },
  { ...honestLlmClaim("nonwin"), hiddenNonWin: true },
];
for (const p of probes) assert.equal(evaluateLlmClaim(p).accepted, false, p.claimId);

console.log(JSON.stringify({ milestone: "M662", status: "LLM_LEARNING_CURVE_VERIFIED", compounding: raw.test2.compounding }, null, 2));
