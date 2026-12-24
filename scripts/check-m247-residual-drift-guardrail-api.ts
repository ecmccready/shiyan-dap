/**
 * M247 verification suite (G1-G10): read-only residual drift guardrail route over M246.
 * SIMULATION_ONLY; no measured hardware advantage is claimed.
 *
 *   G1:  Route exports GET only; read-only flags, schema version, no-store headers
 *   G2:  Defaults: workload "default", driftStress 0; six presets, allowedDriftStress [0, 1, 2]
 *   G3:  All 6 presets x 3 stress levels return 200 and embed the exact M246 report
 *   G4:  Deterministic replay: identical apiManifestSha256 and integrity recomputation
 *   G5:  Fail-closed HTTP 400: unknown workload/params, invalid driftStress, duplicates, empties
 *   G6:  Severe drift (2): FALLBACK_TO_UNWARPED_BASELINE with explicit reason codes
 *   G7:  Nominal (0) calibrated; module cache returns repeat requests fast (< 2 ms warm path)
 *   G8:  Dual-lane non-mixing and CPU_LIVE gate non-override invariant
 *   G9:  Canonical anchor digest pinning (archive root 33a3efb3, portable model ref 8cd9f51c)
 *   G10: Honesty boundary manifest + banned-term / any scan of the new files
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as routeModule from "../src/app/api/v1/orchestrator/residual-drift-guardrail/route";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
  DRIFT_STRESS_LEVELS,
  evaluateResidualDriftGuardrail,
  type DriftStressLevel,
} from "../src/lib/multiscale-virtual-chip/residual-drift-guardrail";
import { WORKLOAD_PRESET_IDS } from "../src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";
import { hashOf } from "../src/lib/multiscale-virtual-chip/contract";

const ROOT = join(__dirname, "..");
const BASE = "http://localhost/api/v1/orchestrator/residual-drift-guardrail";
const NEW_FILES = [
  "src/app/api/v1/orchestrator/residual-drift-guardrail/route.ts",
  "scripts/check-m247-residual-drift-guardrail-api.ts",
];

let passed = 0;
let failed = 0;
function check(id: string, condition: boolean, message: string): void {
  if (condition) passed += 1;
  else failed += 1;
  console.log((condition ? "PASS " : "FAIL ") + id + ": " + message);
}

interface Got {
  readonly status: number;
  readonly headers: Headers;
  readonly body: Record<string, unknown>;
}

async function get(query: string): Promise<Got> {
  const res = await routeModule.GET(new Request(BASE + query));
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

function rec(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

function errCode(body: Record<string, unknown>): unknown {
  return rec(body.error).code;
}

function isSha(v: unknown): boolean {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

async function main(): Promise<void> {
  // G1
  const exported = Object.keys(routeModule).sort();
  const mutations = ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].filter((m) => m in routeModule);
  const d = await get("");
  check(
    "G1",
    typeof routeModule.GET === "function" &&
      mutations.length === 0 &&
      d.status === 200 &&
      d.body.ok === true &&
      d.body.schemaVersion === "m247-residual-drift-guardrail-api-v1" &&
      d.body.readOnly === true &&
      d.body.method === "GET" &&
      d.body.milestone === "M247" &&
      d.headers.get("cache-control") === "no-store" &&
      d.headers.get("x-shiyan-substrate") === "SIMULATION_ONLY" &&
      routeModule.runtime === "nodejs" &&
      routeModule.dynamic === "force-dynamic",
    "GET only (mutation exports: " + (mutations.length === 0 ? "none" : mutations.join(",")) + "), exports " + exported.join(",") + ", status " + d.status + ", cache-control " + String(d.headers.get("cache-control")),
  );

  // G2
  const explicit = await get("?workload=default&driftStress=0");
  const presets = d.body.allowedPresets;
  const stresses = d.body.allowedDriftStress;
  check(
    "G2",
    d.body.workload === "default" &&
      d.body.driftStress === 0 &&
      d.body.stressLabel === "NOMINAL" &&
      Array.isArray(presets) &&
      presets.length === 6 &&
      JSON.stringify(presets) === JSON.stringify(WORKLOAD_PRESET_IDS) &&
      JSON.stringify(stresses) === JSON.stringify([0, 1, 2]) &&
      explicit.status === 200 &&
      explicit.body.apiManifestSha256 === d.body.apiManifestSha256,
    "defaults workload=" + String(d.body.workload) + " driftStress=" + String(d.body.driftStress) + ", presets " + JSON.stringify(presets) + ", stresses " + JSON.stringify(stresses),
  );

  // G3
  let combos = 0;
  let comboOk = 0;
  const verdicts: string[] = [];
  for (const w of WORKLOAD_PRESET_IDS) {
    for (const s of DRIFT_STRESS_LEVELS) {
      const r = await get("?workload=" + w + "&driftStress=" + String(s));
      const expected = evaluateResidualDriftGuardrail({ workload: w, driftStress: s });
      const g = rec(r.body.guardrail);
      combos += 1;
      const ok =
        r.status === 200 &&
        r.body.workload === w &&
        r.body.driftStress === s &&
        JSON.stringify(g) === JSON.stringify(expected) &&
        g.driftGuardrailSha256 === expected.driftGuardrailSha256 &&
        g.mode === "SIMULATION_ONLY" &&
        g.evidenceOnly === true &&
        g.mixedIntoCpuLiveMetrics === false &&
        g.gateNonOverrideInvariant === true;
      if (ok) comboOk += 1;
      verdicts.push(w + ":" + String(s) + "=" + String(g.verdict));
    }
  }
  check("G3", combos === 18 && comboOk === 18, comboOk + "/" + combos + " preset x stress combinations match M246 exactly; " + verdicts.join(" "));

  // G4
  const again = await get("?workload=default&driftStress=0");
  const { apiManifestSha256, ...restDefault } = d.body;
  const recomputed = hashOf(restDefault);
  const severeBody = (await get("?workload=serial-small&driftStress=2")).body;
  const { apiManifestSha256: severeSha, ...restSevere } = severeBody;
  check(
    "G4",
    isSha(apiManifestSha256) &&
      again.body.apiManifestSha256 === apiManifestSha256 &&
      recomputed === apiManifestSha256 &&
      isSha(severeSha) &&
      hashOf(restSevere) === severeSha &&
      severeSha !== apiManifestSha256 &&
      JSON.stringify(again.body) === JSON.stringify(d.body),
    "apiManifestSha256 " + String(apiManifestSha256) + " stable and recomputed; serial-small:2 " + String(severeSha),
  );

  // G5
  const badCases: ReadonlyArray<readonly [string, string]> = [
    ["?workload=unknown-preset", "UNKNOWN_WORKLOAD_PRESET"],
    ["?workload=DEFAULT", "UNKNOWN_WORKLOAD_PRESET"],
    ["?workload=", "EMPTY_WORKLOAD_PARAMETER"],
    ["?workload=%20", "EMPTY_WORKLOAD_PARAMETER"],
    ["?workload=default&workload=default", "DUPLICATE_WORKLOAD_PARAMETER"],
    ["?driftStress=3", "INVALID_DRIFT_STRESS"],
    ["?driftStress=-1", "INVALID_DRIFT_STRESS"],
    ["?driftStress=abc", "INVALID_DRIFT_STRESS"],
    ["?driftStress=1.5", "INVALID_DRIFT_STRESS"],
    ["?driftStress=01", "INVALID_DRIFT_STRESS"],
    ["?driftStress=", "EMPTY_DRIFT_STRESS_PARAMETER"],
    ["?driftStress=0&driftStress=1", "DUPLICATE_DRIFT_STRESS_PARAMETER"],
    ["?foo=bar", "UNKNOWN_QUERY_PARAMETER"],
    ["?workload=default&stress=2", "UNKNOWN_QUERY_PARAMETER"],
  ];
  const badResults: string[] = [];
  let badOk = 0;
  const beforeBad = (await get("?workload=default&driftStress=0")).body.apiManifestSha256;
  for (const [q, code] of badCases) {
    const r = await get(q);
    const ok = r.status === 400 && r.body.ok === false && errCode(r.body) === code && r.headers.get("cache-control") === "no-store";
    if (ok) badOk += 1;
    badResults.push(q + "->" + r.status + "/" + String(errCode(r.body)));
  }
  const afterBad = (await get("?workload=default&driftStress=0")).body.apiManifestSha256;
  check(
    "G5",
    badOk === badCases.length && beforeBad === d.body.apiManifestSha256 && afterBad === d.body.apiManifestSha256,
    badOk + "/" + badCases.length + " invalid requests rejected 400 fail-closed; valid default digest unchanged after rejections; " + badResults.join(" "),
  );

  // G6
  let severeOk = 0;
  const severeDetail: string[] = [];
  for (const w of WORKLOAD_PRESET_IDS) {
    const g = rec((await get("?workload=" + w + "&driftStress=2")).body.guardrail);
    const reasons = Array.isArray(g.reasonCodes) ? (g.reasonCodes as unknown[]) : [];
    const ok =
      g.verdict === "FALLBACK_TO_UNWARPED_BASELINE" &&
      g.fallbackTriggered === true &&
      g.activeRoute === "UNWARPED_BASELINE_SIMULATION" &&
      reasons.length > 0;
    if (ok) severeOk += 1;
    severeDetail.push(w + ":" + reasons.join("+"));
  }
  check("G6", severeOk === 6, severeOk + "/6 presets fall back at severe drift; " + severeDetail.join(" "));

  // G7
  let nominalOk = 0;
  for (const w of WORKLOAD_PRESET_IDS) {
    const g = rec((await get("?workload=" + w + "&driftStress=0")).body.guardrail);
    if (g.verdict === "NOMINAL_CALIBRATED" && g.fallbackTriggered === false && g.activeRoute === "CALIBRATED_RESIDUAL_VIRTUAL_CHIP") nominalOk += 1;
  }
  const warm: number[] = [];
  for (let i = 0; i < 20; i += 1) {
    const t0 = performance.now();
    const r = await get("?workload=memory-heavy&driftStress=1");
    warm.push(performance.now() - t0);
    if (r.status !== 200) warm.push(Number.POSITIVE_INFINITY);
  }
  const warmSorted = [...warm].sort((x, y) => x - y);
  const warmMedian = warmSorted[Math.floor(warmSorted.length / 2)];
  const warmMax = warmSorted[warmSorted.length - 1];
  const warmDigests = new Set<unknown>();
  for (const w of WORKLOAD_PRESET_IDS) {
    for (const s of DRIFT_STRESS_LEVELS) {
      warmDigests.add((await get("?workload=" + w + "&driftStress=" + String(s))).body.apiManifestSha256);
    }
  }
  check(
    "G7",
    nominalOk === 6 && warmMedian < 2 && warmDigests.size === 18,
    "nominal calibrated " + nominalOk + "/6; warm repeat median " + warmMedian.toFixed(3) + " ms, max " + warmMax.toFixed(3) + " ms; distinct warm apiManifestSha256 values " + warmDigests.size + "/18",
  );

  // G8
  let laneOk = 0;
  for (const w of WORKLOAD_PRESET_IDS) {
    for (const s of [0, 2] as readonly DriftStressLevel[]) {
      const g = rec((await get("?workload=" + w + "&driftStress=" + String(s))).body.guardrail);
      const dl = rec(g.dualLane);
      const neg = rec(dl.negativeProof);
      if (
        dl.lane2SubstrateMode === "SIMULATION_ONLY" &&
        dl.lane2EvidenceOnly === true &&
        dl.mixedIntoCpuLiveMetrics === false &&
        dl.gateNonOverrideInvariant === true &&
        dl.nonMixingGuardPassed === true &&
        neg.failingGateRemainsFail === true &&
        neg.tamperedOverrideRejected === true &&
        dl.ok === true
      )
        laneOk += 1;
    }
  }
  check("G8", laneOk === 12, laneOk + "/12 dual-lane non-mixing checks pass with negative tamper proof (CPU_LIVE gate never overridden)");

  // G9
  const anchors = rec(d.body.anchors);
  const gAnchors = rec(rec(d.body.guardrail).anchors);
  check(
    "G9",
    anchors.archiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
      anchors.portableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST &&
      String(anchors.archiveRootDigest).startsWith("33a3efb3") &&
      String(anchors.portableModelRefDigest).startsWith("8cd9f51c") &&
      anchors.archiveMatchesPinned === true &&
      anchors.portableModelMatchesPinned === true &&
      anchors.anchorsPreserved === true &&
      gAnchors.ok === true,
    "anchors " + String(anchors.archiveRootDigest).slice(0, 8) + " / " + String(anchors.portableModelRefDigest).slice(0, 8) + " pinned",
  );

  // G10
  const h = rec(d.body.honestyBoundaries);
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
  const badHonesty = rec((await get("?driftStress=9")).body.honestyBoundaries);
  check(
    "G10",
    h.liveCustomerExecutionSubstrate === "CPU_LIVE" &&
      h.cpuSoleLiveCustomerSubstrate === true &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.virtualSilicon === "SIMULATION_ONLY" &&
      h.scp4d === "STUB_ONLY" &&
      h.physicalChip === "NOT_ESTABLISHED" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.physicalBoard === "needs real board" &&
      h.measuredHardwareAdvantageClaimed === false &&
      h.mixedIntoCpuLiveMetrics === false &&
      h.gateNonOverrideInvariant === true &&
      h.serverWrites === false &&
      badHonesty.physicalBoard === "needs real board" &&
      hits === 0,
    "honesty envelope intact (CPU_LIVE sole live, SIMULATION_ONLY, acquisition gate LOCKED (0 of 5), physical board needs real board); banned-term/any hits " + hits,
  );

  console.log("M247 RESULT: " + passed + "/" + (passed + failed) + " PASS; apiManifestSha256(default,0)=" + String(apiManifestSha256));
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
