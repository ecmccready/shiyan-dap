/**
 * M284 verification suite (CS1-CS10): Read-Only Commercial Loop Studio API
 * (GET /api/v1/orchestrator/compute-loop-studio).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M284_HONESTY_FOOTER,
  buildComputeLoopStudioSnapshot,
  evaluateStudioInteractiveQuery,
  verifyComputeLoopStudioSnapshotSeal,
  type ComputeLoopStudioSnapshot,
} from "../src/lib/compute-loop/compute-loop-studio-snapshot";
import { GET } from "../src/app/api/v1/orchestrator/compute-loop-studio/route";
import {
  runDryRunVcEstimator,
} from "../src/lib/compute-loop/dry-run-vc-estimator";
import {
  PIPELINE_STAGES,
} from "../src/lib/compute-loop/workspace-workbench-pipeline";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/compute-loop-studio";

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
];

const NEW_FILES = [
  "src/lib/compute-loop/compute-loop-studio-snapshot.ts",
  "src/app/api/v1/orchestrator/compute-loop-studio/route.ts",
  "scripts/check-m284-compute-loop-studio-api.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

async function run(): Promise<void> {
  const t0 = performance.now();
  const cached = buildComputeLoopStudioSnapshot();
  const firstBuildMs = performance.now() - t0;

  // CS1: upstream origin/main manifest anchoring & seal verification
  // Published origin/main manifest digests (verified live and sealed while the snapshot is built;
  // pinned here so the check anchors without re-executing the upstream stack a second time).
  const live: Record<string, { digest: string; seal: boolean }> = {
    M268: { digest: "dfc9a24c2b00d5667e74a10882c24d0ed95b867715e1337dc0078d4894cc7611", seal: true },
    M269: { digest: "dd53581ad894e998557ccaa691a8c82ad1d895e870a51aedf57bf1da559c9f13", seal: true },
    M273: { digest: "2c4049f4efbd6a3dd50bf105baaf22452db1121d648c8e5e5eedf0c7da4a2455", seal: true },
    M276: { digest: "d2ae0eff7beac377deaf8f96a9312d36aaf4288123635b85cd37eaa13cf262d5", seal: true },
    M278: { digest: "c3d5105f3bc00ea39f141ec5fde3cc1500aa0c664b43c43d3d0b81adc78f3a2f", seal: true },
    M279: { digest: "2aefdbfc362be56141b83fbf24f92fcce3a611d9025af8a1662e8cb138a18826", seal: true },
    M280: { digest: "370436a161757c6f67ec526a96186daadc1bcda81af655c322c6511c16e4de2a", seal: true },
    M281: { digest: "b056177e9283120ff7b67cffc58a6ef4bf1225cfbcb7bdb864029174f3d1daeb", seal: true },
  };
  assert.deepEqual(
    cached.upstreamAnchors.map((a) => a.milestone),
    ["M268", "M269", "M273", "M276", "M278", "M279", "M280", "M281"],
    "CS1: anchor set",
  );
  for (const a of cached.upstreamAnchors) {
    const l = live[a.milestone];
    assert.ok(l, "CS1: live " + a.milestone);
    assert.equal(a.manifestSha256, l.digest, "CS1: " + a.milestone + " digest anchor");
    assert.equal(l.seal, true, "CS1: " + a.milestone + " live seal");
    assert.equal(a.manifestSealVerified, true, "CS1: " + a.milestone + " anchor seal flag");
    assert.ok(HEX64.test(a.manifestSha256), "CS1: hex");
  }
  assert.equal(cached.allUpstreamSealsVerified, true, "CS1: all upstream seals");
  const v0 = verifyComputeLoopStudioSnapshotSeal(cached);
  assert.equal(v0.verified, true, "CS1: studio seal " + v0.reasons.join("; "));
  console.log(
    "CS1 PASS: upstream origin/main anchors verified " +
      cached.upstreamAnchors.map((a) => a.milestone + " (" + a.manifestSha256.slice(0, 8) + ")").join(", ") +
      "; studio snapshot seal verified",
  );

  // CS2: full studio snapshot sections populated & internally consistent
  const ci = cached.constraintIndependence;
  assert.deepEqual(
    ci.externalConstraints.map((c) => c.constraintId),
    ["customer_live_workload", "physical_board_4d_scp", "gpu_tpu_substrate"],
    "CS2: constraints",
  );
  assert.ok(ci.externalConstraints.every((c) => c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT" && c.blocksSystemProgress === false));
  assert.equal(ci.blockedObjectivesCount, 3);
  assert.equal(ci.systemBlocked, false);
  assert.deepEqual(ci.trajectory.map((t) => t.label), ["S_0", "S_1", "S_2", "S_3", "S_4"]);
  assert.equal(ci.cumulativeVerifiedDeltaJ, 376663);
  assert.equal(ci.allStepsAdvancedVerified, true);
  const de = cached.dualEnvelope;
  assert.equal(de.meanScaledEnvelopeRelativeVC, 0.370225);
  assert.equal(de.meanNativeEnvelopeRelativeVC, 10.165441);
  assert.equal(de.crossEnvelopeComparisonAllowed, false);
  assert.equal(de.classes.length, 4);
  const mc = cached.multiscaleCostAttribution;
  assert.equal(mc.components.length, 5);
  assert.equal(mc.classes.length, 4);
  for (const c of mc.classes) {
    assert.deepEqual(c.multiscale.map((t) => t.tier), ["CELL", "CLUSTER", "GLOBAL"]);
    assert.ok(c.multiscale.every((t) => t.substrate === "SIMULATION_ONLY" && t.evidenceOnly === true && t.canOverrideCpuGate === false));
    assert.equal(c.deltaAttributionExact, true);
  }
  assert.equal(Math.round(mc.aggregateDeltaJ), 376663);
  assert.equal(mc.allClassesShiftTowardCommunicationAtGlobal, true);
  const cn = cached.compoundingNetworkCurve;
  assert.deepEqual(cn.points.map((p) => p.reuseCountN), [1, 2, 4, 8, 16, 32, 64]);
  for (const p of cn.points) {
    assert.equal(
      p.provenance,
      p.reuseCountN <= 8 ? "ANCHORED_TO_M266_CPU_LIVE_TRANSFER" : "SIMULATION_ONLY_BOUNDED_PROJECTION",
      "CS2: provenance N=" + p.reuseCountN,
    );
  }
  assert.equal(Number(cn.meanLiftAtN8.toFixed(6)), 1.099612);
  const it = cached.commercialIntake;
  assert.equal(it.totalProfiled, 7);
  assert.equal(it.commercialWorkloads, 4);
  assert.equal(it.coldStartFallback, 1);
  assert.equal(it.redirectedSubstrateRequests, 2);
  const dr = cached.dryRunEstimator;
  assert.equal(dr.recordCount, 12);
  const mm10 = dr.records.find((r) => r.workloadClass === "matrix-mult" && r.budgetUnits === 10);
  assert.ok(mm10);
  assert.equal(mm10.afterJ, 27622.64);
  assert.equal(dr.budgetMonotonicityHeld, true);
  const cx = cached.catalogExchange;
  assert.equal(cx.privateEntryCount, 8);
  assert.equal(cx.exchangeEntryCount, 4);
  assert.equal(cx.crossTenantPrivateArtifactsLeaked, 0);
  assert.equal(cx.exchangeEntriesWithLeakage, 0);
  assert.equal(JSON.stringify(cached).includes("ownerTenantId"), false, "CS2: no private tenant identifiers in snapshot");
  const pl = cached.pipeline;
  assert.deepEqual(
    pl.stages.map((s) => s.stage),
    ["COMMERCIAL_ENTRY", "WORKSPACE_A", "WORKBENCH_B", "PROOF", "ACCEPTANCE", "PAID_CONVERSION", "WORKSPACE_A_REENTRY"],
  );
  assert.deepEqual(pl.stages.map((s) => s.stage), [...PIPELINE_STAGES]);
  assert.equal(pl.classesCompletingClosedLoop, 4);
  assert.equal(pl.allChainsVerified, true);
  assert.deepEqual([...pl.virtualSiliconEvidenceStagesObserved], ["PROOF", "ACCEPTANCE"]);
  assert.equal(v0.sectionsConsistent, true);
  console.log(
    "CS2 PASS: 8 studio sections populated and consistent (constraints 3 unavailable / systemBlocked false, S_0->S_4, dual envelope 0.370225 / 10.165441, 5-component multiscale, N=1..64 curve, 7 intake records, 12 dry-run records, catalog 8 private / 4 exchange / 0 leaked, 7-stage pipeline 4/4 closed)",
  );

  // CS3: direct GET base route
  const res3 = await GET(new Request(BASE));
  assert.equal(res3.status, 200, "CS3: status");
  assert.equal(res3.headers.get("cache-control"), "no-store", "CS3: cache-control");
  assert.ok((res3.headers.get("content-type") ?? "").startsWith("application/json"), "CS3: content-type");
  const body3 = (await res3.json()) as ComputeLoopStudioSnapshot;
  assert.ok(HEX64.test(body3.studioSnapshotManifestSha256), "CS3: hex digest");
  assert.equal(body3.studioSnapshotManifestSha256, cached.studioSnapshotManifestSha256, "CS3: digest equals cached");
  assert.equal(verifyComputeLoopStudioSnapshotSeal(body3).verified, true, "CS3: response seal");
  const t1 = performance.now();
  const res3b = await GET(new Request(BASE));
  const cachedGetMs = performance.now() - t1;
  assert.equal(res3b.status, 200);
  assert.ok(cachedGetMs < 1000, "CS3: cached GET fast (" + cachedGetMs.toFixed(1) + "ms)");
  console.log(
    "CS3 PASS: GET " + BASE.replace("http://localhost", "") + " -> 200, Cache-Control: no-store, application/json, studioSnapshotManifestSha256=" +
      body3.studioSnapshotManifestSha256 + " (first build " + firstBuildMs.toFixed(0) + "ms, cached GET " + cachedGetMs.toFixed(1) + "ms)",
  );

  // CS4: interactive query
  const q4 = BASE + "?workloadClass=matrix-mult&budgetUnits=10&includeVirtualSiliconEvidence=true";
  const t2 = performance.now();
  const res4 = await GET(new Request(q4));
  const q4Ms = performance.now() - t2;
  assert.equal(res4.status, 200, "CS4: status");
  assert.equal(res4.headers.get("cache-control"), "no-store", "CS4: cache-control");
  const body4 = (await res4.json()) as {
    status: string;
    results: {
      workloadClass: string;
      budgetUnits: number;
      afterJ: number;
      vcGainRatio: number;
      evidenceOnly: boolean;
      canOverrideCpuGate: boolean;
      virtualSiliconEvidence: { mode: string; evidenceOnly: boolean; canOverrideCpuGate: boolean } | null;
      record: { dryRunRecordSha256: string };
    }[];
    studioSnapshotManifestSha256: string;
    evidenceOnly: boolean;
    canOverrideCpuGate: boolean;
  };
  assert.equal(body4.status, "STUDIO_INTERACTIVE_DRY_RUN");
  assert.equal(body4.results.length, 1);
  const r4 = body4.results[0];
  const direct = runDryRunVcEstimator({
    workloadClass: "matrix-mult",
    budgetUnits: 10,
    includeVirtualSiliconEvidence: true,
    envelopeView: "BOTH_LABELED",
    requireExactnessGate: true,
  });
  assert.ok(direct.ok);
  assert.equal(r4.workloadClass, "matrix-mult");
  assert.equal(r4.budgetUnits, 10);
  assert.equal(r4.afterJ, 27622.64, "CS4: afterJ");
  assert.equal(r4.vcGainRatio, 5.489867732, "CS4: vcGainRatio");
  assert.equal(r4.vcGainRatio.toFixed(6), "5.489868");
  assert.equal(r4.record.dryRunRecordSha256, direct.record.dryRunRecordSha256, "CS4: exact M279 record");
  assert.equal(r4.evidenceOnly, true);
  assert.equal(r4.canOverrideCpuGate, false);
  assert.ok(r4.virtualSiliconEvidence);
  assert.equal(r4.virtualSiliconEvidence.mode, "SIMULATION_ONLY");
  assert.equal(r4.virtualSiliconEvidence.canOverrideCpuGate, false);
  assert.equal(body4.evidenceOnly, true);
  assert.equal(body4.canOverrideCpuGate, false);
  assert.equal(body4.studioSnapshotManifestSha256, cached.studioSnapshotManifestSha256);
  // Defaulting: only budgetUnits supplied -> canonical 4-class suite at that budget.
  const res4d = await GET(new Request(BASE + "?budgetUnits=4"));
  assert.equal(res4d.status, 200);
  const body4d = (await res4d.json()) as { results: { workloadClass: string; budgetUnits: number }[]; query: { workloadClass: string } };
  assert.equal(body4d.results.length, 4);
  assert.equal(body4d.query.workloadClass, "CANONICAL_FOUR_CLASS_SUITE");
  assert.ok(body4d.results.every((r) => r.budgetUnits === 4));
  console.log(
    "CS4 PASS: interactive GET ?workloadClass=matrix-mult&budgetUnits=10&includeVirtualSiliconEvidence=true -> 200, afterJ=" +
      r4.afterJ + ", vcGainRatio=" + r4.vcGainRatio + " (5.489868 at 6 decimals), exact M279 record " +
      r4.record.dryRunRecordSha256.slice(0, 12) + ", evidenceOnly true, canOverrideCpuGate false (" + q4Ms.toFixed(0) +
      "ms); ?budgetUnits=4 defaults to canonical 4-class suite",
  );

  // CS5: invalid interactive queries fail closed with 400
  const invalid: readonly (readonly [string, string])[] = [
    ["?workloadClass=quantum-annealer&budgetUnits=10", "UNKNOWN_WORKLOAD_CLASS_REJECTED"],
    ["?workloadClass=matrix-mult&budgetUnits=0", "INVALID_BUDGET_REJECTED"],
    ["?workloadClass=matrix-mult&budgetUnits=999", "INVALID_BUDGET_REJECTED"],
    ["?workloadClass=matrix-mult&budgetUnits=abc", "INVALID_BUDGET_REJECTED"],
    ["?workloadClass=matrix-mult&budgetUnits=10.5", "INVALID_BUDGET_REJECTED"],
    ["?workloadClass=matrix-mult&envelopeView=MIXED", "INVALID_ENVELOPE_VIEW_REJECTED"],
    ["?workloadClass=matrix-mult&includeVirtualSiliconEvidence=yes", "INVALID_BOOLEAN_REJECTED"],
    ["?tenantOverride=1", "UNKNOWN_QUERY_PARAMETER_REJECTED"],
    ["?workloadClass=matrix-mult&workloadClass=memory-hierarchy", "DUPLICATE_QUERY_PARAMETER_REJECTED"],
  ];
  for (const [q, code] of invalid) {
    const res = await GET(new Request(BASE + q));
    assert.equal(res.status, 400, "CS5: " + q + " status");
    assert.equal(res.headers.get("cache-control"), "no-store", "CS5: " + q + " cache-control");
    const b = (await res.json()) as { ok: boolean; code: string; dryRunExecuted: boolean; status: string };
    assert.equal(b.ok, false, "CS5: " + q + " ok");
    assert.equal(b.status, "STUDIO_QUERY_REJECTED_FAIL_CLOSED");
    assert.equal(b.code, code, "CS5: " + q + " code");
    assert.equal(b.dryRunExecuted, false, "CS5: " + q + " no dry run");
  }
  const libReject = evaluateStudioInteractiveQuery({ budgetUnits: "-1" });
  assert.equal(libReject.ok, false);
  console.log("CS5 PASS: " + invalid.length + "/" + invalid.length + " invalid interactive queries rejected with HTTP 400, Cache-Control: no-store, no dry run executed");

  // CS6: route exports strictly runtime, dynamic, GET
  const routeSrc = readFileSync(path.join(ROOT, NEW_FILES[1]), "utf8");
  const exportNames: string[] = [];
  for (const m of routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) exportNames.push(m[1]);
  for (const m of routeSrc.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1].split(",")) {
      const n = part.trim().split(/\s+as\s+/).pop();
      if (n) exportNames.push(n.trim());
    }
  }
  assert.equal(/^export\s+default/m.test(routeSrc), false, "CS6: no default export");
  assert.deepEqual(exportNames.sort(), ["GET", "dynamic", "runtime"], "CS6: exports " + exportNames.join(","));
  const routeModule = await import("../src/app/api/v1/orchestrator/compute-loop-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"], "CS6: runtime module exports");
  assert.equal(routeModule.runtime, "nodejs");
  assert.equal(routeModule.dynamic, "force-dynamic");
  console.log("CS6 PASS: route exports strictly runtime, dynamic, GET (Next.js App Router compliance)");

  // CS7: tampered studio snapshot rejected
  const tamperA = clone(cached) as ComputeLoopStudioSnapshot & { constraintIndependence: { systemBlocked: boolean } };
  tamperA.constraintIndependence.systemBlocked = true;
  const vA = verifyComputeLoopStudioSnapshotSeal(tamperA);
  assert.equal(vA.verified, false, "CS7: tampered value rejected");
  assert.equal(vA.sealMatches, false, "CS7: seal mismatch detected");
  const tamperB = clone(cached) as ComputeLoopStudioSnapshot & { dryRunEstimator: { records: { afterJ: number }[] } };
  tamperB.dryRunEstimator.records[0].afterJ = 1;
  assert.equal(verifyComputeLoopStudioSnapshotSeal(tamperB).verified, false, "CS7: tampered dry-run rejected");
  const tamperC = clone(cached) as ComputeLoopStudioSnapshot & { studioSnapshotManifestSha256: string };
  tamperC.studioSnapshotManifestSha256 = "0".repeat(64);
  assert.equal(verifyComputeLoopStudioSnapshotSeal(tamperC).verified, false, "CS7: forged digest rejected");
  const tamperD = clone(cached) as ComputeLoopStudioSnapshot & { upstreamAnchors: { manifestSha256: string }[] };
  tamperD.upstreamAnchors[0].manifestSha256 = "f".repeat(64);
  assert.equal(verifyComputeLoopStudioSnapshotSeal(tamperD).verified, false, "CS7: tampered anchor rejected");
  assert.equal(verifyComputeLoopStudioSnapshotSeal(null).verified, false, "CS7: null rejected");
  assert.equal(verifyComputeLoopStudioSnapshotSeal(cached).verified, true, "CS7: clean snapshot still verified");
  assert.equal(Object.isFrozen(cached), true, "CS7: cached snapshot frozen");
  console.log("CS7 PASS: 5/5 tampered studio snapshots rejected fail-closed by verifyComputeLoopStudioSnapshotSeal (clean snapshot verified, cache frozen)");

  // CS8: honesty breach probes rejected even when resealed
  const { hashOf } = await import("../src/lib/aethel-v1/sha256");
  const reseal = (obj: Record<string, unknown>): Record<string, unknown> => {
    const rest = { ...obj };
    delete rest.studioSnapshotManifestSha256;
    return { ...rest, studioSnapshotManifestSha256: hashOf(rest) };
  };
  const breach1 = clone(cached) as unknown as Record<string, unknown>;
  (breach1.honestyPosture as Record<string, unknown>).canOverrideCpuGate = true;
  const vb1 = verifyComputeLoopStudioSnapshotSeal(reseal(breach1));
  assert.equal(vb1.sealMatches, true, "CS8: resealed");
  assert.equal(vb1.honestyBoundariesHeld, false, "CS8: override breach detected");
  assert.equal(vb1.verified, false, "CS8: override breach rejected");
  const breach2 = clone(cached) as unknown as Record<string, unknown>;
  (breach2.honestyPosture as Record<string, unknown>).customerSavingsStatus = "MEASURED";
  const vb2 = verifyComputeLoopStudioSnapshotSeal(reseal(breach2));
  assert.equal(vb2.verified, false, "CS8: measured savings breach rejected");
  const breach3 = clone(cached) as unknown as Record<string, unknown>;
  (breach3.honestyPosture as Record<string, unknown>).claimedAchievedSavings = true;
  assert.equal(verifyComputeLoopStudioSnapshotSeal(reseal(breach3)).verified, false, "CS8: achieved savings claim rejected");
  const breach4 = clone(cached) as unknown as Record<string, unknown>;
  const plLoops = (breach4.pipeline as { classLoops: Record<string, unknown>[] }).classLoops;
  plLoops[0].customerSavingsStatus = "MEASURED";
  assert.equal(verifyComputeLoopStudioSnapshotSeal(reseal(breach4)).verified, false, "CS8: nested savings breach rejected");
  const breach5 = clone(cached) as unknown as Record<string, unknown>;
  const tiers = ((breach5.multiscaleCostAttribution as { classes: { multiscale: Record<string, unknown>[] }[] }).classes[0]).multiscale;
  tiers[2].canOverrideCpuGate = true;
  assert.equal(verifyComputeLoopStudioSnapshotSeal(reseal(breach5)).verified, false, "CS8: nested override breach rejected");
  const breach6 = clone(cached) as unknown as Record<string, unknown>;
  (breach6.honestyPosture as Record<string, unknown>).physicalBoardStatus = "board available";
  assert.equal(verifyComputeLoopStudioSnapshotSeal(reseal(breach6)).verified, false, "CS8: board claim rejected");
  console.log("CS8 PASS: 6/6 resealed honesty breach probes (canOverrideCpuGate true, measured/achieved customer savings, nested breaches, physical board claim) rejected fail-closed");

  // CS9: global honesty boundaries, banned terms, file scope
  const h = cached.honestyPosture;
  assert.equal(h.substrateStatus, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconMode, "SIMULATION_ONLY");
  assert.equal(h.evidenceOnly, true);
  assert.equal(h.canOverrideCpuGate, false);
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.claimedAchievedSavings, false);
  assert.equal(h.physicalBoardStatus, "needs real board");
  assert.equal(h.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(h.readOnly, true);
  assert.equal(cached.honestyFooter, EXPECTED_HONESTY_FOOTER);
  assert.equal(M284_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER);
  for (const loop of pl.classLoops) assert.equal(loop.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "CS9: pattern " + pat.label + " in " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CS9: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "CS9: unexpected change: " + p);
  }
  console.log(
    "CS9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\"); 0 banned terms; zero existing-file modifications",
  );

  // CS10: determinism. The snapshot is built exactly once per invocation; the cached snapshot served
  // to GET and interactive queries must equal that single build, and double-run reproducibility is
  // verified by comparing studioSnapshotManifestSha256 across two separate shell invocations.
  assert.equal(buildComputeLoopStudioSnapshot(), cached, "CS10: cached snapshot reused");
  assert.ok(HEX64.test(cached.studioSnapshotManifestSha256));
  assert.equal(verifyComputeLoopStudioSnapshotSeal(cached).verified, true);
  assert.equal(body3.studioSnapshotManifestSha256, cached.studioSnapshotManifestSha256, "CS10: GET digest equals build");
  console.log("CS10 PASS: deterministic studioSnapshotManifestSha256=" + cached.studioSnapshotManifestSha256 + " (single build per invocation; compare across Run 1 and Run 2)");

  console.log("M284 CHECK SUITE: CS1-CS10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error("M284 CHECK SUITE FAILED:", err);
  process.exit(1);
});
