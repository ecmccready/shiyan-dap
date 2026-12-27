/**
 * M534 verification suite: read-only Studio API cache, bad-query and mutation contract.
 *
 * Reproduce:
 *   npx tsx scripts/check-m534-api-latency-and-cache-contract.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM534ApiContractManifest,
  M534_CONTRACT,
  verifyM534ApiContractManifest,
} from "../src/lib/bootstrap-preseed/m534-api-latency-and-cache-contract";
import { sha256Json } from "../src/lib/equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

const FILES = [
  "src/lib/bootstrap-preseed/m534-api-latency-and-cache-contract.ts",
  "scripts/check-m534-api-latency-and-cache-contract.ts",
];

function reseal<T extends { m534ApiContractManifestSha256: string }>(m: T): T {
  const { m534ApiContractManifestSha256: _old, ...rest } = m;
  return { ...rest, m534ApiContractManifestSha256: sha256Json(rest) } as T;
}

async function main(): Promise<void> {
  const t0 = Date.now();
  const m = await buildM534ApiContractManifest();
  assert.equal(m.contract, M534_CONTRACT);
  assert.equal(m.apiCount, 5);
  assert.equal(m.badQuery400Count, 5);
  assert.equal(m.noStoreCount, 5);
  assert.equal(m.payloadDigestContractCount, 5);
  assert.equal(m.mutationProbeCount, 20);
  assert.equal(m.mutationViolationCount, 0);
  assert.equal(m.fullPayloadGetInvoked, false);
  for (const row of m.apis) {
    assert.equal(row.badQueryStatus, 400, row.api + " bad query");
    assert.equal(row.badQueryCacheControl, "no-store", row.api + " no-store");
    assert.equal(row.contractHeld, true, row.api + " contract");
  }
  assert.notEqual(m.verdict, "STUDIO_API_CONTRACT_BROKEN_FAIL_CLOSED");
  const again = await buildM534ApiContractManifest();
  assert.equal(again.m534ApiContractManifestSha256, m.m534ApiContractManifestSha256, "deterministic");
  assert.equal((await verifyM534ApiContractManifest(m)).accepted, true);

  let rejected = 0;
  assert.equal((await verifyM534ApiContractManifest(reseal({ ...m, mutationViolationCount: 1 }))).accepted, false);
  rejected += 1;
  assert.equal((await verifyM534ApiContractManifest(reseal({ ...m, badQuery400Count: 4 }))).accepted, false);
  rejected += 1;
  assert.equal((await verifyM534ApiContractManifest(reseal({ ...m, noStoreCount: 4 }))).accepted, false);
  rejected += 1;
  assert.equal((await verifyM534ApiContractManifest(reseal({ ...m, payloadDigestContractCount: 4 }))).accepted, false);
  rejected += 1;
  assert.equal(
    (await verifyM534ApiContractManifest(reseal({ ...m, verdict: "STUDIO_API_CONTRACT_BROKEN_FAIL_CLOSED" }))).accepted,
    false,
  );
  rejected += 1;
  assert.equal(
    (await verifyM534ApiContractManifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } })).accepted,
    false,
  );
  rejected += 1;

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
    new RegExp("/" + "roe|mis" + "dia" + "gnos|global" + "-snapshot|" + "/" + "global" + "/", "i"),
  ];
  for (const rel of FILES) {
    const text = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M534 PASS: Studio API latency, cache and mutation contract");
  for (const row of m.apis) {
    console.log(
      "  " + row.api + " badQuery=" + String(row.badQueryStatus) + " cache=" + String(row.badQueryCacheControl) +
        " payloadSha256=" + String(row.sourceDeclaresPayloadSha256) + " explicit405=" + String(row.explicitMutation405Count) +
        " framework405=" + String(row.frameworkMutation405Count) + " violations=" + String(row.mutationViolationCount),
    );
  }
  console.log(
    "  explicitMutation405AllowGet=" + String(m.explicitMutation405AllowGetCount) + "/" + String(m.mutationProbeCount) +
      " framework405=" + String(m.frameworkMutation405Count) + " violations=" + String(m.mutationViolationCount),
  );
  console.log("  verdict=" + m.verdict);
  console.log("  probesRejected=" + String(rejected) + "/6");
  console.log("  manifestSha256=" + m.m534ApiContractManifestSha256);
  console.log("  elapsedMs=" + String(Date.now() - t0));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
