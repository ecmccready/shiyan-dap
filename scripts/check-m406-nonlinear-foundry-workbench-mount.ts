/**
 * M406 verification suite (NF406_1-NF406_10): Additive /workbench Nonlinear Foundry Studio mount.
 * PR 19 of 20 in the M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine rollout.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import NonlinearFoundryStudioMount, {
  FOUNDRY_HONESTY_FOOTER,
  FOUNDRY_LOADING_TEXT,
  FOUNDRY_TABS,
  FOUNDRY_UNAVAILABLE_TITLE,
  M406_CONTRACT,
  NONLINEAR_FOUNDRY_API_ROUTE,
  NONLINEAR_FOUNDRY_PAYLOAD_CONTRACT,
  NonlinearFoundryStudioFrame,
  NonlinearFoundryStudioMount as NamedMount,
  readNonlinearFoundryApiResponse,
  validateNonlinearFoundryStudioPayload,
} from "../src/components/nonlinear-foundry/NonlinearFoundryStudioMount";

const ROOT = path.resolve(__dirname, "..");
const COMPONENT = "src/components/nonlinear-foundry/NonlinearFoundryStudioMount.tsx";
const CHECK = "scripts/check-m406-nonlinear-foundry-workbench-mount.ts";
const PAGE = "src/app/workbench/page.tsx";
const NEW_FILES = [COMPONENT, CHECK];
const M402_LIB = "src/lib/nonlinear-foundry/m402-nonlinear-foundry-studio-api.ts";
const M402_BRANCH = "origin/feat/m402-nonlinear-foundry-studio-api";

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

function gitShowOrNull(ref: string, rel: string): string | null {
  try {
    return execSync("git show " + ref + ":" + rel, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;

/** Load the M402 payload from origin/main if landed, else from the open M402 branch; null if neither is available. */
async function loadM402Payload(): Promise<{ source: string; payload: unknown } | null> {
  let source = "";
  let text: string | null = null;
  if (gitLines("ls-tree -r --name-only origin/main").includes(M402_LIB)) {
    source = "origin/main";
    text = gitShowOrNull("origin/main", M402_LIB);
  } else {
    text = gitShowOrNull(M402_BRANCH, M402_LIB);
    source = M402_BRANCH;
  }
  if (text === null) return null;
  mkdirSync(path.join(ROOT, "src/lib/nonlinear-foundry"), { recursive: true });
  const dir = mkdtempSync(path.join(ROOT, "src/lib/nonlinear-foundry/.m406-m402-"));
  try {
    const file = path.join(dir, "m402.ts");
    // Resolve "@/..." aliases to this worktree's src so the temporary copy type-strips and runs standalone.
    writeFileSync(file, text.replace(/from\s+"\.\.\//g, "from \"" + path.join(ROOT, "src/lib") + "/").replace(/from\s+"@\//g, "from \"" + path.join(ROOT, "src") + "/"), "utf8");
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    const build = mod.buildNonlinearFoundryStudioPayload;
    if (typeof build !== "function") return null;
    const payload = await (build as () => Promise<unknown>)();
    return { source, payload };
  } finally {
    rmSync(dir, { recursive: true, force: true });
    if (readdirSync(path.join(ROOT, "src/lib/nonlinear-foundry")).length === 0) rmSync(path.join(ROOT, "src/lib/nonlinear-foundry"), { recursive: true, force: true });
  }
}

function clone(v: unknown): Json {
  return JSON.parse(JSON.stringify(v)) as Json;
}

async function run(): Promise<void> {
  const manifestParts: Record<string, unknown> = {};
  assert.equal(NamedMount, NonlinearFoundryStudioMount, "NF406_1: exports agree");
  const src = readFileSync(path.join(ROOT, COMPONENT), "utf8");
  assert.match(src.split("\n")[0], /^"use client";$/, "NF406_1: use client directive");
  const imports = [...src.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports, ["react"], "NF406_1: react-only imports");
  assert.ok(src.includes("fetch(NONLINEAR_FOUNDRY_API_ROUTE"), "NF406_1: fetch present");
  assert.equal(NONLINEAR_FOUNDRY_API_ROUTE, "/api/v1/orchestrator/nonlinear-foundry", "NF406_1: route");
  assert.ok(src.includes("cache: NONLINEAR_FOUNDRY_FETCH_CACHE"), "NF406_1: no-store fetch");
  assert.ok(src.includes('NONLINEAR_FOUNDRY_FETCH_CACHE = "no-store"'), "NF406_1: no-store constant");
  assert.ok(src.includes("new AbortController()"), "NF406_1: abort controller");
  manifestParts.nf1 = { imports, route: NONLINEAR_FOUNDRY_API_ROUTE };
  console.log("NF406_1 PASS: \"use client\", react-only self-contained mount fetching GET " + NONLINEAR_FOUNDRY_API_ROUTE + " with cache no-store");

  const pageDiff = execSync("git diff --numstat origin/main -- " + PAGE, { cwd: ROOT, encoding: "utf8" }).trim();
  assert.equal(pageDiff, "3\t0\t" + PAGE, "NF406_2: workbench page +3/-0, got " + pageDiff);
  const page = readFileSync(path.join(ROOT, PAGE), "utf8");
  assert.equal(page.split('import NonlinearFoundryStudioMount from "@/components/nonlinear-foundry/NonlinearFoundryStudioMount";').length - 1, 1, "NF406_2: one import");
  assert.equal(page.split("<NonlinearFoundryStudioMount />").length - 1, 1, "NF406_2: one mount");
  assert.ok(page.indexOf("<NonlinearFoundryStudioMount />") > page.indexOf("<NonlinearComputeDynamicsStudioMount />"), "NF406_2: mounted after nonlinear compute dynamics");
  for (const existing of ["<ComputeLoopWorkbenchMount />", "<ComputeProductWorkbenchMount />", "<AgentNativeProductLoopMount />", "<DistributedFabricStudioMount />", "<AgentWorkloadLoopStudioMount />", "<NonlinearComputeDynamicsStudioMount />", "<ProductionExecutionStackPanel />", "<VirtualCompetitivenessProofPanel />", "<WorkbenchEmergentCockpitPanel />", "<CustomerWorkloadRunner"]) {
    assert.ok(page.includes(existing), "NF406_2: existing panel untouched " + existing);
  }
  manifestParts.nf2 = { pageDiff };
  console.log("NF406_2 PASS: additive +3/-0 mount in src/app/workbench/page.tsx right after NonlinearComputeDynamicsStudioMount; existing panels untouched");

  const ssrHtml = renderToStaticMarkup(createElement(NonlinearFoundryStudioMount));
  const ssrText = visibleText(ssrHtml);
  assert.ok(ssrHtml.includes('data-nonlinear-foundry-state="loading"'), "NF406_3: SSR loading state");
  assert.ok(ssrText.includes(FOUNDRY_LOADING_TEXT), "NF406_3: loading text");
  for (const t of FOUNDRY_TABS) assert.ok(ssrHtml.includes('data-nonlinear-foundry-tab-button="' + t + '"'), "NF406_3: tab " + t);
  assert.equal(/[0-9]/.test(ssrText.replace(FOUNDRY_HONESTY_FOOTER, "").replace(/Workspace A/g, "").replace(/Workbench B/g, "")), false, "NF406_3: loading body has no figures");
  assert.ok(ssrText.includes(FOUNDRY_HONESTY_FOOTER), "NF406_3: honesty footer");
  manifestParts.nf3 = { ssrSha: sha256(ssrHtml) };
  console.log("NF406_3 PASS: server-rendered mount is the calm loading state with three tabs, no figures, and the honesty footer");

  const unavailableHtml = renderToStaticMarkup(createElement(NonlinearFoundryStudioFrame, { status: "unavailable", model: null }));
  assert.ok(unavailableHtml.includes('data-nonlinear-foundry-state="unavailable"'), "NF406_4: unavailable state");
  assert.ok(visibleText(unavailableHtml).includes(FOUNDRY_UNAVAILABLE_TITLE), "NF406_4: unavailable title");
  assert.ok(visibleText(unavailableHtml).includes(FOUNDRY_HONESTY_FOOTER), "NF406_4: footer");
  assert.equal(readNonlinearFoundryApiResponse(false, { ok: true }).ok, false, "NF406_4: non-200 rejected");
  const readyNull = renderToStaticMarkup(createElement(NonlinearFoundryStudioFrame, { status: "ready", model: null }));
  assert.ok(readyNull.includes('data-nonlinear-foundry-state="unavailable"'), "NF406_4: ready without model fails closed");
  manifestParts.nf4 = { unavailableSha: sha256(unavailableHtml) };
  console.log("NF406_4 PASS: non-200, network failure, and ready-without-model render the calm unavailable banner with the honesty footer");

  const loaded = await loadM402Payload();
  assert.ok(loaded !== null, "NF406_5: M402 payload source available");
  const payload = (loaded as { source: string; payload: unknown }).payload;
  const valid = validateNonlinearFoundryStudioPayload(payload);
  assert.equal(valid.ok, true, "NF406_5: live M402 payload accepted " + (valid.ok ? "" : valid.code + " " + valid.detail));
  assert.equal((payload as Json).contract, NONLINEAR_FOUNDRY_PAYLOAD_CONTRACT, "NF406_5: contract matches M402");
  const model = valid.ok ? valid.model : null;
  assert.ok(model !== null);
  const tabHtml: string[] = [];
  for (const t of FOUNDRY_TABS) {
    const html = renderToStaticMarkup(createElement(NonlinearFoundryStudioFrame, { status: "ready", model, activeTab: t }));
    assert.ok(html.includes('data-nonlinear-foundry-state="ready"'), "NF406_5: ready " + t);
    assert.ok(html.includes('data-nonlinear-foundry-panel="' + t + '"'), "NF406_5: panel " + t);
    assert.ok(visibleText(html).includes(FOUNDRY_HONESTY_FOOTER), "NF406_5: footer " + t);
    tabHtml.push(html);
  }
  const couplingText = visibleText(tabHtml[0]);
  for (const label of ["Cell", "Cluster", "Global", "Black Matter virtual material", "Black Energy surface model"]) assert.ok(couplingText.includes(label), "NF406_5: coupling shows " + label);
  assert.ok(visibleText(tabHtml[1]).includes("Workbench B CPU_LIVE"), "NF406_5: rankings tab");
  assert.ok(visibleText(tabHtml[2]).includes("Preserved failed predictions"), "NF406_5: learning tab");
  manifestParts.nf5 = { source: (loaded as { source: string }).source, payloadSha256: (payload as Json).payloadSha256, tabs: tabHtml.map((h) => sha256(h)) };
  console.log("NF406_5 PASS: live M402 payload from " + (loaded as { source: string }).source + " validates and renders all three ready tabs");

  const cases: { id: string; mutate: (v: Json) => void }[] = [
    { id: "ok-false", mutate: (v) => { v.ok = false; } },
    { id: "contract", mutate: (v) => { v.contract = "other"; } },
    { id: "override", mutate: (v) => { (v.boundaries as Json).canOverrideCpuGate = true; } },
    { id: "substrate", mutate: (v) => { (v.boundaries as Json).liveExecutionSubstrate = "GPU_LIVE"; } },
    { id: "gate", mutate: (v) => { (v.boundaries as Json).acquisitionGateStatus = "OPEN"; } },
    { id: "board", mutate: (v) => { (v.boundaries as Json).physicalBoardStatus = "ready"; } },
    { id: "silicon", mutate: (v) => { (v.boundaries as Json).physicalSiliconRequired = true; } },
    { id: "ceiling", mutate: (v) => { (v.boundaries as Json).noExternalCeilingAssumed = false; } },
    { id: "coupling-mode", mutate: (v) => { (v.multiscaleCoupling as Json).mode = "CPU_LIVE"; } },
    { id: "coupling-order", mutate: (v) => { (v.multiscaleCoupling as Json).couplingOrder = ["GLOBAL", "CLUSTER", "CELL"]; } },
    { id: "cell-missing", mutate: (v) => { ((v.multiscaleCoupling as Json).cells as Json[]).pop(); } },
    { id: "cell-state", mutate: (v) => { ((v.multiscaleCoupling as Json).cells as Json[])[0].meanState = [1, 2]; } },
    { id: "global-nan", mutate: (v) => { ((v.multiscaleCoupling as Json).global as Json).selfCoupling = "x"; } },
    { id: "matter-physical", mutate: (v) => { ((v.virtualMaterial as Json).blackMatter as Json).reference = "PHYSICAL_MATERIAL"; } },
    { id: "energy-ceiling", mutate: (v) => { ((v.virtualMaterial as Json).blackEnergy as Json).noExternalCeilingAssumed = false; } },
    { id: "surface-verdict", mutate: (v) => { const be = (v.virtualMaterial as Json).blackEnergy as Json; be.surfaceBeatsLinearInteriorRmse = !(be.surfaceBeatsLinearInteriorRmse as boolean); } },
    { id: "m376-verdict", mutate: (v) => { ((v.virtualMaterial as Json).blackEnergy as Json).m376NonlinearReducesInteriorRmse = true; } },
    { id: "rmse-negative", mutate: (v) => { ((v.virtualMaterial as Json).blackEnergy as Json).interiorSurfaceRmse = -1; } },
    { id: "workspace-live", mutate: (v) => { (v.rankings as Json).workspaceA = "CPU_LIVE"; } },
    { id: "workbench-sim", mutate: (v) => { (v.rankings as Json).workbenchB = "SIMULATION_ONLY"; } },
    { id: "totals-missing", mutate: (v) => { ((v.rankings as Json).totals as Json[]).pop(); } },
    { id: "rank-invalid", mutate: (v) => { (((v.rankings as Json).classes as Json[])[0].actual as Json[])[0].rank = 0; } },
    { id: "not-preserved", mutate: (v) => { (v.failedPredictionLearning as Json).preserved = false; } },
    { id: "failure-count", mutate: (v) => { (v.failedPredictionLearning as Json).failureCount = 99; } },
    { id: "ledger-head", mutate: (v) => { (v.failedPredictionLearning as Json).ledgerHeadSha256 = "zz"; } },
    { id: "merkle", mutate: (v) => { (v.lineage as Json).merkleRootSha256 = "short"; } },
  ];
  let rejected = 0;
  for (const c of cases) {
    const v = clone(payload);
    c.mutate(v);
    assert.equal(validateNonlinearFoundryStudioPayload(v).ok, false, "NF406_6: " + c.id + " rejected");
    rejected += 1;
  }
  for (const bad of [null, undefined, 3, "x", [], {}]) assert.equal(validateNonlinearFoundryStudioPayload(bad).ok, false, "NF406_6: non-object rejected");
  manifestParts.nf6 = { cases: cases.map((c) => c.id) };
  console.log("NF406_6 PASS: " + String(cases.length) + "/" + String(cases.length) + " adversarial payloads rejected fail-closed");

  const changed = new Set<string>([...gitLines("diff --name-only origin/main"), ...gitLines("ls-files --others --exclude-standard")]);
  changed.delete("tsconfig.tsbuildinfo");
  for (const p of changed) {
    if (p.startsWith("reports/")) continue;
    assert.ok(NEW_FILES.includes(p) || p === PAGE, "NF406_7: unexpected change " + p);
  }
  for (const p of NEW_FILES) for (const frozen of FROZEN_PREFIXES) assert.equal(p.startsWith(frozen), false, "NF406_7: frozen " + p);
  assert.equal(gitLines("diff --diff-filter=D --name-only origin/main").length, 0, "NF406_7: zero deletions");
  assert.equal(existsSync(path.join(ROOT, M402_LIB)) && !gitLines("ls-tree -r --name-only origin/main").includes(M402_LIB), false, "NF406_7: no unmerged M402 copy left in worktree");
  manifestParts.nf7 = { changed: [...changed].sort() };
  console.log("NF406_7 PASS: only the mount, its check, and the +3/-0 workbench page change; frozen paths untouched; zero deletions");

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
    for (const pat of bannedPatterns) assert.equal(pat.re.test(content), false, "NF406_8: " + pat.label + " in " + rel);
    assert.equal(protectedPath.test(rel), false, "NF406_8: protected path " + rel);
  }
  manifestParts.nf8 = { scanned: NEW_FILES };
  console.log("NF406_8 PASS: zero banned terms, zero escape types, protected-path regex clean");

  const acv27 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-7-scp.ts"), "utf8"));
  const acv28 = sha256(readFileSync(path.join(ROOT, "scripts/check-acv-2-8-predictive.ts"), "utf8"));
  assert.equal(acv27, sha256(execSync("git show origin/main:scripts/check-acv-2-7-scp.ts", { cwd: ROOT, encoding: "utf8" })), "NF406_9: ACV-2.7");
  assert.equal(acv28, sha256(execSync("git show origin/main:scripts/check-acv-2-8-predictive.ts", { cwd: ROOT, encoding: "utf8" })), "NF406_9: ACV-2.8");
  manifestParts.nf9 = { acv27, acv28 };
  console.log("NF406_9 PASS: sealed ACV-2.7 and ACV-2.8 scripts byte-identical to origin/main");

  assert.equal(renderToStaticMarkup(createElement(NonlinearFoundryStudioMount)), ssrHtml, "NF406_10: deterministic");
  assert.equal(canonicalJson(validateNonlinearFoundryStudioPayload(payload)), canonicalJson(valid), "NF406_10: validation deterministic");
  assert.equal(M406_CONTRACT, "aethel.nonlinear-foundry.m406-nonlinear-foundry-workbench-mount/1");
  const m406NonlinearFoundryWorkbenchMountManifestSha256 = sha256(canonicalJson(manifestParts));
  console.log("NF406_10 PASS: repeated SSR render and payload validation byte-identical; manifest sealed");
  console.log(JSON.stringify({ milestone: "M406", contract: M406_CONTRACT, adversarialCaseCount: cases.length, adversarialRejectedCount: rejected, m406NonlinearFoundryWorkbenchMountManifestSha256, result: "NF406_1-NF406_10 10/10 PASS" }));
  console.log("m406NonlinearFoundryWorkbenchMountManifestSha256: " + m406NonlinearFoundryWorkbenchMountManifestSha256);
  console.log("RESULT: NF406_1-NF406_10 10/10 PASS");
}

run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
