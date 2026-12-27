/**
 * M529 - End-to-End Virtual Silicon Foundry UI/UX, Route, and Honesty-Copy Audit.
 * Pass 4, PR 4 of 5 in the M511-M530 Shiyan Virtual Silicon Foundry -
 * Blackwell Reference Architecture & Recursive Architecture Builder sequence.
 *
 * Audits:
 *   VF529_1: /foundry route and all src/components/virtual-silicon-foundry/* files exist
 *   VF529_2: /foundry composes M526 + M527 and links to /, /launch, /asset, /workbench, /workbench/equivalent-linear
 *   VF529_3: Profile A / B / C clarity (CPU_LIVE, SIMULATION_ONLY, NOT_ESTABLISHED) and progressive disclosure
 *   VF529_4: Strict honesty markers (evidenceOnly, canOverrideCpuGate, reference envelope, non-wins, board caveat)
 *   VF529_5: Zero banned terms and zero escape types across Pass 4 files
 *   VF529_6: Protected-path regex compliance (0 matches)
 *   VF529_7: Zero overclaims (no live Blackwell / GPU / physical-chip performance claims, no achieved-savings claims)
 *   VF529_8: Frozen paths untouched and purely additive diff against the merge-base with origin/main
 *   VF529_9: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const COMPONENT_DIR = "src/components/virtual-silicon-foundry";

const REQUIRED_COMPONENT_FILES = [
  "src/components/virtual-silicon-foundry/FoundryProfileBoundaryCard.tsx",
  "src/components/virtual-silicon-foundry/RecursiveArchitectureExplorer.tsx",
  "src/components/virtual-silicon-foundry/VirtualSiliconFoundryShell.tsx",
] as const;

const PASS4_ALLOWED_DIFF_FILES: readonly string[] = [
  ...REQUIRED_COMPONENT_FILES,
  "src/app/foundry/page.tsx",
  "scripts/check-m529-virtual-silicon-foundry-e2e.ts",
  "src/lib/virtual-silicon-foundry/m530-foundry-convergence-gate.ts",
  "scripts/check-m530-foundry-convergence.ts",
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
  "README.md",
  "src/app/page.tsx",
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

function foundryComponentFiles(): string[] {
  const dir = path.join(ROOT, COMPONENT_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".tsx") || name.endsWith(".ts"))
    .map((name) => COMPONENT_DIR + "/" + name)
    .sort();
}

function main(): void {
  const started = Date.now();

  // VF529_1
  assert.equal(existsSync(path.join(ROOT, "src/app/foundry/page.tsx")), true, "VF529_1: missing /foundry route");
  for (const rel of REQUIRED_COMPONENT_FILES) {
    assert.equal(existsSync(path.join(ROOT, rel)), true, "VF529_1: missing " + rel);
  }
  const componentFiles = foundryComponentFiles();
  assert.equal(componentFiles.length >= REQUIRED_COMPONENT_FILES.length, true, "VF529_1: component directory incomplete");
  console.log(
    "VF529_1 PASS: /foundry route and " + String(componentFiles.length) + " virtual-silicon-foundry component files exist",
  );

  const pageSrc = readRel("src/app/foundry/page.tsx");
  const shellSrc = readRel("src/components/virtual-silicon-foundry/VirtualSiliconFoundryShell.tsx");
  const cardSrc = readRel("src/components/virtual-silicon-foundry/FoundryProfileBoundaryCard.tsx");
  const explorerSrc = readRel("src/components/virtual-silicon-foundry/RecursiveArchitectureExplorer.tsx");
  const foundryCorpus = [pageSrc, ...componentFiles.map((f) => readRel(f))].join("\n");

  // VF529_2
  assert.equal(pageSrc.includes("VirtualSiliconFoundryShell"), true, "VF529_2: /foundry must render the shell");
  assert.equal(shellSrc.includes("FoundryProfileBoundaryCard"), true, "VF529_2: shell must compose M526 card");
  assert.equal(shellSrc.includes("RecursiveArchitectureExplorer"), true, "VF529_2: shell must compose M527 explorer");
  for (const href of ["/", "/launch", "/asset", "/workbench", "/workbench/equivalent-linear"]) {
    assert.equal(
      shellSrc.includes('href: "' + href + '"') || shellSrc.includes('href="' + href + '"'),
      true,
      "VF529_2: /foundry missing nav link to " + href,
    );
  }
  console.log("VF529_2 PASS: /foundry composes M526 + M527 and links to /, /launch, /asset, /workbench, /workbench/equivalent-linear");

  // VF529_3
  for (const marker of ["Profile A", "Profile B", "Profile C", "CPU_LIVE", "SIMULATION_ONLY", "NOT_ESTABLISHED"]) {
    assert.equal(cardSrc.includes(marker), true, "VF529_3: profile card missing " + marker);
  }
  assert.equal(cardSrc.includes('data-foundry-profile="profile-a"') || cardSrc.includes("profile-a"), true, "VF529_3: profile A missing");
  assert.equal((cardSrc.match(/<details/g) ?? []).length >= 2, true, "VF529_3: M526 card lacks progressive disclosure");
  assert.equal((explorerSrc.match(/<details/g) ?? []).length >= 3, true, "VF529_3: M527 explorer lacks progressive disclosure");
  assert.equal(shellSrc.includes("<details"), true, "VF529_3: shell lacks progressive disclosure");
  assert.equal(explorerSrc.includes("A(n+1) = A(n) + ΔA_verified"), true, "VF529_3: recursive update rule missing");
  console.log("VF529_3 PASS: Profile A/B/C separated clearly, progressive disclosure present, recursive rule stated");

  // VF529_4
  for (const marker of [
    "evidenceOnly: true",
    "canOverrideCpuGate: false",
    "REFERENCE_ENVELOPE_SIMULATION_ONLY",
    "B200-class",
    "GB300 NVL72-class",
    "NOT_PROMOTED",
    "0.3028",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    "LOCKED (0 of 5)",
    "needs real board",
    "CELL",
    "CLUSTER",
    "GLOBAL",
    "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)",
  ]) {
    assert.equal(foundryCorpus.includes(marker), true, "VF529_4: /foundry missing honesty marker " + marker);
  }
  for (const api of [
    "/api/v1/orchestrator/aethel-asset",
    "/api/v1/orchestrator/equivalent-linear-material",
    "/api/v1/orchestrator/virtual-gpu-trajectory",
  ]) {
    assert.equal(explorerSrc.includes(api), true, "VF529_4: explorer missing read-only API link " + api);
    const routeFile = "src/app" + api + "/route.ts";
    assert.equal(existsSync(path.join(ROOT, routeFile)), true, "VF529_4: linked API route missing on disk " + routeFile);
  }
  console.log("VF529_4 PASS: strict honesty markers and read-only Studio API links present on /foundry");

  // VF529_5
  const banned = [
    new RegExp("\\bla" + "yer\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpati" + "ents?\\b", "i"),
    new RegExp(":\\s*an" + "y\\b"),
    new RegExp("\\bas\\s+an" + "y\\b"),
    new RegExp("<an" + "y>"),
  ];
  const pass4Present = PASS4_ALLOWED_DIFF_FILES.filter((f) => existsSync(path.join(ROOT, f)));
  for (const rel of pass4Present) {
    const content = readRel(rel);
    for (const re of banned) {
      assert.equal(re.test(content), false, "VF529_5: banned term " + String(re) + " in " + rel);
    }
  }
  console.log("VF529_5 PASS: 0 banned terms and 0 escape types across " + String(pass4Present.length) + " Pass 4 files");

  // VF529_6
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of [...pass4Present, ...componentFiles]) {
    assert.equal(protectedPath.test(rel), false, "VF529_6: protected path " + rel);
  }
  console.log("VF529_6 PASS: 0 protected-path matches");

  // VF529_7
  const overclaims = [
    /\b(GPU|FPGA|ASIC|Blackwell|B200|GB300|TPU)\b[^.]{0,40}\b(speedup|faster|outperform\w*|performance gain)\b/i,
    /\b(live|measured|benchmarked)\s+(Blackwell|B200|GB300|GPU)\b/i,
    /\b(Blackwell|B200|GB300|GPU)\s+(hardware\s+)?(is\s+)?(live|available|measured)\b/i,
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /\bachieved[- ]savings\b/i,
    /\bsavings (were|have been|are) (achieved|realized|measured)\b/i,
    /customerSavingsStatus\s*[:=]\s*"MEASURED"/,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /acquisitionGate\s*[:=]\s*"UNLOCKED/,
    /evidenceOnly\s*[:=]\s*\{?false/,
  ];
  const uiFiles = [...new Set([...pass4Present, ...componentFiles])].filter(
    (f) => f.startsWith("src/components/") || f.startsWith("src/app/"),
  );
  for (const rel of uiFiles) {
    const content = readRel(rel);
    for (const re of overclaims) {
      assert.equal(re.test(content), false, "VF529_7: overclaim " + String(re) + " in " + rel);
    }
  }
  console.log("VF529_7 PASS: 0 live Blackwell / GPU / physical-chip or achieved-savings overclaims across " + String(uiFiles.length) + " foundry UI files");

  // VF529_8
  const base = mergeBase();
  const changed = [
    ...gitLines("diff --name-only " + base),
    ...gitLines("ls-files --others --exclude-standard"),
  ].filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts");
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "VF529_8: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "VF529_8: deletions present");
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  if (!regressionMode) {
    const unexpected = changed.filter((f) => !PASS4_ALLOWED_DIFF_FILES.includes(f));
    assert.deepEqual(unexpected, [], "VF529_8: unexpected changed files: " + unexpected.join(", "));
  }
  console.log("VF529_8 PASS: purely additive, zero deletions, zero frozen paths touched (merge-base " + base.slice(0, 8) + ")");

  // VF529_9
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    const cur = sha256(readRel(s));
    const ref = sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" }));
    assert.equal(cur, ref, "VF529_9: sealed script drifted " + s);
  }
  console.log("VF529_9 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
