/**
 * M228 - /workbench/control Portable Grok/Hy4 & Gate-Non-Override Control
 * UI Surface Verification (K1-K8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/WorkbenchControlPortablePanel.tsx";
const HOST_PAGE = "src/app/workbench/control/page.tsx";
const SCRIPT = "scripts/check-m228-workbench-control-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";

const INTENDED_FILES = [NEW_PANEL, HOST_PAGE, SCRIPT].sort();

interface GateResult {
  readonly id: string;
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: GateResult[] = [];

function record(id: string, name: string, passed: boolean, detail: string): void {
  results.push({ id, name, passed, detail });
  console.log((passed ? "[PASS] " : "[FAIL] ") + id + " - " + name + ": " + detail);
}

function read(rel: string): string {
  const p = join(ROOT, rel);
  return existsSync(p) ? readFileSync(p, "utf8") : "";
}

function gitText(args: readonly string[]): string {
  try {
    return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" });
  } catch {
    return "";
  }
}

function gitLines(args: readonly string[]): string[] {
  return gitText(args)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function branchChangedFiles(): string[] {
  const set = new Set<string>();
  for (const f of gitLines(["diff", "--name-only", "origin/main"])) set.add(f);
  for (const f of gitLines(["diff", "--name-only", "--cached", "origin/main"])) set.add(f);
  for (const f of gitLines(["diff", "--name-only", "origin/main...HEAD"])) set.add(f);
  for (const f of gitLines(["ls-files", "--others", "--exclude-standard"])) set.add(f);
  set.delete("tsconfig.tsbuildinfo");
  return [...set].sort();
}

function hostNumstat(): { added: number; deleted: number } {
  let added = 0;
  let deleted = 0;
  for (const range of [["origin/main"], ["origin/main...HEAD"]]) {
    try {
      const text = execFileSync("git", ["diff", "--numstat", ...range, "--", HOST_PAGE], {
        cwd: ROOT,
        encoding: "utf8",
      }).trim();
      for (const line of text.split("\n").filter(Boolean)) {
        const parts = line.split("\t");
        added += Number(parts[0] ?? "0");
        deleted += Number(parts[1] ?? "0");
      }
    } catch {
      deleted += 1000;
    }
  }
  return { added, deleted };
}

/** Lines added to the host page relative to origin/main (working tree and commits). */
function hostAddedLines(): string {
  const diffs = [
    gitText(["diff", "origin/main", "--", HOST_PAGE]),
    gitText(["diff", "origin/main...HEAD", "--", HOST_PAGE]),
  ];
  return diffs
    .flatMap((d) => d.split(/\r?\n/))
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1))
    .join("\n");
}

const EXPECTED_ROUTES: readonly string[] = [
  "/api/v1/orchestrator/portable-model-parity",
  "/api/v1/orchestrator/portable-grok-hy4-ant",
  "/api/v1/orchestrator/emergent-recursive-self",
  "/api/v1/orchestrator/workbench-network-effect",
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();

  // K1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function WorkbenchControlPortablePanel\b/.test(panelSrc);
    const imported = hostSrc.includes('import WorkbenchControlPortablePanel from "@/components/WorkbenchControlPortablePanel";');
    const mountCount = hostSrc.split("<WorkbenchControlPortablePanel />").length - 1;
    const preserved = [
      "Global control</p>",
      "Control A</h1>",
      "Policy, orchestration, goals, constraints. A names y. A does not import B.",
      "Self() proposes the next y, then the plant measures",
      "{RULES.map((rule) => <li key={rule}>{rule}</li>)}",
      'href="/workbench/network">Network</Link>',
      "Evidence-gate reference</Link>",
      'href="/workbench">Safety proof</Link>',
      '<SiteHeader section="Control A" />',
    ].filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 6);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "K1",
      "WorkbenchControlPortablePanel exists (use client); /workbench/control mounts it with minimal additive diff; existing control content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " imported=" + String(imported) +
        " mountCount=" + String(mountCount) + " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // K2
  {
    const missing = EXPECTED_ROUTES.filter((r) => !panelSrc.includes('route: "' + r + '"'));
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed = missing.length === 0 && getOnly && noStore && onMount && honest404 && noSecrets;
    record(
      "K2",
      "Strictly read-only GET fetches to M223, M218, M225 and M226 manifests; zero writes, zero secrets, honest 404 fallback",
      passed,
      "missingRoutes=" + String(missing.length) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honest404=" + String(honest404) + " noSecrets=" + String(noSecrets)
    );
  }

  // K3
  {
    const required = [
      '"grok_bot"',
      '"grok_fast"',
      '"hy4_deep"',
      "grok_bot (default)",
      "isDefault: true",
      "8cd9f51c",
      "33a3efb3",
      "shiyan-dap/founder-z",
      "providerVendorLockIn: false",
      "Zero vendor lock-in",
      "Fail-closed calibration parity",
      "CALIBRATION_DRIFT_REJECTED",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "K3",
      "Renders all 3 portable namers (grok_bot default, grok_fast, hy4_deep), canonical digests and zero vendor lock-in",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // K4
  {
    const required = [
      "ANT and portable namers inform A; they never override M172 bit-exact parity or fail-closed acceptance gates",
      "Verified useful outcomes / Total compute cost",
      '"COMPUTE_SILICON"',
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
      "Awaiting route activation",
      "Read-only contract summary",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "K4",
      "Renders gate-non-override invariant, Compute/Silicon commercial first-vertical metric and coordination scope tag",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // K5
  {
    const required = [
      '"/workbench/network"',
      '"/workbench/graph"',
      '"/workbench/chain"',
      '"/workbench/acceptance"',
      '"/loop"',
      '"/marketplace"',
      '"/"',
      "Compute / Silicon Commercial Entry",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const usesLink = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={link.href}");
    record(
      "K5",
      "End-to-end navigation links present",
      missing.length === 0 && usesLink,
      missing.length ? "missing=" + missing.join(",") : "all navigation links present usesLink=" + String(usesLink)
    );
  }

  // K6
  {
    const required = [
      "CPU_LIVE",
      "SIMULATION_ONLY",
      "STUB_ONLY",
      "NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      "needs real board",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "K6",
      "All honesty boundaries present",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // K7
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\/global\/|r" + "oe", "i").test(f)
    );
    const passed =
      !frontTouched &&
      protectedPaths.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "K7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // K8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
    // The host page is scanned on its added lines only: its pre-existing,
    // untouched navigation link predates this milestone and is preserved as-is.
    const files = [
      { name: NEW_PANEL, src: panelSrc },
      { name: HOST_PAGE + " (added lines)", src: hostAdded },
      { name: SCRIPT, src: scriptSrc },
    ];
    const hits: string[] = [];
    for (const file of files) {
      if (bannedTerm1.test(file.src)) hits.push(file.name + ":banned-term-1");
      if (bannedTerm2.test(file.src)) hits.push(file.name + ":banned-term-2");
      if (bannedTerm3.test(file.src)) hits.push(file.name + ":banned-term-3");
      if (tsAnyPattern.test(file.src)) hits.push(file.name + ":ts-untyped");
      if (fabricatedPerfPattern.test(file.src)) hits.push(file.name + ":fabricated-perf");
    }
    record(
      "K8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across 3 touched files"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM228 /workbench/control Portable UI Surface Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
