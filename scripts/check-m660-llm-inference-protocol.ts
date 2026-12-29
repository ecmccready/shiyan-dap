import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  HONESTY_FOOTER,
  PRESET_NOISE_FLOOR,
  QUALITY_MIN_AGREEMENT,
  evaluateLlmClaim,
  honestLlmClaim,
} from "../src/lib/autonomous-heterogeneous-compute/m660-llm-inference-protocol";
import {
  loadLlmInferenceReceipt,
  verifyLlmReceiptSeal,
} from "../src/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";

const receipt = loadLlmInferenceReceipt();
assert.equal(verifyLlmReceiptSeal(receipt), true, "receipt seal");

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json"), "utf8")
) as {
  receiptKind: string;
  gpuTpuStatus: string;
  virtualChipStatus: string;
  customerSavingsStatus: string;
  billingWritesEnabled: boolean;
  autoBillingAllowed: boolean;
  autoMergeAllowed: boolean;
  honestyFooter: string;
  policy: { heldOutKnownToPolicy: boolean; defaultsAreNotMainBaseline: boolean; qualityRules: { minTokenAgreement: number } };
  freezeOrder: Array<{ event: string }>;
  noiseFloor: { presetFloor: number; establishedFloor: number; rule: string };
  host: { energy: { status: string }; cpuCount: number };
  pins: { llamaCpp: { commit: string; tag: string } };
};

assert.equal(raw.receiptKind, "MEASURED_CPU_LLM_INFERENCE");
assert.equal(raw.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(raw.virtualChipStatus, "SIMULATION_ONLY");
assert.equal(raw.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(raw.billingWritesEnabled, false);
assert.equal(raw.autoBillingAllowed, false);
assert.equal(raw.autoMergeAllowed, false);
assert.equal(raw.honestyFooter, HONESTY_FOOTER);
assert.equal(raw.policy.heldOutKnownToPolicy, false);
assert.equal(raw.policy.defaultsAreNotMainBaseline, true);
assert.equal(raw.policy.qualityRules.minTokenAgreement, QUALITY_MIN_AGREEMENT);
assert.equal(raw.noiseFloor.presetFloor, PRESET_NOISE_FLOOR);
assert.ok(raw.noiseFloor.establishedFloor >= PRESET_NOISE_FLOOR);
assert.deepEqual(
  raw.freezeOrder.map((s) => s.event),
  [
    "QUALITY_RULES_HASHED",
    "POLICY_HASHED",
    "NOISE_FLOOR_SET",
    "HELD_OUT_SEED_DRAWN",
    "HELD_OUT_PROMPTS_AND_JOB_ORDERS_DRAWN",
  ]
);
assert.equal(raw.pins.llamaCpp.tag, "b13735");
assert.equal(raw.pins.llamaCpp.commit, "fd36a77cf9f29abaabf0ab43dbd0667110077e15");
assert.ok(["MEASURED", "UNAVAILABLE"].includes(raw.host.energy.status));

const route = readFileSync(path.join(process.cwd(), "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts"), "utf8");
assert.equal(route.includes("experiment.py"), false);
assert.equal(route.includes("llama-cli"), false);

assert.equal(evaluateLlmClaim(honestLlmClaim("ok")).accepted, true);
console.log(JSON.stringify({ milestone: "M660", status: "LLM_INFERENCE_PROTOCOL_VERIFIED" }, null, 2));
