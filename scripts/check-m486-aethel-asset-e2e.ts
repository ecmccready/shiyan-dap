/**
 * M486 - End-to-End Aethel Node Consolidated Asset UI/UX, Route, and Honesty-Copy Audit.
 * Pass 4, PR 4 of 5 in the M468-M487 Aethel Node Asset Consolidation & Computational Advantage sequence.
 *
 * Audits:
 *   AA486_1: All 5 commercial surfaces exist and preserve Compute/Silicon + verticals (/, /launch, /workbench, /workbench/equivalent-linear, /asset)
 *   AA486_2: /asset route & components include Five-Term Value, progressive disclosure, cross-route nav, and honest EXTRAPOLATED_OUT_OF_RANGE disclosure
 *   AA486_3: Read-only Studio API routes export GET without mutation handlers
 *   AA486_4: Zero banned terms and zero escape types across audited files
 *   AA486_5: Protected-path regex compliance (0 matches)
 *   AA486_6: Strict evidence-honesty copy audit (zero live GPU / FPGA / ASIC / Blackwell / achieved-savings claims)
 *   AA486_7: Frozen paths untouched and purely additive diff against origin/main
 *   AA486_8: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const PASS4_FILES = [
  "src/components/aethel-asset/AethelAssetOverviewCard.tsx",
  "src/components/aethel-asset/CompoundingAndEvalPanel.tsx",
  "src/components/aethel-asset/AethelAssetStudioShell.tsx",
  "src/app/asset/page.tsx",
  "scripts/check-m486-aethel-asset-e2e.ts",
] as const;

const PASS4_ALLOWED_DIFF_FILES: readonly string[] = [
  ...PASS4_FILES,
  "src/lib/aethel-asset/m487-asset-convergence-gate.ts",
  "scripts/check-m487-asset-convergence.ts",
];

const AUDITED_SURFACES = [
  "src/app/page.tsx",
  "src/app/launch/page.tsx",
  "src/app/workbench/page.tsx",
  "src/app/workbench/equivalent-linear/page.tsx",
  "src/app/asset/page.tsx",
] as const;

const READ_ONLY_API_ROUTES = [
  "src/app/api/v1/orchestrator/virtual-gpu-trajectory/route.ts",
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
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

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function readRel(rel: string): string {
  const full = path.join(ROOT, rel);
  assert.equal(existsSync(full), true, "Missing required file: " + rel);
  return readFileSync(full, "utf8");
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function main(): void {
  const started = Date.now();

  // AA486_1: All 5 commercial surfaces exist and preserve Compute/Silicon + verticals
  const home = readRel("src/app/page.tsx");
  const launch = readRel("src/app/launch/page.tsx");
  const wb = readRel("src/app/workbench/page.tsx");
  const eq = readRel("src/app/workbench/equivalent-linear/page.tsx");
  const assetPage = readRel("src/app/asset/page.tsx");

  assert.equal(home.includes("<SemiconductorDoor"), true, "AA486_1: / must preserve SemiconductorDoor");
  assert.equal(home.includes("<OtherVerticals"), true, "AA486_1: / must preserve OtherVerticals");
  assert.equal(home.includes("SIMULATION_ONLY"), true, "AA486_1: / must state SIMULATION_ONLY");
  assert.equal(launch.includes("<CommercialLaunchStudioShell"), true, "AA486_1: /launch must render CommercialLaunchStudioShell");
  assert.equal(wb.includes("<ComputeSiliconCockpitBanner"), true, "AA486_1: /workbench must preserve ComputeSiliconCockpitBanner");
  assert.equal(wb.includes("<VirtualGpuTrajectoryStudioMount"), true, "AA486_1: /workbench must preserve VirtualGpuTrajectoryStudioMount");
  assert.equal(eq.includes("<EquivalentLinearStudioMount"), true, "AA486_1: /workbench/equivalent-linear must preserve EquivalentLinearStudioMount");
  assert.equal(assetPage.includes("<AethelAssetStudioShell"), true, "AA486_1: /asset must render AethelAssetStudioShell");
  assert.equal(assetPage.includes("data-aethel-asset-route"), true, "AA486_1: /asset must carry data-aethel-asset-route");
  console.log("AA486_1 PASS: all 5 commercial surfaces verified (/, /launch, /workbench, /workbench/equivalent-linear, /asset)");

  // AA486_2: /asset route & components include Five-Term Value, progressive disclosure, nav, and honest OOD disclosure
  const overview = readRel("src/components/aethel-asset/AethelAssetOverviewCard.tsx");
  const evalPanel = readRel("src/components/aethel-asset/CompoundingAndEvalPanel.tsx");
  const shell = readRel("src/components/aethel-asset/AethelAssetStudioShell.tsx");

  assert.equal(
    overview.includes("Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)"),
    true,
    "AA486_2: M483 must include Five-Term Value equation",
  );
  assert.equal(overview.includes("<details"), true, "AA486_2: M483 must use progressive disclosure <details>");
  assert.equal(evalPanel.includes("<details"), true, "AA486_2: M484 must use progressive disclosure <details>");
  assert.equal(evalPanel.includes("EXTRAPOLATED_OUT_OF_RANGE"), true, "AA486_2: M484 must disclose EXTRAPOLATED_OUT_OF_RANGE");
  assert.equal(evalPanel.includes("NOT_PROMOTED"), true, "AA486_2: M484 must disclose NOT_PROMOTED verdict");
  assert.equal(evalPanel.includes("0.3109"), true, "AA486_2: M484 must disclose 0.3109 RMSE honestly");
  for (const href of ['"/"', '"/launch"', '"/workbench"', '"/workbench/equivalent-linear"']) {
    assert.equal(shell.includes(href), true, "AA486_2: M485 shell must link to " + href);
  }
  console.log("AA486_2 PASS: /asset components verified (Five-Term Value, progressive disclosure, nav, honest OOD disclosure)");

  // AA486_3: Read-only Studio API routes export GET without mutation handlers
  for (const rel of READ_ONLY_API_ROUTES) {
    const src = readRel(rel);
    assert.equal(/export\s+(async\s+)?function\s+GET\b/.test(src), true, "AA486_3: missing GET in " + rel);
    for (const mut of ["POST", "PUT", "PATCH", "DELETE"]) {
      assert.equal(
        new RegExp("export\\s+(async\\s+)?function\\s+" + mut + "\\b").test(src),
        false,
        "AA486_3: unexpected mutation handler " + mut + " in " + rel,
      );
    }
  }
  console.log("AA486_3 PASS: read-only Studio API routes export GET only");

  // AA486_4 & AA486_5: Zero banned terms, zero escape types, zero protected-path matches
  const bannedPatterns = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPathRe = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");

  const filesToScan = [...new Set([...PASS4_FILES, ...AUDITED_SURFACES])];
  for (const rel of filesToScan) {
    const content = readRel(rel);
    for (const re of bannedPatterns) {
      assert.equal(re.test(content), false, "AA486_4: banned term " + String(re) + " in " + rel);
    }
    assert.equal(protectedPathRe.test(rel), false, "AA486_5: protected path match on " + rel);
  }
  console.log("AA486_4 & AA486_5 PASS: 0 banned terms, 0 escape types, 0 protected-path matches across " + String(filesToScan.length) + " files");

  // AA486_6: Strict evidence-honesty copy audit
  const assetCombined = [overview, evalPanel, shell, assetPage].join("\n");
  for (const requiredMarker of [
    "CPU_LIVE",
    "SIMULATION_ONLY",
    "canOverrideCpuGate: false",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    "LOCKED (0 of 5)",
    "needs real board",
  ]) {
    assert.equal(
      assetCombined.includes(requiredMarker),
      true,
      "AA486_6: missing honesty marker " + requiredMarker,
    );
  }
  const overclaimPatterns = [
    /\bblackwell\b/i,
    /\bfpga\b/i,
    /\basic\b/i,
    /\bguaranteed\s+savings\b/i,
    /\bverified\s+customer\s+savings\b/i,
    /\blive\s+gpu\s+execution\b/i,
    /\bcanOverrideCpuGate\s*:\s*true\b/i,
  ];
  for (const re of overclaimPatterns) {
    assert.equal(re.test(assetCombined), false, "AA486_6: forbidden overclaim " + String(re));
  }
  console.log("AA486_6 PASS: strict evidence-honesty copy audit clean (0 overclaims)");

  // AA486_7: Frozen paths untouched & purely additive diff against origin/main
  const changed = [
    ...gitLines("diff --name-only origin/main"),
    ...gitLines("ls-files --others --exclude-standard"),
  ];
  const unexpected = changed.filter(
    (f) => !PASS4_ALLOWED_DIFF_FILES.includes(f) && f !== "tsconfig.tsbuildinfo",
  );
  assert.deepEqual(unexpected, [], "AA486_7: unexpected changed files: " + unexpected.join(", "));
  for (const f of changed) {
    for (const prefix of FROZEN_PREFIXES) {
      assert.equal(f.startsWith(prefix), false, "AA486_7: frozen path touched: " + f);
    }
  }
  console.log("AA486_7 PASS: purely additive diff; zero frozen paths touched");

  // AA486_8: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
  const acv27Path = "scripts/check-acv-2-7-scp.ts";
  const acv28Path = "scripts/check-acv-2-8-predictive.ts";
  const acv27Cur = sha256(readRel(acv27Path));
  const acv28Cur = sha256(readRel(acv28Path));
  const acv27Main = sha256(execSync("git show origin/main:" + acv27Path, { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:" + acv28Path, { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27Cur, acv27Main, "AA486_8: ACV-2.7 script drifted from origin/main");
  assert.equal(acv28Cur, acv28Main, "AA486_8: ACV-2.8 script drifted from origin/main");
  const elapsed = Date.now() - started;
  console.log("AA486_8 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main (" + String(elapsed) + "ms)");
}

main();
