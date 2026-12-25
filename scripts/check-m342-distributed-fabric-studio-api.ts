/**
 * M342 verification suite (FS1-FS10): Commercial Distributed Pilot Scoping & Agent-Native
 * Fabric Studio API (GET /api/v1/orchestrator/distributed-fabric-studio).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  M342_ACCEPTANCE_CRITERION,
  M342_CONTRACT,
  M342_MERKLE_ROOT_SHA256,
  M342_SCALE_TIERS,
  M342_STAGES,
  M342_VALUE_EQUATION,
  buildDistributedFabricStudioPayload,
  fiveTermResidual,
  parseFabricStudioQuery,
  verifyDistributedFabricStudioSeal,
  type DistributedFabricStudioPayload,
} from "../src/lib/distributed-fabric/m342-distributed-fabric-studio-api";
import { GET } from "../src/app/api/v1/orchestrator/distributed-fabric-studio/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/distributed-fabric-studio";
const ROUTE_FILE = "src/app/api/v1/orchestrator/distributed-fabric-studio/route.ts";
const LIB_FILE = "src/lib/distributed-fabric/m342-distributed-fabric-studio-api.ts";
const SCRIPT_FILE = "scripts/check-m342-distributed-fabric-studio-api.ts";
const NEW_FILES = [LIB_FILE, ROUTE_FILE, SCRIPT_FILE];
const NO_STORE = "no-store, max-age=0";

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

async function get(q: string): Promise<Response> {
  return GET(new NextRequest(BASE + q));
}

async function getOk(q: string): Promise<DistributedFabricStudioPayload> {
  const r = await get(q);
  assert.equal(r.status, 200, "HTTP 200 for " + (q || "(default)"));
  assert.equal(r.headers.get("cache-control"), NO_STORE, "no-store for " + (q || "(default)"));
  return (await r.json()) as DistributedFabricStudioPayload;
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  // FS1: contract + all valid combinations
  const combos: DistributedFabricStudioPayload[] = [];
  const d = await getOk("");
  assert.equal(d.contract, M342_CONTRACT, "FS1: contract");
  assert.equal(d.stage, "stage_1_compute_silicon", "FS1: default stage");
  assert.equal(d.scaleTier, "CELL", "FS1: default tier");
  assert.equal(d.includeFoundry, true, "FS1: default includeFoundry");
  assert.equal(d.readOnly, true);
  let comboCount = 0;
  for (const stage of M342_STAGES) {
    for (const scaleTier of M342_SCALE_TIERS) {
      for (const f of ["true", "false"]) {
        const p = await getOk("?stage=" + stage + "&scaleTier=" + scaleTier + "&includeFoundry=" + f);
        assert.equal(p.contract, M342_CONTRACT);
        assert.equal(p.stage, stage);
        assert.equal(p.scaleTier, scaleTier);
        assert.equal(p.includeFoundry, f === "true");
        assert.equal(verifyDistributedFabricStudioSeal(p), true, "FS1: seal " + stage + "/" + scaleTier + "/" + f);
        assert.equal(p.scaleTierExecutionStatus, scaleTier === "CELL" ? "CPU_LIVE_SINGLE_HOST" : "SIMULATION_ONLY");
        combos.push(p);
        comboCount++;
      }
    }
  }
  assert.equal(comboCount, 18, "FS1: 18 combinations");
  const manifests = new Set(combos.map((p) => p.m342DistributedFabricStudioApiManifestSha256));
  assert.equal(manifests.size, 18, "FS1: each combination has a distinct manifest");
  console.log("FS1 PASS: contract " + M342_CONTRACT + "; default + all 18 (stage, scaleTier, includeFoundry) combinations HTTP 200 with Cache-Control: " + NO_STORE + "; seals verified");

  // FS2: includeFoundry toggle
  for (const p of combos) {
    if (!p.includeFoundry) {
      assert.equal(p.foundryEvidence, null, "FS2: foundry omitted");
    } else {
      const fe = p.foundryEvidence;
      assert.ok(fe, "FS2: foundry attached");
      assert.equal(fe.provenance, "SIMULATION_ONLY");
      assert.equal(fe.evidenceOnly, true);
      assert.equal(fe.canOverrideCpuGate, false);
      assert.equal(fe.cpuLiveAlwaysGoverns, true);
      assert.equal(fe.scaleTier, p.scaleTier);
      assert.equal(fe.topologyComparison.length, 5, "FS2: 5 topologies");
      assert.deepEqual(fe.allowedPipelineStages, ["Proof", "Acceptance"]);
      for (let i = 1; i < fe.topologyComparison.length; i++) {
        assert.ok(fe.topologyComparison[i].latencyMs >= fe.topologyComparison[i - 1].latencyMs, "FS2: ranked");
      }
    }
    assert.equal(p.liveCpuFabricSummary.acceptanceGate.virtualSiliconCanOverrideCpuGate, false);
  }
  const tierTops = M342_SCALE_TIERS.map((t) => combos.find((p) => p.scaleTier === t && p.includeFoundry)?.foundryEvidence?.lowestSimulatedLatencyTopology);
  console.log("FS2 PASS: includeFoundry=false -> foundryEvidence null; includeFoundry=true -> SIMULATION_ONLY, evidenceOnly=true, canOverrideCpuGate=false, cpuLiveAlwaysGoverns=true; lowest simulated all_reduce latency by tier CELL/CLUSTER/GLOBAL = " + tierTops.join("/"));

  // FS3: invalid / unknown query params
  const bad = [
    "?stage=bogus",
    "?scaleTier=GALAXY",
    "?scaleTier=INVALID",
    "?includeFoundry=maybe",
    "?foo=bar",
    "?stage=",
    "?scaleTier=cell",
    "?includeFoundry=TRUE",
    "?includeFoundry=1",
    "?stage=stage_1_compute_silicon&stage=stage_2_telemetry_governance",
    "?scaleTier=CELL&unknown=1",
    "?includeFoundry=",
  ];
  assert.ok(bad.length >= 10);
  for (const q of bad) {
    const r = await get(q);
    assert.equal(r.status, 400, "FS3: 400 for " + q);
    assert.equal(r.headers.get("cache-control"), NO_STORE, "FS3: no-store for " + q);
    const body = (await r.json()) as { ok: boolean; error: string; rejectionCodes: string[] };
    assert.equal(body.ok, false);
    assert.equal(body.error, "INVALID_QUERY_PARAM");
    assert.ok(body.rejectionCodes.length > 0, "FS3: rejection code for " + q);
    assert.equal(JSON.stringify(body).includes("stack"), false);
  }
  assert.equal(parseFabricStudioQuery(new URLSearchParams("stage=bogus")).ok, false);
  console.log("FS3 PASS: " + bad.length + " invalid/unknown/duplicate query params return HTTP 400 with Cache-Control: " + NO_STORE + " and explicit rejection codes");

  // FS4: conservation + acceptance criterion
  for (const p of combos) {
    const l = p.liveCpuFabricSummary.ledger;
    assert.equal(l.conservationResidual, 0, "FS4: ledger residual");
    assert.equal(fiveTermResidual(l.costBreakdown, l.totalCostUnits), 0, "FS4: recomputed residual");
    assert.equal(l.provenance, "CPU_LIVE");
    for (const e of p.liveCpuFabricSummary.referenceLedgerEntries) assert.equal(e.conservationResidual, 0);
    for (const r of p.liveCpuFabricSummary.partitionedExecution.runs) assert.equal(r.conservationResidual, 0);
    for (const r of p.liveCpuFabricSummary.partitionSweep.rows) assert.equal(r.conservationResidual, 0);
    assert.equal(p.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
    assert.equal(p.acceptanceCriterion, M342_ACCEPTANCE_CRITERION);
    assert.equal(p.commercialPilotScope.acceptanceCriterion, M342_ACCEPTANCE_CRITERION);
    assert.equal(p.valueEquation, M342_VALUE_EQUATION);
  }
  const sweep = d.liveCpuFabricSummary.partitionSweep;
  assert.deepEqual(sweep.partitionCounts, [1, 2, 4, 8]);
  assert.equal(sweep.rows.length, 8);
  assert.equal(sweep.allParityVerified, true);
  assert.equal(d.liveCpuFabricSummary.partitionedExecution.allParityVerified, true);
  assert.equal(sweep.warmPoolOverheadCostUnitsAtMaxPartitions, 0);
  assert.ok(sweep.coldSpawnOverheadCostUnitsAtMaxPartitions > 0);
  console.log(
    "FS4 PASS: 5-term conservation residual = 0 (M328 ledger, M329 runs, M330 sweep); verbatim acceptance criterion present across all stages; sweep warm_pool overhead " +
      sweep.warmPoolOverheadCostUnitsAtMaxPartitions + " vs cold_spawn " + sweep.coldSpawnOverheadCostUnitsAtMaxPartitions + " at P=8",
  );

  // FS5: commercial pipeline invariants
  for (const p of combos) {
    const c = p.commercialPilotScope;
    assert.equal(c.pipelineStageCount, 7);
    assert.equal(c.pipelineStages.length, 7);
    assert.deepEqual(
      c.pipelineStages.map((s) => s.stage),
      ["Commercial Entry", "Workspace A", "Workbench B", "Proof", "Acceptance", "Paid Conversion", "Workspace A Re-entry"],
    );
    assert.deepEqual(c.pipelineStages.filter((s) => s.virtualSiliconEvidenceAllowed).map((s) => s.stage), ["Proof", "Acceptance"]);
    assert.equal(c.frontPageOwner, "compute-silicon");
    assert.equal(c.ownsFrontPage, p.stage === "stage_1_compute_silicon");
    assert.equal(c.realCustomerRunCount, 0);
    assert.equal(c.paidConversionCount, 0);
    assert.equal(c.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(c.achievedSavingsClaimed, false);
    const g = p.liveCpuFabricSummary.acceptanceGate;
    assert.equal(g.realCustomerRunCount, 0);
    assert.equal(g.paidConversionCount, 0);
    assert.equal(g.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(g.status, "BLOCKED_FAIL_CLOSED");
    assert.equal(g.accepted, false);
    assert.equal(g.checkCount, 10);
  }
  const verticals = M342_STAGES.map((s) => combos.find((p) => p.stage === s)?.commercialPilotScope.vertical);
  assert.deepEqual(verticals, ["compute-silicon", "telemetry-governance", "physical-ai-robotics"]);
  console.log("FS5 PASS: 7-stage pipeline, compute-silicon sole front-page owner, Virtual Silicon only on Proof & Acceptance, realCustomerRunCount 0, paidConversionCount 0, UNMEASURED_UNTIL_CUSTOMER_RUN, production gate BLOCKED_FAIL_CLOSED");

  // FS6: route export hygiene
  const routeSrc = readFileSync(path.join(ROOT, ROUTE_FILE), "utf8");
  const exportNames: string[] = [];
  for (const m of routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface)\s+([A-Za-z0-9_$]+)/gm)) exportNames.push(m[1]);
  for (const m of routeSrc.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const part of m[1].split(",")) if (part.trim()) exportNames.push(part.trim());
  assert.deepEqual(exportNames.sort(), ["GET", "dynamic", "runtime"], "FS6: export names");
  assert.equal(/^export\s+default/m.test(routeSrc), false, "FS6: no default export");
  assert.equal(/^export\s*\*/m.test(routeSrc), false, "FS6: no re-export");
  const routeModule = await import("../src/app/api/v1/orchestrator/distributed-fabric-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"]);
  assert.equal(routeModule.runtime, "nodejs");
  assert.equal(routeModule.dynamic, "force-dynamic");
  console.log("FS6 PASS: route exports ONLY runtime (nodejs), dynamic (force-dynamic), GET");

  // FS7: honesty boundaries
  for (const p of combos) {
    const h = p.honestyBoundaries;
    assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
    assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
    assert.equal(h.rdmaStatus, "NOT_AVAILABLE");
    assert.equal(h.hbmStatus, "NOT_AVAILABLE");
    assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
    assert.equal(h.virtualSiliconEvidenceOnly, true);
    assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
    assert.equal(h.scp4dStatus, "STUB_ONLY");
    assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
    assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
    assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    assert.equal(h.physicalBoardStatus, "needs real board");
    const rf = p.recursiveFrontierSummary;
    assert.equal(rf.noExternalCeilingAssumed, true);
    assert.equal(rf.autoMergeAllowed, false);
    assert.equal(rf.merkleRootSha256, M342_MERKLE_ROOT_SHA256);
    assert.deepEqual(rf.progression.map((s) => s.stateId), ["S_0", "S_1", "S_2", "S_3", "S_4", "S_5"]);
    for (let i = 1; i < rf.progression.length; i++) assert.ok(rf.progression[i].structuralSystemValue > rf.progression[i - 1].structuralSystemValue);
  }
  console.log('FS7 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU, RDMA, HBM NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board"); frontier S_0 -> S_5 monotone, merkle root pinned, autoMergeAllowed=false');

  // FS8: hygiene scans and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "FS8: pattern " + pat.label + " in " + rel);
  }
  const libSrc = readFileSync(path.join(ROOT, LIB_FILE), "utf8");
  for (const m of libSrc.matchAll(/from\s+"([^"]+)"/g)) {
    const spec = m[1];
    if (spec.startsWith("node:")) continue;
    assert.ok(
      ["./m328-system-value-ledger", "./m329-cpu-live-partitioned-adapter", "./m330-live-comm-coord-profiler", "./m332-distributed-acceptance-gate", "./m334-collective-congestion-sim", "../product-studio/commercial-pilot-scoping-engine"].includes(spec),
      "FS8: import not on origin/main allowlist: " + spec,
    );
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "FS8: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "FS8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "FS8: unexpected change " + p);
    assert.equal(changed.size, 3, "FS8: exactly 3 new files");
  }
  console.log(
    "FS8 PASS: banned-term, escape-type, protected-path scans clean; imports only origin/main modules; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 3 new M342 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // FS9: sealed ACV scripts untouched
  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "FS9: sealed ACV scripts untouched");
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "FS9: " + f + " blob unchanged");
  }
  console.log("FS9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched versus origin/main");

  // FS10: determinism
  const q = { stage: "stage_1_compute_silicon", scaleTier: "CELL", includeFoundry: true } as const;
  const a1 = await buildDistributedFabricStudioPayload(q);
  const a2 = await buildDistributedFabricStudioPayload(q);
  assert.equal(a1.m342DistributedFabricStudioApiManifestSha256, a2.m342DistributedFabricStudioApiManifestSha256);
  assert.equal(a1.m342DistributedFabricStudioApiManifestSha256, d.m342DistributedFabricStudioApiManifestSha256);
  assert.equal(JSON.stringify(a1), JSON.stringify(a2), "FS10: byte-identical payloads");
  assert.match(a1.m342DistributedFabricStudioApiManifestSha256, /^[0-9a-f]{64}$/);
  assert.equal(verifyDistributedFabricStudioSeal(a1), true);
  console.log("FS10 PASS: deterministic payloadSha256=" + a1.payloadSha256);
  console.log("m342DistributedFabricStudioApiManifestSha256: " + a1.m342DistributedFabricStudioApiManifestSha256);
  console.log("RESULT: FS1-FS10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
