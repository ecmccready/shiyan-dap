import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { evaluateProtocolClaim, honestClaim } from "../src/lib/autonomous-heterogeneous-compute/m655-measured-protocol";
import {
  M583_M595_LINK_DECISION,
  verifyMeasuredMemory,
  type SealedMeasuredMemory,
} from "../src/lib/autonomous-heterogeneous-compute/m656-measured-memory";
import { loadCpuMeasuredReceipt, verifyCpuReceiptSeal } from "../src/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";

const receipt = loadCpuMeasuredReceipt();
assert.equal(verifyCpuReceiptSeal(receipt), true);

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m655-cpu-measured-receipt.json"), "utf8")
) as {
  policy: { heldOutSeedKnownToPolicy: boolean };
  policySha256: string;
  heldOutSeedAfterFreeze: number;
  heldOutSeedSource: string;
  freezeOrder: Array<{ step: number; event: string }>;
  host: { openblas: string; openblasThreads: number };
  frozenBaselines: Record<string, string>;
  memory: SealedMeasuredMemory;
  heldOut: Array<{
    workloadId: string;
    disjointFromTuning: boolean;
    arms: {
      BASELINE: unknown;
      SHIYAN_COLD_START: { searchBudgetK: number; constructionCostMs: number; lookupMs: number };
      SHIYAN_MATERIAL_Z_MEMORY: { searchBudgetK: number; constructionCostMs: number; lookupMs: number; memoryBuildShareMs: number };
    };
  }>;
  memoryConclusion: string;
  m583M595Link: { linked: boolean };
};

assert.equal(raw.policy.heldOutSeedKnownToPolicy, false);
assert.equal(raw.heldOutSeedSource, "crypto.randomInt after policy and memory freeze");
assert.ok(Number.isInteger(raw.heldOutSeedAfterFreeze) && raw.heldOutSeedAfterFreeze > 0);
assert.deepEqual(
  raw.freezeOrder.map((s) => s.event),
  ["POLICY_HASHED", "MEMORY_HASHED", "FREEZE_BUNDLE_HASHED", "HELD_OUT_SEED_DRAWN", "HELD_OUT_WORKLOADS_GENERATED"]
);
assert.ok(raw.host.openblas.includes("OpenBLAS"));
assert.equal(raw.host.openblasThreads, 1);
assert.equal(raw.frozenBaselines.gemm, "openblas_dgemm");
assert.equal(raw.frozenBaselines["repeat-gemm"], "openblas_dgemm");
assert.equal(raw.memory.populatedFromHeldOut, false);
assert.equal(raw.memory.m583M595Linked, false);
assert.equal(raw.memory.source, "MEASURED_CPU_TUNING_RUNS");
assert.equal(M583_M595_LINK_DECISION.linked, false);
assert.equal(raw.m583M595Link.linked, false);
assert.equal(verifyMeasuredMemory(raw.memory), true);

const tuning = new Set(raw.memory.tuningWorkloadIds);
for (const row of raw.heldOut) {
  assert.equal(tuning.has(row.workloadId), false, "held-out id leaked into tuning memory");
  assert.equal(row.disjointFromTuning, true);
  assert.ok(row.arms.BASELINE);
  assert.ok(row.arms.SHIYAN_COLD_START);
  assert.ok(row.arms.SHIYAN_MATERIAL_Z_MEMORY);
  assert.equal(row.arms.SHIYAN_COLD_START.searchBudgetK, 3);
  assert.equal(row.arms.SHIYAN_MATERIAL_Z_MEMORY.searchBudgetK, 3);
  assert.ok(row.arms.SHIYAN_MATERIAL_Z_MEMORY.lookupMs >= 0);
  assert.ok(row.arms.SHIYAN_MATERIAL_Z_MEMORY.memoryBuildShareMs > 0);
  assert.ok(row.arms.SHIYAN_MATERIAL_Z_MEMORY.constructionCostMs > row.arms.SHIYAN_COLD_START.constructionCostMs);
}

assert.ok(["HELPED", "DID_NOT_HELP", "INCONCLUSIVE"].includes(raw.memoryConclusion));

const probes = [
  { ...honestClaim("mem-leak"), memoryLeakFromHeldOut: true },
  { ...honestClaim("mem-uncharged"), unchargedMemoryCost: true },
  { ...honestClaim("mem-budget"), unequalSearchBudget: true },
  { ...honestClaim("mem-arm"), missingArm: true },
];
for (const p of probes) assert.equal(evaluateProtocolClaim(p).accepted, false, p.claimId);

console.log(
  JSON.stringify(
    {
      milestone: "M656",
      status: "UNSEEN_MEMORY_ABLATION_VERIFIED",
      memoryConclusion: raw.memoryConclusion,
      heldOut: raw.heldOut.length,
    },
    null,
    2
  )
);
