/**
 * M313 verification suite (PD1-PD10): Open-Ended Recursive self() Policy Discovery Engine.
 * PR 6 of 20 in the M308-M327 rollout. Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  M313_CONTRACT,
  M313_HONESTY,
  runM313PolicyDiscovery,
  verifyM313ManifestSeal,
} from "../src/lib/multiscale-chip/recursive-policy-discovery-engine";
import {
  buildRecursiveMultiscaleSelfSnapshot,
  verifyRecursiveSelfSeal,
} from "../src/lib/multiscale-chip/recursive-multiscale-self";
import { canonicalSha256 } from "../src/lib/multiscale-chip/tesseract-topology";

const ROOT = process.cwd();
const M313_FILES = [
  "src/lib/multiscale-chip/recursive-policy-discovery-engine.ts",
  "scripts/check-m313-recursive-policy-discovery-engine.ts",
];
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
  "src/lib/multiscale-chip/recursive-multiscale-self.ts",
];

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

function main(): void {
  const report = runM313PolicyDiscovery();
  assert.equal(report.contract, M313_CONTRACT);
  assert.equal(M313_CONTRACT, "aethel.multiscale-chip.recursive-policy-discovery-engine/1");
  const traj = report.trajectory;

  // PD1
  assert.ok(traj.length >= 2, "PD1: at least one accepted improvement");
  for (let i = 1; i < traj.length; i++) assert.ok(traj[i].vc > traj[i - 1].vc, "PD1: monotone at " + i);
  assert.ok(traj[traj.length - 1].vc > traj[0].vc, "PD1: S_k.vc > S_0.vc");
  assert.equal(report.strictlyMonotoneAcceptedChain, true);
  assert.equal(report.finalImprovesBaseline, true);
  for (const c of report.candidateLog) {
    if (c.decision === "ACCEPT") assert.ok(c.vc > c.currentBestVcBefore, "PD1: accepted candidate improved");
  }
  console.log(
    "PD1 PASS: live CPU_LIVE policy search " +
      traj.map((s) => s.label + "(vc=" + s.vc.toFixed(8) + ", cost=" + s.deterministicWorkCost + ")").join(" -> ") +
      "; strictly monotone, S_k.vc > S_0.vc",
  );
  for (const s of traj) console.log("   " + s.label + ": " + s.policyKey + " outcomes=" + s.verifiedUsefulOutcomes + " cost=" + s.deterministicWorkCost + " vc=" + s.vc);

  // PD2
  for (const s of traj) {
    assert.equal(s.substrate, "CPU_LIVE", "PD2: substrate " + s.label);
    assert.equal(s.exactOutputParity, true, "PD2: parity " + s.label);
    assert.equal(s.outputChecksumSha256, report.baselineChecksumSha256, "PD2: checksum matches baseline " + s.label);
    assert.equal(s.vc, s.verifiedUsefulOutcomes / s.deterministicWorkCost, "PD2: VC definition " + s.label);
  }
  console.log("PD2 PASS: every accepted policy substrate === CPU_LIVE, exactOutputParity === true, checksum === baseline " + report.baselineChecksumSha256);

  // PD3
  assert.equal(report.rollbackProbes.length, 3, "PD3: three probes");
  const ids = report.rollbackProbes.map((p) => p.probeId);
  assert.deepEqual(ids, ["PARITY_BREAKING_CORRUPTED_POLICY", "HIGHER_COST_REGRESSION_POLICY", "SIMULATION_ONLY_UNVERIFIED_PROPOSAL"]);
  for (const p of report.rollbackProbes) {
    assert.equal(p.decision, "ROLLBACK", "PD3: " + p.probeId);
    assert.equal(p.rolledBack, true, "PD3: rolledBack " + p.probeId);
    assert.equal(p.stateUnchanged, true, "PD3: unchanged " + p.probeId);
    assert.equal(p.currentBestKeyBefore, traj[traj.length - 1].policyKey);
    assert.equal(p.currentBestKeyAfter, traj[traj.length - 1].policyKey);
    console.log("   probe " + p.probeId + ": " + p.rejectionReasons.join(",") + " claimedVc=" + p.claimedVc + " measuredVc=" + String(p.measuredVc));
  }
  assert.equal(report.rollbackProbes[0].exactOutputParity, false);
  assert.ok(report.rollbackProbes[0].rejectionReasons.includes("OUTPUT_PARITY_VIOLATION"));
  assert.equal(report.rollbackProbes[1].exactOutputParity, true);
  assert.ok(report.rollbackProbes[1].rejectionReasons.includes("VC_NOT_STRICTLY_IMPROVED"));
  assert.ok((report.rollbackProbes[1].measuredVc as number) < traj[traj.length - 1].vc);
  assert.equal(report.rollbackProbes[2].substrate, "SIMULATION_ONLY");
  assert.equal(report.rollbackProbes[2].executedLiveOnCpu, false);
  assert.ok(report.rollbackProbes[2].claimedVc > traj[traj.length - 1].vc);
  assert.ok(report.rollbackProbes[2].rejectionReasons.includes("NOT_CPU_LIVE_EXECUTED"));
  assert.equal(report.rollbackVerified, true);
  // Gate itself is strict.
  console.log("PD3 PASS: all 3 adversarial rollback probes rejected, currentBest untouched, rollbackVerified === true");

  // PD4
  const m291 = buildRecursiveMultiscaleSelfSnapshot();
  assert.equal(m291.systemBlocked, false, "PD4: M291 systemBlocked");
  assert.equal(verifyRecursiveSelfSeal(m291).valid, true, "PD4: M291 seal");
  assert.equal(m291.convergenceSummary.strictlyMonotoneCumulative, true, "PD4: M291 monotone");
  assert.equal(report.m291Composition.systemBlocked, false);
  assert.equal(report.m291Composition.sealValid, true);
  assert.equal(report.m291Composition.strictlyMonotoneCumulative, true);
  assert.equal(report.m291Composition.allRollbackProbesRolledBack, true);
  assert.equal(report.m291Composition.recursiveSelfManifestSha256, m291.recursiveSelfManifestSha256);
  assert.equal(report.m291Composition.mutated, false);
  const m291Diff = gitLines("diff --name-only origin/main -- src/lib/multiscale-chip/recursive-multiscale-self.ts");
  assert.equal(m291Diff.length, 0, "PD4: M291 file unmodified");
  console.log("PD4 PASS: composes with M291 (systemBlocked === false, seal valid, monotone cumulative, rollbacks intact) recursiveSelfManifestSha256=" + m291.recursiveSelfManifestSha256);

  // PD5
  const oe = report.openEndedDiscovery;
  assert.equal(oe.noExternalCeilingAssumed, true);
  assert.equal(oe.canContinueBeyondFixedBenchmarks, true);
  assert.ok(oe.unexploredNeighborhoodCount > 0, "PD5: unexplored > 0");
  assert.ok(oe.frontierPolicyCount >= 2);
  console.log("PD5 PASS: openEndedDiscovery noExternalCeilingAssumed === true, canContinueBeyondFixedBenchmarks === true, frontierPolicyCount=" + oe.frontierPolicyCount + ", unexploredNeighborhoodCount=" + oe.unexploredNeighborhoodCount + " of policySpaceSize=" + report.policySpaceSize + ", evaluatedPolicyCount=" + report.evaluatedPolicyCount);

  // PD6
  const tel = report.runtimeTelemetry;
  assert.ok(Number.isFinite(tel.totalElapsedMs) && tel.totalElapsedMs > 0, "PD6: total elapsed");
  assert.ok(tel.evaluationCount > 0);
  for (const ms of tel.perEvaluationElapsedMs) assert.ok(Number.isFinite(ms) && ms >= 0, "PD6: per-eval elapsed");
  assert.ok(tel.perEvaluationElapsedMs.some((ms) => ms > 0), "PD6: some positive");
  assert.equal(verifyM313ManifestSeal(report), true, "PD6: seal");
  const perturbed = { ...report, runtimeTelemetry: { ...tel, totalElapsedMs: tel.totalElapsedMs + 12345, perEvaluationElapsedMs: tel.perEvaluationElapsedMs.map((x) => x + 1) } };
  assert.equal(verifyM313ManifestSeal(perturbed), true, "PD6: telemetry excluded");
  const { m313PolicyDiscoveryManifestSha256, runtimeTelemetry, ...payload } = report;
  void runtimeTelemetry;
  assert.equal(canonicalSha256(payload), m313PolicyDiscoveryManifestSha256);
  assert.notEqual(canonicalSha256({ ...payload, runtimeTelemetry: tel }), m313PolicyDiscoveryManifestSha256, "PD6: telemetry not in payload");
  assert.equal(JSON.stringify(payload).includes("elapsedMs"), false, "PD6: no elapsedMs in hashed payload");
  console.log("PD6 PASS: runtime telemetry finite and positive (totalElapsedMs=" + tel.totalElapsedMs.toFixed(3) + ", evaluations=" + tel.evaluationCount + ") and excluded from m313PolicyDiscoveryManifestSha256");

  // PD7
  const h = report.honesty;
  assert.deepEqual(h, M313_HONESTY);
  assert.equal(h.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(h.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(h.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(h.virtualSiliconEvidenceOnly, true);
  assert.equal(h.virtualSiliconCanOverrideCpuGate, false);
  assert.equal(h.scp4dStatus, "STUB_ONLY");
  assert.equal(h.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(h.acquisitionGateStatus, "LOCKED (0 of 5)");
  assert.equal(h.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(h.physicalBoardStatus, "needs real board");
  console.log("PD7 PASS: honesty boundaries intact (CPU_LIVE sole live, GPU/TPU NOT_AVAILABLE, Virtual Silicon SIMULATION_ONLY evidence-only, 4D-SCP STUB_ONLY, physical chip NOT_ESTABLISHED, acquisition LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, physical board \"needs real board\")");

  // PD8
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of M313_FILES) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "PD8: pattern " + pat.label + " in " + rel);
  }
  console.log("PD8 PASS: banned-term, escape-type, and protected-path scans clean on both M313 files");

  // PD9
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter(
      (p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PD9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "PD9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M313_FILES.includes(p), "PD9: unexpected change " + p);
    for (const f of M313_FILES) assert.ok(changed.has(f), "PD9: expected new file " + f);
  }
  console.log(
    "PD9 PASS: single-PR scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M313 files") +
      "; changed vs origin/main: " +
      ([...changed].sort().join(", ") || "(none)"),
  );

  // PD10
  const second = runM313PolicyDiscovery();
  assert.equal(report.m313PolicyDiscoveryManifestSha256, second.m313PolicyDiscoveryManifestSha256, "PD10: stable");
  assert.match(report.m313PolicyDiscoveryManifestSha256, /^[0-9a-f]{64}$/);
  console.log("PD10 PASS: two runs byte-identical m313PolicyDiscoveryManifestSha256=" + report.m313PolicyDiscoveryManifestSha256);
  console.log("m313PolicyDiscoveryManifestSha256: " + report.m313PolicyDiscoveryManifestSha256);
  console.log("RESULT: PD1-PD10 completed");
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
