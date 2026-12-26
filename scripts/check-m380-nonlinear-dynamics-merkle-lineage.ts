/**
 * M380 verification suite (ND380_1-ND380_10): Nonlinear Dynamics Tamper-Evident SHA-256 Merkle Lineage.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M380_HONESTY,
  M380_NEW_FILES,
  M380_PUBLISHED_ANCHORS,
  buildM380NonlinearDynamicsMerkleLineageManifest,
  buildM380NonlinearDynamicsMerkleLineageManifestUncached,
  canonicalSha256,
  computeMerkleRoot,
  verifyInclusionProof,
  verifyM380Manifest,
} from "../src/lib/nonlinear-compute-dynamics/m380-nonlinear-dynamics-merkle-lineage";

const ROOT = process.cwd();
const NEW_FILES = [...M380_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

async function run(): Promise<void> {
  const m = await buildM380NonlinearDynamicsMerkleLineageManifest();
  const lin = m.lineage;

  // ND380_1: contract and honesty
  assert.equal(m.milestone, "M380");
  assert.equal(m.contract, "aethel.nonlinear-compute-dynamics.m380-nonlinear-dynamics-merkle-lineage/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M380_HONESTY.canOverrideCpuGate, false);
  assert.equal(M380_HONESTY.evidenceOnly, true);
  assert.equal(M380_HONESTY.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(M380_HONESTY.physicalBoardStatus, "needs real board");
  console.log("ND380_1 PASS: contract and honesty boundary intact");

  // ND380_2: leaf set
  assert.equal(lin.leafCount, 10);
  assert.deepEqual(lin.leaves.map((l) => l.kind), [
    "M254_BLACKWELL_REFERENCE_SUITE",
    "M373_M254_OBSERVATION_ADAPTER",
    "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT",
    "M374_CALIBRATED_COUPLING_ESTIMATOR",
    "M378_CALIBRATED_COUPLING_EPOCH",
    "M378_CALIBRATED_COUPLING_EPOCH",
    "M378_CALIBRATED_COUPLING_EPOCH",
    "M378_CALIBRATED_COUPLING_EPOCH",
    "M378_CALIBRATED_COUPLING_EPOCH",
    "M378_CALIBRATED_COUPLING_EPOCH",
  ]);
  lin.leaves.forEach((l, i) => {
    assert.equal(l.index, i);
    assert.match(l.anchorSha256, /^[0-9a-f]{64}$/);
    assert.match(l.leafHashSha256, /^[0-9a-f]{64}$/);
  });
  assert.equal(m.leafBodiesIntact, true);
  assert.equal(new Set(lin.leaves.map((l) => l.leafHashSha256)).size, lin.leafCount);
  console.log("ND380_2 PASS: 10 ordered leaves (M254 suite, M373 adapter, M360 root, M374 estimator, M378 epochs E_0..E_5), bodies intact and distinct");

  // ND380_3: anchors
  assert.equal(lin.anchors.m254SuiteMatchesPublished, true);
  assert.equal(lin.leaves[0].anchorSha256, M380_PUBLISHED_ANCHORS.M254_SUITE);
  assert.equal(lin.anchors.m378ManifestMatchesPublished, true);
  assert.equal(lin.m360RootAnchor.matchesPublishedRoot, true);
  assert.equal(lin.m360RootAnchor.registrySealCount, 12);
  assert.equal(lin.leaves[2].anchorSha256, M380_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT);
  console.log("ND380_3 PASS: M254 suite " + lin.anchors.m254SuiteManifestSha256.slice(0, 8) + "..., M378 manifest " + lin.anchors.m378ManifestSha256.slice(0, 8) + "... and reconstructed M360 lineage root " + lin.m360RootAnchor.merkleRootSha256.slice(0, 8) + "... match published anchors");

  // ND380_4: calibrated epochs
  assert.deepEqual(lin.couplingEpochs.map((e) => e.epochId), ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"]);
  for (let i = 1; i < lin.couplingEpochs.length; i++) assert.ok(lin.couplingEpochs[i].verifiedValue >= lin.couplingEpochs[i - 1].verifiedValue);
  lin.couplingEpochs.forEach((e, i) => assert.equal(lin.leaves[4 + i].anchorSha256, e.couplingSha256));
  console.log("ND380_4 PASS: calibrated K(X) epochs E_0..E_5 anchored with verified Value " + lin.couplingEpochs.map((e) => e.verifiedValue).join(" -> "));

  // ND380_5: root
  assert.equal(lin.merkleRootSha256, computeMerkleRoot(lin.leaves.map((l) => l.leafHashSha256)));
  assert.match(lin.merkleRootSha256, /^[0-9a-f]{64}$/);
  console.log("ND380_5 PASS: SHA-256 Merkle root " + lin.merkleRootSha256 + " (leaf:/node: domain separation, odd node promoted unchanged)");

  // ND380_6: inclusion proofs
  assert.equal(lin.inclusionProofs.length, lin.leafCount);
  for (const p of lin.inclusionProofs) assert.equal(verifyInclusionProof(p, lin.merkleRootSha256, lin.leafCount).valid, true, p.leafId);
  assert.equal(m.allInclusionProofsVerified, true);
  console.log("ND380_6 PASS: inclusion proofs verified " + m.inclusionProofsVerifiedCount + "/" + lin.leafCount);

  // ND380_7: tamper probes
  assert.equal(m.allTamperProbesRejectedFailClosed, true);
  console.log("ND380_7 PASS: " + m.tamperProbesRejectedCount + "/" + m.tamperProbeCount + " lineage tamper probes rejected fail-closed");

  // ND380_8: manifest tamper probes
  assert.equal((await verifyM380Manifest(m)).accepted, true);
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
  const lineageOf = (c: Record<string, unknown>): Record<string, unknown> => c.lineage as Record<string, unknown>;
  const mutations: ((c: Record<string, unknown>) => void)[] = [
    (c) => { c.milestone = "M381"; },
    (c) => { (c.honesty as Record<string, unknown>).canOverrideCpuGate = true; },
    (c) => { (c.honesty as Record<string, unknown>).acquisitionGateStatus = "UNLOCKED"; },
    (c) => { lineageOf(c).merkleRootSha256 = "0".repeat(64); },
    (c) => { ((lineageOf(c).leaves as Record<string, unknown>[])[0]).anchorSha256 = "1".repeat(64); },
    (c) => { ((lineageOf(c).m360RootAnchor as Record<string, unknown>)).merkleRootSha256 = "2".repeat(64); },
    (c) => { ((lineageOf(c).couplingEpochs as Record<string, unknown>[])[5]).verifiedValue = 9; },
    (c) => { c.tamperProbesRejectedCount = 0; },
    (c) => { c.m380NonlinearDynamicsMerkleLineageManifestSha256 = "f".repeat(64); },
  ];
  let rejected = 0;
  for (const f of mutations) {
    const c = clone();
    f(c);
    assert.equal((await verifyM380Manifest(c)).accepted, false);
    rejected++;
  }
  for (const bad of [null, 7, "x", []]) {
    assert.equal((await verifyM380Manifest(bad)).accepted, false);
    rejected++;
  }
  const resealed = clone();
  ((resealed.lineage as Record<string, unknown>).leaves as Record<string, unknown>[])[4].anchorSha256 = "3".repeat(64);
  const { m380NonlinearDynamicsMerkleLineageManifestSha256: dropped, ...rb } = resealed;
  assert.equal(typeof dropped, "string");
  resealed.m380NonlinearDynamicsMerkleLineageManifestSha256 = canonicalSha256(rb);
  const rv = await verifyM380Manifest(resealed);
  assert.equal(rv.accepted, false);
  assert.ok(rv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  assert.equal(rv.rejectionCodes.includes("REJECTED_MANIFEST_SEAL_MISMATCH"), false);
  rejected++;
  console.log("ND380_8 PASS: " + rejected + "/" + rejected + " adversarial manifest probes rejected fail-closed (including a resealed epoch-anchor forgery caught by live recomputation)");

  // ND380_9: hygiene and scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND380_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND380_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND380_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "ND380_9: " + f + " blob unchanged");
  }
  console.log("ND380_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M380 files"));

  // ND380_10: determinism
  const m2 = await buildM380NonlinearDynamicsMerkleLineageManifestUncached();
  assert.equal(m2.m380NonlinearDynamicsMerkleLineageManifestSha256, m.m380NonlinearDynamicsMerkleLineageManifestSha256);
  const { m380NonlinearDynamicsMerkleLineageManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m380NonlinearDynamicsMerkleLineageManifestSha256);
  console.log("ND380_10 PASS: double-run deterministic");
  console.log("m380NonlinearDynamicsMerkleLineageManifestSha256: " + m.m380NonlinearDynamicsMerkleLineageManifestSha256);
  console.log("merkleRootSha256: " + lin.merkleRootSha256);
  console.log("RESULT: ND380_1-ND380_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
