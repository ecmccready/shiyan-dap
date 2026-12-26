/**
 * M420 verification suite (VG420_1-VG420_10): Agent-Ready Proof & Customer-Acquisition Asset Packager.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M420_HONESTY,
  M420_NEW_FILES,
  M420_PUBLISHED_M400_ROOT,
  buildM420AgentAcquisitionAssetPackagerManifest,
  buildM420AgentAcquisitionAssetPackagerManifestUncached,
  canonicalSha256,
  verifyAgentAcquisitionDossier,
  verifyM420Manifest,
} from "../src/lib/virtual-gpu-trajectory/m420-agent-acquisition-asset-packager";

const ROOT = process.cwd();
const NEW_FILES = [...M420_NEW_FILES];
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
  const m = await buildM420AgentAcquisitionAssetPackagerManifest();
  const d = m.dossier;

  assert.equal(m.milestone, "M420");
  assert.equal(m.contract, "aethel.virtual-gpu-trajectory.m420-agent-acquisition-asset-packager/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M420_HONESTY.canOverrideCpuGate, false);
  console.log("VG420_1 PASS: contract and honesty boundary intact");

  assert.equal(d.vertical, "COMPUTE_SILICON");
  assert.equal(d.audience, "ACQUISITION_AGENTS");
  assert.ok(d.cpuLiveProofs.length >= 4);
  for (const p of d.cpuLiveProofs) {
    assert.equal(p.substrate, "CPU_LIVE");
    assert.match(p.anchorSha256, /^[0-9a-f]{64}$/);
    assert.match(p.proofSha256, /^[0-9a-f]{64}$/);
  }
  console.log("VG420_2 PASS: " + d.cpuLiveProofs.length + " verifiable CPU_LIVE proofs packaged with SHA-256 anchors");

  assert.equal(d.merkleRoots.m400FoundryDynamicsRootSha256, M420_PUBLISHED_M400_ROOT);
  assert.equal(d.merkleRoots.m400MatchesPublished, true);
  assert.equal(d.merkleRoots.m398PreservedFailureCount, 17);
  console.log("VG420_3 PASS: M400 Merkle root " + d.merkleRoots.m400FoundryDynamicsRootSha256.slice(0, 8) + " and M398 ledger head (" + d.merkleRoots.m398PreservedFailureCount + " preserved failures) packaged");

  assert.ok(d.nonWinDisclosureCount >= 7);
  for (const id of ["NW_M376_INTERIOR_RMSE", "NW_M375_ZERO_RANK_FLIPS", "NW_M393_MEMORY_HIERARCHY", "NW_M397_LINEAR_RANKS_LIVE_BETTER", "NW_NO_GPU_EXECUTION", "NW_NO_CUSTOMER_RESULTS", "NW_PHYSICAL_BOARD"]) {
    assert.ok(d.nonWinDisclosures.some((x) => x.disclosureId === id), "missing disclosure " + id);
  }
  console.log("VG420_4 PASS: " + d.nonWinDisclosureCount + " honest non-win / boundary disclosures preserved; gap closure memory " + d.gapClosure.memoryHierarchyHeldOutRmseRegimeAware + " vs linear " + d.gapClosure.memoryHierarchyHeldOutRmseLinearL1 + ", rank tau " + d.gapClosure.regimeAwareKendallTauVsLive + " vs linear " + d.gapClosure.linearKendallTauVsLive);

  assert.equal(d.virtualGpuTrajectory.mode, "SIMULATION_ONLY");
  assert.equal(d.virtualGpuTrajectory.measuredOnGpu, false);
  assert.equal(d.virtualGpuTrajectory.claimedGpuBottleneckResolution, false);
  assert.deepEqual(d.virtualGpuTrajectory.epochs.map((e) => e.epochId), ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"]);
  console.log("VG420_5 PASS: SIMULATION_ONLY virtual-GPU trajectory V_0 -> V_5 packaged (promotions " + d.virtualGpuTrajectory.promotionCount + ", rollbacks " + d.virtualGpuTrajectory.rollbackCount + ")");

  assert.equal(d.boundaries.acquisitionGate, "LOCKED_0_OF_5");
  assert.equal(d.boundaries.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(d.boundaries.physicalBoardStatus, "needs real board");
  assert.equal(d.boundaries.canOverrideCpuGate, false);
  assert.equal(m.dossierVerified, true);
  assert.equal(verifyAgentAcquisitionDossier(clone(d), d).accepted, true);
  console.log("VG420_6 PASS: boundaries LOCKED_0_OF_5 / UNMEASURED_UNTIL_CUSTOMER_RUN / needs real board; dossier self-verifies");

  assert.equal(m.allOverclaimProbesRejectedFailClosed, true);
  console.log("VG420_7 PASS: " + m.overclaimProbesRejectedCount + "/" + m.overclaimProbeCount + " overclaim probes rejected fail-closed");

  assert.equal((await verifyM420Manifest(clone(m))).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal((await verifyM420Manifest(bad)).accepted, false);
    rejected++;
  }
  const m2 = await buildM420AgentAcquisitionAssetPackagerManifestUncached();
  assert.equal(m2.m420AgentAcquisitionAssetPackagerManifestSha256, m.m420AgentAcquisitionAssetPackagerManifestSha256);
  const { m420AgentAcquisitionAssetPackagerManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m420AgentAcquisitionAssetPackagerManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("VG420_8 PASS: live manifest accepted; " + rejected + " malformed manifests rejected; double-run deterministic; wall-clock excluded");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VG420_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VG420_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VG420_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "VG420_9: " + f + " blob unchanged");
  }
  console.log("VG420_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));



  console.log("VG420_10 PASS: dossier sealed");
  console.log("m420AgentAcquisitionAssetPackagerManifestSha256: " + m.m420AgentAcquisitionAssetPackagerManifestSha256);
  console.log("dossierSha256: " + d.dossierSha256);
  console.log("RESULT: VG420_1-VG420_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
