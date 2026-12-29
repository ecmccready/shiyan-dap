import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  M676_MILESTONE,
  M676_PROTOCOL_SHA256,
  M676_VERDICTS,
  evaluateM676Claim,
  honestM676Claim,
} from "../src/lib/autonomous-heterogeneous-compute/m676-waste-model-protocol";
import {
  computeM676ReceiptFromRaw,
  loadM676Receipt,
  verifyM676ReceiptSeal,
} from "../src/lib/autonomous-heterogeneous-compute/m676-waste-model";

const ROOT = process.cwd();

// 1. Verify frozen protocol JSON is unchanged
const protoPath = path.join(
  ROOT,
  "src/lib/autonomous-heterogeneous-compute/receipts/m676-waste-model-protocol.json"
);
const protoObj = JSON.parse(readFileSync(protoPath, "utf8")) as Record<string, unknown>;
assert.equal(
  sha256Canonical(protoObj),
  M676_PROTOCOL_SHA256,
  "M676 frozen protocol JSON hash must match M676_PROTOCOL_SHA256"
);

// 2. Verify receipt seal and invariants
const receipt = loadM676Receipt(ROOT);
assert.equal(verifyM676ReceiptSeal(receipt), true, "M676 receipt seal must verify");
assert.equal(receipt.milestone, M676_MILESTONE);
assert.equal(receipt.protocolSha256, M676_PROTOCOL_SHA256);
assert.equal(receipt.substrate, "CPU_LIVE");
assert.equal(receipt.blackwellSubstrate, "SIMULATION_ONLY");
assert.equal(receipt.gpuTpuStatus, "NOT_AVAILABLE");
assert.equal(receipt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
assert.equal(receipt.virtualSiliconBoundary.evidenceOnly, true);
assert.equal(receipt.virtualSiliconBoundary.canOverrideCpuGate, false);
assert.equal(receipt.virtualSiliconBoundary.liveHardwareMeasured, false);
assert.equal(receipt.blackwellSimulation.evidenceOnly, true);
assert.equal(receipt.blackwellSimulation.canOverrideCpuGate, false);
assert.equal(receipt.blackwellSimulation.liveHardwareMeasured, false);
assert.equal(receipt.blackwellSimulation.nvidiaAdvantageClaimed, false);
assert.ok(M676_VERDICTS.includes(receipt.thresholdVerdicts.overallVerdict));
assert.equal(
  receipt.thresholdVerdicts.blackwellRelianceAllowed,
  receipt.thresholdVerdicts.overallVerdict === "VALIDATED_CPU_LIVE"
);
assert.equal(
  receipt.blackwellSimulation.cpuValidationStatus,
  receipt.thresholdVerdicts.overallVerdict
);

// 3. Deterministic offline recomputation (zero timed benchmarks in CI)
const recomputed = computeM676ReceiptFromRaw(
  {
    host: receipt.host,
    elapsedMeasurementSec: receipt.elapsedMeasurementSec,
    partATrials: receipt.partAFirstRepeatFindings.rawTrials,
    partBTrials: receipt.cpuLiveScaleBreakdown.rawPartBTrials,
  },
  receipt.protocolFreezeCommit
);
assert.equal(
  recomputed.receiptSha256,
  receipt.receiptSha256,
  "Deterministic recomputation must match sealed M676 receipt SHA-256"
);

// 4. Verify dataset completeness & sensitivity boundary
assert.equal(receipt.partAFirstRepeatFindings.rawTrials.length, 30);
assert.equal(receipt.cpuLiveScaleBreakdown.rawPartBTrials.length, 66);
assert.equal(receipt.cpuLiveScaleBreakdown.fitAggregates.length, 14);
assert.equal(receipt.cpuLiveScaleBreakdown.heldOutAggregates.length, 8);
assert.equal(
  receipt.heldOutSensitivityExcludingDisturbedT8.label,
  "SENSITIVITY_ONLY_DOES_NOT_OVERRIDE_PRIMARY_VERDICT"
);
assert.ok(receipt.blackwellSimulation.scenarios.length >= 5);
assert.ok(receipt.blackwellSimulation.falsifiablePredictionsForM678.length >= 3);
for (const sc of receipt.blackwellSimulation.scenarios) {
  assert.equal(sc.substrate, "SIMULATION_ONLY");
  assert.equal(sc.evidenceOnly, true);
  assert.equal(sc.canOverrideCpuGate, false);
  assert.equal(sc.liveHardwareMeasured, false);
  assert.ok(sc.tpotMs.low <= sc.tpotMs.mid && sc.tpotMs.mid <= sc.tpotMs.high);
}

// 5. Claim evaluator checks
assert.equal(evaluateM676Claim(honestM676Claim("honest")).accepted, true);
assert.equal(
  evaluateM676Claim({ ...honestM676Claim("bad1"), leanedOnBlackwellAfterCpuMiss: true }).accepted,
  false
);
assert.equal(
  evaluateM676Claim({ ...honestM676Claim("bad2"), claimedAdvantageOverNvidia: true }).accepted,
  false
);

// 6. Doc exists and has no banned terms
const doc = readFileSync(path.join(ROOT, "docs/M676_MULTISCALE_WASTE_MODEL.md"), "utf8");
assert.ok(doc.includes(receipt.protocolFreezeCommit.slice(0, 8)));
assert.equal(new RegExp("\\b" + "lay" + "er\\b", "i").test(doc), false, "Banned term found in M676 doc");
assert.equal(new RegExp("dia" + "gnos", "i").test(doc), false, "Banned term found in M676 doc");
assert.equal(new RegExp("\\b" + "pati" + "ents?\\b", "i").test(doc), false, "Banned term found in M676 doc");

console.log(
  JSON.stringify({
    ok: true,
    milestone: M676_MILESTONE,
    overallVerdict: receipt.thresholdVerdicts.overallVerdict,
    primaryWallMapePct: receipt.heldOutPrimaryEvaluation.multiscale.wallMapePct,
    sensitivityWallMapePct: receipt.heldOutSensitivityExcludingDisturbedT8.multiscaleWallMapePct,
    receiptSha256: receipt.receiptSha256,
  })
);
