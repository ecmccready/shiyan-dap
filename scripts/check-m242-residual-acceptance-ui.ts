/**
 * M242 - /workbench/acceptance Commercial Proof & Held-Out Advantage Gate UI Verification (A1-A8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  composeResidualVirtualChipManifest,
  verifyManifestIntegrity,
  WORKLOAD_PRESET_IDS,
} from "../src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";
import {
  composeResidualWorkbenchInfusion,
  verifyInfusionIntegrity,
} from "../src/lib/multiscale-virtual-chip/residual-workbench-infusion";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ResidualAcceptanceGatePanel.tsx";
const HOST_PAGE = "src/app/workbench/acceptance/page.tsx";
const SCRIPT = "scripts/check-m242-residual-acceptance-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";
const M241_FILES = ["src/components/ResidualVirtualChipPanel.tsx", "src/app/workbench/network/page.tsx"];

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
  try {
    const text = execFileSync("git", ["diff", "--numstat", "origin/main", "--", HOST_PAGE], {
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

  // A1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel =
      /export function ResidualAcceptanceGatePanel\b/.test(panelSrc) &&
      /export default ResidualAcceptanceGatePanel;/.test(panelSrc);
    const imported = hostSrc.includes('import ResidualAcceptanceGatePanel from "@/components/ResidualAcceptanceGatePanel";');
    const mountCount = hostSrc.split("<ResidualAcceptanceGatePanel />").length - 1;
    const existingPreserved = hostSrc.split("<CommercialAcceptanceRecursivePanel />").length - 1 === 1;
    const preserved = [
      "Acceptance · Seven-Step Contract",
      "Run acceptance",
      "<VirtualSiliconEvidenceEntry />",
      "Seven-step execution trace",
      "CPU_LIVE ACCEPTANCE",
    ].filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 4);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && existingPreserved && preserved.length === 0 && minimal;
    record(
      "A1",
      "ResidualAcceptanceGatePanel exists (use client); /workbench/acceptance mounts it with minimal additive diff; existing acceptance content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsPanel) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " m230Preserved=" + String(existingPreserved) + " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // A2
  {
    const chipRoute = panelSrc.includes('"/api/v1/orchestrator/residual-virtual-chip"');
    const infusionRoute = panelSrc.includes('"/api/v1/orchestrator/residual-workbench-infusion"');
    const defaultPreset = panelSrc.includes('ACCEPTANCE_WORKLOAD_PRESET = "default"') && panelSrc.includes("?workload=");
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honestFallback = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed =
      chipRoute && infusionRoute && defaultPreset && getOnly && noStore && onMount && honestFallback && noSecrets;
    record(
      "A2",
      "Strictly read-only GET fetches (no-store) on mount to M238 residual-virtual-chip and M240 residual-workbench-infusion for workload=default; zero writes, zero secrets",
      passed,
      "chipRoute=" + String(chipRoute) + " infusionRoute=" + String(infusionRoute) +
        " defaultPreset=" + String(defaultPreset) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honestFallback=" + String(honestFallback) + " noSecrets=" + String(noSecrets)
    );
  }

  // A3: upstream manifests are deterministic, integrity-verified, and carry the gate evidence the UI renders
  {
    const chipA = composeResidualVirtualChipManifest("default");
    const chipB = composeResidualVirtualChipManifest("default");
    const infA = composeResidualWorkbenchInfusion("default");
    const infB = composeResidualWorkbenchInfusion("default");
    const chipIntact = verifyManifestIntegrity(chipA) && chipA.manifestSha256 === chipB.manifestSha256;
    const infIntact = verifyInfusionIntegrity(infA) && infA.infusionSha256 === infB.infusionSha256;
    const honest =
      chipA.honesty.substrateMode === "SIMULATION_ONLY" &&
      chipA.honesty.evidenceOnly === true &&
      chipA.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false &&
      chipA.commercial.gateNonOverrideInvariant === true &&
      infA.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false &&
      infA.commercial.gateNonOverrideInvariant === true;
    const chipDigests = new Set(WORKLOAD_PRESET_IDS.map((p) => composeResidualVirtualChipManifest(p).manifestSha256));
    const distinct = chipDigests.size === WORKLOAD_PRESET_IDS.length && WORKLOAD_PRESET_IDS.length === 6;
    const m233Pass = chipA.modules.m233.heldOutGateVerdict === "PASS";
    const m237 = infA.residualSources.m237;
    const m237Pass =
      m237.verdict === "PASS" &&
      m237.competenceStage === "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY" &&
      m237.disjoint === true &&
      m237.liveCpuValidationCount === 0;
    const anchors =
      infA.anchors.memoryArchive.archiveRootDigest === "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" &&
      infA.anchors.portableModel.portableModelRefDigest === "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69";
    const uiReadsLive = [
      '["modules", "m233", "heldOutGateVerdict"]',
      '["residualSources", "m233", "epistemicUncertainty", "pointsShrunk"]',
      '["residualSources", "m237", "aggregateRiskAdjustedRelativeAdvantageA"]',
      '["residualSources", "m237", "worstFamilyByAdvantageA"]',
      '["modules", "m234", "bestConnected", "candidate"]',
      '["modules", "m235", "hypervolume"]',
      '["residualSources", "m236", "activeInfoGainNats"]',
      '["manifestSha256"]',
      '["infusionSha256"]',
    ].every((p) => panelSrc.includes(p));
    record(
      "A3",
      "M238 and M240 manifests deterministic and integrity-verified; SIMULATION_ONLY, evidenceOnly, non-mixed, gateNonOverride; M233 and M237 held-out gates PASS; canonical anchors intact; UI reads metrics from live JSON",
      chipIntact && infIntact && honest && distinct && m233Pass && m237Pass && anchors && uiReadsLive,
      "chipIntact=" + String(chipIntact) + " manifestSha256=" + chipA.manifestSha256.slice(0, 8) +
        " infIntact=" + String(infIntact) + " infusionSha256=" + infA.infusionSha256.slice(0, 8) +
        " honest=" + String(honest) + " distinctDigests=" + String(chipDigests.size) +
        " m233=" + chipA.modules.m233.heldOutGateVerdict + " m233A=" + chipA.modules.m233.riskAdjustedRelativeAdvantageA.toFixed(4) +
        " m237=" + m237.verdict + " m237A=" + m237.aggregateRiskAdjustedRelativeAdvantageA.toFixed(4) +
        " anchors=" + String(anchors) + " uiReadsLive=" + String(uiReadsLive)
    );
  }

  // A4: two non-mixing lanes, commercial criterion, pipeline, links
  {
    const lanes =
      panelSrc.includes('data-residual-acceptance-lane="lane-1-cpu-live"') &&
      panelSrc.includes('data-residual-acceptance-lane="lane-2-simulation-annex"');
    const criterion =
      panelSrc.includes('"demonstrate repeatable, independently verified net compute improvement"') &&
      panelSrc.includes('"Verified useful outcomes / Total compute cost"') &&
      panelSrc.includes('"COMPUTE_SILICON"');
    const pipeline = ["Commercial Entry", "Workspace A", "Workbench B", "Proof", "Acceptance", "Paid Conversion"].every(
      (s) => panelSrc.includes('"' + s + '"')
    );
    const nonOverride =
      panelSrc.includes("gateNonOverrideInvariant") &&
      panelSrc.includes("can never override a failing CPU_LIVE commercial acceptance gate");
    const missing = SURFACE_ROUTES.filter((n) => !panelSrc.includes("href: " + n));
    const usesLink = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={link.href}");
    const cards = ["m233", "m237", "m234-m235-m236", "anchors"].filter((m) => !panelSrc.includes('marker="' + m + '"'));
    record(
      "A4",
      "Lane 1 (COMPUTE_SILICON, CPU_LIVE, acceptance criterion, pipeline) and Lane 2 annex rendered separately; gate-non-override stated; four annex cards; end-to-end links to all 9 surfaces",
      lanes && criterion && pipeline && nonOverride && missing.length === 0 && usesLink && cards.length === 0,
      "lanes=" + String(lanes) + " criterion=" + String(criterion) + " pipeline=" + String(pipeline) +
        " nonOverride=" + String(nonOverride) + (missing.length ? " missingLinks=" + missing.join(",") : " all 9 surface links present") +
        " usesLink=" + String(usesLink) + " missingCards=" + String(cards.length)
    );
  }

  // A5: annex labels and provenance flags
  {
    const required = [
      "SIMULATION_ONLY · EVIDENCE_ONLY · ADDED EVIDENCE IN ACCEPTANCE ONLY",
      "mixedIntoCpuLiveMetrics",
      "evidenceOnly",
      "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY".length > 0 ? "competenceStage" : "",
      "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671",
      "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69",
      "manifestSha256",
      "infusionSha256",
      "not measured hardware advantage",
    ].filter(Boolean);
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "A5",
      "Lane 2 annex carries SIMULATION_ONLY/evidenceOnly labels, non-mixing flag, stage field, canonical anchors, live digests and an explicit no-hardware-advantage statement",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " annex markers present"
    );
  }

  // A6: honesty footer
  {
    const required = [
      "CPU_LIVE sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY (CELL → CLUSTER → GLOBAL, evidenceOnly: true)",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      "needs real board",
      "data-residual-acceptance-honesty-footer",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "A6",
      "All honesty boundaries present in the footer",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // A7: scope
  {
    const regressionMode = isMilestoneRegressionMode();
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const overlapM241 = changed.filter((f) => M241_FILES.includes(f));
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\\/global\\/|r" + "oe", "i").test(f)
    );
    const passed =
      !frontTouched &&
      protectedPaths.length === 0 &&
      overlapM241.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "A7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed; zero overlap with open PR #259 (M241)",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " overlapM241=" + String(overlapM241.length) +
        " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // A8: hygiene
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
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
      "A8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM242 /workbench/acceptance Commercial Proof & Held-Out Advantage Gate UI Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
