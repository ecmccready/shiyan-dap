/**
 * M294 check - Multiscale Structural Artifact Reuse & Tesseract Coordinate Indexing.
 * Runs AR1-AR10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  runArtifactCatalogExchangeEvaluation,
  verifyArtifactCatalogManifestSeal,
} from "../src/lib/compute-loop/artifact-catalog-exchange";
import {
  buildTesseractTopologySnapshot,
  coordsOf,
  hammingDistance4D,
  verifyTesseractTopologySeal,
  type TesseractAxis,
} from "../src/lib/multiscale-chip/tesseract-topology";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "../src/lib/multiscale-chip/latent-opportunity-field";
import {
  M280_EXPECTED_CATALOG_SHA256,
  M288_EXPECTED_TOPOLOGY_SHA256,
  M290_EXPECTED_OPPORTUNITY_FIELD_SHA256,
  M294_HONESTY_FOOTER,
  SCALE_TIERS,
  assertTenantSafeArtifact,
  buildMultiscaleArtifactReuseSnapshot,
  deriveScaleTier,
  deriveTesseractCoordinate,
  queryMultiscaleArtifactIndex,
  transferConfidenceBandOf,
  verifyArtifactIndexSeal,
  verifyMultiscaleArtifactReuseSeal,
  type MultiscaleArtifactReuseSnapshot,
  type ScaleTier,
} from "../src/lib/multiscale-chip/multiscale-artifact-reuse";

const NEW_FILES = [
  "src/lib/multiscale-chip/multiscale-artifact-reuse.ts",
  "scripts/check-m294-multiscale-artifact-reuse.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const t0 = performance.now();
const snap: MultiscaleArtifactReuseSnapshot = buildMultiscaleArtifactReuseSnapshot();
const coldMs = performance.now() - t0;
const indexed = snap.indexedArtifacts;

// AR1
{
  const catalog = runArtifactCatalogExchangeEvaluation();
  const topo = buildTesseractTopologySnapshot();
  const field = buildLatentOpportunityFieldSnapshot();
  assert.equal(catalog.manifest.artifactCatalogManifestSha256, M280_EXPECTED_CATALOG_SHA256, "AR1 M280 digest");
  assert.equal(topo.tesseractTopologyManifestSha256, M288_EXPECTED_TOPOLOGY_SHA256, "AR1 M288 digest");
  assert.equal(field.opportunityFieldManifestSha256, M290_EXPECTED_OPPORTUNITY_FIELD_SHA256, "AR1 M290 digest");
  assert.equal(verifyArtifactCatalogManifestSeal(catalog.manifest), true, "AR1 M280 seal");
  assert.equal(verifyTesseractTopologySeal(topo).valid, true, "AR1 M288 seal");
  assert.equal(verifyOpportunityFieldSeal(field).valid, true, "AR1 M290 seal");
  assert.equal(snap.m280CatalogDigest, catalog.manifest.artifactCatalogManifestSha256);
  assert.equal(snap.m288TopologyDigest, topo.tesseractTopologyManifestSha256);
  assert.equal(snap.m290OpportunityFieldDigest, field.opportunityFieldManifestSha256);
  for (const flag of [
    snap.m280CatalogSealValid, snap.m280CatalogDigestMatchesExpected,
    snap.m288TopologySealValid, snap.m288TopologyDigestMatchesExpected,
    snap.m290OpportunityFieldSealValid, snap.m290OpportunityFieldDigestMatchesExpected,
  ]) assert.equal(flag, true, "AR1 upstream flag");
  assert.equal(snap.milestone, "M294");
  pass(
    "AR1 PASS: live M280 " + snap.m280CatalogDigest + ", M288 " + snap.m288TopologyDigest + ", M290 " +
      snap.m290OpportunityFieldDigest + " loaded directly, seals valid, digests match expected",
  );
}

// AR2
{
  const catalog = runArtifactCatalogExchangeEvaluation();
  const field = buildLatentOpportunityFieldSnapshot();
  const sourceIds = catalog.manifest.structuralExchangeCatalog.map((e) => e.exchangeEntryId).sort();
  assert.deepEqual(indexed.map((a) => a.m280ExchangeEntryId).sort(), sourceIds, "AR2 every M280 exchange artifact indexed");
  const lines: string[] = [];
  for (const a of indexed) {
    assert.ok(Number.isInteger(a.tesseractVertexId) && a.tesseractVertexId >= 0 && a.tesseractVertexId <= 15, "AR2 vertex range " + a.artifactId);
    assert.equal(a.tesseractCode, "V" + coordsOf(a.tesseractVertexId).join(""), "AR2 code matches vertex " + a.artifactId);
    assert.match(a.tesseractCode, /^V[01]{4}$/, "AR2 4-bit code " + a.artifactId);
    assert.ok((["compute", "memory", "communication", "synchronization"] as TesseractAxis[]).includes(a.axis), "AR2 axis " + a.artifactId);
    assert.ok(SCALE_TIERS.includes(a.scaleTier), "AR2 scale tier " + a.artifactId);
    const wf = field.workloadFields.find((w) => w.classId === a.workloadClass);
    assert.ok(wf, "AR2 M290 field for " + a.workloadClass);
    assert.equal(a.axis, wf.dominantTargetAxis, "AR2 axis is M290 dominant opportunity axis " + a.artifactId);
    assert.ok(a.coordinateDerivation.engagedAxes.includes(wf.dominantTargetAxis), "AR2 dominant axis engaged");
    const rederived = deriveTesseractCoordinate(a.workloadClass);
    assert.equal(rederived.vertexId, a.tesseractVertexId, "AR2 coordinate re-derivation " + a.artifactId);
    assert.equal(deriveScaleTier(a.structuralVector11D).scaleTier, a.scaleTier, "AR2 scale tier re-derivation " + a.artifactId);
    assert.equal(verifyArtifactIndexSeal(a), true, "AR2 index seal " + a.artifactId);
    assert.equal(a.tenantSafeProof.m280ExchangeEntrySealVerified, true, "AR2 M280 entry seal " + a.artifactId);
    lines.push(a.workloadClass + "->" + a.tesseractCode + "(v" + a.tesseractVertexId + "," + a.axis + "," + a.scaleTier + ")");
  }
  pass("AR2 PASS: " + indexed.length + "/" + sourceIds.length + " M280 structural exchange artifacts indexed with valid 4D vertex, axis and scale tier: " + lines.join("; "));
}

// AR3
{
  for (const a of indexed) {
    assert.equal(a.reverificationContract.requiresConsumerCpuLiveReverification, true, "AR3 reverification " + a.artifactId);
    assert.equal(a.reverificationContract.canOverrideCpuGate, false, "AR3 canOverrideCpuGate " + a.artifactId);
    assert.equal(a.reverificationContract.reverificationStatus, "REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN", "AR3 status " + a.artifactId);
    assert.equal(a.reverificationContract.claimedTransferLift, null, "AR3 no claimed lift " + a.artifactId);
  }
  for (const q of snap.sampleQueries) {
    assert.equal(q.requiresConsumerCpuLiveReverification, true, "AR3 query reverification " + q.queryId);
    for (const m of q.matches) {
      assert.equal(m.requiresConsumerCpuLiveReverification, true, "AR3 match reverification " + m.artifactId);
      assert.equal(m.canOverrideCpuGate, false, "AR3 match gate " + m.artifactId);
    }
  }
  const live = queryMultiscaleArtifactIndex({ targetVertexId: 0 });
  assert.ok(live.matches.every((m) => m.requiresConsumerCpuLiveReverification === true));
  pass("AR3 PASS: all " + indexed.length + " indexed artifacts and every retrieval match enforce requiresConsumerCpuLiveReverification true, canOverrideCpuGate false, REQUIRED_BEFORE_CLAIMING_CUSTOMER_GAIN");
}

// AR4
{
  for (const a of indexed) {
    assert.equal(a.tenantSafeProof.containsRawCustomerPayload, false, "AR4 raw payload flag " + a.artifactId);
    assert.equal(a.tenantSafeProof.containsPiiOrSecrets, false, "AR4 pii flag " + a.artifactId);
    assert.equal(a.tenantSafeProof.structuralMetadataOnly, true, "AR4 structural only " + a.artifactId);
    const guard = assertTenantSafeArtifact(a);
    assert.equal(guard.safe, true, "AR4 guard " + a.artifactId + " " + JSON.stringify(guard.findings));
    assert.equal(guard.decision, "ACCEPTED_TENANT_SAFE_STRUCTURAL");
    assert.equal(a.tenantSafeProof.leakageGuardClean, true);
  }
  const whole = assertTenantSafeArtifact({ indexedArtifacts: indexed, sampleQueries: snap.sampleQueries, coverageSummary: snap.coverageSummary });
  assert.equal(whole.safe, true, "AR4 whole index guard " + JSON.stringify(whole.findings));
  pass("AR4 PASS: all " + indexed.length + " indexed artifacts pass assertTenantSafeArtifact (containsRawCustomerPayload false, containsPiiOrSecrets false, structuralMetadataOnly true); full index, queries and coverage summary clean");
}

// AR5
{
  const probe = snap.tenantLeakageRejectionProbe;
  assert.equal(probe.decision, "REJECTED_TENANT_ISOLATION_VIOLATION", "AR5 probe decision");
  assert.equal(probe.rejected, true, "AR5 probe rejected");
  assert.ok(probe.findingCount > 0, "AR5 findings");
  for (const f of ["ownerTenantId", "contactEmail", "apiKey", "rawPrompt", "rawPayload"]) {
    assert.ok(probe.injectedFieldNames.includes(f), "AR5 injected " + f);
  }
  assert.ok(probe.findingKinds.includes("EMAIL_ADDRESS"), "AR5 email detected");
  assert.ok(probe.findingKinds.includes("KEY_OR_SECRET_VALUE"), "AR5 key detected");
  assert.ok(probe.findingKinds.includes("M280_SCRUBBER_FINDING"), "AR5 M280 scrubber detected");
  assert.equal(probe.cleanControlDecision, "ACCEPTED_TENANT_SAFE_STRUCTURAL", "AR5 clean control accepted");
  assert.equal(probe.injectedValuesRetainedInSnapshot, false);
  const serialized = JSON.stringify(snap);
  assert.equal(serialized.includes("fixture-user@example.invalid"), false, "AR5 injected email not retained");
  assert.equal(serialized.includes("sk-fixture"), false, "AR5 injected key not retained");
  const proofViolation = assertTenantSafeArtifact({ ...indexed[0], tenantSafeProof: { ...indexed[0].tenantSafeProof, containsPiiOrSecrets: true } });
  assert.equal(proofViolation.decision, "REJECTED_TENANT_ISOLATION_VIOLATION", "AR5 proof violation rejected");
  pass("AR5 PASS: adversarial tenant-leakage probe rejected injected raw-payload / PII candidate (" + probe.decision + ", " + probe.findingCount +
    " findings: " + probe.findingKinds.join(", ") + "); clean control " + probe.cleanControlDecision + "; injected values not retained");
}

// AR6
{
  const lines: string[] = [];
  for (const a of indexed) {
    const r = queryMultiscaleArtifactIndex({ targetVertexId: a.tesseractVertexId, preferredAxis: a.axis, preferredScaleTier: a.scaleTier });
    assert.equal(r.matches.length, indexed.length, "AR6 all artifacts ranked " + a.artifactId);
    for (let i = 0; i < r.matches.length; i++) {
      const m = r.matches[i];
      assert.ok(m.hammingDistance >= 0 && m.hammingDistance <= 4, "AR6 distance range");
      assert.equal(m.hammingDistance, hammingDistance4D(a.tesseractVertexId, m.tesseractVertexId), "AR6 exact M288 Hamming distance");
      assert.equal(m.transferConfidenceBand, transferConfidenceBandOf(m.hammingDistance), "AR6 band");
      if (i > 0) assert.ok(m.hammingDistance >= r.matches[i - 1].hammingDistance, "AR6 non-decreasing " + a.artifactId);
    }
    assert.equal(r.nonDecreasingHammingDistances, true);
    assert.equal(r.matches[0].hammingDistance, 0, "AR6 d=0 self-match " + a.artifactId);
    assert.equal(r.matches[0].transferConfidenceBand, "EXACT_COORDINATE");
    const self = r.matches.find((m) => m.artifactId === a.artifactId);
    assert.ok(self && self.hammingDistance === 0, "AR6 own artifact at d=0 " + a.artifactId);
    assert.equal(r.matches[0].artifactId, a.artifactId, "AR6 tie-break prefers own axis/tier then lexicographic id " + a.artifactId);
    lines.push(a.workloadClass + ":" + r.matches.map((m) => m.hammingDistance).join(""));
  }
  for (let v = 0; v < 16; v++) {
    const r = queryMultiscaleArtifactIndex({ targetVertexId: v });
    for (let i = 1; i < r.matches.length; i++) assert.ok(r.matches[i].hammingDistance >= r.matches[i - 1].hammingDistance, "AR6 sweep non-decreasing v" + v);
    const again = queryMultiscaleArtifactIndex({ targetVertexId: v });
    assert.deepEqual(again, r, "AR6 deterministic v" + v);
  }
  // Tie-break check: at equal distance, axis match precedes non-match, then scale tier, then artifactId.
  const tie = queryMultiscaleArtifactIndex({ targetVertexId: 12, preferredAxis: "memory", preferredScaleTier: "CLUSTER" });
  const zero = tie.matches.filter((m) => m.hammingDistance === 0);
  for (let i = 1; i < zero.length; i++) {
    const p = zero[i - 1];
    const c = zero[i];
    const ok = (p.axisMatch && !c.axisMatch) || (p.axisMatch === c.axisMatch && ((p.scaleTierMatch && !c.scaleTierMatch) || (p.scaleTierMatch === c.scaleTierMatch && p.artifactId <= c.artifactId)));
    assert.ok(ok, "AR6 tie-break order");
  }
  const antipodal = snap.sampleQueries.find((q) => q.queryId.startsWith("antipodal:"));
  assert.ok(antipodal, "AR6 antipodal sample query present");
  assert.equal(snap.sampleQueries.length, indexed.length + 1, "AR6 4 workload-class queries + antipodal query");
  pass("AR6 PASS: nearest-Hamming retrieval non-decreasing (0..4) with exact d=0 self-match for every indexed artifact's own vertex; distance sequences " +
    lines.join(", ") + "; antipodal query " + antipodal.queryId + " distances " + antipodal.matches.map((m) => m.hammingDistance + "/" + m.transferConfidenceBand).join(", ") +
    "; deterministic across all 16 vertices");
}

// AR7
{
  const c = snap.coverageSummary;
  const catalog = runArtifactCatalogExchangeEvaluation();
  assert.equal(c.sourceExchangeArtifactCount, catalog.manifest.structuralExchangeCatalog.length);
  assert.equal(c.indexedArtifactCount, c.sourceExchangeArtifactCount, "AR7 no dropped artifact");
  assert.equal(c.allSourceArtifactsIndexed, true);
  for (const t of ["CELL", "CLUSTER", "GLOBAL"] as ScaleTier[]) {
    assert.ok(c.artifactsPerScaleTier[t] >= 1, "AR7 scale tier covered " + t);
    assert.equal(c.artifactsPerScaleTier[t], indexed.filter((a) => a.scaleTier === t).length, "AR7 tier count " + t);
  }
  assert.equal(c.allScaleTiersCovered, true);
  const tierSum = SCALE_TIERS.reduce((s, t) => s + c.artifactsPerScaleTier[t], 0);
  assert.equal(tierSum, indexed.length, "AR7 tier counts sum to indexed");
  const axisSum = Object.values(c.artifactsPerAxis).reduce((s, n) => s + n, 0);
  assert.equal(axisSum, indexed.length, "AR7 axis counts sum to indexed");
  assert.equal(c.tenantPrivateEntriesExcluded, catalog.manifest.tenantPrivateCatalog.length);
  pass("AR7 PASS: scale-tier coverage CELL " + c.artifactsPerScaleTier.CELL + ", CLUSTER " + c.artifactsPerScaleTier.CLUSTER + ", GLOBAL " +
    c.artifactsPerScaleTier.GLOBAL + " (" + tierSum + "/" + indexed.length + " indexed, none dropped); per axis " + JSON.stringify(c.artifactsPerAxis) +
    "; " + c.distinctVertexCount + " distinct vertices; " + c.tenantPrivateEntriesExcluded + " tenant-private entries excluded by scope");
}

// AR8
{
  assert.equal(snap.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(snap.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(snap.evidenceOnly, true);
  assert.equal(snap.canOverrideCpuGate, false);
  assert.equal(snap.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(snap.claimedAchievedSavings, false);
  assert.equal(snap.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(snap.honestyFooter, FOOTER);
  assert.equal(M294_HONESTY_FOOTER, FOOTER);
  for (const a of indexed) {
    assert.equal(a.indexingSubstrate, "SIMULATION_ONLY");
    assert.equal(a.evidenceOnly, true);
    assert.equal(a.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  }
  for (const q of snap.sampleQueries) assert.equal(q.retrievalSubstrate, "SIMULATION_ONLY");
  pass("AR8 PASS: honesty boundaries hold (SIMULATION_ONLY indexing and retrieval, CPU_LIVE sole live substrate, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// AR9
{
  const seal = verifyMultiscaleArtifactReuseSeal(snap);
  assert.equal(seal.valid, true, "AR9 seal valid");
  assert.equal(seal.artifactIndexSealsValid, true, "AR9 index seals");
  assert.equal(seal.expectedSha256, snap.multiscaleArtifactReuseManifestSha256);
  const tampered = JSON.parse(JSON.stringify(snap)) as MultiscaleArtifactReuseSnapshot;
  const tamperedArtifacts = tampered.indexedArtifacts.map((a, i) => (i === 0 ? { ...a, tesseractVertexId: (a.tesseractVertexId + 1) % 16 } : a));
  const tamperedSnap = { ...tampered, indexedArtifacts: tamperedArtifacts } as MultiscaleArtifactReuseSnapshot;
  assert.equal(verifyMultiscaleArtifactReuseSeal(tamperedSnap).valid, false, "AR9 tamper rejected");
  const tamperedDigest = { ...tampered, multiscaleArtifactReuseManifestSha256: "0".repeat(64) } as MultiscaleArtifactReuseSnapshot;
  assert.equal(verifyMultiscaleArtifactReuseSeal(tamperedDigest).valid, false, "AR9 digest tamper rejected");
  const t1 = performance.now();
  const second = buildMultiscaleArtifactReuseSnapshot();
  const warmMs = performance.now() - t1;
  assert.equal(second, snap, "AR9 memoized identity");
  assert.equal(second.multiscaleArtifactReuseManifestSha256, snap.multiscaleArtifactReuseManifestSha256);
  assert.ok(warmMs < 1, "AR9 warm call < 1ms, got " + warmMs);
  const frozenDeep = (v: unknown): boolean => {
    if (v === null || typeof v !== "object") return true;
    if (!Object.isFrozen(v)) return false;
    return Object.values(v as Record<string, unknown>).every(frozenDeep);
  };
  assert.equal(frozenDeep(snap), true, "AR9 deeply frozen");
  pass("AR9 PASS: multiscaleArtifactReuseManifestSha256 " + snap.multiscaleArtifactReuseManifestSha256 +
    " seal verified (including per-artifact index seals), tamper rejected, memoized deeply frozen snapshot warm call " +
    warmMs.toFixed(4) + " ms (cold " + coldMs.toFixed(1) + " ms)");
}

// AR10
{
  const root = process.cwd();
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "AR10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "AR10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "AR10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3);
    assert.ok(line.startsWith("??") && NEW_FILES.includes(file), "AR10 unexpected change: " + line);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "AR10 no tracked-file edits vs origin/main");
  pass("AR10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

assert.equal(results.length, 10, "10 checks");
console.log("M294 AR1-AR10 PASS 10/10; multiscaleArtifactReuseManifestSha256 " + snap.multiscaleArtifactReuseManifestSha256);
console.log(FOOTER);
