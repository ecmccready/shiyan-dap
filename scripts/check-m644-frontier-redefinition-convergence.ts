import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildM640Manifest } from "@/lib/frontier-redefinition/m640-frontier-delta-engine";
import { buildM641Manifest } from "@/lib/frontier-redefinition/m641-full-system-economics-challenge";
import { buildM642LedgerManifest } from "@/lib/frontier-redefinition/m642-frontier-redefinition-ledger";
import { buildM643FrontierRedefinitionResponse } from "@/lib/frontier-redefinition/m643-frontier-redefinition-payload";
import { buildFrontierRedefinitionCardView } from "@/components/FrontierRedefinitionCard";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`M644 convergence gate failed: ${message}`);
  }
}

const ROOT = process.cwd();

const M640_TO_M644_FILES = [
  "src/lib/frontier-redefinition/m640-frontier-delta-engine.ts",
  "scripts/check-m640-frontier-delta-engine.ts",
  "src/lib/frontier-redefinition/m641-full-system-economics-challenge.ts",
  "scripts/check-m641-full-system-economics-challenge.ts",
  "src/lib/frontier-redefinition/m642-frontier-redefinition-ledger.ts",
  "scripts/check-m642-frontier-redefinition-ledger.ts",
  "src/lib/frontier-redefinition/m643-frontier-redefinition-payload.ts",
  "src/app/api/v1/orchestrator/frontier-redefinition/route.ts",
  "src/components/FrontierRedefinitionCard.tsx",
  "src/app/frontier-redefinition/page.tsx",
  "scripts/check-m643-frontier-redefinition-api-ui.ts",
  "scripts/check-m644-frontier-redefinition-convergence.ts",
] as const;

const BANNED_PATTERNS: readonly { readonly name: string; readonly regex: RegExp }[] = [
  { name: "banned-word-l", regex: /\blayer\b/i },
  { name: "banned-word-d", regex: /diagnos/i },
  { name: "banned-word-p", regex: /\bpatients?\b/i },
  { name: "ts-colon-any", regex: /:\s*any\b/ },
  { name: "ts-as-any", regex: /\bas\s+any\b/ },
  { name: "ts-generic-any", regex: /<any>/ },
];

for (const rel of M640_TO_M644_FILES) {
  assert(
    !/roe|misdiagnos|global-snapshot|\/global\//i.test(rel),
    `protected substring in path: ${rel}`,
  );
  const content = readFileSync(resolve(ROOT, rel), "utf8");
  for (const rule of BANNED_PATTERNS) {
    if (rel === "scripts/check-m644-frontier-redefinition-convergence.ts") continue;
    assert(!rule.regex.test(content), `${rule.name} matched in ${rel}`);
  }
}

// Next.js 16 export checks
const pageSrc = readFileSync(resolve(ROOT, "src/app/frontier-redefinition/page.tsx"), "utf8");
const pageExports = Array.from(
  pageSrc.matchAll(/^export\s+(?:const|function|default\s+function)\s+([A-Za-z0-9_]+)/gm),
).map((m) => m[1]);
for (const name of pageExports) {
  assert(
    name === "dynamic" || name === "metadata" || name === "FrontierRedefinitionPage",
    `unexpected export in page.tsx: ${name}`,
  );
}

const routeSrc = readFileSync(
  resolve(ROOT, "src/app/api/v1/orchestrator/frontier-redefinition/route.ts"),
  "utf8",
);
const routeExports = Array.from(
  routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_]+)/gm),
).map((m) => m[1]);
for (const name of routeExports) {
  assert(
    ["dynamic", "GET", "POST", "PUT", "PATCH", "DELETE"].includes(name),
    `unexpected export in route.ts: ${name}`,
  );
}

// End-to-end zero-drift convergence
const m640 = buildM640Manifest();
const m641 = buildM641Manifest();
const m642 = buildM642LedgerManifest();
const m643 = buildM643FrontierRedefinitionResponse(null);
const card = buildFrontierRedefinitionCardView();

assert(m640.status === "M640_FRONTIER_DELTA_ENGINE_VERIFIED", "M640 status");
assert(m641.status === "M641_FULL_SYSTEM_ECONOMICS_VERIFIED", "M641 status");
assert(m641.cpuAmortization.substrate === "MODELED" && m641.cpuAmortization.claimStatus === "UNPROVEN" && m641.cpuAmortization.liveHardwareMeasured === false, "M641 amortization must be MODELED/UNPROVEN");
assert(m642.status === "FRONTIER_REDEFINITION_LEDGER_SEALED", "M642 status");
assert(
  m643.frontierRedefinitionMerkleRoot === m642.frontierRedefinitionMerkleRoot,
  "M643 API Merkle root must match M642",
);
assert(
  card.merkleRootFull === m642.frontierRedefinitionMerkleRoot,
  "M643 Card Merkle root must match M642",
);
assert(card.payloadSha256Full === m643.payloadSha256, "M643 Card payloadSha256 must match API");

// README.md sync check
const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
const requiredReadmeSnippets = [
  "M639–M644",
  "A_{n+1} = A_n + Δ_frontier",
  "/frontier-redefinition",
  "/api/v1/orchestrator/frontier-redefinition",
  "FRONTIER_REDEFINITION_LEDGER_SEALED",
  m642.frontierRedefinitionMerkleRoot.slice(0, 8),
  m643.payloadSha256.slice(0, 8),
  "Frontier → Autonomous → Computational advantage → Proprietary infrastructure → Enterprise scale",
  "UNMEASURED_UNTIL_CUSTOMER_RUN",
];
for (const snippet of requiredReadmeSnippets) {
  assert(readme.includes(snippet), `README.md missing required snippet: ${snippet}`);
}

console.log(
  JSON.stringify(
    {
      milestone: "M644",
      status: "CONVERGED_ZERO_DRIFT",
      checkedFiles: M640_TO_M644_FILES.length,
      frontierRedefinitionMerkleRoot: m642.frontierRedefinitionMerkleRoot,
      payloadSha256: m643.payloadSha256,
      m640ProbesRejected: `${m640.adversarialSuite.rejectedCount}/${m640.adversarialSuite.totalProbes}`,
      m641ProbesRejected: `${m641.adversarialSuite.rejectedCount}/${m641.adversarialSuite.totalProbes}`,
      m642TamperRejected: `${m642.tamperSuite.rejectedCount}/${m642.tamperSuite.totalProbes}`,
      readmeSynced: true,
    },
    null,
    2,
  ),
);
