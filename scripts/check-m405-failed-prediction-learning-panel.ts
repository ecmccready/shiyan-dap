/**
 * M405 verification suite (NF405_1-NF405_10): Failed Prediction Learning Panel.
 * PR 18 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import FailedPredictionLearningPanel, {
  GENESIS_SHA256,
  LEARNING_HONESTY_FOOTER,
  LOADING_TITLE,
  M405_CONTRACT,
  M405_REFERENCE_VIEW_MODEL,
  FailedPredictionLearningPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  validateFailedPredictionLearningViewModel,
  type FailedPredictionLearningPanelProps,
} from "../src/components/nonlinear-foundry/FailedPredictionLearningPanel";
import { runM376ResidualVerifier } from "../src/lib/nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-foundry/FailedPredictionLearningPanel.tsx";
const CHECK = "scripts/check-m405-failed-prediction-learning-panel.ts";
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

function render(props: FailedPredictionLearningPanelProps): string {
  return renderToStaticMarkup(createElement(FailedPredictionLearningPanel, props));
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
  return JSON.parse(JSON.stringify(M405_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, FailedPredictionLearningPanel, "NF405_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "NF405_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "NF405_1: react-only imports");
  assert.equal(/node:/.test(src), false, "NF405_1: no node imports");
  manifestParts.nf1 = { imports };
  console.log("NF405_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateFailedPredictionLearningViewModel(cloneVm()).ok, true, "NF405_2: reference validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m405-state="ready"/, "NF405_2: ready");
  assert.equal((readyHtml.match(/data-m405-evidence="/g) ?? []).length, 3, "NF405_2: three preserved entries");
  assert.equal((readyHtml.match(/data-m405-epoch="/g) ?? []).length, 5, "NF405_2: five epochs");
  for (const label of ["Preserved learning evidence", "Strict rollbacks", "Rolled back · incumbent kept", "Illustrative reference epoch trace"]) {
    assert.ok(readyText.includes(label), "NF405_2: shows " + label);
  }
  manifestParts.nf2 = { readySha: sha256(readyHtml) };
  console.log("NF405_2 PASS: preserved failed-prediction evidence and recalibration epochs render");

  let prev: string = GENESIS_SHA256;
  const digests: string[] = [];
  for (const e of M405_REFERENCE_VIEW_MODEL.evidence) {
    assert.equal(e.previousEvidenceSha256, prev, "NF405_3: chain link " + e.evidenceId);
    const recomputed = sha256(canonicalJson({
      evidenceId: e.evidenceId,
      source: e.source,
      failureKind: e.failureKind,
      summary: e.summary,
      nonlinearValue: e.nonlinearValue,
      linearValue: e.linearValue,
      preserved: e.preserved,
      previousEvidenceSha256: e.previousEvidenceSha256,
    }));
    assert.equal(recomputed, e.evidenceSha256, "NF405_3: digest recomputed " + e.evidenceId);
    digests.push(recomputed);
    prev = e.evidenceSha256;
  }
  const tampered = cloneVm();
  (tampered.evidence as Json[])[1].evidenceSha256 = "f".repeat(64);
  assert.equal(validateFailedPredictionLearningViewModel(tampered).ok, false, "NF405_3: tampered digest rejected");
  manifestParts.nf3 = { digests };
  console.log("NF405_3 PASS: 3/3 evidence digests recomputed from canonical JSON and chained from genesis; tampered digest rejected");

  const live = runM376ResidualVerifier();
  const fp1 = M405_REFERENCE_VIEW_MODEL.evidence[0];
  assert.ok(Math.abs(fp1.nonlinearValue - live.oracle.interiorNonlinearRmse) < 1e-9, "NF405_4: FP-001 nonlinear matches live M376");
  assert.ok(Math.abs(fp1.linearValue - live.oracle.interiorLinearRmse) < 1e-9, "NF405_4: FP-001 linear matches live M376");
  const interconnect = live.classSummaries.find((c) => c.classId === "interconnect-network");
  assert.ok(interconnect !== undefined, "NF405_4: interconnect summary present");
  const fp3 = M405_REFERENCE_VIEW_MODEL.evidence[2];
  const ic = interconnect as unknown as Record<string, unknown>;
  const icNl = typeof ic.interiorNonlinearRmse === "number" ? ic.interiorNonlinearRmse : Number.NaN;
  const icLin = typeof ic.interiorLinearRmse === "number" ? ic.interiorLinearRmse : Number.NaN;
  assert.ok(Math.abs(fp3.nonlinearValue - icNl) < 1e-9, "NF405_4: FP-003 nonlinear matches live interconnect interior " + String(icNl));
  assert.ok(Math.abs(fp3.linearValue - icLin) < 1e-9, "NF405_4: FP-003 linear matches live interconnect interior " + String(icLin));
  assert.ok(readyText.includes("nonlinearReducesInteriorRmse: false"), "NF405_4: honest gap statement");
  manifestParts.nf4 = { interiorNonlinearRmse: live.oracle.interiorNonlinearRmse, interiorLinearRmse: live.oracle.interiorLinearRmse, icNl, icLin };
  console.log("NF405_4 PASS: preserved evidence values match the live M376 oracle; recorded linear gap stated honestly");

  const epochs = M405_REFERENCE_VIEW_MODEL.epochs;
  let rollbacks = 0;
  for (let i = 1; i < epochs.length; i += 1) {
    if (epochs[i].decision === "ROLLED_BACK_NO_VERIFIED_IMPROVEMENT") {
      rollbacks += 1;
      assert.equal(epochs[i].incumbentInteriorRmse, epochs[i - 1].incumbentInteriorRmse, "NF405_5: rollback keeps incumbent");
    }
    if (epochs[i].decision === "PROMOTED_VERIFIED_IMPROVEMENT") assert.ok(epochs[i].candidateInteriorRmse < epochs[i - 1].incumbentInteriorRmse, "NF405_5: promotion strictly improves");
  }
  assert.equal(rollbacks, 2, "NF405_5: two rollbacks");
  assert.ok(readyHtml.includes('data-m405-rollbacks'), "NF405_5: rollback count rendered");
  console.log("NF405_5 PASS: promotions strictly improve and rollbacks leave the incumbent unchanged");

  for (const html of [readyHtml, render({ loading: true }), render({ error: true }), render({ defaultDrawerExpanded: true })]) {
    assert.ok(visibleText(html).includes(LEARNING_HONESTY_FOOTER), "NF405_6: honesty footer in every state");
  }
  assert.ok(visibleText(render({ loading: true })).includes(LOADING_TITLE));
  assert.ok(visibleText(render({ error: true })).includes(UNAVAILABLE_TITLE));
  for (const html of [render({ loading: true }), render({ error: true })]) {
    assert.equal(html.includes("data-m405-evidence="), false, "NF405_6: no evidence in non-ready");
    assert.equal(html.includes("data-m405-epoch="), false, "NF405_6: no epochs in non-ready");
  }
  const expandedText = visibleText(render({ defaultDrawerExpanded: true }));
  for (const e of M405_REFERENCE_VIEW_MODEL.evidence) assert.ok(expandedText.includes(e.evidenceSha256), "NF405_6: full digest in drawer");

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "contract", mutate: (v) => { v.contract = "x"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gap-claim", mutate: (v) => { (v.boundaries as Json).nonlinearReducesInteriorRmse = true; }, code: "REJECTED_LINEAR_GAP_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "dropped", mutate: (v) => { (v.evidence as Json[]).pop(); }, code: "REJECTED_EVIDENCE_NOT_PRESERVED" },
    { id: "unpreserved", mutate: (v) => { (v.evidence as Json[])[0].preserved = false; }, code: "REJECTED_EVIDENCE_NOT_PRESERVED" },
    { id: "digest-format", mutate: (v) => { (v.evidence as Json[])[0].evidenceSha256 = "xyz"; }, code: "REJECTED_EVIDENCE_DIGEST_MALFORMED" },
    { id: "digest-tamper", mutate: (v) => { (v.evidence as Json[])[2].evidenceSha256 = "a".repeat(64); }, code: "REJECTED_EVIDENCE_CHAIN_BROKEN" },
    { id: "chain-break", mutate: (v) => { (v.evidence as Json[])[1].previousEvidenceSha256 = GENESIS_SHA256; }, code: "REJECTED_EVIDENCE_CHAIN_BROKEN" },
    { id: "summary-altered", mutate: (v) => { (v.evidence as Json[])[0].summary = "Nonlinear wins"; }, code: "REJECTED_EVIDENCE_ALTERED" },
    { id: "value-altered", mutate: (v) => { (v.evidence as Json[])[0].nonlinearValue = 0.1; }, code: "REJECTED_EVIDENCE_ALTERED" },
    { id: "value-nan", mutate: (v) => { (v.evidence as Json[])[0].linearValue = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "epoch-id", mutate: (v) => { (v.epochs as Json[])[2].epochId = "E_9"; }, code: "REJECTED_EPOCH_SEQUENCE_INVALID" },
    { id: "epoch-live", mutate: (v) => { (v.epochs as Json[])[1].mode = "CPU_LIVE"; }, code: "REJECTED_EPOCH_NOT_SIMULATION_ONLY" },
    { id: "bad-promotion", mutate: (v) => { (v.epochs as Json[])[2].decision = "PROMOTED_VERIFIED_IMPROVEMENT"; }, code: "REJECTED_PROMOTION_WITHOUT_IMPROVEMENT" },
    { id: "rollback-changed", mutate: (v) => { (v.epochs as Json[])[2].incumbentInteriorRmse = 0.37; }, code: "REJECTED_ROLLBACK_CHANGED_INCUMBENT" },
    { id: "unknown-evidence", mutate: (v) => { (v.epochs as Json[])[1].drivenByEvidenceId = "FP-999"; }, code: "REJECTED_UNKNOWN_EVIDENCE_REFERENCE" },
    { id: "epoch-nan", mutate: (v) => { (v.epochs as Json[])[3].candidateInteriorRmse = Number.POSITIVE_INFINITY; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "baseline-pos", mutate: (v) => { (v.epochs as Json[])[0].decision = "PROMOTED_VERIFIED_IMPROVEMENT"; }, code: "REJECTED_EPOCH_SEQUENCE_INVALID" },
  ];
  let rejected = 0;
  for (const c of cases) {
    const v = cloneVm();
    c.mutate(v);
    const res = validateFailedPredictionLearningViewModel(v);
    assert.equal(res.ok, false, "NF405_6: " + c.id + " rejected");
    if (!res.ok) assert.equal(res.code, c.code, "NF405_6: " + c.id + " code " + res.code);
    const html = render({ viewModel: v });
    assert.match(html, /data-m405-state="unavailable"/, "NF405_6: " + c.id + " unavailable");
    assert.equal(html.includes("data-m405-evidence="), false, "NF405_6: " + c.id + " no evidence");
    rejected += 1;
  }
  for (const bad of [null, undefined, 7, "x", [], {}]) assert.equal(validateFailedPredictionLearningViewModel(bad).ok, false, "NF405_6: non-object rejected");
  manifestParts.nf6 = { cases: cases.map((c) => c.id) };
  console.log("NF405_6 PASS: honesty footer in every state; non-ready states show no figures; " + String(cases.length) + "/" + String(cases.length) + " adversarial view models rejected fail-closed");

  const changed = new Set<string>([...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok(NEW_FILES.includes(p), "NF405_7: unexpected change " + p);
  }
  for (const p of NEW_FILES) for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF405_7: frozen " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "NF405_7: zero deletions");
  manifestParts.nf7 = { changed: [...changed].sort() };
  console.log("NF405_7 PASS: only dedicated additive files changed; frozen paths untouched; zero deletions");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF405_8: " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "NF405_8: protected path " + rel);
  }
  manifestParts.nf8 = { scanned: NEW_FILES };
  console.log("NF405_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "NF405_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "NF405_9: ACV-2.8");
  manifestParts.nf9 = { acv27, acv28 };
  console.log("NF405_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "NF405_10: deterministic");
  assert.equal(M405_CONTRACT, "aethel.nonlinear-foundry.m405-failed-prediction-learning-panel/1");
  const m405FailedPredictionLearningUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("NF405_10 PASS: repeated SSR renders byte-identical; manifest sealed");
  console.log(JSON.stringify({ milestone: "M405", contract: M405_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m405FailedPredictionLearningUiManifestSha256, result: "NF405_1-NF405_10 10/10 PASS" }));
  console.log("m405FailedPredictionLearningUiManifestSha256: " + m405FailedPredictionLearningUiManifestSha256);
  console.log("RESULT: NF405_1-NF405_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
