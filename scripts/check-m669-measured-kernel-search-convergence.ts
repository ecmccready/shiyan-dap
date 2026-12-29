import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildM648HeterogeneousComputeResponse } from "@/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";
import { buildMeasuredKernelSearchView } from "@/lib/autonomous-heterogeneous-compute/m669-kernel-search-payload";

const ROOT = process.cwd();
const view = buildMeasuredKernelSearchView(ROOT);
const full = buildM648HeterogeneousComputeResponse(null);
const secOnly = buildM648HeterogeneousComputeResponse("measuredKernelSearch");

assert.equal(full.measuredKernelSearch?.receiptSha256, view.receiptSha256);
assert.equal(secOnly.measuredKernelSearch?.receiptSha256, view.receiptSha256);
assert.equal(view.evidenceClass, "MEASURED_CPU_LIVE");
assert.equal(view.liveHardwareMeasured, true);
assert.equal(view.seedDrawnAfterPolicyHash, true);

const card = readFileSync(path.join(ROOT, "src/components/HeterogeneousComputeCard.tsx"), "utf8");
assert.ok(card.includes("measuredKernelSearch"), "Card must render measuredKernelSearch");

const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
assert.equal(/\blayer\b|diagnos|patient/i.test(readme), false, "README banned term detected");
assert.ok(readme.includes("M665"));
assert.ok(readme.includes("M668"));
assert.ok(readme.includes(view.receiptSha256.slice(0, 8)), "README missing M668 receipt prefix");
assert.ok(readme.includes(full.payloadSha256.slice(0, 8)), "README missing M648 payloadSha256 prefix");
assert.ok(
  readme.includes("npx tsx scripts/run-m668-heldout-kernel-search.ts"),
  "README missing M668 rerun command",
);

console.log(
  JSON.stringify(
    {
      milestone: "M669",
      status: "CONVERGED_ZERO_DRIFT",
      m668ReceiptSha256: view.receiptSha256,
      payloadSha256: full.payloadSha256,
      overallOutcome: view.overallOutcome,
    },
    null,
    2,
  ),
);
