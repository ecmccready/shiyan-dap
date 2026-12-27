/**
 * M568 verification suite: hash-chained multi-generation sealed successor ledger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM568MultigenSealedLedgerManifest,
  buildM568MultigenSealedLedgerManifestUncached,
  verifyM568MultigenSealedLedgerManifest,
  verifyMultigenHashChain,
  verifyInclusionProof,
  merkleLeafHash,
  conservationResidual,
} from "../src/lib/multigen-successor/m568-multigen-sealed-ledger";

const FILES = [
  "src/lib/multigen-successor/m568-multigen-sealed-ledger.ts",
  "scripts/check-m568-multigen-sealed-ledger.ts",
];

function flip(hex: string): string {
  return (hex.startsWith("0") ? "1" : "0") + hex.slice(1);
}

function main(): void {
  const started = Date.now();
  const m = buildM568MultigenSealedLedgerManifest();
  const v = verifyM568MultigenSealedLedgerManifest(m);
  assert.equal(v.accepted, true, "verification: " + v.rejectionCodes.join(","));

  assert.equal(m.disjointness.allInputsDisjoint, true, "generation inputs disjoint");
  assert.equal(m.disjointness.seedsDistinct, true, "generation seeds distinct");
  assert.equal(verifyMultigenHashChain(m.ledger), true, "hash chain");
  assert.equal(m.ledger.entries.length, 8);
  assert.deepEqual(
    m.ledger.entries.map((e) => e.kind),
    [
      "GENERATION_TAXONOMY_AND_DISJOINTNESS",
      "GEN_1_SEED_COLD_START_M0_TO_M1",
      "SEALED_PRIORS_AFTER_GEN_1",
      "GEN_2_UNSEEN_M1_TO_M2_COLD_VS_GUIDED",
      "SEALED_PRIORS_AFTER_GEN_2",
      "GEN_3_COMPOSITIONAL_M2_TO_M3_COLD_VS_GEN1_GUIDED_VS_GEN2_GUIDED",
      "OOD_NON_WIN_CONTROL",
      "MULTIGEN_VERDICTS",
    ],
  );
  assert.equal(m.lineage.leafCount, 15);
  assert.equal(m.lineage.verifiedInclusionProofCount, 15);
  assert.equal(m.lineage.allInclusionProofsVerified, true);
  assert.equal(m.lineage.allCanonicalPrefixesMatched, true);
  for (const p of m.lineage.inclusionProofs) {
    assert.equal(verifyInclusionProof(p, m.lineage.merkleRootSha256, m.lineage.leafCount), true, p.leafId);
  }
  for (const l of m.lineage.leaves) assert.equal(l.leafHashSha256, merkleLeafHash(l.leafId, l.anchorSha256));
  assert.equal(m.canonicalUpstreamRoots[0].canonicalPrefix, "ea7dab4b");
  assert.equal(m.canonicalUpstreamRoots[m.canonicalUpstreamRoots.length - 1].canonicalPrefix, "ddf4a79d");

  const arms = [m.gen1Cold, m.gen2Cold, m.gen2Guided, m.gen3Cold, m.gen3Gen1Guided, m.gen3Gen2Guided, m.oodControl.cold, m.oodControl.guided];
  for (const a of arms) {
    assert.equal(a.allOutputsOracleExact, true, "oracle exact " + a.generation + "/" + a.arm);
    assert.equal(conservationResidual(a.constructionCost), 0, "conservation " + a.generation + "/" + a.arm);
    assert.ok(a.constructionCost.total > 0, "construction metered");
    for (const f of a.families) {
      for (const c of f.components) {
        const b = c.constructionBreakdown;
        assert.equal(
          b.synthesis.total + b.exploration.total + b.incumbentBaseline.total + b.oracle.total + b.lookup.total,
          c.constructionCost.total,
          "construction breakdown " + c.componentId,
        );
        assert.equal(c.conservationHolds, true);
      }
      const expected =
        Math.round(((f.valueNetSuccessorSingleRun - f.valueBaseline) / f.valueBaseline) * 1e12) / 1e12;
      assert.equal(expected, f.successorAdvantageSingleRun, "advantage formula " + f.familyId);
      assert.equal(
        f.singleRunVerdict,
        f.allOutputsOracleExact && f.successorAdvantageSingleRun > 0 ? "PROMOTED" : "NOT_PROMOTED",
      );
    }
  }

  // Experience guidance must charge lookup and reduce construction cost on unseen generations.
  assert.ok(m.gen2Guided.lookupCostTotal > 0, "gen2 lookup charged");
  assert.ok(m.gen3Gen2Guided.lookupCostTotal > 0, "gen3 lookup charged");
  assert.ok(m.gen2Guided.constructionCost.total < m.gen2Cold.constructionCost.total, "gen2 guided cheaper to construct");
  assert.ok(m.gen3Gen2Guided.constructionCost.total < m.gen3Cold.constructionCost.total, "gen3 guided cheaper to construct");
  assert.equal(m.gen1Cold.lookupCostTotal, 0, "gen1 cold start has no priors");

  // OOD non-win preserved.
  assert.equal(m.oodControl.baselineRetained, true);
  assert.equal(m.oodControl.nonWinPreserved, true);
  assert.equal(m.oodControl.cold.singleRunVerdict, "NOT_PROMOTED");
  assert.equal(m.oodControl.guided.singleRunVerdict, "NOT_PROMOTED");
  assert.equal(m.oodControl.cold.breakEvenRunCount, null);

  const fresh = buildM568MultigenSealedLedgerManifestUncached();
  assert.equal(fresh.m568MultigenSealedLedgerManifestSha256, m.m568MultigenSealedLedgerManifestSha256, "deterministic");
  assert.equal(fresh.lineage.merkleRootSha256, m.lineage.merkleRootSha256);

  const tamperedEntry = {
    ...m,
    ledger: {
      ...m.ledger,
      entries: m.ledger.entries.map((e, i) => (i === 3 ? { ...e, entrySha256: flip(e.entrySha256) } : e)),
    },
  };
  assert.equal(verifyM568MultigenSealedLedgerManifest(tamperedEntry).accepted, false, "tampered ledger entry rejected");
  const tamperedLeaf = {
    ...m,
    lineage: {
      ...m.lineage,
      leaves: m.lineage.leaves.map((l, i) => (i === 0 ? { ...l, anchorSha256: flip(l.anchorSha256) } : l)),
    },
  };
  assert.equal(verifyM568MultigenSealedLedgerManifest(tamperedLeaf).accepted, false, "tampered merkle leaf rejected");
  assert.equal(
    verifyM568MultigenSealedLedgerManifest({ ...m, honesty: { ...m.honesty, canOverrideCpuGate: true } }).accepted,
    false,
    "honesty tamper rejected",
  );
  assert.equal(m.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(m.honesty.physicalBoardStatus, "needs real board");
  assert.equal(m.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(m.honesty.acquisitionGate, "LOCKED (0 of 5)");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readFileSync(path.join(process.cwd(), rel), "utf8");
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const other of ["m56" + "3", "m56" + "4", "m56" + "5", "m56" + "6", "m56" + "7"]) {
      assert.equal(new RegExp("from\\s+[\"'][^\"']*" + other).test(t), false, "parallel pass import " + other);
    }
  }

  const elapsed = Date.now() - started;
  assert.ok(elapsed < 10000, "check exceeded 10s: " + elapsed);
  console.log("M568 PASS: multi-generation sealed successor ledger");
  console.log("  merkleRootSha256=" + m.lineage.merkleRootSha256);
  console.log("  manifestSha256=" + m.m568MultigenSealedLedgerManifestSha256);
  console.log("  ledgerHeadSha256=" + m.ledger.headSha256);
  console.log("  disjointInputs=" + m.disjointness.uniqueComponentInputCount + "/" + m.disjointness.componentInputCount);
  for (const a of arms) {
    console.log(
      "  " + a.generation + " " + a.arm + " construct=" + a.constructionCost.total + " lookup=" + a.lookupCostTotal +
        " evaluated=" + a.evaluatedCandidateCount + " advN1=" + a.successorAdvantageSingleRun +
        " advExecOnly=" + a.successorAdvantageExecutionOnly + " N*=" + String(a.breakEvenRunCount) + " " + a.singleRunVerdict,
    );
  }
  console.log("  elapsedMs=" + elapsed);
}

main();
