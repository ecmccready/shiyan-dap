/**
 * Seal the M660 LLM-inference receipt body with sha256Canonical.
 *   npx tsx scripts/seal-m660-llm-inference-receipt.ts hw/llama-cpu-inference-runner/.cache/m660-body.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

const src = process.argv[2];
if (!src) {
  throw new Error("usage: seal-m660-llm-inference-receipt.ts <body.json>");
}
const body = JSON.parse(readFileSync(src, "utf8")) as Record<string, unknown>;
delete body.receiptSha256;
const receipt = { ...body, receiptSha256: sha256Canonical(body) };
const dest = path.join(process.cwd(), "src/lib/autonomous-heterogeneous-compute/receipts/m660-llm-inference-receipt.json");
writeFileSync(dest, JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({ sealed: dest, receiptSha256: receipt.receiptSha256 }, null, 2));
