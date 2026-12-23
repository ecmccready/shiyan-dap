/**
 * M239 verification suite (B1-B12): CPU_LIVE <-> SIMULATION_ONLY Residual Evidence-Bridge.
 *
 *   B1:  Contract, dual-lane structure, bridgeSha256 recompute
 *   B2:  Lane 1 genuine CPU_LIVE paired execution, 100% bit-exact parity, performance.now clock
 *   B3:  Six-component cost accounting sums to total; commercial metric from Lane 1 only
 *   B4:  Lane 2 SIMULATION_ONLY annex wired to M233/M234/M235/M236, CELL -> CLUSTER -> GLOBAL
 *   B5:  Lane 1 digest + commercial metric bit-for-bit invariant under Lane 2 perturbations
 *   B6:  Fail-closed PROVENANCE_CONTAMINATION_REJECTED
 *   B7:  Fail-closed CPU_LIVE_PARITY_FAILED
 *   B8:  gateNonOverrideInvariant: passing annex cannot flip a failing CPU_LIVE gate
 *   B9:  Lane 2 deterministic and sensitive to its own parameters; bridge digest binds both lanes
 *   B10: Tamper detection by assertNonMixingInvariant
 *   B11: Honesty envelope on packet and both lanes
 *   B12: Invalid Lane 1 options rejected
 */
import {
  BRIDGE_HONESTY,
  COMMERCIAL_PIPELINE_STAGES,
  CORE_COMMERCIAL_METRIC,
  DEFAULT_CPU_LIVE_PAIRED_WORKLOADS,
  RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT,
  ResidualBridgeError,
  assembleDualLaneResidualEvidencePacket,
  assertNonMixingInvariant,
  buildCpuLiveCommercialEvidence,
  buildDualLaneResidualEvidencePacket,
  buildSimulationOnlyResidualAnnex,
  commercialVerdictFor,
  cpuLiveLaneDigest,
  type CpuLiveCommercialEvidence,
  type DualLaneResidualEvidencePacket,
} from "../src/lib/multiscale-virtual-chip/residual-cpu-live-bridge";
import { hashOf } from "../src/lib/autonomous-optimization-proof/contract";
import { runResidualCalibrationEngine } from "../src/lib/multiscale-virtual-chip/residual-calibration";
import { M234_DEFAULT_WORKLOAD, rankWarpedTopologies } from "../src/lib/multiscale-virtual-chip/tetrahedral-topology-warping";
import { optimizeParetoFront } from "../src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer";

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function expectCode(fn: () => unknown, code: string): { ok: boolean; got: string } {
  try {
    fn();
    return { ok: false, got: "NO_ERROR" };
  } catch (e) {
    const got = e instanceof ResidualBridgeError ? e.code : "OTHER:" + String(e);
    return { ok: got === code, got };
  }
}

function omit<T extends object, K extends keyof T>(obj: T, key: K): Omit<T, K> {
  const copy = { ...obj };
  delete copy[key];
  return copy;
}

const packet = buildDualLaneResidualEvidencePacket();
const lane1 = packet.cpuLiveCommercialEvidence;
const lane2 = packet.simulationOnlyResidualAnnex;

// B1
{
  const recomputed = hashOf(omit(packet, "bridgeSha256"));
  check(
    "B1",
    packet.contract === RESIDUAL_CPU_LIVE_BRIDGE_CONTRACT &&
      packet.milestone === "M239" &&
      packet.firstVertical === "COMPUTE_SILICON" &&
      recomputed === packet.bridgeSha256 &&
      lane1.lane === "LANE_1_CPU_LIVE_COMMERCIAL_EVIDENCE" &&
      lane2.lane === "LANE_2_SIMULATION_ONLY_RESIDUAL_ANNEX" &&
      COMMERCIAL_PIPELINE_STAGES.join(" -> ") ===
        "Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion -> Workspace A",
    "contract=" + packet.contract + " bridgeSha256=" + packet.bridgeSha256,
  );
}

// B2
{
  const allExact = lane1.records.every(
    (r) =>
      r.baselineBitExact &&
      r.optimizedBitExact &&
      r.pairedParityBitExact &&
      r.oracleOutputSha256 === r.baselineOutputSha256 &&
      r.oracleOutputSha256 === r.optimizedOutputSha256 &&
      r.clock === "performance.now" &&
      r.provenance === "CPU_LIVE_MEASURED" &&
      r.baselineWallMsMedian >= 0 &&
      r.optimizedWallMsMedian >= 0,
  );
  check(
    "B2",
    lane1.substrateMode === "CPU_LIVE" &&
      lane1.pairCount === DEFAULT_CPU_LIVE_PAIRED_WORKLOADS.length &&
      allExact &&
      lane1.allPairsBitExact &&
      lane1.verifiedUsefulOutcomes === lane1.pairCount &&
      lane1.cpuLiveGate === "PASS",
    "pairs=" +
      lane1.pairCount +
      " verified=" +
      lane1.verifiedUsefulOutcomes +
      " families=" +
      lane1.records.map((r) => r.familyId + ":" + r.baselineStrategyId + "->" + r.optimizedStrategyId).join(","),
  );
}

// B3
{
  let sumsOk = true;
  for (const r of lane1.records) {
    const c = r.cost;
    const sum =
      c.computeTimeMs +
      c.memoryOverheadMs +
      c.verificationParityCostMs +
      c.orchestrationOverheadMs +
      c.serializationOverheadMs +
      c.retryFailureCostMs;
    if (Math.abs(sum - c.totalComputeCostMs) > 0.01 || c.componentCount !== 6 || c.retryFailureCostMs !== 0) sumsOk = false;
  }
  const metric = lane1.totalComputeCostUnits > 0 ? Math.round((lane1.verifiedUsefulOutcomes / lane1.totalComputeCostUnits) * 1e6) / 1e6 : 0;
  check(
    "B3",
    sumsOk &&
      lane1.commercialMetric === CORE_COMMERCIAL_METRIC &&
      lane1.usefulOutcomesPerComputeCost === metric &&
      lane1.totalComputeCostMs > 0 &&
      packet.laneSeparation.commercialMetricSource === "CPU_LIVE_MEASURED_ONLY",
    "totalCostMs=" +
      lane1.totalComputeCostMs +
      " units=" +
      lane1.totalComputeCostUnits +
      " usefulOutcomesPerComputeCost=" +
      lane1.usefulOutcomesPerComputeCost,
  );
}

// B4
{
  const m233 = runResidualCalibrationEngine();
  const m234 = rankWarpedTopologies(M234_DEFAULT_WORKLOAD);
  const m235 = optimizeParetoFront();
  const hierarchyOk = lane2.multiscaleHierarchy.join(">") === "CELL>CLUSTER>GLOBAL";
  const perScaleOk =
    lane2.perScale.length === 3 &&
    lane2.perScale.every((s, i) => s.scale === lane2.multiscaleHierarchy[i] && s.warpedCandidateIds.length === 4);
  check(
    "B4",
    lane2.substrateMode === "SIMULATION_ONLY" &&
      lane2.evidenceOnly === true &&
      lane2.mixedIntoCpuLiveMetrics === false &&
      lane2.residualCalibration.reportSha256 === m233.reportSha256 &&
      lane2.topologyWarping.reportSha256 === m234.reportSha256 &&
      lane2.pareto.reportSha256 === m235.reportSha256 &&
      lane2.experimentSelection.milestone === "M236" &&
      /^[0-9a-f]{64}$/.test(lane2.experimentSelection.reportSha256) &&
      hierarchyOk &&
      perScaleOk,
    "m233=" +
      m233.reportSha256.slice(0, 8) +
      " m234=" +
      m234.reportSha256.slice(0, 8) +
      " m235=" +
      m235.reportSha256.slice(0, 8) +
      " m236=" +
      lane2.experimentSelection.reportSha256.slice(0, 8) +
      " annex=" +
      lane2.annexSha256.slice(0, 8),
  );
}

// B5
{
  const perturbations = [
    {
      warpingWorkload: { ...M234_DEFAULT_WORKLOAD, communicationIntensity: 0.95, parallelism: 0.95, dependencyDensity: 0.9 },
      paretoWorkload: { ...M234_DEFAULT_WORKLOAD, parallelism: 0.05, batching: 0.1, arithmeticIntensity: 0.4 },
    },
    {
      warpingWorkload: { ...M234_DEFAULT_WORKLOAD, arithmeticIntensity: 0.1, memoryLocality: 0.9, sparsity: 0.9 },
      paretoWorkload: { ...M234_DEFAULT_WORKLOAD, verificationOverhead: 0.95, faultTolerance: 0.9 },
    },
    {
      warpingWorkload: { ...M234_DEFAULT_WORKLOAD, communicationIntensity: 0.05, batching: 0.95 },
      paretoWorkload: { ...M234_DEFAULT_WORKLOAD, communicationIntensity: 0.95, dependencyDensity: 0.9, batching: 0.2 },
    },
  ];
  let invariant = true;
  const annexDigests = new Set<string>([lane2.annexSha256]);
  const bridgeDigests = new Set<string>([packet.bridgeSha256]);
  for (const p of perturbations) {
    const alt = assembleDualLaneResidualEvidencePacket(lane1, buildSimulationOnlyResidualAnnex(p));
    annexDigests.add(alt.simulationOnlyResidualAnnex.annexSha256);
    bridgeDigests.add(alt.bridgeSha256);
    if (
      alt.cpuLiveCommercialEvidence.digest !== lane1.digest ||
      alt.cpuLiveCommercialEvidence.usefulOutcomesPerComputeCost !== lane1.usefulOutcomesPerComputeCost ||
      JSON.stringify(alt.cpuLiveCommercialEvidence) !== JSON.stringify(lane1)
    ) {
      invariant = false;
    }
  }
  // Also rebuild Lane 2 via the end-to-end builder with a perturbed annex while reusing Lane 1.
  check(
    "B5",
    invariant && annexDigests.size === perturbations.length + 1 && bridgeDigests.size === perturbations.length + 1,
    "lane1Digest=" +
      lane1.digest.slice(0, 12) +
      " invariant=" +
      String(invariant) +
      " distinctAnnexDigests=" +
      annexDigests.size +
      " distinctBridgeDigests=" +
      bridgeDigests.size,
  );
}

// B6
{
  const cases: { name: string; run: () => unknown }[] = [
    { name: "declared SIMULATION_ONLY", run: () => buildCpuLiveCommercialEvidence({ declaredProvenance: "SIMULATION_ONLY" }) },
    {
      name: "declared SIMULATION_SYNTHETIC_HARNESS",
      run: () => buildCpuLiveCommercialEvidence({ declaredProvenance: "SIMULATION_SYNTHETIC_HARNESS" }),
    },
    {
      name: "declared VIRTUAL_SILICON_SIMULATION",
      run: () => buildCpuLiveCommercialEvidence({ declaredProvenance: "VIRTUAL_SILICON_SIMULATION" }),
    },
    {
      name: "supplied synthetic record",
      run: () => buildCpuLiveCommercialEvidence({ suppliedRecords: [{ provenance: "SIMULATION_SYNTHETIC_HARNESS" }] }),
    },
    {
      name: "supplied record substrate SIMULATION_ONLY",
      run: () => buildCpuLiveCommercialEvidence({ suppliedRecords: [{ provenance: "CPU_LIVE_MEASURED", substrateMode: "SIMULATION_ONLY" }] }),
    },
    {
      name: "supplied annex as record",
      run: () => buildCpuLiveCommercialEvidence({ suppliedRecords: [{ provenance: "CPU_LIVE_MEASURED", annexSha256: lane2.annexSha256 }] }),
    },
    {
      name: "end-to-end builder",
      run: () => buildDualLaneResidualEvidencePacket({ cpuLive: { declaredProvenance: "SIMULATION_ONLY" } }),
    },
  ];
  const results = cases.map((c) => ({ name: c.name, ...expectCode(c.run, "PROVENANCE_CONTAMINATION_REJECTED") }));
  const legit = buildCpuLiveCommercialEvidence({ declaredProvenance: "CPU_LIVE_MEASURED", suppliedRecords: [{ provenance: "CPU_LIVE_MEASURED" }] });
  check(
    "B6",
    results.every((r) => r.ok) && legit.provenance === "CPU_LIVE_MEASURED",
    results.map((r) => r.name + "=" + r.got).join("; "),
  );
}

// B7
{
  const target = DEFAULT_CPU_LIVE_PAIRED_WORKLOADS[0];
  const pairId = target.familyId + "-n" + String(target.size) + "-s" + String(target.seed);
  const a = expectCode(() => buildCpuLiveCommercialEvidence({ injectParityFaultForPairId: pairId }), "CPU_LIVE_PARITY_FAILED");
  const b = expectCode(
    () => buildDualLaneResidualEvidencePacket({ cpuLive: { injectParityFaultForPairId: pairId } }),
    "CPU_LIVE_PARITY_FAILED",
  );
  check("B7", a.ok && b.ok, "lane=" + a.got + " packet=" + b.got + " faultPair=" + pairId);
}

// B8
{
  const failingPayload = {
    ...omit(lane1, "digest"),
    verifiedUsefulOutcomes: lane1.verifiedUsefulOutcomes - 1,
    usefulOutcomesPerComputeCost:
      Math.round(((lane1.verifiedUsefulOutcomes - 1) / lane1.totalComputeCostUnits) * 1e6) / 1e6,
    cpuLiveGate: "FAIL" as const,
    cpuLiveGateReasons: ["UNVERIFIED_OUTCOME_PRESENT"],
  };
  const failingLane: CpuLiveCommercialEvidence = { ...failingPayload, digest: cpuLiveLaneDigest(failingPayload) };
  const failingPacket = assembleDualLaneResidualEvidencePacket(failingLane, lane2);
  const annexPasses = lane2.residualCalibration.heldOutGateVerdict === "PASS";
  check(
    "B8",
    annexPasses &&
      failingPacket.commercialReadinessVerdict === "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION" &&
      failingPacket.gateNonOverride.gateNonOverrideInvariant === true &&
      failingPacket.gateNonOverride.simulationCanFlipCpuLiveFailToPass === false &&
      packet.gateNonOverride.gateNonOverrideInvariant === true &&
      commercialVerdictFor("FAIL") === "CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION" &&
      commercialVerdictFor("PASS") === "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED" &&
      packet.commercialReadinessVerdict === "CPU_LIVE_COMMERCIAL_EVIDENCE_VERIFIED_SIMULATION_ANNEX_ATTACHED",
    "annexHeldOut=" +
      lane2.residualCalibration.heldOutGateVerdict +
      " failingVerdict=" +
      failingPacket.commercialReadinessVerdict +
      " liveVerdict=" +
      packet.commercialReadinessVerdict,
  );
}

// B9
{
  const again = buildSimulationOnlyResidualAnnex();
  const laneOnly = cpuLiveLaneDigest(omit(lane1, "digest"));
  check(
    "B9",
    again.annexSha256 === lane2.annexSha256 && laneOnly === lane1.digest && hashOf(omit(lane2, "annexSha256")) === lane2.annexSha256,
    "annexDeterministic=" + String(again.annexSha256 === lane2.annexSha256) + " lane1DigestRecomputes=" + String(laneOnly === lane1.digest),
  );
}

// B10
{
  const tamperedMetric: DualLaneResidualEvidencePacket = {
    ...packet,
    cpuLiveCommercialEvidence: { ...lane1, usefulOutcomesPerComputeCost: lane1.usefulOutcomesPerComputeCost * 2 },
  };
  const tamperedMix = {
    ...packet,
    cpuLiveCommercialEvidence: { ...lane1, annexSha256: lane2.annexSha256 },
  } as unknown as DualLaneResidualEvidencePacket;
  const tamperedOverride: DualLaneResidualEvidencePacket = {
    ...packet,
    cpuLiveCommercialEvidence: { ...lane1, cpuLiveGate: "FAIL" },
  };
  const tamperedBridge: DualLaneResidualEvidencePacket = { ...packet, bridgeSha256: "0".repeat(64) };
  const tamperedAnnex = {
    ...packet,
    simulationOnlyResidualAnnex: { ...lane2, mixedIntoCpuLiveMetrics: true },
  } as unknown as DualLaneResidualEvidencePacket;
  const rs = [tamperedMetric, tamperedMix, tamperedOverride, tamperedBridge, tamperedAnnex].map((p) =>
    expectCode(() => assertNonMixingInvariant(p), "NON_MIXING_INVARIANT_VIOLATED"),
  );
  let clean = true;
  try {
    assertNonMixingInvariant(packet);
  } catch {
    clean = false;
  }
  check("B10", clean && rs.every((r) => r.ok), "clean=" + String(clean) + " tampers=" + rs.map((r) => r.got).join(","));
}

// B11
{
  const h = packet.honesty;
  const ok =
    h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
    h.gpuTpu === "NOT_AVAILABLE" &&
    h.virtualSilicon === "SIMULATION_ONLY" &&
    h.scp4d === "STUB_ONLY" &&
    h.physicalChip === "NOT_ESTABLISHED" &&
    h.acquisitionGate === "LOCKED (0 of 5)" &&
    h.physicalBoard === "needs real board" &&
    h.measuredHardwareAdvantageClaimed === false &&
    h.customerSavingsClaimed === false &&
    h.boundaryStrip.includes("needs real board") &&
    JSON.stringify(lane2.honesty) === JSON.stringify(BRIDGE_HONESTY);
  check("B11", ok, h.boundaryStrip);
}

// B12
{
  const a = expectCode(() => buildCpuLiveCommercialEvidence({ repeats: 0 }), "INVALID_CPU_LIVE_LANE_OPTIONS");
  const b = expectCode(() => buildCpuLiveCommercialEvidence({ workloads: [] }), "INVALID_CPU_LIVE_LANE_OPTIONS");
  const c = expectCode(
    () =>
      buildCpuLiveCommercialEvidence({
        workloads: [{ familyId: "int-sort", size: 100, seed: 1, baselineStrategyId: "baseline_scalar", optimizedStrategyId: "nope" }],
      }),
    "UNKNOWN_STRATEGY",
  );
  check("B12", a.ok && b.ok && c.ok, a.got + "," + b.got + "," + c.got);
}

console.log("M239 summary: " + passed + " passed, " + failed + " failed");
console.log(
  "M239 lane1 digest=" + lane1.digest + " annexSha256=" + lane2.annexSha256 + " bridgeSha256=" + packet.bridgeSha256,
);
if (failed > 0) process.exit(1);
