/**
 * Freeze the M711 protocol JSON before running build-m711-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M711_PROTOCOL_CORE, M711_PROTOCOL_REL_PATH, M711_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m711-protocol";

const out = path.join(process.cwd(), M711_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M711_PROTOCOL_CORE,
  protocolSha256: M711_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M711 protocol at ${out} sha256=${M711_PROTOCOL_SHA256}`);
