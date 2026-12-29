/**
 * M685 - First-time visitor guidance on the customer path. Offline.
 * Run: npx tsx --tsconfig ./tsconfig.json scripts/check-m685-first-customer-path.ts
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { CUSTOMER_PATH_STEPS } from "../src/components/nav/CustomerPathStrip";
import { WorkbenchPlatformDetails } from "../src/components/nav/WorkbenchBArrange";
import { FirstCustomerAccess } from "../src/components/m685/FirstCustomerAccess";
import { FirstCustomerAcceptance } from "../src/components/m685/FirstCustomerAcceptance";
import { COCKPIT_PIPELINE_STAGES } from "../src/components/ComputeSiliconCockpitBanner";
import AcceptanceLayout from "../src/app/workbench/acceptance/layout";
import ProofTemplate from "../src/app/workbench/proof/template";
import ProofLayout from "../src/app/workbench/proof/layout";
import PilotPage from "../src/app/workbench/pilot/page";
import { OWNER_CONTACT_URL } from "../src/lib/licensing";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const ROOT = process.cwd();
let failures = 0;
function check(name: string, condition: boolean): void {
  if (condition) console.log("PASS [" + name + "]");
  else {
    failures += 1;
    console.error("FAIL [" + name + "]");
  }
}
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const decode = (html: string) => html.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const html = (el: React.ReactElement) => decode(renderToStaticMarkup(el));

const access = html(React.createElement(FirstCustomerAccess));
check("server runs require an access key issued to pilot customers",
  access.includes("Running on our server needs an access key issued to pilot customers.") && access.includes("There is no self-serve sign-up."));
check("visitors without a key get the Linux proof kit and proof viewer",
  access.includes("your own Linux computer") &&
  access.includes("https://github.com/ecmccready/shiyan-dap/blob/main/docs/M683_CUSTOMER_PROOF_KIT.md") &&
  existsSync(path.join(ROOT, "docs/M683_CUSTOMER_PROOF_KIT.md")) &&
  access.includes('href="/workbench/proof#customer-proof-file"'));
check("no untested host claim", !/WSL|Windows/.test(access));
check("contact is the existing published owner contact", access.includes('href="' + OWNER_CONTACT_URL + '"') && !access.includes("mailto:"));

const runner = read("src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx");
check("access guidance renders above the runner key and form",
  runner.indexOf("<FirstCustomerAccess />") > 0 &&
  runner.indexOf("<FirstCustomerAccess />") < runner.indexOf("Tenant API key (kept in this page only"));
check("runner still requires and validates the key",
  runner.includes('type="password"') &&
  runner.includes("if (!TENANT_KEY_INPUT_PATTERN.test(tenantKey)) { setError(KEY_HINT); return; }"));

const scroll = read("src/components/m685/WorkbenchHashScroll.tsx");
const intro = read("src/components/commercial/WorkbenchProductIntro.tsx");
check("workbench scrolls to late-rendered results",
  intro.includes("<WorkbenchHashScroll />") && scroll.includes('"#proven-results"') && scroll.includes("window.scrollTo"));
check("scrolling respects reduced motion, user input and a short timeout",
  scroll.includes("prefers-reduced-motion: reduce") &&
  ['"wheel"', '"touchstart"', '"keydown"'].every((e) => scroll.includes(e)) &&
  scroll.includes("elapsed >= 4000"));
check("scroll effect only scrolls",
  !new RegExp(['MutationObserver','__react'+'Fiber','__react'+'Props','appendChild','insertBefore','removeChild','setAttribute','textContent'].join('|')).test(scroll));

const proof = read("src/app/workbench/proof/page.tsx");
check("proof pack is a collapsed, labeled Shiyan demonstration",
  /<details id="shiyan-proof-demonstration"[^>]*>[\s\S]*Shiyan&apos;s own demonstration — not your result[\s\S]*High-entropy proof pack[\s\S]*<\/details>/.test(proof) &&
  !/<details id="shiyan-proof-demonstration"[^>]*\bopen\b/.test(proof));
const finalProof = proof.slice(proof.lastIndexOf("  return ("));
check("visitor's own proof file comes first and measured evidence keeps its pinned position",
  finalProof.indexOf("<MeasuredExecutionEvidencePanel />") > finalProof.indexOf('id="shiyan-proof-demonstration"') &&
  proof.split("<MeasuredExecutionEvidencePanel />").length - 1 === 3);
const proofLayout = html(React.createElement(ProofLayout, null, React.createElement("p", null, "proof content")));
check("proof layout keeps the customer proof file first",
  proofLayout.indexOf('id="customer-proof-file"') >= 0 &&
  proofLayout.indexOf('id="customer-proof-file"') < proofLayout.indexOf("proof content"));

const proofTemplate = html(React.createElement(ProofTemplate, null, React.createElement("p", null, "proof content")));
check("proof label and baseline caveat are server-rendered before the proof page",
  proofTemplate.indexOf("Shiyan's own demonstration, not your result") >= 0 &&
  proofTemplate.indexOf("Shiyan's own demonstration, not your result") < proofTemplate.indexOf("proof content") &&
  proofTemplate.includes("not strong libraries") &&
  proofTemplate.includes('href="#measured-execution-evidence"') &&
  read("src/lib/customer-execution/evidence-view.ts").includes('EVIDENCE_PANEL_ID = "measured-execution-evidence"'));

const v2 = read("src/components/UnifiedProofEvidenceV2Card.tsx");
const transfer = v2.slice(v2.indexOf("Zero-shot transfer"), v2.indexOf("Independent oracle"));
check("transfer figure has its baseline caveat beside it",
  transfer.includes("toFixed(2)}x mean") &&
  transfer.includes("data-transfer-baseline-caveat") &&
  transfer.includes("scalar-scan baseline, not strong libraries"));
check("transfer caveat keeps the separate strong-library result distinct",
  v2.includes("In a separate set of earlier") && v2.includes("none of 12 wins over simple code survived against strong libraries."));
check("documented transfer baseline is the scalar scan",
  read("src/lib/execution-generalization-v2/transfer.ts").includes('baselineStrategy: "baseline_scalar_scan"'));

const expected = [
  ["Commercial Entry", "/"],
  ["Workspace A", "/workspace"],
  ["Workbench B", "/workbench#run-your-workload"],
  ["Proof", "/workbench/proof"],
  ["Acceptance", "/workbench/acceptance"],
  ["Paid conversion", "/workbench/convert"],
];
check("documented customer path is unchanged",
  JSON.stringify(CUSTOMER_PATH_STEPS.map((s) => [s.label, s.href])) === JSON.stringify(expected));

try {
  const noop = () => {};
  const router: AppRouterInstance = {
    back: noop, forward: noop, refresh: noop, push: noop, replace: noop, prefetch: noop, bfcacheId: "test",
  };
  const pilot = html(React.createElement(AppRouterContext.Provider, { value: router },
    React.createElement(PathnameContext.Provider, { value: "/workbench/pilot" },
      React.createElement(PilotPage))));
  check("pilot page shows the customer path and links to Acceptance",
    pilot.includes("data-customer-path-strip") && pilot.includes('href="/workbench/acceptance"'));
  check("pilot recorded run is labeled as an example",
    pilot.includes("Example only · Recorded run, not your result"));
  check("pilot page removes developer notes",
    !['EconomicBenefitForm is already', 'POSTs {', 'This page adds no new form', 'fixtures/virtual-chip/ledger.json', '/api/v1/ledger'].some((note) => pilot.includes(note)));
  check("pilot page keeps its truth boundaries",
    pilot.includes("Not yet physically validated.") && pilot.includes("SIMULATION_ONLY") && pilot.includes("No charge on ties or regressions."));
} catch (error) {
  check("pilot page renders: " + (error instanceof Error ? error.message : String(error)), false);
}
check("pilot readiness does not tell visitors they are ready",
  !read("src/components/PilotReadiness.tsx").includes("Ready to start a paid-pilot conversation."));

const acceptance = html(React.createElement(FirstCustomerAcceptance));
check("acceptance explains the no-run state",
  acceptance.includes("No customer run to accept yet") &&
  acceptance.includes('href="/workbench#run-your-workload"') &&
  acceptance.includes('href="/workbench/proof#customer-proof-file"'));
try {
  const layout = html(React.createElement(AcceptanceLayout, null, React.createElement("p", null, "acceptance content")));
  check("acceptance keeps the original page in a labeled collapsed demonstration",
    /<details id="acceptance-demonstration"[^>]*>[\s\S]*not your result[\s\S]*acceptance content[\s\S]*<\/details>/i.test(layout) &&
    !/<details id="acceptance-demonstration"[^>]*\bopen\b/.test(layout) &&
    layout.indexOf("acceptance content") < layout.indexOf('id="acceptance-measured-evidence"'));
} catch (error) {
  check("acceptance layout renders: " + (error instanceof Error ? error.message : String(error)), false);
}
check("acceptance demonstration no longer starts as READY",
  !read("src/app/workbench/acceptance/page.tsx").includes('"READY"'));

const stage = (order: number) => COCKPIT_PIPELINE_STAGES.find((s) => s.order === order);
check("platform details use the same Workspace A and Workbench B routes as the customer path",
  stage(2)?.label === "Workspace A" && stage(2)?.routes.join(",") === "/workspace" &&
  stage(3)?.label === "Workbench B" && stage(3)?.routes.join(",") === "/workbench" &&
  stage(7)?.routes.join(",") === "/workspace");

const platformDetails = html(React.createElement(WorkbenchPlatformDetails));
check("platform details is a closed, server-rendered disclosure",
  platformDetails.includes('<details id="platform-details"') &&
  !platformDetails.includes("<details open") &&
  !platformDetails.includes(' open=') &&
  platformDetails.includes("Platform details"));
check("workbench places the runner first without moving rendered nodes",
  read("src/app/globals.css").includes("main > #run-your-workload") &&
  runner.includes("<WorkbenchPlatformDetails />") &&
  !/insertBefore|appendChild|MutationObserver/.test(read("src/components/nav/WorkbenchBArrange.tsx")));

const css = read("src/app/globals.css");
check("anchors have an offset below the sticky header",
  css.includes("#proven-results, #run-your-workload") && css.includes("scroll-margin-top: 7rem;"));

const added = [
  "src/components/m685/FirstCustomerAccess.tsx",
  "src/components/m685/FirstCustomerAcceptance.tsx",
  "src/components/m685/WorkbenchHashScroll.tsx",
];
const wordBoundary = String.fromCharCode(92) + "b";
const bannedWords = [
  new RegExp(wordBoundary + ["la", "yer"].join("") + wordBoundary, "i"),
  new RegExp(["dia", "gnos"].join(""), "i"),
  new RegExp(wordBoundary + ["pati", "ent"].join("") + "s?" + wordBoundary, "i"),
  new RegExp(":" + String.fromCharCode(92) + "s*" + ["a", "ny"].join("") + wordBoundary),
];

for (const rel of added) {
  const src = read(rel);
  check("guidance does not move or relabel rendered nodes: " + rel,
    !new RegExp(['MutationObserver','ResizeObserver','createPortal','__react'+'Fiber','__react'+'Props','appendChild','insertBefore','removeChild','innerHTML','fetch'].join('|')).test(src));
  check("guidance has no banned wording: " + rel,
    !bannedWords.some((re) => re.test(src)));
}

if (failures > 0) {
  console.error("M685 first customer path check FAILED with " + failures + " failure(s).");
  process.exit(1);
}
console.log("M685 first customer path check PASSED.");
