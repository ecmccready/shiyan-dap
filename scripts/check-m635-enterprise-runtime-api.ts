/**
 * M635 verification suite: read-only Enterprise Runtime API.
 * Pass 3, PR 2 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/enterprise-runtime/route";
import { canonicalSha256, isRecord } from "../src/lib/multigen-successor/m563-disjoint-workload-taxonomy";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/app/api/v1/orchestrator/enterprise-runtime/route.ts",
  "src/lib/enterprise-runtime/m635-enterprise-runtime-payload.ts",
  "scripts/check-m635-enterprise-runtime-api.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const BASE = "http://localhost/api/v1/orchestrator/enterprise-runtime";

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest(BASE + query));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

function digestOk(body: unknown): boolean {
  if (!isRecord(body)) return false;
  const { payloadSha256, ...rest } = body;
  return payloadSha256 === canonicalSha256(rest);
}

async function main(): Promise<void> {
  const full = await call("");
  const again = await call("");
  assert.equal(full.status, 200);
  assert.equal(full.cache, "no-store");
  assert.ok(isRecord(full.body) && isRecord(again.body));
  assert.equal(digestOk(full.body), true, "payload digest");
  assert.equal(full.body.payloadSha256, again.body.payloadSha256, "deterministic");
  assert.equal(full.body.section, "full");
  assert.equal(full.body.readOnly, true);
  assert.equal(full.body.milestone, "M635");
  assert.equal(full.body.billingWritesEnabled, false);
  assert.equal(full.body.sealedAcv2Preserved, true);
  assert.equal(full.body.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(full.body.honestyFooter, FOOTER);
  assert.ok(isRecord(full.body.storage));
  assert.equal(full.body.storage.durableTenantStorageOnThisSurface, "NOT_ESTABLISHED_ON_THIS_SURFACE");
  assert.equal(full.body.storage.vercelDefaultStorageEphemeral, true);
  assert.ok(isRecord(full.body.honesty) && Array.isArray(full.body.honesty.standingDevelopmentRules));
  assert.equal(full.body.honesty.standingDevelopmentRules.length, 5);
  console.log("M635_1 PASS: GET full payload 200, no-store, deterministic digest " + String(full.body.payloadSha256));

  for (const s of ["summary", "storage", "runtime", "blackwell", "benchmark", "governance", "honesty"]) {
    const r = await call("?section=" + s);
    const r2 = await call("?section=" + s);
    assert.equal(r.status, 200, s);
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body) && isRecord(r2.body));
    assert.equal(r.body.section, s);
    assert.equal(digestOk(r.body), true, s + " digest");
    assert.equal(r.body.payloadSha256, r2.body.payloadSha256);
    assert.ok(s in r.body, s + " present");
    console.log("  section=" + s + " payloadSha256=" + String(r.body.payloadSha256));
  }
  console.log("M635_2 PASS: 7/7 sections 200, no-store, deterministic digests");

  for (const q of ["?section=unknown", "?section=summary&section=storage", "?foo=1", "?section="]) {
    const r = await call(q);
    assert.equal(r.status, 400, q);
    assert.equal(r.cache, "no-store");
  }
  console.log("M635_3 PASS: unknown, duplicate, extra, and empty section queries rejected with 400");

  for (const [name, handler] of [["POST", POST], ["PUT", PUT], ["PATCH", PATCH], ["DELETE", DELETE]] as const) {
    const res = await handler();
    assert.equal(res.status, 405, name);
    assert.equal(res.headers.get("allow"), "GET");
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  console.log("M635_4 PASS: POST/PUT/PATCH/DELETE rejected with 405, Allow: GET");

  const routeSrc = readFileSync(path.join(ROOT, "src/app/api/v1/orchestrator/enterprise-runtime/route.ts"), "utf8");
  const routeExports = [...routeSrc.matchAll(/export\s+(?:async\s+)?(?:const|function)\s+(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...routeExports].sort(), ["DELETE", "GET", "PATCH", "POST", "PUT", "dynamic"]);
  console.log("M635_5 PASS: route exports only handlers and route config");

  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const guarded = new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i");
  for (const rel of FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, rel + " banned " + String(re));
    assert.equal(guarded.test(content) || guarded.test(rel), false, rel + " protected");
    for (const line of content.split("\n")) {
      if (/^\s*(import|export)\b.*\bfrom\b/.test(line)) assert.equal(/m6(2[4-9]|3[0-3])-/.test(line), false, "parallel pass import " + rel);
    }
  }
  console.log("M635_6 PASS: 0 banned terms, 0 protected-path matches, 0 Pass 1 / Pass 2 imports");
  console.log("M635 PASS: Enterprise Runtime API");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
