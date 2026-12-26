/**
 * M362 verification suite (WL362_1-WL362_10): Read-Only Agent-Workload Loop Studio API
 * (GET /api/v1/orchestrator/agent-workload-loop).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  M362_CHANNEL_FILTERS,
  M362_CONTRACT,
  M362_OPEN_PR_SEALS,
  M362_PROFILE_CHANNEL,
  M362_PROFILE_FILTERS,
  allValidQueries,
  buildAgentWorkloadLoopStudioResponse,
  buildM362WorkloadLoopStudioApiManifest,
  canonicalJson,
  parseAgentWorkloadLoopQuery,
  sha256Hex,
  verifyAgentWorkloadLoopStudioPayload,
  type AgentWorkloadLoopStudioResponse,
} from "../src/lib/agent-workload-loop/m362-workload-loop-studio-api";
import { GET, dynamic, runtime } from "../src/app/api/v1/orchestrator/agent-workload-loop/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/agent-workload-loop";
const ROUTE_FILE = "src/app/api/v1/orchestrator/agent-workload-loop/route.ts";
const LIB_FILE = "src/lib/agent-workload-loop/m362-workload-loop-studio-api.ts";
const SCRIPT_FILE = "scripts/check-m362-workload-loop-studio-api.ts";
const NEW_FILES = [LIB_FILE, ROUTE_FILE, SCRIPT_FILE];
const NO_STORE = "no-store";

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
  ".github/",
  "src/lib/customer-execution/",
];

type Json = Record<string, unknown>;

async function get(q: string): Promise<Response> {
  return GET(new NextRequest(BASE + q));
}

async function getOk(q: string): Promise<AgentWorkloadLoopStudioResponse> {
  const r = await get(q);
  assert.equal(r.status, 200, "HTTP 200 for " + (q || "(default)"));
  assert.equal(r.headers.get("cache-control"), NO_STORE, "no-store for " + (q || "(default)"));
  return (await r.json()) as AgentWorkloadLoopStudioResponse;
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function rec(v: unknown): Json {
  assert.ok(typeof v === "object" && v !== null && !Array.isArray(v), "expected object");
  return v as Json;
}
function arr(v: unknown): unknown[] {
  assert.ok(Array.isArray(v), "expected array");
  return v as unknown[];
}

function reseal(p: Json): Json {
  const { m362WorkloadLoopStudioApiManifestSha256, responseDigestSha256, ...body } = p;
  void responseDigestSha256;
  return { ...body, responseDigestSha256: sha256Hex(canonicalJson(body)), m362WorkloadLoopStudioApiManifestSha256 };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function assertHonesty(p: AgentWorkloadLoopStudioResponse, label: string): void {
  const h = p.honestyBoundaries;
  assert.equal(h.substrateStatus, "CPU_LIVE_SOLE_LIVE", label);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE", label);
  assert.equal(h.cpuSoleLiveCustomerExecutionSubstrate, true, label);
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE", label);
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY", label);
  assert.equal(h.canOverrideCpuGate, false, label);
  assert.equal(h.cpuLiveAlwaysGoverns, true, label);
  assert.equal(h.scp4dStatus, "STUB_ONLY", label);
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED", label);
  assert.equal(h.acquisitionGateStatus, "LOCKED_0_OF_5", label);
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", label);
  assert.equal(h.autoMergeAllowed, false, label);
  assert.equal(h.autoBillingAllowed, false, label);
  assert.equal(h.physicalBoardStatus, "needs real board", label);
}

async function run(): Promise<void> {
  const summary: Json = { milestone: "M362", checks: {} as Json };
  const checks = summary.checks as Json;

  // WL362_1: route exports and default response
  assert.equal(runtime, "nodejs", "WL362_1: runtime nodejs");
  assert.equal(dynamic, "force-dynamic", "WL362_1: force-dynamic");
  const routeSrc = readFileSync(path.join(ROOT, ROUTE_FILE), "utf8");
  const exported = [...routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|function|let|var|type|interface)\s+([A-Za-z0-9_]+)/gm)].map((m) => m[1]).sort();
  assert.deepEqual(exported, ["GET", "dynamic", "runtime"], "WL362_1: route exports only runtime, dynamic, GET");
  assert.equal(/export\s*\{/.test(routeSrc), false, "WL362_1: no re-export blocks");
  const d = await getOk("");
  assert.equal(d.contract, M362_CONTRACT);
  assert.equal(d.ok, true);
  assert.equal(d.readOnly, true);
  assert.deepEqual(d.query, { profile: "all", channel: "all" });
  assert.equal(d.selection.matchedCount, 4);
  const dv = await verifyAgentWorkloadLoopStudioPayload(d);
  assert.equal(dv.accepted, true, "WL362_1: default payload verifies " + dv.rejectionCodes.join(","));
  checks.WL362_1 = "PASS";
  console.log("WL362_1 PASS: route exports exactly runtime/dynamic/GET; default GET HTTP 200, Cache-Control: no-store, 4 profiles, seal verified");

  // WL362_2: every valid (profile, channel) combination
  const combos: AgentWorkloadLoopStudioResponse[] = [];
  for (const profile of M362_PROFILE_FILTERS) {
    for (const channel of M362_CHANNEL_FILTERS) {
      const p = await getOk("?profile=" + profile + "&channel=" + channel);
      assert.deepEqual(p.query, { profile, channel });
      const expected = [0, 1, 2, 3].filter((i) => {
        const pid = M362_PROFILE_FILTERS[i];
        if (pid === "all") return false;
        const ch = M362_PROFILE_CHANNEL[pid as keyof typeof M362_PROFILE_CHANNEL];
        return (profile === "all" || pid === profile) && (channel === "all" || ch === channel);
      }).length;
      assert.equal(p.selection.matchedCount, expected, "WL362_2: matched count " + profile + "/" + channel);
      assert.equal(arr(rec(p.intakeAndDiscovery).admittedCanonicalWorkloads).length, expected);
      assert.equal(arr(rec(p.strategyAndCounterfactual).verifiedCpuLiveWinners).length, expected);
      const v = await verifyAgentWorkloadLoopStudioPayload(p);
      assert.equal(v.accepted, true, "WL362_2: verify " + profile + "/" + channel + " " + v.rejectionCodes.join(","));
      assert.equal(p.m362WorkloadLoopStudioApiManifestSha256, d.m362WorkloadLoopStudioApiManifestSha256);
      assertHonesty(p, "WL362_2 " + profile + "/" + channel);
      combos.push(p);
    }
  }
  assert.equal(combos.length, 25);
  for (const profile of M362_PROFILE_FILTERS) {
    const p = await getOk("?profile=" + profile);
    assert.equal(p.query.channel, "all");
  }
  for (const channel of M362_CHANNEL_FILTERS) {
    const p = await getOk("?channel=" + channel);
    assert.equal(p.query.profile, "all");
  }
  const distinct = new Set(combos.map((p) => p.responseDigestSha256));
  checks.WL362_2 = "PASS";
  console.log("WL362_2 PASS: all 25 (profile, channel) combinations + per-profile + per-channel queries HTTP 200 with Cache-Control: no-store; " + distinct.size + " distinct response digests; seals and honesty verified");

  // WL362_3: intake and discovery content (live M348/M349/M350/M351/M352)
  const intake = rec(d.intakeAndDiscovery);
  const admitted = arr(intake.admittedCanonicalWorkloads).map(rec);
  assert.equal(admitted.length, 4);
  for (const a of admitted) {
    assert.equal(a.admitted, true);
    assert.equal(a.receiptVerified, true);
    assert.match(String(a.intakeReceiptSha256), /^[0-9a-f]{64}$/);
  }
  assert.deepEqual(
    admitted.map((a) => a.acquisitionChannel),
    ["agent_api", "agent_marketplace", "partner_agent", "workspace_a_intake"],
  );
  const probes = arr(intake.cpuLiveConstraintDiscovery).map(rec);
  for (const pr of probes) {
    assert.equal(pr.parityVerified, true);
    assert.equal(pr.substrate, "CPU_LIVE");
    assert.equal(pr.measuredTimingsServed, false);
  }
  assert.deepEqual(
    arr(intake.dominantBottlenecks).map((b) => rec(b).dominantBottleneck),
    ["COMPUTE_BOUND", "MEMORY_STRIDE_BOUND", "COORDINATION_BARRIER_BOUND", "IPC_TRANSPORT_BOUND"],
  );
  for (const c of arr(intake.fiveTermValueCostShares).map(rec)) {
    assert.equal(arr(c.costShares).length, 5);
    assert.equal(c.conservationResidual, 0);
    assert.equal(c.costShareSum, 1);
    assert.equal(c.graphAccepted, true);
  }
  assert.equal(intake.allConservationResidualsZero, true);
  for (const o of arr(intake.independentOracle).map(rec)) {
    assert.equal(o.verdict, "VERIFIED_USEFUL_COMPUTATION");
    assert.equal(o.replayDeterministic, true);
    assert.equal(o.conservationResidual, 0);
  }
  const guard = rec(intake.m331Guard);
  assert.equal(guard.looCvGateStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED");
  assert.equal(guard.cannotUnlockGlobalGate, true);
  const dossiers = arr(intake.signedDiscoveryDossiers).map(rec);
  assert.equal(dossiers.length, 4);
  for (const ds of dossiers) {
    assert.equal(ds.decision, "READY_FOR_STRATEGY_SELECTION");
    assert.equal(ds.passedCheckCount, 10);
    assert.equal(ds.dossierSignatureRecomputes, true);
    assert.match(String(ds.discoveryDossierSha256), /^[0-9a-f]{64}$/);
  }
  const prod = rec(intake.productionZeroCustomerRunState);
  assert.equal(prod.productionCustomerRunCount, 0);
  assert.equal(prod.discoveryGateDecision, "BLOCKED_FAIL_CLOSED");
  assert.equal(prod.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  checks.WL362_3 = "PASS";
  console.log("WL362_3 PASS: 4/4 admitted workloads, CPU_LIVE probe parity, 4 distinct dominant bottlenecks, 5-term shares residual 0, oracle VERIFIED_USEFUL_COMPUTATION, M331 LOO_CV_CRITERIA_NOT_PASSED_BLOCKED, 4/4 signed 10-check dossiers, production state BLOCKED_FAIL_CLOSED");

  // WL362_4: strategy and counterfactual content
  const strat = rec(d.strategyAndCounterfactual);
  const counts = arr(strat.synthesizedStrategyCounts).map(rec);
  assert.equal(counts.reduce((s, c) => s + Number(c.candidateCount), 0), 45);
  assert.equal(counts.reduce((s, c) => s + Number(c.prunedRecordCount), 0), 103);
  assert.equal(strat.totalCandidateCountAllProfiles, 45);
  assert.equal(strat.totalPrunedRecordCountAllProfiles, 103);
  for (const r of arr(strat.virtualSiliconCounterfactualRankings).map(rec)) {
    assert.equal(r.badge, "SIMULATION_ONLY");
    assert.equal(r.executionMode, "SIMULATION_ONLY");
    assert.equal(r.evidenceOnly, true);
    assert.equal(r.canOverrideCpuGate, false);
    assert.equal(r.finalWinnerAuthorized, false);
    assert.equal(r.conservationResidual, 0);
  }
  const winners = arr(strat.verifiedCpuLiveWinners).map(rec);
  for (const w of winners) {
    assert.equal(w.substrate, "CPU_LIVE");
    assert.equal(w.selectedBy, "CPU_LIVE_VERIFIED_VALUE_ONLY");
    assert.equal(w.simulationRankCanOverride, false);
    assert.equal(w.allRunsParityVerified, true);
    assert.equal(w.allRunsConservationResidualZero, true);
    assert.equal(w.measuredWallTimeWinnerServed, false);
    assert.match(String(w.verifiedValueWinnerStrategyId), /^m355:/);
  }
  const runs = rec(strat.cpuLiveRunSummaryAllProfiles);
  assert.equal(runs.liveRunCount, 12);
  assert.equal(runs.verifiedRunCount, 12);
  const mem = rec(strat.transferMemory);
  assert.equal(mem.priorCount, 4);
  assert.deepEqual(mem.verdicts, ["POSITIVE_TRANSFER_VERIFIED", "NEGATIVE_TRANSFER_REJECTED_FALLBACK_TO_BASELINE", "NO_COMPATIBLE_PRIOR_COLD_START"]);
  const guardrails = rec(mem.guardrails);
  assert.equal(guardrails.requiresTargetCpuLiveReverification, true);
  assert.equal(guardrails.autoPromoteWithoutLiveVerification, false);
  const fal = rec(strat.falsificationRegretAudit);
  assert.equal(fal.cpuLiveAlwaysGoverns, true);
  assert.deepEqual(fal.profilesWithTop1Inversion, ["mixed_pipeline_transform"]);
  assert.equal(fal.allFinalSelectionsGovernedByCpuLive, true);
  for (const f of arr(fal.profiles).map(rec)) {
    assert.equal(f.finalSelectedStrategyId, f.cpuLiveVerifiedWinnerStrategyId, "WL362_4: final selection is CPU_LIVE winner");
  }
  checks.WL362_4 = "PASS";
  console.log("WL362_4 PASS: 45 candidates / 103 pruned, VS rankings SIMULATION_ONLY evidenceOnly canOverrideCpuGate=false finalWinnerAuthorized=false, 12/12 CPU_LIVE verified runs, M356 memory 4 priors with 3 transfer verdicts, M357 inversion on mixed_pipeline_transform with CPU_LIVE governing final selection");

  // WL362_5: recursive improvement and growth
  const rig = rec(d.recursiveImprovementAndGrowth);
  const frontier = rec(rig.recursiveFrontier);
  const prog = arr(frontier.progression).map(rec);
  assert.deepEqual(prog.map((s) => s.stateId), ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]);
  assert.equal(frontier.strictlyMonotonePromotedValue, true);
  assert.equal(frontier.noExternalCeilingAssumed, true);
  assert.equal(frontier.rollbackCount, 5);
  assert.equal(frontier.unexploredMutationNeighborhoodCount, 8);
  assert.equal(frontier.startVerifiedValue, 5.880832735104092);
  assert.equal(frontier.frontierVerifiedValue, 6.92184199408534);
  const play = rec(rig.compoundingPlaybookRegistry);
  assert.equal(play.registryRootSha256, "5cac5b0fa47c545dd2bdcf8dbf14a8e573fc1e04437632219e0abbf98e2912f3");
  const lin = rec(rig.merkleLineageAnchor);
  assert.equal(lin.merkleRootSha256, "1382e945a2444efafc098c08cfa77150598001e7767c91a908f6631ca64b5dce");
  assert.equal(lin.parentFabricMerkleRootSha256, "6c2dd9ffc22d88a1b145bf17d6e76ce38ba393e460f92437b293b87d3188d33d");
  const bridge = rec(rig.commercialConversionBridge);
  assert.equal(arr(bridge.pipelineStages).length, 7);
  assert.equal(arr(bridge.channels).length, 4);
  assert.equal(bridge.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(bridge.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(bridge.autoMergeAllowed, false);
  assert.equal(bridge.autoBillingAllowed, false);
  assert.equal(bridge.haltedBeforeStage, "ACCEPTANCE_GATE");
  for (const c of arr(bridge.channels).map(rec)) assert.equal(c.paidConversionAuthorized, false);
  const chFiltered = await getOk("?channel=partner_agent");
  assert.equal(arr(rec(rec(chFiltered.recursiveImprovementAndGrowth).commercialConversionBridge).channels).length, 1);
  checks.WL362_5 = "PASS";
  console.log("WL362_5 PASS: M358 frontier S_0 -> S_5 monotone 5.8808 -> 6.9218, noExternalCeilingAssumed=true; M359 registry root 5cac5b0f; M360 Merkle root 1382e945 anchored to M340 6c2dd9ff; 7-stage bridge halts at ACCEPTANCE_GATE, LOCKED_0_OF_5, auto-merge/auto-billing false");

  // WL362_6: upstream live manifests and open PR seals; merge-order safety
  const up = d.upstreamManifests;
  const expectedUp: Record<string, string> = {
    m348AgentWorkloadIntakeManifestSha256: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2",
    m349ConstraintDiscoveryManifestSha256: "e15fcdf47a9f3d652ab6540a1c97b32f59990d124f651c63729ea177113efa88",
    m350ConstraintGraphManifestSha256: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f",
    m351VerificationOracleManifestSha256: "f8c5dc274292bf41998f4db8bd5b8543fc697f7b3414c0d7566f117c511452dc",
    m352IntakeDiscoveryGateManifestSha256: "ec47a6ec01b7873f5e81882179f23d2a1fa559b7bd7521276a89f5dae28df2e0",
    m353StrategySpaceManifestSha256: "6d034903b4db88e0287a4357021c565e566812ddfb9b109d834ef18d41c59d36",
    m354VsStrategyRankerManifestSha256: "0e7ae211cc7fff35a01cfe8b8f6d32a693a5b2616ca81f744e29e5381e582e80",
    m355CpuLiveStrategyRunnerManifestSha256: "fdd8064c76647f04864f102d9cab1074303e5dfbe745531ada190ea431a46cab",
    m356StrategyMemoryTransferManifestSha256: "7bbf5788dadf3d420563c24ddacd09ab553820b1f58e2076d4e92de8819912f1",
    m357StrategyFalsificationManifestSha256: "ea73052ca78f270fe7d977af0f86f89225178ed5c22488a53aaba4db5232df5a",
  };
  for (const [k, v] of Object.entries(expectedUp)) assert.equal(up[k], v, "WL362_6: live upstream " + k);
  assert.deepEqual(
    d.openPullRequestSeals.map((s) => s.publishedManifestSha256),
    [
      "3133b1b0a60597594363cc04501a555300c5be0d39d8a316b270b0d843e0a756",
      "75ba0124c93e633dd693e55accf3b4367f06e7e24cfb71fa451538cef8054cad",
      "e480997dd9c34965a08cecdfb1d5aa3120a2d203a76aa2bfcdca447aeeeb681b",
      "918f509b9b4e0835b945591e7e6ed2ec1879dbcacc7e75b0d2b2d94a8a973a03",
    ],
  );
  assert.equal(M362_OPEN_PR_SEALS.length, 4);
  const libSrc = readFileSync(path.join(ROOT, LIB_FILE), "utf8");
  const allowedImports = [
    "./m348-agent-workload-intake",
    "./m349-constraint-discovery-probe",
    "./m350-constraint-graph-classifier",
    "./m351-workload-verification-oracle",
    "./m352-intake-discovery-gate",
    "./m353-strategy-space-synthesizer",
    "./m354-vs-strategy-ranker",
    "./m355-cpu-live-strategy-runner",
    "./m356-strategy-memory-transfer",
    "./m357-strategy-falsification-audit",
  ];
  for (const m of libSrc.matchAll(/from\s+"([^"]+)"/g)) {
    const spec = m[1];
    if (spec.startsWith("node:")) continue;
    assert.ok(allowedImports.includes(spec), "WL362_6: import not on origin/main allowlist: " + spec);
    const rel = "src/lib/agent-workload-loop/" + spec.slice(2) + ".ts";
    execSync("git cat-file -e origin/main:" + rel, { cwd: ROOT });
  }
  for (const m of routeSrc.matchAll(/from\s+"([^"]+)"/g)) {
    assert.ok(["next/server", "@/lib/agent-workload-loop/m362-workload-loop-studio-api"].includes(m[1]), "WL362_6: route import " + m[1]);
  }
  checks.WL362_6 = "PASS";
  console.log("WL362_6 PASS: 10/10 live upstream manifests (M348-M357) match published seals; M358-M361 referenced by published manifest SHA-256 only; imports only modules on origin/main");

  // WL362_7: adversarial query probes -> HTTP 400
  const badQueries = [
    "?profile=bogus",
    "?channel=bogus",
    "?foo=bar",
    "?profile=all&extra=1",
    "?profile=compute_heavy_reduction&profile=memory_stride_kernel",
    "?channel=agent_api&channel=agent_api",
    "?profile=",
    "?channel=",
    "?profile=ALL",
    "?channel=Agent_Api",
    "?profile=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
    "?channel=%27%20OR%201%3D1--",
    "?profile=..%2F..%2Fetc%2Fpasswd",
    "?channel=%00",
    "?profile=" + "a".repeat(200),
    "?__proto__=x",
    "?constructor=x",
    "?Profile=all",
    "?profile=compute_heavy_reduction%20",
    "?channel=all&callback=alert(1)",
    "?profile=%7B%22a%22%3A1%7D",
    "?substrate=GPU",
  ];
  let badRejected = 0;
  for (const q of badQueries) {
    const r = await get(q);
    assert.equal(r.status, 400, "WL362_7: HTTP 400 for " + q);
    assert.equal(r.headers.get("cache-control"), NO_STORE, "WL362_7: no-store for " + q);
    const body = (await r.json()) as Json;
    assert.equal(body.ok, false);
    assert.equal(body.errorCode, "INVALID_QUERY_PARAMETER", "WL362_7: errorCode for " + q);
    assert.ok(arr(body.rejectionCodes).length > 0);
    badRejected++;
  }
  assert.ok(badRejected >= 20);
  const parsedUnknown = parseAgentWorkloadLoopQuery(new URLSearchParams("zzz=1"));
  assert.equal(parsedUnknown.ok, false);
  checks.WL362_7 = "PASS";
  console.log("WL362_7 PASS: " + badRejected + "/" + badQueries.length + " invalid/adversarial query probes -> HTTP 400 INVALID_QUERY_PARAMETER with Cache-Control: no-store");

  // WL362_8: adversarial payload probes -> fail-closed rejection
  const base = clone(d) as unknown as Json;
  const mutations: { label: string; mutate: (p: Json) => void; reseal: boolean }[] = [
    { label: "honesty canOverrideCpuGate true", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).canOverrideCpuGate = true; } },
    { label: "honesty gpuTpuStatus AVAILABLE", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).gpuTpuStatus = "AVAILABLE"; } },
    { label: "honesty substrate GPU_LIVE", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).liveExecutionSubstrate = "GPU_LIVE"; } },
    { label: "honesty virtualSilicon CPU_LIVE", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).virtualSiliconStatus = "CPU_LIVE"; } },
    { label: "honesty acquisition UNLOCKED", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).acquisitionGateStatus = "UNLOCKED"; } },
    { label: "honesty savings MEASURED", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).customerSavingsStatus = "MEASURED"; } },
    { label: "honesty physical chip ESTABLISHED", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).physicalChipStatus = "ESTABLISHED"; } },
    { label: "honesty 4D-SCP LIVE", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).scp4dStatus = "LIVE"; } },
    { label: "honesty board ready", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).physicalBoardStatus = "ready"; } },
    { label: "autoMergeAllowed true", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).autoMergeAllowed = true; } },
    { label: "autoBillingAllowed true", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).autoBillingAllowed = true; } },
    { label: "fabricated customer runs", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).realCustomerRunCount = 3; } },
    { label: "fabricated paid conversions", reseal: true, mutate: (p) => { rec(p.honestyBoundaries).paidConversionCount = 1; } },
    { label: "VS ranking canOverrideCpuGate true", reseal: true, mutate: (p) => { rec(arr(rec(p.strategyAndCounterfactual).virtualSiliconCounterfactualRankings)[0]).canOverrideCpuGate = true; } },
    { label: "VS ranking finalWinnerAuthorized true", reseal: true, mutate: (p) => { rec(arr(rec(p.strategyAndCounterfactual).virtualSiliconCounterfactualRankings)[0]).finalWinnerAuthorized = true; } },
    { label: "VS ranking evidenceOnly false", reseal: true, mutate: (p) => { rec(arr(rec(p.strategyAndCounterfactual).virtualSiliconCounterfactualRankings)[0]).evidenceOnly = false; } },
    { label: "VS ranking badge CPU_LIVE", reseal: true, mutate: (p) => { rec(arr(rec(p.strategyAndCounterfactual).virtualSiliconCounterfactualRankings)[0]).badge = "CPU_LIVE"; } },
    { label: "CPU winner substrate TPU", reseal: true, mutate: (p) => { rec(arr(rec(p.strategyAndCounterfactual).verifiedCpuLiveWinners)[0]).substrate = "TPU"; } },
    { label: "falsification cpuLiveAlwaysGoverns false", reseal: true, mutate: (p) => { rec(rec(p.strategyAndCounterfactual).falsificationRegretAudit).cpuLiveAlwaysGoverns = false; } },
    { label: "frontier ceiling assumed", reseal: true, mutate: (p) => { rec(rec(p.recursiveImprovementAndGrowth).recursiveFrontier).noExternalCeilingAssumed = false; } },
    { label: "bridge paid conversion authorized", reseal: true, mutate: (p) => { rec(arr(rec(rec(p.recursiveImprovementAndGrowth).commercialConversionBridge).channels)[0]).paidConversionAuthorized = true; } },
    { label: "bridge auto billing", reseal: true, mutate: (p) => { rec(rec(p.recursiveImprovementAndGrowth).commercialConversionBridge).autoBillingAllowed = true; } },
    { label: "conservation residual nonzero", reseal: true, mutate: (p) => { rec(arr(rec(p.intakeAndDiscovery).fiveTermValueCostShares)[0]).conservationResidual = 1; } },
    { label: "dossier digest forged", reseal: true, mutate: (p) => { rec(arr(rec(p.intakeAndDiscovery).signedDiscoveryDossiers)[0]).discoveryDossierSha256 = "0".repeat(64); } },
    { label: "upstream manifest forged", reseal: true, mutate: (p) => { rec(p.upstreamManifests).m355CpuLiveStrategyRunnerManifestSha256 = "f".repeat(64); } },
    { label: "open PR seal forged", reseal: true, mutate: (p) => { rec(arr(p.openPullRequestSeals)[0]).publishedManifestSha256 = "a".repeat(64); } },
    { label: "query echo swapped without reseal", reseal: false, mutate: (p) => { rec(p.query).profile = "memory_stride_kernel"; } },
    { label: "response digest tampered", reseal: false, mutate: (p) => { p.responseDigestSha256 = "b".repeat(64); } },
    { label: "manifest digest tampered", reseal: false, mutate: (p) => { p.m362WorkloadLoopStudioApiManifestSha256 = "c".repeat(64); } },
    { label: "section removed", reseal: true, mutate: (p) => { delete p.honestyBoundaries; } },
    { label: "readOnly false", reseal: true, mutate: (p) => { p.readOnly = false; } },
    { label: "contract swapped", reseal: true, mutate: (p) => { p.contract = "aethel.other/1"; } },
  ];
  let payloadRejected = 0;
  for (const m of mutations) {
    let p = clone(base);
    m.mutate(p);
    if (m.reseal) p = reseal(p);
    const v = await verifyAgentWorkloadLoopStudioPayload(p);
    assert.equal(v.accepted, false, "WL362_8: payload probe must be rejected: " + m.label);
    assert.ok(v.rejectionCodes.length > 0);
    payloadRejected++;
  }
  for (const bad of [null, 42, "payload", []]) {
    const v = await verifyAgentWorkloadLoopStudioPayload(bad);
    assert.equal(v.accepted, false);
    payloadRejected++;
  }
  assert.equal((await verifyAgentWorkloadLoopStudioPayload(clone(base))).accepted, true, "WL362_8: untampered payload still accepted");
  assert.ok(badRejected + payloadRejected >= 24);
  checks.WL362_8 = "PASS";
  console.log("WL362_8 PASS: " + payloadRejected + "/" + (mutations.length + 4) + " tampered payload probes rejected fail-closed (resealed tampering caught by live recomputation and honesty scan); total adversarial probes rejected " + (badRejected + payloadRejected));

  // WL362_9: hygiene, scope, sealed scripts
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("r" + "oe\\b|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "WL362_9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL362_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "WL362_9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "WL362_9: unexpected change " + p);
    assert.equal(changed.size, 3, "WL362_9: exactly 3 new files");
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "WL362_9: " + f + " blob unchanged");
  }
  checks.WL362_9 = "PASS";
  console.log(
    "WL362_9 PASS: banned-term, escape-type and protected-path scans clean; ci.yml and sealed ACV scripts byte-identical to origin/main; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 3 new M362 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL362_10: determinism and manifest
  const m1 = await buildM362WorkloadLoopStudioApiManifest();
  const m2 = await buildM362WorkloadLoopStudioApiManifest();
  assert.equal(m1.m362WorkloadLoopStudioApiManifestSha256, m2.m362WorkloadLoopStudioApiManifestSha256);
  assert.match(m1.m362WorkloadLoopStudioApiManifestSha256, /^[0-9a-f]{64}$/);
  assert.equal(m1.combinationCount, 25);
  assert.equal(allValidQueries().length, 25);
  const { m362WorkloadLoopStudioApiManifestSha256, ...mbody } = m1;
  assert.equal(sha256Hex(canonicalJson(mbody)), m362WorkloadLoopStudioApiManifestSha256, "WL362_10: manifest self-seal");
  const again = await buildAgentWorkloadLoopStudioResponse({ profile: "all", channel: "all" });
  assert.equal(JSON.stringify(again), JSON.stringify(d), "WL362_10: byte-identical default payloads");
  assert.equal(m1.defaultResponseDigestSha256, d.responseDigestSha256);
  for (const c of m1.combinationDigests) {
    const match = combos.find((p) => p.query.profile === c.profile && p.query.channel === c.channel);
    assert.ok(match);
    assert.equal(match.responseDigestSha256, c.responseDigestSha256);
  }
  checks.WL362_10 = "PASS";
  console.log("WL362_10 PASS: deterministic across 25 combinations; default responseDigestSha256=" + d.responseDigestSha256);
  summary.adversarialQueryProbesRejected = badRejected;
  summary.adversarialPayloadProbesRejected = payloadRejected;
  summary.adversarialProbesRejectedTotal = badRejected + payloadRejected;
  summary.defaultResponseDigestSha256 = d.responseDigestSha256;
  summary.m362WorkloadLoopStudioApiManifestSha256 = m1.m362WorkloadLoopStudioApiManifestSha256;
  summary.result = "WL362_1-WL362_10 10/10 PASS";
  console.log("m362WorkloadLoopStudioApiManifestSha256: " + m1.m362WorkloadLoopStudioApiManifestSha256);
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("RESULT: WL362_1-WL362_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
