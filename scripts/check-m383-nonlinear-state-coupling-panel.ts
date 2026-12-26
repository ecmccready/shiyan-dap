/**
 * M383 verification suite (ND383_1-ND383_10): Nonlinear State & Coupling Panel.
 * PR 16 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import NonlinearStateCouplingPanel, {
  LOADING_TITLE,
  M383_CONTRACT,
  M383_REFERENCE_VIEW_MODEL,
  NONLINEAR_STATE_HONESTY_FOOTER,
  NonlinearStateCouplingPanel as NamedPanel,
  SCALE_IDS,
  UNAVAILABLE_TITLE,
  classifyContentionRegime,
  validateNonlinearStateCouplingViewModel,
  type NonlinearStateCouplingPanelProps,
} from "../src/components/nonlinear-compute-dynamics/NonlinearStateCouplingPanel";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-compute-dynamics/NonlinearStateCouplingPanel.tsx";
const CHECK = "scripts/check-m383-nonlinear-state-coupling-panel.ts";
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

function render(props: NonlinearStateCouplingPanelProps): string {
  return renderToStaticMarkup(createElement(NonlinearStateCouplingPanel, props));
}

function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#xB2;/g, "²")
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
  return JSON.parse(JSON.stringify(M383_REFERENCE_VIEW_MODEL)) as Json;
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, NonlinearStateCouplingPanel, "ND383_1: default and named export agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "ND383_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "ND383_1: react-only imports");
  assert.equal(/node:/.test(src), false, "ND383_1: no node imports");
  manifestParts.nd1 = { imports };
  console.log("ND383_1 PASS: \"use client\" directive and react-only imports");

  const base = cloneVm();
  const valid = validateNonlinearStateCouplingViewModel(base);
  assert.equal(valid.ok, true, "ND383_2: reference view model validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m383-state="ready"/, "ND383_2: ready state");
  for (const label of ["Workload", "Kernel", "Virtual Chip (SIMULATION_ONLY)", "Interconnect", "Autonomous Optimization"]) {
    assert.ok(readyText.includes(label), "ND383_2: scale " + label);
  }
  for (const id of SCALE_IDS) assert.ok(readyHtml.includes('data-m383-scale-option="' + id + '"'), "ND383_2: scale option " + id);
  assert.ok(readyText.includes("X(t) = [C, M, B, L, P]"), "ND383_2: state vector label");
  for (const c of ["C", "M", "B", "L", "P"]) assert.ok(readyHtml.includes('data-m383-state-component="' + c + '"'), "ND383_2: component " + c);
  assert.ok(readyText.includes("dX/dt = F(X, U) + K(X)"), "ND383_2: dynamics equation");
  assert.ok(readyText.includes("Virtual Chip · SIMULATION_ONLY"), "ND383_2: virtual chip badge");
  const perScale: Record<string, string> = {};
  for (const id of SCALE_IDS) {
    const html = render({ defaultScaleId: id });
    assert.ok(html.includes('data-m383-scale-detail="' + id + '"'), "ND383_2: selected scale " + id);
    if (id === "virtual_chip") assert.ok(html.includes("data-m383-scale-sim-note"), "ND383_2: virtual chip simulation note");
    perScale[id] = sha256(html);
  }
  manifestParts.nd2 = { readySha: sha256(readyHtml), perScale, viewModelSha: sha256(canonicalJson(base)) };
  console.log("ND383_2 PASS: ready SSR shows five scales, X(t) = [C, M, B, L, P], dynamics equation, and Virtual Chip SIMULATION_ONLY badge");

  const cliff = base.contentionCliff as Json;
  const a = Number(cliff.linearCoefficient);
  const k = Number(cliff.quadraticCoefficient);
  assert.ok(Math.abs(Number(cliff.quadraticDominanceOnset) - a / k) < 1e-12, "ND383_3: onset a/k");
  assert.ok(Math.abs(Number(cliff.cliffThreshold) - (2 * a) / k) < 1e-12, "ND383_3: cliff 2a/k");
  const samples = cliff.samples as Json[];
  const regimes = samples.map((s) => String(s.regime));
  assert.ok(regimes.includes("LINEAR_REGIME") && regimes.includes("QUADRATIC_DOMINANT") && regimes.includes("CONTENTION_CLIFF"), "ND383_3: all three regimes present");
  for (const s of samples) {
    const u = Number(s.utilization);
    assert.ok(Math.abs(Number(s.quadraticCoupling) - k * u * u) < 1e-12, "ND383_3: k*u^2");
    assert.equal(s.regime, classifyContentionRegime(u, a, k), "ND383_3: regime rule");
    assert.ok(readyHtml.includes('data-m383-cliff-sample="' + u.toFixed(2) + '"'), "ND383_3: sample rendered " + u);
  }
  assert.ok(readyText.includes("Quadratic u² contention cliff"), "ND383_3: cliff heading");
  assert.ok(readyHtml.includes('data-m383-cliff-threshold'), "ND383_3: threshold rendered");
  const expandedHtml = render({ defaultCliffExpanded: true });
  const expandedText = visibleText(expandedHtml);
  for (const t of ["K_MM", "K_BB", "K_LL", "K_MB", "K_BL", "K_CP"]) assert.ok(expandedHtml.includes('data-m383-coupling-term="' + t + '"'), "ND383_3: coupling " + t);
  assert.ok(expandedText.includes("Schwarzschild quadratic u² term, mathematical inspiration only"), "ND383_3: inspiration labelled");
  manifestParts.nd3 = { a, k, onset: cliff.quadraticDominanceOnset, cliffThreshold: cliff.cliffThreshold, regimes, expandedSha: sha256(expandedHtml) };
  console.log("ND383_3 PASS: quadratic u^2 contention samples, dominance onset a/k and cliff 2a/k verified; regimes " + regimes.join(", "));

  type Case = { name: string; input: unknown; code: string };
  const cases: Case[] = [];
  const mutate = (name: string, code: string, fn: (v: Json) => void): void => {
    const v = cloneVm();
    fn(v);
    cases.push({ name, input: v, code });
  };
  cases.push({ name: "null", input: null, code: "REJECTED_MISSING_DATA" });
  cases.push({ name: "string", input: "x", code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "array", input: [], code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "empty object", input: {}, code: "REJECTED_UNKNOWN_CONTRACT" });
  mutate("contract", "REJECTED_UNKNOWN_CONTRACT", (v) => { v.contract = "other"; });
  mutate("section", "REJECTED_MALFORMED_DATA", (v) => { v.section = "other"; });
  mutate("substrate gpu", "REJECTED_FABRICATED_SUBSTRATE", (v) => { v.substrate = "GPU_LIVE"; });
  mutate("substrate other", "REJECTED_NON_CPU_LIVE_SUBSTRATE", (v) => { v.substrate = "CPU_SIM"; });
  mutate("label", "REJECTED_MALFORMED_DATA", (v) => { v.recordLabel = "MEASURED"; });
  mutate("four scales", "REJECTED_SCALE_SET_MISMATCH", (v) => { (v.scales as unknown[]).pop(); });
  mutate("scale order", "REJECTED_SCALE_SET_MISMATCH", (v) => { const s = v.scales as Json[]; [s[0], s[1]] = [s[1], s[0]]; });
  mutate("scale label", "REJECTED_SCALE_SET_MISMATCH", (v) => { (v.scales as Json[])[0].label = "Jobs"; });
  mutate("virtual chip live", "REJECTED_VIRTUAL_CHIP_NOT_SIMULATION_ONLY", (v) => { (v.scales as Json[])[2].mode = "CPU_LIVE_GOVERNED"; });
  mutate("virtual chip not evidence", "REJECTED_VIRTUAL_CHIP_NOT_SIMULATION_ONLY", (v) => { (v.scales as Json[])[2].evidenceOnly = false; });
  mutate("state missing", "REJECTED_STATE_VECTOR_MISMATCH", (v) => { (v.stateVector as unknown[]).pop(); });
  mutate("state order", "REJECTED_STATE_VECTOR_MISMATCH", (v) => { const s = v.stateVector as Json[]; [s[0], s[4]] = [s[4], s[0]]; });
  mutate("state > 1", "REJECTED_STATE_OUT_OF_RANGE", (v) => { (v.stateVector as Json[])[0].value = 1.2; });
  mutate("state negative", "REJECTED_NEGATIVE_NUMBER", (v) => { (v.stateVector as Json[])[1].value = -0.1; });
  mutate("state NaN", "REJECTED_NON_FINITE_NUMBER", (v) => { (v.stateVector as Json[])[2].value = Number.NaN; });
  mutate("state inf", "REJECTED_NON_FINITE_NUMBER", (v) => { (v.stateVector as Json[])[3].value = Number.POSITIVE_INFINITY; });
  mutate("no coupling", "REJECTED_MALFORMED_COUPLING", (v) => { v.couplingTerms = []; });
  mutate("coupling kind", "REJECTED_MALFORMED_COUPLING", (v) => { (v.couplingTerms as Json[])[0].kind = "BILINEAR_CROSS"; });
  mutate("coupling unknown", "REJECTED_MALFORMED_COUPLING", (v) => { (v.couplingTerms as Json[])[3].left = "Q"; });
  mutate("coupling dup", "REJECTED_MALFORMED_COUPLING", (v) => { (v.couplingTerms as Json[])[1].termId = "K_MM"; });
  mutate("cliff missing", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { delete v.contentionCliff; });
  mutate("onset wrong", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { (v.contentionCliff as Json).quadraticDominanceOnset = 0.5; });
  mutate("threshold wrong", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { (v.contentionCliff as Json).cliffThreshold = 0.7; });
  mutate("inspiration claim", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { (v.contentionCliff as Json).inspiration = "PHYSICAL_MODEL"; });
  mutate("sample quadratic", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { ((v.contentionCliff as Json).samples as Json[])[2].quadraticCoupling = 0.1; });
  mutate("sample linear", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { ((v.contentionCliff as Json).samples as Json[])[1].linearDrift = 0.9; });
  mutate("sample regime", "REJECTED_REGIME_MISMATCH", (v) => { ((v.contentionCliff as Json).samples as Json[])[4].regime = "LINEAR_REGIME"; });
  mutate("sample order", "REJECTED_CLIFF_RULE_MISMATCH", (v) => { const s = (v.contentionCliff as Json).samples as Json[]; [s[0], s[1]] = [s[1], s[0]]; });
  mutate("sample u > 1", "REJECTED_STATE_OUT_OF_RANGE", (v) => { ((v.contentionCliff as Json).samples as Json[])[4].utilization = 1.5; });
  mutate("override", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).canOverrideCpuGate = true; });
  mutate("not evidence only", "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", (v) => { (v.boundaries as Json).virtualSiliconEvidenceOnly = false; });
  mutate("vs live", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).virtualSiliconStatus = "LIVE"; });
  mutate("gate open", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; });
  mutate("board ready", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; });
  mutate("gpu available", "REJECTED_FABRICATED_SUBSTRATE", (v) => { (v.boundaries as Json).gpuTpuStatus = "GPU_AVAILABLE"; });
  mutate("boundaries missing", "REJECTED_BOUNDARY_DISHONEST", (v) => { delete v.boundaries; });
  mutate("savings claimed", "REJECTED_ACHIEVED_SAVINGS_CLAIM", (v) => { (v.boundaries as Json).claimedAchievedSavings = true; });
  mutate("savings measured", "REJECTED_ACHIEVED_SAVINGS_CLAIM", (v) => { (v.boundaries as Json).customerSavingsStatus = "MEASURED"; });
  mutate("savings string", "REJECTED_ACHIEVED_SAVINGS_CLAIM", (v) => { (v.scales as Json[])[0].role = "SAVINGS_ACHIEVED"; });
  mutate("blackwell measured", "REJECTED_FABRICATED_SUBSTRATE", (v) => { (v.scales as Json[])[1].role = "BLACKWELL_MEASURED"; });

  const codes: Record<string, string> = {};
  let rejectedRendered = 0;
  const bannerShas = new Set<string>();
  for (const c of cases) {
    const res = validateNonlinearStateCouplingViewModel(c.input);
    assert.equal(res.ok, false, "ND383_4: " + c.name + " rejected");
    if (!res.ok) {
      assert.equal(res.code, c.code, "ND383_4: " + c.name + " code " + res.code);
      codes[c.name] = res.code;
    }
    const html = render({ viewModel: c.input });
    assert.ok(html.includes('data-m383-state="unavailable"'), "ND383_4: " + c.name + " renders unavailable");
    assert.ok(visibleText(html).includes(UNAVAILABLE_TITLE), "ND383_4: " + c.name + " unavailable title");
    assert.equal(/[0-9]/.test(visibleText(html)), false, "ND383_4: " + c.name + " zero-digit banner");
    bannerShas.add(sha256(html));
    rejectedRendered += 1;
  }
  assert.equal(bannerShas.size, 1, "ND383_4: identical calm banner");
  manifestParts.nd4 = { caseCount: cases.length, rejectedRendered, codes, bannerSha: [...bannerShas][0] };
  console.log("ND383_4 PASS: " + rejectedRendered + "/" + cases.length + " adversarial view models rejected with one calm zero-digit unavailable banner");

  const errorHtml = render({ error: true });
  const loadingHtml = render({ loading: true });
  assert.ok(errorHtml.includes('data-m383-state="unavailable"'), "ND383_5: error unavailable");
  assert.ok(loadingHtml.includes('data-m383-state="loading"'), "ND383_5: loading state");
  assert.ok(visibleText(loadingHtml).includes(LOADING_TITLE), "ND383_5: loading title");
  assert.equal(/[0-9]/.test(visibleText(errorHtml)), false, "ND383_5: error zero digits");
  assert.equal(/[0-9]/.test(visibleText(loadingHtml)), false, "ND383_5: loading zero digits");
  assert.equal(render({ loading: true, viewModel: base }), loadingHtml, "ND383_5: loading wins over data");
  manifestParts.nd5 = { errorSha: sha256(errorHtml), loadingSha: sha256(loadingHtml) };
  console.log("ND383_5 PASS: loading and error states render calm zero-digit banners");

  assert.ok(readyHtml.includes("data-m383-honesty-footer"), "ND383_6: footer present");
  assert.ok(readyText.includes(NONLINEAR_STATE_HONESTY_FOOTER), "ND383_6: footer exact");
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real board"]) {
    assert.ok(NONLINEAR_STATE_HONESTY_FOOTER.includes(phrase) || expandedText.includes(phrase), "ND383_6: honesty phrase " + phrase);
    assert.ok(readyText.includes(phrase) || expandedText.includes(phrase), "ND383_6: rendered honesty phrase " + phrase);
  }
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(expandedText.includes(phrase), "ND383_6: drawer phrase " + phrase);
  }
  assert.equal(render({ showHonestyFooter: false }).includes("data-m383-honesty-footer"), false, "ND383_6: footer can be hidden by mount");
  assert.equal(/GPU_LIVE|measured on (a )?GPU|Blackwell speedup/i.test(readyText + expandedText), false, "ND383_6: no GPU claim");
  manifestParts.nd6 = { footer: NONLINEAR_STATE_HONESTY_FOOTER };
  console.log("ND383_6 PASS: honesty footer and drawer carry CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate: false, LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

  const state = base.stateVector as Json[];
  for (const c of state) assert.ok(Number(c.value) >= 0 && Number(c.value) <= 1, "ND383_7: state in range");
  assert.equal((base.scales as unknown[]).length, 5, "ND383_7: five scales");
  manifestParts.nd7 = { state: state.map((c) => [c.componentId, c.value]), couplingCount: (base.couplingTerms as unknown[]).length };
  console.log("ND383_7 PASS: five-component state vector within [0, 1] and coupling terms well-formed");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND383_8: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "ND383_8: protected path " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND383_8: protected path " + p);
    assert.equal(protectedPath.test(p), false, "ND383_8: protected-path regex " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "ND383_8: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok(NEW_FILES.includes(p), "ND383_8: unexpected change " + p);
    for (const f of NEW_FILES) assert.ok(changed.has(f), "ND383_8: expected new file missing " + f);
  }
  manifestParts.nd8 = { files: NEW_FILES };
  console.log("ND383_8 PASS: zero banned terms, zero escape types, protected paths clean, zero deletions; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "ND383_9: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "ND383_9: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "ND383_9: ACV-2.8 byte-identical to origin/main");
  manifestParts.nd9 = { acv27, acv28 };
  console.log("ND383_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "ND383_10: SSR deterministic");
  assert.equal(render({ defaultCliffExpanded: true }), expandedHtml, "ND383_10: expanded SSR deterministic");
  assert.equal(canonicalJson(validateNonlinearStateCouplingViewModel(cloneVm())), canonicalJson(validateNonlinearStateCouplingViewModel(cloneVm())), "ND383_10: validation deterministic");
  const m383NonlinearStateCouplingUiManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("ND383_10 PASS: repeated validation and SSR renders byte-identical");
  console.log(JSON.stringify({ milestone: "M383", contract: M383_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejectedRendered, m383NonlinearStateCouplingUiManifestSha256, result: "ND383_1-ND383_10 10/10 PASS" }));
  console.log("m383NonlinearStateCouplingUiManifestSha256: " + m383NonlinearStateCouplingUiManifestSha256);
  console.log("RESULT: ND383_1-ND383_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
