/**
 * M216 - Live Commercial Proof & Recursive self() Workbench UI Surface Verification (U1-U8)
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/RecursiveSelfWorkbenchPanel.tsx";
const HOST_PANEL = "src/components/CommercialProofAcceptancePanel.tsx";
const SCRIPT = "scripts/check-m216-workbench-ui-surface.ts";
const FROZEN_CARD = "src/components/UnifiedProofEvidenceCard.tsx";
const PAGE = "src/app/page.tsx";

const INTENDED_FILES = [NEW_PANEL, HOST_PANEL, SCRIPT].sort();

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

/** Files changed relative to origin/main in the working tree, index, or as commits on this branch. */
function branchChangedFiles(): string[] {
  const set = new Set<string>();
  for (const f of gitLines(["diff", "--name-only", "origin/main"])) set.add(f);
  for (const f of gitLines(["diff", "--name-only", "--cached", "origin/main"])) set.add(f);
  for (const f of gitLines(["diff", "--name-only", "origin/main...HEAD"])) set.add(f);
  for (const f of gitLines(["ls-files", "--others", "--exclude-standard"])) set.add(f);
  set.delete("tsconfig.tsbuildinfo");
  return [...set].sort();
}

const EXPECTED_ENDPOINTS: readonly { readonly milestone: string; readonly route: string }[] = [
  { milestone: "M210", route: "/api/v1/orchestrator/predictive-topology-value" },
  { milestone: "M211", route: "/api/v1/orchestrator/experience-reuse" },
  { milestone: "M212", route: "/api/v1/orchestrator/design-flywheel" },
  { milestone: "M213", route: "/api/v1/orchestrator/hf-topological-anchor" },
  { milestone: "M214", route: "/api/v1/orchestrator/recursive-self-global" },
  { milestone: "M215", route: "/api/v1/orchestrator/workbench-utilization" },
];

function main(): void {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PANEL);
  const scriptSrc = read(SCRIPT);

  // U1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function RecursiveSelfWorkbenchPanel\b/.test(panelSrc);
    const exportsEndpoints = /export const WORKBENCH_MANIFEST_ENDPOINTS\b/.test(panelSrc);
    const passed = exists && client && exportsPanel && exportsEndpoints;
    record(
      "U1",
      "RecursiveSelfWorkbenchPanel exists, is use client, exports panel + WORKBENCH_MANIFEST_ENDPOINTS",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exportPanel=" + String(exportsPanel) +
        " exportEndpoints=" + String(exportsEndpoints)
    );
  }

  // U2
  {
    const missing = EXPECTED_ENDPOINTS.filter(
      (e) => !panelSrc.includes('"' + e.route + '"') || !panelSrc.includes('milestone: "' + e.milestone + '"')
    ).map((e) => e.milestone);
    const getOnly = /method:\s*"GET"/.test(panelSrc) && !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc);
    const parallel = panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("AWAITING_ROUTE (HTTP 404)");
    const honestUnavailable = panelSrc.includes('"UNAVAILABLE"');
    const liveBadge = panelSrc.includes('"LIVE (HTTP "');
    const noSecrets = !/authorization|bearer|process\.env/i.test(panelSrc);
    const passed =
      missing.length === 0 && getOnly && parallel && honest404 && honestUnavailable && liveBadge && noSecrets;
    record(
      "U2",
      "All 6 read-only GET manifests (M210-M215) wired, zero POST/mutation, honest 404/error fallback",
      passed,
      "missing=" + String(missing.length) + (missing.length ? " [" + missing.join(",") + "]" : "") +
        " getOnly=" + String(getOnly) + " parallel=" + String(parallel) + " honest404=" + String(honest404) +
        " unavailable=" + String(honestUnavailable) + " liveBadge=" + String(liveBadge) + " noSecrets=" + String(noSecrets)
    );
  }

  // U3
  {
    const required = [
      "https://huggingface.co/shiyan-dap",
      "shiyan-dap/founder-z",
      "Memory",
      "Model",
      "Marketplace",
      "Recursive self()",
      "M202",
      "M211",
      "M210",
      "M212",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const readOnlyLink = panelSrc.includes('rel="noopener noreferrer"');
    const passed = missing.length === 0 && readOnlyLink;
    record(
      "U3",
      "Read-only Hugging Face archive reference and Memory/Model/Marketplace recursive self() labels present",
      passed,
      (missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present") +
        " readOnlyLink=" + String(readOnlyLink)
    );
  }

  // U4
  {
    const required = [
      "Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid Conversion Ready → Workspace A Return",
      "Workspace A &lt;-&gt; Workbench B",
      "Compute / Silicon demonstrates first-vertical",
      "Telemetry/Governance runs horizontally",
      "Physical AI/Robotics stays cleanly isolated",
      "Verified useful outcomes / Total compute cost",
      "WORKSPACE_A_RETURN",
      "PAID_CONVERSION_READY",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const passed = missing.length === 0;
    record(
      "U4",
      "Generalized Workspace A <-> Workbench B 7-stage pipeline, first-vertical separation, horizontal Telemetry/Governance",
      passed,
      passed ? "all " + String(required.length) + " pipeline anchors present" : "missing=" + missing.join(" | ")
    );
  }

  // U5
  {
    const required = [
      "CPU_LIVE",
      "GPU/TPU NOT_AVAILABLE",
      "SIMULATION_ONLY",
      "evidenceOnly",
      "STUB_ONLY",
      "NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      'needs real board',
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    const passed = missing.length === 0;
    record(
      "U5",
      "Explicit honesty boundary badges present",
      passed,
      passed ? "all " + String(required.length) + " honesty badges present" : "missing=" + missing.join(",")
    );
  }

  // U6
  {
    const imported = hostSrc.includes('import { RecursiveSelfWorkbenchPanel } from "@/components/RecursiveSelfWorkbenchPanel";');
    const mounted = hostSrc.includes("<RecursiveSelfWorkbenchPanel />");
    const mountCount = hostSrc.split("<RecursiveSelfWorkbenchPanel />").length - 1;
    const m208Sections = [
      'data-commercial-proof-acceptance',
      "data-honesty-boundary-strip",
      'fetch("/api/v1/orchestrator/commercial-launch"',
      'fetch("/api/v1/orchestrator/horizontal-governance"',
      "Commercial Proof &amp; Acceptance Surface",
      "Verified useful outcomes / Total compute cost",
      "READY_FOR_CUSTOMER_ACCEPTANCE",
      "BLOCKED",
    ];
    const missingSections = m208Sections.filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    let deletions = 0;
    if (!regressionMode) {
      deletions = -1;
      try {
        const numstat = execFileSync("git", ["diff", "--numstat", "origin/main", "--", HOST_PANEL], {
          cwd: ROOT,
          encoding: "utf8",
        }).trim();
        const committed = execFileSync("git", ["diff", "--numstat", "origin/main...HEAD", "--", HOST_PANEL], {
          cwd: ROOT,
          encoding: "utf8",
        }).trim();
        const count = (text: string): number =>
          text
            .split("\n")
            .filter(Boolean)
            .reduce((acc, line) => acc + Number(line.split("\t")[1] ?? "0"), 0);
        deletions = count(numstat) + count(committed);
      } catch {
        deletions = -1;
      }
    }
    const passed = imported && mounted && mountCount === 1 && missingSections.length === 0 && (regressionMode || deletions === 0);
    record(
      "U6",
      "CommercialProofAcceptancePanel mounts RecursiveSelfWorkbenchPanel additively, M208 sections intact",
      passed,
      "imported=" + String(imported) + " mountCount=" + String(mountCount) + " missingM208=" + String(missingSections.length) +
        " hostDeletions=" + String(deletions) + (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // U7
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = branchChangedFiles();
    const frozen = [FROZEN_CARD, PAGE, "src/lib/unified-proof-evidence/"];
    const frozenTouched = changed.filter((f) => frozen.some((p) => f === p || f.startsWith(p)));
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const passed = frozenTouched.length === 0 && (regressionMode || unexpected.length === 0);
    record(
      "U7",
      "Frozen UnifiedProofEvidenceCard.tsx and src/app/page.tsx untouched; only intended files changed",
      passed,
      "changed=[" + changed.join(",") + "] frozenTouched=" + String(frozenTouched.length) +
        " unexpected=" + String(unexpected.length) + (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // U8
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])", "g");
    const hwClaimPattern = /\b(GPU|FPGA|ASIC|silicon)\s+(speedup|faster|accelerated|acceleration|benchmark|throughput|performance)\b/i;
    const fabricatedSavingsPattern = new RegExp("achiev" + "ed (customer )?savings|sav" + "ings of|\\bsaved \\$", "i");
    const forbiddenImportTargets = [
      "src/acv",
      "src/scp",
      "hw/scp4d",
      "reports/",
      "src/lib/level4",
      "src/lib/aethel-exec",
      "src/lib/aethel-v1",
      "src/core",
      "customer-execution",
      "unified-proof-evidence",
      "UnifiedProofEvidenceCard",
    ];
    const files = [
      { name: NEW_PANEL, src: panelSrc },
      { name: HOST_PANEL, src: hostSrc },
      { name: SCRIPT, src: scriptSrc },
    ];
    const hits: string[] = [];
    for (const file of files) {
      if (bannedTerm1.test(file.src)) hits.push(file.name + ":banned-term-1");
      if (bannedTerm2.test(file.src)) hits.push(file.name + ":banned-term-2");
      if (tsAnyPattern.test(file.src)) hits.push(file.name + ":ts-untyped");
      if (hwClaimPattern.test(file.src)) hits.push(file.name + ":hw-claim");
      if (fabricatedSavingsPattern.test(file.src)) hits.push(file.name + ":fabricated-savings");
      const importLines = file.src.split(/\r?\n/).filter((line) => /^\s*import\s+/.test(line) || /\bfrom\s+["']/.test(line));
      for (const target of forbiddenImportTargets) {
        if (importLines.some((line) => line.includes(target))) hits.push(file.name + ":forbidden-import:" + target);
      }
    }
    const passed = hits.length === 0;
    record(
      "U8",
      "Zero forbidden imports, zero banned terms, zero TypeScript untyped escapes, zero fabricated savings or hardware claims",
      passed,
      passed ? "0 hits across 3 touched files" : "hits=" + hits.join(",")
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log("\nM216 Workbench UI Surface Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS");
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
