/**
 * M285 check suite (UI1-UI10): Interactive End-to-End Compute Loop Studio UI component.
 * Run: npx tsx scripts/check-m285-compute-loop-studio-panel.ts
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as PanelModule from "../src/components/ComputeLoopStudioPanel";
import {
  ComputeLoopStudioPanel,
  ComputeLoopStudioView,
  STUDIO_DEFAULT_CONTROLS,
  STUDIO_HONESTY_FOOTER,
  buildStudioApiQueryUrl,
  parseStudioApiPayload,
  type ComputeLoopStudioViewProps,
  type StudioSnapshotPayload,
  type StudioTabId,
} from "../src/components/ComputeLoopStudioPanel";

const ROOT = process.cwd();
const PANEL = "src/components/ComputeLoopStudioPanel.tsx";
const CHECK = "scripts/check-m285-compute-loop-studio-panel.ts";
const NEW_FILES = [PANEL, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const STAGES = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
];
const CLASSES = ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"];
const ENVELOPES = [
  "BOTH_LABELED",
  "STRUCTURED_SCHEDULE_M253_UNIT_ENVELOPE",
  "STRUCTURED_SCHEDULE_NATIVE_M254_UNIT_ENVELOPE",
];
const TABS: readonly StudioTabId[] = ["DRY_RUN", "INTAKE", "MULTISCALE", "CATALOG"];

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function decodeEntities(html: string): string {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function render(props: Partial<ComputeLoopStudioViewProps>): string {
  return decodeEntities(
    renderToStaticMarkup(
      createElement(ComputeLoopStudioView, {
        loadState: "LOADING",
        errorMessage: null,
        snapshot: null,
        interactiveResults: [],
        controls: STUDIO_DEFAULT_CONTROLS,
        activeTab: "DRY_RUN",
        ...props,
      }),
    ),
  );
}

/**
 * Optional: when the M284 studio module is present in the checkout (for example after M284
 * merges), real M284 payloads are used to exercise the ready state. Otherwise a clearly
 * labelled structural fixture exercises rendering only.
 */
const M284_MODULE_SPECIFIER = "../src/lib/compute-loop/compute-loop-studio-snapshot";

async function loadRealM284Payloads(): Promise<{ base: unknown; interactive: unknown } | null> {
  const mod = path.join(ROOT, "src/lib/compute-loop/compute-loop-studio-snapshot.ts");
  if (!existsSync(mod)) return null;
  const m = (await import(M284_MODULE_SPECIFIER)) as {
    buildComputeLoopStudioSnapshot: () => unknown;
    evaluateStudioInteractiveQuery: (p: URLSearchParams) => unknown;
  };
  return {
    base: JSON.parse(JSON.stringify(m.buildComputeLoopStudioSnapshot())) as unknown,
    interactive: JSON.parse(
      JSON.stringify(
        m.evaluateStudioInteractiveQuery(
          new URLSearchParams(
            "workloadClass=matrix-mult&budgetUnits=10&includeVirtualSiliconEvidence=true&envelopeView=BOTH_LABELED",
          ),
        ),
      ),
    ) as unknown,
  };
}

function structuralFixture(): StudioSnapshotPayload {
  const fixture = {
    studioSnapshotManifestSha256: "f".repeat(64),
    upstreamAnchors: [{ milestone: "FIXTURE", module: "fixture", manifestSha256: "e".repeat(64), manifestSealVerified: true }],
    allUpstreamSealsVerified: true,
    constraintIndependence: { externalConstraints: [], blockedObjectivesCount: 3, systemBlocked: false, verifiedSteps: 0, cumulativeVerifiedDeltaJ: 0 },
    dualEnvelope: { meanScaledEnvelopeRelativeVC: 0, meanNativeEnvelopeRelativeVC: 0, crossEnvelopeComparisonAllowed: false, classes: [] },
    multiscaleCostAttribution: { components: [], classes: [], aggregateDeltaJ: 0, allClassesShiftTowardCommunicationAtGlobal: true },
    compoundingNetworkCurve: { points: [], saturationAsymptoteLMax: 0, projectedScalePointsStatus: "SIMULATION_ONLY_BOUNDED_PROJECTION" },
    commercialIntake: { records: [], totalProfiled: 0, commercialWorkloads: 0, warmStartMatched: 0, coldStartFallback: 0, redirectedSubstrateRequests: 0 },
    dryRunEstimator: { records: [], budgetMonotonicityHeld: true },
    catalogExchange: { privateEntryCount: 0, exchangeEntryCount: 0, sameTenantPrivateGrants: 0, crossTenantPrivateDenials: 0, anonymizedExchangeGrants: 0, crossTenantPrivateArtifactsLeaked: 0, exchangeEntriesWithLeakage: 0, exchangeEntries: [], privatePayloadsIncluded: false },
    pipeline: { stages: [], classLoops: [], classesCompletingClosedLoop: 0, allChainsVerified: true, virtualSiliconEvidenceStagesObserved: ["PROOF", "ACCEPTANCE"], virtualSiliconPlacementRuleHeld: true },
  };
  return fixture as unknown as StudioSnapshotPayload;
}

async function run(): Promise<void> {
  const panelSrc = readFileSync(path.join(ROOT, PANEL), "utf8");
  const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

  // UI1
  assert.ok(/^"use client";/.test(panelSrc.trimStart()), 'UI1: "use client" directive first');
  assert.equal(typeof PanelModule.ComputeLoopStudioPanel, "function", "UI1: named export");
  assert.equal(PanelModule.default, ComputeLoopStudioPanel, "UI1: default export");
  assert.equal(typeof PanelModule.buildStudioApiQueryUrl, "function", "UI1: builder export");
  const ifaceCount = (panelSrc.match(/^export interface /gm) ?? []).length;
  assert.ok(ifaceCount >= 20, "UI1: self-contained interfaces");
  assert.equal(/from "@\/lib\//.test(panelSrc), false, "UI1: no coupling to lib modules");
  console.log("UI1 PASS: \"use client\", named + default export, " + String(ifaceCount) + " self-contained interfaces, 0 lib imports");

  // UI2
  assert.equal(typeof window, "undefined", "UI2: running on server (no window)");
  const panelHtml = decodeEntities(renderToStaticMarkup(createElement(ComputeLoopStudioPanel)));
  assert.ok(panelHtml.includes('data-testid="compute-loop-studio-panel"'), "UI2: panel root rendered");
  assert.ok(panelHtml.includes('data-studio-load-state="LOADING"'), "UI2: SSR initial state is LOADING");
  assert.ok(panelHtml.includes("data-studio-loading"), "UI2: loading notice rendered");
  const loadingHtml = render({});
  assert.equal(loadingHtml, render({}), "UI2: SSR markup deterministic");
  console.log("UI2 PASS: renderToStaticMarkup SSR render OK (no window), initial LOADING state, deterministic markup");

  // UI3
  for (const s of STAGES) {
    assert.ok(panelHtml.includes(s), "UI3: rendered markup includes stage " + s);
    assert.ok(panelSrc.includes(s), "UI3: source includes stage " + s);
  }
  assert.ok(panelHtml.includes("PENDING_CUSTOMER_SIGN_OFF"), "UI3: Acceptance pending customer sign-off");
  assert.ok(panelHtml.includes("Readiness only"), "UI3: Paid Conversion readiness-only");
  const stageOrder = STAGES.map((s) => panelHtml.indexOf(">" + s + "<"));
  for (let i = 1; i < stageOrder.length; i++) assert.ok(stageOrder[i] > stageOrder[i - 1], "UI3: stage order " + STAGES[i]);
  console.log("UI3 PASS: all 7 commercial pipeline stages rendered in order");

  // UI4
  for (const c of CLASSES) assert.ok(panelHtml.includes('data-studio-control="workloadClass:' + c + '"'), "UI4: class control " + c);
  for (const b of [4, 10, 40]) assert.ok(panelHtml.includes('data-studio-control="budgetUnits:' + String(b) + '"'), "UI4: budget control " + String(b));
  for (const e of ENVELOPES) assert.ok(panelHtml.includes('data-studio-control="envelopeView:' + e + '"'), "UI4: envelope control " + e);
  for (const v of ["true", "false"]) assert.ok(panelHtml.includes('data-studio-control="includeVirtualSiliconEvidence:' + v + '"'), "UI4: VS toggle " + v);
  assert.ok(panelHtml.includes("crossEnvelopeComparisonAllowed: false"), "UI4: non-conflation badge");
  assert.ok(panelHtml.includes("SIMULATION_ONLY added evidence (Proof/Acceptance only · cannot override CPU_LIVE gate)"), "UI4: VS toggle label");
  for (const t of ["Dry-Run &amp; Dual Envelope", "Intake &amp; 11D Routing", "Multiscale &amp; Compounding", "Tenant-Safe Catalog &amp; Lineage"]) {
    assert.ok(renderToStaticMarkup(createElement(ComputeLoopStudioPanel)).includes(t), "UI4: tab " + t);
  }
  assert.ok(panelSrc.includes('{ cache: "no-store"') || panelSrc.includes('cache: "no-store"'), "UI4: fetch no-store");
  console.log("UI4 PASS: 4 workload classes, budget tiers 4/10/40, 3 envelope views, VS toggle, 4 tabs, no-store fetch");

  // UI5
  const route = "/api/v1/orchestrator/compute-loop-studio";
  assert.deepEqual(buildStudioApiQueryUrl(), { ok: true, url: route }, "UI5: base URL");
  assert.deepEqual(
    buildStudioApiQueryUrl({ workloadClass: "matrix-mult", budgetUnits: 10, includeVirtualSiliconEvidence: true, envelopeView: "BOTH_LABELED" }),
    { ok: true, url: route + "?workloadClass=matrix-mult&budgetUnits=10&includeVirtualSiliconEvidence=true&envelopeView=BOTH_LABELED" },
    "UI5: exact interactive URL",
  );
  let validUrls = 0;
  for (const c of CLASSES) for (const b of [4, 10, 40]) for (const e of ENVELOPES) for (const v of [true, false]) {
    const r = buildStudioApiQueryUrl({ workloadClass: c, budgetUnits: b, includeVirtualSiliconEvidence: v, envelopeView: e });
    assert.ok(r.ok, "UI5: valid combination accepted");
    if (r.ok) {
      assert.equal(r.url, route + "?workloadClass=" + c + "&budgetUnits=" + String(b) + "&includeVirtualSiliconEvidence=" + String(v) + "&envelopeView=" + e);
      validUrls++;
    }
  }
  const invalid: ReadonlyArray<readonly [Parameters<typeof buildStudioApiQueryUrl>[0], string]> = [
    [{ workloadClass: "bogus" }, "UNKNOWN_WORKLOAD_CLASS_REJECTED"],
    [{ workloadClass: "MATRIX-MULT" }, "UNKNOWN_WORKLOAD_CLASS_REJECTED"],
    [{ budgetUnits: 0 }, "INVALID_BUDGET_REJECTED"],
    [{ budgetUnits: 41 }, "INVALID_BUDGET_REJECTED"],
    [{ budgetUnits: "4.5" }, "INVALID_BUDGET_REJECTED"],
    [{ budgetUnits: "-4" }, "INVALID_BUDGET_REJECTED"],
    [{ includeVirtualSiliconEvidence: "yes" }, "INVALID_BOOLEAN_REJECTED"],
    [{ envelopeView: "MIXED" }, "INVALID_ENVELOPE_VIEW_REJECTED"],
  ];
  for (const [input, code] of invalid) {
    const r = buildStudioApiQueryUrl(input);
    assert.equal(r.ok, false, "UI5: invalid rejected");
    if (!r.ok) assert.equal(r.code, code, "UI5: rejection code " + code);
  }
  assert.deepEqual(buildStudioApiQueryUrl({ budgetUnits: "40" }), buildStudioApiQueryUrl({ budgetUnits: 40 }), "UI5: string/number budget parity");
  console.log("UI5 PASS: exact URLs for " + String(validUrls) + " valid control combinations, base URL, " + String(invalid.length) + " invalid inputs rejected deterministically");

  // UI6
  const errorHtml = render({ loadState: "ERROR", errorMessage: "STUDIO_API_UNREACHABLE · fixture" });
  assert.ok(errorHtml.includes("data-studio-error-banner"), "UI6: error banner rendered");
  assert.ok(errorHtml.includes("fail-closed"), "UI6: fail-closed wording");
  assert.ok(errorHtml.includes("STUDIO_API_UNREACHABLE · fixture"), "UI6: error reason shown");
  assert.equal((errorHtml.match(/>\u2014</g) ?? []).length, 4, "UI6: readout shows placeholders only");
  assert.equal(/data-studio-tab-content/.test(errorHtml), false, "UI6: no tab metrics on error");
  // stale snapshot passed alongside ERROR must not render metrics
  const staleErrorHtml = render({ loadState: "ERROR", errorMessage: "x", snapshot: structuralFixture() });
  assert.equal(/data-studio-tab-content/.test(staleErrorHtml), false, "UI6: stale snapshot suppressed on error");
  const parseCases: ReadonlyArray<readonly [number, unknown, boolean]> = [
    [500, { error: "boom" }, false],
    [404, null, false],
    [400, { ok: false, code: "UNKNOWN_WORKLOAD_CLASS_REJECTED", detail: "d" }, false],
    [200, {}, false],
    [200, { studioSnapshotManifestSha256: "abc" }, false],
    [200, { status: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: {}, results: [] }, false],
    [200, "text", false],
  ];
  for (const [status, body, ok] of parseCases) assert.equal(parseStudioApiPayload(status, body).ok, ok, "UI6: parse fail-closed " + String(status));
  const real = await loadRealM284Payloads();
  let readySource = "STRUCTURAL_FIXTURE";
  let readySnapshot: StudioSnapshotPayload = structuralFixture();
  let readyResults: ComputeLoopStudioViewProps["interactiveResults"] = [];
  if (real) {
    const pb = parseStudioApiPayload(200, real.base);
    const pi = parseStudioApiPayload(200, real.interactive);
    assert.ok(pb.ok && pb.kind === "STUDIO_SNAPSHOT", "UI6: real M284 base snapshot parses");
    assert.ok(pi.ok && pi.kind === "STUDIO_INTERACTIVE_DRY_RUN" && pi.results.length === 1, "UI6: real M284 interactive parses");
    if (pi.ok) {
      readySnapshot = pi.snapshot;
      readyResults = pi.results;
      assert.ok(pi.results[0].dualEnvelopeContext !== null, "UI6: dual-envelope context parsed from M279 record");
    }
    readySource = "REAL_M284_PAYLOADS";
  } else {
    const pf = parseStudioApiPayload(200, JSON.parse(JSON.stringify(structuralFixture())) as unknown);
    assert.ok(pf.ok, "UI6: structural fixture parses");
  }
  const readyHtmlByTab = TABS.map((t) => render({ loadState: "READY", snapshot: readySnapshot, interactiveResults: readyResults, activeTab: t }));
  for (let i = 0; i < TABS.length; i++) assert.ok(readyHtmlByTab[i].includes('data-studio-tab-content="' + TABS[i] + '"'), "UI6: ready tab " + TABS[i]);
  if (real) {
    assert.ok(readyHtmlByTab[0].includes("vcGainRatio"), "UI6: ready dry-run rendered");
    assert.ok(readySnapshot.studioSnapshotManifestSha256.length === 64, "UI6: digest present");
    assert.ok(readyHtmlByTab[1].includes("COLD_START_FALLBACK"), "UI6: intake OOD fallback rendered");
    assert.ok(readyHtmlByTab[2].includes("SIMULATION_ONLY_BOUNDED_PROJECTION"), "UI6: compounding projection labelled");
    assert.ok(readyHtmlByTab[3].includes("requiresConsumerCpuLiveReverification: true"), "UI6: catalog reverification rendered");
  }
  console.log("UI6 PASS: error banner without metrics, stale data suppressed, " + String(parseCases.length) + " malformed/error responses rejected; ready state rendered from " + readySource);

  // UI7
  for (const html of [panelHtml, errorHtml, loadingHtml]) {
    for (const badge of ["SIMULATION_ONLY", "evidenceOnly", "canOverrideCpuGate: false", "UNMEASURED_UNTIL_CUSTOMER_RUN"]) {
      assert.ok(html.includes(badge), "UI7: badge " + badge);
    }
  }
  assert.ok(panelHtml.includes("3 Unavailable External Constraints (systemBlocked: false)"), "UI7: constraint independence banner");
  assert.ok(panelHtml.includes("studioSnapshotManifestSha256"), "UI7: digest pill");
  console.log("UI7 PASS: Virtual Silicon honesty badges, UNMEASURED_UNTIL_CUSTOMER_RUN, constraint banner and digest pill present");

  // UI8
  assert.equal(STUDIO_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "UI8: footer constant verbatim");
  for (const html of [panelHtml, errorHtml, ...readyHtmlByTab]) assert.ok(html.includes(EXPECTED_HONESTY_FOOTER), "UI8: verbatim footer rendered");
  console.log("UI8 PASS: verbatim honesty footer rendered in loading, error and ready states");

  // UI9
  const banned: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-implicit-escape", re: new RegExp("\\b" + "an" + "y" + "\\b") },
    { label: "protected-path", re: new RegExp("\\/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = rel === PANEL ? panelSrc : checkSrc;
    for (const b of banned) assert.equal(b.re.test(content), false, "UI9: " + b.label + " matched in " + rel);
  }
  const tracked = execSync("git diff --name-only HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(tracked, "", "UI9: no tracked files modified: " + tracked);
  const untracked = execSync("git ls-files --others --exclude-standard", { cwd: ROOT, encoding: "utf8" })
    .split("\n").map((s) => s.trim()).filter((s) => s.length > 0 && !s.startsWith(".next/") && !s.startsWith("next-env"));
  for (const p of untracked) assert.ok(NEW_FILES.includes(p), "UI9: unexpected new file " + p);
  const committed = execSync("git diff --name-only origin/main...HEAD", { cwd: ROOT, encoding: "utf8" })
    .split("\n").map((s) => s.trim()).filter((s) => s.length > 0);
  for (const p of committed) assert.ok(NEW_FILES.includes(p), "UI9: unexpected committed file " + p);
  assert.equal(panelSrc.includes("UnifiedProofEvidenceCard"), false, "UI9: protected card untouched");
  console.log("UI9 PASS: 0 banned terms, 0 implicit-escape usages, 0 protected paths; only the 2 new files added, 0 existing files modified");

  // UI10
  const exportedNames = [...panelSrc.matchAll(/^export (?:const|function|interface|type|default function) ([A-Za-z0-9_]+)/gm)].map((m) => m[1]).sort();
  const structure = {
    milestone: "M285",
    component: "ComputeLoopStudioPanel",
    exports: exportedNames,
    stages: STAGES,
    classes: CLASSES,
    budgets: [4, 10, 40],
    envelopes: ENVELOPES,
    tabs: TABS,
    route,
    honestyFooter: STUDIO_HONESTY_FOOTER,
  };
  const ssrDigests = {
    panelInitial: sha256(panelHtml),
    loading: sha256(loadingHtml),
    error: sha256(errorHtml),
  };
  const uiPanelManifestSha256 = sha256(JSON.stringify({ structure, ssrDigests }));
  assert.match(uiPanelManifestSha256, /^[0-9a-f]{64}$/);
  console.log("UI10 PASS: uiPanelManifestSha256 = " + uiPanelManifestSha256);
  console.log("M285 CHECK SUITE: UI1-UI10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error("M285 CHECK SUITE FAILED:", err);
  process.exit(1);
});
