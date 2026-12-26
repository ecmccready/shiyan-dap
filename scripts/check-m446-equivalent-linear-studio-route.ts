/**
 * M446 verification suite (EL446_1-EL446_10): Equivalent-Linear Studio Mount and dedicated route.
 * PR 19 of 20 in the M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import EquivalentLinearStudioMount, {
  EL_API_ROUTE,
  EL_HONESTY_FOOTER,
  EL_LOADING_TEXT,
  EL_PAYLOAD_CONTRACT,
  EL_TABS,
  EL_UNAVAILABLE_TITLE,
  EquivalentLinearStudioFrame,
  EquivalentLinearStudioMount as NamedMount,
  M446_CONTRACT,
  M446_ROUTE_PATH,
  readEquivalentLinearApiResponse,
  validateEquivalentLinearStudioPayload,
} from "../src/components/equivalent-linear-material/EquivalentLinearStudioMount";
import EquivalentLinearStudioPage from "../src/app/workbench/equivalent-linear/page";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/equivalent-linear-material/EquivalentLinearStudioMount.tsx";
const PAGE = "src/app/workbench/equivalent-linear/page.tsx";
const CHECK = "scripts/check-m446-equivalent-linear-studio-route.ts";
const NEW_FILES = [COMPONENT, PAGE, CHECK];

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

const ROOT_FIXTURE = "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27";

function pendingPayload(): Json {
  return {
    ok: true,
    contract: EL_PAYLOAD_CONTRACT,
    boundaries: {
      liveExecutionSubstrate: "CPU_LIVE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      canOverrideCpuGate: false,
      acquisitionGateStatus: "LOCKED_0_OF_5",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalBoardStatus: "needs real board",
      noExternalCeilingAssumed: true,
    },
    material: {
      classes: ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"].map((classId) => ({
        classId,
        status: "PENDING_OPEN_PR",
        kneeCount: null,
        regimeCount: null,
        secantEffectiveModulus: null,
        localTangentRadius: null,
      })),
    },
    scoreboard: {
      rows: [
        { rowId: "ALL_HELD_OUT_INTERIOR", pureLinearRmse: 0.177654606771, globalNonlinearRmse: 0.05866316 },
        { rowId: "matrix-mult", pureLinearRmse: 0.210777765557, globalNonlinearRmse: 0.04686037467 },
        { rowId: "memory-hierarchy", pureLinearRmse: 0.034480763814, globalNonlinearRmse: 0.072759808532 },
        { rowId: "interconnect-network", pureLinearRmse: 0.144822182706, globalNonlinearRmse: 0.053288115306 },
        { rowId: "llm-inference-runtime", pureLinearRmse: 0.214480005561, globalNonlinearRmse: 0.062071875886 },
      ].map((r) => ({ ...r, equivalentLinearStatus: "PENDING_OPEN_PR", equivalentLinearRmse: null, promotionBadge: "PENDING" })),
    },
    recursiveSelf: {
      epochs: ["T_0", "T_1", "T_2", "T_3", "T_4", "T_5"].map((epochId) => ({ epochId, status: "PENDING_OPEN_PR", decision: null })),
      lineageStatus: "PENDING_OPEN_PR",
      merkleRootSha256: null,
    },
  };
}

function recordedPayload(): Json {
  const p = pendingPayload();
  ((p.material as Json).classes as Json[]).forEach((c, i) => {
    c.status = "RECORDED";
    c.kneeCount = i;
    c.regimeCount = i + 1;
    c.secantEffectiveModulus = 0.5 + i;
    c.localTangentRadius = 0.25;
  });
  const rows = (p.scoreboard as Json).rows as Json[];
  rows[2].equivalentLinearStatus = "RECORDED";
  rows[2].equivalentLinearRmse = 0.01;
  rows[2].promotionBadge = "PROMOTED";
  rows[0].equivalentLinearStatus = "RECORDED";
  rows[0].equivalentLinearRmse = 0.07;
  rows[0].promotionBadge = "NOT_PROMOTED";
  const epochs = (p.recursiveSelf as Json).epochs as Json[];
  const decisions = ["BASELINE_INCUMBENT", "ROLLED_BACK_REGRESSION", "PROMOTED_VERIFIED_JOINT_GAIN", "ROLLED_BACK_NO_STRICT_JOINT_GAIN", "ROLLED_BACK_NO_STRICT_JOINT_GAIN", "PROMOTED_VERIFIED_JOINT_GAIN"];
  epochs.forEach((e, i) => {
    e.status = "RECORDED";
    e.decision = decisions[i];
  });
  (p.recursiveSelf as Json).lineageStatus = "RECORDED";
  (p.recursiveSelf as Json).merkleRootSha256 = ROOT_FIXTURE;
  return p;
}

function clone(v: Json): Json {
  return JSON.parse(JSON.stringify(v)) as Json;
}

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};

  const source = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.ok(source.startsWith('"use client";'), "EL446_1: use client");
  const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "EL446_1: react-only");
  assert.equal(NamedMount, EquivalentLinearStudioMount);
  assert.equal(M446_CONTRACT, "aethel.equivalent-linear-material.m446-equivalent-linear-studio-route/1");
  assert.equal(EL_API_ROUTE, "/api/v1/orchestrator/equivalent-linear-material");
  assert.ok(source.includes('cache: EL_FETCH_CACHE') && source.includes('"no-store"'), "EL446_1: no-store fetch");
  assert.ok(source.includes("AbortController"), "EL446_1: abort controller");
  manifestParts.el1 = { imports };
  console.log("EL446_1 PASS: use client, react-only imports, no-store fetch of the read-only studio API");

  const pageSource = readFileSync(path.join(ROOT, PAGE), "utf8");
  assert.ok(pageSource.includes('from "@/components/equivalent-linear-material/EquivalentLinearStudioMount"'), "EL446_2: page imports mount");
  assert.ok(pageSource.includes("<EquivalentLinearStudioMount />"), "EL446_2: page renders mount");
  assert.equal(M446_ROUTE_PATH, "/workbench/equivalent-linear");
  const pageHtml = renderToStaticMarkup(createElement(EquivalentLinearStudioPage));
  assert.ok(pageHtml.includes("data-equivalent-linear-route"), "EL446_2: route marker");
  assert.ok(pageHtml.includes('data-el-state="loading"'), "EL446_2: SSR loading state");
  assert.ok(visibleText(pageHtml).includes(EL_LOADING_TEXT), "EL446_2: loading text");
  for (const t of EL_TABS) assert.ok(pageHtml.includes('data-el-tab="' + t + '"'), "EL446_2: tab " + t);
  assert.ok(visibleText(pageHtml).includes(EL_HONESTY_FOOTER), "EL446_2: honesty footer");
  assert.ok(!/data-el-material-class=|data-el-score-row=|data-el-epoch=/.test(pageHtml), "EL446_2: no figures before confirmation");
  manifestParts.el2 = { pageSha: sha256(pageHtml) };
  console.log("EL446_2 PASS: dedicated /workbench/equivalent-linear route renders the mount in a calm loading state with three tabs and the honesty footer");

  const pending = validateEquivalentLinearStudioPayload(pendingPayload());
  assert.equal(pending.ok, true, "EL446_3: pending payload accepted");
  const recorded = validateEquivalentLinearStudioPayload(recordedPayload());
  assert.equal(recorded.ok, true, "EL446_3: recorded payload accepted");
  assert.equal(readEquivalentLinearApiResponse(false, pendingPayload()).ok, false, "EL446_3: non-200 rejected");
  assert.equal(readEquivalentLinearApiResponse(true, null).ok, false, "EL446_3: empty body rejected");
  if (pending.ok) {
    const html = renderToStaticMarkup(createElement(EquivalentLinearStudioFrame, { status: "ready", model: pending.model }));
    assert.ok(html.includes('data-el-state="ready"'));
    assert.equal((html.match(/data-el-material-class=/g) ?? []).length, 4);
    assert.ok(visibleText(html).includes("Pending"));
    manifestParts.el3 = { pendingSha: sha256(html) };
  }
  if (recorded.ok) {
    const score = renderToStaticMarkup(createElement(EquivalentLinearStudioFrame, { status: "ready", model: recorded.model, initialTab: "scoreboard" }));
    assert.ok(score.includes('data-el-promotion="PROMOTED"') && score.includes('data-el-promotion="NOT_PROMOTED"'));
    const self = renderToStaticMarkup(createElement(EquivalentLinearStudioFrame, { status: "ready", model: recorded.model, initialTab: "recursive_self" }));
    assert.equal((self.match(/data-el-epoch=/g) ?? []).length, 6);
    assert.ok(visibleText(self).includes(ROOT_FIXTURE));
    manifestParts.el3b = { scoreSha: sha256(score), selfSha: sha256(self) };
  }
  const unavailable = renderToStaticMarkup(createElement(EquivalentLinearStudioFrame, { status: "unavailable", model: null }));
  assert.ok(unavailable.includes('data-el-state="unavailable"') && visibleText(unavailable).includes(EL_UNAVAILABLE_TITLE));
  assert.ok(!/data-el-material-class=|data-el-score-row=|data-el-epoch=/.test(unavailable));
  assert.ok(visibleText(unavailable).includes(EL_HONESTY_FOOTER));
  const readyWithoutModel = renderToStaticMarkup(createElement(EquivalentLinearStudioFrame, { status: "ready", model: null }));
  assert.ok(readyWithoutModel.includes('data-el-state="unavailable"'), "EL446_3: ready without model fails closed");
  console.log("EL446_3 PASS: valid pending and recorded payloads render their tabs; unavailable and modelless states show no figures");

  const cases: { id: string; input: unknown }[] = [];
  const mut = (f: (v: Json) => void, base: () => Json = pendingPayload): Json => { const v = clone(base()); f(v); return v; };
  const bnd = (v: Json): Json => v.boundaries as Json;
  const mat = (v: Json): Json[] => (v.material as Json).classes as Json[];
  const rows = (v: Json): Json[] => (v.scoreboard as Json).rows as Json[];
  const eps = (v: Json): Json[] => (v.recursiveSelf as Json).epochs as Json[];
  cases.push({ id: "missing", input: null });
  cases.push({ id: "undefined", input: undefined });
  cases.push({ id: "array", input: [] });
  cases.push({ id: "not-ok", input: mut((v) => { v.ok = false; }) });
  cases.push({ id: "contract", input: mut((v) => { v.contract = "aethel.virtual-gpu-trajectory.m422-virtual-gpu-trajectory-studio-api/1"; }) });
  cases.push({ id: "boundaries-missing", input: mut((v) => { delete v.boundaries; }) });
  cases.push({ id: "override", input: mut((v) => { bnd(v).canOverrideCpuGate = true; }) });
  cases.push({ id: "substrate", input: mut((v) => { bnd(v).liveExecutionSubstrate = "GPU_LIVE"; }) });
  cases.push({ id: "vs-live", input: mut((v) => { bnd(v).virtualSiliconStatus = "LIVE"; }) });
  cases.push({ id: "acq-open", input: mut((v) => { bnd(v).acquisitionGateStatus = "OPEN"; }) });
  cases.push({ id: "savings", input: mut((v) => { bnd(v).customerSavingsStatus = "MEASURED"; }) });
  cases.push({ id: "board", input: mut((v) => { bnd(v).physicalBoardStatus = "ready"; }) });
  cases.push({ id: "ceiling", input: mut((v) => { bnd(v).noExternalCeilingAssumed = false; }) });
  cases.push({ id: "material-missing", input: mut((v) => { delete v.material; }) });
  cases.push({ id: "material-dropped", input: mut((v) => { mat(v).pop(); }) });
  cases.push({ id: "material-order", input: mut((v) => { const a = mat(v); [a[0], a[1]] = [a[1], a[0]]; }) });
  cases.push({ id: "material-pending-figures", input: mut((v) => { mat(v)[0].kneeCount = 2; }) });
  cases.push({ id: "material-status", input: mut((v) => { mat(v)[0].status = "SIMULATED"; }) });
  cases.push({ id: "regime-count", input: mut((v) => { mat(v)[1].regimeCount = 5; }, recordedPayload) });
  cases.push({ id: "secant-negative", input: mut((v) => { mat(v)[1].secantEffectiveModulus = -1; }, recordedPayload) });
  cases.push({ id: "radius-nan", input: mut((v) => { mat(v)[1].localTangentRadius = Number.NaN; }, recordedPayload) });
  cases.push({ id: "scoreboard-missing", input: mut((v) => { delete v.scoreboard; }) });
  cases.push({ id: "score-pending-figure", input: mut((v) => { rows(v)[0].equivalentLinearRmse = 0.01; }) });
  cases.push({ id: "score-pending-promoted", input: mut((v) => { rows(v)[0].promotionBadge = "PROMOTED"; }) });
  cases.push({ id: "linear-negative", input: mut((v) => { rows(v)[1].pureLinearRmse = -0.1; }) });
  cases.push({ id: "unsupported-promotion-linear-only", input: mut((v) => { rows(v)[2].equivalentLinearRmse = 0.05; }, recordedPayload) });
  cases.push({ id: "unsupported-promotion-neither", input: mut((v) => { rows(v)[0].promotionBadge = "PROMOTED"; }, recordedPayload) });
  cases.push({ id: "recorded-no-figure", input: mut((v) => { rows(v)[2].equivalentLinearRmse = null; }, recordedPayload) });
  cases.push({ id: "self-missing", input: mut((v) => { delete v.recursiveSelf; }) });
  cases.push({ id: "epoch-dropped", input: mut((v) => { eps(v).pop(); }) });
  cases.push({ id: "epoch-pending-decision", input: mut((v) => { eps(v)[1].decision = "PROMOTED_VERIFIED_JOINT_GAIN"; }) });
  cases.push({ id: "t0-not-baseline", input: mut((v) => { eps(v)[0].decision = "PROMOTED_VERIFIED_JOINT_GAIN"; }, recordedPayload) });
  cases.push({ id: "rollback-inconsistent", input: mut((v) => { eps(v)[1].rolledBack = false; }, recordedPayload) });
  cases.push({ id: "promotion-unverified", input: mut((v) => { eps(v)[2].verifiedOnCpuLive = false; }, recordedPayload) });
  cases.push({ id: "pending-lineage-root", input: mut((v) => { (v.recursiveSelf as Json).merkleRootSha256 = ROOT_FIXTURE; }) });
  cases.push({ id: "root-invalid", input: mut((v) => { (v.recursiveSelf as Json).merkleRootSha256 = "xyz"; }, recordedPayload) });
  let rejected = 0;
  for (const c of cases) {
    const res = validateEquivalentLinearStudioPayload(c.input);
    assert.equal(res.ok, false, "EL446_4: should reject " + c.id);
    rejected += 1;
  }
  manifestParts.el4 = { cases: cases.map((c) => c.id), rejected };
  console.log("EL446_4 PASS: " + String(rejected) + "/" + String(cases.length) + " adversarial payloads rejected fail-closed");

  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "needs real board"]) {
    assert.ok(EL_HONESTY_FOOTER.includes(phrase), "EL446_5: phrase " + phrase);
  }
  assert.ok(visibleText(pageHtml).includes("SIMULATION_ONLY"));
  console.log("EL446_5 PASS: honesty footer and SIMULATION_ONLY badge surfaced on the route");

  const mountSsr = renderToStaticMarkup(createElement(EquivalentLinearStudioMount));
  assert.ok(mountSsr.includes('data-el-state="loading"'), "EL446_6: mount SSR loading");
  console.log("EL446_6 PASS: mount server render is the loading state");

  const changed = [...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")];
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "EL446_7: only dedicated files: " + unexpected.join(","));
  for (const f of changed) for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "EL446_7: frozen " + f);
  assert.equal(changed.includes("src/app/workbench/page.tsx"), false, "EL446_7: workbench page untouched");
  const mainPage = execSync("git show origin/main:src/app/workbench/page.tsx", { cwd: ROOT, encoding: "utf8" });
  assert.equal(readFileSync(path.join(ROOT, "src/app/workbench/page.tsx"), "utf8"), mainPage, "EL446_7: workbench page byte-identical");
  manifestParts.el7 = { changed: changed.filter((f) => f !== "tsconfig.tsbuildinfo") };
  console.log("EL446_7 PASS: purely additive; src/app/workbench/page.tsx byte-identical to origin/main");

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
    for (const re of banned) assert.equal(re.test(content), false, "EL446_8: banned in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "EL446_8: protected " + rel);
  }
  console.log("EL446_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })));
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })));
  manifestParts.el9 = { acv27, acv28 };
  console.log("EL446_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(renderToStaticMarkup(createElement(EquivalentLinearStudioPage)), pageHtml);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "EL446_10: under 15s");
  const m446EquivalentLinearStudioRouteManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("EL446_10 PASS: deterministic SSR; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log("m446EquivalentLinearStudioRouteManifestSha256: " + m446EquivalentLinearStudioRouteManifestSha256);
  console.log("RESULT: EL446_1-EL446_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
