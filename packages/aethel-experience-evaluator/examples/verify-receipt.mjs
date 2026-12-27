import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

const receipt = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { receiptSha256, ...body } = receipt;
const digest = createHash("sha256").update(canonicalJson(body), "utf8").digest("hex");
if (digest !== receiptSha256) {
  console.error("REJECTED_RECEIPT_SEAL_MISMATCH");
  process.exit(1);
}
console.log("seal ok " + digest);
