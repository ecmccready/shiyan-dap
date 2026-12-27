/**
 * M572 verification suite: read-only multi-generation successor Studio API.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/multigen-successor/route";
import { isRecord, sha256Json } from "../src/lib/multigen-successor/m568-multigen-sealed-ledger";

const FILES = [
  "src/app/api/v1/orchestrator/multigen-successor/route.ts",
  "scripts/check-m572-multigen-successor-api.ts",
];

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/multigen-successor" + query));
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
  assert.equal(full.body.milestone, "M572");

  const summary = await call("?section=summary");
  assert.equal(summary.status, 200);
  assert.ok(isRecord(summary.body));
  const { payloadSha256: summarySha, ...summaryRest } = summary.body;
  assert.equal(summarySha, sha256Json(summaryRest));
  assert.equal(summary.body.section, "summary");

  const fullExplicit = await call("?section=full");
  assert.ok(isRecord(fullExplicit.body));
  assert.equal(fullExplicit.body.payloadSha256, payloadSha256, "deterministic payload");
  const summaryAgain = await call("?section=summary");
  assert.ok(isRecord(summaryAgain.body));
  assert.equal(summaryAgain.body.payloadSha256, summarySha, "memoized summary stable");

  for (const q of ["?foo=1", "?section=summary&section=summary", "?section=bogus", "?section=full&x=2", "?section="]) {
    const r = await call(q);
    assert.equal(r.status, 400, q + " must fail closed");
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body));
    assert.equal(r.body.errorCode, "INVALID_QUERY_PARAMETERS_FAIL_CLOSED");
  }
  const afterBad = await call("");
  assert.ok(isRecord(afterBad.body));
  assert.equal(afterBad.body.payloadSha256, payloadSha256, "failures not cached");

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
  assert.ok(isRecord(summary.body.antiOverclaimGate));
  assert.equal(summary.body.antiOverclaimGate.gateVerdict, "PASS_FAIL_CLOSED");
  assert.ok(isRecord(summary.body.multigenReplayVerifier));
  assert.equal(summary.body.multigenReplayVerifier.verdict, "REPLAY_VERIFIED");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m56" + "3", "m56" + "4", "m56" + "5", "m56" + "6", "m56" + "7"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(t), false, "parallel pass import " + other);
    }
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "slow " + elapsed);
  console.log("M572 PASS: multi-generation successor API");
  console.log("  payloadSha256=" + String(payloadSha256));
  console.log("  summaryPayloadSha256=" + String(summarySha));
  console.log("  elapsedMs=" + elapsed);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
