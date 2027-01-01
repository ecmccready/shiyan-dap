/**
 * Freeze the M705 protocol JSON before running build-m705-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M705_PROTOCOL_CORE, M705_PROTOCOL_REL_PATH, M705_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m705-protocol";

const out = path.join(process.cwd(), M705_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M705_PROTOCOL_CORE,
  protocolSha256: M705_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M705 protocol at ${out} sha256=${M705_PROTOCOL_SHA256}`);
