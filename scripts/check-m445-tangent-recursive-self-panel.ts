/**
 * M445 verification suite (EL445_1-EL445_10): Tangent-Accelerated Recursive self() Panel.
 * PR 18 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TangentRecursiveSelfPanel, {
  EPOCH_IDS,
  LOADING_TITLE,
  M445_CONTRACT,
  M445_REFERENCE_VIEW_MODEL,
  PENDING_LABEL,
  SELF_HONESTY_FOOTER,
  TangentRecursiveSelfPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  isRollbackDecision,
  validateTangentRecursiveSelfViewModel,
  type TangentRecursiveSelfPanelProps,
} from "../src/components/equivalent-linear-material/TangentRecursiveSelfPanel";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/equivalent-linear-material/TangentRecursiveSelfPanel.tsx";
const CHECK = "scripts/check-m445-tangent-recursive-self-panel.ts";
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
  return JSON.parse(JSON.stringify(M445_REFERENCE_VIEW_MODEL)) as Json;
}

function render(props: TangentRecursiveSelfPanelProps): string {
  return renderToStaticMarkup(createElement(TangentRecursiveSelfPanel, props));
}

const ROOT_FIXTURE = "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27";

/** Synthetic recorded trajectory used only to exercise validation; not a measured result. */
function recordedFixture(): Json {
  const v = cloneVm();
  const decisions = [
    ["BASELINE_INCUMBENT", true, false],
    ["ROLLED_BACK_REGRESSION", true, true],
    ["PROMOTED_VERIFIED_JOINT_GAIN", true, false],
    ["ROLLED_BACK_NO_STRICT_JOINT_GAIN", true, true],
    ["ROLLED_BACK_NO_STRICT_JOINT_GAIN", true, true],
    ["PROMOTED_VERIFIED_JOINT_GAIN", true, false],
  ] as const;
  (v.epochs as Json[]).forEach((e, i) => {
    e.status = "RECORDED";
    e.candidate = "CANDIDATE_" + String(i);
    e.decision = decisions[i][0];
    e.verifiedOnCpuLive = decisions[i][1];
    e.rolledBack = decisions[i][2];
    e.heldOutRmse = 0.1 - i * 0.01;
  });
  v.lineage = { status: "RECORDED", merkleRootSha256: ROOT_FIXTURE, leafCount: 7 };
  return v;
}

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};

  const source = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(source.startsWith('"use client";'), "EL445_1: use client");
  const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "EL445_1: react-only");
  assert.equal(NamedPanel, TangentRecursiveSelfPanel);
  assert.equal(M445_CONTRACT, "aethel.equivalent-linear-material.m445-tangent-recursive-self-panel/1");
  assert.deepEqual([...EPOCH_IDS], ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"]);
  manifestParts.el1 = { imports };
  console.log("EL445_1 PASS: use client, react-only imports, contract, T_0 -> T_5 epochs");

  for (const e of M445_REFERENCE_VIEW_MODEL.epochs) {
    assert.equal(e.status, "PENDING_OPEN_PR");
    assert.equal(e.decision, null);
    assert.equal(e.heldOutRmse, null);
  }
  assert.equal(M445_REFERENCE_VIEW_MODEL.lineage.merkleRootSha256, null);
  assert.equal(validateTangentRecursiveSelfViewModel(cloneVm()).ok, true);
  manifestParts.el2 = { reference: M445_REFERENCE_VIEW_MODEL };
  console.log("EL445_2 PASS: default record is honestly pending with no decisions, figures, or Merkle root");

  const readyHtml = render({});
  const text = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m445-state="ready"'));
  for (const id of EPOCH_IDS) assert.ok(readyHtml.includes('data-m445-epoch="' + id + '"'), "EL445_3: epoch " + id);
  assert.equal((readyHtml.match(/data-m445-epoch-status="PENDING_OPEN_PR"/g) ?? []).length, 6);
  assert.ok(readyHtml.includes('data-m445-lineage="PENDING_OPEN_PR"'));
  assert.ok(text.includes(PENDING_LABEL));
  assert.ok(!/Rolled back|Promoted ·/.test(text), "EL445_3: no decisions by default");
  manifestParts.el3 = { readySha: sha256(readyHtml) };
  console.log("EL445_3 PASS: SSR ready render shows six pending epochs and a pending Merkle root");

  const loadingHtml = render({ loading: true });
  const errorHtml = render({ error: true });
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE));
  assert.ok(visibleText(errorHtml).includes(UNAVAILABLE_TITLE));
  for (const h of [loadingHtml, errorHtml]) {
    assert.ok(!/data-m445-epoch=/.test(h));
    assert.ok(visibleText(h).includes(SELF_HONESTY_FOOTER));
  }
  console.log("EL445_4 PASS: loading and error states fail closed with no figures and keep the honesty footer");

  const rec = validateTangentRecursiveSelfViewModel(recordedFixture());
  assert.equal(rec.ok, true, "EL445_5: recorded fixture accepted");
  const recHtml = render({ viewModel: recordedFixture() });
  const recText = visibleText(recHtml);
  assert.ok(recHtml.includes('data-m445-decision="PROMOTED_VERIFIED_JOINT_GAIN"'));
  assert.ok(recHtml.includes('data-m445-decision="ROLLED_BACK_REGRESSION"'));
  assert.ok(recText.includes(ROOT_FIXTURE) && recText.includes("7 leaves"));
  assert.ok(/data-m445-rollbacks[^>]*>3</.test(recHtml), "EL445_5: three rollbacks counted");
  assert.ok(/data-m445-promoted[^>]*>2</.test(recHtml), "EL445_5: two promotions counted");
  assert.equal(isRollbackDecision("ROLLED_BACK_REGRESSION"), true);
  assert.equal(isRollbackDecision("PROMOTED_VERIFIED_JOINT_GAIN"), false);
  manifestParts.el5 = { recordedFixtureAccepted: rec.ok };
  console.log("EL445_5 PASS: a consistent recorded trajectory renders decisions, rollback counts and the Merkle root");

  const cases: { id: string; input: unknown }[] = [];
  const eps = (v: Json): Json[] => v.epochs as Json[];
  const bnd = (v: Json): Json => v.boundaries as Json;
  const lin = (v: Json): Json => v.lineage as Json;
  const mut = (f: (v: Json) => void, base: () => Json = cloneVm): Json => { const v = base(); f(v); return v; };
  cases.push({ id: "missing", input: null });
  cases.push({ id: "undefined", input: undefined });
  cases.push({ id: "array", input: [] });
  cases.push({ id: "contract", input: mut((v) => { v.contract = "x"; }) });
  cases.push({ id: "section", input: mut((v) => { v.section = "x"; }) });
  cases.push({ id: "substrate-gpu", input: mut((v) => { v.substrate = "GPU_LIVE"; }) });
  cases.push({ id: "override", input: mut((v) => { bnd(v).canOverrideCpuGate = true; }) });
  cases.push({ id: "savings-claim", input: mut((v) => { bnd(v).claimedAchievedSavings = true; }) });
  cases.push({ id: "vs-live", input: mut((v) => { bnd(v).virtualSiliconStatus = "LIVE"; }) });
  cases.push({ id: "acq-open", input: mut((v) => { bnd(v).acquisitionGateStatus = "OPEN"; }) });
  cases.push({ id: "savings-measured", input: mut((v) => { bnd(v).customerSavingsStatus = "MEASURED"; }) });
  cases.push({ id: "board", input: mut((v) => { bnd(v).physicalBoardStatus = "ready"; }) });
  cases.push({ id: "boundaries-missing", input: mut((v) => { delete v.boundaries; }) });
  cases.push({ id: "fabricated", input: mut((v) => { eps(v)[1].candidate = "TPU_LIVE"; }) });
  cases.push({ id: "epochs-missing", input: mut((v) => { delete v.epochs; }) });
  cases.push({ id: "epoch-dropped", input: mut((v) => { eps(v).pop(); }) });
  cases.push({ id: "epoch-order", input: mut((v) => { const a = eps(v); [a[1], a[2]] = [a[2], a[1]]; }) });
  cases.push({ id: "epoch-renamed", input: mut((v) => { eps(v)[3].epochId = "V_3"; }) });
  cases.push({ id: "status-invalid", input: mut((v) => { eps(v)[1].status = "SIMULATED"; }) });
  cases.push({ id: "pending-decision", input: mut((v) => { eps(v)[1].decision = "PROMOTED_VERIFIED_JOINT_GAIN"; }) });
  cases.push({ id: "pending-rmse", input: mut((v) => { eps(v)[2].heldOutRmse = 0.01; }) });
  cases.push({ id: "pending-rollback", input: mut((v) => { eps(v)[2].rolledBack = true; }) });
  cases.push({ id: "recorded-no-decision", input: mut((v) => { eps(v)[1].decision = null; }, recordedFixture) });
  cases.push({ id: "decision-invalid", input: mut((v) => { eps(v)[1].decision = "WON"; }, recordedFixture) });
  cases.push({ id: "t0-not-baseline", input: mut((v) => { eps(v)[0].decision = "PROMOTED_VERIFIED_JOINT_GAIN"; }, recordedFixture) });
  cases.push({ id: "baseline-later", input: mut((v) => { eps(v)[2].decision = "BASELINE_INCUMBENT"; }, recordedFixture) });
  cases.push({ id: "unverified-promotion", input: mut((v) => { eps(v)[2].verifiedOnCpuLive = false; }, recordedFixture) });
  cases.push({ id: "rollback-flag-false", input: mut((v) => { eps(v)[1].rolledBack = false; }, recordedFixture) });
  cases.push({ id: "rollback-flag-true-on-promotion", input: mut((v) => { eps(v)[5].rolledBack = true; }, recordedFixture) });
  cases.push({ id: "candidate-missing", input: mut((v) => { eps(v)[4].candidate = null; }, recordedFixture) });
  cases.push({ id: "rmse-negative", input: mut((v) => { eps(v)[4].heldOutRmse = -1; }, recordedFixture) });
  cases.push({ id: "rmse-nan", input: mut((v) => { eps(v)[4].heldOutRmse = Number.NaN; }, recordedFixture) });
  cases.push({ id: "lineage-missing", input: mut((v) => { delete v.lineage; }) });
  cases.push({ id: "pending-lineage-root", input: mut((v) => { lin(v).merkleRootSha256 = ROOT_FIXTURE; }) });
  cases.push({ id: "root-short", input: mut((v) => { lin(v).merkleRootSha256 = "abc"; }, recordedFixture) });
  cases.push({ id: "root-uppercase", input: mut((v) => { lin(v).merkleRootSha256 = ROOT_FIXTURE.toUpperCase(); }, recordedFixture) });
  cases.push({ id: "leaf-zero", input: mut((v) => { lin(v).leafCount = 0; }, recordedFixture) });
  cases.push({ id: "lineage-status", input: mut((v) => { lin(v).status = "SEALED"; }, recordedFixture) });
  let rejected = 0;
  for (const c of cases) {
    const res = validateTangentRecursiveSelfViewModel(c.input);
    assert.equal(res.ok, false, "EL445_6: should reject " + c.id);
    const html = render({ viewModel: c.input === undefined ? null : c.input });
    assert.ok(html.includes('data-m445-state="unavailable"'), "EL445_6: unavailable " + c.id);
    assert.ok(!/data-m445-epoch=/.test(html), "EL445_6: no epochs " + c.id);
    assert.ok(visibleText(html).includes(SELF_HONESTY_FOOTER), "EL445_6: footer " + c.id);
    rejected += 1;
  }
  manifestParts.el6 = { cases: cases.map((c) => c.id), rejected };
  console.log("EL445_6 PASS: " + String(rejected) + "/" + String(cases.length) + " adversarial inputs rejected fail-closed");

  assert.ok(text.includes(SELF_HONESTY_FOOTER));
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(SELF_HONESTY_FOOTER.includes(phrase), "EL445_7: phrase " + phrase);
  }
  const drawer = render({ defaultDrawerExpanded: true });
  assert.ok(drawer.includes("data-m445-drawer") && visibleText(drawer).includes("rolled back and preserved"));
  const changed = [...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")];
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "EL445_7: only dedicated files: " + unexpected.join(","));
  for (const f of changed) for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "EL445_7: frozen " + f);
  assert.equal(changed.includes("src/app/workbench/page.tsx"), false);
  manifestParts.el7 = { changed: changed.filter((f) => f !== "tsconfig.tsbuildinfo") };
  console.log("EL445_7 PASS: honesty footer surfaced; purely additive; frozen paths and /workbench page untouched");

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
    for (const re of banned) assert.equal(re.test(content), false, "EL445_8: banned in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "EL445_8: protected " + rel);
  }
  console.log("EL445_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })));
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })));
  manifestParts.el9 = { acv27, acv28 };
  console.log("EL445_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "EL445_10: under 15s");
  const m445TangentRecursiveSelfPanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("EL445_10 PASS: deterministic SSR; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log("m445TangentRecursiveSelfPanelManifestSha256: " + m445TangentRecursiveSelfPanelManifestSha256);
  console.log("RESULT: EL445_1-EL445_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
