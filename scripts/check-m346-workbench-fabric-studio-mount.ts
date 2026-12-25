/**
 * M346 verification suite (FM1-FM10): Additive Distributed Fabric Studio mount on /workbench.
 * PR 19 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout (Pass 4).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DistributedFabricStudioMount, {
  DistributedFabricStudioFrame,
  DistributedFabricStudioMount as NamedMount,
  FABRIC_STUDIO_UNAVAILABLE_TITLE,
  distributedFabricStudioApiUrl,
  readDistributedFabricStudioApiResponse,
  validateDistributedFabricStudioPayload,
  type DistributedFabricStudioFrameProps,
  type FabricStudioTab,
} from "../src/components/distributed-fabric/DistributedFabricStudioMount";
import {
  buildDistributedFabricStudioPayload,
  type FabricStudioQuery,
  type FabricStudioScaleTier,
  type FabricStudioStage,
} from "../src/lib/distributed-fabric/m342-distributed-fabric-studio-api";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/workbench/page.tsx";
const MOUNT = "src/components/distributed-fabric/DistributedFabricStudioMount.tsx";
const CHECK = "scripts/check-m346-workbench-fabric-studio-mount.ts";
const TOUCHED = [PAGE, MOUNT, CHECK];

const EXISTING_PANELS = [
  "<ComputeSiliconCockpitBanner />",
  "<CustomerWorkloadRunner />",
  "<WorkbenchEmergentCockpitPanel />",
  "<ProductionExecutionStackPanel />",
  "<VirtualCompetitivenessProofPanel />",
  "<ComputeLoopWorkbenchMount />",
  "<ComputeProductWorkbenchMount />",
  "<AgentNativeProductLoopMount />",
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
];

const STAGES: readonly FabricStudioStage[] = ["stage_1_compute_silicon", "stage_2_telemetry_governance", "stage_3_physical_ai_robotics"];
const TIERS: readonly FabricStudioScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
const TABS: readonly FabricStudioTab[] = ["value_ledger", "foundry_topologies", "recursive_frontier"];
const TAB_LABELS = ["Value Ledger", "Foundry Topologies (SIMULATION_ONLY)", "Recursive Frontier &amp; Lineage"];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function decode(html: string): string {
  return html.replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function visibleText(html: string): string {
  return decode(html).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function gitLines(args: string): string[] {
  return git(args).split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

type Json = Record<string, unknown>;
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function sub(d: Json, key: string): Json {
  return d[key] as Json;
}

function frame(props: Partial<DistributedFabricStudioFrameProps> & { status: DistributedFabricStudioFrameProps["status"] }): string {
  const full: DistributedFabricStudioFrameProps = {
    view: null,
    stage: "stage_1_compute_silicon",
    scaleTier: "CELL",
    includeFoundry: true,
    ...props,
  };
  return renderToStaticMarkup(createElement(DistributedFabricStudioFrame, full));
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest: Record<string, unknown> = {};
  const pageSrc = readFileSync(path.join(ROOT, PAGE), "utf8");
  const mountSrc = readFileSync(path.join(ROOT, MOUNT), "utf8");
  const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

  // FM1: "use client", react-only imports
  const lines = mountSrc.split("\n");
  assert.equal(lines[0], '"use client";', "FM1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "FM1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "FM1: the only import is from react");
  assert.equal(/node:/.test(mountSrc), false, "FM1: zero node:* references");
  assert.equal(/from "(\.|@\/)/.test(mountSrc), false, "FM1: zero relative or alias imports");
  assert.equal(DistributedFabricStudioMount, NamedMount, "FM1: default and named export agree");
  assert.ok(mountSrc.includes('cache: "no-store"'), "FM1: fetch uses cache no-store");
  assert.ok(mountSrc.includes("new AbortController()"), "FM1: AbortController");
  assert.equal(
    distributedFabricStudioApiUrl("stage_2_telemetry_governance", "GLOBAL", false),
    "/api/v1/orchestrator/distributed-fabric-studio?stage=stage_2_telemetry_governance&scaleTier=GLOBAL&includeFoundry=false",
    "FM1: query URL shape",
  );
  manifest.fm1 = { directive: lines[0], imports: importLines };
  console.log('FM1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server imports; no-store fetch with AbortController');

  // FM2: additive workbench diff
  const base = git("show origin/main:" + PAGE);
  const baseLines = base.split("\n");
  const curLines = pageSrc.split("\n");
  let bi = 0;
  for (const l of curLines) if (bi < baseLines.length && l === baseLines[bi]) bi++;
  assert.equal(bi, baseLines.length, "FM2: existing workbench lines preserved in order");
  const numstat = git("diff --numstat origin/main -- " + PAGE).trim();
  const [added, deleted] = numstat.length > 0 ? numstat.split(/\s+/) : ["0", "0"];
  assert.equal(deleted, "0", "FM2: zero deleted lines");
  assert.equal(added, "3", "FM2: exactly 3 added lines");
  for (const panel of EXISTING_PANELS) assert.ok(pageSrc.includes(panel), "FM2: existing panel kept " + panel);
  assert.ok(pageSrc.includes('import DistributedFabricStudioMount from "@/components/distributed-fabric/DistributedFabricStudioMount";'), "FM2: import present");
  assert.equal(pageSrc.split("<DistributedFabricStudioMount />").length - 1, 1, "FM2: mounted once");
  assert.ok(pageSrc.indexOf("<AgentNativeProductLoopMount />") < pageSrc.indexOf("<DistributedFabricStudioMount />"), "FM2: mounted below existing panels");
  assert.ok(pageSrc.indexOf("<ComputeSiliconCockpitBanner />") < pageSrc.indexOf("<DistributedFabricStudioMount />"), "FM2: Compute/Silicon banner precedes mount");
  manifest.fm2 = { added, deleted, preservedPanels: EXISTING_PANELS };
  console.log("FM2 PASS: " + PAGE + " diff purely additive (+" + added + " / -" + deleted + "); all " + String(EXISTING_PANELS.length) + " prior panels including AgentNativeProductLoopMount preserved in order; <DistributedFabricStudioMount /> mounted below them");

  // FM3: canonical payloads validate; SSR shows tabs and honesty labels
  const canonical: Record<string, unknown> = {};
  let variantCount = 0;
  for (const stage of STAGES) {
    for (const scaleTier of TIERS) {
      for (const includeFoundry of [true, false]) {
        const q: FabricStudioQuery = { stage, scaleTier, includeFoundry };
        const p = await buildDistributedFabricStudioPayload(q);
        const v = validateDistributedFabricStudioPayload(clone(p), { stage, scaleTier, includeFoundry });
        assert.ok(v.ok, "FM3: canonical payload validates " + stage + "/" + scaleTier + "/" + String(includeFoundry) + (v.ok ? "" : " " + v.code));
        canonical[stage + "|" + scaleTier + "|" + String(includeFoundry)] = p;
        variantCount++;
      }
    }
  }
  const ref = canonical["stage_1_compute_silicon|CELL|true"];
  const refValidation = validateDistributedFabricStudioPayload(clone(ref));
  assert.ok(refValidation.ok, "FM3: reference validates");
  const refView = refValidation.ok ? refValidation.view : null;
  const readyHtmls: Record<string, string> = {};
  for (const tab of TABS) {
    const html = frame({ status: "ready", view: refView, activeTab: tab });
    const text = visibleText(html);
    for (const label of TAB_LABELS) assert.ok(html.includes(">" + label + "<"), "FM3: tab label " + label);
    for (const label of ["Stage 1: Compute/Silicon", "Stage 2: Telemetry/Governance", "Stage 3: Physical AI/Robotics"]) assert.ok(text.includes(label), "FM3: stage selector " + label);
    for (const t of TIERS) assert.ok(html.includes('data-fabric-studio-scale="' + t + '"'), "FM3: scale selector " + t);
    assert.ok(text.includes("Include Virtual Silicon Foundry (SIMULATION_ONLY)"), "FM3: foundry toggle");
    assert.ok(text.includes("CPU_LIVE"), "FM3: CPU_LIVE");
    assert.ok(text.includes("SIMULATION_ONLY"), "FM3: SIMULATION_ONLY");
    assert.ok(text.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "FM3: UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.ok(html.includes('data-fabric-studio-state="ready"'), "FM3: ready state");
    assert.ok(html.includes('data-fabric-studio-panel="' + tab + '"'), "FM3: active tab panel " + tab);
    readyHtmls[tab] = html;
  }
  assert.ok(visibleText(readyHtmls.foundry_topologies).includes("SIMULATION_ONLY · Evidence Only"), "FM3: foundry containment badge");
  const noFoundry = validateDistributedFabricStudioPayload(clone(canonical["stage_1_compute_silicon|GLOBAL|false"]));
  assert.ok(noFoundry.ok, "FM3: includeFoundry=false validates");
  const noFoundryHtml = frame({ status: "ready", view: noFoundry.ok ? noFoundry.view : null, activeTab: "foundry_topologies", scaleTier: "GLOBAL", includeFoundry: false });
  assert.ok(visibleText(noFoundryHtml).includes("not included"), "FM3: foundry omitted message");
  const loadingHtml = renderToStaticMarkup(createElement(DistributedFabricStudioMount));
  assert.ok(loadingHtml.includes('data-fabric-studio-state="loading"'), "FM3: mount SSR is calm loading state");
  for (const label of TAB_LABELS) assert.ok(loadingHtml.includes(">" + label + "<"), "FM3: loading SSR shows tab " + label);
  manifest.fm3 = { variantCount, ready: Object.fromEntries(TABS.map((t) => [t, sha256(readyHtmls[t])])), noFoundry: sha256(noFoundryHtml), loading: sha256(loadingHtml) };
  console.log("FM3 PASS: all " + String(variantCount) + " canonical M342 payloads (3 stages x 3 tiers x includeFoundry true/false) pass validateDistributedFabricStudioPayload; SSR renders all 3 tabs, stage and scale selectors, foundry toggle, CPU_LIVE, SIMULATION_ONLY and UNMEASURED_UNTIL_CUSTOMER_RUN");

  // FM4: progressive disclosure collapsed by default
  for (const tab of TABS) {
    assert.ok(readyHtmls[tab].includes('aria-expanded="false"'), "FM4: collapsed by default " + tab);
    assert.equal(readyHtmls[tab].includes('aria-expanded="true"'), false, "FM4: nothing expanded " + tab);
    assert.equal(readyHtmls[tab].includes("data-fabric-studio-honesty-drawer"), false, "FM4: drawer content hidden " + tab);
    assert.ok(visibleText(readyHtmls[tab]).includes("Inspect honesty boundaries & substrate status"), "FM4: drawer label visible");
  }
  assert.ok(loadingHtml.includes('aria-expanded="false"'), "FM4: loading SSR collapsed");
  const expandedHtml = frame({ status: "ready", view: refView, defaultHonestyExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"') && expandedHtml.includes("data-fabric-studio-honesty-drawer"), "FM4: drawer opens on request");
  manifest.fm4 = { collapsed: true, expanded: sha256(expandedHtml) };
  console.log('FM4 PASS: "Inspect honesty boundaries & substrate status" drawer collapsed by default (aria-expanded="false") and opens only on request');

  // FM5: fail-closed adversarial payloads
  const mut = (fn: (d: Json) => void, key = "stage_1_compute_silicon|CELL|true"): Json => {
    const d = clone(canonical[key]) as Json;
    fn(d);
    return d;
  };
  const circular: Json = clone(ref) as Json;
  circular.self = circular;
  const throwing = { get contract(): string { throw new Error("hostile getter"); } };
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "studio" },
    { label: "number", input: 42 },
    { label: "boolean", input: true },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "hostile getter", input: throwing },
    { label: "circular", input: circular },
    { label: "400 error body", input: { ok: false, error: "INVALID_QUERY_PARAM" } },
    { label: "500 error body", input: { ok: false, error: "FABRIC_STUDIO_UNAVAILABLE_FAIL_CLOSED" } },
    { label: "wrong contract", input: mut((d) => { d.contract = "other/1"; }) },
    { label: "wrong milestone", input: mut((d) => { d.milestone = "M999"; }) },
    { label: "readOnly false", input: mut((d) => { d.readOnly = false; }) },
    { label: "invalid stage", input: mut((d) => { d.stage = "stage_9"; }) },
    { label: "invalid scale tier", input: mut((d) => { d.scaleTier = "PLANET"; }) },
    { label: "includeFoundry string", input: mut((d) => { d.includeFoundry = "true"; }) },
    { label: "cluster claimed CPU live", input: mut((d) => { d.scaleTierExecutionStatus = "CPU_LIVE_SINGLE_HOST"; }, "stage_1_compute_silicon|CLUSTER|true") },
    { label: "honesty missing", input: mut((d) => { delete d.honestyBoundaries; }) },
    { label: "honesty null", input: mut((d) => { d.honestyBoundaries = null; }) },
    { label: "honesty substrate GPU", input: mut((d) => { sub(d, "honestyBoundaries").liveExecutionSubstrate = "GPU_LIVE"; }) },
    { label: "honesty GPU available", input: mut((d) => { sub(d, "honestyBoundaries").gpuTpuStatus = "AVAILABLE"; }) },
    { label: "honesty RDMA available", input: mut((d) => { sub(d, "honestyBoundaries").rdmaStatus = "AVAILABLE"; }) },
    { label: "honesty VS live", input: mut((d) => { sub(d, "honestyBoundaries").virtualSiliconStatus = "LIVE"; }) },
    { label: "honesty VS override", input: mut((d) => { sub(d, "honestyBoundaries").virtualSiliconCanOverrideCpuGate = true; }) },
    { label: "honesty board altered", input: mut((d) => { sub(d, "honestyBoundaries").physicalBoardStatus = "established"; }) },
    { label: "honesty acquisition unlocked", input: mut((d) => { sub(d, "honestyBoundaries").acquisitionGateStatus = "OPEN"; }) },
    { label: "honesty physical chip established", input: mut((d) => { sub(d, "honestyBoundaries").physicalChipStatus = "ESTABLISHED"; }) },
    { label: "honesty savings measured at zero runs", input: mut((d) => { sub(d, "honestyBoundaries").customerSavingsStatus = "MEASURED"; }) },
    { label: "GPU_LIVE nested claim", input: mut((d) => { d.notes = [{ hw: "gpu_live" }]; }) },
    { label: "RDMA_LIVE nested claim", input: mut((d) => { d.notes = ["RDMA_LIVE"]; }) },
    { label: "foundry canOverrideCpuGate true", input: mut((d) => { sub(d, "foundryEvidence").canOverrideCpuGate = true; }) },
    { label: "foundry evidenceOnly false", input: mut((d) => { sub(d, "foundryEvidence").evidenceOnly = false; }) },
    { label: "foundry provenance CPU_LIVE", input: mut((d) => { sub(d, "foundryEvidence").provenance = "CPU_LIVE"; }) },
    { label: "foundry missing when requested", input: mut((d) => { d.foundryEvidence = null; }) },
    { label: "foundry present when not requested", input: mut((d) => { d.foundryEvidence = clone(sub(clone(ref) as Json, "foundryEvidence")); }, "stage_1_compute_silicon|CELL|false") },
    { label: "autoMergeAllowed true", input: mut((d) => { sub(d, "recursiveFrontierSummary").autoMergeAllowed = true; }) },
    { label: "ledger residual nonzero", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "ledger").conservationResidual = 0.5; }) },
    { label: "sweep residual nonzero", input: mut((d) => { (sub(sub(d, "liveCpuFabricSummary"), "partitionSweep").rows as Json[])[0].conservationResidual = 1e-6; }) },
    { label: "five terms do not sum to total", input: mut((d) => { sub(sub(sub(d, "liveCpuFabricSummary"), "ledger"), "costBreakdown").memoryCostUnits = 17; }) },
    { label: "negative cost term", input: mut((d) => { sub(sub(sub(d, "liveCpuFabricSummary"), "ledger"), "costBreakdown").overheadCostUnits = -2; }) },
    { label: "NaN system value", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "ledger").systemValue = Number.NaN; }) },
    { label: "system value mismatch", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "ledger").systemValue = 9; }) },
    { label: "ledger provenance SIMULATION_ONLY", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "ledger").provenance = "SIMULATION_ONLY"; }) },
    { label: "parity unconfirmed", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "partitionedExecution").allParityVerified = false; }) },
    { label: "gate accepted at zero runs", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "acceptanceGate").accepted = true; }) },
    { label: "gate savings claim allowed at zero runs", input: mut((d) => { sub(sub(d, "liveCpuFabricSummary"), "acceptanceGate").customerSavingsClaimAllowed = true; }) },
    { label: "pilot achieved savings claimed at zero runs", input: mut((d) => { sub(d, "commercialPilotScope").achievedSavingsClaimed = true; }) },
    { label: "pilot savings measured at zero runs", input: mut((d) => { sub(d, "commercialPilotScope").customerSavingsStatus = "MEASURED_CUSTOMER_SAVINGS"; }) },
    { label: "pilot stage mismatch", input: mut((d) => { sub(d, "commercialPilotScope").stage = "stage_3_physical_ai_robotics"; }) },
    { label: "frontier missing", input: mut((d) => { delete d.recursiveFrontierSummary; }) },
    { label: "seal malformed", input: mut((d) => { d.payloadSha256 = "xyz"; }) },
    { label: "honesty footer missing", input: mut((d) => { delete d.honestyFooter; }) },
  ];
  assert.ok(cases.length >= 35, "FM5: at least 35 cases");
  const codes: Record<string, string> = {};
  for (const c of cases) {
    const v = validateDistributedFabricStudioPayload(c.input);
    assert.equal(v.ok, false, "FM5: rejected " + c.label);
    if (!v.ok) codes[c.label] = v.code;
    assert.equal(readDistributedFabricStudioApiResponse(true, c.input).ok, false, "FM5: read fails closed " + c.label);
  }
  assert.equal(readDistributedFabricStudioApiResponse(false, clone(ref)).ok, false, "FM5: non-200 fails closed even with valid body");
  assert.equal(validateDistributedFabricStudioPayload(clone(ref), { stage: "stage_3_physical_ai_robotics" }).ok, false, "FM5: stale stage response rejected");
  assert.equal(validateDistributedFabricStudioPayload(clone(ref), { scaleTier: "GLOBAL" }).ok, false, "FM5: stale tier response rejected");
  assert.equal(validateDistributedFabricStudioPayload(clone(ref), { includeFoundry: false }).ok, false, "FM5: stale foundry flag rejected");
  manifest.fm5 = { caseCount: cases.length, codes };
  console.log("FM5 PASS: " + String(cases.length) + " invalid/adversarial payloads rejected fail-closed (" + String(new Set(Object.values(codes)).size) + " distinct rejection codes), plus non-200 and stale-query responses");

  // FM6: error render is only the calm no-number banner
  const errorHtmls: string[] = [];
  for (const input of [null, undefined, {}, cases[20].input, cases[31].input, cases[47].input, throwing]) {
    const v = validateDistributedFabricStudioPayload(input);
    assert.equal(v.ok, false, "FM6: invalid input");
    const html = frame({ status: v.ok ? "ready" : "unavailable", view: null });
    const text = visibleText(html);
    assert.ok(text.includes(FABRIC_STUDIO_UNAVAILABLE_TITLE), "FM6: banner title");
    assert.equal(/\d/.test(text), false, "FM6: zero digits in visible error text: " + text);
    const outsideClasses = html.replace(/class="[^"]*"/g, "").replace(/style="[^"]*"/g, "");
    assert.equal(/\d/.test(outsideClasses), false, "FM6: zero digits in error markup outside styling classes: " + outsideClasses);
    assert.equal(html.includes('role="tab"'), false, "FM6: no tabs in error state");
    assert.equal(html.includes("data-fabric-studio-honesty-toggle"), false, "FM6: no drawer in error state");
    assert.equal(/stack|Error:|REJECTED_/i.test(html), false, "FM6: no stack traces or rejection codes");
    errorHtmls.push(sha256(html));
  }
  assert.equal(new Set(errorHtmls).size, 1, "FM6: identical banner for every failure");
  manifest.fm6 = { banner: errorHtmls[0] };
  console.log("FM6 PASS: error state renders only the calm no-number \"Distributed fabric studio unavailable\" banner (zero digits in visible text and outside styling classes, no tabs, no stack traces)");

  // FM7: honesty boundaries
  const expandedText = visibleText(expandedHtml);
  for (const phrase of ["CPU_LIVE", "GPU/TPU NOT_AVAILABLE", "SIMULATION_ONLY", "canOverrideCpuGate: false", "UNMEASURED_UNTIL_CUSTOMER_RUN", 'needs real board']) {
    assert.ok(mountSrc.includes(phrase), "FM7: source contains " + phrase);
  }
  for (const phrase of ["Live execution substrate", "CPU_LIVE", "GPU/TPU", "NOT_AVAILABLE", "SIMULATION_ONLY", "canOverrideCpuGate: false", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real board", "LOCKED (0 of 5)", "NOT_ESTABLISHED", "STUB_ONLY"]) {
    assert.ok(expandedText.includes(phrase), "FM7: drawer shows " + phrase);
  }
  const footerText = visibleText(readyHtmls.value_ledger);
  for (const phrase of ["CPU is the sole live customer execution substrate", "GPU/TPU NOT_AVAILABLE", "Virtual Silicon SIMULATION_ONLY", "UNMEASURED_UNTIL_CUSTOMER_RUN", 'Physical board remains "needs real board"']) {
    assert.ok(footerText.includes(phrase), "FM7: footer shows " + phrase);
  }
  manifest.fm7 = { footerSha: sha256(footerText) };
  console.log('FM7 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, SIMULATION_ONLY, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // FM8: hygiene and scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  const pageDiffAdded = git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  const contents: Record<string, string> = { [PAGE]: pageDiffAdded, [MOUNT]: mountSrc, [CHECK]: checkSrc };
  for (const rel of TOUCHED) for (const pat of bannedPatterns) assert.equal(pat.re.test(contents[rel]), false, "FM8: pattern " + pat.label + " in " + rel);
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FM8: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "FM8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(TOUCHED.includes(p), "FM8: unexpected change " + p);
    for (const f of TOUCHED) assert.ok(changed.has(f), "FM8: expected file missing " + f);
  }
  manifest.fm8 = { files: TOUCHED };
  console.log("FM8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " + (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 3 M346 files") + "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  // FM9: sealed ACV scripts untouched
  assert.equal(gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts").length, 0, "FM9: ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(git("show origin/main:scripts/check-acv-2-7-scp.ts")), "FM9: ACV-2.7 identical");
  assert.equal(acv28, sha256(git("show origin/main:scripts/check-acv-2-8-predictive.ts")), "FM9: ACV-2.8 identical");
  manifest.fm9 = { acv27, acv28 };
  console.log("FM9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // FM10: determinism
  assert.equal(frame({ status: "ready", view: refView }), readyHtmls.value_ledger, "FM10: SSR deterministic");
  assert.equal(canonicalJson(validateDistributedFabricStudioPayload(clone(ref))), canonicalJson(refValidation), "FM10: validator deterministic");
  manifest.checks = results;
  manifest.sources = { mount: sha256(mountSrc), page: sha256(pageSrc) };
  const m346WorkbenchFabricMountManifestSha256 = sha256(canonicalJson(manifest));
  assert.equal(sha256(canonicalJson(JSON.parse(JSON.stringify(manifest)) as unknown)), m346WorkbenchFabricMountManifestSha256, "FM10: manifest deterministic");
  for (const k of ["FM1", "FM2", "FM3", "FM4", "FM5", "FM6", "FM7", "FM8", "FM9"]) results[k] = "PASS";
  results.FM10 = "PASS";
  console.log("FM10 PASS: repeated validation and SSR renders byte-identical");
  console.log("m346WorkbenchFabricMountManifestSha256: " + m346WorkbenchFabricMountManifestSha256);
  console.log("RESULT: FM1-FM10 " + String(Object.values(results).filter((v) => v === "PASS").length) + "/10 PASS");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
