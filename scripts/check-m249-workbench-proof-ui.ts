/**
 * M249 - /workbench/proof End-to-End Dual-Lane Proof & Drift Guardrail Panel (P1-P8).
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

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ResidualProofEvidencePanel.tsx";
const HOST_PAGE = "src/app/workbench/proof/page.tsx";
const SCRIPT = "scripts/check-m249-workbench-proof-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";
const FROZEN_PATHS = ["src/lib/unified-proof-evidence/", "src/components/UnifiedProofEvidenceCard.tsx"];
const OPEN_PR_FILES = [
  "src/app/api/v1/orchestrator/compute-silicon-commercial/route.ts",
  "scripts/check-m245-compute-silicon-commercial-api.ts",
  "src/components/ComputeSiliconCockpitBanner.tsx",
  "scripts/check-m248-workbench-cockpit-ui.ts",
  "src/app/workbench/page.tsx",
];

const INTENDED_FILES = [NEW_PANEL, HOST_PAGE, SCRIPT].sort();

const PRESETS = ["default", "compute-dense", "memory-heavy", "communication-heavy", "verification-heavy", "serial-small"];
const STRESSES = [0, 1, 2];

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

interface RouteProbe {
  readonly status: number;
  readonly body: unknown;
}

async function callDrift(workload: string, stress: number): Promise<RouteProbe> {
  const res = await driftGuardrailGet(
    new Request(
      "http://localhost/api/v1/orchestrator/residual-drift-guardrail?workload=" +
        encodeURIComponent(workload) +
        "&driftStress=" +
        String(stress)
    )
  );
  return { status: res.status, body: await res.json() };
}

async function callChip(workload: string): Promise<RouteProbe> {
  const res = await residualVirtualChipGet(
    new Request("http://localhost/api/v1/orchestrator/residual-virtual-chip?workload=" + encodeURIComponent(workload))
  );
  return { status: res.status, body: await res.json() };
}

async function main(): Promise<void> {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();
  const regressionMode = isMilestoneRegressionMode();

  // P1: component exists, client, mounted minimally, existing sections preserved
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel =
      /export function ResidualProofEvidencePanel\b/.test(panelSrc) &&
      /export default ResidualProofEvidencePanel;/.test(panelSrc);
    const imported = hostSrc.includes('import ResidualProofEvidencePanel from "@/components/ResidualProofEvidencePanel";');
    const mountCount = hostSrc.split("<ResidualProofEvidencePanel />").length - 1;
    const preserved = [
      "High-entropy proof pack",
      "<MeasuredExecutionEvidencePanel />",
      "<CalmDisclosure",
      "/api/metamorphic",
      "Export proof pack",
      "CPU_LIVE MEASURED EVIDENCE",
      "Founder Reference Flywheel (Live)",
    ].filter((n) => !hostSrc.includes(n));
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 3);
    const passed = exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && minimal;
    record(
      "P1",
      "ResidualProofEvidencePanel exists (use client); /workbench/proof mounts it with minimal additive diff; existing sections preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsPanel) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " preservedMissing=" + String(preserved.length) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // P2: read-only GET hydration of M247 + M238 on mount and on preset/stress change
  {
    const driftRoute = panelSrc.includes('"/api/v1/orchestrator/residual-drift-guardrail"');
    const chipRoute = panelSrc.includes('"/api/v1/orchestrator/residual-virtual-chip"');
    const query =
      panelSrc.includes('"?workload=" + workload + "&driftStress=" + String(stress)') &&
      panelSrc.includes('"?workload=" + workload');
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onChange =
      panelSrc.includes("useEffect(") &&
      panelSrc.includes("Promise.all(") &&
      panelSrc.includes("[preset, stress]") &&
      panelSrc.includes("[fetchPair, applyPair]");
    const honestFallback =
      panelSrc.includes("response.status === 404") && panelSrc.includes("response.status === 400");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed =
      driftRoute && chipRoute && query && getOnly && noStore && onChange && honestFallback && noSecrets;
    record(
      "P2",
      "Strictly read-only GET fetches (no-store) to M247 residual-drift-guardrail and M238 residual-virtual-chip on mount and on preset/stress change; honest fallback states; zero writes, zero secrets",
      passed,
      "driftRoute=" + String(driftRoute) + " chipRoute=" + String(chipRoute) + " query=" + String(query) +
        " getOnly=" + String(getOnly) + " noStore=" + String(noStore) + " onChange=" + String(onChange) +
        " honestFallback=" + String(honestFallback) + " noSecrets=" + String(noSecrets)
    );
  }

  // P3: live M247/M238 sources deterministic, honest, fail-closed; UI reads live JSON paths
  {
    const verdicts: string[] = [];
    let allOk = true;
    let deterministic = true;
    let severeFallbackAll = true;
    let nominalCalibratedAll = true;
    let honestAll = true;
    let anchorsAll = true;
    const digests = new Set<string>();
    for (const preset of PRESETS) {
      for (const stress of STRESSES) {
        const a = await callDrift(preset, stress);
        const b = await callDrift(preset, stress);
        const shaA = at(a.body, ["apiManifestSha256"]);
        const shaB = at(b.body, ["apiManifestSha256"]);
        if (a.status !== 200 || typeof shaA !== "string" || shaA !== shaB) allOk = false;
        if (shaA !== shaB) deterministic = false;
        if (typeof shaA === "string") digests.add(shaA);
        const verdict = at(a.body, ["guardrail", "verdict"]);
        verdicts.push(preset + ":" + String(stress) + "=" + String(verdict));
        if (stress === 2 && (verdict !== "FALLBACK_TO_UNWARPED_BASELINE" || at(a.body, ["guardrail", "fallbackTriggered"]) !== true)) {
          severeFallbackAll = false;
        }
        if (stress === 0 && verdict !== "NOMINAL_CALIBRATED") nominalCalibratedAll = false;
        if (
          at(a.body, ["guardrail", "dualLane", "gateNonOverrideInvariant"]) !== true ||
          at(a.body, ["guardrail", "dualLane", "mixedIntoCpuLiveMetrics"]) !== false ||
          at(a.body, ["guardrail", "dualLane", "lane2EvidenceOnly"]) !== true ||
          at(a.body, ["honestyBoundaries", "measuredHardwareAdvantageClaimed"]) !== false
        ) {
          honestAll = false;
        }
        if (
          at(a.body, ["anchors", "archiveRootDigest"]) !== ARCHIVE_ROOT ||
          at(a.body, ["anchors", "portableModelRefDigest"]) !== PORTABLE_REF
        ) {
          anchorsAll = false;
        }
      }
      const chip = await callChip(preset);
      const manifest = composeResidualVirtualChipManifest(
        WORKLOAD_PRESET_IDS.find((id) => id === preset) ?? "default"
      );
      if (chip.status !== 200 || !verifyManifestIntegrity(manifest) || at(chip.body, ["manifestSha256"]) !== manifest.manifestSha256) {
        allOk = false;
      }
    }
    const badStress = await callDrift("default", 3);
    const badPreset = await callDrift("not-a-preset", 0);
    const failClosed = badStress.status === 400 && badPreset.status === 400;
    const uiReadsLive = [
      '["guardrail", "verdict"]',
      '["guardrail", "fallbackTriggered"]',
      '["guardrail", "activeRoute"]',
      '["guardrail", "reasonCodes"]',
      '["guardrail", "selected", "stressedHeldOutRmseCalibrated"]',
      '["guardrail", "selected", "epistemicBandCoverage"]',
      '["guardrail", "selected", "driftZScore"]',
      '["apiManifestSha256"]',
      '["guardrail", "dualLane", "gateNonOverrideInvariant"]',
      '["commercial", "coreValueMetric"]',
      '["anchors", "archiveRootDigest"]',
      '["anchors", "portableModelRefDigest"]',
      '["manifestSha256"]',
    ].every((p) => panelSrc.includes(p));
    const passed =
      allOk && deterministic && severeFallbackAll && nominalCalibratedAll && honestAll && anchorsAll &&
      failClosed && uiReadsLive && digests.size === PRESETS.length * STRESSES.length;
    record(
      "P3",
      "M247 route live & deterministic across 6 presets x 3 stress levels; stress 0 NOMINAL_CALIBRATED, stress 2 fail-closed FALLBACK; invalid input HTTP 400; M238 manifest integrity verified; non-mixing; anchors pinned; UI reads live JSON",
      passed,
      "allOk=" + String(allOk) + " deterministic=" + String(deterministic) + " distinctDigests=" + String(digests.size) +
        " severeFallbackAll=" + String(severeFallbackAll) + " nominalCalibratedAll=" + String(nominalCalibratedAll) +
        " honestAll=" + String(honestAll) + " anchorsAll=" + String(anchorsAll) + " failClosed400=" + String(failClosed) +
        " uiReadsLive=" + String(uiReadsLive) + " verdicts=[" + verdicts.join(" ") + "]"
    );
  }

  // P4: interactive controls and live drift verdict banner
  {
    const presetsPresent = PRESETS.filter((p) => !panelSrc.includes('"' + p + '",'));
    const stressLabels = ["0 · Nominal", "1 · Moderate Shift", "2 · Severe Drift — Fail-Closed Fallback"].filter(
      (s) => !panelSrc.includes(s)
    );
    const switchers =
      panelSrc.includes("setPreset(option)") &&
      panelSrc.includes("setStress(option.level)") &&
      panelSrc.includes("data-residual-proof-presets") &&
      panelSrc.includes("data-residual-proof-stress");
    const banner = [
      "data-residual-proof-drift-banner",
      "NOMINAL_CALIBRATED",
      "CAUTION_MONITORING",
      "FALLBACK_TO_UNWARPED_BASELINE",
      "fallbackTriggered",
      "activeRoute",
      "RMSE_THRESHOLD_EXCEEDED",
      "EPISTEMIC_COVERAGE_DROP",
      "DRIFT_ZSCORE_EXCEEDED",
      "Stressed held-out RMSE",
      "Calibrated-band coverage",
      "Drift z-score",
      "apiManifestSha256",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "P4",
      "6-preset workload switcher, 3-level drift stress switcher and live drift-guardrail verdict banner (verdict, fallback, active route, reason codes, RMSE, coverage, z-score, apiManifestSha256) present",
      presetsPresent.length === 0 && stressLabels.length === 0 && switchers && banner.length === 0,
      "missingPresets=" + String(presetsPresent.length) + " missingStressLabels=" + String(stressLabels.length) +
        " switchers=" + String(switchers) + (banner.length ? " missingBanner=" + banner.join(",") : " banner complete")
    );
  }

  // P5: dual-lane proof separation and anchors
  {
    const lanes =
      panelSrc.includes('data-residual-proof-lane="lane-1-cpu-live"') &&
      panelSrc.includes('data-residual-proof-lane="lane-2-simulation-annex"');
    const required = [
      "CPU_LIVE",
      '"Verified useful outcomes / Total compute cost"',
      "gateNonOverrideInvariant",
      "SIMULATION_ONLY · EVIDENCE_ONLY",
      "CELL → CLUSTER → GLOBAL",
      "evidenceOnly",
      "mixedIntoCpuLiveMetrics",
      ARCHIVE_ROOT,
      PORTABLE_REF,
      "can never override a failing CPU_LIVE commercial gate",
      "not measured hardware",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "P5",
      "Dual-lane proof separation (Lane 1 CPU_LIVE commercial metric vs Lane 2 SIMULATION_ONLY annex) with canonical anchor digests present",
      lanes && required.length === 0,
      "lanes=" + String(lanes) + (required.length ? " missing=" + required.join(",") : " all lane markers present")
    );
  }

  // P6: navigation strip and honesty footer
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
      "data-residual-proof-honesty-footer",
      "data-residual-proof-nav",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "P6",
      "End-to-end navigation strip (/, /workbench, /workbench/network, /workbench/proof, /workbench/acceptance, /loop, /marketplace) and full honesty footer present",
      nav.length === 0 && linked && honesty.length === 0,
      "missingNav=" + String(nav.length) + " linked=" + String(linked) +
        (honesty.length ? " missingHonesty=" + honesty.join(",") : " all honesty boundaries present")
    );
  }

  // P7: scope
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
      "P7",
      "Only the 3 intended files changed; zero edits to frozen unified-proof-evidence paths, front page or protected paths; zero overlap with open PRs #264/#266",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " frozenTouched=" + String(frozen.length) +
        " openPrOverlap=" + String(overlap.length) +
        " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // P8: hygiene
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
      "P8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance or currency numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM249 /workbench/proof Dual-Lane Proof & Drift Guardrail Panel Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

void main();
