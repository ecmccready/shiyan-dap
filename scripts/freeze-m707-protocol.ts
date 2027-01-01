/**
 * Freeze the M707 protocol JSON before running build-m707-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M707_PROTOCOL_CORE, M707_PROTOCOL_REL_PATH, M707_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m707-protocol";

const out = path.join(process.cwd(), M707_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M707_PROTOCOL_CORE,
  protocolSha256: M707_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M707 protocol at ${out} sha256=${M707_PROTOCOL_SHA256}`);
