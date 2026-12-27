/**
 * M544 - Compute / Silicon Studio navigation wiring check.
 * Pass 3, PR 4 of 5 in the M531-M546 Bootstrap -> Pre-Seed sequence.
 *
 *   NW544_1: /launch, /asset, /evaluate, /foundry each render ComputeStudioNavBar with their own activeRoute
 *   NW544_2: existing shells and M508 cross-links preserved; wiring is insertion-only
 *   NW544_3: frozen src/app/page.tsx byte-identical to origin/main
 *   NW544_4: /pre-seed keeps activeRoute="/pre-seed"; nav continuity across 5 studio routes
 *   NW544_5: zero banned terms, escape types, protected paths
 *   NW544_6: additive, zero frozen paths, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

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

const WIRED: readonly { readonly file: string; readonly route: string; readonly preserved: readonly string[] }[] = [
  {
    file: "src/app/launch/page.tsx",
    route: "/launch",
    preserved: ["<CommercialLaunchStudioShell />", 'href="/evaluate"', 'data-evaluate-cross-link="M508"', "data-commercial-launch-route"],
  },
  {
    file: "src/app/asset/page.tsx",
    route: "/asset",
    preserved: ["<AethelAssetStudioShell />", 'href="/evaluate"', 'data-evaluate-cross-link="M508"', "data-aethel-asset-route"],
  },
  { file: "src/app/evaluate/page.tsx", route: "/evaluate", preserved: ["<EvaluateStudioShell />", "data-evaluate-route"] },
  { file: "src/app/foundry/page.tsx", route: "/foundry", preserved: ["<VirtualSiliconFoundryShell />", "data-foundry-route"] },
];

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

function mergeBase(): string {
  try {
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "ignore" });
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  }
}

function main(): void {
  const started = Date.now();

  // NW544_1
  for (const w of WIRED) {
    const src = readRel(w.file);
    assert.equal(
      src.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"'),
      true,
      "NW544_1: " + w.file + " missing nav import",
    );
    assert.equal(
      src.includes('<ComputeStudioNavBar activeRoute="' + w.route + '" />'),
      true,
      "NW544_1: " + w.file + " missing activeRoute " + w.route,
    );
    assert.equal((src.match(/<ComputeStudioNavBar /g) ?? []).length, 1, "NW544_1: " + w.file + " must render the nav once");
  }
  console.log("NW544_1 PASS: /launch, /asset, /evaluate, /foundry render ComputeStudioNavBar with their own activeRoute");

  // NW544_2
  for (const w of WIRED) {
    const src = readRel(w.file);
    for (const marker of w.preserved) {
      assert.equal(src.includes(marker), true, "NW544_2: " + w.file + " lost " + marker);
    }
    const baseline = execSync("git show origin/main:" + w.file, { cwd: ROOT, encoding: "utf8" }).split("\n");
    const current = src.split("\n");
    const missing = baseline.filter((line) => line.trim().length > 0 && !current.includes(line));
    assert.deepEqual(missing, [], "NW544_2: " + w.file + " removed baseline lines: " + missing.join(" | "));
  }
  console.log("NW544_2 PASS: existing shells, route markers, and M508 /evaluate cross-links preserved; insertion-only");

  // NW544_3
  assert.equal(
    sha256(readRel("src/app/page.tsx")),
    sha256(execSync("git show origin/main:src/app/page.tsx", { cwd: ROOT, encoding: "utf8" })),
    "NW544_3: frozen src/app/page.tsx changed",
  );
  console.log("NW544_3 PASS: frozen src/app/page.tsx byte-identical to origin/main");

  // NW544_4
  const preseed = readRel("src/app/pre-seed/page.tsx");
  assert.equal(preseed.includes('<ComputeStudioNavBar activeRoute="/pre-seed" />'), true, "NW544_4: /pre-seed nav missing");
  const nav = readRel("src/components/bootstrap-preseed/ComputeStudioNavBar.tsx");
  for (const href of ["/launch", "/asset", "/evaluate", "/foundry", "/pre-seed", "/workbench"]) {
    assert.equal(nav.includes('href: "' + href + '"'), true, "NW544_4: nav missing " + href);
  }
  console.log("NW544_4 PASS: navigation continuity across /launch, /asset, /evaluate, /foundry, /pre-seed (+ /workbench link)");

  // NW544_5
  const banned = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  const own = [
    ...WIRED.map((w) => w.file),
    "scripts/check-m544-studio-nav-wiring.ts",
    "src/app/pre-seed/page.tsx",
    "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
    "src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx",
  ];
  for (const rel of own) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "NW544_5: banned term " + String(re) + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "NW544_5: protected path " + rel);
  }
  console.log("NW544_5 PASS: 0 banned terms, 0 escape types, 0 protected paths");

  // NW544_6
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "NW544_6: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "NW544_6: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "NW544_6: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(
      sha256(readRel(s)),
      sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })),
      "NW544_6: sealed script drifted " + s,
    );
  }
  console.log("NW544_6 PASS: purely additive, zero frozen paths, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
