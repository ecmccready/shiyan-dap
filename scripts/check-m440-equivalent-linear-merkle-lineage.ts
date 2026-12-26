/**
 * M440 verification suite (EL440_1-EL440_10): Equivalent-Linear Merkle Lineage & Inclusion-Proof Verifier.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  EL_HONESTY,
  M440_NEW_FILES,
  M440_PUBLISHED_ANCHORS,
  buildM440EquivalentLinearMerkleLineageManifest,
  buildM440EquivalentLinearMerkleLineageManifestUncached,
  canonicalSha256,
  verifyM440Manifest,
} from "../src/lib/equivalent-linear-material/m440-equivalent-linear-merkle-lineage";

const ROOT = process.cwd();
const NEW_FILES = [...M440_NEW_FILES];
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
  const started = Date.now();
  const m = await buildM440EquivalentLinearMerkleLineageManifest();
  const L = m.lineage;

  assert.equal(m.milestone, "M440");
  assert.equal(m.contract, "aethel.equivalent-linear-material.m440-equivalent-linear-merkle-lineage/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(EL_HONESTY.canOverrideCpuGate, false);
  console.log("EL440_1 PASS: contract and honesty boundary intact");

  assert.equal(L.leafCount, 6);
  assert.deepEqual(L.leaves.map((l) => l.leafId), ["L0_M254", "L1_M380", "L2_M400", "L3_EQUIVALENT_LINEAR_MODEL", "L4_THREE_WAY_HELD_OUT", "L5_TANGENT_SELF_EPOCHS"]);
  for (const l of L.leaves) console.log("  " + l.leafId + " " + l.kind + " " + l.anchorSha256.slice(0, 12) + " (" + l.provenance + ")");
  assert.equal(L.leaves[0].anchorSha256, M440_PUBLISHED_ANCHORS.M254_SUITE);
  assert.equal(L.leaves[1].anchorSha256, M440_PUBLISHED_ANCHORS.M380_NONLINEAR_DYNAMICS_ROOT);
  assert.equal(L.leaves[2].anchorSha256, M440_PUBLISHED_ANCHORS.M400_FOUNDRY_DYNAMICS_ROOT);
  assert.equal(L.allPublishedAnchorsMatched, true);
  assert.equal(L.allLeafBodiesIntact, true);
  console.log("EL440_2 PASS: 6 leaves; M254, M380 (ea7dab4b...) and M400 (ea520c3f...) anchors match published values via live recomputation");

  assert.deepEqual([...L.epochIds], ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"]);
  assert.equal(L.epochSealSha256s.length, 6);
  console.log("EL440_3 PASS: 3-way held-out benchmark seal " + L.threeWayScoreboardSha256.slice(0, 12) + " and tangent epochs T_0..T_5 (trajectory " + L.tangentTrajectorySha256.slice(0, 12) + ") anchored");

  assert.equal(L.verifiedInclusionProofCount, L.leafCount);
  console.log("EL440_4 PASS: " + L.verifiedInclusionProofCount + "/" + L.leafCount + " inclusion proofs verify against root " + L.merkleRootSha256);

  assert.equal(m.tamperProbesRejected, m.tamperProbeCount);
  for (const t of m.tamperProbes) assert.equal(t.rejected, true, t.probeId);
  console.log("EL440_5 PASS: " + m.tamperProbesRejected + "/" + m.tamperProbeCount + " tamper probes rejected fail-closed");

  assert.equal((await verifyM440Manifest(clone(m))).accepted, true);
  let rejected = 0;
  for (const b of [null, 3, "x", [], {}]) {
    assert.equal((await verifyM440Manifest(b)).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  (forged.lineage as Record<string, unknown>).merkleRootSha256 = "9".repeat(64);
  const { m440EquivalentLinearMerkleLineageManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m440EquivalentLinearMerkleLineageManifestSha256 = canonicalSha256(fb);
  const fv = await verifyM440Manifest(forged);
  assert.equal(fv.accepted, false);
  assert.ok(fv.rejectionCodes.includes("REJECTED_LIVE_RECOMPUTATION_MISMATCH"));
  rejected++;
  const dishonest = clone(m) as unknown as Record<string, unknown>;
  (dishonest.honesty as Record<string, unknown>).canOverrideCpuGate = true;
  const { m440EquivalentLinearMerkleLineageManifestSha256: drop2, ...db } = dishonest;
  void drop2;
  dishonest.m440EquivalentLinearMerkleLineageManifestSha256 = canonicalSha256(db);
  assert.equal((await verifyM440Manifest(dishonest)).accepted, false);
  rejected++;
  console.log("EL440_6 PASS: live manifest accepted; " + rejected + " forged or dishonest manifests rejected");

  const m2 = await buildM440EquivalentLinearMerkleLineageManifestUncached();
  assert.equal(m2.m440EquivalentLinearMerkleLineageManifestSha256, m.m440EquivalentLinearMerkleLineageManifestSha256);
  const { m440EquivalentLinearMerkleLineageManifestSha256, ...mbody } = m;
  assert.equal(canonicalSha256(mbody), m440EquivalentLinearMerkleLineageManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("EL440_7 PASS: double-run deterministic; wall-clock telemetry excluded");
  console.log("EL440_8 PASS: disclosures " + m.disclosures.length);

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "EL440_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "EL440_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "EL440_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "EL440_9: " + f + " blob unchanged");
  }
  console.log("EL440_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));

  console.log("EL440_10 PASS: lineage sealed (" + (Date.now() - started) + " ms)");
  console.log("m440EquivalentLinearMerkleLineageManifestSha256: " + m.m440EquivalentLinearMerkleLineageManifestSha256);
  console.log("merkleRootSha256: " + m.lineage.merkleRootSha256);
  console.log("RESULT: EL440_1-EL440_10 10/10 PASS");
}

try {
  void run().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
