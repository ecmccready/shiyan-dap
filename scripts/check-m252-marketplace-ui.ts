/**
 * M252 - /marketplace Compute/Silicon First-Vertical Commercial Opportunity & Reuse Shelf (M1-M8).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMilestoneRegressionMode } from "./milestone-regression-mode";
import { GET as commercialGet } from "../src/app/api/v1/orchestrator/compute-silicon-commercial/route";

const ROOT = process.cwd();
const NEW_PANEL = "src/components/ComputeSiliconMarketplacePanel.tsx";
const HOST_PAGE = "src/app/marketplace/page.tsx";
const SCRIPT = "scripts/check-m252-marketplace-ui.ts";
const INTENDED_FILES = [NEW_PANEL, HOST_PAGE, SCRIPT].sort();

const FROZEN_PATHS = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const PRESETS = ["default", "compute-dense", "memory-heavy", "communication-heavy", "verification-heavy", "serial-small"];

const ARCHIVE_ROOT = "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671";
const PORTABLE_REF = "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69";
const AUDIT_DIGEST = "13aa585860cd4c4ab170bafc34a815f3fba03cf5e474e5dabf6036df130f7d6d";

const HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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
    new Request("http://localhost/api/v1/orchestrator/compute-silicon-commercial" + query),
  );
  return { status: res.status, body: await res.json(), cacheControl: res.headers.get("cache-control") };
}

async function main(): Promise<void> {
  const panelSrc = read(NEW_PANEL);
  const hostSrc = read(HOST_PAGE);
  const scriptSrc = read(SCRIPT);
  const hostAdded = hostAddedLines();
  const regressionMode = isMilestoneRegressionMode();

  // M1: source & mount
  {
    const exists = existsSync(join(ROOT, NEW_PANEL));
    const client = /^\s*["']use client["'];/.test(panelSrc);
    const exportsPanel =
      /export function ComputeSiliconMarketplacePanel\b/.test(panelSrc) &&
      /export default ComputeSiliconMarketplacePanel;/.test(panelSrc);
    const imported = hostSrc.includes('import ComputeSiliconMarketplacePanel from "@/components/ComputeSiliconMarketplacePanel";');
    const mountCount = hostSrc.split("<ComputeSiliconMarketplacePanel />").length - 1;
    const preserved = [
      "<h1 className=\"text-3xl font-bold mb-4\">Marketplace</h1>",
      "Peer-visible surfaces.",
      "Look-back and Medicare view surfaces.",
      "Clipboard evidence packs that carry view_url.",
      "Audit, asset map and compliance paths.",
      "Display only. No server writes.",
      'import MarketplaceOrchestraPanel from "@/components/MarketplaceOrchestraPanel";',
      "<MarketplaceOrchestraPanel />",
    ].filter((n) => !hostSrc.includes(n));
    const afterOrchestra =
      hostSrc.indexOf("<ComputeSiliconMarketplacePanel />") > hostSrc.indexOf("<MarketplaceOrchestraPanel />");
    const numstat = hostNumstat();
    const minimal = regressionMode || (numstat.deleted === 0 && numstat.added > 0 && numstat.added <= 3);
    const passed =
      exists && client && exportsPanel && imported && mountCount === 1 && preserved.length === 0 && afterOrchestra && minimal;
    record(
      "M1",
      "ComputeSiliconMarketplacePanel exists (use client); /marketplace mounts it additively with all existing marketplace content and orchestra panel preserved",
      passed,
      "exists=" + String(exists) + " useClient=" + String(client) + " exports=" + String(exportsPanel) +
        " imported=" + String(imported) + " mountCount=" + String(mountCount) +
        " preservedMissing=" + String(preserved.length) + " afterOrchestra=" + String(afterOrchestra) +
        " hostAdded=" + String(numstat.added) + " hostDeleted=" + String(numstat.deleted) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : ""),
    );
  }

  // M2: read-only GET hydration
  {
    const route = panelSrc.includes('"/api/v1/orchestrator/compute-silicon-commercial"');
    const query = panelSrc.includes('COMPUTE_SILICON_COMMERCIAL_ROUTE + "?workload=" + encodeURIComponent(preset)');
    const getOnly =
      /method:\s*"GET"/.test(panelSrc) &&
      !/method:\s*["'](POST|PUT|PATCH|DELETE)["']/i.test(panelSrc + hostAdded) &&
      !/\.(post|put|patch|delete)\s*\(/i.test(panelSrc);
    const noStore = /cache:\s*"no-store"/.test(panelSrc);
    const onChange = panelSrc.includes("useEffect(") && panelSrc.includes("[fetchCommercial]") && panelSrc.includes("[preset]");
    const honestFallback = panelSrc.includes("response.status === 404") && panelSrc.includes("response.status === 400");
    const ssrShell = panelSrc.includes("Awaiting live hydration") && panelSrc.includes("MARKETPLACE_VERTICAL_STAGES.map");
    const noMutations = !/billing|checkout|stripe|authorization|bearer\s|process\.env|api[_-]?key|secret/i.test(panelSrc + hostAdded);
    const passed = route && query && getOnly && noStore && onChange && honestFallback && ssrShell && noMutations;
    record(
      "M2",
      "Strictly read-only GET fetch (no-store) to M245 compute-silicon-commercial on mount and on preset change; deterministic SSR shell; honest fallback states; zero writes, billing mutations or secrets",
      passed,
      "route=" + String(route) + " query=" + String(query) + " getOnly=" + String(getOnly) +
        " noStore=" + String(noStore) + " onChange=" + String(onChange) + " honestFallback=" + String(honestFallback) +
        " ssrShell=" + String(ssrShell) + " noMutations=" + String(noMutations),
    );
  }

  // M3: 3-stage vertical separation & first-vertical positioning
  {
    const presetsPresent = PRESETS.filter((p) => !panelSrc.includes('"' + p + '",'));
    const switcher =
      panelSrc.includes("setPreset(option)") && panelSrc.includes("data-compute-silicon-marketplace-presets");
    const required = [
      "data-compute-silicon-marketplace-sequencing",
      '"COMPUTE_SILICON"',
      '"TELEMETRY_GOVERNANCE"',
      '"PHYSICAL_AI_ROBOTICS"',
      "First Vertical (Lead)",
      "Horizontal from Day One",
      "Adjacent Reuse Path",
      "Compute / Silicon",
      "Telemetry / Governance",
      "Physical AI / Robotics",
      "without mixing vertical claims",
      "own vertical area preserved",
    ].filter((n) => !panelSrc.includes(n));
    record(
      "M3",
      "6-preset selector and 3-stage vertical separation present: Compute/Silicon first-vertical lead, Telemetry/Governance horizontal from day one, Physical AI/Robotics adjacent reuse path",
      presetsPresent.length === 0 && switcher && required.length === 0,
      "missingPresets=" + String(presetsPresent.length) + " switcher=" + String(switcher) +
        (required.length ? " missing=" + required.join(",") : " all vertical markers present"),
    );
  }

  // M4: dual-lane separation, digests, anchors
  {
    const lanes =
      panelSrc.includes('data-compute-silicon-marketplace-lane="lane-1-cpu-live"') &&
      panelSrc.includes('data-compute-silicon-marketplace-lane="lane-2-simulation-annex"');
    const required = [
      "CPU_LIVE",
      "UNMEASURED_UNTIL_CUSTOMER_RUN",
      "Verified useful outcomes / Total compute cost",
      "claimedAchievedSavings",
      "gateNonOverrideInvariant",
      "LOCKED (0 of 5)",
      "SIMULATION_ONLY · EVIDENCE_ONLY",
      "CELL → CLUSTER → GLOBAL",
      "evidenceOnly",
      "mixedIntoCpuLiveMetrics",
      "33a3efb3",
      "8cd9f51c",
      "13aa5858",
      ARCHIVE_ROOT,
      PORTABLE_REF,
      AUDIT_DIGEST,
      "M244 commercial manifest digest",
      "M245 API manifest digest",
      "matches canonical",
      '["commercial", "commercialManifestSha256"]',
      '["apiManifestSha256"]',
      '["stackAudit", "auditDigestSha256"]',
      '["anchors", "archiveRootDigest"]',
      '["anchors", "portableModelRefDigest"]',
    ].filter((n) => !panelSrc.includes(n));
    record(
      "M4",
      "Lane 1 (CPU_LIVE, UNMEASURED_UNTIL_CUSTOMER_RUN, core metric, LOCKED (0 of 5)) vs Lane 2 (SIMULATION_ONLY, EVIDENCE_ONLY, CELL/CLUSTER/GLOBAL) separated; M243 audit digest 13aa5858, M244/M245 digests and canonical anchors 33a3efb3 / 8cd9f51c present",
      lanes && required.length === 0,
      "lanes=" + String(lanes) + (required.length ? " missing=" + required.join(",") : " all lane, digest and anchor markers present"),
    );
  }

  // M5: navigation strip & verbatim honesty footer
  {
    const nav = [
      '{ href: "/", label:',
      '{ href: "/workbench", label:',
      '{ href: "/workbench/network", label:',
      '{ href: "/workbench/proof", label:',
      '{ href: "/workbench/acceptance", label:',
      '{ href: "/loop", label:',
      '{ href: "/marketplace", label:',
      '{ href: "/workbench", label: "Back to /workbench"',
    ].filter((n) => !panelSrc.includes(n));
    const linked = panelSrc.includes('import Link from "next/link";') && panelSrc.includes("href={link.href}");
    const footer = panelSrc.includes(HONESTY_FOOTER) && panelSrc.includes("data-compute-silicon-marketplace-honesty-footer");
    record(
      "M5",
      "7-stage end-to-end navigation (/, /workbench, /workbench/network, /workbench/proof, /workbench/acceptance, /loop, /marketplace, back to /workbench) and verbatim honesty footer present",
      nav.length === 0 && linked && footer && panelSrc.includes("data-compute-silicon-marketplace-nav"),
      "missingNav=" + String(nav.length) + " linked=" + String(linked) + " verbatimFooter=" + String(footer),
    );
  }

  // M6: live route handler determinism across 6 presets
  {
    let allOk = true;
    let deterministic = true;
    let honestAll = true;
    let anchorsAll = true;
    let auditAll = true;
    let noStoreAll = true;
    let verticalsAll = true;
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
        at(a.body, ["commercial", "unitEconomics", "lane2", "mode"]) !== "SIMULATION_ONLY" ||
        at(a.body, ["commercial", "unitEconomics", "lane2", "evidenceOnly"]) !== true ||
        at(a.body, ["commercial", "unitEconomics", "lane2", "mixedIntoCpuLiveMetrics"]) !== false ||
        at(a.body, ["commercial", "readiness", "gateNonOverrideInvariant"]) !== true ||
        at(a.body, ["commercial", "readiness", "acquisitionGate", "label"]) !== "LOCKED (0 of 5)" ||
        at(a.body, ["honestyBoundaries", "achievedSavingsClaimed"]) !== false
      ) {
        honestAll = false;
      }
      const stages = at(a.body, ["commercial", "verticalSequencing", "stages"]);
      const order = Array.isArray(stages) ? stages.map((s) => (isRecord(s) ? s.vertical : null)).join(",") : "";
      if (
        order !== "COMPUTE_SILICON,TELEMETRY_GOVERNANCE,PHYSICAL_AI_ROBOTICS" ||
        at(a.body, ["commercial", "verticalSequencing", "verticalsDeleted"]) !== false ||
        at(a.body, ["firstVertical"]) !== "COMPUTE_SILICON"
      ) {
        verticalsAll = false;
      }
      if (
        at(a.body, ["stackAudit", "auditDigestSha256"]) !== AUDIT_DIGEST ||
        at(a.body, ["stackAudit", "overallPass"]) !== true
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
    const passed =
      allOk && deterministic && honestAll && verticalsAll && anchorsAll && auditAll && noStoreAll && failClosed &&
      digests.size === PRESETS.length;
    record(
      "M6",
      "M245 GET handler live & deterministic across 6 presets twice (6 distinct digests, no-store); claimedAchievedSavings false; gateNonOverrideInvariant true; vertical order preserved; M243 audit & anchors pinned; invalid preset HTTP 400",
      passed,
      "allOk=" + String(allOk) + " deterministic=" + String(deterministic) + " distinctDigests=" + String(digests.size) +
        " honestAll=" + String(honestAll) + " verticalsAll=" + String(verticalsAll) + " auditAll=" + String(auditAll) +
        " anchorsAll=" + String(anchorsAll) + " noStoreAll=" + String(noStoreAll) +
        " badPresetStatus=" + String(badPreset.status) + " failClosed=" + String(failClosed) +
        " statuses=[" + statuses.join(" ") + "]",
    );
  }

  // M7: banned terms & TypeScript untyped escapes
  {
    const bannedTerm1 = new RegExp("\\blay" + "er\\b", "i");
    const bannedTerm2 = new RegExp("diag" + "nos", "i");
    const bannedTerm3 = new RegExp("\\bpati" + "ents?\\b", "i");
    const tsAnyPattern = new RegExp("(:\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>|\\ban" + "y\\[\\])");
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
    }
    record(
      "M7",
      "Zero banned terms and zero TypeScript untyped escapes across the new files and added mount lines",
      hits.length === 0,
      hits.length ? "hits=" + hits.join(",") : "0 hits across the 2 new files and added lines of the mount file",
    );
  }

  // M8: honesty boundary & frozen-path compliance
  {
    const changed = branchChangedFiles();
    const unexpected = changed.filter((f) => !INTENDED_FILES.includes(f));
    // README.md is frozen for the original M252 PR scope. Later CI/README
    // maintenance PRs must update it, so regression mode skips only that
    // historical README freeze and still rejects Level 4 / sealed paths.
    const frozen = changed.filter((f) =>
      FROZEN_PATHS.some((p) => f === p || f.startsWith(p)) && !(regressionMode && f === "README.md"),
    );
    const protectedPaths = changed.filter((f) =>
      new RegExp("misdiag" + "nos|global-snapshot|\\/global\\/|r" + "oe", "i").test(f),
    );
    const claimPatterns = [
      /achieved\s+(cost\s+)?savings\s+of/i,
      /savings\s+(achieved|realized|delivered)\b/i,
      /live\s+(gpu|tpu|fpga|asic|silicon)\s+(performance|execution)/i,
      /physical\s+chip\s+(established|verified|live)/i,
      /\b\d+(\.\d+)?x\s+(faster|speedup)/i,
    ];
    const claims = [panelSrc, hostAdded].flatMap((src, i) =>
      claimPatterns.filter((p) => p.test(src)).map((p) => String(i) + ":" + p.source),
    );
    const honestyFlags = [
      "CPU_LIVE",
      "SIMULATION_ONLY",
      "NOT_ESTABLISHED",
      "LOCKED (0 of 5)",
      "needs real board",
    ].filter((n) => !panelSrc.includes(n));
    const passed =
      protectedPaths.length === 0 &&
      frozen.length === 0 &&
      claims.length === 0 &&
      honestyFlags.length === 0 &&
      (regressionMode || (unexpected.length === 0 && changed.length === INTENDED_FILES.length));
    record(
      "M8",
      "Only the 3 intended files changed; zero edits to frozen paths or protected paths; zero achieved-savings or live-silicon claims; honesty boundaries present",
      passed,
      "changed=[" + changed.join(",") + "] unexpected=" + String(unexpected.length) +
        " frozenTouched=" + String(frozen.length) + " protectedPaths=" + String(protectedPaths.length) +
        " claims=" + String(claims.length) + " missingHonesty=" + String(honestyFlags.length) +
        (regressionMode ? " regressionMode=1 prScope=skipped" : ""),
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log(
    "\nM252 /marketplace Compute/Silicon Commercial Opportunity & Reuse Shelf Verification Summary: " +
      String(passedCount) + "/" + String(results.length) + " PASS",
  );
  if (passedCount !== results.length || results.length !== 8) {
    process.exitCode = 1;
  }
}

void main();
