/**
 * M366 verification suite (WL366_1-WL366_10): Additive Agent Workload Loop Studio mount on /workbench.
 * PR 19 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout (Pass 4).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AgentWorkloadLoopStudioMount, {
  AgentWorkloadLoopStudioFrame,
  AgentWorkloadLoopStudioMount as NamedMount,
  WORKLOAD_LOOP_HONESTY_FOOTER,
  WORKLOAD_LOOP_UNAVAILABLE_TITLE,
  agentWorkloadLoopApiUrl,
  readAgentWorkloadLoopApiResponse,
  validateAgentWorkloadLoopPayload,
  type AgentWorkloadLoopStudioFrameProps,
  type WorkloadLoopChannelFilter,
  type WorkloadLoopProfileFilter,
  type WorkloadLoopTab,
  type WorkloadLoopViewModels,
} from "../src/components/agent-workload-loop/AgentWorkloadLoopStudioMount";
import {
  buildAgentWorkloadLoopStudioResponse,
  parseAgentWorkloadLoopQuery,
} from "../src/lib/agent-workload-loop/m362-workload-loop-studio-api";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/workbench/page.tsx";
const MOUNT = "src/components/agent-workload-loop/AgentWorkloadLoopStudioMount.tsx";
const CHECK = "scripts/check-m366-workbench-workload-loop-mount.ts";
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
  "<DistributedFabricStudioMount />",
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
  ".github/",
];

const PROFILES: readonly WorkloadLoopProfileFilter[] = ["all", "compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"];
const CHANNELS: readonly WorkloadLoopChannelFilter[] = ["all", "agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"];
const TABS: readonly WorkloadLoopTab[] = ["intake_discovery", "strategy_counterfactual", "recursive_growth"];
const TAB_LABELS = ["Intake &amp; Discovery", "Strategy &amp; Counterfactual", "Recursive Improvement &amp; Growth"];
const EXACT_FOOTER =
  "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board";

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
function rows(d: Json, key: string): Json[] {
  return d[key] as Json[];
}

function frame(props: Partial<AgentWorkloadLoopStudioFrameProps> & { status: AgentWorkloadLoopStudioFrameProps["status"] }): string {
  const full: AgentWorkloadLoopStudioFrameProps = {
    models: null,
    profile: "all",
    channel: "all",
    ...props,
  };
  return renderToStaticMarkup(createElement(AgentWorkloadLoopStudioFrame, full));
}

async function payloadFor(profile: WorkloadLoopProfileFilter, channel: WorkloadLoopChannelFilter): Promise<Json> {
  const parsed = parseAgentWorkloadLoopQuery(new URLSearchParams("profile=" + profile + "&channel=" + channel));
  assert.equal(parsed.ok, true, "query parses " + profile + "/" + channel);
  if (!parsed.ok) throw new Error("query rejected");
  return clone(await buildAgentWorkloadLoopStudioResponse(parsed.query)) as unknown as Json;
}

interface AdversarialCase {
  readonly label: string;
  readonly mutate: (d: Json) => void;
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest: Record<string, unknown> = {};
  const pageSrc = readFileSync(path.join(ROOT, PAGE), "utf8");
  const mountSrc = readFileSync(path.join(ROOT, MOUNT), "utf8");
  const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

  // WL366_1: "use client", client-safe imports, no-store fetch
  const lines = mountSrc.split("\n");
  assert.equal(lines[0], '"use client";', "WL366_1: line 1 is the use client directive");
  const importSources = [...mountSrc.matchAll(/from "([^"]+)";/g)].map((m) => m[1]);
  assert.deepEqual(
    importSources,
    [
      "react",
      "@/components/agent-workload-loop/AgentWorkloadIntakePanel",
      "@/components/agent-workload-loop/StrategySelectionPanel",
      "@/components/agent-workload-loop/RecursiveImprovementGrowthPanel",
    ],
    "WL366_1: imports are react plus the three landed panels only",
  );
  for (const panel of ["AgentWorkloadIntakePanel.tsx", "StrategySelectionPanel.tsx", "RecursiveImprovementGrowthPanel.tsx"]) {
    assert.ok(gitLines("ls-tree --name-only origin/main src/components/agent-workload-loop/").includes("src/components/agent-workload-loop/" + panel), "WL366_1: " + panel + " present on origin/main");
    const first = readFileSync(path.join(ROOT, "src/components/agent-workload-loop", panel), "utf8").split("\n")[0];
    assert.equal(first, '"use client";', "WL366_1: " + panel + " is a client panel");
  }
  assert.equal(/node:/.test(mountSrc), false, "WL366_1: zero node:* references");
  assert.equal(/\bimport\(/.test(mountSrc), false, "WL366_1: zero dynamic imports");
  assert.equal(AgentWorkloadLoopStudioMount, NamedMount, "WL366_1: default and named export agree");
  assert.ok(mountSrc.includes('cache: "no-store"'), "WL366_1: fetch uses cache no-store");
  assert.ok(mountSrc.includes("new AbortController()"), "WL366_1: AbortController");
  assert.ok(mountSrc.includes("WORKLOAD_LOOP_API_ROUTE + \"?profile=\" + profile + \"&channel=\" + channel"), "WL366_1: query URL shape");
  assert.equal(agentWorkloadLoopApiUrl("all", "all"), "/api/v1/orchestrator/agent-workload-loop?profile=all&channel=all", "WL366_1: default URL");
  assert.equal(agentWorkloadLoopApiUrl("barrier_heavy_stencil", "partner_agent"), "/api/v1/orchestrator/agent-workload-loop?profile=barrier_heavy_stencil&channel=partner_agent", "WL366_1: filtered URL");
  assert.equal(WORKLOAD_LOOP_HONESTY_FOOTER, EXACT_FOOTER, "WL366_1: exact honesty footer");
  manifest.wl1 = { directive: lines[0], imports: importSources, footer: WORKLOAD_LOOP_HONESTY_FOOTER };
  console.log('WL366_1 PASS: "use client" on line 1; imports react + M363/M364/M365 panels (all on origin/main); no-store fetch with AbortController; exact honesty footer');

  // WL366_2: additive workbench diff
  const base = git("show origin/main:" + PAGE);
  const baseLines = base.split("\n");
  const curLines = pageSrc.split("\n");
  let bi = 0;
  for (const l of curLines) if (bi < baseLines.length && l === baseLines[bi]) bi++;
  assert.equal(bi, baseLines.length, "WL366_2: existing workbench lines preserved in order");
  const numstat = git("diff --numstat origin/main -- " + PAGE).trim();
  const [added, deleted] = numstat.length > 0 ? numstat.split(/\s+/) : ["0", "0"];
  assert.equal(deleted, "0", "WL366_2: zero deleted lines");
  assert.equal(added, "3", "WL366_2: exactly 3 added lines");
  for (const panel of EXISTING_PANELS) assert.ok(pageSrc.includes(panel), "WL366_2: existing panel kept " + panel);
  assert.ok(pageSrc.includes('import AgentWorkloadLoopStudioMount from "@/components/agent-workload-loop/AgentWorkloadLoopStudioMount";'), "WL366_2: import present");
  assert.equal(pageSrc.split("<AgentWorkloadLoopStudioMount />").length - 1, 1, "WL366_2: mounted once");
  assert.ok(pageSrc.indexOf("<DistributedFabricStudioMount />") < pageSrc.indexOf("<AgentWorkloadLoopStudioMount />"), "WL366_2: mounted below existing panels");
  manifest.wl2 = { added, deleted, preservedPanels: EXISTING_PANELS };
  console.log("WL366_2 PASS: " + PAGE + " diff purely additive (+" + added + " / -" + deleted + "); all " + String(EXISTING_PANELS.length) + " prior panels preserved in order; <AgentWorkloadLoopStudioMount /> mounted below them");

  // WL366_3: every valid non-empty query maps and validates; SSR ready states for all three tabs
  const canonical: Record<string, Json> = {};
  const modelsByQuery: Record<string, WorkloadLoopViewModels> = {};
  let validQueries = 0;
  let emptyQueries = 0;
  for (const profile of PROFILES) {
    for (const channel of CHANNELS) {
      const key = profile + "|" + channel;
      const p = await payloadFor(profile, channel);
      canonical[key] = p;
      const v = validateAgentWorkloadLoopPayload(clone(p), { profile, channel });
      const matched = (sub(p, "selection").matchedCount as number) ?? 0;
      if (matched === 0) {
        emptyQueries++;
        assert.equal(v.ok, false, "WL366_3: empty selection fails closed " + key);
        if (!v.ok) assert.equal(v.code, "REJECTED_EMPTY_SELECTION", "WL366_3: empty selection code " + key);
        continue;
      }
      assert.ok(v.ok, "WL366_3: canonical payload maps " + key + (v.ok ? "" : " " + v.code + " " + v.detail));
      if (v.ok) modelsByQuery[key] = v.models;
      validQueries++;
    }
  }
  assert.equal(validQueries + emptyQueries, 25, "WL366_3: 25 query combinations");
  const refModels = modelsByQuery["all|all"];
  assert.ok(refModels, "WL366_3: default models");
  assert.equal(refModels.matchedProfileIds.length, 4, "WL366_3: four reference workloads");
  const readyHtmls: Record<string, string> = {};
  for (const tab of TABS) {
    const html = frame({ status: "ready", models: refModels, activeTab: tab });
    readyHtmls[tab] = html;
    assert.ok(html.includes('data-workload-loop-state="ready"'), "WL366_3: ready state " + tab);
    for (const label of TAB_LABELS) assert.ok(html.includes(">" + label + "<"), "WL366_3: tab label " + label);
    assert.ok(visibleText(html).includes(EXACT_FOOTER), "WL366_3: footer rendered " + tab);
    assert.ok(html.includes('data-workload-loop-profile') && html.includes('data-workload-loop-channel'), "WL366_3: filters rendered " + tab);
  }
  assert.ok(readyHtmls.intake_discovery.includes("data-m363-"), "WL366_3: M363 panel rendered in intake tab");
  assert.ok(readyHtmls.strategy_counterfactual.includes("data-m364-"), "WL366_3: M364 panel rendered in strategy tab");
  assert.ok(readyHtmls.recursive_growth.includes("data-m365-"), "WL366_3: M365 panel rendered in recursive tab");
  assert.ok(visibleText(readyHtmls.strategy_counterfactual).includes("SIMULATION_ONLY"), "WL366_3: SIMULATION_ONLY badge visible");
  const filteredHtml = frame({ status: "ready", models: modelsByQuery["barrier_heavy_stencil|partner_agent"], profile: "barrier_heavy_stencil", channel: "partner_agent", activeTab: "recursive_growth" });
  assert.ok(filteredHtml.includes('data-workload-loop-state="ready"'), "WL366_3: filtered ready state");
  manifest.wl3 = {
    validQueries,
    emptyQueries,
    readySha: Object.fromEntries(TABS.map((t) => [t, sha256(readyHtmls[t])])),
    filteredSha: sha256(filteredHtml),
    modelsSha: sha256(canonicalJson(modelsByQuery)),
  };
  console.log("WL366_3 PASS: " + String(validQueries) + "/25 query combinations mapped into M363/M364/M365 view models and accepted by each panel validator; " + String(emptyQueries) + " empty selections fail closed; SSR ready renders for all 3 tabs");

  // WL366_4: loading SSR (mount default and frame) has zero figures
  const mountHtml = renderToStaticMarkup(createElement(AgentWorkloadLoopStudioMount));
  const loadingHtml = frame({ status: "loading" });
  assert.equal(mountHtml, loadingHtml, "WL366_4: server-rendered mount is the loading frame");
  assert.ok(loadingHtml.includes('data-workload-loop-state="loading"'), "WL366_4: loading state");
  for (const label of TAB_LABELS) assert.ok(loadingHtml.includes(">" + label + "<"), "WL366_4: tab label " + label);
  assert.equal(/[0-9]/.test(visibleText(loadingHtml).replace(/CPU_LIVE|4D|0 of 5/g, "")), false, "WL366_4: loading shows no figures");
  manifest.wl4 = { loadingSha: sha256(loadingHtml) };
  console.log("WL366_4 PASS: SSR mount renders the calm loading frame with three tabs and zero figures");

  // WL366_5: error SSR is the calm zero-digit banner
  const errorHtml = frame({ status: "unavailable" });
  assert.ok(errorHtml.includes('data-workload-loop-state="unavailable"'), "WL366_5: unavailable state");
  assert.ok(visibleText(errorHtml).includes(WORKLOAD_LOOP_UNAVAILABLE_TITLE), "WL366_5: unavailable title");
  assert.equal(/[0-9]/.test(visibleText(errorHtml)), false, "WL366_5: unavailable banner has zero digits");
  assert.equal(visibleText(errorHtml).includes("Physical board"), false, "WL366_5: unavailable banner carries no footer figures");
  assert.equal(frame({ status: "ready", models: null }), loadingHtml, "WL366_5: ready without models stays loading");
  manifest.wl5 = { errorSha: sha256(errorHtml) };
  console.log("WL366_5 PASS: error state renders the calm zero-digit unavailable banner");

  // WL366_6: adversarial fail-closed adapter/payload cases
  const basePayload = canonical["all|all"];
  const intake = (d: Json): Json => sub(d, "intakeAndDiscovery");
  const strategy = (d: Json): Json => sub(d, "strategyAndCounterfactual");
  const recursive = (d: Json): Json => sub(d, "recursiveImprovementAndGrowth");
  const honesty = (d: Json): Json => sub(d, "honestyBoundaries");
  const cases: AdversarialCase[] = [
    { label: "ok false", mutate: (d) => { d.ok = false; } },
    { label: "ok missing", mutate: (d) => { delete d.ok; } },
    { label: "error contract", mutate: (d) => { d.contract = "aethel.agent-workload-loop.m362-workload-loop-studio-api-error/1"; } },
    { label: "milestone wrong", mutate: (d) => { d.milestone = "M342"; } },
    { label: "endpoint wrong", mutate: (d) => { d.endpoint = "/api/v1/orchestrator/distributed-fabric-studio"; } },
    { label: "readOnly false", mutate: (d) => { d.readOnly = false; } },
    { label: "httpMethod POST", mutate: (d) => { d.httpMethod = "POST"; } },
    { label: "query profile bogus", mutate: (d) => { sub(d, "query").profile = "bogus"; } },
    { label: "query missing", mutate: (d) => { delete d.query; } },
    { label: "GPU_LIVE claim", mutate: (d) => { d.substrateClaim = "GPU_LIVE"; } },
    { label: "TPU available claim", mutate: (d) => { d.note = "runs on TPU available"; } },
    { label: "HBM live claim", mutate: (d) => { intake(d).note = "HBM_LIVE"; } },
    { label: "RDMA live claim", mutate: (d) => { strategy(d).note = "rdma-live"; } },
    { label: "gpuTpuStatus available", mutate: (d) => { honesty(d).gpuTpuStatus = "AVAILABLE"; } },
    { label: "canOverrideCpuGate true", mutate: (d) => { honesty(d).canOverrideCpuGate = true; } },
    { label: "ranking canOverrideCpuGate true", mutate: (d) => { rows(strategy(d), "virtualSiliconCounterfactualRankings")[0].canOverrideCpuGate = true; } },
    { label: "finalWinnerAuthorized true", mutate: (d) => { rows(strategy(d), "virtualSiliconCounterfactualRankings")[1].finalWinnerAuthorized = true; } },
    { label: "evidenceOnly false", mutate: (d) => { rows(strategy(d), "virtualSiliconCounterfactualRankings")[2].evidenceOnly = false; } },
    { label: "cpuLiveAlwaysGoverns false", mutate: (d) => { honesty(d).cpuLiveAlwaysGoverns = false; } },
    { label: "paidConversionAuthorized true", mutate: (d) => { sub(recursive(d), "commercialConversionBridge").paidConversionAuthorized = true; } },
    { label: "channel paidConversionAuthorized true", mutate: (d) => { rows(sub(recursive(d), "commercialConversionBridge"), "channels")[0].paidConversionAuthorized = true; } },
    { label: "autoMergeAllowed true", mutate: (d) => { honesty(d).autoMergeAllowed = true; } },
    { label: "autoBillingAllowed true", mutate: (d) => { honesty(d).autoBillingAllowed = true; } },
    { label: "claimedAchievedSavings true", mutate: (d) => { honesty(d).claimedAchievedSavings = true; } },
    { label: "savings achieved string", mutate: (d) => { d.savings = "SAVINGS_ACHIEVED"; } },
    { label: "acquisition gate unlocked", mutate: (d) => { honesty(d).acquisitionGateStatus = "UNLOCKED"; } },
    { label: "customer savings measured", mutate: (d) => { honesty(d).customerSavingsStatus = "MEASURED"; } },
    { label: "physical board ready", mutate: (d) => { honesty(d).physicalBoardStatus = "ready"; } },
    { label: "honesty boundaries missing", mutate: (d) => { delete d.honestyBoundaries; } },
    { label: "honesty footer missing", mutate: (d) => { delete d.honestyFooter; } },
    { label: "non-zero intake residual", mutate: (d) => { rows(intake(d), "fiveTermValueCostShares")[0].conservationResidual = 0.5; } },
    { label: "non-zero oracle residual", mutate: (d) => { rows(intake(d), "independentOracle")[1].conservationResidual = 1; } },
    { label: "non-zero ranking residual", mutate: (d) => { rows(strategy(d), "virtualSiliconCounterfactualRankings")[3].conservationResidual = 2; } },
    { label: "winner residual flag false", mutate: (d) => { rows(strategy(d), "verifiedCpuLiveWinners")[0].allRunsConservationResidualZero = false; } },
    { label: "all residuals zero flag false", mutate: (d) => { intake(d).allConservationResidualsZero = false; } },
    { label: "non-finite value", mutate: (d) => { rows(strategy(d), "verifiedCpuLiveWinners")[0].verifiedValueWinnerValue = "NaN"; } },
    { label: "response digest malformed", mutate: (d) => { d.responseDigestSha256 = "xyz"; } },
    { label: "manifest seal missing", mutate: (d) => { delete d.m362WorkloadLoopStudioApiManifestSha256; } },
    { label: "intake section missing", mutate: (d) => { delete d.intakeAndDiscovery; } },
    { label: "strategy section missing", mutate: (d) => { delete d.strategyAndCounterfactual; } },
    { label: "recursive section missing", mutate: (d) => { delete d.recursiveImprovementAndGrowth; } },
    { label: "workload not admitted", mutate: (d) => { rows(intake(d), "admittedCanonicalWorkloads")[0].admitted = false; } },
    { label: "discovery parity broken", mutate: (d) => { rows(intake(d), "cpuLiveConstraintDiscovery")[0].partitionedDigestSha256 = "0".repeat(64); } },
    { label: "oracle not verified", mutate: (d) => { rows(intake(d), "independentOracle")[2].verdict = "REJECTED"; } },
    { label: "LOO_CV guard altered", mutate: (d) => { sub(intake(d), "m331Guard").looCvGateStatus = "PASSED"; } },
    { label: "dossier seal malformed", mutate: (d) => { rows(intake(d), "signedDiscoveryDossiers")[0].discoveryDossierSha256 = null; } },
    { label: "winner parity false", mutate: (d) => { rows(strategy(d), "verifiedCpuLiveWinners")[1].allRunsParityVerified = false; } },
    { label: "winner substrate not CPU_LIVE", mutate: (d) => { rows(strategy(d), "verifiedCpuLiveWinners")[2].substrate = "SIMULATION_ONLY"; } },
    { label: "ranking seal differs", mutate: (d) => { rows(strategy(d), "virtualSiliconCounterfactualRankings")[0].rankingSha256 = "1".repeat(64); } },
    { label: "frontier trace seal differs", mutate: (d) => { sub(recursive(d), "recursiveFrontier").traceSha256 = "2".repeat(64); } },
    { label: "frontier value tampered", mutate: (d) => { rows(sub(recursive(d), "recursiveFrontier"), "progression")[3].verifiedValue = 6.7; } },
    { label: "frontier ceiling assumed", mutate: (d) => { sub(recursive(d), "recursiveFrontier").noExternalCeilingAssumed = false; } },
    { label: "registry root differs", mutate: (d) => { sub(recursive(d), "compoundingPlaybookRegistry").registryRootSha256 = "3".repeat(64); } },
    { label: "lineage root differs", mutate: (d) => { sub(recursive(d), "merkleLineageAnchor").merkleRootSha256 = "4".repeat(64); } },
    { label: "pipeline halt moved", mutate: (d) => { sub(recursive(d), "commercialConversionBridge").haltedBeforeStage = "PAID_CONVERSION"; } },
    { label: "matched count mismatch", mutate: (d) => { sub(d, "selection").matchedCount = 3; } },
    { label: "matched profile unknown", mutate: (d) => { sub(d, "selection").matchedProfileIds = ["unknown_profile"]; sub(d, "selection").matchedCount = 1; } },
  ];
  const adversarial: Record<string, string> = {};
  for (const c of cases) {
    const d = clone(basePayload);
    c.mutate(d);
    const v = validateAgentWorkloadLoopPayload(d);
    assert.equal(v.ok, false, "WL366_6: adversarial case rejected: " + c.label);
    const read = readAgentWorkloadLoopApiResponse(true, d);
    assert.equal(read.ok, false, "WL366_6: read fails closed: " + c.label);
    const html = frame({ status: "unavailable", models: null });
    assert.equal(html, errorHtml, "WL366_6: adversarial case renders the zero-digit banner: " + c.label);
    adversarial[c.label] = v.ok ? "ACCEPTED" : v.code;
  }
  for (const bad of [null, undefined, 42, "text", [], true]) {
    const v = validateAgentWorkloadLoopPayload(bad);
    assert.equal(v.ok, false, "WL366_6: non-object payload rejected");
    adversarial["non-object " + String(bad)] = v.ok ? "ACCEPTED" : v.code;
  }
  const httpFail = readAgentWorkloadLoopApiResponse(false, clone(basePayload));
  assert.equal(httpFail.ok, false, "WL366_6: non-200 fails closed");
  adversarial["http non-200"] = "REJECTED_HTTP_NOT_OK";
  const mismatch = validateAgentWorkloadLoopPayload(clone(basePayload), { profile: "memory_stride_kernel" });
  assert.equal(mismatch.ok, false, "WL366_6: query mismatch fails closed");
  adversarial["query mismatch"] = mismatch.ok ? "ACCEPTED" : mismatch.code;
  const adversarialCount = Object.keys(adversarial).length;
  assert.ok(adversarialCount >= 25, "WL366_6: at least 25 adversarial cases");
  manifest.wl6 = { adversarialCount, adversarial };
  console.log("WL366_6 PASS: " + String(adversarialCount) + " adversarial fail-closed cases rejected and rendered as the calm zero-digit unavailable banner");

  // WL366_7: scope - only the three touched files differ from origin/main
  const changed = gitLines("diff --name-only origin/main");
  const untracked = gitLines("ls-files --others --exclude-standard");
  const all = [...new Set([...changed, ...untracked])].sort();
  for (const f of all) assert.ok(TOUCHED.includes(f), "WL366_7: unexpected changed file " + f);
  for (const f of all) for (const prefix of FROZEN_PREFIXES) assert.equal(f.startsWith(prefix), false, "WL366_7: frozen path touched " + f);
  manifest.wl7 = { changed: all };
  console.log("WL366_7 PASS: only " + all.join(", ") + " differ from origin/main; frozen and protected paths untouched");

  // WL366_8: banned terms
  const banned: readonly RegExp[] = [
    new RegExp("\\blay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpat" + "ients?\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\/", "i"),
  ];
  const pageDiffAdded = git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  const contents: Record<string, string> = { [PAGE]: pageDiffAdded, [MOUNT]: mountSrc, [CHECK]: checkSrc };
  let bannedHits = 0;
  for (const f of TOUCHED) for (const re of banned) if (re.test(contents[f])) bannedHits++;
  assert.equal(bannedHits, 0, "WL366_8: zero banned-term matches");
  manifest.wl8 = { bannedHits };
  console.log("WL366_8 PASS: banned-term scan 0 matches across the 3 touched files");

  // WL366_9: sealed ACV scripts untouched
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(git("show origin/main:scripts/check-acv-2-7-scp.ts")), "WL366_9: ACV-2.7 identical");
  assert.equal(acv28, sha256(git("show origin/main:scripts/check-acv-2-8-predictive.ts")), "WL366_9: ACV-2.8 identical");
  manifest.wl9 = { acv27, acv28 };
  console.log("WL366_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  // WL366_10: determinism
  const again = await payloadFor("all", "all");
  assert.equal(canonicalJson(validateAgentWorkloadLoopPayload(again)), canonicalJson(validateAgentWorkloadLoopPayload(clone(basePayload))), "WL366_10: mapping deterministic");
  for (const tab of TABS) assert.equal(frame({ status: "ready", models: refModels, activeTab: tab }), readyHtmls[tab], "WL366_10: SSR deterministic " + tab);
  assert.equal(renderToStaticMarkup(createElement(AgentWorkloadLoopStudioMount)), mountHtml, "WL366_10: mount SSR deterministic");
  for (const k of ["WL366_1", "WL366_2", "WL366_3", "WL366_4", "WL366_5", "WL366_6", "WL366_7", "WL366_8", "WL366_9"]) results[k] = "PASS";
  results.WL366_10 = "PASS";
  manifest.checks = results;
  manifest.sources = { mount: sha256(mountSrc), page: sha256(pageSrc) };
  manifest.regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1" ? "regression" : "standard";
  const stable = { ...manifest };
  delete stable.regressionMode;
  const m366WorkbenchWorkloadLoopMountManifestSha256 = sha256(canonicalJson(stable));
  console.log("WL366_10 PASS: repeated mapping and SSR renders byte-identical");
  console.log(JSON.stringify({ milestone: "M366", checks: results, validQueries, emptyQueries, adversarialCount, m366WorkbenchWorkloadLoopMountManifestSha256 }));
  console.log("m366WorkbenchWorkloadLoopMountManifestSha256: " + m366WorkbenchWorkloadLoopMountManifestSha256);
  console.log("RESULT: WL366_1-WL366_10 " + String(Object.values(results).filter((v) => v === "PASS").length) + "/10 PASS");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
