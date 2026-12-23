/**
 * M221 - /marketplace Surface Wire Verification (M1-M8)
 * Peer-Visible Orchestra Evidence Packs, Portable Grok/Hy4 Default Reference Registry &
 * Endogenous ANT Workbench Network Effect.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/MarketplaceOrchestraPanel.tsx";
const HOST_PAGE = "src/app/marketplace/page.tsx";
const SCRIPT = "scripts/check-m221-marketplace-orchestra-ui.ts";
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

function gitLines(args: readonly string[]): string[] {
  try {
    return execFileSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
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

const EXPECTED_ROUTES: readonly string[] = [
  "/api/v1/orchestrator/clinical-orchestra",
  "/api/v1/orchestrator/portable-grok-hy4-ant",
  "/api/v1/orchestrator/design-flywheel",
  "/api/v1/orchestrator/hf-topological-anchor",
  "/api/v1/orchestrator/workbench-utilization",
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);

  // M1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function MarketplaceOrchestraPanel\b/.test(panelSrc);
    const imported = hostSrc.includes('import MarketplaceOrchestraPanel from "@/components/MarketplaceOrchestraPanel";');
    const mountCount = hostSrc.split("<MarketplaceOrchestraPanel />").length - 1;
    const preserved = [
      "Marketplace</h1>",
      "Peer-visible surfaces.",
      "Look-back and Medicare view surfaces.",
      "Clipboard evidence packs that carry view_url.",
      "Audit, asset map and compliance paths.",
      "Display only. No server writes.",
    ].filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 6);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "M1",
      "MarketplaceOrchestraPanel exists (use client); /marketplace mounts it with minimal additive diff; existing marketplace content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " imported=" + String(imported) +
        " mountCount=" + String(mountCount) + " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // M2
  {
    const missing = EXPECTED_ROUTES.filter((r) => !panelSrc.includes('route: "' + r + '"'));
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostSrc) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !/authorization|bearer|process\.env|api[_-]?key|token/i.test(panelSrc + hostSrc);
    const passed = missing.length === 0 && getOnly && noStore && onMount && honest404 && noSecrets;
    record(
      "M2",
      "Strictly read-only GET fetches to all 5 orchestrator manifests; zero writes, zero secrets, honest 404 fallback",
      passed,
      "missingRoutes=" + String(missing.length) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honest404=" + String(honest404) + " noSecrets=" + String(noSecrets)
    );
  }

  // M3
  {
    const required = [
      '"COMPUTE_SILICON"',
      '"CLINICAL_ERROR_REDUCTION"',
      "Commercial First Vertical",
      "Compute / Silicon Design Network",
      "Verified useful outcomes / Total compute cost",
      '"KNOW"',
      '"KNOW_HOW"',
      '"SHOW"',
      '"DO"',
      '"know_sentinel"',
      '"know_how_protocol"',
      '"show_evidence"',
      '"do_action_gate"',
      "Know → Know How → Show → Do",
      "Telemetry/Governance",
      "NON-MEDICAL ADVICE",
      "EVIDENCE PACK ONLY",
      "CLINICIAN SIGN-OFF REQUIRED",
      "DISPLAY ONLY — ZERO SERVER WRITES",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const computeFirst =
      panelSrc.indexOf("data-marketplace-compute-silicon") >= 0 &&
      panelSrc.indexOf("data-marketplace-compute-silicon") < panelSrc.indexOf("data-marketplace-orchestra-evidence-packs");
    const passed = missing.length === 0 && computeFirst;
    record(
      "M3",
      "Compute/Silicon leads as commercial first vertical; CLINICAL_ERROR_REDUCTION separated with 4 stages and safety badges",
      passed,
      missing.length
        ? "missing=" + missing.join(",")
        : "all " + String(required.length) + " anchors present computeFirst=" + String(computeFirst)
    );
  }

  // M4
  {
    const required = [
      '"grok_bot"',
      '"grok_fast"',
      '"hy4_deep"',
      "providerVendorLockIn",
      "8cd9f51c",
      "shiyan-dap/founder-z",
      "33a3efb3",
      "M214",
      "recursive self()",
      "Control A",
      "Actor Network N",
      "Workbench B",
      "Memory Archive M",
      "Marketplace Registry K",
      "ANT informs A; it never overrides M172 bit-exact parity or fail-closed acceptance gates",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "M4",
      "Portable Grok/Hy4 default reference, M213 archive anchor, endogenous ANT 5-actor graph and gate-non-override invariant rendered",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " reference anchors present"
    );
  }

  // M5
  {
    const required = [
      'href="/loop"',
      "← Return to /loop Orchestra &amp; ANT Surface",
      'href="/workbench/network"',
      'href="/"',
      "Compute / Silicon Commercial Entry",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const usesLink = panelSrc.includes('import Link from "next/link";');
    record(
      "M5",
      "Return navigation to /loop, /workbench/network and / present",
      missing.length === 0 && usesLink,
      missing.length ? "missing=" + missing.join(",") : "all return links present usesLink=" + String(usesLink)
    );
  }

  // M6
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
      "M6",
      "All honesty boundaries present",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // M7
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
      "M7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // M8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])", "g");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
    const files = [
      { name: NEW_PANEL, src: panelSrc },
      { name: HOST_PAGE, src: hostSrc },
      { name: SCRIPT, src: scriptSrc },
    ];
    const hits: string[] = [];
    for (const file of files) {
      if (bannedTerm1.test(file.src)) hits.push(file.name + ":banned-term-1");
      if (bannedTerm2.test(file.src)) hits.push(file.name + ":banned-term-2");
      if (bannedTerm3.test(file.src)) hits.push(file.name + ":banned-term-3");
      if (tsAnyPattern.test(file.src)) hits.push(file.name + ":ts-untyped");
      if (file.name !== HOST_PAGE && fabricatedPerfPattern.test(file.src)) hits.push(file.name + ":fabricated-perf");
    }
    record(
      "M8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance or revenue numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across 3 touched files"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM221 /marketplace Orchestra UI Surface Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
