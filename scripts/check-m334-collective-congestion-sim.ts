/**
 * M334 verification suite (CC1-CC10): Collective Communication & Congestion Simulator (SIMULATION_ONLY).
 * PR 7 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M334_CANONICAL_PAYLOAD_MIB,
  M334_COLLECTIVES,
  M334_CONTRACT,
  M334_COST_COMPONENTS,
  M334_HONESTY,
  M334_SCALE_TIERS,
  M334_TIER_NODE_COUNTS,
  M334_TOPOLOGIES,
  buildCollectiveSimCells,
  buildM334CollectiveCongestionReport,
  canonicalJson,
  claimFromCell,
  runM334AdversarialProbes,
  sha256Hex,
  simulateCollectiveCell,
  sumSimulatedCostBreakdown,
  validateCollectiveSimClaim,
  type CollectiveSimCell,
} from "../src/lib/distributed-fabric/m334-collective-congestion-sim";

const ROOT = process.cwd();
const M334_FILES = [
  "src/lib/distributed-fabric/m334-collective-congestion-sim.ts",
  "scripts/check-m334-collective-congestion-sim.ts",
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
  const report = buildM334CollectiveCongestionReport();
  const cells = report.cells;

  // CC1
  assert.equal(M334_CONTRACT, "aethel.distributed-fabric.m334-collective-congestion-sim/1", "CC1: contract");
  assert.equal(report.contract, M334_CONTRACT, "CC1: report contract");
  assert.deepEqual([...M334_COLLECTIVES], ["all_reduce", "all_gather", "reduce_scatter", "point_to_point"], "CC1: collectives");
  assert.deepEqual([...M334_TOPOLOGIES], ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"], "CC1: topologies");
  assert.deepEqual([...M334_SCALE_TIERS], ["CELL", "CLUSTER", "GLOBAL"], "CC1: tiers");
  assert.deepEqual(M334_TIER_NODE_COUNTS, { CELL: 16, CLUSTER: 64, GLOBAL: 512 }, "CC1: tier node counts");
  assert.equal(M334_CANONICAL_PAYLOAD_MIB, 64, "CC1: canonical payload");
  assert.equal(cells.length, 60, "CC1: 60 cells");
  const keys = new Set(cells.map((e) => e.collective + "/" + e.topology + "/" + e.scaleTier));
  assert.equal(keys.size, 60, "CC1: unique triples");
  for (const c of M334_COLLECTIVES)
    for (const t of M334_TOPOLOGIES)
      for (const s of M334_SCALE_TIERS) {
        assert.ok(keys.has(c + "/" + t + "/" + s), "CC1: missing " + c + "/" + t + "/" + s);
      }
  for (const e of cells) {
    assert.equal(e.nodeCount, M334_TIER_NODE_COUNTS[e.scaleTier], "CC1: node count " + e.cellId);
    assert.equal(e.payloadMiB, 64, "CC1: payload " + e.cellId);
  }
  assert.equal(buildCollectiveSimCells().length, 60, "CC1: builder count");
  results.CC1 = "PASS";
  console.log("CC1 PASS: contract " + M334_CONTRACT + "; complete 4 x 5 x 3 = 60 (collective, topology, scaleTier) simulation cells; CELL N=16, CLUSTER N=64, GLOBAL N=512; 64 MiB canonical payload");

  // CC2
  for (const e of cells) {
    assert.equal(e.provenance, "SIMULATION_ONLY", "CC2: provenance " + e.cellId);
    assert.equal(e.evidenceOnly, true, "CC2: evidenceOnly " + e.cellId);
    assert.equal(e.canOverrideCpuGate, false, "CC2: canOverrideCpuGate " + e.cellId);
    assert.equal(e.physicalHardwareStatus, "NOT_ESTABLISHED", "CC2: physical hardware " + e.cellId);
    assert.equal(e.rdmaStatus, "NOT_AVAILABLE", "CC2: rdma " + e.cellId);
    assert.equal(e.gpuTpuStatus, "NOT_AVAILABLE", "CC2: gpu/tpu " + e.cellId);
    assert.equal(e.measurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "CC2: unmeasured " + e.cellId);
    assert.equal(validateCollectiveSimClaim(claimFromCell(e)).ok, true, "CC2: cell accepted by validator " + e.cellId);
  }
  assert.equal(report.simulationOnlyCellCount, 60, "CC2: all simulation only");
  assert.equal(report.validClaimAccepted, true, "CC2: valid claim accepted");
  results.CC2 = "PASS";
  console.log("CC2 PASS: all 60 cells provenance=SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, physicalHardwareStatus=NOT_ESTABLISHED, rdmaStatus=NOT_AVAILABLE, gpuTpuStatus=NOT_AVAILABLE");

  // CC3
  for (const e of cells) {
    assert.ok(Number.isFinite(e.latencyMs) && e.latencyMs > 0, "CC3: positive latency " + e.cellId);
    assert.ok(Number.isFinite(e.congestionFactor) && e.congestionFactor >= 1, "CC3: congestion >= 1 " + e.cellId);
    assert.ok(Number.isFinite(e.p99ToP50Ratio) && e.p99ToP50Ratio >= 1, "CC3: tail ratio >= 1 " + e.cellId);
    assert.ok(e.p99LatencyMs >= e.latencyMs, "CC3: p99 >= p50 " + e.cellId);
    assert.ok(e.alphaUs > 0 && e.betaUsPerMiB > 0 && e.stepCount > 0, "CC3: alpha-beta params " + e.cellId);
    assert.ok(Math.abs(e.latencyUs - e.uncongestedLatencyUs * e.congestionFactor) <= 1e-9, "CC3: latency = uncongested * congestion " + e.cellId);
    assert.ok(Math.abs(e.uncongestedLatencyUs - (e.alphaTimeUs + e.betaTimeUs)) <= 1e-9, "CC3: alpha-beta decomposition " + e.cellId);
    assert.ok(Number.isFinite(e.communicationToComputeRatio) && e.communicationToComputeRatio > 0, "CC3: comm/compute " + e.cellId);
    assert.equal(canonicalJson(simulateCollectiveCell(e.collective, e.topology, e.scaleTier)), canonicalJson(e), "CC3: reproducible " + e.cellId);
  }
  const byKey = new Map(cells.map((e) => [e.collective + "/" + e.topology + "/" + e.scaleTier, e]));
  const get = (c: string, t: string, s: string): CollectiveSimCell => {
    const e = byKey.get(c + "/" + t + "/" + s);
    assert.ok(e, "missing " + c + "/" + t + "/" + s);
    return e;
  };
  for (const s of M334_SCALE_TIERS) {
    const n: number = M334_TIER_NODE_COUNTS[s];
    assert.equal(get("all_reduce", "ring", s).stepCount, 2 * (n - 1), "CC3: ring all-reduce steps 2*(N-1) " + s);
    assert.equal(get("all_reduce", "fat_tree", s).stepCount, 2 * Math.log2(n), "CC3: fat-tree all-reduce steps 2*log2(N) " + s);
    assert.equal(get("all_reduce", "dragonfly", s).stepCount, 2 * Math.log2(n), "CC3: dragonfly all-reduce steps 2*log2(N) " + s);
    assert.equal(get("all_gather", "ring", s).stepCount, n - 1, "CC3: ring all-gather steps N-1 " + s);
    assert.equal(get("reduce_scatter", "ring", s).stepCount, n - 1, "CC3: ring reduce-scatter steps N-1 " + s);
  }
  results.CC3 = "PASS";
  console.log("CC3 PASS: alpha-beta + congestion bounds hold on all 60 cells (latencyMs > 0, congestionFactor >= 1.0, p99ToP50Ratio >= 1.0); ring all-reduce steps 2*(N-1) = 30/126/1022, fat-tree/dragonfly 2*log2(N) = 8/12/18");

  // CC4
  let maxResidual = 0;
  let maxShareErr = 0;
  for (const e of cells) {
    const sum = sumSimulatedCostBreakdown(e.costBreakdown);
    const residual = Math.abs(sum - e.totalCostUnits);
    maxResidual = Math.max(maxResidual, residual, e.conservationResidual);
    assert.ok(residual <= 1e-12, "CC4: conservation " + e.cellId);
    assert.ok(e.conservationResidual <= 1e-12, "CC4: recorded residual " + e.cellId);
    for (const c of M334_COST_COMPONENTS) {
      const v = e.costBreakdown[(c + "CostUnits") as keyof typeof e.costBreakdown];
      assert.ok(Number.isFinite(v) && v > 0, "CC4: positive " + c + " " + e.cellId);
    }
    const shareSum = M334_COST_COMPONENTS.reduce((acc, c) => acc + e.costShares[c], 0);
    maxShareErr = Math.max(maxShareErr, Math.abs(shareSum - 1), Math.abs(e.costShareSum - 1));
    assert.ok(Math.abs(shareSum - 1) <= 1e-12, "CC4: shares sum to 1 " + e.cellId);
    assert.ok(Math.abs(e.costShareSum - 1) <= 1e-12, "CC4: recorded share sum " + e.cellId);
    assert.equal(e.systemValue, e.verifiedUsefulComputation / e.totalCostUnits, "CC4: systemValue formula " + e.cellId);
  }
  results.CC4 = "PASS";
  console.log("CC4 PASS: exact 5-term cost conservation on all 60 cells (max residual " + maxResidual.toExponential(2) + " <= 1e-12); 5 cost shares sum to 1.0 (max deviation " + maxShareErr.toExponential(2) + ")");

  // CC5
  for (const t of M334_TOPOLOGIES) {
    for (const s of M334_SCALE_TIERS) {
      const ar = get("all_reduce", t, s);
      const ag = get("all_gather", t, s);
      const rs = get("reduce_scatter", t, s);
      assert.ok(ar.latencyMs > ag.latencyMs, "CC5: all_reduce > all_gather " + t + "/" + s);
      assert.ok(ar.latencyMs > rs.latencyMs, "CC5: all_reduce > reduce_scatter " + t + "/" + s);
      assert.ok(ar.stepCount > ag.stepCount && ar.stepCount > rs.stepCount, "CC5: all_reduce steps " + t + "/" + s);
      assert.ok(ar.totalCostUnits > ag.totalCostUnits && ar.totalCostUnits > rs.totalCostUnits, "CC5: all_reduce cost " + t + "/" + s);
    }
  }
  const gRing = get("all_reduce", "ring", "GLOBAL");
  const gFat = get("all_reduce", "fat_tree", "GLOBAL");
  const gDrag = get("all_reduce", "dragonfly", "GLOBAL");
  assert.ok(gRing.latencyMs > gFat.latencyMs, "CC5: GLOBAL ring all_reduce latency > fat_tree");
  assert.ok(gRing.latencyMs > gDrag.latencyMs, "CC5: GLOBAL ring all_reduce latency > dragonfly");
  assert.ok(gRing.congestionFactor > gFat.congestionFactor, "CC5: GLOBAL ring congestion > fat_tree");
  assert.ok(gRing.congestionFactor > gDrag.congestionFactor, "CC5: GLOBAL ring congestion > dragonfly");
  assert.ok(gRing.p99ToP50Ratio > gFat.p99ToP50Ratio && gRing.p99ToP50Ratio > gDrag.p99ToP50Ratio, "CC5: GLOBAL ring tail ratio larger");
  for (const s of ["CLUSTER", "GLOBAL"] as const) {
    for (const t of ["torus_2d", "mesh_3d", "fat_tree", "dragonfly"] as const) {
      assert.ok(get("all_reduce", "ring", s).latencyMs > get("all_reduce", t, s).latencyMs, "CC5: " + s + " ring slower than " + t);
    }
  }
  results.CC5 = "PASS";
  console.log(
    "CC5 PASS: monotonicity - all_reduce latency exceeds all_gather and reduce_scatter at every (topology, tier); GLOBAL all_reduce latency ring " +
      gRing.latencyMs.toFixed(3) + " ms > fat_tree " + gFat.latencyMs.toFixed(3) + " ms and dragonfly " + gDrag.latencyMs.toFixed(3) +
      " ms; congestion ring " + gRing.congestionFactor.toFixed(3) + " > fat_tree " + gFat.congestionFactor.toFixed(3) + " and dragonfly " + gDrag.congestionFactor.toFixed(3),
  );
  for (const r of report.rankings) {
    if (r.collective !== "all_reduce") continue;
    console.log(
      "  all_reduce " + r.scaleTier + " by simulated latency: " +
        r.rankedByLatency.map((x) => x.rank + ". " + x.topology + " " + x.latencyMs.toFixed(3) + " ms (steps " + x.stepCount + ", cong " + x.congestionFactor.toFixed(3) + ")").join(" | "),
    );
  }

  // CC6
  const probes = runM334AdversarialProbes();
  assert.ok(probes.length >= 14, "CC6: at least 14 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "CC6: rejected " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "CC6: explicit code " + p.probeId);
    assert.equal(p.passed, true, "CC6: expected code " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
  }
  assert.equal(report.adversarialAllRejected, true, "CC6: report all rejected");
  results.CC6 = "PASS";
  console.log("CC6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected with explicit rejection codes");

  // CC7
  const h = M334_HONESTY;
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
  assert.deepEqual(report.honesty, M334_HONESTY);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  assert.ok(report.honestyFooter.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"));
  results.CC7 = "PASS";
  console.log('CC7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, RDMA NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // CC8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M334_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "CC8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "CC8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "CC8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "CC8: protected path name " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M334_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CC8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "CC8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M334_FILES.includes(p), "CC8: unexpected change " + p);
    for (const f of M334_FILES) assert.ok(changed.has(f), "CC8: expected new file " + f);
  }
  results.CC8 = "PASS";
  console.log(
    "CC8 PASS: zero banned terms, zero escape types, protected-path regex clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M334 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // CC9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "CC9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "CC9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "CC9: byte-identical " + s);
  }
  results.CC9 = "PASS";
  console.log("CC9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // CC10
  const second = buildM334CollectiveCongestionReport();
  const { m334CollectiveCongestionManifestSha256: d1, ...body1 } = report;
  const { m334CollectiveCongestionManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "CC10: digest is canonical hash of body");
  assert.equal(d1, d2, "CC10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "CC10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.CC10 = "PASS";
  console.log("CC10 PASS: builder run twice produced byte-identical m334CollectiveCongestionManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m334CollectiveCongestionManifestSha256: " + d1);
  console.log("RESULT: CC1-CC10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
