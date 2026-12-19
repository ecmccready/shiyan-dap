/**
 * M175 — Cross-Family Generalization v2 certification runner (aethel.generalization-v2/1).
 *
 * Executes two independent certification passes to verify byte-identical deterministicPayload and
 * bundleSha256 (gate X7), scans all M175 source/doc files for banned terms and TypeScript any
 * (gate X8), and reports live measured host CPU calibration telemetry separately.
 *
 * Usage:
 *   npx tsx scripts/check-m175-generalization-v2.ts
 *   npx tsx scripts/check-m175-generalization-v2.ts --json
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import {
  GENERALIZATION_V2_BOUNDARY_STRIP,
  runGeneralizationV2Certification,
} from "../src/lib/execution-generalization-v2";

const M175_FILES: readonly string[] = [
  "src/lib/execution-generalization-v2/contract.ts",
  "src/lib/execution-generalization-v2/oracles.ts",
  "src/lib/execution-generalization-v2/workloads.ts",
  "src/lib/execution-generalization-v2/transfer.ts",
  "src/lib/execution-generalization-v2/calibration.ts",
  "src/lib/execution-generalization-v2/verify.ts",
  "src/lib/execution-generalization-v2/index.ts",
  "scripts/check-m175-generalization-v2.ts",
  "docs/m175-cross-family-generalization-v2.md",
];

function scanM175Hygiene(repoRoot: string): {
  readonly passed: boolean;
  readonly bannedHits: readonly string[];
  readonly anyHits: readonly string[];
} {
  const bannedPattern = new RegExp(["la", "yer"].join("") + "|" + ["diag", "nos"].join(""), "i");
  const anyPattern = /(?:^|[^A-Za-z0-9_])any(?:s*[;,)]}>|=]|s*$)/;
  const bannedHits: string[] = [];
  const anyHits: string[] = [];

  for (const relPath of M175_FILES) {
    const absPath = resolve(repoRoot, relPath);
    const content = readFileSync(absPath, "utf8");
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (bannedPattern.test(line)) {
        bannedHits.push(relPath + ":" + String(i + 1));
      }
      if (relPath.endsWith(".ts") && anyPattern.test(line)) {
        // Ignore prose comments when checking TypeScript any annotations.
        const trimmed = line.trim();
        if (!trimmed.startsWith("*") && !trimmed.startsWith("//")) {
          anyHits.push(relPath + ":" + String(i + 1));
        }
      }
    }
  }

  return {
    passed: bannedHits.length === 0 && anyHits.length === 0,
    bannedHits,
    anyHits,
  };
}

async function main(): Promise<void> {
  const jsonMode = process.argv.includes("--json");
  const repoRoot = process.cwd();
  const hygiene = scanM175Hygiene(repoRoot);

  const runA = await runGeneralizationV2Certification({
    calibrationRepeats: 12,
    externalHygienePassed: hygiene.passed,
    externalDeterminismPassed: true,
  });

  const runB = await runGeneralizationV2Certification({
    calibrationRepeats: 12,
    externalHygienePassed: hygiene.passed,
    externalDeterminismPassed: true,
  });

  const jsonA = canonicalJson(runA.deterministicPayload);
  const jsonB = canonicalJson(runB.deterministicPayload);
  const deterministicExactMatch = jsonA === jsonB && runA.bundleSha256 === runB.bundleSha256;

  const finalCert = deterministicExactMatch
    ? runA
    : await runGeneralizationV2Certification({
        calibrationRepeats: 12,
        externalHygienePassed: hygiene.passed,
        externalDeterminismPassed: false,
      });

  const output = {
    schema: finalCert.deterministicPayload.schema,
    certified: finalCert.deterministicPayload.certified && deterministicExactMatch && hygiene.passed,
    bundleSha256: finalCert.bundleSha256,
    deterministicExactMatch,
    hygiene: {
      passed: hygiene.passed,
      bannedHitCount: hygiene.bannedHits.length,
      anyHitCount: hygiene.anyHits.length,
    },
    deterministicPayload: finalCert.deterministicPayload,
    liveHostCalibrationTelemetry: finalCert.liveHostCalibrationTelemetry,
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  } else {
    const dp = finalCert.deterministicPayload;
    const cal = finalCert.liveHostCalibrationTelemetry;
    process.stdout.write("M175 Cross-Family Generalization v2 (" + dp.schema + ")\n");
    process.stdout.write("Boundary: " + GENERALIZATION_V2_BOUNDARY_STRIP + "\n");
    process.stdout.write("Certified: " + String(output.certified) + "\n");
    process.stdout.write("Bundle SHA-256: " + finalCert.bundleSha256 + "\n");
    process.stdout.write("Transfer Model SHA-256: " + dp.transferModel.modelSha256 + "\n");
    process.stdout.write(
      "Held-Out Zero-Shot Summary: meanImprovement=" +
        String(dp.meanImprovementRatioVsBaseline) +
        "x, minImprovement=" +
        String(dp.minImprovementRatioVsBaseline) +
        "x, maxRegret=" +
        String(dp.maxRegretVsOracleBest) +
        ", oracleBestHits=" +
        String(dp.oracleBestHitCount) +
        "/" +
        String(dp.heldOutEvaluations.length) +
        ", independentOracles=" +
        String(dp.independentOraclePassCount) +
        "/" +
        String(dp.independentOracleTotalCount) +
        "\n",
    );
    process.stdout.write(
      "Live Host CPU Calibration: totalWallMs=" +
        String(cal.totalMeasuredWallMs) +
        ", baselineWallMs=" +
        String(cal.baselineTotalWallMs) +
        ", zeroShotWallMs=" +
        String(cal.zeroShotTotalWallMs) +
        ", wallSpeedup=" +
        String(cal.realWallSpeedupRatio) +
        "x, cpuSpeedup=" +
        String(cal.realCpuSpeedupRatio) +
        "x, spearman=" +
        String(cal.spearmanRankCorrelation) +
        ", concordance=" +
        String(cal.pairwiseMonotonicConcordance) +
        ", beatsOrMatches=" +
        String(cal.zeroShotBeatsOrMatchesBaselineCount) +
        "/" +
        String(cal.totalHeldOutInstances) +
        "\n",
    );
    for (const gate of dp.gates) {
      process.stdout.write(
        "  [" + (gate.passed ? "PASS" : "FAIL") + "] " + gate.id + " " + gate.name + " — " + gate.summary + "\n",
      );
    }
  }

  process.exit(output.certified ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write((err instanceof Error ? err.stack ?? err.message : String(err)) + "\n");
  process.exit(1);
});
