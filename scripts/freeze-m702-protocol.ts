/**
 * Freeze the M702 protocol JSON before running build-m702-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M702_PROTOCOL_CORE, M702_PROTOCOL_REL_PATH, M702_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m702-protocol";

const out = path.join(process.cwd(), M702_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M702_PROTOCOL_CORE,
  protocolSha256: M702_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M702 protocol at ${out} sha256=${M702_PROTOCOL_SHA256}`);
