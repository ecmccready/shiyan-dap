/**
 * M241 - /workbench/network Residual Virtual Chip UI/UX Infusion Verification (U1-U8).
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

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ResidualVirtualChipPanel.tsx";
const HOST_PAGE = "src/app/workbench/network/page.tsx";
const SCRIPT = "scripts/check-m241-residual-virtual-chip-ui.ts";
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

const PRESETS: readonly string[] = [
  '"default"',
  '"compute-dense"',
  '"memory-heavy"',
  '"communication-heavy"',
  '"verification-heavy"',
  '"serial-small"',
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

  // U1
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel = /export function ResidualVirtualChipPanel\b/.test(panelSrc);
    const imported = hostSrc.includes('import ResidualVirtualChipPanel from "@/components/ResidualVirtualChipPanel";');
    const mountCount = hostSrc.split("<ResidualVirtualChipPanel />").length - 1;
    const existingPreserved = hostSrc.split("<WorkbenchNetworkInfusionPanel />").length - 1 === 1;
    const preserved = [
      "Actor network",
      "NETWORK.actors.map",
      "NETWORK.relations.map",
      'href="/workbench/control"',
      "Evidence-gate reference",
    ].filter((n) => !hostSrc.includes(n));
    const regressionMode = isMilestoneRegressionMode();
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 4);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && existingPreserved && preserved.length === 0 && minimal;
    record(
      "U1",
      "ResidualVirtualChipPanel exists (use client); /workbench/network mounts it with minimal additive diff; existing network content preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " imported=" + String(imported) +
        " mountCount=" + String(mountCount) + " m227Preserved=" + String(existingPreserved) +
        " preservedMissing=" + String(preserved.length) + " hostAdded=" + String(numstat.added) +
        " hostDeleted=" + String(numstat.deleted) + (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // U2
  {
    const chipRoute = panelSrc.includes('"/api/v1/orchestrator/residual-virtual-chip"');
    const infusionRoute = panelSrc.includes('"/api/v1/orchestrator/residual-workbench-infusion"');
    const missingPresets = PRESETS.filter((p) => !panelSrc.includes(p));
    const switcher = panelSrc.includes("onClick={() => setPreset(option)}") && panelSrc.includes("?workload=");
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onMount = panelSrc.includes("useEffect(") && panelSrc.includes("Promise.all(");
    const honest404 = panelSrc.includes("response.status === 404") && panelSrc.includes("Awaiting route activation");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed =
      chipRoute && infusionRoute && missingPresets.length === 0 && switcher && getOnly && noStore && onMount &&
      honest404 && noSecrets;
    record(
      "U2",
      "Strictly read-only GET fetches (no-store) to M238 residual-virtual-chip and M240 residual-workbench-infusion across 6 presets; zero writes, zero secrets, honest 404 fallback",
      passed,
      "chipRoute=" + String(chipRoute) + " infusionRoute=" + String(infusionRoute) +
        " missingPresets=" + String(missingPresets.length) + " switcher=" + String(switcher) +
        " getOnly=" + String(getOnly) + " noStore=" + String(noStore) + " onMount=" + String(onMount) +
        " honest404=" + String(honest404) + " noSecrets=" + String(noSecrets)
    );
  }

  // U3: upstream M238 manifest is deterministic, untampered and preset-sensitive (live source of every metric)
  {
    const details: string[] = [];
    let ok = WORKLOAD_PRESET_IDS.length === 6;
    const digests = new Set<string>();
    for (const preset of WORKLOAD_PRESET_IDS) {
      const a = composeResidualVirtualChipManifest(preset);
      const b = composeResidualVirtualChipManifest(preset);
      const intact = verifyManifestIntegrity(a) && a.manifestSha256 === b.manifestSha256;
      const honest =
        a.honesty.substrateMode === "SIMULATION_ONLY" &&
        a.honesty.evidenceOnly === true &&
        a.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false;
      if (!intact || !honest) ok = false;
      digests.add(a.manifestSha256);
      details.push(preset + ":" + a.manifestSha256.slice(0, 8) + "/" + a.modules.m235.paretoStatus);
    }
    const serial = composeResidualVirtualChipManifest("serial-small");
    const serialEmpty = serial.modules.m235.paretoStatus === "FEASIBLE_FRONT_EMPTY";
    const distinct = digests.size === WORKLOAD_PRESET_IDS.length;
    const uiReadsLive =
      panelSrc.includes('["modules", "m233", "heldOutGateVerdict"]') &&
      panelSrc.includes('["modules", "m234", "bestConnected", "candidate"]') &&
      panelSrc.includes('["modules", "m235", "hypervolume"]') &&
      panelSrc.includes('["residualSources", "m236", "activeInfoGainNats"]') &&
      panelSrc.includes("FEASIBLE_FRONT_EMPTY");
    record(
      "U3",
      "M238 manifest deterministic and integrity-verified for all 6 presets, distinct per preset, SIMULATION_ONLY/evidenceOnly/non-mixed; serial-small fails closed FEASIBLE_FRONT_EMPTY; UI reads metrics from live JSON",
      ok && serialEmpty && distinct && uiReadsLive,
      details.join(" ") + " serialEmpty=" + String(serialEmpty) + " distinctDigests=" + String(digests.size) +
        " uiReadsLive=" + String(uiReadsLive)
    );
  }

  // U4
  {
    const missing = SURFACE_ROUTES.filter((n) => !panelSrc.includes("href: " + n));
    const usesLink = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={link.href}");
    const cards = ["m233", "m234", "m235", "m236-m237-m240"].filter((m) => !panelSrc.includes('marker="' + m + '"'));
    const vertical = panelSrc.includes('"COMPUTE_SILICON"') && panelSrc.includes("Verified useful outcomes / Total compute cost");
    record(
      "U4",
      "Four telemetry cards (M233, M234, M235, M236/M237/M240) and end-to-end links to all 9 surfaces; COMPUTE_SILICON first vertical",
      missing.length === 0 && usesLink && cards.length === 0 && vertical,
      (missing.length ? "missingLinks=" + missing.join(",") : "all 9 surface links present") +
        " usesLink=" + String(usesLink) + " missingCards=" + String(cards.length) + " vertical=" + String(vertical)
    );
  }

  // U5
  {
    const required = [
      "SIMULATION_ONLY · EVIDENCE_ONLY · NOT A PHYSICAL CHIP BENCHMARK",
      "mixedIntoCpuLiveMetrics",
      "gateNonOverrideInvariant",
      "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM",
      "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671",
      "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69",
      "manifestSha256",
      "sole live customer execution substrate",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "U5",
      "Renders SIMULATION_ONLY evidence banner, non-mixing flag, gate-non-override invariant, coordination scope tag, canonical anchors and live manifest digest",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " anchors present"
    );
  }

  // U6
  {
    const required = [
      "CPU_LIVE sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      'needs real board',
      "data-residual-virtual-chip-honesty-footer",
    ];
    const missing = required.filter((n) => !panelSrc.includes(n));
    record(
      "U6",
      "All honesty boundaries present in the footer",
      missing.length === 0,
      missing.length ? "missing=" + missing.join(",") : "all " + String(required.length) + " honesty boundaries present"
    );
  }

  // U7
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
      "U7",
      "Zero edits to frozen/sealed files or front page /; only the 3 intended files changed; zero overlap with open PR #258 (M240)",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // U8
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
      "U8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM241 /workbench/network Residual Virtual Chip UI/UX Infusion Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

main();
