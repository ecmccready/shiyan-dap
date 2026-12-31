/**
 * Freeze the M695 protocol before any held-out seed is drawn. Commit the result before running the runner.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M695_EXCLUDED_SEEDS, M695_PROTOCOL_BODY, M695_PROTOCOL_REL_PATH, M695_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m695-protocol";

const outPath = path.join(process.cwd(), M695_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });
const doc = {
  frozenBeforeHeldOutSeed: true,
  frozenAtUtc: new Date().toISOString(),
  excludedSeeds: M695_EXCLUDED_SEEDS,
  protocolSha256: M695_PROTOCOL_SHA256,
  protocol: M695_PROTOCOL_BODY,
};
writeFileSync(outPath, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ path: M695_PROTOCOL_REL_PATH, protocolSha256: M695_PROTOCOL_SHA256 }, null, 2));
