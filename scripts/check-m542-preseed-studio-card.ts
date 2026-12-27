/**
 * M542 - Bootstrap -> Pre-Seed Studio Card check.
 * Pass 3, PR 2 of 5 in the M531-M546 Bootstrap -> Pre-Seed sequence.
 *
 *   PS542_1: card exists, exports BootstrapPreSeedStudioCard, builds on the M541 component directory
 *   PS542_2: trajectory stages cover asset consolidation, self-contained evaluation, compounding proof, IP/licensing
 *   PS542_3: VERIFIED_NOW items and GATED_ON_CUSTOMER_RUN items are separated and labeled
 *   PS542_4: IP/licensing boundary billingWritesEnabled: false and Profile A/B/C honesty footer
 *   PS542_5: progressive disclosure, zero banned terms, zero escape types, zero overclaims
 *   PS542_6: purely additive, zero frozen paths, sealed ACV scripts unchanged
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
  const cardFile = "src/components/bootstrap-preseed/BootstrapPreSeedStudioCard.tsx";

  // PS542_1
  const card = readRel(cardFile);
  assert.equal(existsSync(path.join(ROOT, "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx")), true, "PS542_1: M541 nav bar missing");
  assert.equal(card.includes("export function BootstrapPreSeedStudioCard"), true, "PS542_1: card export missing");
  assert.equal(card.includes("export default BootstrapPreSeedStudioCard"), true, "PS542_1: default export missing");
  assert.equal(card.includes("data-bootstrap-preseed-studio-card={M542_MILESTONE}"), true, "PS542_1: data marker missing");
  assert.equal(card.includes('"use client"'), false, "PS542_1: card must stay server-safe");
  console.log("PS542_1 PASS: BootstrapPreSeedStudioCard exists beside the M541 nav bar");

  // PS542_2
  for (const stage of ["Asset consolidation", "Self-contained evaluation", "Compounding proof", "IP and licensing foundation"]) {
    assert.equal(card.includes('"' + stage + '"'), true, "PS542_2: missing trajectory stage " + stage);
  }
  assert.equal((card.match(/data-preseed-stage=/g) ?? []).length, 1, "PS542_2: stage marker missing");
  console.log("PS542_2 PASS: Bootstrap -> Pre-Seed trajectory stages present (4 stages)");

  // PS542_3
  for (const marker of [
    "CPU_LIVE compounding proof",
    "Standalone outside evaluator",
    "Merkle proof chain",
    "Virtual Silicon Foundry",
    "Repeatable, independently verified net compute improvement",
    "Stage-1 license conversion",
  ]) {
    assert.equal(card.includes(marker), true, "PS542_3: missing evidence item " + marker);
  }
  assert.equal(card.includes("PRESEED_VERIFIED_NOW"), true, "PS542_3: VERIFIED_NOW list missing");
  assert.equal(card.includes("PRESEED_GATED_ON_CUSTOMER_RUN"), true, "PS542_3: GATED_ON_CUSTOMER_RUN list missing");
  assert.equal(card.includes('status: "VERIFIED_NOW"'), true, "PS542_3: VERIFIED_NOW status missing");
  assert.equal(card.includes('status: "GATED_ON_CUSTOMER_RUN"'), true, "PS542_3: GATED status missing");
  assert.equal(card.includes("SIMULATION_ONLY"), true, "PS542_3: foundry SIMULATION_ONLY missing");
  console.log("PS542_3 PASS: VERIFIED_NOW (4) and GATED_ON_CUSTOMER_RUN (2) evidence separated");

  // PS542_4
  assert.equal(card.includes("billingWritesEnabled: false"), true, "PS542_4: billingWritesEnabled: false missing");
  assert.equal(/billingWritesEnabled:\s*true/.test(card), false, "PS542_4: billing writes enabled");
  for (const marker of [
    "Profile A",
    "Profile B",
    "Profile C",
    "CPU_LIVE",
    "SIMULATION_ONLY",
    "NOT_ESTABLISHED",
    "canOverrideCpuGate: false",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    "LOCKED (0 of 5)",
    "needs real board",
    "data-preseed-honesty-footer",
  ]) {
    assert.equal(card.includes(marker), true, "PS542_4: missing honesty marker " + marker);
  }
  console.log("PS542_4 PASS: IP/licensing boundary billingWritesEnabled: false and Profile A/B/C honesty footer present");

  // PS542_5
  assert.equal((card.match(/<details/g) ?? []).length >= 2, true, "PS542_5: progressive disclosure missing");
  const banned = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  const own = [cardFile, "scripts/check-m542-preseed-studio-card.ts", "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx"];
  for (const rel of own) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "PS542_5: banned term " + String(re) + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "PS542_5: protected path " + rel);
  }
  const overclaims = [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /\bachieved[- ]savings\b/i,
    /customerSavingsStatus\s*[:=]\s*"MEASURED"/,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /billingWritesEnabled\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
  ];
  for (const re of overclaims) assert.equal(re.test(card), false, "PS542_5: overclaim " + String(re));
  console.log("PS542_5 PASS: progressive disclosure present; 0 banned terms, 0 escape types, 0 overclaims");

  // PS542_6
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "PS542_6: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "PS542_6: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "PS542_6: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    const cur = sha256(readRel(s));
    const ref = sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" }));
    assert.equal(cur, ref, "PS542_6: sealed script drifted " + s);
  }
  console.log("PS542_6 PASS: purely additive, zero frozen paths, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
