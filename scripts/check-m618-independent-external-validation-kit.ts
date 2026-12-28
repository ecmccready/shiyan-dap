/**
 * M618 verification suite: independent outside-evaluator external validation protocol kit.
 * Pass 3, PR 1 of 5 in the M608-M622 Post-L_2 Frontiers sequence.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildEvaluatorBundle,
  buildM618Manifest,
  FRONTIERS_HONESTY_FOOTER,
  M618_REFERENCE_FAMILIES,
  runExternalValidation,
  validateExternalBundle,
  verifyExternalValidationReceipt,
} from "../src/lib/material-z-frontiers/m618-independent-external-validation-kit";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/lib/material-z-frontiers/m618-independent-external-validation-kit.ts",
  "scripts/check-m618-independent-external-validation-kit.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const started = Date.now();
  const a = buildM618Manifest();
  const b = buildM618Manifest();
  assert.equal(a.m618ManifestSha256, b.m618ManifestSha256, "deterministic manifest");
  console.log("M618_1 PASS: manifest deterministic " + a.m618ManifestSha256);

  const bundle = buildEvaluatorBundle("m618-internal-reference-bundle", "internal-reference-evaluator", "INTERNAL_REFERENCE_BENCHMARK", M618_REFERENCE_FAMILIES, 0.42);
  assert.equal(validateExternalBundle(bundle).accepted, true);
  const run = runExternalValidation(bundle);
  assert.equal(run.ok, true);
  if (!run.ok) throw new Error("unreachable");
  const receipt = run.receipt;
  assert.equal(receipt.rows.length, M618_REFERENCE_FAMILIES.length);
  assert.equal(receipt.rows.every((r) => r.coldMatchesEvaluatorOracle && r.aethelMatchesEvaluatorOracle), true, "evaluator oracle exact");
  assert.equal(receipt.blindComparison, true);
  assert.equal(receipt.constructionCostIncluded, true);
  assert.equal(receipt.sealedMemoryLookupCharged, true);
  assert.equal(receipt.externalValidationReceiptSha256.length, 64);
  assert.equal(verifyExternalValidationReceipt(bundle, receipt).accepted, true, "honest receipt accepted");
  console.log("M618_2 PASS: blind CPU_LIVE cold vs Aethel comparison, " + receipt.rows.length + "/" + receipt.rows.length + " outputs match the evaluator oracle digest");
  console.log(
    "  COLD   C_construct=" + receipt.coldArm.cConstruct + " N*=" + String(receipt.coldArm.breakEvenNStar) +
      " N=1 " + (receipt.coldArm.n1FullCostAdvantage * 100).toFixed(2) + "% " + receipt.coldArm.n1Verdict +
      " N=10 " + (receipt.coldArm.n10FullCostAdvantage * 100).toFixed(2) + "% " + receipt.coldArm.n10Verdict,
  );
  console.log(
    "  AETHEL C_construct=" + receipt.aethelArm.cConstruct + " N*=" + String(receipt.aethelArm.breakEvenNStar) +
      " N=1 " + (receipt.aethelArm.n1FullCostAdvantage * 100).toFixed(2) + "% " + receipt.aethelArm.n1Verdict +
      " N=10 " + (receipt.aethelArm.n10FullCostAdvantage * 100).toFixed(2) + "% " + receipt.aethelArm.n10Verdict,
  );
  console.log(
    "  C_construct reduction=" + (receipt.constructReductionAethelVsCold * 100).toFixed(2) + "% usdPerMillionOps=" +
      String(receipt.economicUnitCostModel.usdPerMillionOps) + " N=10 USD cold=" + receipt.coldArm.n10FullCostUsd +
      " aethel=" + receipt.aethelArm.n10FullCostUsd + " delta=" + receipt.n10EconomicDeltaUsd,
  );
  assert.equal(receipt.aethelArm.n1Verdict, "NOT_PROMOTED", "N=1 honestly not promoted");

  assert.equal(receipt.evidenceClass, "INTERNAL_REFERENCE_BENCHMARK");
  assert.equal(a.externalDeclaredReceipt.evidenceClass, "EXTERNAL_EVALUATOR_SUPPLIED_PENDING_INDEPENDENT_ATTESTATION");
  assert.equal(receipt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(a.externalDeclaredReceipt.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(receipt.externalRealWorldValidationStatus, "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN");
  console.log("M618_3 PASS: INTERNAL_REFERENCE_BENCHMARK separated from external evaluator bundles; customer savings UNMEASURED_UNTIL_CUSTOMER_RUN");

  for (const p of a.tamperProbes) console.log("  " + (p.rejected ? "REJECTED " : "MISSED   ") + p.probeId + " (" + p.rejectionCodes.join(",") + ")");
  assert.equal(a.tamperProbes.length, 8);
  assert.equal(a.tamperProbesRejected, 8);
  assert.equal(a.invalidBundleRejections.every((c) => c.rejected), true);
  console.log("M618_4 PASS: 8/8 tampered or forged external receipts rejected; invalid bundles fail closed");

  assert.equal(FRONTIERS_HONESTY_FOOTER, FOOTER);
  assert.equal(receipt.honestyFooter, FOOTER);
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
    for (const re of banned) assert.equal(re.test(content), false, rel + " banned term " + String(re));
    assert.equal(guarded.test(content) || guarded.test(rel), false, rel + " protected path");
    assert.equal(/material-z-frontiers\/m6(0[89]|1[0-7])-/.test(content), false, rel + " imports a parallel pass module");
  }
  console.log("M618_5 PASS: 0 banned terms, 0 protected-path matches, no Pass 1 / Pass 2 imports, verbatim honesty footer");
  assert.equal(a.verdict, "EXTERNAL_VALIDATION_PROTOCOL_READY");
  console.log("M618 PASS: " + a.verdict);
  console.log("  externalValidationReceiptSha256=" + receipt.externalValidationReceiptSha256);
  console.log("  " + FOOTER);
  console.log("  elapsedMs=" + String(Date.now() - started));
}

main();
