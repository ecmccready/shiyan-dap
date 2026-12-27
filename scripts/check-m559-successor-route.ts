/**
 * M559 - Dedicated /successor Studio route check.
 * Pass 3, PR 3 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 *   SR559_1: /successor route exists and is static
 *   SR559_2: renders ComputeStudioNavBar, SuccessorAdvantageCard, SealedLedgerReplayPanel
 *   SR559_3: progressive disclosure, calm studio grammar, links to /foundry /evaluate /launch /workbench
 *   SR559_4: honesty markers and Profile A/B/C separation
 *   SR559_5: frozen front page untouched; route server-rendered
 *   SR559_6: zero banned terms, escape types, overclaims
 *   SR559_7: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";


const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/successor-machine/SuccessorAdvantageCard.tsx",
  "scripts/check-m557-successor-advantage-card.ts",
  "src/components/successor-machine/SealedLedgerReplayPanel.tsx",
  "scripts/check-m558-sealed-ledger-panel.ts",
  "src/app/successor/page.tsx",
  "scripts/check-m559-successor-route.ts",
  "src/lib/successor-machine-proof/m560-successor-e2e-audit.ts",
  "scripts/check-m560-successor-e2e-audit.ts",
  "src/lib/successor-machine-proof/m561-successor-convergence-gate.ts",
  "src/app/pre-seed/page.tsx",
  "scripts/check-m561-successor-convergence-gate.ts",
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
  const pageFile = "src/app/successor/page.tsx";
  const page = readRel(pageFile);
  readRel("scripts/check-m559-successor-route.ts");

  // SR559_1
  assert.equal(page.includes('export const dynamic = "force-static"'), true, "SR559_1: /successor must be force-static");
  assert.equal(/searchParams|cookies\(|headers\(|force-dynamic/.test(page), false, "SR559_1: /successor must not be dynamic");
  assert.equal(page.includes("export const metadata"), true, "SR559_1: metadata missing");
  console.log("SR559_1 PASS: /successor route exists and is declared static");

  // SR559_2
  assert.equal(page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"'), true, "SR559_2: nav import missing");
  assert.equal(page.includes("<ComputeStudioNavBar />"), true, "SR559_2: nav not rendered");
  assert.equal(page.includes("<SuccessorAdvantageCard />"), true, "SR559_2: advantage card not rendered");
  assert.equal(page.includes("<SealedLedgerReplayPanel />"), true, "SR559_2: ledger panel not rendered");
  assert.equal(page.includes('data-successor-route="M559"'), true, "SR559_2: route marker missing");
  console.log("SR559_2 PASS: /successor renders ComputeStudioNavBar, SuccessorAdvantageCard, SealedLedgerReplayPanel");

  // SR559_3
  assert.equal(page.includes("<details"), true, "SR559_3: progressive disclosure missing");
  for (const cls of ["max-w-6xl", "rounded-2xl border border-white/[0.08] bg-[#11151c]", "text-[#2dd4bf]", "text-[#f3f5f8]", "text-[#b6c0ce]"]) {
    assert.equal(page.includes(cls), true, "SR559_3: studio visual grammar missing " + cls);
  }
  for (const href of ["/foundry", "/evaluate", "/launch", "/workbench"]) {
    assert.equal(page.includes('href: "' + href + '"'), true, "SR559_3: studio link missing " + href);
    assert.equal(existsSync(path.join(ROOT, "src/app" + href + "/page.tsx")), true, "SR559_3: linked route missing " + href);
  }
  console.log("SR559_3 PASS: progressive disclosure, calm studio grammar, links to /foundry /evaluate /launch /workbench");

  // SR559_4
  const corpus =
    page +
    "\n" +
    readRel("src/components/successor-machine/SuccessorAdvantageCard.tsx") +
    "\n" +
    readRel("src/components/successor-machine/SealedLedgerReplayPanel.tsx");
  for (const marker of [
    "CPU_LIVE",
    "SIMULATION_ONLY",
    "NOT_ESTABLISHED",
    "Profile A",
    "Profile B",
    "Profile C",
    "canOverrideCpuGate: false",
    'Physical board remains "needs real board".',
  ]) {
    assert.equal(corpus.includes(marker), true, "SR559_4: honesty marker missing " + marker);
  }
  console.log("SR559_4 PASS: honesty markers and Profile A/B/C separation present");

  // SR559_5
  assert.equal(
    sha256(readRel("src/app/page.tsx")),
    sha256(execSync("git show origin/main:src/app/page.tsx", { cwd: ROOT, encoding: "utf8" })),
    "SR559_5: frozen front page changed",
  );
  assert.equal(page.includes('"use client"'), false, "SR559_5: route must be server-rendered");
  console.log("SR559_5 PASS: frozen src/app/page.tsx byte-identical to origin/main; /successor server-rendered");

  // SR559_6
  const files = [pageFile, "scripts/check-m559-successor-route.ts"];
  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "SR559_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(page), false, "SR559_6: overclaim " + String(re));
  }
  console.log("SR559_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  // SR559_7
  const importLines = page.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m5(4[7-9]|5[0-6])-|successor-machine-proof/i.test(l)), false, "SR559_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "SR559_7: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "SR559_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "SR559_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "SR559_7: sealed script drifted " + s);
  }
  console.log("SR559_7 PASS: purely additive, zero frozen paths, no M547-M556 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
