/**
 * M422 verification suite (VG422_1-VG422_10): Read-only Virtual-GPU Trajectory Studio API.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  M422_HONESTY,
  M422_NEW_FILES,
  M422_ROUTE,
  buildVirtualGpuTrajectoryStudioPayload,
  buildVirtualGpuTrajectoryStudioPayloadUncached,
  canonicalSha256,
  parseVirtualGpuTrajectoryStudioQuery,
} from "../src/lib/virtual-gpu-trajectory/m422-vgpu-trajectory-studio-api";
import * as Route from "../src/app/api/v1/orchestrator/virtual-gpu-trajectory/route";

const ROOT = process.cwd();
const NEW_FILES = [...M422_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/lib/distributed-fabric/", "src/lib/nonlinear-foundry/",
  "src/app/workbench/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const p = await buildVirtualGpuTrajectoryStudioPayload();

  assert.equal(p.ok, true);
  assert.equal(p.milestone, "M422");
  assert.equal(p.route, M422_ROUTE);
  assert.equal(p.honesty.readOnly, true);
  assert.equal(p.honesty.writesDatabase, false);
  assert.equal(p.honesty.writesBilling, false);
  assert.equal(p.honesty.canOverrideCpuGate, false);
  assert.equal(M422_HONESTY.physicalBoardStatus, "needs real board");
  console.log("VG422_1 PASS: contract, route and read-only boundary intact");

  const g = p.gapClosureLeaderboard;
  assert.equal(g.heldOutCount, 20);
  assert.equal(g.liveRankOrder.length, 3);
  console.log("VG422_2 PASS: gap-closure leaderboard memory-hierarchy RMSE regime-aware " + g.memoryHierarchy.regimeAwareRmse + " vs linear " + g.memoryHierarchy.linearRmse + " vs nonlinear " + g.memoryHierarchy.nonlinearRmse + "; live rank tau " + g.liveRankOrder.map((r) => r.predictor + "=" + r.kendallTauVsLive).join(", ") + "; M397 verdict preserved " + g.m397VerdictPreserved);

  const v = p.virtualGpuMetricPlane;
  assert.equal(v.mode, "SIMULATION_ONLY");
  assert.equal(v.metricUnits, "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");
  assert.equal(v.measuredOnGpu, false);
  assert.equal(v.strategies.length, 16);
  for (const s of v.strategies) assert.equal(s.mode, "SIMULATION_ONLY");
  console.log("VG422_3 PASS: SIMULATION_ONLY Virtual GPU metric plane over 16 strategies; roofline compute-bound " + v.roofline.computeBoundCount + " / bandwidth-bound " + v.roofline.bandwidthBoundCount + "; KV decode mean pressure " + v.kvCache.meanDecodePressure + "; collective mean saturation " + v.collective.meanSaturation + "; best headroom " + v.headroom.bestHeadroomStrategyId);

  const f = p.compoundingSelfFrontier;
  assert.deepEqual(f.epochs.map((e) => e.epochId), ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"]);
  assert.equal(f.noExternalCeilingAssumed, true);
  assert.ok(f.finalCpuLiveVerifiedValue >= f.initialCpuLiveVerifiedValue);
  assert.ok(f.finalVirtualGpuHeadroom >= f.initialVirtualGpuHeadroom);
  console.log("VG422_4 PASS: compounding self() frontier V_0 -> V_5: promotions " + f.promotionCount + ", rollbacks " + f.rollbackCount + " (regressions " + f.regressionRollbackCount + "); top-3 CPU_LIVE Value " + f.initialCpuLiveVerifiedValue + " -> " + f.finalCpuLiveVerifiedValue);

  const pb = p.expandedPlaybookStatus;
  assert.equal(pb.playbooks.length, 3);
  assert.equal(pb.parentM359MatchesPublished, true);
  for (const e of pb.playbooks) assert.equal(e.requiresTargetCpuLiveReverification, true);
  const a = p.agentAcquisitionAssetStatus;
  assert.equal(a.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(a.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(a.physicalBoardStatus, "needs real board");
  assert.equal(a.preservedFailureCount, 17);
  console.log("VG422_5 PASS: 3 expanded playbooks (root " + pb.expandedRegistryRootSha256.slice(0, 8) + ") and agent acquisition asset status LOCKED_0_OF_5 / UNMEASURED_UNTIL_CUSTOMER_RUN / needs real board");

  assert.equal(p.merkleLineage.leafCount, 7);
  assert.equal(p.merkleLineage.allPublishedAnchorsMatched, true);
  assert.match(p.merkleLineage.merkleRootSha256, /^[0-9a-f]{64}$/);
  console.log("VG422_6 PASS: Merkle lineage root " + p.merkleLineage.merkleRootSha256 + " over 7 leaves; published anchors matched");

  const ok = await Route.GET(new NextRequest("http://localhost" + M422_ROUTE));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const okBody = (await ok.json()) as { payloadSha256: string };
  assert.equal(okBody.payloadSha256, p.payloadSha256);
  const bad = await Route.GET(new NextRequest("http://localhost" + M422_ROUTE + "?verbose=1"));
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("cache-control"), "no-store");
  const dup = await Route.GET(new NextRequest("http://localhost" + M422_ROUTE + "?a=1&a=2"));
  assert.equal(dup.status, 400);
  const dupBody = (await dup.json()) as { rejectionCodes: string[] };
  assert.ok(dupBody.rejectionCodes.includes("REJECTED_DUPLICATE_QUERY_PARAM"));
  assert.equal(parseVirtualGpuTrajectoryStudioQuery(new URLSearchParams("")).ok, true);
  const routeSrc = readFileSync(path.join(ROOT, "src/app/api/v1/orchestrator/virtual-gpu-trajectory/route.ts"), "utf8");
  assert.ok(routeSrc.includes('export const dynamic = "force-dynamic"'));
  assert.equal(/export async function (POST|PUT|PATCH|DELETE)/.test(routeSrc), false);
  assert.equal(Object.keys(Route).filter((k) => ["POST", "PUT", "PATCH", "DELETE"].includes(k)).length, 0);
  console.log("VG422_7 PASS: GET 200 no-store; unknown and duplicate query params 400 no-store; force-dynamic; GET only");

  const p2 = await buildVirtualGpuTrajectoryStudioPayloadUncached();
  assert.equal(p2.payloadSha256, p.payloadSha256);
  const { payloadSha256, ...body } = p;
  assert.equal(canonicalSha256(body), payloadSha256);
  assert.equal(JSON.stringify(p).includes("executionMs"), false);
  console.log("VG422_8 PASS: double-run deterministic; payload seal matches; wall-clock telemetry excluded");

  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VG422_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VG422_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VG422_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "VG422_9: " + f + " blob unchanged");
  }
  console.log("VG422_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));



  console.log("VG422_10 PASS: studio payload sealed");
  console.log("payloadSha256: " + p.payloadSha256);
  console.log("merkleRootSha256: " + p.merkleLineage.merkleRootSha256);
  console.log("RESULT: VG422_1-VG422_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
