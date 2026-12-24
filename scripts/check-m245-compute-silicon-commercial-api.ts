/**
 * M245 verification suite (R1-R10): read-only GET /api/v1/orchestrator/compute-silicon-commercial route.
 *
 *   R1:  Route exports GET only (mutation methods absent); nodejs runtime; force-dynamic
 *   R2:  Default workload => HTTP 200, schemaVersion m245-compute-silicon-commercial-api-v1, Cache-Control no-store
 *   R3:  All six canonical presets => HTTP 200, echoed workload, Lane 2 selectedPreset matches
 *   R4:  Unknown preset / unknown or duplicate query parameter => HTTP 400 fail-closed with allowedPresets
 *   R5:  commercial mirrors live M244 evaluateComputeSiliconCommercial (digest, 3-stage verticals, 7-stage pipeline)
 *   R6:  Dual-lane non-mixing: Lane 1 CPU_LIVE UNMEASURED_UNTIL_CUSTOMER_RUN, Lane 2 SIMULATION_ONLY annex, gate LOCKED (0 of 5)
 *   R7:  stackAudit mirrors live M243 runResidualStackAudit (digest, overallPass, finiteNumbersScanned, lane non-mixing)
 *   R8:  Canonical anchors 33a3efb3... / 8cd9f51c... pinned and preserved
 *   R9:  Deterministic replay: identical apiManifestSha256 across invocations, digest recomputes, tamper detected
 *   R10: Honesty boundary manifest + banned-term / any scan of the new files
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as routeModule from "../src/app/api/v1/orchestrator/compute-silicon-commercial/route";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  evaluateComputeSiliconCommercial,
  verifyCommercialManifestIntegrity,
} from "../src/lib/multiscale-virtual-chip/compute-silicon-commercial";
import { WORKLOAD_PRESET_IDS } from "../src/lib/multiscale-virtual-chip/residual-workbench-infusion";
import { runResidualStackAudit } from "../src/lib/orchestrator/residual-stack-audit";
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
const BASE = "http://localhost/api/v1/orchestrator/compute-silicon-commercial";
const NEW_FILES = [
  "src/app/api/v1/orchestrator/compute-silicon-commercial/route.ts",
  "src/lib/orchestrator/compute-silicon-commercial-api.ts",
  "scripts/check-m245-compute-silicon-commercial-api.ts",
];

interface Reply {
  readonly status: number;
  readonly headers: Headers;
  readonly body: Record<string, unknown>;
}

async function get(query: string): Promise<Reply> {
  const res = await routeModule.GET(new Request(BASE + query));
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

function rec(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function isSha(v: unknown): boolean {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

async function main(): Promise<void> {
  // R1: GET only
  const exported = Object.keys(routeModule).sort();
  const mutationExports = ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].filter((m) => m in routeModule);
  check(
    "R1",
    typeof routeModule.GET === "function" &&
      mutationExports.length === 0 &&
      routeModule.runtime === "nodejs" &&
      routeModule.dynamic === "force-dynamic",
    "route exports GET only (mutation methods absent -> 405); exports: " + exported.join(","),
  );

  // R2: default workload
  const def = await get("");
  const d = def.body;
  check(
    "R2",
    def.status === 200 &&
      d.ok === true &&
      d.schemaVersion === "m245-compute-silicon-commercial-api-v1" &&
      d.workload === "default" &&
      d.readOnly === true &&
      d.method === "GET" &&
      JSON.stringify(d.allowedPresets) === JSON.stringify(WORKLOAD_PRESET_IDS) &&
      def.headers.get("cache-control") === "no-store",
    "default GET -> " + def.status + ", schemaVersion=" + String(d.schemaVersion) + ", workload=" + String(d.workload) + ", Cache-Control=" + String(def.headers.get("cache-control")),
  );

  // R3: all six presets
  const presetReplies: Reply[] = [];
  for (const id of WORKLOAD_PRESET_IDS) presetReplies.push(await get("?workload=" + id));
  const presetsOk = presetReplies.every((r, i) => {
    const lane2 = rec(rec(rec(r.body.commercial).unitEconomics).lane2);
    return r.status === 200 && r.body.workload === WORKLOAD_PRESET_IDS[i] && lane2.selectedPreset === WORKLOAD_PRESET_IDS[i];
  });
  const explicitDefault = await get("?workload=default");
  check(
    "R3",
    WORKLOAD_PRESET_IDS.length === 6 && presetsOk && explicitDefault.body.apiManifestSha256 === d.apiManifestSha256,
    "six presets " + WORKLOAD_PRESET_IDS.join(",") + " -> statuses " + presetReplies.map((r) => String(r.status)).join(",") + "; explicit default matches omitted default",
  );

  // R4: fail-closed rejections
  const unknown = await get("?workload=not-a-preset");
  const unknownParam = await get("?workload=default&foo=1");
  const duplicate = await get("?workload=default&workload=serial-small");
  const empty = await get("?workload=");
  check(
    "R4",
    unknown.status === 400 &&
      unknown.body.ok === false &&
      unknown.body.error === "UNKNOWN_WORKLOAD_PRESET" &&
      JSON.stringify(unknown.body.allowedPresets) === JSON.stringify(WORKLOAD_PRESET_IDS) &&
      unknown.headers.get("cache-control") === "no-store" &&
      unknownParam.status === 400 &&
      unknownParam.body.error === "UNKNOWN_QUERY_PARAMETER" &&
      duplicate.status === 400 &&
      duplicate.body.error === "DUPLICATE_WORKLOAD_PARAMETER" &&
      empty.status === 400 &&
      empty.body.error === "UNKNOWN_WORKLOAD_PRESET",
    "unknown preset -> " + unknown.status + " " + String(unknown.body.error) + "; unknown param -> " + unknownParam.status + "; duplicate -> " + duplicate.status + "; empty -> " + empty.status,
  );

  // R5: commercial mirrors live M244
  const commercial = rec(d.commercial);
  const direct = evaluateComputeSiliconCommercial({ workloadPreset: "default" });
  const vertical = rec(commercial.verticalSequencing);
  const stages = Array.isArray(vertical.stages) ? vertical.stages.map((s) => rec(s).vertical) : [];
  const pipeline = rec(commercial.customerPipeline);
  const pipelineOrder = Array.isArray(pipeline.stageOrder) ? pipeline.stageOrder : [];
  const perPresetMirror = presetReplies.every(
    (r, i) =>
      rec(r.body.commercial).commercialManifestSha256 ===
      evaluateComputeSiliconCommercial({ workloadPreset: WORKLOAD_PRESET_IDS[i] }).commercialManifestSha256,
  );
  check(
    "R5",
    commercial.milestone === "M244" &&
      commercial.commercialManifestSha256 === direct.commercialManifestSha256 &&
      verifyCommercialManifestIntegrity(direct) &&
      commercial.firstVertical === "COMPUTE_SILICON" &&
      JSON.stringify(stages) === JSON.stringify(["COMPUTE_SILICON", "TELEMETRY_GOVERNANCE", "PHYSICAL_AI_ROBOTICS"]) &&
      vertical.verticalsDeleted === false &&
      JSON.stringify(pipelineOrder) ===
        JSON.stringify([
          "COMMERCIAL_ENTRY",
          "WORKSPACE_A",
          "WORKBENCH_B",
          "PROOF",
          "ACCEPTANCE",
          "PAID_CONVERSION",
          "WORKSPACE_A_EXPANSION",
        ]) &&
      perPresetMirror,
    "commercial mirrors M244 digest " + String(commercial.commercialManifestSha256).slice(0, 8) + "; verticals " + stages.join(" -> ") + "; pipeline stages " + pipelineOrder.length + "; per-preset mirror " + String(perPresetMirror),
  );

  // R6: dual-lane non-mixing
  const ue = rec(commercial.unitEconomics);
  const lane1 = rec(ue.lane1);
  const lane2 = rec(ue.lane2);
  const readiness = rec(commercial.readiness);
  const gate = rec(d.acquisitionGate);
  check(
    "R6",
    lane1.substrate === "CPU_LIVE" &&
      lane1.measurementStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      lane1.verifiedUsefulOutcomesPerUsd === null &&
      lane1.claimedAchievedSavings === false &&
      lane1.commercialMetric === "Verified useful outcomes / Total compute cost" &&
      lane2.mode === "SIMULATION_ONLY" &&
      lane2.evidenceOnly === true &&
      lane2.mixedIntoCpuLiveMetrics === false &&
      lane2.gateNonOverrideInvariant === true &&
      readiness.gateNonOverrideInvariant === true &&
      readiness.simulationCanOverrideUnmeasuredOrFailingLane1 === false &&
      gate.status === "LOCKED" &&
      gate.metCriteria === 0 &&
      gate.totalCriteria === 5,
    "Lane 1 " + String(lane1.substrate) + "/" + String(lane1.measurementStatus) + ", claimedAchievedSavings=" + String(lane1.claimedAchievedSavings) + "; Lane 2 " + String(lane2.mode) + " evidenceOnly=" + String(lane2.evidenceOnly) + " mixed=" + String(lane2.mixedIntoCpuLiveMetrics) + "; acquisition gate " + String(gate.status) + " (" + String(gate.metCriteria) + " of " + String(gate.totalCriteria) + ")",
  );

  // R7: stack audit mirrors live M243
  const audit = rec(d.stackAudit);
  const live = await runResidualStackAudit();
  const finite = live.presets.reduce((a, p) => a + p.numericValuesChecked, 0);
  check(
    "R7",
    audit.milestone === "M243" &&
      audit.auditDigestSha256 === live.auditDigestSha256 &&
      audit.overallPass === (live.verdict === "PASS") &&
      audit.overallPass === true &&
      audit.presetsAudited === 6 &&
      audit.finiteNumbersScanned === finite &&
      audit.nonFiniteCount === 0 &&
      audit.laneNonMixingVerified === true &&
      audit.anchorsPreserved === true,
    "stackAudit digest " + String(audit.auditDigestSha256).slice(0, 8) + " matches live M243; overallPass=" + String(audit.overallPass) + ", presetsAudited=" + String(audit.presetsAudited) + ", finiteNumbersScanned=" + String(audit.finiteNumbersScanned) + ", laneNonMixingVerified=" + String(audit.laneNonMixingVerified),
  );

  // R8: anchors
  const anchors = rec(d.anchors);
  check(
    "R8",
    anchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
      anchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
      String(anchors.archiveRootDigest).startsWith("33a3efb3") &&
      String(anchors.portableModelRefDigest).startsWith("8cd9f51c") &&
      anchors.archiveRootPinned === true &&
      anchors.portableModelRefPinned === true &&
      anchors.anchorsPreserved === true,
    "anchors archive " + String(anchors.archiveRootDigest).slice(0, 8) + ", portable model " + String(anchors.portableModelRefDigest).slice(0, 8) + ", preserved=" + String(anchors.anchorsPreserved),
  );

  // R9: determinism
  const again = await get("");
  const { apiManifestSha256, ...payload } = d;
  const recomputed = hashOf(payload);
  const tampered = hashOf({ ...payload, workload: "serial-small" });
  const perPresetDeterministic = (
    await Promise.all(WORKLOAD_PRESET_IDS.map((id) => get("?workload=" + id)))
  ).every((r, i) => r.body.apiManifestSha256 === presetReplies[i].body.apiManifestSha256);
  const distinct = new Set(presetReplies.map((r) => String(r.body.apiManifestSha256))).size;
  check(
    "R9",
    isSha(apiManifestSha256) &&
      again.body.apiManifestSha256 === apiManifestSha256 &&
      recomputed === apiManifestSha256 &&
      tampered !== apiManifestSha256 &&
      perPresetDeterministic &&
      distinct === 6,
    "apiManifestSha256=" + String(apiManifestSha256) + " replayMatch=" + String(again.body.apiManifestSha256 === apiManifestSha256) + " recomputes=" + String(recomputed === apiManifestSha256) + " tamperDetected=" + String(tampered !== apiManifestSha256) + " distinctPresetDigests=" + distinct,
  );

  // R10: honesty + banned-term scan
  const h = rec(d.honestyBoundaries);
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
  check(
    "R10",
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
      h.serverWrites === false &&
      hits === 0,
    "honesty envelope intact (" + String(h.summary) + "); banned-term/any hits " + hits,
  );

  console.log("M245 RESULT: " + passed + "/" + (passed + failed) + " PASS");
  console.log("M245 apiManifestSha256=" + String(apiManifestSha256));
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
