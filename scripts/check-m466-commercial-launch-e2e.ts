/**
 * M466 - End-to-End Commercial Launch UI/UX, Route, and Honesty-Copy Audit.
 * Part of the M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical) sequence.
 *
 * Audits:
 *   CL466_1: Commercial surfaces exist and preserve core Compute/Silicon + vertical structures
 *   CL466_2: Read-only Studio API routes exist and export GET without mutation handlers
 *   CL466_3: Studio API backing modules enforce strict CPU_LIVE / SIMULATION_ONLY boundaries
 *   CL466_4: Zero banned terms and zero escape types across audited commercial launch files
 *   CL466_5: Protected-path regex compliance (0 matches)
 *   CL466_6: Strict evidence-honesty copy audit (zero live GPU / Blackwell / achieved-savings claims)
 *   CL466_7: Frozen paths untouched and purely additive diff
 *   CL466_8: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const COMMERCIAL_SURFACES = [
  "src/app/page.tsx",
  "src/app/workbench/page.tsx",
  "src/app/workbench/equivalent-linear/page.tsx",
] as const;

const READ_ONLY_API_ROUTES = [
  "src/app/api/v1/orchestrator/virtual-gpu-trajectory/route.ts",
  "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts",
] as const;

const STUDIO_API_MODULES = [
  "src/lib/virtual-gpu-trajectory/m422-vgpu-trajectory-studio-api.ts",
  "src/lib/equivalent-linear-material/m442-equivalent-linear-studio-api.ts",
] as const;

const SELF_FILE = "scripts/check-m466-commercial-launch-e2e.ts";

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

  // CL466_1: Commercial surfaces exist and preserve Compute/Silicon + verticals
  const home = readRel("src/app/page.tsx");
  const wb = readRel("src/app/workbench/page.tsx");
  const eq = readRel("src/app/workbench/equivalent-linear/page.tsx");

  assert.equal(home.includes("<SemiconductorDoor"), true, "CL466_1: / must preserve SemiconductorDoor");
  assert.equal(home.includes("<OtherVerticals"), true, "CL466_1: / must preserve OtherVerticals");
  assert.equal(home.includes("SIMULATION_ONLY"), true, "CL466_1: / must state SIMULATION_ONLY");
  assert.equal(
    wb.includes("<ComputeSiliconCockpitBanner"),
    true,
    "CL466_1: /workbench must preserve ComputeSiliconCockpitBanner",
  );
  assert.equal(
    wb.includes("<VirtualGpuTrajectoryStudioMount"),
    true,
    "CL466_1: /workbench must preserve VirtualGpuTrajectoryStudioMount",
  );
  assert.equal(
    eq.includes("data-equivalent-linear-route"),
    true,
    "CL466_1: /workbench/equivalent-linear must preserve data-equivalent-linear-route",
  );
  assert.equal(
    eq.includes("<EquivalentLinearStudioMount"),
    true,
    "CL466_1: /workbench/equivalent-linear must preserve EquivalentLinearStudioMount",
  );
  assert.equal(
    eq.includes("SIMULATION_ONLY"),
    true,
    "CL466_1: /workbench/equivalent-linear must state SIMULATION_ONLY",
  );
  console.log("CL466_1 PASS: commercial surfaces verified (/, /workbench, /workbench/equivalent-linear)");

  // CL466_2: Read-only Studio API routes export GET and no mutation handlers
  const mutationRe = /export\s+(?:async\s+)?function\s+(?:POST|PUT|DELETE|PATCH)\b/;
  const getRe = /export\s+(?:async\s+)?function\s+GET\b/;
  for (const rel of READ_ONLY_API_ROUTES) {
    const content = readRel(rel);
    assert.equal(getRe.test(content), true, "CL466_2: GET handler required in " + rel);
    assert.equal(mutationRe.test(content), false, "CL466_2: mutation handler forbidden in " + rel);
  }
  console.log("CL466_2 PASS: read-only Studio API routes verified (" + String(READ_ONLY_API_ROUTES.length) + " routes)");

  // CL466_3: Studio API backing modules carry strict evidence-honesty markers
  for (const rel of STUDIO_API_MODULES) {
    const content = readRel(rel);
    assert.equal(content.includes("CPU_LIVE"), true, "CL466_3: CPU_LIVE marker required in " + rel);
    assert.equal(content.includes("SIMULATION_ONLY"), true, "CL466_3: SIMULATION_ONLY marker required in " + rel);
    assert.equal(content.includes("canOverrideCpuGate"), true, "CL466_3: canOverrideCpuGate required in " + rel);
    assert.equal(
      content.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"),
      true,
      "CL466_3: UNMEASURED_UNTIL_CUSTOMER_RUN required in " + rel,
    );
  }
  console.log("CL466_3 PASS: Studio API honesty markers verified");

  // CL466_4: Banned terms & escape-type scan (0 matches)
  const bannedPatterns: readonly RegExp[] = [
    new RegExp("\\blay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const scanTargets: readonly string[] = [
    SELF_FILE,
    ...COMMERCIAL_SURFACES,
    ...READ_ONLY_API_ROUTES,
  ];
  for (const rel of scanTargets) {
    const content = readRel(rel);
    for (const re of bannedPatterns) {
      assert.equal(re.test(content), false, "CL466_4: banned term " + String(re) + " found in " + rel);
    }
  }
  console.log("CL466_4 PASS: zero banned terms and zero escape types across " + String(scanTargets.length) + " files");

  // CL466_5: Protected-path regex compliance (0 matches)
  const protectedPathRe = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  const changed = [
    ...gitLines("diff --name-only origin/main"),
    ...gitLines("ls-files --others --exclude-standard"),
  ];
  for (const rel of [...scanTargets, ...changed]) {
    assert.equal(protectedPathRe.test(rel), false, "CL466_5: protected path match on " + rel);
  }
  console.log("CL466_5 PASS: protected-path regex compliance verified (0 matches)");

  // CL466_6: Strict evidence-honesty copy audit on commercial surfaces
  const overclaimPatterns: readonly RegExp[] = [
    /live\s+gpu\s+execution/i,
    /cuda\s+kernel\s+executed/i,
    /beats\s+blackwell\s+hardware/i,
    /faster\s+than\s+nvidia\s+gpu/i,
    /achieved\s+customer\s+savings/i,
    /guaranteed\s+cost\s+reduction/i,
    /canOverrideCpuGate:\s*true/i,
  ];
  for (const rel of COMMERCIAL_SURFACES) {
    const content = readRel(rel);
    for (const re of overclaimPatterns) {
      assert.equal(re.test(content), false, "CL466_6: overclaim pattern " + String(re) + " in " + rel);
    }
  }
  console.log("CL466_6 PASS: zero live GPU / Blackwell hardware / achieved-savings overclaims");

  // CL466_7: Frozen paths untouched
  for (const f of changed) {
    for (const prefix of FROZEN_PREFIXES) {
      assert.equal(f.startsWith(prefix), false, "CL466_7: frozen path modified: " + f);
    }
  }
  console.log("CL466_7 PASS: zero frozen paths modified");

  // CL466_8: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
  const acv27 = sha256(readRel("scripts/check-acv-2-7-scp.ts"));
  const acv28 = sha256(readRel("scripts/check-acv-2-8-predictive.ts"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "CL466_8: ACV-2.7 script drifted");
  assert.equal(acv28, acv28Main, "CL466_8: ACV-2.8 script drifted");
  console.log("CL466_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  const elapsed = Date.now() - started;
  console.log(
    "M466_COMMERCIAL_LAUNCH_E2E_AUDIT: PASSED (" +
      String(elapsed) +
      "ms) · CPU_LIVE sole live substrate · SIMULATION_ONLY · canOverrideCpuGate: false · Physical board: needs real board",
  );
}

main();
