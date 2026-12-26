import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET } from "../src/app/api/v1/orchestrator/commercial-launch-dossier/route";

async function main(): Promise<void> {
  // 1. Default GET returns full canonical payload with Cache-Control: no-store
  const reqAll = new NextRequest("http://localhost/api/v1/orchestrator/commercial-launch-dossier");
  const resAll = await GET(reqAll);
  assert.equal(resAll.status, 200);
  assert.equal(resAll.headers.get("cache-control"), "no-store");
  const data = (await resAll.json()) as Record<string, unknown>;
  assert.equal(data.ok, true);
  assert.equal(data.milestone, "M457");
  assert.equal(data.readOnly, true);
  assert.ok(typeof data.payloadSha256 === "string" && data.payloadSha256.length === 64);
  assert.ok(data.proofBrief && data.disclosureLedger && data.agentHandoffBundle && data.merkleVerification);

  // Determinism check
  const resAll2 = await GET(reqAll);
  const data2 = (await resAll2.json()) as Record<string, unknown>;
  assert.equal(data.payloadSha256, data2.payloadSha256);

  // 2. Section filter works
  const reqMerkle = new NextRequest(
    "http://localhost/api/v1/orchestrator/commercial-launch-dossier?section=merkle",
  );
  const resMerkle = await GET(reqMerkle);
  assert.equal(resMerkle.status, 200);
  const mData = (await resMerkle.json()) as Record<string, unknown>;
  assert.equal(mData.section, "merkle");
  assert.ok(mData.merkleVerification);
  assert.equal(mData.proofBrief, undefined);

  // 3. Unknown query param fails closed with 400
  const reqBad = new NextRequest(
    "http://localhost/api/v1/orchestrator/commercial-launch-dossier?foo=bar",
  );
  const resBad = await GET(reqBad);
  assert.equal(resBad.status, 400);
  assert.equal(resBad.headers.get("cache-control"), "no-store");

  // 4. Duplicate query param fails closed with 400
  const reqDup = new NextRequest(
    "http://localhost/api/v1/orchestrator/commercial-launch-dossier?section=brief&section=merkle",
  );
  const resDup = await GET(reqDup);
  assert.equal(resDup.status, 400);

  console.log(
    JSON.stringify(
      {
        milestone: "M457",
        status: "PASS",
        route: data.route,
        payloadSha256: data.payloadSha256,
        readiness: data.readiness,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
