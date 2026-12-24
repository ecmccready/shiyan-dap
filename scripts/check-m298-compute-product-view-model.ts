/**
 * M298 check - Premium Compute Product View-Model & Calm Executive Copy Contract.
 * Runs VM1-VM10. Read-only; no writes.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  CORE_METRIC_LABEL,
  CUSTOMER_SAVINGS_BADGE,
  M298_HONESTY_FOOTER,
  PASS1_EXPECTED_DIGESTS,
  SIMULATION_EVIDENCE_BADGE,
  UNVERIFIED_BADGE,
  VERIFIED_BADGE,
  buildComputeProductViewModel,
  isDeeplyFrozen,
  verifyComputeProductViewModelSeal,
  type ComputeProductViewModel,
} from "../src/lib/product-studio/compute-product-view-model";
import { buildTesseractTopologySnapshot, verifyTesseractTopologySeal } from "../src/lib/multiscale-chip/tesseract-topology";
import { buildCostConservingProjectionSnapshot, verifyCostProjectionSeal } from "../src/lib/multiscale-chip/cost-conserving-projection";
import { buildLatentOpportunityFieldSnapshot, verifyOpportunityFieldSeal } from "../src/lib/multiscale-chip/latent-opportunity-field";
import { buildRecursiveMultiscaleSelfSnapshot, verifyRecursiveSelfSeal } from "../src/lib/multiscale-chip/recursive-multiscale-self";
import { buildBottleneckCouplingSnapshot, verifyBottleneckCouplingSeal } from "../src/lib/multiscale-chip/bottleneck-coupling-simulator";
import { buildMultiscaleArtifactReuseSnapshot, verifyMultiscaleArtifactReuseSeal } from "../src/lib/multiscale-chip/multiscale-artifact-reuse";
import { buildAdjacentDomainContractsSnapshot, verifyAdjacentDomainSeal } from "../src/lib/multiscale-chip/adjacent-domain-contracts";

const NEW_FILES = [
  "src/lib/product-studio/compute-product-view-model.ts",
  "scripts/check-m298-compute-product-view-model.ts",
];
const FOOTER = M298_HONESTY_FOOTER;
const results: string[] = [];
function pass(msg: string): void {
  results.push(msg);
  console.log(msg);
}

const root = process.cwd();
const t0 = performance.now();
const vm: ComputeProductViewModel = buildComputeProductViewModel();
const coldMs = performance.now() - t0;

const topo = buildTesseractTopologySnapshot();
const proj = buildCostConservingProjectionSnapshot();
const field = buildLatentOpportunityFieldSnapshot();
const self = buildRecursiveMultiscaleSelfSnapshot();
const coupling = buildBottleneckCouplingSnapshot();
const reuse = buildMultiscaleArtifactReuseSnapshot();
const domains = buildAdjacentDomainContractsSnapshot();

function mergedOnMain(rel: string): boolean {
  try {
    execFileSync("git", ["cat-file", "-e", "origin/main:" + rel], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// VM1
{
  const live: Record<string, { sha: string; seal: boolean; expected: string }> = {
    M288: { sha: topo.tesseractTopologyManifestSha256, seal: verifyTesseractTopologySeal(topo).valid, expected: PASS1_EXPECTED_DIGESTS.M288 },
    M289: { sha: proj.costProjectionManifestSha256, seal: verifyCostProjectionSeal(proj).valid, expected: PASS1_EXPECTED_DIGESTS.M289 },
    M290: { sha: field.opportunityFieldManifestSha256, seal: verifyOpportunityFieldSeal(field).valid, expected: PASS1_EXPECTED_DIGESTS.M290 },
    M291: { sha: self.recursiveSelfManifestSha256, seal: verifyRecursiveSelfSeal(self).valid, expected: PASS1_EXPECTED_DIGESTS.M291 },
    M293: { sha: coupling.bottleneckCouplingManifestSha256, seal: verifyBottleneckCouplingSeal(coupling).valid, expected: PASS1_EXPECTED_DIGESTS.M293 },
    M294: { sha: reuse.multiscaleArtifactReuseManifestSha256, seal: verifyMultiscaleArtifactReuseSeal(reuse).valid, expected: PASS1_EXPECTED_DIGESTS.M294 },
    M296: { sha: domains.adjacentDomainManifestSha256, seal: verifyAdjacentDomainSeal(domains).valid, expected: PASS1_EXPECTED_DIGESTS.M296 },
  };
  for (const [m, v] of Object.entries(live)) {
    assert.equal(v.sha, v.expected, "VM1 live digest " + m);
    assert.equal(v.seal, true, "VM1 live seal " + m);
    const entry = vm.proofDrawer.pass1Digests.find((d) => d.milestone === m);
    assert.ok(entry, "VM1 drawer entry " + m);
    assert.equal(entry.sha256, v.sha, "VM1 drawer digest " + m);
    assert.equal(entry.digestSource, "LIVE_VERIFIED_ON_ORIGIN_MAIN", "VM1 drawer source " + m);
    assert.equal(entry.sealValid, true, "VM1 drawer seal " + m);
  }
  const m292 = vm.proofDrawer.pass1Digests.find((d) => d.milestone === "M292");
  assert.ok(m292);
  assert.equal(m292.sha256, "effa72273af10d34a68da97f6de536a7607ab67b5165aa5a8556ebcfe755dc53", "VM1 M292 anchor");
  assert.equal(m292.digestSource, "VERIFIED_ANCHOR_NOT_INVOKED", "VM1 M292 not invoked");
  const m295Merged = mergedOnMain("src/lib/multiscale-chip/expanded-calibration-bench.ts");
  const m295 = vm.proofDrawer.pass1Digests.find((d) => d.milestone === "M295");
  assert.ok(m295);
  assert.equal(m295.sha256, "24b8d748e8a13bda830bdc9f67df66878ca77f2e6e5c20102064fb7320351ba1", "VM1 M295 digest");
  if (!m295Merged) assert.equal(m295.digestSource, "VERIFIED_ANCHOR_OPEN_PR", "VM1 M295 anchored while PR open");
  assert.equal(vm.proofDrawer.pass1Digests.length, 9, "VM1 nine Pass 1 digests");
  assert.equal(vm.proofDrawer.allDigestsMatchExpected, true, "VM1 all digests match");
  pass(
    "VM1 PASS: 7 landed Pass 1 modules live-imported with matching digests and valid seals (M288, M289, M290, M291, M293, M294, M296); M292 anchored " +
      m292.sha256.slice(0, 8) + " (cold builder not invoked); M295 " + (m295Merged ? "merged on origin/main" : "open PR, anchored ") + m295.sha256.slice(0, 8),
  );
}

// VM2
{
  const h = vm.hero;
  assert.equal(h.eyebrow, "Shiyan Compute Studio · Compute & Silicon");
  assert.ok(h.headline.length <= 72, "VM2 headline length " + h.headline.length);
  assert.ok(h.subheadline.length <= 220, "VM2 subheadline length " + h.subheadline.length);
  assert.equal(h.coreMetricLabel, "Verified useful outcomes / Total compute cost");
  assert.equal(h.coreMetricLabel, CORE_METRIC_LABEL);
  assert.equal(h.customerSavingsBadge, CUSTOMER_SAVINGS_BADGE);
  assert.equal(h.customerSavingsBadge, "Unmeasured until customer run");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.primaryCtaLabel, "Run dry-run estimate");
  assert.ok(h.subheadline.includes("verified useful outcomes divided by total compute cost"));
  assert.ok(h.subheadline.includes("CPU"));
  const copy = [h.headline, h.subheadline, h.primaryCtaLabel, ...vm.workloadCards.map((c) => c.recommendedRoutingNote), vm.monotoneSelfSummary.explanation]
    .join(" ")
    .toLowerCase();
  for (const phrase of vm.copyContract.rejectedHypePhrases) {
    assert.equal(copy.includes(phrase), false, "VM2 hype phrase: " + phrase);
  }
  assert.equal(/\bguarantee/.test(copy), false, "VM2 no guarantee wording");
  assert.equal(vm.copyContract.achievedSavingsClaimed, false);
  assert.equal(vm.copyContract.tone, "CALM_CONFIDENT_HONEST");
  pass(
    "VM2 PASS: calm executive copy contract (headline " + h.headline.length + "/72 chars, subheadline " + h.subheadline.length +
      "/220 chars, core metric exact, zero hype or achieved-savings wording)",
  );
}

// VM3
{
  assert.equal(vm.workloadCards.length, 4);
  const titles = vm.workloadCards.map((c) => c.title);
  assert.deepEqual(titles, ["Matrix Compute", "Memory Systems", "Interconnect Fabric", "LLM Inference Runtime"]);
  let verifiedSum = 0;
  let residualSum = 0;
  for (const card of vm.workloadCards) {
    const wf = field.workloadFields.find((w) => w.classId === card.workloadClassId);
    const p = proj.workloadProjections.find((w) => w.classId === card.workloadClassId);
    const art = reuse.indexedArtifacts.find((a) => a.workloadClass === card.workloadClassId);
    assert.ok(wf && p && art, "VM3 source records " + card.workloadClassId);
    assert.equal(card.baselineCostUnits, p.baseline.m273TotalCost, "VM3 baseline " + card.workloadClassId);
    assert.equal(card.baselineCostUnits, wf.m273BaselineTotalJ, "VM3 baseline M290 " + card.workloadClassId);
    assert.equal(card.verifiedReducibleUnits, wf.totals.phiVerified, "VM3 verified " + card.workloadClassId);
    assert.equal(card.unverifiedLatentHeadroomUnits, wf.totals.phiResidual, "VM3 residual " + card.workloadClassId);
    assert.equal(card.dominantOpportunityAxis, wf.dominantTargetAxis, "VM3 dominant axis " + card.workloadClassId);
    assert.equal(card.reusableArtifactCoordinate.tesseractCode, art.tesseractCode, "VM3 artifact code " + card.workloadClassId);
    assert.equal(card.reusableArtifactCoordinate.requiresConsumerCpuLiveReverification, true);
    verifiedSum += card.verifiedReducibleUnits;
    residualSum += card.unverifiedLatentHeadroomUnits;
  }
  assert.equal(verifiedSum, 376663, "VM3 verified sum");
  assert.equal(verifiedSum, field.globalFieldSummary.phiVerified, "VM3 verified sum equals M290 phiVerified");
  assert.ok(Math.abs(residualSum - field.globalFieldSummary.phiResidual) < 1e-6, "VM3 residual sum " + residualSum);
  pass(
    "VM3 PASS: 4 workload cards reconcile with M289/M290 (sum verifiedReducibleUnits " + verifiedSum +
      ", sum unverifiedLatentHeadroomUnits " + residualSum.toFixed(4) + " vs M290 phiResidual " + field.globalFieldSummary.phiResidual.toFixed(4) + ")",
  );
}

// VM4
{
  for (const card of vm.workloadCards) {
    assert.equal(card.verifiedBadge, VERIFIED_BADGE);
    assert.equal(card.verifiedBadge, "CPU_LIVE Verified");
    assert.equal(card.verifiedSubstrate, "CPU_LIVE");
    assert.equal(card.baselineSubstrate, "CPU_LIVE");
    assert.equal(card.unverifiedBadge, UNVERIFIED_BADGE);
    assert.equal(card.unverifiedBadge, "SIMULATION_ONLY · Unverified");
    assert.equal(card.unverifiedSubstrate, "SIMULATION_ONLY");
    assert.equal(card.routingEvidenceSubstrate, "SIMULATION_ONLY");
    assert.notEqual(card.verifiedBadge, card.unverifiedBadge);
  }
  assert.deepEqual(vm.scaleExplorer.map((s) => s.tier), ["CELL", "CLUSTER", "GLOBAL"]);
  assert.deepEqual(vm.scaleExplorer.map((s) => s.vertexCountLabel), ["16", "2×8", "16"]);
  for (const s of vm.scaleExplorer) {
    assert.equal(s.badge, SIMULATION_EVIDENCE_BADGE);
    assert.equal(s.executionSubstrate, "SIMULATION_ONLY");
    assert.equal(s.evidenceOnly, true);
    assert.equal(s.canOverrideCpuGate, false);
    assert.equal(s.conservationStatus, "Exact conservation verified");
    assert.ok(s.description.length <= 100, "VM4 calm scale description");
  }
  for (const a of vm.opportunityAxes) {
    assert.equal(a.verifiedBadge, VERIFIED_BADGE);
    assert.equal(a.unverifiedBadge, UNVERIFIED_BADGE);
  }
  pass("VM4 PASS: strict CPU_LIVE vs SIMULATION_ONLY badge separation on all 4 cards, 3 scale tiers (16 / 2×8 / 16) and " + vm.opportunityAxes.length + " opportunity axes");
}

// VM5
{
  assert.equal(vm.proofDrawer.defaultExpanded, false, "VM5 drawer collapsed by default");
  const { proofDrawer, productViewModelManifestSha256, ...primary } = vm;
  assert.equal(typeof productViewModelManifestSha256, "string");
  const primaryJson = JSON.stringify(primary);
  const hex = /\b[0-9a-f]{64}\b/g;
  const leaked = primaryJson.match(hex) ?? [];
  assert.equal(leaked.length, 0, "VM5 digests leaked outside proofDrawer: " + leaked.join(","));
  const drawerHex = JSON.stringify(proofDrawer.pass1Digests).match(hex) ?? [];
  assert.ok(drawerHex.length >= 9, "VM5 digests present in drawer");
  assert.equal(primaryJson.includes("ManifestSha256"), false, "VM5 no manifest digest keys outside drawer");
  pass("VM5 PASS: progressive disclosure enforced (proofDrawer.defaultExpanded false; " + drawerHex.length + " Pass 1 digest values nested only inside proofDrawer, 0 outside; only the view-model seal itself sits at top level)");
}

// VM6
{
  const m = vm.monotoneSelfSummary;
  const cs = self.convergenceSummary;
  assert.equal(m.stepsAccepted, 4);
  assert.equal(m.stepsAccepted, cs.acceptedSteps);
  assert.equal(m.cumulativeVerifiedDeltaCost, 376663);
  assert.equal(m.cumulativeVerifiedDeltaCost, cs.finalCumulativeVerifiedDeltaCost);
  assert.equal(m.rollbackProbesPassed, 4);
  assert.equal(m.rollbackProbesTotal, self.rollbackProbes.length);
  assert.equal(m.systemBlocked, false);
  assert.equal(m.systemBlocked, self.systemBlocked);
  assert.deepEqual([...m.trajectoryVertices], [...cs.trajectoryVertices]);
  assert.equal(cs.strictlyMonotoneCumulative, true);
  pass("VM6 PASS: monotone self() summary matches live M291 (steps " + m.stepsAccepted + ", cumulative " + m.cumulativeVerifiedDeltaCost + ", rollback probes " + m.rollbackProbesPassed + "/" + m.rollbackProbesTotal + ", systemBlocked false)");
}

// VM7
{
  assert.equal(vm.verticalBadges.length, 4);
  assert.equal(vm.verticalBadges.length, domains.verticals.length);
  const owners = vm.verticalBadges.filter((v) => v.frontPageOwner);
  assert.equal(owners.length, 1);
  assert.equal(owners[0].verticalId, "compute-silicon");
  for (const b of vm.verticalBadges) {
    const src = domains.verticals.find((v) => v.verticalId === b.verticalId);
    assert.ok(src, "VM7 vertical " + b.verticalId);
    assert.equal(b.displayName, src.displayName);
    assert.equal(b.frontPageOwner, src.frontPageOwner);
    assert.equal(b.deleted, false);
    assert.equal(b.retained, true);
  }
  assert.equal(domains.deletedVerticalsCount, 0);
  assert.equal(domains.retainedVerticalsCount, 4);
  pass("VM7 PASS: vertical badges match live M296 (4 verticals retained, compute-silicon sole front-page owner, 0 deletions)");
}

// VM8
{
  const hb = vm.proofDrawer.honestyBoundaries;
  assert.equal(hb.liveCustomerSubstrate, "CPU_LIVE");
  assert.equal(hb.executionSubstrate, "SIMULATION_ONLY");
  assert.equal(hb.evidenceOnly, true);
  assert.equal(hb.canOverrideCpuGate, false);
  assert.equal(hb.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(hb.physicalBoardStatus, "needs real board");
  assert.equal(vm.hero.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  for (const c of vm.workloadCards) assert.equal(c.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(vm.proofDrawer.honestyFooter, FOOTER);
  assert.equal(
    FOOTER,
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
  );
  assert.equal(JSON.stringify(vm).includes("claimedAchievedSavings\":true"), false);
  pass("VM8 PASS: honesty boundaries held (CPU_LIVE sole live, SIMULATION_ONLY evidence, evidenceOnly true, canOverrideCpuGate false, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");
}

// VM9
{
  const seal = verifyComputeProductViewModelSeal(vm);
  assert.equal(seal.valid, true, "VM9 seal valid");
  const tamperedCards = { ...vm, workloadCards: vm.workloadCards.map((c, i) => (i === 0 ? { ...c, verifiedReducibleUnits: c.verifiedReducibleUnits + 1 } : c)) };
  assert.equal(verifyComputeProductViewModelSeal(tamperedCards).valid, false, "VM9 tamper card rejected");
  const tamperedHeadline = { ...vm, hero: { ...vm.hero, headline: "Guaranteed savings." } };
  assert.equal(verifyComputeProductViewModelSeal(tamperedHeadline).valid, false, "VM9 tamper headline rejected");
  const tamperedDrawer = { ...vm, proofDrawer: { ...vm.proofDrawer, defaultExpanded: true as unknown as false } };
  assert.equal(verifyComputeProductViewModelSeal(tamperedDrawer).valid, false, "VM9 tamper drawer rejected");
  assert.equal(isDeeplyFrozen(vm), true, "VM9 deeply frozen");
  const t1 = performance.now();
  const again = buildComputeProductViewModel();
  const warmMs = performance.now() - t1;
  assert.equal(again, vm, "VM9 memoized identity");
  assert.equal(again.productViewModelManifestSha256, vm.productViewModelManifestSha256);
  assert.ok(warmMs < 1, "VM9 warm call < 1 ms, got " + warmMs);
  pass(
    "VM9 PASS: productViewModelManifestSha256 " + vm.productViewModelManifestSha256 +
      " seal verified, 3 tamper probes rejected, deeply frozen memoized snapshot (cold " + coldMs.toFixed(1) + " ms, second call " + warmMs.toFixed(4) + " ms)",
  );
}

// VM10
{
  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
  ];
  const anyRe = new RegExp("(:\\s*|<|\\bas\\s+|\\|\\s*|&\\s*)" + "an" + "y" + "\\b");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(root, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "VM10 banned term in " + rel);
    assert.equal(anyRe.test(content), false, "VM10 TypeScript escape type in " + rel);
    for (const frag of ["r" + "oe", "misdiag" + "nos", "global" + "-snapshot", "/" + "global" + "/"]) {
      assert.equal(rel.toLowerCase().includes(frag), false, "VM10 protected path " + rel);
    }
  }
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const line of status) {
    const file = line.slice(3).trim();
    assert.ok(NEW_FILES.includes(file), "VM10 unexpected change: " + line);
    assert.equal(existsSync(path.join(root, file)), true);
  }
  const diffNames = execFileSync("git", ["diff", "--name-only", "origin/main"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  for (const f of diffNames) assert.ok(NEW_FILES.includes(f), "VM10 tracked edit vs origin/main: " + f);
  pass("VM10 PASS: zero banned terms, zero TypeScript escape type, zero protected paths, zero edits to frozen/existing files (status: " + (status.join("; ") || "clean") + ")");
}

console.log("");
console.log("M298 VM1-VM10: " + results.length + "/10 PASS");
console.log("productViewModelManifestSha256: " + vm.productViewModelManifestSha256);
console.log(FOOTER);
