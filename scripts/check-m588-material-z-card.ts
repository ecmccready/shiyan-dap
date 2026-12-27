/**
 * M588 - Computational Material Z Constitutive Card check.
 * Pass 3, PR 1 of 5 in the M578-M592 Computational Material Z sequence.
 *
 *   MZ588_1: card and check exist; card is a server-safe component
 *   MZ588_2: X / Y / Z computational material model and equations presented; zero physical-material claims
 *   MZ588_3: deterministic proof; CPU_LIVE constitutive stiffness recomputed from M434 / M435 / M436
 *   MZ588_4: structural-memory C_construct reduction with full cost charged; N = 1 and OOD stay NOT_PROMOTED
 *   MZ588_5: SIMULATION_ONLY black-energy conservation floor CELL -> CLUSTER -> GLOBAL and multiscale medium
 *   MZ588_6: Profile A/B/C honesty footer; zero banned terms, escape types, overclaims
 *   MZ588_7: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  MATERIAL_Z_HONESTY_FOOTER,
  buildMaterialZConstitutiveProof,
  buildMaterialZConstitutiveProofUncached,
} from "../src/components/material-z/MaterialZConstitutiveCard";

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
  const cardFile = "src/components/material-z/MaterialZConstitutiveCard.tsx";
  const card = readRel(cardFile);
  readRel("scripts/check-m588-material-z-card.ts");
  assert.equal(/"use client"/.test(card), false, "MZ588_1: card must be server-safe");
  assert.equal(card.includes("export default MaterialZConstitutiveCard"), true, "MZ588_1: default export");
  console.log("MZ588_1 PASS: card and check exist; server-safe component");

  for (const marker of ['data-material-z-axis={a.axis}', "{MATERIAL_Z_DEFINITION}", "{MATERIAL_Z_STIFFNESS_EQUATION}", "{MATERIAL_Z_CONSERVATION_EQUATION}", "{MATERIAL_Z_MEMORY_EQUATION}"]) {
    assert.equal(card.includes(marker), true, "MZ588_2: missing " + marker);
  }
  const p = buildMaterialZConstitutiveProof();
  assert.deepEqual(p.axes.map((a) => a.axis), ["X", "Y", "Z"], "MZ588_2: axes");
  assert.equal(p.materialScope, "COMPUTATIONAL_MATERIAL_ONLY");
  assert.equal(p.physicalMaterialClaim, false);
  assert.equal(/\bphysical material (property|properties)?\s*(is|are)?\s*(measured|established|validated)\b/i.test(card), false, "MZ588_2: physical material claim");
  console.log("MZ588_2 PASS: X / Y / Z computational material model presented; materialScope COMPUTATIONAL_MATERIAL_ONLY");

  const again = buildMaterialZConstitutiveProofUncached();
  assert.equal(again.proofSha256, p.proofSha256, "MZ588_3: proof not deterministic");
  const k = p.stiffness;
  assert.equal(k.substrate, "CPU_LIVE");
  assert.equal(k.allExactnessVerified, true, "MZ588_3: exactness");
  assert.equal(k.heldOutRmse < k.pureLinearHeldOutRmse, true, "MZ588_3: stiffness surface not better than pure linear");
  assert.equal(k.tangentStepsAccepted + k.tangentStepsRolledBack, k.tangentStepsProposed, "MZ588_3: tangent step accounting");
  console.log(
    "MZ588_3 PASS: deterministic proof " + p.proofSha256.slice(0, 12) + "; held-out RMSE " + k.heldOutRmse.toFixed(4) +
      " vs pure linear " + k.pureLinearHeldOutRmse.toFixed(4) + "; Kendall tau-b " + k.heldOutKendallTauB.toFixed(4) +
      "; tangent steps " + String(k.tangentStepsAccepted) + "/" + String(k.tangentStepsProposed) + " accepted",
  );

  const m = p.structuralMemory;
  assert.equal(m.constructionCostIncluded, true);
  assert.equal(m.lookupCostIncluded, true);
  assert.equal(m.allOracleExact, true, "MZ588_4: oracle exactness");
  assert.equal(m.unseenInputsDisjoint, true, "MZ588_4: unseen inputs not disjoint");
  assert.equal(m.gen2GuidedCConstruct < m.gen1GuidedCConstruct && m.gen1GuidedCConstruct < m.coldCConstruct, true, "MZ588_4: memory did not reduce C_construct");
  assert.equal(m.singleRunFullCostAdvantage > 0 || m.singleRunVerdict === "NOT_PROMOTED", true, "MZ588_4: single-run promotion without positive full-cost advantage");
  assert.equal(m.oodVerdict, "NOT_PROMOTED", "MZ588_4: OOD control promoted");
  assert.equal(m.oodNonWinPreserved, true, "MZ588_4: OOD non-win dropped");
  assert.equal(card.includes('data-material-z-ood-control'), true);
  assert.equal(card.includes('data-material-z-single-run-verdict={m.singleRunVerdict}'), true);
  console.log(
    "MZ588_4 PASS: C_construct " + String(m.coldCConstruct) + " cold -> " + String(m.gen1GuidedCConstruct) + " Gen-1 guided (-" +
      (m.coldToGen1GuidedReduction * 100).toFixed(2) + "%) -> " + String(m.gen2GuidedCConstruct) + " Gen-2 guided (-" +
      (m.coldToGen2GuidedReduction * 100).toFixed(2) + "%); N* " + String(m.coldNStar) + " -> " + String(m.gen2GuidedNStar) +
      "; N = 1 " + (m.singleRunFullCostAdvantage * 100).toFixed(2) + "% " + m.singleRunVerdict + "; OOD " +
      (m.oodSingleRunAdvantage * 100).toFixed(2) + "% " + m.oodVerdict,
  );

  const be = p.blackEnergy;
  assert.equal(be.profile, "PROFILE_B_SIMULATION_ONLY");
  assert.equal(be.canOverrideCpuGate, false);
  assert.equal(be.evidenceOnly, true);
  assert.deepEqual(be.scales.map((s) => s.scale), ["CELL", "CLUSTER", "GLOBAL"]);
  assert.equal(be.allResidualsStrictlyPositive, true);
  assert.equal(be.residualShareNonDecreasingWithScale, true);
  assert.equal(be.allEtaWithinOpenClosedUnitInterval, true);
  assert.equal(be.manifestVerified, true);
  assert.equal(be.scales[0].meanEtaBound > be.scales[1].meanEtaBound && be.scales[1].meanEtaBound > be.scales[2].meanEtaBound, true);
  const vs = p.multiscaleMedium;
  assert.equal(vs.liveHardwareMeasured, false);
  assert.equal(vs.manifestVerified, true);
  assert.deepEqual([...vs.referenceEnvelopeIds], ["B200_CLASS_SINGLE_NODE_REF", "GB300_NVL72_CLASS_RACK_REF"]);
  assert.equal(card.includes("data-material-z-black-energy-table"), true);
  console.log(
    "MZ588_5 PASS: SIMULATION_ONLY etaBound " + be.scales.map((s) => s.meanEtaBound.toFixed(4)).join(" -> ") +
      "; residual strictly positive; multiscale medium verified, liveHardwareMeasured false",
  );

  for (const marker of ["Profile A", "CPU_LIVE", "Profile B", "SIMULATION_ONLY", "canOverrideCpuGate: false", "Profile C", "NOT_ESTABLISHED", 'Physical board remains "needs real board".', "computational material, never a physical material"]) {
    assert.equal(MATERIAL_Z_HONESTY_FOOTER.includes(marker), true, "MZ588_6: footer missing " + marker);
  }
  assert.equal(card.includes("{MATERIAL_Z_HONESTY_FOOTER}"), true);
  const files = [cardFile, "scripts/check-m588-material-z-card.ts"];
  for (const rel of files) {
    const content = readRel(rel);
    for (const re of bannedTermPatterns()) assert.equal(re.test(content), false, "MZ588_6: banned term " + String(re) + " in " + rel);
  }
  for (const re of [/\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i, /canOverrideCpuGate\s*[:=]\s*\{?true/, /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i]) {
    assert.equal(re.test(card), false, "MZ588_6: overclaim " + String(re));
  }
  console.log("MZ588_6 PASS: Profile A/B/C footer; 0 banned terms, 0 escape types, 0 overclaims");

  const importLines = card.split("\n").filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.some((l) => /m5(7[89]|8[0-7])-/i.test(l)), false, "MZ588_7: imports a parallel-pass module");
  const base = mergeBase();
  const changed = [...gitLines("diff --name-only " + base), ...gitLines("ls-files --others --exclude-standard")].filter(
    (f) => f !== "tsconfig.tsbuildinfo" && !f.startsWith(".next/") && f !== "next-env.d.ts",
  );
  for (const f of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(f === frozen || f.startsWith(frozen), false, "MZ588_7: frozen path touched: " + f);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only " + base).length, 0, "MZ588_7: deletions present");
  if (process.env.AETHEL_MILESTONE_REGRESSION !== "1") {
    const unexpected = changed.filter((f) => !MZ_PASS3_FILES.includes(f));
    assert.deepEqual(unexpected, [], "MZ588_7: unexpected changed files: " + unexpected.join(", "));
  }
  for (const s of ["scripts/check-acv-2-7-scp.ts", "scripts/check-acv-2-8-predictive.ts"]) {
    assert.equal(sha256(readRel(s)), sha256(execSync("git show origin/main:" + s, { cwd: ROOT, encoding: "utf8" })), "MZ588_7: sealed script drifted " + s);
  }
  console.log("MZ588_7 PASS: purely additive, zero frozen paths, no M578-M587 imports, sealed ACV unchanged (" + String(Date.now() - started) + "ms)");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
