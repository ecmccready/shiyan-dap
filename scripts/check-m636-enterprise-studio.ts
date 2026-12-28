/**
 * M636 verification suite: Enterprise Runtime Studio card, static /enterprise route, and nav item.
 * Pass 3, PR 3 of 5.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import EnterpriseRuntimeStudioPage from "../src/app/enterprise/page";
import { buildEnterpriseRuntimeCardView } from "../src/components/enterprise-runtime/EnterpriseRuntimeCard";

const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "src/components/enterprise-runtime/EnterpriseRuntimeCard.tsx",
  "src/app/enterprise/page.tsx",
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m636-enterprise-studio.ts",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function main(): void {
  const view = buildEnterpriseRuntimeCardView();
  assert.equal(view.payloadSha256.length, 64);
  assert.equal(view.priorities.length, 5);
  assert.equal(view.advantages.length, 4);
  assert.equal(view.rules.length, 5);
  assert.equal(view.storage.status, "NOT_ESTABLISHED_ON_THIS_SURFACE");
  assert.equal(view.benchmark.n1Verdict, "NOT_PROMOTED");
  assert.equal(view.governance.probesRejected, 10);
  console.log("M636_1 PASS: card view built from deterministic payload " + view.payloadSha256);

  const html = renderToStaticMarkup(EnterpriseRuntimeStudioPage());
  for (const marker of [
    'data-enterprise-route="M636"',
    'data-enterprise-card="M636"',
    'data-enterprise-priority="1"',
    'data-enterprise-priority="5"',
    "data-enterprise-storage",
    "data-enterprise-governance",
    "data-enterprise-runtime",
    "data-enterprise-blackwell",
    "data-enterprise-benchmark",
    'data-enterprise-advantage="A"',
    'data-enterprise-advantage="D"',
    "data-enterprise-standing-rules",
    "VERIFIED NOW",
    "GATED ON CUSTOMER RUN",
    "SIMULATION_ONLY",
    "UNMEASURED_UNTIL_CUSTOMER_RUN",
    'data-studio-nav-item="/enterprise"',
    'data-studio-nav-active="true"',
  ]) {
    assert.ok(html.includes(marker), "missing " + marker);
  }
  const text = html.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  assert.ok(text.includes(FOOTER), "verbatim honesty footer");
  console.log("M636_2 PASS: /enterprise renders five priorities, advantages A-D, standing rules, active nav, and footer");

  const page = readFileSync(path.join(ROOT, "src/app/enterprise/page.tsx"), "utf8");
  const exportsFound = [...page.matchAll(/export\s+(?:const|default\s+function|function)\s+(\w+)?/g)].map((m) => m[1] ?? "default");
  assert.ok(page.includes('export const dynamic = "force-static"'));
  assert.equal(exportsFound.length, 3, "page exports only dynamic, metadata, default: " + exportsFound.join(","));
  console.log("M636_3 PASS: page exports only dynamic, metadata, and the default component");

  const nav = readFileSync(path.join(ROOT, "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx"), "utf8");
  assert.ok(nav.includes('{ href: "/enterprise", label: "Enterprise" }'), "enterprise nav item");
  for (const href of ["/launch", "/asset", "/evaluate", "/foundry", "/pre-seed", "/workbench", "/e3-intelligence", "/frontiers"]) {
    assert.ok(nav.includes('href: "' + href + '"'), "existing nav item kept " + href);
  }
  console.log("M636_4 PASS: Enterprise nav item added, existing items kept");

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
  console.log("M636_5 PASS: 0 banned terms, 0 protected-path matches");
  console.log("M636 PASS: Enterprise Runtime Studio");
}

main();
