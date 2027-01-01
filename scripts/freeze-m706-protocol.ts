/**
 * Freeze the M706 protocol JSON before running build-m706-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M706_PROTOCOL_CORE, M706_PROTOCOL_REL_PATH, M706_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m706-protocol";

const out = path.join(process.cwd(), M706_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M706_PROTOCOL_CORE,
  protocolSha256: M706_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M706 protocol at ${out} sha256=${M706_PROTOCOL_SHA256}`);
