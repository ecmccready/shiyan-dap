/**
 * M304 verification suite (PS1-PS10): Unified Premium Compute Product Studio Shell.
 * PR 17 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ComputeProductStudio, {
  COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER,
  ComputeProductStudio as NamedComputeProductStudio,
  CORE_METRIC_LABEL,
  CUSTOMER_SAVINGS_PILL,
  STUDIO_AXES,
  STUDIO_EYEBROW,
  STUDIO_HEADLINE,
  STUDIO_TABS,
  STUDIO_TAB_LABELS,
  normalizeStudioPayload,
  type ComputeProductStudioPayload,
  type ComputeProductStudioProps,
  type StudioTabId,
} from "../src/components/product-studio/ComputeProductStudio";
import { OPPORTUNITY_AXIS_LABELS, type OpportunityAxisBarInput } from "../src/components/product-studio/OpportunityFieldView";
import { buildComputeProductViewModel } from "../src/lib/product-studio/compute-product-view-model";
import { buildLatentOpportunityFieldSnapshot } from "../src/lib/multiscale-chip/latent-opportunity-field";
import { buildBottleneckCouplingSnapshot } from "../src/lib/multiscale-chip/bottleneck-coupling-simulator";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/ComputeProductStudio.tsx";
const CHECK = "scripts/check-m304-compute-product-studio.ts";
const NEW_FILES = [COMPONENT, CHECK];

const EXPECTED_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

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

function render(props: ComputeProductStudioProps): string {
  return renderToStaticMarkup(createElement(ComputeProductStudio, props));
}

function decode(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function visibleText(html: string): string {
  return decode(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function run(): void {
  assert.equal(ComputeProductStudio, NamedComputeProductStudio, "default and named export are the same component");
  assert.deepEqual([...STUDIO_TABS], ["value", "topology", "opportunity", "proof"], "STUDIO_TABS order");
  assert.equal(STUDIO_TAB_LABELS.value, "Estimate Value");
  assert.equal(STUDIO_TAB_LABELS.topology, "Multiscale Topology");
  assert.equal(STUDIO_TAB_LABELS.opportunity, "Opportunity Field (\u03a6)");
  assert.equal(STUDIO_TAB_LABELS.proof, "Proof & Acceptance");

  // Live upstream modules on origin/main
  const vm = buildComputeProductViewModel();
  const field = buildLatentOpportunityFieldSnapshot();
  const coupling = buildBottleneckCouplingSnapshot();

  const aggregateAxes: OpportunityAxisBarInput[] = STUDIO_AXES.map((axis) => {
    let baselineCost = 0;
    let phiVerified = 0;
    let phiEstimated = 0;
    let phiResidual = 0;
    let cFloor = 0;
    for (const w of field.workloadFields) {
      const a = w.axes.find((x) => x.axis === axis);
      assert.ok(a, "PS1: M290 axis present " + axis);
      baselineCost += a.baselineCost;
      phiVerified += a.phiVerified;
      phiEstimated += a.phiEstimated;
      phiResidual += a.phiResidual;
      cFloor += a.cFloor;
    }
    return {
      axis,
      label: OPPORTUNITY_AXIS_LABELS[axis],
      baselineCost: round6(baselineCost),
      phiVerified: round6(phiVerified),
      phiEstimated: round6(phiEstimated),
      phiResidual: round6(phiResidual),
      cFloor: round6(cFloor),
      captureRatio: baselineCost > 0 ? round6(phiVerified / baselineCost) : 0,
    };
  });
  const dominant = [...aggregateAxes].sort((a, b) => b.phiResidual - a.phiResidual || a.axis.localeCompare(b.axis))[0];

  const payload: ComputeProductStudioPayload = {
    workloads: vm.workloadCards.map((c) => ({
      workloadClassId: c.workloadClassId,
      title: c.title,
      baselineCostUnits: c.baselineCostUnits,
      verifiedReducibleUnits: c.verifiedReducibleUnits,
      unverifiedLatentHeadroomUnits: c.unverifiedLatentHeadroomUnits,
      dominantOpportunityAxis: c.dominantOpportunityAxis,
    })),
    opportunity: {
      workloadLabel: "All four workload classes (aggregate)",
      axes: aggregateAxes,
      dominantTargetAxis: dominant.axis,
    },
    topology: {
      balancedCongestionRatio: round6(coupling.congestionComparison.antipodalDisjointBalanced.peakToMeanCongestionRatio),
      dimensionOrderedCongestionRatio: round6(coupling.congestionComparison.dimensionOrdered.peakToMeanCongestionRatio),
    },
    honesty: {
      liveCustomerSubstrate: "CPU_LIVE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      evidenceOnly: true,
      canOverrideCpuGate: false,
    },
    // M308 tightening: explicit CPU_LIVE gate boolean (required by normalizeStudioPayload).
    cpuLiveGatePassed: vm.cpuLiveGatePassed === true,
    cpuLiveGateReason: vm.cpuLiveGateReason,
    proofDigests: vm.proofDrawer.pass1Digests.map((d) => ({ milestone: d.milestone, label: d.label, sha256: d.sha256 })),
    verticals: vm.verticalBadges.map((v) => ({
      verticalId: v.verticalId,
      displayName: v.displayName,
      stageLabel: "Stage " + v.stage,
      statusBadge: v.badgeLabel,
      frontPageOwner: v.frontPageOwner,
    })),
  };

  // PS1
  const ps1 = normalizeStudioPayload(payload);
  assert.equal(ps1.valid, true, "PS1: live payload valid, reason=" + ps1.reason);
  assert.equal(ps1.reason, null, "PS1: no reason");
  assert.equal(payload.workloads.length, 4, "PS1: 4 workloads from M298");
  assert.equal(payload.opportunity.axes.length, 4, "PS1: 4 axes from M290");
  const verifiedSum = round6(payload.workloads.reduce((acc, w) => acc + w.verifiedReducibleUnits, 0));
  assert.equal(verifiedSum, 376663, "PS1: verified reducible total reconciles to 376,663");
  assert.ok(vm.proofDrawer.allDigestsMatchExpected, "PS1: M298 digests match expected");
  assert.equal(coupling.upstreamSealsValid, true, "PS1: M293 upstream seals valid");
  console.log(
    "PS1 PASS: live M298 view model + M290 latent opportunity field + M293 bottleneck coupling feed ComputeProductStudioPayload (" +
      payload.workloads.length +
      " workloads, verified " +
      verifiedSum +
      ", 4 aggregate axes, dominant " +
      dominant.axis +
      ") and normalizeStudioPayload returns valid",
  );

  // PS2
  const invalidCases: { label: string; value: unknown }[] = [
    { label: "null", value: null },
    { label: "undefined", value: undefined },
    { label: "empty-object", value: {} },
    { label: "string", value: "studio" },
    { label: "empty-workloads", value: { ...payload, workloads: [] } },
    { label: "nan-workload", value: { ...payload, workloads: [{ ...payload.workloads[0], baselineCostUnits: Number.NaN }] } },
    { label: "three-axes", value: { ...payload, opportunity: { ...payload.opportunity, axes: payload.opportunity.axes.slice(0, 3) } } },
    {
      label: "negative-axis",
      value: {
        ...payload,
        opportunity: {
          ...payload.opportunity,
          axes: payload.opportunity.axes.map((a, i) => (i === 0 ? { ...a, phiResidual: -1 } : a)),
        },
      },
    },
    { label: "bad-live-substrate", value: { ...payload, honesty: { ...payload.honesty, liveCustomerSubstrate: "GPU" } } },
    { label: "bad-vs-status", value: { ...payload, honesty: { ...payload.honesty, virtualSiliconStatus: "LIVE" } } },
    { label: "claimed-savings", value: { ...payload, honesty: { ...payload.honesty, customerSavingsStatus: "MEASURED" } } },
    { label: "override-gate", value: { ...payload, honesty: { ...payload.honesty, canOverrideCpuGate: true } } },
    { label: "missing-honesty", value: { ...payload, honesty: undefined } },
  ];
  const invalidResults = invalidCases.map((c) => {
    const r = normalizeStudioPayload(c.value);
    assert.equal(r.valid, false, "PS2: " + c.label + " rejected");
    assert.ok(typeof r.reason === "string" && r.reason.length > 0, "PS2: " + c.label + " has reason");
    return { label: c.label, valid: r.valid, reason: r.reason };
  });
  console.log("PS2 PASS: " + invalidResults.length + " invalid/empty/null payloads fail normalizeStudioPayload cleanly (valid: false)");

  // PS3
  const tabHtml: Record<StudioTabId, string> = {
    value: render({ payload, initialTab: "value" }),
    topology: render({ payload, initialTab: "topology" }),
    opportunity: render({ payload, initialTab: "opportunity" }),
    proof: render({ payload, initialTab: "proof" }),
  };
  assert.ok(tabHtml.value.includes('data-m299-workload-value-flow'), "PS3: value tab renders M299");
  assert.ok(tabHtml.topology.includes('data-m300-multiscale-topology-view'), "PS3: topology tab renders M300");
  assert.ok(tabHtml.opportunity.includes('data-m301-opportunity-field-view'), "PS3: opportunity tab renders M301");
  assert.ok(tabHtml.proof.includes("data-m302-acceptance-proof-view"), "PS3: proof tab renders landed M302 AcceptanceProofView");
  assert.ok(tabHtml.proof.includes('data-m302-state="ready"'), "PS3: M302 ready");
  assert.ok(tabHtml.proof.includes("data-m303-vertical-bridge-strip"), "PS3: proof tab renders landed M303 VerticalBridgeStrip");
  assert.ok(tabHtml.proof.includes('data-m303-state="ready"'), "PS3: M303 ready");
  for (const tab of STUDIO_TABS) {
    const html = tabHtml[tab];
    assert.ok(html.includes('data-m304-state="ready"'), "PS3: ready state " + tab);
    assert.ok(html.includes('data-m304-active-tab="' + tab + '"'), "PS3: active tab " + tab);
    for (const other of STUDIO_TABS) {
      if (other === tab) continue;
      const marker =
        other === "value"
          ? "data-m299-workload-value-flow"
          : other === "topology"
            ? "data-m300-multiscale-topology-view"
            : other === "opportunity"
              ? "data-m301-opportunity-field-view"
              : "data-m304-proof-panel";
      assert.equal(html.includes(marker), false, "PS3: only one focus area active (" + tab + " excludes " + other + ")");
    }
    const text = visibleText(html);
    assert.ok(text.includes(STUDIO_EYEBROW), "PS3: eyebrow " + tab);
    assert.ok(text.includes(STUDIO_HEADLINE), "PS3: headline " + tab);
    for (const t of STUDIO_TABS) assert.ok(text.includes(STUDIO_TAB_LABELS[t]), "PS3: tab label " + t);
  }
  assert.equal((tabHtml.proof.match(/data-m303-vertical-card=/g) ?? []).length, 4, "PS3: four separated verticals");
  assert.ok(tabHtml.proof.includes("data-m302-proof-drawer"), "PS3: proof drawer present");
  assert.ok(tabHtml.proof.includes('data-m302-drawer-toggle') && /data-m302-drawer-toggle[^>]*aria-expanded="false"|aria-expanded="false"[^>]*data-m302-drawer-toggle/.test(tabHtml.proof), "PS3: proof drawer collapsed by default");
  assert.equal(tabHtml.proof.includes("data-m302-drawer-panel"), false, "PS3: drawer panel not rendered while collapsed");
  assert.ok(visibleText(tabHtml.proof).includes("demonstrate repeatable, independently verified net compute improvement"), "PS3: acceptance criterion");
  for (const tab of ["value", "topology", "opportunity"] as const) {
    for (const d of payload.proofDigests ?? []) assert.equal(tabHtml[tab].includes(d.sha256), false, "PS3: digests not crowding " + tab);
  }
  console.log("PS3 PASS: SSR renderToStaticMarkup succeeds for all 4 tabs (value, topology, opportunity, proof) with exactly one calm focus area active");

  // PS4
  const offHtml: Record<StudioTabId, string> = {
    value: render({ payload, initialTab: "value", initialIncludeVirtualSilicon: false }),
    topology: render({ payload, initialTab: "topology", initialIncludeVirtualSilicon: false }),
    opportunity: render({ payload, initialTab: "opportunity", initialIncludeVirtualSilicon: false }),
    proof: render({ payload, initialTab: "proof", initialIncludeVirtualSilicon: false }),
  };
  assert.ok(offHtml.value.includes("Not attached"), "PS4: value tab shows Virtual Silicon not attached");
  assert.ok(offHtml.value.includes('data-m299-virtual-silicon-toggle') && /data-m299-virtual-silicon-toggle[^>]*|aria-pressed="false"/.test(offHtml.value), "PS4: value toggle present");
  assert.ok(offHtml.topology.includes('data-m300-state="hidden"'), "PS4: topology hidden-evidence state");
  assert.ok(visibleText(offHtml.topology).includes("Virtual Silicon evidence hidden"), "PS4: topology hidden notice");
  assert.ok(offHtml.opportunity.includes('data-m301-virtual-silicon="hidden"'), "PS4: opportunity hidden state");
  assert.ok(offHtml.opportunity.includes('data-m301-headroom-value="hidden"'), "PS4: opportunity headroom hidden");
  for (const tab of STUDIO_TABS) {
    assert.ok(offHtml[tab].includes('data-m304-virtual-silicon="hidden"'), "PS4: shell toggle hidden " + tab);
    assert.ok(offHtml[tab].includes('data-m304-include-virtual-silicon="false"'), "PS4: propagated false " + tab);
    assert.ok(tabHtml[tab].includes('data-m304-virtual-silicon="included"'), "PS4: default included " + tab);
  }
  assert.ok(offHtml.proof.includes('data-m302-virtual-silicon="not-attached"'), "PS4: proof VS evidence not attached when off");
  assert.equal(offHtml.proof.includes("data-m302-vs-evidence-tag"), false, "PS4: proof VS tags hidden when off");
  assert.ok(tabHtml.proof.includes('data-m302-virtual-silicon="attached"'), "PS4: proof VS evidence attached by default");
  assert.ok(tabHtml.proof.includes('data-m302-vs-evidence-tag="PROOF"') && tabHtml.proof.includes('data-m302-vs-evidence-tag="ACCEPTANCE"'), "PS4: VS tags only in Proof and Acceptance");
  assert.equal((tabHtml.proof.match(/data-m302-vs-evidence-tag=/g) ?? []).length, 2, "PS4: exactly two VS evidence tags");
  assert.ok(tabHtml.topology.includes('data-m300-state="visible"'), "PS4: topology visible when included");
  assert.ok(tabHtml.opportunity.includes('data-m301-virtual-silicon="included"'), "PS4: opportunity included by default");
  console.log("PS4 PASS: synchronized Virtual Silicon toggle propagates hidden-evidence state into value, topology, and opportunity tabs");

  // PS5
  const footerCounts: Record<string, number> = {};
  for (const tab of STUDIO_TABS) {
    footerCounts[tab + ":default"] = countOccurrences(decode(tabHtml[tab]), EXPECTED_HONESTY_FOOTER);
    footerCounts[tab + ":vs-off"] = countOccurrences(decode(offHtml[tab]), EXPECTED_HONESTY_FOOTER);
    assert.equal(footerCounts[tab + ":default"], 1, "PS5: footer exactly once " + tab);
    assert.equal(footerCounts[tab + ":vs-off"], 1, "PS5: footer exactly once vs-off " + tab);
  }
  const loadingHtml = render({ payload, loading: true });
  const errorHtml = render({ payload, errorMessage: "Upstream reference unavailable." });
  const nullHtml = render({ payload: null });
  for (const [label, html] of [["loading", loadingHtml], ["error", errorHtml], ["null", nullHtml]] as const) {
    footerCounts[label] = countOccurrences(decode(html), EXPECTED_HONESTY_FOOTER);
    assert.equal(footerCounts[label], 1, "PS5: footer exactly once " + label);
  }
  assert.equal(COMPUTE_PRODUCT_STUDIO_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "PS5: footer verbatim");
  console.log("PS5 PASS: verbatim honesty footer appears exactly once in every rendered tab and fail-closed state " + JSON.stringify(footerCounts));

  // PS6
  const invalidPayloadHtml = render({ payload: { ...payload, workloads: [] } });
  const failStates: [string, string][] = [
    ["loading", loadingHtml],
    ["error", errorHtml],
    ["null", nullHtml],
    ["invalid", invalidPayloadHtml],
  ];
  for (const [label, html] of failStates) {
    assert.ok(html.includes("data-m304-banner="), "PS6: calm banner " + label);
    assert.ok(visibleText(html).includes("No figures are shown until"), "PS6: calm message " + label);
    const stripped = visibleText(html).split(EXPECTED_HONESTY_FOOTER).join(" ");
    assert.equal(/\d/.test(stripped), false, "PS6: zero numeric metrics " + label + ": " + stripped);
    assert.equal(/\bPASS(ED)?\b|verified on benchmark|gate verified/i.test(stripped), false, "PS6: zero passing verdicts " + label);
    for (const marker of ["data-m299-workload-value-flow", "data-m300-multiscale-topology-view", "data-m301-opportunity-field-view", "data-m304-proof-panel", "data-m304-tab="]) {
      assert.equal(html.includes(marker), false, "PS6: no child metrics " + label + " " + marker);
    }
  }
  assert.ok(loadingHtml.includes('data-m304-state="loading"'), "PS6: loading state");
  assert.ok(errorHtml.includes('role="alert"'), "PS6: error alert role");
  console.log("PS6 PASS: loading, error, null-payload, and invalid-payload states render a calm banner with zero numeric metric values or passing verdicts");

  // PS7
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(/^"use client";/.test(componentSrc), "PS7: use client directive");
  const importSources = [...componentSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bareImports = [...componentSrc.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  const dynamicImports = [...componentSrc.matchAll(/import\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const allImports = [...importSources, ...bareImports, ...dynamicImports];
  const allowed = new Set(["react", "./WorkloadValueFlow", "./MultiscaleTopologyView", "./OpportunityFieldView", "./AcceptanceProofView", "./VerticalBridgeStrip"]);
  for (const src of allImports) assert.ok(allowed.has(src), "PS7: unexpected import " + src);
  assert.equal(/node:/.test(componentSrc), false, "PS7: no node: reference");
  assert.equal(/require\s*\(/.test(componentSrc), false, "PS7: no require");
  console.log("PS7 PASS: ComputeProductStudio.tsx is \"use client\" with zero node:* imports (" + allImports.length + " imports: " + allImports.join(", ") + ")");

  // PS8
  for (const tab of STUDIO_TABS) {
    const text = visibleText(tabHtml[tab]);
    assert.ok(text.includes(CORE_METRIC_LABEL), "PS8: core metric label " + tab);
    assert.ok(text.includes(CUSTOMER_SAVINGS_PILL), "PS8: savings pill " + tab);
    assert.ok(text.includes("CPU_LIVE"), "PS8: CPU_LIVE " + tab);
    assert.ok(text.includes("SIMULATION_ONLY"), "PS8: SIMULATION_ONLY " + tab);
    assert.ok(text.includes(EXPECTED_HONESTY_FOOTER), "PS8: footer " + tab);
    assert.ok(text.includes("Virtual Silicon Evidence (SIMULATION_ONLY)"), "PS8: toggle label " + tab);
    assert.equal(/Blackwell|achieved savings|savings achieved/i.test(text), false, "PS8: no fabricated claims " + tab);
  }
  assert.ok(visibleText(tabHtml.proof).includes("Acquisition gate LOCKED (0 of 5)"), "PS8: acquisition gate locked");
  console.log("PS8 PASS: honesty boundaries intact (CPU_LIVE, SIMULATION_ONLY, core metric label, unmeasured-until-customer-run pill, verbatim honesty footer)");

  // PS9
  const tabHashes: Record<string, string> = {};
  for (const tab of STUDIO_TABS) {
    tabHashes[tab + ":default"] = sha256(tabHtml[tab]);
    tabHashes[tab + ":vs-off"] = sha256(offHtml[tab]);
  }
  const manifestInput = {
    contract: "aethel.product-studio.compute-product-studio-shell/1",
    tabHashes,
    failClosedHashes: {
      loading: sha256(loadingHtml),
      error: sha256(errorHtml),
      nullPayload: sha256(nullHtml),
      invalidPayload: sha256(invalidPayloadHtml),
    },
    validation: { valid: ps1, invalid: invalidResults },
    footerCounts,
  };
  const computeProductStudioManifestSha256 = sha256(canonicalJson(manifestInput));
  for (const tab of STUDIO_TABS) {
    assert.equal(sha256(render({ payload, initialTab: tab })), tabHashes[tab + ":default"], "PS9: repeat render stable " + tab);
  }

  // PS10
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "PS10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "PS10: protected path " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PS10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "PS10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "PS10: modified tracked file " + p);
  console.log("PS10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M304 files)");

  console.log("PS9 PASS: deterministic computeProductStudioManifestSha256 over 4 tab SSR hashes (default + VS off), fail-closed hashes, and validation outputs");
  console.log("M304 computeProductStudioManifestSha256=" + computeProductStudioManifestSha256);
  console.log("RESULT: PS1-PS10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
