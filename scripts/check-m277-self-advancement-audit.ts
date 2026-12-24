/**
 * M277 verification suite (AU1-AU10): Sovereign Compute-Cost Audit API & Independent Reproducibility Verifier.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M277_HONESTY_FOOTER,
  REQUIRED_ANCHOR_MILESTONES,
  buildAuditFaultProbeInputs,
  buildSelfAdvancementAuditBundle,
  verifyAuditBundle,
  verifySelfAdvancementAuditBundleSeal,
} from "../src/lib/self-advancement/self-advancement-audit-verifier";
import { GET } from "../src/app/api/v1/orchestrator/self-advancement-audit/route";

const ROOT = process.cwd();

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const NEW_FILES = [
  "src/lib/self-advancement/self-advancement-audit-verifier.ts",
  "src/app/api/v1/orchestrator/self-advancement-audit/route.ts",
  "scripts/check-m277-self-advancement-audit.ts",
];

const HEX64 = /^[0-9a-f]{64}$/;

async function run(): Promise<void> {
  const b1 = buildSelfAdvancementAuditBundle();
  const b2 = buildSelfAdvancementAuditBundle();

  // AU1
  assert.deepEqual(
    b1.anchors.map((a) => a.milestone),
    [...REQUIRED_ANCHOR_MILESTONES],
    "AU1: all required anchors present in order",
  );
  for (const a of b1.anchors) {
    assert.ok(HEX64.test(a.run1DigestSha256), "AU1: " + a.milestone + " digest format");
    assert.equal(a.sealVerified, true, "AU1: " + a.milestone + " seal verified");
    assert.equal(a.upstreamConsistent, true, "AU1: " + a.milestone + " upstream consistent");
    assert.equal(a.anchored, true, "AU1: " + a.milestone + " anchored");
  }
  assert.equal(b1.anchorSummary.allAnchored, true, "AU1: all anchored");
  assert.equal(b1.anchorSummary.anchoredCount, 10, "AU1: 10 anchors");
  console.log(
    "AU1 PASS: origin/main anchors sealed and consistent: " +
      b1.anchors.map((a) => a.milestone + "=" + a.run1DigestSha256.slice(0, 12)).join(" "),
  );

  // AU2
  for (let i = 0; i < b1.anchors.length; i++) {
    const a = b1.anchors[i];
    assert.equal(a.run1DigestSha256, a.run2DigestSha256, "AU2: " + a.milestone + " double-run deterministic");
    assert.equal(a.doubleRunDeterministic, true, "AU2: " + a.milestone + " flag");
    assert.equal(a.run1DigestSha256, b2.anchors[i].run1DigestSha256, "AU2: " + a.milestone + " stable across bundle builds");
  }
  assert.equal(b1.determinism.allAnchoredManifestsDoubleRunDeterministic, true, "AU2: all anchors deterministic");
  assert.equal(b1.determinism.sovereignAuditManifestDoubleRunDeterministic, true, "AU2: sovereign core deterministic");
  assert.equal(b1.determinism.run1SovereignAuditManifestSha256, b1.determinism.run2SovereignAuditManifestSha256, "AU2: core run1===run2");
  assert.equal(b1.sovereignAuditManifestSha256, b2.sovereignAuditManifestSha256, "AU2: sovereign digest stable across builds");
  assert.equal(verifySelfAdvancementAuditBundleSeal(b1), true, "AU2: sovereign seal verifies");
  assert.equal(verifyAuditBundle(b1).verdict, "AUDIT_VERIFIED", "AU2: independent verifier accepts clean bundle");
  console.log("AU2 PASS: double-run determinism verified for 10 anchors and sovereignAuditManifestSha256=" + b1.sovereignAuditManifestSha256);

  // AU3
  const ci = b1.constraintIndependence;
  assert.equal(ci.blockedObjectivesCount, 3, "AU3: blockedObjectivesCount");
  assert.equal(ci.systemBlocked, false, "AU3: systemBlocked false");
  assert.equal(ci.externalConstraints.length, 3, "AU3: 3 external constraints");
  assert.ok(ci.externalConstraints.every((c) => c.status === "UNAVAILABLE_EXTERNAL_CONSTRAINT" && c.blocksSystemProgress === false), "AU3: constraints unavailable but non-blocking");
  const de = b1.dualEnvelope;
  assert.equal(de.scaledEnvelope.envelopeId, "STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE", "AU3: scaled envelope id");
  assert.equal(de.nativeEnvelope.envelopeId, "STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE", "AU3: native envelope id");
  assert.equal(de.scaledEnvelope.meanRelativeVC, 0.370225, "AU3: M263 scaled mean Relative VC");
  assert.equal(de.nativeEnvelope.meanRelativeVC, 10.165441, "AU3: M267 native mean Relative VC");
  assert.equal(de.crossEnvelopeComparisonAllowed, false, "AU3: no cross-envelope comparison");
  assert.equal(de.allSameUnderlyingCpuLiveRun, true, "AU3: same underlying CPU_LIVE runs");
  assert.equal(de.allPublishedValuesReplayedExactly, true, "AU3: published values replayed");
  assert.equal(b1.verifiedCpuLiveMetrics.cumulativeVerifiedDeltaJ, 376663, "AU3: verified CPU_LIVE delta J");
  console.log(
    "AU3 PASS: constraint independence blockedObjectivesCount=" + ci.blockedObjectivesCount + " systemBlocked=" + ci.systemBlocked +
      "; dual envelope scaled(" + de.scaledEnvelope.envelopeId + ")=" + de.scaledEnvelope.meanRelativeVC +
      " native(" + de.nativeEnvelope.envelopeId + ")=" + de.nativeEnvelope.meanRelativeVC +
      " meanConversion=" + de.meanEnvelopeConversionFactor + "; cumulativeVerifiedDeltaJ=" + b1.verifiedCpuLiveMetrics.cumulativeVerifiedDeltaJ,
  );

  // AU4
  const res = await GET();
  assert.equal(res.status, 200, "AU4: HTTP 200");
  assert.ok((res.headers.get("cache-control") ?? "").includes("no-store"), "AU4: Cache-Control no-store");
  assert.ok((res.headers.get("content-type") ?? "").includes("application/json"), "AU4: JSON content type");
  const payload = (await res.json()) as { sovereignAuditManifestSha256?: string; honestyFooter?: string; milestone?: string };
  assert.equal(payload.sovereignAuditManifestSha256, b1.sovereignAuditManifestSha256, "AU4: route digest matches library");
  assert.equal(payload.milestone, "M277", "AU4: milestone");
  assert.equal(payload.honestyFooter, EXPECTED_HONESTY_FOOTER, "AU4: honesty footer");
  assert.equal(verifyAuditBundle(payload).verdict, "AUDIT_VERIFIED", "AU4: route payload independently verifies");
  const routeSrc = readFileSync(path.join(ROOT, NEW_FILES[1]), "utf8");
  const routeExports = routeSrc.match(/^export\s+(?:async\s+)?(?:function|const|let|var|type|interface|class|enum)\s+(\w+)/gm) ?? [];
  const exportNames = routeExports.map((e) => e.split(/\s+/).pop() ?? "");
  for (const n of exportNames) assert.ok(["GET", "runtime", "dynamic"].includes(n), "AU4: unexpected route export " + n);
  console.log("AU4 PASS: GET() -> " + res.status + ", Cache-Control: " + res.headers.get("cache-control") + ", Content-Type: " + res.headers.get("content-type") + ", sovereignAuditManifestSha256=" + payload.sovereignAuditManifestSha256 + "; route exports=" + exportNames.join(","));

  const probes = buildAuditFaultProbeInputs(b1);
  const find = (id: string) => {
    const p = probes.find((x) => x.probeId === id);
    assert.ok(p, "probe " + id + " exists");
    return p;
  };
  const embedded = (id: string) => b1.faultProbes.probes.find((x) => x.probeId === id);

  // AU5
  for (const id of ["P1_TAMPERED_DIGEST", "P1B_TAMPERED_CONTENT"]) {
    const v = verifyAuditBundle(find(id).input);
    assert.equal(v.verdict, "AUDIT_DIGEST_MISMATCH_REJECTED", "AU5: " + id);
    assert.equal(v.verified, false, "AU5: " + id + " not verified");
    assert.equal(embedded(id)?.behavedAsExpected, true, "AU5: embedded " + id);
  }
  console.log("AU5 PASS: tampered-digest probes rejected fail-closed (AUDIT_DIGEST_MISMATCH_REJECTED)");

  // AU6
  for (const id of ["P2_DOUBLE_RUN_NON_DETERMINISM", "P2B_ANCHOR_NON_DETERMINISM"]) {
    const v = verifyAuditBundle(find(id).input);
    assert.equal(v.verdict, "NON_DETERMINISTIC_RUN_REJECTED", "AU6: " + id);
    assert.equal(embedded(id)?.behavedAsExpected, true, "AU6: embedded " + id);
  }
  console.log("AU6 PASS: non-determinism probes rejected fail-closed (NON_DETERMINISTIC_RUN_REJECTED)");

  // AU7
  for (const id of ["P3_CPU_GATE_OVERRIDE", "P3B_MEASURED_SAVINGS_CLAIM"]) {
    const v = verifyAuditBundle(find(id).input);
    assert.equal(v.verdict, "HONESTY_BOUNDARY_BREACH_REJECTED", "AU7: " + id);
    assert.equal(embedded(id)?.behavedAsExpected, true, "AU7: embedded " + id);
  }
  console.log("AU7 PASS: honesty-boundary-breach probes rejected fail-closed (HONESTY_BOUNDARY_BREACH_REJECTED)");

  // AU8
  for (const id of ["P4_MISSING_UPSTREAM_ANCHOR", "P4B_BLANK_UPSTREAM_ANCHOR"]) {
    const v = verifyAuditBundle(find(id).input);
    assert.equal(v.verdict, "MISSING_UPSTREAM_ANCHOR_REJECTED", "AU8: " + id);
    assert.equal(embedded(id)?.behavedAsExpected, true, "AU8: embedded " + id);
  }
  assert.equal(verifyAuditBundle(null).verdict, "MALFORMED_AUDIT_BUNDLE_REJECTED", "AU8: null rejected");
  assert.equal(verifyAuditBundle("x").verified, false, "AU8: string rejected");
  assert.equal(b1.faultProbes.allBehavedAsExpected, true, "AU8: all embedded probes behaved as expected");
  assert.equal(b1.faultProbes.cleanControlVerdict, "AUDIT_VERIFIED", "AU8: clean control accepted");
  console.log("AU8 PASS: missing-upstream-anchor probes rejected fail-closed (MISSING_UPSTREAM_ANCHOR_REJECTED); malformed inputs rejected; clean control AUDIT_VERIFIED");

  // AU9
  const hb = b1.honestyBoundaries;
  assert.equal(hb.substrateStatus, "CPU_LIVE", "AU9: substrate");
  assert.equal(hb.gpuTpuStatus, "NOT_AVAILABLE", "AU9: GPU/TPU");
  assert.equal(hb.virtualSiliconMode, "SIMULATION_ONLY", "AU9: VS mode");
  assert.equal(hb.evidenceOnly, true, "AU9: evidenceOnly");
  assert.equal(hb.canOverrideCpuGate, false, "AU9: canOverrideCpuGate");
  assert.equal(hb.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN", "AU9: savings status");
  assert.equal(hb.claimedAchievedSavings, false, "AU9: no achieved savings claim");
  assert.equal(hb.physicalBoardStatus, "needs real board", "AU9: physical board");
  assert.equal(hb.physicalChipStatus, "NOT_ESTABLISHED", "AU9: physical chip");
  assert.equal(hb.fourDScpStatus, "STUB_ONLY", "AU9: 4D-SCP");
  assert.equal(hb.acquisitionGate, "LOCKED (0 of 5)", "AU9: acquisition gate");
  assert.equal(b1.verifiedCpuLiveMetrics.unitsAreCustomerSavings, false, "AU9: units are not savings");
  assert.equal(b1.honestyFooter, EXPECTED_HONESTY_FOOTER, "AU9: footer");
  assert.equal(M277_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "AU9: footer constant");
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim());
  for (const p of changedPaths) assert.ok(NEW_FILES.includes(p), "AU9: unexpected change: " + p);
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(diffNames, "", "AU9: no tracked existing file modified vs origin/main");
  console.log("AU9 PASS: honesty boundaries verified (CPU_LIVE, SIMULATION_ONLY, evidenceOnly, canOverrideCpuGate=false, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\"); only the 3 new M277 files present");

  // AU10
  const b3 = buildSelfAdvancementAuditBundle();
  assert.equal(b3.sovereignAuditManifestSha256, b1.sovereignAuditManifestSha256, "AU10: reproducible");
  assert.ok(HEX64.test(b1.sovereignAuditManifestSha256), "AU10: digest format");
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-any-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-any-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-any-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected-path", re: new RegExp("/" + "roe|misdiag" + "nos|global-" + "snapshot|/" + "global/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "AU10: pattern " + pat.label + " matched in " + rel);
  }
  for (const a of b1.anchors) console.log("  " + a.milestone + " " + a.digestField + "=" + a.run1DigestSha256 + " seal=" + a.sealVerified);
  for (const p of b1.faultProbes.probes) console.log("  " + p.probeId + " -> " + p.observedVerdict);
  console.log("AU10 PASS: reproducible sovereignAuditManifestSha256=" + b1.sovereignAuditManifestSha256);
  console.log("M277 CHECK SUITE: AU1-AU10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error("M277 CHECK SUITE FAILED:", err);
  process.exit(1);
});
