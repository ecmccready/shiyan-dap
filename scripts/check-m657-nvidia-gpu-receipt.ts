import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  importGpuReceipt,
  loadCommittedGpuReceipt,
  loadFixtureGpuReceipt,
} from "../src/lib/autonomous-heterogeneous-compute/m657-nvidia-gpu-receipt";
import { evaluateProtocolClaim, honestClaim } from "../src/lib/autonomous-heterogeneous-compute/m655-measured-protocol";

const run = spawnSync("bash", ["hw/nvidia-gpu-runner/run.sh"], { encoding: "utf8" });
assert.equal(run.status, 0, run.stderr);
assert.match(run.stdout, /NOT_AVAILABLE/);
assert.doesNotMatch(run.stdout, /MEASURED/);

const committed = importGpuReceipt(loadCommittedGpuReceipt());
assert.equal(committed.acceptedAsRealEvidence, false);
assert.ok(committed.rejectionCodes.includes("GPU_NOT_AVAILABLE_NOT_REAL_EVIDENCE"));

const fixture = importGpuReceipt(loadFixtureGpuReceipt());
assert.equal(fixture.acceptedAsRealEvidence, false);
assert.ok(fixture.rejectionCodes.includes("FIXTURE_PRESENTED_AS_REAL_REJECTED"));

const forged = importGpuReceipt({
  receiptKind: "MEASURED_GPU_HARDWARE",
  status: "MEASURED",
  evidenceClass: "OWNER_RUN_GPU_MEASUREMENT",
  independentValidation: true,
  device: { model: "forged" },
  arms: { BASELINE: {}, SHIYAN_COLD_START: {}, SHIYAN_MATERIAL_Z_MEMORY: {} },
  verification: { shiyanMatched: true, cublasMatched: true },
  receiptSha256: "00",
});
assert.equal(forged.acceptedAsRealEvidence, false);

const runner = readFileSync("hw/nvidia-gpu-runner/run_gpu.py", "utf8");
assert.ok(runner.includes("SHIYAN_COLD_START"));
assert.ok(runner.includes("SHIYAN_MATERIAL_Z_MEMORY"));
assert.ok(runner.includes("CATALOG"));
assert.ok(runner.includes("ranked"));
assert.ok(runner.includes("SEARCH_BUDGET_K"));
assert.ok(readFileSync("hw/nvidia-gpu-runner/gemm_compare.cu", "utf8").includes("tiled_t32"));
assert.ok(readFileSync("hw/nvidia-gpu-runner/gemm_compare.cu", "utf8").includes("naive_sgemm"));

assert.equal(evaluateProtocolClaim({ ...honestClaim("gpu-none"), gpuResultWithoutDevice: true }).accepted, false);
assert.equal(evaluateProtocolClaim({ ...honestClaim("gpu-fix"), fixturePresentedAsReal: true }).accepted, false);

console.log(JSON.stringify({ milestone: "M657", status: "GPU_NOT_AVAILABLE_VERIFIED", runner: "NOT_AVAILABLE" }, null, 2));
