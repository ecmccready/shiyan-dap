/**
 * M305 verification suite (PA1-PA10): Read-Only Product Studio API
 * (GET /api/v1/orchestrator/compute-product-studio).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M282_PUBLISHED_CERTIFICATE_SHA256,
  M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256,
  M305_HONESTY_FOOTER,
  STUDIO_AXES,
  STUDIO_SCALE_TIERS,
  STUDIO_WORKLOAD_CLASSES,
  buildComputeProductStudioApiResponse,
  canonicalSha256,
  parseComputeProductStudioApiQuery,
  verifyComputeProductStudioApiSeal,
  type ComputeProductStudioApiResponse,
} from "../src/lib/product-studio/compute-product-studio-api-snapshot";
import { GET } from "../src/app/api/v1/orchestrator/compute-product-studio/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/compute-product-studio";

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
];

const NEW_FILES = [
  "src/lib/product-studio/compute-product-studio-api-snapshot.ts",
  "src/app/api/v1/orchestrator/compute-product-studio/route.ts",
  "scripts/check-m305-compute-product-studio-api.ts",
];

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function reseal(s: Record<string, unknown>): ComputeProductStudioApiResponse {
  const { productStudioApiManifestSha256: _drop, ...payload } = s;
  void _drop;
  return { ...payload, productStudioApiManifestSha256: canonicalSha256(payload) } as unknown as ComputeProductStudioApiResponse;
}

async function get(q: string): Promise<Response> {
  return GET(new Request(BASE + q));
}

async function run(): Promise<void> {
  // PA1: live upstream digests
  const t0 = performance.now();
  const def = buildComputeProductStudioApiResponse();
  const coldMs = performance.now() - t0;
  const byMs = new Map(def.upstreamAnchors.map((a) => [a.milestone, a]));
  for (const ms of ["M298", "M290", "M293", "M295", "M296"]) {
    const a = byMs.get(ms);
    assert.ok(a, "PA1: anchor " + ms);
    assert.equal(a.digestSource, "LIVE_VERIFIED_ON_ORIGIN_MAIN", "PA1: live " + ms);
    assert.equal(a.sealValid, true, "PA1: seal " + ms);
    assert.notEqual(a.matchesExpected, false, "PA1: expected " + ms);
  }
  assert.equal(byMs.get("M292")?.sha256, M292_PUBLISHED_FAST_AUDIT_CACHE_SHA256, "PA1: M292 published anchor");
  assert.equal(byMs.get("M282")?.sha256, M282_PUBLISHED_CERTIFICATE_SHA256, "PA1: M282 published anchor");
  assert.equal(def.allUpstreamAnchorsVerified, true, "PA1: all anchors verified");
  console.log(
    "PA1 PASS: live M298 (" + byMs.get("M298")?.sha256.slice(0, 8) + ", seal valid), M290 (" +
      byMs.get("M290")?.sha256.slice(0, 8) + "), M293 (" + byMs.get("M293")?.sha256.slice(0, 8) + "), M295 (" +
      byMs.get("M295")?.sha256.slice(0, 8) + "), M296 (" + byMs.get("M296")?.sha256.slice(0, 8) +
      ") loaded and verified; M292 published anchor effa7227 and M282 certificate anchor 41e39d84 carried without invoking the cold builder (cold build " +
      coldMs.toFixed(0) + " ms)",
  );

  // PA2: default GET
  const res2 = await get("");
  assert.equal(res2.status, 200, "PA2: status");
  assert.equal(res2.headers.get("cache-control"), "no-store", "PA2: no-store");
  const body2 = (await res2.json()) as ComputeProductStudioApiResponse;
  assert.equal(body2.milestone, "M305");
  assert.deepEqual(body2.query, { workloadClass: "matrix-mult", scaleTier: "GLOBAL", axis: "memory", includeVirtualSilicon: true });
  const sp = body2.studioPayload;
  for (const key of ["hero", "workloads", "selectedWorkloadClass", "topologySummary", "opportunityFieldByWorkload", "acceptanceProof", "verticalBridge", "honestyFooter"]) {
    assert.ok(key in sp, "PA2: studioPayload." + key);
  }
  assert.equal(sp.workloads.length, 4, "PA2: 4 workloads");
  assert.equal(sp.selectedWorkloadClass, "matrix-mult");
  assert.equal(Object.keys(sp.opportunityFieldByWorkload).length, 4);
  assert.deepEqual(sp.opportunity.axes.map((a) => a.axis), [...STUDIO_AXES], "PA2: shell axes order");
  assert.equal(sp.opportunity.axes.length, 4);
  assert.equal(sp.verticals.length, 4);
  assert.equal(sp.verticals.filter((v) => v.frontPageOwner).length, 1);
  assert.equal(sp.honesty.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(sp.acceptanceProof.acceptanceCriterion, "demonstrate repeatable, independently verified net compute improvement");
  assert.equal(sp.acceptanceProof.proofDrawer.defaultExpanded, false);
  assert.equal(verifyComputeProductStudioApiSeal(body2).verified, true, "PA2: seal");
  assert.equal(body2.productStudioApiManifestSha256, def.productStudioApiManifestSha256, "PA2: GET equals builder");
  console.log("PA2 PASS: default GET HTTP 200, Cache-Control: no-store, valid studioPayload (hero, workloads, selectedWorkloadClass, topologySummary, opportunityFieldByWorkload, acceptanceProof, verticalBridge, honestyFooter plus shell fields workloads/opportunity/topology/honesty/proofDigests/verticals), verified productStudioApiManifestSha256=" + body2.productStudioApiManifestSha256);

  // PA3: 4 classes x 3 tiers
  let combos = 0;
  for (const wc of STUDIO_WORKLOAD_CLASSES) {
    for (const tier of STUDIO_SCALE_TIERS) {
      const res = await get("?workloadClass=" + wc + "&scaleTier=" + tier);
      assert.equal(res.status, 200, "PA3: " + wc + "/" + tier);
      const b = (await res.json()) as ComputeProductStudioApiResponse;
      assert.equal(b.query.workloadClass, wc);
      assert.equal(b.query.scaleTier, tier);
      assert.equal(b.studioPayload.selectedWorkloadClass, wc);
      assert.equal(b.studioPayload.topologySummary.scaleTier, tier);
      assert.equal(b.studioPayload.opportunity.workloadLabel, b.studioPayload.workloads.find((w) => w.workloadClassId === wc)?.title);
      const sum = b.studioPayload.workloads.reduce((acc, w) => acc + w.verifiedReducibleUnits, 0);
      assert.equal(sum, 376663, "PA3: aggregate verified delta " + wc + "/" + tier);
      assert.equal(b.cpuLiveReconciliation.aggregateVerifiedReducibleUnits, 376663);
      assert.equal(b.cpuLiveReconciliation.reconciles, true);
      for (const w of b.studioPayload.workloads) {
        assert.equal(w.baselineSubstrate, "CPU_LIVE");
        assert.equal(w.verifiedSubstrate, "CPU_LIVE");
        assert.ok(w.baselineCostUnits > w.verifiedReducibleUnits);
      }
      assert.equal(verifyComputeProductStudioApiSeal(b).verified, true, "PA3: seal " + wc + "/" + tier);
      combos += 1;
    }
  }
  for (const axis of STUDIO_AXES) {
    const res = await get("?axis=" + axis);
    assert.equal(res.status, 200, "PA3: axis " + axis);
    const b = (await res.json()) as ComputeProductStudioApiResponse;
    assert.equal(b.studioPayload.topologySummary.activeAxis, axis);
  }
  console.log("PA3 PASS: " + combos + "/12 workload class x scale tier combinations HTTP 200 with exact CPU_LIVE benchmark reconciliation (376,663 aggregate verified delta); 4/4 axis selections HTTP 200");

  // PA4: includeVirtualSilicon=false
  for (const wc of STUDIO_WORKLOAD_CLASSES) {
    const on = (await (await get("?workloadClass=" + wc)).json()) as ComputeProductStudioApiResponse;
    const res = await get("?workloadClass=" + wc + "&includeVirtualSilicon=false");
    assert.equal(res.status, 200, "PA4: status " + wc);
    const off = (await res.json()) as ComputeProductStudioApiResponse;
    assert.equal(off.virtualSiliconAttached, false, "PA4: attached false");
    assert.equal(off.studioPayload.virtualSiliconAttached, false);
    assert.equal(off.studioPayload.simulatedEvidenceVisibility, "HIDDEN_BY_QUERY");
    assert.equal(off.studioPayload.topologySummary.simulatedEvidenceVisible, false);
    for (const id of STUDIO_WORKLOAD_CLASSES) {
      assert.equal(off.studioPayload.opportunityFieldByWorkload[id].unverifiedLatentHeadroomVisible, false);
      assert.equal(on.studioPayload.opportunityFieldByWorkload[id].unverifiedLatentHeadroomVisible, true);
    }
    assert.deepEqual(off.cpuLiveReconciliation, on.cpuLiveReconciliation, "PA4: CPU_LIVE reconciliation intact");
    assert.deepEqual(
      off.studioPayload.workloads.map((w) => [w.baselineCostUnits, w.verifiedReducibleUnits]),
      on.studioPayload.workloads.map((w) => [w.baselineCostUnits, w.verifiedReducibleUnits]),
      "PA4: CPU_LIVE anchors intact",
    );
    assert.equal(verifyComputeProductStudioApiSeal(off).verified, true);
  }
  console.log("PA4 PASS: includeVirtualSilicon=false returns HTTP 200 with virtualSiliconAttached: false and simulated headroom/topology evidence flagged hidden; CPU_LIVE benchmark anchors intact for 4/4 classes");

  // PA5: invalid params
  const invalid = [
    "?workloadClass=bogus",
    "?workloadClass=",
    "?workloadClass=MATRIX-MULT",
    "?scaleTier=PLANET",
    "?scaleTier=global",
    "?axis=thermal",
    "?axis=",
    "?includeVirtualSilicon=yes",
    "?includeVirtualSilicon=1",
    "?includeVirtualSilicon=",
    "?unknownKey=1",
    "?axis=memory&axis=compute",
  ];
  for (const q of invalid) {
    const res = await get(q);
    assert.equal(res.status, 400, "PA5: " + q);
    assert.equal(res.headers.get("cache-control"), "no-store", "PA5: no-store " + q);
    const b = (await res.json()) as { ok: boolean; error: string };
    assert.equal(b.ok, false);
    assert.equal(b.error, "INVALID_QUERY_PARAM", "PA5: error code " + q);
  }
  assert.equal(parseComputeProductStudioApiQuery(new URLSearchParams("axis=compute")).ok, true);
  console.log("PA5 PASS: " + invalid.length + "/" + invalid.length + " invalid workloadClass/scaleTier/axis/includeVirtualSilicon (plus unknown and repeated keys) return HTTP 400 INVALID_QUERY_PARAM with Cache-Control: no-store");

  // PA6: warm latency
  const samples: number[] = [];
  const queries = ["", "?workloadClass=memory-hierarchy&scaleTier=CELL", "?includeVirtualSilicon=false", "?axis=compute&scaleTier=CLUSTER"];
  for (let i = 0; i < 40; i += 1) {
    const q = queries[i % queries.length];
    const t = performance.now();
    const res = await get(q);
    await res.json();
    samples.push(performance.now() - t);
    assert.equal(res.status, 200);
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = sorted[sorted.length - 1];
  assert.ok(max < 5, "PA6: max warm latency " + max);
  console.log("PA6 PASS: warm GET latency median " + median.toFixed(3) + " ms, max " + max.toFixed(3) + " ms over 40 requests (< 5 ms)");

  // PA7: route exports
  const routeSrc = readFileSync(path.join(ROOT, NEW_FILES[1]), "utf8");
  const exportNames: string[] = [];
  for (const m of routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) exportNames.push(m[1]);
  for (const m of routeSrc.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const n of m[1].split(",")) if (n.trim()) exportNames.push(n.trim());
  }
  assert.equal(/^export\s+default/m.test(routeSrc), false, "PA7: no default export");
  assert.equal(/^export\s+(async\s+)?function\s*\*/m.test(routeSrc), false, "PA7: no generator export");
  assert.deepEqual(exportNames.sort(), ["GET", "dynamic", "runtime"]);
  const routeModule = await import("../src/app/api/v1/orchestrator/compute-product-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"]);
  assert.equal(routeModule.runtime, "nodejs");
  assert.equal(routeModule.dynamic, "force-dynamic");
  assert.equal(/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE|HEAD|OPTIONS)/.test(routeSrc), false, "PA7: GET only");
  assert.equal(/Cache-Control/.test(routeSrc) && /no-store/.test(routeSrc), true, "PA7: no-store header");
  console.log("PA7 PASS: route file exports strictly limited to runtime (nodejs), dynamic (force-dynamic), GET (static inspection and module keys); Cache-Control: no-store");

  // PA8: honesty
  assert.equal(def.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(def.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(def.evidenceOnly, true);
  assert.equal(def.canOverrideCpuGate, false);
  assert.equal(def.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(def.claimedAchievedSavings, false);
  assert.equal(def.honestyFooter, EXPECTED_HONESTY_FOOTER);
  assert.equal(M305_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER);
  assert.equal(def.studioPayload.honestyFooter, EXPECTED_HONESTY_FOOTER);
  assert.equal(def.studioPayload.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(def.studioPayload.honesty.evidenceOnly, true);
  assert.equal(def.studioPayload.honesty.canOverrideCpuGate, false);
  assert.equal(def.studioPayload.acceptanceProof.paidConversionUnlocked, false);
  assert.equal(def.studioPayload.acceptanceProof.acquisitionGate, "LOCKED (0 of 5)");
  assert.equal(def.studioPayload.acceptanceProof.calibrationGuard.promotionAllowed, false);
  assert.equal(def.studioPayload.verticalBridge.deletedVerticalsCount, 0);
  assert.equal(def.studioPayload.verticalBridge.frontPageOwner, "compute-silicon");
  const text = JSON.stringify(def).toLowerCase();
  for (const phrase of ["guaranteed savings", "savings achieved", "achieved savings", "blackwell"]) {
    assert.equal(text.includes(phrase), false, "PA8: no claim " + phrase);
  }
  console.log("PA8 PASS: honesty boundaries held (CPU_LIVE sole live, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer; acquisition gate LOCKED (0 of 5); 0 verticals deleted)");

  // PA9: determinism and tamper
  const again = buildComputeProductStudioApiResponse();
  assert.equal(again, def, "PA9: memoized identity");
  const fresh = canonicalSha256((({ productStudioApiManifestSha256: _d, ...rest }) => (void _d, rest))(clone(def) as unknown as Record<string, unknown>));
  assert.equal(fresh, def.productStudioApiManifestSha256, "PA9: recomputed seal");
  const tampered = clone(def) as unknown as Record<string, unknown>;
  ((tampered.cpuLiveReconciliation as Record<string, unknown>)).aggregateVerifiedReducibleUnits = 1;
  assert.equal(verifyComputeProductStudioApiSeal(tampered as unknown as ComputeProductStudioApiResponse).verified, false, "PA9: tamper rejected");
  const resealedBreach = clone(def) as unknown as Record<string, unknown>;
  resealedBreach.canOverrideCpuGate = true;
  assert.equal(verifyComputeProductStudioApiSeal(reseal(resealedBreach)).verified, false, "PA9: resealed override breach rejected");
  const resealedSavings = clone(def) as unknown as Record<string, unknown>;
  resealedSavings.customerSavingsStatus = "MEASURED";
  assert.equal(verifyComputeProductStudioApiSeal(reseal(resealedSavings)).verified, false, "PA9: resealed savings breach rejected");
  const perQuery = STUDIO_WORKLOAD_CLASSES.flatMap((wc) =>
    [true, false].map((vs) => wc + ":" + (vs ? "1" : "0") + "=" + buildComputeProductStudioApiResponse({ workloadClass: wc, scaleTier: "GLOBAL", axis: "memory", includeVirtualSilicon: vs }).productStudioApiManifestSha256.slice(0, 12)),
  );
  console.log("PA9 PASS: deterministic productStudioApiManifestSha256=" + def.productStudioApiManifestSha256 + "; tamper and 2/2 resealed honesty breaches rejected; per-query digests " + perQuery.join(" "));

  // PA10: banned terms, escape types, protected paths, file scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "PA10: pattern " + pat.label + " in " + rel);
  }
  for (const rel of NEW_FILES) {
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "PA10: protected path " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PA10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "PA10: unexpected change: " + p);
  }
  console.log("PA10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M305 files)");
  console.log("M305 productStudioApiManifestSha256=" + def.productStudioApiManifestSha256);
  console.log("RESULT: PA1-PA10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
