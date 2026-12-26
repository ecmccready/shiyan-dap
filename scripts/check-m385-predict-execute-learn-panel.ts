/**
 * M385 verification suite (ND385_1-ND385_10): Predict, Execute, Measure, Learn Panel.
 * PR 18 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PredictExecuteLearnPanel, {
  EPOCH_IDS,
  LOADING_TITLE,
  LOOP_STAGES,
  M385_CONTRACT,
  M385_REFERENCE_VIEW_MODEL,
  PEL_HONESTY_FOOTER,
  PredictExecuteLearnPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  VALUE_OBJECTIVE_LABEL,
  validatePredictExecuteLearnViewModel,
  type PredictExecuteLearnPanelProps,
} from "../src/components/nonlinear-compute-dynamics/PredictExecuteLearnPanel";
import { buildM367WorkloadLoopConvergenceManifest } from "../src/lib/agent-workload-loop/m367-workload-loop-convergence-gate";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-compute-dynamics/PredictExecuteLearnPanel.tsx";
const CHECK = "scripts/check-m385-predict-execute-learn-panel.ts";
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

function render(props: PredictExecuteLearnPanelProps): string {
  return renderToStaticMarkup(createElement(PredictExecuteLearnPanel, props));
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
  return JSON.parse(JSON.stringify(M385_REFERENCE_VIEW_MODEL)) as Json;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, PredictExecuteLearnPanel, "ND385_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "ND385_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "ND385_1: react-only imports");
  assert.equal(/node:/.test(src), false, "ND385_1: no node imports");
  manifestParts.nd1 = { imports };
  console.log("ND385_1 PASS: \"use client\" directive and react-only imports");

  const base = cloneVm();
  assert.equal(validatePredictExecuteLearnViewModel(base).ok, true, "ND385_2: reference view model validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m385-state="ready"/, "ND385_2: ready state");
  for (const id of EPOCH_IDS) assert.ok(readyHtml.includes('data-m385-epoch-option="' + id + '"'), "ND385_2: epoch " + id);
  for (const stage of LOOP_STAGES) assert.ok(readyHtml.includes('data-m385-loop-stage="' + stage + '"'), "ND385_2: stage " + stage);
  assert.ok(readyText.includes(VALUE_OBJECTIVE_LABEL), "ND385_2: Value objective label");
  const perEpoch: Record<string, string> = {};
  for (const id of EPOCH_IDS) {
    const html = render({ defaultEpochId: id });
    assert.ok(html.includes('data-m385-epoch-detail="' + id + '"'), "ND385_2: selected epoch " + id);
    perEpoch[id] = sha256(html);
  }
  manifestParts.nd2 = { readySha: sha256(readyHtml), perEpoch, viewModelSha: sha256(canonicalJson(base)) };
  console.log("ND385_2 PASS: ready SSR shows Predict -> Execute -> Measure -> Learn stages and the E_0 -> E_5 trajectory with the Value objective");

  const epochs = base.epochs as Json[];
  const summary = base.summary as Json;
  const decisions = epochs.map((e) => String(e.decision));
  assert.deepEqual(decisions, ["BASELINE", "PROMOTED_VERIFIED_GAIN", "ROLLED_BACK_FAIL_CLOSED", "PROMOTED_VERIFIED_GAIN", "PROMOTED_VERIFIED_GAIN", "PROMOTED_VERIFIED_GAIN"], "ND385_3: decisions");
  for (let i = 1; i < epochs.length; i += 1) {
    assert.ok(Number(epochs[i].incumbentValueAfter) >= Number(epochs[i - 1].incumbentValueAfter), "ND385_3: monotone incumbent");
    assert.equal(epochs[i].executionSubstrate, "CPU_LIVE", "ND385_3: CPU_LIVE execution");
  }
  assert.equal(epochs[2].incumbentValueAfter, epochs[2].incumbentValueBefore, "ND385_3: rollback restores incumbent");
  assert.equal(summary.verifiedRollbackCount, 1, "ND385_3: one verified rollback");
  assert.equal(summary.promotedCount, 4, "ND385_3: four promotions");
  assert.ok(Number(summary.endValue) > Number(summary.startValue), "ND385_3: Value improved");
  assert.ok(readyHtml.includes('data-m385-rollback-count'), "ND385_3: rollback count rendered");
  assert.ok(readyText.includes(Number(summary.startValue).toFixed(2) + " → " + Number(summary.endValue).toFixed(2)), "ND385_3: start and end Value rendered");
  const expandedHtml = render({ defaultDrawerExpanded: true });
  const expandedText = visibleText(expandedHtml);
  for (const id of EPOCH_IDS) assert.ok(expandedHtml.includes('data-m385-drawer-epoch="' + id + '"'), "ND385_3: drawer epoch " + id);
  manifestParts.nd3 = { decisions, summary, expandedSha: sha256(expandedHtml) };
  console.log("ND385_3 PASS: monotone E_0 -> E_5 incumbent " + Number(summary.startValue).toFixed(2) + " -> " + Number(summary.endValue).toFixed(2) + ", " + String(summary.promotedCount) + " verified promotions, " + String(summary.verifiedRollbackCount) + " verified rollback restored fail-closed");

  // ND385_4: M367 integration matches the live M367 gate on origin/main
  const m367 = await buildM367WorkloadLoopConvergenceManifest();
  const integ = base.m367Integration as Json;
  const m367Tracked = gitLines("ls-tree -r --name-only origin/main -- src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts").length === 1;
  assert.equal(m367Tracked, true, "ND385_4: M367 tracked on origin/main");
  assert.equal(integ.status, "LANDED_ON_MAIN", "ND385_4: M367 landed");
  assert.equal(integ.liveGateVerdict, m367.convergenceVerdict, "ND385_4: live verdict matches");
  assert.equal(integ.landedMilestoneCount, m367.landedMilestoneCount, "ND385_4: landed count matches");
  assert.equal(integ.auditedMilestoneCount, m367.auditedMilestoneCount, "ND385_4: audited count matches");
  assert.equal(integ.merkleRootSha256, m367.merkle.merkleRootSha256, "ND385_4: merkle root matches");
  assert.ok(readyHtml.includes('data-m385-m367-verdict="' + m367.convergenceVerdict + '"'), "ND385_4: verdict rendered");
  assert.ok(readyText.includes("Live gate verdict: " + m367.convergenceVerdict), "ND385_4: verdict text rendered");
  manifestParts.nd4 = { m367Verdict: m367.convergenceVerdict, landed: m367.landedMilestoneCount, audited: m367.auditedMilestoneCount, merkleRootSha256: m367.merkle.merkleRootSha256, m367ManifestSha256: m367.m367WorkloadLoopConvergenceManifestSha256 };
  console.log("ND385_4 PASS: M367 integration matches the live M367 gate (LANDED_ON_MAIN, " + String(m367.landedMilestoneCount) + " of " + String(m367.auditedMilestoneCount) + " landed, live verdict " + m367.convergenceVerdict + ", Merkle root " + m367.merkle.merkleRootSha256.slice(0, 8) + "...)");

  type Case = { name: string; input: unknown; code: string };
  const cases: Case[] = [];
  const mutate = (name: string, code: string, fn: (v: Json) => void): void => {
    const v = cloneVm();
    fn(v);
    cases.push({ name, input: v, code });
  };
  const ep = (v: Json, i: number): Json => (v.epochs as Json[])[i];
  cases.push({ name: "null", input: null, code: "REJECTED_MISSING_DATA" });
  cases.push({ name: "string", input: "x", code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "array", input: [], code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "empty object", input: {}, code: "REJECTED_UNKNOWN_CONTRACT" });
  mutate("contract", "REJECTED_UNKNOWN_CONTRACT", (v) => { v.contract = "other"; });
  mutate("section", "REJECTED_MALFORMED_DATA", (v) => { v.section = "other"; });
  mutate("substrate gpu", "REJECTED_FABRICATED_SUBSTRATE", (v) => { v.substrate = "GPU_LIVE"; });
  mutate("substrate other", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (v) => { v.substrate = "CPU_SIM"; });
  mutate("label", "REJECTED_MALFORMED_DATA", (v) => { v.recordLabel = "MEASURED"; });
  mutate("five epochs", "REJECTED_EPOCH_SET_MISMATCH", (v) => { (v.epochs as unknown[]).pop(); });
  mutate("epoch order", "REJECTED_EPOCH_SET_MISMATCH", (v) => { const s = v.epochs as Json[]; [s[1], s[3]] = [s[3], s[1]]; });
  mutate("epoch substrate", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (v) => { ep(v, 1).executionSubstrate = "SIMULATION_ONLY"; });
  mutate("unverified", "REJECTED_NOT_VERIFIED", (v) => { ep(v, 3).verifiedUsefulComputation = false; });
  mutate("value zero", "REJECTED_NON_POSITIVE_VALUE", (v) => { ep(v, 0).measuredValue = 0; });
  mutate("value negative", "REJECTED_NEGATIVE_NUMBER", (v) => { ep(v, 4).predictedValue = -1; });
  mutate("value NaN", "REJECTED_NON_FINITE_NUMBER", (v) => { ep(v, 4).measuredValue = Number.NaN; });
  mutate("residual wrong", "REJECTED_RESIDUAL_MISMATCH", (v) => { ep(v, 1).predictionResidual = 0.5; });
  mutate("baseline decision", "REJECTED_EPOCH_SET_MISMATCH", (v) => { ep(v, 0).decision = "PROMOTED_VERIFIED_GAIN"; });
  mutate("baseline incumbent", "REJECTED_INCUMBENT_CHAIN_BROKEN", (v) => { ep(v, 0).incumbentValueAfter = 5.0; });
  mutate("chain broken", "REJECTED_INCUMBENT_CHAIN_BROKEN", (v) => { ep(v, 3).incumbentValueBefore = 5.0; });
  mutate("promotion without gain", "REJECTED_UNVERIFIED_PROMOTION", (v) => { ep(v, 2).decision = "PROMOTED_VERIFIED_GAIN"; ep(v, 2).incumbentValueAfter = ep(v, 2).measuredValue; });
  mutate("promotion wrong after", "REJECTED_UNVERIFIED_PROMOTION", (v) => { ep(v, 1).incumbentValueAfter = 5.4; });
  mutate("rollback of gain", "REJECTED_ROLLBACK_NOT_RESTORED", (v) => { ep(v, 3).decision = "ROLLED_BACK_FAIL_CLOSED"; });
  mutate("rollback not restored", "REJECTED_ROLLBACK_NOT_RESTORED", (v) => { ep(v, 2).incumbentValueAfter = 5.0; });
  mutate("decision unknown", "REJECTED_EPOCH_SET_MISMATCH", (v) => { ep(v, 4).decision = "SKIPPED"; });
  mutate("summary rollback count", "REJECTED_SUMMARY_MISMATCH", (v) => { (v.summary as Json).verifiedRollbackCount = 0; });
  mutate("summary promoted count", "REJECTED_SUMMARY_MISMATCH", (v) => { (v.summary as Json).promotedCount = 5; });
  mutate("summary end", "REJECTED_SUMMARY_MISMATCH", (v) => { (v.summary as Json).endValue = 7; });
  mutate("summary improvement", "REJECTED_SUMMARY_MISMATCH", (v) => { (v.summary as Json).valueImprovement = 2; });
  mutate("summary ratio", "REJECTED_SUMMARY_MISMATCH", (v) => { (v.summary as Json).valueImprovementRatio = 0.9; });
  mutate("summary missing", "REJECTED_SUMMARY_MISMATCH", (v) => { delete v.summary; });
  mutate("m367 pending", "REJECTED_M367_INTEGRATION_DISHONEST", (v) => { (v.m367Integration as Json).status = "PENDING_OPEN_PR"; });
  mutate("m367 verdict unknown", "REJECTED_M367_INTEGRATION_DISHONEST", (v) => { (v.m367Integration as Json).liveGateVerdict = "PASSED"; });
  mutate("m367 audited", "REJECTED_M367_INTEGRATION_DISHONEST", (v) => { (v.m367Integration as Json).auditedMilestoneCount = 20; });
  mutate("m367 root", "REJECTED_M367_INTEGRATION_DISHONEST", (v) => { (v.m367Integration as Json).merkleRootSha256 = "abc"; });
  mutate("m367 missing", "REJECTED_M367_INTEGRATION_DISHONEST", (v) => { delete v.m367Integration; });
  mutate("override", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).canOverrideCpuGate = true; });
  mutate("not evidence only", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).virtualSiliconEvidenceOnly = false; });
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
    const res = validatePredictExecuteLearnViewModel(c.input);
    assert.equal(res.ok, false, "ND385_5: " + c.name + " rejected");
    if (!res.ok) {
      assert.equal(res.code, c.code, "ND385_5: " + c.name + " code " + res.code);
      codes[c.name] = res.code;
    }
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m385-state="unavailable"'), "ND385_5: " + c.name + " renders unavailable");
    assert.ok(visibleText(html).includes(UNAVAILABLE_TITLE), "ND385_5: " + c.name + " unavailable title");
    assert.equal(/[0-9]/.test(visibleText(html)), false, "ND385_5: " + c.name + " zero-digit banner");
    bannerShas.add(sha256(html));
    rejectedRendered += 1;
  }
  assert.equal(bannerShas.size, 1, "ND385_5: identical calm banner");
  const errorHtml = render({ error: true });
  const loadingHtml = render({ loading: true });
  assert.ok(errorHtml.includes('data-m385-state="unavailable"'), "ND385_5: error unavailable");
  assert.ok(loadingHtml.includes('data-m385-state="loading"'), "ND385_5: loading state");
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE), "ND385_5: loading title");
  assert.equal(/[0-9]/.test(visibleText(errorHtml)), false, "ND385_5: error zero digits");
  assert.equal(/[0-9]/.test(visibleText(loadingHtml)), false, "ND385_5: loading zero digits");
  manifestParts.nd5 = { caseCount: cases.length, rejectedRendered, codes, bannerSha: [...bannerShas][0], errorSha: sha256(errorHtml), loadingSha: sha256(loadingHtml) };
  console.log("ND385_5 PASS: " + rejectedRendered + "/" + cases.length + " adversarial view models rejected with one calm zero-digit banner; loading and error states calm and zero-digit");

  assert.ok(readyHtml.includes("data-m385-honesty-footer"), "ND385_6: footer present");
  assert.ok(readyText.includes(PEL_HONESTY_FOOTER), "ND385_6: footer exact");
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(expandedText.includes(phrase), "ND385_6: drawer phrase " + phrase);
  }
  assert.ok(readyText.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "ND385_6: unmeasured savings");
  assert.equal(render({ showHonestyFooter: false }).includes("data-m385-honesty-footer"), false, "ND385_6: footer can be hidden by mount");
  assert.equal(/GPU_LIVE|Blackwell speedup/i.test(readyText + expandedText), false, "ND385_6: no GPU claim");
  manifestParts.nd6 = { footer: PEL_HONESTY_FOOTER };
  console.log("ND385_6 PASS: honesty footer and drawer carry CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate: false, LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND385_7: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "ND385_7: protected path " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND385_7: protected path " + p);
    assert.equal(protectedPath.test(p), false, "ND385_7: protected-path regex " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "ND385_7: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND385_7: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "ND385_7: expected new file missing " + f);
  }
  manifestParts.nd7 = { files: NEW_FILES };
  console.log("ND385_7 PASS: zero banned terms, zero escape types, protected paths clean, zero deletions; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "ND385_8: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "ND385_8: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "ND385_8: ACV-2.8 byte-identical to origin/main");
  manifestParts.nd8 = { acv27, acv28 };
  console.log("ND385_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "ND385_9: SSR deterministic");
  assert.equal(render({ defaultDrawerExpanded: true }), expandedHtml, "ND385_9: expanded SSR deterministic");
  const m367Again = await buildM367WorkloadLoopConvergenceManifest();
  assert.equal(m367Again.convergenceVerdict, m367.convergenceVerdict, "ND385_9: live M367 verdict deterministic");
  manifestParts.nd9 = { deterministic: true };
  console.log("ND385_9 PASS: repeated SSR renders and live M367 gate verdict deterministic");

  assert.equal(
    canonicalJson(validatePredictExecuteLearnViewModel(cloneVm())),
    canonicalJson(validatePredictExecuteLearnViewModel(cloneVm())),
    "ND385_10: validation deterministic",
  );
  assert.equal(m367Again.m367WorkloadLoopConvergenceManifestSha256, m367.m367WorkloadLoopConvergenceManifestSha256, "ND385_10: live M367 manifest deterministic");
  console.log("ND385_10 PASS: repeated validation and live M367 manifest byte-identical");
  const m385PredictExecuteLearnUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log(JSON.stringify({ milestone: "M385", contract: M385_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejectedRendered, m367LiveGateVerdict: m367.convergenceVerdict, m385PredictExecuteLearnUiManifestSha256, result: "ND385_1-ND385_10 10/10 PASS" }));
  console.log("m385PredictExecuteLearnUiManifestSha256: " + m385PredictExecuteLearnUiManifestSha256);
  console.log("RESULT: ND385_1-ND385_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
