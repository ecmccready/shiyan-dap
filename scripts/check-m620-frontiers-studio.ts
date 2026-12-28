/**
 * M620 verification suite: Post-L_2 Frontiers Studio card, static /frontiers route, and nav item.
 * Pass 3, PR 3 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import FrontiersStudioPage from "../src/app/frontiers/page";
import { buildMaterialZFrontiersCardView } from "../src/components/material-z-frontiers/MaterialZFrontiersCard";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/components/material-z-frontiers/MaterialZFrontiersCard.tsx",
  "src/app/frontiers/page.tsx",
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m620-frontiers-studio.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const view = buildMaterialZFrontiersCardView();
  assert.equal(view.payloadSha256.length, 64);
  assert.equal(view.validation.aethel.n1Verdict, "NOT_PROMOTED");
  assert.equal(view.validation.aethel.n10Verdict, "PROMOTED");
  assert.equal(view.validation.evidenceClass, "INTERNAL_REFERENCE_BENCHMARK");
  assert.equal(view.validation.tamperProbesRejected, 8);
  assert.equal(view.l3.status, "FRONTIER_L3_RECURSIVE_META_VERIFIED");
  assert.equal(view.l3.l3ConstructedByL2, "L3_CONSTRUCTED_BY_L2");
  assert.equal(view.l3.l3ImprovesL2ConstructionProcess, "L3_IMPROVES_L2_CONSTRUCTION_PROCESS");
  assert.equal(view.l3.l3GateSha256, "230e6a631425dde6833edf433f04e8605ce96b03d97aaea6a490b3a87b5bd2f5");
  assert.equal(view.l3.n1Verdict, "NOT_PROMOTED");
  assert.equal(view.l3.n10Verdict, "PROMOTED");
  assert.equal(view.l3.l3VsChainL2AtHorizon, "NOT_PROMOTED");
  assert.equal(view.openEnded.status, "FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED");
  assert.equal(view.openEnded.frontiersMerkleRoot, "afd801395b84195fc28a54ea8a26ea1ccac1331df747475803ea77e513afc1fe");
  assert.equal(view.openEnded.openEndedGateSha256, "b359a1963be30bc35db3b6d22009417723e59d86c6751046adf12bab9bb87b98");
  assert.equal(view.openEnded.oodAbstained, true);
  assert.equal(view.validation.protocolVerdict, "EXTERNAL_VALIDATION_PROTOCOL_READY");
  assert.equal(view.validation.externalStatus, "PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN");
  assert.equal(view.ledger.m616ManifestSha256, "9775de7f72507f4dd3fdace87c292f82097e45e26dad558ad1a535043a92ae8e");
  assert.equal(view.ledger.m618ManifestSha256, "627a8f09bfe90c77771582dbb3b280660b6c3fe7c0b12e22856c30c6cacb81ea");
  console.log("M620_1 PASS: card view built from deterministic payload " + view.payloadSha256);

  const html = renderToStaticMarkup(FrontiersStudioPage());
  for (const marker of [
    'data-frontiers-route="M620"',
    'data-frontiers-card="M620"',
    'data-frontier="l3"',
    'data-frontier="open-ended"',
    'data-frontier="validation"',
    "data-frontiers-economics",
    "data-frontiers-evidence-separation",
    "INTERNAL_REFERENCE_BENCHMARK",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    'data-frontiers-l3-status="FRONTIER_L3_RECURSIVE_META_VERIFIED"',
    'data-frontiers-open-ended-status="FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED"',
    'data-frontiers-validation-status="PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN"',
    'data-frontiers-l3-gate="230e6a631425dde6833edf433f04e8605ce96b03d97aaea6a490b3a87b5bd2f5"',
    'data-frontiers-merkle-root="afd801395b84195fc28a54ea8a26ea1ccac1331df747475803ea77e513afc1fe"',
    'data-frontiers-open-ended-gate="b359a1963be30bc35db3b6d22009417723e59d86c6751046adf12bab9bb87b98"',
    "L3 CONSTRUCTED BY L2",
    "M616 Merkle root",
    "M617 gate",
    "M612 gate",
    'data-studio-nav-item="/frontiers"',
    'data-studio-nav-active="true"',
  ]) {
    assert.ok(html.includes(marker), "missing " + marker);
  }
  const text = html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  assert.ok(text.includes(FOOTER), "verbatim honesty footer");
  assert.equal(text.includes("NOT_ESTABLISHED_ON_THIS_SURFACE"), false);
  console.log("M620_2 PASS: /frontiers renders the three frontiers, economics, evidence separation, active nav, and footer");

  const page = readFileSync(path.join(ROOT, "src/app/frontiers/page.tsx"), "utf8");
  const exportsFound = [...page.matchAll(/export\s+(?:const|default\s+function|function)\s+(\w+)?/g)].map((m) => m[1] ?? "default");
  assert.ok(page.includes('export const dynamic = "force-static"'));
  assert.ok(page.includes("export const metadata"));
  assert.ok(page.includes("export default function FrontiersStudioPage"));
  assert.equal(exportsFound.length, 3, "page exports only dynamic, metadata, default: " + exportsFound.join(","));
  console.log("M620_3 PASS: page exports only dynamic, metadata, and the default component");

  const nav = readFileSync(path.join(ROOT, "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx"), "utf8");
  assert.ok(nav.includes('{ href: "/frontiers", label: "Frontiers" }'), "frontiers nav item");
  for (const href of ["/launch", "/asset", "/evaluate", "/foundry", "/pre-seed", "/workbench", "/e3-intelligence"]) {
    assert.ok(nav.includes('href: "' + href + '"'), "existing nav item kept " + href);
  }
  console.log("M620_4 PASS: Frontiers nav item added, existing items kept");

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
  console.log("M620_5 PASS: 0 banned terms, 0 protected-path matches");
  console.log("M620 PASS: Post-L_2 Frontiers Studio");
}

main();
