import { writeFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import { buildReplay, REPLAY_RECEIPT_REL } from "../src/lib/autonomous-heterogeneous-compute/m671-adaptive-replay";

const body = buildReplay();
const sealed = { ...body, receiptSha256: sha256Canonical(body) };
writeFileSync(path.join(process.cwd(), REPLAY_RECEIPT_REL), JSON.stringify(sealed, null, 2) + "\n");
console.log(JSON.stringify({ sealed: true, receiptSha256: sealed.receiptSha256 }));
