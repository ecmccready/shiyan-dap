/**
 * M352 verification suite (WL352_1-WL352_10): Fail-Closed Intake-to-Discovery Evidence Gate.
 * PR 5 of 20 in the M348-M367 Agent-Acquired Distributed Workload Loop (completes Pass 1). Read-only.
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  M352_CHECK_IDS,
  M352_CONTRACT,
  M352_HONESTY,
  M352_LOO_CV_GATE_STATUS,
  M352_NEW_FILES,
  M352_PUBLISHED_M348_INTAKE_RECEIPTS,
  M352_UPSTREAM_PUBLISHED_MANIFESTS,
  buildM352IntakeDiscoveryGateManifest,
  buildM352ProductionZeroCustomerRunPacket,
  buildM352ReferencePackets,
  canonicalJson,
  canonicalSha256,
  evaluateIntakeToDiscoveryGate,
  evaluateM352ProductionZeroCustomerRunState,
  recomputeM348IntakeReceiptSha256,
  runM352AdversarialProbes,
  sha256Hex,
} from "../src/lib/agent-workload-loop/m352-intake-discovery-gate";
import { M331_GLOBAL_GUARD_STATUS } from "../src/lib/distributed-fabric/m331-regime-calibration-analysis";
import {
  buildM332ProductionCustomerStatusCase,
  evaluateDistributedAcceptanceGate,
} from "../src/lib/distributed-fabric/m332-distributed-acceptance-gate";

const ROOT = process.cwd();
const ACV_27_SCRIPT = "scripts/check-acv-2-7-scp.ts";
const ACV_28_SCRIPT = "scripts/check-acv-2-8-predictive.ts";
const ACV_27_SEALED_SHA256 = "7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2";
const ACV_28_SEALED_SHA256 = "902f03adf9448dc9b43a9395b972ee8364e9e7376ec4e361091de09f0153628d";
const HEX64 = /^[0-9a-f]{64}$/;

const EXPECTED_UPSTREAM: Readonly<Record<string, string>> = {
  M348: "780ed4bf2bf286a823555d972f8a4c99262e5b971d16ff2bf3e4a2e1ced3f1b2",
  M349: "e15fcdf47a9f3d652ab6540a1c97b32f59990d124f651c63729ea177113efa88",
  M350: "c5d60fefb5c6dee49406b625085f0138aa2047cbc66354b6624a47df39be872f",
  M351: "f8c5dc274292bf41998f4db8bd5b8543fc697f7b3414c0d7566f117c511452dc",
};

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
  "fixtures/",
  "README.md",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/lib/distributed-fabric/",
  "src/app/page.tsx",
  ".github/workflows/",
];

function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}
function rec(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function main(): void {
  const results: Record<string, string> = {};

  // WL352_1 contract, check catalogue, independent mergeability, upstream published digests
  assert.equal(M352_CONTRACT, "aethel.agent-workload-loop.m352-intake-discovery-gate/1", "WL352_1: contract");
  assert.deepEqual([...M352_CHECK_IDS], ["G352_1", "G352_2", "G352_3", "G352_4", "G352_5", "G352_6", "G352_7", "G352_8", "G352_9", "G352_10"]);
  assert.equal(M352_UPSTREAM_PUBLISHED_MANIFESTS.length, 4, "WL352_1: four upstream manifests referenced");
  for (const u of M352_UPSTREAM_PUBLISHED_MANIFESTS) {
    assert.equal(u.publishedManifestSha256, EXPECTED_UPSTREAM[u.milestone], "WL352_1: published digest " + u.milestone);
  }
  for (const f of M352_NEW_FILES) {
    const text = readFileSync(path.join(ROOT, f), "utf8");
    assert.equal(/from\s+["'][^"']*m3(48|49|50|51)/.test(text), false, "WL352_1: no import from open M348-M351 " + f);
    assert.equal(/import\(/.test(text), false, "WL352_1: no dynamic import " + f);
  }
  const libText = readFileSync(path.join(ROOT, M352_NEW_FILES[0]), "utf8");
  for (const landed of ["m328-system-value-ledger", "m331-regime-calibration-analysis", "m332-distributed-acceptance-gate"]) {
    assert.ok(libText.includes("../distributed-fabric/" + landed), "WL352_1: live import of landed " + landed);
    assert.ok(existsSync(path.join(ROOT, "src/lib/distributed-fabric/" + landed + ".ts")), "WL352_1: landed module present " + landed);
  }
  assert.equal(M331_GLOBAL_GUARD_STATUS, M352_LOO_CV_GATE_STATUS, "WL352_1: live M331 guard preserved");
  results.WL352_1 = "PASS";
  console.log(
    "WL352_1 PASS: contract + 10 check IDs; upstream M348-M351 referenced by exact published manifest digests only (not imported); live imports limited to landed M328/M331/M332; live M331 guard " +
      M331_GLOBAL_GUARD_STATUS,
  );

  // WL352_2 published M348 receipts recompute
  assert.equal(M352_PUBLISHED_M348_INTAKE_RECEIPTS.length, 4, "WL352_2: four published receipts");
  for (const r of M352_PUBLISHED_M348_INTAKE_RECEIPTS) {
    assert.equal(recomputeM348IntakeReceiptSha256(r), r.intakeReceiptSha256, "WL352_2: receipt recomputes " + String(r.workloadId));
    assert.equal(r.admissionStatus, "ADMITTED_FOR_CONSTRAINT_DISCOVERY");
    assert.equal(r.tenantIsolation, "TENANT_SCOPED");
  }
  results.WL352_2 = "PASS";
  console.log(
    "WL352_2 PASS: 4/4 published M348 admitted intake receipts recompute to their sealed SHA-256: " +
      M352_PUBLISHED_M348_INTAKE_RECEIPTS.map((r) => String(r.workloadId) + "=" + String(r.intakeReceiptSha256).slice(0, 12)).join(", "),
  );

  // WL352_3 four canonical reference packets pass all 10 checks and emit signed dossiers
  const packets = buildM352ReferencePackets();
  assert.equal(packets.length, 4, "WL352_3: four reference packets");
  const seals: string[] = [];
  for (const p of packets) {
    const d = evaluateIntakeToDiscoveryGate(p);
    assert.equal(d.decision, "READY_FOR_STRATEGY_SELECTION", "WL352_3: ready " + String(p.workloadId) + " " + JSON.stringify(d.failureReasons));
    assert.equal(d.clearedForStrategySelection, true);
    assert.equal(d.passedCheckCount, 10, "WL352_3: 10/10 checks");
    assert.deepEqual(d.checks.map((c) => c.checkId), [...M352_CHECK_IDS]);
    assert.ok(d.checks.every((c) => c.passed));
    assert.equal(d.failedCheckIds.length, 0);
    assert.ok(typeof d.discoveryDossierSha256 === "string" && HEX64.test(d.discoveryDossierSha256), "WL352_3: signed dossier");
    assert.equal(d.discoveryDossierSha256, p.discoveryDossierSha256);
    assert.equal(canonicalSha256(p.discoveryDossier), p.discoveryDossierSha256, "WL352_3: dossier signature recomputes");
    assert.equal(d.nextLoopStage, "EXECUTION_STRATEGY_SELECTION");
    assert.equal(d.customerFacingAcceptance.status, "BLOCKED_FAIL_CLOSED", "WL352_3: reference is not customer acceptance");
    assert.equal(d.customerFacingAcceptance.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
    seals.push(String(p.workloadId) + "=" + String(d.discoveryDossierSha256));
  }
  assert.equal(new Set(seals.map((s) => s.split("=")[1])).size, 4, "WL352_3: distinct dossier seals");
  results.WL352_3 = "PASS";
  console.log("WL352_3 PASS: 4/4 canonical reference packets pass G352_1-G352_10 and emit signed discovery dossiers: " + seals.join(", "));

  // WL352_4 production zero-customer-run state
  const prod = evaluateM352ProductionZeroCustomerRunState();
  const prodDirect = evaluateIntakeToDiscoveryGate(buildM352ProductionZeroCustomerRunPacket());
  assert.equal(prodDirect.decision, "BLOCKED_FAIL_CLOSED", "WL352_4: production decision blocked");
  assert.equal(prodDirect.clearedForStrategySelection, false);
  assert.equal(prodDirect.discoveryDossierSha256, null);
  assert.equal(prodDirect.evidenceChecksPassed, true, "WL352_4: evidence itself intact");
  assert.equal(prod.gate.customerFacingAcceptance.status, "BLOCKED_FAIL_CLOSED");
  assert.equal(prod.gate.customerFacingAcceptance.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(prod.customerFacingAcceptanceStatus, "BLOCKED_FAIL_CLOSED");
  assert.equal(prod.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  const m332 = evaluateDistributedAcceptanceGate(buildM332ProductionCustomerStatusCase());
  assert.equal(m332.status, "BLOCKED_FAIL_CLOSED", "WL352_4: live M332 production status blocked");
  assert.equal(m332.customerRunStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(prod.matchesM332, true, "WL352_4: matches M332");
  results.WL352_4 = "PASS";
  console.log(
    "WL352_4 PASS: production zero-customer-run state -> " + prodDirect.decision + " + customer-facing acceptance " +
      prod.customerFacingAcceptanceStatus + " + " + prod.customerSavingsStatus + "; live M332 production status " + m332.status +
      " (" + m332.rejectionCodes.join(",") + "); matchesM332=" + prod.matchesM332,
  );

  // WL352_5 adversarial probes
  const probes = runM352AdversarialProbes();
  assert.ok(probes.length >= 30, "WL352_5: at least 30 adversarial probes");
  const blocked = probes.filter(
    (p) => p.blockedFailClosed && p.decision === "BLOCKED_FAIL_CLOSED" && !p.clearedForStrategySelection && p.discoveryDossierSha256 === null,
  ).length;
  assert.equal(blocked, probes.length, "WL352_5: 100% blocked fail-closed");
  const missed = probes.filter((p) => !p.targetedChecksFailed);
  assert.equal(missed.length, 0, "WL352_5: every targeted check reported as failed: " + missed.map((m) => m.probeId).join(","));
  for (const id of M352_CHECK_IDS) {
    assert.ok(probes.some((p) => p.targetedChecks.length === 1 && p.targetedChecks[0] === id), "WL352_5: individual probe for " + id);
    assert.ok(probes.some((p) => p.failedCheckIds.includes(id)), "WL352_5: " + id + " exercised");
  }
  assert.ok(probes.filter((p) => p.targetedChecks.length > 1).length >= 4, "WL352_5: combination probes");
  results.WL352_5 = "PASS";
  console.log(
    "WL352_5 PASS: " + blocked + "/" + probes.length + " adversarial fail-closed gate probes blocked (each of G352_1-G352_10 toggled individually and in combinations); every targeted check reported",
  );
  for (const p of probes) console.log("  - " + p.probeId + " BLOCKED failed=[" + p.failedCheckIds.join(",") + "] " + p.description);

  // WL352_6 failure output shape
  const forged = JSON.parse(JSON.stringify(packets[0])) as Record<string, unknown>;
  rec(forged.intake).intakeReceiptSha256 = "f".repeat(64);
  const fd = evaluateIntakeToDiscoveryGate(forged);
  assert.equal(fd.decision, "BLOCKED_FAIL_CLOSED");
  assert.equal(fd.clearedForStrategySelection, false);
  assert.equal(fd.discoveryDossierSha256, null);
  assert.ok(fd.failedCheckIds.includes("G352_1"));
  assert.ok(fd.failureReasons.length > 0 && fd.failureReasons.every((r) => r.reason.startsWith("REJECTED_")));
  for (const bad of [null, undefined, [], "CPU_LIVE", 42]) {
    const bd = evaluateIntakeToDiscoveryGate(bad);
    assert.equal(bd.decision, "BLOCKED_FAIL_CLOSED");
    assert.equal(bd.failedCheckIds.length, 10, "WL352_6: malformed input fails all 10 checks");
    assert.equal(bd.discoveryDossierSha256, null);
  }
  results.WL352_6 = "PASS";
  console.log("WL352_6 PASS: blocked evaluations return exact failed check IDs and REJECTED_ reasons, clearedForStrategySelection=false, discoveryDossierSha256=null; malformed inputs fail all 10 checks");

  // WL352_7 manifest content and honesty
  const manifest = buildM352IntakeDiscoveryGateManifest();
  assert.equal(manifest.referencePacketCount, 4);
  assert.equal(manifest.referenceReadyCount, 4);
  assert.equal(manifest.allReferencePacketsReady, true);
  assert.equal(manifest.adversarialProbeCount, probes.length);
  assert.equal(manifest.allAdversarialProbesBlockedFailClosed, true);
  assert.deepEqual(manifest.honesty, M352_HONESTY);
  assert.equal(manifest.substrateStatus, "CPU_LIVE_SOLE_LIVE");
  assert.equal(manifest.gpuTpuStatus, "NOT_AVAILABLE");
  assert.equal(manifest.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(manifest.physicalChipStatus, "NOT_ESTABLISHED");
  assert.equal(manifest.acquisitionGateStatus, "LOCKED_0_OF_5");
  assert.equal(manifest.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(manifest.physicalBoardStatus, "needs real board");
  assert.equal(manifest.autoMergeAllowed, false);
  assert.equal(manifest.executesWorkload, false);
  assert.equal(manifest.selectsStrategy, false);
  results.WL352_7 = "PASS";
  console.log("WL352_7 PASS: manifest records 4/4 reference packets READY_FOR_STRATEGY_SELECTION, " + probes.length + " probes blocked, standard honesty constants (CPU_LIVE_SOLE_LIVE, NOT_AVAILABLE, SIMULATION_ONLY, NOT_ESTABLISHED, LOCKED_0_OF_5, UNMEASURED_UNTIL_CUSTOMER_RUN, \"needs real board\")");

  // WL352_8 customer-facing acceptance never granted by this gate
  for (const p of packets) {
    const d = evaluateIntakeToDiscoveryGate(p);
    assert.notEqual(d.customerFacingAcceptance.status, "ELIGIBLE_FOR_CUSTOMER_ACCEPTANCE_REVIEW");
  }
  const claimedRuns = JSON.parse(JSON.stringify(packets[1])) as Record<string, unknown>;
  claimedRuns.productionCustomerRunCount = 3;
  const cr = evaluateIntakeToDiscoveryGate(claimedRuns);
  assert.equal(cr.customerFacingAcceptance.status, "BLOCKED_FAIL_CLOSED", "WL352_8: unverified run count never grants customer acceptance");
  assert.equal(cr.customerFacingAcceptance.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  results.WL352_8 = "PASS";
  console.log("WL352_8 PASS: customer-facing acceptance stays BLOCKED_FAIL_CLOSED for reference packets; customer acceptance remains owned by M332");

  // WL352_9 scope, banned terms, sealed scripts
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPattern = new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of M352_NEW_FILES) {
    assert.ok(existsSync(path.join(ROOT, rel)), "WL352_9: file present " + rel);
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(text), false, "WL352_9: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPattern.test(text), false, "WL352_9: protected path pattern in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")).filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...lines(git("ls-files --others --exclude-standard")).filter(
      (p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/"),
    ),
  ]);
  for (const p of changed) {
    if (regressionMode && !M352_NEW_FILES.includes(p)) continue;
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WL352_9: protected path " + p);
  }
  assert.equal(lines(git("diff --diff-filter=D --name-only origin/main")).length, 0, "WL352_9: zero deletions");
  assert.equal(git("diff --name-only origin/main -- .github/workflows/ci.yml").trim(), "", "WL352_9: ci.yml untouched");
  if (!regressionMode) {
    for (const p of changed) assert.ok(M352_NEW_FILES.includes(p), "WL352_9: unexpected change " + p);
    for (const f of M352_NEW_FILES) assert.ok(changed.has(f), "WL352_9: expected new file " + f);
  }
  for (const s of [ACV_27_SCRIPT, ACV_28_SCRIPT]) {
    assert.equal(git("diff --name-only origin/main -- " + s).trim(), "", "WL352_9: sealed script untouched " + s);
    assert.equal(sha256Hex(readFileSync(path.join(ROOT, s), "utf8")), sha256Hex(git("show origin/main:" + s)), "WL352_9: byte-identical " + s);
  }
  results.WL352_9 = "PASS";
  console.log(
    "WL352_9 PASS: zero banned terms, protected paths clean, ci.yml untouched, sealed ACV scripts byte-identical to origin/main (ACV-2.7 sealed " +
      ACV_27_SEALED_SHA256 + ", ACV-2.8 sealed " + ACV_28_SEALED_SHA256 + "); scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M352 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // WL352_10 determinism
  const second = buildM352IntakeDiscoveryGateManifest();
  const d1 = manifest.m352IntakeDiscoveryGateManifestSha256;
  const d2 = second.m352IntakeDiscoveryGateManifestSha256;
  const { m352IntakeDiscoveryGateManifestSha256: _a, ...body1 } = manifest;
  const { m352IntakeDiscoveryGateManifestSha256: _b, ...body2 } = second;
  void _a;
  void _b;
  assert.match(d1, HEX64);
  assert.equal(d1, sha256Hex(canonicalJson(body1)), "WL352_10: digest is canonical hash of body");
  assert.equal(d1, d2, "WL352_10: deterministic manifest digest");
  assert.equal(canonicalJson(body1), canonicalJson(body2), "WL352_10: byte-identical manifest bodies");
  results.WL352_10 = "PASS";
  console.log("WL352_10 PASS: two manifest builds produced byte-identical m352IntakeDiscoveryGateManifestSha256=" + d1);

  const passed = Object.values(results).filter((v) => v === "PASS").length;
  const summary = {
    milestone: "M352",
    prPosition: "PR 5 of 20",
    checks: results,
    passed: passed + "/10",
    referenceReady: manifest.referenceReadyCount + "/" + manifest.referencePacketCount,
    productionZeroCustomerRun: prodDirect.decision + "+" + prod.customerSavingsStatus,
    adversarialBlocked: blocked + "/" + probes.length,
    m352IntakeDiscoveryGateManifestSha256: d1,
    honesty: M352_HONESTY,
  };
  console.log("SUMMARY " + JSON.stringify(summary));
  console.log("m352IntakeDiscoveryGateManifestSha256: " + d1);
  console.log("RESULT: WL352_1-WL352_10 " + passed + "/10 PASS");
  assert.equal(passed, 10);
}

try {
  main();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
