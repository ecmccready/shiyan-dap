/**
 * M543 - Dedicated /pre-seed Studio route check.
 * Pass 3, PR 3 of 5 in the M531-M546 Bootstrap -> Pre-Seed sequence.
 *
 *   PR543_1: /pre-seed route exists and is static
 *   PR543_2: renders ComputeStudioNavBar with activeRoute="/pre-seed" and BootstrapPreSeedStudioCard
 *   PR543_3: progressive disclosure for technical diligence details, calm studio grammar
 *   PR543_4: honesty markers and Profile A/B/C separation
 *   PR543_5: zero banned terms, escape types, protected paths, overclaims
 *   PR543_6: additive, zero frozen paths, sealed ACV unchanged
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
  const pageFile = "src/app/pre-seed/page.tsx";
  const page = readRel(pageFile);

  // PR543_1
  assert.equal(page.includes('export const dynamic = "force-static"'), true, "PR543_1: /pre-seed must be force-static");
  assert.equal(/searchParams|cookies\(|headers\(|force-dynamic/.test(page), false, "PR543_1: /pre-seed must not be dynamic");
  assert.equal(page.includes("export const metadata"), true, "PR543_1: metadata missing");
  console.log("PR543_1 PASS: /pre-seed route exists and is declared static");

  // PR543_2
  assert.equal(page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"'), true, "PR543_2: nav import missing");
  assert.equal(page.includes('<ComputeStudioNavBar activeRoute="/pre-seed" />'), true, "PR543_2: nav activeRoute missing");
  assert.equal(page.includes("<BootstrapPreSeedStudioCard />"), true, "PR543_2: card not rendered");
  assert.equal(page.includes('data-preseed-route="M543"'), true, "PR543_2: route marker missing");
  console.log("PR543_2 PASS: /pre-seed renders ComputeStudioNavBar (activeRoute=/pre-seed) and BootstrapPreSeedStudioCard");

  // PR543_3
  assert.equal(page.includes("<details"), true, "PR543_3: progressive disclosure missing");
  assert.equal(page.includes("View technical diligence details"), true, "PR543_3: diligence disclosure missing");
  for (const cls of ["max-w-6xl", "rounded-2xl border border-white/[0.08] bg-[#11151c]", "text-[#2dd4bf]", "text-[#f3f5f8]", "text-[#b6c0ce]"]) {
    assert.equal(page.includes(cls), true, "PR543_3: studio visual grammar missing " + cls);
  }
  for (const href of ["/evaluate", "/asset", "/foundry", "/launch"]) {
    assert.equal(page.includes('href: "' + href + '"'), true, "PR543_3: diligence link missing " + href);
  }
  console.log("PR543_3 PASS: progressive disclosure and calm studio visual grammar present");

  // PR543_4
  const corpus = page + "\n" + readRel("src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx");
  for (const marker of [
    "CPU_LIVE",
    "SIMULATION_ONLY",
    "NOT_ESTABLISHED",
    "Profile A",
    "Profile B",
    "Profile C",
    "VERIFIED_NOW",
    "GATED_ON_CUSTOMER_RUN",
    "billingWritesEnabled: false",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    "LOCKED (0 of 5)",
    "needs real board",
  ]) {
    assert.equal(corpus.includes(marker), true, "PR543_4: missing honesty marker " + marker);
  }
  console.log("PR543_4 PASS: honesty markers and Profile A/B/C separation present on /pre-seed");

  // PR543_5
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
    pageFile,
    "scripts/check-m543-preseed-route.ts",
    "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
    "src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx",
  ];
  for (const rel of own) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "PR543_5: banned term " + String(re) + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "PR543_5: protected path " + rel);
  }
  const overclaims = [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /\bachieved[- ]savings\b/i,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /billingWritesEnabled\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
  ];
  for (const re of overclaims) assert.equal(re.test(corpus), false, "PR543_5: overclaim " + String(re));
  console.log("PR543_5 PASS: 0 banned terms, 0 escape types, 0 protected paths, 0 overclaims");

  // PR543_6
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "PR543_6: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "PR543_6: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "PR543_6: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(
      sha256(readRel(s)),
      sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })),
      "PR543_6: sealed script drifted " + s,
    );
  }
  console.log("PR543_6 PASS: purely additive, zero frozen paths, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
