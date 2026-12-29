import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";

const receiptPath = path.join(
  process.cwd(),
  "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"
);
const raw = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, unknown>;
const { receiptSha256: _old, ...body } = raw;
const sealed = { ...body, receiptSha256: sha256Canonical(body) };
writeFileSync(receiptPath, JSON.stringify(sealed, null, 2) + "\n");
console.log(JSON.stringify({ sealed: true, receiptSha256: sealed.receiptSha256 }));
