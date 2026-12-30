/**
 * Freeze the M693 protocol before any held-out seed is drawn.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  M693_EXCLUDED_SEEDS,
  M693_PROTOCOL_BODY,
  M693_PROTOCOL_REL_PATH,
  M693_PROTOCOL_SHA256,
} from "../src/lib/optimization-intelligence-plane/m693-protocol";

const outPath = path.join(process.cwd(), M693_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });

const doc = {
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
  excludedSeeds: M693_EXCLUDED_SEEDS,
  protocolSha256: M693_PROTOCOL_SHA256,
  protocol: M693_PROTOCOL_BODY,
};

writeFileSync(outPath, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ path: M693_PROTOCOL_REL_PATH, protocolSha256: M693_PROTOCOL_SHA256 }, null, 2));
