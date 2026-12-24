/**
 * M229 - /workbench/graph & /workbench/chain Topological Lineage &
 * Evidence-Chain UI Surface Verification (G1-G8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/WorkbenchTopologyChainPanel.tsx";
const GRAPH_PAGE = "src/app/workbench/graph/page.tsx";
const CHAIN_PAGE = "src/app/workbench/chain/page.tsx";
const HOST_PAGES = [GRAPH_PAGE, CHAIN_PAGE];
const SCRIPT = "scripts/check-m229-workbench-graph-chain-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";

const INTENDED_FILES = [NEW_PANEL, GRAPH_PAGE, CHAIN_PAGE, SCRIPT].sort();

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

function hostNumstat(host: string): { added: number; deleted: number } {
  let added = 0;
  let deleted = 0;
  for (const range of [["origin/main"], ["origin/main...HEAD"]]) {
    try {
      const text = execFileSync("git", ["diff", "--numstat", ...range, "--", host], {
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

/** Lines added to a host page relative to origin/main (working tree and commits). */
function hostAddedLines(host: string): string {
  const diffs = [gitText(["diff", "origin/main", "--", host]), gitText(["diff", "origin/main...HEAD", "--", host])];
  return diffs
    .flatMap((d) => d.split(/\r?\n/))
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1))
    .join("\n");
}

const EXPECTED_ROUTES: readonly string[] = [
  "/api/v1/orchestrator/topological-lineage-integrity",
  "/api/v1/orchestrator/hf-topological-anchor",
  "/api/v1/orchestrator/orchestra-marketplace-bridge",
  "/api/v1/orchestrator/workbench-network-effect",
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const graphSrc = read(GRAPH_PAGE);
  const chainSrc = read(CHAIN_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = HOST_PAGES.map((h) => hostAddedLines(h)).join("\n");

  // G1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function WorkbenchTopologyChainPanel\b/.test(panelSrc);
    const surfaceProp = /surface\?:\s*TopologyChainSurface/.test(panelSrc) && /"graph"\s*\|\s*"chain"/.test(panelSrc);
    const importLine = 'import WorkbenchTopologyChainPanel from "@/components/WorkbenchTopologyChainPanel";';
    const graphImported = graphSrc.includes(importLine);
    const chainImported = chainSrc.includes(importLine);
    const graphMount = graphSrc.split('<WorkbenchTopologyChainPanel surface="graph" />').length - 1;
    const chainMount = chainSrc.split('<WorkbenchTopologyChainPanel surface="chain" />').length - 1;
    const graphPreserved = [
      '<SiteHeader section="Graph" />',
      "Two readings</p>",
      "A Run scores distance to the reference. The actor network names a missing edge.",
      "ANT informs A. It does not override the gate.",
      "{missing.length} missing",
      "Self() does not read this page.",
      'href="/workbench/record">Record</Link>',
      'href="/workbench/dependencies">Dependencies</Link>',
    ].filter((n) => !graphSrc.includes(n));
    const chainPreserved = [
      '<SiteHeader section="Chain" />',
      "Claim boundary</p>",
      "The path is visible. The drop stays sealed.</h1>",
      "{PATH.map(([name, did, bound]) => (",
      "Safety rows stay 0.014, 0.065, 0.065.",
      'href="/workbench/seal">Seal</Link>',
      'href="/workbench/graph">Graph</Link>',
    ].filter((n) => !chainSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const g = hostNumstat(GRAPH_PAGE);
    const c = hostNumstat(CHAIN_PAGE);
    const minimal =
      regressionMode ||
      (g.deleted === 0 && g.added > 0 && g.added <= 4 && c.deleted === 0 && c.added > 0 && c.added <= 4);
    const passed =
      exists &&
      client &&
      exportsPanel &&
      surfaceProp &&
      graphImported &&
      chainImported &&
      graphMount === 1 &&
      chainMount === 1 &&
      graphPreserved.length === 0 &&
      chainPreserved.length === 0 &&
      minimal;
    record(
      "G1",
      "WorkbenchTopologyChainPanel exists (use client, surface prop); /workbench/graph and /workbench/chain mount it with minimal additive diffs; existing content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " surfaceProp=" + String(surfaceProp) +
        " graphImported=" + String(graphImported) + " chainImported=" + String(chainImported) +
        " graphMount=" + String(graphMount) + " chainMount=" + String(chainMount) +
        " preservedMissing=" + String(graphPreserved.length + chainPreserved.length) +
        " graphAdded=" + String(g.added) + " graphDeleted=" + String(g.deleted) +
        " chainAdded=" + String(c.added) + " chainDeleted=" + String(c.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // G2
  {
    const missing = EXPECTED_ROUTES.filter((r) => !panelSrc.includes('route: "' + r + '"'));
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !new RegExp("authorization|bearer\s|process\.env|api[_-]?key|sec" + "ret", "i").test(panelSrc + hostAdded);
    const passed = missing.length === 0 && getOnly && noStore && onMount && honest404 && noSecrets;
    record(
      "G2",
      "Strictly read-only GET fetches to M222, M213, M224 and M226 manifests; zero writes, zero credentials, honest 404 fallback",
      passed,
      "missingRoutes=" + String(missing.length) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honest404=" + String(honest404) + " noCredentials=" + String(noSecrets)
    );
  }

  // G3
  {
    const required = [
      "33a3efb3",
      "8cd9f51c",
      'milestone: "M213"',
      'milestone: "M214"',
      'milestone: "M218"',
      'milestone: "M219 / M224"',
      "shiyan-dap/founder-z",
      "ZERO HF WRITES",
      "CPU_LIVE Recursive self() Proof",
      "100% M172 BIT-EXACT PARITY",
      '"COMPUTE_SILICON"',
      '"CLINICAL_ERROR_REDUCTION"',
      "NON-MEDICAL ADVICE",
      "CLINICIAN SIGN-OFF REQUIRED",
      "DISPLAY ONLY",
      "Strict vertical separation",
      'surface="graph"',
      'surface="chain"',
    ];
    // After merge the host origin/main diff is empty, so the surface mounts
    // already on main would disappear from hostAdded. Regression mode still
    // requires those mounts on the current host pages.
    const regressionMode = isMilestoneRegressionMode();
    const hostMountSrc = regressionMode ? graphSrc + "\n" + chainSrc : hostAdded;
    const missing = required.filter((n) => !panelSrc.includes(n) && !hostMountSrc.includes(n));
    record(
      "G3",
      "Renders the 4-link topological chain (33a3efb3, 8cd9f51c, M213/M214/M218/M219-M224) and strict vertical separation (COMPUTE_SILICON vs CLINICAL_ERROR_REDUCTION)",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // G4
  {
    const required = [
      "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates",
      "gateNonOverrideInvariant: true",
      "Verified useful outcomes / Total compute cost",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
      "Awaiting route activation",
      "Read-only contract summary",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "G4",
      "Renders gate-non-override invariant, Compute/Silicon commercial first-vertical metric and coordination scope tag",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // G5
  {
    const required = [
      '"/workbench/network"',
      '"/workbench/control"',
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
      "G5",
      "End-to-end navigation links present",
      missing.length === 0 && usesLink,
      missing.length ? "missing=" + missing.join(",") : "all navigation links present usesLink=" + String(usesLink)
    );
  }

  // G6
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
      "G6",
      "All honesty boundaries present",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // G7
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
      "G7",
      "Zero edits to frozen/sealed files or front page / (src/app/page.tsx untouched); exactly the 4 intended files",
      passed,
      "frontTouched=" + String(frontTouched) + " changed=" + String(changed.length) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // G8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
    // The host pages are scanned on their added lines only: pre-existing,
    // untouched copy on those pages predates this milestone and is preserved as-is.
    const files = [
      { name: NEW_PANEL, src: panelSrc },
      { name: GRAPH_PAGE + " (added lines)", src: hostAddedLines(GRAPH_PAGE) },
      { name: CHAIN_PAGE + " (added lines)", src: hostAddedLines(CHAIN_PAGE) },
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
      "G8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across 4 touched files"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM229 /workbench/graph & /workbench/chain Topological Lineage UI Surface Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
