/**
 * Portable M489 CLI evaluator.
 *
 * Reproduce:
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/eval-m489-portable-experience.ts --preset portable-pack --receipt /tmp/m489-receipt.json
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/eval-m489-portable-experience.ts --workload ./workload.json --receipt /tmp/m489-receipt.json
 *   npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/eval-m489-portable-experience.ts --verify /tmp/m489-receipt.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  M489_PRESETS,
  canonicalJson,
  inspectM489Catalog,
  isIntakeRejection,
  isRecord,
  runM489PortableEvaluation,
  validateWorkloadIntake,
  verifyM489EvaluationReceipt,
  type M489PresetId,
} from "../src/lib/aethel-asset/m489-portable-experience-eval";

function argValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function printSummary(receipt: ReturnType<typeof runM489PortableEvaluation>): void {
  console.log("M489 portable accumulated-experience evaluation");
  console.log("  boundaryMode=" + receipt.boundaryMode);
  console.log("  boundaryVerified=" + String(receipt.boundaryVerified));
  console.log("  parentPid=" + String(receipt.parentPid) + " evaluatorPid=" + String(receipt.evaluatorPid));
  console.log("  receiptSha256=" + receipt.receiptSha256);
  console.log("  experienceArtifactSha256=" + receipt.experienceArtifactSha256);
  console.log("  winCount=" + String(receipt.winCount) + " nonWinCount=" + String(receipt.nonWinCount));
  console.log("  allParity=" + String(receipt.allParity));
  console.log("");
  console.log(
    [
      "workloadId",
      "role",
      "verdict",
      "armAStrategy",
      "armBStrategy",
      "armAFullCostMs",
      "armBFullCostMs",
      "netCostDeltaMs",
      "speedup",
      "parity",
      "nonWinReason",
    ].join("\t"),
  );
  for (const row of receipt.results) {
    console.log(
      [
        row.workloadId,
        row.role,
        row.verdict,
        row.armA.selectedStrategyId,
        row.armB.selectedStrategyId,
        row.costAccounting.armAFullCostCpuMs.toFixed(4),
        row.costAccounting.armBFullCostCpuMs.toFixed(4),
        row.costAccounting.netCostDeltaCpuMs.toFixed(4),
        row.costAccounting.speedupRatio.toFixed(3),
        String(row.armA.bitExactParity && row.armB.bitExactParity),
        row.nonWinReason ?? "",
      ].join("\t"),
    );
    console.log(
      "  cost fingerprint=" +
        row.costAccounting.fingerprintCpuMs.toFixed(4) +
        " lookup=" +
        row.costAccounting.lookupCpuMs.toFixed(4) +
        " selection=" +
        row.costAccounting.selectionCpuMs.toFixed(4) +
        " reload=" +
        row.costAccounting.reloadCpuMs.toFixed(4) +
        " verification=" +
        row.costAccounting.verificationCpuMs.toFixed(4) +
        " coordination=" +
        row.costAccounting.coordinationCpuMs.toFixed(4),
    );
  }
  if (receipt.nonWinRegistry.length > 0) {
    console.log("");
    console.log("non-wins (fail-closed baseline retention):");
    for (const entry of receipt.nonWinRegistry) console.log("  " + entry);
  }
}

function main(): void {
  if (hasFlag("--help") || process.argv.length <= 2) {
    const catalog = inspectM489Catalog();
    console.log("M489 portable evaluator");
    console.log("  --preset portable-pack|m488-pack|ood-nonwin-pack|custom-win-probe");
    console.log("  --workload <json-file>");
    console.log("  --receipt <out.json>");
    console.log("  --verify <receipt.json>");
    console.log("  presets=" + Object.keys(catalog.presets).join(","));
    return;
  }

  const verifyPath = argValue("--verify");
  if (verifyPath) {
    const parsed: unknown = JSON.parse(readFileSync(path.resolve(verifyPath), "utf8"));
    const verdict = verifyM489EvaluationReceipt(parsed);
    console.log("accepted=" + String(verdict.accepted));
    if (!verdict.accepted) {
      console.log("rejectionCodes=" + verdict.rejectionCodes.join(","));
      process.exit(1);
    }
    return;
  }

  let intake: unknown;
  const workloadPath = argValue("--workload");
  const preset = argValue("--preset");
  if (workloadPath) {
    const raw = readFileSync(path.resolve(workloadPath), "utf8");
    const parsed: unknown = JSON.parse(raw);
    intake = isRecord(parsed) && (parsed.workloads !== undefined || parsed.presetId !== undefined) ? parsed : { workloads: parsed };
  } else if (preset) {
    if (!(preset in M489_PRESETS)) {
      throw new Error("unknown preset " + preset);
    }
    intake = { presetId: preset as M489PresetId };
  } else {
    intake = { presetId: "portable-pack" };
  }

  const checked = validateWorkloadIntake(intake);
  if (isIntakeRejection(checked)) {
    console.error(checked.errorCode + ": " + checked.reasons.join("; "));
    process.exit(1);
  }

  const receipt = runM489PortableEvaluation({
    intake: checked,
    boundaryMode: "FRESH_PROCESS_COLD_RESTART",
    repoRoot: process.cwd(),
  });
  const verdict = verifyM489EvaluationReceipt(receipt);
  if (!verdict.accepted) {
    throw new Error("receipt self-check failed: " + verdict.rejectionCodes.join(","));
  }
  printSummary(receipt);
  const receiptPath = argValue("--receipt");
  if (receiptPath) {
    writeFileSync(path.resolve(receiptPath), canonicalJson(receipt) + "\n", "utf8");
    console.log("wrote receipt " + receiptPath);
  }
}

main();
