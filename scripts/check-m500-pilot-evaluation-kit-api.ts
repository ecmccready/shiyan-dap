/**
 * M500 verification suite: Read-only GET /api/v1/orchestrator/pilot-evaluation-kit.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/v1/orchestrator/pilot-evaluation-kit/route";
import { canonicalSha256, isRecord } from "../src/lib/equivalent-linear-material/m440-equivalent-linear-merkle-lineage";

const ROOT = process.cwd();
const FILES = [
  "src/app/api/v1/orchestrator/pilot-evaluation-kit/route.ts",
  "scripts/check-m500-pilot-evaluation-kit-api.ts",
];

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/pilot-evaluation-kit" + query));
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
  assert.equal(payloadSha256, canonicalSha256(rest), "payload seal");
  const again = await call("");
  assert.ok(isRecord(again.body));
  assert.equal(again.body.payloadSha256, payloadSha256, "deterministic");

  const summary = await call("?section=summary");
  assert.equal(summary.status, 200);
  assert.ok(isRecord(summary.body));
  assert.equal(summary.body.section, "summary");

  for (const q of ["?section=full", "?foo=1", "?section=summary&section=summary", "?section=bogus", "?section=full&x=2"]) {
    const r = await call(q === "?section=full" ? q : q);
    if (q === "?section=full") {
      assert.equal(r.status, 200);
    } else {
      assert.equal(r.status, 400, q + " must fail closed");
      assert.equal(r.cache, "no-store");
      assert.ok(isRecord(r.body));
      assert.equal(r.body.errorCode, "INVALID_QUERY_PARAMETERS_FAIL_CLOSED");
    }
  }

  const text = JSON.stringify(body);
  for (const secret of ["SECRET", "password", "api_key", "BEGIN PRIVATE KEY"]) {
    assert.equal(text.includes(secret), false, "no secrets: " + secret);
  }
  assert.ok(isRecord(body.honesty));
  assert.equal(body.honesty.billingWritesEnabled, false);
  assert.equal(body.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");

  const routeSrc = readFileSync(path.join(ROOT, FILES[0]), "utf8");
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal(routeSrc.includes("function " + method), false, "GET only");
  }

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
  }

  const gate = isRecord(body.pilotKitGate) ? body.pilotKitGate : {};
  console.log("M500 PASS: pilot evaluation kit API");
  console.log("  payloadSha256=" + String(payloadSha256));
  console.log("  gateVerdict=" + String(gate.gateVerdict));
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
