#!/usr/bin/env node
/**
 * aethel-eval — standalone CLI for the M490 portable experience evaluator.
 *
 *   aethel-eval run --input ./my-workload.json --receipt ./receipt.json
 *   aethel-eval verify ./receipt.json
 *   aethel-eval pack-info
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  M490_MAX_JSON_BYTES,
  canonicalJson,
  evaluateWorkloads,
  inspectPack,
  isIntakeRejection,
  validateWorkloadIntake,
  verifyReceipt,
} from "./evaluator.mjs";

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function printHelp() {
  const info = inspectPack();
  console.log("aethel-eval — standalone CPU_LIVE accumulated-experience evaluator");
  console.log("  aethel-eval run --input ./my-workload.json --receipt ./receipt.json");
  console.log("  aethel-eval verify ./receipt.json");
  console.log("  aethel-eval pack-info");
  console.log("  honesty: " + info.honesty.customerSavingsStatus);
}

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function readJsonFile(filePath, maxBytes) {
  const resolved = path.resolve(filePath);
  const st = statSync(resolved);
  if (st.size > maxBytes) {
    fail("PAYLOAD_TOO_LARGE_FAIL_CLOSED: JSON exceeds " + String(maxBytes) + " bytes");
  }
  const raw = readFileSync(resolved, "utf8");
  try {
    return JSON.parse(raw);
  } catch {
    fail("INVALID_JSON_FAIL_CLOSED: malformed JSON in " + resolved);
  }
}

function printSummary(receipt) {
  console.log("M490 standalone accumulated-experience evaluation");
  console.log("  boundaryMode=" + receipt.boundaryMode);
  console.log("  boundaryVerified=" + String(receipt.boundaryVerified));
  console.log("  parentPid=" + String(receipt.parentPid) + " evaluatorPid=" + String(receipt.evaluatorPid));
  console.log("  receiptSha256=" + receipt.receiptSha256);
  console.log("  winCount=" + String(receipt.winCount) + " nonWinCount=" + String(receipt.nonWinCount));
  console.log("  allParity=" + String(receipt.allParity));
  console.log("  customerSavingsStatus=" + receipt.honesty.customerSavingsStatus);
  for (const row of receipt.results) {
    console.log(
      [
        row.workloadId,
        row.role,
        row.verdict,
        "A=" + row.costAccounting.armAFullCostCpuMs.toFixed(4),
        "B=" + row.costAccounting.armBFullCostCpuMs.toFixed(4),
        row.nonWinReason ?? "",
      ].join("\t"),
    );
  }
}

function main() {
  const cmd = process.argv[2];
  if (!cmd || cmd === "--help" || cmd === "-h") {
    printHelp();
    return;
  }
  if (cmd === "pack-info") {
    console.log(JSON.stringify(inspectPack(), null, 2));
    return;
  }
  if (cmd === "verify") {
    const receiptPath = process.argv[3];
    if (!receiptPath) fail("usage: aethel-eval verify ./receipt.json");
    const parsed = readJsonFile(receiptPath, M490_MAX_JSON_BYTES * 4);
    const verdict = verifyReceipt(parsed);
    console.log("accepted=" + String(verdict.accepted));
    if (!verdict.accepted) {
      console.log("rejectionCodes=" + verdict.rejectionCodes.join(","));
      process.exit(1);
    }
    console.log("receiptSha256=" + parsed.receiptSha256);
    return;
  }
  if (cmd === "run") {
    const inputPath = argValue("--input");
    const receiptPath = argValue("--receipt");
    if (!inputPath) fail("usage: aethel-eval run --input ./my-workload.json --receipt ./receipt.json");
    const intake = readJsonFile(inputPath, M490_MAX_JSON_BYTES);
    const checked = validateWorkloadIntake(intake);
    if (isIntakeRejection(checked)) {
      fail(checked.errorCode + ": " + checked.reasons.join("; "));
    }
    const receipt = evaluateWorkloads(intake, {
      boundaryMode: "FRESH_PROCESS_COLD_RESTART",
    });
    const verdict = verifyReceipt(receipt);
    if (!verdict.accepted) {
      fail("receipt self-check failed: " + verdict.rejectionCodes.join(","));
    }
    printSummary(receipt);
    if (receiptPath) {
      writeFileSync(path.resolve(receiptPath), canonicalJson(receipt) + "\n", "utf8");
      console.log("wrote receipt " + receiptPath);
    }
    return;
  }
  fail("unknown command " + cmd);
}

main();
