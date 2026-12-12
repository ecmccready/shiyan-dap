/**
 * TEST ONLY. ACV-2.7-SCP harness. Runs the executable contract and exits 0 when met, 1 when not met.
 * No network, no writes. Does not read the sealed ACV-2.7 residual.
 *
 * Run: npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-acv-2-7-scp.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HARDWARE_STATUS, evaluateGates, runAcvScpExec } from "../src/acv/scp-exec-contract";

const root = resolve(join(import.meta.dirname, ".."));
const contractPath = "src/acv/scp-exec-contract.ts";

/** Static check that the contract has no import statements, so it cannot reach Level 4, routes or the sealed residual. */
function contractImportCount(): number {
  if (!existsSync(join(root, contractPath))) return -1;
  const text = readFileSync(join(root, contractPath), "utf8");
  return text.split("\n").filter((line) => /^\s*(import\s|import\(|export\s.*\sfrom\s)/.test(line)).length;
}

const result = runAcvScpExec();
const reevaluated = evaluateGates(result.measurements);
const consistent = reevaluated.met === result.met;
const imports = contractImportCount();
const unwired = imports === 0;

console.log(`${result.id} engine=${result.engine} mode=${result.mode} stub=${String(result.stub)}`);
console.log(result.note);
console.log(`sealed residual consulted: ${String(result.sealedResidualConsulted)}`);
for (const g of result.evaluation.gates) {
  console.log(`gate ${g.id}: ${g.status}`);
  for (const c of g.conditions) {
    if (c.status !== "PASS") console.log(`  - ${c.status} ${c.name}: ${c.detail}`);
  }
}
console.log(`hardware: ${JSON.stringify(HARDWARE_STATUS)}`);
console.log(`contract imports (must be 0, unwired from Level 4): ${imports}`);
console.log(`evaluateGates re-run agrees with runAcvScpExec: ${String(consistent)}`);
console.log(`met=${String(result.met)}`);

const ok = result.met && consistent && unwired;
process.exit(ok ? 0 : 1);
