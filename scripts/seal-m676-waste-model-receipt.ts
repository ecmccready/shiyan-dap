import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { computeM676ReceiptFromRaw } from "../src/lib/autonomous-heterogeneous-compute/m676-waste-model";

const ROOT = process.cwd();
const rawPath = process.argv[2] ?? "/tmp/m676-raw-measurements.json";
const freezeCommit = process.argv[3] ?? "1ac937238b4247b05d05d2c40d4d419e845b2b0b";

const raw = JSON.parse(readFileSync(rawPath, "utf8"));
const receipt = computeM676ReceiptFromRaw(raw, freezeCommit);
const outPath = path.join(
  ROOT,
  "src/lib/autonomous-heterogeneous-compute/receipts/m676-waste-model-receipt.json"
);
writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");

console.log(
  JSON.stringify(
    {
      sealed: true,
      receiptSha256: receipt.receiptSha256,
      overallVerdict: receipt.thresholdVerdicts.overallVerdict,
      thresholds: receipt.thresholdVerdicts,
      primaryWallMape: {
        multiscale: receipt.heldOutPrimaryEvaluation.multiscale.wallMapePct,
        constantShare: receipt.heldOutPrimaryEvaluation.constantShareBaseline.wallMapePct,
        plainRoofline: receipt.heldOutPrimaryEvaluation.plainRooflineBaseline.wallMapePct,
      },
      primaryPhaseMeanMape: {
        multiscale: receipt.heldOutPrimaryEvaluation.multiscale.phaseMeanMapePct,
        constantShare: receipt.heldOutPrimaryEvaluation.constantShareBaseline.phaseMeanMapePct,
        plainRoofline: receipt.heldOutPrimaryEvaluation.plainRooflineBaseline.phaseMeanMapePct,
      },
      primaryDominantAcc: {
        multiscale: receipt.heldOutPrimaryEvaluation.multiscale.dominantPhaseAccuracy,
        constantShare: receipt.heldOutPrimaryEvaluation.constantShareBaseline.dominantPhaseAccuracy,
        plainRoofline: receipt.heldOutPrimaryEvaluation.plainRooflineBaseline.dominantPhaseAccuracy,
      },
      sensitivityExclT8: receipt.heldOutSensitivityExcludingDisturbedT8,
      heldOutRows: receipt.heldOutPrimaryEvaluation.multiscale.rows,
      fittedParameters: receipt.fittedParameters,
    },
    null,
    2
  )
);
