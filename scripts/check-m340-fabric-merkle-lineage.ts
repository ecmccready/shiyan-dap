/**
 * M340 verification suite (ML1-ML10): Distributed Fabric Merkle Lineage & Tamper-Evident Audit Chain.
 * PR 13 of 20 in the M328-M347 Distributed Compute Fabric rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M340_AUDITED_FIELDS,
  M340_CONTRACT,
  M340_GENESIS_PREV_SHA256,
  M340_HONESTY,
  M340_PUBLISHED_REGISTRY,
  buildM340FabricMerkleLineageReport,
  buildM340LineageChain,
  buildMerkleInclusionProof,
  canonicalJson,
  computeLinkSha256,
  computeM340MerkleRoot,
  runM340MerkleProofProbes,
  runM340TamperAudit,
  sha256Hex,
  validateM340LineageChain,
  verifyMerkleInclusionProof,
  type M340LineageChain,
} from "../src/lib/distributed-fabric/m340-fabric-merkle-lineage";

const ROOT = process.cwd();
const M340_FILES = [
  "src/lib/distributed-fabric/m340-fabric-merkle-lineage.ts",
  "scripts/check-m340-fabric-merkle-lineage.ts",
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
const PUBLISHED: Record<string, string> = {
  M328: "863b9b0f2201d3c8d74824c5c870f4606d3ab6e4d3c17b6edcca66fda73761a7",
  M329: "10c9b2c231e10c67ce9be6e72a298edc150b30c2998de9e845985ec047d8b773",
  M330: "c9abd203b37446aa4a7c53c4212de5318dc97262ee148fa63a7cd3a00178a427",
  M331: "b14a84d0a6b2c6cff9fecf2278450608cc19f452bbec145e1570d45fbd104ce3",
  M332: "491b288b878ecb2757fa4767dc0c6985c107a337b74226e4f6de1e3c650ac6a6",
  M333: "01d6fa2e1ae2d84e405662d9799eefb077b0ce86f6735ac6f58ca26ec1731323",
  M334: "6909abfdd83596fa93aada119d5f71058d02d2e87360b4609c0053450a952508",
  M335: "717d7c655f32206ffd8d603a7e2112d684d3c394d1ba0b52bfcca589ff4d20d5",
  M336: "15d704517818bfdf9e80b555daa87a973be7c142dcd596a085dda398d82c2d22",
  M337: "5263e9a474883bb49862cfdb262e4ce2dcf41a92a16fdc6ed7e51e4fc856cfcf",
  M338: "b75d83daab4843e72c66dad3fe1e855a214b57eac2bd718c3eff9608b0b6ba59",
  M339: "29d8b7051751ec64ac004740b62449a0f776b3eb8985957181ed6a660ba3bb84",
};

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function clone(c: M340LineageChain): M340LineageChain {
  return JSON.parse(JSON.stringify(c)) as M340LineageChain;
}

function main(): void {
  const results: Record<string, string> = {};
  const report = buildM340FabricMerkleLineageReport();
  const chain = report.chain;
  const links = chain.links;

  // ML1
  assert.equal(M340_CONTRACT, "aethel.distributed-fabric.m340-fabric-merkle-lineage/1", "ML1: contract");
  assert.equal(report.contract, M340_CONTRACT);
  assert.equal(chain.contract, M340_CONTRACT);
  assert.equal(links.length, 12, "ML1: 12 links");
  assert.equal(M340_PUBLISHED_REGISTRY.length, 12);
  let prev = M340_GENESIS_PREV_SHA256;
  links.forEach((l, i) => {
    const mid = "M" + (328 + i);
    assert.equal(l.index, i, "ML1: index " + i);
    assert.equal(l.milestoneId, mid, "ML1: milestone " + mid);
    assert.equal(l.contractId, "aethel.distributed-fabric." + l.contractId.split(".")[2], "ML1: contract namespace");
    assert.ok(l.contractId.startsWith("aethel.distributed-fabric.m" + (328 + i) + "-"), "ML1: contract id matches milestone");
    assert.match(l.artifactManifestSha256, HEX64, "ML1: hex digest " + mid);
    assert.equal(l.artifactManifestSha256, PUBLISHED[mid], "ML1: published digest " + mid);
    assert.equal(l.prevLinkSha256, prev, "ML1: prev linkage " + mid);
    assert.equal(l.linkSha256, computeLinkSha256(l), "ML1: link hash " + mid);
    assert.match(l.linkSha256, HEX64);
    prev = l.linkSha256;
  });
  assert.equal(links[0].prevLinkSha256, "0".repeat(64), "ML1: genesis");
  assert.equal(chain.tipLinkSha256, links[11].linkSha256, "ML1: tip");
  assert.equal(report.chainValidation.valid, true, "ML1: chain validates " + report.chainValidation.rejectionCodes.join(","));
  results.ML1 = "PASS";
  console.log(
    "ML1 PASS: contract " + M340_CONTRACT + "; 12-link chain M328-M339 with exact published 64-hex manifest digests; genesis " +
      links[0].prevLinkSha256.slice(0, 8) + "... -> tip " + chain.tipLinkSha256.slice(0, 16) + "... hash linkage intact",
  );

  // ML2
  const leaves = links.map((l) => l.linkSha256);
  const root = computeM340MerkleRoot(leaves);
  assert.equal(chain.merkleRootSha256, root, "ML2: root");
  assert.equal(report.merkleRootSha256, root);
  assert.match(root, HEX64);
  // Independent recomputation of domain separation.
  const leafHashes = leaves.map((h) => sha256Hex("leaf:" + h));
  assert.notEqual(leafHashes[0], leaves[0], "ML2: leaf domain separation");
  assert.notEqual(sha256Hex("node:" + leafHashes[0] + ":" + leafHashes[1]), sha256Hex(leafHashes[0] + leafHashes[1]), "ML2: node domain separation");
  let verified = 0;
  for (let i = 0; i < leaves.length; i++) {
    const proof = buildMerkleInclusionProof(leaves, i);
    assert.deepEqual(proof, report.inclusionProofs[i], "ML2: proof deterministic " + i);
    assert.equal(proof.leafIndex, i);
    assert.equal(proof.leafCount, 12);
    assert.equal(verifyMerkleInclusionProof(leaves[i], proof, root), true, "ML2: inclusion proof " + i);
    verified++;
  }
  assert.equal(verified, 12);
  assert.equal(report.inclusionProofsVerified, 12);
  assert.equal(report.merkleProofProbes.verifiedLeaves, 12);
  results.ML2 = "PASS";
  console.log("ML2 PASS: domain-separated binary Merkle root " + root + " (leaf: / node: prefixes, odd node promoted unchanged); inclusion proofs verified " + verified + "/12");

  // ML3
  const simIds = links.filter((l) => l.provenance === "SIMULATION_ONLY").map((l) => l.milestoneId);
  assert.deepEqual(simIds, ["M333", "M334", "M336"], "ML3: SIMULATION_ONLY links");
  for (const l of links) {
    assert.ok(["CPU_LIVE", "SIMULATION_ONLY", "MIXED_CPU_LIVE_AND_SIM_EVIDENCE"].includes(l.provenance), "ML3: provenance allowed " + l.milestoneId);
    assert.equal(l.canOverrideCpuGate, false, "ML3: no link overrides CPU gate " + l.milestoneId);
    if (l.provenance === "SIMULATION_ONLY" || l.provenance === "MIXED_CPU_LIVE_AND_SIM_EVIDENCE") {
      assert.equal(l.evidenceOnly, true, "ML3: evidenceOnly " + l.milestoneId);
    }
    assert.equal(/GPU_LIVE|TPU_LIVE|RDMA_LIVE/.test(l.provenance), false, "ML3: no GPU/RDMA live claim");
  }
  assert.deepEqual(links.filter((l) => l.provenance === "MIXED_CPU_LIVE_AND_SIM_EVIDENCE").map((l) => l.milestoneId), ["M335", "M337"]);
  assert.deepEqual(report.provenanceSummary, { cpuLiveLinks: 7, simulationOnlyLinks: 3, mixedLinks: 2, simulationOnlyMilestoneIds: ["M333", "M334", "M336"] });
  results.ML3 = "PASS";
  console.log(
    "ML3 PASS: provenance containment - SIMULATION_ONLY links " + simIds.join(", ") + " carry evidenceOnly true and canOverrideCpuGate false; MIXED links M335, M337 evidenceOnly true; 7 CPU_LIVE links; every link canOverrideCpuGate false; no GPU_LIVE/TPU_LIVE/RDMA_LIVE claim",
  );

  // ML4
  const audit = runM340TamperAudit();
  assert.equal(M340_AUDITED_FIELDS.length, 8);
  assert.equal(audit.singleFieldMutations, 96, "ML4: 96 single-field mutations");
  assert.equal(audit.singleFieldCaught, 96, "ML4: 96/96 caught");
  assert.equal(audit.resealedSingleFieldMutations, 96);
  assert.equal(audit.resealedSingleFieldCaught, 96, "ML4: resealed 96/96 caught");
  assert.ok(audit.structuralProbes >= 10, "ML4: structural probes");
  assert.equal(audit.structuralCaught, audit.structuralProbes);
  for (const kind of ["ST_LINK_REORDER", "ST_LINK_DROP_INTERIOR", "ST_MERKLE_ROOT_FORGED"]) {
    assert.ok(audit.probes.some((p) => p.probeId === kind && p.caught), "ML4: " + kind);
  }
  assert.equal(audit.probes.filter((p) => p.probeId.startsWith("ST_SIM_OVERRIDE_") && p.caught).length, 3);
  for (const p of audit.probes) {
    assert.equal(p.caught, true, "ML4: caught " + p.probeId);
    assert.ok(p.rejectionCodes.length > 0, "ML4: rejection code " + p.probeId);
  }
  assert.equal(audit.missedMutations, 0);
  assert.equal(audit.tamperDetectionRate, 1.0);
  assert.deepEqual(report.tamperAudit, audit);
  results.ML4 = "PASS";
  console.log(
    "ML4 PASS: exhaustive tamper audit caught " + audit.singleFieldCaught + "/" + audit.singleFieldMutations +
      " single-field mutations (12 links x 8 fields), " + audit.resealedSingleFieldCaught + "/" + audit.resealedSingleFieldMutations +
      " attacker-resealed single-field mutations, and " + audit.structuralCaught + "/" + audit.structuralProbes +
      " structural probes (reorder, drop, duplicate, append, forged root/tip, SIMULATION_ONLY override, GPU/TPU/RDMA relabel); total " +
      audit.totalCaught + "/" + audit.totalProbes + ", missedMutations " + audit.missedMutations + ", tamperDetectionRate " + audit.tamperDetectionRate.toFixed(1),
  );

  // ML5
  const pp = runM340MerkleProofProbes();
  assert.ok(pp.probes.length >= 48, "ML5: proof probes");
  for (const p of pp.probes) assert.equal(p.rejected, true, "ML5: rejected " + p.probeId);
  for (const prefix of ["PP_WRONG_LEAF_", "PP_FLIPPED_SIBLING_", "PP_WRONG_DIRECTION_", "PP_WRONG_ROOT_"]) {
    assert.ok(pp.probes.some((p) => p.probeId.startsWith(prefix)), "ML5: probe class " + prefix);
  }
  assert.equal(pp.allRejected, true);
  results.ML5 = "PASS";
  console.log("ML5 PASS: " + pp.probes.length + "/" + pp.probes.length + " Merkle inclusion proof tamper probes rejected fail-closed (wrong leaf, flipped sibling bit, wrong direction, wrong root, dropped step, wrong leaf index, internal node as leaf, malformed proof)");

  // ML6
  const malformed: { id: string; code: string; mutate: (c: M340LineageChain) => void }[] = [
    { id: "broken prevLinkSha256", code: "REJECTED_PREV_LINK_MISMATCH", mutate: (c) => { c.links[5].prevLinkSha256 = "a".repeat(64); } },
    { id: "duplicate milestoneId", code: "REJECTED_DUPLICATE_MILESTONE_ID", mutate: (c) => { c.links[6].milestoneId = c.links[5].milestoneId; } },
    { id: "wrong index", code: "REJECTED_INDEX_MISMATCH", mutate: (c) => { c.links[2].index = 7; } },
    { id: "non-hex digest", code: "REJECTED_NON_HEX_MANIFEST_DIGEST", mutate: (c) => { c.links[8].artifactManifestSha256 = "XYZ"; } },
    { id: "forged override", code: "REJECTED_CAN_OVERRIDE_CPU_GATE_FORBIDDEN", mutate: (c) => { c.links[5].canOverrideCpuGate = true; } },
    { id: "dropped link", code: "REJECTED_LINK_COUNT_MISMATCH", mutate: (c) => { c.links.splice(4, 1); } },
  ];
  const malformedOut: string[] = [];
  for (const m of malformed) {
    const c = clone(chain);
    m.mutate(c);
    const v = validateM340LineageChain(c);
    assert.equal(v.valid, false, "ML6: rejected " + m.id);
    assert.ok(v.rejectionCodes.includes(m.code), "ML6: code " + m.code + " for " + m.id + " got " + v.rejectionCodes.join(","));
    malformedOut.push(m.id + "=" + m.code);
  }
  for (const bad of [null, undefined, 42, "chain", [], {}]) assert.equal(validateM340LineageChain(bad).valid, false, "ML6: non-chain input rejected");
  results.ML6 = "PASS";
  console.log("ML6 PASS: malformed chain probes rejected fail-closed (" + malformedOut.join(", ") + "); non-chain inputs rejected");

  // ML7
  assert.deepEqual(report.honesty, M340_HONESTY);
  assert.equal(report.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(report.honesty.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(report.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(report.honesty.virtualSiliconEvidenceOnly, true);
  assert.equal(report.honesty.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(report.honesty.scp4dStatus, "STUB_ONLY");
  assert.equal(report.honesty.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(report.honesty.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(report.honesty.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(report.honesty.physicalBoardStatus, "needs real board");
  assert.equal(report.honesty.realCustomerRunCount, 0);
  assert.ok(report.honestyFooter.includes('Physical board remains "needs real board"'));
  results.ML7 = "PASS";
  console.log('ML7 PASS: honesty boundary intact (CPU_LIVE sole live substrate, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidenceOnly, canOverrideCpuGate false, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition gate LOCKED (0 of 5), customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN, physical board "needs real board")');

  // ML8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M340_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "ML8: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "ML8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "ML8: protected path pattern in " + rel);
    const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
    for (const imp of imports) {
      assert.ok(imp.startsWith("node:") || imp === "../src/lib/distributed-fabric/m340-fabric-merkle-lineage", "ML8: self-contained import " + imp + " in " + rel);
    }
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M340_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ML8: protected path " + p);
  }
  if (!regressionMode) {
    assert.deepEqual([...changed].sort(), [...M340_FILES].sort(), "ML8: single-PR diff allowlist exactly the 2 new M340 files");
  } else {
    for (const f of M340_FILES) assert.ok(existsSync(path.join(ROOT, f)), "ML8: M340 file present " + f);
  }
  results.ML8 = "PASS";
  console.log(
    "ML8 PASS: zero banned terms, zero escape types, protected-path regex clean, imports limited to node built-ins; single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M340 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // ML9
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.ok(existsSync(path.join(ROOT, s)), "ML9: sealed script present " + s);
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "ML9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "ML9: byte-identical " + s);
  }
  results.ML9 = "PASS";
  console.log("ML9 PASS: sealed ACV-2.7 and ACV-2.8 scripts untouched (byte-identical to origin/main); ACV-2.7 remains NOT MET (sealed " + ACV_27_SEALED_SHA256 + "), ACV-2.8 remains MET (sealed " + ACV_28_SEALED_SHA256 + ")");

  // ML10
  const second = buildM340FabricMerkleLineageReport();
  const { m340FabricMerkleLineageManifestSha256: d1, ...body1 } = report;
  const { m340FabricMerkleLineageManifestSha256: d2, ...body2 } = second;
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "ML10: digest is canonical hash of body");
  assert.equal(d1, d2, "ML10: deterministic digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "ML10: byte-identical bodies");
  assert.equal(buildM340LineageChain().merkleRootSha256, root);
  assert.match(d1, HEX64);
  results.ML10 = "PASS";
  console.log("ML10 PASS: builder run twice produced byte-identical m340FabricMerkleLineageManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  console.log("merkleRootSha256: " + root);
  console.log("m340FabricMerkleLineageManifestSha256: " + d1);
  console.log("RESULT: ML1-ML10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
