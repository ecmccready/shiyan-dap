/**
 * M300 verification suite (MT1-MT10): Calm Visual 4D Tesseract & CELL -> CLUSTER -> GLOBAL Scale Explorer.
 * PR 13 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MultiscaleTopologyView, {
  BISECTION_WIDTH,
  CPU_GATE_CLARITY_LINE,
  HIDDEN_EVIDENCE_NOTICE,
  MULTISCALE_TOPOLOGY_VIEW_HONESTY_FOOTER,
  MultiscaleTopologyView as NamedMultiscaleTopologyView,
  SIMULATION_EVIDENCE_BADGE,
  TOPOLOGY_AXES,
  TOPOLOGY_SCALE_TIERS,
  TOPOLOGY_VIEWBOX,
  projectTesseractVertices2D,
  summarizeScaleTierView,
  type MultiscaleTopologyViewProps,
  type TopologyAxis,
  type TopologyScaleTier,
} from "../src/components/product-studio/MultiscaleTopologyView";
import { buildTesseractEdges, buildTesseractVertices } from "../src/lib/multiscale-chip/tesseract-topology";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/MultiscaleTopologyView.tsx";
const CHECK = "scripts/check-m300-multiscale-topology-view.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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

function render(props: MultiscaleTopologyViewProps): string {
  return renderToStaticMarkup(createElement(MultiscaleTopologyView, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
}

function countTag(html: string, tag: string): number {
  return (html.match(new RegExp("<" + tag + "[\\s>]", "g")) ?? []).length;
}

function run(): void {
  const projection = projectTesseractVertices2D();

  // MT1: 16 vertices, 32 edges, 8 per axis, matching landed M288 adjacency
  assert.equal(projection.vertices.length, 16, "MT1: 16 vertices");
  assert.equal(projection.edges.length, 32, "MT1: 32 edges");
  const m288Edges = buildTesseractEdges();
  const m288Vertices = buildTesseractVertices();
  assert.equal(m288Edges.length, 32);
  const landed = m288Edges.map((e) => e.id + "|" + e.u + "|" + e.v + "|" + e.axis + "|" + e.axisIndex).sort();
  const drawn = projection.edges.map((e) => e.id + "|" + e.u + "|" + e.v + "|" + e.axis + "|" + e.axisIndex).sort();
  assert.deepEqual(drawn, landed, "MT1: adjacency matches landed M288");
  for (const axis of TOPOLOGY_AXES) {
    assert.equal(projection.edges.filter((e) => e.axis === axis).length, 8, "MT1: 8 edges on " + axis);
  }
  projection.vertices.forEach((v, i) => {
    assert.equal(v.id, i, "MT1: vertex order");
    assert.equal(v.code, m288Vertices[i].code, "MT1: vertex code matches M288");
    assert.deepEqual([...v.coords], [...m288Vertices[i].coords], "MT1: coords match M288");
    assert.equal(v.shell, v.coords[3] === 0 ? "outer" : "inner", "MT1: shell");
  });
  assert.equal(projection.vertices.filter((v) => v.shell === "outer").length, 8, "MT1: outer shell");
  assert.equal(projection.vertices.filter((v) => v.shell === "inner").length, 8, "MT1: inner shell");
  const degree = new Array<number>(16).fill(0);
  for (const e of projection.edges) {
    degree[e.u] += 1;
    degree[e.v] += 1;
    assert.ok(e.u < e.v, "MT1: undirected edge orientation");
  }
  assert.ok(degree.every((d) => d === 4), "MT1: degree 4");
  console.log("MT1 PASS: 16 vertices and 32 edges (8 per axis), adjacency and vertex codes identical to landed M288");

  // MT2: finite, distinct, inside viewBox
  assert.equal(projection.viewBox, "0 0 360 280");
  assert.equal(TOPOLOGY_VIEWBOX, "0 0 360 280");
  const seen = new Set<string>();
  for (const v of projection.vertices) {
    assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y), "MT2: finite " + v.code);
    assert.ok(v.x >= 8 && v.x <= 352, "MT2: x inside viewBox " + v.code + " " + v.x);
    assert.ok(v.y >= 8 && v.y <= 272, "MT2: y inside viewBox " + v.code + " " + v.y);
    const key = v.x + "," + v.y;
    assert.equal(seen.has(key), false, "MT2: distinct " + v.code);
    seen.add(key);
  }
  assert.equal(seen.size, 16);
  assert.deepEqual(projectTesseractVertices2D(), projection, "MT2: deterministic projection");
  console.log("MT2 PASS: all 16 projected (x, y) coordinates finite, distinct, and inside viewBox 0 0 360 280");

  // MT3: scale tier summaries
  let summaryCount = 0;
  for (const tier of TOPOLOGY_SCALE_TIERS) {
    for (const axis of TOPOLOGY_AXES) {
      const s = summarizeScaleTierView(tier, axis, 2.9e-11);
      summaryCount += 1;
      assert.equal(s.scaleTier, tier);
      assert.equal(s.activeAxis, axis);
      assert.equal(s.evidenceOnly, true, "MT3: evidenceOnly");
      assert.equal(s.canOverrideCpuGate, false, "MT3: canOverrideCpuGate");
      assert.equal(s.executionSubstrate, "SIMULATION_ONLY");
      assert.equal(s.bisectionWidth, BISECTION_WIDTH, "MT3: bisection width 8");
      assert.equal(s.conservationStatus, "EXACT_WITHIN_TOLERANCE");
      assert.ok(s.description.length > 20, "MT3: description");
      const union = new Set(s.groups.flatMap((g) => [...g.vertexIds]));
      assert.equal(union.size, 16, "MT3: groups cover all vertices");
      if (tier === "CELL") {
        assert.equal(s.groupCount, 16, "MT3: CELL 16 single cells");
        assert.ok(s.groups.every((g) => g.vertexIds.length === 1));
        assert.equal(s.focalCellId, 0);
        assert.equal(s.bisectionEdgeIds.length, 0);
      } else if (tier === "CLUSTER") {
        assert.equal(s.groupCount, 2, "MT3: CLUSTER two subcubes");
        assert.equal(s.groups[0].vertexIds.length, 8);
        assert.equal(s.groups[1].vertexIds.length, 8);
        assert.equal(s.groups[0].vertexIds.filter((id) => s.groups[1].vertexIds.includes(id)).length, 0);
        assert.equal(s.bisectionEdgeIds.length, 8, "MT3: CLUSTER 8 cross-edges");
        const axisEdges = projection.edges.filter((e) => e.axis === axis).map((e) => e.id).sort();
        assert.deepEqual([...s.bisectionEdgeIds].sort(), axisEdges, "MT3: cross-edges are the axis edges");
        for (const id of s.bisectionEdgeIds) {
          const e = projection.edges.find((x) => x.id === id);
          assert.ok(e);
          const uLow = s.groups[0].vertexIds.includes(e.u);
          const vLow = s.groups[0].vertexIds.includes(e.v);
          assert.notEqual(uLow, vLow, "MT3: cross-edge joins the two subcubes");
        }
      } else {
        assert.equal(s.groupCount, 1, "MT3: GLOBAL one hypercube");
        assert.equal(s.groups[0].vertexIds.length, 16);
      }
    }
  }
  assert.equal(summaryCount, 12);
  assert.equal(summarizeScaleTierView("GLOBAL", "compute").conservationStatus, "NOT_SUPPLIED");
  assert.equal(summarizeScaleTierView("GLOBAL", "compute", 1e-3).conservationStatus, "RESIDUAL_ABOVE_TOLERANCE");
  assert.throws(() => summarizeScaleTierView("REGION" as TopologyScaleTier, "compute"), /unknown scale tier/);
  assert.throws(() => summarizeScaleTierView("CELL", "thermal" as TopologyAxis), /unknown axis/);
  console.log("MT3 PASS: summarizeScaleTierView covers CELL, CLUSTER, GLOBAL across all 4 axes with exact 8-edge bisections, evidenceOnly=true, canOverrideCpuGate=false");

  // MT4: SSR
  const cellHtml = render({ initialScaleTier: "CELL", initialAxis: "compute", conservationResidual: 2.9e-11 });
  const clusterHtml = render({
    initialScaleTier: "CLUSTER",
    initialAxis: "memory",
    conservationResidual: 2.9e-11,
    balancedCongestionRatio: 1.1313,
    dimensionOrderedCongestionRatio: 1.4574,
  });
  const globalHtml = render({ initialScaleTier: "GLOBAL", initialAxis: "communication" });
  const hiddenHtml = render({ enabled: false });
  const defaultHtml = render({});
  for (const [label, html] of [["CELL", cellHtml], ["CLUSTER", clusterHtml], ["GLOBAL", globalHtml], ["hidden", hiddenHtml], ["default", defaultHtml]] as const) {
    assert.ok(html.length > 200 && html.startsWith("<section"), "MT4: SSR " + label);
  }
  assert.equal(MultiscaleTopologyView, NamedMultiscaleTopologyView, "MT4: default and named export identical");
  assert.ok(cellHtml.includes('data-m300-scale-tier="CELL"'));
  assert.ok(clusterHtml.includes('data-m300-scale-tier="CLUSTER"'));
  assert.ok(globalHtml.includes('data-m300-scale-tier="GLOBAL"'));
  assert.ok(clusterHtml.includes("data-m300-routing-note"), "MT4: routing note when ratios supplied");
  assert.equal(defaultHtml.includes("data-m300-routing-note"), false, "MT4: no routing note without ratios");
  for (const html of [cellHtml, clusterHtml, globalHtml, defaultHtml]) {
    assert.equal((html.match(/aria-pressed=/g) ?? []).length, 7, "MT4: 3 scale + 4 axis aria-pressed buttons");
    assert.equal(/role="radio"/.test(html), false, "MT4: no role=radio");
    assert.equal(/<button(?![^>]*type="button")/.test(html), false, "MT4: buttons typed");
  }
  console.log("MT4 PASS: SSR renderToStaticMarkup succeeds for CELL, CLUSTER, GLOBAL, default, and enabled=false");

  // MT5: SVG contents
  for (const [label, html] of [["CELL", cellHtml], ["CLUSTER", clusterHtml], ["GLOBAL", globalHtml], ["default", defaultHtml]] as const) {
    assert.ok(html.includes("<svg"), "MT5: svg " + label);
    assert.ok(html.includes('viewBox="0 0 360 280"'), "MT5: viewBox " + label);
    assert.equal(countTag(html, "circle"), 16, "MT5: 16 circles " + label);
    assert.equal(countTag(html, "line"), 32, "MT5: 32 lines " + label);
    assert.ok(html.includes('role="img"'), "MT5: role=img " + label);
  }
  const clusterHighlights = (clusterHtml.match(/data-m300-edge-highlight="true"/g) ?? []).length;
  assert.equal(clusterHighlights, 8, "MT5: CLUSTER highlights 8 bisection edges");
  assert.equal((cellHtml.match(/data-m300-vertex-focal="true"/g) ?? []).length, 1, "MT5: CELL focal cell");
  console.log("MT5 PASS: rendered SVG has viewBox 0 0 360 280, 16 circle vertices, 32 line edges; CLUSTER highlights 8 bisection edges");

  // MT6: fail closed
  assert.ok(visibleText(hiddenHtml).includes(HIDDEN_EVIDENCE_NOTICE), "MT6: hidden notice");
  assert.equal(hiddenHtml.includes("<svg"), false, "MT6: no svg when hidden");
  assert.equal(countTag(hiddenHtml, "circle"), 0);
  assert.equal(countTag(hiddenHtml, "line"), 0);
  assert.equal(hiddenHtml.includes("data-m300-metric"), false, "MT6: no metric nodes");
  assert.equal(hiddenHtml.includes("<button"), false, "MT6: no controls");
  const hiddenText = visibleText(hiddenHtml).replace(EXPECTED_HONESTY_FOOTER, "");
  assert.equal(/\d/.test(hiddenText), false, "MT6: zero simulated numeric metrics: " + hiddenText);
  console.log("MT6 PASS: enabled=false fails closed with the calm hidden-evidence notice and zero SVG or simulated metrics");

  // MT7: browser-safe
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(componentSrc.startsWith('"use client";'), "MT7: use client directive");
  assert.equal(/["']node:/.test(componentSrc), false, "MT7: no node: imports");
  const importSpecs = [...componentSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  assert.deepEqual(importSpecs, ["react"], "MT7: only react imported");
  assert.equal(/require\(/.test(componentSrc), false, "MT7: no require");
  console.log("MT7 PASS: MultiscaleTopologyView.tsx is a browser-safe use client component importing only react");

  // MT8: honesty
  assert.equal(MULTISCALE_TOPOLOGY_VIEW_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "MT8: verbatim footer constant");
  for (const html of [cellHtml, clusterHtml, globalHtml, defaultHtml]) {
    const text = visibleText(html);
    for (const phrase of ["SIMULATION_ONLY", "Evidence Only", SIMULATION_EVIDENCE_BADGE, "CPU_LIVE", CPU_GATE_CLARITY_LINE, "Multiscale Virtual Chip Topology", EXPECTED_HONESTY_FOOTER]) {
      assert.ok(text.includes(phrase), "MT8: contains " + phrase);
    }
    assert.ok(html.includes('data-evidence-only="true"') && html.includes('data-can-override-cpu-gate="false"'));
    assert.ok(text.includes("Cost Conservation") && text.includes("Exact · ≤ 1e-9"), "MT8: conservation strip");
    assert.ok(text.includes("Bisection Width") && text.includes("Vertices"));
  }
  assert.ok(visibleText(hiddenHtml).includes(EXPECTED_HONESTY_FOOTER), "MT8: footer on hidden state");
  assert.ok(visibleText(hiddenHtml).includes("CPU_LIVE"));
  const noFooterHtml = render({ showHonestyFooter: false });
  assert.equal(visibleText(noFooterHtml).includes(EXPECTED_HONESTY_FOOTER), false, "MT8: footer hidden only when explicitly false");
  const noFooterHidden = render({ enabled: false, showHonestyFooter: false });
  assert.equal(visibleText(noFooterHidden).includes(EXPECTED_HONESTY_FOOTER), false);
  console.log("MT8 PASS: SIMULATION_ONLY, Evidence Only, CPU_LIVE clarity, and verbatim honesty footer rendered");

  // MT9: deterministic manifest
  const manifestPayload = {
    contract: "aethel.product-studio.multiscale-topology-view/1",
    componentSourceSha256: sha256(componentSrc),
    projectionSha256: sha256(canonicalJson(projection)),
    summaries: TOPOLOGY_SCALE_TIERS.flatMap((tier) => TOPOLOGY_AXES.map((axis) => summarizeScaleTierView(tier, axis, 2.9e-11))),
    ssrRenderSha256: {
      cell: sha256(cellHtml),
      cluster: sha256(clusterHtml),
      global: sha256(globalHtml),
      hidden: sha256(hiddenHtml),
      default: sha256(defaultHtml),
      noFooter: sha256(noFooterHtml),
    },
    honestyFooter: MULTISCALE_TOPOLOGY_VIEW_HONESTY_FOOTER,
  };
  const multiscaleTopologyViewManifestSha256 = sha256(canonicalJson(manifestPayload));
  assert.match(multiscaleTopologyViewManifestSha256, /^[0-9a-f]{64}$/);
  console.log("MT9 PASS: deterministic multiscaleTopologyViewManifestSha256=" + multiscaleTopologyViewManifestSha256);

  // MT10: banned terms, escape types, protected paths, file scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "MT10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "MT10: protected path " + rel);
  }
  assert.equal(/compute-product-view-model|WorkloadValueFlow/.test(componentSrc), false, "MT10: no coupling to unmerged M298/M299");
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "MT10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "MT10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "MT10: modified tracked file " + p);
  console.log("MT10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M300 files)");
  console.log("M300 multiscaleTopologyViewManifestSha256=" + multiscaleTopologyViewManifestSha256);
  console.log("RESULT: MT1-MT10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
