/**
 * M360 verification suite (WL360_1-WL360_10): Agent-Workload Loop Merkle Lineage &
 * Tamper-Evident Audit Chain. PR 13 of 20 in the M348-M367 Agent-Acquired Distributed
 * Workload Loop. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M360_CONTRACT,
  M360_HONESTY,
  M360_LINK_COUNT,
  M360_PINNED_PARENT_FABRIC_MERKLE_ROOT,
  M360_PUBLISHED_REGISTRY,
  buildM360WorkloadLoopMerkleLineage,
  buildM360WorkloadLoopMerkleLineageManifest,
  canonicalJson,
  computeM360LinkHashSha256,
  computeM360MerkleRoot,
  liveM340FabricMerkleRoot,
  resolveM360Milestones,
  sha256Hex,
  trackedOnOriginMain,
  verifyWorkloadLoopChain,
  verifyWorkloadLoopInclusionProof,
  type M360InclusionProof,
  type M360LineageLink,
  type M360WorkloadLoopMerkleLineage,
} from "../src/lib/agent-workload-loop/m360-workload-loop-merkle-lineage";

const ROOT = process.cwd();
const M360_FILES = [
  "src/lib/agent-workload-loop/m360-workload-loop-merkle-lineage.ts",
  "scripts/check-m360-workload-loop-merkle-lineage.ts",
];
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
  ".github/workflows/",
];
const HEX64 = /^[0-9a-f]{64}$/;

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}
function flipHex(h: string): string {
  return (h[0] === "0" ? "1" : "0") + h.slice(1);
}
type PlainLineage = Omit<M360WorkloadLoopMerkleLineage, "buildInclusionProof">;
function plain(l: M360WorkloadLoopMerkleLineage): PlainLineage {
  return JSON.parse(JSON.stringify({ ...l, buildInclusionProof: undefined })) as PlainLineage;
}
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Re-seals a mutated chain: recomputes every link hash forward from the parent anchor, the tip and the Merkle root. */
function reseal(c: PlainLineage): void {
  let prev = c.parentFabricMerkleRootSha256;
  for (const link of c.links) {
    link.prevLinkHashSha256 = prev;
    link.linkHashSha256 = computeM360LinkHashSha256(link);
    prev = link.linkHashSha256;
  }
  c.chainTipSha256 = prev;
  c.merkleRootSha256 = computeM360MerkleRoot(c.links.map((l) => l.linkHashSha256));
  c.inclusionProofs = undefined as unknown as M360InclusionProof[];
  delete (c as unknown as Record<string, unknown>).inclusionProofs;
}

interface ProbeResult {
  probeId: string;
  kind: string;
  linkIndex: number | null;
  caught: boolean;
  rejectionCodes: readonly string[];
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const manifest = await buildM360WorkloadLoopMerkleLineageManifest();
  const lineage = await buildM360WorkloadLoopMerkleLineage();
  const resolved = await resolveM360Milestones();

  // WL360_1: contract, registry, 12 ordered links
  assert.equal(manifest.contract, M360_CONTRACT);
  assert.equal(M360_PUBLISHED_REGISTRY.length, 12);
  assert.equal(lineage.links.length, M360_LINK_COUNT);
  lineage.links.forEach((l, i) => {
    assert.equal(l.index, i, "WL360_1 index " + i);
    assert.equal(l.milestoneId, "M" + (348 + i), "WL360_1 milestone order " + i);
    assert.equal(l.contractId, M360_PUBLISHED_REGISTRY[i].contractId);
    assert.match(l.linkHashSha256, HEX64);
  });
  const stages = new Set(lineage.links.map((l) => l.stage));
  for (const s of ["INTAKE", "CONSTRAINT_DISCOVERY", "STRATEGY_SELECTION", "RECURSIVE_VERIFIED_IMPROVEMENT", "PLAYBOOK_REUSE"]) {
    assert.ok(stages.has(s), "WL360_1 stage present " + s);
  }
  results.WL360_1 = "PASS";
  console.log("WL360_1 PASS: contract " + M360_CONTRACT + "; 12 ordered links M348..M359 across Intake -> Constraint Discovery -> Strategy Selection -> Recursive Verified Improvement -> Playbook Reuse");

  // WL360_2: live M340 parent anchor + prev-hash continuity
  const liveParent = liveM340FabricMerkleRoot();
  assert.equal(liveParent, M360_PINNED_PARENT_FABRIC_MERKLE_ROOT, "WL360_2 live M340 root pinned");
  assert.equal(lineage.parentFabricMerkleRootSha256, liveParent);
  assert.equal(lineage.links[0].prevLinkHashSha256, liveParent, "WL360_2 genesis anchored to M340 root");
  for (let i = 1; i < lineage.links.length; i++) {
    assert.equal(lineage.links[i].prevLinkHashSha256, lineage.links[i - 1].linkHashSha256, "WL360_2 prev continuity " + i);
  }
  lineage.links.forEach((l) => assert.equal(computeM360LinkHashSha256(l), l.linkHashSha256, "WL360_2 link hash " + l.milestoneId));
  assert.equal(lineage.chainTipSha256, lineage.links[11].linkHashSha256);
  results.WL360_2 = "PASS";
  console.log("WL360_2 PASS: parentFabricMerkleRootSha256 = live M340 merkleRootSha256 " + liveParent + "; 12/12 prev-hash links continuous; chainTipSha256=" + lineage.chainTipSha256);

  // WL360_3: verification source honesty + live digest recomputation
  const resolutionSummary: string[] = [];
  for (const r of resolved) {
    const tracked = trackedOnOriginMain(r.modulePath);
    assert.equal(r.trackedOnOriginMain, tracked);
    assert.equal(r.verificationSource, tracked ? "LIVE_IMPORTED_ON_MAIN" : "PUBLISHED_OPEN_PR_SEAL", "WL360_3 source " + r.milestoneId);
    const link = lineage.links[r.index];
    assert.equal(link.verificationSource, r.verificationSource);
    assert.equal(link.publishedManifestSha256, M360_PUBLISHED_REGISTRY[r.index].publishedManifestSha256);
    assert.equal(link.artifactManifestSha256, M360_PUBLISHED_REGISTRY[r.index].publishedManifestSha256, "WL360_3 digest equals published seal " + r.milestoneId);
    if (tracked) {
      assert.ok(r.liveManifestSha256 !== null, "WL360_3 live digest recomputed " + r.milestoneId);
      assert.equal(r.liveManifestSha256, r.publishedManifestSha256, "WL360_3 live digest matches published " + r.milestoneId);
    } else {
      assert.equal(r.liveManifestSha256, null, "WL360_3 unmerged module not imported " + r.milestoneId);
    }
    resolutionSummary.push(r.milestoneId + ":" + (tracked ? "LIVE" : "SEAL"));
  }
  const libText = readFileSync(path.join(ROOT, M360_FILES[0]), "utf8");
  const staticImports = [...libText.matchAll(/^import[\s\S]*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
  for (const imp of staticImports) {
    if (imp.startsWith("node:")) continue;
    const rel = path.posix.normalize(path.posix.join("src/lib/agent-workload-loop", imp)) + ".ts";
    assert.ok(trackedOnOriginMain(rel), "WL360_3 static import must be on origin/main: " + imp);
  }
  results.WL360_3 = "PASS";
  console.log("WL360_3 PASS: verification sources " + resolutionSummary.join(", ") + "; every live-imported digest recomputed and equal to its published seal; static imports limited to modules on origin/main");

  // WL360_4: Merkle root + 12 inclusion proofs
  const leaves = lineage.links.map((l) => l.linkHashSha256);
  assert.equal(lineage.merkleRootSha256, computeM360MerkleRoot(leaves));
  assert.equal(lineage.inclusionProofs.length, 12);
  let proofsOk = 0;
  for (let i = 0; i < 12; i++) {
    const p = lineage.buildInclusionProof(i);
    assert.deepEqual(p, lineage.inclusionProofs[i], "WL360_4 buildInclusionProof(" + i + ") matches stored proof");
    assert.equal(p.leafLinkHashSha256, leaves[i]);
    const v = verifyWorkloadLoopInclusionProof(p, lineage.merkleRootSha256);
    assert.equal(v.valid, true, "WL360_4 proof " + i + " valid: " + v.rejectionCodes.join(","));
    proofsOk++;
  }
  assert.throws(() => lineage.buildInclusionProof(12));
  assert.throws(() => lineage.buildInclusionProof(-1));
  assert.equal(manifest.inclusionProofsVerified, 12);
  results.WL360_4 = "PASS";
  console.log("WL360_4 PASS: binary SHA-256 Merkle root " + lineage.merkleRootSha256 + " (leaf:/node: domain separation, odd node promoted unchanged); inclusion proofs verified " + proofsOk + "/12");

  // WL360_5: chain verifies; malformed inputs rejected
  const base = plain(lineage);
  const okChain = await verifyWorkloadLoopChain(base);
  assert.equal(okChain.valid, true, "WL360_5 canonical chain valid: " + okChain.rejectionCodes.join(","));
  assert.equal(manifest.chainVerification.valid, true);
  for (const bad of [null, undefined, 42, "chain", [], {}, { links: "x" }]) {
    const v = await verifyWorkloadLoopChain(bad);
    assert.equal(v.valid, false, "WL360_5 malformed rejected");
  }
  results.WL360_5 = "PASS";
  console.log("WL360_5 PASS: canonical lineage verifies fail-closed-clean; malformed lineage inputs rejected");

  // WL360_6: exhaustive chain tamper suite
  const chainProbes: ProbeResult[] = [];
  const runChainProbe = async (probeId: string, kind: string, linkIndex: number | null, mutated: unknown): Promise<void> => {
    const v = await verifyWorkloadLoopChain(mutated);
    chainProbes.push({ probeId, kind, linkIndex, caught: v.valid === false && v.rejectionCodes.length > 0, rejectionCodes: v.rejectionCodes });
  };
  const fieldMutations: { field: string; mutate: (l: M360LineageLink, i: number) => void }[] = [
    { field: "artifactManifestSha256", mutate: (l) => { l.artifactManifestSha256 = flipHex(l.artifactManifestSha256); } },
    { field: "publishedManifestSha256", mutate: (l) => { l.publishedManifestSha256 = flipHex(l.publishedManifestSha256); } },
    { field: "stage", mutate: (l) => { l.stage = l.stage === "INTAKE" ? "PLAYBOOK_REUSE" : "INTAKE"; } },
    { field: "prevLinkHashSha256", mutate: (l) => { l.prevLinkHashSha256 = flipHex(l.prevLinkHashSha256); } },
    { field: "linkHashSha256", mutate: (l) => { l.linkHashSha256 = flipHex(l.linkHashSha256); } },
    { field: "index", mutate: (l) => { l.index = l.index + 100; } },
    { field: "milestoneId", mutate: (l) => { l.milestoneId = l.milestoneId === "M399" ? "M398" : "M399"; } },
    { field: "contractId", mutate: (l) => { l.contractId = l.contractId + "-forged"; } },
    { field: "verificationSource", mutate: (l) => { l.verificationSource = l.verificationSource === "LIVE_IMPORTED_ON_MAIN" ? "PUBLISHED_OPEN_PR_SEAL" : "LIVE_IMPORTED_ON_MAIN"; } },
    { field: "provenance", mutate: (l) => { l.provenance = l.provenance === "CPU_LIVE" ? "SIMULATION_ONLY" : "CPU_LIVE"; } },
    { field: "evidenceOnly", mutate: (l) => { l.evidenceOnly = !l.evidenceOnly; } },
    { field: "canOverrideCpuGate", mutate: (l) => { l.canOverrideCpuGate = true; } },
  ];
  for (let i = 0; i < 12; i++) {
    for (const fm of fieldMutations) {
      const c = clone(base);
      fm.mutate(c.links[i], i);
      await runChainProbe("CHAIN_" + fm.field + "_" + i, "SINGLE_FIELD", i, c);
      const r = clone(base);
      fm.mutate(r.links[i], i);
      if (fm.field === "linkHashSha256") {
        // A stored link hash is derived, so "resealing" it means propagating the forged hash forward
        // into the next prev-hash (recomputing later links), the tip and the Merkle root.
        let prev = r.links[i].linkHashSha256;
        for (let k = i + 1; k < r.links.length; k++) {
          r.links[k].prevLinkHashSha256 = prev;
          r.links[k].linkHashSha256 = computeM360LinkHashSha256(r.links[k]);
          prev = r.links[k].linkHashSha256;
        }
        r.chainTipSha256 = prev;
        r.merkleRootSha256 = computeM360MerkleRoot(r.links.map((l) => l.linkHashSha256));
        delete (r as unknown as Record<string, unknown>).inclusionProofs;
      } else if (fm.field !== "prevLinkHashSha256") reseal(r);
      else {
        // reseal would overwrite prev; recompute this link and forward links from the forged prev instead
        let prev = r.links[i].prevLinkHashSha256;
        for (let k = i; k < r.links.length; k++) {
          if (k > i) r.links[k].prevLinkHashSha256 = prev;
          r.links[k].linkHashSha256 = computeM360LinkHashSha256(r.links[k]);
          prev = r.links[k].linkHashSha256;
        }
        r.chainTipSha256 = prev;
        r.merkleRootSha256 = computeM360MerkleRoot(r.links.map((l) => l.linkHashSha256));
        delete (r as unknown as Record<string, unknown>).inclusionProofs;
      }
      await runChainProbe("CHAIN_" + fm.field + "_RESEALED_" + i, "SINGLE_FIELD_RESEALED", i, r);
    }
    // parent anchor tamper per link position: forge link prev to a different anchor value
    const pa = clone(base);
    pa.links[i].prevLinkHashSha256 = M360_PINNED_PARENT_FABRIC_MERKLE_ROOT === pa.links[i].prevLinkHashSha256 ? "0".repeat(64) : M360_PINNED_PARENT_FABRIC_MERKLE_ROOT;
    await runChainProbe("CHAIN_parent_anchor_link_" + i, "PARENT_ANCHOR", i, pa);
    // truncation: drop link i
    const tr = clone(base);
    tr.links.splice(i, 1);
    await runChainProbe("CHAIN_truncation_drop_" + i, "TRUNCATION", i, tr);
    // duplication: duplicate link i
    const du = clone(base);
    du.links.splice(i, 0, clone(du.links[i]));
    await runChainProbe("CHAIN_duplication_" + i, "DUPLICATION", i, du);
    // reordering: swap link i with next (wrap to 0)
    const ro = clone(base);
    const j = (i + 1) % 12;
    const tmp = ro.links[i];
    ro.links[i] = ro.links[j];
    ro.links[j] = tmp;
    await runChainProbe("CHAIN_reorder_swap_" + i + "_" + j, "REORDERING", i, ro);
    const rr = clone(ro);
    reseal(rr);
    await runChainProbe("CHAIN_reorder_swap_resealed_" + i + "_" + j, "REORDERING_RESEALED", i, rr);
  }
  // global structural probes
  const parentFlip = clone(base);
  parentFlip.parentFabricMerkleRootSha256 = flipHex(parentFlip.parentFabricMerkleRootSha256);
  await runChainProbe("CHAIN_parent_anchor_flip", "PARENT_ANCHOR", null, parentFlip);
  const parentFlipResealed = clone(parentFlip);
  reseal(parentFlipResealed);
  await runChainProbe("CHAIN_parent_anchor_flip_resealed", "PARENT_ANCHOR", null, parentFlipResealed);
  const parentZero = clone(base);
  parentZero.parentFabricMerkleRootSha256 = "0".repeat(64);
  reseal(parentZero);
  await runChainProbe("CHAIN_parent_anchor_zero_resealed", "PARENT_ANCHOR", null, parentZero);
  const reversed = clone(base);
  reversed.links.reverse();
  await runChainProbe("CHAIN_reversed", "REORDERING", null, reversed);
  const empty = clone(base);
  empty.links = [];
  await runChainProbe("CHAIN_empty", "TRUNCATION", null, empty);
  const tipFlip = clone(base);
  tipFlip.chainTipSha256 = flipHex(tipFlip.chainTipSha256);
  await runChainProbe("CHAIN_tip_flip", "TIP", null, tipFlip);
  const rootFlip = clone(base);
  rootFlip.merkleRootSha256 = flipHex(rootFlip.merkleRootSha256);
  await runChainProbe("CHAIN_merkle_root_flip", "MERKLE_ROOT", null, rootFlip);
  const contractFlip = clone(base);
  contractFlip.contract = contractFlip.contract + "-forged";
  await runChainProbe("CHAIN_contract_flip", "CONTRACT", null, contractFlip);
  const proofSwap = clone(base);
  const p0 = proofSwap.inclusionProofs[0];
  proofSwap.inclusionProofs[0] = proofSwap.inclusionProofs[1];
  proofSwap.inclusionProofs[1] = p0;
  await runChainProbe("CHAIN_inclusion_proofs_swapped", "INCLUSION_PROOFS", null, proofSwap);
  const proofDrop = clone(base);
  proofDrop.inclusionProofs.pop();
  await runChainProbe("CHAIN_inclusion_proof_dropped", "INCLUSION_PROOFS", null, proofDrop);
  const gpuClaim = clone(base);
  gpuClaim.links[3].provenance = "GPU_LIVE";
  await runChainProbe("CHAIN_gpu_live_claim", "HONESTY", 3, gpuClaim);

  const chainCaught = chainProbes.filter((p) => p.caught).length;
  const missedChain = chainProbes.filter((p) => !p.caught).map((p) => p.probeId);
  assert.ok(chainProbes.length >= 120, "WL360_6 >= 120 chain tamper probes, got " + chainProbes.length);
  assert.equal(chainCaught, chainProbes.length, "WL360_6 all chain tamper probes caught; missed: " + missedChain.join(","));
  results.WL360_6 = "PASS";
  console.log("WL360_6 PASS: " + chainCaught + "/" + chainProbes.length + " chain tamper probes caught fail-closed (per-link manifest digest, published seal, stage, prev-hash, link hash, index, milestone, contract, verification source, provenance, evidenceOnly, override flag; plain + resealed; parent anchor; truncation; reordering; duplication; structural)");

  // WL360_7: inclusion proof tamper suite
  const proofProbes: ProbeResult[] = [];
  const runProofProbe = (probeId: string, kind: string, linkIndex: number, proof: unknown, expectedRoot: unknown): void => {
    const v = verifyWorkloadLoopInclusionProof(proof, expectedRoot);
    proofProbes.push({ probeId, kind, linkIndex, caught: v.valid === false && v.rejectionCodes.length > 0, rejectionCodes: v.rejectionCodes });
  };
  for (let i = 0; i < 12; i++) {
    const good = lineage.inclusionProofs[i];
    assert.ok(good.steps.length >= 1, "WL360_7 proof has steps " + i);
    const root = lineage.merkleRootSha256;
    const leaf = clone(good);
    leaf.leafLinkHashSha256 = flipHex(leaf.leafLinkHashSha256);
    runProofProbe("PROOF_leaf_hash_" + i, "LEAF_HASH", i, leaf, root);
    const otherLeaf = clone(good);
    otherLeaf.leafLinkHashSha256 = leaves[(i + 1) % 12];
    runProofProbe("PROOF_leaf_hash_other_link_" + i, "LEAF_HASH", i, otherLeaf, root);
    for (let s = 0; s < good.steps.length; s++) {
      const sib = clone(good);
      sib.steps[s].siblingSha256 = flipHex(sib.steps[s].siblingSha256);
      runProofProbe("PROOF_sibling_hash_" + i + "_" + s, "SIBLING_HASH", i, sib, root);
      const side = clone(good);
      side.steps[s].position = side.steps[s].position === "left" ? "right" : "left";
      runProofProbe("PROOF_sibling_side_" + i + "_" + s, "SIBLING_SIDE", i, side, root);
    }
    const rootProof = clone(good);
    rootProof.merkleRootSha256 = flipHex(rootProof.merkleRootSha256);
    runProofProbe("PROOF_root_hash_in_proof_" + i, "ROOT_HASH", i, rootProof, root);
    runProofProbe("PROOF_expected_root_hash_" + i, "ROOT_HASH", i, clone(good), flipHex(root));
    const trunc = clone(good);
    trunc.steps.pop();
    runProofProbe("PROOF_truncated_path_" + i, "TRUNCATED_PATH", i, trunc, root);
    const truncAll = clone(good);
    truncAll.steps = [];
    runProofProbe("PROOF_empty_path_" + i, "TRUNCATED_PATH", i, truncAll, root);
    const extra = clone(good);
    extra.steps.push({ siblingSha256: good.steps[0].siblingSha256, position: "right" });
    runProofProbe("PROOF_extra_sibling_" + i, "EXTRA_SIBLING", i, extra, root);
    const idxShift = clone(good);
    idxShift.leafIndex = (i + 1) % 12;
    runProofProbe("PROOF_leaf_index_shift_" + i, "LEAF_INDEX", i, idxShift, root);
    const countBad = clone(good);
    countBad.leafCount = 11;
    runProofProbe("PROOF_leaf_count_" + i, "LEAF_COUNT", i, countBad, root);
    const msBad = clone(good);
    msBad.milestoneId = "M" + (348 + ((i + 1) % 12));
    runProofProbe("PROOF_milestone_" + i, "MILESTONE", i, msBad, root);
    const swappedProof = clone(lineage.inclusionProofs[(i + 1) % 12]);
    if ((i + 1) % 12 !== i) runProofProbe("PROOF_other_milestone_proof_" + i, "PROOF_SWAP", i, { ...swappedProof, leafIndex: i, milestoneId: good.milestoneId }, root);
    runProofProbe("PROOF_not_object_" + i, "MALFORMED", i, null, root);
  }
  const proofCaught = proofProbes.filter((p) => p.caught).length;
  const missedProof = proofProbes.filter((p) => !p.caught).map((p) => p.probeId);
  assert.ok(proofProbes.length >= 60, "WL360_7 >= 60 inclusion proof tamper probes, got " + proofProbes.length);
  assert.equal(proofCaught, proofProbes.length, "WL360_7 all proof tamper probes caught; missed: " + missedProof.join(","));
  results.WL360_7 = "PASS";
  console.log("WL360_7 PASS: " + proofCaught + "/" + proofProbes.length + " inclusion-proof tamper probes caught fail-closed (leaf hash, sibling hash, sibling side, root hash, truncated path, extra sibling, leaf index, leaf count, milestone, malformed)");

  // WL360_8: honesty boundary
  assert.equal(M360_HONESTY.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(M360_HONESTY.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(M360_HONESTY.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(M360_HONESTY.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(M360_HONESTY.cpuLiveAlwaysGoverns, true);
  assert.equal(M360_HONESTY.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(M360_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M360_HONESTY.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(M360_HONESTY.physicalBoardStatus, "needs real board");
  assert.equal(M360_HONESTY.lineageCanOverrideCpuGate, false);
  for (const l of lineage.links) assert.equal(l.canOverrideCpuGate, false);
  const m354 = lineage.links[6];
  assert.equal(m354.milestoneId, "M354");
  assert.equal(m354.provenance, "SIMULATION_ONLY");
  assert.equal(m354.evidenceOnly, true);
  results.WL360_8 = "PASS";
  console.log('WL360_8 PASS: honesty boundary intact (CPU_LIVE_SOLE_LIVE, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly, canOverrideCpuGate false, physical chip NOT_ESTABLISHED, acquisition gate LOCKED_0_OF_5, customer savings UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // WL360_9: additive scope, banned terms, frozen paths, sealed ACV scripts
  const bannedPatterns = [
    { label: "banned-word-L", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-D", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-P", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "banned-any-type", re: new RegExp(":\\s*an" + "y\\b|\\bas\\s+an" + "y\\b|<an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M360_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL360_9 file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL360_9 pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL360_9 protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M360_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL360_9 protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M360_FILES].sort(), "WL360_9 diff allowlist exactly the 2 new M360 files: " + [...changed].join(","));
  }
  for (const [acv, sealed] of [[ACV_27_SCRIPT, ACV_27_SEALED_SHA256], [ACV_28_SCRIPT, ACV_28_SEALED_SHA256]] as const) {
    assert.match(sealed, HEX64);
    const diff = git("diff --name-only origin/main -- " + acv).trim();
    assert.equal(diff, "", "WL360_9 sealed ACV script untouched " + acv);
  }
  results.WL360_9 = "PASS";
  console.log("WL360_9 PASS: banned-term scan clean; " + (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "diff is exactly the 2 new M360 files") + "; sealed ACV-2.7/ACV-2.8 scripts untouched");

  // WL360_10: determinism
  const second = await buildM360WorkloadLoopMerkleLineageManifest();
  const d1 = manifest.m360WorkloadLoopMerkleLineageManifestSha256;
  const d2 = second.m360WorkloadLoopMerkleLineageManifestSha256;
  assert.equal(d1, d2, "WL360_10 manifest digest stable");
  assert.equal(manifest.merkleRootSha256, second.merkleRootSha256, "WL360_10 merkle root stable");
  assert.equal(manifest.chainTipSha256, second.chainTipSha256, "WL360_10 chain tip stable");
  const body1: Record<string, unknown> = { ...manifest };
  delete body1.m360WorkloadLoopMerkleLineageManifestSha256;
  assert.equal(sha256Hex(canonicalJson(body1)), d1, "WL360_10 manifest digest recomputes");
  const rebuilt = await buildM360WorkloadLoopMerkleLineage();
  assert.equal(rebuilt.merkleRootSha256, lineage.merkleRootSha256);
  results.WL360_10 = "PASS";
  console.log("WL360_10 PASS: builder run twice produced byte-identical m360WorkloadLoopMerkleLineageManifestSha256=" + d1 + (regressionMode ? " (AETHEL_MILESTONE_REGRESSION=1)" : ""));

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log(JSON.stringify({
    milestone: "M360",
    checks: results,
    passed: passed + "/10",
    originMainTip: git("rev-parse --short origin/main").trim(),
    parentFabricMerkleRootSha256: lineage.parentFabricMerkleRootSha256,
    verificationSources: resolutionSummary,
    liveImportedCount: manifest.liveImportedCount,
    publishedOpenPrSealCount: manifest.publishedOpenPrSealCount,
    linkCount: lineage.links.length,
    inclusionProofsVerified: proofsOk + "/12",
    chainTamperProbes: chainCaught + "/" + chainProbes.length,
    inclusionProofTamperProbes: proofCaught + "/" + proofProbes.length,
    merkleRootSha256: lineage.merkleRootSha256,
    chainTipSha256: lineage.chainTipSha256,
    m360WorkloadLoopMerkleLineageManifestSha256: d1,
    regressionMode,
  }, null, 2));
  console.log("merkleRootSha256: " + lineage.merkleRootSha256);
  console.log("chainTipSha256: " + lineage.chainTipSha256);
  console.log("m360WorkloadLoopMerkleLineageManifestSha256: " + d1);
  console.log("RESULT: WL360_1-WL360_10 " + passed + "/10 PASS");
  if (passed !== 10) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
