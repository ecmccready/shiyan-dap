/**
 * M525 verification suite: read-only GET /api/v1/orchestrator/virtual-silicon-foundry.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/virtual-silicon-foundry/route";
import { isRecord, sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

const FILES = [
  "src/app/api/v1/orchestrator/virtual-silicon-foundry/route.ts",
  "scripts/check-m525-virtual-silicon-foundry-api.ts",
];

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/virtual-silicon-foundry" + query));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

async function run(): Promise<void> {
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

  for (const key of ["cpuOnlyVirtualArchBenchmarks", "referenceEnvelopeBottleneckMatrix", "foundryMerkleLineage", "antiOverclaimGate"]) {
    assert.ok(isRecord(body[key]), "missing " + key);
  }
  assert.ok(isRecord(body.foundryMerkleLineage));
  assert.equal(body.foundryMerkleLineage.lineage !== undefined || typeof body.foundryMerkleLineage.merkleRootSha256 === "string", true);
  assert.ok(isRecord(body.antiOverclaimGate));
  assert.equal(body.antiOverclaimGate.allProbesRejected, true);
  assert.equal(body.antiOverclaimGate.rejectedProbeCount, body.antiOverclaimGate.totalProbeCount);

  const summary = await call("?section=summary");
  assert.equal(summary.status, 200);
  assert.ok(isRecord(summary.body));
  assert.equal(summary.body.section, "summary");
  assert.ok(isRecord(summary.body.foundryMerkleLineage));
  const root = summary.body.foundryMerkleLineage.merkleRootSha256;

  const fullLineage = body.foundryMerkleLineage;
  assert.ok(isRecord(fullLineage.lineage));
  assert.equal(root, fullLineage.lineage.merkleRootSha256);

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

  const text = JSON.stringify(body);
  for (const secret of ["SECRET", "password", "api_key", "BEGIN PRIVATE KEY"]) {
    assert.equal(text.includes(secret), false, "no secrets: " + secret);
  }
  assert.ok(isRecord(body.honesty));
  assert.equal(body.honesty.canOverrideCpuGate, false);
  assert.equal(body.honesty.liveHardwareMeasured, false);
  assert.equal(body.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(body.honesty.physicalChipStatus, "NOT_ESTABLISHED");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M525 PASS: virtual silicon foundry API");
  console.log("  payloadSha256=" + String(payloadSha256));
  console.log("  foundryMerkleRootSha256=" + String(root));
  console.log("  antiOverclaim=" + String(body.antiOverclaimGate.rejectedProbeCount) + "/" + String(body.antiOverclaimGate.totalProbeCount));
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
