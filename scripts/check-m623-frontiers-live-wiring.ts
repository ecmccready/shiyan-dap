/**
 * M623 verification suite: live wiring of the landed M612 (L_2 -> L_3), M617 / M616 (open-ended
 * primitive induction and frontiersMerkleRoot), and M618 (external validation protocol) evidence
 * into the read-only Frontiers API, the /frontiers Studio card, and README.md.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { GET } from "../src/app/api/v1/orchestrator/material-z-frontiers/route";
import FrontiersStudioPage from "../src/app/frontiers/page";
import { canonicalSha256, isRecord } from "../src/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { buildM612GateManifest } from "../src/lib/material-z-frontiers/m612-frontier-l3-gate";
import { buildM616Manifest } from "../src/lib/material-z-frontiers/m616-frontiers-sealed-merkle-ledger";
import { buildM617Manifest } from "../src/lib/material-z-frontiers/m617-open-ended-transfer-gate";
import { buildM618Manifest } from "../src/lib/material-z-frontiers/m618-independent-external-validation-kit";
import { buildM623LiveFrontiers } from "../src/lib/material-z-frontiers/m623-frontiers-live-wiring";
import { buildMaterialZFrontiersCardView } from "../src/components/material-z-frontiers/MaterialZFrontiersCard";
import { buildM621FrontiersConvergenceManifest } from "../src/lib/material-z-frontiers/m621-frontiers-convergence-gate";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/lib/material-z-frontiers/m623-frontiers-live-wiring.ts",
  "src/lib/material-z-frontiers/m619-frontiers-payload.ts",
  "src/components/material-z-frontiers/MaterialZFrontiersCard.tsx",
  "src/app/frontiers/page.tsx",
  "src/lib/material-z-frontiers/m621-frontiers-convergence-gate.ts",
  "scripts/check-m619-frontiers-api.ts",
  "scripts/check-m620-frontiers-studio.ts",
  "scripts/check-m623-frontiers-live-wiring.ts",
  "README.md",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

async function main(): Promise<void> {
  const m612 = buildM612GateManifest();
  const m616 = buildM616Manifest();
  const m617 = buildM617Manifest();
  const m618 = buildM618Manifest();
  const live = buildM623LiveFrontiers();

  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/material-z-frontiers"));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const body: unknown = await res.json();
  assert.ok(isRecord(body));
  const { payloadSha256, ...rest } = body;
  assert.equal(payloadSha256, canonicalSha256(rest), "payload digest");
  assert.equal(body.liveWiringMilestone, "M623");
  assert.equal(body.billingWritesEnabled, false);
  assert.equal(body.sealedAcv2Preserved, true);
  assert.equal(body.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(body.honestyFooter, FOOTER);
  assert.ok(!JSON.stringify(body).includes("NOT_ESTABLISHED_ON_THIS_SURFACE"), "API has no stale surface gap");

  // Frontier 1: live from M612.
  const l3 = body.recursiveMetaLearning;
  assert.ok(isRecord(l3) && isRecord(l3.heldOutComparison) && isRecord(l3.fullCostAccounting) && isRecord(l3.strongerBaselineCaveat));
  assert.equal(m612.verdict, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(l3.statusOnThisSurface, m612.verdict);
  assert.equal(l3.l3GateSha256, m612.l3GateSha256);
  assert.equal(l3.l3ConstructedByL2, "L3_CONSTRUCTED_BY_L2");
  assert.equal(l3.l3ImprovesL2ConstructionProcess, "L3_IMPROVES_L2_CONSTRUCTION_PROCESS");
  assert.equal(l3.cL3Construct, m612.cL3Construct);
  assert.equal(l3.heldOutComparison.heldOutCostReductionPct, m612.heldOutCostReductionPct);
  assert.equal(l3.fullCostAccounting.n1Verdict, "NOT_PROMOTED");
  assert.equal(l3.fullCostAccounting.n1NetGainPct, m612.n1NetGainPct);
  assert.equal(l3.fullCostAccounting.n10Verdict, m612.n10Verdict);
  assert.equal(l3.fullCostAccounting.n10NetGainPct, m612.n10NetGainPct);
  assert.equal(l3.fullCostAccounting.nStarL3, m612.nStarL3);
  assert.equal(l3.strongerBaselineCaveat.n10Verdict, m612.l3VsChainL2AtHorizon);
  assert.equal(l3.strongerBaselineCaveat.n10Verdict, "NOT_PROMOTED");
  assert.equal(l3.strongerBaselineCaveat.breakEvenN, m612.nStarL3VsChainL2);
  assert.equal(l3.recursionStopVerdict, "RECURSION_STOP_HONEST_BOUND");
  assert.equal(l3.rollbacksFailClosed, true);
  console.log(
    "M623_1 PASS: Frontier 1 wired live from M612 " + m612.l3GateSha256.slice(0, 8) + " heldOut -" +
      m612.heldOutCostReductionPct.toFixed(2) + "% N=1 " + m612.n1Verdict + " N=10 " + m612.n10Verdict +
      " N*=" + String(m612.nStarL3) + " vsStrongerChainL2 N=10 " + m612.l3VsChainL2AtHorizon +
      " breakEven=" + String(m612.nStarL3VsChainL2),
  );

  // Frontier 2: live from M617 and M616.
  const oe = body.openEndedDomainTransfer;
  assert.ok(isRecord(oe) && isRecord(oe.fullCostAccounting));
  assert.equal(m617.verdict, "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED");
  assert.equal(oe.statusOnThisSurface, m617.verdict);
  assert.equal(oe.openEndedGateSha256, m617.openEndedGateSha256);
  assert.equal(oe.m617ManifestSha256, m617.m617ManifestSha256);
  assert.equal(oe.zeroManualPrimitivesVerified, true);
  assert.equal(oe.fullCostAccounting.inductionPlusConstructReduction, m617.inductionPlusConstructReduction);
  assert.equal(oe.fullCostAccounting.breakEvenNStarCold, m617.breakEvenNStarCold);
  assert.equal(oe.fullCostAccounting.breakEvenNStarTransfer, m617.breakEvenNStarTransfer);
  assert.equal(oe.fullCostAccounting.singleRunTransferVerdict, "NOT_PROMOTED");
  assert.equal(oe.fullCostAccounting.atN10TransferVerdict, m617.atN10TransferVerdict);
  assert.equal(oe.oodAbstained, true);
  assert.equal(oe.oodWastedExplorationReduction, live.openEnded.oodWastedExplorationReduction);
  const ledger = body.sealedLedger;
  assert.ok(isRecord(ledger) && isRecord(ledger.frontiersSealedLedger));
  const sealed = ledger.frontiersSealedLedger;
  assert.equal(sealed.frontiersMerkleRoot, m616.frontiersMerkleRoot);
  assert.equal(sealed.frontiersMerkleRoot, m617.frontiersMerkleRoot);
  assert.equal(sealed.verifiedInclusionProofCount, 16);
  assert.equal(sealed.leafCount, 16);
  assert.equal(sealed.allInclusionProofsVerified, true);
  console.log(
    "M623_2 PASS: Frontier 2 wired live from M617 " + m617.openEndedGateSha256.slice(0, 8) + " C_induction+C_construct -" +
      (m617.inductionPlusConstructReduction * 100).toFixed(2) + "% N* " + String(m617.breakEvenNStarCold) + " -> " +
      String(m617.breakEvenNStarTransfer) + "; frontiersMerkleRoot " + m616.frontiersMerkleRoot.slice(0, 8) + " proofs " +
      String(sealed.verifiedInclusionProofCount) + "/" + String(sealed.leafCount),
  );

  // Frontier 3: live from M618, still protocol-ready and unmeasured for customers.
  const v = body.independentExternalValidation;
  assert.ok(isRecord(v) && isRecord(v.internalReferenceBenchmark));
  assert.equal(v.protocolVerdict, m618.verdict);
  assert.equal(v.internalReferenceBenchmark.externalValidationReceiptSha256, m618.internalReferenceReceipt.externalValidationReceiptSha256);
  assert.equal(v.internalReferenceBenchmark.evidenceClass, "INTERNAL_REFERENCE_BENCHMARK");
  assert.equal(v.internalReferenceBenchmark.aethelArm && isRecord(v.internalReferenceBenchmark.aethelArm) ? v.internalReferenceBenchmark.aethelArm.n1Verdict : "", "NOT_PROMOTED");
  assert.equal(v.externalRealWorldValidationStatus, "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN");
  assert.equal(v.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  const honesty = body.honesty;
  assert.ok(isRecord(honesty));
  assert.equal(honesty.recursiveMetaLearningL3, m612.verdict);
  assert.equal(honesty.openEndedPrimitiveInduction, m617.verdict);
  assert.equal(honesty.billingWritesEnabled, false);
  assert.equal(honesty.sealedAcv2Preserved, true);
  console.log("M623_3 PASS: Frontier 3 wired live from M618 receipt " + m618.internalReferenceReceipt.externalValidationReceiptSha256.slice(0, 8) + "; external validation protocol ready, customer savings UNMEASURED_UNTIL_CUSTOMER_RUN");

  // /frontiers renders the live metrics and caveats.
  const view = buildMaterialZFrontiersCardView();
  assert.equal(view.payloadSha256, payloadSha256, "card bound to API digest");
  const text = textOf(renderToStaticMarkup(FrontiersStudioPage()));
  for (const marker of [
    "L3 CONSTRUCTED BY L2",
    "L3 IMPROVES L2 CONSTRUCTION PROCESS",
    "-" + m612.heldOutCostReductionPct.toFixed(2) + "%",
    "N* = " + String(m612.nStarL3),
    "break-even N = " + String(m612.nStarL3VsChainL2),
    "RECURSION STOP HONEST BOUND",
    "-" + (m617.inductionPlusConstructReduction * 100).toFixed(2) + "%",
    "N* " + String(m617.breakEvenNStarCold) + " → " + String(m617.breakEvenNStarTransfer),
    "+" + (live.openEnded.atN10Advantage * 100).toFixed(2) + "%",
    "-" + (live.openEnded.oodWastedExplorationReduction * 100).toFixed(2) + "%",
    m616.frontiersMerkleRoot.slice(0, 12),
    "inclusion proofs 16/16 verified",
    "INTERNAL_REFERENCE_BENCHMARK",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    FOOTER,
  ]) {
    assert.ok(text.includes(marker), "rendered /frontiers missing: " + marker);
  }
  assert.ok(!text.includes("NOT ESTABLISHED ON THIS SURFACE"), "rendered /frontiers has no stale surface gap");
  assert.ok(text.includes("Vs stronger telemetry-frequency L2"), "stronger-baseline caveat rendered");
  console.log("M623_4 PASS: /frontiers renders live L3, open-ended, and M616 ledger metrics with the N = 42 caveat");

  // README reflects the live wiring.
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  assert.ok(!readme.includes("NOT_ESTABLISHED_ON_THIS_SURFACE"), "README has no stale surface gap");
  for (const marker of [
    "-76.91%",
    "N*_L3 = 7",
    "+23.38%",
    "N = 42",
    "RECURSION_STOP_HONEST_BOUND",
    "-51.92%",
    "5 → 3",
    "+235.62%",
    "-98.42%",
    "afd80139",
    "16/16",
    "M623",
    String(payloadSha256).slice(0, 8),
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    FOOTER,
  ]) {
    assert.ok(readme.includes(marker), "README missing: " + marker);
  }
  console.log("M623_5 PASS: README.md carries the live M608-M623 numbers and the new payload digest");

  const gate = buildM621FrontiersConvergenceManifest(ROOT);
  assert.equal(gate.convergenceVerdict, "CONVERGED_ZERO_DRIFT");
  assert.equal(gate.payloadSha256, payloadSha256);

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
  }
  console.log("M623_6 PASS: M621 CONVERGED_ZERO_DRIFT, 0 banned terms, 0 protected-path matches");
  console.log("M623 PASS: live Frontiers wiring");
  console.log("  payloadSha256=" + String(payloadSha256));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
