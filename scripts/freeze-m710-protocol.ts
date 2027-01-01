/**
 * Freeze the M710 protocol JSON before running build-m710-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M710_PROTOCOL_CORE, M710_PROTOCOL_REL_PATH, M710_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m710-protocol";

const out = path.join(process.cwd(), M710_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M710_PROTOCOL_CORE,
  protocolSha256: M710_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M710 protocol at ${out} sha256=${M710_PROTOCOL_SHA256}`);
