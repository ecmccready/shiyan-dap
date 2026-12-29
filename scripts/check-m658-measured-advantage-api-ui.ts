import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM648HeterogeneousComputeResponse,
  parseHeterogeneousComputeQuery,
} from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";
import { buildMeasuredAdvantageView } from "../src/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";

const view = buildMeasuredAdvantageView();
assert.equal(view.gpuStatus, "NOT_AVAILABLE");
assert.equal(view.m583M595Linked, false);
assert.ok(view.heldOut.length >= 4);
assert.ok(view.modelledFigureNotice.includes("modelled"));

const q = parseHeterogeneousComputeQuery(new URLSearchParams("section=measuredAdvantage"));
assert.equal(q.ok, true);
const full = buildM648HeterogeneousComputeResponse(null);
assert.ok(full.measuredAdvantage);
assert.equal(full.measuredAdvantage?.cpuReceiptSha256, view.cpuReceiptSha256);
assert.equal(full.honesty.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(full.honesty.billingWritesEnabled, false);

const route = readFileSync(path.join(process.cwd(), "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts"), "utf8");
assert.equal(route.includes("run-m655-measured-cpu"), false);
assert.equal(route.includes("cpu_trial"), false);

const card = readFileSync(path.join(process.cwd(), "src/components/HeterogeneousComputeCard.tsx"), "utf8");
assert.ok(card.includes("modelled"));
assert.ok(card.includes("NOT_AVAILABLE"));
assert.ok(card.includes("cpuReceiptSha256"));
assert.ok(card.includes("measuredAdvantage"));

console.log(
  JSON.stringify(
    {
      milestone: "M658",
      payloadSha256: full.payloadSha256,
      cpuReceiptSha256: view.cpuReceiptSha256,
      memoryConclusion: view.memoryConclusion,
    },
    null,
    2
  )
);
