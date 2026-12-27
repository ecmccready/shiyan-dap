/**
 * M518 verification suite: fail-closed CPU_LIVE-calibrated candidate verifier and rollback guard.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildGenesisGenome } from "../src/lib/virtual-silicon-foundry/m516-architecture-genome";
import { TRUST_RADII, proposeArchitectureDeltas } from "../src/lib/virtual-silicon-foundry/m517-delta-proposer";
import {
  M518_NEW_FILES,
  buildM518ManifestUncached,
  decideGeneration,
  verifyCandidate,
  verifyM518Manifest,
  verifyRejectedLedger,
} from "../src/lib/virtual-silicon-foundry/m518-arch-verifier";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM518ManifestUncached();
  const m2 = buildM518ManifestUncached();
  assert.equal(m1.m518ManifestSha256, m2.m518ManifestSha256, "deterministic");
  assert.equal(m1.decision.decision, "PROMOTED");
  assert.equal(m1.rejectedLedgerVerified, true);
  assert.ok(m1.rejectedCount >= 1, "rejected deltas preserved");
  for (const r of m1.rejectedDeltas) assert.equal(r.preservedAsLearningEvidence, true);
  const promoted = m1.decision.verdicts.find((v) => v.deltaId === m1.decision.promotedDeltaId);
  assert.ok(promoted !== undefined && promoted.accepted);
  assert.ok((promoted?.candidateFiveTermValue ?? 0) > (promoted?.parentFiveTermValue ?? Infinity));
  assert.ok((promoted?.valueDelta ?? 0) > 0);
  assert.equal(verifyM518Manifest(m1).accepted, true);
  assert.equal(verifyM518Manifest({ ...m1, rejectedDeltas: [] }).accepted, false, "deleted ledger rejected");
  assert.equal(verifyM518Manifest(null).accepted, false);

  const parent = buildGenesisGenome();
  const proposals = proposeArchitectureDeltas(parent, TRUST_RADII[0]);
  assert.equal(verifyCandidate(parent, null).accepted, false);
  assert.equal(verifyCandidate(parent, { ...proposals[0], canOverrideCpuGate: true }).accepted, false);
  assert.equal(verifyCandidate(parent, { ...proposals[0], parentGenomeSha256: "e".repeat(64) }).accepted, false);
  const controlsOnly = decideGeneration(parent, proposals.filter((p) => p.kind.endsWith("_CONTROL")), []);
  assert.equal(controlsOnly.decision.decision, "ROLLED_BACK", "rollback when no candidate passes");
  assert.equal(controlsOnly.decision.nextGenome.genomeSha256, parent.genomeSha256);
  assert.equal(controlsOnly.ledgerAfter.length, 2);
  assert.equal(verifyRejectedLedger(controlsOnly.ledgerAfter), true);

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");

  for (const rel of M518_NEW_FILES) {
    assert.equal(protectedPath.test(rel), false, "protected path " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }
  console.log("M518 PASS: fail-closed candidate verifier and rollback guard");
  for (const v of m1.decision.verdicts) console.log("  " + v.deltaKind + " accepted=" + v.accepted + " valueDelta=" + v.valueDelta + " proxyErr=" + v.candidateProxyMaxAbsError + " failed=" + (v.failedInvariants.join("|") || "-"));
  console.log("  rejected ledger records=" + m1.rejectedCount);
  console.log("  m518ManifestSha256=" + m1.m518ManifestSha256);
}

run();
