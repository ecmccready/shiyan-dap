/**
 * M509 - End-to-End Production Launch UI/UX, Route, and Honesty-Copy Audit.
 * Pass 4, PR 4 of 5 in the M491-M510 Production-Grade Extrapolation Closure,
 * Pilot Evaluation Kit, Telemetry & /evaluate UX sequence.
 *
 * Audits:
 *   PL509_1: All 6 Compute / Silicon commercial routes exist (/, /launch, /asset, /evaluate, /workbench, /workbench/equivalent-linear)
 *   PL509_2: Calm nav coherence: /evaluate links to the other 5 routes; /launch and /asset link to /evaluate
 *   PL509_3: Progressive disclosure and calm composition on /evaluate (M506 card + M507 panel)
 *   PL509_4: Strict honesty markers on every commercial route (directly or via its composed studio shell)
 *   PL509_5: Zero banned terms and zero escape types across Pass 4 files
 *   PL509_6: Protected-path regex compliance (0 matches)
 *   PL509_7: Zero overclaims (no live GPU / FPGA / ASIC / Blackwell / hardware performance claims, no achieved-savings claims)
 *   PL509_8: Frozen paths untouched and purely additive diff against the merge-base with origin/main
 *   PL509_9: Sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");

const PASS4_FILES = [
  "src/components/production-launch/PilotEvaluationStudioCard.tsx",
  "src/components/production-launch/GeneralizationAndTelemetryPanel.tsx",
  "src/components/production-launch/EvaluateStudioShell.tsx",
  "src/app/evaluate/page.tsx",
  "src/app/launch/page.tsx",
  "src/app/asset/page.tsx",
  "scripts/check-m509-production-launch-e2e.ts",
] as const;

const PASS4_ALLOWED_DIFF_FILES: readonly string[] = [
  ...PASS4_FILES,
  "src/lib/production-launch/m510-production-convergence-gate.ts",
  "scripts/check-m510-production-convergence.ts",
];

interface RouteSpec {
  readonly route: string;
  readonly filePath: string;
  readonly composedFiles: readonly string[];
}

const COMMERCIAL_ROUTES: readonly RouteSpec[] = [
  { route: "/", filePath: "src/app/page.tsx", composedFiles: [] },
  {
    route: "/launch",
    filePath: "src/app/launch/page.tsx",
    composedFiles: ["src/components/commercial-launch/CommercialLaunchStudioShell.tsx"],
  },
  {
    route: "/asset",
    filePath: "src/app/asset/page.tsx",
    composedFiles: [
      "src/components/aethel-asset/AethelAssetStudioShell.tsx",
      "src/components/aethel-asset/AethelAssetOverviewCard.tsx",
    ],
  },
  {
    route: "/evaluate",
    filePath: "src/app/evaluate/page.tsx",
    composedFiles: [
      "src/components/production-launch/EvaluateStudioShell.tsx",
      "src/components/production-launch/PilotEvaluationStudioCard.tsx",
      "src/components/production-launch/GeneralizationAndTelemetryPanel.tsx",
    ],
  },
  { route: "/workbench", filePath: "src/app/workbench/page.tsx", composedFiles: [] },
  {
    route: "/workbench/equivalent-linear",
    filePath: "src/app/workbench/equivalent-linear/page.tsx",
    composedFiles: [],
  },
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

function routeCorpus(spec: RouteSpec): string {
  return [spec.filePath, ...spec.composedFiles].map((f) => readRel(f)).join("\n");
}

function main(): void {
  const started = Date.now();

  // PL509_1
  for (const spec of COMMERCIAL_ROUTES) {
    assert.equal(existsSync(path.join(ROOT, spec.filePath)), true, "PL509_1: missing route " + spec.route);
  }
  console.log("PL509_1 PASS: all 6 Compute / Silicon commercial routes exist (/, /launch, /asset, /evaluate, /workbench, /workbench/equivalent-linear)");

  // PL509_2
  const evaluateCorpus = routeCorpus(COMMERCIAL_ROUTES[3]);
  for (const href of ["/", "/launch", "/asset", "/workbench", "/workbench/equivalent-linear"]) {
    assert.equal(
      evaluateCorpus.includes('href: "' + href + '"') || evaluateCorpus.includes('href="' + href + '"'),
      true,
      "PL509_2: /evaluate missing nav link to " + href,
    );
  }
  for (const rel of ["src/app/launch/page.tsx", "src/app/asset/page.tsx"]) {
    assert.equal(readRel(rel).includes('href="/evaluate"'), true, "PL509_2: " + rel + " missing /evaluate link");
  }
  console.log("PL509_2 PASS: calm nav coherence (/evaluate -> 5 routes; /launch and /asset -> /evaluate)");

  // PL509_3
  const shellSrc = readRel("src/components/production-launch/EvaluateStudioShell.tsx");
  assert.equal(shellSrc.includes("PilotEvaluationStudioCard"), true, "PL509_3: shell must compose M506 card");
  assert.equal(shellSrc.includes("GeneralizationAndTelemetryPanel"), true, "PL509_3: shell must compose M507 panel");
  assert.equal(readRel("src/app/evaluate/page.tsx").includes("EvaluateStudioShell"), true, "PL509_3: /evaluate must render shell");
  const cardSrc = readRel("src/components/production-launch/PilotEvaluationStudioCard.tsx");
  const panelSrc = readRel("src/components/production-launch/GeneralizationAndTelemetryPanel.tsx");
  assert.equal(cardSrc.includes("<details"), true, "PL509_3: M506 card lacks progressive disclosure");
  assert.equal((panelSrc.match(/<details/g) ?? []).length >= 3, true, "PL509_3: M507 panel lacks progressive disclosure");
  for (const stage of ["Assessment", "Proof Pilot", "Acceptance Gate", "Commercial License"]) {
    assert.equal(cardSrc.includes('"' + stage + '"'), true, "PL509_3: M506 card missing stage " + stage);
  }
  console.log("PL509_3 PASS: /evaluate composes M506 + M507 with progressive disclosure and the 4-stage pilot path");

  // PL509_4
  for (const spec of COMMERCIAL_ROUTES) {
    const corpus = routeCorpus(spec);
    assert.equal(corpus.includes("CPU_LIVE") || corpus.includes("CPU is the sole live"), true, "PL509_4: " + spec.route + " missing CPU_LIVE marker");
    assert.equal(corpus.includes("SIMULATION_ONLY"), true, "PL509_4: " + spec.route + " missing SIMULATION_ONLY marker");
  }
  const evaluateAll = evaluateCorpus;
  for (const marker of [
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    "LOCKED (0 of 5)",
    "needs real board",
    "NOT_PROMOTED",
    "0.0149",
    "1.0000",
  ]) {
    assert.equal(evaluateAll.includes(marker), true, "PL509_4: /evaluate missing honesty marker " + marker);
  }
  console.log("PL509_4 PASS: strict honesty markers present across all 6 commercial routes");

  // PL509_5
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
      assert.equal(re.test(content), false, "PL509_5: banned term " + String(re) + " in " + rel);
    }
  }
  console.log("PL509_5 PASS: 0 banned terms and 0 escape types across " + String(pass4Present.length) + " Pass 4 files");

  // PL509_6
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/glo" + "bal\\/", "i");
  for (const rel of pass4Present) {
    assert.equal(protectedPath.test(rel), false, "PL509_6: protected path " + rel);
  }
  console.log("PL509_6 PASS: 0 protected-path matches");

  // PL509_7
  const overclaims = [
    /\b(GPU|FPGA|ASIC|Blackwell|TPU)\b[^.]{0,40}\b(speedup|faster|outperform\w*|performance gain)\b/i,
    /\bachieved[- ]savings\b/i,
    /\bsavings (were|have been|are) (achieved|realized|measured)\b/i,
    /customerSavingsStatus\s*[:=]\s*"MEASURED"/,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /acquisitionGate\s*[:=]\s*"UNLOCKED/,
  ];
  const uiFiles = pass4Present.filter((f) => f.startsWith("src/components/") || f.startsWith("src/app/"));
  for (const rel of uiFiles) {
    const content = readRel(rel);
    for (const re of overclaims) {
      assert.equal(re.test(content), false, "PL509_7: overclaim " + String(re) + " in " + rel);
    }
  }
  console.log("PL509_7 PASS: 0 overclaims across " + String(uiFiles.length) + " Pass 4 UI files");

  // PL509_8
  const base = mergeBase();
  const changed = [
    ...gitLines("diff --name-only " + base),
    ...gitLines("ls-files --others --exclude-standard"),
  ].filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts");
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "PL509_8: frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "PL509_8: deletions present");
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  if (!regressionMode) {
    const unexpected = changed.filter((f) => !PASS4_ALLOWED_DIFF_FILES.includes(f));
    assert.deepEqual(unexpected, [], "PL509_8: unexpected changed files: " + unexpected.join(", "));
  }
  console.log("PL509_8 PASS: purely additive, zero deletions, zero frozen paths touched (merge-base " + base.slice(0, 8) + ")");

  // PL509_9
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    const cur = sha256(readRel(s));
    const ref = sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" }));
    assert.equal(cur, ref, "PL509_9: sealed script drifted " + s);
  }
  console.log("PL509_9 PASS: sealed ACV-2.7 and ACV-2.8 byte-identical to origin/main (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
