/**
 * M240 verification suite (I1-I10): read-only Workbench network-effect residual infusion route.
 * SIMULATION_ONLY; no measured hardware advantage is claimed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as routeModule from "../src/app/api/v1/orchestrator/residual-workbench-infusion/route";
import {
  COORDINATION_FRAMING,
  RESIDUAL_WORKBENCH_INFUSION_CONTRACT,
  WORKLOAD_PRESET_IDS,
  composeResidualWorkbenchInfusion,
  verifyInfusionIntegrity,
  type ResidualWorkbenchInfusionManifest,
} from "../src/lib/multiscale-virtual-chip/residual-workbench-infusion";
import { selfOptimizeVirtualChip } from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { runResidualCalibrationEngine } from "../src/lib/multiscale-virtual-chip/residual-calibration";
import { rankWarpedTopologies } from "../src/lib/multiscale-virtual-chip/tetrahedral-topology-warping";
import { optimizeParetoFront } from "../src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer";
import {
  buildExperimentPool,
  compareActiveVsSequential,
} from "../src/lib/multiscale-virtual-chip/recursive-experiment-selector";
import { ENDOGENOUS_ANT_ACTOR_IDS } from "../src/lib/workbench-network-effect/contract";
import { runDefaultIndependentWorkloadValidation } from "../src/lib/multiscale-virtual-chip/independent-workload-validation";
import { hashOf } from "../src/lib/multiscale-virtual-chip/contract";

let passed = 0;
let failed = 0;
function check(id: string, condition: boolean, message: string): void {
  if (condition) {
    passed += 1;
    console.log("PASS " + id + ": " + message);
  } else {
    failed += 1;
    console.log("FAIL " + id + ": " + message);
  }
}

const ROOT = join(__dirname, "..");
const BASE = "http://localhost/api/v1/orchestrator/residual-workbench-infusion";
const NEW_FILES = [
  "src/lib/multiscale-virtual-chip/residual-workbench-infusion.ts",
  "src/app/api/v1/orchestrator/residual-workbench-infusion/route.ts",
  "scripts/check-m240-residual-workbench-infusion.ts",
  "docs/m240-residual-workbench-infusion.md",
];

async function get(query: string): Promise<{ status: number; headers: Headers; body: Record<string, unknown> }> {
  const res = await routeModule.GET(new Request(BASE + query));
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

function isSha(v: unknown): boolean {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function near(a: number, b: number, tol = 1e-9): boolean {
  return Math.abs(a - b) <= tol;
}

async function main(): Promise<void> {
  const m = composeResidualWorkbenchInfusion("default");
  const state = m.workloadPreset.state;
  const src = m.residualSources;

  // I1: 5-actor ANT infusion composition
  const actorIds = m.antActorInfusions.map((a) => a.actorId);
  check(
    "I1",
    m.antActorInfusions.length === 5 &&
      ENDOGENOUS_ANT_ACTOR_IDS.every((id) => actorIds.includes(id)) &&
      new Set(actorIds).size === 5 &&
      m.antActorInfusions.every((a) => a.evidenceSubstrate === "SIMULATION_ONLY" && a.evidenceOnly && !a.mixedIntoCpuLiveMetrics && !a.overridesGate && isSha(a.infusionDigest)) &&
      m.antActorInfusions.find((a) => a.actorId === "MARKETPLACE_REGISTRY_K")?.residualSources.includes("M233") === true &&
      m.antActorInfusions.find((a) => a.actorId === "ACTOR_NETWORK_N")?.residualSources.includes("M234") === true &&
      m.antActorInfusions.find((a) => a.actorId === "WORKBENCH_B")?.residualSources.includes("M235") === true &&
      m.antActorInfusions.find((a) => a.actorId === "CONTROL_A")?.residualSources.includes("M236") === true &&
      m.infusionEdges.length === 5 &&
      m.infusionEdges.every((e) => e.status === "INFUSED_SIMULATION_EVIDENCE_NOT_CPU_LIVE_VERIFIED" && !e.countedAsVerifiedCpuLiveAntEdge && !e.overridesGate),
    "5-actor Endogenous ANT infusion composed (M233->Marketplace K, M234->Actor Network N, M235->Workbench B, M236->Control A, M232->Memory Archive M)",
  );

  // I2: canonical anchors preserved
  check(
    "I2",
    m.anchors.anchorsPreserved &&
      m.anchors.m225M226AnchorsAgree &&
      m.anchors.memoryArchive.archiveRootDigest.startsWith("33a3efb3") &&
      m.anchors.portableModel.portableModelRefDigest.startsWith("8cd9f51c") &&
      m.anchors.memoryArchive.datasetRepo === "shiyan-dap/founder-z" &&
      ["grok_bot", "grok_fast", "hy4_deep"].every((n) => (m.anchors.portableModel.family as readonly string[]).includes(n)),
    "canonical anchors preserved: archive root " + m.anchors.memoryArchive.archiveRootDigest.slice(0, 8) + ", portable model " + m.anchors.portableModel.portableModelRefDigest.slice(0, 8),
  );

  // I3: M233-M236 live telemetry mirrors direct module calls
  const d232 = selfOptimizeVirtualChip(state, 12);
  const d233 = runResidualCalibrationEngine();
  const d234 = rankWarpedTopologies(state);
  const d235 = optimizeParetoFront(state);
  const pool = buildExperimentPool(WORKLOAD_PRESET_IDS.map((id) => ({ workloadId: "preset-" + id, state: composeResidualWorkbenchInfusion(id).workloadPreset.state })));
  const d237 = runDefaultIndependentWorkloadValidation().report;
  const d236 = compareActiveVsSequential(pool, { incumbentWorkload: state });
  check(
    "I3",
    src.m232.selectedCandidate === d232.selected.scale + "/K" + String(d232.selected.topology) &&
      src.m233.engineReportSha256 === d233.reportSha256 &&
      src.m233.heldOutGateVerdict === d233.heldOutGate.verdict &&
      src.m234.reportSha256 === d234.reportSha256 &&
      src.m235.reportSha256 === d235.reportSha256 &&
      near(src.m235.hypervolume, d235.hypervolume.hypervolume) &&
      src.m236.comparisonSha256 === d236.comparisonSha256 &&
      near(src.m236.activeInfoGainNats, d236.activeCumulativeInfoGain, 1e-9) &&
      src.m233.epistemicUncertainty.heldOutPoints === 24 &&
      src.m233.epistemicUncertainty.allPointsShrunk &&
      src.m237.status === "PRESENT_ON_MAIN" &&
      src.m237.reportSha256 === d237.reportSha256 &&
      src.m237.verdict === d237.verdict &&
      src.m237.disjoint &&
      m.antActorInfusions.find((a) => a.actorId === "MARKETPLACE_REGISTRY_K")?.residualSources.includes("M237") === true,
    "M233-M236 telemetry mirrors direct calls (gate " + src.m233.heldOutGateVerdict + ", epistemic shrink " + src.m233.epistemicUncertainty.pointsShrunk + "/24); M237 independent validation " + src.m237.verdict + " A=" + src.m237.aggregateRiskAdjustedRelativeAdvantageA,
  );

  // I4: gate non-override + compounding telemetry
  const c = m.compoundingCoordinationTelemetry;
  check(
    "I4",
    c.gateNonOverrideInvariant === true &&
      m.commercial.gateNonOverrideInvariant === true &&
      c.activeResidualPillars === 5 && c.pendingResidualPillarIds.length === 0 &&
      c.verifiedAntEdges === 5 &&
      c.informationGainRatio > 1 &&
      c.calibrationGainRatio > 1 &&
      c.paretoHypervolume > 0 &&
      near(c.compoundingCoordinationFactor, (c.activeResidualPillars / 5) * c.informationGainRatio * c.calibrationGainRatio * c.paretoHypervolume, 1e-8),
    "compounding telemetry: pillars " + c.activeResidualPillars + ", verifiedAntEdges " + c.verifiedAntEdges + ", infoGainRatio " + c.informationGainRatio + ", calibrationGainRatio " + c.calibrationGainRatio + ", hypervolume " + c.paretoHypervolume + ", gateNonOverrideInvariant true",
  );

  // I5: coordination framing
  check(
    "I5",
    c.coordinationFraming === "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" &&
      COORDINATION_FRAMING === "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM" &&
      m.honesty.coordinationFraming === COORDINATION_FRAMING &&
      c.emergentHonestyScopeAgrees,
    "coordination framing COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM (agrees with M225)",
  );

  // I6: determinism and integrity
  const again = composeResidualWorkbenchInfusion("default");
  const digests = WORKLOAD_PRESET_IDS.map((id) => composeResidualWorkbenchInfusion(id).infusionSha256);
  const { infusionSha256, ...payload } = m;
  const tampered = { ...m, milestone: "M240" as const, readOnly: true as const, route: m.route, compoundingCoordinationTelemetry: { ...c, verifiedAntEdges: 99 } };
  check(
    "I6",
    isSha(infusionSha256) &&
      again.infusionSha256 === infusionSha256 &&
      hashOf(payload) === infusionSha256 &&
      verifyInfusionIntegrity(m) &&
      !verifyInfusionIntegrity(tampered as ResidualWorkbenchInfusionManifest) &&
      new Set(digests).size === WORKLOAD_PRESET_IDS.length,
    "infusionSha256 deterministic " + infusionSha256.slice(0, 12) + ", tamper detected, all " + WORKLOAD_PRESET_IDS.length + " presets distinct",
  );

  // I7: GET 200 + headers, all presets
  let allOk = true;
  for (const id of WORKLOAD_PRESET_IDS) {
    const r = await get("?workload=" + id);
    if (
      r.status !== 200 ||
      r.body.ok !== true ||
      r.body.contract !== RESIDUAL_WORKBENCH_INFUSION_CONTRACT ||
      r.body.infusionSha256 !== composeResidualWorkbenchInfusion(id).infusionSha256 ||
      r.headers.get("cache-control") !== "no-store" ||
      r.headers.get("x-shiyan-substrate") !== "SIMULATION_ONLY" ||
      r.headers.get("x-shiyan-evidence-only") !== "true" ||
      r.headers.get("x-shiyan-gate-non-override") !== "true"
    ) {
      allOk = false;
    }
  }
  const bare = await get("");
  check(
    "I7",
    allOk && bare.status === 200 && bare.body.infusionSha256 === infusionSha256 && routeModule.dynamic === "force-dynamic",
    "GET HTTP 200 with no-store / SIMULATION_ONLY / evidence-only / gate-non-override headers for default + all 6 presets",
  );

  // I8: fail-closed 400
  const bad = await Promise.all([get("?workload=unknown"), get("?foo=1"), get("?workload=default&extra=x"), get("?workload=default&workload=compute-dense"), get("?workload=")]);
  check(
    "I8",
    bad.every((r) => r.status === 400 && r.body.ok === false && r.headers.get("x-shiyan-gate-non-override") === "true"),
    "fail-closed HTTP 400 on unknown preset, unknown/extra params, duplicate and empty workload",
  );

  // I9: zero mutation handlers
  const exported = Object.keys(routeModule).sort();
  check(
    "I9",
    !exported.includes("POST") && !exported.includes("PUT") && !exported.includes("PATCH") && !exported.includes("DELETE") && exported.includes("GET"),
    "route exports GET only (mutation methods absent -> 405); exports: " + exported.join(","),
  );

  // I10: honesty flags + banned-term scan
  const h = m.honesty;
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
  const serial = composeResidualWorkbenchInfusion("serial-small");
  check(
    "I10",
    h.substrateMode === "SIMULATION_ONLY" &&
      h.evidenceOnly === true &&
      h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.virtualSilicon === "SIMULATION_ONLY" &&
      h.scp4d === "STUB_ONLY" &&
      h.physicalChipStatus === "NOT_ESTABLISHED" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.physicalBoardStatus === "needs real board" &&
      h.measuredHardwareAdvantageClaimed === false &&
      m.commercial.firstVertical === "COMPUTE_SILICON" &&
      m.commercial.coreValueMetric === "Verified useful outcomes / Total compute cost" &&
      m.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false &&
      serial.residualSources.m235.paretoStatus === "FEASIBLE_FRONT_EMPTY" &&
      serial.compoundingCoordinationTelemetry.paretoHypervolume === 0 &&
      hits === 0,
    "honesty envelope intact, COMPUTE_SILICON first vertical, serial-small Pareto fails closed (hypervolume 0), banned-term/any hits " + hits,
  );

  console.log("M240 RESULT: " + passed + "/" + (passed + failed) + " PASS");
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
