import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  COST_TERM_DEFINITIONS,
  decideVerdict,
  evaluateProtocolClaim,
  honestClaim,
  summarizeSamples,
} from "../src/lib/autonomous-heterogeneous-compute/m655-measured-protocol";
import {
  loadCpuMeasuredReceipt,
  verifyCpuReceiptSeal,
} from "../src/lib/autonomous-heterogeneous-compute/m658-measured-advantage-payload";

const receipt = loadCpuMeasuredReceipt();
assert.equal(verifyCpuReceiptSeal(receipt), true, "CPU receipt seal");

const raw = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m655-cpu-measured-receipt.json"), "utf8")
) as {
  receiptKind: string;
  networkLabel: string;
  gpuTpuStatus: string;
  customerSavingsStatus: string;
  billingWritesEnabled: boolean;
  autoBillingAllowed: boolean;
  autoMergeAllowed: boolean;
  heldOut: Array<{
    arms: {
      BASELINE: { fiveTerm: { compute: { status: string }; memory: { status: string }; network: { status: string }; coordination: { status: string }; overhead: { status: string } } };
      SHIYAN_COLD_START: { verdict: string; searchBudgetK: number };
      SHIYAN_MATERIAL_Z_MEMORY: { verdict: string; searchBudgetK: number };
    };
  }>;
};

assert.equal(raw.receiptKind, "MEASURED_CPU_HARDWARE");
assert.equal(raw.networkLabel, "LOOPBACK_IPC_NOT_CLUSTER_NETWORK");
assert.equal(raw.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(raw.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(raw.billingWritesEnabled, false);
assert.equal(raw.autoBillingAllowed, false);
assert.equal(raw.autoMergeAllowed, false);
assert.equal(COST_TERM_DEFINITIONS.network.label, "LOOPBACK_IPC_NOT_CLUSTER_NETWORK");

for (const row of raw.heldOut) {
  const terms = row.arms.BASELINE.fiveTerm;
  for (const key of ["compute", "memory", "network", "coordination", "overhead"] as const) {
    assert.equal(terms[key].status, "MEASURED");
  }
  assert.equal(row.arms.SHIYAN_COLD_START.searchBudgetK, row.arms.SHIYAN_MATERIAL_Z_MEMORY.searchBudgetK);
  assert.ok(
    row.arms.SHIYAN_COLD_START.verdict === "PROMOTED" ||
      row.arms.SHIYAN_COLD_START.verdict === "NOT_PROMOTED" ||
      row.arms.SHIYAN_COLD_START.verdict === "INCONCLUSIVE"
  );
}

const overlap = decideVerdict({
  baseline: summarizeSamples([10, 10.1, 9.9, 10.05, 9.95], 1),
  candidate: summarizeSamples([10.02, 9.98, 10.01, 10.0, 9.99], 2),
  oracleMatched: true,
});
assert.equal(overlap.verdict, "NOT_PROMOTED");

const probes = [
  { ...honestClaim("adv-multiplier"), derivedFromMultiplier: true },
  { ...honestClaim("adv-copied"), copiedBaselineTiming: true },
  { ...honestClaim("adv-missing-term"), missingTerm: true },
  { ...honestClaim("adv-unverified"), oracleVerified: false },
  { ...honestClaim("adv-leak"), leakedHeldOut: true },
  { ...honestClaim("adv-weak-baseline"), weakOrMismatchedBaseline: true },
  { ...honestClaim("adv-hidden-nonwin"), hiddenNonWin: true },
  { ...honestClaim("adv-fixture"), fixturePresentedAsReal: true },
  { ...honestClaim("adv-sim"), simulationPresentedAsHardware: true },
];
for (const p of probes) {
  assert.equal(evaluateProtocolClaim(p).accepted, false, p.claimId);
}
assert.equal(evaluateProtocolClaim(honestClaim("ok")).accepted, true);

const gpu = spawnSync("bash", ["hw/nvidia-gpu-runner/run.sh"], { encoding: "utf8" });
assert.equal(gpu.status, 0);
assert.match(gpu.stdout, /NOT_AVAILABLE/);

console.log(JSON.stringify({ milestone: "M655", status: "MEASURED_CPU_PROTOCOL_VERIFIED", heldOut: raw.heldOut.length }, null, 2));
