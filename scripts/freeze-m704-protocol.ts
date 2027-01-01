/**
 * Freeze the M704 protocol JSON before running build-m704-experience.ts or any held-out benchmark.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M704_PROTOCOL_CORE, M704_PROTOCOL_REL_PATH, M704_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m704-protocol";

const out = path.join(process.cwd(), M704_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(out), { recursive: true });
const payload = {
  ...M704_PROTOCOL_CORE,
  protocolSha256: M704_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
};
writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log(`Froze M704 protocol at ${out} sha256=${M704_PROTOCOL_SHA256}`);
