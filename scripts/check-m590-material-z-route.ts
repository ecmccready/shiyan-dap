/**
 * M590 - Dedicated /material-z Studio route check.
 * Pass 3, PR 3 of 5 in the M578-M592 Computational Material Z sequence.
 *
 *   MZ590_1: route and check exist; static route
 *   MZ590_2: exports only dynamic, metadata, and the default component (Next.js 16 rule)
 *   MZ590_3: shared ComputeStudioNavBar, M588 card, and M589 panel composed
 *   MZ590_4: calm layout, progressive disclosure, links to /convergence, /successor, /foundry, /evaluate, /launch, /workbench
 *   MZ590_5: Profile A/B/C boundaries stated
 *   MZ590_6: zero banned terms, escape types, overclaims
 *   MZ590_7: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const MZ_PASS3_FILES: readonly string[] = [
  "src/components/material-z/MaterialZConstitutiveCard.tsx",
  "scripts/check-m588-material-z-card.ts",
  "src/components/material-z/MaterialZLedgerPanel.tsx",
  "scripts/check-m589-material-z-ledger-panel.ts",
  "src/app/material-z/page.tsx",
  "scripts/check-m590-material-z-route.ts",
  "src/lib/material-z/m591-material-z-e2e-audit.ts",
  "scripts/check-m591-material-z-e2e-audit.ts",
  "src/lib/material-z/m592-material-z-convergence-gate.ts",
  "scripts/check-m592-material-z-convergence-gate.ts",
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

function bannedTermPatterns(): RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
}

function main(): void {
  const started = Date.now();
  const pageFile = "src/app/material-z/page.tsx";
  const page = readRel(pageFile);
  readRel("scripts/check-m590-material-z-route.ts");
  assert.equal(page.includes('export const dynamic = "force-static"'), true, "MZ590_1: not static");
  assert.equal(/force-dynamic|searchParams|"use client"/.test(page), false, "MZ590_1: dynamic route");
  console.log("MZ590_1 PASS: /material-z route exists and is force-static");

  const exportsFound = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map((m) => m[1]);
  assert.deepEqual([...exportsFound].sort(), ["MaterialZStudioPage", "dynamic", "metadata"], "MZ590_2: unexpected exports " + exportsFound.join(","));
  assert.equal(page.includes("export const metadata"), true);
  console.log("MZ590_2 PASS: exports only dynamic, metadata, and default MaterialZStudioPage");

  assert.equal(page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"') && page.includes("<ComputeStudioNavBar />"), true, "MZ590_3: nav");
  assert.equal(page.includes("<MaterialZConstitutiveCard />"), true, "MZ590_3: card");
  assert.equal(page.includes("<MaterialZLedgerPanel />"), true, "MZ590_3: panel");
  console.log("MZ590_3 PASS: ComputeStudioNavBar, MaterialZConstitutiveCard, and MaterialZLedgerPanel composed");

  assert.equal(page.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]") && page.includes("max-w-6xl"), true, "MZ590_4: calm layout");
  assert.equal(page.includes("<details"), true, "MZ590_4: progressive disclosure");
  for (const h of ["/convergence", "/successor", "/foundry", "/evaluate", "/launch", "/workbench"]) {
    assert.equal(page.includes('href: "' + h + '"'), true, "MZ590_4: missing link " + h);
    assert.equal(existsSync(path.join(ROOT, "src/app" + h + "/page.tsx")), true, "MZ590_4: link target missing " + h);
  }
  console.log("MZ590_4 PASS: calm layout, progressive disclosure, links to /convergence, /successor, /foundry, /evaluate, /launch, /workbench");

  for (const m of ["Profile A", "CPU_LIVE", "Profile B", "SIMULATION_ONLY", "canOverrideCpuGate: false", "Profile C", "NOT_ESTABLISHED", "GPU/TPU NOT_AVAILABLE", "Physical chip NOT_ESTABLISHED", "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real"]) {
    assert.equal(page.includes(m), true, "MZ590_5: missing " + m);
  }
  console.log("MZ590_5 PASS: Profile A/B/C boundaries stated");

  const files = [pageFile, "scripts/check-m590-material-z-route.ts"];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of bannedTermPatterns()) assert.equal(re.test(content), false, "MZ590_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i, /canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(page), false, "MZ590_6: overclaim " + String(re));
  }
  console.log("MZ590_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = page.split("\n").filter((x) => /^\s*(import|export)\b.*\bfrom\b/.test(x) || /\bimport\(/.test(x));
  assert.equal(importLines.some((x) => /m5(7[89]|8[0-7])-/i.test(x)), false, "MZ590_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (f) => f !== "tsconfig.tsbuildinfo" && !f.startsWith(".next/") && f !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MZ590_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MZ590_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !MZ_PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MZ590_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", "src/app/page.tsx"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MZ590_7: sealed file drifted " + s);
  }
  console.log("MZ590_7 PASS: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
