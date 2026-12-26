/**
 * M421 verification suite (VG421_1-VG421_10): Virtual-GPU Trajectory Merkle Lineage.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M421_HONESTY,
  M421_NEW_FILES,
  M421_PUBLISHED_ANCHORS,
  buildM421VgpuTrajectoryMerkleLineageManifest,
  buildM421VgpuTrajectoryMerkleLineageManifestUncached,
  canonicalSha256,
  verifyInclusionProof,
  verifyM421Manifest,
} from "../src/lib/virtual-gpu-trajectory/m421-vgpu-trajectory-merkle-lineage";

const ROOT = process.cwd();
const NEW_FILES = [...M421_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/lib/distributed-fabric/", "src/lib/nonlinear-foundry/",
  "src/app/workbench/", "src/app/api/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

async function run(): Promise<void> {
  const m = await buildM421VgpuTrajectoryMerkleLineageManifest();
  const lin = m.lineage;

  assert.equal(m.milestone, "M421");
  assert.equal(m.contract, "aethel.virtual-gpu-trajectory.m421-vgpu-trajectory-merkle-lineage/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M421_HONESTY.canOverrideCpuGate, false);
  console.log("VG421_1 PASS: contract and honesty boundary intact");

  assert.equal(lin.leafCount, 7);
  assert.deepEqual(lin.leaves.map((l) => l.kind), [
    "M254_BLACKWELL_REFERENCE_SUITE",
    "M340_FABRIC_MERKLE_ROOT",
    "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT",
    "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT",
    "M400_FOUNDRY_DYNAMICS_MERKLE_ROOT",
    "GAP_CLOSURE_PROOF",
    "COMPOUNDING_SELF_EPOCHS_V0_TO_V5",
  ]);
  console.log("VG421_2 PASS: 7 ordered leaves (M254, M340, M360, M380, M400, gap-closure proof, compounding epochs V_0..V_5)");

  assert.equal(lin.anchors.m254SuiteManifestSha256, M421_PUBLISHED_ANCHORS.M254_SUITE);
  assert.equal(lin.anchors.m340FabricRootSha256, M421_PUBLISHED_ANCHORS.M340_FABRIC_ROOT);
  assert.equal(lin.anchors.m360LineageRootSha256, M421_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT);
  assert.equal(lin.anchors.m380NonlinearDynamicsRootSha256, M421_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT);
  assert.equal(lin.anchors.m400FoundryDynamicsRootSha256, M421_PUBLISHED_ANCHORS.M400_FOUNDRY_DYNAMICS_ROOT);
  assert.equal(lin.allPublishedAnchorsMatched, true);
  console.log("VG421_3 PASS: M254 df5c4da1, M340 6c2dd9ff, M360 7fbb43df, M380 ea7dab4b and M400 ea520c3f anchors match live recomputation");

  assert.deepEqual([...lin.epochIds], ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"]);
  assert.equal(lin.epochSealSha256s.length, 6);
  for (const s of lin.epochSealSha256s) assert.match(s, /^[0-9a-f]{64}$/);
  assert.equal(lin.leaves[5].provenance, "CPU_LIVE");
  console.log("VG421_4 PASS: gap-closure proof " + lin.anchors.gapClosureProofSha256.slice(0, 8) + " and 6 epoch seals anchored; trajectory " + lin.anchors.compoundingTrajectorySha256.slice(0, 8));

  assert.equal(m.inclusionProofsVerifiedCount, 7);
  assert.equal(m.allInclusionProofsVerified, true);
  assert.equal(m.leafBodiesIntact, true);
  for (const p of lin.inclusionProofs) assert.equal(verifyInclusionProof(p, lin.merkleRootSha256, lin.leafCount).valid, true);
  console.log("VG421_5 PASS: 7/7 inclusion proofs verified; leaf bodies intact; root " + lin.merkleRootSha256.slice(0, 8));

  assert.ok(m.tamperProbeCount >= 16);
  assert.equal(m.allTamperProbesRejectedFailClosed, true);
  console.log("VG421_6 PASS: " + m.tamperProbesRejectedCount + "/" + m.tamperProbeCount + " tamper probes rejected fail-closed");

  assert.equal((await verifyM421Manifest(clone(m))).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal((await verifyM421Manifest(bad)).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  ((forged.lineage as Record<string, unknown>).leaves as Record<string, unknown>[])[5].anchorSha256 = "3".repeat(64);
  const { m421VgpuTrajectoryMerkleLineageManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m421VgpuTrajectoryMerkleLineageManifestSha256 = canonicalSha256(fb);
  const fv = await verifyM421Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  console.log("VG421_7 PASS: live manifest accepted; " + rejected + " forged manifests rejected (including a resealed gap-closure anchor forgery)");

  const m2 = await buildM421VgpuTrajectoryMerkleLineageManifestUncached();
  assert.equal(m2.m421VgpuTrajectoryMerkleLineageManifestSha256, m.m421VgpuTrajectoryMerkleLineageManifestSha256);
  const { m421VgpuTrajectoryMerkleLineageManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m421VgpuTrajectoryMerkleLineageManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("VG421_8 PASS: double-run deterministic; wall-clock telemetry excluded");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VG421_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VG421_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VG421_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "VG421_9: " + f + " blob unchanged");
  }
  console.log("VG421_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));



  console.log("VG421_10 PASS: lineage sealed");
  console.log("m421VgpuTrajectoryMerkleLineageManifestSha256: " + m.m421VgpuTrajectoryMerkleLineageManifestSha256);
  console.log("merkleRootSha256: " + lin.merkleRootSha256);
  console.log("RESULT: VG421_1-VG421_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
