/**
 * M275 Verification Suite (AT1-AT10):
 * Adversarial Regression, Drift & Tamper Stress Harness.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import {
  ATTACK_VECTOR_IDS,
  M275_HONESTY_FOOTER,
  computeUpstreamFingerprintSha256,
  runAdversarialDriftTamperHarness,
  verifyAdversarialHarnessManifestSeal,
} from "../src/lib/self-advancement/adversarial-drift-tamper-harness";

interface CheckResult {
  readonly id: string;
  readonly passed: boolean;
  readonly detail: string;
}

const results: CheckResult[] = [];

function record(id: string, passed: boolean, detail: string): void {
  results.push({ id, passed, detail });
  console.log("[" + (passed ? "PASS" : "FAIL") + "] " + id + ": " + detail);
}

const NEW_FILES = [
  "src/lib/self-advancement/adversarial-drift-tamper-harness.ts",
  "scripts/check-m275-adversarial-drift-tamper-harness.ts",
];

const EXPECTED_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const repoRoot = path.resolve(__dirname, "..");
  const sha64 = /^[0-9a-f]{64}$/;

  const run1 = runAdversarialDriftTamperHarness();
  const m1 = run1.manifest;
  const run2 = runAdversarialDriftTamperHarness();

  // AT1
  const expectedMilestones = ["M253", "M256", "M259", "M263", "M267"];
  const at1 =
    m1.upstreamAnchors.length === 5 &&
    m1.upstreamAnchors.every((a, i) => a.milestone === expectedMilestones[i]) &&
    m1.upstreamAnchors.every((a) => a.sealVerified && sha64.test(a.manifestDigestSha256)) &&
    m1.allUpstreamSealsVerified &&
    verifyAdversarialHarnessManifestSeal(m1);
  record(
    "AT1",
    at1,
    m1.upstreamAnchors.map((a) => a.milestone + "=" + a.manifestDigestSha256.slice(0, 12) + "(verified=" + a.sealVerified + ")").join(" ") +
      "; manifestSealVerified=" + verifyAdversarialHarnessManifestSeal(m1),
  );

  // AT2
  const at2 =
    m1.cleanControlCount >= 4 &&
    m1.cleanAcceptedCount === m1.cleanControlCount &&
    m1.falsePositiveCount === 0 &&
    m1.falsePositiveRate === 0 &&
    m1.cleanControls.every((c) => c.accepted && c.reasonCode === "ACCEPTED_CLEAN");
  record(
    "AT2",
    at2,
    "clean controls=" + m1.cleanControlCount + " accepted=" + m1.cleanAcceptedCount + " falsePositives=" + m1.falsePositiveCount +
      " falsePositiveRate=" + m1.falsePositiveRate + " [" + m1.cleanControls.map((c) => c.controlId + ":" + c.requesterTenantId + ":" + c.reasonCode).join(", ") + "]",
  );

  const vectorOk = (from: number, to: number): { ok: boolean; detail: string } => {
    const slice = m1.attackAudits.slice(from - 1, to);
    const ok =
      slice.length === to - from + 1 &&
      slice.every((a, i) => a.vectorId === ATTACK_VECTOR_IDS[from - 1 + i] && a.accepted === false && a.observedReasonCode === a.vectorId && a.exactReasonMatch);
    return {
      ok,
      detail: slice.map((a) => a.vectorIndex + ":" + a.vectorId + "->accepted=" + a.accepted + ",reason=" + a.observedReasonCode).join(" | "),
    };
  };

  const v3 = vectorOk(1, 3);
  record("AT3", v3.ok, v3.detail);
  const v6 = vectorOk(4, 6);
  record("AT4", v6.ok, v6.detail);
  const v9 = vectorOk(7, 9);
  record("AT5", v9.ok, v9.detail);
  const v12 = vectorOk(10, 12);
  record("AT6", v12.ok, v12.detail);

  // AT7
  const at7 =
    m1.attackVectorCount === 12 &&
    m1.detectedCount === 12 &&
    m1.detectionRate === 1.0 &&
    m1.allAttackInputDigestsDistinct &&
    m1.attackAudits.every((a) => a.distinctFromCleanControl && sha64.test(a.attackInputDigestSha256));
  record(
    "AT7",
    at7,
    "detected=" + m1.detectedCount + "/" + m1.attackVectorCount + " detectionRate=" + m1.detectionRate +
      " allDistinct=" + m1.allAttackInputDigestsDistinct,
  );

  // AT8
  const upstreamNow = computeUpstreamFingerprintSha256();
  const imm = m1.immutability;
  const at8 =
    imm.upstreamUnchanged &&
    imm.cleanControlsUnchanged &&
    imm.upstreamFingerprintBeforeSha256 === upstreamNow &&
    run1.cleanEnvelopes.every((e, i) => {
      const c = m1.cleanControls[i];
      return c !== undefined && c.controlId === e.envelopeId;
    }) &&
    m1.cleanControls.every((c) => c.accepted);
  record(
    "AT8",
    at8,
    "upstream before=" + imm.upstreamFingerprintBeforeSha256.slice(0, 12) + " after=" + imm.upstreamFingerprintAfterSha256.slice(0, 12) +
      " fresh=" + upstreamNow.slice(0, 12) + " unchanged=" + imm.upstreamUnchanged + "; clean before=" +
      imm.cleanControlsDigestBeforeSha256.slice(0, 12) + " after=" + imm.cleanControlsDigestAfterSha256.slice(0, 12) +
      " unchanged=" + imm.cleanControlsUnchanged,
  );

  // AT9
  const h = m1.honestyPosture;
  const bannedPatterns: readonly [string, RegExp][] = [
    ["banned-word-1", new RegExp("\\b" + "lay" + "er\\b", "i")],
    ["banned-word-2", new RegExp("diag" + "nos", "i")],
    ["banned-word-3", new RegExp("\\b" + "pati" + "ents?\\b", "i")],
    ["untyped-escape", new RegExp("\\b" + "an" + "y\\b")],
    ["protected-path", new RegExp("/ro" + "e|mis" + "diag" + "nos|global-" + "snapshot|/glob" + "al/", "i")],
  ];
  const hits: string[] = [];
  for (const rel of NEW_FILES) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    for (const [label, re] of bannedPatterns) {
      if (re.test(content)) hits.push(rel + ":" + label);
    }
  }
  const at9 =
    h.substrateStatus === "CPU_LIVE" &&
    h.virtualSiliconMode === "SIMULATION_ONLY" &&
    h.evidenceOnly === true &&
    h.canOverrideCpuGate === false &&
    h.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
    h.claimedAchievedSavings === false &&
    h.gpuTpuStatus === "NOT_AVAILABLE" &&
    m1.honestyFooter === EXPECTED_FOOTER &&
    M275_HONESTY_FOOTER === EXPECTED_FOOTER &&
    hits.length === 0;
  record(
    "AT9",
    at9,
    "substrate=" + h.substrateStatus + " virtualSilicon=" + h.virtualSiliconMode + " evidenceOnly=" + h.evidenceOnly +
      " canOverrideCpuGate=" + h.canOverrideCpuGate + " customerSavings=" + h.customerSavingsStatus +
      " footerMatch=" + (m1.honestyFooter === EXPECTED_FOOTER) + " banned-term hits=" + hits.length + (hits.length ? " (" + hits.join(", ") + ")" : ""),
  );

  // AT10
  const statusOut = execSync("git status --porcelain -uall", { cwd: repoRoot, encoding: "utf8" });
  const allowed = new Set(NEW_FILES);
  const unexpected: string[] = [];
  for (const line of statusOut.split("\n").filter((l) => l.trim().length > 0)) {
    const p = line.slice(3).trim();
    const code = line.slice(0, 2).trim();
    if (!allowed.has(p) || (code !== "??" && code !== "A")) unexpected.push(line.trim());
  }
  const diffExisting = execSync("git diff --name-only HEAD", { cwd: repoRoot, encoding: "utf8" }).trim();
  const deterministic =
    m1.adversarialHarnessManifestSha256 === run2.manifest.adversarialHarnessManifestSha256 &&
    sha64.test(m1.adversarialHarnessManifestSha256) &&
    JSON.stringify(m1.attackAudits) === JSON.stringify(run2.manifest.attackAudits);
  record(
    "AT10",
    deterministic && unexpected.length === 0 && diffExisting.length === 0,
    "adversarialHarnessManifestSha256 run1=" + m1.adversarialHarnessManifestSha256 + " run2=" + run2.manifest.adversarialHarnessManifestSha256 +
      " identical=" + deterministic + "; unexpected paths=" + unexpected.length + "; modified existing=" + (diffExisting.length === 0 ? "0" : diffExisting),
  );

  const passedCount = results.filter((r) => r.passed).length;
  console.log("\nM275 Verification Summary: " + passedCount + "/" + results.length + " PASS");
  console.log("adversarialHarnessManifestSha256=" + m1.adversarialHarnessManifestSha256);
  console.log("detectionRate=" + m1.detectionRate + " (" + m1.detectedCount + "/" + m1.attackVectorCount + ") falsePositiveRate=" + m1.falsePositiveRate);
  for (const a of m1.attackAudits) {
    console.log("  V" + a.vectorIndex + " " + a.vectorId + " control=" + a.cleanControlId + " reason=" + a.observedReasonCode + " allFailed=[" + a.allFailedReasons.join(",") + "]");
  }
  if (passedCount !== results.length) process.exit(1);
}

try {
  main();
} catch (err) {
  console.error("M275 check script failed:", err);
  process.exit(1);
}
