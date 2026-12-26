/**
 * M384 verification suite (ND384_1-ND384_10): Blackwell-Reference Calibration Panel.
 * PR 17 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import BlackwellRefCalibrationPanel, {
  BENCHMARK_CLASS_IDS,
  BlackwellRefCalibrationPanel as NamedPanel,
  CALIBRATION_HONESTY_FOOTER,
  LOADING_TITLE,
  M384_CONTRACT,
  M384_REFERENCE_VIEW_MODEL,
  UNAVAILABLE_TITLE,
  ZERO_GPU_CLAIM_NOTICE,
  residualStatusFor,
  validateBlackwellRefCalibrationViewModel,
  type BlackwellRefCalibrationPanelProps,
} from "../src/components/nonlinear-compute-dynamics/BlackwellRefCalibrationPanel";
import { runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-compute-dynamics/BlackwellRefCalibrationPanel.tsx";
const CHECK = "scripts/check-m384-blackwell-ref-calibration-panel.ts";
const NEW_FILES = [COMPONENT, CHECK];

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
  "src/app/workbench/page.tsx",
];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  return "{" + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function render(props: BlackwellRefCalibrationPanelProps): string {
  return renderToStaticMarkup(createElement(BlackwellRefCalibrationPanel, props));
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
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

type Json = Record<string, unknown>;

function cloneVm(): Json {
  return JSON.parse(JSON.stringify(M384_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, BlackwellRefCalibrationPanel, "ND384_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "ND384_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "ND384_1: react-only imports");
  assert.equal(/node:/.test(src), false, "ND384_1: no node imports");
  manifestParts.nd1 = { imports };
  console.log("ND384_1 PASS: \"use client\" directive and react-only imports");

  const base = cloneVm();
  assert.equal(validateBlackwellRefCalibrationViewModel(base).ok, true, "ND384_2: reference view model validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m384-state="ready"/, "ND384_2: ready state");
  for (const id of BENCHMARK_CLASS_IDS) {
    assert.ok(readyHtml.includes('data-m384-class-option="' + id + '"'), "ND384_2: class option " + id);
    assert.ok(readyHtml.includes('data-m384-summary-row="' + id + '"'), "ND384_2: summary row " + id);
  }
  assert.ok(readyText.includes("CPU_LIVE deterministic units"), "ND384_2: CPU_LIVE units card");
  assert.ok(readyText.includes("Nonlinear prediction · SIMULATION_ONLY"), "ND384_2: prediction badge");
  assert.ok(readyText.includes("SIMULATION_ONLY prediction"), "ND384_2: summary prediction column");
  const perClass: Record<string, string> = {};
  for (const id of BENCHMARK_CLASS_IDS) {
    const html = render({ defaultClassId: id });
    assert.ok(html.includes('data-m384-class-detail="' + id + '"'), "ND384_2: selected class " + id);
    perClass[id] = sha256(html);
  }
  manifestParts.nd2 = { readySha: sha256(readyHtml), perClass, viewModelSha: sha256(canonicalJson(base)) };
  console.log("ND384_2 PASS: ready SSR shows the four M254 classes with CPU_LIVE deterministic units beside SIMULATION_ONLY nonlinear predictions");

  // ND384_3: embedded CPU_LIVE units equal the live M254 suite
  const suite = runBlackwellReferenceSuite();
  assert.equal(suite.substrate, "CPU_LIVE", "ND384_3: M254 substrate");
  assert.equal(suite.allExactnessVerified, true, "ND384_3: M254 exactness");
  const classes = base.classes as Json[];
  const liveUnits: Record<string, unknown> = {};
  for (let i = 0; i < BENCHMARK_CLASS_IDS.length; i += 1) {
    const live = suite.classes[i];
    const c = classes[i];
    assert.equal(live.classId, BENCHMARK_CLASS_IDS[i], "ND384_3: live class order");
    assert.equal(c.baselineUnits, live.deterministicBenchmarkUnits.baselineUnits, "ND384_3: baseline units " + live.classId);
    assert.equal(c.structuredUnits, live.deterministicBenchmarkUnits.structuredUnits, "ND384_3: structured units " + live.classId);
    assert.equal(live.exactness.exactnessVerified, true, "ND384_3: exactness " + live.classId);
    assert.equal(c.blackwellReferenceDomain, live.blackwellReference.bottleneckDomain, "ND384_3: reference domain " + live.classId);
    assert.equal(live.blackwellReference.hardwareMeasurementStatus, "NOT_MEASURED_ON_GPU", "ND384_3: not measured on GPU");
    const observed = live.deterministicBenchmarkUnits.structuredUnits / live.deterministicBenchmarkUnits.baselineUnits;
    assert.ok(Math.abs(Number(c.observedCostRatio) - observed) < 1e-12, "ND384_3: observed ratio " + live.classId);
    assert.ok(Math.abs(Number(c.residual) - (Number(c.predictedCostRatio) - observed)) < 1e-12, "ND384_3: residual " + live.classId);
    assert.equal(c.residualStatus, residualStatusFor(Number(c.residual), Number(c.residualBound)), "ND384_3: residual status " + live.classId);
    liveUnits[live.classId] = { baselineUnits: c.baselineUnits, structuredUnits: c.structuredUnits, observedCostRatio: c.observedCostRatio, predictedCostRatio: c.predictedCostRatio, residual: c.residual, residualBound: c.residualBound, residualStatus: c.residualStatus };
  }
  assert.equal(suite.blackwellReferencePosture.claimedParityOrSpeedupOverBlackwell, false, "ND384_3: no Blackwell parity claim");
  manifestParts.nd3 = { suiteManifestSha256: suite.suiteManifestSha256, liveUnits };
  console.log("ND384_3 PASS: 4/4 embedded CPU_LIVE deterministic units, observed ratios and reference domains match the live M254 suite (suite " + suite.suiteManifestSha256.slice(0, 12) + "...)");

  type Case = { name: string; input: unknown; code: string };
  const cases: Case[] = [];
  const mutate = (name: string, code: string, fn: (v: Json) => void): void => {
    const v = cloneVm();
    fn(v);
    cases.push({ name, input: v, code });
  };
  const cls = (v: Json, i: number): Json => (v.classes as Json[])[i];
  cases.push({ name: "null", input: null, code: "REJECTED_MISSING_DATA" });
  cases.push({ name: "string", input: "x", code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "array", input: [], code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "empty object", input: {}, code: "REJECTED_UNKNOWN_CONTRACT" });
  mutate("contract", "REJECTED_UNKNOWN_CONTRACT", (v) => { v.contract = "other"; });
  mutate("section", "REJECTED_MALFORMED_DATA", (v) => { v.section = "other"; });
  mutate("substrate gpu", "REJECTED_FABRICATED_SUBSTRATE", (v) => { v.substrate = "GPU_LIVE"; });
  mutate("substrate other", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (v) => { v.substrate = "CPU_SIM"; });
  mutate("label", "REJECTED_MALFORMED_DATA", (v) => { v.recordLabel = "MEASURED"; });
  mutate("three classes", "REJECTED_CLASS_SET_MISMATCH", (v) => { (v.classes as unknown[]).pop(); });
  mutate("class order", "REJECTED_CLASS_SET_MISMATCH", (v) => { const s = v.classes as Json[]; [s[0], s[1]] = [s[1], s[0]]; });
  mutate("class title", "REJECTED_CLASS_SET_MISMATCH", (v) => { cls(v, 0).title = "Matmul"; });
  mutate("class substrate", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (v) => { cls(v, 1).substrate = "CPU_SIM"; });
  mutate("unit label", "REJECTED_MALFORMED_DATA", (v) => { cls(v, 1).unitLabel = "MILLISECONDS"; });
  mutate("zero units", "REJECTED_NON_POSITIVE_UNITS", (v) => { cls(v, 0).structuredUnits = 0; });
  mutate("negative units", "REJECTED_NEGATIVE_NUMBER", (v) => { cls(v, 0).baselineUnits = -1; });
  mutate("units NaN", "REJECTED_NON_FINITE_NUMBER", (v) => { cls(v, 2).baselineUnits = Number.NaN; });
  mutate("structured not reduced", "REJECTED_STRUCTURED_NOT_REDUCED", (v) => { cls(v, 0).structuredUnits = cls(v, 0).baselineUnits; });
  mutate("observed ratio", "REJECTED_OBSERVED_RATIO_MISMATCH", (v) => { cls(v, 0).observedCostRatio = 0.5; });
  mutate("exactness", "REJECTED_EXACTNESS_NOT_VERIFIED", (v) => { cls(v, 3).exactnessVerified = false; });
  mutate("prediction live", "REJECTED_PREDICTION_NOT_SIMULATION_ONLY", (v) => { cls(v, 0).predictionMode = "CPU_LIVE"; });
  mutate("prediction not evidence", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { cls(v, 0).predictionEvidenceOnly = false; });
  mutate("prediction > 1", "REJECTED_PREDICTION_OUT_OF_RANGE", (v) => { cls(v, 1).predictedCostRatio = 1.4; });
  mutate("prediction inf", "REJECTED_NON_FINITE_NUMBER", (v) => { cls(v, 1).predictedCostRatio = Number.POSITIVE_INFINITY; });
  mutate("residual wrong", "REJECTED_RESIDUAL_MISMATCH", (v) => { cls(v, 2).residual = 0.5; });
  mutate("bound zero", "REJECTED_NON_POSITIVE_UNITS", (v) => { cls(v, 2).residualBound = 0; });
  mutate("status wrong", "REJECTED_RESIDUAL_STATUS_MISMATCH", (v) => { cls(v, 0).residualStatus = "OUTSIDE_RESIDUAL_BOUND"; });
  mutate("outside bound hidden", "REJECTED_RESIDUAL_STATUS_MISMATCH", (v) => { cls(v, 0).residualBound = 0.0001; });
  mutate("gpu measured", "REJECTED_FABRICATED_SUBSTRATE", (v) => { cls(v, 0).hardwareMeasurementStatus = "MEASURED_ON_GPU"; });
  mutate("blackwell measured", "REJECTED_FABRICATED_SUBSTRATE", (v) => { cls(v, 0).blackwellReferenceDomain = "BLACKWELL_MEASURED"; });
  mutate("override", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).canOverrideCpuGate = true; });
  mutate("not evidence only", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).virtualSiliconEvidenceOnly = false; });
  mutate("parity claim", "REJECTED_GPU_MEASUREMENT_CLAIM", (v) => { (v.boundaries as Json).claimedParityOrSpeedupOverBlackwell = true; });
  mutate("vs live", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).virtualSiliconStatus = "LIVE"; });
  mutate("gate open", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; });
  mutate("board ready", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; });
  mutate("gpu available", "REJECTED_FABRICATED_SUBSTRATE", (v) => { (v.boundaries as Json).gpuTpuStatus = "GPU_AVAILABLE"; });
  mutate("boundaries missing", "REJECTED_BOUNDARY_DISHONEST", (v) => { delete v.boundaries; });
  mutate("savings claimed", "REJECTED_ACHIEVED_SAVINGS_CLAIM", (v) => { (v.boundaries as Json).claimedAchievedSavings = true; });
  mutate("savings measured", "REJECTED_ACHIEVED_SAVINGS_CLAIM", (v) => { (v.boundaries as Json).customerSavingsStatus = "MEASURED"; });

  const codes: Record<string, string> = {};
  let rejectedRendered = 0;
  const bannerShas = new Set<string>();
  for (const c of cases) {
    const res = validateBlackwellRefCalibrationViewModel(c.input);
    assert.equal(res.ok, false, "ND384_4: " + c.name + " rejected");
    if (!res.ok) {
      assert.equal(res.code, c.code, "ND384_4: " + c.name + " code " + res.code);
      codes[c.name] = res.code;
    }
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m384-state="unavailable"'), "ND384_4: " + c.name + " renders unavailable");
    assert.ok(visibleText(html).includes(UNAVAILABLE_TITLE), "ND384_4: " + c.name + " unavailable title");
    assert.equal(/[0-9]/.test(visibleText(html)), false, "ND384_4: " + c.name + " zero-digit banner");
    bannerShas.add(sha256(html));
    rejectedRendered += 1;
  }
  assert.equal(bannerShas.size, 1, "ND384_4: identical calm banner");
  manifestParts.nd4 = { caseCount: cases.length, rejectedRendered, codes, bannerSha: [...bannerShas][0] };
  console.log("ND384_4 PASS: " + rejectedRendered + "/" + cases.length + " adversarial view models rejected with one calm zero-digit unavailable banner");

  const errorHtml = render({ error: true });
  const loadingHtml = render({ loading: true });
  assert.ok(errorHtml.includes('data-m384-state="unavailable"'), "ND384_5: error unavailable");
  assert.ok(loadingHtml.includes('data-m384-state="loading"'), "ND384_5: loading state");
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE), "ND384_5: loading title");
  assert.equal(/[0-9]/.test(visibleText(errorHtml)), false, "ND384_5: error zero digits");
  assert.equal(/[0-9]/.test(visibleText(loadingHtml)), false, "ND384_5: loading zero digits");
  manifestParts.nd5 = { errorSha: sha256(errorHtml), loadingSha: sha256(loadingHtml) };
  console.log("ND384_5 PASS: loading and error states render calm zero-digit banners");

  const expandedHtml = render({ defaultRecordExpanded: true });
  const expandedText = visibleText(expandedHtml);
  assert.ok(readyHtml.includes("data-m384-honesty-footer"), "ND384_6: footer present");
  assert.ok(readyText.includes(CALIBRATION_HONESTY_FOOTER), "ND384_6: footer exact");
  assert.ok(readyHtml.includes("data-m384-zero-gpu-notice"), "ND384_6: zero GPU notice present");
  assert.ok(readyText.includes(ZERO_GPU_CLAIM_NOTICE), "ND384_6: zero GPU notice exact");
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "LOCKED (0 of 5)", "needs real board", "NOT_MEASURED_ON_GPU"]) {
    assert.ok(expandedText.includes(phrase), "ND384_6: drawer phrase " + phrase);
  }
  assert.ok(readyText.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "ND384_6: unmeasured savings");
  assert.equal(render({ showHonestyFooter: false }).includes("data-m384-honesty-footer"), false, "ND384_6: footer can be hidden by mount");
  assert.equal(/GPU_LIVE|speedup over Blackwell of|Blackwell speedup/i.test(readyText + expandedText), false, "ND384_6: no GPU claim");
  manifestParts.nd6 = { footer: CALIBRATION_HONESTY_FOOTER, zeroGpuNotice: ZERO_GPU_CLAIM_NOTICE, expandedSha: sha256(expandedHtml) };
  console.log("ND384_6 PASS: honesty footer, zero-GPU-claim notice, and drawer carry CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate: false, LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

  const within = classes.filter((c) => c.residualStatus === "WITHIN_RESIDUAL_BOUND").length;
  assert.ok(readyText.includes(within + " of 4 classes within residual bound"), "ND384_7: within count rendered");
  manifestParts.nd7 = { within };
  console.log("ND384_7 PASS: residual-bound summary rendered (" + within + " of 4 within bound)");

  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND384_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "ND384_8: protected path " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND384_8: protected path " + p);
    assert.equal(protectedPath.test(p), false, "ND384_8: protected-path regex " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "ND384_8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND384_8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "ND384_8: expected new file missing " + f);
  }
  manifestParts.nd8 = { files: NEW_FILES };
  console.log("ND384_8 PASS: zero banned terms, zero escape types, protected paths clean, zero deletions; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "ND384_9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "ND384_9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "ND384_9: ACV-2.8 byte-identical to origin/main");
  manifestParts.nd9 = { acv27, acv28 };
  console.log("ND384_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "ND384_10: SSR deterministic");
  assert.equal(render({ defaultRecordExpanded: true }), expandedHtml, "ND384_10: expanded SSR deterministic");
  assert.equal(runBlackwellReferenceSuite().suiteManifestSha256, suite.suiteManifestSha256, "ND384_10: live M254 suite deterministic");
  const m384BlackwellRefCalibrationUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("ND384_10 PASS: repeated live M254 run and SSR renders byte-identical");
  console.log(JSON.stringify({ milestone: "M384", contract: M384_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejectedRendered, m254SuiteManifestSha256: suite.suiteManifestSha256, m384BlackwellRefCalibrationUiManifestSha256, result: "ND384_1-ND384_10 10/10 PASS" }));
  console.log("m384BlackwellRefCalibrationUiManifestSha256: " + m384BlackwellRefCalibrationUiManifestSha256);
  console.log("RESULT: ND384_1-ND384_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
