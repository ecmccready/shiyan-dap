import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalSha256, deepFreeze } from "@/lib/virtual-silicon-foundry/m516-architecture-genome";
import { buildSuccessorMachineProof } from "@/components/successor-machine/SuccessorAdvantageCard";
import { buildSealedSuccessorLedger } from "@/components/successor-machine/SealedLedgerReplayPanel";

/**
 * M560 - /successor End-to-End UI/UX, Route, Honesty & Profile A/B/C Audit.
 * Pass 3, PR 4 of 5 in the M547-M561 Autonomous Successor Machine Proof sequence.
 *
 * Audits the dedicated /successor Studio route and its two components:
 *   - route is static and composes the shared Compute Studio nav, the M557
 *     Successor Advantage Card, and the M558 Sealed Ledger Replay Panel;
 *   - calm studio visual grammar and progressive disclosure;
 *   - links back to /foundry, /evaluate, /launch, /workbench;
 *   - honesty markers, Profile A/B/C separation, no hardware overclaims;
 *   - banned-term and escape-type scan;
 *   - proof and ledger evidence recomputed and consistent.
 *
 * Self-contained against origin/main. Read-only: writes no files.
 */

export const M560_MILESTONE = "M560" as const;
export const M560_CONTRACT = "aethel.successor-machine-proof.m560-successor-e2e-audit/1" as const;

export const M560_AUDITED_FILES: readonly string[] = Object.freeze([
  "src/components/successor-machine/SuccessorAdvantageCard.tsx",
  "src/components/successor-machine/SealedLedgerReplayPanel.tsx",
  "src/app/successor/page.tsx",
  "src/lib/successor-machine-proof/m560-successor-e2e-audit.ts",
]);

export interface AuditCheck {
  readonly checkId: string;
  readonly area: "ROUTE" | "COMPOSITION" | "UI_UX" | "NAVIGATION" | "HONESTY" | "EVIDENCE" | "HYGIENE";
  readonly description: string;
  readonly passed: boolean;
}

export interface M560SuccessorE2eAuditManifest {
  readonly contract: typeof M560_CONTRACT;
  readonly milestone: typeof M560_MILESTONE;
  readonly route: "/successor";
  readonly checks: readonly AuditCheck[];
  readonly checkCount: number;
  readonly passedCount: number;
  readonly failedCheckIds: readonly string[];
  readonly proofSha256: string;
  readonly ledgerSha256: string;
  readonly merkleRootSha256: string;
  readonly singleRunVerdict: string;
  readonly breakEvenRunsNStar: number | null;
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
  ];
}

export function buildM560SuccessorE2eAuditManifest(root: string = process.cwd()): M560SuccessorE2eAuditManifest {
  const page = readIfExists(root, "src/app/successor/page.tsx");
  const card = readIfExists(root, "src/components/successor-machine/SuccessorAdvantageCard.tsx");
  const panel = readIfExists(root, "src/components/successor-machine/SealedLedgerReplayPanel.tsx");
  const corpus = [page, card, panel].join("\n");
  const proof = buildSuccessorMachineProof();
  const ledger = buildSealedSuccessorLedger();
  const checks: AuditCheck[] = [];
  const add = (checkId: string, area: AuditCheck["area"], description: string, passed: boolean): void => {
    checks.push(deepFreeze({ checkId, area, description, passed }));
  };

  add("E2E_01_ROUTE_EXISTS", "ROUTE", "/successor page exists", page.length > 0);
  add(
    "E2E_02_ROUTE_STATIC",
    "ROUTE",
    "/successor is force-static and server-rendered",
    page.includes('export const dynamic = "force-static"') && !/force-dynamic|searchParams|"use client"/.test(page),
  );
  add("E2E_03_METADATA", "ROUTE", "/successor declares metadata", page.includes("export const metadata"));
  add(
    "E2E_04_NAV",
    "COMPOSITION",
    "shared ComputeStudioNavBar rendered",
    page.includes('import ComputeStudioNavBar from "@/components/bootstrap-preseed/ComputeStudioNavBar"') &&
      page.includes("<ComputeStudioNavBar />"),
  );
  add("E2E_05_CARD", "COMPOSITION", "SuccessorAdvantageCard rendered", page.includes("<SuccessorAdvantageCard />"));
  add("E2E_06_PANEL", "COMPOSITION", "SealedLedgerReplayPanel rendered", page.includes("<SealedLedgerReplayPanel />"));
  add(
    "E2E_07_GRAMMAR",
    "UI_UX",
    "calm studio visual grammar",
    [page, card, panel].every((s) => s.includes("rounded-2xl border border-white/[0.08] bg-[#11151c]")) &&
      page.includes("max-w-6xl"),
  );
  add(
    "E2E_08_DISCLOSURE",
    "UI_UX",
    "progressive disclosure on route, card, and panel",
    page.includes("<details") && card.includes("<details") && (panel.match(/<details/g) ?? []).length >= 3,
  );
  add(
    "E2E_09_EQUATION",
    "UI_UX",
    "Successor Advantage equation presented",
    card.includes("Successor Advantage = (V(M_1) - V(M_0)) / V(M_0)"),
  );
  add(
    "E2E_10_FULL_COST",
    "UI_UX",
    "C_construct, C_exec, single-run and break-even N* shown",
    ["C_construct", "C_exec", "N = 1", "break-even N*"].every((m) => card.includes(m)),
  );
  add(
    "E2E_11_LINKS",
    "NAVIGATION",
    "links back to /foundry, /evaluate, /launch, /workbench",
    ["/foundry", "/evaluate", "/launch", "/workbench"].every(
      (h) => page.includes('href: "' + h + '"') && existsSync(path.join(root, "src/app" + h + "/page.tsx")),
    ),
  );
  add(
    "E2E_12_PROFILES",
    "HONESTY",
    "Profile A/B/C separation stated",
    ["Profile A CPU_LIVE", "Profile B SIMULATION_ONLY (canOverrideCpuGate: false)", "Profile C NOT_ESTABLISHED"].every((m) =>
      corpus.includes(m),
    ),
  );
  add(
    "E2E_13_BOUNDARIES",
    "HONESTY",
    "evidence boundary footer stated",
    ["GPU/TPU NOT_AVAILABLE", "Physical chip NOT_ESTABLISHED", 'Physical board remains "needs real board".', "Acquisition gate LOCKED (0 of 5)"].every(
      (m) => corpus.includes(m),
    ),
  );
  add(
    "E2E_14_NO_OVERCLAIM",
    "HONESTY",
    "no hardware or promotion overclaims",
    overclaimPatterns().every((re) => !re.test(corpus)),
  );
  add(
    "E2E_15_NON_WIN_VISIBLE",
    "HONESTY",
    "single-run verdict rendered from computed accounting",
    card.includes("data-successor-single-run-verdict={a.singleRunVerdict}") &&
      (proof.accounting.vM1SingleRunFullCost > proof.accounting.vM0 ||
        proof.accounting.singleRunVerdict === "NOT_PROMOTED_SINGLE_RUN_CONSTRUCTION_COST_EXCEEDS_GAIN"),
  );
  add(
    "E2E_16_PROOF_VERIFIED",
    "EVIDENCE",
    "successor proof independently verified",
    proof.verification.verified,
  );
  add(
    "E2E_17_LEDGER_REPLAY",
    "EVIDENCE",
    "sealed ledger replay reproduced with 8/8 inclusion proofs",
    ledger.replay.reproduced && ledger.replay.inclusionProofsVerified === 8 && ledger.proofSha256 === proof.proofSha256,
  );
  const hygieneFiles = M560_AUDITED_FILES.map((f) => readIfExists(root, f));
  add(
    "E2E_18_HYGIENE",
    "HYGIENE",
    "zero banned terms and escape types across audited files",
    hygieneFiles.every((c) => c.length > 0) && bannedTermPatterns().every((re) => hygieneFiles.every((c) => !re.test(c))),
  );
  const parallelImport = [page, card, panel]
    .flatMap((s) => s.split("\n"))
    .filter((l) => /^\s*(import|export)\b.*\bfrom\b/.test(l))
    .some((l) => /m5(4[7-9]|5[0-6])-/i.test(l));
  add("E2E_19_SELF_CONTAINED", "HYGIENE", "no imports from parallel passes M547-M556", !parallelImport);

  const failed = checks.filter((c) => !c.passed).map((c) => c.checkId);
  const body = {
    contract: M560_CONTRACT,
    milestone: M560_MILESTONE,
    route: "/successor" as const,
    checks,
    checkCount: checks.length,
    passedCount: checks.length - failed.length,
    failedCheckIds: failed,
    proofSha256: proof.proofSha256,
    ledgerSha256: ledger.ledgerSha256,
    merkleRootSha256: ledger.merkleRootSha256,
    singleRunVerdict: proof.accounting.singleRunVerdict,
    breakEvenRunsNStar: proof.accounting.breakEvenRunsNStar,
    verdict: failed.length === 0 ? ("E2E_AUDIT_PASS" as const) : ("E2E_AUDIT_FAIL" as const),
  };
  return deepFreeze({ ...body, manifestSha256: canonicalSha256(body) });
}
