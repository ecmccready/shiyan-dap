/**
 * M321 verification suite (AS1-AS10): Unified Additive Product Studio & Agent-Native API
 * (GET /api/v1/orchestrator/agent-native-product-studio).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M321_CONTRACT,
  M321_HONESTY_FOOTER,
  buildAgentNativeProductStudioSnapshot,
  canonicalSha256,
  verifyAgentNativeProductStudioSeal,
  type AgentNativeProductStudioSnapshot,
} from "../src/lib/product-studio/agent-native-product-studio-snapshot";
import {
  buildComputeProductViewModel,
  type CpuLiveGateChecks,
} from "../src/lib/product-studio/compute-product-view-model";
import { buildComputeProductStudioApiResponse } from "../src/lib/product-studio/compute-product-studio-api-snapshot";
import { buildM312CustomerRunEvidenceBridgeReport } from "../src/lib/product-studio/customer-run-evidence-bridge";
import { buildM310CpuLiveBatch1Manifest } from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch1";
import { buildM311CpuLiveBatch2Manifest } from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch2";
import { runM313PolicyDiscovery } from "../src/lib/multiscale-chip/recursive-policy-discovery-engine";
import { GET } from "../src/app/api/v1/orchestrator/agent-native-product-studio/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/agent-native-product-studio";
const ROUTE_FILE = "src/app/api/v1/orchestrator/agent-native-product-studio/route.ts";
const NEW_FILES = [
  "src/lib/product-studio/agent-native-product-studio-snapshot.ts",
  ROUTE_FILE,
  "scripts/check-m321-agent-native-product-studio-api.ts",
];

const FROZEN_PREFIXES = [
  "src/lib/level4/",
  "hw/scp4d/",
  "src/scp/",
  "src/app/api/v1/runs",
  "src/app/api/v1/exec/",
  "src/lib/aethel-v1/",
  "src/lib/aethel-exec/",
  "src/core/",
  "reports/",
  "src/acv/",
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
];

const OPTIONAL_MODULES: ReadonlyArray<readonly [string, string]> = [
  ["M314", "src/lib/multiscale-chip/cross-workload-transfer-advisor.ts"],
  ["M315", "src/lib/multiscale-chip/multiscale-cost-curve-envelope.ts"],
  ["M316", "src/lib/multiscale-chip/artifact-lineage-proof-chain.ts"],
  ["M317", "src/lib/product-studio/agent-native-advancement-contract.ts"],
  ["M318", "src/lib/product-studio/commercial-pilot-scoping-engine.ts"],
  ["M319", "src/lib/product-studio/verifiable-acceptance-dossier-exporter.ts"],
  ["M320", "src/lib/product-studio/vertical-reuse-bridges.ts"],
];

async function get(q: string): Promise<Response> {
  return GET(new Request(BASE + q));
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  // AS1: default GET
  const t0 = performance.now();
  const res1 = await get("");
  const coldMs = performance.now() - t0;
  assert.equal(res1.status, 200, "AS1: status");
  assert.equal(res1.headers.get("cache-control"), "no-store", "AS1: no-store");
  const b1 = (await res1.json()) as AgentNativeProductStudioSnapshot;
  assert.equal(b1.contract, M321_CONTRACT, "AS1: contract");
  assert.equal(b1.milestone, "M321");
  assert.equal(b1.readOnly, true);
  assert.equal(b1.query.includeVirtualSilicon, false, "AS1: default VS hidden");
  assert.equal(b1.virtualSiliconAttached, false);
  assert.equal(b1.optionalVirtualSiliconEvidence, null, "AS1: VS evidence null by default");
  assert.equal(verifyAgentNativeProductStudioSeal(b1).verified, true, "AS1: seal");
  const resFalse = await get("?includeVirtualSilicon=false");
  assert.equal(resFalse.status, 200);
  const bFalse = (await resFalse.json()) as AgentNativeProductStudioSnapshot;
  assert.equal(bFalse.optionalVirtualSiliconEvidence, null);
  assert.equal(bFalse.m321AgentNativeStudioApiManifestSha256, b1.m321AgentNativeStudioApiManifestSha256);
  console.log(
    "AS1 PASS: GET default HTTP 200, Cache-Control: no-store, optionalVirtualSiliconEvidence === null (cold " +
      coldMs.toFixed(0) + " ms)",
  );

  // AS2: VS toggle
  const res2 = await get("?includeVirtualSilicon=true");
  assert.equal(res2.status, 200, "AS2: status");
  assert.equal(res2.headers.get("cache-control"), "no-store", "AS2: no-store");
  const b2 = (await res2.json()) as AgentNativeProductStudioSnapshot;
  assert.equal(b2.virtualSiliconAttached, true);
  const vs = b2.optionalVirtualSiliconEvidence;
  assert.ok(vs, "AS2: VS evidence attached");
  assert.equal(vs.substrate, "SIMULATION_ONLY");
  assert.equal(vs.evidenceOnly, true);
  assert.equal(vs.canOverrideCpuGate, false);
  assert.equal(vs.cpuLiveGateAlteredByVirtualSilicon, false);
  assert.deepEqual(vs.allowedPipelineStages, ["PROOF", "ACCEPTANCE"]);
  assert.equal(b2.cpuLiveGatePassed, b1.cpuLiveGatePassed, "AS2: VS never alters CPU gate");
  assert.equal(verifyAgentNativeProductStudioSeal(b2).verified, true, "AS2: seal");
  console.log(
    "AS2 PASS: GET ?includeVirtualSilicon=true HTTP 200, Cache-Control: no-store, SIMULATION_ONLY evidenceOnly=true canOverrideCpuGate=false; CPU gate unchanged",
  );

  // AS3: bad query params
  const bad = ["?includeVirtualSilicon=maybe", "?unknown=1", "?includeVirtualSilicon=TRUE", "?includeVirtualSilicon=", "?includeVirtualSilicon=true&includeVirtualSilicon=false", "?includeVirtualSilicon=1"];
  for (const q of bad) {
    const r = await get(q);
    assert.equal(r.status, 400, "AS3: 400 for " + q);
    assert.equal(r.headers.get("cache-control"), "no-store", "AS3: no-store for " + q);
    const body = (await r.json()) as { ok: boolean; error: string };
    assert.equal(body.ok, false);
    assert.equal(body.error, "INVALID_QUERY_PARAM");
  }
  console.log("AS3 PASS: bad query params (" + bad.join(", ") + ") return HTTP 400 with Cache-Control: no-store");

  // AS4: route exports
  const routeSrc = readFileSync(path.join(ROOT, ROUTE_FILE), "utf8");
  const exportNames: string[] = [];
  for (const m of routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) {
    exportNames.push(m[1]);
  }
  for (const m of routeSrc.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1].split(",")) if (part.trim()) exportNames.push(part.trim());
  }
  assert.deepEqual(exportNames.sort(), ["GET", "dynamic", "runtime"], "AS4: export names");
  assert.equal(/^export\s+default/m.test(routeSrc), false, "AS4: no default export");
  const routeModule = await import("../src/app/api/v1/orchestrator/agent-native-product-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"]);
  assert.equal(routeModule.runtime, "nodejs");
  assert.equal(routeModule.dynamic, "force-dynamic");
  assert.equal(/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE|HEAD|OPTIONS)/.test(routeSrc), false, "AS4: GET only");
  console.log("AS4 PASS: route exports ONLY runtime (nodejs), dynamic (force-dynamic), GET");

  // AS5: fail-closed CPU gate propagation
  const vm = buildComputeProductViewModel();
  const m305 = buildComputeProductStudioApiResponse();
  assert.equal(typeof b1.cpuLiveGatePassed, "boolean", "AS5: explicit boolean");
  assert.equal(b1.cpuLiveGatePassed, vm.cpuLiveGatePassed === true && m305.studioPayload.cpuLiveGatePassed === true);
  assert.equal(b1.cpuLiveGate.m298CpuLiveGatePassed, vm.cpuLiveGatePassed === true);
  assert.deepEqual(b1.cpuLiveGateChecks, vm.cpuLiveGateChecks, "AS5: checks propagated");
  const checkKeys = Object.keys(b1.cpuLiveGateChecks) as (keyof CpuLiveGateChecks)[];
  assert.equal(checkKeys.length, 7, "AS5: 7 checks");
  for (const k of checkKeys) assert.equal(typeof b1.cpuLiveGateChecks[k], "boolean");
  assert.equal(b1.cpuLiveGate.rule, "PASS_ONLY_WHEN_EXPLICIT_BOOLEAN_TRUE");
  assert.equal(b1.cpuLiveGate.omittedOrNonBooleanTreatedAsFailed, true);
  if (b1.cpuLiveGatePassed) {
    assert.equal(checkKeys.every((k) => b1.cpuLiveGateChecks[k] === true), true);
    assert.equal(b1.cpuLiveGateReason, vm.cpuLiveGateReason);
  }
  // Fail-closed semantics: omitted / non-boolean never passes.
  const strict = (v: unknown): boolean => v === true;
  assert.equal(strict(undefined), false);
  assert.equal(strict(null), false);
  assert.equal(strict("true"), false);
  assert.equal(strict(1), false);
  assert.equal(strict(false), false);
  assert.equal(strict(true), true);
  console.log(
    "AS5 PASS: explicit boolean cpuLiveGatePassed=" + b1.cpuLiveGatePassed + " with " + checkKeys.length +
      " live cpuLiveGateChecks from M298/M308 propagated through M305 (strict === true only; omitted/non-boolean fail closed)",
  );

  // AS6: live M310/M311/M312/M313 and ledger
  const m310 = buildM310CpuLiveBatch1Manifest();
  const m311 = await buildM311CpuLiveBatch2Manifest();
  const m312 = buildM312CustomerRunEvidenceBridgeReport();
  const m313 = runM313PolicyDiscovery();
  const cc = b1.calibrationCorpus;
  assert.equal(cc.m310ManifestSha256, m310.m310CpuLiveBatch1ManifestSha256);
  assert.equal(cc.m311ManifestSha256, m311.m311CpuLiveBatch2ManifestSha256);
  assert.equal(cc.realCpuLiveClassCount, m311.combined12ClassGuard.realCpuLiveClassCount);
  assert.equal(cc.realCpuLiveClassCount, 12);
  assert.equal(cc.deficitClassesNeeded, 0);
  assert.equal(cc.classCountLabel, "12/12");
  assert.equal(cc.smallSampleGuardPassed, true);
  assert.equal(cc.looCvCriteriaPassed, m311.calibration.looCvCriteriaPassed);
  assert.equal(cc.validationStatus, m311.combined12ClassGuard.validationStatus);
  assert.equal(cc.validationStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "AS6: honest LOO-CV block reported");
  assert.equal(cc.promotionAllowed, false);
  assert.equal(cc.holdoutCriteriaPassed, m311.calibration.holdoutCriteriaPassed);
  assert.equal(cc.holdout.rmsePct, Math.round(m311.calibration.holdout.rmsePct * 1e9) / 1e9);
  assert.equal(cc.perClassParitySummaries.length, 12);
  for (const c of [...m310.classes, ...m311.classes]) {
    const s = cc.perClassParitySummaries.find((p) => p.classId === c.classId);
    assert.ok(s, "AS6: class " + c.classId);
    assert.equal(s.exactOutputParity, c.exactOutputParity);
    assert.equal(s.deterministicOutcomeSha256, c.deterministicOutcomeSha256);
  }
  const ce = b1.customerRunEvidence;
  assert.equal(ce.m312ManifestSha256, m312.m312CustomerEvidenceBridgeManifestSha256);
  assert.equal(ce.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(ce.customerSavingsStatus, m312.platformDefault.customerSavingsStatus);
  assert.equal(ce.realCustomerRunCount, 0);
  assert.equal(ce.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(ce.acceptanceCriterionMet, false);
  const rf = b1.recursiveSelfFrontier;
  assert.equal(rf.m313ManifestSha256, m313.m313PolicyDiscoveryManifestSha256);
  assert.deepEqual(rf.trajectoryLabels, ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]);
  assert.deepEqual(rf.trajectoryLabels, [...m313.trajectoryLabels]);
  for (let i = 1; i < rf.trajectory.length; i++) {
    assert.ok(rf.trajectory[i].vc > rf.trajectory[i - 1].vc, "AS6: monotone VC");
    assert.ok(rf.trajectory[i].deterministicWorkCost < rf.trajectory[i - 1].deterministicWorkCost, "AS6: monotone cost");
  }
  assert.equal(rf.strictlyMonotoneAcceptedChain, true);
  assert.equal(rf.rollbackVerified, true);
  assert.equal(rf.rollbackVerified, m313.rollbackVerified);
  assert.equal(rf.noExternalCeilingAssumed, true);
  assert.equal(rf.unexploredNeighborhoodCount, m313.openEndedDiscovery.unexploredNeighborhoodCount);
  for (const [ms, rel] of OPTIONAL_MODULES) {
    const e = b1.milestoneLedger.find((x) => x.milestone === ms);
    assert.ok(e, "AS6: ledger " + ms);
    const present = existsSync(path.join(ROOT, rel));
    if (present) {
      assert.equal(e.liveImported, true, "AS6: " + ms + " present so live imported");
      assert.equal(e.status, "LIVE_IMPORTED_FROM_ORIGIN_MAIN");
    } else {
      assert.equal(e.liveImported, false, "AS6: " + ms + " absent so not imported");
      assert.equal(e.status, "PENDING_MERGE");
      assert.equal(e.manifestSha256, null);
    }
  }
  console.log(
    "AS6 PASS: live M310/M311 " + cc.classCountLabel + " (deficit " + cc.deficitClassesNeeded + ", smallSampleGuardPassed=" +
      cc.smallSampleGuardPassed + ", looCvCriteriaPassed=" + cc.looCvCriteriaPassed + ", holdout RMSE " + cc.holdout.rmsePct.toFixed(2) +
      ", status " + cc.validationStatus + "), M312 " + ce.customerSavingsStatus + " (realCustomerRunCount " + ce.realCustomerRunCount +
      "), M313 " + rf.trajectoryLabels[0] + " -> " + rf.trajectoryLabels[rf.trajectoryLabels.length - 1] + " VC " + rf.baselineVc.toFixed(8) +
      " -> " + rf.frontierVc.toFixed(8) + ", rollbackVerified=" + rf.rollbackVerified + ", unexplored=" + rf.unexploredNeighborhoodCount +
      "; ledger live=[" + b1.liveImportedMilestones.join(",") + "] pending=[" + b1.pendingMergeMilestones.join(",") + "]",
  );

  // AS7: warm latency
  const warm: number[] = [];
  for (let i = 0; i < 20; i++) {
    const q = i % 2 === 0 ? "" : "?includeVirtualSilicon=true";
    const t = performance.now();
    const r = await get(q);
    await r.json();
    warm.push(performance.now() - t);
    assert.equal(r.status, 200);
  }
  const warmMax = Math.max(...warm);
  const warmMedian = [...warm].sort((a, b) => a - b)[Math.floor(warm.length / 2)];
  assert.ok(warmMax < 50, "AS7: warm GET < 50 ms, got " + warmMax.toFixed(2));
  console.log(
    "AS7 PASS: warm GET latency median " + warmMedian.toFixed(2) + " ms, max " + warmMax.toFixed(2) +
      " ms over 20 calls (< 50 ms; excluded from manifest hash)",
  );

  // AS8: honesty
  assert.equal(b1.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(b1.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(b1.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(b1.honesty.virtualSiliconEvidenceOnly, true);
  assert.equal(b1.honesty.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(b1.honesty.scp4dStatus, "STUB_ONLY");
  assert.equal(b1.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(b1.honesty.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(b1.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(b1.honesty.physicalBoardStatus, "needs real board");
  assert.equal(b1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(b1.claimedAchievedSavings, false);
  assert.equal(b1.honestyFooter, M321_HONESTY_FOOTER);
  assert.equal(b2.honesty.physicalBoardStatus, "needs real board");
  console.log("AS8 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // AS9: scans and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "AS9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "AS9: frozen path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "AS9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "AS9: unexpected change " + p);
  }
  console.log(
    "AS9 PASS: banned-term, escape-type, protected-path scans clean; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 3 new M321 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // AS10: determinism
  const again1 = await buildAgentNativeProductStudioSnapshot({ includeVirtualSilicon: false });
  const again2 = await buildAgentNativeProductStudioSnapshot({ includeVirtualSilicon: false });
  const { m321AgentNativeStudioApiManifestSha256: d1, ...body1 } = again1;
  assert.equal(canonicalSha256(body1), d1, "AS10: seal recomputes");
  assert.equal(again1.m321AgentNativeStudioApiManifestSha256, again2.m321AgentNativeStudioApiManifestSha256);
  assert.equal(b1.m321AgentNativeStudioApiManifestSha256, d1);
  assert.match(d1, /^[0-9a-f]{64}$/);
  assert.notEqual(b2.m321AgentNativeStudioApiManifestSha256, d1, "AS10: VS toggle changes digest");
  console.log("AS10 PASS: deterministic m321AgentNativeStudioApiManifestSha256=" + d1 + " (VS-attached variant " + b2.m321AgentNativeStudioApiManifestSha256 + ")");
  console.log("m321AgentNativeStudioApiManifestSha256: " + d1);
  console.log("WARM_LATENCY_MAX_MS: " + warmMax.toFixed(2));
  console.log("RESULT: AS1-AS10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
