/**
 * M238 verification suite (V1-V10): read-only residual virtual chip manifest route.
 * SIMULATION_ONLY; no measured hardware advantage is claimed.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as routeModule from "../src/app/api/v1/orchestrator/residual-virtual-chip/route";
import {
  MODULE_SLOTS,
  RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT,
  WORKLOAD_PRESET_IDS,
  composeResidualVirtualChipManifest,
  verifyManifestIntegrity,
  type ResidualVirtualChipManifest,
} from "../src/lib/multiscale-virtual-chip/residual-virtual-chip-manifest";
import { selfOptimizeVirtualChip } from "../src/lib/multiscale-virtual-chip/recursive-self-optimizer";
import { runResidualCalibrationEngine } from "../src/lib/multiscale-virtual-chip/residual-calibration";
import { rankWarpedTopologies } from "../src/lib/multiscale-virtual-chip/tetrahedral-topology-warping";
import { optimizeParetoFront } from "../src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer";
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

const BASE = "http://localhost/api/v1/orchestrator/residual-virtual-chip";

async function get(query: string): Promise<{ status: number; headers: Headers; body: Record<string, unknown> }> {
  const res = await routeModule.GET(new Request(BASE + query));
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

function isSha(v: unknown): boolean {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

async function main(): Promise<void> {
  const m = composeResidualVirtualChipManifest("default");

  // V1 composition of present modules mirrors direct module calls
  const direct232 = selfOptimizeVirtualChip(m.workloadPreset.state, 12);
  const direct233 = runResidualCalibrationEngine();
  const direct234 = rankWarpedTopologies(m.workloadPreset.state);
  const direct235 = optimizeParetoFront(m.workloadPreset.state);
  check(
    "V1",
    m.modules.m232.selectedScale === direct232.selected.scale &&
      m.modules.m232.selectedTopology === direct232.selected.topology &&
      m.modules.m233.engineReportSha256 === direct233.reportSha256 &&
      m.modules.m234.reportSha256 === direct234.reportSha256 &&
      m.modules.m235.reportSha256 === direct235.reportSha256 &&
      m.modules.m235.rank1Front.join(",") === direct235.paretoFront.join(","),
    "M232/M233/M234/M235 summaries equal direct module outputs (M232 " +
      m.modules.m232.selectedCandidate + ", J=" + String(m.modules.m232.modeledObjectiveJ) + ")",
  );

  // V2 pending slots
  const pending = MODULE_SLOTS.filter((s) => s.status === "PENDING_MERGE").map((s) => s.milestone);
  check(
    "V2",
    m.modules.m236.status === "PENDING_MERGE" &&
      m.modules.m237.status === "PENDING_MERGE" &&
      m.modules.m236.included === false &&
      m.modules.m237.included === false &&
      pending.join(",") === "M236,M237",
    "M236/M237 slots reported PENDING_MERGE and excluded from computation",
  );

  // V3 determinism + integrity
  const again = composeResidualVirtualChipManifest("default");
  const { manifestSha256, ...payload } = m;
  check(
    "V3",
    isSha(manifestSha256) &&
      manifestSha256 === again.manifestSha256 &&
      manifestSha256 === hashOf(payload) &&
      verifyManifestIntegrity(m) &&
      [m.modules.m232.digestSha256, m.modules.m233.digestSha256, m.modules.m234.digestSha256, m.modules.m235.digestSha256].every(isSha),
    "manifestSha256 deterministic and integrity-verified (" + manifestSha256.slice(0, 8) + "...), per-module digests present",
  );

  // V4 tamper detection
  const tampered: ResidualVirtualChipManifest = { ...m, readOnly: true, milestone: "M238", manifestSha256: "0".repeat(64) };
  check("V4", !verifyManifestIntegrity(tampered), "tampered manifest digest rejected");

  // V5 preset sensitivity
  const digests = WORKLOAD_PRESET_IDS.map((id) => composeResidualVirtualChipManifest(id).manifestSha256);
  check(
    "V5",
    WORKLOAD_PRESET_IDS.length === 6 && new Set(digests).size === digests.length,
    "6 allowlisted presets each produce a distinct deterministic manifest",
  );

  // V6 GET default
  const g0 = await get("");
  const g1 = await get("?workload=default");
  check(
    "V6",
    g0.status === 200 &&
      g1.status === 200 &&
      g0.body.manifestSha256 === m.manifestSha256 &&
      g1.body.manifestSha256 === m.manifestSha256 &&
      g0.body.contract === RESIDUAL_VIRTUAL_CHIP_MANIFEST_CONTRACT &&
      g0.headers.get("cache-control") === "no-store" &&
      g0.headers.get("x-shiyan-substrate") === "SIMULATION_ONLY" &&
      g0.headers.get("x-shiyan-evidence-only") === "true",
    "GET (no query and ?workload=default) returns HTTP 200 with manifest and required headers",
  );

  // V7 preset GET
  const gd = await get("?workload=communication-heavy");
  check(
    "V7",
    gd.status === 200 && gd.body.manifestSha256 === composeResidualVirtualChipManifest("communication-heavy").manifestSha256,
    "GET ?workload=communication-heavy returns that preset's manifest",
  );

  // V8 fail-closed 400
  const bad = await Promise.all([
    get("?workload=unknown"),
    get("?workload="),
    get("?workload=DEFAULT"),
    get("?workload=default&workload=serial-small"),
    get("?foo=1"),
    get("?workload=default&admin=true"),
  ]);
  check(
    "V8",
    bad.every((b) => b.status === 400 && b.body.ok === false && b.headers.get("cache-control") === "no-store"),
    "unknown/empty/case-mismatched/duplicate workload and unknown query keys rejected with HTTP 400",
  );

  // V9 zero mutation handlers
  const exported = Object.keys(routeModule).sort();
  const src = readFileSync(join(process.cwd(), "src/app/api/v1/orchestrator/residual-virtual-chip/route.ts"), "utf8");
  check(
    "V9",
    !exported.includes("POST") &&
      !exported.includes("PUT") &&
      !exported.includes("PATCH") &&
      !exported.includes("DELETE") &&
      exported.includes("GET") &&
      routeModule.dynamic === "force-dynamic" &&
      !/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)/.test(src) &&
      !/writeFile|prisma|neon|fetch\(/.test(src),
    "only GET exported (exports: " + exported.join(",") + "); dynamic=force-dynamic; no writes, DB or network calls",
  );

  // V10 honesty + commercial framing
  const h = m.honesty;
  check(
    "V10",
    h.substrateMode === "SIMULATION_ONLY" &&
      h.evidenceOnly === true &&
      h.cpuSoleLiveCustomerSubstrate === true &&
      h.measuredHardwareAdvantageClaimed === false &&
      h.physicalChipStatus === "NOT_ESTABLISHED" &&
      h.physicalBoardStatus === "needs real board" &&
      h.acquisitionGate === "LOCKED (0 of 5)" &&
      h.gpuTpu === "NOT_AVAILABLE" &&
      h.scp4d === "STUB_ONLY" &&
      m.commercial.firstVertical === "COMPUTE_SILICON" &&
      m.commercial.coreValueMetric === "Verified useful outcomes / Total compute cost" &&
      m.commercial.virtualSiliconAnnex.evidenceOnly === true &&
      m.commercial.virtualSiliconAnnex.mixedIntoCpuLiveMetrics === false &&
      m.moduleHonestyAgreement,
    "honesty envelope and COMPUTE_SILICON commercial framing intact; VS isolated SIMULATION_ONLY added evidence",
  );

  console.log(
    "M238 " + (failed === 0 ? "PASS" : "FAIL") + ": " + String(passed) + "/" + String(passed + failed) +
      " checks; manifest " + manifestSha256.slice(0, 8) + "...; M233 held-out gate " + m.modules.m233.heldOutGateVerdict +
      "; A=" + String(m.modules.m233.riskAdjustedRelativeAdvantageA) + "; M234 top " + m.modules.m234.topCandidate.candidate +
      "; M235 " + m.modules.m235.paretoStatus + " HV=" + String(m.modules.m235.hypervolume) + "; SIMULATION_ONLY.",
  );
  if (failed > 0) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
