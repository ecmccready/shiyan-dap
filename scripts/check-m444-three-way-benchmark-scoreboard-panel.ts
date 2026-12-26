/**
 * M444 verification suite (EL444_1-EL444_10): Three-Way Held-Out Benchmark Scoreboard Panel.
 * PR 17 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ThreeWayBenchmarkScoreboardPanel, {
  LOADING_TITLE,
  M444_CONTRACT,
  M444_REFERENCE_VIEW_MODEL,
  PENDING_LABEL,
  SCORE_HONESTY_FOOTER,
  ThreeWayBenchmarkScoreboardPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  promotionFromFigures,
  validateThreeWayBenchmarkScoreboardViewModel,
  type ThreeWayBenchmarkScoreboardPanelProps,
} from "../src/components/equivalent-linear-material/ThreeWayBenchmarkScoreboardPanel";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/equivalent-linear-material/ThreeWayBenchmarkScoreboardPanel.tsx";
const CHECK = "scripts/check-m444-three-way-benchmark-scoreboard-panel.ts";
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
  return JSON.parse(JSON.stringify(M444_REFERENCE_VIEW_MODEL)) as Json;
}

function render(props: ThreeWayBenchmarkScoreboardPanelProps): string {
  return renderToStaticMarkup(createElement(ThreeWayBenchmarkScoreboardPanel, props));
}

function withRecorded(rowIndex: number, el: number, badge: string): Json {
  const v = cloneVm();
  const row = (v.rows as Json[])[rowIndex];
  row.equivalentLinearStatus = "RECORDED";
  row.equivalentLinearRmse = el;
  row.promotionBadge = badge;
  return v;
}

const r12 = (x: number): number => Math.round(x * 1e12) / 1e12;

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};

  // EL444_1
  const source = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(source.startsWith('"use client";'), "EL444_1: use client directive");
  const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "EL444_1: react-only imports");
  assert.equal(NamedPanel, ThreeWayBenchmarkScoreboardPanel, "EL444_1: default export");
  assert.equal(M444_CONTRACT, "aethel.equivalent-linear-material.m444-three-way-benchmark-scoreboard-panel/1");
  manifestParts.el1 = { imports };
  console.log("EL444_1 PASS: use client, react-only imports, contract");

  // EL444_2: recorded linear and nonlinear figures match live M393.
  const m393 = runM393InteriorEstimator();
  const lin = m393.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
  const nl = m393.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  assert.ok(lin && nl, "EL444_2: M393 models present");
  const counts: Record<string, number> = {};
  for (const p of m393.probes) if (p.split === "HELD_OUT") counts[p.classId] = (counts[p.classId] ?? 0) + 1;
  for (const row of M444_REFERENCE_VIEW_MODEL.rows) {
    if (row.rowId === "ALL_HELD_OUT_INTERIOR") {
      assert.equal(row.pureLinearRmse, r12(m393.heldOut.heldOutLinearRmse));
      assert.equal(row.globalNonlinearRmse, r12(m393.heldOut.heldOutNonlinearRmse));
      assert.equal(row.heldOutCount, m393.heldOutInteriorCount);
    } else {
      assert.equal(row.pureLinearRmse, r12(lin.heldOutRmseByClass[row.rowId]), "EL444_2: linear " + row.rowId);
      assert.equal(row.globalNonlinearRmse, r12(nl.heldOutRmseByClass[row.rowId]), "EL444_2: nonlinear " + row.rowId);
      assert.equal(row.heldOutCount, counts[row.rowId], "EL444_2: count " + row.rowId);
    }
    assert.equal(row.equivalentLinearStatus, "PENDING_OPEN_PR");
    assert.equal(row.equivalentLinearRmse, null);
    assert.equal(row.promotionBadge, "PENDING");
  }
  manifestParts.el2 = { rows: M444_REFERENCE_VIEW_MODEL.rows, m393: m393.m393EstimatorManifestSha256 };
  console.log("EL444_2 PASS: recorded pure linear and global nonlinear held-out RMSE match live M393; equivalent-linear pending");

  // EL444_3: SSR ready render.
  const readyHtml = render({});
  const text = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m444-state="ready"'), "EL444_3: ready");
  for (const row of M444_REFERENCE_VIEW_MODEL.rows) assert.ok(readyHtml.includes('data-m444-row="' + row.rowId + '"'), "EL444_3: row " + row.rowId);
  assert.equal((readyHtml.match(/data-m444-promotion="PENDING"/g) ?? []).length, 5, "EL444_3: five pending badges");
  assert.ok(!readyHtml.includes('data-m444-promotion="PROMOTED"'), "EL444_3: no promoted badge by default");
  assert.ok(text.includes(PENDING_LABEL));
  assert.ok(text.includes("0.0345") && text.includes("0.0728"), "EL444_3: memory figures");
  manifestParts.el3 = { readySha: sha256(readyHtml) };
  console.log("EL444_3 PASS: SSR ready render shows recorded linear/nonlinear figures and pending equivalent-linear badges");

  // EL444_4: fail closed loading/error.
  const loadingHtml = render({ loading: true });
  const errorHtml = render({ error: true });
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE));
  assert.ok(visibleText(errorHtml).includes(UNAVAILABLE_TITLE));
  for (const h of [loadingHtml, errorHtml]) {
    assert.ok(!/data-m444-row=/.test(h), "EL444_4: no rows");
    assert.ok(visibleText(h).includes(SCORE_HONESTY_FOOTER), "EL444_4: footer");
  }
  console.log("EL444_4 PASS: loading and error states fail closed with no figures and keep the honesty footer");

  // EL444_5: promotion logic on recorded rows.
  assert.equal(promotionFromFigures(0.01, 0.034480763814, 0.072759808532), "PROMOTED");
  assert.equal(promotionFromFigures(0.05, 0.034480763814, 0.072759808532), "NOT_PROMOTED");
  assert.equal(promotionFromFigures(0.03, 0.177654606771, 0.05866316), "PROMOTED");
  assert.equal(promotionFromFigures(0.05866316, 0.177654606771, 0.05866316), "NOT_PROMOTED", "tie is not promotion");
  const goodPromo = validateThreeWayBenchmarkScoreboardViewModel(withRecorded(2, 0.01, "PROMOTED"));
  assert.equal(goodPromo.ok, true, "EL444_5: supported promotion accepted");
  const goodPromoHtml = render({ viewModel: withRecorded(2, 0.01, "PROMOTED") });
  assert.ok(goodPromoHtml.includes('data-m444-promotion="PROMOTED"'), "EL444_5: promoted badge rendered");
  const honestNonWin = validateThreeWayBenchmarkScoreboardViewModel(withRecorded(2, 0.05, "NOT_PROMOTED"));
  assert.equal(honestNonWin.ok, true, "EL444_5: honest non-win accepted");
  assert.ok(render({ viewModel: withRecorded(2, 0.05, "NOT_PROMOTED") }).includes('data-m444-promotion="NOT_PROMOTED"'));
  const conservative = validateThreeWayBenchmarkScoreboardViewModel(withRecorded(2, 0.01, "NOT_PROMOTED"));
  assert.equal(conservative.ok, true, "EL444_5: conservative not-promoted accepted");
  manifestParts.el5 = { supportedPromotion: goodPromo.ok, honestNonWin: honestNonWin.ok };
  console.log("EL444_5 PASS: promotion recomputed from figures; supported promotion and honest non-wins render correctly");

  // EL444_6: adversarial rejection.
  const cases: { id: string; input: unknown }[] = [];
  const rows = (v: Json): Json[] => v.rows as Json[];
  const bnd = (v: Json): Json => v.boundaries as Json;
  const mut = (f: (v: Json) => void): Json => { const v = cloneVm(); f(v); return v; };
  cases.push({ id: "missing", input: null });
  cases.push({ id: "undefined", input: undefined });
  cases.push({ id: "array", input: [] });
  cases.push({ id: "contract", input: mut((v) => { v.contract = "x"; }) });
  cases.push({ id: "section", input: mut((v) => { v.section = "x"; }) });
  cases.push({ id: "substrate-gpu", input: mut((v) => { v.substrate = "GPU_LIVE"; }) });
  cases.push({ id: "substrate-other", input: mut((v) => { v.substrate = "HOST"; }) });
  cases.push({ id: "linear-source", input: mut((v) => { v.linearSource = "OTHER"; }) });
  cases.push({ id: "nonlinear-source", input: mut((v) => { v.nonlinearSource = "OTHER"; }) });
  cases.push({ id: "override", input: mut((v) => { bnd(v).canOverrideCpuGate = true; }) });
  cases.push({ id: "savings-claim", input: mut((v) => { bnd(v).claimedAchievedSavings = true; }) });
  cases.push({ id: "vs-live", input: mut((v) => { bnd(v).virtualSiliconStatus = "LIVE"; }) });
  cases.push({ id: "acq-open", input: mut((v) => { bnd(v).acquisitionGateStatus = "OPEN"; }) });
  cases.push({ id: "savings-measured", input: mut((v) => { bnd(v).customerSavingsStatus = "MEASURED"; }) });
  cases.push({ id: "board", input: mut((v) => { bnd(v).physicalBoardStatus = "ready"; }) });
  cases.push({ id: "promotion-rule", input: mut((v) => { bnd(v).promotionRule = "BEATS_LINEAR_ONLY"; }) });
  cases.push({ id: "boundaries-missing", input: mut((v) => { delete v.boundaries; }) });
  cases.push({ id: "fabricated", input: mut((v) => { rows(v)[0].note = "BLACKWELL_MEASURED"; }) });
  cases.push({ id: "rows-missing", input: mut((v) => { delete v.rows; }) });
  cases.push({ id: "row-dropped", input: mut((v) => { rows(v).pop(); }) });
  cases.push({ id: "row-order", input: mut((v) => { const a = rows(v); [a[1], a[2]] = [a[2], a[1]]; }) });
  cases.push({ id: "label", input: mut((v) => { rows(v)[2].label = "memory"; }) });
  cases.push({ id: "count", input: mut((v) => { rows(v)[0].heldOutCount = 44; }) });
  cases.push({ id: "linear-altered", input: mut((v) => { rows(v)[2].pureLinearRmse = 0.09; }) });
  cases.push({ id: "nonlinear-altered", input: mut((v) => { rows(v)[2].globalNonlinearRmse = 0.01; }) });
  cases.push({ id: "linear-nan", input: mut((v) => { rows(v)[1].pureLinearRmse = Number.NaN; }) });
  cases.push({ id: "pending-with-figure", input: mut((v) => { rows(v)[0].equivalentLinearRmse = 0.01; }) });
  cases.push({ id: "pending-promoted", input: mut((v) => { rows(v)[0].promotionBadge = "PROMOTED"; }) });
  cases.push({ id: "pending-not-promoted", input: mut((v) => { rows(v)[3].promotionBadge = "NOT_PROMOTED"; }) });
  cases.push({ id: "status-invalid", input: mut((v) => { rows(v)[0].equivalentLinearStatus = "SIMULATED"; }) });
  cases.push({ id: "recorded-no-figure", input: withRecorded(0, 0.01, "PROMOTED") && (() => { const v = withRecorded(0, 0.01, "PROMOTED"); rows(v)[0].equivalentLinearRmse = null; return v; })() });
  cases.push({ id: "recorded-negative", input: withRecorded(0, -0.01, "PROMOTED") });
  cases.push({ id: "recorded-pending-badge", input: withRecorded(0, 0.01, "PENDING") });
  cases.push({ id: "unsupported-beats-linear-only", input: withRecorded(2, 0.05, "PROMOTED") });
  cases.push({ id: "unsupported-beats-nonlinear-only", input: withRecorded(0, 0.1, "PROMOTED") });
  cases.push({ id: "unsupported-worse-than-both", input: withRecorded(1, 0.5, "PROMOTED") });
  cases.push({ id: "unsupported-tie", input: withRecorded(0, 0.05866316, "PROMOTED") });
  cases.push({ id: "badge-unknown", input: withRecorded(0, 0.01, "WINNER") });
  let rejected = 0;
  for (const c of cases) {
    const res = validateThreeWayBenchmarkScoreboardViewModel(c.input);
    assert.equal(res.ok, false, "EL444_6: should reject " + c.id);
    const html = render({ viewModel: c.input === undefined ? null : c.input });
    assert.ok(html.includes('data-m444-state="unavailable"'), "EL444_6: unavailable " + c.id);
    assert.ok(!/data-m444-row=/.test(html), "EL444_6: no figures " + c.id);
    assert.ok(!html.includes('data-m444-promotion="PROMOTED"'), "EL444_6: no promoted badge " + c.id);
    assert.ok(visibleText(html).includes(SCORE_HONESTY_FOOTER), "EL444_6: footer " + c.id);
    rejected += 1;
  }
  assert.equal(validateThreeWayBenchmarkScoreboardViewModel(cloneVm()).ok, true);
  manifestParts.el6 = { cases: cases.map((c) => c.id), rejected };
  console.log("EL444_6 PASS: " + String(rejected) + "/" + String(cases.length) + " adversarial inputs rejected fail-closed, including unsupported promotions");

  // EL444_7 honesty + additive
  assert.ok(text.includes(SCORE_HONESTY_FOOTER), "EL444_7: footer");
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(SCORE_HONESTY_FOOTER.includes(phrase), "EL444_7: phrase " + phrase);
  }
  const drawer = render({ defaultDrawerExpanded: true });
  assert.ok(drawer.includes("data-m444-drawer") && visibleText(drawer).includes("strictly below both pure linear and global nonlinear"));
  const changed = [...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")];
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "EL444_7: only dedicated files: " + unexpected.join(","));
  for (const f of changed) for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "EL444_7: frozen " + f);
  assert.equal(changed.includes("src/app/workbench/page.tsx"), false);
  manifestParts.el7 = { changed: changed.filter((f) => f !== "tsconfig.tsbuildinfo") };
  console.log("EL444_7 PASS: honesty footer and promotion rule surfaced; purely additive");

  // EL444_8 banned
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
    for (const re of banned) assert.equal(re.test(content), false, "EL444_8: banned in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "EL444_8: protected " + rel);
  }
  console.log("EL444_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  // EL444_9 ACV scripts
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })));
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })));
  manifestParts.el9 = { acv27, acv28 };
  console.log("EL444_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  // EL444_10
  assert.equal(render({}), readyHtml);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "EL444_10: under 15s");
  const m444ThreeWayBenchmarkScoreboardPanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("EL444_10 PASS: deterministic SSR; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log("m444ThreeWayBenchmarkScoreboardPanelManifestSha256: " + m444ThreeWayBenchmarkScoreboardPanelManifestSha256);
  console.log("RESULT: EL444_1-EL444_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
