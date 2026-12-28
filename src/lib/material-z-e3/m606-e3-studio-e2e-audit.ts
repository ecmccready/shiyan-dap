import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { canonicalSha256, deepFreeze } from "@/lib/multigen-successor/m563-disjoint-workload-taxonomy";
import { DELETE, GET, PATCH, POST, PUT } from "@/app/api/v1/orchestrator/material-z-e3/route";
import { buildMaterialZE3CardView } from "@/components/material-z-e3/MaterialZE3IntelligenceCard";

/**
 * M606 - Material Z E3 Studio End-to-End Audit.
 * Pass 3, PR 4 of 5 in the M593-M607 Material Z E3 Generalized Autonomous Intelligence sequence.
 *
 * Verifies, read-only:
 *   - API: 200 for full and each section, 400 for invalid queries, 405 for mutations, no-store;
 *   - deterministic payloadSha256 recomputed from the canonical body;
 *   - M604 card markers and honest economics;
 *   - /e3-intelligence static route, Next.js 16 export hygiene, nav item;
 *   - banned-term scan (0 matches) and protected-path scan (0 matches);
 *   - exact verbatim honesty footer.
 *
 * Self-contained: imports only Pass 3 files and merged origin/main modules.
 */

export const M606_MILESTONE = "M606" as const;
export const M606_CONTRACT = "aethel.material-z-e3.m606-e3-studio-e2e-audit/1" as const;

export const E3_PASS3_FILES: readonly string[] = Object.freeze([
  "src/app/api/v1/orchestrator/material-z-e3/route.ts",
  "src/lib/material-z-e3/m603-e3-intelligence-payload.ts",
  "scripts/check-m603-e3-intelligence-api.ts",
  "src/components/material-z-e3/MaterialZE3IntelligenceCard.tsx",
  "scripts/check-m604-e3-intelligence-card.ts",
  "src/app/e3-intelligence/page.tsx",
  "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx",
  "scripts/check-m605-e3-intelligence-page.ts",
  "src/lib/material-z-e3/m606-e3-studio-e2e-audit.ts",
  "scripts/check-m606-e3-studio-e2e-audit.ts",
  "src/lib/material-z-e3/m607-e3-convergence-gate.ts",
  "scripts/check-m607-e3-convergence-gate.ts",
]);

export const E3_HONESTY_FOOTER_VERBATIM =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export function bannedTermPatterns(): readonly RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
  ];
}

export function protectedPathPatterns(): readonly RegExp[] {
  return [new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i")];
}

export interface E3AuditCheck {
  readonly checkId: string;
  readonly area: "API" | "DETERMINISM" | "CARD" | "ROUTE" | "NAV" | "HONESTY" | "HYGIENE";
  readonly description: string;
  readonly passed: boolean;
}

export interface M606E3StudioE2eAuditManifest {
  readonly contract: typeof M606_CONTRACT;
  readonly milestone: typeof M606_MILESTONE;
  readonly route: "/e3-intelligence";
  readonly api: "/api/v1/orchestrator/material-z-e3";
  readonly checks: readonly E3AuditCheck[];
  readonly checkCount: number;
  readonly passedCount: number;
  readonly failedCheckIds: readonly string[];
  readonly payloadSha256: string;
  readonly bannedTermMatches: number;
  readonly protectedPathMatches: number;
  readonly honestyFooter: typeof E3_HONESTY_FOOTER_VERBATIM;
  readonly verdict: "E2E_AUDIT_PASS" | "E2E_AUDIT_FAIL";
  readonly manifestSha256: string;
}

function readIfExists(root: string, rel: string): string {
  const full = path.join(root, rel);
  return existsSync(full) ? readFileSync(full, "utf8") : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function callApi(query: string): Promise<{ status: number; cache: string | null; body: unknown }> {
  const res = await GET(new NextRequest("http://localhost/api/v1/orchestrator/material-z-e3" + query));
  return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
}

function digestMatches(body: unknown): boolean {
  if (!isRecord(body)) return false;
  const { payloadSha256, ...rest } = body;
  return typeof payloadSha256 === "string" && payloadSha256 === canonicalSha256(rest);
}

export async function buildM606E3StudioE2eAuditManifest(root: string = process.cwd()): Promise<M606E3StudioE2eAuditManifest> {
  const routeSrc = readIfExists(root, "src/lib/material-z-e3/m603-e3-intelligence-payload.ts");
  const card = readIfExists(root, "src/components/material-z-e3/MaterialZE3IntelligenceCard.tsx");
  const page = readIfExists(root, "src/app/e3-intelligence/page.tsx");
  const nav = readIfExists(root, "src/components/bootstrap-preseed/ComputeStudioNavBar.tsx");
  const checks: E3AuditCheck[] = [];
  const add = (checkId: string, area: E3AuditCheck["area"], description: string, passed: boolean): void => {
    checks.push(deepFreeze({ checkId, area, description, passed }));
  };

  const full = await callApi("");
  const fullAgain = await callApi("");
  const payloadSha256 = isRecord(full.body) && typeof full.body.payloadSha256 === "string" ? full.body.payloadSha256 : "";
  add("E3_01_API_FULL_200", "API", "GET full payload returns 200 with no-store", full.status === 200 && full.cache === "no-store");

  const sections = ["summary", "transfer", "discovery", "endogenous", "ledger", "honesty"];
  let sectionsOk = true;
  for (const s of sections) {
    const r = await callApi("?section=" + s);
    if (r.status !== 200 || r.cache !== "no-store" || !isRecord(r.body) || r.body.section !== s || !digestMatches(r.body)) sectionsOk = false;
  }
  add("E3_02_API_SECTIONS_200", "API", "sections summary|transfer|discovery|endogenous|ledger|honesty return 200", sectionsOk);

  let badOk = true;
  for (const q of ["?section=bogus", "?foo=1", "?section=summary&section=summary", "?section="]) {
    const r = await callApi(q);
    if (r.status !== 400) badOk = false;
  }
  add("E3_03_API_INVALID_400", "API", "unknown, duplicate, or invalid query fails closed with 400", badOk);

  let mutationOk = true;
  for (const h of [POST, PUT, PATCH, DELETE]) {
    const res = await h();
    if (res.status !== 405 || res.headers.get("allow") !== "GET") mutationOk = false;
  }
  add("E3_04_API_MUTATIONS_405", "API", "POST/PUT/PATCH/DELETE return 405 Allow: GET", mutationOk);

  add(
    "E3_05_DETERMINISTIC_DIGEST",
    "DETERMINISM",
    "payloadSha256 equals the canonical digest and is stable across calls",
    digestMatches(full.body) && isRecord(fullAgain.body) && fullAgain.body.payloadSha256 === payloadSha256 && payloadSha256.length === 64,
  );

  const fb = isRecord(full.body) ? full.body : {};
  add(
    "E3_06_API_HONESTY_FIELDS",
    "HONESTY",
    "billingWritesEnabled false, sealedAcv2Preserved true, customer savings unmeasured, read-only",
    fb.billingWritesEnabled === false &&
      fb.sealedAcv2Preserved === true &&
      fb.customerSavingsStatus === "UNMEASURED_UNTIL_CUSTOMER_RUN" &&
      fb.readOnly === true &&
      fb.honestyFooter === E3_HONESTY_FOOTER_VERBATIM,
  );
  const honesty = isRecord(fb.honesty) ? fb.honesty : {};
  add(
    "E3_07_SEALED_AC2_NOT_MET",
    "HONESTY",
    "sealed AC-2 verdict stays NOT_MET and live substrate is CPU_LIVE",
    honesty.sealedAc2Verdict === "NOT_MET" && honesty.liveExecutionSubstrate === "CPU_LIVE" && honesty.canOverrideCpuGate === false,
  );

  const view = buildMaterialZE3CardView();
  add("E3_08_CARD_BOUND_TO_API", "CARD", "card view digest equals API payload digest", view.payloadSha256 === payloadSha256);
  add(
    "E3_09_CARD_PILLARS",
    "CARD",
    "card carries the three E3 pillar markers and learner stages",
    ['data-e3-pillar="transfer"', 'data-e3-pillar="discovery"', 'data-e3-pillar="endogenous"', 'data-e3-learner-stage={s.learner}'].every((m) =>
      card.includes(m),
    ),
  );
  add(
    "E3_10_CARD_ECONOMICS",
    "CARD",
    "N = 1 NOT_PROMOTED vs N = 10 PROMOTED and OOD abstention shown",
    view.transfer.deepS2.n1Verdict === "NOT_PROMOTED" &&
      view.transfer.deepS2.n10Verdict === "PROMOTED" &&
      view.ood.guided.n10Verdict === "NOT_PROMOTED" &&
      view.ood.nonWinsPreserved &&
      card.includes("data-e3-ood-abstention") &&
      card.includes('data-e3-economics-n1={guided.n1Verdict}') &&
      card.includes('data-e3-economics-n10={guided.n10Verdict}'),
  );
  add(
    "E3_11_CARD_PILLS_AND_BADGE",
    "CARD",
    "CPU_LIVE / SIMULATION_ONLY / NOT_ESTABLISHED pills and sealed ACV-2 badge",
    ['data-e3-pill="CPU_LIVE"', 'data-e3-pill="SIMULATION_ONLY"', 'data-e3-pill="NOT_ESTABLISHED"', "data-e3-acv2-preserved"].every((m) => card.includes(m)),
  );
  add(
    "E3_12_CARD_GRAMMAR",
    "CARD",
    "calm studio visual grammar and progressive disclosure",
    card.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]") && (card.match(/<details/g) ?? []).length >= 2 && !card.includes('"use client"'),
  );

  add("E3_13_ROUTE_EXISTS", "ROUTE", "/e3-intelligence page exists", page.length > 0);
  add(
    "E3_14_ROUTE_STATIC",
    "ROUTE",
    "/e3-intelligence is force-static",
    page.includes('export const dynamic = "force-static"') && !/force-dynamic|searchParams|"use client"/.test(page),
  );
  const pageExports = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map((m) => m[1]);
  add(
    "E3_15_PAGE_EXPORT_HYGIENE",
    "ROUTE",
    "page exports only dynamic, metadata, and the default component",
    pageExports.length === 3 && pageExports.every((n) => ["dynamic", "metadata", "E3IntelligenceStudioPage"].includes(n)),
  );
  add(
    "E3_16_ROUTE_COMPOSITION",
    "ROUTE",
    "route renders shared nav and M604 card",
    page.includes("<ComputeStudioNavBar") && page.includes("<MaterialZE3IntelligenceCard />"),
  );
  add(
    "E3_17_NAV_ITEM",
    "NAV",
    "nav includes /e3-intelligence E3 Intelligence and keeps the six prior items",
    nav.includes('{ href: "/e3-intelligence", label: "E3 Intelligence" }') &&
      ["/launch", "/asset", "/evaluate", "/foundry", "/pre-seed", "/workbench"].every((h) => nav.includes('href: "' + h + '"')),
  );

  const rendered = [card, page].join("\n");
  add(
    "E3_18_FOOTER_VERBATIM",
    "HONESTY",
    "exact verbatim honesty footer on card, page, and API",
    card.includes("{E3_HONESTY_FOOTER}") &&
      routeSrc.includes("export const E3_HONESTY_FOOTER") &&
      page.replace(/\s+/g, " ").includes(
        'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains &quot;needs real board&quot;.',
      ) &&
      rendered.includes("data-e3-honesty-footer"),
  );

  const present = E3_PASS3_FILES.filter((f) => existsSync(path.join(root, f)));
  let bannedTermMatches = 0;
  let protectedPathMatches = 0;
  for (const rel of present) {
    const content = readIfExists(root, rel);
    for (const re of bannedTermPatterns()) if (re.test(content)) bannedTermMatches += 1;
    for (const re of protectedPathPatterns()) if (re.test(content) || re.test(rel)) protectedPathMatches += 1;
  }
  const requiredPresent = E3_PASS3_FILES.filter((f) => !f.includes("m607")).every((f) => existsSync(path.join(root, f)));
  add("E3_19_BANNED_TERMS", "HYGIENE", "0 banned-term matches across Pass 3 files", requiredPresent && bannedTermMatches === 0);
  add("E3_20_PROTECTED_PATHS", "HYGIENE", "0 protected-path matches across Pass 3 files and names", requiredPresent && protectedPathMatches === 0);

  const parallelImport = present
    .flatMap((rel) => readIfExists(root, rel).split("\n"))
    .filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l))
    .some((l) => /m(59[3-9]|60[0-2])-/.test(l));
  add("E3_21_SELF_CONTAINED", "HYGIENE", "no imports from Pass 1 (M593-M597) or Pass 2 (M598-M602)", !parallelImport);

  const failed = checks.filter((c) => !c.passed).map((c) => c.checkId);
  const body = {
    contract: M606_CONTRACT,
    milestone: M606_MILESTONE,
    route: "/e3-intelligence" as const,
    api: "/api/v1/orchestrator/material-z-e3" as const,
    checks,
    checkCount: checks.length,
    passedCount: checks.length - failed.length,
    failedCheckIds: failed,
    payloadSha256,
    bannedTermMatches,
    protectedPathMatches,
    honestyFooter: E3_HONESTY_FOOTER_VERBATIM,
    verdict: failed.length === 0 ? ("E2E_AUDIT_PASS" as const) : ("E2E_AUDIT_FAIL" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
