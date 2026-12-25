/**
 * M323 verification suite (CS1-CS10): Premium 12-Class CPU_LIVE Calibration & Evidence Studio Panel.
 * PR 16 of 20 in the M308-M327 sequential additive rollout (Pass 4: End-to-End Premium Product UI/UX Loop).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CalibrationEvidenceStudioPanel, {
  CALIBRATION_STUDIO_HEADLINE,
  CALIBRATION_STUDIO_HONESTY_FOOTER,
  CalibrationEvidenceStudioPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  deriveCalibrationStudioState,
  type CalibrationClassEvidence,
  type CalibrationEvidenceStudioProps,
} from "../src/components/product-studio/CalibrationEvidenceStudioPanel";
import {
  buildM311CpuLiveBatch2Manifest,
  resolveM310Source,
} from "../src/lib/multiscale-chip/cpu-live-workload-classes-batch2";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/product-studio/CalibrationEvidenceStudioPanel.tsx";
const CHECK = "scripts/check-m323-calibration-evidence-studio-panel.ts";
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

const HEX64 = /^[0-9a-f]{64}$/;

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: CalibrationEvidenceStudioProps): string {
  return renderToStaticMarkup(createElement(CalibrationEvidenceStudioPanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function gitLines(args: string): string[] {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function countRows(html: string): number {
  return (html.match(/data-m323-class-row="/g) ?? []).length;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};

  // CS1: "use client" and react-only imports
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  const lines = src.split("\n");
  assert.equal(lines[0], '"use client";', "CS1: line 1 is the use client directive");
  const importLines = lines.filter((l) => /^\s*import\b/.test(l) || /\brequire\(/.test(l) || /\bimport\(/.test(l));
  assert.equal(importLines.length, 1, "CS1: exactly one import statement");
  assert.match(importLines[0], /from "react";$/, "CS1: the only import is from react");
  assert.equal(/node:/.test(src), false, "CS1: zero node:* imports");
  assert.equal(new RegExp('from "\\.\\.?/').test(src), false, "CS1: zero relative (server/lib) imports");
  assert.equal(CalibrationEvidenceStudioPanel, NamedPanel, "CS1: default and named export agree");
  manifestParts.cs1 = { directive: lines[0], imports: importLines };
  console.log("CS1 PASS: \"use client\" on line 1; exactly 1 import statement (react only); zero node:* or server/lib imports");

  // Live M311 data
  const m311 = await buildM311CpuLiveBatch2Manifest();
  const m310 = await resolveM310Source();
  const parityById = new Map<string, boolean>();
  for (const r of m310.records) parityById.set(r.classId, r.exactOutputParity === true);
  for (const c of m311.classes) parityById.set(c.classId, c.exactOutputParity === true);
  const sampleById = new Map(m311.calibration.samples.map((s) => [s.classId, s]));
  const classes: CalibrationClassEvidence[] = m311.allTwelveClassIds.map((id, i) => {
    const s = sampleById.get(id);
    const parity = parityById.get(id);
    return {
      classNumber: s ? s.classNumber : i + 1,
      classId: id,
      source: s ? s.source : undefined,
      substrate: "CPU_LIVE",
      synthetic: false,
      exactOutputParity: parity,
      measuredReductionPct: s ? s.measuredReductionPct : undefined,
    };
  });
  const liveProps: CalibrationEvidenceStudioProps = {
    realCpuLiveClassCount: m311.combined12ClassGuard.realCpuLiveClassCount,
    minRequiredCpuLiveClasses: m311.combined12ClassGuard.minRequiredCpuLiveClasses,
    looCvCriteriaPassed: m311.calibration.looCvCriteriaPassed,
    cpuLiveGatePassed: m311.allClassesCpuLive && m311.allClassesExactParity,
    holdoutCriteriaPassed: m311.calibration.holdoutCriteriaPassed,
    syntheticStressBenchProfileCount: m311.combined12ClassGuard.syntheticStressBenchProfileCount,
    requestCountSyntheticAsCpuLive: false,
    looCvMaxFoldResidualPct: m311.calibration.looCv.maxFoldResidualPct,
    looCvFoldResidualBoundPct: m311.calibration.thresholds.maxLooFoldResidualPct,
    largestFoldResidualClassId: m311.calibration.looCv.largestFoldResidualClassId,
    holdoutRmsePct: m311.calibration.holdout.rmsePct,
    classes,
  };

  // CS2: live M311 feeds the derivation honestly
  const live = deriveCalibrationStudioState(liveProps);
  assert.equal(m311.allTwelveClassIds.length, 12, "CS2: 12 class ids");
  assert.equal(new Set(m311.allTwelveClassIds).size, 12, "CS2: distinct class ids");
  assert.equal(live.available, true);
  assert.equal(live.realCpuLiveClassCount, 12, "CS2: 12 real classes");
  assert.equal(live.coverageLabel, "12 / 12", "CS2: coverage 12 / 12");
  assert.equal(live.deficitClassesNeeded, 0, "CS2: deficit 0");
  assert.equal(m311.calibration.looCvCriteriaPassed, false, "CS2: live LOO-CV honestly not passed");
  assert.equal(live.status, "BLOCKED_LOO_CV_OUTLIER", "CS2: blocked by LOO-CV outlier");
  assert.equal(live.guardStatus, "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED", "CS2: guard status verbatim");
  assert.equal(live.guardStatus, m311.combined12ClassGuard.validationStatus, "CS2: agrees with live M311 guard");
  assert.equal(live.promotionAllowed, false, "CS2: promotion not allowed");
  assert.equal(live.syntheticClassesCounted, 0, "CS2: synthetic contributes 0");
  assert.equal(live.holdoutCriteriaPassed, true, "CS2: holdout passes independently");
  assert.equal(live.classes.length, 12, "CS2: 12 class evidence rows");
  assert.equal(live.customerSavingsStatus, "UNMEASURED_UNTIL_CUSTOMER_RUN");
  assert.equal(live.claimedAchievedSavings, false);
  const liveHtml = render(liveProps);
  const liveText = visibleText(liveHtml);
  assert.ok(liveHtml.includes('data-m323-status="BLOCKED_LOO_CV_OUTLIER"'), "CS2: rendered blocked status");
  assert.ok(liveText.includes("12 / 12"), "CS2: rendered 12 / 12");
  assert.ok(liveText.includes("LOO_CV_CRITERIA_NOT_PASSED_BLOCKED"), "CS2: blocked gate shown verbatim");
  assert.ok(liveText.includes(CALIBRATION_STUDIO_HEADLINE), "CS2: headline rendered");
  assert.ok(liveText.includes("Real CPU_LIVE Classes") && liveText.includes("LOO-CV Promotion Gate") && liveText.includes("Holdout Generalization"), "CS2: three tiles");
  assert.equal(liveText.includes("PROMOTION_THRESHOLD_MET"), false, "CS2: no threshold-met claim");
  manifestParts.cs2 = {
    status: live.status,
    guardStatus: live.guardStatus,
    coverage: live.coverageLabel,
    deficit: live.deficitClassesNeeded,
    promotionAllowed: live.promotionAllowed,
    syntheticClassesCounted: live.syntheticClassesCounted,
    holdoutCriteriaPassed: live.holdoutCriteriaPassed,
    largestFoldResidualClassId: live.largestFoldResidualClassId,
    classIds: live.classes.map((c) => c.classId),
  };
  console.log(
    "CS2 PASS: live M311 -> " + live.coverageLabel + " real CPU_LIVE classes (deficit " + live.deficitClassesNeeded + "), status " +
      live.status + " / " + live.guardStatus + ", promotionAllowed=false, syntheticClassesCounted=0, holdoutCriteriaPassed=true",
  );

  // CS3: fail-closed checks
  const base = { ...liveProps, looCvCriteriaPassed: true, cpuLiveGatePassed: true };
  const met = deriveCalibrationStudioState(base);
  assert.equal(met.status, "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW", "CS3: explicit true + true meets threshold");
  assert.equal(met.promotionAllowed, true);
  assert.equal(met.customerValidationClaimed, false);
  assert.equal(met.claimedAchievedSavings, false);
  assert.equal(met.independentReviewRequired, true);
  const nonBooleans: unknown[] = [undefined, null, "true", 1, 0, "false", {}, []];
  let failClosedCases = 0;
  for (const v of nonBooleans) {
    const a = deriveCalibrationStudioState({ ...base, looCvCriteriaPassed: v });
    assert.equal(a.promotionAllowed, false, "CS3: looCvCriteriaPassed=" + String(v) + " never passes");
    assert.notEqual(a.status, "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW");
    const b = deriveCalibrationStudioState({ ...base, cpuLiveGatePassed: v });
    assert.equal(b.promotionAllowed, false, "CS3: cpuLiveGatePassed=" + String(v) + " never passes");
    assert.notEqual(b.status, "THRESHOLD_MET_PENDING_INDEPENDENT_REVIEW");
    const c = deriveCalibrationStudioState({ ...base, looCvCriteriaPassed: v, cpuLiveGatePassed: v });
    assert.equal(c.promotionAllowed, false);
    failClosedCases += 3;
  }
  const omittedBoth = deriveCalibrationStudioState({ realCpuLiveClassCount: 12 });
  assert.equal(omittedBoth.promotionAllowed, false, "CS3: omitted booleans fail closed");
  assert.equal(omittedBoth.looCvStatus, "MISSING");
  const looFalse = deriveCalibrationStudioState({ ...base, looCvCriteriaPassed: false });
  assert.equal(looFalse.status, "BLOCKED_LOO_CV_OUTLIER");
  const gateFalse = deriveCalibrationStudioState({ ...base, cpuLiveGatePassed: false });
  assert.equal(gateFalse.status, "BLOCKED_CPU_LIVE_GATE");
  assert.equal(gateFalse.promotionAllowed, false);
  for (const n of [0, 4, 8, 11]) {
    const small = deriveCalibrationStudioState({ ...base, realCpuLiveClassCount: n });
    assert.equal(small.status, "BLOCKED_SMALL_SAMPLE", "CS3: small sample " + n);
    assert.equal(small.promotionAllowed, false);
    assert.equal(small.deficitClassesNeeded, 12 - n);
  }
  // Synthetic profiles never inflate the real count.
  const synthOnly = deriveCalibrationStudioState({
    realCpuLiveClassCount: 0,
    syntheticStressBenchProfileCount: 16,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
    cpuLiveGatePassed: true,
  });
  assert.equal(synthOnly.realCpuLiveClassCount, 0);
  assert.equal(synthOnly.status, "BLOCKED_SMALL_SAMPLE");
  assert.equal(synthOnly.syntheticClassesCounted, 0);
  const synthInflate = deriveCalibrationStudioState({ ...base, realCpuLiveClassCount: 4, syntheticStressBenchProfileCount: 16, requestCountSyntheticAsCpuLive: true });
  assert.equal(synthInflate.realCpuLiveClassCount, 4, "CS3: synthetic never added");
  assert.equal(synthInflate.promotionAllowed, false);
  const synthRequestedAtTwelve = deriveCalibrationStudioState({ ...base, syntheticStressBenchProfileCount: 16, requestCountSyntheticAsCpuLive: true });
  assert.equal(synthRequestedAtTwelve.promotionAllowed, false, "CS3: synthetic counting request rejected");
  assert.equal(synthRequestedAtTwelve.status, "BLOCKED_SYNTHETIC_INFLATION");
  const derivedFromClasses = deriveCalibrationStudioState({
    classes: [
      ...classes.slice(0, 4),
      { classNumber: 90, classId: "synthetic_stress_a", substrate: "SIMULATION_ONLY", synthetic: true },
      { classNumber: 91, classId: "synthetic_stress_b", synthetic: true },
      classes[0],
    ],
    syntheticStressBenchProfileCount: 16,
    looCvCriteriaPassed: true,
    cpuLiveGatePassed: true,
  });
  assert.equal(derivedFromClasses.realCpuLiveClassCount, 4, "CS3: derived count excludes synthetic and duplicates");
  assert.equal(derivedFromClasses.status, "BLOCKED_SMALL_SAMPLE");
  const invalidCount = deriveCalibrationStudioState({ ...base, realCpuLiveClassCount: "12" });
  assert.equal(invalidCount.available, false, "CS3: non-integer count unavailable");
  assert.equal(invalidCount.promotionAllowed, false);
  assert.equal(deriveCalibrationStudioState(null).available, false);
  assert.equal(deriveCalibrationStudioState({}).available, false);
  const metHtml = visibleText(render(base));
  assert.ok(metHtml.includes("PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW"), "CS3: threshold met label");
  assert.ok(metHtml.includes("not customer validation"), "CS3: threshold met is not customer validation");
  manifestParts.cs3 = { failClosedCases, met: met.status, omittedBoth: omittedBoth.status, synthOnly: synthOnly.status, derived: derivedFromClasses.realCpuLiveClassCount };
  console.log("CS3 PASS: " + failClosedCases + " omitted/non-boolean looCvCriteriaPassed / cpuLiveGatePassed cases never pass; small samples blocked; synthetic profiles never inflate realCpuLiveClassCount; threshold met still not customer validation");

  // CS4: SSR collapsed, expanded, error
  const collapsedHtml = render(liveProps);
  assert.ok(collapsedHtml.includes('aria-expanded="false"'), "CS4: collapsed by default");
  assert.equal(collapsedHtml.includes('aria-expanded="true"'), false);
  assert.equal(countRows(collapsedHtml), 0, "CS4: zero class detail rows when collapsed");
  assert.ok(visibleText(collapsedHtml).includes("Inspect 12 CPU_LIVE classes"), "CS4: disclosure label");
  const expandedHtml = render({ ...liveProps, defaultExpanded: true });
  assert.ok(expandedHtml.includes('aria-expanded="true"'), "CS4: expanded");
  assert.equal(countRows(expandedHtml), 12, "CS4: 12 class rows when expanded");
  for (const id of m311.allTwelveClassIds) assert.ok(expandedHtml.includes('data-m323-class-row="' + id + '"'), "CS4: class row " + id);
  assert.ok(visibleText(expandedHtml).includes("Exact output parity"), "CS4: parity badges rendered");
  const errorHtml = render({ ...liveProps, error: "Calibration service did not respond" });
  assert.ok(errorHtml.includes('data-m323-state="unavailable"'), "CS4: error state");
  const invalidHtml = render({ ...liveProps, realCpuLiveClassCount: Number.NaN });
  assert.ok(invalidHtml.includes('data-m323-state="unavailable"'), "CS4: invalid payload state");
  manifestParts.cs4 = { collapsed: sha256(collapsedHtml), expanded: sha256(expandedHtml), error: sha256(errorHtml), invalid: sha256(invalidHtml) };
  console.log("CS4 PASS: SSR collapsed (aria-expanded=\"false\", 0 class rows), expanded (defaultExpanded=true, all 12 class IDs), error and invalid-payload states render");

  // CS5: error state has zero numbers and zero passing verdicts
  const errorCases = [errorHtml, invalidHtml, render({ error: "x" }), render({}), render({ ...liveProps, error: "code 503 at 12:00" })];
  for (const html of errorCases) {
    const text = visibleText(html);
    assert.ok(text.includes(UNAVAILABLE_TITLE), "CS5: unavailable banner");
    assert.equal(/\d/.test(text), false, "CS5: zero digits in visible error text: " + text);
    assert.equal(/\d/.test(html.replace(/class="[^"]*"/g, "").replace(/data-m323-[a-z-]*/g, "").replace(/aria-labelledby="[^"]*"/g, "")), false, "CS5: zero digits in error markup outside styling classes");
    for (const verdict of ["PASS", "Passed", "Exact output parity", "PROMOTION_THRESHOLD_MET", "LOO_CV_CRITERIA_PASSED", "Holdout within bound", "12 / 12", "Verified"]) {
      assert.equal(text.includes(verdict), false, "CS5: no passing verdict " + verdict);
    }
    assert.equal(html.includes("data-m323-tile"), false, "CS5: no metric tiles");
    assert.equal(countRows(html), 0, "CS5: no class rows");
  }
  manifestParts.cs5 = errorCases.map((h) => sha256(h));
  console.log("CS5 PASS: error/unavailable states render a calm banner with zero digits and zero passing verdicts (" + errorCases.length + " cases)");

  // CS6: honesty footer toggle
  assert.equal(CALIBRATION_STUDIO_HONESTY_FOOTER, EXPECTED_HONESTY_FOOTER, "CS6: verbatim footer constant");
  const footerDefault = render(liveProps);
  const footerTrue = render({ ...liveProps, showHonestyFooter: true });
  const footerFalse = render({ ...liveProps, showHonestyFooter: false });
  assert.ok(visibleText(footerDefault).includes(EXPECTED_HONESTY_FOOTER), "CS6: default shows footer");
  assert.ok(visibleText(footerTrue).includes(EXPECTED_HONESTY_FOOTER), "CS6: true shows footer");
  assert.equal(footerDefault, footerTrue, "CS6: default equals true");
  assert.equal(visibleText(footerFalse).includes("Physical board remains"), false, "CS6: false omits footer");
  assert.equal(footerFalse.includes("data-m323-honesty-footer"), false);
  assert.ok(visibleText(footerFalse).includes("12 / 12"), "CS6: content preserved without footer");
  manifestParts.cs6 = { withFooter: sha256(footerTrue), withoutFooter: sha256(footerFalse) };
  console.log("CS6 PASS: showHonestyFooter default/true renders the verbatim honesty footer; false omits it cleanly for shell composition");

  // CS7: customer-run separation, no savings or GPU claims
  for (const html of [collapsedHtml, expandedHtml]) {
    const text = visibleText(html);
    assert.ok(text.includes("Unmeasured until customer run"), "CS7: unmeasured badge");
    assert.ok(html.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "CS7: unmeasured code");
    assert.ok(text.includes("SIMULATION_ONLY"), "CS7: SIMULATION_ONLY separation visible");
    assert.ok(text.includes("contribute 0 classes"), "CS7: synthetic contributes 0");
    for (const claim of [/achieved savings/i, /savings achieved/i, /Blackwell/i, /customer validated/i, /GPU speedup/i, /runs on GPU/i]) {
      assert.equal(claim.test(text), false, "CS7: forbidden claim " + String(claim));
    }
  }
  manifestParts.cs7 = true;
  console.log("CS7 PASS: \"Unmeasured until customer run\" / UNMEASURED_UNTIL_CUSTOMER_RUN and SIMULATION_ONLY separation visible; zero achieved-savings or GPU/Blackwell claims");

  // CS8: honesty boundaries
  const footerText = visibleText(footerTrue);
  for (const phrase of [
    "CPU is the sole live customer execution substrate",
    "GPU/TPU NOT_AVAILABLE",
    "Virtual Silicon SIMULATION_ONLY",
    "4D-SCP STUB_ONLY",
    "Physical chip NOT_ESTABLISHED",
    "Acquisition gate LOCKED (0 of 5)",
    'Physical board remains "needs real board"',
  ]) {
    assert.ok(footerText.includes(phrase), "CS8: " + phrase);
  }
  assert.equal(m311.honesty.liveExecutionSubstrate, "CPU_LIVE");
  assert.equal(m311.honesty.virtualSiliconStatus, "SIMULATION_ONLY");
  assert.equal(m311.honesty.physicalBoardStatus, "needs real board");
  manifestParts.cs8 = { substrate: m311.honesty.liveExecutionSubstrate, vs: m311.honesty.virtualSiliconStatus, board: m311.honesty.physicalBoardStatus };
  console.log("CS8 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, Virtual Silicon SIMULATION_ONLY, physical board \"needs real board\")");

  // CS9: banned terms, escape types, protected paths, file scope
  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "CS9: pattern " + pat.label + " in " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "CS9: protected path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "CS9: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "CS9: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "CS9: expected new file missing " + f);
  }
  manifestParts.cs9 = { files: NEW_FILES };
  console.log(
    "CS9 PASS: zero banned terms, zero escape-types, zero protected paths, zero deletions; scope " +
      (regressionMode ? "allowlist skipped (AETHEL_MILESTONE_REGRESSION=1)" : "exactly the 2 new M323 files") +
      "; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"),
  );

  // CS10: determinism
  const secondLive = deriveCalibrationStudioState(liveProps);
  assert.equal(canonicalJson(secondLive), canonicalJson(live), "CS10: derivation deterministic");
  assert.equal(render(liveProps), collapsedHtml, "CS10: SSR deterministic");
  assert.equal(render({ ...liveProps, defaultExpanded: true }), expandedHtml, "CS10: expanded SSR deterministic");
  const m323CalibrationStudioUiManifestSha256 = sha256(canonicalJson(manifestParts));
  assert.match(m323CalibrationStudioUiManifestSha256, HEX64);
  console.log("CS10 PASS: repeated derivation and SSR renders byte-identical");
  console.log("m323CalibrationStudioUiManifestSha256: " + m323CalibrationStudioUiManifestSha256);
  console.log("RESULT: CS1-CS10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
