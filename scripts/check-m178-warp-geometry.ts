/**
 * M178 Formal Verification CLI:
 *   Dynamic Computational Geometry (aethel.warp-geometry/1)
 *   + Injectable Postgres Production Adapters (aethel.postgres-adapters/1)
 *
 * Usage:
 *   npx tsx scripts/check-m178-warp-geometry.ts
 *   npx tsx scripts/check-m178-warp-geometry.ts --json
 *
 * Exits 0 iff all gates W1-W8 pass, hygiene is clean, and two consecutive runs
 * produce byte-identical payloads and identical bundleSha256.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson } from "../src/lib/aethel-v1/sha256";
import {
  WARP_BOUNDARY_STRIP,
  runWarpGeometryCertification,
} from "../src/lib/warp-geometry";

const M178_OWNED_FILES: readonly string[] = [
  "src/lib/warp-geometry/contract.ts",
  "src/lib/warp-geometry/metric.ts",
  "src/lib/warp-geometry/engine.ts",
  "src/lib/warp-geometry/oracle.ts",
  "src/lib/warp-geometry/verify.ts",
  "src/lib/warp-geometry/index.ts",
  "src/lib/production-adapters/sql-executor.ts",
  "src/lib/production-adapters/postgres-execution-repository.ts",
  "src/lib/production-adapters/postgres-design-network-registry.ts",
  "src/lib/production-adapters/index.ts",
  "scripts/check-m178-warp-geometry.ts",
  "docs/m178-warp-geometry-and-postgres-adapters.md",
];

// Construct banned patterns dynamically so this file itself never contains literal banned words
const BANNED_TERM_REGEX = new RegExp(
  ["l" + "ayer", "d" + "iagnos"].join("|"),
  "gi",
);

function scanM178Hygiene(repoRoot: string): {
  readonly passed: boolean;
  readonly bannedHits: readonly string[];
  readonly anyHits: readonly string[];
} {
  const bannedHits: string[] = [];
  const anyHits: string[] = [];

  for (const rel of M178_OWNED_FILES) {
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
      if (rel.endsWith(".ts") && rel !== "scripts/check-m178-warp-geometry.ts") {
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

async function main(): Promise<void> {
  const jsonMode = process.argv.includes("--json");
  const repoRoot = process.cwd();
  const hygiene = scanM178Hygiene(repoRoot);

  const runA = await runWarpGeometryCertification({
    externalDeterminismPassed: true,
    externalHygienePassed: hygiene.passed,
  });

  const runB = await runWarpGeometryCertification({
    externalDeterminismPassed: true,
    externalHygienePassed: hygiene.passed,
  });

  const jsonA = canonicalJson(runA.deterministicPayload);
  const jsonB = canonicalJson(runB.deterministicPayload);
  const deterministicExactMatch = jsonA === jsonB && runA.bundleSha256 === runB.bundleSha256;

  const finalCert = deterministicExactMatch
    ? runA
    : await runWarpGeometryCertification({
        externalDeterminismPassed: false,
        externalHygienePassed: hygiene.passed,
      });

  const output = {
    schema: finalCert.deterministicPayload.schema,
    certified:
      finalCert.deterministicPayload.certified && deterministicExactMatch && hygiene.passed,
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
    process.stdout.write("M178 Dynamic Computational Geometry & Postgres Production Adapters (" + dp.schema + ")\n");
    process.stdout.write("Boundary: " + WARP_BOUNDARY_STRIP + "\n");
    process.stdout.write("Certified: " + String(output.certified) + "\n");
    process.stdout.write("Bundle SHA-256: " + finalCert.bundleSha256 + "\n");
    process.stdout.write(
      "Summary: meanWarpGainVsStatic=" +
        String(dp.summary.meanWarpGainVsStatic) +
        "x, meanWarpGainVsScheduler=" +
        String(dp.summary.meanWarpGainVsScheduler) +
        "x, meanDistReductionVsStatic=" +
        String(dp.summary.meanEffectiveDistanceReductionVsStatic) +
        "x, meanPostBottleneckDelayReductionVsStatic=" +
        String(dp.summary.meanPostBottleneckDelayReductionVsStatic) +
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
          String(c.warpGainVsStatic) +
          "x | gainVsScheduler=" +
          String(c.warpGainVsScheduler) +
          "x | distRedVsStatic=" +
          String(c.effectiveDistanceReductionVsStatic) +
          "x | postBottleneckRed=" +
          String(c.postBottleneckDelayReductionVsStatic) +
          "x\n",
      );
    }
    for (const g of dp.gates) {
      process.stdout.write(
        "  " + g.id + " [" + (g.passed ? "PASS" : "FAIL") + "] " + g.title + " — " + g.detail + "\n",
      );
    }
  }

  process.exitCode = output.certified ? 0 : 1;
}

main().catch((err) => {
  process.stderr.write("M178 check failed: " + String(err) + "\n");
  process.exit(1);
});
