/**
 * M301 verification suite (OV1-OV10): Latent Opportunity Field (Phi) Visualizer.
 * PR 14 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import OpportunityFieldView, {
  CUSTOMER_SAVINGS_PILL,
  HEADROOM_HIDDEN_LABEL,
  OPPORTUNITY_AXES,
  OPPORTUNITY_AXIS_LABELS,
  OPPORTUNITY_FIELD_TITLE,
  OPPORTUNITY_FIELD_VIEW_HONESTY_FOOTER,
  OpportunityFieldView as NamedOpportunityFieldView,
  SEGMENT_SUM_TOLERANCE,
  ZERO_CAPTURE_LABEL,
  computeOpportunityBarSegments,
  summarizeOpportunityField,
  type OpportunityAxis,
  type OpportunityAxisBarInput,
  type OpportunityBarSegments,
  type OpportunityFieldViewProps,
} from "../src/components/product-studio/OpportunityFieldView";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "../src/lib/multiscale-chip/latent-opportunity-field";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/OpportunityFieldView.tsx";
const CHECK = "scripts/check-m301-opportunity-field-view.ts";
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

function render(props: OpportunityFieldViewProps): string {
  return renderToStaticMarkup(createElement(OpportunityFieldView, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
}

interface ClassBars {
  readonly classId: string;
  readonly dominantTargetAxis: OpportunityAxis;
  readonly axes: readonly OpportunityAxisBarInput[];
}

function run(): void {
  const snapshot = buildLatentOpportunityFieldSnapshot();
  const seal = verifyOpportunityFieldSeal(snapshot);
  assert.equal(seal.valid, true, "OV1: M290 seal valid");

  const classes: ClassBars[] = snapshot.workloadFields.map((w) => ({
    classId: w.classId,
    dominantTargetAxis: w.dominantTargetAxis,
    axes: w.axes.map((a) => ({
      axis: a.axis,
      label: OPPORTUNITY_AXIS_LABELS[a.axis],
      baselineCost: a.baselineCost,
      phiVerified: a.phiVerified,
      phiEstimated: a.phiEstimated,
      phiResidual: a.phiResidual,
      cFloor: a.cFloor,
      captureRatio: a.captureRatio ?? 0,
    })),
  }));

  // OV1: live M290 data feeds the segment helper across 4 classes x 4 axes
  assert.equal(classes.length, 4, "OV1: 4 workload classes");
  const onSegments: { classId: string; segments: OpportunityBarSegments }[] = [];
  for (const c of classes) {
    assert.equal(c.axes.length, 4, "OV1: 4 axes for " + c.classId);
    assert.deepEqual(c.axes.map((a) => a.axis), [...OPPORTUNITY_AXES], "OV1: canonical axis order " + c.classId);
    for (const axis of c.axes) {
      const seg = computeOpportunityBarSegments(axis, true);
      assert.equal(seg.axis, axis.axis);
      assert.equal(seg.baselineCost, axis.baselineCost, "OV1: baseline preserved");
      assert.equal(seg.phiVerified, axis.phiVerified, "OV1: phiVerified preserved");
      assert.equal(seg.phiResidual, axis.phiResidual, "OV1: phiResidual preserved");
      assert.equal(seg.cFloor, axis.cFloor, "OV1: cFloor preserved");
      assert.equal(seg.includeVirtualSilicon, true);
      onSegments.push({ classId: c.classId, segments: seg });
    }
  }
  assert.equal(onSegments.length, 16, "OV1: 16 axis bars");
  const globalSummary = summarizeOpportunityField(classes.flatMap((c) => [...c.axes]), true);
  const axisVerifiedSum = snapshot.workloadFields.reduce((acc, w) => acc + w.axes.reduce((a, x) => a + x.phiVerified, 0), 0);
  const axisResidualSum = snapshot.workloadFields.reduce((acc, w) => acc + w.axes.reduce((a, x) => a + x.phiResidual, 0), 0);
  assert.ok(Math.abs(globalSummary.phiVerified - axisVerifiedSum) <= 1e-6, "OV1: verified total matches M290 axis sum");
  assert.ok(Math.abs(globalSummary.phiResidual - axisResidualSum) <= 1e-6, "OV1: residual total matches M290 axis sum");
  console.log(
    "OV1 PASS: live M290 data feeds computeOpportunityBarSegments across 4 classes x 4 axes (16 axis bars); verified " +
      globalSummary.phiVerified +
      ", residual " +
      globalSummary.phiResidual.toFixed(4),
  );

  // OV2: widths sum to 100% within 1e-6, inside [0, 100], floorPct > 0
  let maxSumDeviation = 0;
  for (const { classId, segments: s } of onSegments) {
    for (const pct of [s.verifiedPct, s.residualPct, s.floorPct]) {
      assert.ok(pct >= 0 && pct <= 100, "OV2: pct in [0,100] " + classId + "/" + s.axis);
    }
    const sum = s.verifiedPct + s.residualPct + s.floorPct;
    const dev = Math.abs(sum - 100);
    maxSumDeviation = Math.max(maxSumDeviation, dev);
    assert.ok(dev <= SEGMENT_SUM_TOLERANCE, "OV2: sum 100 " + classId + "/" + s.axis + " = " + sum);
    assert.ok(s.floorPct > 0, "OV2: floorPct > 0 " + classId + "/" + s.axis);
    assert.ok(Math.abs(s.conservationResidual) <= 1e-6, "OV2: baseline = verified + residual + floor");
    assert.equal(s.sumsToFullBaseline, true);
  }
  console.log("OV2 PASS: segment widths sum to 100% on all 16 bars (max deviation " + maxSumDeviation.toExponential(2) + "), all within [0, 100], floorPct > 0 everywhere");

  // OV3: Virtual Silicon off hides residual, keeps verified
  const offSegments: { classId: string; segments: OpportunityBarSegments }[] = [];
  for (const c of classes) {
    for (const axis of c.axes) {
      const on = computeOpportunityBarSegments(axis, true);
      const off = computeOpportunityBarSegments(axis, false);
      assert.equal(off.residualPct, 0, "OV3: residualPct 0 when VS off");
      assert.equal(off.unverifiedHeadroomHidden, true, "OV3: unverifiedHeadroomHidden");
      assert.equal(off.verifiedPct, on.verifiedPct, "OV3: verifiedPct intact");
      assert.ok(Math.abs(off.remainingPct - (100 - off.verifiedPct)) <= SEGMENT_SUM_TOLERANCE, "OV3: remainingPct = 100 - verifiedPct");
      assert.ok(off.floorPct > 0, "OV3: floor still shown");
      offSegments.push({ classId: c.classId, segments: off });
    }
  }
  const defaultOff = computeOpportunityBarSegments(classes[0].axes[0]);
  assert.equal(defaultOff.includeVirtualSilicon, true, "OV3: Virtual Silicon included by default");
  console.log("OV3 PASS: includeVirtualSilicon=false sets residualPct=0 and hides SIMULATION_ONLY residual on all 16 bars while CPU_LIVE verifiedPct stays intact");

  // OV4: honest zero capture on the 7 M290 class/axis pairs
  const zeroPairs: string[] = [];
  for (const { classId, segments: s } of onSegments) {
    if (s.captureRatio === 0) {
      zeroPairs.push(classId + "/" + s.axis);
      assert.equal(s.phiVerified, 0, "OV4: zero verified");
      assert.equal(s.verifiedPct, 0, "OV4: verifiedPct 0");
      assert.equal(s.zeroCapturedOnCpuLive, true);
      assert.equal(s.captureLabel, ZERO_CAPTURE_LABEL, "OV4: honest label");
    } else {
      assert.ok(s.verifiedPct > 0, "OV4: positive capture shows verified width");
      assert.equal(s.zeroCapturedOnCpuLive, false);
    }
  }
  assert.equal(zeroPairs.length, 7, "OV4: 7 zero-capture pairs, got " + zeroPairs.join(","));
  const expectedZero = Object.entries(snapshot.globalFieldSummary.zeroVerifiedAxesByClass)
    .flatMap(([cls, axes]) => axes.map((a) => cls + "/" + a))
    .sort();
  assert.deepEqual([...zeroPairs].sort(), expectedZero, "OV4: zero pairs match M290");
  console.log("OV4 PASS: 7 class/axis pairs with captureRatio=0 render verifiedPct=0 and \"" + ZERO_CAPTURE_LABEL + "\" with zero inflation (" + zeroPairs.join(", ") + ")");

  // OV5: SSR renders
  const primary = classes[0];
  const baseProps: OpportunityFieldViewProps = {
    workloadLabel: "Matrix Compute",
    axes: primary.axes,
    dominantTargetAxis: primary.dominantTargetAxis,
  };
  const defaultHtml = render(baseProps);
  const offHtml = render({ ...baseProps, includeVirtualSilicon: false });
  const emptyHtml = render({ ...baseProps, axes: [] });
  const errorHtml = render({ ...baseProps, errorMessage: "Benchmark reference could not be verified." });
  const noFooterHtml = render({ ...baseProps, showHonestyFooter: false });
  for (const [label, html] of [["default", defaultHtml], ["vs-off", offHtml], ["empty", emptyHtml], ["error", errorHtml]] as const) {
    assert.ok(html.length > 200 && html.startsWith("<section"), "OV5: SSR " + label);
  }
  assert.equal(OpportunityFieldView, NamedOpportunityFieldView, "OV5: default and named export identical");
  assert.ok(defaultHtml.includes('data-m301-state="ready"'));
  assert.ok(offHtml.includes('data-m301-virtual-silicon="hidden"'));
  assert.ok(emptyHtml.includes('data-m301-state="empty"'));
  assert.ok(errorHtml.includes('data-m301-state="error"'));
  assert.ok(defaultHtml.includes(OPPORTUNITY_FIELD_TITLE), "OV5: title");
  assert.equal((defaultHtml.match(/data-m301-axis-bar=/g) ?? []).length, 4, "OV5: 4 axis bars");
  assert.equal((defaultHtml.match(/role="img"/g) ?? []).length, 4, "OV5: accessible bars");
  assert.ok(defaultHtml.includes("data-m301-dominant-axis-pill"), "OV5: dominant pill shown");
  assert.ok(defaultHtml.includes("Dominant next target: " + OPPORTUNITY_AXIS_LABELS[primary.dominantTargetAxis]), "OV5: dominant axis label");
  assert.equal(offHtml.includes("data-m301-dominant-axis-pill"), false, "OV5: dominant pill hidden when VS off");
  assert.ok(defaultHtml.includes("<details") && !/<details[^>]*\sopen/.test(defaultHtml), "OV5: methodology collapsed by default");
  for (const c of classes) {
    const html = render({ workloadLabel: c.classId, axes: c.axes, dominantTargetAxis: c.dominantTargetAxis });
    assert.equal((html.match(/data-m301-axis-bar=/g) ?? []).length, 4, "OV5: render " + c.classId);
  }
  console.log("OV5 PASS: SSR renderToStaticMarkup succeeds for default, includeVirtualSilicon=false, empty, and error states; 4 accessible axis bars; methodology note collapsed");

  // OV6: fail closed, zero numeric metrics
  for (const [label, html] of [["error", errorHtml], ["empty", emptyHtml]] as const) {
    assert.ok(html.includes("data-m301-banner="), "OV6: banner " + label);
    assert.equal(html.includes("data-m301-metric="), false, "OV6: no metric nodes " + label);
    assert.equal(html.includes("data-m301-executive-strip"), false, "OV6: no executive strip " + label);
    assert.equal(html.includes("data-m301-axis-bar="), false, "OV6: no axis bars " + label);
    assert.equal(html.includes("data-m301-dominant-axis-pill"), false, "OV6: no dominant pill " + label);
    const text = visibleText(html).replace(EXPECTED_HONESTY_FOOTER, "");
    assert.equal(/\d/.test(text), false, "OV6: zero numeric values in " + label + " state: " + text);
  }
  assert.ok(errorHtml.includes("Benchmark reference could not be verified."), "OV6: error message shown");
  assert.ok(errorHtml.includes('role="alert"'), "OV6: alert role");
  const invalidHtml = render({
    ...baseProps,
    axes: [{ ...primary.axes[0], baselineCost: Number.NaN }],
  });
  assert.ok(invalidHtml.includes('data-m301-state="error"'), "OV6: invalid axis fails closed");
  assert.equal(/\d/.test(visibleText(invalidHtml).replace(EXPECTED_HONESTY_FOOTER, "")), false, "OV6: invalid axis shows no numbers");
  console.log("OV6 PASS: error, empty, and invalid-axis states render a calm banner with zero numeric metric values");

  // OV7: browser-safe imports
  const componentSrc = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(/^"use client";/.test(componentSrc), "OV7: use client directive");
  const importSources = [...componentSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bareImports = [...componentSrc.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  const dynamicImports = [...componentSrc.matchAll(/import\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const allImports = [...importSources, ...bareImports, ...dynamicImports];
  assert.ok(allImports.length >= 1, "OV7: has imports");
  for (const src of allImports) assert.equal(src, "react", "OV7: non-react import " + src);
  assert.equal(/node:/.test(componentSrc), false, "OV7: no node: reference");
  assert.equal(/require\s*\(/.test(componentSrc), false, "OV7: no require");
  console.log("OV7 PASS: OpportunityFieldView.tsx is \"use client\" and imports only react (" + allImports.length + " import statements, zero node:* imports)");

  // OV8: honesty boundaries
  const defaultText = visibleText(defaultHtml);
  const offText = visibleText(offHtml);
  for (const phrase of [
    "CPU_LIVE",
    "SIMULATION_ONLY",
    "UNVERIFIED_LATENT_HEADROOM",
    "Unverified Latent Headroom",
    "CPU_LIVE Verified",
    CUSTOMER_SAVINGS_PILL,
    "Irreducible Floor",
    EXPECTED_HONESTY_FOOTER,
  ]) {
    assert.ok(defaultText.includes(phrase), "OV8: default contains " + phrase);
  }
  assert.equal(OPPORTUNITY_FIELD_VIEW_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "OV8: verbatim footer constant");
  assert.ok(defaultHtml.includes("data-m301-honesty-footer"), "OV8: footer rendered");
  assert.ok(offText.includes(EXPECTED_HONESTY_FOOTER), "OV8: footer rendered with VS off");
  assert.equal(noFooterHtml.includes("data-m301-honesty-footer"), false, "OV8: footer suppressed only when showHonestyFooter=false");
  assert.equal((defaultHtml.match(/data-m301-segment="residual"/g) ?? []).length > 0, true, "OV8: residual segments shown by default");
  assert.equal(offHtml.includes('data-m301-segment="residual"'), false, "OV8: residual segments hidden when VS off");
  assert.ok(offHtml.includes('data-m301-headroom-value="hidden"'), "OV8: headroom marked hidden");
  assert.ok(offText.includes(HEADROOM_HIDDEN_LABEL), "OV8: Hidden label");
  assert.equal((defaultHtml.match(/data-m301-metric=/g) ?? []).length, 3, "OV8: 3-number executive summary");
  const zeroCaptureRendered = (defaultHtml.match(/data-m301-capture-label[^>]*>0% captured on CPU_LIVE/g) ?? []).length;
  const primaryZero = primary.axes.filter((a) => a.captureRatio === 0).length;
  assert.equal(zeroCaptureRendered, primaryZero, "OV8: zero capture shown honestly for primary workload");
  for (const c of classes) {
    const html = render({ workloadLabel: c.classId, axes: c.axes, dominantTargetAxis: c.dominantTargetAxis });
    const zeros = c.axes.filter((a) => a.captureRatio === 0).length;
    assert.equal((html.match(/data-m301-capture-label[^>]*>0% captured on CPU_LIVE/g) ?? []).length, zeros, "OV8: zero capture count " + c.classId);
  }
  assert.equal(/Blackwell|achieved savings|physical chip measured/i.test(defaultText), false, "OV8: no fabricated claims");
  console.log("OV8 PASS: honesty boundaries present (CPU_LIVE, SIMULATION_ONLY, UNVERIFIED_LATENT_HEADROOM, \"" + CUSTOMER_SAVINGS_PILL + "\", verbatim honesty footer); VS-off hides residual and shows \"" + HEADROOM_HIDDEN_LABEL + "\"");

  // OV9: deterministic manifest
  const ssrHashes: Record<string, string> = {};
  for (const c of classes) {
    ssrHashes[c.classId + ":default"] = sha256(render({ workloadLabel: c.classId, axes: c.axes, dominantTargetAxis: c.dominantTargetAxis }));
    ssrHashes[c.classId + ":vs-off"] = sha256(
      render({ workloadLabel: c.classId, axes: c.axes, dominantTargetAxis: c.dominantTargetAxis, includeVirtualSilicon: false }),
    );
  }
  ssrHashes["empty"] = sha256(emptyHtml);
  ssrHashes["error"] = sha256(errorHtml);
  const manifest = {
    contract: "aethel.product-studio.opportunity-field-view/1",
    milestone: "M301",
    m290OpportunityFieldManifestSha256: snapshot.opportunityFieldManifestSha256,
    segmentsVirtualSiliconOn: onSegments,
    segmentsVirtualSiliconOff: offSegments,
    zeroCapturePairs: zeroPairs,
    ssrHashes,
  };
  const opportunityFieldViewManifestSha256 = sha256(canonicalJson(manifest));
  assert.equal(sha256(canonicalJson(manifest)), opportunityFieldViewManifestSha256, "OV9: stable within run");
  assert.equal(sha256(render(baseProps)), sha256(defaultHtml), "OV9: SSR deterministic");
  console.log("OV9 PASS: deterministic opportunityFieldViewManifestSha256 over 32 segment outputs and " + Object.keys(ssrHashes).length + " SSR render hashes");

  // OV10: banned terms, escape types, protected paths, frozen files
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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "OV10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "OV10: protected path " + rel);
  }
  const statusOut = execSync("git status --porcelain --untracked-files=all", { cwd: ROOT, encoding: "utf8" });
  const changedPaths = statusOut
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => l.slice(3).trim())
    .filter((p) => p !== "tsconfig.tsbuildinfo");
  for (const p of changedPaths) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "OV10: frozen path " + p);
    assert.ok(NEW_FILES.includes(p), "OV10: unexpected change: " + p);
  }
  const diffNames = execSync("git diff --name-only origin/main", { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.trim().length > 0);
  for (const p of diffNames) assert.ok(NEW_FILES.includes(p), "OV10: modified tracked file " + p);
  console.log("OV10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/existing files (" + changedPaths.length + " changed paths, all new M301 files)");
  console.log("M301 opportunityFieldViewManifestSha256=" + opportunityFieldViewManifestSha256);
  console.log("RESULT: OV1-OV10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
