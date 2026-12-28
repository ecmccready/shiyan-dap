/**
 * M605 verification suite: static /e3-intelligence Studio route and nav item.
 * Pass 3, PR 3 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import E3IntelligenceStudioPage from "../src/app/e3-intelligence/page";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/e3-intelligence/page.tsx";
const NAV = "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx";
const FILES = [PAGE, NAV, "scripts/check-m605-e3-intelligence-page.ts"];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function readRel(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

function main(): void {
  const page = readRel(PAGE);
  const nav = readRel(NAV);
  assert.equal(page.includes('export const dynamic = "force-static"'), true, "static route");
  assert.equal(/force-dynamic|searchParams|"use client"/.test(page), false, "no dynamic inputs");
  console.log("M605_1 PASS: /e3-intelligence exists and is force-static");

  const exportsFound = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map((m) => m[1]);
  assert.deepEqual([...exportsFound].sort(), ["E3IntelligenceStudioPage", "dynamic", "metadata"], "Next.js 16 page export hygiene");
  assert.equal(page.includes("export const metadata"), true);
  console.log("M605_2 PASS: page exports only dynamic, metadata, and the default component");

  const html = renderToStaticMarkup(React.createElement(E3IntelligenceStudioPage));
  const text = html.replace(/&quot;/g, '"');
  assert.ok(html.includes('data-e3-intelligence-route="M605"'));
  assert.ok(html.includes("data-compute-studio-nav-bar"));
  assert.ok(html.includes('data-e3-intelligence-card="M604"'), "M604 card composed");
  assert.ok(html.includes('data-studio-nav-item="/e3-intelligence"'));
  assert.ok(html.includes('data-studio-nav-active="true"'), "active nav item");
  for (const h of ["/material-z", "/convergence", "/successor", "/foundry", "/evaluate", "/launch"]) {
    assert.ok(page.includes('href: "' + h + '"'), "link " + h);
  }
  assert.ok(page.includes("<details"), "progressive disclosure");
  assert.ok(text.includes(FOOTER), "verbatim honesty footer");
  console.log("M605_3 PASS: nav, M604 card, studio links, disclosure, verbatim honesty footer rendered");

  assert.ok(nav.includes('{ href: "/e3-intelligence", label: "E3 Intelligence" }'), "nav item added");
  for (const href of ["/launch", "/asset", "/evaluate", "/foundry", "/pre-seed", "/workbench"]) {
    assert.ok(nav.includes('href: "' + href + '"'), "existing nav item kept " + href);
  }
  console.log("M605_4 PASS: E3 Intelligence nav item added, existing six items kept");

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
  console.log("M605_5 PASS: 0 banned terms, 0 escape types, no Pass 1/Pass 2 imports");
  console.log("M605 PASS: /e3-intelligence Studio route");
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
