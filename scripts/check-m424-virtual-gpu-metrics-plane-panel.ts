/**
 * M424 verification suite (VG424_1-VG424_10): Virtual GPU Metrics Plane Panel.
 * PR 17 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import VirtualGpuMetricsPlanePanel, {
  LOADING_TITLE,
  M424_CONTRACT,
  M424_REFERENCE_VIEW_MODEL,
  METRICS_HONESTY_FOOTER,
  METRIC_DEFINITIONS,
  PENDING_LABEL,
  UNAVAILABLE_TITLE,
  VIRTUAL_GPU_UNIT_SYSTEM,
  VirtualGpuMetricsPlanePanel as NamedPanel,
  ZERO_GPU_CLAIM_BADGE,
  validateVirtualGpuMetricsPlaneViewModel,
  type VirtualGpuMetricsPlanePanelProps,
} from "../src/components/virtual-gpu-trajectory/VirtualGpuMetricsPlanePanel";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../src/lib/production-execution/blackwell-reference-suite";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/virtual-gpu-trajectory/VirtualGpuMetricsPlanePanel.tsx";
const CHECK = "scripts/check-m424-virtual-gpu-metrics-plane-panel.ts";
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

function render(props: VirtualGpuMetricsPlanePanelProps): string {
  return renderToStaticMarkup(createElement(VirtualGpuMetricsPlanePanel, props));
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
  return JSON.parse(JSON.stringify(M424_REFERENCE_VIEW_MODEL)) as Json;
}

function recordedVm(): Json {
  const v = cloneVm();
  const ms = v.metrics as Json[];
  const vals = [0.62, 1.35, 0.48, 0.71, -0.2 + 0.55];
  for (let i = 0; i < ms.length; i += 1) {
    ms[i].status = "RECORDED_SIMULATION_ONLY";
    ms[i].value = vals[i];
  }
  return v;
}

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, VirtualGpuMetricsPlanePanel, "VG424_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "VG424_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "VG424_1: react-only imports");
  assert.equal(/node:/.test(src), false, "VG424_1: no node imports");
  assert.equal(M424_CONTRACT, "aethel.virtual-gpu-trajectory.m424-virtual-gpu-metrics-plane-panel/1");
  manifestParts.vg1 = { imports };
  console.log("VG424_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateVirtualGpuMetricsPlaneViewModel(cloneVm()).ok, true, "VG424_2: reference validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m424-state="ready"/, "VG424_2: ready");
  assert.equal((readyHtml.match(/data-m424-metric="/g) ?? []).length, 5, "VG424_2: five metrics");
  for (const d of METRIC_DEFINITIONS) assert.ok(readyText.includes(d.label), "VG424_2: shows " + d.label);
  assert.ok(readyText.includes(VIRTUAL_GPU_UNIT_SYSTEM), "VG424_2: unit system shown");
  manifestParts.vg2 = { readySha: sha256(readyHtml) };
  console.log("VG424_2 PASS: five virtual GPU metrics render in VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS");

  assert.ok(readyHtml.includes("data-m424-zero-gpu-claim-badge"), "VG424_3: badge present");
  assert.ok(readyText.includes(ZERO_GPU_CLAIM_BADGE), "VG424_3: zero physical GPU claim badge text");
  const suite = runBlackwellReferenceSuite();
  assert.equal(suite.blackwellReferencePosture.hardwareMeasurementStatus, "NOT_MEASURED_ON_GPU", "VG424_3: M254 not measured on GPU");
  assert.equal(suite.blackwellReferencePosture.claimedParityOrSpeedupOverBlackwell, false, "VG424_3: M254 no parity claim");
  assert.equal(BENCHMARK_CLASS_IDS.length, 4);
  assert.equal(M424_REFERENCE_VIEW_MODEL.boundaries.hardwareMeasurementStatus, suite.blackwellReferencePosture.hardwareMeasurementStatus);
  assert.ok(visibleText(render({ defaultDrawerExpanded: true })).includes("NOT_MEASURED_ON_GPU"));
  manifestParts.vg3 = { suite: suite.suiteManifestSha256 };
  console.log("VG424_3 PASS: explicit zero-physical-GPU-claim badge; M254 Blackwell-reference posture NOT_MEASURED_ON_GPU with no parity claim");

  assert.equal((readyHtml.match(/data-m424-metric-status="PENDING_OPEN_PR"/g) ?? []).length, 5, "VG424_4: all pending by default");
  assert.equal((readyText.match(new RegExp(PENDING_LABEL, "g")) ?? []).length >= 5, true, "VG424_4: pending labels");
  assert.equal(/\d\.\d{3}/.test(readyText), false, "VG424_4: no metric figures while pending");
  const rec = recordedVm();
  assert.equal(validateVirtualGpuMetricsPlaneViewModel(rec).ok, true, "VG424_4: recorded simulation values accepted");
  const recHtml = render({ viewModel: rec });
  assert.equal((recHtml.match(/data-m424-metric-status="RECORDED_SIMULATION_ONLY"/g) ?? []).length, 5);
  for (const f of ["0.620", "1.350", "0.480", "0.710", "0.350"]) assert.ok(visibleText(recHtml).includes(f), "VG424_4: recorded " + f);
  assert.ok(visibleText(recHtml).includes(ZERO_GPU_CLAIM_BADGE), "VG424_4: badge kept with recorded values");
  manifestParts.vg4 = { recSha: sha256(recHtml) };
  console.log("VG424_4 PASS: pending metrics carry no figures; recorded SIMULATION_ONLY values render with the zero-GPU-claim badge");

  for (const html of [readyHtml, render({ loading: true }), render({ error: true }), render({ defaultDrawerExpanded: true }), recHtml]) {
    assert.ok(visibleText(html).includes(METRICS_HONESTY_FOOTER), "VG424_5: honesty footer in every state");
  }
  assert.ok(visibleText(render({ loading: true })).includes(LOADING_TITLE));
  assert.ok(visibleText(render({ error: true })).includes(UNAVAILABLE_TITLE));
  for (const html of [render({ loading: true }), render({ error: true })]) {
    assert.equal(html.includes("data-m424-metric="), false, "VG424_5: no metrics in non-ready");
  }
  console.log("VG424_5 PASS: honesty footer in every state; loading and unavailable states show no metrics");

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "missing", mutate: () => undefined, code: "REJECTED_MISSING_DATA" },
    { id: "contract", mutate: (v) => { v.contract = "x"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "blackwell", mutate: (v) => { (v.metrics as Json[])[0].label = "BLACKWELL_MEASURED"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "units", mutate: (v) => { v.unitSystem = "GPU_HARDWARE_UNITS"; }, code: "REJECTED_UNIT_SYSTEM_INVALID" },
    { id: "metric-units", mutate: (v) => { (v.metrics as Json[])[1].unitSystem = "TFLOPS"; }, code: "REJECTED_UNIT_SYSTEM_INVALID" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "gpu-claim", mutate: (v) => { (v.boundaries as Json).physicalGpuClaimed = true; }, code: "REJECTED_PHYSICAL_GPU_CLAIM" },
    { id: "parity", mutate: (v) => { (v.boundaries as Json).claimedParityOrSpeedupOverBlackwell = true; }, code: "REJECTED_PHYSICAL_GPU_CLAIM" },
    { id: "measured", mutate: (v) => { (v.boundaries as Json).hardwareMeasurementStatus = "MEASURED"; }, code: "REJECTED_PHYSICAL_GPU_CLAIM" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "gpu-available", mutate: (v) => { (v.boundaries as Json).gpuTpuStatus = "AVAILABLE"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "metric-missing", mutate: (v) => { (v.metrics as Json[]).pop(); }, code: "REJECTED_METRIC_SET_INVALID" },
    { id: "metric-order", mutate: (v) => { const ms = v.metrics as Json[]; const t = ms[0]; ms[0] = ms[1]; ms[1] = t; }, code: "REJECTED_METRIC_SET_INVALID" },
    { id: "definition", mutate: (v) => { (v.metrics as Json[])[2].definition = "Measured KV cache on GPU"; }, code: "REJECTED_METRIC_DEFINITION_ALTERED" },
    { id: "mode-live", mutate: (v) => { (v.metrics as Json[])[0].mode = "CPU_LIVE"; }, code: "REJECTED_METRIC_NOT_SIMULATION_ONLY" },
    { id: "pending-figure", mutate: (v) => { (v.metrics as Json[])[0].value = 0.5; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "recorded-empty", mutate: (v) => { (v.metrics as Json[])[0].status = "RECORDED_SIMULATION_ONLY"; }, code: "REJECTED_RECORDED_WITHOUT_FIGURE" },
    { id: "status", mutate: (v) => { (v.metrics as Json[])[0].status = "MEASURED_ON_HARDWARE"; }, code: "REJECTED_METRIC_STATUS_INVALID" },
    { id: "nan", mutate: (v) => { (v.metrics as Json[])[0].status = "RECORDED_SIMULATION_ONLY"; (v.metrics as Json[])[0].value = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "negative", mutate: (v) => { (v.metrics as Json[])[1].status = "RECORDED_SIMULATION_ONLY"; (v.metrics as Json[])[1].value = -1; }, code: "REJECTED_METRIC_OUT_OF_RANGE" },
    { id: "occupancy-over", mutate: (v) => { (v.metrics as Json[])[0].status = "RECORDED_SIMULATION_ONLY"; (v.metrics as Json[])[0].value = 1.2; }, code: "REJECTED_METRIC_OUT_OF_RANGE" },
    { id: "boundaries-missing", mutate: (v) => { delete v.boundaries; }, code: "REJECTED_BOUNDARY_DISHONEST" },
  ];
  let rejected = 0;
  for (const c of cases) {
    let input: unknown;
    if (c.id === "missing") input = null;
    else {
      const v = cloneVm();
      c.mutate(v);
      input = v;
    }
    const res = validateVirtualGpuMetricsPlaneViewModel(input);
    assert.equal(res.ok, false, "VG424_6: " + c.id + " rejected");
    assert.equal(res.ok ? "" : res.code, c.code, "VG424_6: " + c.id + " code got " + (res.ok ? "ok" : res.code));
    const html = render({ viewModel: input });
    assert.ok(html.includes('data-m424-state="unavailable"'), "VG424_6: " + c.id + " fails closed");
    assert.equal(html.includes("data-m424-metric="), false, "VG424_6: " + c.id + " shows no metrics");
    rejected += 1;
  }
  assert.equal(rejected, cases.length);
  manifestParts.vg6 = { total: cases.length, rejected };
  console.log("VG424_6 PASS: " + String(rejected) + "/" + String(cases.length) + " adversarial and fail-closed probes rejected, including physical GPU claims");

  const changed = gitLines("diff --name-only origin/main").concat(gitLines("ls-files --others --exclude-standard"));
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "VG424_7: only dedicated files changed: " + unexpected.join(", "));
  for (const f of NEW_FILES) {
    for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "VG424_7: frozen path " + f);
  }
  const banned = [
    new RegExp("\\blay" + "er\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\bpat" + "ients?\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of NEW_FILES) {
    const content = readFileSync(path.join(ROOT, rel), "utf8");
    for (const re of banned) assert.equal(re.test(content), false, "VG424_7: banned term in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "VG424_7: protected path " + rel);
  }
  manifestParts.vg8 = { scanned: NEW_FILES };
  console.log("VG424_7 PASS: zero banned terms, zero escape types, protected-path regex clean, only dedicated files");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "VG424_8: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "VG424_8: ACV-2.8");
  manifestParts.vg9 = { acv27, acv28 };
  console.log("VG424_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.deepEqual(M424_REFERENCE_VIEW_MODEL.metrics.map((m) => m.metricId), METRIC_DEFINITIONS.map((d) => d.metricId));
  assert.equal(M424_REFERENCE_VIEW_MODEL.metrics.every((m) => m.mode === "SIMULATION_ONLY" && m.value === null), true);
  console.log("VG424_9 PASS: reference metric plane lists the five canonical metrics in order, all SIMULATION_ONLY and pending");

  assert.equal(render({}), readyHtml, "VG424_10: deterministic");
  assert.equal(canonicalJson(validateVirtualGpuMetricsPlaneViewModel(cloneVm())), canonicalJson(validateVirtualGpuMetricsPlaneViewModel(cloneVm())));
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "VG424_10: under 15s, took " + String(elapsed));
  const m424VirtualGpuMetricsPlanePanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("VG424_10 PASS: repeated SSR render and validation byte-identical; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log(JSON.stringify({ milestone: "M424", contract: M424_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m424VirtualGpuMetricsPlanePanelManifestSha256, result: "VG424_1-VG424_10 10/10 PASS" }));
  console.log("m424VirtualGpuMetricsPlanePanelManifestSha256: " + m424VirtualGpuMetricsPlanePanelManifestSha256);
  console.log("RESULT: VG424_1-VG424_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
