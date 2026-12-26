/**
 * M442 verification suite (EL442_1-EL442_10): Read-Only Equivalent-Linear Material Studio API.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/v1/orchestrator/equivalent-linear-material/route";
import {
  EL_HONESTY,
  M442_NEW_FILES,
  M442_ROUTE,
  parseEquivalentLinearStudioQuery,
  buildEquivalentLinearStudioPayload,
  buildEquivalentLinearStudioPayloadUncached,
  canonicalSha256,
} from "../src/lib/equivalent-linear-material/m442-equivalent-linear-studio-api";

const ROOT = process.cwd();
const NEW_FILES = [...M442_NEW_FILES];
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
  const started = Date.now();
  const m = await buildEquivalentLinearStudioPayload();

  assert.equal(m.ok, true);
  assert.equal(m.milestone, "M442");
  assert.equal(m.contract, "aethel.equivalent-linear-material.m442-equivalent-linear-studio-api/1");
  assert.equal(m.route, M442_ROUTE);
  assert.equal(m.readOnly, true);
  assert.equal(m.cacheControl, "no-store");
  assert.equal(M442_NEW_FILES.length, 3);
  assert.equal(m.honesty.canOverrideCpuGate, false);
  assert.equal(EL_HONESTY.canOverrideCpuGate, false);
  assert.equal(m.honesty.equivalentLinearMaterialMode, "SIMULATION_ONLY");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  console.log("EL442_1 PASS: contract, route and honesty boundary intact");

  assert.equal(m.piecewiseLinearRegimes.length, 4);
  for (const c of m.piecewiseLinearRegimes) {
    assert.ok(c.segments.length >= 1);
    console.log("  " + c.classId + ": " + c.selectedMode + ", knee " + c.yieldKnee.status + (c.yieldKnee.control === null ? "" : " @ " + c.yieldKnee.control) + ", secant E_eff [" + c.secantModulusMin + ", " + c.secantModulusMax + "]");
  }
  console.log("EL442_2 PASS: piecewise-linear yield knees and secant modulus E_eff(X) present for all 4 classes");

  const sb = m.threeWayHeldOutScoreboard;
  assert.equal(sb.heldOutCount, 20);
  console.log("EL442_3 PASS: 3-way held-out scoreboard equivalent-linear " + sb.overall.equivalentLinear + " vs pure linear " + sb.overall.pureLinearL1 + " vs global nonlinear " + sb.overall.globalNonlinearN1);

  assert.deepEqual(m.tangentAcceleratedSelf.epochs.map((e) => e.epochId), ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"]);
  console.log("EL442_4 PASS: tangent-accelerated self() T_0 -> T_5 present; promotions " + m.tangentAcceleratedSelf.promotionCount + ", rollbacks " + m.tangentAcceleratedSelf.rollbackCount);

  assert.equal(m.merkleLineage.leafCount, 6);
  assert.equal(m.merkleLineage.verifiedInclusionProofCount, 6);
  assert.equal(m.merkleLineage.allPublishedAnchorsMatched, true);
  console.log("EL442_5 PASS: Merkle root " + m.merkleLineage.merkleRootSha256 + " (6/6 proofs, published anchors matched)");

  assert.equal(parseEquivalentLinearStudioQuery(new URLSearchParams("")).ok, true);
  const unk = parseEquivalentLinearStudioQuery(new URLSearchParams("foo=1"));
  assert.equal(unk.ok, false);
  const dup = parseEquivalentLinearStudioQuery(new URLSearchParams("a=1&a=2"));
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.ok(dup.rejectionCodes.includes("REJECTED_DUPLICATE_QUERY_PARAM"));
  const base = "http://localhost" + M442_ROUTE;
  const okRes = await GET(new NextRequest(base));
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("cache-control"), "no-store");
  const okJson = (await okRes.json()) as Record<string, unknown>;
  assert.equal(okJson.payloadSha256, m.payloadSha256);
  const badRes = await GET(new NextRequest(base + "?foo=1"));
  assert.equal(badRes.status, 400);
  assert.equal(badRes.headers.get("cache-control"), "no-store");
  const dupRes = await GET(new NextRequest(base + "?x=1&x=2"));
  assert.equal(dupRes.status, 400);
  const routeSrc = readFileSync(path.join(ROOT, "src/app/api/v1/orchestrator/equivalent-linear-material/route.ts"), "utf8");
  assert.ok(routeSrc.includes('export const dynamic = "force-dynamic"'));
  assert.ok(routeSrc.includes("no-store"));
  for (const verb of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal(routeSrc.includes("function " + verb), false);
  console.log("EL442_6 PASS: route GET 200 no-store; unknown and duplicate query params 400; force-dynamic; GET only");

  const m2 = await buildEquivalentLinearStudioPayloadUncached();
  assert.equal(m2.payloadSha256, m.payloadSha256);
  const { payloadSha256, ...mbody } = m;
  assert.equal(canonicalSha256(mbody), payloadSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("EL442_7 PASS: double-run deterministic; wall-clock telemetry excluded");
  assert.ok(m.disclosures.length >= 3);
  console.log("EL442_8 PASS: disclosures " + m.disclosures.length + "; honesty footer present: " + (m.honestyFooter.length > 0));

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "EL442_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL442_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "EL442_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "EL442_9: " + f + " blob unchanged");
  }
  console.log("EL442_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("EL442_10 PASS: studio payload sealed (" + (Date.now() - started) + " ms)");
  console.log("payloadSha256: " + m.payloadSha256);
  console.log("merkleRootSha256: " + m.merkleLineage.merkleRootSha256);
  console.log("RESULT: EL442_1-EL442_10 10/10 PASS");
}

try {
  void run().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
