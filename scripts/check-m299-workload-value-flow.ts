/**
 * M299 verification suite (WF1-WF10): Interactive Workload Selector & One-Click Dry-Run Value Flow.
 * PR 12 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import WorkloadValueFlow, {
  BENCHMARK_REFERENCE_LABEL,
  CANONICAL_WORKLOAD_VALUE_CARDS,
  CORE_METRIC_LABEL,
  CUSTOMER_SAVINGS_PILL,
  DEFAULT_BUDGET_UNITS,
  M299_CONTRACT,
  MAX_BUDGET_UNITS,
  MIN_BUDGET_UNITS,
  WORKLOAD_VALUE_FLOW_HONESTY_FOOTER,
  WorkloadValueFlow as NamedWorkloadValueFlow,
  computeDryRunPreview,
  validateBudgetUnits,
  type DryRunPreview,
  type WorkloadValueCardInput,
} from "../src/components/product-studio/WorkloadValueFlow";
import { buildLatentOpportunityFieldSnapshot } from "../src/lib/multiscale-chip/latent-opportunity-field";
import { buildCostConservingProjectionSnapshot } from "../src/lib/multiscale-chip/cost-conserving-projection";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/WorkloadValueFlow.tsx";
const CHECK = "scripts/check-m299-workload-value-flow.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';
const EXPECTED_AGGREGATE_VERIFIED = 376663;
const TOL = 1e-6;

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
];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: Parameters<typeof WorkloadValueFlow>[0]): string {
  return renderToStaticMarkup(createElement(WorkloadValueFlow, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function run(): void {
  const cards = CANONICAL_WORKLOAD_VALUE_CARDS;
  const field = buildLatentOpportunityFieldSnapshot();
  const projection = buildCostConservingProjectionSnapshot();

  // WF1: deterministic previews anchored to real M289/M290 numbers
  assert.equal(cards.length, 4, "WF1: four workload cards");
  const previews: Record<string, DryRunPreview> = {};
  let anchorVerifiedSum = 0;
  for (const card of cards) {
    const wf = field.workloadFields.find((w) => w.classId === card.workloadClassId);
    assert.ok(wf, "WF1: M290 field for " + card.workloadClassId);
    assert.ok(Math.abs(wf.totals.baselineCost - card.baselineCostUnits) <= TOL, "WF1: baseline anchor " + card.workloadClassId);
    assert.ok(Math.abs(wf.totals.phiVerified - card.verifiedReducibleUnits) <= TOL, "WF1: verified anchor " + card.workloadClassId);
    assert.ok(Math.abs(wf.totals.phiResidual - card.unverifiedLatentHeadroomUnits) <= TOL, "WF1: residual anchor " + card.workloadClassId);
    assert.equal(wf.dominantTargetAxis, card.dominantOpportunityAxis, "WF1: dominant axis " + card.workloadClassId);
    anchorVerifiedSum += card.verifiedReducibleUnits;

    const atAnchor = computeDryRunPreview(card, card.baselineCostUnits > MAX_BUDGET_UNITS ? MAX_BUDGET_UNITS : card.baselineCostUnits, true);
    void atAnchor;
    const p = computeDryRunPreview(card, DEFAULT_BUDGET_UNITS, true);
    const again = computeDryRunPreview(card, DEFAULT_BUDGET_UNITS, true);
    assert.equal(canonicalJson(p), canonicalJson(again), "WF1: deterministic " + card.workloadClassId);
    const scale = DEFAULT_BUDGET_UNITS / card.baselineCostUnits;
    assert.ok(Math.abs(p.benchmarkBaselineUnits - DEFAULT_BUDGET_UNITS) <= TOL, "WF1: baseline scaled to budget");
    assert.ok(Math.abs(p.benchmarkVerifiedReductionUnits - card.verifiedReducibleUnits * scale) <= TOL, "WF1: verified scaled");
    assert.ok(p.optionalLatentHeadroomUnits !== null && Math.abs(p.optionalLatentHeadroomUnits - card.unverifiedLatentHeadroomUnits * scale) <= TOL, "WF1: latent scaled");
    assert.equal(p.benchmarkVerifiedReductionLabel, BENCHMARK_REFERENCE_LABEL);
    assert.equal(p.benchmarkVerifiedReductionSubstrate, "CPU_LIVE");
    // ratio preservation: verified/baseline equals the anchor ratio
    assert.ok(Math.abs(p.benchmarkVerifiedReductionUnits / p.benchmarkBaselineUnits - card.verifiedReducibleUnits / card.baselineCostUnits) <= 1e-9, "WF1: ratio preserved");
    previews[card.workloadClassId] = p;
  }
  assert.equal(anchorVerifiedSum, EXPECTED_AGGREGATE_VERIFIED, "WF1: aggregate verified delta 376,663");
  assert.ok(Math.abs(field.globalFieldSummary.phiVerified - EXPECTED_AGGREGATE_VERIFIED) <= TOL, "WF1: M290 aggregate");
  const scaled50k = cards.map((c) => computeDryRunPreview(c, 50000, true));
  for (const p of scaled50k) assert.ok(Math.abs(p.benchmarkBaselineUnits - 50000) <= TOL, "WF1: 50k baseline");
  assert.ok(projection !== null && typeof projection === "object", "WF1: M289 projection builds");
  console.log("WF1 PASS: deterministic dry-run previews for 4/4 workload classes anchored to M289/M290 (aggregate verified delta " + anchorVerifiedSum + ")");

  // WF2: Virtual Silicon detached
  for (const card of cards) {
    const off = computeDryRunPreview(card, DEFAULT_BUDGET_UNITS, false);
    const on = previews[card.workloadClassId];
    assert.equal(off.optionalLatentHeadroomUnits, null, "WF2: latent null when detached");
    assert.equal(off.optionalLatentHeadroomSubstrate, null, "WF2: latent substrate null when detached");
    assert.equal(off.virtualSiliconAttached, false, "WF2: not attached");
    assert.equal(off.benchmarkVerifiedReductionUnits, on.benchmarkVerifiedReductionUnits, "WF2: CPU_LIVE reference intact");
    assert.equal(off.benchmarkBaselineUnits, on.benchmarkBaselineUnits, "WF2: baseline intact");
    assert.equal(off.virtualSiliconEvidenceOnly, true);
    assert.equal(off.virtualSiliconCanOverrideCpuGate, false);
  }
  const offHtml = render({ workloads: cards, initialIncludeVirtualSilicon: false });
  assert.ok(offHtml.includes("Not attached"), "WF2: detached SSR shows Not attached");
  assert.equal(/data-m299-metric="optional-latent-headroom"[\s\S]*?text-3xl/.test(offHtml), false, "WF2: no latent number rendered when detached");
  console.log("WF2 PASS: includeVirtualSilicon=false sets optionalLatentHeadroomUnits=null and virtualSiliconAttached=false; CPU_LIVE benchmark reference intact");

  // WF3: budget clamping and invalid budgets
  assert.equal(validateBudgetUnits(10000).status, "BUDGET_ACCEPTED");
  assert.equal(validateBudgetUnits(100).status, "BUDGET_ACCEPTED");
  assert.equal(validateBudgetUnits(100000).status, "BUDGET_ACCEPTED");
  const low = validateBudgetUnits(50);
  assert.equal(low.status, "BUDGET_CLAMPED_TO_MIN");
  assert.equal(low.budgetUnits, MIN_BUDGET_UNITS);
  const high = validateBudgetUnits(250000);
  assert.equal(high.status, "BUDGET_CLAMPED_TO_MAX");
  assert.equal(high.budgetUnits, MAX_BUDGET_UNITS);
  for (const bad of [0, -5, -0.001]) {
    const v = validateBudgetUnits(bad);
    assert.equal(v.status, "BUDGET_REJECTED_NOT_POSITIVE", "WF3: reject " + bad);
    assert.equal(v.valid, false);
    assert.equal(v.budgetUnits, DEFAULT_BUDGET_UNITS);
  }
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const v = validateBudgetUnits(bad);
    assert.equal(v.status, "BUDGET_REJECTED_NOT_FINITE", "WF3: reject non-finite");
    assert.equal(v.valid, false);
    assert.equal(v.budgetUnits, DEFAULT_BUDGET_UNITS);
  }
  const rejectedPreview = computeDryRunPreview(cards[0], Number.NaN, true);
  assert.equal(rejectedPreview.budget.valid, false);
  assert.ok(Number.isFinite(rejectedPreview.benchmarkVerifiedReductionUnits), "WF3: rejected budget still finite via safe default");
  assert.throws(() => computeDryRunPreview({ ...cards[0], baselineCostUnits: 0 }, 10000, true), /WORKLOAD_CARD_UNVERIFIED/, "WF3: unusable card rejected");
  console.log("WF3 PASS: budgets clamped to [" + MIN_BUDGET_UNITS + ", " + MAX_BUDGET_UNITS + "]; zero/negative/NaN/Infinity rejected with explicit validation flags");

  // WF4: SSR renders
  const defaultHtml = render({ workloads: cards });
  const loadingHtml = render({ workloads: cards, loading: true });
  const errorHtml = render({ workloads: cards, errorMessage: "Benchmark reference could not be verified." });
  const emptyHtml = render({ workloads: [] });
  for (const [label, html] of [["default", defaultHtml], ["vs-off", offHtml], ["loading", loadingHtml], ["error", errorHtml], ["empty", emptyHtml]] as const) {
    assert.ok(html.length > 200 && html.startsWith("<section"), "WF4: SSR " + label);
  }
  assert.equal(WorkloadValueFlow, NamedWorkloadValueFlow, "WF4: default and named export identical");
  assert.ok(defaultHtml.includes('data-m299-state="ready"'));
  assert.ok(loadingHtml.includes('data-m299-state="loading"'));
  for (const title of ["Matrix Compute", "Memory Systems", "Interconnect Fabric", "LLM Inference Runtime"]) {
    assert.ok(defaultHtml.includes(title), "WF4: card " + title);
  }
  console.log("WF4 PASS: SSR renderToStaticMarkup succeeds for default, includeVirtualSilicon=false, loading, error, and empty states");

  // WF5: fail closed, zero numeric metrics
  for (const [label, html] of [["error", errorHtml], ["empty", emptyHtml], ["loading", loadingHtml]] as const) {
    assert.ok(html.includes("data-m299-banner="), "WF5: banner " + label);
    assert.equal(html.includes("data-m299-metric="), false, "WF5: no metric nodes " + label);
    assert.equal(html.includes("data-m299-executive-strip"), false, "WF5: no executive strip " + label);
    const text = visibleText(html).replace(EXPECTED_HONESTY_FOOTER, "");
    assert.equal(/\d/.test(text), false, "WF5: zero numeric values in " + label + " state: " + text);
  }
  assert.ok(errorHtml.includes("Benchmark reference could not be verified."), "WF5: error message shown");
  assert.ok(errorHtml.includes('role="alert"'), "WF5: alert role");
  console.log("WF5 PASS: error, empty, and loading states render a calm banner with zero numeric metric values");

  // WF6: calm executive copy and badges
  for (const phrase of [CORE_METRIC_LABEL, CUSTOMER_SAVINGS_PILL, "CPU_LIVE", "SIMULATION_ONLY", "CPU_LIVE Verified", "SIMULATION_ONLY · Evidence Only", BENCHMARK_REFERENCE_LABEL]) {
    assert.ok(visibleText(defaultHtml).includes(phrase), "WF6: default HTML contains " + phrase);
  }
  assert.equal(CORE_METRIC_LABEL, "Verified useful outcomes / Total compute cost");
  assert.equal(CUSTOMER_SAVINGS_PILL, "Unmeasured until customer run");
  assert.ok(defaultHtml.includes("<details") && !/<details[^>]*\sopen/.test(defaultHtml), "WF6: bounds note collapsed by default");
  assert.ok(defaultHtml.includes("How this estimate is bounded"));
  const metricCount = (defaultHtml.match(/data-m299-metric=/g) ?? []).length;
  assert.equal(metricCount, 3, "WF6: at most three key numbers in the primary result card");
  console.log("WF6 PASS: calm copy and badges present (core metric label, unmeasured pill, CPU_LIVE Verified, SIMULATION_ONLY Evidence Only); 3-number strip; bounds note collapsed");

  // WF7: accessibility
  assert.ok(defaultHtml.includes('role="radiogroup"'), "WF7: radiogroup");
  assert.equal((defaultHtml.match(/aria-pressed=/g) ?? []).length >= 8, true, "WF7: aria-pressed on cards, presets, toggle");
  assert.equal((defaultHtml.match(/<button/g) ?? []).length >= 9, true, "WF7: semantic buttons");
  assert.equal((defaultHtml.match(/data-m299-workload-card=/g) ?? []).length, 4, "WF7: four workload cards");
  assert.ok(/data-m299-virtual-silicon-toggle[^>]*|aria-pressed="true"[^>]*data-m299-virtual-silicon-toggle/.test(defaultHtml), "WF7: toggle present");
  assert.equal(/<button(?![^>]*type="button")/.test(defaultHtml), false, "WF7: all buttons typed");
  console.log("WF7 PASS: role=radiogroup, aria-pressed, and semantic typed button controls present");

  // WF8: honesty boundaries
  for (const card of cards) {
    for (const vs of [true, false]) {
      const p = computeDryRunPreview(card, 1000, vs);
      assert.equal(p.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
      assert.equal(p.requiresCustomerCpuLiveRun, true);
      assert.equal(p.claimedAchievedSavings, false);
      assert.equal(p.virtualSiliconCanOverrideCpuGate, false);
      assert.equal(p.contract, M299_CONTRACT);
    }
  }
  assert.equal(WORKLOAD_VALUE_FLOW_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "WF8: verbatim footer constant");
  for (const html of [defaultHtml, offHtml, loadingHtml, errorHtml, emptyHtml]) {
    assert.ok(visibleText(html).includes(EXPECTED_HONESTY_FOOTER), "WF8: footer rendered");
  }
  const noFooterHtml = render({ workloads: cards, showHonestyFooter: false });
  assert.equal(visibleText(noFooterHtml).includes(EXPECTED_HONESTY_FOOTER), false, "WF8: footer hidden only when explicitly false");
  assert.ok(defaultHtml.includes('data-can-override-cpu-gate="false"') && defaultHtml.includes('data-evidence-only="true"'));
  console.log("WF8 PASS: customerSavingsStatus=UNMEASURED_UNTIL_CUSTOMER_RUN, requiresCustomerCpuLiveRun=true, verbatim honesty footer rendered");

  // WF9: deterministic manifest
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const manifestPayload = {
    contract: M299_CONTRACT,
    componentSourceSha256: sha256(componentSrc),
    canonicalCards: cards,
    previews: {
      default: cards.map((c) => computeDryRunPreview(c, DEFAULT_BUDGET_UNITS, true)),
      vsOff: cards.map((c) => computeDryRunPreview(c, DEFAULT_BUDGET_UNITS, false)),
      scaled50k,
      clampedLow: computeDryRunPreview(cards[0], 50, true),
      clampedHigh: computeDryRunPreview(cards[0], 250000, false),
      rejected: computeDryRunPreview(cards[0], Number.NaN, true),
    },
    ssrRenderSha256: {
      default: sha256(defaultHtml),
      vsOff: sha256(offHtml),
      loading: sha256(loadingHtml),
      error: sha256(errorHtml),
      empty: sha256(emptyHtml),
      noFooter: sha256(noFooterHtml),
    },
    honestyFooter: WORKLOAD_VALUE_FLOW_HONESTY_FOOTER,
  };
  const workloadValueFlowManifestSha256 = sha256(canonicalJson(manifestPayload));
  assert.match(workloadValueFlowManifestSha256, /^[0-9a-f]{64}$/);
  console.log("WF9 PASS: deterministic workloadValueFlowManifestSha256=" + workloadValueFlowManifestSha256);

  // WF10: banned terms, escape types, protected paths, file scope
  const bannedPatterns = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y" + "\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y" + "\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y" + ">") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "WF10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "WF10: protected path " + rel);
  }
  assert.equal(/compute-product-view-model/.test(componentSrc), false, "WF10: no import coupling to M298 view-model");
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "WF10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "WF10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "WF10: modified tracked file " + p);
  console.log("WF10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M299 files)");
  console.log("M299 workloadValueFlowManifestSha256=" + workloadValueFlowManifestSha256);
  console.log("RESULT: WF1-WF10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}

export type { WorkloadValueCardInput };
