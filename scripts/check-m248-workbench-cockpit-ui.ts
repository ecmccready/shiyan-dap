/**
 * M248 - /workbench Unified Cockpit Compute/Silicon Commercial Banner & Stack Health Strip (W1-W8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import {
  composeResidualVirtualChipManifest,
  verifyManifestIntegrity,
} from "../src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";
import {
  evaluateComputeSiliconCommercial,
  verifyCommercialManifestIntegrity,
} from "../src/lib/multiscale-virtual-chip/compute-silicon-commercial";
import { runResidualStackAudit } from "../src/lib/orchestrator/residual-stack-audit";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ComputeSiliconCockpitBanner.tsx";
const HOST_PAGE = "src/app/workbench/page.tsx";
const SCRIPT = "scripts/check-m248-workbench-cockpit-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";
const OPEN_PR_FILES = [
  "src/app/api/v1/orchestrator/compute-silicon-commercial/route.ts",
  "scripts/check-m245-compute-silicon-commercial-api.ts",
  "src/app/api/v1/orchestrator/residual-drift-guardrail/route.ts",
  "scripts/check-m247-residual-drift-guardrail-api.ts",
];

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
  const diffs = [
    ["diff", "--numstat", "origin/main", "--", HOST_PAGE],
    ["diff", "--numstat", "origin/main...HEAD", "--", HOST_PAGE],
  ];
  for (const args of diffs) {
    for (const line of gitText(args).split("\n").filter(Boolean)) {
      const parts = line.split("\t");
      added = Math.max(added, Number(parts[0] ?? "0"));
      deleted = Math.max(deleted, Number(parts[1] ?? "0"));
    }
  }
  return { added, deleted };
}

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

async function main(): Promise<void> {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();
  const regressionMode = isMilestoneRegressionMode();

  // W1: component exists, client, mounted minimally, existing widgets preserved
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel =
      /export function ComputeSiliconCockpitBanner\b/.test(panelSrc) &&
      /export default ComputeSiliconCockpitBanner;/.test(panelSrc);
    const imported = hostSrc.includes('import ComputeSiliconCockpitBanner from "@/components/ComputeSiliconCockpitBanner";');
    const mountCount = hostSrc.split("<ComputeSiliconCockpitBanner />").length - 1;
    const preserved = [
      "Aethel Node // Workbench",
      "<CustomerWorkloadRunner />",
      "<WorkbenchEmergentCockpitPanel />",
      "Production persistence",
      "Five evidence conditions gate",
      "Commercial model",
    ].filter((n) => !hostSrc.includes(n));
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 3);
    const passed = exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "W1",
      "ComputeSiliconCockpitBanner exists (use client); /workbench mounts it with minimal additive diff; existing widgets preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsPanel) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // W2: read-only GET hydration
  {
    const chipRoute = panelSrc.includes('"/api/v1/orchestrator/residual-virtual-chip"');
    const comRoute = panelSrc.includes('"/api/v1/orchestrator/compute-silicon-commercial"');
    const defaultPreset = panelSrc.includes('COCKPIT_WORKLOAD_PRESET = "default"') && panelSrc.includes("?workload=");
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honestFallback =
      panelSrc.includes("response.status === 404") &&
      panelSrc.includes("Commercial manifest endpoint pending merge/availability");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed =
      chipRoute && comRoute && defaultPreset && getOnly && noStore && onMount && honestFallback && noSecrets;
    record(
      "W2",
      "Strictly read-only GET fetches (no-store) on mount to M238 residual-virtual-chip and M245 compute-silicon-commercial for workload=default; honest pending fallback; zero writes, zero secrets",
      passed,
      "chipRoute=" + String(chipRoute) + " commercialRoute=" + String(comRoute) +
        " defaultPreset=" + String(defaultPreset) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onMount=" + String(onMount) + " honestFallback=" + String(honestFallback) + " noSecrets=" + String(noSecrets)
    );
  }

  // W3: upstream sources deterministic and honest
  {
    const chipA = composeResidualVirtualChipManifest("default");
    const chipB = composeResidualVirtualChipManifest("default");
    const chipIntact = verifyManifestIntegrity(chipA) && chipA.manifestSha256 === chipB.manifestSha256;
    const comA = evaluateComputeSiliconCommercial();
    const comB = evaluateComputeSiliconCommercial();
    const comIntact =
      verifyCommercialManifestIntegrity(comA) && comA.commercialManifestSha256 === comB.commercialManifestSha256;
    const auditA = await runResidualStackAudit();
    const auditB = await runResidualStackAudit();
    const auditStable = auditA.auditDigestSha256 === auditB.auditDigestSha256 && auditA.verdict === "PASS";
    const honest =
      chipA.commercial.gateNonOverrideInvariant === true &&
      chipA.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false &&
      comA.readiness.gateNonOverrideInvariant === true &&
      comA.unitEconomics.lane1.claimedAchievedSavings === false &&
      comA.unitEconomics.lane1.claimedRevenue === false &&
      comA.unitEconomics.lane2.mixedIntoCpuLiveMetrics === false &&
      comA.readiness.acquisitionGate.label === "LOCKED (0 of 5)";
    const m233 = comA.unitEconomics.lane2.m233.heldOutGateVerdict;
    const m237 = comA.unitEconomics.lane2.m237.verdict;
    const anchors =
      comA.anchors.archiveRootDigest === "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" &&
      comA.anchors.portableModelRefDigest === "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69";
    const uiReadsLive = [
      '["commercial", "unitEconomics", "lane2", "m233", "heldOutGateVerdict"]',
      '["commercial", "unitEconomics", "lane2", "m237", "verdict"]',
      '["commercial", "unitEconomics", "lane1", "measurementStatus"]',
      '["modules", "m233", "heldOutGateVerdict"]',
      '["stackAudit", "verdict"]',
      '["stackAudit", "auditDigestSha256"]',
      '["anchors", "archiveRootDigest"]',
      '["anchors", "portableModelRefDigest"]',
      '["manifestSha256"]',
    ].every((p) => panelSrc.includes(p));
    record(
      "W3",
      "M238, M244 and M243 sources deterministic and integrity-verified; non-mixing and gateNonOverride; no savings/revenue claims; M233/M237 gates PASS; anchors pinned; UI reads telemetry from live JSON",
      chipIntact && comIntact && auditStable && honest && m233 === "PASS" && m237 === "PASS" && anchors && uiReadsLive,
      "chipIntact=" + String(chipIntact) + " manifestSha256=" + chipA.manifestSha256.slice(0, 8) +
        " comIntact=" + String(comIntact) + " commercialManifestSha256=" + comA.commercialManifestSha256.slice(0, 8) +
        " auditStable=" + String(auditStable) + " auditDigest=" + auditA.auditDigestSha256.slice(0, 8) +
        " honest=" + String(honest) + " m233=" + m233 + " m237=" + m237 +
        " anchors=" + String(anchors) + " uiReadsLive=" + String(uiReadsLive)
    );
  }

  // W4: commercial positioning, pipeline rail, verticals
  {
    const positioning =
      panelSrc.includes('"COMPUTE_SILICON"') &&
      panelSrc.includes('"Verified useful outcomes / Total compute cost"') &&
      panelSrc.includes('"demonstrate repeatable, independently verified net compute improvement"');
    const stages = [
      "Commercial Entry",
      "Workspace A",
      "Workbench B",
      "Proof",
      "Acceptance",
      "Paid Conversion",
      "Workspace A Expansion",
    ].filter((s) => !panelSrc.includes('label: "' + s + '"'));
    const routes = [
      '"/"',
      '"/marketplace"',
      '"/workbench"',
      '"/workbench/network"',
      '"/loop"',
      '"/workbench/proof"',
      '"/workbench/acceptance"',
      '"/workbench/convert"',
      '"/workbench/acquisition"',
    ].filter((r) => !panelSrc.includes(r));
    const clickable = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={route}");
    const verticals = [
      "Primary Front-Page Lead",
      "Horizontal From Day One",
      "Adjacent Reuse Path",
      '"TELEMETRY_GOVERNANCE"',
      '"PHYSICAL_AI_ROBOTICS"',
    ].filter((v) => !panelSrc.includes(v));
    const com = evaluateComputeSiliconCommercial();
    const orderAgrees =
      com.customerPipeline.stages.length === 7 &&
      com.customerPipeline.stages[0].routes.join(",") === "/,/marketplace" &&
      com.customerPipeline.stages[5].routes.join(",") === "/workbench/convert,/workbench/acquisition";
    record(
      "W4",
      "Compute/Silicon positioning, clickable 7-stage pipeline rail (routes agree with M244) and 3-stage vertical separation pills present",
      positioning && stages.length === 0 && routes.length === 0 && clickable && verticals.length === 0 && orderAgrees,
      "positioning=" + String(positioning) + " missingStages=" + String(stages.length) +
        " missingRoutes=" + String(routes.length) + " clickable=" + String(clickable) +
        " missingVerticals=" + String(verticals.length) + " orderAgrees=" + String(orderAgrees)
    );
  }

  // W5: dual-lane badges and stack health strip
  {
    const lanes =
      panelSrc.includes('data-cockpit-lane="lane-1-cpu-live"') &&
      panelSrc.includes('data-cockpit-lane="lane-2-simulation-annex"');
    const required = [
      "CPU_LIVE",
      "gateNonOverrideInvariant",
      "Acquisition gate",
      "SIMULATION_ONLY · EVIDENCE_ONLY",
      "CELL → CLUSTER → GLOBAL",
      "evidenceOnly",
      "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671",
      "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69",
      "data-cockpit-stack-health",
      "not measured hardware advantage",
      "can never override an unmeasured or failing CPU_LIVE commercial gate",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "W5",
      "Dual-lane non-mixing badges (Lane 1 CPU_LIVE vs Lane 2 SIMULATION_ONLY annex with anchors) and M243 stack health strip present",
      lanes && required.length === 0,
      "lanes=" + String(lanes) + (required.length ? " missing=" + required.join(",") : " all lane/strip markers present")
    );
  }

  // W6: honesty footer
  {
    const required = [
      "CPU_LIVE sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      'Physical board "needs real board"',
      "data-cockpit-honesty-footer",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "W6",
      "All honesty boundaries present in the footer",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // W7: scope
  {
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const overlap = changed.filter((f) => OPEN_PR_FILES.includes(f));
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\\/global\\/|r" + "oe", "i").test(f)
    );
    const passed =
      !frontTouched &&
      protectedPaths.length === 0 &&
      overlap.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "W7",
      "Only the 3 intended files changed; zero edits to front page or protected paths; zero overlap with open PRs #264/#265",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " openPrOverlap=" + String(overlap.length) +
        " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // W8: hygiene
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
      "W8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance or currency numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM248 /workbench Compute/Silicon Commercial Cockpit Banner Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

void main();
