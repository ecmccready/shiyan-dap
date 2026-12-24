/**
 * M244 verification suite (C1-C10): Compute/Silicon commercial opportunity and unit-economics engine.
 *
 *   C1:  Contract, milestone, core metric agreement, six canonical presets
 *   C2:  Deterministic replay: identical commercialManifestSha256 across repeated invocations
 *   C3:  First-vertical 3-stage sequencing with strict vertical separation (no vertical deleted)
 *   C4:  7-stage customer pipeline contract; Virtual Silicon only as added evidence in Proof / Acceptance
 *   C5:  Lane 1 omitted => UNMEASURED_UNTIL_CUSTOMER_RUN, no fabricated metric, claimedAchievedSavings false
 *   C6:  Lane 1 CPU_LIVE customer-run measurement computes "Verified useful outcomes / Total compute cost" from Lane 1 only
 *   C7:  Lane 1 rejects SIMULATION_ONLY / GPU / TPU / FPGA / ASIC provenance and invalid measurements fail-closed
 *   C8:  Lane 2 SIMULATION_ONLY annex hydrates M233-M237 across six presets and CELL -> CLUSTER -> GLOBAL
 *   C9:  Gate non-override, acquisition gate LOCKED (0 of 5), anchor pinning, tamper rejection
 *   C10: Honesty boundary manifest + banned-term / any scan of the new files
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  COMPUTE_SILICON_COMMERCIAL_CONTRACT,
  CORE_UNIT_ECONOMICS_METRIC,
  ComputeSiliconCommercialError,
  assertCommercialNonMixing,
  evaluateComputeSiliconCommercial,
  verifyCommercialManifestIntegrity,
  type ComputeSiliconCommercialManifest,
  type ComputeSiliconCommercialOptions,
} from "../src/lib/multiscale-virtual-chip/compute-silicon-commercial";
import { WORKLOAD_PRESET_IDS } from "../src/lib/multiscale-virtual-chip/residual-workbench-infusion";

const ROOT = join(__dirname, "..");
const NEW_FILES = [
  "src/lib/multiscale-virtual-chip/compute-silicon-commercial.ts",
  "scripts/check-m244-compute-silicon-commercial.ts",
];

let passed = 0;
let failed = 0;
function check(id: string, ok: boolean, detail: string): void {
  if (ok) passed += 1;
  else failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + id + " " + detail);
}

function rejects(input: unknown, code?: string): boolean {
  try {
    evaluateComputeSiliconCommercial({ customerRun: input } as unknown as ComputeSiliconCommercialOptions);
    return false;
  } catch (err) {
    return err instanceof ComputeSiliconCommercialError && (code === undefined || err.code === code);
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function main(): void {
  const first = evaluateComputeSiliconCommercial();
  const second = evaluateComputeSiliconCommercial();

  // C1
  check(
    "C1",
    first.contract === COMPUTE_SILICON_COMMERCIAL_CONTRACT &&
      first.milestone === "M244" &&
      first.firstVertical === "COMPUTE_SILICON" &&
      first.coreUnitEconomicsMetric === "Verified useful outcomes / Total compute cost" &&
      CORE_UNIT_ECONOMICS_METRIC === first.coreUnitEconomicsMetric &&
      first.upstreamContracts.coreMetricAgrees &&
      first.readOnly === true &&
      WORKLOAD_PRESET_IDS.length === 6 &&
      first.unitEconomics.lane2.presetCount === 6,
    "contract=" +
      first.contract +
      " metric=\"" +
      first.coreUnitEconomicsMetric +
      "\" presets=" +
      WORKLOAD_PRESET_IDS.join(","),
  );

  // C2
  const presetRuns = WORKLOAD_PRESET_IDS.map((p) => evaluateComputeSiliconCommercial({ workloadPreset: p }));
  check(
    "C2",
    first.commercialManifestSha256 === second.commercialManifestSha256 &&
      verifyCommercialManifestIntegrity(first) &&
      presetRuns.every((m, i) => m.commercialManifestSha256 === evaluateComputeSiliconCommercial({ workloadPreset: WORKLOAD_PRESET_IDS[i] }).commercialManifestSha256),
    "commercialManifestSha256=" + first.commercialManifestSha256 + " replay identical across default and six presets",
  );

  // C3
  {
    const v = first.verticalSequencing;
    const ids = v.stages.map((s) => String(s.stage) + ":" + s.vertical + ":" + s.role);
    check(
      "C3",
      v.firstVertical === "COMPUTE_SILICON" &&
        v.strictVerticalSeparation &&
        v.verticalsDeleted === false &&
        v.stages.length === 3 &&
        ids[0] === "1:COMPUTE_SILICON:FRONT_PAGE_OWNER" &&
        ids[1] === "2:TELEMETRY_GOVERNANCE:HORIZONTAL_FROM_DAY_ONE" &&
        ids[2] === "3:PHYSICAL_AI_ROBOTICS:ADJACENT_REUSE_PATH" &&
        v.stages.every((s) => s.ownVerticalAreaPreserved && s.deleted === false) &&
        v.stages[0].positioning.includes("demonstrate repeatable, independently verified net compute improvement"),
      ids.join(" | "),
    );
  }

  // C4
  {
    const p = first.customerPipeline;
    const order = p.stages.map((s) => s.stage).join(">");
    const routes = new Map(p.stages.map((s) => [s.stage, s.routes.join(",")]));
    const vsStages = p.stages.filter((s) => s.virtualSiliconPresence === "ADDED_EVIDENCE_ONLY").map((s) => s.stage);
    const routesExist = p.stages.every((s) => s.routes.every((r) => {
      try {
        readFileSync(join(ROOT, "src/app" + (r === "/" ? "" : r) + "/page.tsx"));
        return true;
      } catch {
        return false;
      }
    }));
    check(
      "C4",
      p.stages.length === 7 &&
        order === "COMMERCIAL_ENTRY>WORKSPACE_A>WORKBENCH_B>PROOF>ACCEPTANCE>PAID_CONVERSION>WORKSPACE_A_EXPANSION" &&
        routes.get("COMMERCIAL_ENTRY") === "/,/marketplace" &&
        routes.get("WORKSPACE_A") === "/workbench" &&
        routes.get("WORKBENCH_B") === "/workbench/network,/loop" &&
        routes.get("PROOF") === "/workbench/proof" &&
        routes.get("ACCEPTANCE") === "/workbench/acceptance" &&
        routes.get("PAID_CONVERSION") === "/workbench/convert,/workbench/acquisition" &&
        routes.get("WORKSPACE_A_EXPANSION") === "/workbench" &&
        p.stages[6].next === "COMMERCIAL_ENTRY" &&
        p.closedLoop &&
        p.virtualSiliconStrengthensPipeline &&
        p.virtualSiliconSacrificesPipeline === false &&
        p.virtualSiliconAppearsOnlyAsAddedEvidenceInProofAndAcceptance &&
        vsStages.join(",") === "PROOF,ACCEPTANCE" &&
        routesExist,
      order + " vsSurfaces=" + vsStages.join(",") + " routesExist=" + String(routesExist),
    );
  }

  // C5
  {
    const l1 = first.unitEconomics.lane1;
    check(
      "C5",
      l1.substrate === "CPU_LIVE" &&
        l1.measurementStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        l1.lane1CommercialGate === "UNMEASURED" &&
        l1.verifiedUsefulOutcomes === null &&
        l1.totalComputeCostUsd === null &&
        l1.verifiedUsefulOutcomesPerUsd === null &&
        l1.claimedAchievedSavings === false &&
        l1.claimedRevenue === false &&
        first.readiness.commercialOpportunityStatus === "OPPORTUNITY_OPEN_UNMEASURED_UNTIL_CUSTOMER_RUN",
      "status=" + l1.measurementStatus + " metric=" + String(l1.verifiedUsefulOutcomesPerUsd) + " claimedAchievedSavings=" + String(l1.claimedAchievedSavings),
    );
  }

  // C6
  {
    const run = evaluateComputeSiliconCommercial({
      customerRun: { verifiedUsefulOutcomes: 42, totalComputeCostUsd: 3.5, substrate: "CPU_LIVE", provenance: "CPU_LIVE_MEASURED", runId: "customer-run-001" },
    });
    const runAgain = evaluateComputeSiliconCommercial({
      customerRun: { verifiedUsefulOutcomes: 42, totalComputeCostUsd: 3.5, substrate: "CPU_LIVE", provenance: "CPU_LIVE_MEASURED", runId: "customer-run-001" },
    });
    const otherPreset = evaluateComputeSiliconCommercial({
      customerRun: { verifiedUsefulOutcomes: 42, totalComputeCostUsd: 3.5, substrate: "CPU_LIVE", provenance: "CPU_LIVE_MEASURED", runId: "customer-run-001" },
      workloadPreset: "memory-heavy",
    });
    const l1 = run.unitEconomics.lane1;
    check(
      "C6",
      l1.measurementStatus === "CUSTOMER_RUN_MEASURED_CPU_LIVE" &&
        l1.lane1CommercialGate === "PASS" &&
        l1.verifiedUsefulOutcomesPerUsd === 12 &&
        l1.claimedAchievedSavings === false &&
        run.readiness.commercialOpportunityStatus === "OPPORTUNITY_CPU_LIVE_CUSTOMER_RUN_RECORDED_ACQUISITION_LOCKED" &&
        run.commercialManifestSha256 === runAgain.commercialManifestSha256 &&
        l1.lane1Sha256 === otherPreset.unitEconomics.lane1.lane1Sha256 &&
        otherPreset.unitEconomics.lane2.annexSha256 !== run.unitEconomics.lane2.annexSha256 &&
        verifyCommercialManifestIntegrity(run),
      "metric=" + String(l1.verifiedUsefulOutcomesPerUsd) + " gate=" + l1.lane1CommercialGate + " lane1 digest independent of Lane 2 preset=" + String(l1.lane1Sha256 === otherPreset.unitEconomics.lane1.lane1Sha256),
    );
  }

  // C7
  {
    const cases: readonly [string, unknown][] = [
      ["simulationSubstrate", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "SIMULATION_ONLY" }],
      ["simulationProvenance", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", provenance: "SIMULATION_SYNTHETIC_HARNESS" }],
      ["virtualSiliconProvenance", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", provenance: "VIRTUAL_SILICON_SIMULATION" }],
      ["gpuSubstrate", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "GPU" }],
      ["tpuSubstrate", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "TPU" }],
      ["asicProvenance", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", provenance: "ASIC_MEASURED" }],
      ["fpgaProvenance", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", provenance: "FPGA_MEASURED" }],
      ["simulationMarker", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", evidenceOnly: true }],
      ["annexMarker", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1, substrate: "CPU_LIVE", riskAdjustedRelativeAdvantageA: 4.2 }],
      ["missingSubstrate", { verifiedUsefulOutcomes: 5, totalComputeCostUsd: 1 }],
    ];
    const provenanceResults = cases.map(([name, input]) => [name, rejects(input, "LANE1_PROVENANCE_REJECTED")] as const);
    const invalidResults: readonly [string, boolean][] = [
      ["negativeOutcomes", rejects({ verifiedUsefulOutcomes: -1, totalComputeCostUsd: 1, substrate: "CPU_LIVE" }, "LANE1_INVALID_MEASUREMENT")],
      ["fractionalOutcomes", rejects({ verifiedUsefulOutcomes: 1.5, totalComputeCostUsd: 1, substrate: "CPU_LIVE" }, "LANE1_INVALID_MEASUREMENT")],
      ["zeroCost", rejects({ verifiedUsefulOutcomes: 1, totalComputeCostUsd: 0, substrate: "CPU_LIVE" }, "LANE1_INVALID_MEASUREMENT")],
      ["nanCost", rejects({ verifiedUsefulOutcomes: 1, totalComputeCostUsd: Number.NaN, substrate: "CPU_LIVE" }, "LANE1_INVALID_MEASUREMENT")],
      ["arrayInput", rejects([], "LANE1_INVALID_MEASUREMENT")],
    ];
    let unknownPresetRejected = false;
    try {
      evaluateComputeSiliconCommercial({ workloadPreset: "not-a-preset" });
    } catch (err) {
      unknownPresetRejected = err instanceof ComputeSiliconCommercialError && err.code === "UNKNOWN_WORKLOAD_PRESET";
    }
    const zero = evaluateComputeSiliconCommercial({ customerRun: { verifiedUsefulOutcomes: 0, totalComputeCostUsd: 2, substrate: "CPU_LIVE" } });
    check(
      "C7",
      provenanceResults.every(([, ok]) => ok) &&
        invalidResults.every(([, ok]) => ok) &&
        unknownPresetRejected &&
        zero.unitEconomics.lane1.lane1CommercialGate === "FAIL" &&
        zero.readiness.commercialOpportunityStatus === "OPPORTUNITY_CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION",
      provenanceResults.map(([n, ok]) => n + "=" + String(ok)).join(" ") +
        " " +
        invalidResults.map(([n, ok]) => n + "=" + String(ok)).join(" ") +
        " unknownPreset=" +
        String(unknownPresetRejected) +
        " zeroOutcomesGate=" +
        zero.unitEconomics.lane1.lane1CommercialGate,
    );
  }

  // C8
  {
    const l2 = first.unitEconomics.lane2;
    const scales = l2.multiscaleHierarchy.join(">");
    const perPresetScales = l2.presets.every(
      (p) => p.perScale.map((s) => s.scale).join(">") === "CELL>CLUSTER>GLOBAL" && p.perScale.every((s) => s.warpedCandidates.length === 4),
    );
    const finite = [l2.m233.riskAdjustedRelativeAdvantageA, l2.m235.hypervolume5d, l2.m236.informationGainRatio, l2.m237.riskAdjustedRelativeAdvantageA].every(
      (x) => Number.isFinite(x),
    );
    check(
      "C8",
      l2.mode === "SIMULATION_ONLY" &&
        l2.evidenceOnly === true &&
        l2.mixedIntoCpuLiveMetrics === false &&
        l2.gateNonOverrideInvariant === true &&
        l2.role === "ADDED_EVIDENCE_IN_PROOF_AND_ACCEPTANCE_ONLY" &&
        scales === "CELL>CLUSTER>GLOBAL" &&
        perPresetScales &&
        l2.presetCount === 6 &&
        l2.allPresetInfusionDigestsVerified &&
        l2.m233.milestone === "M233" &&
        l2.m234.milestone === "M234" &&
        l2.m235.milestone === "M235" &&
        l2.m236.milestone === "M236" &&
        l2.m237.milestone === "M237" &&
        l2.m237.familyCount === 6 &&
        l2.m237.disjoint &&
        l2.m235.verificationOverheadFloor > 0 &&
        finite,
      "mode=" +
        l2.mode +
        " scales=" +
        scales +
        " presets=" +
        String(l2.presetCount) +
        " M233 gate=" +
        l2.m233.heldOutGateVerdict +
        " A=" +
        String(l2.m233.riskAdjustedRelativeAdvantageA) +
        " M234 winner=" +
        l2.m234.warpedWinner +
        " M235 hv=" +
        String(l2.m235.hypervolume5d) +
        " floor=" +
        String(l2.m235.verificationOverheadFloor) +
        " M236 ratio=" +
        String(l2.m236.informationGainRatio) +
        " M237 verdict=" +
        l2.m237.verdict +
        " families=" +
        String(l2.m237.familyCount) +
        " A=" +
        String(l2.m237.riskAdjustedRelativeAdvantageA),
    );
  }

  // C9
  {
    const unmeasured = first;
    const failing = evaluateComputeSiliconCommercial({ customerRun: { verifiedUsefulOutcomes: 0, totalComputeCostUsd: 2, substrate: "CPU_LIVE" } });
    const lane2Passes = unmeasured.unitEconomics.lane2.m233.heldOutGateVerdict === "PASS";
    const gate = unmeasured.readiness.acquisitionGate;
    const a = unmeasured.anchors;

    const tamperedStatus = clone(unmeasured) as { readiness: { commercialOpportunityStatus: string } } & ComputeSiliconCommercialManifest;
    tamperedStatus.readiness.commercialOpportunityStatus = "OPPORTUNITY_CPU_LIVE_CUSTOMER_RUN_RECORDED_ACQUISITION_LOCKED";
    const tamperedGate = clone(failing) as unknown as { unitEconomics: { lane1: { lane1CommercialGate: string } } } & ComputeSiliconCommercialManifest;
    tamperedGate.unitEconomics.lane1.lane1CommercialGate = "PASS";
    const tamperedAcq = clone(unmeasured);
    (tamperedAcq.readiness.acquisitionGate as { status: string }).status = "UNLOCKED";
    const tamperedMix = clone(unmeasured) as unknown as { unitEconomics: { lane1: Record<string, unknown> } } & ComputeSiliconCommercialManifest;
    tamperedMix.unitEconomics.lane1.riskAdjustedRelativeAdvantageA = 4.2;
    const tamperedMetric = clone(evaluateComputeSiliconCommercial({ customerRun: { verifiedUsefulOutcomes: 10, totalComputeCostUsd: 2, substrate: "CPU_LIVE" } })) as unknown as {
      unitEconomics: { lane1: { verifiedUsefulOutcomesPerUsd: number } };
    } & ComputeSiliconCommercialManifest;
    tamperedMetric.unitEconomics.lane1.verifiedUsefulOutcomesPerUsd = 999;

    const tamperRejected = [tamperedStatus, tamperedGate, tamperedAcq, tamperedMix, tamperedMetric].map((m) => {
      try {
        assertCommercialNonMixing(m);
        return false;
      } catch (err) {
        return err instanceof ComputeSiliconCommercialError;
      }
    });

    check(
      "C9",
      lane2Passes &&
        unmeasured.readiness.lane1CommercialGate === "UNMEASURED" &&
        unmeasured.readiness.commercialOpportunityStatus === "OPPORTUNITY_OPEN_UNMEASURED_UNTIL_CUSTOMER_RUN" &&
        failing.readiness.commercialOpportunityStatus === "OPPORTUNITY_CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION" &&
        unmeasured.readiness.gateNonOverrideInvariant === true &&
        unmeasured.readiness.simulationCanOverrideUnmeasuredOrFailingLane1 === false &&
        gate.status === "LOCKED" &&
        gate.metCriteria === 0 &&
        gate.totalCriteria === 5 &&
        a.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
        a.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
        a.anchorsPreserved &&
        tamperRejected.every((x) => x),
      "lane2M233=" +
        unmeasured.unitEconomics.lane2.m233.heldOutGateVerdict +
        " unmeasuredStatus=" +
        unmeasured.readiness.commercialOpportunityStatus +
        " failingStatus=" +
        failing.readiness.commercialOpportunityStatus +
        " acquisition=" +
        gate.label +
        " archive=" +
        a.archiveRootDigest +
        " modelRef=" +
        a.portableModelRefDigest +
        " tamperRejected=" +
        tamperRejected.map(String).join(","),
    );
  }

  // C10
  {
    const h = first.honesty;
    const banned = [
      new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
      new RegExp("diag" + "nos", "i"),
      new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
      new RegExp(":\\s*" + "an" + "y" + "\\b"),
      new RegExp("\\bas " + "an" + "y" + "\\b"),
      new RegExp("<" + "an" + "y" + ">"),
    ];
    let hits = 0;
    for (const f of NEW_FILES) {
      const text = readFileSync(join(ROOT, f), "utf8");
      for (const re of banned) if (re.test(text)) hits += 1;
    }
    const honestyOk =
      h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      h.cpuSoleLiveCustomerSubstrate === true &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.virtualSilicon === "SIMULATION_ONLY" &&
      h.scp4d === "STUB_ONLY" &&
      h.physicalChip === "NOT_ESTABLISHED" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.physicalBoard === "needs real board" &&
      h.measuredHardwareAdvantageClaimed === false &&
      h.achievedSavingsClaimed === false &&
      h.revenueClaimed === false;
    check("C10", honestyOk && hits === 0, "honesty manifest intact, banned-term/any hits " + String(hits));
  }

  console.log("M244 commercialManifestSha256=" + first.commercialManifestSha256);
  console.log("M244 RESULT: " + String(passed) + "/" + String(passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
