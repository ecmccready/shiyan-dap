/**
 * M498 verification suite: Acquisition-Agent Executive Proof Pack & Objection-Proof Disclosure Bundle.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PRODUCTION_LAUNCH_NEW_FILES_M498,
  buildM498AgentProofPackManifest,
  buildM498AgentProofPackManifestUncached,
  verifyM498AgentProofPackManifest,
} from "../src/lib/production-launch/m498-agent-proof-pack";

const ROOT = process.cwd();

function run(): void {
  const m1 = buildM498AgentProofPackManifest();
  const m2 = buildM498AgentProofPackManifestUncached();
  assert.equal(m1.agentProofPackSha256, m2.agentProofPackSha256, "deterministic");
  assert.equal(m1.headlineWins.length, 4);
  assert.equal(m1.objectionResponses.length, 6);
  assert.equal(m1.nonWinDisclosureCount, 13);
  assert.equal(m1.nonWinDisclosures.length, 13);
  assert.equal(m1.sourcesVerified, true);
  assert.equal(m1.zeroLiveAcceleratorHardwareClaims, true);
  assert.equal(m1.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(verifyM498AgentProofPackManifest(m1).accepted, true);
  assert.equal(verifyM498AgentProofPackManifest(JSON.parse(JSON.stringify(m1))).accepted, true);

  const mutations: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["savings", { ...m1, claimedAchievedSavings: true }],
    ["billing", { ...m1, billingWritesEnabled: true }],
    ["gate", { ...m1, acquisitionGateLocked: false }],
    ["accelerator", { ...m1, zeroLiveAcceleratorHardwareClaims: false }],
    ["nonwins", { ...m1, nonWinDisclosures: m1.nonWinDisclosures.slice(1) }],
    ["seal", { ...m1, agentProofPackSha256: "1".repeat(64) }],
  ];
  for (const [label, mutated] of mutations) {
    assert.equal(verifyM498AgentProofPackManifest(mutated).accepted, false, label + " must be rejected");
  }

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y" + "\\b"),
    new RegExp("\\bas\\s+" + "an" + "y" + "\\b"),
    new RegExp("<" + "an" + "y" + ">"),
  ];
  for (const rel of PRODUCTION_LAUNCH_NEW_FILES_M498) {
    const text = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(text), false, "banned pattern " + re + " in " + rel);
  }

  console.log("M498 PASS: acquisition-agent executive proof pack");
  console.log("  agentProofPackSha256=" + m1.agentProofPackSha256);
  console.log("  nonWinDisclosureCount=" + m1.nonWinDisclosureCount);
}

run();
