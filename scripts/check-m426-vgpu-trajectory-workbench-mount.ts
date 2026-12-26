/**
 * M426 verification suite (VG426_1-VG426_10): Additive /workbench Virtual GPU Trajectory Studio mount.
 * PR 19 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import VirtualGpuTrajectoryStudioMount, {
  M426_CONTRACT,
  METRIC_IDS,
  VGPU_API_ROUTE,
  VGPU_HONESTY_FOOTER,
  VGPU_LOADING_TEXT,
  VGPU_PAYLOAD_CONTRACT,
  VGPU_TABS,
  VGPU_UNAVAILABLE_TITLE,
  VirtualGpuTrajectoryStudioFrame,
  VirtualGpuTrajectoryStudioMount as NamedMount,
  ZERO_GPU_CLAIM_BADGE,
  readVirtualGpuTrajectoryApiResponse,
  validateVirtualGpuTrajectoryStudioPayload,
} from "../src/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount";
import { runM393InteriorEstimator } from "../src/lib/nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { runM397RankComparator } from "../src/lib/nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount.tsx";
const CHECK = "scripts/check-m426-vgpu-trajectory-workbench-mount.ts";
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

function fixturePayload(): Json {
  return {
    ok: true,
    contract: VGPU_PAYLOAD_CONTRACT,
    boundaries: {
      liveExecutionSubstrate: "CPU_LIVE",
      virtualSiliconStatus: "SIMULATION_ONLY",
      canOverrideCpuGate: false,
      acquisitionGateStatus: "LOCKED_0_OF_5",
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
      physicalBoardStatus: "needs real board",
      noExternalCeilingAssumed: true,
    },
    gapClosure: {
      memoryHierarchy: { beforeSource: "M393", beforeNonlinearRmse: 0.072759808532, beforeLinearRmse: 0.034480763814, beforeVerdict: "LINEAR_LOWER_RMSE" },
      rankOrder: { beforeSource: "M397", beforeNonlinearKendall: 0.45, beforeLinearKendall: 0.566666666667, beforeVerdict: "LINEAR_RANKS_LIVE_BETTER" },
    },
    metricsPlane: {
      unitSystem: "VIRTUAL_GPU_SIMULATION_ONLY_MODEL_UNITS",
      physicalGpuClaimed: false,
      metrics: METRIC_IDS.map((id, i) => ({ metricId: id, status: "RECORDED", value: id === "virtualRooflineRidgeDistance" ? -0.2 : 0.3 + i * 0.1 })),
    },
    acquisitionAsset: {
      selfStatus: "RECORDED",
      selfEpochIds: ["V_0", "V_1", "V_2", "V_3", "V_4", "V_5"],
      playbookStatus: "RECORDED",
      verifiedPlaybookCount: 9,
      lineageStatus: "RECORDED",
      merkleRootSha256: "ea520c3ff4e25d6987055a7c80f4aad29c90063e3306cf6255d665c4b317ec27",
      dossierAcquisitionGate: "LOCKED_0_OF_5",
      dossierCustomerSavings: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    },
  };
}

function pendingPayload(): Json {
  const p = fixturePayload();
  (p.metricsPlane as Json).metrics = METRIC_IDS.map((id) => ({ metricId: id, status: "PENDING_OPEN_PR", value: null }));
  const a = p.acquisitionAsset as Json;
  a.selfStatus = "PENDING_OPEN_PR";
  a.selfEpochIds = null;
  a.playbookStatus = "PENDING_OPEN_PR";
  a.verifiedPlaybookCount = null;
  a.lineageStatus = "PENDING_OPEN_PR";
  a.merkleRootSha256 = null;
  return p;
}

function run(): void {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedMount, VirtualGpuTrajectoryStudioMount, "VG426_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "VG426_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "VG426_1: react-only imports");
  assert.ok(src.includes("fetch(VGPU_API_ROUTE"), "VG426_1: fetch present");
  assert.equal(VGPU_API_ROUTE, "/api/v1/orchestrator/virtual-gpu-trajectory", "VG426_1: route");
  assert.ok(src.includes("cache: VGPU_FETCH_CACHE"), "VG426_1: no-store fetch");
  assert.ok(src.includes('VGPU_FETCH_CACHE = "no-store"'), "VG426_1: no-store constant");
  assert.ok(src.includes("new AbortController()"), "VG426_1: abort controller");
  assert.equal(M426_CONTRACT, "aethel.virtual-gpu-trajectory.m426-vgpu-trajectory-workbench-mount/1");
  manifestParts.vg1 = { imports, route: VGPU_API_ROUTE };
  console.log("VG426_1 PASS: \"use client\", react-only self-contained mount fetching GET " + VGPU_API_ROUTE + " with cache no-store");

  const pageDiff = execSync("git diff --numstat origin/main -- " + PAGE, { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(pageDiff, "3\t0\t" + PAGE, "VG426_2: workbench page +3/-0, got " + pageDiff);
  const page = readFileSync(path.join(ROOT, PAGE), "utf8");
  assert.equal(page.split('import VirtualGpuTrajectoryStudioMount from "@/components/virtual-gpu-trajectory/VirtualGpuTrajectoryStudioMount";').length - 1, 1, "VG426_2: one import");
  assert.equal(page.split("<VirtualGpuTrajectoryStudioMount />").length - 1, 1, "VG426_2: one mount");
  const foundryAt = page.indexOf("<NonlinearFoundryStudioMount />");
  const vgpuAt = page.indexOf("<VirtualGpuTrajectoryStudioMount />");
  assert.ok(foundryAt > 0 && vgpuAt > foundryAt, "VG426_2: mounted after NonlinearFoundryStudioMount");
  assert.equal(page.slice(foundryAt, vgpuAt).includes("<"), true);
  assert.equal(/<\w/.test(page.slice(foundryAt + "<NonlinearFoundryStudioMount />".length, vgpuAt)), false, "VG426_2: directly after NonlinearFoundryStudioMount");
  for (const existing of ["<ComputeLoopWorkbenchMount />", "<ComputeProductWorkbenchMount />", "<AgentNativeProductLoopMount />", "<DistributedFabricStudioMount />", "<AgentWorkloadLoopStudioMount />", "<NonlinearComputeDynamicsStudioMount />", "<NonlinearFoundryStudioMount />"]) {
    assert.ok(page.includes(existing), "VG426_2: existing mount untouched " + existing);
  }
  manifestParts.vg2 = { pageDiff };
  console.log("VG426_2 PASS: additive +3/-0 mount in src/app/workbench/page.tsx directly after NonlinearFoundryStudioMount; existing mounts untouched");

  const ssrHtml = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioMount));
  const ssrText = visibleText(ssrHtml);
  assert.ok(ssrHtml.includes('data-vgpu-trajectory-state="loading"'), "VG426_3: SSR loading state");
  assert.ok(ssrText.includes(VGPU_LOADING_TEXT), "VG426_3: loading text");
  for (const t of VGPU_TABS) assert.ok(ssrHtml.includes('data-vgpu-trajectory-tab-button="' + t + '"'), "VG426_3: tab " + t);
  assert.equal(/\d/.test(ssrText.replace(VGPU_HONESTY_FOOTER, "")), false, "VG426_3: loading body has no figures");
  assert.ok(ssrText.includes(VGPU_HONESTY_FOOTER), "VG426_3: honesty footer");
  manifestParts.vg3 = { ssrSha: sha256(ssrHtml) };
  console.log("VG426_3 PASS: server-rendered mount is the calm loading state with three tabs, no figures, and the honesty footer");

  const unavailableHtml = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioFrame, { status: "unavailable", model: null }));
  assert.ok(unavailableHtml.includes('data-vgpu-trajectory-state="unavailable"'), "VG426_4: unavailable state");
  assert.ok(visibleText(unavailableHtml).includes(VGPU_UNAVAILABLE_TITLE), "VG426_4: unavailable title");
  assert.ok(visibleText(unavailableHtml).includes(VGPU_HONESTY_FOOTER), "VG426_4: footer");
  assert.equal(readVirtualGpuTrajectoryApiResponse(false, fixturePayload()).ok, false, "VG426_4: non-200 rejected");
  assert.equal(readVirtualGpuTrajectoryApiResponse(false, null).ok, false, "VG426_4: 404 empty body rejected");
  const readyNull = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioFrame, { status: "ready", model: null }));
  assert.ok(readyNull.includes('data-vgpu-trajectory-state="unavailable"'), "VG426_4: ready without model fails closed");
  assert.ok(visibleText(readyNull).includes(VGPU_HONESTY_FOOTER));
  manifestParts.vg4 = { unavailableSha: sha256(unavailableHtml) };
  console.log("VG426_4 PASS: non-200 (including an undeployed route), and ready-without-model render the calm unavailable banner with the honesty footer");

  const payload = fixturePayload();
  const valid = validateVirtualGpuTrajectoryStudioPayload(payload);
  assert.equal(valid.ok, true, "VG426_5: fixture payload accepted " + (valid.ok ? "" : valid.code + " " + valid.detail));
  const model = valid.ok ? valid.model : null;
  assert.ok(model !== null);
  const m393 = runM393InteriorEstimator();
  const n1 = m393.models.find((x) => x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  const l1 = m393.models.find((x) => x.modelId === "L1_TRAIN_SPLIT_LINEAR");
  assert.ok(n1 !== undefined && l1 !== undefined);
  const gapRows = (model as NonNullable<typeof model>).gapClosure.rows;
  assert.ok(Math.abs(gapRows[0].beforeNonlinear - (n1 as { heldOutRmseByClass: Readonly<Record<string, number>> }).heldOutRmseByClass["memory-hierarchy"]) < 1e-9, "VG426_5: memory nonlinear matches M393");
  assert.ok(Math.abs(gapRows[0].beforeLinear - (l1 as { heldOutRmseByClass: Readonly<Record<string, number>> }).heldOutRmseByClass["memory-hierarchy"]) < 1e-9, "VG426_5: memory linear matches M393");
  const m397 = runM397RankComparator();
  assert.ok(Math.abs(gapRows[1].beforeNonlinear - m397.nonlinearAccuracy.kendallTauVsLive) < 1e-9, "VG426_5: rank nonlinear matches M397");
  assert.ok(Math.abs(gapRows[1].beforeLinear - m397.linearAccuracy.kendallTauVsLive) < 1e-9, "VG426_5: rank linear matches M397");
  const tabHtml: string[] = [];
  for (const t of VGPU_TABS) {
    const html = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioFrame, { status: "ready", model, activeTab: t }));
    assert.ok(html.includes('data-vgpu-trajectory-state="ready"'), "VG426_5: ready " + t);
    assert.ok(html.includes('data-vgpu-trajectory-panel="' + t + '"'), "VG426_5: panel " + t);
    assert.ok(visibleText(html).includes(VGPU_HONESTY_FOOTER), "VG426_5: footer " + t);
    tabHtml.push(html);
  }
  const gapText = visibleText(tabHtml[0]);
  for (const f of ["0.0728", "0.0345", "0.4500", "0.5667", "Linear lower error", "Linear ranks live better"]) assert.ok(gapText.includes(f), "VG426_5: gap tab shows " + f);
  const metricsText = visibleText(tabHtml[1]);
  assert.ok(metricsText.includes(ZERO_GPU_CLAIM_BADGE), "VG426_5: zero GPU claim badge");
  assert.ok(metricsText.includes("-0.200"), "VG426_5: signed ridge distance rendered");
  assert.equal((tabHtml[1].match(/data-vgpu-metric="/g) ?? []).length, 5);
  const assetText = visibleText(tabHtml[2]);
  for (const f of ["V_0 → V_1 → V_2 → V_3 → V_4 → V_5", "9 verified entries", "LOCKED_0_OF_5", "UNMEASURED_UNTIL_CUSTOMER_RUN"]) assert.ok(assetText.includes(f), "VG426_5: asset tab shows " + f);
  manifestParts.vg5 = { tabs: tabHtml.map((h) => sha256(h)) };
  console.log("VG426_5 PASS: contract-conformant payload validates; gap figures match live M393/M397; all three ready tabs render with the honesty footer");

  const pending = validateVirtualGpuTrajectoryStudioPayload(pendingPayload());
  assert.equal(pending.ok, true, "VG426_6: pending payload accepted");
  const pm = pending.ok ? pending.model : null;
  const pendingMetrics = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioFrame, { status: "ready", model: pm, activeTab: "virtual_gpu_metrics" }));
  assert.equal((pendingMetrics.match(/data-vgpu-metric-status="PENDING_OPEN_PR"/g) ?? []).length, 5);
  const pendingAsset = renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioFrame, { status: "ready", model: pm, activeTab: "agent_acquisition_asset" }));
  assert.equal((pendingAsset.match(/data-vgpu-asset-status="PENDING_OPEN_PR"/g) ?? []).length, 3);
  manifestParts.vg6 = { pendingMetrics: sha256(pendingMetrics), pendingAsset: sha256(pendingAsset) };
  console.log("VG426_6 PASS: pending metric and asset sections render as Pending with no figures");

  const cases: { id: string; mutate: (v: Json) => void }[] = [
    { id: "ok-false", mutate: (v) => { v.ok = false; } },
    { id: "contract", mutate: (v) => { v.contract = "other"; } },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; } },
    { id: "substrate", mutate: (v) => { (v.boundaries as Json).liveExecutionSubstrate = "GPU_LIVE"; } },
    { id: "vs-live", mutate: (v) => { (v.boundaries as Json).virtualSiliconStatus = "LIVE"; } },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; } },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).customerSavingsStatus = "MEASURED"; } },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; } },
    { id: "ceiling", mutate: (v) => { (v.boundaries as Json).noExternalCeilingAssumed = false; } },
    { id: "gpu-claim", mutate: (v) => { (v.boundaries as Json).physicalGpuClaimed = true; } },
    { id: "parity", mutate: (v) => { (v.boundaries as Json).claimedParityOrSpeedupOverBlackwell = true; } },
    { id: "gap-missing", mutate: (v) => { delete v.gapClosure; } },
    { id: "mem-source", mutate: (v) => { ((v.gapClosure as Json).memoryHierarchy as Json).beforeSource = "M999"; } },
    { id: "mem-verdict", mutate: (v) => { ((v.gapClosure as Json).memoryHierarchy as Json).beforeVerdict = "NONLINEAR_LOWER_RMSE"; } },
    { id: "mem-nan", mutate: (v) => { ((v.gapClosure as Json).memoryHierarchy as Json).beforeLinearRmse = "x"; } },
    { id: "rank-verdict", mutate: (v) => { ((v.gapClosure as Json).rankOrder as Json).beforeVerdict = "NONLINEAR_RANKS_LIVE_BETTER"; } },
    { id: "rank-range", mutate: (v) => { ((v.gapClosure as Json).rankOrder as Json).beforeLinearKendall = 1.5; } },
    { id: "units", mutate: (v) => { (v.metricsPlane as Json).unitSystem = "GPU_UNITS"; } },
    { id: "plane-gpu-claim", mutate: (v) => { (v.metricsPlane as Json).physicalGpuClaimed = true; } },
    { id: "metric-missing", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[]).pop(); } },
    { id: "metric-measured", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[])[0].physicalGpuMeasured = true; } },
    { id: "metric-range", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[])[0].value = 1.4; } },
    { id: "ridge-range", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[])[4].value = -0.9; } },
    { id: "metric-status", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[])[1].status = "MEASURED"; } },
    { id: "metric-pending-figure", mutate: (v) => { ((v.metricsPlane as Json).metrics as Json[])[1].status = "PENDING_OPEN_PR"; } },
    { id: "dossier-gate", mutate: (v) => { (v.acquisitionAsset as Json).dossierAcquisitionGate = "OPEN"; } },
    { id: "dossier-savings", mutate: (v) => { (v.acquisitionAsset as Json).dossierCustomerSavings = "MEASURED"; } },
    { id: "self-order", mutate: (v) => { (v.acquisitionAsset as Json).selfEpochIds = ["V_5", "V_4", "V_3", "V_2", "V_1", "V_0"]; } },
    { id: "playbook-negative", mutate: (v) => { (v.acquisitionAsset as Json).verifiedPlaybookCount = -2; } },
    { id: "root-bad", mutate: (v) => { (v.acquisitionAsset as Json).merkleRootSha256 = "zz"; } },
    { id: "asset-missing", mutate: (v) => { delete v.acquisitionAsset; } },
  ];
  let rejected = 0;
  for (const c of cases) {
    const v = fixturePayload();
    c.mutate(v);
    const res = validateVirtualGpuTrajectoryStudioPayload(v);
    assert.equal(res.ok, false, "VG426_7: " + c.id + " rejected");
    rejected += 1;
  }
  assert.equal(validateVirtualGpuTrajectoryStudioPayload(null).ok, false);
  assert.equal(validateVirtualGpuTrajectoryStudioPayload([]).ok, false);
  rejected += 2;
  const total = cases.length + 2;
  manifestParts.vg7 = { total, rejected };
  console.log("VG426_7 PASS: " + String(rejected) + "/" + String(total) + " adversarial payload probes rejected fail-closed");

  const changed = gitLines("diff --name-only origin/main").concat(gitLines("ls-files --others --exclude-standard"));
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== PAGE && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "VG426_8: only dedicated files changed: " + unexpected.join(", "));
  for (const f of NEW_FILES) {
    for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "VG426_8: frozen path " + f);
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
    for (const re of banned) assert.equal(re.test(content), false, "VG426_8: banned term in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "VG426_8: protected path " + rel);
  }
  manifestParts.vg8 = { scanned: NEW_FILES };
  console.log("VG426_8 PASS: zero banned terms, zero escape types, protected-path regex clean, only dedicated files");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "VG426_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "VG426_9: ACV-2.8");
  manifestParts.vg9 = { acv27, acv28 };
  console.log("VG426_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(renderToStaticMarkup(createElement(VirtualGpuTrajectoryStudioMount)), ssrHtml, "VG426_10: deterministic");
  assert.equal(canonicalJson(validateVirtualGpuTrajectoryStudioPayload(payload)), canonicalJson(validateVirtualGpuTrajectoryStudioPayload(payload)));
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "VG426_10: under 15s, took " + String(elapsed));
  const m426VgpuTrajectoryWorkbenchMountManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("VG426_10 PASS: repeated SSR render and validation byte-identical; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log(JSON.stringify({ milestone: "M426", contract: M426_CONTRACT, adversarialCaseCount: total, adversarialRejectedCount: rejected, m426VgpuTrajectoryWorkbenchMountManifestSha256, result: "VG426_1-VG426_10 10/10 PASS" }));
  console.log("m426VgpuTrajectoryWorkbenchMountManifestSha256: " + m426VgpuTrajectoryWorkbenchMountManifestSha256);
  console.log("RESULT: VG426_1-VG426_10 10/10 PASS");
}

try {
  run();
} catch (err: unknown) {
  console.error(err);
  process.exit(1);
}
