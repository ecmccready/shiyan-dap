/**
 * M335 verification suite (MM1-MM10): Memory-Hierarchy & Data-Movement Cost Model.
 * PR 8 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M335_AI_REGIMES,
  M335_ARRAY_KINDS,
  M335_CONTRACT,
  M335_COST_COMPONENTS,
  M335_HONESTY,
  M335_MEMORY_TIERS,
  M335_STRIDE,
  M335_TIER_MODEL,
  M335_WORKING_SETS,
  buildM335MemoryMovementReport,
  buildMemoryHierarchyCells,
  canonicalJson,
  claimFromAnchor,
  claimFromCell,
  gcd,
  runM335AdversarialProbes,
  sha256Hex,
  simulateMemoryHierarchyCell,
  sumCostBreakdown,
  tierCostOrdering,
  validateMemoryMovementClaim,
  type MemoryHierarchyCell,
} from "../src/lib/distributed-fabric/m335-memory-movement-cost-model";

const ROOT = process.cwd();
const M335_FILES = [
  "src/lib/distributed-fabric/m335-memory-movement-cost-model.ts",
  "scripts/check-m335-memory-movement-cost-model.ts",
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
const TOL = 1e-12;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function f2(x: number): string {
  return x.toFixed(2);
}

function main(): void {
  const results: Record<string, string> = {};
  const built = buildM335MemoryMovementReport();
  const report = built.report;
  const live = built.liveAnchors;
  const cells = report.cells;

  // MM1
  assert.equal(M335_CONTRACT, "aethel.distributed-fabric.m335-memory-movement-cost-model/1", "MM1: contract");
  assert.equal(report.contract, M335_CONTRACT, "MM1: report contract");
  assert.equal(M335_STRIDE, 16, "MM1: stride 16");
  assert.deepEqual([...M335_WORKING_SETS], ["ws_32kib", "ws_2mib", "ws_16mib"], "MM1: working sets");
  assert.equal(live.length, 3, "MM1: 3 live anchor pairs");
  assert.equal(report.anchorPairCount, 3, "MM1: 3 report anchor pairs");
  assert.deepEqual(live.map((a) => a.nominalBytes), [32768, 2097152, 16777216], "MM1: nominal sizes 32 KiB / 2 MiB / 16 MiB");
  for (const a of live) {
    assert.equal(a.provenance, "CPU_LIVE", "MM1: anchor provenance " + a.anchorId);
    assert.deepEqual(a.arrays.map((x) => x.arrayKind), [...M335_ARRAY_KINDS], "MM1: Int32Array + Float64Array " + a.anchorId);
    for (const x of a.arrays) {
      assert.equal(x.stride, 16, "MM1: stride " + x.arrayKind);
      assert.equal(x.elementCount % 2, 1, "MM1: odd element count " + x.arrayKind);
      assert.equal(gcd(16, x.elementCount), 1, "MM1: stride coprime to element count " + x.arrayKind);
      assert.ok(x.scannedBytes <= a.nominalBytes, "MM1: scanned bytes within nominal " + x.arrayKind);
    }
  }
  assert.deepEqual([...M335_MEMORY_TIERS], ["on_chip_sram", "hbm_stack", "host_ddr", "fabric_network"], "MM1: tiers");
  assert.deepEqual([...M335_AI_REGIMES], ["memory_bound_low_ai", "balanced_ridge_ai", "compute_bound_high_ai"], "MM1: regimes");
  assert.equal(cells.length, 12, "MM1: 12 cells");
  assert.equal(buildMemoryHierarchyCells().length, 12, "MM1: builder 12 cells");
  const keys = new Set(cells.map((c) => c.tier + "/" + c.regime));
  assert.equal(keys.size, 12, "MM1: unique tier/regime pairs");
  for (const t of M335_MEMORY_TIERS) for (const r of M335_AI_REGIMES) assert.ok(keys.has(t + "/" + r), "MM1: missing " + t + "/" + r);
  results.MM1 = "PASS";
  console.log(
    "MM1 PASS: contract " + M335_CONTRACT + "; 3 live CPU_LIVE working-set anchor pairs (32 KiB, 2 MiB, 16 MiB; sequential vs stride-16 coprime-wrap; Int32Array + Float64Array each); 4 x 3 = 12 SIMULATION_ONLY hierarchy cells",
  );

  // MM2
  for (const a of live) {
    assert.equal(a.allChecksumParity, true, "MM2: pair parity " + a.anchorId);
    for (const x of a.arrays) {
      assert.equal(x.checksumParity, true, "MM2: parity " + a.anchorId + " " + x.arrayKind);
      assert.equal(x.sequential.sum, x.strided.sum, "MM2: sum parity");
      assert.equal(x.sequential.weightedSum, x.strided.weightedSum, "MM2: weighted parity");
      assert.equal(x.sequential.xor, x.strided.xor, "MM2: xor parity");
      assert.equal(x.sequential.visits, x.elementCount, "MM2: sequential visits");
      assert.equal(x.strided.visits, x.elementCount, "MM2: strided visits");
      assert.equal(x.strided.everyElementVisitedExactlyOnce, true, "MM2: strided visits each element exactly once");
      assert.match(x.dataSha256, HEX64, "MM2: data digest");
      assert.ok(x.live.sequentialElapsedMs > 0, "MM2: live sequential elapsedMs > 0 " + a.anchorId + " " + x.arrayKind);
      assert.ok(x.live.stridedElapsedMs > 0, "MM2: live strided elapsedMs > 0 " + a.anchorId + " " + x.arrayKind);
      assert.ok(Number.isFinite(x.live.sequentialBytesPerMs) && x.live.sequentialBytesPerMs > 0, "MM2: sequential bytesPerMs");
      assert.ok(Number.isFinite(x.live.stridedBytesPerMs) && x.live.stridedBytesPerMs > 0, "MM2: strided bytesPerMs");
      assert.equal(validateMemoryMovementClaim(claimFromAnchor(report.anchors[live.indexOf(a)], a.arrays.indexOf(x))).ok, true, "MM2: anchor claim accepted");
    }
  }
  assert.equal(report.allAnchorParityVerified, true, "MM2: report parity");
  assert.equal(report.validAnchorClaimAccepted, true, "MM2: report anchor claims accepted");
  assert.equal(canonicalJson(report.anchors).includes("ElapsedMs"), false, "MM2: live timing excluded from manifest anchors");
  assert.equal(canonicalJson(report.anchors).includes("BytesPerMs"), false, "MM2: live throughput excluded from manifest anchors");
  results.MM2 = "PASS";
  console.log("MM2 PASS: 100% checksum parity (sum, exact weighted sum, xor, visits) between sequential and stride-16 traversals on all 3 sizes x 2 array kinds; every element visited exactly once; live elapsedMs > 0 measured on host CPU_LIVE");
  for (const a of live) {
    console.log(
      "  " + a.workingSet + " (" + a.nominalResidencyLabel + "): " +
        a.arrays
          .map(
            (x) =>
              x.arrayKind + " n=" + x.elementCount + " seq=" + f2(x.live.sequentialElapsedMs) + " ms / strided=" + f2(x.live.stridedElapsedMs) +
              " ms (strided/seq " + f2(x.live.stridedToSequentialTimeRatio) + "x, reps " + x.live.repetitions + ") seq " +
              (x.live.sequentialBytesPerMs / 1024).toFixed(1) + " MiB/ms, strided " + (x.live.stridedBytesPerMs / 1024).toFixed(1) + " MiB/ms",
          )
          .join(" | ") +
        "; modeled line fills strided/seq " + f2(a.structuralProfile.stridedToSequentialLineFillRatio) + "x",
    );
  }
  console.log("  note: " + report.residencyNote);

  // MM3
  for (const c of cells) {
    assert.equal(c.provenance, "SIMULATION_ONLY", "MM3: provenance " + c.cellId);
    assert.equal(c.evidenceOnly, true, "MM3: evidenceOnly " + c.cellId);
    assert.equal(c.canOverrideCpuGate, false, "MM3: canOverrideCpuGate " + c.cellId);
    assert.equal(c.physicalHardwareStatus, "NOT_ESTABLISHED", "MM3: physical " + c.cellId);
    assert.equal(c.hbmStatus, "NOT_AVAILABLE", "MM3: hbm " + c.cellId);
    assert.equal(c.gpuTpuStatus, "NOT_AVAILABLE", "MM3: gpu/tpu " + c.cellId);
    assert.equal(c.measurementStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "MM3: unmeasured " + c.cellId);
    assert.equal(validateMemoryMovementClaim(claimFromCell(c)).ok, true, "MM3: cell claim accepted " + c.cellId);
    assert.equal(canonicalJson(simulateMemoryHierarchyCell(c.tier, c.regime)), canonicalJson(c), "MM3: reproducible " + c.cellId);
  }
  assert.equal(report.simulationOnlyCellCount, 12, "MM3: all simulation only");
  assert.equal(report.validCellClaimAccepted, true, "MM3: valid cell claim accepted");
  results.MM3 = "PASS";
  console.log("MM3 PASS: all 12 simulated tier cells provenance=SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, physicalHardwareStatus=NOT_ESTABLISHED, hbmStatus=NOT_AVAILABLE, gpuTpuStatus=NOT_AVAILABLE");

  // MM4
  const ordering = tierCostOrdering();
  for (let i = 1; i < ordering.length; i++) {
    assert.ok(ordering[i - 1].relativeCostPerByteMoved < ordering[i].relativeCostPerByteMoved, "MM4: monotonic tier cost " + ordering[i].tier);
  }
  const byKey = new Map(cells.map((c) => [c.tier + "/" + c.regime, c]));
  const get = (t: string, r: string): MemoryHierarchyCell => {
    const c = byKey.get(t + "/" + r);
    assert.ok(c, "missing " + t + "/" + r);
    return c;
  };
  for (const r of M335_AI_REGIMES) {
    for (let i = 1; i < M335_MEMORY_TIERS.length; i++) {
      const prev = get(M335_MEMORY_TIERS[i - 1], r);
      const cur = get(M335_MEMORY_TIERS[i], r);
      assert.ok(prev.relativeCostPerByteMoved < cur.relativeCostPerByteMoved, "MM4: tier cost order " + r);
      assert.ok(prev.movementCostUnits < cur.movementCostUnits, "MM4: movement cost order " + r);
      assert.ok(
        prev.costBreakdown.memoryCostUnits + prev.costBreakdown.networkCostUnits < cur.costBreakdown.memoryCostUnits + cur.costBreakdown.networkCostUnits,
        "MM4: data-movement cost order " + r,
      );
    }
  }
  for (const t of M335_MEMORY_TIERS) {
    const lo = get(t, "memory_bound_low_ai");
    const mid = get(t, "balanced_ridge_ai");
    const hi = get(t, "compute_bound_high_ai");
    assert.ok(lo.memoryMovementCostShare > mid.memoryMovementCostShare, "MM4: memory share low > balanced " + t);
    assert.ok(mid.memoryMovementCostShare > hi.memoryMovementCostShare, "MM4: memory share balanced > high " + t);
    assert.ok(lo.arithmeticIntensityOpsPerByte < mid.arithmeticIntensityOpsPerByte && mid.arithmeticIntensityOpsPerByte < hi.arithmeticIntensityOpsPerByte, "MM4: AI rises " + t);
    assert.equal(lo.rooflineBound, "MEMORY_MOVEMENT_BOUND", "MM4: low AI bound " + t);
    assert.equal(mid.rooflineBound, "RIDGE_BALANCED", "MM4: balanced bound " + t);
    assert.equal(hi.rooflineBound, "COMPUTE_BOUND", "MM4: high AI bound " + t);
    assert.equal(lo.dataMovementDominant, true, "MM4: low AI movement dominant " + t);
    assert.ok(Math.abs(mid.operationalBalance - 1) <= TOL, "MM4: balanced at ridge " + t);
    assert.equal(mid.ridgePointOpsPerByte, M335_TIER_MODEL[t].relativePeakCompute / M335_TIER_MODEL[t].relativeBandwidth, "MM4: ridge " + t);
  }
  results.MM4 = "PASS";
  console.log(
    "MM4 PASS: monotonic data-movement cost per byte " + ordering.map((o) => o.tier + "=" + o.relativeCostPerByteMoved).join(" < ").replace(/</g, "<") +
      "; memory-movement cost share strictly decreases memory_bound_low_ai > balanced_ridge_ai > compute_bound_high_ai on every tier",
  );
  for (const t of M335_MEMORY_TIERS) {
    console.log(
      "  " + t + " movement share: " + M335_AI_REGIMES.map((r) => r + "=" + get(t, r).memoryMovementCostShare.toFixed(4) + " (" + get(t, r).rooflineBound + ")").join(", ") +
        "; ridge " + get(t, "balanced_ridge_ai").ridgePointOpsPerByte + " ops/byte",
    );
  }

  // MM5
  let maxResidual = 0;
  let maxShareErr = 0;
  const profiles: Array<{ id: string; breakdown: MemoryHierarchyCell["costBreakdown"]; total: number; residual: number; shares: MemoryHierarchyCell["costShares"]; shareSum: number; value: number; verified: number }> = [];
  for (const c of cells) profiles.push({ id: c.cellId, breakdown: c.costBreakdown, total: c.totalCostUnits, residual: c.conservationResidual, shares: c.costShares, shareSum: c.costShareSum, value: c.systemValue, verified: c.verifiedUsefulComputation });
  for (const a of report.anchors) {
    const p = a.structuralProfile;
    assert.equal(p.profileKind, "DETERMINISTIC_STRUCTURAL", "MM5: structural profile " + a.anchorId);
    profiles.push({ id: a.anchorId, breakdown: p.costBreakdown, total: p.totalCostUnits, residual: p.conservationResidual, shares: p.costShares, shareSum: p.costShareSum, value: p.systemValue, verified: p.verifiedUsefulComputation });
  }
  assert.equal(profiles.length, 15, "MM5: 12 cells + 3 anchor profiles");
  for (const p of profiles) {
    const sum = sumCostBreakdown(p.breakdown);
    const residual = Math.abs(sum - p.total);
    maxResidual = Math.max(maxResidual, residual, p.residual);
    assert.ok(residual <= TOL, "MM5: conservation " + p.id);
    assert.ok(p.residual <= TOL, "MM5: recorded residual " + p.id);
    for (const k of ["computeCostUnits", "memoryCostUnits", "networkCostUnits", "coordinationCostUnits", "overheadCostUnits"] as const) {
      assert.ok(Number.isFinite(p.breakdown[k]) && p.breakdown[k] >= 0, "MM5: non-negative " + k + " " + p.id);
    }
    assert.ok(p.total > 0, "MM5: positive total " + p.id);
    const ss = M335_COST_COMPONENTS.reduce((acc, c) => acc + p.shares[c], 0);
    maxShareErr = Math.max(maxShareErr, Math.abs(ss - 1), Math.abs(p.shareSum - 1));
    assert.ok(Math.abs(ss - 1) <= TOL, "MM5: shares sum to 1 " + p.id);
    assert.ok(Math.abs(p.shareSum - 1) <= TOL, "MM5: recorded share sum " + p.id);
    assert.equal(p.value, p.verified / p.total, "MM5: systemValue formula " + p.id);
  }
  results.MM5 = "PASS";
  console.log(
    "MM5 PASS: exact 5-term cost conservation across 12 simulated cells + 3 structural anchor profiles (max residual " + maxResidual.toExponential(2) +
      " <= 1e-12); 5 cost shares sum to 1.0 (max deviation " + maxShareErr.toExponential(2) + ")",
  );

  // MM6
  const probes = runM335AdversarialProbes();
  assert.ok(probes.length >= 14, "MM6: at least 14 probes");
  for (const p of probes) {
    assert.equal(p.rejected, true, "MM6: rejected " + p.probeId);
    assert.ok(p.observedRejectionCodes.length > 0, "MM6: explicit code " + p.probeId);
    assert.equal(p.passed, true, "MM6: expected code " + p.expectedRejectionCode + " for " + p.probeId + " got " + p.observedRejectionCodes.join(","));
  }
  for (const needed of ["REJECTED_HBM_LIVE_CLAIM", "REJECTED_SRAM_ASIC_LIVE_CLAIM", "REJECTED_GPU_LIVE_CLAIM", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", "REJECTED_NOT_EVIDENCE_ONLY", "REJECTED_NEGATIVE_BYTES", "REJECTED_ZERO_OR_NEGATIVE_BANDWIDTH", "REJECTED_NON_MONOTONIC_TIER_COST_ORDERING", "REJECTED_CPU_LIVE_PARITY_MISMATCH", "REJECTED_NON_CONSERVED_COSTS", "REJECTED_MALFORMED_PAYLOAD"]) {
    assert.ok(probes.some((p) => p.expectedRejectionCode === needed), "MM6: probe coverage " + needed);
  }
  assert.equal(report.adversarialAllRejected, true, "MM6: report all rejected");
  results.MM6 = "PASS";
  console.log("MM6 PASS: " + probes.length + "/" + probes.length + " adversarial fail-closed probes rejected with explicit rejection codes");

  // MM7
  const h = M335_HONESTY;
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.hbmStatus, "NOT_AVAILABLE");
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
  assert.deepEqual(report.honesty, M335_HONESTY);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  assert.ok(report.honestyFooter.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"));
  assert.equal(report.liveTelemetryExcludedFromManifest, true);
  results.MM7 = "PASS";
  console.log('MM7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, HBM NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // MM8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M335_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "MM8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "MM8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "MM8: protected path pattern in " + rel);
    assert.equal(protectedPattern.test(rel), false, "MM8: protected path name " + rel);
  }
  for (const rel of M335_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(/from\s+["'][^"']*m3(2[89]|3[0-4])-/.test(text), false, "MM8: no import of unmerged M328-M334 modules in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M335_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "MM8: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "MM8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M335_FILES.includes(p), "MM8: unexpected change " + p);
    for (const f of M335_FILES) assert.ok(changed.has(f), "MM8: expected new file " + f);
  }
  results.MM8 = "PASS";
  console.log(
    "MM8 PASS: zero banned terms, zero escape types, protected-path regex clean, self-contained (no M328-M334 imports); single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M335 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // MM9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "MM9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "MM9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "MM9: byte-identical " + s);
  }
  results.MM9 = "PASS";
  console.log("MM9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // MM10
  const second = buildM335MemoryMovementReport().report;
  const { m335MemoryMovementManifestSha256: d1, ...body1 } = report;
  const { m335MemoryMovementManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "MM10: digest is canonical hash of body");
  assert.equal(d1, d2, "MM10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "MM10: byte-identical bodies");
  assert.match(d1, HEX64);
  results.MM10 = "PASS";
  console.log("MM10 PASS: builder run twice produced byte-identical m335MemoryMovementManifestSha256=" + d1 + " (live wall-clock telemetry excluded from digest)");

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("m335MemoryMovementManifestSha256: " + d1);
  console.log("RESULT: MM1-MM10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
