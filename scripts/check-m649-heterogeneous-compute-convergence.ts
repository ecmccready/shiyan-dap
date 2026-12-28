import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildM645Manifest } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import { buildM646Manifest } from "../src/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop";
import { buildM647LedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger";
import {
  buildHeterogeneousComputeCardView,
  buildM648HeterogeneousComputeResponse,
} from "../src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload";

const ROOT = process.cwd();

const FILES_TO_AUDIT = [
  "src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation.ts",
  "src/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop.ts",
  "src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger.ts",
  "src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload.ts",
  "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts",
  "src/components/HeterogeneousComputeCard.tsx",
  "src/app/heterogeneous-compute/page.tsx",
  "scripts/check-m645-five-term-cpu-instrumentation.ts",
  "scripts/check-m646-residual-prediction-loop.ts",
  "scripts/check-m647-heterogeneous-compute-ledger.ts",
  "scripts/check-m648-heterogeneous-compute-api-ui.ts",
  "scripts/check-m649-heterogeneous-compute-convergence.ts",
];

// Static banned-term & TypeScript any audit (patterns split to avoid self-match)
const BANNED_WORD_RE = new RegExp("\\b" + "lay" + "er\\b|diag" + "nos|\\bpat" + "ients?\\b", "i");
const TS_ANY_RE = new RegExp("(:\\s*a" + "ny\\b|\\bas\\s+a" + "ny\\b|<a" + "ny>)");
const PROTECTED_PATH_RE = new RegExp("r" + "oe|misdiag" + "nos|global-snap" + "shot|/glo" + "bal/", "i");

for (const rel of FILES_TO_AUDIT) {
  assert(!PROTECTED_PATH_RE.test(rel), `Protected path substring in: ${rel}`);
  const content = readFileSync(resolve(ROOT, rel), "utf8");
  assert(!BANNED_WORD_RE.test(content), `Banned term found in ${rel}`);
  assert(!TS_ANY_RE.test(content), `Forbidden TypeScript any found in ${rel}`);
}

// Next.js 16 export rules
const pageSrc = readFileSync(resolve(ROOT, "src/app/heterogeneous-compute/page.tsx"), "utf8");
const pageExports = Array.from(
  pageSrc.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_]+)/gm)
).map((m) => m[1]);
for (const name of pageExports) {
  assert(
    ["dynamic", "metadata", "HeterogeneousComputePage"].includes(name),
    `Unexpected export in page.tsx: ${name}`
  );
}

const routeSrc = readFileSync(
  resolve(ROOT, "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts"),
  "utf8"
);
const routeExports = Array.from(
  routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|function)\s+([A-Za-z0-9_]+)/gm)
).map((m) => m[1]);
for (const name of routeExports) {
  assert(
    ["dynamic", "GET", "POST", "PUT", "PATCH", "DELETE"].includes(name),
    `Unexpected export in route.ts: ${name}`
  );
}

// End-to-end zero-drift convergence
const m645 = buildM645Manifest();
const m646 = buildM646Manifest();
const m647 = buildM647LedgerManifest();
const m648 = buildM648HeterogeneousComputeResponse(null);
const card = buildHeterogeneousComputeCardView();

assert.equal(m645.status, "M645_FIVE_TERM_CPU_INSTRUMENTATION_VERIFIED");
assert.equal(m646.status, "M646_RESIDUAL_PREDICTION_LOOP_VERIFIED");
assert.equal(m647.status, "HETEROGENEOUS_COMPUTE_LEDGER_SEALED");
assert.equal(m648.heterogeneousComputeMerkleRoot, m647.heterogeneousComputeMerkleRoot);
assert.equal(card.merkleRootFull, m647.heterogeneousComputeMerkleRoot);
assert.equal(card.payloadSha256Full, m648.payloadSha256);

// README.md sync & banned-term check on M645-M649 section
const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
const m645Start = readme.indexOf("### Autonomous Heterogeneous Compute Intelligence (M645–M649)");
assert(m645Start >= 0, "README.md missing M645–M649 section");
const m645Slice = readme.slice(m645Start, m645Start + 2500);
assert(!BANNED_WORD_RE.test(m645Slice), "Banned term found in README.md M645–M649 section");

const requiredSnippets = [
  "M645–M649",
  "/heterogeneous-compute",
  "/api/v1/orchestrator/heterogeneous-compute",
  "HETEROGENEOUS_COMPUTE_LEDGER_SEALED",
  m647.heterogeneousComputeMerkleRoot.slice(0, 8),
  m648.payloadSha256.slice(0, 8),
  "UNMEASURED_UNTIL_CUSTOMER_RUN",
  "503 STORAGE_NOT_CONFIGURED",
];
for (const snippet of requiredSnippets) {
  assert(readme.includes(snippet), `README.md missing required snippet: ${snippet}`);
}

console.log(
  JSON.stringify(
    {
      milestone: "M649",
      status: "CONVERGED_ZERO_DRIFT",
      auditedFiles: FILES_TO_AUDIT.length,
      heterogeneousComputeMerkleRoot: m647.heterogeneousComputeMerkleRoot,
      payloadSha256: m648.payloadSha256,
    },
    null,
    2
  )
);
