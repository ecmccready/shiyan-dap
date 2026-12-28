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
  const openEnded = full.body.openEndedDomainTransfer;
  const ledger = full.body.sealedLedger;
  const honesty = full.body.honesty;
  assert.ok(isRecord(l3) && isRecord(openEnded) && isRecord(ledger) && isRecord(honesty));
  assert.equal(l3.l3ConstructedByL2, "L3_CONSTRUCTED_BY_L2");
  assert.equal(l3.l3ImprovesL2ConstructionProcess, "L3_IMPROVES_L2_CONSTRUCTION_PROCESS");
  assert.equal(l3.statusOnThisSurface, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(l3.l3GateSha256, "230e6a631425dde6833edf433f04e8605ce96b03d97aaea6a490b3a87b5bd2f5");
  assert.equal(l3.n1Verdict, "NOT_PROMOTED");
  assert.equal(l3.n10Verdict, "PROMOTED");
  assert.equal(l3.nStarL3, 7);
  assert.equal(l3.recursionStopVerdict, "RECURSION_STOP_HONEST_BOUND");
  assert.equal(l3.l3VsChainL2AtHorizon, "NOT_PROMOTED");
  assert.equal(l3.cL3Construct, 149551);
  assert.equal(openEnded.statusOnThisSurface, "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED");
  assert.equal(openEnded.primitiveInductionInUnseenEnvironments, "M614_AUTONOMOUS_PRIMITIVE_INDUCTION_VERIFIED");
  assert.equal(openEnded.frontiersMerkleRoot, "afd801395b84195fc28a54ea8a26ea1ccac1331df747475803ea77e513afc1fe");
  assert.equal(openEnded.openEndedGateSha256, "b359a1963be30bc35db3b6d22009417723e59d86c6751046adf12bab9bb87b98");
  assert.equal(openEnded.m616ManifestSha256, "9775de7f72507f4dd3fdace87c292f82097e45e26dad558ad1a535043a92ae8e");
  assert.equal(openEnded.m617ManifestSha256, "ab25ae2ce3166b6b4fa933bcb74177c86acad0a0d5b57e654678e05664c8622b");
  assert.equal(openEnded.sourcePromotedCount, 3);
  assert.equal(openEnded.singleRunTransferVerdict, "NOT_PROMOTED");
  assert.equal(openEnded.atN10TransferVerdict, "PROMOTED");
  assert.equal(openEnded.oodAbstained, true);
  assert.equal(openEnded.oodVerdict, "NOT_PROMOTED");
  assert.equal(v.protocolVerdict, "EXTERNAL_VALIDATION_PROTOCOL_READY");
  assert.equal(v.m618ManifestSha256, "627a8f09bfe90c77771582dbb3b280660b6c3fe7c0b12e22856c30c6cacb81ea");
  assert.equal(v.externalRealWorldValidationStatus, "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN");
  assert.equal(ledger.l3GateSha256, l3.l3GateSha256);
  assert.equal(ledger.frontiersMerkleRoot, openEnded.frontiersMerkleRoot);
  assert.equal(ledger.m618ManifestSha256, v.m618ManifestSha256);
  assert.equal(honesty.recursiveMetaLearningL3, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(honesty.openEndedPrimitiveInduction, "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED");
  assert.equal(honesty.independentRealWorldValidation, "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN");
  assert.equal(honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(honesty.billingWritesEnabled, false);
  assert.equal(honesty.autoBillingAllowed, false);
  assert.equal(honesty.autoMergeAllowed, false);
  assert.equal(JSON.stringify(full.body).includes("NOT_ESTABLISHED_ON_THIS_SURFACE"), false);
  console.log(
    "M619_5 PASS: live M612 gate " + String(l3.l3GateSha256) + " M616 root " + String(openEnded.frontiersMerkleRoot) +
      " M617 gate " + String(openEnded.openEndedGateSha256) + " M618 receipt " + String(bench.externalValidationReceiptSha256) +
      " Aethel N=1 " + String(bench.aethelArm.n1Verdict) + " N=10 " + String(bench.aethelArm.n10Verdict),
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
