/**
 * M545 - Bootstrap -> Pre-Seed Studio convergence gate runner.
 * Pass 3, PR 5 of 5 in the M531-M546 Bootstrap -> Pre-Seed sequence.
 */

import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  buildM545PreSeedConvergenceManifest,
  validatePreSeedHonestyBoundary,
  PRESEED_HONESTY_BOUNDARY,
} from "../src/lib/bootstrap-preseed/m545-preseed-convergence-gate";

const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m541-studio-nav-bar.ts",
  "src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx",
  "scripts/check-m542-preseed-studio-card.ts",
  "src/app/pre-seed/page.tsx",
  "scripts/check-m543-preseed-route.ts",
  "src/app/launch/page.tsx",
  "src/app/asset/page.tsx",
  "src/app/evaluate/page.tsx",
  "src/app/foundry/page.tsx",
  "scripts/check-m544-studio-nav-wiring.ts",
  "src/lib/bootstrap-preseed/m545-preseed-convergence-gate.ts",
  "scripts/check-m545-preseed-convergence-gate.ts",
];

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
  "fixtures/",
  "README.md",
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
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
  const manifest = await buildM545PreSeedConvergenceManifest(ROOT);
  const again = await buildM545PreSeedConvergenceManifest(ROOT);

  // PS545_1 routes
  for (const row of manifest.studioRoutes) {
    assert.equal(row.exists, true, "PS545_1: missing route " + row.route);
  }
  assert.equal(manifest.studioRoutes.length, 5, "PS545_1: expected 5 studio routes");
  console.log("PS545_1 PASS: studio routes present (/launch, /asset, /evaluate, /foundry, /pre-seed)");

  // PS545_2 navigation continuity
  const nav = manifest.navigationContinuity;
  assert.equal(nav.destinationsLinked, nav.destinationsExpected, "PS545_2: nav destinations incomplete");
  assert.equal(nav.allStudioRoutesWired, true, "PS545_2: studio routes not all wired with correct activeRoute");
  assert.equal(nav.workbenchRouteExists, true, "PS545_2: /workbench missing");
  for (const row of manifest.studioRoutes) {
    assert.equal(row.activeRouteCorrect, true, "PS545_2: activeRoute wrong on " + row.route);
  }
  console.log(
    "PS545_2 PASS: navigation continuity " + String(nav.destinationsLinked) + "/" + String(nav.destinationsExpected) +
      " destinations, 5/5 studio routes wired with correct activeRoute",
  );

  // PS545_3 UI grammar
  assert.equal(manifest.uiGrammar.calmGrammarMatched, true, "PS545_3: calm grammar mismatch");
  assert.equal(manifest.uiGrammar.progressiveDisclosure, true, "PS545_3: progressive disclosure missing");
  assert.equal(manifest.uiGrammar.serverSafe, true, "PS545_3: client component introduced");
  console.log("PS545_3 PASS: calm studio grammar, progressive disclosure, server-safe surfaces");

  // PS545_4 honesty
  const h = manifest.honestyAudit;
  assert.equal(h.verifiedNowSeparated, true, "PS545_4: VERIFIED_NOW separation missing");
  assert.equal(h.gatedOnCustomerRunSeparated, true, "PS545_4: GATED_ON_CUSTOMER_RUN separation missing");
  assert.equal(h.billingWritesDisabled, true, "PS545_4: billing writes not disabled");
  assert.equal(h.profileBoundaryFooter, true, "PS545_4: Profile A/B/C footer missing");
  assert.equal(h.boardCaveat, true, "PS545_4: board caveat missing");
  assert.equal(validatePreSeedHonestyBoundary({ ...PRESEED_HONESTY_BOUNDARY }).valid, true, "PS545_4: baseline boundary invalid");
  console.log("PS545_4 PASS: VERIFIED_NOW vs GATED_ON_CUSTOMER_RUN separated, billingWritesEnabled: false, Profile A/B/C footer, board caveat");

  // PS545_5 upstream
  assert.equal(manifest.upstreamConvergence.m530Verdict, "CONVERGED_ZERO_DRIFT", "PS545_5: upstream M530 drift");
  console.log("PS545_5 PASS: upstream M530 foundry convergence " + manifest.upstreamConvergence.m530Verdict);

  // PS545_6 probes
  assert.equal(manifest.tamperProbes.length, 10, "PS545_6: expected 10 probes");
  assert.equal(manifest.tamperProbesRejected, 10, "PS545_6: not all probes rejected");
  assert.equal(manifest.tamperProbesAllRejected, true, "PS545_6: probe rejection incomplete");
  console.log("PS545_6 PASS: " + String(manifest.tamperProbesRejected) + "/10 tamper/overclaim probes rejected fail-closed");

  // PS545_7 sealed + determinism
  assert.equal(manifest.sealedAcv.acv27MatchesOriginMain, true, "PS545_7: ACV-2.7 drifted");
  assert.equal(manifest.sealedAcv.acv28MatchesOriginMain, true, "PS545_7: ACV-2.8 drifted");
  assert.equal(manifest.manifestDigest, again.manifestDigest, "PS545_7: manifest digest not deterministic");
  console.log("PS545_7 PASS: sealed ACV unchanged, deterministic manifest digest " + manifest.manifestDigest.slice(0, 12));

  // PS545_8 hygiene
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "PS545_8: frozen path touched: " + f);
    }
    assert.equal(/m53[1-9]|m540/.test(f), false, "PS545_8: depends on parallel pass file " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "PS545_8: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "PS545_8: unexpected changed files: " + unexpected.join(", "));
  }
  for (const rel of PASS3_FILES) assert.equal(existsSync(path.join(ROOT, rel)), true, "PS545_8: missing Pass 3 file " + rel);
  console.log("PS545_8 PASS: purely additive, zero frozen paths, no Pass 1/Pass 2 dependency");

  // PS545_9 verdict
  assert.equal(manifest.convergenceVerdict, "CONVERGED_ZERO_DRIFT", "PS545_9: convergence drift detected");
  console.log("PS545_9 PASS: M545 " + manifest.convergenceVerdict + " (" + String(Date.now() - started) + "ms)");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
