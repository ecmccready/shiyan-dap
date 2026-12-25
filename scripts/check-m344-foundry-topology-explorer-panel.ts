/**
 * M344 verification suite (TE1-TE10): Foundry Topology Explorer Panel.
 * PR 17 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout
 * (Pass 4: Premium Product UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FoundryTopologyExplorerPanel, {
  FOUNDRY_CONTAINMENT_LINE,
  FOUNDRY_DRAWER_LABEL,
  FOUNDRY_SIMULATION_PILL,
  FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL,
  FOUNDRY_UNAVAILABLE_TITLE,
  FoundryTopologyExplorerPanel as NamedPanel,
  validateFoundryTopologyExplorerViewData,
  type FoundryTopologyExplorerPanelProps,
} from "../src/components/distributed-fabric/FoundryTopologyExplorerPanel";
import { buildFoundryTopologyCatalog } from "../src/lib/distributed-fabric/m333-foundry-topology-catalog";
import { buildCollectiveSimCells } from "../src/lib/distributed-fabric/m334-collective-congestion-sim";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/distributed-fabric/FoundryTopologyExplorerPanel.tsx";
const CHECK = "scripts/check-m344-foundry-topology-explorer-panel.ts";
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
const TOPOLOGY_LABELS = ["Ring", "2D Torus", "3D Mesh", "Fat-Tree", "Dragonfly"];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: FoundryTopologyExplorerPanelProps): string {
  return renderToStaticMarkup(createElement(FoundryTopologyExplorerPanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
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

function cloneCanonical(): Json {
  return JSON.parse(JSON.stringify(FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL)) as Json;
}

function mutate(fn: (d: Json) => void): Json {
  const d = cloneCanonical();
  fn(d);
  return d;
}

function tiers(d: Json): Json[] {
  return d.tiers as Json[];
}

function tier(d: Json, index: number): Json {
  return tiers(d)[index];
}

function rows(d: Json, tierIndex: number): Json[] {
  return tier(d, tierIndex).topologies as Json[];
}

function rowAt(d: Json, tierIndex: number, rowIndex: number): Json {
  return rows(d, tierIndex)[rowIndex];
}

function costs(d: Json, tierIndex: number, rowIndex: number): Json {
  return rowAt(d, tierIndex, rowIndex).costs as Json;
}

function bounds(d: Json): Json {
  return d.boundaries as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};

  // TE1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "TE1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "TE1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "TE1: the only import is from react");
  assert.equal(/node:/.test(src), false, "TE1: zero node:* imports");
  assert.equal(/from "\.\.?\//.test(src), false, "TE1: zero relative (server/lib) imports");
  assert.equal(/from "@\//.test(src), false, "TE1: zero alias imports");
  assert.equal(FoundryTopologyExplorerPanel, NamedPanel, "TE1: default and named export agree");
  manifestParts.te1 = { directive: lines[0], imports: importLines };
  console.log('TE1 PASS: "use client" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports');

  // TE2: canonical data validates and SSR renders the explorer
  const valid = validateFoundryTopologyExplorerViewData(FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL);
  assert.equal(valid.ok, true, "TE2: canonical Foundry view data validates");
  const readyHtml = render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL });
  const readyText = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m344-state="ready"'), "TE2: ready state");
  assert.ok(readyHtml.includes('data-m344-tier="GLOBAL"'), "TE2: default scale tier is GLOBAL");
  assert.ok(readyText.includes("SIMULATION_ONLY"), "TE2: renders SIMULATION_ONLY");
  assert.ok(readyText.includes("Evidence Only"), "TE2: renders Evidence Only");
  assert.ok(readyText.includes(FOUNDRY_SIMULATION_PILL), "TE2: simulation pill");
  assert.ok(readyText.includes("cannot override"), "TE2: renders cannot override");
  assert.ok(readyText.includes(FOUNDRY_CONTAINMENT_LINE), "TE2: containment line");
  for (const label of TOPOLOGY_LABELS) assert.ok(readyText.includes(label), "TE2: renders topology " + label);
  assert.equal((readyHtml.match(/data-m344-topology-row="/g) ?? []).length, 5, "TE2: exactly 5 topology rows");
  assert.equal((readyHtml.match(/data-m344-scale-option="/g) ?? []).length, 3, "TE2: 3 scale options");
  assert.equal((readyHtml.match(/data-m344-network-bar/g) ?? []).length, 5, "TE2: 5 network share bars");
  for (const t of ["CELL", "CLUSTER", "GLOBAL"]) assert.ok(readyText.includes(t), "TE2: scale option " + t);
  assert.ok(readyText.includes("2.84"), "TE2: GLOBAL dragonfly simulated system value 2.84");
  assert.ok(readyText.includes("71.93 ms"), "TE2: GLOBAL ring simulated all_reduce 71.93 ms");
  assert.ok(readyText.includes("67.0%"), "TE2: GLOBAL ring network share 67.0%");
  const cellHtml = render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL, initialScaleTier: "CELL" });
  const clusterHtml = render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL, initialScaleTier: "CLUSTER" });
  assert.ok(cellHtml.includes('data-m344-tier="CELL"'), "TE2: CELL tier selectable");
  assert.ok(clusterHtml.includes('data-m344-tier="CLUSTER"'), "TE2: CLUSTER tier selectable");
  for (const html of [cellHtml, clusterHtml]) {
    assert.equal((html.match(/data-m344-topology-row="/g) ?? []).length, 5, "TE2: 5 rows at every tier");
  }
  assert.ok(visibleText(cellHtml).includes("3.38"), "TE2: CELL torus simulated system value 3.38");
  manifestParts.te2 = { readySha: sha256(readyHtml), cellSha: sha256(cellHtml), clusterSha: sha256(clusterHtml) };
  console.log("TE2 PASS: canonical 5x3 Foundry view data validates; SSR shows SIMULATION_ONLY, Evidence Only, cannot override, all 5 topologies, 3 scale tiers");

  // TE3: progressive disclosure collapsed by default
  assert.ok(readyHtml.includes('aria-expanded="false"'), "TE3: drawer toggle aria-expanded=false by default");
  assert.equal(readyHtml.includes('aria-expanded="true"'), false, "TE3: nothing expanded by default");
  assert.equal(readyHtml.includes("data-m344-falsification-drawer"), false, "TE3: drawer content not rendered by default");
  assert.ok(readyText.includes(FOUNDRY_DRAWER_LABEL), "TE3: drawer label visible");
  assert.equal(render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL, defaultDrawerOpen: false }), readyHtml, "TE3: explicit false stays collapsed");
  const expandedHtml = render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL, defaultDrawerOpen: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "TE3: drawer opens when requested");
  assert.ok(expandedHtml.includes("data-m344-falsification-drawer"), "TE3: drawer content rendered when open");
  manifestParts.te3 = { collapsed: true, expandedSha: sha256(expandedHtml) };
  console.log('TE3 PASS: falsification & honesty drawer collapsed by default (aria-expanded="false"), opens only on request');

  // TE4: fail-closed validator rejects 40+ invalid/adversarial inputs
  const circular: Json = cloneCanonical();
  circular.self = circular;
  const throwing = {
    get contract(): string {
      throw new Error("hostile getter");
    },
  };
  const cases: { label: string; input: unknown }[] = [
    { label: "undefined", input: undefined },
    { label: "null", input: null },
    { label: "string", input: "foundry" },
    { label: "number", input: 42 },
    { label: "boolean", input: true },
    { label: "array", input: [] },
    { label: "empty object", input: {} },
    { label: "hostile getter", input: throwing },
    { label: "circular", input: circular },
    { label: "wrong contract", input: mutate((d) => { d.contract = "other/1"; }) },
    { label: "missing contract", input: mutate((d) => { delete d.contract; }) },
    { label: "root provenance CPU_LIVE masquerade", input: mutate((d) => { d.provenance = "CPU_LIVE"; }) },
    { label: "root provenance missing", input: mutate((d) => { delete d.provenance; }) },
    { label: "tier provenance CPU_LIVE masquerade", input: mutate((d) => { tier(d, 2).provenance = "CPU_LIVE"; }) },
    { label: "row provenance CPU_LIVE masquerade", input: mutate((d) => { rowAt(d, 2, 4).provenance = "CPU_LIVE"; }) },
    { label: "row provenance HARDWARE", input: mutate((d) => { rowAt(d, 0, 0).provenance = "HARDWARE"; }) },
    { label: "root evidenceOnly false", input: mutate((d) => { d.evidenceOnly = false; }) },
    { label: "row evidenceOnly false", input: mutate((d) => { rowAt(d, 1, 2).evidenceOnly = false; }) },
    { label: "evidenceOnly missing", input: mutate((d) => { delete d.evidenceOnly; }) },
    { label: "root canOverrideCpuGate true", input: mutate((d) => { d.canOverrideCpuGate = true; }) },
    { label: "tier canOverrideCpuGate true", input: mutate((d) => { tier(d, 1).canOverrideCpuGate = true; }) },
    { label: "row canOverrideCpuGate true", input: mutate((d) => { rowAt(d, 2, 0).canOverrideCpuGate = true; }) },
    { label: "nested canOverrideCpuGate true", input: mutate((d) => { d.extra = { deep: [{ canOverrideCpuGate: true }] }; }) },
    { label: "canOverrideCpuGate missing", input: mutate((d) => { delete d.canOverrideCpuGate; }) },
    { label: "cpuLiveAlwaysGoverns false", input: mutate((d) => { d.cpuLiveAlwaysGoverns = false; }) },
    { label: "cpuLiveAlwaysGoverns missing", input: mutate((d) => { delete d.cpuLiveAlwaysGoverns; }) },
    { label: "boundaries cpuLiveAlwaysGoverns false", input: mutate((d) => { bounds(d).cpuLiveAlwaysGoverns = false; }) },
    { label: "GPU_LIVE substrate claim", input: mutate((d) => { d.substrate = "GPU_LIVE"; }) },
    { label: "RDMA_LIVE nested claim", input: mutate((d) => { d.transport = [{ kind: "rdma_live" }]; }) },
    { label: "TPU_LIVE claim", input: mutate((d) => { rowAt(d, 0, 1).accelerator = "TPU_LIVE"; }) },
    { label: "physical silicon live claim", input: mutate((d) => { d.silicon = "PHYSICAL_SILICON_LIVE"; }) },
    { label: "GPU available claim", input: mutate((d) => { bounds(d).gpuTpuStatus = "AVAILABLE"; }) },
    { label: "RDMA available claim", input: mutate((d) => { bounds(d).rdmaStatus = "AVAILABLE"; }) },
    { label: "HBM available claim", input: mutate((d) => { bounds(d).hbmStatus = "AVAILABLE"; }) },
    { label: "physical chip established claim", input: mutate((d) => { bounds(d).physicalChipStatus = "ESTABLISHED"; }) },
    { label: "physical board altered", input: mutate((d) => { bounds(d).physicalBoardStatus = "established"; }) },
    { label: "boundaries missing", input: mutate((d) => { delete d.boundaries; }) },
    { label: "tiers missing", input: mutate((d) => { delete d.tiers; }) },
    { label: "tiers not array", input: mutate((d) => { d.tiers = {}; }) },
    { label: "GLOBAL tier missing", input: mutate((d) => { d.tiers = tiers(d).slice(0, 2); }) },
    { label: "duplicate tier", input: mutate((d) => { tiers(d)[1] = JSON.parse(JSON.stringify(tier(d, 0))) as Json; }) },
    { label: "unknown tier", input: mutate((d) => { tier(d, 0).scaleTier = "PLANET"; }) },
    { label: "topologies missing", input: mutate((d) => { delete tier(d, 2).topologies; }) },
    { label: "dragonfly missing", input: mutate((d) => { tier(d, 2).topologies = rows(d, 2).slice(0, 4); }) },
    { label: "duplicate topology", input: mutate((d) => { rows(d, 2)[4] = JSON.parse(JSON.stringify(rowAt(d, 2, 0))) as Json; }) },
    { label: "unknown topology", input: mutate((d) => { rowAt(d, 1, 0).topology = "hypercube"; }) },
    { label: "row null", input: mutate((d) => { (rows(d, 0) as unknown[])[0] = null; }) },
    { label: "costs missing", input: mutate((d) => { delete rowAt(d, 0, 0).costs; }) },
    { label: "negative network cost", input: mutate((d) => { costs(d, 2, 0).network = -1; }) },
    { label: "NaN memory cost", input: mutate((d) => { costs(d, 1, 1).memory = Number.NaN; }) },
    { label: "Infinity compute cost", input: mutate((d) => { costs(d, 0, 2).compute = Number.POSITIVE_INFINITY; }) },
    { label: "string coordination cost", input: mutate((d) => { costs(d, 0, 3).coordination = "480"; }) },
    { label: "missing cost term", input: mutate((d) => { delete costs(d, 2, 3).overhead; }) },
    { label: "non-conserved total", input: mutate((d) => { rowAt(d, 2, 4).declaredTotalCost = 180291; }) },
    { label: "zero total cost", input: mutate((d) => { const r = rowAt(d, 0, 0); r.costs = { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 }; r.declaredTotalCost = 0; }) },
    { label: "network share mismatch", input: mutate((d) => { rowAt(d, 2, 0).networkCostShare = 0.1; }) },
    { label: "network share NaN", input: mutate((d) => { rowAt(d, 1, 0).networkCostShare = Number.NaN; }) },
    { label: "network share above 1", input: mutate((d) => { rowAt(d, 1, 0).networkCostShare = 1.5; }) },
    { label: "system value mismatch", input: mutate((d) => { rowAt(d, 2, 0).systemValue = 9; }) },
    { label: "system value NaN", input: mutate((d) => { rowAt(d, 2, 1).systemValue = Number.NaN; }) },
    { label: "system value negative", input: mutate((d) => { rowAt(d, 2, 1).systemValue = -1; }) },
    { label: "negative verified computation", input: mutate((d) => { rowAt(d, 0, 4).verifiedUsefulComputation = -16000; }) },
    { label: "diameter NaN", input: mutate((d) => { rowAt(d, 0, 0).diameterHops = Number.NaN; }) },
    { label: "diameter negative", input: mutate((d) => { rowAt(d, 0, 0).diameterHops = -8; }) },
    { label: "diameter fractional", input: mutate((d) => { rowAt(d, 1, 3).diameterHops = 6.5; }) },
    { label: "node count zero", input: mutate((d) => { rowAt(d, 1, 3).nodeCount = 0; }) },
    { label: "all_reduce latency negative", input: mutate((d) => { rowAt(d, 2, 0).simulatedAllReduceLatencyMs = -71.9; }) },
    { label: "all_reduce latency NaN", input: mutate((d) => { rowAt(d, 2, 2).simulatedAllReduceLatencyMs = Number.NaN; }) },
    { label: "all_reduce latency zero", input: mutate((d) => { rowAt(d, 2, 2).simulatedAllReduceLatencyMs = 0; }) },
  ];
  assert.ok(cases.length >= 40, "TE4: at least 40 fail-closed cases");
  const codes: Record<string, string> = {};
  for (const c of cases) {
    const res = validateFoundryTopologyExplorerViewData(c.input);
    assert.equal(res.ok, false, "TE4: rejected " + c.label);
    if (!res.ok) codes[c.label] = res.code;
    const html = render({ data: c.input });
    assert.ok(html.includes('data-m344-state="unavailable"'), "TE4: panel fails closed for " + c.label);
  }
  // Positive control: reordered tiers and topologies still validate (order-independent completeness).
  const reordered = mutate((d) => {
    d.tiers = [...tiers(d)].reverse();
    for (const t of tiers(d)) t.topologies = [...(t.topologies as Json[])].reverse();
  });
  assert.equal(validateFoundryTopologyExplorerViewData(reordered).ok, true, "TE4: reordered canonical data accepted");
  manifestParts.te4 = { caseCount: cases.length, codes };
  console.log("TE4 PASS: " + cases.length + " invalid/adversarial inputs rejected fail-closed (" + new Set(Object.values(codes)).size + " distinct rejection codes); reordered positive control accepted");

  // TE5: error render is a calm no-number banner
  const errorInputs: unknown[] = [undefined, null, {}, "foundry", cases[11].input, cases[19].input, cases[27].input, cases[53].input, throwing];
  const errorHtmls: string[] = [];
  for (const input of errorInputs) {
    const html = render({ data: input });
    const text = visibleText(html);
    assert.ok(text.includes(FOUNDRY_UNAVAILABLE_TITLE), "TE5: unavailable banner title");
    assert.equal(/\d/.test(text), false, "TE5: zero digits in visible error text: " + text);
    const outsideClasses = html
      .replace(/class="[^"]*"/g, "")
      .replace(/style="[^"]*"/g, "")
      .replace(/data-m344-[a-z-]*(="[^"]*")?/g, "");
    assert.equal(/\d/.test(outsideClasses), false, "TE5: zero digits in error markup outside styling classes: " + outsideClasses);
    assert.equal(html.includes("data-m344-topology-row"), false, "TE5: no topology rows");
    assert.equal(html.includes("data-m344-scale-selector"), false, "TE5: no scale selector");
    assert.equal(html.includes("data-m344-falsification-drawer"), false, "TE5: no drawer");
    assert.equal(/stack|Error:|REJECTED_/i.test(html), false, "TE5: no stack traces or rejection codes leaked");
    errorHtmls.push(sha256(html));
  }
  assert.equal(new Set(errorHtmls).size, 1, "TE5: identical calm banner for every invalid input");
  assert.ok(render({}).includes('data-m344-state="unavailable"'), "TE5: missing data prop fails closed");
  manifestParts.te5 = { bannerSha: errorHtmls[0], inputs: errorInputs.length };
  console.log("TE5 PASS: invalid/missing data renders one calm unavailable banner with zero numeric digits, zero metrics, zero stack traces (" + errorInputs.length + " inputs)");

  // TE6: honesty boundaries
  const expandedText = visibleText(expandedHtml);
  for (const phrase of [
    "cpuLiveAlwaysGoverns true",
    "evidenceOnly true",
    "canOverrideCpuGate false",
    "GPU/TPU NOT_AVAILABLE",
    "RDMA NOT_AVAILABLE",
    "HBM NOT_AVAILABLE",
    "Physical chip NOT_ESTABLISHED",
    'Physical board remains "needs real board"',
    "Live CPU_LIVE runs always govern over simulated rankings",
    "M337",
  ]) {
    assert.ok(expandedText.includes(phrase), "TE6: drawer shows " + phrase);
  }
  for (const phrase of ["SIMULATION_ONLY", "CPU_LIVE", "GPU/TPU NOT_AVAILABLE", "RDMA NOT_AVAILABLE", "HBM NOT_AVAILABLE", "Physical chip NOT_ESTABLISHED", 'needs real board', "cpuLiveAlwaysGoverns"]) {
    assert.ok(src.includes(phrase), "TE6: component source contains " + phrase);
  }
  for (const phrase of ["SIMULATION_ONLY", "GPU/TPU NOT_AVAILABLE", "RDMA NOT_AVAILABLE", 'needs real board']) {
    assert.ok(readyText.includes(phrase), "TE6: collapsed surface contains " + phrase);
  }
  assert.ok(readyText.includes("CPU_LIVE acceptance"), "TE6: collapsed surface names CPU_LIVE acceptance");
  manifestParts.te6 = { drawerRows: (expandedHtml.match(/data-m344-drawer-row="/g) ?? []).length };
  console.log('TE6 PASS: honesty boundaries present in component and drawer (SIMULATION_ONLY, CPU_LIVE governs, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, HBM NOT_AVAILABLE, Physical chip NOT_ESTABLISHED, "needs real board")');

  // TE7: multiscale ranking consistency, cross-checked against landed M333/M334
  const catalog = buildFoundryTopologyCatalog();
  const cells = buildCollectiveSimCells().filter((c) => c.collective === "all_reduce");
  let crossChecked = 0;
  for (const t of FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL.tiers) {
    for (const r of t.topologies) {
      const e = catalog.find((x) => x.topology === r.topology && x.scaleTier === t.scaleTier);
      const c = cells.find((x) => x.topology === r.topology && x.scaleTier === t.scaleTier);
      assert.ok(e !== undefined && c !== undefined, "TE7: landed entry exists for " + t.scaleTier + "/" + r.topology);
      if (e === undefined || c === undefined) continue;
      assert.equal(r.systemValue, e.systemValue, "TE7: systemValue matches M333 " + t.scaleTier + "/" + r.topology);
      assert.equal(r.diameterHops, e.graph.diameterHops, "TE7: diameter matches M333");
      assert.equal(r.networkCostShare, e.networkCostShare, "TE7: network share matches M333");
      assert.equal(r.declaredTotalCost, e.totalCostUnits, "TE7: total cost matches M333");
      assert.equal(r.nodeCount, e.graph.nodeCount, "TE7: node count matches M333");
      assert.equal(r.simulatedAllReduceLatencyMs, c.latencyMs, "TE7: all_reduce latency matches M334");
      assert.equal(e.provenance, "SIMULATION_ONLY");
      crossChecked += 1;
    }
  }
  assert.equal(crossChecked, 15, "TE7: all 15 cells cross-checked");
  const global = FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL.tiers.find((t) => t.scaleTier === "GLOBAL");
  assert.ok(global !== undefined, "TE7: GLOBAL tier present");
  const g = (id: string) => {
    const r = global?.topologies.find((x) => x.topology === id);
    assert.ok(r !== undefined, "TE7: GLOBAL " + id);
    return r as NonNullable<typeof r>;
  };
  assert.ok(g("dragonfly").systemValue > g("fat_tree").systemValue, "TE7: GLOBAL dragonfly > fat_tree");
  assert.ok(g("fat_tree").systemValue > g("ring").systemValue, "TE7: GLOBAL fat_tree > ring");
  assert.ok(g("ring").networkCostShare > g("dragonfly").networkCostShare, "TE7: GLOBAL ring network share > dragonfly");
  assert.ok(g("ring").networkCostShare > g("fat_tree").networkCostShare, "TE7: GLOBAL ring network share > fat_tree");
  const globalRanking = [...(global?.topologies ?? [])].sort((a, b) => b.systemValue - a.systemValue).map((r) => r.topology);
  assert.deepEqual(globalRanking, ["dragonfly", "fat_tree", "mesh_3d", "torus_2d", "ring"], "TE7: GLOBAL ranking order");
  if (valid.ok) assert.equal(valid.maxConservationResidual, 0, "TE7: exact conservation residual 0");
  manifestParts.te7 = {
    crossChecked,
    globalRanking,
    globalSystemValue: Object.fromEntries((global?.topologies ?? []).map((r) => [r.topology, r.systemValue])),
  };
  console.log("TE7 PASS: 15/15 canonical cells match landed M333/M334 figures; GLOBAL dragonfly > fat_tree > ring by simulated system value; ring network share > dragonfly/fat_tree");

  // TE8: banned terms, escape types, protected paths, scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "TE8: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "TE8: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "TE8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "TE8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "TE8: expected new file missing " + f);
  }
  manifestParts.te8 = { files: NEW_FILES };
  console.log(
    "TE8 PASS: zero banned terms, zero escape types, protected-path regex clean, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M344 files"),
  );

  // TE9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "TE9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  const acv27Main = sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" }));
  const acv28Main = sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" }));
  assert.equal(acv27, acv27Main, "TE9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, acv28Main, "TE9: ACV-2.8 byte-identical to origin/main");
  manifestParts.te9 = { acv27, acv28 };
  console.log("TE9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main)");

  // TE10: determinism
  assert.equal(render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL }), readyHtml, "TE10: SSR deterministic");
  assert.equal(render({ data: FOUNDRY_TOPOLOGY_EXPLORER_CANONICAL, defaultDrawerOpen: true }), expandedHtml, "TE10: expanded SSR deterministic");
  assert.equal(canonicalJson(validateFoundryTopologyExplorerViewData(cloneCanonical())), canonicalJson(validateFoundryTopologyExplorerViewData(cloneCanonical())), "TE10: validation deterministic");
  const m344FoundryTopologyExplorerUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m344FoundryTopologyExplorerUiManifestSha256, HEX64);
  console.log("TE10 PASS: repeated validation and SSR renders byte-identical");
  console.log("m344FoundryTopologyExplorerUiManifestSha256: " + m344FoundryTopologyExplorerUiManifestSha256);
  console.log("RESULT: TE1-TE10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
