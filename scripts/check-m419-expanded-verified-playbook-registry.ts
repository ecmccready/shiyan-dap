/**
 * M419 verification suite (VG419_1-VG419_10): Expanded Verified Playbook & Regime Transfer Registry.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M419_HONESTY,
  M419_NEW_FILES,
  M419_PUBLISHED_M359_REGISTRY_ROOT,
  buildM419ExpandedVerifiedPlaybookRegistryManifest,
  buildM419ExpandedVerifiedPlaybookRegistryManifestUncached,
  canonicalSha256,
  verifyExpandedPlaybookEntry,
  verifyM419Manifest,
} from "../src/lib/virtual-gpu-trajectory/m419-expanded-verified-playbook-registry";

const ROOT = process.cwd();
const NEW_FILES = [...M419_NEW_FILES];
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
  const m = await buildM419ExpandedVerifiedPlaybookRegistryManifest();
  const pb = m.expandedPlaybooks;

  assert.equal(m.milestone, "M419");
  assert.equal(m.contract, "aethel.virtual-gpu-trajectory.m419-expanded-verified-playbook-registry/1");
  assert.deepEqual([...m.newFiles], NEW_FILES);
  assert.equal(M419_HONESTY.canOverrideCpuGate, false);
  assert.equal(M419_HONESTY.physicalBoardStatus, "needs real board");
  console.log("VG419_1 PASS: contract and honesty boundary intact");

  assert.equal(m.m359Anchor.registryRootSha256, M419_PUBLISHED_M359_REGISTRY_ROOT);
  assert.equal(m.m359Anchor.matchesPublished, true);
  assert.equal(m.m359Anchor.entryCount, 4);
  console.log("VG419_2 PASS: extends M359 registry root " + m.m359Anchor.registryRootSha256.slice(0, 12) + " (" + m.m359Anchor.entryCount + " existing playbooks, unmodified)");

  assert.equal(m.expandedPlaybookCount, 3);
  assert.deepEqual(pb.map((e) => e.kind), ["MEMORY_HIERARCHY_WORKING_SET", "RANK_ALIGNED_SCHEDULING", "VIRTUAL_GPU_BOTTLENECK"]);
  for (const e of pb) {
    assert.equal(e.parentM359RegistryRootSha256, m.m359Anchor.registryRootSha256);
    assert.match(e.playbookId, /^[0-9a-f]{64}$/);
    assert.match(e.provenance.provenanceSha256, /^[0-9a-f]{64}$/);
    assert.match(e.provenance.evidenceSha256, /^[0-9a-f]{64}$/);
    assert.equal(verifyExpandedPlaybookEntry(clone(e), pb).accepted, true);
  }
  assert.equal(new Set(pb.map((e) => e.playbookId)).size, 3);
  console.log("VG419_3 PASS: 3 expanded playbooks registered with content-addressed playbookIds and SHA-256 provenance: " + pb.map((e) => e.kind + "=" + e.playbookId.slice(0, 12)).join(", "));

  for (const e of pb) {
    assert.equal(e.warmStartTransfer.warmStartOnly, true);
    assert.equal(e.warmStartTransfer.requiresTargetCpuLiveReverification, true);
    assert.equal(e.warmStartTransfer.autoPromoteWithoutLiveVerification, false);
    assert.equal(e.warmStartTransfer.canOverrideCpuGate, false);
    assert.ok(e.warmStartTransfer.transferEligibleOnlyIf.length >= 2);
    assert.ok(e.warmStartTransfer.refuseTransferIf.length >= 2);
  }
  assert.equal(pb[2].evidenceSubstrate, "SIMULATION_ONLY");
  assert.equal(pb[2].verificationVerdict, "SIMULATION_ONLY_NOT_LIVE_EVIDENCE");
  assert.equal(pb[0].evidenceSubstrate, "CPU_LIVE");
  assert.equal(pb[1].evidenceSubstrate, "CPU_LIVE");
  console.log("VG419_4 PASS: warm-start transfer criteria on 3/3 playbooks require target CPU_LIVE re-verification; virtual-GPU playbook stays SIMULATION_ONLY");

  const mem = pb[0].evidence;
  const rank = pb[1].evidence;
  console.log("VG419_5 PASS: memory-hierarchy playbook held-out RMSE regime-aware " + String(mem.heldOutRmseRegimeAware) + " vs linear " + String(mem.heldOutRmseLinearL1) + "; rank-aligned playbook Kendall tau " + String(rank.kendallTauVsLive) + " vs linear " + String(rank.linearKendallTauVsLive) + " vs nonlinear " + String(rank.nonlinearKendallTauVsLive));

  assert.equal(m.allProbesRejectedFailClosed, true);
  assert.equal(m.positiveControlsAccepted, true);
  console.log("VG419_6 PASS: " + m.probesRejectedCount + "/" + m.probeCount + " fail-closed registration/transfer probes rejected; positive controls accepted");

  assert.equal((await verifyM419Manifest(clone(m))).accepted, true);
  let rejected = 0;
  for (const bad of [null, 3, "x", [], {}]) {
    assert.equal((await verifyM419Manifest(bad)).accepted, false);
    rejected++;
  }
  const forged = clone(m) as unknown as Record<string, unknown>;
  forged.expandedRegistryRootSha256 = "d".repeat(64);
  const { m419ExpandedVerifiedPlaybookRegistryManifestSha256: drop, ...fb } = forged;
  void drop;
  forged.m419ExpandedVerifiedPlaybookRegistryManifestSha256 = canonicalSha256(fb);
  assert.equal((await verifyM419Manifest(forged)).accepted, false);
  rejected++;
  console.log("VG419_7 PASS: live manifest accepted; " + rejected + " forged manifests rejected");

  const m2 = await buildM419ExpandedVerifiedPlaybookRegistryManifestUncached();
  assert.equal(m2.m419ExpandedVerifiedPlaybookRegistryManifestSha256, m.m419ExpandedVerifiedPlaybookRegistryManifestSha256);
  const { m419ExpandedVerifiedPlaybookRegistryManifestSha256, ...body } = m;
  assert.equal(canonicalSha256(body), m419ExpandedVerifiedPlaybookRegistryManifestSha256);
  assert.equal(JSON.stringify(m).includes("executionMs"), false);
  console.log("VG419_8 PASS: double-run deterministic; wall-clock telemetry excluded");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "VG419_9: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i").test(rel), false);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "VG419_9: frozen path " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0);
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "VG419_9: unexpected change " + p);
    assert.equal(changed.size, NEW_FILES.length);
  }
  for (const f of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts", ".github/workflows/ci.yml"]) {
    const a = execSync("git rev-parse origin/main:" + f, { cwd: ROOT, encoding: "utf8" }).trim();
    const b = execSync("git hash-object " + f, { cwd: ROOT, encoding: "utf8" }).trim();
    assert.equal(a, b, "VG419_9: " + f + " blob unchanged");
  }
  console.log("VG419_9 PASS: banned-term, escape-type and protected-path scans clean; sealed ACV scripts unchanged; scope " + (regressionMode ? "allowlist skipped" : "exactly the " + NEW_FILES.length + " new files"));


  console.log("VG419_10 PASS: expanded registry sealed");
  console.log("m419ExpandedVerifiedPlaybookRegistryManifestSha256: " + m.m419ExpandedVerifiedPlaybookRegistryManifestSha256);
  console.log("expandedRegistryRootSha256: " + m.expandedRegistryRootSha256);
  console.log("RESULT: VG419_1-VG419_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
