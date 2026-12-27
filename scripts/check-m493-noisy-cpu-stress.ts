/**
 * M493 verification suite: Deterministic Multi-Tenant Noisy-CPU & Unseen-Workload-Mix Stress Suite.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M493_CONTRACT,
  runM493NoisyCpuStressSuite,
  verifyM493NoisyCpuManifest,
} from "../src/lib/production-launch/m493-noisy-cpu-stress";

const ROOT = process.cwd();
const TOUCHED = [
  "src/lib/production-launch/m493-noisy-cpu-stress.ts",
  "scripts/check-m493-noisy-cpu-stress.ts",
];

function run(): void {
  const m1 = runM493NoisyCpuStressSuite();
  const m2 = runM493NoisyCpuStressSuite();
  assert.equal(m1.contract, M493_CONTRACT);
  assert.equal(m1.m493NoisyCpuManifestSha256, m2.m493NoisyCpuManifestSha256, "deterministic across runs");
  assert.equal(m1.deterministicAcrossRuns, true);
  assert.equal(m1.regimes.length, 2);
  assert.equal(m1.contentionTierSummaries.length, 3);
  assert.equal(m1.learningEvidence.length, m1.notPromotedScopes.length, "non-wins preserved");
  for (const s of [...m1.regimes, ...m1.contentionTierSummaries]) {
    assert.equal(s.promotion === "PROMOTED", s.logTailBeatsPureLinear && s.logTailBeatsGlobalNonlinear, "promotion rule " + s.scopeId);
    assert.equal(s.logTailKendallTauB >= -1 && s.logTailKendallTauB <= 1, true, "tau-b range");
  }
  assert.equal(m1.honesty.canOverrideCpuGate, false);
  assert.equal(verifyM493NoisyCpuManifest(m1).accepted, true);
  assert.equal(verifyM493NoisyCpuManifest({ ...m1, totalProbeCount: 0 }).accepted, false, "tamper rejected");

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

  const fmt = (s: (typeof m1.regimes)[number]) => ({
    scopeId: s.scopeId,
    probeCount: s.probeCount,
    logTailRmse: s.logTailRmse,
    pureLinearRmse: s.pureLinearRmse,
    globalNonlinearRmse: s.globalNonlinearRmse,
    logTailKendallTauB: s.logTailKendallTauB,
    pureLinearKendallTauB: s.pureLinearKendallTauB,
    globalNonlinearKendallTauB: s.globalNonlinearKendallTauB,
    promotion: s.promotion,
  });
  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: m1.milestone,
        manifestSha256: m1.m493NoisyCpuManifestSha256,
        totalProbeCount: m1.totalProbeCount,
        regimes: m1.regimes.map(fmt),
        tiers: m1.contentionTierSummaries.map(fmt),
        promotedScopes: m1.promotedScopes,
        notPromotedScopes: m1.notPromotedScopes,
        learningEvidenceCount: m1.learningEvidence.length,
      },
      null,
      2,
    ),
  );
}

run();
