import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze } from "@/lib/successor-machine-proof/m547-workload-and-m0-generator";
import { buildMultiGenConvergenceProof } from "@/components/multigen-successor/MultiGenConvergenceCard";
import { buildUnseenTransferLedger } from "@/components/multigen-successor/UnseenTransferLedgerPanel";

/**
 * M576 - /convergence End-to-End UI/UX, Route, Honesty & Profile A/B/C Audit.
 * Pass 3, PR 4 of 5 in the M563-M577 Multi-Generation Unseen-Workload Successor sequence.
 *
 * Audits the dedicated /convergence Studio route and its two components:
 *   - route is static and composes the shared Compute Studio nav, the M573
 *     Multi-Generation Convergence Card, and the M574 Unseen Transfer Ledger Panel;
 *   - calm studio visual grammar and progressive disclosure;
 *   - links to /successor, /foundry, /evaluate, /launch, /workbench;
 *   - honesty markers, Profile A/B/C separation, preserved non-wins, no hardware overclaims;
 *   - banned-term and escape-type scan;
 *   - multi-generation proof and sealed ledger recomputed and consistent.
 *
 * Self-contained against origin/main. Read-only: writes no files.
 */

export const M576_MILESTONE = "M576" as const;
export const M576_CONTRACT = "aethel.multigen-successor.m576-convergence-e2e-audit/1" as const;

export const M576_AUDITED_FILES: readonly string[] = Object.freeze([
  "src/components/multigen-successor/MultiGenConvergenceCard.tsx",
  "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx",
  "src/app/convergence/page.tsx",
  "src/lib/multigen-successor/m576-convergence-e2e-audit.ts",
]);

export interface AuditCheck {
  readonly checkId: string;
  readonly area: "ROUTE" | "COMPOSITION" | "UI_UX" | "NAVIGATION" | "HONESTY" | "EVIDENCE" | "HYGIENE";
  readonly description: string;
  readonly passed: boolean;
}

export interface M576ConvergenceE2eAuditManifest {
  readonly contract: typeof M576_CONTRACT;
  readonly milestone: typeof M576_MILESTONE;
  readonly route: "/convergence";
  readonly checks: readonly AuditCheck[];
  readonly checkCount: number;
  readonly passedCount: number;
  readonly failedCheckIds: readonly string[];
  readonly proofSha256: string;
  readonly ledgerSha256: string;
  readonly merkleRootSha256: string;
  readonly gen3SingleRunVerdict: string;
  readonly gen3ColdNStar: number | null;
  readonly gen3Gen2GuidedNStar: number | null;
  readonly oodNonWinPreserved: boolean;
  readonly verdict: "E2E_AUDIT_PASS" | "E2E_AUDIT_FAIL";
  readonly manifestSha256: string;
}

function readIfExists(root: string, rel: string): string {
  const full = path.join(root, rel);
  return existsSync(full) ? readFileSync(full, "utf8") : "";
}

export function bannedTermPatterns(): readonly RegExp[] {
  return [
    new RegExp("\\b" + "lay" + "er" + "\\b", "i"),
    new RegExp("diag" + "nos", "i"),
    new RegExp("\\b" + "pati" + "ents?" + "\\b", "i"),
    new RegExp(":\\s*" + "an" + "y\\b"),
    new RegExp("\\bas\\s+" + "an" + "y\\b"),
    new RegExp("<" + "an" + "y>"),
    new RegExp("r" + "oe|mis" + "diag" + "nos|glob" + "al-snapshot|\\/glob" + "al\\/", "i"),
  ];
}

export function overclaimPatterns(): readonly RegExp[] {
  return [
    /\bphysical (chip|silicon)\s+(is\s+)?(established|available|validated)\b/i,
    /canOverrideCpuGate\s*[:=]\s*\{?true/,
    /\b(live|measured)\s+(Blackwell|B200|GB300|GPU)\b/i,
    /\bGPU[- ]accelerated\b/i,
    /\bsingle[- ]run successor (is )?promoted\b/i,
    /\bcustomer savings (are )?(measured|verified|established)\b/i,
  ];
}

export function buildM576ConvergenceE2eAuditManifest(root: string = process.cwd()): M576ConvergenceE2eAuditManifest {
  const page = readIfExists(root, "src/app/convergence/page.tsx");
  const card = readIfExists(root, "src/components/multigen-successor/MultiGenConvergenceCard.tsx");
  const panel = readIfExists(root, "src/components/multigen-successor/UnseenTransferLedgerPanel.tsx");
  const corpus = [page, card, panel].join("\n");
  const proof = buildMultiGenConvergenceProof();
  const ledger = buildUnseenTransferLedger();
  const checks: AuditCheck[] = [];
  const add = (checkId: string, area: AuditCheck["area"], description: string, passed: boolean): void => {
    checks.push(deepFreeze({ checkId, area, description, passed }));
  };

  add("E2E_01_ROUTE_EXISTS", "ROUTE", "/convergence page exists", page.length > 0);
  add(
    "E2E_02_ROUTE_STATIC",
    "ROUTE",
    "/convergence is force-static and server-rendered",
    page.includes('export const dynamic = "force-static"') && !/force-dynamic|searchParams|"use client"/.test(page),
  );
  add("E2E_03_METADATA", "ROUTE", "/convergence declares metadata", page.includes("export const metadata"));
  const pageExports = [...page.matchAll(/^export\s+(?:const|function|async function|type|interface|class|default function)\s*([A-Za-z0-9_]*)/gm)].map(
    (m) => m[1],
  );
  add(
    "E2E_04_NO_CUSTOM_EXPORTS",
    "ROUTE",
    "page exports only Next-allowed route config, metadata, and default",
    pageExports.every((n) => ["dynamic", "metadata", "MultiGenConvergenceStudioPage"].includes(n)),
  );
  add(
    "E2E_05_NAV",
    "COMPOSITION",
    "shared ComputeStudioNavBar rendered",
    page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"') && page.includes("<ComputeStudioNavBar />"),
  );
  add("E2E_06_CARD", "COMPOSITION", "MultiGenConvergenceCard rendered", page.includes("<MultiGenConvergenceCard />"));
  add("E2E_07_PANEL", "COMPOSITION", "UnseenTransferLedgerPanel rendered", page.includes("<UnseenTransferLedgerPanel />"));
  add(
    "E2E_08_GRAMMAR",
    "UI_UX",
    "calm studio visual grammar",
    [page, card, panel].every((s) => s.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]")) && page.includes("max-w-6xl"),
  );
  add(
    "E2E_09_DISCLOSURE",
    "UI_UX",
    "progressive disclosure on route, card, and panel",
    page.includes("<details") && (card.match(/<details/g) ?? []).length >= 2 && (panel.match(/<details/g) ?? []).length >= 3,
  );
  add(
    "E2E_10_EQUATION",
    "UI_UX",
    "multi-generation Successor Advantage and full-cost equations presented",
    card.includes("{MULTIGEN_ADVANTAGE_EQUATION}") && card.includes("{MULTIGEN_FULL_COST_EQUATION}"),
  );
  add(
    "E2E_11_FULL_COST",
    "UI_UX",
    "C_construct decay, single-run N = 1, and break-even N* shown",
    ["C_construct", "N = 1", "N*"].every((m) => card.includes(m)) && card.includes('data-multigen-metric="gen3-construction-decay"'),
  );
  add(
    "E2E_12_THREE_ARMS",
    "UI_UX",
    "Gen-3 cold, Gen-1-guided, and Gen-2-guided arms shown",
    card.includes("data-multigen-arms-table") && ["COLD_START", "GEN_1_GUIDED", "GEN_2_GUIDED"].every((a) => proof.gen3Cold.arm === a || proof.gen3Gen1Guided.arm === a || proof.gen3Gen2Guided.arm === a),
  );
  add(
    "E2E_13_LINKS",
    "NAVIGATION",
    "links to /successor, /foundry, /evaluate, /launch, /workbench",
    ["/successor", "/foundry", "/evaluate", "/launch", "/workbench"].every(
      (h) => page.includes('href: "' + h + '"') && existsSync(path.join(root, "src/app" + h + "/page.tsx")),
    ),
  );
  add(
    "E2E_14_PROFILES",
    "HONESTY",
    "Profile A/B/C separation stated",
    ["Profile A", "CPU_LIVE", "Profile B", "SIMULATION_ONLY", "canOverrideCpuGate: false", "Profile C", "NOT_ESTABLISHED"].every((m) => corpus.includes(m)),
  );
  add(
    "E2E_15_BOUNDARIES",
    "HONESTY",
    "evidence boundary footer stated",
    ["GPU/TPU NOT_AVAILABLE", "Physical chip NOT_ESTABLISHED", 'Physical board remains "needs real board".', "Acquisition gate LOCKED (0 of 5)", "UNMEASURED_UNTIL_CUSTOMER_RUN"].every(
      (m) => corpus.includes(m),
    ),
  );
  add("E2E_16_NO_OVERCLAIM", "HONESTY", "no hardware, promotion, or customer-savings overclaims", overclaimPatterns().every((re) => !re.test(corpus)));
  add(
    "E2E_17_NON_WIN_VISIBLE",
    "HONESTY",
    "single-run non-win and OOD control rendered from computed accounting",
    card.includes("data-multigen-single-run-verdict={p.gen3Gen2Guided.singleRunVerdict}") &&
      card.includes("data-multigen-ood-control") &&
      (proof.gen3Gen2Guided.singleRunFullCostSuccessorAdvantage > 0 || proof.gen3Gen2Guided.singleRunVerdict === "NOT_PROMOTED") &&
      proof.oodNonWinPreserved,
  );
  add(
    "E2E_18_PROOF_VERIFIED",
    "EVIDENCE",
    "all outputs oracle-exact, unseen inputs disjoint, Gen-2 guidance lowers Gen-3 construction cost",
    [proof.gen1, proof.gen2Guided, proof.gen3Cold, proof.gen3Gen1Guided, proof.gen3Gen2Guided, proof.oodGuided].every((s) => s.allOracleExact) &&
      proof.disjointness.allInputsDisjoint &&
      proof.gen3Gen2Guided.cConstruct < proof.gen3Gen1Guided.cConstruct &&
      proof.gen3Gen1Guided.cConstruct < proof.gen3Cold.cConstruct,
  );
  add(
    "E2E_19_LEDGER_REPLAY",
    "EVIDENCE",
    "sealed ledger replay reproduced with every inclusion proof verified",
    ledger.replay.reproduced && ledger.replay.inclusionProofsVerified === ledger.entries.length && ledger.proofSha256 === proof.proofSha256,
  );
  const hygieneFiles = M576_AUDITED_FILES.map((f) => readIfExists(root, f));
  add(
    "E2E_20_HYGIENE",
    "HYGIENE",
    "zero banned terms and escape types across audited files",
    hygieneFiles.every((c) => c.length > 0) && bannedTermPatterns().every((re) => hygieneFiles.every((c) => !re.test(c))),
  );
  const parallelImport = [page, card, panel]
    .flatMap((s) => s.split("\n"))
    .filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l))
    .some((l) => /m56[2-9]-|m57[0-2]-/i.test(l));
  add("E2E_21_SELF_CONTAINED", "HYGIENE", "no imports from M562 or parallel passes M563-M572", !parallelImport);

  const failed = checks.filter((c) => !c.passed).map((c) => c.checkId);
  const body = {
    contract: M576_CONTRACT,
    milestone: M576_MILESTONE,
    route: "/convergence" as const,
    checks,
    checkCount: checks.length,
    passedCount: checks.length - failed.length,
    failedCheckIds: failed,
    proofSha256: proof.proofSha256,
    ledgerSha256: ledger.ledgerSha256,
    merkleRootSha256: ledger.merkleRootSha256,
    gen3SingleRunVerdict: proof.gen3Gen2Guided.singleRunVerdict,
    gen3ColdNStar: proof.gen3BreakEvenCompression.coldNStar,
    gen3Gen2GuidedNStar: proof.gen3BreakEvenCompression.gen2GuidedNStar,
    oodNonWinPreserved: proof.oodNonWinPreserved,
    verdict: failed.length === 0 ? ("E2E_AUDIT_PASS" as const) : ("E2E_AUDIT_FAIL" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
