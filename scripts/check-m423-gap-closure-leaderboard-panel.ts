/**
 * M423 verification suite (VG423_1-VG423_10): Gap Closure Leaderboard Panel.
 * PR 16 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import GapClosureLeaderboardPanel, {
  GAP_HONESTY_FOOTER,
  LOADING_TITLE,
  M423_CONTRACT,
  M423_REFERENCE_VIEW_MODEL,
  GapClosureLeaderboardPanel as NamedPanel,
  PENDING_LABEL,
  UNAVAILABLE_TITLE,
  rankVerdict,
  rmseVerdict,
  validateGapClosureLeaderboardViewModel,
  type GapClosureLeaderboardPanelProps,
} from "../src/components/virtual-gpu-trajectory/GapClosureLeaderboardPanel";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { runM397RankComparator } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/virtual-gpu-trajectory/GapClosureLeaderboardPanel.tsx";
const CHECK = "scripts/check-m423-gap-closure-leaderboard-panel.ts";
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

function render(props: GapClosureLeaderboardPanelProps): string {
  return renderToStaticMarkup(createElement(GapClosureLeaderboardPanel, props));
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
  return JSON.parse(JSON.stringify(M423_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, GapClosureLeaderboardPanel, "VG423_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "VG423_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "VG423_1: react-only imports");
  assert.equal(/node:/.test(src), false, "VG423_1: no node imports");
  assert.equal(M423_CONTRACT, "aethel.virtual-gpu-trajectory.m423-gap-closure-leaderboard-panel/1");
  manifestParts.vg1 = { imports };
  console.log("VG423_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateGapClosureLeaderboardViewModel(cloneVm()).ok, true, "VG423_2: reference validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m423-state="ready"/, "VG423_2: ready");
  assert.equal((readyHtml.match(/data-m423-gap="/g) ?? []).length, 2, "VG423_2: two gaps");
  for (const label of ["memory-hierarchy held-out interior RMSE", "Full 16-strategy live rank order", "Linear lower error", "Linear ranks live better"]) {
    assert.ok(readyText.includes(label), "VG423_2: shows " + label);
  }
  for (const fig of ["0.0728", "0.0345", "0.4500", "0.5667"]) assert.ok(readyText.includes(fig), "VG423_2: shows " + fig);
  manifestParts.vg2 = { readySha: sha256(readyHtml) };
  console.log("VG423_2 PASS: before/after scoreboard renders both recorded gaps with honest linear-led verdicts");

  const m393 = runM393InteriorEstimator();
  const n1 = m393.models.find((x) => x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  const l1 = m393.models.find((x) => x.modelId === "L1_TRAIN_SPLIT_LINEAR");
  assert.ok(n1 !== undefined && l1 !== undefined, "VG423_3: M393 models present");
  const memNl = (n1 as { heldOutRmseByClass: Readonly<Record<string, number>> }).heldOutRmseByClass["memory-hierarchy"];
  const memLin = (l1 as { heldOutRmseByClass: Readonly<Record<string, number>> }).heldOutRmseByClass["memory-hierarchy"];
  const mg = M423_REFERENCE_VIEW_MODEL.memoryGap;
  assert.ok(Math.abs(mg.beforeNonlinearRmse - memNl) < 1e-9, "VG423_3: memory nonlinear matches live M393 " + String(memNl));
  assert.ok(Math.abs(mg.beforeLinearRmse - memLin) < 1e-9, "VG423_3: memory linear matches live M393 " + String(memLin));
  assert.equal(mg.beforeVerdict, rmseVerdict(memNl, memLin));
  assert.equal(mg.beforeVerdict, "LINEAR_LOWER_RMSE", "VG423_3: memory gap recorded honestly");
  manifestParts.vg3 = { memNl, memLin, m393: m393.m393EstimatorManifestSha256 };
  console.log("VG423_3 PASS: memory-hierarchy before figures match live M393 (" + memNl.toFixed(4) + " nonlinear vs " + memLin.toFixed(4) + " linear)");

  const m397 = runM397RankComparator();
  const rg = M423_REFERENCE_VIEW_MODEL.rankGap;
  assert.equal(m397.strategyCount, 16);
  assert.ok(Math.abs(rg.beforeNonlinearKendall - m397.nonlinearAccuracy.kendallTauVsLive) < 1e-9, "VG423_4: nonlinear Kendall matches live M397");
  assert.ok(Math.abs(rg.beforeLinearKendall - m397.linearAccuracy.kendallTauVsLive) < 1e-9, "VG423_4: linear Kendall matches live M397");
  assert.equal(rg.beforeNonlinearInversions, m397.nonlinearAccuracy.inversionCount);
  assert.equal(rg.beforeLinearInversions, m397.linearAccuracy.inversionCount);
  assert.equal(rg.beforeVerdict, m397.comparison.verdict);
  assert.equal(rg.beforeVerdict, rankVerdict(rg.beforeNonlinearKendall, rg.beforeLinearKendall));
  assert.ok(readyText.includes("Nonlinear 33 · Linear 26"), "VG423_4: inversions shown");
  manifestParts.vg4 = { nl: m397.nonlinearAccuracy.kendallTauVsLive, lin: m397.linearAccuracy.kendallTauVsLive, verdict: m397.comparison.verdict, m397: m397.m397ComparatorManifestSha256 };
  console.log("VG423_4 PASS: rank-order before figures match live M397 (Kendall " + rg.beforeNonlinearKendall.toFixed(4) + " vs " + rg.beforeLinearKendall.toFixed(4) + ", " + m397.comparison.verdict + ")");

  assert.equal((readyHtml.match(/data-m423-after-status="PENDING_OPEN_PR"/g) ?? []).length, 2, "VG423_5: both after results pending");
  assert.equal((readyHtml.match(/data-m423-after-verdict="PENDING"/g) ?? []).length, 2, "VG423_5: pending after verdicts");
  assert.ok(readyText.includes(PENDING_LABEL));
  const landed = cloneVm();
  const lm = landed.memoryGap as Json;
  lm.afterStatus = "LANDED_ON_MAIN";
  lm.afterNonlinearRmse = 0.03;
  lm.afterLinearRmse = 0.034480763814;
  lm.afterVerdict = "NONLINEAR_LOWER_RMSE";
  const lr = landed.rankGap as Json;
  lr.afterStatus = "LANDED_ON_MAIN";
  lr.afterNonlinearKendall = 0.6;
  lr.afterLinearKendall = 0.566666666667;
  lr.afterNonlinearInversions = 24;
  lr.afterLinearInversions = 26;
  lr.afterVerdict = "NONLINEAR_RANKS_LIVE_BETTER";
  assert.equal(validateGapClosureLeaderboardViewModel(landed).ok, true, "VG423_5: consistent landed after accepted");
  const landedHtml = render({ viewModel: landed });
  assert.equal((landedHtml.match(/data-m423-after-status="LANDED_ON_MAIN"/g) ?? []).length, 2);
  assert.ok(visibleText(landedHtml).includes("0.0300"));
  const regressed = cloneVm();
  const rm = regressed.memoryGap as Json;
  rm.afterStatus = "LANDED_ON_MAIN";
  rm.afterNonlinearRmse = 0.09;
  rm.afterLinearRmse = 0.034480763814;
  rm.afterVerdict = "LINEAR_LOWER_RMSE";
  assert.equal(validateGapClosureLeaderboardViewModel(regressed).ok, true, "VG423_5: honest non-closure accepted");
  assert.ok(render({ viewModel: regressed }).includes('data-m423-after-verdict="LINEAR_LOWER_RMSE"'), "VG423_5: non-closure shown honestly");
  manifestParts.vg5 = { landedSha: sha256(landedHtml) };
  console.log("VG423_5 PASS: pending after column carries no figures; landed after results render with verdicts recomputed from figures");

  for (const html of [readyHtml, render({ loading: true }), render({ error: true }), render({ defaultDrawerExpanded: true }), landedHtml]) {
    assert.ok(visibleText(html).includes(GAP_HONESTY_FOOTER), "VG423_6: honesty footer in every state");
  }
  assert.ok(visibleText(render({ loading: true })).includes(LOADING_TITLE));
  assert.ok(visibleText(render({ error: true })).includes(UNAVAILABLE_TITLE));
  for (const html of [render({ loading: true }), render({ error: true })]) {
    assert.equal(html.includes("data-m423-gap="), false, "VG423_6: no gaps in non-ready");
    assert.equal(/0\.0[0-9]{3}/.test(visibleText(html)), false, "VG423_6: no figures in non-ready");
  }
  assert.ok(visibleText(render({ defaultDrawerExpanded: true })).includes("noExternalCeilingAssumed: true"));

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "missing", mutate: () => undefined, code: "REJECTED_MISSING_DATA" },
    { id: "contract", mutate: (v) => { v.contract = "x"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "ceiling", mutate: (v) => { (v.boundaries as Json).noExternalCeilingAssumed = false; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "mem-before-altered", mutate: (v) => { (v.memoryGap as Json).beforeNonlinearRmse = 0.01; }, code: "REJECTED_BEFORE_ALTERED" },
    { id: "mem-before-verdict", mutate: (v) => { (v.memoryGap as Json).beforeVerdict = "NONLINEAR_LOWER_RMSE"; }, code: "REJECTED_VERDICT_INCONSISTENT" },
    { id: "mem-nan", mutate: (v) => { (v.memoryGap as Json).beforeLinearRmse = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "mem-pending-figures", mutate: (v) => { (v.memoryGap as Json).afterNonlinearRmse = 0.02; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "mem-pending-verdict", mutate: (v) => { (v.memoryGap as Json).afterVerdict = "NONLINEAR_LOWER_RMSE"; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "mem-landed-empty", mutate: (v) => { (v.memoryGap as Json).afterStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
    { id: "mem-status", mutate: (v) => { (v.memoryGap as Json).afterStatus = "ASSUMED"; }, code: "REJECTED_AFTER_STATUS_INVALID" },
    { id: "rank-before-altered", mutate: (v) => { (v.rankGap as Json).beforeNonlinearKendall = 0.9; }, code: "REJECTED_BEFORE_ALTERED" },
    { id: "rank-inversions-altered", mutate: (v) => { (v.rankGap as Json).beforeNonlinearInversions = 10; }, code: "REJECTED_BEFORE_ALTERED" },
    { id: "rank-before-verdict", mutate: (v) => { (v.rankGap as Json).beforeVerdict = "NONLINEAR_RANKS_LIVE_BETTER"; }, code: "REJECTED_VERDICT_INCONSISTENT" },
    { id: "rank-pending-figures", mutate: (v) => { (v.rankGap as Json).afterNonlinearKendall = 0.7; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "rank-landed-empty", mutate: (v) => { (v.rankGap as Json).afterStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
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
    const res = validateGapClosureLeaderboardViewModel(input);
    assert.equal(res.ok, false, "VG423_7: " + c.id + " rejected");
    assert.equal(res.ok ? "" : res.code, c.code, "VG423_7: " + c.id + " code");
    const html = render({ viewModel: input });
    assert.ok(html.includes('data-m423-state="unavailable"'), "VG423_7: " + c.id + " fails closed");
    assert.equal(html.includes("data-m423-gap="), false, "VG423_7: " + c.id + " shows no figures");
    rejected += 1;
  }
  const forged = cloneVm();
  const fm = forged.memoryGap as Json;
  fm.afterStatus = "LANDED_ON_MAIN";
  fm.afterNonlinearRmse = 0.09;
  fm.afterLinearRmse = 0.034480763814;
  fm.afterVerdict = "NONLINEAR_LOWER_RMSE";
  const forgedRes = validateGapClosureLeaderboardViewModel(forged);
  assert.equal(forgedRes.ok ? "" : forgedRes.code, "REJECTED_VERDICT_INCONSISTENT", "VG423_7: forged memory closure rejected");
  rejected += 1;
  const forgedRank = cloneVm();
  const fr = forgedRank.rankGap as Json;
  fr.afterStatus = "LANDED_ON_MAIN";
  fr.afterNonlinearKendall = 0.4;
  fr.afterLinearKendall = 0.566666666667;
  fr.afterNonlinearInversions = 35;
  fr.afterLinearInversions = 26;
  fr.afterVerdict = "NONLINEAR_RANKS_LIVE_BETTER";
  const forgedRankRes = validateGapClosureLeaderboardViewModel(forgedRank);
  assert.equal(forgedRankRes.ok ? "" : forgedRankRes.code, "REJECTED_VERDICT_INCONSISTENT", "VG423_7: forged rank closure rejected");
  rejected += 1;
  const total = cases.length + 2;
  assert.equal(rejected, total);
  manifestParts.vg7 = { total, rejected };
  console.log("VG423_7 PASS: " + String(rejected) + "/" + String(total) + " adversarial and fail-closed probes rejected, including forged gap closures");
  console.log("VG423_6 PASS: honesty footer in every state; loading and unavailable states show no figures");

  const changed = gitLines("diff --name-only origin/main").concat(gitLines("ls-files --others --exclude-standard"));
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "VG423_8: only dedicated files changed: " + unexpected.join(", "));
  for (const f of NEW_FILES) {
    for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "VG423_8: frozen path " + f);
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
    for (const re of banned) assert.equal(re.test(content), false, "VG423_8: banned term in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "VG423_8: protected path " + rel);
  }
  manifestParts.vg8 = { scanned: NEW_FILES };
  console.log("VG423_8 PASS: zero banned terms, zero escape types, protected-path regex clean, only dedicated files");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "VG423_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "VG423_9: ACV-2.8");
  manifestParts.vg9 = { acv27, acv28 };
  console.log("VG423_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "VG423_10: deterministic");
  assert.equal(canonicalJson(validateGapClosureLeaderboardViewModel(cloneVm())), canonicalJson(validateGapClosureLeaderboardViewModel(cloneVm())));
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "VG423_10: under 15s, took " + String(elapsed));
  const m423GapClosureLeaderboardPanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("VG423_10 PASS: repeated SSR render and validation byte-identical; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log(JSON.stringify({ milestone: "M423", contract: M423_CONTRACT, adversarialCaseCount: total, adversarialRejectedCount: rejected, m423GapClosureLeaderboardPanelManifestSha256, result: "VG423_1-VG423_10 10/10 PASS" }));
  console.log("m423GapClosureLeaderboardPanelManifestSha256: " + m423GapClosureLeaderboardPanelManifestSha256);
  console.log("RESULT: VG423_1-VG423_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
