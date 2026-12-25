/**
 * M326 verification suite (WL1-WL10): Additive /workbench Agent-Native End-to-End Product Loop
 * integration and live SSR/HTTP 200 verification.
 * PR 19 of 20 in the M308-M327 sequential additive rollout (Pass 4).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AgentNativeProductLoopMount, {
  AGENT_NATIVE_LOOP_HEADLINE,
  AGENT_NATIVE_LOOP_HONESTY_FOOTER,
  AGENT_NATIVE_LOOP_SECTION_LABEL,
  AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE,
  AgentNativeProductLoopFrame,
  GATE_PASSED_LABEL,
  M326_CONTRACT,
  UNMEASURED_STATUS,
  agentNativeLoopApiUrl,
  readAgentNativeLoopApiResponse,
  validateAgentNativeLoopPayload,
  type AgentNativeLoopView,
} from "../src/components/product-studio/AgentNativeProductLoopMount";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/workbench/page.tsx";
const MOUNT = "src/components/product-studio/AgentNativeProductLoopMount.tsx";
const CHECK = "scripts/check-m326-workbench-product-loop-integration.ts";
const TOUCHED = [PAGE, MOUNT, CHECK];
const API_ROUTE = "/api/v1/orchestrator/agent-native-product-studio";
const API_ROUTE_FILE = "src/app/api/v1/orchestrator/agent-native-product-studio/route.ts";
const PANEL_FILES = [
  "src/components/product-studio/CalibrationEvidenceStudioPanel.tsx",
  "src/components/product-studio/RecursiveFrontierLineagePanel.tsx",
  "src/components/product-studio/PilotAcceptanceDossierPanel.tsx",
];

const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const EYEBROW = "Shiyan Agent-Native Compute Loop";
const HEADLINE = "Calibration, recursive proof, and pilot acceptance in one loop.";
const UNAVAILABLE = "Agent-Native Product Studio API unavailable — no metrics displayed.";

const EXISTING_PANELS = [
  "<ComputeSiliconCockpitBanner />",
  "<CustomerWorkloadRunner />",
  "<WorkbenchEmergentCockpitPanel />",
  "<ProductionExecutionStackPanel />",
  "<VirtualCompetitivenessProofPanel />",
  "<ComputeLoopWorkbenchMount />",
  "<ComputeProductWorkbenchMount />",
];

const FROZEN_PREFIXES = [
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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function decode(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
function visibleText(html: string): string {
  return decode(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}
function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function gitLines(args: string): string[] {
  return git(args).split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}
function onMain(rel: string): boolean {
  return git("ls-tree -r --name-only origin/main -- " + rel).trim() !== "";
}
const PASSING_VERDICT = /(?<!NOT[ _-])\bPASS(ED)?\b|verified on benchmark|gate verified|promotion allowed/i;

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr !== null ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

interface LiveResult {
  readonly port: number;
  readonly workbenchStatus: number;
  readonly workbenchHtml: string;
  readonly apiStatus: number;
  readonly apiCacheControl: string | null;
  readonly apiBody: unknown;
  readonly apiVsStatus: number;
  readonly apiVsBody: unknown;
  readonly serverExited: boolean;
  readonly strayProcesses: number;
}

async function getJson(url: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    body = null;
  }
  return { status: res.status, cache: res.headers.get("cache-control"), body };
}

async function liveCheck(): Promise<LiveResult> {
  const port = await freePort();
  const child: ChildProcess = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"],
    { cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  child.stdout?.on("data", (d: Buffer) => { log += d.toString(); });
  child.stderr?.on("data", (d: Buffer) => { log += d.toString(); });
  let workbenchStatus = 0;
  let workbenchHtml = "";
  let api = { status: 0, cache: null as string | null, body: null as unknown };
  let apiVs = { status: 0, cache: null as string | null, body: null as unknown };
  const base = "http://127.0.0.1:" + String(port);
  try {
    const deadline = Date.now() + 120_000;
    let lastErr = "";
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error("next start exited early: " + log);
      try {
        const res = await fetch(base + "/workbench", { cache: "no-store" });
        workbenchStatus = res.status;
        workbenchHtml = await res.text();
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (workbenchStatus === 0) throw new Error("workbench never responded: " + lastErr + " " + log);
    api = await getJson(base + agentNativeLoopApiUrl(false));
    apiVs = await getJson(base + agentNativeLoopApiUrl(true));
  } finally {
    if (child.pid !== undefined) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ }
      const end = Date.now() + 10_000;
      while (child.exitCode === null && child.signalCode === null && Date.now() < end) {
        await new Promise((r) => setTimeout(r, 100));
      }
      if (child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  await new Promise((r) => setTimeout(r, 300));
  const serverExited = child.exitCode !== null || child.signalCode !== null;
  const strayProcesses = execSync("pgrep -af 'next start' || true", { encoding: "utf8" })
    .split("\n")
    .filter((l) => l.includes("-p " + String(port)) && !l.includes("pgrep")).length;
  return {
    port,
    workbenchStatus,
    workbenchHtml: decode(workbenchHtml),
    apiStatus: api.status,
    apiCacheControl: api.cache,
    apiBody: api.body,
    apiVsStatus: apiVs.status,
    apiVsBody: apiVs.body,
    serverExited,
    strayProcesses,
  };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Deterministic reference payload shaped like the M321 Agent-Native Product Studio snapshot. */
function referencePayload(gate: unknown = true, vs = false): Record<string, unknown> {
  const p: Record<string, unknown> = {
    contract: "aethel.product-studio.agent-native-product-studio-api/1",
    milestone: "M321",
    cpuLiveGate: {
      rule: "PASS_ONLY_WHEN_EXPLICIT_BOOLEAN_TRUE",
      cpuLiveGatePassed: gate,
      virtualSiliconCanOverrideCpuGate: false,
    },
    cpuLiveGatePassed: gate,
    calibrationCorpus: {
      realCpuLiveClassCount: 12,
      minRequiredCpuLiveClasses: 12,
      promotionAllowed: false,
      validationStatus: "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED",
    },
    customerRunEvidence: {
      customerSavingsStatus: UNMEASURED_STATUS,
      realCustomerRunCount: 0,
      acceptanceCriterionMet: false,
    },
    recursiveSelfFrontier: { strictlyMonotoneAcceptedChain: true, rollbackVerified: true },
    virtualSiliconAttached: vs,
    optionalVirtualSiliconEvidence: vs
      ? { substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false, cpuLiveGateAlteredByVirtualSilicon: false }
      : null,
    customerSavingsStatus: UNMEASURED_STATUS,
    claimedAchievedSavings: false,
    acceptanceCriterion: "demonstrate repeatable, independently verified net compute improvement",
    honesty: { liveExecutionSubstrate: "CPU_LIVE", virtualSiliconStatus: "SIMULATION_ONLY", virtualSiliconCanOverrideCpuGate: false },
    honestyFooter: FOOTER,
  };
  if (gate === "__OMIT__") {
    delete p.cpuLiveGatePassed;
    delete (p.cpuLiveGate as Record<string, unknown>).cpuLiveGatePassed;
  }
  return p;
}

function renderFrame(view: AgentNativeLoopView | null, loading: boolean, errorMessage: string | null, vs = false): string {
  return renderToStaticMarkup(
    createElement(AgentNativeProductLoopFrame, { view, loading, errorMessage, includeVirtualSilicon: vs }),
  );
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const pageSrc = readFileSync(path.join(ROOT, PAGE), "utf8");
  const mountSrc = readFileSync(path.join(ROOT, MOUNT), "utf8");
  const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

  // WL1: client mount, browser-safe imports, bounded section
  assert.ok(mountSrc.startsWith('"use client";'), "WL1: use client directive on line 1");
  const importSources = [...mountSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bareImports = [...mountSrc.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  const dynamicImports = [...mountSrc.matchAll(/import\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const allImports = [...importSources, ...bareImports, ...dynamicImports];
  const landedPanels = PANEL_FILES.filter((f) => onMain(f)).map((f) => "./" + path.basename(f, ".tsx"));
  for (const src of allImports) assert.ok(src === "react" || landedPanels.includes(src), "WL1: unexpected import " + src);
  assert.equal(/node:/.test(mountSrc), false, "WL1: no node: reference");
  assert.equal(/require\s*\(/.test(mountSrc), false, "WL1: no require");
  assert.equal(AGENT_NATIVE_LOOP_SECTION_LABEL, EYEBROW, "WL1: section label");
  const ssrHtml = renderToStaticMarkup(createElement(AgentNativeProductLoopMount));
  assert.ok(ssrHtml.includes('<section aria-label="' + EYEBROW + '"'), "WL1: bounded section");
  assert.ok(mountSrc.includes('cache: "no-store"'), "WL1: no-store fetch");
  assert.ok(mountSrc.includes("new AbortController()"), "WL1: AbortController");
  assert.ok(mountSrc.includes("agentNativeLoopApiUrl(includeVirtualSilicon)"), "WL1: VS-parameterized fetch");
  assert.equal(agentNativeLoopApiUrl(false), API_ROUTE + "?includeVirtualSilicon=false", "WL1: url false");
  assert.equal(agentNativeLoopApiUrl(true), API_ROUTE + "?includeVirtualSilicon=true", "WL1: url true");
  results.WL1 = "PASS";
  console.log("WL1 PASS: " + MOUNT + " is \"use client\", imports only " + allImports.join(", ") + " (landed M323-M325 panels on origin/main: " + String(landedPanels.length) + "/3), zero node:* imports, wraps in <section aria-label=\"" + EYEBROW + "\">, fetches with cache: \"no-store\" and AbortController");

  // WL2: additive page diff, all existing panels preserved, banner precedes new mount
  const base = git("show origin/main:" + PAGE);
  const baseLines = base.split("\n");
  const curLines = pageSrc.split("\n");
  let bi = 0;
  for (const l of curLines) if (bi < baseLines.length && l === baseLines[bi]) bi++;
  assert.equal(bi, baseLines.length, "WL2: existing workbench lines preserved in order");
  const numstat = git("diff --numstat origin/main -- " + PAGE).trim();
  const [added, deleted] = numstat.length > 0 ? numstat.split(/\s+/) : ["0", "0"];
  assert.equal(deleted, "0", "WL2: zero deleted lines in " + PAGE);
  assert.equal(added, "3", "WL2: exactly 3 added lines in " + PAGE);
  assert.ok(pageSrc.includes("<AgentNativeProductLoopMount />"), "WL2: page mounts AgentNativeProductLoopMount");
  assert.ok(pageSrc.includes('import AgentNativeProductLoopMount from "@/components/product-studio/AgentNativeProductLoopMount";'), "WL2: import present");
  for (const panel of EXISTING_PANELS) assert.ok(pageSrc.includes(panel), "WL2: existing panel kept " + panel);
  assert.equal(EXISTING_PANELS.filter((p) => base.includes(p)).length, EXISTING_PANELS.length, "WL2: baseline panels on origin/main");
  const bannerIdx = pageSrc.indexOf("<ComputeSiliconCockpitBanner />");
  const studioIdx = pageSrc.indexOf("<ComputeProductWorkbenchMount />");
  const loopIdx = pageSrc.indexOf("<AgentNativeProductLoopMount />");
  assert.ok(bannerIdx >= 0 && bannerIdx < loopIdx, "WL2: Compute/Silicon banner precedes new mount");
  assert.ok(studioIdx >= 0 && studioIdx < loopIdx, "WL2: new mount follows ComputeProductWorkbenchMount");
  assert.equal(countOccurrences(pageSrc, "<AgentNativeProductLoopMount />"), 1, "WL2: mounted once");
  results.WL2 = "PASS";
  console.log("WL2 PASS: " + PAGE + " diff strictly additive (+" + added + " / -" + deleted + "); all " + String(EXISTING_PANELS.length) + " existing panels preserved in order; Compute/Silicon banner precedes <AgentNativeProductLoopMount />, mounted right after <ComputeProductWorkbenchMount />");

  // WL3: validator fail-closed
  const good = validateAgentNativeLoopPayload(referencePayload(true));
  assert.ok(good.ok, "WL3: reference payload accepted");
  if (good.ok) {
    assert.equal(good.view.showsPassingVerdict, true, "WL3: explicit true gate shows passing verdict");
    assert.equal(good.view.customerSavingsStatus, UNMEASURED_STATUS, "WL3: unmeasured");
  }
  const goodVs = validateAgentNativeLoopPayload(referencePayload(true, true));
  assert.ok(goodVs.ok && goodVs.view.virtualSiliconAttached, "WL3: VS SIMULATION_ONLY evidence accepted as added evidence");
  const gateFalse = validateAgentNativeLoopPayload(referencePayload(false));
  if (gateFalse.ok) {
    assert.equal(gateFalse.view.showsPassingVerdict, false, "WL3: false gate never passing");
    assert.notEqual(gateFalse.view.gateLabel, GATE_PASSED_LABEL, "WL3: false gate label not passing");
  }
  const failCases: Array<[string, unknown]> = [];
  for (const vs of [false, true]) {
    failCases.push(["omitted gate vs=" + String(vs), referencePayload("__OMIT__", vs)]);
    const undef = referencePayload(true, vs);
    undef.cpuLiveGatePassed = undefined;
    (undef.cpuLiveGate as Record<string, unknown>).cpuLiveGatePassed = undefined;
    failCases.push(["undefined gate vs=" + String(vs), undef]);
    for (const bad of ["true", 1, 0, null, "false", {}, []]) {
      failCases.push(["non-boolean gate " + JSON.stringify(bad) + " vs=" + String(vs), referencePayload(bad, vs)]);
    }
    const overrideTop = referencePayload(true, vs);
    (overrideTop.optionalVirtualSiliconEvidence as Record<string, unknown> | null) = { substrate: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: true };
    failCases.push(["VS canOverrideCpuGate true vs=" + String(vs), overrideTop]);
    const overrideHonesty = referencePayload(false, vs);
    (overrideHonesty.honesty as Record<string, unknown>).virtualSiliconCanOverrideCpuGate = true;
    failCases.push(["honesty virtualSiliconCanOverrideCpuGate true vs=" + String(vs), overrideHonesty]);
    const overrideGate = referencePayload(true, vs);
    (overrideGate.cpuLiveGate as Record<string, unknown>).virtualSiliconCanOverrideCpuGate = true;
    failCases.push(["cpuLiveGate virtualSiliconCanOverrideCpuGate true vs=" + String(vs), overrideGate]);
    const measured = referencePayload(true, vs);
    measured.customerSavingsStatus = "MEASURED";
    failCases.push(["zero runs but savings MEASURED vs=" + String(vs), measured]);
    const measuredEv = referencePayload(true, vs);
    (measuredEv.customerRunEvidence as Record<string, unknown>).customerSavingsStatus = "VERIFIED_SAVINGS";
    failCases.push(["zero runs but evidence savings claimed vs=" + String(vs), measuredEv]);
    const claimed = referencePayload(true, vs);
    claimed.claimedAchievedSavings = true;
    failCases.push(["zero runs but claimedAchievedSavings true vs=" + String(vs), claimed]);
    const liveSubstrate = referencePayload(true, vs);
    liveSubstrate.optionalVirtualSiliconEvidence = { substrate: "CPU_LIVE", evidenceOnly: true, canOverrideCpuGate: false };
    failCases.push(["VS evidence not SIMULATION_ONLY vs=" + String(vs), liveSubstrate]);
    const inconsistent = referencePayload(true, vs);
    (inconsistent.cpuLiveGate as Record<string, unknown>).cpuLiveGatePassed = false;
    failCases.push(["nested gate inconsistent vs=" + String(vs), inconsistent]);
  }
  for (const bad of [null, undefined, "text", 42, true, [], "{malformed"]) {
    failCases.push(["malformed " + JSON.stringify(bad), bad]);
  }
  for (const [label, body] of failCases) {
    const v = validateAgentNativeLoopPayload(body);
    assert.equal(v.ok, false, "WL3: " + label + " fails closed");
  }
  // false gate never displays a passing verdict, whether accepted as data or rejected
  for (const vs of [false, true]) {
    const fv = validateAgentNativeLoopPayload(referencePayload(false, vs));
    const html = fv.ok ? renderFrame(fv.view, false, null, vs) : renderFrame(null, false, UNAVAILABLE, vs);
    assert.equal(visibleText(html).includes(GATE_PASSED_LABEL), false, "WL3: false gate renders no passing verdict");
    assert.equal(PASSING_VERDICT.test(visibleText(html).split(FOOTER).join(" ")), false, "WL3: false gate no passing verdict text");
    const read = readAgentNativeLoopApiResponse(false, referencePayload(true, vs));
    assert.equal(read.ok, false, "WL3: non-200 fails closed even with valid body");
  }
  let malformedJson: unknown = null;
  try {
    malformedJson = JSON.parse("{not json") as unknown;
  } catch {
    malformedJson = null;
  }
  assert.equal(validateAgentNativeLoopPayload(malformedJson).ok, false, "WL3: malformed JSON fails closed");
  results.WL3 = "PASS";
  console.log("WL3 PASS: validateAgentNativeLoopPayload accepts explicit boolean gates and SIMULATION_ONLY VS evidence; " + String(failCases.length) + " bad inputs rejected (omitted/undefined/non-boolean cpuLiveGatePassed, VS override claims, zero-run savings claims, malformed JSON); cpuLiveGatePassed false never displays a passing verdict");

  // WL4 + WL5: live next start
  const live = await liveCheck();
  assert.equal(live.workbenchStatus, 200, "WL4: /workbench HTTP 200");
  assert.ok(live.workbenchHtml.includes(EYEBROW), "WL4: eyebrow in live SSR HTML");
  assert.ok(live.workbenchHtml.includes(HEADLINE), "WL4: headline in live SSR HTML");
  assert.ok(live.workbenchHtml.includes(FOOTER), "WL4: footer in live SSR HTML");
  assert.ok(live.workbenchHtml.includes('aria-label="' + EYEBROW + '"'), "WL4: mount section in live SSR HTML");
  assert.ok(live.workbenchHtml.includes("Aethel Node // Workbench"), "WL4: existing workbench heading kept");
  assert.ok(live.workbenchHtml.includes("Shiyan Compute Studio"), "WL4: existing M306 studio mount kept");
  assert.ok(live.serverExited, "WL4: temporary next start server stopped");
  assert.equal(live.strayProcesses, 0, "WL4: no stray next start on port " + String(live.port));
  results.WL4 = "PASS";
  console.log("WL4 PASS: live next start -p " + String(live.port) + " GET /workbench -> HTTP " + String(live.workbenchStatus) + "; SSR HTML contains \"" + EYEBROW + "\", headline and verbatim honesty footer; temporary server stopped, " + String(live.strayProcesses) + " stray processes");

  const apiOnMain = onMain(API_ROUTE_FILE);
  let apiStatusLabel: string;
  if (apiOnMain) {
    assert.equal(live.apiStatus, 200, "WL5: agent-native API HTTP 200");
    assert.ok((live.apiCacheControl ?? "").includes("no-store"), "WL5: Cache-Control no-store");
    const v = validateAgentNativeLoopPayload(live.apiBody);
    assert.ok(v.ok, "WL5: live payload passes validateAgentNativeLoopPayload" + (v.ok ? "" : " (" + v.reason + ")"));
    assert.equal(live.apiVsStatus, 200, "WL5: VS variant HTTP 200");
    assert.ok(validateAgentNativeLoopPayload(live.apiVsBody).ok, "WL5: live VS payload passes validator");
    apiStatusLabel = "LANDED_ON_MAIN_HTTP_200_NO_STORE_VERIFIED";
  } else {
    assert.equal(live.apiStatus, 404, "WL5: absent API route returns 404");
    assert.equal(live.apiVsStatus, 404, "WL5: absent API route VS variant returns 404");
    const read = readAgentNativeLoopApiResponse(Number(live.apiStatus) === 200, live.apiBody);
    assert.equal(read.ok, false, "WL5: 404 fails closed");
    if (!read.ok) assert.equal(read.message, UNAVAILABLE, "WL5: fail-closed message");
    apiStatusLabel = "PENDING_OPEN_PR_340_FAIL_CLOSED_VERIFIED";
  }
  results.WL5 = "PASS";
  console.log("WL5 PASS: GET " + API_ROUTE + " -> HTTP " + String(live.apiStatus) + " (VS variant HTTP " + String(live.apiVsStatus) + "); apiStatus: " + apiStatusLabel);

  // WL6: SSR initial frame and error state have zero visible digits and zero passing verdicts
  const ssrText = visibleText(ssrHtml);
  assert.ok(ssrHtml.includes('data-m326-state="loading"'), "WL6: initial loading state");
  assert.ok(ssrText.includes(EYEBROW), "WL6: eyebrow");
  assert.ok(ssrText.includes(HEADLINE), "WL6: headline");
  assert.equal(AGENT_NATIVE_LOOP_HEADLINE, HEADLINE, "WL6: headline verbatim");
  assert.equal(AGENT_NATIVE_LOOP_HONESTY_FOOTER, FOOTER, "WL6: footer verbatim");
  assert.equal(AGENT_NATIVE_LOOP_UNAVAILABLE_MESSAGE, UNAVAILABLE, "WL6: unavailable message verbatim");
  assert.equal(countOccurrences(ssrText, FOOTER), 1, "WL6: exactly one footer in SSR");
  const ssrStripped = ssrText.split(FOOTER).join(" ");
  assert.equal(/\d/.test(ssrStripped), false, "WL6: zero digits in SSR loading frame: " + ssrStripped);
  assert.equal(PASSING_VERDICT.test(ssrStripped), false, "WL6: zero passing verdicts in SSR loading frame");
  assert.equal(sha256(renderToStaticMarkup(createElement(AgentNativeProductLoopMount))), sha256(ssrHtml), "WL6: repeat SSR stable");

  const errorHtml = renderFrame(null, false, UNAVAILABLE);
  const errorText = visibleText(errorHtml);
  assert.ok(errorHtml.includes('data-m326-state="error"'), "WL6: error state marker");
  assert.ok(errorHtml.includes('data-m326-banner="error"'), "WL6: calm error banner");
  assert.ok(errorText.includes(UNAVAILABLE), "WL6: unavailable message rendered");
  const errorStripped = errorText.split(FOOTER).join(" ");
  assert.equal(/\d/.test(errorStripped), false, "WL6: zero digits in error state: " + errorStripped);
  assert.equal(PASSING_VERDICT.test(errorStripped), false, "WL6: zero passing verdicts in error state");
  assert.equal(countOccurrences(errorText, FOOTER), 1, "WL6: exactly one footer in error state");
  // A stale view alongside an error message must never leak figures.
  const staleView = good.ok ? good.view : null;
  const staleHtml = renderFrame(staleView, false, UNAVAILABLE);
  assert.equal(/\d/.test(visibleText(staleHtml).split(FOOTER).join(" ")), false, "WL6: error state hides stale view");
  const nullReadyHtml = renderFrame(null, false, null);
  assert.ok(nullReadyHtml.includes('data-m326-state="error"'), "WL6: null view fails closed");
  assert.equal(/\d/.test(visibleText(nullReadyHtml).split(FOOTER).join(" ")), false, "WL6: null view zero digits");
  // Live SSR slice of the new section in /workbench
  const liveStart = live.workbenchHtml.indexOf('<section aria-label="' + EYEBROW + '"');
  assert.ok(liveStart >= 0, "WL6: live section present");
  const liveEnd = live.workbenchHtml.indexOf("</section>", liveStart);
  const liveSectionText = visibleText(live.workbenchHtml.slice(liveStart, liveEnd));
  assert.equal(/\d/.test(liveSectionText.split(FOOTER).join(" ")), false, "WL6: live SSR section zero digits");
  assert.equal(PASSING_VERDICT.test(liveSectionText.split(FOOTER).join(" ")), false, "WL6: live SSR section zero passing verdicts");
  results.WL6 = "PASS";
  console.log("WL6 PASS: SSR initial loading frame, error state, stale-view error and live /workbench section show eyebrow, headline and one verbatim honesty footer with zero visible digits and zero passing verdicts; ssrSha256=" + sha256(ssrHtml));

  // WL7: honesty boundaries
  const readyHtml = renderFrame(staleView, false, null);
  const readyText = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m326-state="ready"'), "WL7: ready state renders validated view");
  assert.ok(readyText.includes(UNMEASURED_STATUS), "WL7: ready state shows UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.ok(readyText.includes("SIMULATION_ONLY"), "WL7: ready state labels Virtual Silicon SIMULATION_ONLY");
  assert.equal(countOccurrences(readyText, FOOTER), 1, "WL7: one footer in ready state");
  const vsReadyText = visibleText(renderFrame(goodVs.ok ? goodVs.view : null, false, null, true));
  assert.ok(vsReadyText.includes("SIMULATION_ONLY"), "WL7: VS variant SIMULATION_ONLY");
  for (const text of [ssrText, errorText, readyText]) {
    assert.ok(text.includes("CPU is the sole live customer execution substrate"), "WL7: CPU sole live");
    assert.ok(text.includes("Virtual Silicon SIMULATION_ONLY"), "WL7: VS simulation only");
    assert.ok(text.includes('Physical board remains "needs real board"'), "WL7: needs real board");
  }
  assert.ok(mountSrc.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "WL7: unmeasured documented in mount");
  assert.ok(mountSrc.includes("CPU_LIVE"), "WL7: CPU_LIVE documented in mount");
  results.WL7 = "PASS";
  console.log("WL7 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, Virtual Silicon SIMULATION_ONLY, UNMEASURED_UNTIL_CUSTOMER_RUN with zero real customer runs, physical board \"needs real board\")");

  // WL8: fabricated-claims scan on new/added lines only
  const pageDiffAdded = git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  const claimPatterns = [new RegExp("achieved" + " savings", "i"), new RegExp("savings" + " achieved", "i"), new RegExp("guaranteed" + " savings", "i"), new RegExp("customer" + " validated", "i"), new RegExp("GPU" + " speedup", "i"), new RegExp("runs on" + " GPU", "i"), new RegExp("physical chip" + " established", "i"), new RegExp("Black" + "well", "i"), new RegExp("production[-" + " ]proven", "i")];
  const claimContents: Record<string, string> = { [PAGE]: pageDiffAdded, [MOUNT]: mountSrc, [CHECK]: checkSrc };
  for (const rel of TOUCHED) {
    for (const pat of claimPatterns) assert.equal(pat.test(claimContents[rel]), false, "WL8: fabricated claim " + String(pat) + " in " + rel);
  }
  results.WL8 = "PASS";
  console.log("WL8 PASS: fabricated-claims scan clean on " + MOUNT + ", " + CHECK + " and added lines of " + PAGE);

  // WL9: banned terms, escape types, protected paths, single-PR scope
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of TOUCHED) {
    for (const pat of bannedPatterns) assert.equal(pat.re.test(claimContents[rel]), false, "WL9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL9: frozen path " + p);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(p), false, "WL9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WL9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(TOUCHED.includes(p), "WL9: unexpected change " + p);
    for (const f of TOUCHED) assert.ok(changed.has(f), "WL9: expected file missing " + f);
  }
  results.WL9 = "PASS";
  console.log("WL9 PASS: zero banned terms, zero escape-types, zero protected paths; scope " + (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 3 M326 files") + "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  // WL10: determinism
  const refA = validateAgentNativeLoopPayload(referencePayload(true));
  const refB = validateAgentNativeLoopPayload(clone(referencePayload(true)));
  assert.equal(canonicalJson(refA), canonicalJson(refB), "WL10: validator deterministic");
  const manifestInput = {
    contract: M326_CONTRACT,
    milestone: "M326",
    page: PAGE,
    mount: MOUNT,
    pageAddedLines: Number(added),
    pageDeletedLines: Number(deleted),
    preservedPanels: EXISTING_PANELS,
    apiRoute: API_ROUTE,
    apiStatus: apiStatusLabel,
    mountImports: allImports,
    landedPanelsOnMain: landedPanels,
    ssrLoadingSha256: sha256(ssrHtml),
    ssrErrorSha256: sha256(errorHtml),
    ssrReadySha256: sha256(readyHtml),
    honestyFooterSha256: sha256(FOOTER),
    mountSourceSha256: sha256(mountSrc),
    pageSourceSha256: sha256(pageSrc),
    failClosedCases: failCases.map(([label]) => label),
    referenceValidation: refA,
    checks: results,
  };
  const m326WorkbenchProductLoopManifestSha256 = sha256(canonicalJson(manifestInput));
  const again = sha256(canonicalJson(JSON.parse(JSON.stringify(manifestInput)) as unknown));
  assert.equal(again, m326WorkbenchProductLoopManifestSha256, "WL10: manifest deterministic");
  results.WL10 = "PASS";
  console.log("WL10 PASS: deterministic m326WorkbenchProductLoopManifestSha256 over mount contract, SSR hashes and validator output (port and timing excluded)");
  console.log("M326 m326WorkbenchProductLoopManifestSha256=" + m326WorkbenchProductLoopManifestSha256);
  console.log("M326 apiStatus=" + apiStatusLabel);
  console.log("RESULT: WL1-WL10 " + String(Object.values(results).filter((v) => v === "PASS").length) + "/10 PASS");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
