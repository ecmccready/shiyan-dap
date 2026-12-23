/**
 * M220 - /loop Surface Wire Verification (L1-L8)
 * Grok-Bot Orchestra (Know -> Know How -> Show -> Do), Portable Grok/Hy4 Recursive self() & Endogenous ANT.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/LoopOrchestraAntPanel.tsx";
const HOST_PAGE = "src/app/loop/page.tsx";
const SCRIPT = "scripts/check-m220-loop-orchestra-ui.ts";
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
  "/api/v1/orchestrator/portable-grok-hy4-ant",
  "/api/v1/orchestrator/clinical-orchestra",
  "/api/v1/orchestrator/hf-topological-anchor",
  "/api/v1/orchestrator/trajectory-readiness",
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);

  // L1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function LoopOrchestraAntPanel\b/.test(panelSrc);
    const imported = hostSrc.includes('import LoopOrchestraAntPanel from "@/components/LoopOrchestraAntPanel";');
    const mountCount = hostSrc.split("<LoopOrchestraAntPanel />").length - 1;
    const preserved = ["LoopPlant", "Namer", "SAFETY_PACK", '"/api/loop/step"', "freshPlant", "persistPlant"].filter(
      (n) => !hostSrc.includes(n)
    );
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added <= 6);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "L1",
      "LoopOrchestraAntPanel exists, use client, /loop mounts it with minimal additive diff; loop plant wiring preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " imported=" + String(imported) +
        " mountCount=" + String(mountCount) + " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // L2
  {
    const missing = EXPECTED_ROUTES.filter((r) => !panelSrc.includes('route: "' + r + '"'));
    const getOnly = /method:\s*"GET"/.test(panelSrc) && !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !/authorization|bearer|process\.env|api[_-]?key/i.test(panelSrc + hostSrc);
    const passed = missing.length === 0 && getOnly && noStore && onMount && honest404 && noSecrets;
    record(
      "L2",
      "Strictly read-only GET fetches to M218, M219, M213, M217 manifests; zero mutation, zero secrets, honest 404 fallback",
      passed,
      "missingRoutes=" + String(missing.length) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honest404=" + String(honest404) + " noSecrets=" + String(noSecrets)
    );
  }

  // L3
  {
    const required = [
      '"KNOW"',
      '"KNOW_HOW"',
      '"SHOW"',
      '"DO"',
      '"know_sentinel"',
      '"know_how_protocol"',
      '"show_evidence"',
      '"do_action_gate"',
      "CLINICAL_ERROR_REDUCTION",
      "COMPUTE_SILICON",
      "COMPUTE/SILICON REMAINS FRONT-PAGE VERTICAL",
      "Know → Know How → Show → Do",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "L3",
      "All 4 orchestra stages and bots rendered with CLINICAL_ERROR_REDUCTION isolation and COMPUTE_SILICON first-vertical honesty",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " orchestra anchors present"
    );
  }

  // L4
  {
    const required = [
      '"grok_bot"',
      '"grok_fast"',
      '"hy4_deep"',
      "8cd9f51c",
      "shiyan-dap/founder-z",
      "33a3efb3",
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
      "L4",
      "Portable Grok/Hy4 default reference, M213 archive anchor, endogenous ANT 5-actor graph and gate-non-override invariant",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " reference anchors present"
    );
  }

  // L5
  {
    const required = [
      'href="/marketplace"',
      "Inspect Orchestra Evidence Packs &amp; Portable Grok/Hy4 Registry in Marketplace",
      'href="/workbench/network"',
      "NON-MEDICAL ADVICE",
      "EVIDENCE PACK ONLY",
      "CLINICIAN SIGN-OFF REQUIRED",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "L5",
      "Direct /marketplace handoff and non-medical-advice / clinician-sign-off safety boundaries",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " handoff/safety anchors present"
    );
  }

  // L6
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
      "L6",
      "All honesty boundaries present",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // L7
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const protectedPaths = changed.filter((f) => new RegExp("misdiag" + "nos|global-snapshot|\/global\/", "i").test(f));
    const passed = !frontTouched && protectedPaths.length === 0 && (regressionMode || unexpected.length === 0);
    record(
      "L7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // L8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])", "g");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)/i;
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
      "L8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across 3 touched files"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM220 /loop Orchestra UI Surface Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
