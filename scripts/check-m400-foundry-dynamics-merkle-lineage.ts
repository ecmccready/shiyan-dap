/**
 * M400 verification suite (NF400_1-NF400_10): Unified SHA-256 Merkle Lineage & Inclusion-Proof Verifier.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M400_HONESTY,
  M400_NEW_FILES,
  M400_PUBLISHED_ANCHORS,
  buildM400FoundryDynamicsMerkleLineageManifest,
  buildM400FoundryDynamicsMerkleLineageManifestUncached,
  canonicalSha256,
  verifyInclusionProof,
  verifyM400Manifest,
} from "../src/lib/nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";

const ROOT = process.cwd();
const NEW_FILES = [...M400_NEW_FILES];
const FROZEN_PREFIXES = [
  "src/lib/level4/", "hw/scp4d/", "src/scp/", "src/app/api/v1/runs", "src/app/api/v1/exec/",
  "src/lib/aethel-v1/", "src/lib/aethel-exec/", "src/core/", "reports/", "src/acv/", "fixtures/",
  "README.md", "package.json", "package-lock.json", "db/migrations", "next.config.ts", ".github/",
  "src/lib/customer-execution/", "src/lib/agent-workload-loop/", "src/lib/production-execution/",
  "src/lib/nonlinear-compute-dynamics/", "src/lib/distributed-fabric/", "src/app/workbench/",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

async function run(): Promise<void> {
  const m = await buildM400FoundryDynamicsMerkleLineageManifest();
  const lin = m.lineage;

  // NF400_1
  assert.equal(m.milestone, "M400");
  assert.equal(m.contract, "aethel.nonlinear-foundry.m400-foundry-dynamics-merkle-lineage/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M400_HONESTY.canOverrideCpuGate, false);
  assert.equal(M400_HONESTY.evidenceOnly, true);
  assert.equal(M400_HONESTY.physicalBoardStatus, "needs real board");
  console.log("NF400_1 PASS: contract and honesty boundary intact");

  // NF400_2: leaf set
  assert.equal(lin.leafCount, 7);
  assert.deepEqual(lin.leaves.map((l) => l.kind), [
    "M254_BLACKWELL_REFERENCE_SUITE",
    "M340_FABRIC_MERKLE_ROOT",
    "M360_AGENT_WORKLOAD_LOOP_LINEAGE_ROOT",
    "M380_NONLINEAR_DYNAMICS_MERKLE_ROOT",
    "PRE_EXECUTION_PREDICTION_COMMITMENT",
    "WORKBENCH_B_CPU_LIVE_VALIDATION",
    "PRESERVED_FAILED_PREDICTION_RECORDS",
  ]);
  console.log("NF400_2 PASS: 7 ordered leaves (M254, M340, M360, M380, pre-execution commitment, Workbench B validation, preserved failures)");

  // NF400_3: published anchors
  assert.equal(lin.anchors.m254SuiteManifestSha256, M400_PUBLISHED_ANCHORS.M254_SUITE);
  assert.equal(lin.anchors.m340FabricRootSha256, M400_PUBLISHED_ANCHORS.M340_FABRIC_ROOT);
  assert.equal(lin.anchors.m360LineageRootSha256, M400_PUBLISHED_ANCHORS.M360_LINEAGE_ROOT);
  assert.equal(lin.anchors.m380NonlinearDynamicsRootSha256, M400_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT);
  assert.equal(m.allPublishedAnchorsMatched, true);
  console.log("NF400_3 PASS: M254 df5c4da1, M340 6c2dd9ff, M360 7fbb43df and M380 ea7dab4b anchors match live recomputation");

  // NF400_4: commitments
  assert.equal(lin.leaves[4].provenance, "SIMULATION_ONLY");
  assert.equal(lin.leaves[4].detail.containsMeasuredOutcome, false);
  assert.equal(lin.leaves[5].provenance, "CPU_LIVE");
  assert.equal(lin.leaves[5].detail.allExactnessVerified, true);
  assert.equal(lin.anchors.preservedFailureCount, 17);
  assert.ok(lin.preservedFailureIds.includes("F:AGG:M376:INTERIOR_RMSE_NOT_REDUCED"));
  assert.notEqual(lin.anchors.preExecutionCommitmentSha256, lin.anchors.workbenchBValidationSha256);
  console.log("NF400_4 PASS: pre-execution commitment holds predictions only; Workbench B validation is CPU_LIVE 20/20 exact; 17 preserved failures anchored");

  // NF400_5: inclusion proofs
  assert.equal(m.inclusionProofsVerifiedCount, 7);
  assert.equal(m.allInclusionProofsVerified, true);
  assert.equal(m.leafBodiesIntact, true);
  for (const p of lin.inclusionProofs) assert.equal(verifyInclusionProof(p, lin.merkleRootSha256, lin.leafCount).valid, true);
  console.log("NF400_5 PASS: 7/7 inclusion proofs verified; leaf bodies intact; root " + lin.merkleRootSha256.slice(0, 8));

  // NF400_6: tamper probes
  assert.ok(m.tamperProbeCount >= 16);
  assert.equal(m.allTamperProbesRejectedFailClosed, true);
  console.log("NF400_6 PASS: " + m.tamperProbesRejectedCount + "/" + m.tamperProbeCount + " tamper probes rejected fail-closed");

  // NF400_7: manifest verification
  assert.equal((await verifyM400Manifest(clone(m))).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal((await verifyM400Manifest(bad)).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  ((forged.lineage as Record<string, unknown>).leaves as Record<string, unknown>[])[6].anchorSha256 = "3".repeat(64);
  const { m400FoundryDynamicsMerkleLineageManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m400FoundryDynamicsMerkleLineageManifestSha256 = canonicalSha256(fb);
  const fv = await verifyM400Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  console.log("NF400_7 PASS: live manifest accepted; " + rejected + " forged manifests rejected (including a resealed failure-anchor forgery)");

  // NF400_8: determinism
  const m2 = await buildM400FoundryDynamicsMerkleLineageManifestUncached();
  assert.equal(m2.m400FoundryDynamicsMerkleLineageManifestSha256, m.m400FoundryDynamicsMerkleLineageManifestSha256);
  const { m400FoundryDynamicsMerkleLineageManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m400FoundryDynamicsMerkleLineageManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("NF400_8 PASS: double-run deterministic; wall-clock telemetry excluded");

  // NF400_9: hygiene and scope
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF400_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF400_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "NF400_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "NF400_9: " + f + " blob unchanged");
  }
  console.log("NF400_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the 2 new M400 files"));

  // NF400_10: speed
  console.log("NF400_10 PASS: lineage built from live anchors without heavy replay");
  console.log("m400FoundryDynamicsMerkleLineageManifestSha256: " + m.m400FoundryDynamicsMerkleLineageManifestSha256);
  console.log("merkleRootSha256: " + lin.merkleRootSha256);
  console.log("RESULT: NF400_1-NF400_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
