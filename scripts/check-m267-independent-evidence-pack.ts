/**
 * M267 Verification Suite (IE1–IE10):
 * Independent Verification Evidence Pack, Read-Only API, and /workbench Proof Surface.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  ALLOWED_EVIDENCE_CLASS_IDS,
  EvidencePackClassValidationError,
  M267_CORE_METRIC,
  M267_HONESTY_FOOTER,
  M267_VC_FORMULA,
  buildIndependentEvidencePack,
  verifyIndependentEvidencePack,
  type IndependentEvidencePack,
} from "../src/lib/virtual-competitiveness/independent-evidence-pack";
import {
  CANONICAL_ARCHIVE_ROOT_DIGEST,
  CANONICAL_PORTABLE_MODEL_REF_DIGEST,
} from "../src/lib/production-execution/blackwell-reference-suite";
import { GET } from "../src/app/api/v1/orchestrator/virtual-competitiveness/route";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`[${tag}] ${id}: ${detail}`);
}

async function main(): Promise<void> {
  const repoRoot = process.cwd();

  // IE1: Full 4-class IndependentEvidencePack builds cleanly on CPU_LIVE, passes verifier, anchors M253–M258
  const pack1 = buildIndependentEvidencePack();
  const ver1 = verifyIndependentEvidencePack(pack1);
  const sha64 = /^[0-9a-f]{64}$/;
  const allAnchorsValid =
    sha64.test(pack1.upstreamAnchors.m253HarnessManifestSha256) &&
    sha64.test(pack1.upstreamAnchors.m254SuiteManifestSha256) &&
    sha64.test(pack1.upstreamAnchors.m256LedgerManifestSha256) &&
    sha64.test(pack1.upstreamAnchors.m257RegistryManifestSha256) &&
    sha64.test(pack1.upstreamAnchors.m258ReuseManifestSha256);
  const ie1Pass =
    pack1.classCount === 4 &&
    pack1.classes.length === 4 &&
    pack1.summary.allExactnessVerified &&
    pack1.summary.allMonotoneGatePassed &&
    ver1.verified &&
    ver1.failureReasons.length === 0 &&
    allAnchorsValid &&
    sha64.test(pack1.evidencePackSha256);
  record(
    "IE1",
    ie1Pass,
    `4-class pack verified=${ver1.verified}, evidencePackSha256=${pack1.evidencePackSha256.slice(0, 16)}..., meanVcGain=${pack1.summary.meanVcGainRatio}, meanRelVC=${pack1.summary.meanRelativeVC}`,
  );

  // IE2: Tamper probes fail closed
  const tamperedJ: IndependentEvidencePack = {
    ...pack1,
    classes: pack1.classes.map((c, idx) =>
      idx === 0 ? { ...c, optimizedJ: c.optimizedJ + 0.123456 } : c,
    ),
  };
  const tamperedAnchor: IndependentEvidencePack = {
    ...pack1,
    upstreamAnchors: {
      ...pack1.upstreamAnchors,
      m253HarnessManifestSha256: "0".repeat(64),
    },
  };
  const tamperedSeal: IndependentEvidencePack = {
    ...pack1,
    evidencePackSha256: "f".repeat(64),
  };
  const vJ = verifyIndependentEvidencePack(tamperedJ);
  const vA = verifyIndependentEvidencePack(tamperedAnchor);
  const vS = verifyIndependentEvidencePack(tamperedSeal);
  const ie2Pass =
    !vJ.verified &&
    vJ.failureReasons.length > 0 &&
    !vA.verified &&
    vA.failureReasons.length > 0 &&
    !vS.verified &&
    vS.failureReasons.length > 0;
  record(
    "IE2",
    ie2Pass,
    `tamper probes rejected fail-closed (J:${vJ.failureReasons.length}, anchor:${vA.failureReasons.length}, seal:${vS.failureReasons.length} reasons)`,
  );

  // IE3: Single-class filter (hyphenated + underscore) and unknown class fail-closed
  const pHyphen = buildIndependentEvidencePack({ classId: "matrix-mult" });
  const pUnder = buildIndependentEvidencePack({ classId: "matrix_mult" });
  let unknownRejected = false;
  try {
    buildIndependentEvidencePack({ classId: "nonexistent-class" });
  } catch (err) {
    unknownRejected = err instanceof EvidencePackClassValidationError;
  }
  const ie3Pass =
    pHyphen.classCount === 1 &&
    pHyphen.classes[0]?.classId === "matrix-mult" &&
    verifyIndependentEvidencePack(pHyphen).verified &&
    pUnder.evidencePackSha256 === pHyphen.evidencePackSha256 &&
    unknownRejected;
  record(
    "IE3",
    ie3Pass,
    `hyphen & underscore filter identical digest=${pHyphen.evidencePackSha256.slice(0, 12)}..., unknown rejected=${unknownRejected}`,
  );

  // IE4: Real live CPU execution verified, excluded from digest, deterministic across two runs
  const pack2 = buildIndependentEvidencePack();
  const ie4Pass =
    pack1.liveCpuSummaryMs.totalMs > 0 &&
    pack2.liveCpuSummaryMs.totalMs > 0 &&
    pack1.liveCpuSummaryMs.includedInDigest === false &&
    pack1.liveCpuSummaryMs.cpuEvaluations > 0 &&
    pack1.evidencePackSha256 === pack2.evidencePackSha256;
  record(
    "IE4",
    ie4Pass,
    `liveCpuMs=(${pack1.liveCpuSummaryMs.totalMs}, ${pack2.liveCpuSummaryMs.totalMs}), deterministic=${pack1.evidencePackSha256 === pack2.evidencePackSha256}`,
  );

  // IE5: Route handler direct test (200 full, 200 filtered, 400 bogus)
  const resAll = await GET(
    new Request("http://localhost/api/v1/orchestrator/virtual-competitiveness"),
  );
  const bodyAll = (await resAll.json()) as IndependentEvidencePack;
  const ccAll = resAll.headers.get("cache-control") ?? "";

  const resOne = await GET(
    new Request("http://localhost/api/v1/orchestrator/virtual-competitiveness?classId=matrix-mult"),
  );
  const bodyOne = (await resOne.json()) as IndependentEvidencePack;

  const resBad = await GET(
    new Request("http://localhost/api/v1/orchestrator/virtual-competitiveness?classId=bogus"),
  );
  const bodyBad = (await resBad.json()) as {
    error?: string;
    allowedClassIds?: readonly string[];
  };
  const ie5Pass =
    resAll.status === 200 &&
    ccAll.includes("no-store") &&
    bodyAll.evidencePackSha256 === pack1.evidencePackSha256 &&
    resOne.status === 200 &&
    bodyOne.classCount === 1 &&
    bodyOne.classes[0]?.classId === "matrix-mult" &&
    resBad.status === 400 &&
    bodyBad.error === "INVALID_WORKLOAD_CLASS_ID" &&
    Array.isArray(bodyBad.allowedClassIds) &&
    bodyBad.allowedClassIds.length === ALLOWED_EVIDENCE_CLASS_IDS.length;
  record(
    "IE5",
    ie5Pass,
    `GET statuses=(${resAll.status}, ${resOne.status}, ${resBad.status}), cache-control="${ccAll}", bad.error=${String(bodyBad.error)}`,
  );

  // IE6: Route file static export check (ONLY runtime, dynamic, GET)
  const routePath = path.join(
    repoRoot,
    "src/app/api/v1/orchestrator/virtual-competitiveness/route.ts",
  );
  const routeSrc = fs.readFileSync(routePath, "utf8");
  const exportMatches = Array.from(
    routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|function|let|var|type|interface|class)\s+([A-Za-z0-9_]+)/gm),
  ).map((m) => m[1]);
  const sortedExports = [...exportMatches].sort().join(",");
  const ie6Pass = sortedExports === "GET,dynamic,runtime";
  record("IE6", ie6Pass, `route.ts exports=[${exportMatches.join(", ")}]`);

  // IE7: UI component & /workbench additive mount check
  const panelPath = path.join(repoRoot, "src/components/VirtualCompetitivenessProofPanel.tsx");
  const wbPath = path.join(repoRoot, "src/app/workbench/page.tsx");
  const panelSrc = fs.readFileSync(panelPath, "utf8");
  const wbSrc = fs.readFileSync(wbPath, "utf8");
  const ie7Pass =
    panelSrc.includes('data-testid="virtual-competitiveness-proof-panel"') &&
    panelSrc.includes("CPU_LIVE") &&
    panelSrc.includes("SIMULATION_ONLY") &&
    panelSrc.includes("pack.honestyFooter") &&
    wbSrc.includes("<ProductionExecutionStackPanel />") &&
    wbSrc.includes("<VirtualCompetitivenessProofPanel />");
  record(
    "IE7",
    ie7Pass,
    "VirtualCompetitivenessProofPanel + additive /workbench mount verified (M262 preserved)",
  );

  // IE8: Honesty boundaries check
  const hp = pack1.honestyPosture;
  const ie8Pass =
    hp.executionSubstrate === "CPU_LIVE" &&
    hp.gpuTpuStatus === "NOT_AVAILABLE" &&
    hp.virtualSiliconMode === "SIMULATION_ONLY" &&
    hp.evidenceOnly === true &&
    hp.canOverrideCpuGate === false &&
    hp.claimedAchievedSavings === false &&
    hp.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    hp.acquisitionGate === "LOCKED (0 of 5)" &&
    pack1.coreMetric === M267_CORE_METRIC &&
    pack1.vcFormula === M267_VC_FORMULA &&
    pack1.honestyFooter === M267_HONESTY_FOOTER &&
    pack1.upstreamAnchors.canonicalArchiveRootDigest === CANONICAL_ARCHIVE_ROOT_DIGEST &&
    pack1.upstreamAnchors.canonicalPortableModelRefDigest === CANONICAL_PORTABLE_MODEL_REF_DIGEST;
  record("IE8", ie8Pass, "all honesty boundaries & canonical anchors verified");

  // IE9: Static banned-term & TypeScript any check across all 4 new files + workbench diff
  const filesToScan = [
    "src/lib/virtual-competitiveness/independent-evidence-pack.ts",
    "src/app/api/v1/orchestrator/virtual-competitiveness/route.ts",
    "src/components/VirtualCompetitivenessProofPanel.tsx",
    "scripts/check-m267-independent-evidence-pack.ts",
  ];
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
  ];
  const hits: string[] = [];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) {
        hits.push(`${rel}:${label}`);
      }
    }
  }
  const wbDiff = execSync("git diff -- src/app/workbench/page.tsx", {
    cwd: repoRoot,
    encoding: "utf8",
  });
  for (const [label, re] of bannedPatterns) {
    if (re.test(wbDiff)) {
      hits.push(`workbench-diff:${label}`);
    }
  }
  const ie9Pass = hits.length === 0;
  record("IE9", ie9Pass, `banned-term & any hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`);

  // IE10: Zero frozen-path modification check
  const statusOut = execSync("git status --porcelain -uall", {
    cwd: repoRoot,
    encoding: "utf8",
  });
  const allowedPaths = new Set([
    "src/lib/virtual-competitiveness/independent-evidence-pack.ts",
    "src/app/api/v1/orchestrator/virtual-competitiveness/route.ts",
    "src/components/VirtualCompetitivenessProofPanel.tsx",
    "scripts/check-m267-independent-evidence-pack.ts",
    "src/app/workbench/page.tsx",
  ]);
  const unexpectedPaths: string[] = [];
  for (const line of statusOut.split("\n").filter((l) => l.trim().length > 0)) {
    const p = line.slice(3).trim();
    if (!allowedPaths.has(p)) {
      unexpectedPaths.push(p);
    }
  }
  const ie10Pass = unexpectedPaths.length === 0;
  record(
    "IE10",
    ie10Pass,
    `unexpected modified paths=${unexpectedPaths.length}${unexpectedPaths.length ? " (" + unexpectedPaths.join(", ") + ")" : ""}`,
  );

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nM267 Verification Summary: ${passedCount}/${results.length} PASS`);
  console.log(`evidencePackSha256=${pack1.evidencePackSha256}`);
  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("M267 check script failed:", err);
  process.exit(1);
});
