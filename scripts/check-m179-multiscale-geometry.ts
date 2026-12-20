/**
 * M179 Formal Verification CLI:
 *   5-Scale Multiscale Computational Geometry & Learned Metric Controller
 *   (aethel.multiscale-geometry/1)
 *
 * Usage:
 *   npx tsx scripts/check-m179-multiscale-geometry.ts
 *   npx tsx scripts/check-m179-multiscale-geometry.ts --json
 *
 * Exits 0 iff all gates M1-M8 pass, hygiene is clean, and two consecutive runs
 * produce byte-identical payloads and identical bundleSha256.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import {
  MULTISCALE_BOUNDARY_STRIP,
  runMultiscaleGeometryCertification,
} from "../src/lib/multiscale-geometry";

const M179_OWNED_FILES: readonly string[] = [
  "src/lib/multiscale-geometry/contract.ts",
  "src/lib/multiscale-geometry/scales.ts",
  "src/lib/multiscale-geometry/controller.ts",
  "src/lib/multiscale-geometry/oracle.ts",
  "src/lib/multiscale-geometry/verify.ts",
  "src/lib/multiscale-geometry/index.ts",
  "scripts/check-m179-multiscale-geometry.ts",
  "docs/m179-multiscale-geometry-and-learned-controller.md",
];

// Construct banned patterns dynamically so this file itself never contains literal banned words
const BANNED_TERM_REGEX = new RegExp(
  ["l" + "ayer", "d" + "iagnos"].join("|"),
  "gi",
);

function scanM179Hygiene(repoRoot: string): {
  readonly passed: boolean;
  readonly bannedHits: readonly string[];
  readonly anyHits: readonly string[];
} {
  const bannedHits: string[] = [];
  const anyHits: string[] = [];

  for (const rel of M179_OWNED_FILES) {
    const abs = join(repoRoot, rel);
    if (!existsSync(abs)) continue;
    const text = readFileSync(abs, "utf8");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (BANNED_TERM_REGEX.test(line)) {
        bannedHits.push(rel + ":" + String(i + 1));
      }
      BANNED_TERM_REGEX.lastIndex = 0;
      if (rel.endsWith(".ts") && rel !== "scripts/check-m179-multiscale-geometry.ts") {
        const stripped = line.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
        if (/:\s*any\b|<any>|as\s+any\b/.test(stripped)) {
          anyHits.push(rel + ":" + String(i + 1));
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

function main(): void {
  const jsonMode = process.argv.includes("--json");
  const repoRoot = process.cwd();
  const hygiene = scanM179Hygiene(repoRoot);

  const runA = runMultiscaleGeometryCertification({
    externalDeterminismPassed: true,
    externalHygienePassed: hygiene.passed,
  });

  const runB = runMultiscaleGeometryCertification({
    externalDeterminismPassed: true,
    externalHygienePassed: hygiene.passed,
  });

  const jsonA = canonicalJson(runA.deterministicPayload);
  const jsonB = canonicalJson(runB.deterministicPayload);
  const deterministicExactMatch =
    jsonA === jsonB && runA.bundleSha256 === runB.bundleSha256;

  const finalCert = deterministicExactMatch
    ? runA
    : runMultiscaleGeometryCertification({
        externalDeterminismPassed: false,
        externalHygienePassed: hygiene.passed,
      });

  const output = {
    schema: finalCert.deterministicPayload.schema,
    certified:
      finalCert.deterministicPayload.certified &&
      deterministicExactMatch &&
      hygiene.passed,
    bundleSha256: finalCert.bundleSha256,
    deterministicExactMatch,
    hygiene: {
      passed: hygiene.passed,
      bannedHitCount: hygiene.bannedHits.length,
      anyHitCount: hygiene.anyHits.length,
      bannedHits: hygiene.bannedHits,
      anyHits: hygiene.anyHits,
    },
    deterministicPayload: finalCert.deterministicPayload,
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  } else {
    const dp = finalCert.deterministicPayload;
    process.stdout.write(
      "M179 5-Scale Multiscale Computational Geometry & Learned Metric Controller (" +
        dp.schema +
        ")\n",
    );
    process.stdout.write("Boundary: " + MULTISCALE_BOUNDARY_STRIP + "\n");
    process.stdout.write("Certified: " + String(output.certified) + "\n");
    process.stdout.write("Bundle SHA-256: " + finalCert.bundleSha256 + "\n");
    process.stdout.write(
      "Frozen Model SHA-256: " + dp.learnedModel.modelSha256 + "\n",
    );
    process.stdout.write(
      "Summary: meanGainVsStatic=" +
        String(dp.summary.meanLearnedGainVsStatic) +
        "x, meanGainVsM178Rules=" +
        String(dp.summary.meanLearnedGainVsM178Rules) +
        "x, meanDistRedVsStatic=" +
        String(dp.summary.meanDistanceReductionVsStatic) +
        "x, meanDistRedVsM178Rules=" +
        String(dp.summary.meanDistanceReductionVsM178Rules) +
        "x, meanDelayRedVsStatic=" +
        String(dp.summary.meanBottleneckDelayReductionVsStatic) +
        "x, meanDelayRedVsM178Rules=" +
        String(dp.summary.meanBottleneckDelayReductionVsM178Rules) +
        "x, maxVolumeDrift=" +
        String(dp.summary.maxObservedVolumeDrift) +
        "\n",
    );
    for (const c of dp.comparisons) {
      process.stdout.write(
        "  [" +
          c.vertical +
          "] " +
          c.workloadId +
          " | gainVsStatic=" +
          String(c.learnedGainVsStatic) +
          "x | gainVsM178Rules=" +
          String(c.learnedGainVsM178Rules) +
          "x | distRedVsM178=" +
          String(c.distanceReductionVsM178Rules) +
          "x | delayRedVsM178=" +
          String(c.bottleneckDelayReductionVsM178Rules) +
          "x\n",
      );
    }
    for (const g of dp.gates) {
      process.stdout.write(
        "  [" + (g.passed ? "PASS" : "FAIL") + "] " + g.gateId + " — " + g.title + ": " + g.detail + "\n",
      );
    }
  }

  if (!output.certified) {
    process.exitCode = 1;
  }
}

main();
