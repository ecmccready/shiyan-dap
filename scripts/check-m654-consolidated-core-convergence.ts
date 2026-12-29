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
import { buildM650CoreOptimizationManifest } from "../src/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop";
import { buildM651GeneralizationManifest } from "../src/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility";
import { buildM652ConsolidatedLedgerManifest } from "../src/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger";

const ROOT = process.cwd();

const FILES_TO_AUDIT = [
  "src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation.ts",
  "src/lib/autonomous-heterogeneous-compute/m646-residual-prediction-loop.ts",
  "src/lib/autonomous-heterogeneous-compute/m647-heterogeneous-compute-ledger.ts",
  "src/lib/autonomous-heterogeneous-compute/m648-heterogeneous-compute-payload.ts",
  "src/lib/autonomous-heterogeneous-compute/m650-core-optimization-loop.ts",
  "src/lib/autonomous-heterogeneous-compute/m651-heldout-generalization-asset-utility.ts",
  "src/lib/autonomous-heterogeneous-compute/m652-consolidated-core-ledger.ts",
  "src/app/api/v1/orchestrator/heterogeneous-compute/route.ts",
  "src/components/HeterogeneousComputeCard.tsx",
  "src/app/heterogeneous-compute/page.tsx",
  "scripts/check-m645-five-term-cpu-instrumentation.ts",
  "scripts/check-m646-residual-prediction-loop.ts",
  "scripts/check-m647-heterogeneous-compute-ledger.ts",
  "scripts/check-m648-heterogeneous-compute-api-ui.ts",
  "scripts/check-m649-heterogeneous-compute-convergence.ts",
  "scripts/check-m650-core-optimization-loop.ts",
  "scripts/check-m651-heldout-generalization-asset-utility.ts",
  "scripts/check-m652-consolidated-core-ledger.ts",
  "scripts/check-m653-core-api-ui-consolidation.ts",
  "scripts/check-m654-consolidated-core-convergence.ts",
];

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

// End-to-end zero-drift convergence across M645-M653
const m645 = buildM645Manifest();
const m646 = buildM646Manifest();
const m647 = buildM647LedgerManifest();
const m650 = buildM650CoreOptimizationManifest();
const m651 = buildM651GeneralizationManifest();
const m652 = buildM652ConsolidatedLedgerManifest();
const m648 = buildM648HeterogeneousComputeResponse(null);
const card = buildHeterogeneousComputeCardView();

assert.equal(m645.status, "M645_FIVE_TERM_CPU_INSTRUMENTATION_VERIFIED");
assert.equal(m646.status, "M646_RESIDUAL_PREDICTION_LOOP_VERIFIED");
assert.equal(m647.status, "HETEROGENEOUS_COMPUTE_LEDGER_SEALED");
assert.equal(m650.status, "M650_CORE_OPTIMIZATION_LOOP_VERIFIED");
assert.equal(m651.status, "M651_HELDOUT_GENERALIZATION_VERIFIED");
assert.equal(m652.status, "CONSOLIDATED_CORE_LEDGER_SEALED");
assert.equal(m652.parentM647MerkleRoot, m647.heterogeneousComputeMerkleRoot);
assert.equal(m648.consolidatedCoreMerkleRoot, m652.consolidatedCoreMerkleRoot);
assert.equal(card.consolidatedMerkleRootFull, m652.consolidatedCoreMerkleRoot);
assert.equal(card.payloadSha256Full, m648.payloadSha256);

// README.md sync & banned-term check on M650-M654 section
const readme = readFileSync(resolve(ROOT, "README.md"), "utf8");
const m650Start = readme.indexOf("### Full-System Autonomous Optimization Core (M650–M654)");
assert(m650Start >= 0, "README.md missing M650–M654 section");
const m650Slice = readme.slice(m650Start, m650Start + 3000);
assert(!BANNED_WORD_RE.test(m650Slice), "Banned term found in README.md M650–M654 section");

const requiredSnippets = [
  "M650–M654",
  "CONSOLIDATED_CORE_LEDGER_SEALED",
  m652.consolidatedCoreMerkleRoot.slice(0, 8),
  m648.payloadSha256.slice(0, 8),
  "UNMEASURED_UNTIL_CUSTOMER_RUN",
  "NOT_AVAILABLE",
  "/heterogeneous-compute",
  "/api/v1/orchestrator/heterogeneous-compute",
];
for (const snippet of requiredSnippets) {
  assert(readme.includes(snippet), `README.md missing required snippet: ${snippet}`);
}

console.log(
  JSON.stringify(
    {
      milestone: "M654",
      status: "CONVERGED_ZERO_DRIFT",
      auditedFiles: FILES_TO_AUDIT.length,
      parentM647MerkleRoot: m647.heterogeneousComputeMerkleRoot,
      consolidatedCoreMerkleRoot: m652.consolidatedCoreMerkleRoot,
      payloadSha256: m648.payloadSha256,
    },
    null,
    2
  )
);
