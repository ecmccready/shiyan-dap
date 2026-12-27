/**
 * M589 - Computational Material Z Sealed Ledger & Merkle Inclusion Replay Panel check.
 * Pass 3, PR 2 of 5 in the M578-M592 Computational Material Z sequence.
 *
 *   MZ589_1: panel and check exist; panel is server-safe
 *   MZ589_2: hash-chained ledger with 12 entries, non-wins preserved, chain verifies
 *   MZ589_3: Merkle root and every inclusion proof verified
 *   MZ589_4: independent replay reproduced; edited, reordered, and dropped entries rejected
 *   MZ589_5: progressive disclosure for outside technical diligence
 *   MZ589_6: zero banned terms, escape types, overclaims
 *   MZ589_7: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildMaterialZConstitutiveProof } from "../src/components/material-z/MaterialZConstitutiveCard";
import {
  buildMaterialZLedger,
  buildMaterialZLedgerUncached,
  verifyInclusion,
  verifyLedgerChain,
  type MaterialZLedgerEntry,
} from "../src/components/material-z/MaterialZLedgerPanel";

const ROOT = path.resolve(__dirname, "..");

const MZ_PASS3_FILES: readonly string[] = [
  "src/components/material-z/MaterialZConstitutiveCard.tsx",
  "scripts/check-m588-material-z-card.ts",
  "src/components/material-z/MaterialZLedgerPanel.tsx",
  "scripts/check-m589-material-z-ledger-panel.ts",
  "src/app/material-z/page.tsx",
  "scripts/check-m590-material-z-route.ts",
  "src/lib/material-z/m591-material-z-e2e-audit.ts",
  "scripts/check-m591-material-z-e2e-audit.ts",
  "src/lib/material-z/m592-material-z-convergence-gate.ts",
  "scripts/check-m592-material-z-convergence-gate.ts",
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

function bannedTermPatterns(): RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
}

function main(): void {
  const started = Date.now();
  const panelFile = "src/components/material-z/MaterialZLedgerPanel.tsx";
  const panel = readRel(panelFile);
  readRel("scripts/check-m589-material-z-ledger-panel.ts");
  assert.equal(/"use client"/.test(panel), false, "MZ589_1: panel must be server-safe");
  assert.equal(panel.includes("export default MaterialZLedgerPanel"), true, "MZ589_1: default export");
  console.log("MZ589_1 PASS: panel and check exist; server-safe component");

  const l = buildMaterialZLedger();
  const proof = buildMaterialZConstitutiveProof();
  assert.equal(l.proofSha256, proof.proofSha256, "MZ589_2: ledger not bound to proof");
  assert.equal(l.entries.length, 12, "MZ589_2: expected 12 entries");
  assert.equal(verifyLedgerChain(l.entries), true, "MZ589_2: chain invalid");
  assert.equal(l.ledgerHeadHash, l.entries[l.entries.length - 1].entryHash);
  for (const kind of ["SINGLE_RUN_NON_WIN_PRESERVED", "OOD_CONTROL_NON_WIN_PRESERVED", "PROFILE_A_B_C_BOUNDARY_SEALED"]) {
    assert.equal(l.entries.some((e) => e.kind === kind), true, "MZ589_2: missing " + kind);
  }
  assert.equal(panel.includes("data-material-z-ledger-entry={e.kind}"), true);
  const single = l.entries.find((e) => e.kind === "SINGLE_RUN_NON_WIN_PRESERVED");
  assert.equal(single !== undefined && single.summary.includes(proof.structuralMemory.singleRunVerdict), true);
  console.log("MZ589_2 PASS: " + String(l.entries.length) + " hash-chained entries, chain verified, non-wins preserved; head " + l.ledgerHeadHash.slice(0, 12));

  assert.equal(l.inclusionProofs.length, l.entries.length);
  for (const ip of l.inclusionProofs) {
    assert.equal(ip.verified, true, "MZ589_3: inclusion proof " + String(ip.index));
    assert.equal(verifyInclusion(ip.leafSha256, ip.steps, l.merkleRootSha256), true, "MZ589_3: re-verify " + String(ip.index));
    assert.equal(ip.leafSha256, l.entries[ip.index].entryHash);
  }
  assert.equal(/^[0-9a-f]{64}$/.test(l.merkleRootSha256), true);
  console.log("MZ589_3 PASS: " + String(l.inclusionProofs.length) + "/" + String(l.entries.length) + " Merkle inclusion proofs verified; root " + l.merkleRootSha256);

  const again = buildMaterialZLedgerUncached();
  assert.equal(again.ledgerSha256, l.ledgerSha256, "MZ589_4: ledger not deterministic");
  const r = l.replay;
  assert.equal(r.reproduced, true, "MZ589_4: replay not reproduced");
  assert.equal(r.tamperedEntryRejected && r.reorderedEntriesRejected && r.droppedEntryRejected, true);
  const forged: MaterialZLedgerEntry[] = l.entries.map((e, i) => (i === 3 ? { ...e, payloadSha256: "f".repeat(64) } : e));
  assert.equal(verifyLedgerChain(forged), false, "MZ589_4: forged payload accepted");
  const ip0 = l.inclusionProofs[0];
  assert.equal(verifyInclusion(l.entries[1].entryHash, ip0.steps, l.merkleRootSha256), false, "MZ589_4: forged leaf accepted");
  console.log("MZ589_4 PASS: replay reproduced (ledger " + l.ledgerSha256.slice(0, 12) + "); edited, reordered, dropped, forged-payload entries and forged inclusion leaf rejected");

  assert.equal((panel.match(/<details/g) ?? []).length >= 3, true, "MZ589_5: progressive disclosure");
  assert.equal(panel.includes("How an independent reviewer replays this"), true);
  assert.equal(panel.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]"), true);
  console.log("MZ589_5 PASS: progressive disclosure with ledger, inclusion proofs, and replay steps");

  const files = [panelFile, "scripts/check-m589-material-z-ledger-panel.ts"];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of bannedTermPatterns()) assert.equal(re.test(content), false, "MZ589_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i, /canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(panel), false, "MZ589_6: overclaim " + String(re));
  }
  console.log("MZ589_6 PASS: 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = panel.split("\n").filter((x) => /^\s*(import|export)\b.*\bfrom\b/.test(x) || /\bimport\(/.test(x));
  assert.equal(importLines.some((x) => /m5(7[89]|8[0-7])-/i.test(x)), false, "MZ589_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (f) => f !== "tsconfig.tsbuildinfo" && !f.startsWith(".next/") && f !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MZ589_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MZ589_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !MZ_PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MZ589_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MZ589_7: sealed script drifted " + s);
  }
  console.log("MZ589_7 PASS: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
