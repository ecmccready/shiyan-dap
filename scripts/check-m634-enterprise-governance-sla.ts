/**
 * M634 verification suite: enterprise governance, SLA guardrails, standing rules.
 * Pass 3, PR 1 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildM634Manifest,
  evaluateGovernanceRequest,
  honestGovernanceClaim,
  validateGovernanceClaim,
  ENTERPRISE_HONESTY_FOOTER,
} from "../src/lib/enterprise-runtime/m634-enterprise-governance-sla";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/lib/enterprise-runtime/m634-enterprise-governance-sla.ts",
  "scripts/check-m634-enterprise-governance-sla.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const a = buildM634Manifest();
  const b = buildM634Manifest();
  assert.equal(a.m634ManifestSha256, b.m634ManifestSha256, "deterministic manifest");
  assert.equal(a.honestyFooter, FOOTER);
  assert.equal(ENTERPRISE_HONESTY_FOOTER, FOOTER);
  assert.equal(a.vercelDefaultStorageEphemeral, true, "landed resolver uses /tmp on Vercel");
  for (const o of a.storageObservations) {
    console.log("  " + o.observationId + " root=" + o.resolvedRootKind + " durable=" + String(o.durableByLandedResolver));
  }
  console.log("M634_1 PASS: storage observation recorded; Vercel default is ephemeral /tmp (release-blocking)");

  for (const d of a.governanceDecisions) console.log("  " + d.requestId + " " + d.decision + " " + d.reason);
  assert.equal(a.governanceDecisionsAsExpected, true);
  assert.equal(a.allowedCount, 4);
  assert.equal(a.deniedCount, 8);
  const cross = evaluateGovernanceRequest({ requestId: "X", callerTenantId: "t1", resourceTenantId: "t2", operation: "READ_EXPERIENCE", storageRootKind: "DURABLE_TENANT_SCOPED", claimsCustomerSla: false, customerRunVerified: false });
  assert.equal(cross.reason, "SLA_02_TENANT_ISOLATION");
  assert.equal(a.slaGuardrails.length, 6);
  console.log("M634_2 PASS: tenant isolation and SLA guardrails decided 12 reference requests as expected (4 allow, 8 deny fail-closed); audit digest " + a.auditDigestSha256);

  assert.deepEqual(a.proprietaryAdvantages.map((x) => x.advantageId), ["A", "B", "C", "D"]);
  assert.equal(a.fivePriorities.length, 5);
  assert.equal(a.standingDevelopmentRules.length, 5);
  assert.equal(a.blackwellChallengeStrategy.evidenceMode, "SIMULATION_ONLY");
  assert.equal(a.blackwellChallengeStrategy.liveHardwareMeasured, false);
  console.log("M634_3 PASS: advantages A-D matrix, five priorities, Blackwell strategy (SIMULATION_ONLY), five standing rules");

  for (const p of a.probes) console.log((p.rejected ? "REJECTED " : "MISSED   ") + p.probeId + " " + p.attack);
  assert.equal(a.probesRejected, 10);
  assert.equal(validateGovernanceClaim(honestGovernanceClaim()), true);
  assert.equal(a.billingWritesEnabled, false);
  assert.equal(a.verdict, "ENTERPRISE_GOVERNANCE_CONTRACT_SEALED_STORAGE_RELEASE_BLOCKING");
  console.log("M634_4 PASS: 10/10 SLA and overclaim probes rejected; verdict " + a.verdict);

  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const guarded = new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i");
  for (const rel of FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, rel + " banned " + String(re));
    assert.equal(guarded.test(content) || guarded.test(rel), false, rel + " protected");
    for (const line of content.split("\n")) {
      if (/^\s*(import|export)\b.*\bfrom\b/.test(line)) assert.equal(/m6(2[4-9]|3[0-3])-/.test(line), false, "parallel pass import");
    }
  }
  console.log("M634_5 PASS: 0 banned terms, 0 protected-path matches, 0 Pass 1 / Pass 2 imports");
  console.log("M634 PASS: manifest " + a.m634ManifestSha256);
}

main();
