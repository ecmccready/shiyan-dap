/**
 * M487 - Asset Consolidation Convergence Gate & Zero-Drift Release Audit Runner.
 * Pass 4, PR 5 of 5 in the M468-M487 Aethel Node Asset Consolidation & Computational Advantage sequence.
 */

import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildM487AssetConvergenceManifest } from "../src/lib/aethel-asset/m487-asset-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

const PASS4_FILES = [
  "src/components/aethel-asset/AethelAssetOverviewCard.tsx",
  "src/components/aethel-asset/CompoundingAndEvalPanel.tsx",
  "src/components/aethel-asset/AethelAssetStudioShell.tsx",
  "src/app/asset/page.tsx",
  "scripts/check-m486-aethel-asset-e2e.ts",
  "src/lib/aethel-asset/m487-asset-convergence-gate.ts",
  "scripts/check-m487-asset-convergence.ts",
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
] as const;

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function main(): Promise<void> {
  const started = Date.now();
  const manifest = await buildM487AssetConvergenceManifest(ROOT);

  // AA487_1: Canonical Merkle anchors (M380, M400, M421, M440) & cross-plane lineage
  assert.equal(manifest.merkleAnchors.m380Sha256.length, 64, "AA487_1: M380 anchor missing");
  assert.equal(manifest.merkleAnchors.m400Sha256.length, 64, "AA487_1: M400 anchor missing");
  assert.equal(manifest.merkleAnchors.m421Sha256.length, 64, "AA487_1: M421 anchor missing");
  assert.equal(manifest.merkleAnchors.m440Sha256.length, 64, "AA487_1: M440 anchor missing");
  assert.equal(manifest.merkleAnchors.allCrossPlaneLinksMatched, true, "AA487_1: cross-plane links mismatch");
  assert.equal(manifest.merkleAnchors.routeRootMatchesM440, true, "AA487_1: M440 route parity mismatch");
  console.log(
    "AA487_1 PASS: canonical Merkle anchors verified (M380=" +
      manifest.merkleAnchors.m380Sha256.slice(0, 8) +
      ", M400=" +
      manifest.merkleAnchors.m400Sha256.slice(0, 8) +
      ", M421=" +
      manifest.merkleAnchors.m421Sha256.slice(0, 8) +
      ", M440=" +
      manifest.merkleAnchors.m440Sha256.slice(0, 8) +
      ")",
  );

  // AA487_2: Honest OOD & non-win disclosure preservation
  assert.equal(manifest.honestDisclosures.m449ExtrapolatedDisclosed, true, "AA487_2: EXTRAPOLATED_OUT_OF_RANGE must be disclosed");
  assert.equal(manifest.honestDisclosures.m454LedgerEntryCount >= 6, true, "AA487_2: M454 ledger count < 6");
  console.log(
    "AA487_2 PASS: honest disclosures preserved (M449 probes=" +
      String(manifest.honestDisclosures.m449TotalProbes) +
      ", learningEvidence=" +
      String(manifest.honestDisclosures.m449LearningEvidenceCount) +
      ", M454 entries=" +
      String(manifest.honestDisclosures.m454LedgerEntryCount) +
      ")",
  );

  // AA487_3: Upstream M467 convergence preserved
  assert.equal(manifest.upstreamConvergence.m467Verdict, "CONVERGED_ZERO_DRIFT", "AA487_3: M467 drift");
  console.log("AA487_3 PASS: upstream M467 CONVERGED_ZERO_DRIFT");

  // AA487_4: All 5 commercial surfaces present
  assert.equal(manifest.commercialSurfaces.length, 5, "AA487_4: expected 5 surfaces");
  for (const s of manifest.commercialSurfaces) {
    assert.equal(s.exists, true, "AA487_4: missing surface " + s.route);
  }
  console.log("AA487_4 PASS: all 5 commercial surfaces present");

  // AA487_5: Fail-closed tamper & overclaim rejection (8/8)
  assert.equal(manifest.tamperProbes.length, 8, "AA487_5: expected 8 tamper probes");
  assert.equal(manifest.tamperProbesAllRejected, true, "AA487_5: tamper probe not rejected");
  console.log("AA487_5 PASS: 8/8 tamper and overclaim probes rejected fail-closed");

  // AA487_6: Zero banned terms, zero escape types, zero protected-path matches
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
    for (const re of banned) {
      assert.equal(re.test(content), false, "AA487_6: banned term " + String(re) + " in " + rel);
    }
    assert.equal(protectedPath.test(rel), false, "AA487_6: protected path " + rel);
  }
  console.log("AA487_6 PASS: 0 banned terms, 0 escape types, 0 protected-path matches across all 7 Pass 4 files");

  // AA487_7: Purely additive & zero frozen paths touched
  const changed = [
    ...gitLines("diff --name-only origin/main"),
    ...gitLines("ls-files --others --exclude-standard"),
  ];
  const unexpected = changed.filter(
    (f) => !(PASS4_FILES as readonly string[]).includes(f) && f !== "tsconfig.tsbuildinfo",
  );
  assert.deepEqual(unexpected, [], "AA487_7: unexpected changed files: " + unexpected.join(", "));
  for (const f of changed) {
    for (const p of FROZEN_PREFIXES) {
      assert.equal(f.startsWith(p), false, "AA487_7: frozen path touched: " + f);
    }
  }
  console.log("AA487_7 PASS: purely additive; zero frozen paths touched");

  // AA487_8: Sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main
  assert.equal(manifest.sealedAcv.acv27MatchesOriginMain, true, "AA487_8: ACV-2.7 drifted");
  assert.equal(manifest.sealedAcv.acv28MatchesOriginMain, true, "AA487_8: ACV-2.8 drifted");
  console.log("AA487_8 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main");

  // AA487_9: Final convergence verdict
  assert.equal(manifest.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "AA487_9: convergence failed");
  const elapsed = Date.now() - started;
  console.log(
    "AA487_9 PASS: CONVERGED_ZERO_DRIFT (" +
      String(elapsed) +
      "ms, digest=" +
      manifest.manifestDigest.slice(0, 16) +
      "...)",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
