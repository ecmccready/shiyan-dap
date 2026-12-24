/**
 * M250 - /workbench/acceptance Compute/Silicon Commercial Opportunity & Conversion Readiness Card (K1-K8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { GET as commercialGet } from "../src/app/api/v1/orchestrator/compute-silicon-commercial/route";

const ROOT = process.cwd();
const NEW_CARD = "src/components/ComputeSiliconConversionCard.tsx";
const HOST_PAGE = "src/app/workbench/acceptance/page.tsx";
const SCRIPT = "scripts/check-m250-acceptance-conversion-ui.ts";
const FRONT_PAGE = "src/app/page.tsx";
const FROZEN_PATHS = ["src/lib/unified-proof-evidence/", "src/components/UnifiedProofEvidenceCard.tsx"];
const OPEN_PR_FILES = [
  "src/components/ComputeSiliconCockpitBanner.tsx",
  "scripts/check-m248-workbench-cockpit-ui.ts",
  "src/app/workbench/page.tsx",
  "src/components/ResidualProofEvidencePanel.tsx",
  "scripts/check-m249-workbench-proof-ui.ts",
  "src/app/workbench/proof/page.tsx",
];

const INTENDED_FILES = [NEW_CARD, HOST_PAGE, SCRIPT].sort();

const PRESETS = ["default", "compute-dense", "memory-heavy", "communication-heavy", "verification-heavy", "serial-small"];

const ARCHIVE_ROOT = "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671";
const PORTABLE_REF = "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69";
const AUDIT_DIGEST = "13aa585860cd4c4ab170bafc34a815f3fba03cf5e474e5dabf6036df130f7d6d";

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
  readonly cacheControl: string | null;
}

async function callCommercial(query: string): Promise<RouteProbe> {
  const res = await commercialGet(
    new Request("http://localhost/api/v1/orchestrator/compute-silicon-commercial" + query)
  );
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get("cache-control") };
}

async function main(): Promise<void> {
  const cardSrc = read(NEW_CARD);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();
  const regressionMode = isMilestoneRegressionMode();

  // K1: component exists, client, mounted minimally, existing sections preserved
  {
    const exists = existsSync(join(ROOT, NEW_CARD));
    const client = /^\s*["']use client["'];/.test(cardSrc);
    const exportsCard =
      /export function ComputeSiliconConversionCard\b/.test(cardSrc) &&
      /export default ComputeSiliconConversionCard;/.test(cardSrc);
    const imported = hostSrc.includes('import ComputeSiliconConversionCard from "@/components/ComputeSiliconConversionCard";');
    const mountCount = hostSrc.split("<ComputeSiliconConversionCard />").length - 1;
    const preserved = [
      "Acceptance · Seven-Step Contract",
      "CPU_LIVE ACCEPTANCE",
      "Seven-step execution trace",
      "Virtual Silicon simulation citations",
      "<VirtualSiliconEvidenceEntry />",
      "<CommercialAcceptanceRecursivePanel />",
      "<ResidualAcceptanceGatePanel />",
      "Run acceptance",
    ].filter((n) => !hostSrc.includes(n));
    const afterM242 = hostSrc.indexOf("<ComputeSiliconConversionCard />") > hostSrc.indexOf("<ResidualAcceptanceGatePanel />");
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 3);
    const passed =
      exists && client && exportsCard && imported && mountCount === 1 && preserved.length === 0 && afterM242 && minimal;
    record(
      "K1",
      "ComputeSiliconConversionCard exists (use client); /workbench/acceptance mounts it with minimal additive diff; Seven-Step Contract, Virtual Silicon citations, M230 and M242 panels preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsCard) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " preservedMissing=" + String(preserved.length) + " afterM242=" + String(afterM242) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // K2: read-only GET hydration of M245 on mount and on preset change
  {
    const route = cardSrc.includes('"/api/v1/orchestrator/compute-silicon-commercial"');
    const query = cardSrc.includes('COMPUTE_SILICON_COMMERCIAL_ROUTE + "?workload=" + encodeURIComponent(preset)');
    const getOnly =
      /method:\s*"GET"/.test(cardSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(cardSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(cardSrc);
    const noStore = /cache:\s*"no-store"/.test(cardSrc);
    const onChange =
      cardSrc.includes("useEffect(") &&
      cardSrc.includes("[fetchCommercial, applyProbe]") &&
      cardSrc.includes("[preset]");
    const honestFallback =
      cardSrc.includes("response.status === 404") && cardSrc.includes("response.status === 400");
    const noSecrets = !/authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(cardSrc + hostAdded);
    const passed = route && query && getOnly && noStore && onChange && honestFallback && noSecrets;
    record(
      "K2",
      "Strictly read-only GET fetch (no-store) to M245 compute-silicon-commercial on mount and on preset change; honest fallback states; zero writes, zero secrets",
      passed,
      "route=" + String(route) + " query=" + String(query) + " getOnly=" + String(getOnly) +
        " noStore=" + String(noStore) + " onChange=" + String(onChange) +
        " honestFallback=" + String(honestFallback) + " noSecrets=" + String(noSecrets)
    );
  }

  // K3: live M245 source deterministic, honest, fail-closed across 6 presets; UI reads live JSON paths
  {
    let allOk = true;
    let deterministic = true;
    let honestAll = true;
    let anchorsAll = true;
    let auditAll = true;
    let noStoreAll = true;
    const digests = new Set<string>();
    const statuses: string[] = [];
    for (const preset of PRESETS) {
      const q = "?workload=" + encodeURIComponent(preset);
      const a = await callCommercial(q);
      const b = await callCommercial(q);
      const shaA = at(a.body, ["apiManifestSha256"]);
      const shaB = at(b.body, ["apiManifestSha256"]);
      if (a.status !== 200 || typeof shaA !== "string" || shaA !== shaB) allOk = false;
      if (shaA !== shaB) deterministic = false;
      if (typeof shaA === "string") digests.add(shaA);
      if (a.cacheControl !== "no-store") noStoreAll = false;
      if (at(a.body, ["workload"]) !== preset) allOk = false;
      statuses.push(preset + "=" + String(at(a.body, ["commercial", "readiness", "commercialOpportunityStatus"])));
      if (
        at(a.body, ["commercial", "unitEconomics", "lane1", "substrate"]) !== "CPU_LIVE" ||
        at(a.body, ["commercial", "unitEconomics", "lane1", "measurementStatus"]) !== "UNMEASURED_UNTIL_CUSTOMER_RUN" ||
        at(a.body, ["commercial", "unitEconomics", "lane1", "claimedAchievedSavings"]) !== false ||
        at(a.body, ["commercial", "unitEconomics", "lane1", "claimedRevenue"]) !== false ||
        at(a.body, ["commercial", "unitEconomics", "lane2", "mode"]) !== "SIMULATION_ONLY" ||
        at(a.body, ["commercial", "unitEconomics", "lane2", "evidenceOnly"]) !== true ||
        at(a.body, ["commercial", "unitEconomics", "lane2", "mixedIntoCpuLiveMetrics"]) !== false ||
        at(a.body, ["commercial", "readiness", "gateNonOverrideInvariant"]) !== true ||
        at(a.body, ["commercial", "readiness", "acquisitionGate", "label"]) !== "LOCKED (0 of 5)" ||
        at(a.body, ["honestyBoundaries", "revenueClaimed"]) !== false ||
        at(a.body, ["honestyBoundaries", "achievedSavingsClaimed"]) !== false
      ) {
        honestAll = false;
      }
      if (
        at(a.body, ["stackAudit", "auditDigestSha256"]) !== AUDIT_DIGEST ||
        at(a.body, ["stackAudit", "overallPass"]) !== true ||
        at(a.body, ["stackAudit", "finiteNumbersScanned"]) !== 17020
      ) {
        auditAll = false;
      }
      if (
        at(a.body, ["anchors", "archiveRootDigest"]) !== ARCHIVE_ROOT ||
        at(a.body, ["anchors", "portableModelRefDigest"]) !== PORTABLE_REF
      ) {
        anchorsAll = false;
      }
    }
    const bare = await callCommercial("");
    const badPreset = await callCommercial("?workload=not-a-preset");
    const badParam = await callCommercial("?foo=bar");
    const failClosed = bare.status === 200 && badPreset.status === 400 && badParam.status === 400;
    const uiReadsLive = [
      '["workload"]',
      '["apiManifestSha256"]',
      '["commercial", "coreUnitEconomicsMetric"]',
      '["commercial", "verticalSequencing", "stages"]',
      '["commercial", "customerPipeline", "stages"]',
      '["commercial", "unitEconomics", "lane1", "measurementStatus"]',
      '["commercial", "unitEconomics", "lane1", "claimedAchievedSavings"]',
      '["commercial", "unitEconomics", "lane2", "m233", "heldOutGateVerdict"]',
      '["commercial", "unitEconomics", "lane2", "m237", "verdict"]',
      '["commercial", "readiness", "commercialOpportunityStatus"]',
      '["commercial", "readiness", "gateNonOverrideInvariant"]',
      '["stackAudit", "auditDigestSha256"]',
      '["stackAudit", "finiteNumbersScanned"]',
      '["anchors", "archiveRootDigest"]',
      '["anchors", "portableModelRefDigest"]',
    ].every((p) => cardSrc.includes(p));
    const passed =
      allOk && deterministic && honestAll && anchorsAll && auditAll && noStoreAll && failClosed && uiReadsLive &&
      digests.size === PRESETS.length;
    record(
      "K3",
      "M245 route live & deterministic across 6 presets (no-store); Lane 1 UNMEASURED_UNTIL_CUSTOMER_RUN, claimedAchievedSavings false; Lane 2 SIMULATION_ONLY non-mixing; acquisition LOCKED (0 of 5); M243 audit digest 13aa5858 pinned; anchors pinned; invalid input HTTP 400; UI reads live JSON",
      passed,
      "allOk=" + String(allOk) + " deterministic=" + String(deterministic) + " distinctDigests=" + String(digests.size) +
        " honestAll=" + String(honestAll) + " auditAll=" + String(auditAll) + " anchorsAll=" + String(anchorsAll) +
        " noStoreAll=" + String(noStoreAll) + " failClosed400=" + String(failClosed) + " uiReadsLive=" + String(uiReadsLive) +
        " statuses=[" + statuses.join(" ") + "]"
    );
  }

  // K4: 6-preset selector, 3-stage sequencing, 7-stage pipeline
  {
    const presetsPresent = PRESETS.filter((p) => !cardSrc.includes('"' + p + '",'));
    const switcher =
      cardSrc.includes("setPreset(option)") && cardSrc.includes("data-compute-silicon-conversion-presets");
    const sequencing = [
      "data-compute-silicon-conversion-sequencing",
      '"COMPUTE_SILICON"',
      '"TELEMETRY_GOVERNANCE"',
      '"PHYSICAL_AI_ROBOTICS"',
      "Front-Page Lead",
      "Horizontal From Day One",
      "Adjacent Reuse Path",
    ].filter((n) => !cardSrc.includes(n));
    const pipeline = [
      "data-compute-silicon-conversion-pipeline",
      '"COMMERCIAL_ENTRY"',
      '"WORKSPACE_A"',
      '"WORKBENCH_B"',
      '"PROOF"',
      '"ACCEPTANCE"',
      '"PAID_CONVERSION"',
      '"WORKSPACE_A_EXPANSION"',
      '"/workbench/convert"',
      '"/workbench/acquisition"',
      "Paid Conversion",
      "Workspace A Expansion",
    ].filter((n) => !cardSrc.includes(n));
    record(
      "K4",
      "6-preset workload selector, 3-stage commercial sequencing (Compute/Silicon front-page lead, Telemetry/Governance horizontal, Physical AI/Robotics reuse) and 7-stage customer pipeline with conversion gate present",
      presetsPresent.length === 0 && switcher && sequencing.length === 0 && pipeline.length === 0,
      "missingPresets=" + String(presetsPresent.length) + " switcher=" + String(switcher) +
        (sequencing.length ? " missingSequencing=" + sequencing.join(",") : " sequencing complete") +
        (pipeline.length ? " missingPipeline=" + pipeline.join(",") : " pipeline complete")
    );
  }

  // K5: unit-economics criterion, dual-lane separation, fail-closed gates, M243 audit badge
  {
    const lanes =
      cardSrc.includes('data-compute-silicon-conversion-lane="lane-1-cpu-live"') &&
      cardSrc.includes('data-compute-silicon-conversion-lane="lane-2-simulation-annex"');
    const required = [
      "demonstrate repeatable, independently verified net compute improvement",
      '"Verified useful outcomes / Total compute cost"',
      "UNMEASURED_UNTIL_CUSTOMER_RUN",
      "claimedAchievedSavings",
      "gateNonOverrideInvariant",
      "LOCKED (0 of 5)",
      "SIMULATION_ONLY · EVIDENCE_ONLY",
      "CELL → CLUSTER → GLOBAL",
      "evidenceOnly",
      "mixedIntoCpuLiveMetrics",
      "M233",
      "M234",
      "M235",
      "M236",
      "M237",
      "data-compute-silicon-conversion-audit",
      "auditDigestSha256",
      "finiteNumbersScanned",
      "apiManifestSha256",
      ARCHIVE_ROOT,
      PORTABLE_REF,
      "can never override an unmeasured or failing CPU_LIVE commercial gate",
      "not measured",
    ].filter((n) => !cardSrc.includes(n));
    record(
      "K5",
      "Unit-economics acceptance criterion, dual-lane separation (Lane 1 CPU_LIVE unmeasured until customer run vs Lane 2 SIMULATION_ONLY M233-M237 annex), fail-closed gates, M243 audit badge and canonical anchors present",
      lanes && required.length === 0,
      "lanes=" + String(lanes) + (required.length ? " missing=" + required.join(",") : " all markers present")
    );
  }

  // K6: navigation strip and honesty footer
  {
    const nav = [
      '{ href: "/", label:',
      '{ href: "/workbench", label:',
      '{ href: "/workbench/proof", label:',
      '{ href: "/workbench/acceptance", label:',
      '{ href: "/workbench/convert", label:',
      '{ href: "/loop", label:',
      '{ href: "/marketplace", label:',
    ].filter((n) => !cardSrc.includes(n));
    const linked = cardSrc.includes('import Link from "next/link";') && cardSrc.includes("href={link.href}");
    const honesty = [
      "CPU_LIVE sole live customer execution substrate",
      "GPU/TPU NOT_AVAILABLE",
      "Virtual Silicon SIMULATION_ONLY",
      "4D-SCP STUB_ONLY",
      "Physical chip NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      'Physical board "needs real board"',
      "data-compute-silicon-conversion-honesty-footer",
      "data-compute-silicon-conversion-nav",
    ].filter((n) => !cardSrc.includes(n));
    record(
      "K6",
      "End-to-end navigation strip (/, /workbench, /workbench/proof, /workbench/acceptance, /workbench/convert, /loop, /marketplace) and full honesty footer present",
      nav.length === 0 && linked && honesty.length === 0,
      "missingNav=" + String(nav.length) + " linked=" + String(linked) +
        (honesty.length ? " missingHonesty=" + honesty.join(",") : " all honesty boundaries present")
    );
  }

  // K7: scope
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
      "K7",
      "Only the 3 intended files changed; zero edits to frozen unified-proof-evidence paths, front page or protected paths; zero overlap with open PRs #266/#267",
      passed,
      "changed=[" + changed.join(",") + "] frontTouched=" + String(frontTouched) +
        " unexpected=" + String(unexpected.length) + " frozenTouched=" + String(frozen.length) +
        " openPrOverlap=" + String(overlap.length) +
        " protectedPaths=" + String(protectedPaths.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : "")
    );
  }

  // K8: hygiene
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
    const fabricatedPerfPattern = /\b\d+(\.\d+)?x\b|\b\d+(\.\d+)?\s?%\s*(faster|speedup|improvement|reduction)|\$\s?\d/i;
    const files = [
      { name: NEW_CARD, src: cardSrc },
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
      "K8",
      "Zero banned terms, zero TypeScript untyped escapes, zero fabricated performance or currency numbers",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file"
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM250 /workbench/acceptance Compute/Silicon Conversion Readiness Card Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS"
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

void main();
