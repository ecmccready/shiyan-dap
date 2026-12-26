/**
 * M425 verification suite (VG425_1-VG425_10): Agent Acquisition Asset Panel.
 * PR 18 of 20 in the M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AgentAcquisitionAssetPanel, {
  ASSET_HONESTY_FOOTER,
  LOADING_TITLE,
  M425_CONTRACT,
  M425_REFERENCE_VIEW_MODEL,
  AgentAcquisitionAssetPanel as NamedPanel,
  PENDING_LABEL,
  SELF_EPOCH_IDS,
  UNAVAILABLE_TITLE,
  validateAgentAcquisitionAssetViewModel,
  type AgentAcquisitionAssetPanelProps,
} from "../src/components/virtual-gpu-trajectory/AgentAcquisitionAssetPanel";
import { buildM399FailureDrivenRecalibratorManifest } from "../src/lib/nonlinear-foundry/m399-failure-driven-recalibrator";
import { buildM400FoundryDynamicsMerkleLineageManifest } from "../src/lib/nonlinear-foundry/m400-foundry-dynamics-merkle-lineage";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/virtual-gpu-trajectory/AgentAcquisitionAssetPanel.tsx";
const CHECK = "scripts/check-m425-agent-acquisition-asset-panel.ts";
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

function render(props: AgentAcquisitionAssetPanelProps): string {
  return renderToStaticMarkup(createElement(AgentAcquisitionAssetPanel, props));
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
  return JSON.parse(JSON.stringify(M425_REFERENCE_VIEW_MODEL)) as Json;
}

function landedNext(): Json {
  const v = cloneVm();
  const n = v.next as Json;
  n.selfStatus = "LANDED_ON_MAIN";
  n.selfEpochs = SELF_EPOCH_IDS.map((id, i) => ({ epochId: id, decision: i === 0 ? "BASELINE" : "RECORDED", score: 0.2 + i * 0.01 }));
  n.playbookStatus = "LANDED_ON_MAIN";
  n.verifiedPlaybookCount = 12;
  n.lineageStatus = "LANDED_ON_MAIN";
  n.lineageMerkleRootSha256 = "b".repeat(64);
  n.dossierStatus = "LANDED_ON_MAIN";
  n.dossierReadyForAgents = true;
  return v;
}

async function run(): Promise<void> {
  const started = Date.now();
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedPanel, AgentAcquisitionAssetPanel, "VG425_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "VG425_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "VG425_1: react-only imports");
  assert.equal(/node:/.test(src), false, "VG425_1: no node imports");
  assert.equal(M425_CONTRACT, "aethel.virtual-gpu-trajectory.m425-agent-acquisition-asset-panel/1");
  manifestParts.vg1 = { imports };
  console.log("VG425_1 PASS: \"use client\" directive and react-only imports");

  assert.equal(validateAgentAcquisitionAssetViewModel(cloneVm()).ok, true, "VG425_2: reference validates");
  const readyHtml = render({});
  const readyText = visibleText(readyHtml);
  assert.match(readyHtml, /data-m425-state="ready"/, "VG425_2: ready");
  assert.equal((readyHtml.match(/data-m425-epoch="/g) ?? []).length, 5, "VG425_2: five recorded epochs");
  assert.equal((readyHtml.match(/data-m425-next-card="/g) ?? []).length, 4, "VG425_2: four next-sequence cards");
  for (const label of ["Compounding self() · V_0 → V_5", "Expanded verified playbook", "Unified Merkle lineage", "Agent-ready acquisition dossier", "LOCKED (0 of 5)", "Rolled back · incumbent kept"]) {
    assert.ok(readyText.includes(label), "VG425_2: shows " + label);
  }
  manifestParts.vg2 = { readySha: sha256(readyHtml) };
  console.log("VG425_2 PASS: recorded recalibration trace, lineage, and next-sequence asset cards render");

  const m399 = buildM399FailureDrivenRecalibratorManifest();
  const live = m399.trace.epochs;
  assert.equal(live.length, M425_REFERENCE_VIEW_MODEL.recordedEpochs.length, "VG425_3: epoch count");
  for (let i = 0; i < live.length; i += 1) {
    const e = M425_REFERENCE_VIEW_MODEL.recordedEpochs[i];
    assert.equal(e.epochId, live[i].epochId, "VG425_3: epoch id " + e.epochId);
    assert.equal(e.candidateModel, live[i].candidateModel, "VG425_3: model " + e.epochId);
    assert.equal(e.decision, live[i].decision, "VG425_3: decision " + e.epochId);
    assert.ok(Math.abs(e.candidateInteriorRmse - live[i].candidateInteriorRmse) < 1e-9, "VG425_3: candidate " + e.epochId);
    assert.ok(Math.abs(e.incumbentInteriorRmseAfter - live[i].incumbentInteriorRmseAfter) < 1e-9, "VG425_3: incumbent " + e.epochId);
  }
  assert.equal(m399.trace.promotionCount, 2);
  assert.equal(m399.trace.rollbackCount, 2);
  assert.ok(readyText.includes("0.2105"), "VG425_3: final RMSE shown");
  manifestParts.vg3 = { final: m399.trace.finalInteriorRmse, linear: m399.trace.linearInteriorRmse };
  console.log("VG425_3 PASS: recorded R_0 -> R_4 trace matches live M399 (final interior RMSE " + m399.trace.finalInteriorRmse.toFixed(4) + " vs linear " + m399.trace.linearInteriorRmse.toFixed(4) + ", 2 promotions, 2 rollbacks)");

  const m400 = (await buildM400FoundryDynamicsMerkleLineageManifest()) as unknown as Json;
  const m400Text = JSON.stringify(m400);
  assert.ok(m400Text.includes(M425_REFERENCE_VIEW_MODEL.recordedMerkleRootSha256), "VG425_4: M400 root present in live manifest");
  assert.equal(m400.allPublishedAnchorsMatched, true, "VG425_4: anchors matched");
  assert.equal((m400.lineage as Json).merkleRootSha256, M425_REFERENCE_VIEW_MODEL.recordedMerkleRootSha256, "VG425_4: root exact");
  assert.equal((m400.lineage as Json).leafCount, 7, "VG425_4: 7 leaves");
  const anchors = (m400.lineage as Json).anchors as Json;
  assert.equal(anchors.preservedFailureCount, 17, "VG425_4: 17 preserved failures");
  const drawerText = visibleText(render({ defaultDrawerExpanded: true }));
  assert.ok(drawerText.includes(M425_REFERENCE_VIEW_MODEL.recordedMerkleRootSha256), "VG425_4: root in drawer");
  assert.ok(drawerText.includes("UNMEASURED_UNTIL_CUSTOMER_RUN") && drawerText.includes("LOCKED_0_OF_5"), "VG425_4: dossier status");
  manifestParts.vg4 = { root: M425_REFERENCE_VIEW_MODEL.recordedMerkleRootSha256 };
  console.log("VG425_4 PASS: recorded Merkle root matches live M400 (" + M425_REFERENCE_VIEW_MODEL.recordedMerkleRootSha256.slice(0, 8) + "...), 17 preserved failures, dossier LOCKED_0_OF_5 and UNMEASURED_UNTIL_CUSTOMER_RUN");

  assert.equal((readyHtml.match(/data-m425-next-status="PENDING_OPEN_PR"/g) ?? []).length, 4, "VG425_5: all next cards pending");
  assert.equal(readyHtml.includes("data-m425-self-epoch="), false, "VG425_5: no self epochs while pending");
  assert.ok(readyText.includes(PENDING_LABEL));
  const landed = landedNext();
  assert.equal(validateAgentAcquisitionAssetViewModel(landed).ok, true, "VG425_5: landed next accepted");
  const landedHtml = render({ viewModel: landed });
  assert.equal((landedHtml.match(/data-m425-next-status="LANDED_ON_MAIN"/g) ?? []).length, 4);
  assert.equal((landedHtml.match(/data-m425-self-epoch="/g) ?? []).length, 6, "VG425_5: six self epochs");
  assert.ok(visibleText(landedHtml).includes("12 verified entries"));
  manifestParts.vg5 = { landedSha: sha256(landedHtml) };
  console.log("VG425_5 PASS: pending next-sequence cards carry no figures; landed V_0 -> V_5, playbook, lineage, and dossier render when confirmed");

  for (const html of [readyHtml, render({ loading: true }), render({ error: true }), render({ defaultDrawerExpanded: true }), landedHtml]) {
    assert.ok(visibleText(html).includes(ASSET_HONESTY_FOOTER), "VG425_6: honesty footer in every state");
  }
  assert.ok(visibleText(render({ loading: true })).includes(LOADING_TITLE));
  assert.ok(visibleText(render({ error: true })).includes(UNAVAILABLE_TITLE));
  for (const html of [render({ loading: true }), render({ error: true })]) {
    assert.equal(html.includes("data-m425-epoch="), false, "VG425_6: no epochs in non-ready");
    assert.equal(html.includes("data-m425-next-card="), false, "VG425_6: no cards in non-ready");
  }
  console.log("VG425_6 PASS: honesty footer in every state; loading and unavailable states show no figures");

  const cases: { id: string; mutate: (v: Json) => void; code: string }[] = [
    { id: "missing", mutate: () => undefined, code: "REJECTED_MISSING_DATA" },
    { id: "contract", mutate: (v) => { v.contract = "x"; }, code: "REJECTED_UNKNOWN_CONTRACT" },
    { id: "substrate", mutate: (v) => { v.substrate = "SIMULATION_ONLY"; }, code: "REJECTED_NON_CPU_LIVE_SUBSTRATE" },
    { id: "gpu", mutate: (v) => { v.substrate = "GPU_LIVE"; }, code: "REJECTED_FABRICATED_SUBSTRATE" },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; }, code: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN" },
    { id: "savings", mutate: (v) => { (v.boundaries as Json).claimedAchievedSavings = true; }, code: "REJECTED_ACHIEVED_SAVINGS_CLAIM" },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "measured", mutate: (v) => { (v.boundaries as Json).customerSavingsStatus = "MEASURED"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; }, code: "REJECTED_BOUNDARY_DISHONEST" },
    { id: "epoch-dropped", mutate: (v) => { (v.recordedEpochs as Json[]).pop(); }, code: "REJECTED_RECORDED_EPOCH_ALTERED" },
    { id: "epoch-decision", mutate: (v) => { (v.recordedEpochs as Json[])[3].decision = "PROMOTED_VERIFIED_INTERIOR_GAIN"; }, code: "REJECTED_RECORDED_EPOCH_ALTERED" },
    { id: "epoch-candidate", mutate: (v) => { (v.recordedEpochs as Json[])[2].candidateInteriorRmse = 0.1; }, code: "REJECTED_RECORDED_EPOCH_ALTERED" },
    { id: "rollback-incumbent", mutate: (v) => { (v.recordedEpochs as Json[])[3].incumbentInteriorRmseAfter = 0.225553376973; }, code: "REJECTED_ROLLBACK_CHANGED_INCUMBENT" },
    { id: "epoch-nan", mutate: (v) => { (v.recordedEpochs as Json[])[1].candidateInteriorRmse = Number.NaN; }, code: "REJECTED_NON_FINITE_NUMBER" },
    { id: "root", mutate: (v) => { v.recordedMerkleRootSha256 = "c".repeat(64); }, code: "REJECTED_RECORDED_LINEAGE_ALTERED" },
    { id: "failures", mutate: (v) => { v.recordedPreservedFailureCount = 0; }, code: "REJECTED_RECORDED_LINEAGE_ALTERED" },
    { id: "leaves", mutate: (v) => { v.recordedMerkleLeafCount = 8; }, code: "REJECTED_RECORDED_LINEAGE_ALTERED" },
    { id: "status", mutate: (v) => { (v.next as Json).selfStatus = "ASSUMED"; }, code: "REJECTED_NEXT_STATUS_INVALID" },
    { id: "self-pending", mutate: (v) => { (v.next as Json).selfEpochs = []; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "playbook-pending", mutate: (v) => { (v.next as Json).verifiedPlaybookCount = 5; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "lineage-pending", mutate: (v) => { (v.next as Json).lineageMerkleRootSha256 = "d".repeat(64); }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "dossier-pending", mutate: (v) => { (v.next as Json).dossierReadyForAgents = true; }, code: "REJECTED_PENDING_WITH_FIGURES" },
    { id: "self-landed-empty", mutate: (v) => { (v.next as Json).selfStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
    { id: "playbook-landed-empty", mutate: (v) => { (v.next as Json).playbookStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
    { id: "lineage-landed-empty", mutate: (v) => { (v.next as Json).lineageStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
    { id: "dossier-landed-empty", mutate: (v) => { (v.next as Json).dossierStatus = "LANDED_ON_MAIN"; }, code: "REJECTED_LANDED_WITHOUT_FIGURES" },
    { id: "next-missing", mutate: (v) => { delete v.next; }, code: "REJECTED_MALFORMED_DATA" },
  ];
  let rejected = 0;
  const extra: { id: string; v: Json; code: string }[] = [];
  const shortSelf = landedNext();
  ((shortSelf.next as Json).selfEpochs as Json[]).pop();
  extra.push({ id: "self-short", v: shortSelf, code: "REJECTED_SELF_SEQUENCE_INVALID" });
  const badRoot = landedNext();
  (badRoot.next as Json).lineageMerkleRootSha256 = "xyz";
  extra.push({ id: "lineage-bad-root", v: badRoot, code: "REJECTED_DIGEST_MALFORMED" });
  const badCount = landedNext();
  (badCount.next as Json).verifiedPlaybookCount = -1;
  extra.push({ id: "playbook-negative", v: badCount, code: "REJECTED_NON_FINITE_NUMBER" });
  for (const c of cases) {
    let input: unknown;
    if (c.id === "missing") input = null;
    else {
      const v = cloneVm();
      c.mutate(v);
      input = v;
    }
    const res = validateAgentAcquisitionAssetViewModel(input);
    assert.equal(res.ok, false, "VG425_7: " + c.id + " rejected");
    assert.equal(res.ok ? "" : res.code, c.code, "VG425_7: " + c.id + " code got " + (res.ok ? "ok" : res.code));
    const html = render({ viewModel: input });
    assert.ok(html.includes('data-m425-state="unavailable"'), "VG425_7: " + c.id + " fails closed");
    assert.equal(html.includes("data-m425-epoch="), false, "VG425_7: " + c.id + " shows no figures");
    rejected += 1;
  }
  for (const c of extra) {
    const res = validateAgentAcquisitionAssetViewModel(c.v);
    assert.equal(res.ok ? "" : res.code, c.code, "VG425_7: " + c.id + " code got " + (res.ok ? "ok" : res.code));
    assert.ok(render({ viewModel: c.v }).includes('data-m425-state="unavailable"'), "VG425_7: " + c.id + " fails closed");
    rejected += 1;
  }
  const total = cases.length + extra.length;
  assert.equal(rejected, total);
  manifestParts.vg7 = { total, rejected };
  console.log("VG425_7 PASS: " + String(rejected) + "/" + String(total) + " adversarial and fail-closed probes rejected");

  const changed = gitLines("diff --name-only origin/main").concat(gitLines("ls-files --others --exclude-standard"));
  const unexpected = changed.filter((f) => !NEW_FILES.includes(f) && f !== "tsconfig.tsbuildinfo");
  assert.deepEqual(unexpected, [], "VG425_8: only dedicated files changed: " + unexpected.join(", "));
  for (const f of NEW_FILES) {
    for (const p of FROZEN_PREFIXES) assert.equal(f.startsWith(p), false, "VG425_8: frozen path " + f);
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
    for (const re of banned) assert.equal(re.test(content), false, "VG425_8: banned term in " + rel + " " + String(re));
    assert.equal(protectedPath.test(rel), false, "VG425_8: protected path " + rel);
  }
  manifestParts.vg8 = { scanned: NEW_FILES };
  console.log("VG425_8 PASS: zero banned terms, zero escape types, protected-path regex clean, only dedicated files");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "VG425_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "VG425_9: ACV-2.8");
  manifestParts.vg9 = { acv27, acv28 };
  console.log("VG425_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(render({}), readyHtml, "VG425_10: deterministic");
  assert.equal(canonicalJson(validateAgentAcquisitionAssetViewModel(cloneVm())), canonicalJson(validateAgentAcquisitionAssetViewModel(cloneVm())));
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 15000, "VG425_10: under 15s, took " + String(elapsed));
  const m425AgentAcquisitionAssetPanelManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("VG425_10 PASS: repeated SSR render and validation byte-identical; completed in " + String(elapsed) + "ms; manifest sealed");
  console.log(JSON.stringify({ milestone: "M425", contract: M425_CONTRACT, adversarialCaseCount: total, adversarialRejectedCount: rejected, m425AgentAcquisitionAssetPanelManifestSha256, result: "VG425_1-VG425_10 10/10 PASS" }));
  console.log("m425AgentAcquisitionAssetPanelManifestSha256: " + m425AgentAcquisitionAssetPanelManifestSha256);
  console.log("RESULT: VG425_1-VG425_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
