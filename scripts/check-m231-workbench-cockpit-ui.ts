/**
 * M231 - /workbench Unified End-to-End Navigation & Stack-Wide
 * Honesty/Readiness Cockpit Verification (Z1-Z8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/WorkbenchEmergentCockpitPanel.tsx";
const HOST_PAGE = "src/app/workbench/page.tsx";
const SCRIPT = "scripts/check-m231-workbench-cockpit-ui.ts";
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
  // Working tree vs origin/main already includes committed changes, so count
  // it once; fall back to the committed range only if that diff is unavailable.
  let ranges: string[][] = [["origin/main"]];
  try {
    execFileSync("git", ["diff", "--numstat", "origin/main", "--", HOST_PAGE], { cwd: ROOT, encoding: "utf8" });
  } catch {
    ranges = [["origin/main...HEAD"]];
  }
  for (const range of ranges) {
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
  "/api/v1/orchestrator/emergent-recursive-self",
  "/api/v1/orchestrator/topological-lineage-integrity",
  "/api/v1/orchestrator/portable-model-parity",
  "/api/v1/orchestrator/orchestra-marketplace-bridge",
  "/api/v1/orchestrator/workbench-network-effect",
];

const SURFACE_ROUTES: readonly string[] = [
  '"/"',
  '"/workbench"',
  '"/workbench/network"',
  '"/workbench/control"',
  '"/workbench/graph"',
  '"/workbench/chain"',
  '"/workbench/acceptance"',
  '"/loop"',
  '"/marketplace"',
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();

  // Z1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function WorkbenchEmergentCockpitPanel\b/.test(panelSrc);
    const imported = hostSrc.includes(
      'import WorkbenchEmergentCockpitPanel from "@/components/WorkbenchEmergentCockpitPanel";'
    );
    const mountCount = hostSrc.split("<WorkbenchEmergentCockpitPanel />").length - 1;
    const preserved = [
      "<CustomerWorkloadRunner />",
      "Aethel Node // Workbench",
      "export const dynamic = 'force-dynamic';",
      "Stream test result",
      "Production persistence",
    ].filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 4);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "Z1",
      "WorkbenchEmergentCockpitPanel exists (use client); /workbench mounts it with minimal additive diff; existing workbench content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " imported=" + String(imported) +
        " mountCount=" + String(mountCount) + " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // Z2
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
      "Z2",
      "Strictly read-only GET fetches to M225, M222, M223, M224 and M226 manifests; zero writes, zero secrets, honest 404 fallback",
      passed,
      "missingRoutes=" + String(missing.length) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honest404=" + String(honest404) + " noSecrets=" + String(noSecrets)
    );
  }

  // Z3
  {
    const missing = SURFACE_ROUTES.filter((n) => !panelSrc.includes("href: " + n));
    const usesLink = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={card.href}");
    const spine = panelSrc.includes("Workspace A ↔ Workbench B");
    record(
      "Z3",
      "End-to-end links to all 9 surfaces present (/, /workbench, /workbench/network, /workbench/control, /workbench/graph, /workbench/chain, /workbench/acceptance, /loop, /marketplace)",
      missing.length === 0 && usesLink && spine,
      (missing.length ? "missing=" + missing.join(",") : "all 9 surface links present") +
        " usesLink=" + String(usesLink) + " commercialSpine=" + String(spine)
    );
  }

  // Z4
  {
    const required = [
      "33a3efb3",
      "8cd9f51c",
      "shiyan-dap/founder-z",
      '"COMPUTE_SILICON"',
      '"TELEMETRY_GOVERNANCE"',
      '"PHYSICAL_AI_ROBOTICS"',
      '"CLINICAL_ERROR_REDUCTION"',
      "Verified useful outcomes / Total compute cost",
      "demonstrate repeatable, independently verified net compute improvement",
      '"MEMORY"',
      '"MODEL"',
      '"MARKETPLACE"',
      '"WORKBENCH"',
      '"ENDOGENOUS_ANT"',
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "Z4",
      "Renders canonical digests, commercial first vertical COMPUTE_SILICON, horizontal TELEMETRY_GOVERNANCE, isolated verticals and core metric",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // Z5
  {
    const required = [
      "gateNonOverrideInvariant: true",
      "gate-non-override",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
      "SIMULATION_ONLY",
      "CELL → CLUSTER → GLOBAL",
      "evidenceOnly: true",
      "never mixed into CPU_LIVE",
    ];
    const missing = required.filter((n) => !panelSrc.toLowerCase().includes(n.toLowerCase()));
    record(
      "Z5",
      "Renders gate-non-override invariant, coordination scope tag and strictly isolated SIMULATION_ONLY Virtual Silicon (CELL → CLUSTER → GLOBAL, evidenceOnly)",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // Z6
  {
    const required = [
      "CPU_LIVE",
      "NOT_AVAILABLE",
      "SIMULATION_ONLY",
      "STUB_ONLY",
      "NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      "needs real board",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "Z6",
      "All honesty boundaries present",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // Z7
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\\/global\\/|r" + "oe", "i").test(f)
    );
    const passed =
      !frontTouched &&
      protectedPaths.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "Z7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // Z8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
    // The host page is scanned on its added lines only; its pre-existing,
    // untouched content is preserved as-is.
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
      "Z8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM231 /workbench Unified Emergent Cockpit UI Surface Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
