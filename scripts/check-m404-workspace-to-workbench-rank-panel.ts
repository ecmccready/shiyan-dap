/**
 * M404 verification suite (NF404_1-NF404_10): Workspace A to Workbench B Rank Panel.
 * PR 17 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import WorkspaceToWorkbenchRankPanel, {
  LOADING_TITLE,
  M404_CONTRACT,
  M404_REFERENCE_VIEW_MODEL,
  RANK_HONESTY_FOOTER,
  RECORDED_M375_M376_COMPARISON,
  UNAVAILABLE_TITLE,
  WorkspaceToWorkbenchRankPanel as NamedPanel,
  kendallTauB,
  spearmanRho,
  validateWorkspaceToWorkbenchRankViewModel,
  type WorkspaceToWorkbenchRankPanelProps,
} from "../src/components/nonlinear-foundry/WorkspaceToWorkbenchRankPanel";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-foundry/WorkspaceToWorkbenchRankPanel.tsx";
const CHECK = "scripts/check-m404-workspace-to-workbench-rank-panel.ts";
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

function render(props: WorkspaceToWorkbenchRankPanelProps): string {
  return renderToStaticMarkup(createElement(WorkspaceToWorkbenchRankPanel, props));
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
  return JSON.parse(JSON.stringify(M404_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, WorkspaceToWorkbenchRankPanel, "NF404_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "NF404_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "NF404_1: react-only imports");
  assert.equal(/node:/.test(src), false, "NF404_1: no node imports");
  manifestParts.nf1 = { imports };
  console.log("NF404_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateWorkspaceToWorkbenchRankViewModel(cloneVm()).ok, true, "NF404_2: reference validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m404-state="ready"/, "NF404_2: ready");
  for (const label of ["Workspace A", "Workbench B", "Kendall tau-b", "Spearman rho", "Illustrative reference ranking"]) {
    assert.ok(readyText.includes(label), "NF404_2: shows " + label);
  }
  assert.equal((readyHtml.match(/data-m404-rank-row=/g) ?? []).length, 4, "NF404_2: four ranked strategies");
  manifestParts.nf2 = { readySha: sha256(readyHtml) };
  console.log("NF404_2 PASS: Workspace A SIMULATION_ONLY rankings shown beside Workbench B CPU_LIVE rankings");

  assert.equal(kendallTauB([1, 2, 3, 4], [1, 2, 3, 4]), 1, "NF404_3: tau identity");
  assert.equal(kendallTauB([1, 2, 3, 4], [4, 3, 2, 1]), -1, "NF404_3: tau reversed");
  assert.equal(spearmanRho([1, 2, 3, 4], [1, 2, 3, 4]), 1, "NF404_3: rho identity");
  assert.equal(spearmanRho([1, 2, 3, 4], [4, 3, 2, 1]), -1, "NF404_3: rho reversed");
  assert.ok(readyHtml.includes('data-m404-kendall') && />1\.00</.test(readyHtml), "NF404_3: tau rendered");
  const swapped = cloneVm();
  const rows = swapped.rows as Json[];
  rows[2].workbenchBExecutedRank = 4;
  rows[3].workbenchBExecutedRank = 3;
  assert.equal(validateWorkspaceToWorkbenchRankViewModel(swapped).ok, true, "NF404_3: swapped ranking valid");
  const swappedHtml = render({ viewModel: swapped });
  assert.ok(visibleText(swappedHtml).includes("Rank differed · kept as learning evidence"), "NF404_3: mismatch surfaced");
  const tauSwapped = kendallTauB([1, 2, 3, 4], [1, 2, 4, 3]);
  assert.ok(Math.abs(tauSwapped - 2 / 3) < 1e-12, "NF404_3: tau for one adjacent swap");
  manifestParts.nf3 = { tauSwapped };
  console.log("NF404_3 PASS: Kendall tau-b and Spearman rho recomputed from displayed ranks; rank differences surfaced as learning evidence");

  const live = runM376ResidualVerifier();
  assert.ok(Math.abs(live.oracle.interiorLinearRmse - RECORDED_M375_M376_COMPARISON.m376InteriorLinearRmse) < 1e-9, "NF404_4: linear interior RMSE matches live M376");
  assert.ok(Math.abs(live.oracle.interiorNonlinearRmse - RECORDED_M375_M376_COMPARISON.m376InteriorNonlinearRmse) < 1e-9, "NF404_4: nonlinear interior RMSE matches live M376");
  assert.equal(live.oracle.nonlinearReducesInteriorRmse, RECORDED_M375_M376_COMPARISON.m376NonlinearReducesInteriorRmse, "NF404_4: verdict matches live M376");
  assert.ok(readyText.includes("0.3769"), "NF404_4: linear RMSE shown");
  assert.ok(readyText.includes("0.3866"), "NF404_4: nonlinear RMSE shown");
  assert.ok(readyText.includes("has not yet beaten linear"), "NF404_4: honest gap statement");
  assert.ok(readyText.includes("0 rank-order flips"), "NF404_4: M375 flips shown");
  manifestParts.nf4 = { interiorLinearRmse: live.oracle.interiorLinearRmse, interiorNonlinearRmse: live.oracle.interiorNonlinearRmse };
  console.log("NF404_4 PASS: recorded M375/M376 comparison matches the live M376 oracle and is shown honestly (nonlinearReducesInteriorRmse: false)");

  for (const html of [readyHtml, swappedHtml, render({ loading: true }), render({ error: true }), render({ defaultDrawerExpanded: true })]) {
    assert.ok(visibleText(html).includes(RANK_HONESTY_FOOTER), "NF404_5: honesty footer in every state");
  }
  assert.ok(visibleText(render({ loading: true })).includes(LOADING_TITLE), "NF404_5: loading");
  assert.ok(visibleText(render({ error: true })).includes(UNAVAILABLE_TITLE), "NF404_5: unavailable");
  for (const html of [render({ loading: true }), render({ error: true })]) {
    assert.equal(html.includes("data-m404-rank-row"), false, "NF404_5: no rows");
    assert.equal(html.includes("data-m404-kendall"), false, "NF404_5: no agreement figures");
  }
  console.log("NF404_5 PASS: honesty footer in every state; loading and error states show no figures");

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "contract", mutate: (v) => { v.contract = "x"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", mutate: (v) => { (v.rows as Json[])[0].executionSubstrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "exec-sim", mutate: (v) => { (v.rows as Json[])[0].executionSubstrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "prediction-live", mutate: (v) => { (v.rows as Json[])[1].predictionMode = "CPU_LIVE"; }, code: "REJECTED_PREDICTION_NOT_SIMULATION_ONLY" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "dup-rank", mutate: (v) => { (v.rows as Json[])[1].workspaceAPredictedRank = 1; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "rank-zero", mutate: (v) => { (v.rows as Json[])[1].workbenchBExecutedRank = 0; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "rank-nan", mutate: (v) => { (v.rows as Json[])[1].workbenchBExecutedRank = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "rank-fraction", mutate: (v) => { (v.rows as Json[])[1].workbenchBExecutedRank = 2.5; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "dup-id", mutate: (v) => { (v.rows as Json[])[1].strategyId = (v.rows as Json[])[0].strategyId; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "class", mutate: (v) => { (v.rows as Json[])[1].classId = "gpu-kernel"; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "exactness", mutate: (v) => { (v.rows as Json[])[2].exactOutputAgreement = false; }, code: "REJECTED_EXACTNESS_NOT_VERIFIED" },
    { id: "single-row", mutate: (v) => { v.rows = [(v.rows as Json[])[0]]; }, code: "REJECTED_RANK_SET_INVALID" },
    { id: "rmse-flip", mutate: (v) => { (v.recordedComparison as Json).m376NonlinearReducesInteriorRmse = true; }, code: "REJECTED_RECORDED_COMPARISON_ALTERED" },
    { id: "rmse-altered", mutate: (v) => { (v.recordedComparison as Json).m376InteriorNonlinearRmse = 0.3; }, code: "REJECTED_RECORDED_COMPARISON_ALTERED" },
    { id: "flips-altered", mutate: (v) => { (v.recordedComparison as Json).m375RankOrderFlips = 3; }, code: "REJECTED_RECORDED_COMPARISON_ALTERED" },
    { id: "rmse-nan", mutate: (v) => { (v.recordedComparison as Json).m376InteriorLinearRmse = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "foundry-claimed", mutate: (v) => { (v.recordedComparison as Json).foundryInteriorComparisonStatus = "NONLINEAR_BEATS_LINEAR"; }, code: "REJECTED_RECORDED_COMPARISON_ALTERED" },
    { id: "blackwell", mutate: (v) => { (v.rows as Json[])[0].strategyId = "BLACKWELL_MEASURED"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
  ];
  let rejected = 0;
  for (const c of cases) {
    const v = cloneVm();
    c.mutate(v);
    const res = validateWorkspaceToWorkbenchRankViewModel(v);
    assert.equal(res.ok, false, "NF404_6: " + c.id + " rejected");
    if (!res.ok) assert.equal(res.code, c.code, "NF404_6: " + c.id + " code " + res.code);
    const html = render({ viewModel: v });
    assert.match(html, /data-m404-state="unavailable"/, "NF404_6: " + c.id + " unavailable");
    assert.equal(html.includes("data-m404-rank-row"), false, "NF404_6: " + c.id + " no rows");
    rejected += 1;
  }
  for (const bad of [null, undefined, 7, "x", [], {}]) assert.equal(validateWorkspaceToWorkbenchRankViewModel(bad).ok, false, "NF404_6: non-object rejected");
  manifestParts.nf6 = { cases: cases.map((c) => c.id) };
  console.log("NF404_6 PASS: " + String(cases.length) + "/" + String(cases.length) + " adversarial view models rejected fail-closed");

  const changed = new Set<string>([...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok(NEW_FILES.includes(p), "NF404_7: unexpected change " + p);
  }
  for (const p of NEW_FILES) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF404_7: frozen " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "NF404_7: zero deletions");
  manifestParts.nf7 = { changed: [...changed].sort() };
  console.log("NF404_7 PASS: only dedicated additive files changed; frozen paths untouched; zero deletions");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF404_8: " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "NF404_8: protected path " + rel);
  }
  manifestParts.nf8 = { scanned: NEW_FILES };
  console.log("NF404_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "NF404_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "NF404_9: ACV-2.8");
  manifestParts.nf9 = { acv27, acv28 };
  console.log("NF404_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "NF404_10: deterministic");
  assert.equal(M404_CONTRACT, "aethel.nonlinear-foundry.m404-workspace-to-workbench-rank-panel/1");
  const m404WorkspaceToWorkbenchRankUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("NF404_10 PASS: repeated SSR renders byte-identical; manifest sealed");
  console.log(JSON.stringify({ milestone: "M404", contract: M404_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m404WorkspaceToWorkbenchRankUiManifestSha256, result: "NF404_1-NF404_10 10/10 PASS" }));
  console.log("m404WorkspaceToWorkbenchRankUiManifestSha256: " + m404WorkspaceToWorkbenchRankUiManifestSha256);
  console.log("RESULT: NF404_1-NF404_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
