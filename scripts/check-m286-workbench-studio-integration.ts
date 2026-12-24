/**
 * M286 check - Additive /workbench Compute Loop Studio integration & live SSR/HTTP verification.
 * Deterministic checks WB1-WB10.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ComputeLoopWorkbenchMount, {
  WORKBENCH_STUDIO_HONESTY_FOOTER,
  WORKBENCH_STUDIO_HEADING,
  WORKBENCH_STUDIO_STAGES,
  buildWorkbenchStudioQueryUrl,
  readWorkbenchStudioPayload,
  STUDIO_API_ROUTE,
} from "../src/components/ComputeLoopWorkbenchMount";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/workbench/page.tsx";
const MOUNT = "src/components/ComputeLoopWorkbenchMount.tsx";
const CHECK = "scripts/check-m286-workbench-studio-integration.ts";
const TOUCHED = [PAGE, MOUNT, CHECK];
const STAGES = [
  "Commercial Entry",
  "Workspace A",
  "Workbench B",
  "Proof",
  "Acceptance",
  "Paid Conversion",
  "Workspace A Re-entry",
];
const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function decodeEntities(html: string): string {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

const pageSrc = readFileSync(path.join(ROOT, PAGE), "utf8");
const mountSrc = readFileSync(path.join(ROOT, MOUNT), "utf8");
const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr !== null ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

interface LiveResult {
  readonly status: number;
  readonly html: string;
  readonly port: number;
  readonly serverExited: boolean;
}

async function liveWorkbenchCheck(): Promise<LiveResult> {
  const port = await freePort();
  const child: ChildProcess = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"],
    { cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  child.stdout?.on("data", (d: Buffer) => { log += d.toString(); });
  child.stderr?.on("data", (d: Buffer) => { log += d.toString(); });
  let status = 0;
  let html = "";
  try {
    const deadline = Date.now() + 120_000;
    let lastErr = "";
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error("next start exited early: " + log);
      try {
        const res = await fetch("http://127.0.0.1:" + String(port) + "/workbench", { cache: "no-store" });
        status = res.status;
        html = await res.text();
        if (status !== 0) break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (status === 0) throw new Error("workbench never responded: " + lastErr + " " + log);
  } finally {
    if (child.pid !== undefined) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ }
      const end = Date.now() + 10_000;
      while (child.exitCode === null && child.signalCode === null && Date.now() < end) {
        await new Promise((r) => setTimeout(r, 100));
      }
      if (child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
      }
    }
  }
  await new Promise((r) => setTimeout(r, 300));
  const serverExited = child.exitCode !== null || child.signalCode !== null;
  return { status, html: decodeEntities(html), port, serverExited };
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};

  // WB1: additive mount, zero deletions
  const base = git("show origin/main:" + PAGE);
  const baseLines = base.split("\n");
  const curLines = pageSrc.split("\n");
  // Every base line must appear in order in the current file (subsequence check).
  let bi = 0;
  for (const l of curLines) if (bi < baseLines.length && l === baseLines[bi]) bi++;
  assert.equal(bi, baseLines.length, "WB1: existing workbench lines preserved in order");
  const numstat = git("diff --numstat origin/main -- " + PAGE).trim();
  const [added, deleted] = numstat.split(/\s+/);
  assert.equal(deleted, "0", "WB1: zero deleted lines in " + PAGE);
  const panelOnMain = git("ls-tree -r --name-only origin/main -- src/components/ComputeLoopStudioPanel.tsx").trim() !== "";
  const mountTag = panelOnMain ? "<ComputeLoopStudioPanel />" : "<ComputeLoopWorkbenchMount />";
  assert.ok(pageSrc.includes(mountTag), "WB1: page mounts studio");
  for (const panel of [
    "<ComputeSiliconCockpitBanner />",
    "<CustomerWorkloadRunner />",
    "<WorkbenchEmergentCockpitPanel />",
    "<ProductionExecutionStackPanel />",
    "<VirtualCompetitivenessProofPanel />",
  ]) assert.ok(pageSrc.includes(panel), "WB1: existing panel kept " + panel);
  results.WB1 = "PASS";
  console.log("WB1 PASS: " + PAGE + " mounts " + mountTag + " additively (+" + added + " / -" + deleted + "); all existing panels preserved; integration case " + (panelOnMain ? "A" : "B"));

  // WB2: SSR render
  const ssrHtml = decodeEntities(renderToStaticMarkup(createElement(ComputeLoopWorkbenchMount)));
  assert.ok(ssrHtml.includes("data-m286-compute-loop-workbench-mount"), "WB2: mount marker");
  assert.ok(ssrHtml.includes(WORKBENCH_STUDIO_HEADING), "WB2: heading");
  assert.ok(ssrHtml.includes('data-m286-state="LOADING"'), "WB2: initial loading state");
  assert.ok(mountSrc.startsWith('"use client";'), "WB2: client component");
  results.WB2 = "PASS";
  console.log("WB2 PASS: renderToStaticMarkup SSR render OK (no window), initial LOADING state, " + String(ssrHtml.length) + " chars; ssrSha256=" + sha256(ssrHtml));

  // WB3: 7 stages
  assert.equal(WORKBENCH_STUDIO_STAGES.length, 7, "WB3: 7 stages");
  for (const s of STAGES) assert.ok(ssrHtml.includes(">" + s + "<"), "WB3: stage " + s);
  const order = STAGES.map((s) => ssrHtml.indexOf(">" + s + "<"));
  for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], "WB3: stage order");
  results.WB3 = "PASS";
  console.log("WB3 PASS: all 7 commercial pipeline stages present in order in SSR output");

  // WB4: endpoint + no-store
  assert.equal(STUDIO_API_ROUTE, "/api/v1/orchestrator/compute-loop-studio", "WB4: route");
  assert.ok(mountSrc.includes('cache: "no-store"'), "WB4: no-store");
  assert.ok(mountSrc.includes("fetch(buildWorkbenchStudioQueryUrl(controls)"), "WB4: fetch wired");
  const url = buildWorkbenchStudioQueryUrl({ workloadClass: "matrix-mult", budgetUnits: 10, includeVirtualSiliconEvidence: true });
  assert.equal(url, "/api/v1/orchestrator/compute-loop-studio?workloadClass=matrix-mult&budgetUnits=10&includeVirtualSiliconEvidence=true", "WB4: query url");
  const apiOnMain = git("ls-tree -r --name-only origin/main -- src/app/api/v1/orchestrator/compute-loop-studio/route.ts").trim() !== "";
  results.WB4 = "PASS";
  console.log("WB4 PASS: " + STUDIO_API_ROUTE + " and cache: \"no-store\" wired; studio API route present on origin/main: " + String(apiOnMain));

  // WB5: VS honesty + fail-closed reading
  for (const t of ["SIMULATION_ONLY", "evidenceOnly", "canOverrideCpuGate", "UNMEASURED_UNTIL_CUSTOMER_RUN"]) {
    assert.ok(ssrHtml.includes(t), "WB5: " + t);
  }
  const digest = "a".repeat(64);
  const notFound = readWorkbenchStudioPayload(404, null);
  assert.ok(!notFound.ok && notFound.reason === "STUDIO_API_NOT_YET_AVAILABLE_ON_THIS_DEPLOYMENT", "WB5: 404 fails closed");
  const snap = readWorkbenchStudioPayload(200, { studioSnapshotManifestSha256: digest });
  assert.ok(snap.ok && snap.view.kind === "STUDIO_SNAPSHOT", "WB5: snapshot accepted");
  const row = {
    workloadClass: "matrix-mult", budgetUnits: 10, beforeJ: 100, afterJ: 40, deltaJ: 60, vcGainRatio: 2.5,
    exactnessVerified: true, cpuGatePassed: true,
    virtualSiliconEvidence: { mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: false },
    record: { customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" },
  };
  const dry = readWorkbenchStudioPayload(200, { status: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: { studioSnapshotManifestSha256: digest }, results: [row] });
  assert.ok(dry.ok && dry.view.rows.length === 1 && dry.view.rows[0].customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN", "WB5: dry-run accepted");
  const override = readWorkbenchStudioPayload(200, { status: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: { studioSnapshotManifestSha256: digest }, results: [{ ...row, virtualSiliconEvidence: { mode: "SIMULATION_ONLY", evidenceOnly: true, canOverrideCpuGate: true } }] });
  assert.ok(!override.ok, "WB5: VS override rejected");
  const spoof = readWorkbenchStudioPayload(200, { status: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: { studioSnapshotManifestSha256: digest }, results: [{ ...row, virtualSiliconEvidence: { mode: "CPU_LIVE", evidenceOnly: false, canOverrideCpuGate: false } }] });
  assert.ok(!spoof.ok, "WB5: VS mode spoof rejected");
  const malformed = readWorkbenchStudioPayload(200, { status: "STUDIO_INTERACTIVE_DRY_RUN", snapshot: { studioSnapshotManifestSha256: digest }, results: [{ workloadClass: "x" }] });
  assert.ok(!malformed.ok, "WB5: malformed rejected");
  const rejected = readWorkbenchStudioPayload(400, { ok: false, code: "UNKNOWN_WORKLOAD_CLASS_REJECTED" });
  assert.ok(!rejected.ok, "WB5: 400 rejected");
  results.WB5 = "PASS";
  console.log("WB5 PASS: Virtual Silicon honesty badges and UNMEASURED_UNTIL_CUSTOMER_RUN rendered; fail-closed reader: 404, VS override, VS spoof, malformed, HTTP 400 rejected; snapshot and dry-run accepted");

  // WB6: footer
  assert.equal(WORKBENCH_STUDIO_HONESTY_FOOTER, FOOTER, "WB6: footer constant verbatim");
  assert.ok(ssrHtml.includes(FOOTER), "WB6: footer rendered");
  results.WB6 = "PASS";
  console.log("WB6 PASS: permanent verbatim honesty footer present in SSR output");

  // WB7: live next start
  const live = await liveWorkbenchCheck();
  assert.equal(live.status, 200, "WB7: /workbench HTTP 200");
  assert.ok(live.html.includes(WORKBENCH_STUDIO_HEADING), "WB7: heading in live SSR HTML");
  assert.ok(live.html.includes(FOOTER), "WB7: footer in live SSR HTML");
  for (const s of STAGES) assert.ok(live.html.includes(s), "WB7: stage in live HTML " + s);
  for (const label of ["Workbench", "Customer", "Production"]) assert.ok(live.html.includes(label), "WB7: existing content " + label);
  assert.ok(live.serverExited, "WB7: temporary next start server stopped");
  const stray = execSync("pgrep -af 'next start' || true", { encoding: "utf8" })
    .split("\n").filter((l) => l.includes("-p " + String(live.port)));
  assert.equal(stray.length, 0, "WB7: no stray next start on port " + String(live.port));
  results.WB7 = "PASS";
  console.log("WB7 PASS: live next start -p " + String(live.port) + " GET /workbench -> HTTP " + String(live.status) + "; SSR HTML contains Studio heading, 7 stages and verbatim honesty footer; temporary server stopped, 0 stray processes");

  // WB8: frozen / protected paths
  const changed = new Set<string>([
    ...lines(git("diff --name-only origin/main")),
    ...lines(git("diff --name-only origin/main...HEAD")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  const frozen = [/^src\/lib\/level4\//, /^src\/components\/UnifiedProofEvidenceCard\.tsx$/, /^README\.md$/, /^package(-lock)?\.json$/, /^src\/app\/page\.tsx$/];
  for (const f of changed) {
    assert.ok(TOUCHED.includes(f), "WB8: unexpected changed file " + f);
    for (const re of frozen) assert.equal(re.test(f), false, "WB8: frozen path modified " + f);
  }
  results.WB8 = "PASS";
  console.log("WB8 PASS: zero modifications to frozen/protected paths; changed files: " + [...changed].sort().join(", "));

  // WB9: banned terms
  const banned: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
    { label: "banned-l", re: new RegExp("\\b" + "la" + "yer" + "\\b", "i") },
    { label: "banned-d", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-p", re: new RegExp("\\b" + "pati" + "ents?" + "\\b", "i") },
    { label: "ts-implicit-escape", re: new RegExp("\\b" + "an" + "y" + "\\b") },
    { label: "protected-path", re: new RegExp("\\/" + "roe|mis" + "diag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  const pageDiffAdded = git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  const contents: Readonly<Record<string, string>> = { [PAGE]: pageDiffAdded, [MOUNT]: mountSrc, [CHECK]: checkSrc };
  for (const rel of TOUCHED) for (const b of banned) assert.equal(b.re.test(contents[rel]), false, "WB9: " + b.label + " matched in " + rel);
  results.WB9 = "PASS";
  console.log("WB9 PASS: 0 banned terms, 0 TypeScript implicit-escape usages, 0 protected paths across " + TOUCHED.join(", "));

  // WB10: manifest
  const manifest = {
    milestone: "M286",
    integrationCase: panelOnMain ? "A" : "B",
    page: PAGE,
    mountedComponent: mountTag,
    pageAddedLines: Number(added),
    pageDeletedLines: Number(deleted),
    stages: WORKBENCH_STUDIO_STAGES.map((s) => s.stage),
    studioApiRoute: STUDIO_API_ROUTE,
    ssrSha256: sha256(ssrHtml),
    honestyFooterSha256: sha256(WORKBENCH_STUDIO_HONESTY_FOOTER),
    mountSourceSha256: sha256(mountSrc),
    pageSourceSha256: sha256(pageSrc),
    checks: results,
  };
  const workbenchIntegrationManifestSha256 = sha256(JSON.stringify(manifest));
  console.log("WB10 PASS: workbenchIntegrationManifestSha256 = " + workbenchIntegrationManifestSha256);
  console.log("M286 WB1-WB10 10/10 PASS");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
