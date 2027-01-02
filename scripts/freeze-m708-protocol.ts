/**
 * Freeze the M708 protocol JSON before running build-m708-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M708_PROTOCOL_CORE, M708_PROTOCOL_REL_PATH, M708_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m708-protocol";

const out = path.join(process.cwd(), M708_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M708_PROTOCOL_CORE,
  protocolSha256: M708_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M708 protocol at ${out} sha256=${M708_PROTOCOL_SHA256}`);
