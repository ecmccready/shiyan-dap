/**
 * M562 verification: multi-generation unseen-workload successor convergence.
 *
 * Reproduce:
 *   npx tsx scripts/check-m562-unseen-successor-convergence.ts
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M562_HONESTY_FOOTER,
  M562_NEW_FILES,
  OOD_FAMILY_ID,
  SEED_FAMILY_IDS,
  SUCCESSOR_HONESTY,
  UNSEEN_FAMILY_IDS,
  buildM562Manifest,
  buildM562ManifestUncached,
  replayM562Manifest,
  verifyHashChain,
  verifyInclusionProof,
  verifyM562Manifest,
} from "../src/lib/successor-machine-proof/m562-unseen-successor-convergence";

const ROOT = path.resolve(__dirname, "..");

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
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
] as const;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}

function gitLines(args: string): string[] {
  return git(args)
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function mergeBase(): string {
  try {
    git("rev-parse --verify origin/main");
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "inherit" });
  }
  try {
    return git("merge-base origin/main HEAD").trim();
  } catch {
    execSync("git fetch --no-tags --unshallow origin || git fetch --no-tags --deepen=200 origin", {
      cwd: ROOT,
      stdio: "inherit",
    });
    return git("merge-base origin/main HEAD").trim();
  }
}

function main(): void {
  const started = Date.now();
  for (const rel of M562_NEW_FILES) {
    assert.equal(existsSync(path.join(ROOT, rel)), true, "missing " + rel);
  }

  const first = buildM562ManifestUncached();
  const second = buildM562ManifestUncached();
  const cached = buildM562Manifest();
  assert.equal(first.m562ManifestSha256, second.m562ManifestSha256, "deterministic digest");
  assert.equal(first.m562ManifestSha256, cached.m562ManifestSha256, "cached digest matches");
  assert.equal(verifyM562Manifest(first).accepted, true, "manifest verifies: " + verifyM562Manifest(first).rejectionCodes.join(","));
  assert.equal(replayM562Manifest(first).accepted, true, "independent replay: " + replayM562Manifest(first).rejectionCodes.join(","));
  assert.equal(verifyHashChain(first.ledger), true, "hash chain");
  assert.equal(first.allInclusionProofsVerified, true, "merkle inclusion");
  for (const proof of first.inclusionProofs) {
    assert.equal(verifyInclusionProof(proof, first.merkleRootSha256, first.inclusionProofs.length), true, proof.leafId);
  }

  assert.deepEqual(
    first.seedFamilies.map((f) => f.familyId),
    [...SEED_FAMILY_IDS],
  );
  assert.deepEqual(
    first.unseenExperienceGuided.families.map((f) => f.familyId),
    [...UNSEEN_FAMILY_IDS],
  );
  assert.equal(first.oodControl.familyId, OOD_FAMILY_ID);
  assert.equal(first.unseenDisjointFromSeed, true, "unseen families disjoint from seed");
  assert.equal(first.allPromotedOutputsOracleExact, true, "100% oracle parity");
  assert.equal(first.comparison.constructionCostReduced, true, "experience-guided C_construct lower than cold-start");
  assert.equal(first.comparison.hitRateNotWorse, true, "experience hit rate not worse than cold-start");
  assert.equal(first.comparison.experienceLookupCharged, true, "ledger lookup overhead charged");
  assert.equal(first.unseenExperienceGuided.constructionCost.total, first.comparison.unseenExperienceCConstruct);
  assert.equal(first.unseenColdStart.constructionCost.total, first.comparison.unseenColdStartCConstruct);
  assert.ok(
    first.comparison.unseenExperienceCConstruct < first.comparison.unseenColdStartCConstruct,
    "C_construct experience " + String(first.comparison.unseenExperienceCConstruct) + " vs cold " + String(first.comparison.unseenColdStartCConstruct),
  );

  for (const row of [...first.generation1Advantage, ...first.generation2Advantage]) {
    assert.equal(row.oracleExact, true, row.familyId + " oracle exact");
    assert.ok(row.cConstruct > 0, row.familyId + " construction cost charged");
    if (row.singleRun.successorAdvantage <= 0) assert.equal(row.promotionN1, "NOT_PROMOTED", row.familyId + " N=1 fail-closed");
    if (row.breakEvenNStar !== null) {
      assert.equal(row.promotionAtNStar, "PROMOTED", row.familyId + " amortized at N*");
      if (row.breakEvenNStar > 1) assert.equal(row.promotionN1, "NOT_PROMOTED", row.familyId + " below N* stays NOT_PROMOTED");
    }
  }

  assert.equal(first.oodAdvantage.familyId, OOD_FAMILY_ID);
  assert.equal(first.oodVerdict, "NOT_PROMOTED");
  assert.equal(first.oodPreserved, true);
  assert.equal(first.oodAdvantage.promotionN1, "NOT_PROMOTED");
  assert.equal(first.oodAdvantage.baselineRetained, true, "OOD baseline retained");
  assert.ok(
    first.oodAdvantage.singleRun.successorAdvantage <= 0 || first.oodAdvantage.breakEvenNStar === null,
    "OOD full-cost advantage <= 0 or never breaks even",
  );
  assert.equal(first.generation2AmortizedVerdict, "PROMOTED", "generation 2 amortized successor advantage");
  assert.equal(first.generation2Advantage.filter((r) => r.successorStrategy !== r.baselineStrategy).length >= 3, true, "multiple unseen wins");

  assert.equal(first.probeCount, 8);
  assert.equal(first.probesRejected, 8);
  assert.equal(first.allProbesRejectedFailClosed, true);
  for (const p of first.probes) {
    assert.equal(p.rejected, true, p.probeId);
    assert.equal(p.status, "PASS_FAIL_CLOSED", p.probeId);
  }

  assert.equal(first.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(first.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(first.honesty.canOverrideCpuGate, false);
  assert.equal(first.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(first.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(first.honesty.billingWritesEnabled, false);
  assert.equal(first.honesty.autoBillingAllowed, false);
  assert.equal(first.honesty.autoMergeAllowed, false);
  assert.equal(first.honestyFooter, M562_HONESTY_FOOTER);
  for (const phrase of [
    "CPU is the sole live customer execution substrate",
    "GPU/TPU NOT_AVAILABLE",
    "Virtual Silicon SIMULATION_ONLY",
    "4D-SCP STUB_ONLY",
    "Physical chip NOT_ESTABLISHED",
    "Acquisition gate LOCKED (0 of 5)",
    'Physical board remains "needs real board"',
  ]) {
    assert.ok(first.honestyFooter.includes(phrase), "footer phrase " + phrase);
  }
  assert.deepEqual(first.honesty, SUCCESSOR_HONESTY);
  assert.equal(first.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  assert.equal(first.replayVerified, true);

  const tampered = { ...first, allPromotedOutputsOracleExact: false };
  assert.equal(verifyM562Manifest(tampered).accepted, false, "tampered oracle flag rejected");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  for (const rel of M562_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + String(re) + " in " + rel);
  }

  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) {
      assert.equal(f === frozen || f.startsWith(frozen), false, "frozen path touched: " + f);
    }
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "zero deletions");
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(readFileSync(path.join(ROOT, s), "utf8"), git("show origin/main:" + s), "sealed script drifted " + s);
  }

  console.log("M562 PASS: multi-generation unseen-workload successor convergence");
  console.log("  reproduce: npx tsx scripts/check-m562-unseen-successor-convergence.ts");
  console.log("  m562ManifestSha256=" + first.m562ManifestSha256);
  console.log("  merkleRootSha256=" + first.merkleRootSha256);
  console.log("  ledgerHeadSha256=" + first.ledger.headSha256);
  console.log("  gen1 C_construct=" + String(first.seedFamilies.reduce((n, f) => n + f.constructionCost.total, 0)));
  console.log("  gen1 N*=" + String(first.generation1BreakEvenNStar) + " N=1 " + first.generation1SingleRunVerdict);
  console.log(
    "  unseen cold C_construct=" +
      String(first.comparison.unseenColdStartCConstruct) +
      " experience C_construct=" +
      String(first.comparison.unseenExperienceCConstruct),
  );
  console.log(
    "  unseen hitRate cold=" +
      String(first.comparison.coldStartHitRate) +
      " experience=" +
      String(first.comparison.experienceHitRate),
  );
  console.log("  gen2 N*=" + String(first.generation2BreakEvenNStar) + " N=1 " + first.generation2SingleRunVerdict + " amortized " + first.generation2AmortizedVerdict);
  for (const row of first.generation2Advantage) {
    console.log(
      "  unseen " +
        row.familyId +
        " " +
        row.baselineStrategy +
        " -> " +
        row.successorStrategy +
        " C_exec " +
        String(row.cExecBaseline) +
        " -> " +
        String(row.cExecSuccessor) +
        " C_construct=" +
        String(row.cConstruct) +
        " N*=" +
        String(row.breakEvenNStar) +
        " N1=" +
        row.promotionN1 +
        " advN1=" +
        String(row.singleRun.successorAdvantage),
    );
  }
  console.log(
    "  OOD " +
      first.oodAdvantage.familyId +
      " retained=" +
      String(first.oodAdvantage.baselineRetained) +
      " advN1=" +
      String(first.oodAdvantage.singleRun.successorAdvantage) +
      " verdict=" +
      first.oodVerdict,
  );
  console.log("  probes " + String(first.probesRejected) + "/" + String(first.probeCount) + " PASS_FAIL_CLOSED");
  console.log("  verdict " + first.convergenceVerdict);
  console.log("  elapsedMs=" + String(Date.now() - started));
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
