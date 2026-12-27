/**
 * M492 verification suite: 3-Way Out-of-Range Extrapolation Benchmark.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M492_CONTRACT,
  runM492OodExtrapolationBenchmark,
  verifyM492BenchmarkManifest,
} from "../src/lib/production-launch/m492-ood-extrapolation-benchmark";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/production-launch/m492-ood-extrapolation-benchmark.ts",
  "scripts/check-m492-ood-extrapolation-benchmark.ts",
];

function run(): void {
  const m1 = runM492OodExtrapolationBenchmark();
  const m2 = runM492OodExtrapolationBenchmark();
  assert.equal(m1.contract, M492_CONTRACT);
  assert.equal(m1.m492BenchmarkManifestSha256, m2.m492BenchmarkManifestSha256, "deterministic across runs");
  assert.equal(m1.probeCount, 16, "exact 16 M449 out-of-range probes");
  assert.equal(m1.perClass.length, 4);
  assert.equal(m1.exactZeroInteriorDrift, true, "exact 0.0 interior drift");
  assert.equal(Math.abs(m1.overall.unguardedRmse - 0.310937696955) < 1e-9, true, "unguarded matches M449 0.3109");
  assert.equal(Math.abs(m1.overall.m479GuardRmse - 0.302750152031) < 1e-9, true, "M479 clamp matches 0.3028");
  assert.equal(
    m1.learningEvidence.length,
    m1.notPromotedScopes.length,
    "every NOT_PROMOTED scope preserved in learningEvidence",
  );
  for (const s of [m1.overall, ...m1.perClass]) {
    const wins = s.logTailBeatsUnguarded && s.logTailBeatsPureLinear && s.logTailBeatsGlobalNonlinear;
    assert.equal(s.promotion === "PROMOTED", wins, "promotion rule enforced for " + s.scopeId);
  }
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(m1.honesty.evidenceOnly, true);
  assert.equal(verifyM492BenchmarkManifest(m1).accepted, true);
  const tampered = verifyM492BenchmarkManifest({ ...m1, overall: { ...m1.overall, promotion: "PROMOTED" } });
  if (m1.overall.promotion !== "PROMOTED") assert.equal(tampered.accepted, false, "promotion overclaim rejected");
  const tamperedSeal = verifyM492BenchmarkManifest({ ...m1, probeCount: 15 });
  assert.equal(tamperedSeal.accepted, false, "seal tamper rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of TOUCHED) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  const fmt = (s: typeof m1.overall) => ({
    scopeId: s.scopeId,
    logTailRmse: s.logTailRmse,
    unguardedRmse: s.unguardedRmse,
    m479GuardRmse: s.m479GuardRmse,
    pureLinearRmse: s.pureLinearRmse,
    globalNonlinearRmse: s.globalNonlinearRmse,
    promotion: s.promotion,
  });
  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m1.milestone,
        manifestSha256: m1.m492BenchmarkManifestSha256,
        interiorEnvelopeProbeCount: m1.interiorEnvelopeProbeCount,
        exteriorEnvelopeProbeCount: m1.exteriorEnvelopeProbeCount,
        overall: fmt(m1.overall),
        perClass: m1.perClass.map(fmt),
        exteriorOnlyOverall: fmt(m1.exteriorOnlyOverall),
        promotedScopes: m1.promotedScopes,
        notPromotedScopes: m1.notPromotedScopes,
        learningEvidenceCount: m1.learningEvidence.length,
        rows: m1.rows.map((r) => [r.probeId, r.envelopeRegion, r.targetCostRatio, r.logTailPredicted, r.unguardedPredicted, r.m479GuardPredicted]),
      },
      null,
      2,
    ),
  );
}

run();
