/**
 * M540 verification suite: read-only GET /api/v1/orchestrator/bootstrap-preseed.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/bootstrap-preseed/route";
import { isRecord, sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runPreseedAdversarialProbes } from "../src/lib/bootstrap-preseed/m539-preseed-readiness-rubric";

const FILES = [
  "src/app/api/v1/orchestrator/bootstrap-preseed/route.ts",
  "scripts/check-m540-bootstrap-preseed-api.ts",
];

const banned = [
  new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
  new RegExp("diag" + "nos", "i"),
  new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  new RegExp(":\\s*" + "an" + "y\\b"),
  new RegExp("\\bas\\s+" + "an" + "y\\b"),
  new RegExp("<" + "an" + "y>"),
  new RegExp("/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|" + "\\/" + "glob" + "al" + "\\/", "i"),
];
function scanBanned(files: readonly string[]): void {
  for (const rel of files) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }
}

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/bootstrap-preseed" + query));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

async function run(): Promise<void> {
  const started = Date.now();
  const full = await call("");
  assert.equal(full.status, 200);
  assert.equal(full.cache, "no-store");
  assert.ok(isRecord(full.body));
  const body = full.body;
  assert.equal(body.ok, true);
  assert.equal(body.readOnly, true);
  const { payloadSha256, ...rest } = body;
  assert.equal(payloadSha256, sha256Json(rest), "payload seal");
  const again = await call("");
  assert.ok(isRecord(again.body));
  assert.equal(again.body.payloadSha256, payloadSha256, "deterministic");

  for (const key of ["trajectory", "moatDossier", "ipAndLicensing", "readinessRubric", "antiOverclaimProbes"]) {
    assert.ok(isRecord(body[key]), "missing " + key);
  }
  assert.ok(isRecord(body.antiOverclaimProbes));
  assert.equal(body.antiOverclaimProbes.totalProbeCount, 14);
  assert.equal(body.antiOverclaimProbes.rejectedProbeCount, 14);
  assert.equal(body.antiOverclaimProbes.allProbesRejected, true);
  assert.equal(body.antiOverclaimProbes.honestClaimAccepted, true);

  const summary = await call("?section=summary");
  assert.equal(summary.status, 200);
  assert.ok(isRecord(summary.body));
  assert.equal(summary.body.section, "summary");
  const { payloadSha256: summarySha, ...summaryRest } = summary.body;
  assert.equal(summarySha, sha256Json(summaryRest), "summary seal");
  assert.equal((await call("?section=full")).status, 200);

  for (const q of ["?foo=1", "?section=summary&section=summary", "?section=bogus", "?section=full&x=2"]) {
    const r = await call(q);
    assert.equal(r.status, 400, q + " must fail closed");
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body));
    assert.equal(r.body.errorCode, "INVALID_QUERY_PARAMETERS_FAIL_CLOSED");
  }

  for (const handler of [POST, PUT, PATCH, DELETE]) {
    const res = await handler();
    assert.equal(res.status, 405, "mutation must be 405");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("allow"), "GET");
  }

  const probes = runPreseedAdversarialProbes();
  assert.equal(probes.rejectedProbeCount, 14);

  assert.ok(isRecord(body.honesty));
  assert.equal(body.honesty.canOverrideCpuGate, false);
  assert.equal(body.honesty.billingWritesEnabled, false);
  assert.equal(body.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(body.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(body.honesty.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(body.honesty.physicalBoardStatus, "needs real board");

  const text = JSON.stringify(body);
  for (const secret of ["SECRET", "password", "api_key", "BEGIN PRIVATE KEY"]) {
    assert.equal(text.includes(secret), false, "no secrets: " + secret);
  }

  scanBanned(FILES);
  console.log("M540 PASS: bootstrap pre-seed API");
  console.log("  payloadSha256=" + String(payloadSha256));
  console.log("  summaryPayloadSha256=" + String(summarySha));
  console.log("  probes=" + String(body.antiOverclaimProbes.rejectedProbeCount) + "/" + String(body.antiOverclaimProbes.totalProbeCount));
  console.log("  elapsedMs=" + String(Date.now() - started));
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
