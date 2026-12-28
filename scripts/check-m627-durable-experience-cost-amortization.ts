/**
 * M627 verification suite: full-cost durable experience amortization across cold restarts.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { runM627Amortization } from "../src/lib/enterprise-runtime/m627-durable-experience-cost-amortization";

const ROOT = path.resolve(__dirname, "..");
const BASE = path.join(ROOT, ".aethel", "enterprise-runtime-check");

async function main(): Promise<void> {
  mkdirSync(BASE, { recursive: true });
  const a = await runM627Amortization(BASE);
  const b = await runM627Amortization(BASE);
  assert.equal(a.amortizationSha256, b.amortizationSha256, "deterministic amortization");
  assert.equal(a.recoveredBitExact, true);
  assert.equal(a.oracleExact, true);
  assert.equal(a.n1.verdict, "NOT_PROMOTED", "N=1 must be honestly NOT_PROMOTED");
  assert.ok(a.nStarDurable > 1);
  assert.equal(a.n10.verdict, "PROMOTED");
  for (const p of a.curve) console.log("  N=" + p.n + " ephemeral=" + p.netEphemeral + " durable=" + p.netDurable + " improvement=" + p.improvementPct + "% " + p.verdict);
  console.log("M627 PASS: C_construct=" + a.costs.cConstruct + " C_exec=" + a.costs.cExec + " C_storage_write=" + a.costs.cStorageWrite + " C_storage_read=" + a.costs.cStorageRead);
  console.log("  N=1 " + a.n1.improvementPct + "% " + a.n1.verdict + "; N*_durable=" + a.nStarDurable + "; N=10 " + a.n10.improvementPct + "% " + a.n10.verdict);
  console.log("  amortizationSha256=" + a.amortizationSha256);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.stack ?? err.message : String(err));
  process.exit(1);
});
