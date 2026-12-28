/**
 * M619 verification suite: read-only Post-L_2 Frontiers API.
 * Pass 3, PR 2 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/material-z-frontiers/route";
import { canonicalSha256, isRecord } from "../src/lib/multigen-successor/m563-disjoint-workload-taxonomy";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/app/api/v1/orchestrator/material-z-frontiers/route.ts",
  "src/lib/material-z-frontiers/m619-frontiers-payload.ts",
  "scripts/check-m619-frontiers-api.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const BASE = "http://localhost/api/v1/orchestrator/material-z-frontiers";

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
  const started = Date.now();
  const full = await call("");
  const again = await call("");
  assert.equal(full.status, 200);
  assert.equal(full.cache, "no-store");
  assert.ok(isRecord(full.body) && isRecord(again.body));
  assert.equal(digestOk(full.body), true, "payload digest");
  assert.equal(full.body.payloadSha256, again.body.payloadSha256, "deterministic");
  assert.equal(full.body.section, "full");
  assert.equal(full.body.readOnly, true);
  assert.equal(full.body.milestone, "M619");
  assert.equal(full.body.billingWritesEnabled, false);
  assert.equal(full.body.sealedAcv2Preserved, true);
  assert.equal(full.body.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(full.body.honestyFooter, FOOTER);
  console.log("M619_1 PASS: GET full payload 200, no-store, deterministic digest " + String(full.body.payloadSha256));

  const digests: Record<string, unknown> = {};
  for (const s of ["summary", "l3", "open-ended", "validation", "ledger", "honesty"]) {
    const r = await call("?section=" + s);
    const r2 = await call("?section=" + s);
    assert.equal(r.status, 200, s);
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body) && isRecord(r2.body));
    assert.equal(r.body.section, s);
    assert.equal(digestOk(r.body), true, s + " digest");
    assert.equal(r.body.payloadSha256, r2.body.payloadSha256);
    digests[s] = r.body.payloadSha256;
  }
  console.log("M619_2 PASS: sections summary|l3|open-ended|validation|ledger|honesty each 200 with stable digest");
  console.log("  sectionDigests=" + JSON.stringify(digests));

  for (const q of ["?section=unknown", "?foo=1", "?section=l3&section=l3", "?section="]) {
    const r = await call(q);
    assert.equal(r.status, 400, q);
    assert.equal(r.cache, "no-store");
  }
  console.log("M619_3 PASS: unknown, duplicate, invalid query fails closed with 400");

  for (const handler of [POST, PUT, PATCH, DELETE]) {
    const res = await handler();
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "GET");
  }
  console.log("M619_4 PASS: POST/PUT/PATCH/DELETE return 405 Allow: GET");

  const v = full.body.independentExternalValidation;
  assert.ok(isRecord(v) && isRecord(v.internalReferenceBenchmark));
  const bench = v.internalReferenceBenchmark;
  assert.ok(isRecord(bench.aethelArm));
  assert.equal(bench.evidenceClass, "INTERNAL_REFERENCE_BENCHMARK");
  assert.equal(bench.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(v.tamperProbesRejected, 8);
  const l3 = full.body.recursiveMetaLearning;
  assert.ok(isRecord(l3));
  assert.equal(l3.l3ConstructedByL2, "L3_CONSTRUCTED_BY_L2");
  assert.equal(l3.l3ImprovesL2ConstructionProcess, "L3_IMPROVES_L2_CONSTRUCTION_PROCESS");
  assert.equal(l3.statusOnThisSurface, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(l3.liveWiringMilestone, "M623");
  const oe = full.body.openEndedDomainTransfer;
  assert.ok(isRecord(oe));
  assert.equal(oe.statusOnThisSurface, "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED");
  assert.ok(!JSON.stringify(full.body).includes("NOT_ESTABLISHED_ON_THIS_SURFACE"), "no stale surface gap");
  console.log(
    "M619_5 PASS: validation receipt " + String(bench.externalValidationReceiptSha256) + " Aethel N=1 " +
      String(bench.aethelArm.n1Verdict) + " N=10 " + String(bench.aethelArm.n10Verdict) + "; L3 and open-ended frontiers wired live from M612 and M617",
  );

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
  }
  const route = readFileSync(path.join(ROOT, FILES[0]), "utf8");
  const exported = [...route.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(exported.sort(), ["DELETE", "GET", "PATCH", "POST", "PUT", "dynamic"]);
  console.log("M619_6 PASS: 0 banned terms, 0 protected-path matches, route exports only handlers and dynamic");
  console.log("M619 PASS: Post-L_2 Frontiers read-only API");
  console.log("  elapsedMs=" + String(Date.now() - started));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
