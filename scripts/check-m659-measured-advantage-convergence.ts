import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildM648HeterogeneousComputeResponse } from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";
import { buildMeasuredAdvantageView } from "../src/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";

const ROOT = process.cwd();
const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
assert.equal(/layer|diagnos/i.test(readme), false, "README banned term");
assert.ok(readme.includes("M655"));
assert.ok(readme.includes("modelled"));
assert.ok(readme.includes("NOT_AVAILABLE"));
assert.ok(readme.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"));
assert.ok(readme.includes("bash hw/nvidia-gpu-runner/run.sh"));
assert.ok(
  readme.includes(
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".'
  )
);

const view = buildMeasuredAdvantageView();
assert.ok(readme.includes(view.cpuReceiptSha256.slice(0, 8)));
const full = buildM648HeterogeneousComputeResponse(null);
assert.ok(readme.includes(full.payloadSha256.slice(0, 8)));

const page = readFileSync(path.join(ROOT, "src/app/heterogeneous-compute/page.tsx"), "utf8");
const pageExports = Array.from(
  page.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_]+)/gm)
).map((m) => m[1]);
for (const name of pageExports) {
  assert.ok(["dynamic", "metadata", "HeterogeneousComputePage"].includes(name), name);
}

console.log(JSON.stringify({ milestone: "M659", status: "CONVERGED_ZERO_DRIFT", payloadSha256: full.payloadSha256 }, null, 2));
