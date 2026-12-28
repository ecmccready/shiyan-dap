/**
 * M603 verification suite: read-only Material Z E3 Generalized Autonomous Intelligence API.
 * Pass 3, PR 1 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/material-z-e3/route";
import { canonicalSha256, isRecord } from "../src/lib/multigen-successor/m563-disjoint-workload-taxonomy";

const FILES = ["src/app/api/v1/orchestrator/material-z-e3/route.ts",
  "src/lib/material-z-e3/m603-e3-intelligence-payload.ts",
  "scripts/check-m603-e3-intelligence-api.ts"];

const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

async function call(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/material-z-e3" + query));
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
  assert.equal(full.status, 200);
  assert.equal(full.cache, "no-store");
  assert.ok(isRecord(full.body));
  assert.equal(digestOk(full.body), true, "payload digest");
  assert.equal(full.body.section, "full");
  assert.equal(full.body.readOnly, true);
  assert.equal(full.body.milestone, "M603");
  assert.equal(full.body.billingWritesEnabled, false);
  assert.equal(full.body.sealedAcv2Preserved, true);
  assert.equal(full.body.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(full.body.honestyFooter, FOOTER, "verbatim honesty footer");
  for (const key of ["summary", "crossDomainTransfer", "strategyDiscovery", "endogenousLearner", "fullCostEconomics", "sealedLedger", "honesty"]) {
    assert.ok(isRecord(full.body[key]), "full payload missing " + key);
  }
  console.log("M603_1 PASS: GET full payload 200, no-store, deterministic digest, honesty fields");

  const sectionKeys: Record<string, string> = {
    summary: "summary",
    transfer: "crossDomainTransfer",
    discovery: "strategyDiscovery",
    endogenous: "endogenousLearner",
    ledger: "sealedLedger",
    honesty: "honesty",
  };
  const digests: Record<string, unknown> = {};
  for (const [section, key] of Object.entries(sectionKeys)) {
    const r = await call("?section=" + section);
    assert.equal(r.status, 200, section);
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body));
    assert.equal(r.body.section, section);
    assert.equal(digestOk(r.body), true, section + " digest");
    assert.ok(isRecord(r.body[key]), section + " missing " + key);
    assert.equal(r.body.honestyFooter, FOOTER);
    const again = await call("?section=" + section);
    assert.ok(isRecord(again.body));
    assert.equal(again.body.payloadSha256, r.body.payloadSha256, section + " memoized stable");
    digests[section] = r.body.payloadSha256;
  }
  const explicitFull = await call("?section=full");
  assert.ok(isRecord(explicitFull.body));
  assert.equal(explicitFull.body.payloadSha256, full.body.payloadSha256);
  console.log("M603_2 PASS: sections summary|transfer|discovery|endogenous|ledger|honesty each 200 with stable digest");

  for (const q of ["?foo=1", "?section=summary&section=summary", "?section=bogus", "?section=transfer&x=2", "?section="]) {
    const r = await call(q);
    assert.equal(r.status, 400, q + " must fail closed");
    assert.equal(r.cache, "no-store");
    assert.ok(isRecord(r.body));
    assert.equal(r.body.errorCode, "INVALID_QUERY_PARAMETERS_FAIL_CLOSED");
  }
  const afterBad = await call("");
  assert.ok(isRecord(afterBad.body));
  assert.equal(afterBad.body.payloadSha256, full.body.payloadSha256, "failures not cached");
  console.log("M603_3 PASS: unknown, duplicate, invalid query fails closed with 400");

  for (const handler of [POST, PUT, PATCH, DELETE]) {
    const res = await handler();
    assert.equal(res.status, 405, "mutation must be 405");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("allow"), "GET");
  }
  console.log("M603_4 PASS: POST/PUT/PATCH/DELETE return 405 Allow: GET");

  const honesty = full.body.honesty;
  assert.ok(isRecord(honesty));
  assert.equal(honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(honesty.canOverrideCpuGate, false);
  assert.equal(honesty.physicalChip, "NOT_ESTABLISHED");
  assert.equal(honesty.physicalBoard, "needs real board");
  assert.equal(honesty.sealedAc2Verdict, "NOT_MET");
  assert.equal(honesty.billingWritesEnabled, false);
  const econ = full.body.fullCostEconomics;
  assert.ok(isRecord(econ));
  assert.equal(econ.n1HonestlyNotPromoted, true);
  assert.equal(econ.n10Promoted, true);
  const ledger = full.body.sealedLedger;
  assert.ok(isRecord(ledger));
  assert.equal(ledger.hashChainVerified, true);
  assert.equal(ledger.allInclusionProofsVerified, true);
  const transfer = full.body.crossDomainTransfer;
  assert.ok(isRecord(transfer));
  assert.equal(transfer.verdict, "TRANSFER_OBSERVED_ON_DEEP_UNSEEN_COMPOSITIONAL_FAMILIES");
  console.log("M603_5 PASS: honesty block, N=1 NOT_PROMOTED vs N=10 PROMOTED, sealed ledger verified, transfer verdict");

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
    const imports = t.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l));
    for (const l of imports) assert.equal(/m(59[3-9]|60[0-2])-/.test(l), false, "parallel pass import: " + l);
  }
  console.log("M603_6 PASS: 0 banned terms, 0 escape types, no Pass 1/Pass 2 imports");

  console.log("M603 PASS: Material Z E3 read-only intelligence API");
  console.log("  payloadSha256=" + String(full.body.payloadSha256));
  console.log("  sectionDigests=" + JSON.stringify(digests));
  console.log("  elapsedMs=" + String(Date.now() - started));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
