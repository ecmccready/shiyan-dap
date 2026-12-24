/**
 * M274 Verification Suite (PD1-PD10):
 * Deterministic Artifact Compaction, Provenance DAG & Lineage Seal.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  M274_HONESTY_FOOTER,
  buildArtifactProvenanceDag,
  compactProvenanceDag,
  runArtifactProvenanceDagEvaluation,
  runProvenanceFaultProbes,
  verifyCompactionProof,
  verifyProvenanceDagManifestSeal,
  verifyProvenanceLineage,
} from "../src/lib/self-advancement/artifact-provenance-dag";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`[${tag}] ${id}: ${detail}`);
}

const NEW_FILES = [
  "src/lib/self-advancement/artifact-provenance-dag.ts",
  "scripts/check-m274-artifact-provenance-dag.ts",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const repoRoot = process.cwd();
  const sha64 = /^[0-9a-f]{64}$/;

  const e1 = runArtifactProvenanceDagEvaluation();
  const e2 = runArtifactProvenanceDagEvaluation();
  const m1 = e1.manifest;
  const raw = e1.rawDag;
  const compacted = e1.compactedDag;
  const rawCheck = verifyProvenanceLineage(raw);
  const compCheck = verifyProvenanceLineage(compacted);
  const up = m1.upstreamAnchors;

  // PD1: upstream origin/main anchoring and seal verification
  const pd1 =
    sha64.test(up.m253HarnessManifestSha256) &&
    sha64.test(up.m256LedgerManifestSha256) &&
    sha64.test(up.m257RegistryManifestSha256) &&
    sha64.test(up.m258ReuseManifestSha256) &&
    sha64.test(up.m267EvidencePackSha256) &&
    up.m256LedgerChainValid &&
    up.m257RecordSealsVerified === 4 &&
    up.m267EvidencePackVerified &&
    up.m267AnchorsMatchRecomputedUpstreams &&
    up.allM253ArtifactsExactAndMonotone &&
    raw.nodes.filter((n) => n.retentionClass === "TERMINAL_VERIFIED_ARTIFACT").length === 4 &&
    raw.nodes.some((n) => n.nodeId === "genesis:canonical-archive-root" && n.payloadDigestSha256 === up.canonicalArchiveRootDigest) &&
    raw.nodes.some((n) => n.nodeId === "genesis:portable-model-ref" && n.payloadDigestSha256 === up.canonicalPortableModelRefDigest);
  record(
    "PD1",
    pd1,
    `m253=${up.m253HarnessManifestSha256.slice(0, 12)} m256=${up.m256LedgerManifestSha256.slice(0, 12)} (chainValid=${up.m256LedgerChainValid}) m257=${up.m257RegistryManifestSha256.slice(0, 12)} (recordSeals=${up.m257RecordSealsVerified}/4) m258=${up.m258ReuseManifestSha256.slice(0, 12)} m267=${up.m267EvidencePackSha256.slice(0, 12)} (verified=${up.m267EvidencePackVerified}, anchorsMatch=${up.m267AnchorsMatchRecomputedUpstreams})`,
  );

  // PD2: raw DAG acyclicity, canonical topological order, node seals
  const rawById = new Map(raw.nodes.map((n) => [n.nodeId, n]));
  const pos = new Map(rawCheck.topologicalOrder.map((id, i) => [id, i]));
  const orderRespectsEdges = raw.nodes.every((n) =>
    n.parentIds.every((p) => (pos.get(p) ?? Number.POSITIVE_INFINITY) < (pos.get(n.nodeId) ?? -1)),
  );
  // canonical tie-break: re-derive Kahn order independently
  const indeg = new Map(raw.nodes.map((n) => [n.nodeId, n.parentIds.length]));
  const emitted: string[] = [];
  const done = new Set<string>();
  while (emitted.length < raw.nodes.length) {
    const ready = raw.nodes
      .map((n) => n.nodeId)
      .filter((id) => !done.has(id) && (indeg.get(id) ?? 0) === 0)
      .sort();
    if (ready.length === 0) break;
    const pick = ready[0];
    emitted.push(pick);
    done.add(pick);
    for (const n of raw.nodes) if (n.parentIds.includes(pick)) indeg.set(n.nodeId, (indeg.get(n.nodeId) ?? 0) - 1);
  }
  const canonicalTieBreak = emitted.length === rawCheck.topologicalOrder.length && emitted.every((id, i) => id === rawCheck.topologicalOrder[i]);
  const pd2 =
    rawCheck.verified &&
    rawCheck.failureReason === null &&
    rawCheck.nodeSealsVerified === raw.nodes.length &&
    rawCheck.topologicalOrder.length === raw.nodes.length &&
    orderRespectsEdges &&
    canonicalTieBreak &&
    rawCheck.dagRootSealSha256 !== null &&
    rawCheck.dagRootSealSha256 === m1.rawDag.dagRootSealSha256 &&
    rawById.size === raw.nodes.length;
  record(
    "PD2",
    pd2,
    `rawNodes=${raw.nodes.length} edges=${rawCheck.edgeCount} sealsVerified=${rawCheck.nodeSealsVerified}/${raw.nodes.length} orderRespectsEdges=${orderRespectsEdges} lexicographicKahn=${canonicalTieBreak} roots=[${rawCheck.rootNodeIds.join(", ")}] rawDagRootSealSha256=${String(rawCheck.dagRootSealSha256)}`,
  );

  // PD3: compaction strictly reduces nodes and retains genesis anchors + terminal artifact digests
  const compPayload = new Map(compacted.nodes.map((n) => [n.nodeId, n.payloadDigestSha256]));
  const genesis = raw.nodes.filter((n) => n.retentionClass === "GENESIS_ANCHOR");
  const terminals = raw.nodes.filter((n) => n.retentionClass === "TERMINAL_VERIFIED_ARTIFACT");
  const genesisKept = genesis.every((n) => compPayload.get(n.nodeId) === n.payloadDigestSha256);
  const terminalsKept = terminals.every((n) => compPayload.get(n.nodeId) === n.payloadDigestSha256);
  const packRaw = raw.nodes.find((n) => n.nodeId === "m267:evidence-pack");
  const packKept = packRaw !== undefined && compPayload.get(packRaw.nodeId) === packRaw.payloadDigestSha256;
  const prunedSuperseded = e1.proof.prunedNodes.filter((p) => p.reason === "SUPERSEDED_INTERMEDIATE_STEP_TRACE").length;
  const prunedDuplicate = e1.proof.prunedNodes.filter((p) => p.reason === "DUPLICATE_OF_RETAINED_PAYLOAD").length;
  const pd3 =
    compacted.nodes.length < raw.nodes.length &&
    genesis.length === 2 &&
    terminals.length === 4 &&
    genesisKept &&
    terminalsKept &&
    packKept &&
    e1.proof.retainedNodeIds.length === compacted.nodes.length &&
    e1.proof.prunedNodes.length === raw.nodes.length - compacted.nodes.length;
  record(
    "PD3",
    pd3,
    `rawNodeCount=${raw.nodes.length} compactedNodeCount=${compacted.nodes.length} pruned=${e1.proof.prunedNodes.length} (supersededStepTraces=${prunedSuperseded}, duplicateIntermediates=${prunedDuplicate}) genesisAnchorsRetained=${genesisKept} terminalArtifactDigestsRetained=${terminalsKept} (4/4) evidencePackRetained=${packKept} compactionRatio=${m1.compaction.compactionRatio}`,
  );

  // PD4: compacted DAG lineage + seal verification and compaction proof
  const compPos = new Map(compCheck.topologicalOrder.map((id, i) => [id, i]));
  const compOrderOk = compacted.nodes.every((n) =>
    n.parentIds.every((p) => (compPos.get(p) ?? Number.POSITIVE_INFINITY) < (compPos.get(n.nodeId) ?? -1)),
  );
  const proofOk = verifyCompactionProof(raw, compacted, e1.proof);
  const pd4 =
    compCheck.verified &&
    compOrderOk &&
    compCheck.nodeSealsVerified === compacted.nodes.length &&
    compCheck.dagRootSealSha256 === m1.compactedDag.dagRootSealSha256 &&
    proofOk &&
    sha64.test(e1.proof.compactionProofSha256) &&
    e1.proof.rawDagRootSealSha256 === rawCheck.dagRootSealSha256 &&
    e1.proof.compactedDagRootSealSha256 === compCheck.dagRootSealSha256 &&
    e1.proof.retainedAncestorRelationPreserved &&
    verifyProvenanceDagManifestSeal(m1);
  record(
    "PD4",
    pd4,
    `compactedSealsVerified=${compCheck.nodeSealsVerified}/${compacted.nodes.length} compactedEdges=${compCheck.edgeCount} orderRespectsEdges=${compOrderOk} compactedDagRootSealSha256=${String(compCheck.dagRootSealSha256)} compactionProofSha256=${e1.proof.compactionProofSha256} proofReverified=${proofOk} ancestorRelationPreserved=${e1.proof.retainedAncestorRelationPreserved} rewiredEdges=${e1.proof.rewiredEdges.length}`,
  );

  // PD5-PD8: fault probes
  const probes = runProvenanceFaultProbes(buildArtifactProvenanceDag().dag);
  const probeChecks: readonly [string, string, string][] = [
    ["PD5", "CYCLE_INJECTION", "CYCLE_DETECTED"],
    ["PD6", "ORPHAN_PARENT_REFERENCE", "ORPHAN_PARENT_REFERENCE"],
    ["PD7", "PAYLOAD_DIGEST_TAMPER", "NODE_SEAL_MISMATCH"],
    ["PD8", "LOSSY_COMPACTION_ATTEMPT", "LOSSY_COMPACTION_FORBIDDEN"],
  ];
  for (const [id, probeId, expected] of probeChecks) {
    const p = probes.find((x) => x.probeId === probeId);
    const m = m1.faultProbes.find((x) => x.probeId === probeId);
    const ok = p !== undefined && m !== undefined && p.rejectedFailClosed && p.observedReason === expected && m.rejectedFailClosed;
    const detail = p ? p.detail : "probe missing";
    record(id, ok, `${probeId}: expected=${expected} observed=${String(p?.observedReason)} rejectedFailClosed=${String(p?.rejectedFailClosed)} (${detail.length > 140 ? detail.slice(0, 140) + "..." : detail})`);
  }
  // extra structural sanity: explicit lossy request on genesis anchor also rejected
  const genesisLossy = compactProvenanceDag(raw, { requestedPruneNodeIds: ["genesis:canonical-archive-root"] });
  if (genesisLossy.accepted || genesisLossy.rejectionReason !== "LOSSY_COMPACTION_FORBIDDEN") {
    record("PD8", false, "genesis-anchor prune request was not rejected");
  }

  // PD9: honesty boundaries + banned terms
  const h = m1.honestyPosture;
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["ts-any", /(?:[:<]\s*any\b|\bas\s+any\b|\bany\[\])/],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) hits.push(`${rel}:${label}`);
    }
    if (new RegExp("roe|misdiag" + "nos|global-snapshot|" + "/" + "global/", "i").test(rel)) hits.push(`${rel}:protected-path`);
  }
  const pd9 =
    h.substrateStatus === "CPU_LIVE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    h.claimedAchievedSavings === false &&
    h.gpuTpuStatus === "NOT_AVAILABLE" &&
    h.physicalBoardStatus === "needs real board" &&
    M274_HONESTY_FOOTER === EXPECTED_FOOTER &&
    m1.honestyFooter === EXPECTED_FOOTER &&
    hits.length === 0;
  record(
    "PD9",
    pd9,
    `substrate=${h.substrateStatus} virtualSilicon=${h.virtualSiliconMode} evidenceOnly=${h.evidenceOnly} canOverrideCpuGate=${h.canOverrideCpuGate} customerSavings=${h.customerSavingsStatus} footerMatch=${m1.honestyFooter === EXPECTED_FOOTER} banned/any hits=${hits.length}${hits.length ? " (" + hits.join(", ") + ")" : ""}`,
  );

  // PD10: determinism + zero existing-file modification
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set(NEW_FILES);
  const unexpected: string[] = [];
  for (const line of statusOut.split("\n").filter((l) => l.trim().length > 0)) {
    const p = line.slice(3).trim();
    const code = line.slice(0, 2).trim();
    if (!allowed.has(p) || (code !== "??" && code !== "A")) unexpected.push(line.trim());
  }
  const diffExisting = execSync("git diff --name-only HEAD", { cwd: repoRoot, encoding: "utf8" }).trim();
  const deterministic =
    m1.provenanceDagManifestSha256 === e2.manifest.provenanceDagManifestSha256 &&
    m1.rawDag.dagRootSealSha256 === e2.manifest.rawDag.dagRootSealSha256 &&
    m1.compactedDag.dagRootSealSha256 === e2.manifest.compactedDag.dagRootSealSha256 &&
    m1.compaction.compactionProofSha256 === e2.manifest.compaction.compactionProofSha256 &&
    sha64.test(m1.provenanceDagManifestSha256);
  record(
    "PD10",
    deterministic && unexpected.length === 0 && diffExisting.length === 0,
    `provenanceDagManifestSha256 run1=${m1.provenanceDagManifestSha256} run2=${e2.manifest.provenanceDagManifestSha256} identical=${deterministic}; unexpected paths=${unexpected.length}; modified existing=${diffExisting.length === 0 ? 0 : diffExisting}`,
  );

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nM274 Verification Summary: ${passedCount}/${results.length} PASS`);
  console.log(`provenanceDagManifestSha256=${m1.provenanceDagManifestSha256}`);
  console.log(
    `raw: nodes=${raw.nodes.length} rootSeal=${m1.rawDag.dagRootSealSha256} | compacted: nodes=${compacted.nodes.length} rootSeal=${m1.compactedDag.dagRootSealSha256} | compactionProofSha256=${m1.compaction.compactionProofSha256}`,
  );
  if (passedCount !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M274 check script failed:", err);
  process.exit(1);
}
