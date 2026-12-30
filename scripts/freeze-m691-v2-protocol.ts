import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/optimization-intelligence-plane/m686-hash";
import {
  M691_V2_PRIORS_REL_PATH,
  M691_V2_PROTOCOL_BODY,
  M691_V2_PROTOCOL_REL_PATH,
  M691_V2_PROTOCOL_SHA256,
} from "../src/lib/optimization-intelligence-plane/m691-v2-protocol";

const priors = JSON.parse(readFileSync(path.join(process.cwd(), M691_V2_PRIORS_REL_PATH), "utf8"));
const out = {
  ...M691_V2_PROTOCOL_BODY,
  protocolSha256: M691_V2_PROTOCOL_SHA256,
  priorsSha256: sha256Canonical(priors),
  frozenBeforeHeldOutSeed: true,
  heldOutSeed: null,
};
writeFileSync(path.join(process.cwd(), M691_V2_PROTOCOL_REL_PATH), JSON.stringify(out, null, 2) + "\n");
console.log("FROZE", M691_V2_PROTOCOL_SHA256, out.priorsSha256);
