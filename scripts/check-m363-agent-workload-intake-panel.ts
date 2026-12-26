/**
 * M363 verification suite (WL363_1-WL363_10): Agent Workload Intake & Constraint Discovery Panel.
 * PR 16 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop sequential additive rollout
 * (Pass 4: Premium /workbench UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AgentWorkloadIntakePanel, {
  AGENT_INTAKE_HONESTY_FOOTER,
  AgentWorkloadIntakePanel as NamedPanel,
  LOADING_TITLE,
  M363_CONTRACT,
  UNAVAILABLE_TITLE,
  validateAgentWorkloadIntakeViewModel,
  type AgentWorkloadIntakePanelProps,
} from "../src/components/agent-workload-loop/AgentWorkloadIntakePanel";
import { admitM348ReferenceBatch } from "../src/lib/agent-workload-loop/m348-agent-workload-intake";
import { buildM350ConstraintGraphManifest } from "../src/lib/agent-workload-loop/m350-constraint-graph-classifier";
import { buildM351VerificationOracleManifest } from "../src/lib/agent-workload-loop/m351-workload-verification-oracle";
import {
  buildM352IntakeDiscoveryGateManifest,
  evaluateM352ProductionZeroCustomerRunState,
} from "../src/lib/agent-workload-loop/m352-intake-discovery-gate";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/agent-workload-loop/AgentWorkloadIntakePanel.tsx";
const CHECK = "scripts/check-m363-agent-workload-intake-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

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

const HEX64 = /^[0-9a-f]{64}$/;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: AgentWorkloadIntakePanelProps): string {
  return renderToStaticMarkup(createElement(AgentWorkloadIntakePanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x2026;/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

type Json = Record<string, unknown>;

const CHANNEL_LABELS: Readonly<Record<string, string>> = {
  agent_api: "Agent API",
  agent_marketplace: "Marketplace",
  partner_agent: "Partner Agent",
  workspace_a_intake: "Workspace A",
};

interface LiveSources {
  readonly viewModel: Json;
  readonly upstream: Record<string, string>;
  readonly workloadIds: readonly string[];
  readonly productionDecision: string;
  readonly productionAcceptance: string;
}

async function buildLiveViewModel(): Promise<LiveSources> {
  const admissions = admitM348ReferenceBatch();
  const m350 = await buildM350ConstraintGraphManifest();
  const m351 = buildM351VerificationOracleManifest();
  const m352 = buildM352IntakeDiscoveryGateManifest();
  const prod = evaluateM352ProductionZeroCustomerRunState();

  const workloads: Json[] = [];
  for (const graph of m350.graphs) {
    const admission = admissions.find((a) => a.workloadId === graph.intakeWorkloadId);
    const oracle = m351.referenceVerifications.find((r) => r.workloadId === graph.intakeWorkloadId);
    const gate = m352.referenceEvaluations.find((r) => r.workloadId === graph.intakeWorkloadId);
    assert.ok(admission && oracle && gate, "live upstream record present for " + graph.intakeWorkloadId);
    workloads.push({
      profileId: graph.profileId,
      workloadId: graph.intakeWorkloadId,
      workloadKind: graph.workloadKind,
      acquisitionChannel: admission.acquisitionChannel,
      admitted: admission.admitted,
      receiptVerified: admission.receiptVerified,
      substrate: graph.substrate,
      cpuLiveVerified: oracle.verdict === "VERIFIED_USEFUL_COMPUTATION" && admission.receiptVerified,
      dominantBottleneck: graph.dominantBottleneck,
      secondaryBottleneck: graph.secondaryBottleneck,
      costShares: graph.nodes.map((n) => ({ termId: n.termId, costUnits: n.costUnits, costShare: n.costShare })),
      totalCostUnits: graph.totalCostUnits,
      conservationResidual: graph.conservationResidual,
      costShareSum: graph.shareSum,
      workerEnvelope: {
        minRecommendedWorkers: graph.workerEnvelope.minRecommendedWorkers,
        maxRecommendedWorkers: graph.workerEnvelope.maxRecommendedWorkers,
        warmPoolRequired: graph.workerEnvelope.warmPoolRequired,
      },
      looCvGateStatus: graph.m331.looCvGateStatus,
      oracleVerdict: oracle.verdict,
      oracleReplayDeterministic: oracle.replayDeterministic,
      discoveryGateDecision: gate.decision,
      discoveryDossierSha256: gate.discoveryDossierSha256,
      dossierSignatureRecomputes: gate.dossierSignatureRecomputes,
    });
  }
  const viewModel: Json = {
    contract: M363_CONTRACT,
    section: "intakeAndDiscovery",
    recordLabel: "EXAMPLE_REFERENCE_WORKLOADS",
    substrate: "CPU_LIVE",
    workloads,
    boundaries: {
      liveExecutionSubstrate: "CPU_LIVE",
      gpuTpuStatus: "NOT_AVAILABLE",
      hbmStatus: "NOT_AVAILABLE",
      rdmaStatus: "NOT_AVAILABLE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      virtualSiliconEvidenceOnly: true,
      canOverrideCpuGate: false,
      acquisitionGateStatus: "LOCKED_0_OF_5",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      claimedAchievedSavings: false,
      physicalBoardStatus: "needs real board",
    },
  };
  return {
    viewModel,
    upstream: {
      m350ConstraintGraphManifestSha256: m350.m350ConstraintGraphManifestSha256,
      m351VerificationOracleManifestSha256: m351.m351VerificationOracleManifestSha256,
      m352IntakeDiscoveryGateManifestSha256: m352.m352IntakeDiscoveryGateManifestSha256,
      m331LooCvGateStatus: m350.m331.looCvGateStatus,
    },
    workloadIds: workloads.map((w) => String(w.workloadId)),
    productionDecision: prod.gate.decision,
    productionAcceptance: prod.customerFacingAcceptanceStatus,
  };
}

function cloneVm(vm: Json): Json {
  return JSON.parse(JSON.stringify(vm)) as Json;
}

function wl(d: Json, i: number): Json {
  return (d.workloads as Json[])[i];
}

function shares(d: Json, i: number): Json[] {
  return wl(d, i).costShares as Json[];
}

function bounds(d: Json): Json {
  return d.boundaries as Json;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};
  const live = await buildLiveViewModel();
  const base = live.viewModel;
  const mutate = (fn: (d: Json) => void): Json => {
    const d = cloneVm(base);
    fn(d);
    return d;
  };

  // WL363_1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "WL363_1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "WL363_1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "WL363_1: the only import is from react");
  assert.equal(/node:/.test(src), false, "WL363_1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "WL363_1: zero relative (server/lib) imports");
  assert.equal(/from "@\//.test(src), false, "WL363_1: zero alias imports");
  assert.equal(AgentWorkloadIntakePanel, NamedPanel, "WL363_1: default and named export agree");
  assert.equal(/export function validateAgentWorkloadIntakeViewModel/.test(src), true, "WL363_1: validator exported");
  manifestParts.wl1 = { directive: lines[0], imports: importLines };
  console.log('WL363_1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // WL363_2: live view model validates and renders cleanly
  assert.equal(live.workloadIds.length, 4, "WL363_2: four live reference workloads");
  const valid = validateAgentWorkloadIntakeViewModel(cloneVm(base));
  assert.equal(valid.ok, true, "WL363_2: live view model validates: " + JSON.stringify(valid));
  const readyHtml = render({ viewModel: cloneVm(base) });
  const readyText = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m363-state="ready"'), "WL363_2: ready state");
  for (const term of ["Compute", "Memory", "Network", "Coordination", "Overhead"]) {
    assert.ok(readyText.includes(term), "WL363_2: renders cost term " + term);
  }
  for (const label of ["Agent API", "Marketplace", "Partner Agent", "Workspace A", "All channels"]) {
    assert.ok(readyText.includes(label), "WL363_2: renders selector label " + label);
  }
  for (const id of live.workloadIds) assert.ok(readyHtml.includes('data-m363-workload-option="' + id + '"'), "WL363_2: selector option " + id);
  assert.equal((readyHtml.match(/data-m363-workload-detail="/g) ?? []).length, 1, "WL363_2: exactly one workload shown at a time");
  assert.equal((readyHtml.match(/data-m363-card="/g) ?? []).length, 3, "WL363_2: exactly 3 summary cards");
  assert.equal((readyHtml.match(/data-m363-cost-term="/g) ?? []).length, 5, "WL363_2: 5 cost term cells");
  const first = wl(base, 0);
  assert.ok(readyHtml.includes('data-m363-selected="' + String(first.workloadId) + '"'), "WL363_2: first workload selected by default");
  assert.ok(readyText.includes("CPU_LIVE verified"), "WL363_2: CPU_LIVE verified badge");
  assert.ok(readyText.includes(String(first.dominantBottleneck)), "WL363_2: dominant bottleneck");
  assert.ok(readyText.includes(String(first.secondaryBottleneck)), "WL363_2: secondary bottleneck");
  assert.ok(readyText.includes("LOO_CV_CRITERIA_NOT_PASSED_BLOCKED"), "WL363_2: M331 guard");
  assert.ok(readyText.includes("VERIFIED_USEFUL_COMPUTATION"), "WL363_2: oracle verdict");
  assert.ok(readyText.includes(String(first.discoveryDossierSha256).slice(0, 12)), "WL363_2: dossier seal prefix");
  assert.ok(readyText.includes("Five cost shares conserved · residual 0"), "WL363_2: conservation residual 0");
  assert.equal(/savings achieved|achieved savings/i.test(readyText), false, "WL363_2: never claims achieved savings");
  const perWorkload: Record<string, string> = {};
  for (let i = 0; i < live.workloadIds.length; i += 1) {
    const id = live.workloadIds[i];
    const html = render({ viewModel: cloneVm(base), defaultWorkloadId: id });
    const text = visibleText(html);
    const w = wl(base, i);
    assert.ok(html.includes('data-m363-selected="' + id + '"'), "WL363_2: selects " + id);
    assert.equal((html.match(/data-m363-workload-detail="/g) ?? []).length, 1, "WL363_2: one detail for " + id);
    assert.ok(html.includes('data-m363-channel-badge="' + String(w.acquisitionChannel) + '"'), "WL363_2: channel badge for " + id);
    assert.ok(text.includes(CHANNEL_LABELS[String(w.acquisitionChannel)]), "WL363_2: channel label for " + id);
    assert.ok(text.includes(String(w.dominantBottleneck)), "WL363_2: dominant for " + id);
    assert.ok(text.includes(String(w.secondaryBottleneck)), "WL363_2: secondary for " + id);
    assert.ok(text.includes(String(w.discoveryDossierSha256).slice(0, 12)), "WL363_2: dossier for " + id);
    const env = w.workerEnvelope as Json;
    assert.ok(html.includes('data-m363-warm-pool="' + (env.warmPoolRequired === true ? "required" : "optional") + '"'), "WL363_2: warm pool for " + id);
    perWorkload[id] = sha256(html);
  }
  const channelHtml = render({ viewModel: cloneVm(base), defaultChannel: "partner_agent" });
  assert.ok(channelHtml.includes('data-m363-channel-filter="partner_agent"'), "WL363_2: channel filter applied");
  assert.equal((channelHtml.match(/data-m363-workload-option="/g) ?? []).length, 1, "WL363_2: channel filter narrows to one workload");
  assert.ok(channelHtml.includes('data-m363-selected="wl-partner-barrier-stencil-65536"'), "WL363_2: channel filter selects partner workload");
  manifestParts.wl2 = { readySha: sha256(readyHtml), perWorkload, channelSha: sha256(channelHtml), upstream: live.upstream, viewModelSha: sha256(canonicalJson(base)) };
  console.log("WL363_2 PASS: live M348/M350/M351/M352 view model (4 workloads) validates; SSR renders one workload at a time with channel badges, CPU_LIVE verified badge, bottlenecks, 5 cost shares, worker envelope, M331 guard, oracle verdict, dossier seal");

  // WL363_3: progressive disclosure collapsed by default
  assert.ok(readyHtml.includes('aria-expanded="false"'), "WL363_3: drawer collapsed by default");
  assert.equal(readyHtml.includes("data-m363-discovery-drawer"), false, "WL363_3: drawer content hidden by default");
  const expandedHtml = render({ viewModel: cloneVm(base), defaultDiscoveryExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "WL363_3: drawer opens on request");
  assert.ok(expandedHtml.includes("data-m363-discovery-drawer"), "WL363_3: drawer content rendered when open");
  assert.ok(visibleText(expandedHtml).includes(String(first.discoveryDossierSha256)), "WL363_3: full dossier seal in drawer");
  manifestParts.wl3 = { expandedSha: sha256(expandedHtml) };
  console.log("WL363_3 PASS: signed discovery record drawer collapsed by default, opens only on request, shows full dossier SHA-256");

  // WL363_4: >= 40 adversarial fail-closed cases
  const circular: Json = cloneVm(base);
  circular.self = circular;
  const throwing = {
    get contract(): string {
      throw new Error("hostile getter");
    },
  };
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "intake" },
    { label: "number", input: 7 },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "hostile getter", input: throwing },
    { label: "circular", input: circular },
    { label: "wrong contract", input: mutate((d) => { d.contract = "other/1"; }) },
    { label: "wrong section", input: mutate((d) => { d.section = "strategyAndCounterfactual"; }) },
    { label: "unknown record label", input: mutate((d) => { d.recordLabel = "CUSTOMER"; }) },
    { label: "substrate SIMULATION_ONLY", input: mutate((d) => { d.substrate = "SIMULATION_ONLY"; }) },
    { label: "substrate GPU_LIVE", input: mutate((d) => { d.substrate = "GPU_LIVE"; }) },
    { label: "workload substrate TPU_LIVE", input: mutate((d) => { wl(d, 1).substrate = "TPU_LIVE"; }) },
    { label: "nested HBM_LIVE", input: mutate((d) => { d.notes = [{ hw: "hbm_live" }]; }) },
    { label: "nested RDMA_LIVE", input: mutate((d) => { wl(d, 2).transport = "RDMA_LIVE"; }) },
    { label: "GPU available claim", input: mutate((d) => { bounds(d).gpuTpuStatus = "AVAILABLE"; }) },
    { label: "HBM available claim", input: mutate((d) => { bounds(d).hbmStatus = "AVAILABLE"; }) },
    { label: "RDMA available claim", input: mutate((d) => { bounds(d).rdmaStatus = "AVAILABLE"; }) },
    { label: "Virtual Silicon live claim", input: mutate((d) => { bounds(d).virtualSiliconStatus = "LIVE"; }) },
    { label: "canOverrideCpuGate true", input: mutate((d) => { bounds(d).canOverrideCpuGate = true; }) },
    { label: "nested canOverrideCpuGate true", input: mutate((d) => { wl(d, 0).ranking = { canOverrideCpuGate: true }; }) },
    { label: "canOverrideCpuGate missing", input: mutate((d) => { delete bounds(d).canOverrideCpuGate; }) },
    { label: "virtualSiliconEvidenceOnly false", input: mutate((d) => { bounds(d).virtualSiliconEvidenceOnly = false; }) },
    { label: "boundaries missing", input: mutate((d) => { delete d.boundaries; }) },
    { label: "live substrate altered", input: mutate((d) => { bounds(d).liveExecutionSubstrate = "GPU_LIVE"; }) },
    { label: "acquisition gate unlocked", input: mutate((d) => { bounds(d).acquisitionGateStatus = "UNLOCKED"; }) },
    { label: "physical board altered", input: mutate((d) => { bounds(d).physicalBoardStatus = "established"; }) },
    { label: "workloads missing", input: mutate((d) => { delete d.workloads; }) },
    { label: "workloads empty", input: mutate((d) => { d.workloads = []; }) },
    { label: "workload not object", input: mutate((d) => { (d.workloads as unknown[])[0] = "wl"; }) },
    { label: "duplicate workload id", input: mutate((d) => { wl(d, 1).workloadId = wl(d, 0).workloadId; }) },
    { label: "missing workload id", input: mutate((d) => { delete wl(d, 0).workloadId; }) },
    { label: "not admitted", input: mutate((d) => { wl(d, 0).admitted = false; }) },
    { label: "receipt unverified", input: mutate((d) => { wl(d, 3).receiptVerified = false; }) },
    { label: "CPU_LIVE verified false", input: mutate((d) => { wl(d, 2).cpuLiveVerified = false; }) },
    { label: "unknown channel", input: mutate((d) => { wl(d, 0).acquisitionChannel = "email"; }) },
    { label: "unknown dominant bottleneck", input: mutate((d) => { wl(d, 0).dominantBottleneck = "GPU_BOUND"; }) },
    { label: "dominant bottleneck mismatches share", input: mutate((d) => { wl(d, 0).dominantBottleneck = "MEMORY_STRIDE_BOUND"; wl(d, 0).secondaryBottleneck = "COMPUTE_BOUND"; }) },
    { label: "secondary repeats dominant", input: mutate((d) => { wl(d, 1).secondaryBottleneck = wl(d, 1).dominantBottleneck; }) },
    { label: "missing secondary bottleneck", input: mutate((d) => { delete wl(d, 2).secondaryBottleneck; }) },
    { label: "cost shares missing", input: mutate((d) => { delete wl(d, 0).costShares; }) },
    { label: "four cost shares", input: mutate((d) => { shares(d, 0).pop(); }) },
    { label: "duplicate cost term", input: mutate((d) => { shares(d, 0)[1].termId = "compute"; }) },
    { label: "unknown cost term", input: mutate((d) => { shares(d, 0)[2].termId = "gpu"; }) },
    { label: "non-zero conservation residual", input: mutate((d) => { wl(d, 0).conservationResidual = 1e-6; }) },
    { label: "negative conservation residual", input: mutate((d) => { wl(d, 1).conservationResidual = -1; }) },
    { label: "cost units not conserved", input: mutate((d) => { shares(d, 0)[0].costUnits = 6500; }) },
    { label: "share disagrees with units", input: mutate((d) => { shares(d, 2)[3].costShare = 0.5; shares(d, 2)[0].costShare = 0.14; }) },
    { label: "share sum not one", input: mutate((d) => { wl(d, 0).costShareSum = 0.9; }) },
    { label: "shares sum broken", input: mutate((d) => { shares(d, 3)[4].costShare = 0.2; shares(d, 3)[4].costUnits = 2000; }) },
    { label: "NaN cost share", input: mutate((d) => { shares(d, 0)[1].costShare = Number.NaN; }) },
    { label: "Infinity cost units", input: mutate((d) => { shares(d, 1)[2].costUnits = Number.POSITIVE_INFINITY; }) },
    { label: "negative cost units", input: mutate((d) => { shares(d, 2)[0].costUnits = -1200; }) },
    { label: "total cost NaN", input: mutate((d) => { wl(d, 0).totalCostUnits = Number.NaN; }) },
    { label: "total cost zero", input: mutate((d) => { wl(d, 0).totalCostUnits = 0; }) },
    { label: "string cost share", input: mutate((d) => { shares(d, 0)[0].costShare = "0.64"; }) },
    { label: "worker envelope missing", input: mutate((d) => { delete wl(d, 0).workerEnvelope; }) },
    { label: "worker min zero", input: mutate((d) => { (wl(d, 0).workerEnvelope as Json).minRecommendedWorkers = 0; }) },
    { label: "worker max below min", input: mutate((d) => { (wl(d, 1).workerEnvelope as Json).maxRecommendedWorkers = 0.5; }) },
    { label: "worker max Infinity", input: mutate((d) => { (wl(d, 2).workerEnvelope as Json).maxRecommendedWorkers = Number.POSITIVE_INFINITY; }) },
    { label: "warm pool flag missing", input: mutate((d) => { delete (wl(d, 3).workerEnvelope as Json).warmPoolRequired; }) },
    { label: "looCvGateStatus PASSED", input: mutate((d) => { wl(d, 0).looCvGateStatus = "PASSED"; }) },
    { label: "looCvGateStatus missing", input: mutate((d) => { delete wl(d, 2).looCvGateStatus; }) },
    { label: "oracle unverified", input: mutate((d) => { wl(d, 0).oracleVerdict = "UNVERIFIED"; }) },
    { label: "oracle replay not deterministic", input: mutate((d) => { wl(d, 1).oracleReplayDeterministic = false; }) },
    { label: "discovery gate blocked", input: mutate((d) => { wl(d, 0).discoveryGateDecision = "BLOCKED_FAIL_CLOSED"; }) },
    { label: "missing dossier seal", input: mutate((d) => { delete wl(d, 0).discoveryDossierSha256; }) },
    { label: "null dossier seal", input: mutate((d) => { wl(d, 1).discoveryDossierSha256 = null; }) },
    { label: "malformed dossier seal", input: mutate((d) => { wl(d, 2).discoveryDossierSha256 = "abc123"; }) },
    { label: "dossier signature mismatch", input: mutate((d) => { wl(d, 3).dossierSignatureRecomputes = false; }) },
    { label: "achieved savings claimed", input: mutate((d) => { bounds(d).claimedAchievedSavings = true; }) },
    { label: "nested achieved savings claim", input: mutate((d) => { wl(d, 0).claimedCustomerSavings = true; }) },
    { label: "savings status measured", input: mutate((d) => { bounds(d).customerSavingsStatus = "MEASURED_CUSTOMER_RUN"; }) },
    { label: "savings achieved string", input: mutate((d) => { d.savingsNote = "SAVINGS_ACHIEVED"; }) },
    { label: "negative nested number", input: mutate((d) => { wl(d, 0).extra = { delta: -3 }; }) },
    { label: "NaN nested number", input: mutate((d) => { d.extra = [Number.NaN]; }) },
  ];
  assert.ok(cases.length >= 40, "WL363_4: at least 40 adversarial cases");
  const codes: Record<string, string> = {};
  let rejectedRendered = 0;
  for (const c of cases) {
    const res = validateAgentWorkloadIntakeViewModel(c.input);
    assert.equal(res.ok, false, "WL363_4: rejected " + c.label);
    if (!res.ok) codes[c.label] = res.code;
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m363-state="unavailable"'), "WL363_4: panel fails closed for " + c.label);
    rejectedRendered += 1;
  }
  // Positive control: admitted-workload label variant still validates.
  const admittedLabel = mutate((d) => { d.recordLabel = "CPU_LIVE_ADMITTED_WORKLOADS"; });
  assert.equal(validateAgentWorkloadIntakeViewModel(admittedLabel).ok, true, "WL363_4: admitted-workload label accepted");
  manifestParts.wl4 = { caseCount: cases.length, rejectedRendered, codes };
  console.log("WL363_4 PASS: " + cases.length + " adversarial fail-closed view models rejected (" + new Set(Object.values(codes)).size + " distinct rejection codes) and each rendered the unavailable state");

  // WL363_5: calm error banner with zero leaked numbers for every rejected case, loading, and error state
  const bannerShas = new Set<string>();
  const loadingShas = new Set<string>();
  const inspectBanner = (html: string, label: string, title: string): void => {
    const text = visibleText(html);
    assert.ok(text.includes(title), "WL363_5: banner title for " + label);
    assert.equal(/\d/.test(text), false, "WL363_5: zero digits in visible banner text for " + label + ": " + text);
    const outsideClasses = html
      .replace(/class="[^"]*"/g, "")
      .replace(/style="[^"]*"/g, "")
      .replace(/data-m363-[a-z-]*/g, "");
    assert.equal(/\d/.test(outsideClasses), false, "WL363_5: zero digits in banner markup outside styling for " + label);
    assert.equal(html.includes("data-m363-card"), false, "WL363_5: no summary cards for " + label);
    assert.equal(html.includes("data-m363-cost-term"), false, "WL363_5: no cost terms for " + label);
    assert.equal(html.includes("data-m363-workload-detail"), false, "WL363_5: no workload detail for " + label);
    assert.equal(html.includes("data-m363-honesty-footer"), false, "WL363_5: no footer figures for " + label);
    assert.equal(/stack|Error:|REJECTED_|NaN|Infinity/.test(html), false, "WL363_5: no stack traces or rejection codes for " + label);
  };
  for (const c of cases) {
    const html = render({ viewModel: c.input });
    inspectBanner(html, c.label, UNAVAILABLE_TITLE);
    bannerShas.add(sha256(html));
  }
  const errorStateHtml = render({ viewModel: cloneVm(base), error: true });
  inspectBanner(errorStateHtml, "error state", UNAVAILABLE_TITLE);
  bannerShas.add(sha256(errorStateHtml));
  assert.equal(bannerShas.size, 1, "WL363_5: identical calm banner for every invalid input and error state");
  for (const c of [{ label: "loading valid", input: cloneVm(base) }, { label: "loading invalid", input: null }, { label: "loading with error", input: undefined }]) {
    const html = render({ viewModel: c.input, loading: true, error: c.label === "loading with error" });
    inspectBanner(html, c.label, LOADING_TITLE);
    assert.ok(html.includes('data-m363-state="loading"'), "WL363_5: loading state for " + c.label);
    loadingShas.add(sha256(html));
  }
  assert.equal(loadingShas.size, 1, "WL363_5: identical calm loading card");
  manifestParts.wl5 = { bannerSha: [...bannerShas][0], loadingSha: [...loadingShas][0], invalidInputs: cases.length };
  console.log("WL363_5 PASS: all " + cases.length + " rejected inputs plus error state render one identical calm unavailable card, and loading renders one calm card, with zero digits, zero metrics, zero stack traces");

  // WL363_6: honesty footer and boundaries
  assert.equal(
    AGENT_INTAKE_HONESTY_FOOTER,
    "CPU_LIVE sole live substrate · Virtual Silicon SIMULATION_ONLY · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board: needs real board",
  );
  assert.ok(readyText.includes(AGENT_INTAKE_HONESTY_FOOTER), "WL363_6: honesty footer rendered inside panel");
  const expandedText = visibleText(expandedHtml);
  for (const phrase of ["CPU_LIVE", "SIMULATION_ONLY", "cannot override CPU gate", "UNMEASURED_UNTIL_CUSTOMER_RUN", "LOCKED (0 of 5)", "Physical board: needs real board", "GPU/TPU NOT_AVAILABLE"]) {
    assert.ok(expandedText.includes(phrase), "WL363_6: drawer shows " + phrase);
  }
  assert.equal(live.upstream.m331LooCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "WL363_6: live M331 guard blocked");
  assert.equal(live.productionDecision, "BLOCKED_FAIL_CLOSED", "WL363_6: production zero-customer-run state blocked");
  assert.equal(live.productionAcceptance, "BLOCKED_FAIL_CLOSED", "WL363_6: production acceptance blocked");
  manifestParts.wl6 = { footer: AGENT_INTAKE_HONESTY_FOOTER, productionDecision: live.productionDecision, productionAcceptance: live.productionAcceptance };
  console.log("WL363_6 PASS: honesty footer exact; drawer carries CPU_LIVE, SIMULATION_ONLY, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board; live production state BLOCKED_FAIL_CLOSED");

  // WL363_7: conservation of live cost shares
  const conservation: Record<string, unknown> = {};
  for (let i = 0; i < live.workloadIds.length; i += 1) {
    const w = wl(base, i);
    const s = shares(base, i);
    const unitSum = s.reduce((acc, x) => acc + Number(x.costUnits), 0);
    const shareSum = s.reduce((acc, x) => acc + Number(x.costShare), 0);
    assert.equal(w.conservationResidual, 0, "WL363_7: residual zero for " + live.workloadIds[i]);
    assert.equal(unitSum, w.totalCostUnits, "WL363_7: units conserved for " + live.workloadIds[i]);
    assert.ok(Math.abs(shareSum - 1) <= 1e-9, "WL363_7: shares sum to 1 for " + live.workloadIds[i]);
    assert.equal(w.costShareSum, 1, "WL363_7: declared share sum 1");
    conservation[live.workloadIds[i]] = { unitSum, shareSum, residual: w.conservationResidual };
  }
  manifestParts.wl7 = conservation;
  console.log("WL363_7 PASS: 4/4 live workloads conserve five cost terms (residual 0) with cost shares summing to 1.0");

  // WL363_8: banned terms, escape types, protected paths, scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "WL363_8: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL363_8: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WL363_8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "WL363_8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "WL363_8: expected new file missing " + f);
  }
  manifestParts.wl8 = { files: NEW_FILES };
  console.log(
    "WL363_8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M363 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL363_9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "WL363_9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "WL363_9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, acv28Main, "WL363_9: ACV-2.8 byte-identical to origin/main");
  manifestParts.wl9 = { acv27, acv28 };
  console.log("WL363_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // WL363_10: determinism and manifest digest
  assert.equal(render({ viewModel: cloneVm(base) }), readyHtml, "WL363_10: SSR deterministic");
  assert.equal(render({ viewModel: cloneVm(base), defaultDiscoveryExpanded: true }), expandedHtml, "WL363_10: expanded SSR deterministic");
  const liveAgain = await buildLiveViewModel();
  assert.equal(canonicalJson(liveAgain.viewModel), canonicalJson(base), "WL363_10: live view model deterministic");
  assert.equal(
    canonicalJson(validateAgentWorkloadIntakeViewModel(cloneVm(base))),
    canonicalJson(validateAgentWorkloadIntakeViewModel(cloneVm(base))),
    "WL363_10: validation deterministic",
  );
  const m363AgentWorkloadIntakeUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m363AgentWorkloadIntakeUiManifestSha256, HEX64);
  console.log("WL363_10 PASS: repeated validation, live view-model build, and SSR renders byte-identical");
  console.log(
    JSON.stringify({
      milestone: "M363",
      contract: M363_CONTRACT,
      liveWorkloadCount: live.workloadIds.length,
      adversarialCaseCount: cases.length,
      adversarialRejectedCount: rejectedRendered,
      distinctRejectionCodes: new Set(Object.values(codes)).size,
      upstream: live.upstream,
      m363AgentWorkloadIntakeUiManifestSha256,
      result: "WL363_1-WL363_10 10/10 PASS",
    }),
  );
  console.log("m363AgentWorkloadIntakeUiManifestSha256: " + m363AgentWorkloadIntakeUiManifestSha256);
  console.log("RESULT: WL363_1-WL363_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
