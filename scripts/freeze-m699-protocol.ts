/**
 * Freeze the M699 protocol into src/lib/optimization-intelligence-plane/receipts/m699-protocol.json
 * BEFORE any held-out seed is drawn.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { M699_PROTOCOL, M699_PROTOCOL_REL_PATH, M699_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m699-protocol";

const out = {
  ...M699_PROTOCOL,
  protocolSha256: M699_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(path.join(process.cwd(), M699_PROTOCOL_REL_PATH), JSON.stringify(out, null, 2) + "\n");
console.log(`Froze ${M699_PROTOCOL_REL_PATH} sha=${M699_PROTOCOL_SHA256}`);
