/**
 * M510 - Production Launch Convergence Gate & Zero-Drift Release Audit Runner.
 * Pass 4, PR 5 of 5 in the M491-M510 Production-Grade Extrapolation Closure,
 * Pilot Evaluation Kit, Telemetry & /evaluate UX sequence.
 */

import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM510ProductionConvergenceManifest,
  validateProductionHonestyBoundary,
} from "../src/lib/production-launch/m510-production-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

const PASS4_FILES = [
  "src/components/production-launch/PilotEvaluationStudioCard.tsx",
  "src/components/production-launch/GeneralizationAndTelemetryPanel.tsx",
  "src/components/production-launch/EvaluateStudioShell.tsx",
  "src/app/evaluate/page.tsx",
  "src/app/launch/page.tsx",
  "src/app/asset/page.tsx",
  "scripts/check-m509-production-launch-e2e.ts",
  "src/lib/production-launch/m510-production-convergence-gate.ts",
  "scripts/check-m510-production-convergence.ts",
] as const;

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "README.md",
  "src/app/page.tsx",
] as const;

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function mergeBase(): string {
  try {
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "ignore" });
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  }
}

async function main(): Promise<void> {
  const started = Date.now();
  const manifest = await buildM510ProductionConvergenceManifest(ROOT);
  const a = manifest.merkleAnchors;

  // PL510_1
  for (const [name, h] of [["M380", a.m380Sha256], ["M400", a.m400Sha256], ["M421", a.m421Sha256], ["M440", a.m440Sha256], ["M456", a.m456Sha256], ["M481", a.m481Sha256]] as const) {
    assert.equal(h.length, 64, "PL510_1: " + name + " anchor missing");
  }
  assert.equal(a.allCrossPlaneLinksMatched, true, "PL510_1: cross-plane links mismatch");
  assert.equal(a.routeRootMatchesM440, true, "PL510_1: M440 route parity mismatch");
  assert.equal(a.m421PrefixMatched && a.m440PrefixMatched && a.m481PrefixMatched, true, "PL510_1: canonical prefix mismatch");
  assert.equal(a.m456InclusionProofsVerified && a.m481InclusionProofsVerified, true, "PL510_1: inclusion proofs unverified");
  console.log(
    "PL510_1 PASS: canonical Merkle anchors verified (M380=" + a.m380Sha256.slice(0, 8) + ", M400=" + a.m400Sha256.slice(0, 8) +
      ", M421=" + a.m421Sha256.slice(0, 8) + ", M440=" + a.m440Sha256.slice(0, 8) + ", M456=" + a.m456Sha256.slice(0, 8) +
      ", M481=" + a.m481Sha256.slice(0, 8) + ")",
  );

  // PL510_2
  assert.equal(manifest.upstreamConvergence.m467Verdict, "CONVERGED_ZERO_DRIFT", "PL510_2: M467 drift");
  assert.equal(manifest.upstreamConvergence.m487Verdict, "CONVERGED_ZERO_DRIFT", "PL510_2: M487 drift");
  console.log("PL510_2 PASS: upstream M467 and M487 CONVERGED_ZERO_DRIFT");

  // PL510_3
  assert.equal(manifest.honestDisclosures.m449ExtrapolatedDisclosed, true, "PL510_3: M449 extrapolation disclosure missing");
  assert.equal(manifest.honestDisclosures.m479HonestlyNotPromoted, true, "PL510_3: M479 must remain honestly NOT_PROMOTED");
  console.log(
    "PL510_3 PASS: honest extrapolation disclosure preserved (M479 " + manifest.honestDisclosures.m479UnguardedRmse.toFixed(4) +
      " -> " + manifest.honestDisclosures.m479GuardedRmse.toFixed(4) + " RMSE, " + manifest.honestDisclosures.m479Promotion + ")",
  );

  // PL510_4
  assert.equal(manifest.commercialSurfaces.length, 6, "PL510_4: expected 6 surfaces");
  for (const s of manifest.commercialSurfaces) assert.equal(s.exists, true, "PL510_4: missing surface " + s.route);
  console.log("PL510_4 PASS: all 6 commercial surfaces present (/, /launch, /asset, /evaluate, /workbench, /workbench/equivalent-linear)");

  // PL510_5
  assert.equal(manifest.tamperProbes.length, 10, "PL510_5: expected 10 tamper probes");
  assert.equal(manifest.tamperProbesAllRejected, true, "PL510_5: tamper probe not rejected");
  const clean = validateProductionHonestyBoundary(
    { ...manifest.honestyBoundary },
    a.m440Sha256,
    a.m481Sha256,
  );
  assert.equal(clean.valid, true, "PL510_5: canonical boundary must validate");
  console.log("PL510_5 PASS: 10/10 tamper and overclaim probes rejected fail-closed; canonical boundary valid");

  // PL510_6
  const banned = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of PASS4_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "PL510_6: banned term " + String(re) + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "PL510_6: protected path " + rel);
  }
  console.log("PL510_6 PASS: 0 banned terms, 0 escape types, 0 protected-path matches across all 9 Pass 4 files");

  // PL510_7
  const base = mergeBase();
  const changed = [
    ...gitLines("diff --name-only " + base),
    ...gitLines("ls-files --others --exclude-standard"),
  ].filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts");
  for (const f of changed) {
    for (const p of FROZEN_PREFIXES) assert.equal(f === p || f.startsWith(p), false, "PL510_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "PL510_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !(PASS4_FILES as readonly string[]).includes(f));
    assert.deepEqual(unexpected, [], "PL510_7: unexpected changed files: " + unexpected.join(", "));
  }
  console.log("PL510_7 PASS: purely additive; zero deletions; zero frozen paths touched");

  // PL510_8
  assert.equal(manifest.sealedAcv.acv27MatchesOriginMain, true, "PL510_8: ACV-2.7 drifted");
  assert.equal(manifest.sealedAcv.acv28MatchesOriginMain, true, "PL510_8: ACV-2.8 drifted");
  console.log("PL510_8 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main");

  // PL510_9
  const second = await buildM510ProductionConvergenceManifest(ROOT);
  assert.equal(second.manifestDigest, manifest.manifestDigest, "PL510_9: digest not deterministic");
  assert.equal(manifest.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "PL510_9: convergence failed");
  console.log(
    "PL510_9 PASS: CONVERGED_ZERO_DRIFT (" + String(Date.now() - started) + "ms, digest=" + manifest.manifestDigest.slice(0, 16) + "...)",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
