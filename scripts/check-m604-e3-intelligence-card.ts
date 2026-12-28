/**
 * M604 verification suite: Material Z E3 Generalized Autonomous Intelligence card.
 * Pass 3, PR 2 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MaterialZE3IntelligenceCard, {
  buildMaterialZE3CardView,
  M604_MILESTONE,
} from "../src/components/material-z-e3/MaterialZE3IntelligenceCard";
import { buildM603E3Response } from "../src/lib/material-z-e3/m603-e3-intelligence-payload";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/components/material-z-e3/MaterialZE3IntelligenceCard.tsx",
  "scripts/check-m604-e3-intelligence-card.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function readRel(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

function main(): void {
  const card = readRel(FILES[0]);
  const view = buildMaterialZE3CardView();
  const html = renderToStaticMarkup(React.createElement(MaterialZE3IntelligenceCard));
  const text = html.replace(/&quot;/g, '"').replace(/→/g, "->").replace(/&#x27;/g, "'");

  assert.equal(M604_MILESTONE, "M604");
  assert.ok(html.includes('data-e3-intelligence-card="M604"'));
  assert.equal(view.payloadSha256, buildM603E3Response("full").payloadSha256, "card bound to M603 payload digest");
  assert.ok(html.includes('data-e3-payload-sha256="' + view.payloadSha256 + '"'));
  console.log("M604_1 PASS: card renders and is bound to the deterministic M603 payload digest");

  for (const pillar of ["transfer", "discovery", "endogenous"]) {
    assert.ok(html.includes('data-e3-pillar="' + pillar + '"'), "pillar " + pillar);
  }
  assert.ok(text.includes("Cross-domain transfer") || text.includes("Cross-Domain Transfer"));
  assert.ok(text.includes("Autonomous strategy discovery"));
  assert.ok(text.includes("L0 -> L1 -> L2"));
  for (const stage of ["L_0", "L_1", "L_2"]) assert.ok(html.includes('data-e3-learner-stage="' + stage + '"'), stage);
  console.log("M604_2 PASS: three E3 pillars rendered (transfer, discovery, endogenous L_0 -> L_1 -> L_2)");

  assert.equal(view.transfer.deepS2.n1Verdict, "NOT_PROMOTED");
  assert.equal(view.transfer.deepS2.n10Verdict, "PROMOTED");
  assert.ok(html.includes('data-e3-economics-n1="NOT_PROMOTED"'));
  assert.ok(html.includes('data-e3-economics-n10="PROMOTED"'));
  assert.ok(text.includes("N = 1 NOT PROMOTED"));
  assert.ok(html.includes("data-e3-ood-abstention"));
  assert.equal(view.ood.guided.n10Verdict, "NOT_PROMOTED");
  assert.equal(view.ood.nonWinsPreserved, true);
  console.log("M604_3 PASS: N = 1 NOT_PROMOTED vs N = 10 PROMOTED full-cost economics, OOD abstention preserved");

  for (const pill of ["CPU_LIVE", "SIMULATION_ONLY", "NOT_ESTABLISHED"]) assert.ok(html.includes('data-e3-pill="' + pill + '"'), pill);
  assert.ok(html.includes("data-e3-acv2-preserved"));
  assert.ok(text.includes("SEALED ACV-2 PRESERVED"));
  assert.ok(text.includes(FOOTER), "verbatim honesty footer");
  assert.ok((html.match(/<details/g) ?? []).length >= 2, "progressive disclosure");
  assert.ok(card.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]"), "studio visual grammar");
  assert.equal(/"use client"/.test(card), false, "server-rendered");
  console.log("M604_4 PASS: profile pills, sealed ACV-2 badge, progressive disclosure, verbatim honesty footer");

  const banned = [
    new RegExp("\\b" + "la" + "yer" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|misdiag" + "nos|global" + "-snapshot|/" + "global/", "i"),
  ];
  for (const rel of FILES) {
    const t = readRel(rel);
    for (const re of banned) assert.equal(re.test(t), false, "banned pattern " + re + " in " + rel);
    for (const l of t.split("\n").filter((x) => /^\s*(import|export)\b.*\bfrom\b/.test(x))) {
      assert.equal(/m(59[3-9]|60[0-2])-/.test(l), false, "parallel pass import: " + l);
    }
  }
  for (const re of [/canOverrideCpuGate\s*[:=]\s*\{?true/, /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i, /\bcustomer savings (are )?(measured|verified|established)\b/i]) {
    assert.equal(re.test(card), false, "overclaim " + String(re));
  }
  console.log("M604_5 PASS: 0 banned terms, 0 escape types, 0 overclaims, no Pass 1/Pass 2 imports");

  console.log("M604 PASS: Material Z E3 intelligence card");
  console.log("  payloadSha256=" + view.payloadSha256);
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
