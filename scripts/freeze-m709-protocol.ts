/**
 * Freeze the M709 protocol JSON before running build-m709-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M709_PROTOCOL_CORE, M709_PROTOCOL_REL_PATH, M709_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m709-protocol";

const out = path.join(process.cwd(), M709_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M709_PROTOCOL_CORE,
  protocolSha256: M709_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M709 protocol at ${out} sha256=${M709_PROTOCOL_SHA256}`);
