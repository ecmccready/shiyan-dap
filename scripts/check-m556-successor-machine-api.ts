/**
 * M556 verification suite: read-only successor machine proof Studio API.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/successor-machine-proof/route";
import { isRecord, sha256Json } from "../src/lib/successor-machine-proof/m552-sealed-successor-ledger";

const FILES = [
  "src/app/api/v1/orchestrator/successor-machine-proof/route.ts",
  "scripts/check-m556-successor-machine-api.ts",
];

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/successor-machine-proof" + query));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

async function main(): Promise<void> {
  const started = Date.now();
  const full = await call("");
  assert.equal(full.status, 200);
  assert.equal(full.cache, "no-store");
  assert.ok(isRecord(full.body));
  const { payloadSha256, ...rest } = full.body;
  assert.equal(payloadSha256, sha256Json(rest), "payload digest");
  assert.equal(full.body.section, "full");
  assert.equal(full.body.readOnly, true);

  const summary = await call("?section=summary");
  assert.equal(summary.status, 200);
  assert.ok(isRecord(summary.body));
  const { payloadSha256: summarySha, ...summaryRest } = summary.body;
  assert.equal(summarySha, sha256Json(summaryRest));
  assert.equal(summary.body.section, "summary");

  const again = await call("?section=full");
  assert.ok(isRecord(again.body));
  assert.equal(again.body.payloadSha256, payloadSha256, "deterministic payload");

  const summaryAgain = await call("?section=summary");
  assert.ok(isRecord(summaryAgain.body));
  assert.equal(summaryAgain.body.payloadSha256, summarySha, "memoized summary stable");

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

  assert.ok(isRecord(full.body.honesty));
  assert.equal(full.body.honesty.canOverrideCpuGate, false);
  assert.equal(full.body.honesty.liveHardwareMeasured, false);
  assert.equal(full.body.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(full.body.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(full.body.honesty.physicalBoardStatus, "needs real board");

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
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "slow " + elapsed);
  console.log("M556 PASS: successor machine proof API");
  console.log("  payloadSha256=" + String(payloadSha256));
  console.log("  summaryPayloadSha256=" + String(summarySha));
  console.log("  elapsedMs=" + elapsed);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
