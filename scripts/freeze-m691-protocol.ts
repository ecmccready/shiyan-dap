import { writeFileSync } from "node:fs";
import path from "node:path";
import { M691_PROTOCOL_BODY, M691_PROTOCOL_REL_PATH, M691_PROTOCOL_SHA256 } from "../src/lib/optimization-intelligence-plane/m691-protocol";

const out = {
  ...M691_PROTOCOL_BODY,
  protocolSha256: M691_PROTOCOL_SHA256,
  frozenBeforeHeldOutSeed: true,
  heldOutSeed: null,
};
writeFileSync(path.join(process.cwd(), M691_PROTOCOL_REL_PATH), JSON.stringify(out, null, 2) + "\n");
console.log("FROZE", M691_PROTOCOL_SHA256);
