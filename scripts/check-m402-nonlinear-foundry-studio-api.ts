/**
 * M402 verification suite (NF402_1-NF402_10): Read-Only Nonlinear Foundry Studio API.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  M402_BOUNDARIES,
  M402_CONTRACT,
  M402_NEW_FILES,
  M402_ROUTE,
  buildNonlinearFoundryStudioPayload,
  buildNonlinearFoundryStudioPayloadUncached,
  canonicalSha256,
  parseNonlinearFoundryStudioQuery,
  verifyNonlinearFoundryStudioPayload,
} from "../src/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api";
import * as Route from "../src/app/api/v1/orchestrator/nonlinear-foundry/route";

const ROOT = process.cwd();
const NEW_FILES = [...M402_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/app/workbench/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

async function run(): Promise<void> {
  const p = await buildNonlinearFoundryStudioPayload();

  // NF402_1
  assert.equal(p.ok, true);
  assert.equal(p.contract, M402_CONTRACT);
  assert.equal(p.milestone, "M402");
  assert.equal(p.route, "/api/v1/orchestrator/nonlinear-foundry");
  assert.equal(M402_ROUTE, p.route);
  assert.deepEqual([...M402_NEW_FILES].length, 3);
  assert.equal(M402_BOUNDARIES.readOnly, true);
  assert.equal(M402_BOUNDARIES.canOverrideCpuGate, false);
  console.log("NF402_1 PASS: contract, route and read-only boundary intact");

  // NF402_2: multiscale coupling
  const mc = p.multiscaleCoupling;
  assert.deepEqual([...mc.couplingOrder], ["CELL", "CLUSTER", "GLOBAL"]);
  assert.equal(mc.cells.length, 4);
  assert.equal(mc.clusters.length, 6);
  assert.equal(mc.global.cellCount, 4);
  assert.equal(mc.mode, "SIMULATION_ONLY");
  for (const c of mc.cells) assert.equal(c.meanState.length, 5);
  console.log("NF402_2 PASS: CELL (4) -> CLUSTER (6) -> GLOBAL coupling summary present");

  // NF402_3: virtual material
  assert.equal(p.virtualMaterial.blackMatter.reference, "VIRTUAL_MATERIAL_NOT_PHYSICAL");
  assert.equal(p.virtualMaterial.blackMatter.physicalSiliconRequired, false);
  assert.equal(p.virtualMaterial.blackEnergy.noExternalCeilingAssumed, true);
  assert.equal(Math.round(p.virtualMaterial.blackEnergy.interiorSurfaceRmse * 1e4) / 1e4, 0.2105);
  assert.equal(p.virtualMaterial.blackEnergy.m376NonlinearReducesInteriorRmse, false);
  console.log("NF402_3 PASS: Black Matter virtual material and Black Energy surface summary (interior RMSE 0.2105; M376 record kept)");

  // NF402_4: rankings
  assert.equal(p.rankings.classes.length, 4);
  assert.equal(p.rankings.totals.length, 3);
  for (const c of p.rankings.classes) {
    assert.equal(c.models.length, 3);
    for (const m of c.models) assert.equal(m.predicted.length, c.actual.length);
  }
  const nl = p.rankings.totals.find((t) => t.model === "M376_NONLINEAR");
  assert.ok(nl);
  assert.equal(nl.discordantPairs, 1);
  assert.equal(nl.unresolvedTiePairs, 4);
  console.log("NF402_4 PASS: Workspace A predicted vs Workbench B CPU_LIVE actual rankings for 4 classes; nonlinear discordant pairs " + nl.discordantPairs + ", unresolved ties " + nl.unresolvedTiePairs);

  // NF402_5: failed predictions and lineage
  assert.equal(p.failedPredictionLearning.failureCount, 17);
  assert.equal(p.failedPredictionLearning.preserved, true);
  assert.ok(p.failedPredictionLearning.failureIds.includes("F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED"));
  assert.equal(p.lineage.leafCount, 7);
  assert.equal(p.lineage.anchorsMatchPublished, true);
  assert.equal(p.lineage.merkleRootSha256, "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27");
  console.log("NF402_5 PASS: 17 preserved failures; Merkle root ea520c3f matches the M400 construction");

  // NF402_6: route
  assert.equal(Route.dynamic, "force-dynamic");
  const ok = await Route.GET(new NextRequest("http://localhost" + M402_ROUTE));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  const okBody = (await ok.json()) as Record<string, unknown>;
  assert.equal(okBody.contract, M402_CONTRACT);
  const bad = await Route.GET(new NextRequest("http://localhost" + M402_ROUTE + "?verbose=1"));
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("cache-control"), "no-store");
  const dup = await Route.GET(new NextRequest("http://localhost" + M402_ROUTE + "?a=1&a=2"));
  assert.equal(dup.status, 400);
  assert.equal(parseNonlinearFoundryStudioQuery(new URLSearchParams("")).ok, true);
  const routeSrc = readFileSync(path.join(ROOT, "src/app/api/v1/orchestrator/nonlinear-foundry/route.ts"), "utf8");
  assert.equal(/export async function (POST|PUT|PATCH|DELETE)/.test(routeSrc), false);
  console.log("NF402_6 PASS: GET 200 no-store; unknown and duplicate query params 400; GET only; force-dynamic");

  // NF402_7: payload verification
  assert.equal((await verifyNonlinearFoundryStudioPayload(clone(p))).accepted, true);
  let rejected = 0;
  for (const badPayload of [null, 3, "x", [], {}]) {
    assert.equal((await verifyNonlinearFoundryStudioPayload(badPayload)).accepted, false);
    rejected++;
  }
  const forged = clone(p) as unknown as Record<string, unknown>;
  (forged.boundaries as Record<string, unknown>).canOverrideCpuGate = true;
  const { payloadSha256: drop, ...fb } = forged;
  void drop;
  forged.payloadSha256 = canonicalSha256(fb);
  assert.equal((await verifyNonlinearFoundryStudioPayload(forged)).accepted, false);
  rejected++;
  console.log("NF402_7 PASS: live payload accepted; " + rejected + " forged payloads rejected");

  // NF402_8: determinism and no writes
  const p2 = await buildNonlinearFoundryStudioPayloadUncached();
  assert.equal(p2.payloadSha256, p.payloadSha256);
  const { payloadSha256, ...body } = p;
  assert.equal(canonicalSha256(body), payloadSha256);
  assert.equal(JSON.stringify(p).includes("executionMs"), false);
  const libSrc = readFileSync(path.join(ROOT, "src/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api.ts"), "utf8");
  assert.equal(/writeFile|DATABASE_URL|process\.env/.test(libSrc + routeSrc), false);
  console.log("NF402_8 PASS: double-run deterministic; no file, database or environment-secret access");

  // NF402_9: hygiene and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF402_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF402_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "NF402_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "NF402_9: " + f + " blob unchanged");
  }
  console.log("NF402_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 3 new M402 files"));

  // NF402_10: boundaries
  assert.equal(p.boundaries.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(p.boundaries.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(p.boundaries.physicalBoardStatus, "needs real board");
  assert.equal(p.boundaries.writesDatabase, false);
  assert.equal(p.boundaries.writesBilling, false);
  console.log("NF402_10 PASS: honesty boundaries explicit");
  console.log("payloadSha256: " + p.payloadSha256);
  console.log("merkleRootSha256: " + p.lineage.merkleRootSha256);
  console.log("RESULT: NF402_1-NF402_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
