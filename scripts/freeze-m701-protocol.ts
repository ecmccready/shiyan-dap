/**
 * Writes the frozen M701 protocol file before any held-out seed is drawn.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M701_PROTOCOL, M701_PROTOCOL_REL_PATH, M701_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m701-protocol";

const out = path.join(process.cwd(), M701_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const doc = {
  ...M701_PROTOCOL,
  protocolSha256: M701_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`M701 protocol frozen at ${M701_PROTOCOL_REL_PATH} sha256=${M701_PROTOCOL_SHA256}`);
