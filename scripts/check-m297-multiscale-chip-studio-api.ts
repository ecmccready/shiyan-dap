/**
 * M297 verification suite (MS1-MS10): Multiscale Virtual Chip Consolidated Audit & Fast Studio API
 * (GET /api/v1/orchestrator/multiscale-chip-studio).
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M283_EXPECTED_SHA256,
  M288_EXPECTED_SHA256,
  M289_EXPECTED_SHA256,
  M290_EXPECTED_SHA256,
  M297_HONESTY_FOOTER,
  STUDIO_SCALE_TIERS,
  STUDIO_WORKLOAD_CLASSES,
  buildMultiscaleChipStudioSnapshot,
  canonicalSha256,
  parseMultiscaleChipStudioQuery,
  verifyMultiscaleStudioSeal,
  type MultiscaleChipStudioSnapshot,
} from "../src/lib/multiscale-chip/multiscale-chip-studio-snapshot";
import { GET } from "../src/app/api/v1/orchestrator/multiscale-chip-studio/route";

const ROOT = process.cwd();
const BASE = "http://localhost/api/v1/orchestrator/multiscale-chip-studio";

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const PENDING_ANCHORS: Record<string, { pr: number; sha: string }> = {
  M291: { pr: 310, sha: "ff0e418a39e97d7c557d74f4ac83c6fbf584b9bb9846573c341e5978ff29f6ff" },
  M292: { pr: 311, sha: "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53" },
  M293: { pr: 312, sha: "001c034376b313985e4efa80fa30fb2af51c354d9dd169cf2f052c14b2bdd87b" },
  M294: { pr: 313, sha: "e106181d145d45fde96cd41827092f581e0de2e17471f052f89797195c0bb514" },
  M295: { pr: 314, sha: "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1" },
  M296: { pr: 315, sha: "8630c2ca499ea6d56e495d27c5ba753ba5c48048ac86589550a91af0d03617f8" },
};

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
  "src/lib/multiscale-chip/multiscale-chip-studio-snapshot.ts",
  "src/app/api/v1/orchestrator/multiscale-chip-studio/route.ts",
  "scripts/check-m297-multiscale-chip-studio-api.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function reseal(s: Record<string, unknown>): MultiscaleChipStudioSnapshot {
  const { multiscaleStudioManifestSha256: _drop, ...payload } = s;
  void _drop;
  return { ...payload, multiscaleStudioManifestSha256: canonicalSha256(payload) } as unknown as MultiscaleChipStudioSnapshot;
}

async function get(q: string): Promise<Response> {
  return GET(new Request(BASE + q));
}

async function run(): Promise<void> {
  // MS1: live upstream digests
  const t0 = performance.now();
  const def = buildMultiscaleChipStudioSnapshot();
  const coldMs = performance.now() - t0;
  const anchors = Object.fromEntries(def.upstreamAnchors.map((a) => [a.milestone, a]));
  assert.equal(anchors.M288.liveSha256, M288_EXPECTED_SHA256, "MS1: M288");
  assert.equal(anchors.M289.liveSha256, M289_EXPECTED_SHA256, "MS1: M289");
  assert.equal(anchors.M290.liveSha256, M290_EXPECTED_SHA256, "MS1: M290");
  assert.equal(anchors.M283.liveSha256, M283_EXPECTED_SHA256, "MS1: M283");
  for (const a of def.upstreamAnchors) {
    assert.equal(a.matchesExpected, true, "MS1: " + a.milestone + " match");
    assert.equal(a.sealValid, true, "MS1: " + a.milestone + " seal");
  }
  assert.equal(def.allUpstreamAnchorsVerified, true);
  assert.equal(def.cpuLiveAnchor.m273AnchorDigest.startsWith("2c4049f4"), true, "MS1: M273 anchor");
  console.log(
    "MS1 PASS: live M288 (" + anchors.M288.liveSha256.slice(0, 8) + "), M289 (" + anchors.M289.liveSha256.slice(0, 8) +
      "), M290 (" + anchors.M290.liveSha256.slice(0, 8) + "), M283 (" + anchors.M283.liveSha256.slice(0, 8) +
      ") digests verified with valid seals (cold build " + coldMs.toFixed(1) + " ms)",
  );

  // MS2: default GET
  const res2 = await get("");
  assert.equal(res2.status, 200, "MS2: status");
  assert.equal(res2.headers.get("cache-control"), "no-store", "MS2: no-store");
  const body2 = (await res2.json()) as MultiscaleChipStudioSnapshot;
  assert.equal(body2.milestone, "M297");
  assert.deepEqual(body2.query, { workloadClass: "matrix-mult", scaleTier: "GLOBAL", axis: "memory", includeVirtualSilicon: true });
  assert.ok(HEX64.test(body2.multiscaleStudioManifestSha256));
  assert.equal(verifyMultiscaleStudioSeal(body2).verified, true, "MS2: seal");
  assert.equal(body2.multiscaleStudioManifestSha256, def.multiscaleStudioManifestSha256, "MS2: GET equals builder");
  assert.equal(body2.virtualSiliconAttached, true);
  assert.ok(body2.virtualSiliconEvidence !== null);
  console.log("MS2 PASS: default GET HTTP 200, Cache-Control: no-store, valid JSON, verified multiscaleStudioManifestSha256=" + body2.multiscaleStudioManifestSha256);

  // MS3: 4 classes x 3 tiers
  let combos = 0;
  for (const wc of STUDIO_WORKLOAD_CLASSES) {
    for (const tier of STUDIO_SCALE_TIERS) {
      const res = await get("?workloadClass=" + wc + "&scaleTier=" + tier);
      assert.equal(res.status, 200, "MS3: " + wc + "/" + tier);
      const b = (await res.json()) as MultiscaleChipStudioSnapshot;
      assert.equal(b.query.workloadClass, wc);
      assert.equal(b.query.scaleTier, tier);
      assert.equal(b.cpuLiveAnchor.substrate, "CPU_LIVE");
      assert.equal(b.cpuLiveAnchor.workloadClass, wc);
      assert.ok(b.cpuLiveAnchor.baselineTotalJ > b.cpuLiveAnchor.optimizedTotalJ, "MS3: baseline > optimized");
      assert.ok(Math.abs(b.cpuLiveAnchor.phiVerified - b.cpuLiveAnchor.deltaJ) <= 1e-6, "MS3: phiVerified = deltaJ");
      assert.ok(Math.abs(b.cpuLiveAnchor.baselineSixTerm.total - b.cpuLiveAnchor.baselineTotalJ) <= 1e-6, "MS3: six-term baseline");
      assert.ok(Math.abs(b.cpuLiveAnchor.optimizedSixTerm.total - b.cpuLiveAnchor.optimizedTotalJ) <= 1e-6, "MS3: six-term optimized");
      const vs = b.virtualSiliconEvidence;
      assert.ok(vs !== null, "MS3: VS attached");
      assert.equal(vs.projection.scaleTier, tier);
      assert.equal(vs.projection.conserved, true, "MS3: conserved " + wc + "/" + tier);
      for (const view of [vs.projection.baseline, vs.projection.optimized]) {
        assert.equal(view.scaleTier, tier);
        assert.equal(view.conserved, true);
        assert.ok(view.cellToClusterMaxResidual <= 1e-9 && view.clusterToGlobalMaxResidual <= 1e-9);
        assert.ok(view.tierCost !== null);
        if (tier === "CELL") assert.equal(view.cells?.length, 16);
        if (tier === "CLUSTER") assert.equal(view.clusters?.length, 2);
        if (tier === "GLOBAL") assert.ok(Math.abs((view.tierCost?.total ?? -1) - view.globalCost.total) <= 1e-9);
      }
      assert.equal(vs.opportunityField.workloadClass, wc);
      assert.equal(verifyMultiscaleStudioSeal(b).verified, true);
      combos++;
    }
  }
  assert.equal(combos, 12);
  console.log("MS3 PASS: 12/12 workload class x scale tier combinations HTTP 200 with exact CPU_LIVE anchor and conserved CELL/CLUSTER/GLOBAL projection");

  // MS4: includeVirtualSilicon=false
  for (const wc of STUDIO_WORKLOAD_CLASSES) {
    const res = await get("?workloadClass=" + wc + "&includeVirtualSilicon=false");
    assert.equal(res.status, 200, "MS4: status");
    assert.equal(res.headers.get("cache-control"), "no-store");
    const b = (await res.json()) as MultiscaleChipStudioSnapshot;
    assert.equal(b.virtualSiliconEvidence, null, "MS4: evidence null");
    assert.equal(b.virtualSiliconAttached, false, "MS4: attached false");
    const on = buildMultiscaleChipStudioSnapshot({ workloadClass: wc, scaleTier: "GLOBAL", axis: "memory", includeVirtualSilicon: true });
    assert.deepEqual(b.cpuLiveAnchor, clone(on.cpuLiveAnchor), "MS4: cpuLiveAnchor intact");
    assert.equal(verifyMultiscaleStudioSeal(b).verified, true);
  }
  console.log("MS4 PASS: includeVirtualSilicon=false returns HTTP 200 with virtualSiliconEvidence === null and virtualSiliconAttached === false; cpuLiveAnchor intact for 4/4 classes");

  // MS5: invalid params
  const invalid = [
    "?workloadClass=bogus",
    "?workloadClass=",
    "?scaleTier=PLANET",
    "?scaleTier=global",
    "?axis=thermal",
    "?includeVirtualSilicon=yes",
    "?includeVirtualSilicon=1",
    "?unknownKey=1",
    "?axis=memory&axis=compute",
  ];
  for (const q of invalid) {
    const res = await get(q);
    assert.equal(res.status, 400, "MS5: " + q);
    assert.equal(res.headers.get("cache-control"), "no-store", "MS5: no-store " + q);
    const b = (await res.json()) as { ok: boolean; error: string };
    assert.equal(b.ok, false);
    assert.equal(b.error, "INVALID_QUERY_PARAM", "MS5: error code " + q);
  }
  assert.equal(parseMultiscaleChipStudioQuery(new URLSearchParams("axis=compute")).ok, true);
  console.log("MS5 PASS: " + invalid.length + "/" + invalid.length + " invalid workloadClass/scaleTier/axis/includeVirtualSilicon (plus unknown and repeated keys) return HTTP 400 INVALID_QUERY_PARAM with Cache-Control: no-store");

  // MS6: ledger
  const ledger = def.pass1AuditLedger;
  const expectedMs = ["M288", "M289", "M290", "M291", "M292", "M293", "M294", "M295", "M296", "M297"];
  assert.deepEqual(ledger.entries.map((e) => e.milestone), expectedMs, "MS6: milestones");
  assert.equal(ledger.complete, true);
  assert.equal(ledger.missingMilestones.length, 0);
  for (const e of ledger.entries) {
    if (["M288", "M289", "M290"].includes(e.milestone)) {
      assert.equal(e.status, "LANDED_ON_MAIN");
      assert.equal(e.anchorMatchesLive, true);
      assert.equal(e.liveSha256, e.anchorSha256);
    } else if (e.milestone === "M297") {
      assert.equal(e.status, "THIS_PR_M297");
    } else {
      const p = PENDING_ANCHORS[e.milestone];
      assert.equal(e.prNumber, p.pr, "MS6: pr " + e.milestone);
      assert.equal(e.anchorSha256, p.sha, "MS6: anchor " + e.milestone);
      assert.ok(e.status === "PENDING_OPEN_PR" || e.status === "LANDED_ON_MAIN");
    }
  }
  console.log(
    "MS6 PASS: Pass 1 ledger covers 10/10 milestones M288-M297; landed=" + ledger.landedOnMainCount + ", pendingOpenPr=" +
      ledger.pendingOpenPrCount + " (" + ledger.entries.filter((e) => e.status === "PENDING_OPEN_PR").map((e) => e.milestone + " #" + e.prNumber).join(", ") + ")",
  );

  // MS7: warm latency
  const queries = ["", "?workloadClass=llm-inference-runtime&scaleTier=CELL&axis=compute", "?includeVirtualSilicon=false", "?scaleTier=CLUSTER&axis=synchronization"];
  for (const q of queries) await get(q);
  const samples: number[] = [];
  for (let i = 0; i < 40; i++) {
    const q = queries[i % queries.length];
    const t = performance.now();
    const res = await get(q);
    await res.text();
    samples.push(performance.now() - t);
    assert.equal(res.status, 200);
  }
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)];
  const max = samples[samples.length - 1];
  assert.ok(median < 5, "MS7: median warm latency " + median);
  console.log("MS7 PASS: warm GET latency median " + median.toFixed(3) + " ms, max " + max.toFixed(3) + " ms over 40 requests (< 5 ms median)");

  // MS8: honesty
  assert.equal(def.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(def.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(def.evidenceOnly, true);
  assert.equal(def.canOverrideCpuGate, false);
  assert.equal(def.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(def.claimedAchievedSavings, false);
  assert.equal(def.honestyFooter, EXPECTED_HONESTY_FOOTER);
  assert.equal(M297_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER);
  assert.equal(def.physicalBoardStatus, "needs real board");
  assert.equal(def.virtualSiliconEvidence?.substrate, "SIMULATION_ONLY");
  assert.equal(def.virtualSiliconEvidence?.opportunityField.phiResidualStatus, "UNVERIFIED_LATENT_HEADROOM");
  console.log("MS8 PASS: honesty boundaries held (CPU_LIVE sole live, SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");

  // MS9: determinism, tamper, route exports
  const again = buildMultiscaleChipStudioSnapshot();
  assert.equal(again, def, "MS9: memoized identity");
  const tampered = clone(def) as unknown as Record<string, unknown>;
  (tampered.cpuLiveAnchor as Record<string, unknown>).phiVerified = 1;
  assert.equal(verifyMultiscaleStudioSeal(tampered as unknown as MultiscaleChipStudioSnapshot).verified, false, "MS9: tamper rejected");
  const resealedBreach = clone(def) as unknown as Record<string, unknown>;
  resealedBreach.canOverrideCpuGate = true;
  assert.equal(verifyMultiscaleStudioSeal(reseal(resealedBreach)).verified, false, "MS9: resealed override breach rejected");
  const resealedSavings = clone(def) as unknown as Record<string, unknown>;
  resealedSavings.customerSavingsStatus = "MEASURED";
  assert.equal(verifyMultiscaleStudioSeal(reseal(resealedSavings)).verified, false, "MS9: resealed savings breach rejected");
  const routeSrc = readFileSync(path.join(ROOT, NEW_FILES[1]), "utf8");
  const exportNames: string[] = [];
  for (const m of routeSrc.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) exportNames.push(m[1]);
  for (const m of routeSrc.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const n of m[1].split(",")) if (n.trim()) exportNames.push(n.trim());
  }
  assert.equal(/^export\s+default/m.test(routeSrc), false, "MS9: no default export");
  assert.deepEqual(exportNames.sort(), ["GET", "dynamic", "runtime"]);
  const routeModule = await import("../src/app/api/v1/orchestrator/multiscale-chip-studio/route");
  assert.deepEqual(Object.keys(routeModule).sort(), ["GET", "dynamic", "runtime"]);
  assert.equal(routeModule.runtime, "nodejs");
  assert.equal(routeModule.dynamic, "force-dynamic");
  assert.equal(/export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)/.test(routeSrc), false, "MS9: GET only");
  console.log("MS9 PASS: deterministic multiscaleStudioManifestSha256=" + def.multiscaleStudioManifestSha256 + "; tamper and 2/2 resealed honesty breaches rejected; route exports strictly runtime, dynamic, GET");

  // MS10: banned terms, escape types, protected paths, file scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "MS10: pattern " + pat.label + " in " + rel);
    for (const p of ["r" + "oe", "global"]) void p;
  }
  for (const rel of NEW_FILES) {
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "MS10: protected path " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "MS10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "MS10: unexpected change: " + p);
  }
  console.log("MS10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M297 files)");
  console.log("M297 multiscaleStudioManifestSha256=" + def.multiscaleStudioManifestSha256);
  console.log("RESULT: MS1-MS10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
