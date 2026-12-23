/**
 * M208 - Compute/Silicon Commercial Proof & Acceptance UI Surface Verification (U1-U6)
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CommercialLaunchConsolidationRuntime } from "../src/lib/commercial-launch-consolidation/http";
import { HorizontalTelemetryGovernanceRuntime } from "../src/lib/horizontal-telemetry-governance/http";

const ROOT = process.cwd();
const PANEL_PATH = join(ROOT, "src/components/CommercialProofAcceptancePanel.tsx");
const PAGE_PATH = join(ROOT, "src/app/page.tsx");
const SCRIPT_PATH = join(ROOT, "scripts/check-m208-commercial-proof-acceptance-ui.ts");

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

function gitChangedFiles(): string[] {
  const run = (args: string[]): string[] => {
    try {
      return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    } catch {
      return [];
    }
  };
  const set = new Set<string>();
  for (const f of run(["diff", "--name-only", "origin/main"])) set.add(f);
  for (const f of run(["diff", "--name-only", "--cached", "origin/main"])) set.add(f);
  for (const f of run(["ls-files", "--others", "--exclude-standard"])) set.add(f);
  return [...set].sort();
}

async function main(): Promise<void> {
  const panelExists = existsSync(PANEL_PATH);
  const panelSrc = panelExists ? readFileSync(PANEL_PATH, "utf8") : "";
  const pageSrc = existsSync(PAGE_PATH) ? readFileSync(PAGE_PATH, "utf8") : "";
  const scriptSrc = existsSync(SCRIPT_PATH) ? readFileSync(SCRIPT_PATH, "utf8") : "";

  // U1: Component exists, mounted on Compute/Silicon front page, frozen proof files untouched
  {
    const changed = gitChangedFiles();
    const frozenTouched = changed.filter(
      (f) =>
        f === "src/components/UnifiedProofEvidenceCard.tsx" ||
        f.startsWith("src/lib/unified-proof-evidence/") ||
        f.startsWith("src/lib/customer-execution/") ||
        f.startsWith("src/acv/") ||
        f.startsWith("hw/scp4d/") ||
        f.startsWith("src/scp/") ||
        f.startsWith("reports/")
    );
    const mounted =
      pageSrc.includes('import CommercialProofAcceptancePanel from "@/components/CommercialProofAcceptancePanel"') &&
      pageSrc.includes("<CommercialProofAcceptancePanel />");
    const passed = panelExists && mounted && frozenTouched.length === 0;
    record(
      "U1",
      "Component exists, mounted on Compute/Silicon front page, frozen proof files untouched",
      passed,
      "panelExists=" + String(panelExists) + " mounted=" + String(mounted) + " frozenTouched=" + String(frozenTouched.length)
    );
  }

  // U2: Live GET contract fetches + live runtime GET 200 verification
  {
    const fetchesLaunch = panelSrc.includes('fetch("/api/v1/orchestrator/commercial-launch"');
    const fetchesGov = panelSrc.includes('fetch("/api/v1/orchestrator/horizontal-governance"');
    const noPostMethod = !/method:\s*["']POST["']/i.test(panelSrc);

    const launchRuntime = new CommercialLaunchConsolidationRuntime({ signingSecret: null });
    const govRuntime = new HorizontalTelemetryGovernanceRuntime({ signingSecret: null });
    const launchRes = await launchRuntime.handleGet();
    const govRes = await govRuntime.handleGet();

    const launchContractHeader = launchRes.headers.get("X-Aethel-Contract");
    const govContractHeader = govRes.headers.get("X-Aethel-Contract");
    const launchBody = (await launchRes.json()) as Record<string, unknown>;
    const govBody = (await govRes.json()) as Record<string, unknown>;

    const launchValid =
      launchRes.status === 200 &&
      launchContractHeader === "aethel.commercial-launch-consolidation/1" &&
      Array.isArray(launchBody.pipelineStages) &&
      Array.isArray(launchBody.acceptanceChecklistIds) &&
      launchBody.acceptanceChecklistIds.length === 8;
    const govValid =
      govRes.status === 200 &&
      govContractHeader === "aethel.horizontal-telemetry-governance/1" &&
      typeof govBody.repeatableNetImprovementPolicy === "object" &&
      govBody.repeatableNetImprovementPolicy !== null;

    const passed = fetchesLaunch && fetchesGov && noPostMethod && launchValid && govValid;
    record(
      "U2",
      "Read-only GET contract integration verified against M207 & M206 runtimes",
      passed,
      "fetches=" + String(fetchesLaunch && fetchesGov) +
        " noPost=" + String(noPostMethod) +
        " launch=" + String(launchRes.status) + "(" + String(launchContractHeader) + ")" +
        " gov=" + String(govRes.status) + "(" + String(govContractHeader) + ")"
    );
  }

  // U3: Required commercial framing present
  {
    const requiredFraming = [
      "Workspace A",
      "Workbench B",
      "Verified useful outcomes / Total compute cost",
      "repeatable, independently verified net compute improvement",
      "m172-independent-reference-oracle",
      "medianNetImprovementRatio",
      "BASELINE_SAFE_FALLBACK",
      "READY_FOR_CUSTOMER_ACCEPTANCE",
      "BLOCKED",
      "billingMutationExecuted",
      "outboundExecuted",
      "COMPUTE_SILICON_VERTICAL_ISOLATED",
      "NO_UNAPPROVED_BILLING_OR_OUTBOUND",
    ];
    const missing = requiredFraming.filter((needle) => !panelSrc.includes(needle));
    const passed = missing.length === 0;
    record(
      "U3",
      "Required commercial framing, core metric, and 8-point acceptance checklist present",
      passed,
      passed ? "all " + String(requiredFraming.length) + " required commercial anchors present" : "missing=" + missing.join(",")
    );
  }

  // U4: Strict honesty & Virtual Silicon boundary badges present
  {
    const requiredBoundaries = [
      "CPU_LIVE",
      "GPU/TPU NOT_AVAILABLE",
      "SIMULATION_ONLY",
      "evidenceOnly",
      "CELL",
      "CLUSTER",
      "GLOBAL",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "Acquisition gate LOCKED (0 of 5)",
      "needs real board",
    ];
    const missing = requiredBoundaries.filter((needle) => !panelSrc.includes(needle));
    const passed = missing.length === 0;
    record(
      "U4",
      "Strict honesty & Virtual Silicon boundary badges present",
      passed,
      passed ? "all " + String(requiredBoundaries.length) + " honesty/boundary anchors present" : "missing=" + missing.join(",")
    );
  }

  // U5: High-contrast dark-card styling & zero forbidden imports
  {
    const hasDarkCards = panelSrc.includes("bg-[#11151c]") && panelSrc.includes("bg-[#0c0f14]");
    const hasHighContrastText = panelSrc.includes("text-[#f3f5f8]") && panelSrc.includes("text-[#b6c0ce]");
    const lowContrastMatches = panelSrc.match(/\btext-(slate|zinc|gray|neutral)-(700|800|900|950)\b|\btext-black\b/g) ?? [];
    const forbiddenImportTargets = [
      "src/acv",
      "src/scp",
      "hw/scp4d",
      "reports/",
      "src/lib/level4",
      "src/lib/aethel-exec",
      "src/core",
      "../acv",
      "../scp",
      "../lib/level4",
      "../lib/aethel-exec",
      "../core",
    ];
    const importLines = panelSrc
      .split(/\r?\n/)
      .filter((line) => /^\s*import\s+/.test(line));
    const forbiddenHits = forbiddenImportTargets.filter((target) =>
      importLines.some((line) => line.includes(target))
    );
    const passed = hasDarkCards && hasHighContrastText && lowContrastMatches.length === 0 && forbiddenHits.length === 0;
    record(
      "U5",
      "High-contrast dark-card styling & zero forbidden imports",
      passed,
      "darkCards=" + String(hasDarkCards) +
        " highContrast=" + String(hasHighContrastText) +
        " lowContrastHits=" + String(lowContrastMatches.length) +
        " forbiddenImports=" + String(forbiddenHits.length)
    );
  }

  // U6: Zero banned terms, zero TypeScript any, zero fabricated savings or hardware claims
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>)", "g");
    const hwClaimPattern = /(GPU|FPGA|ASIC)\s+(speedup|faster|accelerated|benchmark|throughput)/i;
    const fabricatedSavingsPattern = new RegExp("\\b(guarant" + "eed savings|achiev" + "ed customer savings|sav" + "ed \\$[0-9]|9\\.[0-9]+x faster for your)", "i");

    const filesToScan = [
      { name: "CommercialProofAcceptancePanel.tsx", src: panelSrc },
      { name: "check-m208-commercial-proof-acceptance-ui.ts", src: scriptSrc },
    ];
    const hits: string[] = [];
    for (const file of filesToScan) {
      if (bannedTerm1.test(file.src)) hits.push(file.name + ":banned-term-1");
      if (bannedTerm2.test(file.src)) hits.push(file.name + ":banned-term-2");
      if (tsAnyPattern.test(file.src)) hits.push(file.name + ":ts-any");
      if (hwClaimPattern.test(file.src)) hits.push(file.name + ":hw-claim");
      if (fabricatedSavingsPattern.test(file.src)) hits.push(file.name + ":fabricated-savings");
    }
    const passed = hits.length === 0;
    record(
      "U6",
      "Zero banned terms, zero TypeScript any, zero fabricated savings or hardware claims",
      passed,
      passed ? "0 hits across M208 files" : "hits=" + hits.join(",")
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log("\nM208 UI Verification Summary: " + String(passedCount) + "/" + String(results.length) + " PASS");
  if (passedCount !== results.length) {
    process.exitCode = 1;
  }
}

void main();
