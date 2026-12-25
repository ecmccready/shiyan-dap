/**
 * M350 verification suite (WL350_1-WL350_10): Computational Constraint Graph & Bottleneck Classifier.
 * PR 3 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M350_CONTRACT,
  M350_HONESTY,
  M350_LOO_CV_GATE_STATUS,
  M350_NEW_FILES,
  M350_PROFILE_DESCRIPTORS,
  M350_REFERENCE_OBSERVATIONS,
  M350_TERM_IDS,
  buildConstraintGraph,
  buildM350ConstraintGraphManifest,
  canonicalJson,
  canonicalSha256,
  loadM331LiveContext,
  sha256Hex,
  validateConstraintGraph,
  validateNormalizedObservation,
  type ComputationalConstraintGraph,
  type M350ConstraintGraphManifest,
} from "../src/lib/agent-workload-loop/m350-constraint-graph-classifier";
import { buildM328SystemValueLedgerReport } from "../src/lib/distributed-fabric/m328-system-value-ledger";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/lib/distributed-fabric/",
  "src/app/page.tsx",
  ".github/workflows/",
];

type Mutable = Record<string, unknown>;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
function nodes(g: Mutable): Mutable[] {
  return g.nodes as Mutable[];
}
function edges(g: Mutable): Mutable[] {
  return g.edges as Mutable[];
}
function env(g: Mutable): Mutable {
  return g.workerEnvelope as Mutable;
}
function m331(g: Mutable): Mutable {
  return g.m331 as Mutable;
}
function m328(g: Mutable): Mutable {
  return g.m328 as Mutable;
}

interface AdversarialCase {
  readonly label: string;
  readonly graphIndex: number;
  readonly mutate: (g: Mutable) => unknown;
}

const ADVERSARIAL: readonly AdversarialCase[] = [
  { label: "non-zero conservationResidual field", graphIndex: 0, mutate: (g) => ({ ...g, conservationResidual: 0.01 }) },
  { label: "non-zero costConservationResidualUnits", graphIndex: 1, mutate: (g) => ({ ...g, costConservationResidualUnits: 1 }) },
  {
    label: "broken cost conservation (node units altered)",
    graphIndex: 0,
    mutate: (g) => {
      nodes(g)[0].costUnits = 6500;
      return g;
    },
  },
  { label: "declared total inflated", graphIndex: 2, mutate: (g) => ({ ...g, declaredTotalCostUnits: 10001 }) },
  {
    label: "share sum drift (share altered)",
    graphIndex: 1,
    mutate: (g) => {
      nodes(g)[1].costShare = 0.5600001;
      return g;
    },
  },
  {
    label: "negative cost share",
    graphIndex: 0,
    mutate: (g) => {
      nodes(g)[4].costShare = -0.04;
      return g;
    },
  },
  {
    label: "NaN cost share",
    graphIndex: 2,
    mutate: (g) => {
      nodes(g)[3].costShare = Number.NaN;
      return g;
    },
  },
  {
    label: "Infinite cost share",
    graphIndex: 3,
    mutate: (g) => {
      nodes(g)[2].costShare = Number.POSITIVE_INFINITY;
      return g;
    },
  },
  {
    label: "negative cost units",
    graphIndex: 1,
    mutate: (g) => {
      nodes(g)[0].costUnits = -1600;
      return g;
    },
  },
  {
    label: "NaN cost units",
    graphIndex: 0,
    mutate: (g) => {
      nodes(g)[1].costUnits = Number.NaN;
      return g;
    },
  },
  {
    label: "non-integer cost units",
    graphIndex: 3,
    mutate: (g) => {
      nodes(g)[0].costUnits = 1600.5;
      return g;
    },
  },
  { label: "dominant-label forgery (COMPUTE_BOUND on memory-stride graph)", graphIndex: 1, mutate: (g) => ({ ...g, dominantBottleneck: "COMPUTE_BOUND" }) },
  { label: "dominant-label forgery (unknown label)", graphIndex: 0, mutate: (g) => ({ ...g, dominantBottleneck: "GPU_BOUND" }) },
  { label: "dominant term forgery", graphIndex: 2, mutate: (g) => ({ ...g, dominantTerm: "compute" }) },
  { label: "secondary bottleneck equals dominant", graphIndex: 3, mutate: (g) => ({ ...g, secondaryBottleneck: "IPC_TRANSPORT_BOUND", secondaryTerm: "network_ipc" }) },
  {
    label: "cannotUnlockGlobalGate false",
    graphIndex: 0,
    mutate: (g) => {
      m331(g).cannotUnlockGlobalGate = false;
      return g;
    },
  },
  {
    label: "looCvGateStatus PASSED",
    graphIndex: 1,
    mutate: (g) => {
      m331(g).looCvGateStatus = "PASSED";
      return g;
    },
  },
  {
    label: "M331 global calibration status claimed passed",
    graphIndex: 2,
    mutate: (g) => {
      m331(g).m331GlobalCalibrationStatus = "GLOBAL_CALIBRATION_PASSED";
      return g;
    },
  },
  {
    label: "M331 regime family swapped",
    graphIndex: 3,
    mutate: (g) => {
      m331(g).regimeId = "dense_numeric_spectral";
      return g;
    },
  },
  {
    label: "coupling weight above 1",
    graphIndex: 0,
    mutate: (g) => {
      edges(g)[0].weight = 1.25;
      return g;
    },
  },
  {
    label: "negative coupling weight",
    graphIndex: 1,
    mutate: (g) => {
      edges(g)[2].weight = -0.1;
      return g;
    },
  },
  {
    label: "NaN coupling weight",
    graphIndex: 2,
    mutate: (g) => {
      edges(g)[1].weight = Number.NaN;
      return g;
    },
  },
  {
    label: "Infinite coupling weight",
    graphIndex: 3,
    mutate: (g) => {
      edges(g)[3].weight = Number.POSITIVE_INFINITY;
      return g;
    },
  },
  {
    label: "coupling weight inconsistent with cost shares",
    graphIndex: 0,
    mutate: (g) => {
      edges(g)[1].weight = 0.9;
      return g;
    },
  },
  {
    label: "reversed coupling edge direction",
    graphIndex: 1,
    mutate: (g) => {
      const e = edges(g)[0];
      const f = e.from;
      e.from = e.to;
      e.to = f;
      return g;
    },
  },
  {
    label: "inverted worker bounds",
    graphIndex: 0,
    mutate: (g) => {
      env(g).minRecommendedWorkers = 4;
      env(g).maxRecommendedWorkers = 2;
      return g;
    },
  },
  {
    label: "max workers exceeds available CPU_LIVE workers",
    graphIndex: 2,
    mutate: (g) => {
      env(g).maxRecommendedWorkers = 8;
      return g;
    },
  },
  {
    label: "zero minimum workers",
    graphIndex: 1,
    mutate: (g) => {
      env(g).minRecommendedWorkers = 0;
      return g;
    },
  },
  {
    label: "warm pool requirement dropped for barrier-bound graph",
    graphIndex: 2,
    mutate: (g) => {
      env(g).warmPoolRequired = false;
      return g;
    },
  },
  { label: "GPU substrate claim", graphIndex: 0, mutate: (g) => ({ ...g, substrate: "GPU_LIVE" }) },
  { label: "TPU status claimed available", graphIndex: 1, mutate: (g) => ({ ...g, gpuTpuStatus: "TPU_AVAILABLE" }) },
  { label: "HBM status claimed available", graphIndex: 2, mutate: (g) => ({ ...g, hbmStatus: "AVAILABLE" }) },
  { label: "RDMA transport claim", graphIndex: 3, mutate: (g) => ({ ...g, rdmaStatus: "RDMA_LIVE" }) },
  { label: "substrate status not CPU_LIVE_SOLE_LIVE", graphIndex: 0, mutate: (g) => ({ ...g, substrateStatus: "HETEROGENEOUS_LIVE" }) },
  { label: "Virtual Silicon claimed live", graphIndex: 1, mutate: (g) => ({ ...g, virtualSiliconStatus: "CPU_LIVE" }) },
  { label: "CPU gate override", graphIndex: 2, mutate: (g) => ({ ...g, canOverrideCpuGate: true }) },
  { label: "physical chip claimed established", graphIndex: 3, mutate: (g) => ({ ...g, physicalChipStatus: "ESTABLISHED" }) },
  { label: "acquisition gate claimed open", graphIndex: 0, mutate: (g) => ({ ...g, acquisitionGateStatus: "OPEN_5_OF_5" }) },
  { label: "fabricated achieved savings", graphIndex: 1, mutate: (g) => ({ ...g, claimedAchievedSavings: true }) },
  { label: "physical board claimed present", graphIndex: 2, mutate: (g) => ({ ...g, physicalBoardStatus: "board present" }) },
  {
    label: "M328 ledger conservation residual nonzero",
    graphIndex: 3,
    mutate: (g) => {
      m328(g).m328ConservationResidual = 1e-6;
      return g;
    },
  },
  { label: "system value forged", graphIndex: 0, mutate: (g) => ({ ...g, systemValue: 99 }) },
  { label: "tampered digest", graphIndex: 1, mutate: (g) => ({ ...g, graphSha256: "0".repeat(64) }) },
  {
    label: "content tampered with digest recomputed from tampered body (regime rationale)",
    graphIndex: 2,
    mutate: (g) => {
      m331(g).cannotUnlockGlobalGate = false;
      const { graphSha256: _drop, ...rest } = g;
      void _drop;
      return { ...rest, graphSha256: canonicalSha256(rest) };
    },
  },
  { label: "profile identifier mismatch", graphIndex: 3, mutate: (g) => ({ ...g, intakeWorkloadId: "wl-unknown" }) },
  { label: "unknown profile", graphIndex: 0, mutate: (g) => ({ ...g, profileId: "accelerator_cluster_profile" }) },
  {
    label: "node removed",
    graphIndex: 1,
    mutate: (g) => {
      g.nodes = nodes(g).slice(0, 4);
      return g;
    },
  },
  { label: "null graph", graphIndex: 0, mutate: () => null },
  { label: "array graph", graphIndex: 0, mutate: () => [] },
];

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest: M350ConstraintGraphManifest = await buildM350ConstraintGraphManifest();
  const graphs = manifest.graphs;

  // WL350_1 contract, profiles, independent mergeability
  assert.equal(M350_CONTRACT, "aethel.agent-workload-loop.m350-constraint-graph-classifier/1", "WL350_1: contract");
  assert.equal(graphs.length, 4, "WL350_1: four graphs");
  assert.deepEqual(
    graphs.map((g) => g.profileId),
    ["compute_heavy_reduction", "memory_stride_kernel", "barrier_heavy_stencil", "mixed_pipeline_transform"],
    "WL350_1: canonical profile order",
  );
  assert.equal(new Set(graphs.map((g) => g.intakeWorkloadId)).size, 4, "WL350_1: distinct intake identifiers");
  for (const f of M350_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m34[89]/.test(text), false, "WL350_1: no import from open M348/M349 modules " + f);
    assert.equal(/import\(/.test(text), false, "WL350_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M350_NEW_FILES[0]), "utf8");
  assert.ok(libText.includes("../distributed-fabric/m328-system-value-ledger"), "WL350_1: live M328 import");
  assert.ok(libText.includes("../distributed-fabric/m331-regime-calibration-analysis"), "WL350_1: live M331 import");
  results.WL350_1 = "PASS";
  console.log(
    "WL350_1 PASS: contract identity; 4 canonical profiles; live-imports merged M328 + M331; open M348/M349 modules not imported",
  );

  // WL350_2 nodes + conservation
  for (const g of graphs) {
    assert.deepEqual(g.nodes.map((n) => n.termId), [...M350_TERM_IDS], "WL350_2: five conserved terms " + g.profileId);
    const sum = g.nodes.reduce((a, n) => a + n.costUnits, 0);
    assert.equal(sum, g.totalCostUnits, "WL350_2: integer cost conservation " + g.profileId);
    assert.equal(sum, g.declaredTotalCostUnits, "WL350_2: declared total " + g.profileId);
    assert.equal(g.costConservationResidualUnits, 0, "WL350_2: cost residual 0 " + g.profileId);
    const shareSum = g.nodes.reduce((a, n) => a + n.costShare, 0);
    assert.equal(shareSum, 1, "WL350_2: shares sum exactly 1.0 " + g.profileId);
    assert.equal(g.shareSumResidual, 0, "WL350_2: share residual 0 " + g.profileId);
    assert.equal(g.conservationResidual, 0, "WL350_2: conservationResidual === 0 " + g.profileId);
    for (const n of g.nodes) {
      assert.ok(Number.isSafeInteger(n.costUnits) && n.costUnits >= 0, "WL350_2: integer units " + g.profileId);
      assert.equal(n.costShare, n.costUnits / g.totalCostUnits, "WL350_2: share = units/total " + g.profileId);
    }
  }
  assert.equal(manifest.allConservationResidualsZero, true);
  results.WL350_2 = "PASS";
  console.log(
    "WL350_2 PASS: 4/4 graphs carry the 5 conserved cost-term nodes with integer cost conservation and share sums exactly 1.0 (conservationResidual === 0): " +
      graphs.map((g) => g.profileId + "[" + g.nodes.map((n) => n.costShare).join(",") + "]").join(" "),
  );

  // WL350_3 M328 live ledger linkage
  const m328Report = buildM328SystemValueLedgerReport();
  for (const g of graphs) {
    assert.equal(g.m328.m328EntryAccepted, true, "WL350_3: M328 accepted " + g.profileId);
    assert.equal(g.m328.m328ConservationResidual, 0, "WL350_3: M328 residual 0 " + g.profileId);
    assert.equal(g.m328.m328TotalCostUnits, g.totalCostUnits, "WL350_3: M328 total " + g.profileId);
    assert.equal(g.m328.m328SystemValue, g.systemValue, "WL350_3: M328 system value " + g.profileId);
    assert.equal(g.m328.formula, m328Report.formula, "WL350_3: M328 formula " + g.profileId);
  }
  assert.match(m328Report.m328SystemValueLedgerManifestSha256, HEX64);
  results.WL350_3 = "PASS";
  console.log(
    "WL350_3 PASS: every graph re-evaluated through live M328 evaluateFabricValueEntry (CELL, CPU_LIVE) with residual 0 and identical system value; m328SystemValueLedgerManifestSha256=" +
      m328Report.m328SystemValueLedgerManifestSha256,
  );

  // WL350_4 edges
  const expectedEdges = ["overhead_spawn->coordination", "coordination->compute", "memory->compute", "network_ipc->coordination"];
  for (const g of graphs) {
    assert.deepEqual(g.edges.map((e) => e.edgeId), expectedEdges, "WL350_4: directed coupling edges " + g.profileId);
    for (const e of g.edges) {
      assert.ok(Number.isFinite(e.weight) && e.weight >= 0 && e.weight <= 1, "WL350_4: weight in [0,1] " + e.edgeId);
      const from = g.nodes.find((n) => n.termId === e.from);
      const to = g.nodes.find((n) => n.termId === e.to);
      assert.ok(from && to);
      assert.equal(e.weight, from.costUnits / (from.costUnits + to.costUnits), "WL350_4: weight grounded in cost units " + e.edgeId);
    }
  }
  results.WL350_4 = "PASS";
  console.log(
    "WL350_4 PASS: 4 directed coupling edges per graph, weights in [0,1] grounded in integer cost units: " +
      graphs.map((g) => g.profileId + "{" + g.edges.map((e) => e.edgeId + "=" + e.weight.toFixed(4)).join(",") + "}").join(" "),
  );

  // WL350_5 bottleneck classification
  const expectedDominant: Record<string, string> = {
    compute_heavy_reduction: "COMPUTE_BOUND",
    memory_stride_kernel: "MEMORY_STRIDE_BOUND",
    barrier_heavy_stencil: "COORDINATION_BARRIER_BOUND",
    mixed_pipeline_transform: "IPC_TRANSPORT_BOUND",
  };
  for (const g of graphs) {
    const maxShare = Math.max(...g.nodes.map((n) => n.costShare));
    const dom = g.nodes.find((n) => n.termId === g.dominantTerm);
    assert.ok(dom);
    assert.equal(dom.costShare, maxShare, "WL350_5: dominant term is max cost share " + g.profileId);
    assert.equal(g.nodes.filter((n) => n.costShare === maxShare).length, 1, "WL350_5: unique maximum " + g.profileId);
    assert.equal(g.dominantBottleneck, expectedDominant[g.profileId], "WL350_5: expected dominant " + g.profileId);
    assert.notEqual(g.secondaryBottleneck, g.dominantBottleneck, "WL350_5: secondary distinct " + g.profileId);
  }
  assert.equal(new Set(graphs.map((g) => g.dominantBottleneck)).size, 4, "WL350_5: four distinct dominant bottlenecks");
  assert.equal(manifest.distinctDominantBottleneckCount, 4);
  results.WL350_5 = "PASS";
  console.log(
    "WL350_5 PASS: 4/4 canonical graphs classify distinct dominant bottlenecks: " +
      graphs.map((g) => g.profileId + "=" + g.dominantBottleneck + " (secondary " + g.secondaryBottleneck + ")").join("; "),
  );

  // WL350_6 worker envelopes
  for (const g of graphs) {
    const e = g.workerEnvelope;
    assert.ok(Number.isSafeInteger(e.minRecommendedWorkers) && e.minRecommendedWorkers >= 1, "WL350_6: min " + g.profileId);
    assert.ok(Number.isSafeInteger(e.maxRecommendedWorkers) && e.maxRecommendedWorkers >= e.minRecommendedWorkers, "WL350_6: max>=min " + g.profileId);
    assert.ok(e.maxRecommendedWorkers <= e.availableCpuLiveWorkers, "WL350_6: max<=available " + g.profileId);
    assert.equal(typeof e.warmPoolRequired, "boolean");
  }
  assert.equal(graphs.find((g) => g.profileId === "barrier_heavy_stencil")?.workerEnvelope.warmPoolRequired, true);
  assert.equal(graphs.find((g) => g.profileId === "mixed_pipeline_transform")?.workerEnvelope.warmPoolRequired, true);
  results.WL350_6 = "PASS";
  console.log(
    "WL350_6 PASS: feasible CPU_LIVE worker-count envelopes: " +
      graphs
        .map(
          (g) =>
            g.profileId + "=[" + g.workerEnvelope.minRecommendedWorkers + "," + g.workerEnvelope.maxRecommendedWorkers + "] warmPool=" +
            String(g.workerEnvelope.warmPoolRequired),
        )
        .join("; "),
  );

  // WL350_7 live M331 regime linkage
  const ctx = await loadM331LiveContext();
  assert.equal(ctx.globalCalibrationStatus, M350_LOO_CV_GATE_STATUS, "WL350_7: live M331 guard");
  assert.equal(ctx.globalGuardPreserved, true, "WL350_7: guard preserved");
  for (const g of graphs) {
    const d = M350_PROFILE_DESCRIPTORS.find((x) => x.profileId === g.profileId);
    assert.ok(d);
    assert.equal(g.m331.regimeId, d.m331RegimeId, "WL350_7: regime mapping " + g.profileId);
    assert.ok(ctx.regimeIds.includes(g.m331.regimeId), "WL350_7: regime known to M331 " + g.profileId);
    assert.equal(g.m331.regimeKnownToM331, true);
    assert.ok(g.m331.m331ClassIdsInRegime.length > 0, "WL350_7: regime has M331 classes " + g.profileId);
    assert.equal(g.m331.looCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "WL350_7: looCvGateStatus " + g.profileId);
    assert.equal(g.m331.cannotUnlockGlobalGate, true, "WL350_7: cannotUnlockGlobalGate " + g.profileId);
    assert.equal(g.m331.m331RegimeCalibrationManifestSha256, ctx.m331RegimeCalibrationManifestSha256);
    assert.equal(validateConstraintGraph(g).accepted, true, "WL350_7: graph accepted " + g.profileId);
    assert.equal(g.substrateStatus, "CPU_LIVE_SOLE_LIVE");
    assert.equal(g.physicalBoardStatus, "needs real board");
  }
  assert.equal(manifest.allGraphsAccepted, true);
  results.WL350_7 = "PASS";
  console.log(
    "WL350_7 PASS: live M331 regime linkage " +
      graphs.map((g) => g.profileId + "->" + g.m331.regimeId).join(", ") +
      "; looCvGateStatus=LOO_CV_CRITERIA_NOT_PASSED_BLOCKED; cannotUnlockGlobalGate=true; m331RegimeCalibrationManifestSha256=" +
      ctx.m331RegimeCalibrationManifestSha256 +
      "; 4/4 graphs accepted by validateConstraintGraph",
  );

  // WL350_8 adversarial graph probes + observation probes
  let rejected = 0;
  const rejectionSummary: string[] = [];
  for (const c of ADVERSARIAL) {
    const mutated = c.mutate(clone(graphs[c.graphIndex]) as unknown as Mutable);
    const v = validateConstraintGraph(mutated);
    assert.equal(v.accepted, false, "WL350_8: must reject: " + c.label);
    assert.ok(v.rejectionCodes.length > 0, "WL350_8: rejection code present: " + c.label);
    rejected++;
    rejectionSummary.push(c.label + " -> " + v.rejectionCodes.join("|"));
  }
  assert.ok(ADVERSARIAL.length >= 24, "WL350_8: at least 24 adversarial cases");
  assert.equal(rejected, ADVERSARIAL.length);

  const observationProbes: { label: string; obs: unknown }[] = [
    { label: "observation declared total mismatch", obs: { ...clone(M350_REFERENCE_OBSERVATIONS[0]), declaredTotalCostUnits: 9999 } },
    {
      label: "observation negative units",
      obs: { ...clone(M350_REFERENCE_OBSERVATIONS[1]), costUnits: { compute: -1, memory: 5601, network_ipc: 800, coordination: 1200, overhead_spawn: 800 } },
    },
    { label: "observation GPU substrate", obs: { ...clone(M350_REFERENCE_OBSERVATIONS[2]), substrate: "GPU_LIVE" } },
    { label: "observation parity not verified", obs: { ...clone(M350_REFERENCE_OBSERVATIONS[3]), parityVerified: false } },
    { label: "observation non-integer units", obs: { ...clone(M350_REFERENCE_OBSERVATIONS[0]), costUnits: { compute: 6400.5, memory: 1599.5, network_ipc: 800, coordination: 800, overhead_spawn: 400 } } },
    { label: "observation unknown profile", obs: { ...clone(M350_REFERENCE_OBSERVATIONS[0]), profileId: "unknown" } },
  ];
  let obsRejected = 0;
  for (const p of observationProbes) {
    const codes = validateNormalizedObservation(p.obs);
    const built = buildConstraintGraph(p.obs, ctx);
    assert.ok(codes.length > 0, "WL350_8: observation rejected " + p.label);
    assert.equal(built.ok, false, "WL350_8: no graph built " + p.label);
    obsRejected++;
    rejectionSummary.push(p.label + " -> " + codes.join("|"));
  }
  results.WL350_8 = "PASS";
  console.log(
    "WL350_8 PASS: adversarial fail-closed graph validation " + rejected + "/" + ADVERSARIAL.length +
      " rejected; observation-level probes " + obsRejected + "/" + observationProbes.length + " rejected",
  );
  for (const s of rejectionSummary) console.log("  - " + s);

  // WL350_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M350_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL350_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL350_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL350_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M350_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL350_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL350_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL350_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M350_NEW_FILES.includes(p), "WL350_9: unexpected change " + p);
    for (const f of M350_NEW_FILES) assert.ok(changed.has(f), "WL350_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL350_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL350_9: byte-identical " + s);
  }
  results.WL350_9 = "PASS";
  console.log(
    "WL350_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M350 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL350_10 determinism
  const second = await buildM350ConstraintGraphManifest();
  const d1 = manifest.m350ConstraintGraphManifestSha256;
  const d2 = second.m350ConstraintGraphManifestSha256;
  const { m350ConstraintGraphManifestSha256: _a, ...body1 } = manifest;
  const { m350ConstraintGraphManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL350_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL350_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL350_10: byte-identical manifest bodies");
  for (const g of second.graphs) assert.equal(validateConstraintGraph(g).accepted, true, "WL350_10: second build valid " + g.profileId);
  for (const g of graphs) {
    const { graphSha256, ...rest } = g as ComputationalConstraintGraph;
    assert.equal(graphSha256, canonicalSha256(rest), "WL350_10: graph digest recomputes " + g.profileId);
  }
  results.WL350_10 = "PASS";
  console.log("WL350_10 PASS: two manifest builds produced byte-identical m350ConstraintGraphManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M350",
    prPosition: "PR 3 of 20",
    checks: results,
    passed: passed + "/10",
    graphs: graphs.map((g) => ({
      profileId: g.profileId,
      dominantBottleneck: g.dominantBottleneck,
      secondaryBottleneck: g.secondaryBottleneck,
      conservationResidual: g.conservationResidual,
      shares: Object.fromEntries(g.nodes.map((n) => [n.termId, n.costShare])),
      workerEnvelope: {
        minRecommendedWorkers: g.workerEnvelope.minRecommendedWorkers,
        maxRecommendedWorkers: g.workerEnvelope.maxRecommendedWorkers,
        warmPoolRequired: g.workerEnvelope.warmPoolRequired,
      },
      m331RegimeId: g.m331.regimeId,
      graphSha256: g.graphSha256,
    })),
    adversarialRejected: rejected + "/" + ADVERSARIAL.length,
    observationProbesRejected: obsRejected + "/" + observationProbes.length,
    m350ConstraintGraphManifestSha256: d1,
    honesty: M350_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m350ConstraintGraphManifestSha256: " + d1);
  console.log("RESULT: WL350_1-WL350_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
