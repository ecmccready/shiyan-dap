/** Freeze the M696 ECP5 Fmax protocol before the evaluation seed is drawn. Commit the result before running the search. */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { M696_PROTOCOL_BODY, M696_PROTOCOL_REL_PATH, M696_PROTOCOL_SHA256 } from "../src/lib/ecp5-fmax-search/m696-protocol";

const outPath = path.join(process.cwd(), M696_PROTOCOL_REL_PATH);
mkdirSync(path.dirname(outPath), { recursive: true });
const doc = {
  frozenBeforeEvaluationSeed: true,
  frozenAtUtc: new Date().toISOString(),
  protocolSha256: M696_PROTOCOL_SHA256,
  protocol: M696_PROTOCOL_BODY,
};
writeFileSync(outPath, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ path: M696_PROTOCOL_REL_PATH, protocolSha256: M696_PROTOCOL_SHA256 }, null, 2));
