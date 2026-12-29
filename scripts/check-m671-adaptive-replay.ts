import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "../src/lib/autonomous-heterogeneous-compute/m645-five-term-cpu-instrumentation";
import {
  M670_FILE_SHA256,
  PROTOCOL_COMMIT,
  PROTOCOL_FILE_SHA256,
  PROTOCOL_REL,
  REPLAY_LABEL,
  REPLAY_RECEIPT_REL,
  buildReplay,
  fileSha256,
  readJson,
} from "../src/lib/autonomous-heterogeneous-compute/m671-adaptive-replay";

const ROOT = process.cwd();
const stored = readJson(REPLAY_RECEIPT_REL) as Record<string, unknown> & { receiptSha256: string };
const { receiptSha256, ...storedBody } = stored;
assert.equal(sha256Canonical(storedBody), receiptSha256, "replay receipt seal must verify");

// Protocol frozen before comparisons, unchanged since its commit
assert.equal(fileSha256(PROTOCOL_REL), PROTOCOL_FILE_SHA256, "protocol file must be unchanged");
const protocolAtCommit = execFileSync("git", ["show", PROTOCOL_COMMIT + ":" + PROTOCOL_REL], { cwd: ROOT });
assert.equal(sha256Canonical(JSON.parse(protocolAtCommit.toString("utf8"))), sha256Canonical(readJson(PROTOCOL_REL)), "protocol must match the pre-registration commit");
execFileSync("git", ["merge-base", "--is-ancestor", PROTOCOL_COMMIT, "HEAD"], { cwd: ROOT });

// Source receipt untouched
assert.equal(fileSha256("src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"), M670_FILE_SHA256, "M670 receipt must be unchanged");

// Deterministic recomputation must reproduce the sealed receipt
const recomputed = buildReplay();
assert.equal(sha256Canonical(recomputed), receiptSha256, "recomputed replay must match sealed receipt");

assert.equal(stored.evidenceLabel, REPLAY_LABEL);
assert.equal(stored.notNewCpuLiveResult, true);
assert.equal(stored.notHeldOutEvidence, true);
assert.equal(stored.benchmarksRun, false);
assert.equal(stored.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
const source = stored.source as { m670SealVerified: boolean; heldOutCasesUsed: boolean; m670NoiseFloor: number };
assert.equal(source.m670SealVerified, true);
assert.equal(source.heldOutCasesUsed, false);
assert.equal(source.m670NoiseFloor, 0.03892);

const m671 = stored.m671AdaptiveBudget as { verdict: string };
const m672 = stored.m672CostSurface as { verdict: string };
const m673 = stored.m673AdaptiveAllocation as { status: string };
const m674 = stored.m674CrossModelTransfer as { verdict: string };
assert.ok(["PASS", "DROP"].includes(m671.verdict));
assert.ok(["PASS", "DROP"].includes(m672.verdict));
assert.ok(["PASS", "DROP"].includes(m674.verdict));
if (m672.verdict !== "PASS") assert.equal(m673.status, "SKIPPED", "M673 must be skipped unless a real signal exists");

const doc = readFileSync(path.join(ROOT, "docs/M671_M674_ADAPTIVE_REPLAY.md"), "utf8");
const bannedDoc = new RegExp("\\b" + "lay" + "er\\b|" + "diag" + "nos|" + "pati" + "ent", "i");
assert.equal(bannedDoc.test(doc), false, "docs banned term");
assert.ok(doc.includes("RETROSPECTIVE_REPLAY"));
assert.ok(doc.includes(receiptSha256.slice(0, 12)));
assert.ok(doc.includes(PROTOCOL_COMMIT.slice(0, 8)));

console.log(
  JSON.stringify(
    {
      milestone: "M671-M674",
      status: "M671_M674_REPLAY_VERIFIED",
      evidenceLabel: stored.evidenceLabel,
      receiptSha256,
      m671: m671.verdict,
      m672: m672.verdict,
      m673: m673.status,
      m674: m674.verdict,
    },
    null,
    2
  )
);
