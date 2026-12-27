/**
 * M574 - Unseen-Workload Transfer & Sealed Ledger Panel check.
 * Pass 3, PR 2 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 *   MG574_1: panel and check exist; panel is server-safe
 *   MG574_2: hash chain verifies from the genesis hash; 12 entries
 *   MG574_3: Merkle root and every inclusion proof verify
 *   MG574_4: independent replay reproduces; edited entry rejected
 *   MG574_5: sealed motifs and negative priors shown with Gen-3 transfer outcome
 *   MG574_6: zero banned terms, escape types, overclaims
 *   MG574_7: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  buildUnseenTransferLedger,
  buildUnseenTransferLedgerUncached,
  verifyLedgerChain,
  verifyInclusion,
} from "../src/components/multigen-successor/UnseenTransferLedgerPanel";

const ROOT = path.resolve(__dirname, "..");

const PASS3_FILES: readonly string[] = [
  "src/components/multigen-successor/MultiGenConvergenceCard.tsx",
  "scripts/check-m573-multigen-card.ts",
  "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx",
  "scripts/check-m574-unseen-transfer-panel.ts",
  "src/app/convergence/page.tsx",
  "scripts/check-m575-convergence-route.ts",
  "src/lib/multigen-successor/m576-convergence-e2e-audit.ts",
  "scripts/check-m576-convergence-e2e-audit.ts",
  "src/lib/multigen-successor/m577-multigen-convergence-gate.ts",
  "scripts/check-m577-multigen-convergence-gate.ts",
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
  "fixtures/",
  "src/app/page.tsx",
  "package.json",
  "package-lock.json",
  "db/migrations",
  "next.config.ts",
  "src/lib/customer-execution/",
  "src/lib/unified-proof-evidence/",
  "src/components/UnifiedProofEvidenceCard.tsx",
  "src/app/successor/",
  "src/components/successor-machine/",
  "src/lib/successor-machine-proof/m561-",
  "src/lib/successor-machine-proof/m562-",
  "scripts/check-m561-",
  "scripts/check-m562-",
] as const;

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function readRel(rel: string): string {
  const full = path.join(ROOT, rel);
  assert.equal(existsSync(full), true, "Missing required file: " + rel);
  return readFileSync(full, "utf8");
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function mergeBase(): string {
  try {
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    execSync("git fetch --no-tags origin main:refs/remotes/origin/main", { cwd: ROOT, stdio: "ignore" });
    return execSync("git merge-base origin/main HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  }
}

function main(): void {
  const started = Date.now();
  const panelFile = "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx";
  const panel = readRel(panelFile);

  readRel("scripts/check-m574-unseen-transfer-panel.ts");
  assert.equal(panel.includes('"use client"'), false, "MG574_1: panel must be server-safe");
  assert.equal(panel.includes("export function UnseenTransferLedgerPanel"), true, "MG574_1: component export missing");
  assert.equal(panel.includes("data-unseen-transfer-ledger-panel={M574_MILESTONE}"), true, "MG574_1: marker missing");
  console.log("MG574_1 PASS: UnseenTransferLedgerPanel exists and is server-safe");

  const l = buildUnseenTransferLedger();
  assert.equal(l.entries.length, 12, "MG574_2: expected 12 ledger entries");
  assert.equal(verifyLedgerChain(l.entries), true, "MG574_2: chain failed");
  assert.equal(l.entries[0].previousEntryHash, "0".repeat(64), "MG574_2: genesis mismatch");
  assert.equal(l.ledgerHeadHash, l.entries[l.entries.length - 1].entryHash);
  console.log("MG574_2 PASS: " + String(l.entries.length) + "-entry hash chain verified; head " + l.ledgerHeadHash.slice(0, 12));

  assert.equal(l.inclusionProofs.length, l.entries.length);
  for (const ip of l.inclusionProofs) {
    assert.equal(ip.verified, true);
    assert.equal(verifyInclusion(ip.leafSha256, ip.steps, l.merkleRootSha256), true, "MG574_3: inclusion failed " + String(ip.index));
  }
  const bad = l.inclusionProofs[0].steps.map((s, i) => (i === 0 ? { ...s, siblingSha256: "f".repeat(64) } : s));
  assert.equal(verifyInclusion(l.inclusionProofs[0].leafSha256, bad, l.merkleRootSha256), false, "MG574_3: broken inclusion accepted");
  console.log("MG574_3 PASS: Merkle root " + l.merkleRootSha256.slice(0, 12) + "; " + String(l.inclusionProofs.length) + "/" + String(l.inclusionProofs.length) + " inclusion proofs verified; broken proof rejected");

  const again = buildUnseenTransferLedgerUncached();
  assert.equal(again.ledgerSha256, l.ledgerSha256, "MG574_4: ledger not deterministic");
  assert.equal(l.replay.reproduced, true, "MG574_4: replay not reproduced");
  assert.equal(l.replay.tamperedEntryRejected, true, "MG574_4: tamper accepted");
  console.log("MG574_4 PASS: independent replay reproduced; edited entry rejected; ledger " + l.ledgerSha256.slice(0, 12));

  assert.equal(l.motifRows.length, 7, "MG574_5: expected 7 sealed motifs");
  assert.equal(l.motifRows.filter((m) => m.sealedBy === "GEN_1_SEED").length, 4);
  assert.equal(l.motifRows.filter((m) => m.sealedBy === "GEN_2_UNSEEN").length, 3);
  assert.equal(l.negativePriorCount, 3);
  assert.equal(l.motifRows.every((m) => m.gen3Outcome === "MOTIF_HIT"), true, "MG574_5: motif did not transfer on Gen-3");
  for (const marker of ["data-multigen-motif-table", "View the hash-chained ledger entries", "View Merkle root and inclusion proofs"]) {
    assert.equal(panel.includes(marker), true, "MG574_5: progressive disclosure missing " + marker);
  }
  console.log("MG574_5 PASS: 7 sealed motifs (4 from Gen-1, 3 from Gen-2), 3 non-win records, all MOTIF_HIT on Gen-3");

  const banned = [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
  for (const rel of [panelFile, "scripts/check-m574-unseen-transfer-panel.ts"]) {
    const content = readRel(rel);
    for (const re of banned) assert.equal(re.test(content), false, "MG574_6: banned term " + String(re) + " in " + rel);
  }
  console.log("MG574_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = panel.split("\n").filter((x) => /^\s*(import|export)\b.*\bfrom\b/.test(x) || /\bimport\(/.test(x));
  assert.equal(importLines.some((x) => /m56[2-9]-|m57[0-2]-/i.test(x)), false, "MG574_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith(".next/") && p !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MG574_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MG574_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MG574_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MG574_7: sealed script drifted " + s);
  }
  console.log("MG574_7 PASS: purely additive, zero frozen paths, no M562-M572 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
