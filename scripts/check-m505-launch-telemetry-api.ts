/**
 * M505 verification gate: Read-only GET /api/v1/orchestrator/launch-telemetry Studio API.
 *
 * Reproduce:
 *   npx tsx scripts/check-m505-launch-telemetry-api.ts
 */
import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST, PUT } from "../src/app/api/v1/orchestrator/launch-telemetry/route";
import { buildM501MerkleContinuityManifest } from "../src/lib/production-launch/m501-merkle-continuity-auditor";
import { buildM504GovernanceManifest } from "../src/lib/production-launch/m504-governance-manifest";

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

const BASE = "http://localhost:3000/api/v1/orchestrator/launch-telemetry";

async function main(): Promise<void> {
  const resFull = await GET(new NextRequest(BASE));
  assert(resFull.status === 200, "expected HTTP 200 for default GET");
  assert(resFull.headers.get("cache-control") === "no-store", "Cache-Control must be no-store");
  const body = (await resFull.json()) as Record<string, unknown>;
  assert(body.ok === true, "expected ok: true");
  assert(body.readOnly === true, "expected readOnly: true");
  assert(body.section === "full", "expected section: full");
  assert(body.milestone === "M505", "expected milestone M505");

  const continuity = body.merkleContinuity as Record<string, unknown>;
  const slo = body.sloReproducibility as Record<string, unknown>;
  const drift = body.driftAlarm as Record<string, unknown>;
  const gov = body.governanceManifest as Record<string, unknown>;
  const m501 = await buildM501MerkleContinuityManifest();
  const m504 = await buildM504GovernanceManifest();
  assert(continuity.continuityRootSha256 === m501.continuityRootSha256, "continuity root must match M501");
  assert(continuity.continuityVerified === true, "continuity must be verified");
  assert(slo.deterministicReplayMatch === true, "SLO deterministic replay must match");
  assert(drift.driftAlarmReadiness === "READY_FAIL_CLOSED", "drift alarm readiness");
  assert(gov.governanceSealSha256 === m504.governanceSealSha256, "governance seal must match M504");

  const serialized = JSON.stringify(body);
  assert(!/secret|password|api[_-]?key|token/i.test(serialized), "response must not expose secrets");

  const resSummary = await GET(new NextRequest(BASE + "?section=summary"));
  assert(resSummary.status === 200, "expected HTTP 200 for section=summary");
  const summaryBody = (await resSummary.json()) as Record<string, unknown>;
  assert(summaryBody.section === "summary", "expected section: summary");
  const summaryContinuity = summaryBody.merkleContinuity as Record<string, unknown>;
  assert(summaryContinuity.continuityRootSha256 === continuity.continuityRootSha256, "summary continuity root must match full");
  assert(typeof summaryBody.payloadSha256 === "string", "summary payload digest missing");
  const resSummary2 = await GET(new NextRequest(BASE + "?section=summary"));
  const summaryBody2 = (await resSummary2.json()) as Record<string, unknown>;
  assert(summaryBody2.payloadSha256 === summaryBody.payloadSha256, "summary payload digest must be reproducible");

  const bad = [
    BASE + "?foo=bar",
    BASE + "?section=full&section=summary",
    BASE + "?section=invalid",
    BASE + "?section=full&verbose=1",
  ];
  for (const url of bad) {
    const res = await GET(new NextRequest(url));
    assert(res.status === 400, "unsupported params must fail closed with HTTP 400: " + url);
    assert(res.headers.get("cache-control") === "no-store", "400 responses must be no-store");
    const b = (await res.json()) as Record<string, unknown>;
    assert(b.ok === false && b.errorCode === "INVALID_QUERY_PARAMETERS_FAIL_CLOSED", "fail-closed error code");
  }

  for (const handler of [POST, PUT, PATCH, DELETE]) {
    const res = await handler();
    assert(res.status === 405, "mutation methods must be rejected with HTTP 405");
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        milestone: "M505",
        route: "/api/v1/orchestrator/launch-telemetry",
        payloadSha256: body.payloadSha256,
        continuityRootSha256: continuity.continuityRootSha256,
        deterministicReplayMatch: slo.deterministicReplayMatch,
        driftAlarmReadiness: drift.driftAlarmReadiness,
        governancePosture: gov.governancePosture,
        cacheControl: resFull.headers.get("cache-control"),
        failClosed400Verified: true,
        mutationMethodsRejected405: true,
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
