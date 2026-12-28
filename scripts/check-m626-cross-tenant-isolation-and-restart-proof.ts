/**
 * M626 verification suite: cross-tenant isolation and cold-restart survival proof.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { runM626Proof } from "../src/lib/enterprise-runtime/m626-cross-tenant-isolation-and-restart-proof";

const ROOT = path.resolve(__dirname, "..");
const BASE = path.join(ROOT, ".aethel", "enterprise-runtime-check");

async function main(): Promise<void> {
  const rootA = mkdtempSync(path.join(BASE, "m626-"));
  const rootB = mkdtempSync(path.join(BASE, "m626-"));
  try {
    const a = await runM626Proof(rootA);
    const b = await runM626Proof(rootB);
    for (const r of a.restart) console.log("  restart " + r.tenantId + " recovered=" + r.recordsRecovered + " bitExact=" + r.bitExact + " state=" + r.afterStateSha256);
    for (const p of a.isolationProbes) console.log((p.rejected ? "REJECTED " : "MISSED   ") + p.probeId + " " + p.attack + " -> " + p.detail);
    console.log("  concurrent " + JSON.stringify(a.concurrent));
    assert.equal(a.proofSha256, b.proofSha256, "deterministic proof");
    assert.equal(a.namespaceKeysDistinct, true);
    assert.equal(a.restartBitExactAll, true);
    assert.equal(a.isolationProbes.length, 10);
    assert.equal(a.isolationProbesRejected, 10);
    assert.equal(a.isolationVerdict, "ZERO_CROSS_TENANT_BLEED");
    assert.equal(a.concurrent.zeroDuplicateCorruption, true);
    console.log("M626 PASS: restart bit-exact " + a.restart.filter((r) => r.bitExact).length + "/3, isolation " + a.isolationProbesRejected + "/10 " + a.isolationVerdict);
    console.log("  proofSha256=" + a.proofSha256);
  } finally {
    rmSync(rootA, { recursive: true, force: true });
    rmSync(rootB, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
