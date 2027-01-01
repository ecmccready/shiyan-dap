/**
 * Writes the frozen M698 protocol file before any held-out seed is drawn.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M698_PROTOCOL, M698_PROTOCOL_REL_PATH, M698_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m698-protocol";

const out = path.join(process.cwd(), M698_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const doc = {
  ...M698_PROTOCOL,
  protocolSha256: M698_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`M698 protocol frozen at ${M698_PROTOCOL_REL_PATH} sha256=${M698_PROTOCOL_SHA256}`);
