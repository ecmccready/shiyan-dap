/**
 * Writes the frozen M700 protocol file before any held-out seed is drawn.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M700_PROTOCOL, M700_PROTOCOL_REL_PATH, M700_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m700-protocol";

const out = path.join(process.cwd(), M700_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const doc = {
  ...M700_PROTOCOL,
  protocolSha256: M700_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`M700 protocol frozen at ${M700_PROTOCOL_REL_PATH} sha256=${M700_PROTOCOL_SHA256}`);
