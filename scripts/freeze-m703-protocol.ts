/**
 * Freeze the M703 protocol JSON before running build-m703-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M703_PROTOCOL_CORE, M703_PROTOCOL_REL_PATH, M703_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m703-protocol";

const out = path.join(process.cwd(), M703_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M703_PROTOCOL_CORE,
  protocolSha256: M703_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M703 protocol at ${out} sha256=${M703_PROTOCOL_SHA256}`);
