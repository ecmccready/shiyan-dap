import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM648HeterogeneousComputeResponse,
  parseHeterogeneousComputeQuery,
} from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";
import { buildLlmInferenceAdvantageView } from "../src/lib/autonomous-heterogeneous-compute/m663-llm-inference-payload";

const view = buildLlmInferenceAdvantageView();
assert.equal(view.test1.length, 6);
assert.ok(view.receiptSha256.length === 64);
assert.equal(view.optunaWinWithdrawn, true);
assert.ok(view.correctionNotice.includes("withdrawn"));

const q = parseHeterogeneousComputeQuery(new URLSearchParams("section=llmInferenceAdvantage"));
assert.equal(q.ok, true);
const full = buildM648HeterogeneousComputeResponse(null);
assert.ok(full.llmInferenceAdvantage);
assert.equal(full.llmInferenceAdvantage?.receiptSha256, view.receiptSha256);
assert.equal(full.honesty.billingWritesEnabled, false);

const route = readFileSync(path.join(process.cwd(), "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts"), "utf8");
assert.equal(route.includes("run.sh"), false);
assert.equal(route.includes("experiment.py"), false);

const card = readFileSync(path.join(process.cwd(), "src/components/HeterogeneousComputeCard.tsx"), "utf8");
assert.ok(card.includes("llmInferenceAdvantage"));
assert.ok(card.includes("SIMULATION_ONLY"));

console.log(JSON.stringify({ milestone: "M663", payloadSha256: full.payloadSha256, receiptSha256: view.receiptSha256 }, null, 2));
