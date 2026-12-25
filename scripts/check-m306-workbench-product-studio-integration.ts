/**
 * M306 verification suite (PI1-PI10): Additive /workbench Premium Compute Product Studio
 * integration and live SSR/HTTP 200 verification.
 * PR 19 of 20 in the M288-M307 sequential additive rollout (Pass 2: Premium Calm Compute Product UI/UX).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ComputeProductWorkbenchMount, {
  ComputeProductWorkbenchMountFrame,
  M306_CONTRACT,
  M306_HONESTY_FOOTER,
  PRODUCT_STUDIO_API_ROUTE,
  PRODUCT_STUDIO_SECTION_LABEL,
  PRODUCT_STUDIO_UNAVAILABLE_MESSAGE,
  readProductStudioApiResponse,
} from "../src/components/product-studio/ComputeProductWorkbenchMount";
import { STUDIO_EYEBROW, STUDIO_HEADLINE } from "../src/components/product-studio/ComputeProductStudio";

const ROOT = path.resolve(__dirname, "..");
const PAGE = "src/app/workbench/page.tsx";
const MOUNT = "src/components/product-studio/ComputeProductWorkbenchMount.tsx";
const CHECK = "scripts/check-m306-workbench-product-studio-integration.ts";
const TOUCHED = [PAGE, MOUNT, CHECK];
const API_ROUTE_FILE = "src/app/api/v1/orchestrator/compute-product-studio/route.ts";

const FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

const EXISTING_PANELS = [
  "<ComputeSiliconCockpitBanner />",
  "<CustomerWorkloadRunner />",
  "<WorkbenchEmergentCockpitPanel />",
  "<ProductionExecutionStackPanel />",
  "<VirtualCompetitivenessProofPanel />",
  "<ComputeLoopWorkbenchMount />",
];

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
  "README.md",
  "package.json",
  "package-lock.json",
  "src/app/page.tsx",
];

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}
function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function decode(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
function visibleText(html: string): string {
  return decode(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}
function git(args: string): string {
  return execSync("git " + args, { cwd: ROOT, encoding: "utf8" });
}
function lines(s: string): string[] {
  return s.split("\n").map((x) => x.trim()).filter((x) => x.length > 0);
}

async function freePort(): Promise<number> {
  for (const preferred of [3406, 3306]) {
    const ok = await new Promise<boolean>((resolve) => {
      const srv = createServer();
      srv.once("error", () => resolve(false));
      srv.listen(preferred, "127.0.0.1", () => srv.close(() => resolve(true)));
    });
    if (ok) return preferred;
  }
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
  readonly port: number;
  readonly workbenchStatus: number;
  readonly workbenchHtml: string;
  readonly apiStatus: number;
  readonly apiCacheControl: string | null;
  readonly apiBody: unknown;
  readonly serverExited: boolean;
  readonly strayProcesses: number;
}

async function liveCheck(): Promise<LiveResult> {
  const port = await freePort();
  const child: ChildProcess = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"],
    { cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  child.stdout?.on("data", (d: Buffer) => { log += d.toString(); });
  child.stderr?.on("data", (d: Buffer) => { log += d.toString(); });
  let workbenchStatus = 0;
  let workbenchHtml = "";
  let apiStatus = 0;
  let apiCacheControl: string | null = null;
  let apiBody: unknown = null;
  try {
    const deadline = Date.now() + 120_000;
    let lastErr = "";
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error("next start exited early: " + log);
      try {
        const res = await fetch("http://127.0.0.1:" + String(port) + "/workbench", { cache: "no-store" });
        workbenchStatus = res.status;
        workbenchHtml = await res.text();
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (workbenchStatus === 0) throw new Error("workbench never responded: " + lastErr + " " + log);
    const apiRes = await fetch("http://127.0.0.1:" + String(port) + PRODUCT_STUDIO_API_ROUTE, { cache: "no-store" });
    apiStatus = apiRes.status;
    apiCacheControl = apiRes.headers.get("cache-control");
    const apiText = await apiRes.text();
    try {
      apiBody = JSON.parse(apiText) as unknown;
    } catch {
      apiBody = null;
    }
  } finally {
    if (child.pid !== undefined) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ }
      const end = Date.now() + 10_000;
      while (child.exitCode === null && child.signalCode === null && Date.now() < end) {
        await new Promise((r) => setTimeout(r, 100));
      }
      if (child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  await new Promise((r) => setTimeout(r, 300));
  const serverExited = child.exitCode !== null || child.signalCode !== null;
  const strayProcesses = execSync("pgrep -af 'next start' || true", { encoding: "utf8" })
    .split("\n")
    .filter((l) => l.includes("-p " + String(port)) && !l.includes("pgrep")).length;
  return {
    port,
    workbenchStatus,
    workbenchHtml: decode(workbenchHtml),
    apiStatus,
    apiCacheControl,
    apiBody,
    serverExited,
    strayProcesses,
  };
}

async function main(): Promise<void> {
  const results: Record<string, string> = {};
  const pageSrc = readFileSync(path.join(ROOT, PAGE), "utf8");
  const mountSrc = readFileSync(path.join(ROOT, MOUNT), "utf8");
  const checkSrc = readFileSync(path.join(ROOT, CHECK), "utf8");

  // PI1: additive mount, zero deletions, every existing panel preserved
  const base = git("show origin/main:" + PAGE);
  const baseLines = base.split("\n");
  const curLines = pageSrc.split("\n");
  let bi = 0;
  for (const l of curLines) if (bi < baseLines.length && l === baseLines[bi]) bi++;
  assert.equal(bi, baseLines.length, "PI1: existing workbench lines preserved in order");
  const numstat = git("diff --numstat origin/main -- " + PAGE).trim();
  const [added, deleted] = numstat.length > 0 ? numstat.split(/\s+/) : ["0", "0"];
  assert.equal(deleted, "0", "PI1: zero deleted lines in " + PAGE);
  assert.ok(pageSrc.includes("<ComputeProductWorkbenchMount />"), "PI1: page mounts ComputeProductWorkbenchMount");
  assert.ok(
    pageSrc.includes('import ComputeProductWorkbenchMount from "@/components/product-studio/ComputeProductWorkbenchMount";'),
    "PI1: import present",
  );
  for (const panel of EXISTING_PANELS) assert.ok(pageSrc.includes(panel), "PI1: existing panel kept " + panel);
  const basePanelCount = EXISTING_PANELS.filter((p) => base.includes(p)).length;
  assert.equal(basePanelCount, EXISTING_PANELS.length, "PI1: baseline panels present on origin/main");
  results.PI1 = "PASS";
  console.log("PI1 PASS: " + PAGE + " mounts <ComputeProductWorkbenchMount /> additively (+" + added + " / -" + deleted + "); all " + String(EXISTING_PANELS.length) + " existing panels preserved in order");

  // PI2: client mount, imports, fetch wiring
  assert.ok(mountSrc.startsWith('"use client";'), "PI2: use client directive");
  const importSources = [...mountSrc.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  const bareImports = [...mountSrc.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  const dynamicImports = [...mountSrc.matchAll(/import\s*\(\s*["']([^"']+)["']/g)].map((m) => m[1]);
  const allImports = [...importSources, ...bareImports, ...dynamicImports];
  assert.ok(allImports.length > 0, "PI2: imports found");
  for (const src of allImports) assert.ok(src === "react" || src === "./ComputeProductStudio", "PI2: unexpected import " + src);
  assert.ok(allImports.includes("./ComputeProductStudio"), "PI2: imports landed ComputeProductStudio");
  assert.equal(/node:/.test(mountSrc), false, "PI2: no node: reference");
  assert.equal(/require\s*\(/.test(mountSrc), false, "PI2: no require");
  assert.ok(existsSync(path.join(ROOT, "src/components/product-studio/ComputeProductStudio.tsx")), "PI2: M304 shell on disk");
  assert.ok(git("ls-tree -r --name-only origin/main -- src/components/product-studio/ComputeProductStudio.tsx").trim() !== "", "PI2: M304 shell landed on origin/main");
  assert.equal(PRODUCT_STUDIO_API_ROUTE, "/api/v1/orchestrator/compute-product-studio", "PI2: route");
  assert.ok(mountSrc.includes("fetch(PRODUCT_STUDIO_API_ROUTE"), "PI2: fetch wired");
  assert.ok(mountSrc.includes('cache: "no-store"'), "PI2: no-store");
  assert.ok(mountSrc.includes("new AbortController()"), "PI2: AbortController");
  assert.ok(mountSrc.includes("normalizeStudioPayload("), "PI2: normalizeStudioPayload validation");
  assert.ok(mountSrc.includes("studioPayload"), "PI2: reads studioPayload");
  results.PI2 = "PASS";
  console.log("PI2 PASS: " + MOUNT + " is \"use client\", imports only " + allImports.join(", ") + ", zero node:* imports, fetches " + PRODUCT_STUDIO_API_ROUTE + " with cache: \"no-store\" and AbortController");

  // PI3: SSR render of the mount
  const ssrHtml = renderToStaticMarkup(createElement(ComputeProductWorkbenchMount));
  const ssrText = visibleText(ssrHtml);
  assert.ok(ssrHtml.includes('aria-label="' + PRODUCT_STUDIO_SECTION_LABEL + '"'), "PI3: bounded section label");
  assert.ok(ssrHtml.includes('data-m306-state="loading"'), "PI3: initial loading state");
  assert.ok(ssrHtml.includes('data-m304-state="loading"'), "PI3: studio loading frame");
  assert.ok(ssrText.includes(STUDIO_EYEBROW), "PI3: eyebrow");
  assert.ok(ssrText.includes(STUDIO_HEADLINE), "PI3: headline");
  assert.equal(STUDIO_EYEBROW, "Shiyan Compute Studio · Compute & Silicon", "PI3: eyebrow verbatim");
  assert.equal(STUDIO_HEADLINE, "Verify compute cost efficiency before you scale.", "PI3: headline verbatim");
  assert.equal(M306_HONESTY_FOOTER, FOOTER, "PI3: footer constant verbatim");
  assert.equal(countOccurrences(ssrText, FOOTER), 1, "PI3: exactly one verbatim honesty footer");
  const ssrStripped = ssrText.split(FOOTER).join(" ");
  assert.equal(/\d/.test(ssrStripped), false, "PI3: zero numeric metrics in SSR loading frame: " + ssrStripped);
  assert.equal(/\bPASS(ED)?\b|verified on benchmark|gate verified/i.test(ssrStripped), false, "PI3: zero passing verdicts");
  assert.equal(sha256(renderToStaticMarkup(createElement(ComputeProductWorkbenchMount))), sha256(ssrHtml), "PI3: repeat SSR stable");
  results.PI3 = "PASS";
  console.log("PI3 PASS: renderToStaticMarkup SSR of ComputeProductWorkbenchMount OK; calm hero framing, loading state, zero numeric metrics, exactly 1 verbatim honesty footer; ssrSha256=" + sha256(ssrHtml));

  // PI4 + PI5: live next start
  const live = await liveCheck();
  assert.equal(live.workbenchStatus, 200, "PI4: /workbench HTTP 200");
  assert.ok(live.workbenchHtml.includes("Shiyan Compute Studio"), "PI4: Shiyan Compute Studio in live SSR HTML");
  assert.ok(live.workbenchHtml.includes(STUDIO_HEADLINE), "PI4: headline in live SSR HTML");
  assert.ok(live.workbenchHtml.includes(FOOTER), "PI4: footer in live SSR HTML");
  assert.ok(live.workbenchHtml.includes('aria-label="' + PRODUCT_STUDIO_SECTION_LABEL + '"'), "PI4: mount section in live SSR HTML");
  assert.ok(live.workbenchHtml.includes("Aethel Node // Workbench"), "PI4: existing workbench heading kept");
  assert.ok(live.serverExited, "PI4: temporary next start server stopped");
  assert.equal(live.strayProcesses, 0, "PI4: no stray next start on port " + String(live.port));
  results.PI4 = "PASS";
  console.log("PI4 PASS: live next start -p " + String(live.port) + " GET /workbench -> HTTP " + String(live.workbenchStatus) + "; SSR HTML contains \"Shiyan Compute Studio\", headline and verbatim honesty footer; temporary server stopped, " + String(live.strayProcesses) + " stray processes");

  const apiOnMain = git("ls-tree -r --name-only origin/main -- " + API_ROUTE_FILE).trim() !== "";
  let apiStatusLabel: string;
  if (apiOnMain) {
    assert.equal(live.apiStatus, 200, "PI5: product studio API HTTP 200");
    assert.ok((live.apiCacheControl ?? "").includes("no-store"), "PI5: Cache-Control no-store");
    const read = readProductStudioApiResponse(true, live.apiBody);
    assert.ok(read.ok, "PI5: live studioPayload passes normalizeStudioPayload");
    apiStatusLabel = "LANDED_ON_MAIN_HTTP_200_NO_STORE_VERIFIED";
  } else {
    assert.equal(live.apiStatus, 404, "PI5: absent API route returns 404");
    const read = readProductStudioApiResponse(Number(live.apiStatus) === 200, live.apiBody);
    assert.equal(read.ok, false, "PI5: 404 fails closed");
    apiStatusLabel = "PENDING_OPEN_PR_324_FAIL_CLOSED_VERIFIED";
  }
  results.PI5 = "PASS";
  console.log("PI5 PASS: GET " + PRODUCT_STUDIO_API_ROUTE + " -> HTTP " + String(live.apiStatus) + "; apiStatus: " + apiStatusLabel);

  // PI6: fail-closed error state
  const errorHtml = renderToStaticMarkup(
    createElement(ComputeProductWorkbenchMountFrame, {
      payload: null,
      loading: false,
      errorMessage: PRODUCT_STUDIO_UNAVAILABLE_MESSAGE,
    }),
  );
  const errorText = visibleText(errorHtml);
  assert.ok(errorHtml.includes('data-m306-state="error"'), "PI6: error state marker");
  assert.ok(errorHtml.includes('data-m304-banner="error"'), "PI6: calm banner");
  assert.ok(errorText.includes(PRODUCT_STUDIO_UNAVAILABLE_MESSAGE), "PI6: unavailable message rendered");
  const errorStripped = errorText.split(FOOTER).join(" ");
  assert.equal(/\d/.test(errorStripped), false, "PI6: zero numeric metrics in error state: " + errorStripped);
  assert.equal(/\bPASS(ED)?\b|verified on benchmark|gate verified/i.test(errorStripped), false, "PI6: zero passing verdicts");
  assert.equal(countOccurrences(errorText, FOOTER), 1, "PI6: exactly one footer in error state");
  for (const marker of ["data-m299-workload-value-flow", "data-m300-multiscale-topology-view", "data-m301-opportunity-field-view", "data-m304-proof-panel", "data-m304-tab="]) {
    assert.equal(errorHtml.includes(marker), false, "PI6: no child metrics " + marker);
    assert.equal(ssrHtml.includes(marker), false, "PI6: no child metrics in loading " + marker);
  }
  const failReads: Array<[string, boolean, unknown]> = [
    ["404", false, null],
    ["500", false, { studioPayload: {} }],
    ["non-object", true, "text"],
    ["missing studioPayload", true, { ok: true }],
    ["invalid studioPayload", true, { studioPayload: { workloads: [] } }],
    ["null studioPayload", true, { studioPayload: null }],
  ];
  for (const [label, ok, body] of failReads) {
    const r = readProductStudioApiResponse(ok, body);
    assert.equal(r.ok, false, "PI6: " + label + " fails closed");
    if (!r.ok) assert.equal(r.message, PRODUCT_STUDIO_UNAVAILABLE_MESSAGE, "PI6: message " + label);
  }
  // Invalid payload that passes HTTP but fails validation renders the studio's own fail-closed state.
  const invalidHtml = renderToStaticMarkup(
    createElement(ComputeProductWorkbenchMountFrame, { payload: null, loading: false, errorMessage: null }),
  );
  assert.ok(invalidHtml.includes('data-m304-banner="error"'), "PI6: null payload fails closed in studio");
  const invalidStripped = visibleText(invalidHtml).split(FOOTER).join(" ");
  assert.equal(/\d/.test(invalidStripped), false, "PI6: zero numeric metrics for null payload");
  results.PI6 = "PASS";
  console.log("PI6 PASS: fail-closed error state renders calm banner \"" + PRODUCT_STUDIO_UNAVAILABLE_MESSAGE + "\" with zero numeric metrics; " + String(failReads.length) + " bad responses rejected by reader");

  // PI7: commercial vertical separation
  const bannerIdx = pageSrc.indexOf("<ComputeSiliconCockpitBanner />");
  const mountIdx = pageSrc.indexOf("<ComputeProductWorkbenchMount />");
  assert.ok(bannerIdx > 0 && mountIdx > bannerIdx, "PI7: Compute/Silicon banner stays ahead of the studio mount");
  assert.ok(pageSrc.includes("<ComputeSiliconCockpitBanner />"), "PI7: Compute/Silicon front-stage banner intact");
  const verticalSources = [
    "src/components/product-studio/VerticalBridgeStrip.tsx",
    "src/components/product-studio/ComputeProductStudio.tsx",
  ];
  for (const v of verticalSources) assert.ok(existsSync(path.join(ROOT, v)), "PI7: retained vertical surface " + v);
  const changedAll = new Set<string>([
    ...lines(git("diff --name-only origin/main")),
    ...lines(git("ls-files --others --exclude-standard")).filter((p) => !p.startsWith(".next/") && !p.startsWith("next-env") && p !== "tsconfig.tsbuildinfo" && !p.startsWith("reports/")),
  ]);
  for (const p of changedAll) assert.ok(TOUCHED.includes(p), "PI7: unexpected change " + p);
  const deletedFiles = lines(git("diff --diff-filter=D --name-only origin/main"));
  assert.equal(deletedFiles.length, 0, "PI7: zero deleted files");
  results.PI7 = "PASS";
  console.log("PI7 PASS: commercial vertical separation preserved on /workbench (Compute/Silicon front-stage banner intact and ahead of mount; zero deleted files or verticals)");

  // PI8: honesty boundaries
  function pageDiffAddedForClaims(): string {
    return git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  }
  assert.ok(FOOTER.includes("CPU is the sole live customer execution substrate"), "PI8: CPU sole substrate");
  assert.ok(FOOTER.includes("Virtual Silicon SIMULATION_ONLY"), "PI8: VS simulation only");
  assert.ok(ssrText.includes(FOOTER) && errorText.includes(FOOTER), "PI8: footer in loading and error");
  assert.ok(live.workbenchHtml.includes("CPU_LIVE"), "PI8: CPU_LIVE on /workbench");
  assert.ok(live.workbenchHtml.includes("SIMULATION_ONLY"), "PI8: SIMULATION_ONLY on /workbench");
  assert.ok(mountSrc.includes("UNMEASURED_UNTIL_CUSTOMER_RUN"), "PI8: unmeasured savings documented in mount");
  for (const text of [ssrText, errorText, mountSrc, pageDiffAddedForClaims()]) {
    assert.equal(/Blackwell|achieved savings|savings achieved|guaranteed savings/i.test(text), false, "PI8: no fabricated claims");
  }
  results.PI8 = "PASS";
  console.log("PI8 PASS: honesty boundaries intact (CPU_LIVE sole live substrate, Virtual Silicon SIMULATION_ONLY, UNMEASURED_UNTIL_CUSTOMER_RUN, verbatim honesty footer)");

  // PI10: banned terms, escape types, protected paths, frozen files (evaluated before manifest so its result is included)
  const bannedPatterns = [
    { label: "banned-tier-word", re: new RegExp("\\bl" + "ayer\\b", "i") },
    { label: "banned-medical-word", re: new RegExp("diag" + "nos", "i") },
    { label: "banned-person-word", re: new RegExp("\\bpat" + "ients?\\b", "i") },
    { label: "ts-colon", re: new RegExp(":\\s*" + "an" + "y\\b") },
    { label: "ts-as", re: new RegExp("\\bas\\s+" + "an" + "y\\b") },
    { label: "ts-generic", re: new RegExp("<" + "an" + "y>") },
    { label: "protected", re: new RegExp("/r" + "oe|misdiag" + "nos|global-" + "snapshot|\\/global\\/", "i") },
  ];
  const pageDiffAdded = git("diff -U0 origin/main -- " + PAGE).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  const contents: Record<string, string> = { [PAGE]: pageDiffAdded, [MOUNT]: mountSrc, [CHECK]: checkSrc };
  for (const rel of TOUCHED) {
    for (const pat of bannedPatterns) assert.equal(pat.re.test(contents[rel]), false, "PI10: pattern " + pat.label + " in " + rel);
    assert.equal(new RegExp("r" + "oe|global-" + "snapshot").test(rel), false, "PI10: protected path " + rel);
  }
  for (const p of changedAll) {
    for (const frozen of FROZEN_PREFIXES) assert.equal(p === frozen || p.startsWith(frozen), false, "PI10: frozen path " + p);
  }
  results.PI10 = "PASS";
  console.log("PI10 PASS: zero banned terms, zero escape-types, zero protected paths, zero edits to frozen/sealed files (changed: " + [...changedAll].sort().join(", ") + ")");

  // PI9: deterministic manifest
  const manifestInput = {
    contract: M306_CONTRACT,
    milestone: "M306",
    page: PAGE,
    mount: MOUNT,
    pageAddedLines: Number(added),
    pageDeletedLines: Number(deleted),
    preservedPanels: EXISTING_PANELS,
    apiRoute: PRODUCT_STUDIO_API_ROUTE,
    apiStatus: apiStatusLabel,
    mountImports: allImports,
    ssrLoadingSha256: sha256(ssrHtml),
    ssrErrorSha256: sha256(errorHtml),
    ssrNullPayloadSha256: sha256(invalidHtml),
    honestyFooterSha256: sha256(FOOTER),
    mountSourceSha256: sha256(mountSrc),
    pageSourceSha256: sha256(pageSrc),
    failClosedReads: failReads.map(([label]) => label),
    checks: results,
  };
  const workbenchProductStudioManifestSha256 = sha256(canonicalJson(manifestInput));
  results.PI9 = "PASS";
  console.log("PI9 PASS: deterministic workbenchProductStudioManifestSha256 over mount contract + SSR hashes (port and timing excluded)");
  console.log("M306 workbenchProductStudioManifestSha256=" + workbenchProductStudioManifestSha256);
  console.log("M306 apiStatus=" + apiStatusLabel);
  console.log("RESULT: PI1-PI10 10/10 PASS");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
