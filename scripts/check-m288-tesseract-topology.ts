/**
 * M288 check - 4D Hypercube / Tesseract Topology Engine (TT1-TT10).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

import {
  M288_HONESTY_FOOTER,
  TESSERACT_AXES,
  axisBitMask,
  buildMultiscaleSubcubePartition,
  buildTesseractTopologySnapshot,
  computeAllPairsHopDistances,
  computeAxisBisection,
  enumerateAntipodalDisjointPaths,
  hammingDistance4D,
  routeTesseractDimensionOrder,
  verifyTesseractTopologySeal,
  type TesseractAxisIndex,
  type TesseractTopologySnapshot,
} from "../src/lib/multiscale-chip/tesseract-topology";

const NEW_FILES = ["src/lib/multiscale-chip/tesseract-topology.ts", "scripts/check-m288-tesseract-topology.ts"];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const results: string[] = [];
function pass(line: string): void {
  results.push(line);
  console.log(line);
}

const snap = buildTesseractTopologySnapshot();

// TT1
{
  assert.equal(snap.vertices.length, 16);
  assert.equal(snap.edges.length, 32);
  for (const v of snap.vertices) assert.equal(v.neighbors.length, 4, "TT1 degree of " + v.id);
  const ids = new Set(snap.vertices.map((v) => v.id));
  assert.equal(ids.size, 16);
  snap.vertices.forEach((v, i) => {
    assert.equal(v.id, i);
    assert.equal(v.code, "V" + v.coords.join(""));
  });
  assert.equal(snap.vertices[0].code, "V0000");
  assert.equal(snap.vertices[15].code, "V1111");
  const perAxis = TESSERACT_AXES.map((a) => snap.edges.filter((e) => e.axis === a).length);
  assert.deepEqual(perAxis, [8, 8, 8, 8]);
  assert.deepEqual(snap.metrics.edgesPerAxis, { compute: 8, memory: 8, communication: 8, synchronization: 8 });
  assert.equal(new Set(snap.edges.map((e) => e.id)).size, 32);
  pass("TT1 PASS: 16 vertices, 32 edges, degree 4 on all 16 vertices, 8 edges per axis");
}

// TT2
{
  for (const e of snap.edges) {
    assert.ok(e.u < e.v, "TT2 u<v for " + e.id);
    assert.equal(hammingDistance4D(e.u, e.v), 1, "TT2 hamming " + e.id);
    assert.equal(e.hammingDistance, 1);
    const diff = e.u ^ e.v;
    assert.equal(diff, axisBitMask(e.axisIndex), "TT2 toggled axis " + e.id);
    assert.equal(TESSERACT_AXES[e.axisIndex], e.axis);
    const toggled = [0, 1, 2, 3].filter((ai) => e.u.toString(2).padStart(4, "0")[ai] !== e.v.toString(2).padStart(4, "0")[ai]);
    assert.equal(toggled.length, 1);
    assert.equal(e.weightClass, "SIMULATION_ONLY");
    assert.ok(e.simulationHopCostUnits > 0);
  }
  pass("TT2 PASS: every edge has Hamming distance 1 and toggles exactly one axis (u < v)");
}

// TT3
{
  const dist = computeAllPairsHopDistances();
  let checked = 0;
  let sum = 0;
  let diameter = 0;
  for (let a = 0; a < 16; a++) {
    for (let b = 0; b < 16; b++) {
      const h = hammingDistance4D(a, b);
      assert.equal(dist[a][b], h, "TT3 BFS " + a + "->" + b);
      const r = routeTesseractDimensionOrder(a, b);
      assert.equal(r.hops, h, "TT3 route hops " + a + "->" + b);
      assert.equal(r.vertices[0], a);
      assert.equal(r.vertices[r.vertices.length - 1], b);
      assert.equal(new Set(r.vertices).size, r.vertices.length, "TT3 simple path");
      for (let i = 1; i < r.vertices.length; i++) assert.equal(hammingDistance4D(r.vertices[i - 1], r.vertices[i]), 1);
      assert.equal(r.axesTraversed.length, h);
      if (a !== b) sum += dist[a][b];
      if (dist[a][b] > diameter) diameter = dist[a][b];
      checked++;
    }
  }
  assert.equal(checked, 256);
  assert.equal(diameter, 4);
  assert.equal(sum / (16 * 15), 32 / 15);
  assert.equal(snap.metrics.diameter, 4);
  assert.equal(snap.metrics.averageShortestPathLength, 2.133333);
  pass("TT3 PASS: all-pairs shortest paths " + checked + "/256 match Hamming distance; diameter = 4; average distance = 32/15 = 2.133333");
}

// TT4
{
  let pairs = 0;
  for (let s = 0; s < 16; s++) {
    const ap = enumerateAntipodalDisjointPaths(s);
    assert.equal(ap.antipode, s ^ 0b1111);
    assert.equal(ap.paths.length, 4);
    const internal = new Set<number>();
    ap.paths.forEach((p, k) => {
      assert.equal(p.dst, ap.antipode);
      assert.equal(p.hops, 4);
      assert.equal(p.vertices.length, 5);
      assert.equal(new Set(p.vertices).size, 5);
      assert.equal(TESSERACT_AXES.indexOf(p.axesTraversed[0]), k, "TT4 starting axis cycles 0..3");
      assert.equal(new Set(p.axesTraversed).size, 4, "TT4 traverses all four axes");
      for (const mid of p.vertices.slice(1, -1)) {
        assert.ok(!internal.has(mid), "TT4 internal vertex shared: " + mid);
        internal.add(mid);
      }
    });
    assert.equal(internal.size, 12);
    pairs++;
  }
  assert.equal(pairs, 16);
  assert.equal(snap.antipodalSamplePaths.length, 16);
  pass("TT4 PASS: all 16 antipodal pairs have 4 internally vertex-disjoint shortest paths of length 4");
}

// TT5
{
  for (let ai = 0; ai < 4; ai++) {
    const b = computeAxisBisection(ai as TesseractAxisIndex);
    assert.equal(b.axis, TESSERACT_AXES[ai]);
    assert.equal(b.clusterLow.length, 8);
    assert.equal(b.clusterHigh.length, 8);
    assert.ok(b.clusterLow.every((v) => !b.clusterHigh.includes(v)), "TT5 disjoint");
    assert.equal(new Set([...b.clusterLow, ...b.clusterHigh]).size, 16);
    assert.equal(b.crossEdges.length, 8);
    assert.equal(b.bisectionWidth, 8);
    for (const side of [b.clusterLow, b.clusterHigh]) {
      const internalEdges = snap.edges.filter((e) => side.includes(e.u) && side.includes(e.v));
      assert.equal(internalEdges.length, 12, "TT5 3-cube has 12 edges");
      for (const v of side) {
        const deg = internalEdges.filter((e) => e.u === v || e.v === v).length;
        assert.equal(deg, 3, "TT5 3-cube degree");
      }
    }
    const crossing = snap.edges.filter((e) => b.clusterLow.includes(e.u) !== b.clusterLow.includes(e.v));
    assert.equal(crossing.length, 8);
    assert.ok(crossing.every((e) => e.axisIndex === ai));
  }
  assert.equal(snap.axisBisections.length, 4);
  assert.equal(snap.metrics.bisectionWidth, 8);
  pass("TT5 PASS: all 4 axis bisections split into two disjoint 8-vertex 3D cubes (12 edges, degree 3) joined by exactly 8 cross-edges");
}

// TT6
{
  const p = buildMultiscaleSubcubePartition();
  assert.equal(p.cell.vertexCount, 16);
  assert.equal(p.cell.vertices.length, 16);
  assert.ok(p.cell.vertices.every((v) => v.dimension === 0 && v.vertices.length === 1));
  assert.equal(new Set(p.cell.vertices.map((v) => v.vertices[0])).size, 16);
  assert.equal(p.cell.face2DCount, 24);
  assert.equal(new Set(p.cell.faces2D.map((f) => f.id)).size, 24);
  assert.ok(p.cell.faces2D.every((f) => f.dimension === 2 && f.vertices.length === 4));
  // Each 2D face is a 4-cycle: each of its vertices has exactly 2 in-face neighbors.
  for (const f of p.cell.faces2D) {
    for (const v of f.vertices) {
      const nb = snap.vertices[v].neighbors.filter((n) => f.vertices.includes(n)).length;
      assert.equal(nb, 2, "TT6 face cycle");
    }
  }
  assert.equal(p.cluster.axisCutCount, 4);
  for (const cut of p.cluster.axisCuts) {
    assert.equal(cut.cubes3D.length, 2);
    for (const c of cut.cubes3D) {
      assert.equal(c.dimension, 3);
      assert.equal(c.vertices.length, 8);
    }
  }
  assert.equal(p.global.vertexCount, 16);
  assert.equal(p.global.hypercube4D.dimension, 4);
  assert.deepEqual(p.costConservation, {
    cellVertexUnionEqualsGlobal: true,
    eachAxisCutCoversGlobal: true,
    eachAxisCutDisjoint: true,
    each2DFaceHasFourVertices: true,
  });
  pass("TT6 PASS: multiscale partition conserved - CELL 16 vertices + 24 2D faces (4-cycles), CLUSTER 2x8 vertices per cut across 4 axis cuts, GLOBAL 16 vertices");
}

// TT7
{
  for (const v of snap.vertices) {
    assert.equal(v.parity, v.hammingWeight % 2 === 0 ? "even" : "odd");
  }
  assert.equal(snap.vertices.filter((v) => v.parity === "even").length, 8);
  for (const e of snap.edges) {
    assert.notEqual(snap.vertices[e.u].parity, snap.vertices[e.v].parity, "TT7 edge " + e.id);
  }
  assert.equal(snap.metrics.isBipartite, true);
  pass("TT7 PASS: bipartite - every edge joins even parity to odd parity (8 even, 8 odd)");
}

// TT8
{
  assert.equal(snap.milestone, "M288");
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(snap.scp4dStatus, "STUB_ONLY");
  assert.equal(snap.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(M288_HONESTY_FOOTER, FOOTER);
  assert.ok(snap.simulationWeightNote.includes("SIMULATION_ONLY"));
  const json = JSON.stringify(snap);
  assert.ok(!/\bBlackwell\b/i.test(json), "TT8 no accelerator-specific claims");
  assert.ok(!/achieved savings/i.test(json), "TT8 no achieved-savings claims");
  pass("TT8 PASS: honesty boundaries held (SIMULATION_ONLY, CPU_LIVE live substrate, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, NOT_ESTABLISHED, STUB_ONLY, NOT_AVAILABLE, verbatim honesty footer)");
}

// TT9
{
  const seal = verifyTesseractTopologySeal(snap);
  assert.equal(seal.valid, true);
  assert.equal(seal.expectedSha256, seal.actualSha256);
  assert.match(snap.tesseractTopologyManifestSha256, /^[0-9a-f]{64}$/);
  const fresh = JSON.parse(JSON.stringify(snap)) as TesseractTopologySnapshot;
  assert.equal(verifyTesseractTopologySeal(fresh).valid, true);
  const tampered = { ...fresh, metrics: { ...fresh.metrics, bisectionWidth: 7 } } as unknown as TesseractTopologySnapshot;
  assert.equal(verifyTesseractTopologySeal(tampered).valid, false, "TT9 tamper detected");
  assert.ok(Object.isFrozen(snap) && Object.isFrozen(snap.vertices) && Object.isFrozen(snap.vertices[0].coords));
  const t0 = performance.now();
  const again = buildTesseractTopologySnapshot();
  const elapsed = performance.now() - t0;
  assert.equal(again, snap, "TT9 memoized identity");
  assert.ok(elapsed < 1, "TT9 second call < 1ms, got " + elapsed);
  pass("TT9 PASS: deterministic tesseractTopologyManifestSha256 " + snap.tesseractTopologyManifestSha256 + " seal verified, tamper rejected, frozen memoized snapshot (second call " + elapsed.toFixed(4) + " ms)");
}

// TT10
{
  const root = process.cwd();
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "TT10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "TT10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "TT10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "TT10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "TT10 no tracked-file edits vs origin/main");
  pass("TT10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M288 TT1-TT10: " + results.length + "/10 PASS");
console.log("tesseractTopologyManifestSha256: " + snap.tesseractTopologyManifestSha256);
console.log(FOOTER);
if (results.length !== 10) process.exit(1);
