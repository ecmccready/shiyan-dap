import { NextRequest } from "next/server";
import { GET } from "../src/app/api/v1/orchestrator/aethel-asset/route";
import { sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { buildM481AethelAssetMerkleLineageManifest } from "../src/lib/aethel-asset/m481-asset-merkle";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  // 1. Default full response
  const resFull = await GET(new NextRequest("http://localhost:3000/api/v1/orchestrator/aethel-asset"));
  assert(resFull.status === 200, "expected HTTP 200 for default GET");
  assert(resFull.headers.get("cache-control") === "no-store", "Cache-Control must be no-store");
  const bodyFull = (await resFull.json()) as Record<string, unknown>;
  assert(bodyFull.ok === true, "expected ok: true");
  assert(bodyFull.readOnly === true, "expected readOnly: true");
  assert(bodyFull.section === "full", "expected section: full");

  const { payloadSha256, ...restFull } = bodyFull;
  assert(typeof payloadSha256 === "string" && payloadSha256 === sha256Json(restFull), "payloadSha256 mismatch");

  // Verify Merkle root parity with M481
  const m481 = await buildM481AethelAssetMerkleLineageManifest();
  const lineage = bodyFull.merkleLineage as Record<string, unknown>;
  assert(
    lineage.merkleRootSha256 === m481.lineage.merkleRootSha256,
    "API Merkle root must match M481 canonical Merkle root",
  );

  // 2. Summary section response
  const resSummary = await GET(
    new NextRequest("http://localhost:3000/api/v1/orchestrator/aethel-asset?section=summary"),
  );
  assert(resSummary.status === 200, "expected HTTP 200 for section=summary");
  const bodySummary = (await resSummary.json()) as Record<string, unknown>;
  assert(bodySummary.section === "summary", "expected section: summary");

  // 3. Fail-closed on unknown query parameter
  const resUnknown = await GET(
    new NextRequest("http://localhost:3000/api/v1/orchestrator/aethel-asset?foo=bar"),
  );
  assert(resUnknown.status === 400, "unknown query param must fail closed with HTTP 400");

  // 4. Fail-closed on duplicate query parameter
  const resDup = await GET(
    new NextRequest("http://localhost:3000/api/v1/orchestrator/aethel-asset?section=full&section=summary"),
  );
  assert(resDup.status === 400, "duplicate query param must fail closed with HTTP 400");

  // 5. Fail-closed on invalid section value
  const resBad = await GET(
    new NextRequest("http://localhost:3000/api/v1/orchestrator/aethel-asset?section=invalid"),
  );
  assert(resBad.status === 400, "invalid section must fail closed with HTTP 400");

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: "M482",
        route: "/api/v1/orchestrator/aethel-asset",
        fullPayloadSha256: payloadSha256,
        merkleRootSha256: lineage.merkleRootSha256,
        cacheControl: resFull.headers.get("cache-control"),
        failClosed400Verified: true,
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
