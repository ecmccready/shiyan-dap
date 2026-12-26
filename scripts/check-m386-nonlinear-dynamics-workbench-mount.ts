/**
 * M386 verification suite (ND386_1-ND386_10): Additive /workbench Nonlinear Compute Dynamics Studio mount.
 * PR 19 of 20 in the M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import NonlinearComputeDynamicsStudioMount, {
  DYNAMICS_HONESTY_FOOTER,
  DYNAMICS_LOADING_TEXT,
  DYNAMICS_TABS,
  DYNAMICS_UNAVAILABLE_TITLE,
  M386_CONTRACT,
  NONLINEAR_DYNAMICS_API_ROUTE,
  NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT,
  NonlinearComputeDynamicsStudioMount as NamedMount,
  NonlinearDynamicsStudioFrame,
  readNonlinearDynamicsApiResponse,
  validateNonlinearDynamicsStudioPayload,
} from "../src/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount.tsx";
const CHECK = "scripts/check-m386-nonlinear-dynamics-workbench-mount.ts";
const PAGE = "src/app/workbench/page.tsx";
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

function ratio(observed: number, predicted: number, bound: number): Json {
  const residual = predicted - observed;
  return { observedCostRatio: observed, predictedCostRatio: predicted, residual, residualBound: bound, withinResidualBound: Math.abs(residual) <= bound + 1e-9, predictionMode: "SIMULATION_ONLY" };
}

function referencePayload(): Json {
  return {
    contract: NONLINEAR_DYNAMICS_PAYLOAD_CONTRACT,
    stateCoupling: {
      scales: [
        { label: "Workload", mode: "CPU_LIVE_GOVERNED" },
        { label: "Kernel", mode: "CPU_LIVE_GOVERNED" },
        { label: "Virtual Chip (SIMULATION_ONLY)", mode: "SIMULATION_ONLY" },
        { label: "Interconnect", mode: "CPU_LIVE_GOVERNED" },
        { label: "Autonomous Optimization", mode: "CPU_LIVE_GOVERNED" },
      ],
      stateVector: [
        { component: "C", value: 0.72 },
        { component: "M", value: 0.61 },
        { component: "B", value: 0.48 },
        { component: "L", value: 0.39 },
        { component: "P", value: 0.55 },
      ],
      quadraticDominanceOnset: 0.4,
      cliffThreshold: 0.8,
    },
    calibration: {
      classes: [
        { classId: "matrix-mult", ...ratio(59904 / 8847360, 0.0071, 0.002) },
        { classId: "memory-hierarchy", ...ratio(262144 / 1179648, 0.2315, 0.02) },
        { classId: "interconnect-network", ...ratio(917952 / 3670240, 0.2442, 0.02) },
        { classId: "llm-inference-runtime", ...ratio(1787904 / 39727104, 0.0468, 0.005) },
      ],
    },
    learn: {
      epochs: [
        { epochId: "E_0", incumbentValue: 5.1, decision: "BASELINE" },
        { epochId: "E_1", incumbentValue: 5.32, decision: "PROMOTED_VERIFIED_GAIN" },
        { epochId: "E_2", incumbentValue: 5.32, decision: "ROLLED_BACK_FAIL_CLOSED" },
        { epochId: "E_3", incumbentValue: 5.61, decision: "PROMOTED_VERIFIED_GAIN" },
        { epochId: "E_4", incumbentValue: 5.88, decision: "PROMOTED_VERIFIED_GAIN" },
        { epochId: "E_5", incumbentValue: 6.14, decision: "PROMOTED_VERIFIED_GAIN" },
      ],
      verifiedRollbackCount: 1,
    },
    boundaries: {
      liveExecutionSubstrate: "CPU_LIVE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      canOverrideCpuGate: false,
      acquisitionGateStatus: "LOCKED_0_OF_5",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalBoardStatus: "needs real board",
    },
  };
}

function run(): void {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedMount, NonlinearComputeDynamicsStudioMount, "ND386_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "ND386_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "ND386_1: react-only imports (no unmerged panel imports)");
  assert.ok(src.includes('fetch(NONLINEAR_DYNAMICS_API_ROUTE'), "ND386_1: fetch present");
  assert.equal(NONLINEAR_DYNAMICS_API_ROUTE, "/api/v1/orchestrator/nonlinear-compute-dynamics", "ND386_1: route");
  assert.ok(src.includes("cache: NONLINEAR_DYNAMICS_FETCH_CACHE"), "ND386_1: no-store fetch");
  assert.ok(src.includes('NONLINEAR_DYNAMICS_FETCH_CACHE = "no-store"'), "ND386_1: no-store constant");
  assert.ok(src.includes("new AbortController()"), "ND386_1: abort controller");
  manifestParts.nd1 = { imports, route: NONLINEAR_DYNAMICS_API_ROUTE };
  console.log("ND386_1 PASS: \"use client\", react-only self-contained mount fetching GET " + NONLINEAR_DYNAMICS_API_ROUTE + " with cache no-store");

  const pageDiff = execSync("git diff --numstat origin/main -- " + PAGE, { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(pageDiff, "3\t0\t" + PAGE, "ND386_2: workbench page +3/-0, got " + pageDiff);
  const page = readFileSync(path.join(ROOT, PAGE), "utf8");
  assert.equal(page.split('import NonlinearComputeDynamicsStudioMount from "@/components/nonlinear-compute-dynamics/NonlinearComputeDynamicsStudioMount";').length - 1, 1, "ND386_2: one import");
  assert.equal(page.split("<NonlinearComputeDynamicsStudioMount />").length - 1, 1, "ND386_2: one mount");
  assert.ok(page.indexOf("<NonlinearComputeDynamicsStudioMount />") > page.indexOf("<AgentWorkloadLoopStudioMount />"), "ND386_2: mounted after agent workload loop");
  for (const existing of ["<ComputeLoopWorkbenchMount />", "<ComputeProductWorkbenchMount />", "<AgentNativeProductLoopMount />", "<DistributedFabricStudioMount />", "<AgentWorkloadLoopStudioMount />", "<ProductionExecutionStackPanel />", "<VirtualCompetitivenessProofPanel />", "<WorkbenchEmergentCockpitPanel />", "<CustomerWorkloadRunner"]) {
    assert.ok(page.includes(existing), "ND386_2: existing panel untouched " + existing);
  }
  const added = execSync("git diff origin/main -- " + PAGE, { cwd: ROOT, encoding: "utf8" }).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
  assert.equal(added.length, 3, "ND386_2: exactly three added lines");
  manifestParts.nd2 = { pageDiff, added };
  console.log("ND386_2 PASS: additive +3/-0 mount in src/app/workbench/page.tsx after AgentWorkloadLoopStudioMount; all existing panels untouched");

  const ssrHtml = renderToStaticMarkup(createElement(NonlinearComputeDynamicsStudioMount));
  const ssrText = visibleText(ssrHtml);
  assert.ok(ssrHtml.includes('data-nonlinear-dynamics-state="loading"'), "ND386_3: SSR loading state");
  assert.ok(ssrText.includes(DYNAMICS_LOADING_TEXT), "ND386_3: loading text");
  for (const t of DYNAMICS_TABS) assert.ok(ssrHtml.includes('data-nonlinear-dynamics-tab-button="' + t + '"'), "ND386_3: tab " + t);
  assert.equal(/[0-9]/.test(ssrText.replace(DYNAMICS_HONESTY_FOOTER, "")), false, "ND386_3: loading body has no figures");
  assert.ok(ssrText.includes(DYNAMICS_HONESTY_FOOTER), "ND386_3: honesty footer");
  manifestParts.nd3 = { ssrSha: sha256(ssrHtml) };
  console.log("ND386_3 PASS: server-rendered mount is the calm loading state with three dynamics tabs, no figures, and the honesty footer");

  const payload = referencePayload();
  const valid = validateNonlinearDynamicsStudioPayload(payload);
  assert.equal(valid.ok, true, "ND386_4: reference payload validates " + (valid.ok ? "" : valid.code + " " + valid.detail));
  assert.ok(valid.ok);
  const tabShas: Record<string, string> = {};
  for (const t of DYNAMICS_TABS) {
    const html = renderToStaticMarkup(createElement(NonlinearDynamicsStudioFrame, { status: "ready", model: valid.model, activeTab: t }));
    assert.ok(html.includes('data-nonlinear-dynamics-state="ready"'), "ND386_4: ready " + t);
    assert.ok(html.includes('data-nonlinear-dynamics-panel="' + t + '"'), "ND386_4: panel " + t);
    assert.ok(visibleText(html).includes(DYNAMICS_HONESTY_FOOTER), "ND386_4: footer " + t);
    if (t === "state_coupling") {
      for (const label of ["Workload", "Kernel", "Virtual Chip (SIMULATION_ONLY)", "Interconnect", "Autonomous Optimization"]) assert.ok(html.includes('data-nonlinear-dynamics-scale="' + label + '"'), "ND386_4: scale " + label);
      assert.ok(visibleText(html).includes("X(t) = [C, M, B, L, P]"), "ND386_4: state vector");
    }
    if (t === "blackwell_calibration") {
      for (const c of ["matrix-mult", "memory-hierarchy", "interconnect-network", "llm-inference-runtime"]) assert.ok(html.includes('data-nonlinear-dynamics-class="' + c + '"'), "ND386_4: class " + c);
      assert.ok(visibleText(html).includes("Zero GPU claim"), "ND386_4: zero GPU claim");
    }
    if (t === "predict_execute_learn") {
      for (const e of ["E_0", "E_1", "E_2", "E_3", "E_4", "E_5"]) assert.ok(html.includes('data-nonlinear-dynamics-epoch="' + e + '"'), "ND386_4: epoch " + e);
      assert.ok(visibleText(html).includes("5.10 → 6.14"), "ND386_4: trajectory");
    }
    tabShas[t] = sha256(html);
  }
  manifestParts.nd4 = { tabShas, payloadSha: sha256(canonicalJson(payload)) };
  console.log("ND386_4 PASS: ready frame renders all three tabs (state & coupling, Blackwell-reference calibration, predict-execute-learn) from a validated payload");

  type Case = { name: string; ok: boolean; body: unknown; code: string };
  const cases: Case[] = [];
  const mutate = (name: string, code: string, fn: (v: Json) => void): void => {
    const v = JSON.parse(JSON.stringify(payload)) as Json;
    fn(v);
    cases.push({ name, ok: true, body: v, code });
  };
  cases.push({ name: "non-200", ok: false, body: payload, code: "REJECTED_NON_200" });
  cases.push({ name: "404 body", ok: false, body: { error: "not found" }, code: "REJECTED_NON_200" });
  cases.push({ name: "null", ok: true, body: null, code: "REJECTED_MISSING_DATA" });
  cases.push({ name: "string", ok: true, body: "x", code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "array", ok: true, body: [], code: "REJECTED_MALFORMED_DATA" });
  cases.push({ name: "empty", ok: true, body: {}, code: "REJECTED_UNKNOWN_CONTRACT" });
  mutate("contract", "REJECTED_UNKNOWN_CONTRACT", (v) => { v.contract = "other"; });
  mutate("boundaries missing", "REJECTED_BOUNDARY_DISHONEST", (v) => { delete v.boundaries; });
  mutate("override", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).canOverrideCpuGate = true; });
  mutate("vs live", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).virtualSiliconStatus = "LIVE"; });
  mutate("substrate", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).liveExecutionSubstrate = "GPU_LIVE"; });
  mutate("gate", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; });
  mutate("savings", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).customerSavingsStatus = "MEASURED"; });
  mutate("board", "REJECTED_BOUNDARY_DISHONEST", (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; });
  mutate("state missing", "REJECTED_SECTION_INVALID", (v) => { delete v.stateCoupling; });
  mutate("four scales", "REJECTED_SECTION_INVALID", (v) => { ((v.stateCoupling as Json).scales as unknown[]).pop(); });
  mutate("virtual chip live", "REJECTED_SECTION_INVALID", (v) => { ((v.stateCoupling as Json).scales as Json[])[2].mode = "CPU_LIVE_GOVERNED"; });
  mutate("state > 1", "REJECTED_SECTION_INVALID", (v) => { ((v.stateCoupling as Json).stateVector as Json[])[0].value = 1.5; });
  mutate("state NaN", "REJECTED_SECTION_INVALID", (v) => { ((v.stateCoupling as Json).stateVector as Json[])[1].value = Number.NaN; });
  mutate("cliff order", "REJECTED_SECTION_INVALID", (v) => { (v.stateCoupling as Json).cliffThreshold = 0.3; });
  mutate("calibration missing", "REJECTED_SECTION_INVALID", (v) => { delete v.calibration; });
  mutate("three classes", "REJECTED_SECTION_INVALID", (v) => { ((v.calibration as Json).classes as unknown[]).pop(); });
  mutate("class order", "REJECTED_SECTION_INVALID", (v) => { const c = (v.calibration as Json).classes as Json[]; [c[0], c[1]] = [c[1], c[0]]; });
  mutate("residual wrong", "REJECTED_SECTION_INVALID", (v) => { ((v.calibration as Json).classes as Json[])[0].residual = 0.3; });
  mutate("within wrong", "REJECTED_SECTION_INVALID", (v) => { ((v.calibration as Json).classes as Json[])[0].withinResidualBound = false; });
  mutate("prediction live", "REJECTED_SECTION_INVALID", (v) => { ((v.calibration as Json).classes as Json[])[1].predictionMode = "CPU_LIVE"; });
  mutate("learn missing", "REJECTED_SECTION_INVALID", (v) => { delete v.learn; });
  mutate("five epochs", "REJECTED_SECTION_INVALID", (v) => { ((v.learn as Json).epochs as unknown[]).pop(); });
  mutate("not monotone", "REJECTED_SECTION_INVALID", (v) => { ((v.learn as Json).epochs as Json[])[4].incumbentValue = 5.0; });
  mutate("rollback not restored", "REJECTED_SECTION_INVALID", (v) => { ((v.learn as Json).epochs as Json[])[2].incumbentValue = 5.2; });
  mutate("rollback count", "REJECTED_SECTION_INVALID", (v) => { (v.learn as Json).verifiedRollbackCount = 0; });
  mutate("baseline misplaced", "REJECTED_SECTION_INVALID", (v) => { ((v.learn as Json).epochs as Json[])[1].decision = "BASELINE"; });

  const codes: Record<string, string> = {};
  const bannerShas = new Set<string>();
  let rejected = 0;
  for (const c of cases) {
    const res = readNonlinearDynamicsApiResponse(c.ok, c.body);
    assert.equal(res.ok, false, "ND386_5: " + c.name + " rejected");
    if (!res.ok) {
      assert.equal(res.code, c.code, "ND386_5: " + c.name + " code " + res.code);
      codes[c.name] = res.code;
    }
    const html = renderToStaticMarkup(createElement(NonlinearDynamicsStudioFrame, { status: "unavailable", model: null }));
    assert.ok(html.includes('data-nonlinear-dynamics-state="unavailable"'), "ND386_5: unavailable state");
    assert.ok(visibleText(html).includes(DYNAMICS_UNAVAILABLE_TITLE), "ND386_5: unavailable title");
    assert.equal(/[0-9]/.test(visibleText(html).replace(DYNAMICS_HONESTY_FOOTER, "")), false, "ND386_5: unavailable body zero-digit");
    bannerShas.add(sha256(html));
    rejected += 1;
  }
  const readyNull = renderToStaticMarkup(createElement(NonlinearDynamicsStudioFrame, { status: "ready", model: null }));
  assert.ok(readyNull.includes('data-nonlinear-dynamics-state="unavailable"'), "ND386_5: ready without model fails closed");
  assert.equal(bannerShas.size, 1, "ND386_5: identical banner");
  manifestParts.nd5 = { caseCount: cases.length, rejected, codes, bannerSha: [...bannerShas][0] };
  console.log("ND386_5 PASS: " + rejected + "/" + cases.length + " non-200, missing, malformed, dishonest, or inconsistent payloads rejected fail-closed with one calm unavailable banner");

  for (const phrase of ["CPU_LIVE sole live substrate", "Virtual Silicon SIMULATION_ONLY", "canOverrideCpuGate: false", "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN", "needs real board"]) {
    assert.ok(DYNAMICS_HONESTY_FOOTER.includes(phrase), "ND386_6: footer phrase " + phrase);
    assert.ok(ssrText.includes(phrase), "ND386_6: SSR footer phrase " + phrase);
  }
  manifestParts.nd6 = { footer: DYNAMICS_HONESTY_FOOTER };
  console.log("ND386_6 PASS: honesty footer carries CPU_LIVE sole live substrate, SIMULATION_ONLY, canOverrideCpuGate: false, LOCKED (0 of 5), UNMEASURED_UNTIL_CUSTOMER_RUN, needs real board");

  const bannedPatterns: { label: string; re: RegExp }[] = [
    { label: "banned-l-word", re: new RegExp("\\blay" + "er\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
  ];
  const protectedPath = new RegExp("r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i");
  for (const rel of [...NEW_FILES, PAGE]) {
    const content = rel === PAGE ? added.join("\n") : readFileSync(path.join(ROOT, rel), "utf8");
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "ND386_7: pattern " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "ND386_7: protected path " + rel);
  }
  const regressionMode = process.env.AETHEL_MILESTONE_REGRESSION === "1";
  const changed = new Set<string>([
    ...gitLines("diff --name-only origin/main").filter((p) => p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
    ...gitLines("ls-files --others --exclude-standard").filter((p) => !p.startsWith(".next/") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changed) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "ND386_7: protected path " + p);
    assert.equal(protectedPath.test(p), false, "ND386_7: protected-path regex " + p);
  }
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "ND386_7: zero deletions");
  if (!regressionMode) {
    for (const p of changed) assert.ok([...NEW_FILES, PAGE].includes(p), "ND386_7: unexpected change " + p);
    for (const f of [...NEW_FILES, PAGE]) assert.ok(changed.has(f), "ND386_7: expected change missing " + f);
  }
  manifestParts.nd7 = { files: [...NEW_FILES, PAGE] };
  console.log("ND386_7 PASS: zero banned terms, zero escape types, protected paths clean, zero deletions; changed vs origin/main: " + ([...changed].sort().join(", ") || "(none)"));

  const acvChanged = gitLines("diff --name-only origin/main -- scripts/check-acv-2-7-scp.ts scripts/check-acv-2-8-predictive.ts");
  assert.equal(acvChanged.length, 0, "ND386_8: sealed ACV scripts untouched");
  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "ND386_8: ACV-2.7 byte-identical to origin/main");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "ND386_8: ACV-2.8 byte-identical to origin/main");
  manifestParts.nd8 = { acv27, acv28 };
  console.log("ND386_8 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(renderToStaticMarkup(createElement(NonlinearComputeDynamicsStudioMount)), ssrHtml, "ND386_9: SSR deterministic");
  assert.equal(canonicalJson(validateNonlinearDynamicsStudioPayload(referencePayload())), canonicalJson(valid), "ND386_9: validation deterministic");
  manifestParts.nd9 = { deterministic: true };
  console.log("ND386_9 PASS: repeated SSR render and payload validation byte-identical");

  assert.equal(M386_CONTRACT, "aethel.nonlinear-compute-dynamics.m386-nonlinear-dynamics-workbench-mount/1", "ND386_10: contract");
  const m386NonlinearDynamicsWorkbenchMountManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("ND386_10 PASS: manifest sealed");
  console.log(JSON.stringify({ milestone: "M386", contract: M386_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m386NonlinearDynamicsWorkbenchMountManifestSha256, result: "ND386_1-ND386_10 10/10 PASS" }));
  console.log("m386NonlinearDynamicsWorkbenchMountManifestSha256: " + m386NonlinearDynamicsWorkbenchMountManifestSha256);
  console.log("RESULT: ND386_1-ND386_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
