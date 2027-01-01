/**
 * Writes the frozen M697 protocol file before any held-out seed is drawn.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M697_PROTOCOL, M697_PROTOCOL_REL_PATH, M697_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m697-protocol";

const out = path.join(process.cwd(), M697_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const doc = {
  ...M697_PROTOCOL,
  protocolSha256: M697_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`M697 protocol frozen at ${M697_PROTOCOL_REL_PATH} sha256=${M697_PROTOCOL_SHA256}`);
