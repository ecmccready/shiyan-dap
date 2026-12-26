/**
 * M443 verification suite (EL443_1-EL443_10): Piecewise-Linear & Secant-Modulus Virtual Material Panel.
 * PR 16 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PiecewiseSecantMaterialPanel, {
  LOADING_TITLE,
  M443_CONTRACT,
  M443_REFERENCE_VIEW_MODEL,
  MATERIAL_HONESTY_FOOTER,
  NO_KNEE_LABEL,
  PiecewiseSecantMaterialPanel as NamedPanel,
  UNAVAILABLE_TITLE,
  validatePiecewiseSecantMaterialViewModel,
  type PiecewiseSecantMaterialPanelProps,
} from "../src/components/equivalent-linear-material/PiecewiseSecantMaterialPanel";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/equivalent-linear-material/PiecewiseSecantMaterialPanel.tsx";
const CHECK = "scripts/check-m443-piecewise-secant-material-panel.ts";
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
  return JSON.parse(JSON.stringify(M443_REFERENCE_VIEW_MODEL)) as Json;
}

function render(props: PiecewiseSecantMaterialPanelProps): string {
  return renderToStaticMarkup(createElement(PiecewiseSecantMaterialPanel, props));
}

const r12 = (x: number): number => Math.round(x * 1e12) / 1e12;

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};

  // EL443_1: component purity and contract.
  const source = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(source.startsWith('"use client";'), "EL443_1: use client directive");
  const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "EL443_1: react-only imports");
  assert.equal(NamedPanel, PiecewiseSecantMaterialPanel, "EL443_1: default export");
  assert.equal(M443_CONTRACT, "aethel.equivalent-linear-material.m443-piecewise-secant-material-panel/1");
  manifestParts.el1 = { imports };
  console.log("EL443_1 PASS: use client, react-only imports, contract");

  // EL443_2: reference figures recomputed from live M393 CPU_LIVE probes.
  const m393 = runM393InteriorEstimator();
  assert.equal(m393.substrate, "CPU_LIVE");
  assert.equal(m393.allExactnessVerified, true);
  const derived: Json[] = [];
  for (const ref of M443_REFERENCE_VIEW_MODEL.classes) {
    const ps = m393.probes
      .filter((p) => p.classId === ref.classId && p.surfaceCoordinate > 0)
      .sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
    assert.ok(ps.every((p) => p.substrate === "CPU_LIVE"), "EL443_2: probes CPU_LIVE");
    const xs = ps.map((p) => p.surfaceCoordinate);
    const ys = ps.map((p) => p.liveCostRatio);
    const slopes: number[] = [];
    for (let i = 1; i < ps.length; i += 1) slopes.push(r12((ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1])));
    const knees: number[] = [];
    for (let i = 1; i < slopes.length; i += 1) {
      const a = slopes[i - 1];
      const b = slopes[i];
      const ratio = b / a;
      if (a * b < 0 || ratio < 0.4 || ratio > 2.5) knees.push(r12(xs[i]));
    }
    const bounds = [xs[0], ...knees, xs[xs.length - 1]];
    const regimes: { from: number; to: number; slope: number }[] = [];
    for (let k = 1; k < bounds.length; k += 1) {
      const i0 = xs.indexOf(bounds[k - 1]);
      const i1 = xs.indexOf(bounds[k]);
      regimes.push({ from: r12(bounds[k - 1]), to: r12(bounds[k]), slope: r12((ys[i1] - ys[i0]) / (xs[i1] - xs[i0])) });
    }
    let idx = Math.floor(ps.length / 2);
    while (knees.includes(r12(xs[idx]))) idx += 1;
    const op = xs[idx];
    const tangent = r12((ys[idx + 1] - ys[idx - 1]) / (xs[idx + 1] - xs[idx - 1]));
    const left = knees.filter((k) => k < op);
    const right = knees.filter((k) => k > op);
    const lo = left.length ? Math.max(...left) : xs[0];
    const hi = right.length ? Math.min(...right) : xs[xs.length - 1];
    const d = {
      classId: ref.classId,
      probeCount: ps.length,
      knees,
      regimes,
      operatingCoordinate: r12(op),
      operatingCostRatio: r12(ys[idx]),
      secantEffectiveModulus: r12((ys[0] - ys[idx]) / (op - xs[0])),
      localTangentSlope: tangent,
      localTangentRadius: r12(Math.min(op - lo, hi - op)),
    };
    assert.equal(ref.probeCount, d.probeCount, "EL443_2: probe count " + ref.classId);
    assert.deepEqual([...ref.knees], d.knees, "EL443_2: knees " + ref.classId);
    assert.equal(canonicalJson(ref.regimes), canonicalJson(d.regimes), "EL443_2: regimes " + ref.classId);
    assert.equal(ref.operatingCoordinate, d.operatingCoordinate, "EL443_2: operating " + ref.classId);
    assert.equal(ref.operatingCostRatio, d.operatingCostRatio, "EL443_2: cost " + ref.classId);
    assert.equal(ref.secantEffectiveModulus, d.secantEffectiveModulus, "EL443_2: secant " + ref.classId);
    assert.equal(ref.localTangentSlope, d.localTangentSlope, "EL443_2: tangent " + ref.classId);
    assert.equal(ref.localTangentRadius, d.localTangentRadius, "EL443_2: radius " + ref.classId);
    derived.push(d);
  }
  const mem = M443_REFERENCE_VIEW_MODEL.classes.find((c) => c.classId === "memory-hierarchy");
  assert.ok(mem && mem.knees.length === 0 && mem.regimes.length === 1, "EL443_2: memory-hierarchy is one linear regime");
  manifestParts.el2 = { derived, m393: m393.m393EstimatorManifestSha256 };
  console.log("EL443_2 PASS: reference knees, regimes, secant modulus, tangent and radius recomputed from live M393 CPU_LIVE probes");

  // EL443_3: SSR ready render.
  const readyHtml = render({});
  const text = visibleText(readyHtml);
  assert.ok(readyHtml.includes('data-m443-state="ready"'), "EL443_3: ready state");
  for (const c of M443_REFERENCE_VIEW_MODEL.classes) {
    assert.ok(readyHtml.includes('data-m443-class="' + c.classId + '"'), "EL443_3: row " + c.classId);
    assert.ok(text.includes(c.secantEffectiveModulus.toFixed(4)), "EL443_3: secant shown " + c.classId);
  }
  assert.ok(text.includes(NO_KNEE_LABEL), "EL443_3: no-knee label");
  assert.ok(text.includes("SIMULATION_ONLY"), "EL443_3: simulation label");
  manifestParts.el3 = { readySha: sha256(readyHtml) };
  console.log("EL443_3 PASS: SSR ready render shows all four classes, knees, secant modulus and tangent radius");

  // EL443_4: fail-closed loading, error, invalid.
  const loadingHtml = render({ loading: true });
  assert.ok(loadingHtml.includes('data-m443-state="loading"') && visibleText(loadingHtml).includes(LOADING_TITLE));
  const errorHtml = render({ error: true });
  assert.ok(errorHtml.includes('data-m443-state="unavailable"') && visibleText(errorHtml).includes(UNAVAILABLE_TITLE));
  for (const h of [loadingHtml, errorHtml]) {
    assert.ok(!/data-m443-class=/.test(h), "EL443_4: no class rows in fail-closed state");
    assert.ok(visibleText(h).includes(MATERIAL_HONESTY_FOOTER), "EL443_4: footer in fail-closed state");
  }
  console.log("EL443_4 PASS: loading and error states fail closed with no figures and keep the honesty footer");

  // EL443_5: adversarial rejection.
  const cases: { id: string; mutate: (v: Json) => unknown }[] = [];
  const cls = (v: Json, i: number): Json => (v.classes as Json[])[i];
  const bnd = (v: Json): Json => v.boundaries as Json;
  cases.push({ id: "missing", mutate: () => null });
  cases.push({ id: "undefined", mutate: () => undefined });
  cases.push({ id: "array", mutate: () => [] });
  cases.push({ id: "string", mutate: () => "x" });
  cases.push({ id: "contract", mutate: (v) => { v.contract = "other"; return v; } });
  cases.push({ id: "section", mutate: (v) => { v.section = "other"; return v; } });
  cases.push({ id: "substrate-gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; return v; } });
  cases.push({ id: "substrate-other", mutate: (v) => { v.substrate = "SIMULATION"; return v; } });
  cases.push({ id: "override", mutate: (v) => { bnd(v).canOverrideCpuGate = true; return v; } });
  cases.push({ id: "savings-claim", mutate: (v) => { bnd(v).claimedAchievedSavings = true; return v; } });
  cases.push({ id: "vs-live", mutate: (v) => { bnd(v).virtualSiliconStatus = "LIVE"; return v; } });
  cases.push({ id: "model-live", mutate: (v) => { bnd(v).equivalentLinearModelStatus = "CPU_LIVE"; return v; } });
  cases.push({ id: "gpu-available", mutate: (v) => { bnd(v).gpuTpuStatus = "AVAILABLE"; return v; } });
  cases.push({ id: "acq-open", mutate: (v) => { bnd(v).acquisitionGateStatus = "OPEN"; return v; } });
  cases.push({ id: "savings-measured", mutate: (v) => { bnd(v).customerSavingsStatus = "MEASURED"; return v; } });
  cases.push({ id: "board", mutate: (v) => { bnd(v).physicalBoardStatus = "ready"; return v; } });
  cases.push({ id: "ceiling", mutate: (v) => { bnd(v).noExternalCeilingAssumed = false; return v; } });
  cases.push({ id: "promotion-rule", mutate: (v) => { bnd(v).promotionRule = "ALWAYS"; return v; } });
  cases.push({ id: "evidence-only", mutate: (v) => { bnd(v).virtualSiliconEvidenceOnly = false; return v; } });
  cases.push({ id: "boundaries-missing", mutate: (v) => { delete v.boundaries; return v; } });
  cases.push({ id: "fabricated-blackwell", mutate: (v) => { cls(v, 0).note = "BLACKWELL_MEASURED"; return v; } });
  cases.push({ id: "fabricated-nested", mutate: (v) => { bnd(v).extra = ["TPU_LIVE"]; return v; } });
  cases.push({ id: "classes-missing", mutate: (v) => { delete v.classes; return v; } });
  cases.push({ id: "class-dropped", mutate: (v) => { (v.classes as Json[]).pop(); return v; } });
  cases.push({ id: "class-order", mutate: (v) => { const a = v.classes as Json[]; [a[0], a[1]] = [a[1], a[0]]; return v; } });
  cases.push({ id: "class-unknown", mutate: (v) => { cls(v, 2).classId = "quantum"; return v; } });
  cases.push({ id: "source", mutate: (v) => { cls(v, 1).source = "SIMULATED"; return v; } });
  cases.push({ id: "knee-added-memory", mutate: (v) => { cls(v, 1).knees = [0.5]; return v; } });
  cases.push({ id: "knee-removed", mutate: (v) => { cls(v, 0).knees = [0.25]; return v; } });
  cases.push({ id: "knee-shifted", mutate: (v) => { cls(v, 3).knees = [0.4, 0.666666666667]; return v; } });
  cases.push({ id: "knee-nan", mutate: (v) => { cls(v, 3).knees = [Number.NaN, 0.666666666667]; return v; } });
  cases.push({ id: "regime-slope", mutate: (v) => { ((cls(v, 1).regimes as Json[])[0]).slope = -0.5; return v; } });
  cases.push({ id: "regime-dropped", mutate: (v) => { (cls(v, 0).regimes as Json[]).pop(); return v; } });
  cases.push({ id: "regime-inf", mutate: (v) => { ((cls(v, 0).regimes as Json[])[0]).slope = Number.POSITIVE_INFINITY; return v; } });
  cases.push({ id: "secant-altered", mutate: (v) => { cls(v, 2).secantEffectiveModulus = 1.5; return v; } });
  cases.push({ id: "secant-string", mutate: (v) => { cls(v, 2).secantEffectiveModulus = "1.0"; return v; } });
  cases.push({ id: "tangent-altered", mutate: (v) => { cls(v, 3).localTangentSlope = 0.1; return v; } });
  cases.push({ id: "radius-altered", mutate: (v) => { cls(v, 0).localTangentRadius = 2; return v; } });
  cases.push({ id: "operating-altered", mutate: (v) => { cls(v, 0).operatingCoordinate = 1.25; return v; } });
  cases.push({ id: "probe-count", mutate: (v) => { cls(v, 1).probeCount = 44; return v; } });
  cases.push({ id: "domain", mutate: (v) => { cls(v, 1).domainTo = 2; return v; } });
  let rejected = 0;
  for (const c of cases) {
    const input = c.mutate(cloneVm());
    const res = validatePiecewiseSecantMaterialViewModel(input);
    assert.equal(res.ok, false, "EL443_5: should reject " + c.id);
    // An undefined viewModel prop means "use the reference"; only explicit invalid input renders unavailable.
    const html = render({ viewModel: input === undefined ? null : input });
    assert.ok(html.includes('data-m443-state="unavailable"'), "EL443_5: unavailable render " + c.id);
    assert.ok(!/data-m443-class=/.test(html), "EL443_5: no figures " + c.id);
    assert.ok(visibleText(html).includes(MATERIAL_HONESTY_FOOTER), "EL443_5: footer " + c.id);
    rejected += 1;
  }
  assert.equal(validatePiecewiseSecantMaterialViewModel(cloneVm()).ok, true, "EL443_5: reference accepted");
  assert.ok(cases.length >= 24, "EL443_5: at least 24 adversarial cases");
  manifestParts.el5 = { cases: cases.map((c) => c.id), rejected };
  console.log("EL443_5 PASS: " + String(rejected) + "/" + String(cases.length) + " adversarial inputs rejected fail-closed");

  // EL443_6: honesty footer on ready render and drawer.
  assert.ok(text.includes(MATERIAL_HONESTY_FOOTER), "EL443_6: footer");
  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(MATERIAL_HONESTY_FOOTER.includes(phrase), "EL443_6: footer phrase " + phrase);
  }
  const drawerHtml = render({ defaultDrawerExpanded: true });
  assert.ok(drawerHtml.includes("data-m443-drawer"), "EL443_6: drawer");
  assert.ok(visibleText(drawerHtml).includes("promoted only if it beats pure linear and global nonlinear"), "EL443_6: promotion rule");
  assert.ok(!/GPU_LIVE|BLACKWELL_MEASURED/.test(readyHtml), "EL443_6: no fabricated labels rendered");
  manifestParts.el6 = { footer: MATERIAL_HONESTY_FOOTER };
  console.log("EL443_6 PASS: honesty footer and promotion rule surfaced");

  // EL443_7: additive only, frozen paths untouched, workbench page untouched.
  const changed = [...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")];
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "EL443_7: only dedicated files changed: " + unexpected.join(","));
  for (const f of changed) for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "EL443_7: frozen path " + f);
  assert.equal(changed.includes("src/app/workbench/page.tsx"), false, "EL443_7: workbench page untouched");
  manifestParts.el7 = { changed: changed.filter((f) => f !== "tsconfig.tsbuildinfo") };
  console.log("EL443_7 PASS: purely additive, frozen paths and /workbench page untouched");

  // EL443_8: banned terms and protected paths.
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
    for (const re of banned) assert.equal(re.test(content), false, "EL443_8: banned term in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "EL443_8: protected path " + rel);
  }
  manifestParts.el8 = { scanned: NEW_FILES };
  console.log("EL443_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  // EL443_9: sealed ACV scripts unchanged.
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "EL443_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "EL443_9: ACV-2.8");
  manifestParts.el9 = { acv27, acv28 };
  console.log("EL443_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  // EL443_10: determinism and time.
  assert.equal(render({}), readyHtml, "EL443_10: deterministic");
  assert.equal(canonicalJson(validatePiecewiseSecantMaterialViewModel(cloneVm())), canonicalJson(validatePiecewiseSecantMaterialViewModel(cloneVm())));
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "EL443_10: under 15s, took " + String(elapsed));
  const m443PiecewiseSecantMaterialPanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("EL443_10 PASS: repeated SSR render and validation byte-identical; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log(JSON.stringify({ milestone: "M443", contract: M443_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m443PiecewiseSecantMaterialPanelManifestSha256, result: "EL443_1-EL443_10 10/10 PASS" }));
  console.log("m443PiecewiseSecantMaterialPanelManifestSha256: " + m443PiecewiseSecantMaterialPanelManifestSha256);
  console.log("RESULT: EL443_1-EL443_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
