/**
 * M575 - Dedicated /convergence Studio route check.
 * Pass 3, PR 3 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 *   MG575_1: /convergence route exists and is static; only Next-allowed exports
 *   MG575_2: renders ComputeStudioNavBar, MultiGenConvergenceCard, UnseenTransferLedgerPanel
 *   MG575_3: progressive disclosure, calm studio grammar, links to /successor /foundry /evaluate /launch /workbench
 *   MG575_4: honesty markers and Profile A/B/C separation
 *   MG575_5: frozen front page and /successor untouched; route server-rendered
 *   MG575_6: zero banned terms, escape types, overclaims
 *   MG575_7: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/multigen-successor/MultiGenConvergenceCard.tsx",
  "scripts/check-m573-multigen-card.ts",
  "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx",
  "scripts/check-m574-unseen-transfer-panel.ts",
  "src/app/convergence/page.tsx",
  "scripts/check-m575-convergence-route.ts",
  "src/lib/multigen-successor/m576-convergence-e2e-audit.ts",
  "scripts/check-m576-convergence-e2e-audit.ts",
  "src/lib/multigen-successor/m577-multigen-convergence-gate.ts",
  "scripts/check-m577-multigen-convergence-gate.ts",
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
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/app/successor/",
  "src/components/successor-machine/",
  "src/lib/successor-machine-proof/m561-",
  "src/lib/successor-machine-proof/m562-",
  "scripts/check-m561-",
  "scripts/check-m562-",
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

function sameAsMain(rel: string): boolean {
  return sha256(readRel(rel)) === sha256(execSync("git show origin/main:" + rel, { cwd: ROOT, encoding: "utf8" }));
}

function main(): void {
  const started = Date.now();
  const pageFile = "src/app/convergence/page.tsx";
  const page = readRel(pageFile);
  readRel("scripts/check-m575-convergence-route.ts");

  assert.equal(page.includes('export const dynamic = "force-static"'), true, "MG575_1: /convergence must be force-static");
  assert.equal(/searchParams|cookies\(|headers\(|force-dynamic/.test(page), false, "MG575_1: /convergence must not be dynamic");
  assert.equal(page.includes("export const metadata"), true, "MG575_1: metadata missing");
  const exported = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map((m) => m[1]);
  const custom = exported.filter((n) => !["dynamic", "metadata", "MultiGenConvergenceStudioPage"].includes(n));
  assert.deepEqual(custom, [], "MG575_1: custom exports from page: " + custom.join(", "));
  console.log("MG575_1 PASS: /convergence route exists, declared static, no custom exports (" + exported.join(", ") + ")");

  assert.equal(page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"'), true, "MG575_2: nav import missing");
  assert.equal(page.includes("<ComputeStudioNavBar />"), true, "MG575_2: nav not rendered");
  assert.equal(page.includes("<MultiGenConvergenceCard />"), true, "MG575_2: convergence card not rendered");
  assert.equal(page.includes("<UnseenTransferLedgerPanel />"), true, "MG575_2: transfer panel not rendered");
  assert.equal(page.includes('data-convergence-route="M575"'), true, "MG575_2: route marker missing");
  console.log("MG575_2 PASS: /convergence renders ComputeStudioNavBar, MultiGenConvergenceCard, UnseenTransferLedgerPanel");

  assert.equal(page.includes("<details"), true, "MG575_3: progressive disclosure missing");
  for (const cls of ["max-w-6xl", "rounded-2xl border border-white/[0.08] bg-[#11151c]", "text-[#2dd4bf]", "text-[#f3f5f8]", "text-[#b6c0ce]"]) {
    assert.equal(page.includes(cls), true, "MG575_3: studio visual grammar missing " + cls);
  }
  for (const href of ["/successor", "/foundry", "/evaluate", "/launch", "/workbench"]) {
    assert.equal(page.includes('href: "' + href + '"'), true, "MG575_3: studio link missing " + href);
    assert.equal(existsSync(path.join(ROOT, "src/app" + href + "/page.tsx")), true, "MG575_3: linked route missing " + href);
  }
  console.log("MG575_3 PASS: progressive disclosure, calm studio grammar, links to /successor /foundry /evaluate /launch /workbench");

  const corpus =
    page +
    "\n" +
    readRel("src/components/multigen-successor/MultiGenConvergenceCard.tsx") +
    "\n" +
    readRel("src/components/multigen-successor/UnseenTransferLedgerPanel.tsx");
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
    assert.equal(corpus.includes(marker), true, "MG575_4: honesty marker missing " + marker);
  }
  console.log("MG575_4 PASS: honesty markers and Profile A/B/C separation present");

  assert.equal(sameAsMain("src/app/page.tsx"), true, "MG575_5: frozen front page changed");
  assert.equal(sameAsMain("src/app/successor/page.tsx"), true, "MG575_5: /successor changed");
  assert.equal(sameAsMain("src/components/bootstrap-preseed/ComputeStudioNavBar.tsx"), true, "MG575_5: nav bar changed");
  assert.equal(page.includes('"use client"'), false, "MG575_5: route must be server-rendered");
  console.log("MG575_5 PASS: frozen src/app/page.tsx, /successor, and ComputeStudioNavBar byte-identical to origin/main; /convergence server-rendered");

  const files = [pageFile, "scripts/check-m575-convergence-route.ts"];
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
    for (const re of banned) assert.equal(re.test(content), false, "MG575_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(page), false, "MG575_6: overclaim " + String(re));
  }
  console.log("MG575_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = page.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
  assert.equal(importLines.some((l) => /m56[2-9]-|m57[0-2]-/i.test(l)), false, "MG575_7: parallel-pass import");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MG575_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MG575_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MG575_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sameAsMain(s), true, "MG575_7: sealed script drifted " + s);
  }
  console.log("MG575_7 PASS: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
