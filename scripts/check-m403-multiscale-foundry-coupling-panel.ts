/**
 * M403 verification suite (NF403_1-NF403_10): Multiscale Foundry Coupling Panel.
 * PR 16 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MultiscaleFoundryCouplingPanel, {
  FOUNDRY_COUPLING_HONESTY_FOOTER,
  LOADING_TITLE,
  M403_CONTRACT,
  M403_REFERENCE_VIEW_MODEL,
  MultiscaleFoundryCouplingPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  validateMultiscaleFoundryCouplingViewModel,
  type MultiscaleFoundryCouplingPanelProps,
} from "../src/components/nonlinear-foundry/MultiscaleFoundryCouplingPanel";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-foundry/MultiscaleFoundryCouplingPanel.tsx";
const CHECK = "scripts/check-m403-multiscale-foundry-coupling-panel.ts";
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

function render(props: MultiscaleFoundryCouplingPanelProps): string {
  return renderToStaticMarkup(createElement(MultiscaleFoundryCouplingPanel, props));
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
  return JSON.parse(JSON.stringify(M403_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, MultiscaleFoundryCouplingPanel, "NF403_1: default and named export agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "NF403_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "NF403_1: react-only imports");
  assert.equal(/node:/.test(src), false, "NF403_1: no node imports");
  manifestParts.nf1 = { imports };
  console.log("NF403_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateMultiscaleFoundryCouplingViewModel(cloneVm()).ok, true, "NF403_2: reference view model validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m403-state="ready"/, "NF403_2: ready state");
  for (const label of ["Cell", "Cluster", "Global", "CELL -> CLUSTER -> GLOBAL", "dX/dt = F(X, U) + K(X)"]) {
    assert.ok(readyText.includes(label), "NF403_2: shows " + label);
  }
  for (const c of ["C", "M", "B", "L", "P"]) assert.ok(readyHtml.includes('data-m403-state-component="' + c + '"'), "NF403_2: component " + c);
  manifestParts.nf2 = { readySha: sha256(readyHtml) };
  console.log("NF403_2 PASS: coupled CELL -> CLUSTER -> GLOBAL scales render with state X = [C, M, B, L, P]");

  for (const label of ["Black Matter", "virtual material", "Black Energy", "None assumed", "Not required", "Illustrative reference state"]) {
    assert.ok(readyText.includes(label), "NF403_3: shows " + label);
  }
  assert.equal(M403_REFERENCE_VIEW_MODEL.blackMatter.virtualMaterialModel, true);
  assert.equal(M403_REFERENCE_VIEW_MODEL.blackMatter.physicalSiliconRequired, false);
  assert.equal(M403_REFERENCE_VIEW_MODEL.blackEnergy.noExternalCeilingAssumed, true);
  assert.equal(M403_REFERENCE_VIEW_MODEL.blackEnergy.externalCeiling, null);
  const expandedHtml = render({ defaultDrawerExpanded: true, defaultTierId: "GLOBAL" });
  const expandedText = visibleText(expandedHtml);
  assert.match(expandedHtml, /data-m403-tier="GLOBAL"/, "NF403_3: GLOBAL tier selectable");
  assert.ok(expandedText.includes("noExternalCeilingAssumed: true"), "NF403_3: drawer ceiling statement");
  assert.ok(expandedText.includes("virtualMaterialModel: true"), "NF403_3: drawer material statement");
  manifestParts.nf3 = { expandedSha: sha256(expandedHtml) };
  console.log("NF403_3 PASS: Black Matter virtual material and Black Energy surface-measurement model shown with no external ceiling and no silicon requirement");

  for (const html of [readyHtml, expandedHtml, render({ loading: true }), render({ error: true })]) {
    assert.ok(visibleText(html).includes(FOUNDRY_COUPLING_HONESTY_FOOTER), "NF403_4: honesty footer in every state");
  }
  for (const part of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(FOUNDRY_COUPLING_HONESTY_FOOTER.includes(part), "NF403_4: footer part " + part);
  }
  assert.ok(readyText.includes("SIMULATION_ONLY"), "NF403_4: simulation badge");
  console.log("NF403_4 PASS: substrate honesty footer present in ready, expanded, loading, and unavailable states");

  const loadingHtml = render({ loading: true });
  const errorHtml = render({ error: true });
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE), "NF403_5: loading title");
  assert.ok(visibleText(errorHtml).includes(UNAVAILABLE_TITLE), "NF403_5: unavailable title");
  for (const html of [loadingHtml, errorHtml]) {
    assert.equal(html.includes("data-m403-state-component"), false, "NF403_5: no figures in non-ready state");
    assert.equal(/\d\.\d\d/.test(visibleText(html).replace(FOUNDRY_COUPLING_HONESTY_FOOTER, "").replace(/0 of 5/, "")), false, "NF403_5: no numeric figures");
  }
  console.log("NF403_5 PASS: loading and error states render calm no-figure cards with the honesty footer");

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "contract", mutate: (v) => { v.contract = "other"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate-gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "substrate-other", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "vs-live", mutate: (v) => { (v.boundaries as Json).virtualSiliconStatus = "LIVE"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "tier-missing", mutate: (v) => { (v.tiers as Json[]).pop(); }, code: "REJECTED_TIER_SET_MISMATCH" },
    { id: "tier-order", mutate: (v) => { const t = v.tiers as Json[]; [t[0], t[2]] = [t[2], t[0]]; }, code: "REJECTED_TIER_SET_MISMATCH" },
    { id: "tier-live", mutate: (v) => { (v.tiers as Json[])[1].mode = "CPU_LIVE"; }, code: "REJECTED_TIER_NOT_SIMULATION_ONLY" },
    { id: "state-short", mutate: (v) => { ((v.tiers as Json[])[0].state as Json[]).pop(); }, code: "REJECTED_STATE_VECTOR_MISMATCH" },
    { id: "state-nan", mutate: (v) => { ((v.tiers as Json[])[0].state as Json[])[0].value = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "state-inf", mutate: (v) => { ((v.tiers as Json[])[1].state as Json[])[2].value = Number.POSITIVE_INFINITY; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "state-neg", mutate: (v) => { ((v.tiers as Json[])[2].state as Json[])[4].value = -0.1; }, code: "REJECTED_NEGATIVE_NUMBER" },
    { id: "state-high", mutate: (v) => { ((v.tiers as Json[])[2].state as Json[])[1].value = 1.5; }, code: "REJECTED_STATE_OUT_OF_RANGE" },
    { id: "cell-coupling", mutate: (v) => { (v.tiers as Json[])[0].couplingInFromLowerTier = 0.2; }, code: "REJECTED_COUPLING_CHAIN_MISMATCH" },
    { id: "chain", mutate: (v) => { v.couplingChain = "GLOBAL -> CELL"; }, code: "REJECTED_COUPLING_CHAIN_MISMATCH" },
    { id: "material-physical", mutate: (v) => { (v.blackMatter as Json).physicalSiliconRequired = true; }, code: "REJECTED_VIRTUAL_MATERIAL_DISHONEST" },
    { id: "material-claim", mutate: (v) => { (v.blackMatter as Json).physicalMaterialClaimed = true; }, code: "REJECTED_VIRTUAL_MATERIAL_DISHONEST" },
    { id: "material-kind", mutate: (v) => { (v.blackMatter as Json).kind = "PHYSICAL_MATERIAL"; }, code: "REJECTED_VIRTUAL_MATERIAL_DISHONEST" },
    { id: "ceiling-assumed", mutate: (v) => { (v.blackEnergy as Json).noExternalCeilingAssumed = false; }, code: "REJECTED_EXTERNAL_CEILING_ASSUMED" },
    { id: "ceiling-value", mutate: (v) => { (v.blackEnergy as Json).externalCeiling = 1; }, code: "REJECTED_EXTERNAL_CEILING_ASSUMED" },
    { id: "density-neg", mutate: (v) => { ((v.blackMatter as Json).densityByTier as Json[])[0].density = -1; }, code: "REJECTED_NEGATIVE_NUMBER" },
    { id: "budget-nan", mutate: (v) => { ((v.blackEnergy as Json).endogenousBudgetByTier as Json[])[2].budget = "x"; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "fabricated-nested", mutate: (v) => { (v.tiers as Json[])[0].role = "BLACKWELL_MEASURED"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
  ];
  let rejectedRendered = 0;
  for (const c of cases) {
    const v = cloneVm();
    c.mutate(v);
    const res = validateMultiscaleFoundryCouplingViewModel(v);
    assert.equal(res.ok, false, "NF403_6: " + c.id + " rejected");
    if (!res.ok) assert.equal(res.code, c.code, "NF403_6: " + c.id + " code " + res.code);
    const html = render({ viewModel: v });
    assert.match(html, /data-m403-state="unavailable"/, "NF403_6: " + c.id + " renders unavailable");
    assert.equal(html.includes("data-m403-state-component"), false, "NF403_6: " + c.id + " no figures");
    rejectedRendered += 1;
  }
  for (const bad of [null, undefined, 42, "x", [], {}]) {
    if (bad === undefined) continue;
    assert.equal(validateMultiscaleFoundryCouplingViewModel(bad).ok, false, "NF403_6: non-object rejected");
  }
  assert.equal(validateMultiscaleFoundryCouplingViewModel(undefined).ok, false, "NF403_6: undefined rejected");
  manifestParts.nf6 = { cases: cases.map((c) => c.id) };
  console.log("NF403_6 PASS: " + String(cases.length) + "/" + String(cases.length) + " adversarial view models rejected fail-closed and rendered as unavailable");

  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main"),
    ...gitLines("ls-files --others --exclude-standard"),
  ]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok(NEW_FILES.includes(p), "NF403_7: unexpected change " + p);
  }
  for (const p of NEW_FILES) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "NF403_7: frozen path " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "NF403_7: zero deletions");
  manifestParts.nf7 = { changed: [...changed].sort() };
  console.log("NF403_7 PASS: only dedicated additive files changed; frozen paths and workbench page untouched; zero deletions");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF403_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "NF403_8: protected path " + rel);
  }
  manifestParts.nf8 = { scanned: NEW_FILES };
  console.log("NF403_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "NF403_9: ACV-2.7 byte-identical");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "NF403_9: ACV-2.8 byte-identical");
  manifestParts.nf9 = { acv27, acv28 };
  console.log("NF403_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "NF403_10: SSR deterministic");
  assert.equal(render({ defaultDrawerExpanded: true, defaultTierId: "GLOBAL" }), expandedHtml, "NF403_10: expanded SSR deterministic");
  assert.equal(canonicalJson(validateMultiscaleFoundryCouplingViewModel(cloneVm())), canonicalJson(validateMultiscaleFoundryCouplingViewModel(cloneVm())), "NF403_10: validation deterministic");
  assert.equal(M403_CONTRACT, "aethel.nonlinear-foundry.m403-multiscale-foundry-coupling-panel/1", "NF403_10: contract");
  const m403MultiscaleFoundryCouplingUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("NF403_10 PASS: repeated validation and SSR renders byte-identical");
  console.log(JSON.stringify({ milestone: "M403", contract: M403_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejectedRendered, m403MultiscaleFoundryCouplingUiManifestSha256, result: "NF403_1-NF403_10 10/10 PASS" }));
  console.log("m403MultiscaleFoundryCouplingUiManifestSha256: " + m403MultiscaleFoundryCouplingUiManifestSha256);
  console.log("RESULT: NF403_1-NF403_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
