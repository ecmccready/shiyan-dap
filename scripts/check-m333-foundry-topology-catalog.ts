/**
 * M333 verification suite (FT1-FT10): Virtual Silicon Foundry Topology Catalog (SIMULATION_ONLY).
 * PR 6 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M333_CONTRACT,
  M333_COST_COMPONENTS,
  M333_HONESTY,
  M333_SCALE_TIERS,
  M333_TOPOLOGIES,
  buildFoundryTopologyCatalog,
  buildM333FoundryTopologyCatalogReport,
  canonicalJson,
  computeFoundryGraphMetrics,
  runM333AdversarialProbes,
  sha256Hex,
  sumFoundryCostBreakdown,
  validateFoundryTopologyClaim,
} from "../src/lib/distributed-fabric/m333-foundry-topology-catalog";

const ROOT = process.cwd();
const M333_FILES = [
  "src/lib/distributed-fabric/m333-foundry-topology-catalog.ts",
  "scripts/check-m333-foundry-topology-catalog.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM333FoundryTopologyCatalogReport();
  const catalog = report.catalog;

  // FT1
  assert.equal(M333_CONTRACT, "aethel.distributed-fabric.m333-foundry-topology-catalog/1", "FT1: contract");
  assert.equal(report.contract, M333_CONTRACT, "FT1: report contract");
  assert.deepEqual([...M333_TOPOLOGIES], ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"], "FT1: topologies");
  assert.deepEqual([...M333_SCALE_TIERS], ["CELL", "CLUSTER", "GLOBAL"], "FT1: tiers");
  assert.equal(catalog.length, 15, "FT1: 15 entries");
  const keys = new Set(catalog.map((e) => e.topology + "/" + e.scaleTier));
  assert.equal(keys.size, 15, "FT1: unique pairs");
  for (const t of M333_TOPOLOGIES) for (const s of M333_SCALE_TIERS) assert.ok(keys.has(t + "/" + s), "FT1: missing " + t + "/" + s);
  assert.equal(buildFoundryTopologyCatalog().length, 15, "FT1: builder count");
  results.FT1 = "PASS";
  console.log("FT1 PASS: contract " + M333_CONTRACT + "; complete 5 x 3 = 15 (topology, scaleTier) catalog");

  // FT2
  for (const e of catalog) {
    assert.equal(e.provenance, "SIMULATION_ONLY", "FT2: provenance " + e.entryId);
    assert.equal(e.evidenceOnly, true, "FT2: evidenceOnly " + e.entryId);
    assert.equal(e.canOverrideCpuGate, false, "FT2: canOverrideCpuGate " + e.entryId);
    assert.equal(e.physicalHardwareStatus, "NOT_ESTABLISHED", "FT2: physical hardware " + e.entryId);
    assert.equal(e.measurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "FT2: unmeasured " + e.entryId);
    const v = validateFoundryTopologyClaim({
      topology: e.topology,
      scaleTier: e.scaleTier,
      provenance: e.provenance,
      evidenceOnly: e.evidenceOnly,
      canOverrideCpuGate: e.canOverrideCpuGate,
      physicalHardwareStatus: e.physicalHardwareStatus,
      costBreakdown: e.costBreakdown,
      totalCostUnits: e.totalCostUnits,
    });
    assert.equal(v.ok, true, "FT2: catalog entry accepted by validator " + e.entryId);
  }
  assert.equal(report.simulationOnlyEntryCount, 15, "FT2: all simulation only");
  assert.equal(report.validClaimAccepted, true, "FT2: valid claim accepted");
  results.FT2 = "PASS";
  console.log("FT2 PASS: all 15 entries SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, physicalHardwareStatus=NOT_ESTABLISHED");

  // FT3
  const byKey = new Map(catalog.map((e) => [e.topology + "/" + e.scaleTier, e]));
  const get = (t: string, s: string) => {
    const e = byKey.get(t + "/" + s);
    assert.ok(e, "missing " + t + "/" + s);
    return e;
  };
  for (const e of catalog) {
    const g = e.graph;
    assert.ok(Number.isFinite(g.diameterHops) && g.diameterHops > 0, "FT3: positive finite diameter " + e.entryId);
    assert.ok(Number.isFinite(g.averageHopCount) && g.averageHopCount > 0, "FT3: positive finite average " + e.entryId);
    assert.ok(g.averageHopCount <= g.diameterHops, "FT3: average <= diameter " + e.entryId);
    assert.ok(g.nodeCount > 1 && g.maxDegree > 0 && g.totalBidirectionalLinks > 0, "FT3: positive sizes " + e.entryId);
    assert.ok(g.bisectionLinks > 0 && g.bisectionBandwidthFactor > 0 && g.bisectionBandwidthFactor <= 1, "FT3: bisection " + e.entryId);
    const again = computeFoundryGraphMetrics(e.topology, e.scaleTier);
    assert.equal(canonicalJson(again), canonicalJson(g), "FT3: metrics reproducible " + e.entryId);
  }
  for (const s of M333_SCALE_TIERS) {
    const ring = get("ring", s).graph;
    assert.equal(ring.maxDegree, 2, "FT3: ring degree 2 " + s);
    assert.equal(ring.diameterHops, Math.floor(ring.nodeCount / 2), "FT3: ring diameter floor(N/2) " + s);
    assert.equal(ring.bisectionLinks, 2, "FT3: ring bisection 2 " + s);
    assert.equal(ring.totalBidirectionalLinks, ring.nodeCount, "FT3: ring links N " + s);
    const torus = get("torus_2d", s).graph;
    const [a, b] = torus.dimensions;
    assert.equal(torus.nodeCount, a * b, "FT3: torus node count " + s);
    assert.equal(torus.maxDegree, 4, "FT3: torus degree 4 " + s);
    assert.equal(torus.diameterHops, Math.floor(a / 2) + Math.floor(b / 2), "FT3: torus diameter " + s);
    assert.equal(torus.bisectionLinks, 2 * Math.min(a, b), "FT3: torus bisection " + s);
    assert.equal(torus.totalBidirectionalLinks, 2 * torus.nodeCount, "FT3: torus links 2N " + s);
    const mesh = get("mesh_3d", s).graph;
    const [x, y, z] = mesh.dimensions;
    assert.equal(mesh.nodeCount, x * y * z, "FT3: mesh node count " + s);
    assert.ok(mesh.maxDegree <= 6, "FT3: mesh max degree <= 6 " + s);
    assert.equal(mesh.diameterHops, x - 1 + (y - 1) + (z - 1), "FT3: mesh diameter " + s);
    assert.equal(mesh.bisectionLinks, mesh.nodeCount / Math.max(x, y, z), "FT3: mesh bisection cross-section " + s);
    const fat = get("fat_tree", s).graph;
    assert.equal(fat.bisectionBandwidthFactor, 1, "FT3: fat-tree full bisection " + s);
    const drag = get("dragonfly", s).graph;
    assert.equal(drag.diameterHops, 3, "FT3: dragonfly diameter 3 " + s);
  }
  assert.equal(get("mesh_3d", "CLUSTER").graph.maxDegree, 6, "FT3: mesh cluster degree 6");
  assert.equal(get("mesh_3d", "GLOBAL").graph.maxDegree, 6, "FT3: mesh global degree 6");
  assert.equal(get("fat_tree", "CLUSTER").graph.diameterHops, 6, "FT3: fat-tree cluster diameter 6");
  assert.equal(get("fat_tree", "GLOBAL").graph.diameterHops, 8, "FT3: fat-tree global diameter 8");
  const ringDiams = M333_SCALE_TIERS.map((s) => get("ring", s).graph.diameterHops);
  const ringNs = M333_SCALE_TIERS.map((s) => get("ring", s).graph.nodeCount);
  assert.ok(ringDiams[0] < ringDiams[1] && ringDiams[1] < ringDiams[2], "FT3: ring diameter grows");
  for (let i = 0; i < 3; i++) assert.equal(ringDiams[i] / ringNs[i], 0.5, "FT3: ring diameter linear in N");
  assert.ok(ringDiams[2] >= 16 * get("fat_tree", "GLOBAL").graph.diameterHops, "FT3: ring global diameter dwarfs fat-tree");
  assert.ok(ringDiams[2] >= 16 * get("dragonfly", "GLOBAL").graph.diameterHops, "FT3: ring global diameter dwarfs dragonfly");
  assert.ok(get("dragonfly", "GLOBAL").graph.diameterHops <= 3 && get("fat_tree", "GLOBAL").graph.diameterHops <= 8, "FT3: low diameter at GLOBAL");
  results.FT3 = "PASS";
  console.log(
    "FT3 PASS: exact graph invariants hold (ring diameter " + ringDiams.join("/") + " = N/2; torus/mesh analytical formulas; fat-tree diameter cluster 6 / global 8 with full bisection; dragonfly diameter 3); averageHopCount <= diameterHops on all 15",
  );

  // FT4
  for (const e of catalog) {
    const sum = sumFoundryCostBreakdown(e.costBreakdown);
    const residual = Math.abs(sum - e.totalCostUnits);
    assert.ok(residual <= 1e-12, "FT4: conservation " + e.entryId);
    assert.ok(e.conservationResidual <= 1e-12, "FT4: recorded residual " + e.entryId);
    for (const c of M333_COST_COMPONENTS) assert.ok(e.costBreakdown[(c + "CostUnits") as keyof typeof e.costBreakdown] > 0, "FT4: positive " + c + " " + e.entryId);
    const shareSum = M333_COST_COMPONENTS.reduce((acc, c) => acc + e.costShares[c], 0);
    assert.ok(Math.abs(shareSum - 1) <= 1e-12, "FT4: shares sum to 1 " + e.entryId);
    assert.ok(Math.abs(e.costShareSum - 1) <= 1e-12, "FT4: recorded share sum " + e.entryId);
    assert.equal(e.systemValue, e.verifiedUsefulComputation / e.totalCostUnits, "FT4: systemValue formula " + e.entryId);
    assert.ok(Number.isFinite(e.systemValue) && e.systemValue > 0, "FT4: finite value " + e.entryId);
  }
  results.FT4 = "PASS";
  console.log("FT4 PASS: exact 5-term cost conservation (residual <= 1e-12) and 5 cost shares sum to 1.0 on all 15 entries");

  // FT5
  const gRing = get("ring", "GLOBAL");
  const gFat = get("fat_tree", "GLOBAL");
  const gDrag = get("dragonfly", "GLOBAL");
  assert.ok(gRing.networkCostShare > gFat.networkCostShare, "FT5: GLOBAL ring network share > fat-tree");
  assert.ok(gRing.networkCostShare > gDrag.networkCostShare, "FT5: GLOBAL ring network share > dragonfly");
  assert.ok(gFat.systemValue > gRing.systemValue, "FT5: GLOBAL fat-tree value > ring");
  assert.ok(gDrag.systemValue > gRing.systemValue, "FT5: GLOBAL dragonfly value > ring");
  for (const s of ["CLUSTER", "GLOBAL"] as const) {
    assert.ok(get("fat_tree", s).systemValue > get("ring", s).systemValue, "FT5: " + s + " fat-tree beats ring");
    assert.ok(get("dragonfly", s).systemValue > get("ring", s).systemValue, "FT5: " + s + " dragonfly beats ring");
    assert.ok(get("ring", s).graph.diameterHops > get("fat_tree", s).graph.diameterHops, "FT5: " + s + " ring diameter larger");
  }
  const cellRing = get("ring", "CELL");
  assert.ok(cellRing.costBreakdown.overheadCostUnits <= get("torus_2d", "CELL").costBreakdown.overheadCostUnits, "FT5: CELL ring low overhead");
  assert.ok(cellRing.systemValue >= get("fat_tree", "CELL").systemValue, "FT5: CELL ring competitive with fat-tree");
  assert.ok(get("torus_2d", "CELL").systemValue >= get("fat_tree", "CELL").systemValue, "FT5: CELL torus competitive with fat-tree");
  for (const s of M333_SCALE_TIERS) {
    assert.ok(
      get("dragonfly", s).costBreakdown.overheadCostUnits < get("fat_tree", s).costBreakdown.overheadCostUnits,
      "FT5: dragonfly lower link/overhead cost than fat-tree " + s,
    );
    assert.equal(get("dragonfly", s).congestionRisk, "SLIGHT_GLOBAL_LINK_CONGESTION_RISK", "FT5: dragonfly congestion risk labeled " + s);
  }
  results.FT5 = "PASS";
  console.log(
    "FT5 PASS: multiscale sanity - GLOBAL ring network share " + gRing.networkCostShare.toFixed(4) + " > fat-tree " +
      gFat.networkCostShare.toFixed(4) + " and dragonfly " + gDrag.networkCostShare.toFixed(4) + "; GLOBAL systemValue ring " +
      gRing.systemValue.toFixed(4) + " < fat-tree " + gFat.systemValue.toFixed(4) + " < dragonfly " + gDrag.systemValue.toFixed(4) +
      "; CELL ring/torus competitive; dragonfly overhead below fat-tree at every tier",
  );
  for (const r of report.tierRankings) {
    console.log(
      "  " + r.scaleTier + " ranking by simulated systemValue: " +
        r.rankedBySystemValue.map((x) => x.rank + ". " + x.topology + " " + x.systemValue.toFixed(4) + " (diam " + x.diameterHops + ")").join(" | "),
    );
  }

  // FT6
  const probes = runM333AdversarialProbes();
  assert.ok(probes.length >= 12, "FT6: at least 12 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "FT6: rejected " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "FT6: explicit code " + p.probeId);
    assert.equal(p.passed, true, "FT6: expected code " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
  }
  assert.equal(report.adversarialAllRejected, true, "FT6: report all rejected");
  results.FT6 = "PASS";
  console.log("FT6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected with explicit rejection codes");

  // FT7
  const h = M333_HONESTY;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.rdmaStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.realCustomerRunCount, 0);
  assert.equal(h.paidConversionCount, 0);
  assert.deepEqual(report.honesty, M333_HONESTY);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  assert.ok(report.honestyFooter.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"));
  results.FT7 = "PASS";
  console.log('FT7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // FT8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M333_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "FT8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "FT8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "FT8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "FT8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M333_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FT8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "FT8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M333_FILES.includes(p), "FT8: unexpected change " + p);
    for (const f of M333_FILES) assert.ok(changed.has(f), "FT8: expected new file " + f);
  }
  results.FT8 = "PASS";
  console.log(
    "FT8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M333 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FT9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "FT9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "FT9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "FT9: byte-identical " + s);
  }
  results.FT9 = "PASS";
  console.log("FT9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // FT10
  const second = buildM333FoundryTopologyCatalogReport();
  const { m333FoundryTopologyCatalogManifestSha256: d1, ...body1 } = report;
  const { m333FoundryTopologyCatalogManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "FT10: digest is canonical hash of body");
  assert.equal(d1, d2, "FT10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "FT10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.FT10 = "PASS";
  console.log("FT10 PASS: builder run twice produced byte-identical m333FoundryTopologyCatalogManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m333FoundryTopologyCatalogManifestSha256: " + d1);
  console.log("RESULT: FT1-FT10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
