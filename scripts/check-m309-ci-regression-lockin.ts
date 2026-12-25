/**
 * M309 verification suite (CI1-CI8): CI Regression Lock-In for the M307 multiscale convergence
 * gate and the M308 fail-closed acceptance gate. PR 2 of 20 in the M308-M327 sequential additive
 * rollout.
 *
 * Usage: npx tsx scripts/check-m309-ci-regression-lockin.ts
 *        AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-m309-ci-regression-lockin.ts
 */
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = path.resolve(__dirname, "..");

// js-yaml ships no type declarations here; load it through createRequire and narrow from unknown.
interface YamlModule {
  readonly load: (text: string) => unknown;
}
const loadYaml: (text: string) => unknown = (createRequire(import.meta.url)("js-yaml") as YamlModule).load;
const CI_FILE = ".github/workflows/ci.yml";
const M307_CHECK = "scripts/check-m307-multiscale-convergence-gate.ts";
const M308_CHECK = "scripts/check-m308-fail-closed-acceptance-gate.ts";
const M309_CHECK = "scripts/check-m309-ci-regression-lockin.ts";
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";

const M309_FILES: readonly string[] = [CI_FILE, M307_CHECK, M309_CHECK];

const FROZEN_PREFIXES: readonly string[] = [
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
  "package.json",
  "package-lock.json",
  "db/migrations",
  "src/app/page.tsx",
  ACV_27_SCRIPT,
  ACV_28_SCRIPT,
];

const M309_HONESTY_BOUNDARY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE",
  soleLiveCustomerExecutionSubstrate: "CPU",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  physicalBoardStatus: "needs real board",
});

const M309_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate \u00b7 GPU/TPU NOT_AVAILABLE \u00b7 Virtual Silicon SIMULATION_ONLY \u00b7 4D-SCP STUB_ONLY \u00b7 Physical chip NOT_ESTABLISHED \u00b7 Acquisition gate LOCKED (0 of 5) \u00b7 Physical board remains "needs real board".';

interface WorkflowStep {
  readonly name?: string;
  readonly run?: string;
  readonly uses?: string;
}

interface WorkflowDoc {
  readonly jobs?: {
    readonly validate?: {
      readonly env?: Record<string, string>;
      readonly steps?: WorkflowStep[];
    };
  };
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(rec)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function originMainAvailable(): boolean {
  try {
    git("rev-parse --verify --quiet origin/main");
    return true;
  } catch {
    return false;
  }
}

function ensureOriginMainBaseline(): void {
  if (originMainAvailable()) return;
  execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  assert.ok(originMainAvailable(), "origin/main baseline unavailable after fetch");
}

function readMergeBaseWithOriginMain(): string {
  try {
    return git("merge-base origin/main HEAD").trim();
  } catch {
    return "";
  }
}

function ensureOriginMainMergeBase(): string {
  ensureOriginMainBaseline();
  let base = readMergeBaseWithOriginMain();
  if (base.length > 0) return base;
  try {
    execSync("git fetch --no-tags --unshallow origin", { cwd: ROOT, stdio: "inherit" });
  } catch {
    execSync("git fetch --no-tags --deepen=200 origin", { cwd: ROOT, stdio: "inherit" });
  }
  if (!originMainAvailable()) {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  }
  base = readMergeBaseWithOriginMain();
  assert.ok(base.length > 0, "CI7: merge-base with origin/main unavailable");
  return base;
}

function readRepo(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

function runM307Regression(): { exitCode: number; output: string } {
  try {
    const output = execFileSync("npx", ["tsx", M307_CHECK], {
      cwd: ROOT,
      encoding: "utf8",
      env: { ...process.env, AETHEL_MILESTONE_REGRESSION: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
    return { exitCode: 0, output };
  } catch (err: unknown) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { exitCode: typeof e.status === "number" ? e.status : 1, output: String(e.stdout ?? "") + String(e.stderr ?? "") };
  }
}

function buildManifest(results: Record<string, string>, evidence: Record<string, unknown>): string {
  return sha256Hex(
    canonicalJson({
      contract: "aethel.product-studio.ci-regression-lockin/1",
      milestone: "M309",
      rolloutSequence: "M308-M327",
      results,
      evidence,
      honestyBoundary: M309_HONESTY_BOUNDARY,
      honestyFooter: M309_HONESTY_FOOTER,
    }),
  );
}

function evaluate(runChildGate: boolean): { results: Record<string, string>; evidence: Record<string, unknown>; digest: string } {
  ensureOriginMainBaseline();
  const results: Record<string, string> = {};
  const evidence: Record<string, unknown> = {};

  // CI1
  assert.ok(existsSync(path.join(ROOT, CI_FILE)), "CI1: ci.yml exists");
  const ciText = readRepo(CI_FILE);
  const doc = loadYaml(ciText) as WorkflowDoc;
  const job = doc.jobs?.validate;
  assert.ok(job, "CI1: validate job present");
  const steps = job.steps ?? [];
  assert.ok(steps.length > 0, "CI1: steps present");
  assert.equal(job.env?.AETHEL_MILESTONE_REGRESSION, "1", "CI1: job env keeps AETHEL_MILESTONE_REGRESSION=1");
  const runs = steps.map((s) => (s.run ?? "").trim());
  for (const required of ["npm ci", "npm run lint", "npm run typecheck", "npm run build"]) {
    assert.ok(runs.includes(required), "CI1: retains step " + required);
  }
  const milestoneIds = new Set<number>();
  for (const s of steps) {
    const m = /^Verify M(\d{3})\b/.exec(s.name ?? "");
    if (m) milestoneIds.add(Number(m[1]));
  }
  for (let m = 181; m <= 252; m += 1) {
    assert.ok(milestoneIds.has(m), "CI1: retains Verify M" + String(m));
    assert.ok(ciText.includes("scripts/check-m" + String(m) + "-"), "CI1: retains M" + String(m) + " script");
  }
  const historicalCount = [...milestoneIds].filter((m) => m >= 181 && m <= 252).length;
  assert.ok(historicalCount >= 72, "CI1: at least 72 M181-M252 milestone steps");
  results.CI1 = "PASS";
  evidence.CI1 = { stepCount: steps.length, historicalMilestoneSteps: historicalCount, regressionEnv: job.env?.AETHEL_MILESTONE_REGRESSION };
  console.log("CI1 PASS: " + CI_FILE + " parses as valid YAML; AETHEL_MILESTONE_REGRESSION=\"1\" retained; npm ci, lint, typecheck, build retained; " + String(historicalCount) + "/72 M181-M252 milestone steps retained");

  // CI2
  const idx = (name: string): number => steps.findIndex((s) => s.name === name);
  const i307 = idx("Verify M307 multiscale convergence gate");
  const i308 = idx("Verify M308 fail-closed acceptance gate");
  const i309 = idx("Verify M309 CI regression lock-in");
  const iBuild = idx("Production build");
  const i252 = idx("Verify M252 marketplace commercial UI");
  assert.ok(iBuild > 0, "CI2: Production build present");
  for (const [label, i] of [["M307", i307], ["M308", i308], ["M309", i309]] as const) {
    assert.ok(i > i252, "CI2: " + label + " step after M252");
    assert.ok(i < iBuild, "CI2: " + label + " step before Production build");
  }
  assert.ok(i307 < i308 && i308 < i309, "CI2: M307, M308, M309 order");
  assert.ok((steps[i307].run ?? "").includes("npx tsx " + M307_CHECK), "CI2: M307 wired");
  const m308Run = steps[i308].run ?? "";
  assert.ok(m308Run.includes("npx tsx " + M308_CHECK), "CI2: M308 wired");
  assert.ok(m308Run.includes("if [ -f " + M308_CHECK + " ]; then"), "CI2: M308 conditional on script presence");
  assert.ok(m308Run.includes("M308 script pending merge of PR #327"), "CI2: M308 pending message");
  assert.ok((steps[i309].run ?? "").includes("npx tsx " + M309_CHECK), "CI2: M309 wired");
  results.CI2 = "PASS";
  evidence.CI2 = { m307BeforeBuild: true, m308BeforeBuild: true, m309BeforeBuild: true, m308ConditionalOnPresence: true };
  console.log("CI2 PASS: CI wires " + M307_CHECK + ", " + M308_CHECK + " (runs when present, pending-merge notice otherwise), and " + M309_CHECK + " before Production build");

  // CI3
  const m307Src = readRepo(M307_CHECK);
  assert.ok(m307Src.includes("isMilestoneRegressionMode") || m307Src.includes('process.env.AETHEL_MILESTONE_REGRESSION === "1"'), "CI3: M307 honors regression env");
  const helper = readRepo("scripts/milestone-regression-mode.ts");
  assert.ok(helper.includes('process.env.AETHEL_MILESTONE_REGRESSION === "1"'), "CI3: helper checks env === 1");
  const guard = "if (!regressionMode) assert.ok(M307_NEW_FILES.includes(p)";
  assert.ok(m307Src.includes(guard), "CI3: allowlist guarded by regression mode");
  const allowlistHits = m307Src.split("M307_NEW_FILES.includes(p)").length - 1;
  assert.equal(allowlistHits, 1, "CI3: single allowlist assertion");
  for (const must of [
    "banned-tier-word",
    "banned-medical-word",
    "banned-person-word",
    "ts-colon",
    "ts-as",
    "ts-generic",
    '{ label: "protected"',
    "CG10: frozen path",
    "CG10: zero deleted files",
    "CG11: sealed script byte-identical to origin/main",
    "CG12: deterministic digest",
    "CG9",
  ]) {
    assert.ok(m307Src.includes(must), "CI3: M307 still runs " + must);
  }
  const guardedLines = m307Src.split("\n").filter((l) => l.includes("regressionMode") && !l.trim().startsWith("//") && !l.trim().startsWith("*"));
  for (const l of guardedLines) {
    const isDecl = l.includes("const regressionMode = isMilestoneRegressionMode()");
    const isAllow = l.includes(guard);
    const isLog = l.includes("regressionMode=1 prScope=skipped");
    assert.ok(isDecl || isAllow || isLog, "CI3: regression mode only gates the allowlist: " + l.trim());
  }
  results.CI3 = "PASS";
  evidence.CI3 = { allowlistGuarded: true, regressionGuardedStatements: guardedLines.length };
  console.log("CI3 PASS: M307 honors AETHEL_MILESTONE_REGRESSION === \"1\" only for the single-PR file-diff allowlist; banned-term, escape-type, protected-path, frozen-path, honesty, sealed ACV, and determinism checks always run");

  // CI4
  if (runChildGate) {
    const child = runM307Regression();
    assert.equal(child.exitCode, 0, "CI4: M307 regression run exit 0\n" + child.output);
    assert.ok(child.output.includes("RESULT: CG1-CG12 12/12 PASS"), "CI4: M307 12/12 PASS");
    for (let i = 1; i <= 12; i += 1) assert.ok(child.output.includes("CG" + String(i) + " PASS"), "CI4: CG" + String(i) + " PASS");
    const dm = /m307MultiscaleConvergenceManifestSha256=([0-9a-f]{64})/.exec(child.output);
    assert.ok(dm, "CI4: M307 digest printed");
    results.CI4 = "PASS";
    evidence.CI4 = { exitCode: 0, result: "CG1-CG12 12/12 PASS", m307MultiscaleConvergenceManifestSha256: dm[1] };
    console.log("CI4 PASS: AETHEL_MILESTONE_REGRESSION=1 npx tsx " + M307_CHECK + " exit 0, CG1-CG12 12/12 PASS, m307MultiscaleConvergenceManifestSha256=" + dm[1]);
  }

  // CI5
  assert.equal(M309_HONESTY_BOUNDARY.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(M309_HONESTY_BOUNDARY.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(M309_HONESTY_BOUNDARY.evidenceOnly, true);
  assert.equal(M309_HONESTY_BOUNDARY.canOverrideCpuGate, false);
  assert.equal(M309_HONESTY_BOUNDARY.physicalBoardStatus, "needs real board");
  assert.equal(M309_HONESTY_BOUNDARY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M309_HONESTY_BOUNDARY.scp4dStatus, "STUB_ONLY");
  assert.equal(M309_HONESTY_BOUNDARY.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(M309_HONESTY_BOUNDARY.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.ok(M309_HONESTY_FOOTER.includes('Physical board remains "needs real board"'));
  assert.ok(M309_HONESTY_FOOTER.startsWith("CPU is the sole live customer execution substrate"));
  results.CI5 = "PASS";
  evidence.CI5 = { honestyBoundary: M309_HONESTY_BOUNDARY };
  console.log("CI5 PASS: honesty boundaries preserved (CPU_LIVE sole live, Virtual Silicon SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, physical board \"needs real board\")");

  // CI6
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M309_FILES) {
    const text = readRepo(rel);
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CI6: pattern " + pat.label + " in " + rel);
  }
  results.CI6 = "PASS";
  evidence.CI6 = { scannedFiles: [...M309_FILES] };
  console.log("CI6 PASS: banned-term, escape-type, and protected-path scans clean on " + M309_FILES.join(", "));

  // CI7
  const mergeBase = ensureOriginMainMergeBase();
  const changed = new Set<string>([
    ...lines(git("diff --name-only " + mergeBase)).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  const regressionMode = isMilestoneRegressionMode();
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CI7: sealed/protected path " + p);
    if (!regressionMode) assert.ok(M309_FILES.includes(p), "CI7: unexpected change " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only " + mergeBase)).length, 0, "CI7: zero deleted files");
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(sha256Hex(readRepo(s)), sha256Hex(git("show origin/main:" + s)), "CI7: sealed script byte-identical " + s);
  }
  const baseCi = git("show origin/main:" + CI_FILE);
  const baseLines = baseCi.split("\n");
  const newLines = ciText.split("\n");
  let cursor = 0;
  for (const l of baseLines) {
    const found = newLines.indexOf(l, cursor);
    assert.ok(found >= 0, "CI7: existing CI line preserved: " + l);
    cursor = found + 1;
  }
  results.CI7 = "PASS";
  evidence.CI7 = { sealedAndProtectedUntouched: true, existingCiLinesPreservedInOrder: baseLines.length, zeroDeletions: true };
  console.log("CI7 PASS: zero edits to sealed/protected files; every existing CI line preserved in order (" + String(baseLines.length) + " lines); zero deletions; " + (regressionMode ? "regressionMode=1 prScope=skipped; " : "") + "changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  // CI8
  results.CI8 = "PASS";
  const digest = buildManifest(results, evidence);
  console.log("CI8 PASS: deterministic m309CiRegressionLockinManifestSha256 computed over canonical manifest body");
  return { results, evidence, digest };
}

function main(): void {
  const first = evaluate(true);
  const second = evaluate(true);
  assert.equal(first.digest, second.digest, "CI8: deterministic digest across two consecutive evaluations");
  const passed = Object.values(first.results).filter((v) => v === "PASS").length;
  console.log("M309 m309CiRegressionLockinManifestSha256=" + first.digest);
  console.log("RESULT: CI1-CI8 " + String(passed) + "/8 PASS");
  assert.equal(passed, 8);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
