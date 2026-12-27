/**
 * M541 - Calm Compute / Silicon Studio Navigation Bar check.
 * Pass 3, PR 1 of 5 in the M531-M546 Bootstrap -> Pre-Seed sequence.
 *
 *   SN541_1: nav bar component exists and exports ComputeStudioNavBar + activeRoute prop
 *   SN541_2: links exactly /launch, /asset, /evaluate, /foundry, /workbench, /pre-seed with calm labels
 *   SN541_3: subtle active styling, aria-current, accessible nav label, zero client-side state
 *   SN541_4: zero banned terms, zero escape types, zero protected-path matches
 *   SN541_5: purely additive diff, zero deletions, zero frozen paths touched
 *   SN541_6: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

export const PASS3_FILES: readonly string[] = [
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
  const navFile = "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx";

  // SN541_1
  const nav = readRel(navFile);
  assert.equal(nav.includes("export function ComputeStudioNavBar"), true, "SN541_1: ComputeStudioNavBar export missing");
  assert.equal(nav.includes("export default ComputeStudioNavBar"), true, "SN541_1: default export missing");
  assert.equal(nav.includes("activeRoute?: ComputeStudioRoute"), true, "SN541_1: activeRoute prop missing");
  assert.equal(nav.includes('data-compute-studio-nav-bar={M541_MILESTONE}'), true, "SN541_1: data marker missing");
  console.log("SN541_1 PASS: ComputeStudioNavBar exists with optional activeRoute prop");

  // SN541_2
  const expected: readonly (readonly [string, string])[] = [
    ["/launch", "Launch"],
    ["/asset", "Asset"],
    ["/evaluate", "Evaluate"],
    ["/foundry", "Foundry"],
    ["/pre-seed", "Bootstrap → Pre-Seed"],
    ["/workbench", "Workbench"],
  ];
  for (const [href, label] of expected) {
    assert.equal(nav.includes('{ href: "' + href + '", label: "' + label + '" }'), true, "SN541_2: missing nav item " + href);
    assert.equal(existsSync(path.join(ROOT, "src/app" + href + "/page.tsx")) || href === "/pre-seed", true, "SN541_2: route file missing for " + href);
  }
  const hrefCount = (nav.match(/\{ href: "\//g) ?? []).length;
  assert.equal(hrefCount, 6, "SN541_2: expected exactly 6 nav items, found " + String(hrefCount));
  console.log("SN541_2 PASS: nav links Launch, Asset, Evaluate, Foundry, Bootstrap → Pre-Seed, Workbench (6 items)");

  // SN541_3
  assert.equal(nav.includes('aria-current={active ? "page" : undefined}'), true, "SN541_3: aria-current missing");
  assert.equal(nav.includes('aria-label="Compute / Silicon Studio"'), true, "SN541_3: nav aria-label missing");
  assert.equal(nav.includes("ACTIVE_LINK") && nav.includes("IDLE_LINK"), true, "SN541_3: active styling missing");
  assert.equal(nav.includes('"use client"'), false, "SN541_3: nav bar must stay server-safe");
  assert.equal(/useState|useEffect|fetch\(/.test(nav), false, "SN541_3: nav bar must not hold state or fetch");
  console.log("SN541_3 PASS: subtle active styling, aria-current, accessible label, server-safe, zero state");

  // SN541_4
  const banned = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  const own = [navFile, "scripts/check-m541-studio-nav-bar.ts"];
  for (const rel of own) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "SN541_4: banned term " + String(re) + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "SN541_4: protected path " + rel);
  }
  console.log("SN541_4 PASS: 0 banned terms, 0 escape types, 0 protected-path matches");

  // SN541_5
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "SN541_5: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "SN541_5: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "SN541_5: unexpected changed files: " + unexpected.join(", "));
  }
  console.log("SN541_5 PASS: purely additive, zero deletions, zero frozen paths touched (merge-base " + base.slice(0, 8) + ")");

  // SN541_6
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    const cur = sha256(readRel(s));
    const ref = sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" }));
    assert.equal(cur, ref, "SN541_6: sealed script drifted " + s);
  }
  console.log("SN541_6 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
