/**
 * M251 - /loop Recursive Residual Active-Learning Telemetry Panel (L1-L8).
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
import { GET as driftGuardrailGet } from "../src/app/api/v1/orchestrator/residual-drift-guardrail/route";
import { GET as residualVirtualChipGet } from "../src/app/api/v1/orchestrator/residual-virtual-chip/route";
import { GET as residualWorkbenchInfusionGet } from "../src/app/api/v1/orchestrator/residual-workbench-infusion/route";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ResidualLoopTelemetryPanel.tsx";
const HOST_PAGE = "src/app/loop/page.tsx";
const SCRIPT = "scripts/check-m251-loop-telemetry-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";
const FROZEN_PATHS = ["src/lib/unified-proof-evidence/", "src/components/UnifiedProofEvidenceCard.tsx"];
const OPEN_PR_FILES = [
  "src/components/ResidualProofEvidencePanel.tsx",
  "scripts/check-m249-workbench-proof-ui.ts",
  "src/app/workbench/proof/page.tsx",
  "src/components/ComputeSiliconConversionCard.tsx",
  "scripts/check-m250-acceptance-conversion-ui.ts",
  "src/app/workbench/acceptance/page.tsx",
];

const INTENDED_FILES = [NEW_PANEL, HOST_PAGE, SCRIPT].sort();

const PRESETS = ["default", "compute-dense", "memory-heavy", "communication-heavy", "verification-heavy", "serial-small"];

const ARCHIVE_ROOT = "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671";
const PORTABLE_REF = "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69";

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

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function at(body: unknown, path: readonly string[]): unknown {
  let current: unknown = body;
  for (const key of path) {
    if (!isRecord(current)) return undefined;
    current = current[key];
  }
  return current;
}

function finiteNum(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

interface RouteProbe {
  readonly status: number;
  readonly body: unknown;
  readonly cacheControl: string | null;
}

async function callDrift(query: string): Promise<RouteProbe> {
  const res = await driftGuardrailGet(new Request("http://localhost/api/v1/orchestrator/residual-drift-guardrail" + query));
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get("cache-control") };
}

async function callChip(query: string): Promise<RouteProbe> {
  const res = await residualVirtualChipGet(new Request("http://localhost/api/v1/orchestrator/residual-virtual-chip" + query));
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get("cache-control") };
}

async function callInfusion(query: string): Promise<RouteProbe> {
  const res = await residualWorkbenchInfusionGet(
    new Request("http://localhost/api/v1/orchestrator/residual-workbench-infusion" + query)
  );
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get("cache-control") };
}

async function main(): Promise<void> {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();
  const regressionMode = isMilestoneRegressionMode();

  // L1: component exists, client, mounted minimally, existing /loop sections preserved
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel =
      /export function ResidualLoopTelemetryPanel\b/.test(panelSrc) &&
      /export default ResidualLoopTelemetryPanel;/.test(panelSrc);
    const imported = hostSrc.includes('import ResidualLoopTelemetryPanel from "@/components/ResidualLoopTelemetryPanel";');
    const mountCount = hostSrc.split("<ResidualLoopTelemetryPanel />").length - 1;
    const preserved = [
      "<LoopOrchestraAntPanel />",
      "<SiteHeader section=\"Closed loop\" />",
      "The loop is the SI (Super Intelligence)",
      "SAFETY_PACK.map",
      "/api/loop/step",
      "Reset plant",
      "/workbench/marketplace",
      "Step the loop to write memory M.",
    ].filter((n) => !hostSrc.includes(n));
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 3);
    const passed = exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "L1",
      "ResidualLoopTelemetryPanel exists (use client); /loop mounts it with minimal additive diff; existing loop sections preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsPanel) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // L2: read-only GET hydration on mount and on preset change
  {
    const chipRoute = panelSrc.includes('"/api/v1/orchestrator/residual-virtual-chip"');
    const driftRoute = panelSrc.includes('"/api/v1/orchestrator/residual-drift-guardrail"');
    const infusionRoute = panelSrc.includes('"/api/v1/orchestrator/residual-workbench-infusion"');
    const query =
      panelSrc.includes('RESIDUAL_VIRTUAL_CHIP_ROUTE + "?workload=" + workload') &&
      panelSrc.includes('RESIDUAL_DRIFT_GUARDRAIL_ROUTE +') &&
      panelSrc.includes('"&driftStress=" +') &&
      panelSrc.includes("LOOP_NOMINAL_DRIFT_STRESS = 0");
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onChange =
      panelSrc.includes("useEffect(") &&
      panelSrc.includes("Promise.all(") &&
      panelSrc.includes("[preset]") &&
      panelSrc.includes("[fetchTriple, applyTriple]");
    const honestFallback =
      panelSrc.includes("response.status === 404") && panelSrc.includes("response.status === 400");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed =
      chipRoute && driftRoute && infusionRoute && query && getOnly && noStore && onChange && honestFallback && noSecrets;
    record(
      "L2",
      "Strictly read-only GET fetches (no-store) to M238 residual-virtual-chip, M247 residual-drift-guardrail (driftStress=0) and M240 residual-workbench-infusion on mount and on preset change; honest fallback states; zero writes, zero secrets",
      passed,
      "chipRoute=" + String(chipRoute) + " driftRoute=" + String(driftRoute) + " infusionRoute=" + String(infusionRoute) +
        " query=" + String(query) + " getOnly=" + String(getOnly) + " noStore=" + String(noStore) +
        " onChange=" + String(onChange) + " honestFallback=" + String(honestFallback) + " noSecrets=" + String(noSecrets)
    );
  }

  // L3: live sources deterministic, honest, fail-closed across 6 presets; UI reads live JSON paths
  {
    let allOk = true;
    let deterministic = true;
    let nominalCalibratedAll = true;
    let honestAll = true;
    let anchorsAll = true;
    let m236LiveAll = true;
    let connectedAll = true;
    let noStoreAll = true;
    const driftDigests = new Set<string>();
    const chipDigests = new Set<string>();
    const summary: string[] = [];
    for (const preset of PRESETS) {
      const q = "?workload=" + encodeURIComponent(preset);
      const chipA = await callChip(q);
      const chipB = await callChip(q);
      const driftA = await callDrift(q + "&driftStress=0");
      const driftB = await callDrift(q + "&driftStress=0");
      const infA = await callInfusion(q);
      const infB = await callInfusion(q);
      const chipSha = at(chipA.body, ["manifestSha256"]);
      const driftSha = at(driftA.body, ["apiManifestSha256"]);
      const infSha = at(infA.body, ["infusionSha256"]);
      if (
        chipA.status !== 200 || driftA.status !== 200 || infA.status !== 200 ||
        typeof chipSha !== "string" || typeof driftSha !== "string" || typeof infSha !== "string" ||
        chipSha !== at(chipB.body, ["manifestSha256"]) ||
        driftSha !== at(driftB.body, ["apiManifestSha256"]) ||
        infSha !== at(infB.body, ["infusionSha256"])
      ) {
        allOk = false;
      }
      if (
        chipSha !== at(chipB.body, ["manifestSha256"]) ||
        driftSha !== at(driftB.body, ["apiManifestSha256"]) ||
        infSha !== at(infB.body, ["infusionSha256"])
      ) {
        deterministic = false;
      }
      if (typeof driftSha === "string") driftDigests.add(driftSha);
      if (typeof chipSha === "string") chipDigests.add(chipSha);
      const manifest = composeResidualVirtualChipManifest(WORKLOAD_PRESET_IDS.find((id) => id === preset) ?? "default");
      if (!verifyManifestIntegrity(manifest) || chipSha !== manifest.manifestSha256) allOk = false;
      if ([chipA, driftA, infA].some((p) => p.cacheControl !== "no-store")) noStoreAll = false;

      const verdict = at(driftA.body, ["guardrail", "verdict"]);
      if (verdict !== "NOMINAL_CALIBRATED") nominalCalibratedAll = false;
      if (
        at(driftA.body, ["guardrail", "dualLane", "gateNonOverrideInvariant"]) !== true ||
        at(driftA.body, ["guardrail", "dualLane", "mixedIntoCpuLiveMetrics"]) !== false ||
        at(driftA.body, ["guardrail", "dualLane", "lane2EvidenceOnly"]) !== true ||
        at(driftA.body, ["honestyBoundaries", "measuredHardwareAdvantageClaimed"]) !== false
      ) {
        honestAll = false;
      }
      if (
        at(driftA.body, ["anchors", "archiveRootDigest"]) !== ARCHIVE_ROOT ||
        at(driftA.body, ["anchors", "portableModelRefDigest"]) !== PORTABLE_REF
      ) {
        anchorsAll = false;
      }
      if (at(driftA.body, ["guardrail", "liveBaseline", "m234", "allGraphsConnected"]) !== true) connectedAll = false;
      const active = at(infA.body, ["residualSources", "m236", "activeInfoGainNats"]);
      const baseline = at(infA.body, ["residualSources", "m236", "baselineInfoGainNats"]);
      const ratio = at(infA.body, ["residualSources", "m236", "informationGainRatio"]);
      if (!finiteNum(active) || !finiteNum(baseline) || !finiteNum(ratio) || !(active > baseline)) m236LiveAll = false;
      const m233A = at(chipA.body, ["modules", "m233", "riskAdjustedRelativeAdvantageA"]);
      if (!finiteNum(m233A) || at(chipA.body, ["modules", "m233", "heldOutGateVerdict"]) !== "PASS") allOk = false;
      summary.push(
        preset + "=" + String(verdict) + "/A" + (finiteNum(m233A) ? m233A.toFixed(4) : "?") +
          "/ratio" + (finiteNum(ratio) ? ratio.toFixed(4) : "?")
      );
    }
    const badDrift = await callDrift("?workload=default&driftStress=3");
    const badPreset = await callDrift("?workload=not-a-preset&driftStress=0");
    const badChip = await callChip("?workload=not-a-preset");
    const badInf = await callInfusion("?workload=not-a-preset");
    const failClosed = badDrift.status === 400 && badPreset.status === 400 && badChip.status === 400 && badInf.status === 400;
    const uiReadsLive = [
      '["modules", "m233", "heldOutRmseImprovementRatio"]',
      '["modules", "m233", "riskAdjustedRelativeAdvantageA"]',
      '["modules", "m233", "coverage95"]',
      '["modules", "m234", "topCandidate", "candidate"]',
      '["modules", "m234", "bestConnected", "candidate"]',
      '["guardrail", "liveBaseline", "m234", "allGraphsConnected"]',
      '["residualSources", "m236", "activeInfoGainNats"]',
      '["residualSources", "m236", "baselineInfoGainNats"]',
      '["residualSources", "m236", "informationGainRatio"]',
      '["guardrail", "verdict"]',
      '["guardrail", "activeRoute"]',
      '["guardrail", "selected", "epistemicBandCoverage"]',
      '["guardrail", "dualLane", "gateNonOverrideInvariant"]',
      '["apiManifestSha256"]',
      '["manifestSha256"]',
      '["infusionSha256"]',
      '["anchors", "archiveRootDigest"]',
      '["anchors", "portableModelRefDigest"]',
    ].every((p) => panelSrc.includes(p));
    const passed =
      allOk && deterministic && nominalCalibratedAll && honestAll && anchorsAll && m236LiveAll && connectedAll &&
      noStoreAll && failClosed && uiReadsLive && driftDigests.size === PRESETS.length && chipDigests.size === PRESETS.length;
    record(
      "L3",
      "M238/M247/M240 routes live & deterministic across 6 presets; nominal driftStress=0 NOMINAL_CALIBRATED; M233 held-out gate PASS; M234 graphs connected; M236 active info gain > baseline; invalid input HTTP 400; Cache-Control no-store; non-mixing; anchors pinned; UI reads live JSON",
      passed,
      "allOk=" + String(allOk) + " deterministic=" + String(deterministic) +
        " distinctDriftDigests=" + String(driftDigests.size) + " distinctChipDigests=" + String(chipDigests.size) +
        " nominalCalibratedAll=" + String(nominalCalibratedAll) + " honestAll=" + String(honestAll) +
        " anchorsAll=" + String(anchorsAll) + " m236LiveAll=" + String(m236LiveAll) +
        " connectedAll=" + String(connectedAll) + " noStoreAll=" + String(noStoreAll) +
        " failClosed400=" + String(failClosed) + " uiReadsLive=" + String(uiReadsLive) +
        " summary=[" + summary.join(" ") + "]"
    );
  }

  // L4: 6-preset switcher and 4-stage recursive loop cards
  {
    const missingPresets = PRESETS.filter((p) => !panelSrc.includes('"' + p + '",'));
    const switcher =
      panelSrc.includes("setPreset(option)") &&
      panelSrc.includes("data-residual-loop-presets") &&
      panelSrc.includes("LOOP_WORKLOAD_PRESETS.map");
    const stages = [
      'marker="m233-calibration"',
      'marker="m234-topology"',
      'marker="m236-active-learning"',
      'marker="m246-m247-drift-guardrail"',
      "data-residual-loop-rail",
      "data-residual-loop-stage={marker}",
    ].filter((n) => !panelSrc.includes(n));
    const content = [
      "Held-out RMSE reduction",
      "Risk-adjusted advantage A",
      "95% coverage",
      "Epistemic uncertainty shrinkage",
      "Best-connected warped winner",
      "Connected graph guarantee",
      "CELL → CLUSTER → GLOBAL",
      "Cumulative information gain, active vs baseline (nats)",
      "Information-gain ratio (active / baseline)",
      "Next-experiment selection efficiency",
      "NOMINAL_CALIBRATED",
      "Active route",
      "Calibrated-band coverage",
      "gateNonOverrideInvariant",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "L4",
      "6-preset workload switcher and 4-stage recursive loop cards (M233 calibration, M234 topology warping, M236 Bayesian active selection, M246/M247 drift guardrail) present",
      missingPresets.length === 0 && switcher && stages.length === 0 && content.length === 0,
      "missingPresets=" + String(missingPresets.length) + " switcher=" + String(switcher) +
        (stages.length ? " missingStages=" + stages.join(",") : " stages complete") +
        (content.length ? " missingContent=" + content.join(",") : " content complete")
    );
  }

  // L5: SIMULATION_ONLY evidence framing, non-override, anchors and digests
  {
    const required = [
      "SIMULATION_ONLY · EVIDENCE_ONLY",
      "evidenceOnly: true",
      "gateNonOverrideInvariant",
      "can never override a failing CPU_LIVE commercial gate",
      '"Verified useful outcomes / Total compute cost"',
      "CPU_LIVE",
      ARCHIVE_ROOT,
      PORTABLE_REF,
      "data-residual-loop-anchors",
      "data-residual-loop-non-override",
      "not measured hardware",
      "M238 manifestSha256",
      "M247 apiManifestSha256",
      "M240 infusionSha256",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "L5",
      "SIMULATION_ONLY evidence-only framing, gate non-override statement, canonical anchor digests and live manifest SHA-256 rows present",
      required.length === 0,
      required.length ? " missing=" + required.join(",") : " all framing markers present"
    );
  }

  // L6: navigation strip and honesty footer
  {
    const nav = [
      '{ href: "/", label:',
      '{ href: "/workbench", label:',
      '{ href: "/workbench/network", label:',
      '{ href: "/workbench/proof", label:',
      '{ href: "/workbench/acceptance", label:',
      '{ href: "/loop", label:',
      '{ href: "/marketplace", label:',
    ].filter((n) => !panelSrc.includes(n));
    const linked = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={link.href}");
    const honesty = [
      "CPU_LIVE sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      'Physical board "needs real board"',
      "data-residual-loop-honesty-footer",
      "data-residual-loop-nav",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "L6",
      "End-to-end navigation strip (/, /workbench, /workbench/network, /workbench/proof, /workbench/acceptance, /loop, /marketplace) and full honesty footer present",
      nav.length === 0 && linked && honesty.length === 0,
      "missingNav=" + String(nav.length) + " linked=" + String(linked) +
        (honesty.length ? " missingHonesty=" + honesty.join(",") : " all honesty boundaries present")
    );
  }

  // L7: scope
  {
    const changed = branchChangedFiles();
    const frontTouched = changed.includes(FRONT_PAGE);
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    const overlap = changed.filter((f) => OPEN_PR_FILES.includes(f));
    const frozen = changed.filter((f) => FROZEN_PATHS.some((p) => f === p || f.startsWith(p)));
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\\/global\\/|r" + "oe", "i").test(f)
    );
    const passed =
      !frontTouched &&
      protectedPaths.length === 0 &&
      frozen.length === 0 &&
      overlap.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "L7",
      "Only the 3 intended files changed; zero edits to frozen unified-proof-evidence paths, front page or protected paths; zero overlap with open PRs #267/#268",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " frozenTouched=" + String(frozen.length) +
        " openPrOverlap=" + String(overlap.length) +
        " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // L8: hygiene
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
      "L8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance or currency numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM251 /loop Recursive Residual Active-Learning Telemetry Panel Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

void main();
